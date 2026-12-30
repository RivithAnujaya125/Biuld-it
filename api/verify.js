import {
  setCors,
  polyfillRes,
  parseJsonBody,
  getGeminiApiKey,
  checkRateLimit,
  authenticate,
  stripControlChars,
} from './_shared.js'
import { generateStructuredJson, DEFAULT_MODEL } from './_gemini.js'

/**
 * Serverless function: /api/verify
 *
 * Verifies a student's actual GitHub repository against their generated roadmap milestones.
 * Uses Gemini Helium with thinking_level: "high" via the Interactions API for deep code reasoning.
 *
 * NOTE ON GITHUB REST API RATE LIMITS:
 * Unauthenticated requests to GitHub's REST API are rate-limited to 60 requests/hour per IP address.
 * An optional server-only GITHUB_TOKEN can be provided in environment variables to raise
 * the rate limit to 5,000 requests/hour for higher-volume verification.
 */

const VERIFY_MODEL = DEFAULT_MODEL
const VERIFY_THINKING_LEVEL = 'high'
const RAW_FETCH_CONCURRENCY = 8

// Common source code file extensions to include in analysis
const SOURCE_EXTENSIONS = new Set([
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs',
  '.py', '.java', '.go', '.rs', '.c', '.cpp', '.h', '.hpp',
  '.cs', '.rb', '.php', '.swift', '.kt', '.kts',
  '.html', '.css', '.scss', '.sass', '.vue', '.svelte',
  '.sql', '.prisma', '.json', '.yaml', '.yml', '.toml',
  '.md', '.sh'
])

// Directories to skip during tree traversal to preserve context window and avoid noise
const IGNORED_DIRS = [
  'node_modules/', 'dist/', 'build/', '.git/', '.next/', '.nuxt/',
  '.output/', 'out/', 'vendor/', 'target/', 'bin/', 'obj/',
  'coverage/', '.vscode/', '.idea/', '__pycache__/', '.cache/',
  'venv/', '.env/', 'env/'
]

// Package lock files and build artifacts to skip
const IGNORED_FILES = new Set([
  'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lockb',
  'Cargo.lock', 'Gemfile.lock', 'poetry.lock'
])

// Token & size budget:
// Gemini Helium has a large context window.
// Cap combined file content at ~1.2MB (~300K tokens) to leave generous room for the prompt,
// reasoning trace (thinkingLevel HIGH), and structured response.
const MAX_TOTAL_CHARS = 1_200_000 // ~300K tokens
const MAX_SINGLE_FILE_CHARS = 60_000

const SAFE_GITHUB_SEGMENT = /^[a-zA-Z0-9](?:[a-zA-Z0-9_.-]{0,99})$/

function encodePathSegments(filePath) {
  return String(filePath || '')
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')
}

// Parse GitHub URL to extract validated owner and repository name
export function parseGitHubUrl(url) {
  if (!url || typeof url !== 'string') return null
  const clean = url.trim().replace(/\/+$/, '').replace(/\.git$/i, '')
  const match = clean.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s]+)/i) ||
                clean.match(/^([^/\s]+)\/([^/\s]+)$/)
  if (!match) return null
  const owner = match[1]
  const repo = match[2]
  if (!SAFE_GITHUB_SEGMENT.test(owner) || !SAFE_GITHUB_SEGMENT.test(repo)) {
    return null
  }
  return { owner, repo }
}

export default async function handler(req, res) {
  polyfillRes(res)
  setCors(req, res)

  if (req.method === 'OPTIONS') {
    return res.status(204).end()
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' })
  }

  // Rate limit: verification fans out to GitHub + Gemini, keep it tight.
  const rl = checkRateLimit(req, { limit: 30, windowMs: 60_000, scope: 'verify' })
  res.setHeader('X-RateLimit-Remaining', String(rl.remaining))
  if (!rl.allowed) {
    return res.status(429).json({ error: 'Too many verification requests. Please wait a minute and retry.' })
  }

  // Enforce Firebase sign-in for repository verification.
  const auth = await authenticate(req, res, { mode: 'required' })
  if (!auth) return // authenticate already responded 401

  if (auth.uid) {
    const userRl = checkRateLimit(req, {
      limit: 20,
      windowMs: 60_000,
      scope: 'verify-uid',
      subjectKey: auth.uid,
    })
    res.setHeader('X-RateLimit-Remaining', String(userRl.remaining))
    if (!userRl.allowed) {
      return res.status(429).json({ error: 'Too many verification requests for this account. Please wait a minute and retry.' })
    }
  }

  let body
  try {
    body = await parseJsonBody(req)
  } catch (err) {
    if (err?.statusCode === 413) {
      return res.status(413).json({ error: 'Request payload is too large.' })
    }
    return res.status(400).json({ error: 'Malformed JSON body.' })
  }

  const { repoUrl, milestones: rawMilestones, techStack, tech_stack } = body || {}
  const sanitizeText = (v, max) =>
    typeof v === 'string'
      ? stripControlChars(v).trim().slice(0, max)
      : ''

  const rawStack = Array.isArray(techStack || tech_stack) ? (techStack || tech_stack) : []
  const finalTechStack = rawStack.slice(0, 40).map((s) => sanitizeText(s, 60)).filter(Boolean)

  if (!repoUrl || typeof repoUrl !== 'string') {
    return res.status(400).json({ error: 'GitHub repository URL is required.' })
  }

  if (!Array.isArray(rawMilestones) || rawMilestones.length === 0) {
    return res.status(400).json({ error: 'A list of milestones is required for verification.' })
  }
  if (rawMilestones.length > 30) {
    return res.status(400).json({ error: 'A maximum of 30 milestones can be verified at once.' })
  }
  const milestones = rawMilestones.map((m, idx) => ({
    title: sanitizeText(m?.title, 160) || `Milestone ${idx + 1}`,
    description: sanitizeText(m?.description, 1000),
    estimated_time: sanitizeText(m?.estimated_time, 60) || 'N/A',
  }))

  const parsed = parseGitHubUrl(repoUrl)
  if (!parsed) {
    return res.status(400).json({
      error: 'Invalid GitHub repository URL format. Please provide https://github.com/owner/repo or owner/repo.'
    })
  }

  const { owner, repo } = parsed
  const apiKey = getGeminiApiKey()
  if (!apiKey) {
    return res.status(500).json({
      error: 'Gemini API key is not configured. Set GEMINI_API_KEY in .env.'
    })
  }

  // Configure GitHub API headers (unauthenticated is limited to 60 req/hr)
  const ghHeaders = {
    'Accept': 'application/vnd.github.v3+json',
    'User-Agent': 'build-it-verifier',
  }
  const githubToken = process.env.GITHUB_TOKEN?.trim()
  if (githubToken) {
    ghHeaders['Authorization'] = `token ${githubToken}`
  }

  const encodedOwner = encodeURIComponent(owner)
  const encodedRepo = encodeURIComponent(repo)

  // Step 1: Fetch repository metadata
  let repoData
  try {
    const repoRes = await fetch(`https://api.github.com/repos/${encodedOwner}/${encodedRepo}`, {
      headers: ghHeaders,
      signal: AbortSignal.timeout(10_000),
    })
    if (repoRes.status === 404) {
      return res.status(404).json({ error: 'Repo not found or private — make it public to verify' })
    }
    if (repoRes.status === 403) {
      const remaining = repoRes.headers.get('x-ratelimit-remaining')
      return res.status(403).json({
        error: `GitHub API rate limit exceeded (60 req/hr for unauthenticated requests). ${
          remaining !== null ? `Remaining: ${remaining}. ` : ''
        }Please try again later.`
      })
    }
    if (!repoRes.ok) {
      const errJson = await repoRes.json().catch(() => ({}))
      return res.status(repoRes.status).json({
        error: `GitHub API error (${repoRes.status}): ${errJson.message || repoRes.statusText}`
      })
    }
    repoData = await repoRes.json()
    if (repoData?.private) {
      return res.status(403).json({ error: 'Only public repositories can be verified.' })
    }
  } catch (err) {
    return res.status(502).json({ error: `Failed to connect to GitHub: ${err.message}` })
  }

  const defaultBranch = repoData.default_branch || 'main'
  const encodedBranch = encodePathSegments(defaultBranch)

  // Step 2: Fetch Git tree recursively
  let tree
  try {
    const treeRes = await fetch(`https://api.github.com/repos/${encodedOwner}/${encodedRepo}/git/trees/${encodedBranch}?recursive=1`, {
      headers: ghHeaders,
      signal: AbortSignal.timeout(10_000),
    })
    if (treeRes.status === 404 || treeRes.status === 409) {
      // Empty repo with no commits
      const emptyStatuses = milestones.map((m, idx) => ({
        milestone_index: idx,
        status: 'Not Started',
        evidence: [],
        notes: 'Repository is empty (no commits or tree found).'
      }))
      return res.status(200).json({
        repo: `${owner}/${repo}`,
        branch: defaultBranch,
        milestone_statuses: emptyStatuses,
        summary: 'The repository is currently empty. No source files have been committed yet.',
        verifiedWith: VERIFY_MODEL,
        thinkingLevel: VERIFY_THINKING_LEVEL,
        verifiedAt: new Date().toISOString()
      })
    }
    if (treeRes.status === 403) {
      return res.status(403).json({
        error: 'GitHub API rate limit exceeded (60 req/hr for unauthenticated requests). Please try again later.'
      })
    }
    if (!treeRes.ok) {
      const errJson = await treeRes.json().catch(() => ({}))
      return res.status(treeRes.status).json({
        error: `Failed to fetch repo file tree (${treeRes.status}): ${errJson.message || treeRes.statusText}`
      })
    }
    const treeJson = await treeRes.json()
    tree = (Array.isArray(treeJson.tree) ? treeJson.tree : []).slice(0, 1500)
  } catch (err) {
    return res.status(502).json({ error: `Failed to fetch file tree from GitHub: ${err.message}` })
  }

  // Step 3: Filter relevant source code files
  const relevantFiles = []
  const skippedDirs = new Set()

  for (const item of tree) {
    if (item.type !== 'blob') continue
    const filePath = item.path

    // Check ignored directories
    const ignoredDir = IGNORED_DIRS.find(dir => filePath.startsWith(dir) || filePath.includes('/' + dir))
    if (ignoredDir) {
      skippedDirs.add(ignoredDir.replace(/\/$/, ''))
      continue
    }

    const filename = filePath.split('/').pop()
    if (IGNORED_FILES.has(filename)) continue

    const ext = '.' + filename.split('.').pop().toLowerCase()
    if (SOURCE_EXTENSIONS.has(ext)) {
      relevantFiles.push(item)
    }
  }

  // Step 4: Fetch raw content of relevant files with bounded concurrency and URL-encoded paths
  let totalChars = 0
  const fileContents = []
  const warnings = []
  let truncated = false

  for (let i = 0; i < relevantFiles.length; i += RAW_FETCH_CONCURRENCY) {
    if (totalChars >= MAX_TOTAL_CHARS) {
      if (!truncated) {
        warnings.push(
          `Context budget reached (~300K tokens). Truncated remaining files starting at "${relevantFiles[i].path}".`
        )
      }
      break
    }

    const batch = relevantFiles.slice(i, i + RAW_FETCH_CONCURRENCY)
    const results = await Promise.all(
      batch.map(async (file) => {
        try {
          const encodedFilePath = encodePathSegments(file.path)
          // raw.githubusercontent.com does not consume GitHub REST API rate limits
          const rawRes = await fetch(
            `https://raw.githubusercontent.com/${encodedOwner}/${encodedRepo}/${encodedBranch}/${encodedFilePath}`,
            { signal: AbortSignal.timeout(8_000) }
          )
          if (!rawRes.ok) return null
          const declaredLen = Number(rawRes.headers.get('content-length') || 0)
          if (declaredLen > MAX_SINGLE_FILE_CHARS * 4) return null
          let text = await rawRes.text()
          if (text.length > MAX_SINGLE_FILE_CHARS) {
            text = text.slice(0, MAX_SINGLE_FILE_CHARS) + '\n\n// [Truncated: File exceeded 60KB limit]'
          }
          return { path: file.path, content: text }
        } catch (err) {
          console.warn(`Could not fetch raw file content for ${file.path}:`, err.message)
          return null
        }
      })
    )

    for (const item of results) {
      if (!item) continue
      if (totalChars >= MAX_TOTAL_CHARS) {
        if (!truncated) {
          warnings.push(
            `Context budget reached (~300K tokens). Truncated remaining files starting at "${item.path}".`
          )
          truncated = true
        }
        break
      }
      totalChars += item.content.length
      fileContents.push(item)
    }
  }

  const fileTreeSummary = tree.map(t => `${t.type === 'tree' ? '📁' : '📄'} ${t.path}`).join('\n')
  const fileContentBlocks = fileContents.length > 0
    ? fileContents.map(f => `=== FILE: ${f.path} ===\n${f.content}\n`).join('\n')
    : '(No readable source files found in repository)'

  // Step 5: Construct prompt for Gemini Helium
  const prompt = `You are a senior software engineering mentor rigorously evaluating a student's actual GitHub repository against their roadmap milestones.

PROJECT DECLARED TECH STACK:
${Array.isArray(finalTechStack) ? finalTechStack.join(', ') : finalTechStack || 'None specified'}

ROADMAP MILESTONES TO VERIFY:
${milestones.map((m, idx) => `Milestone ${idx} (Index: ${idx}):
- Title: ${m.title}
- Description: ${m.description}
- Estimated Timeframe: ${m.estimated_time || 'N/A'}`).join('\n\n')}

REPOSITORY OVERVIEW:
- Repository: ${owner}/${repo}
- Default Branch: ${defaultBranch}
- Total Items in Tree: ${tree.length}
- Relevant Source Files Analyzed: ${fileContents.length}

COMPLETE REPOSITORY FILE TREE:
${fileTreeSummary}

SOURCE CODE IMPLEMENTATION:
${fileContentBlocks}

EVALUATION INSTRUCTIONS:
For each milestone (from index 0 to ${milestones.length - 1}):
1. Determine the status based strictly on concrete evidence in the repository code:
   - "Complete": Substantial, working implementation matching the milestone description is clearly present in the code.
   - "In Progress": Partial implementation exists (e.g. scaffolding, some components/functions, or unfinished logic), but requirements are only partially met.
   - "Not Started": No meaningful code exists for this milestone.
2. In "evidence", list the specific file path(s) (e.g. "src/App.jsx", "package.json") that support your conclusion. If Not Started, return an empty array [].
3. In "notes", provide a clear technical assessment:
   - Cite what code was actually built.
   - Note if any implementation looks buggy, incomplete, or diverges from the declared tech stack.
   - If Not Started, briefly indicate what files/logic would be expected.
4. In "summary", give an encouraging, high-level synthesis of repository progress against the roadmap.

Be precise, objective, and constructive. Return valid JSON matching the schema.`

  const responseSchema = {
    type: 'object',
    properties: {
      milestone_statuses: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            milestone_index: {
              type: 'integer',
              description: '0-based index of the milestone'
            },
            status: {
              type: 'string',
              enum: ['Not Started', 'In Progress', 'Complete'],
              description: 'Verification status of the milestone'
            },
            evidence: {
              type: 'array',
              items: { type: 'string' },
              description: 'List of relevant file paths from the repository that support this status'
            },
            notes: {
              type: 'string',
              description: 'Technical evaluation of completeness, potential bugs, or missing requirements'
            }
          },
          required: ['milestone_index', 'status', 'evidence', 'notes']
        }
      },
      summary: {
        type: 'string',
        description: 'High-level synthesis of repository progress against the roadmap'
      }
    },
    required: ['milestone_statuses']
  }

  // Run code reasoning via @google/genai Interactions API
  let verificationOutput
  let activeModelUsed
  let activeThinkingLevel

  try {
    const { data, modelUsed, thinkingLevel } = await generateStructuredJson({
      model: VERIFY_MODEL,
      input: prompt,
      systemInstruction:
        'You are a senior software engineering mentor evaluating repository evidence against roadmap milestones. Return strictly valid JSON matching the schema.',
      schema: responseSchema,
      thinkingLevel: VERIFY_THINKING_LEVEL,
    })
    verificationOutput = data
    activeModelUsed = modelUsed
    activeThinkingLevel = thinkingLevel
  } catch (err) {
    const rawCode = Number(err?.statusCode || 0)
    const statusCode = [400, 401, 403, 429, 500, 502, 503].includes(rawCode) ? rawCode : 502
    return res.status(statusCode).json({
      error: `Gemini verification failed: ${err?.message || 'No response from model'}`
    })
  }

  // Ensure all milestones have a corresponding entry
  const statusMap = new Map()
  if (Array.isArray(verificationOutput?.milestone_statuses)) {
    for (const item of verificationOutput.milestone_statuses) {
      statusMap.set(item.milestone_index, item)
    }
  }

  const finalStatuses = milestones.map((m, idx) => {
    const existing = statusMap.get(idx)
    if (existing) {
      return {
        milestone_index: idx,
        status: existing.status || 'Not Started',
        evidence: Array.isArray(existing.evidence) ? existing.evidence : [],
        notes: existing.notes || 'No specific notes provided.'
      }
    }
    return {
      milestone_index: idx,
      status: 'Not Started',
      evidence: [],
      notes: 'No matching code evidence found.'
    }
  })

  return res.status(200).json({
    repo: `${owner}/${repo}`,
    branch: defaultBranch,
    milestone_statuses: finalStatuses,
    summary: verificationOutput?.summary || 'Roadmap progress verified.',
    warnings: warnings.length > 0 ? warnings : undefined,
    skippedDirectories: skippedDirs.size > 0 ? Array.from(skippedDirs) : undefined,
    verifiedWith: activeModelUsed,
    thinkingLevel: activeThinkingLevel,
    verifiedAt: new Date().toISOString()
  })
}
