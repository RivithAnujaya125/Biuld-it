import {
  setCors,
  polyfillRes,
  parseJsonBody,
  checkRateLimit,
  authenticate,
  stripControlChars,
} from './_shared.js'
import { generateStructuredJson, DEFAULT_MODEL } from './_gemini.js'

const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    description: { type: 'string' },
    estimated_time: { type: 'string' },
  },
  required: ['title', 'description', 'estimated_time'],
}

const DIRECTIONS = {
  easier: 'Make this milestone simpler, smaller in scope, and faster to finish while keeping it genuinely demoable.',
  harder: 'Make this milestone deeper and more technically challenging, adding real engineering rigor (edge cases, performance, testing, or architecture).',
  alternative: 'Propose a fresh, distinct alternative milestone that achieves the same stage of the project using a different technical angle.',
}

function clamp(v, max = 600) {
  if (typeof v !== 'string') return ''
  return stripControlChars(v).trim().slice(0, max)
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

  const rl = checkRateLimit(req, { limit: 30, windowMs: 60_000, scope: 'milestone' })
  res.setHeader('X-RateLimit-Remaining', String(rl.remaining))
  if (!rl.allowed) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute and retry.' })
  }

  const auth = await authenticate(req, res, { mode: 'required' })
  if (!auth) return

  if (auth.uid) {
    const userRl = checkRateLimit(req, {
      limit: 25,
      windowMs: 60_000,
      scope: 'milestone-uid',
      subjectKey: auth.uid,
    })
    res.setHeader('X-RateLimit-Remaining', String(userRl.remaining))
    if (!userRl.allowed) {
      return res.status(429).json({ error: 'Too many requests for this account. Please wait a minute and retry.' })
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

  const { projectTitle, description, techStack, milestone, direction = 'alternative', allTitles = [] } = body || {}
  const cleanProject = clamp(projectTitle, 160)
  const cleanDesc = clamp(description, 1000)
  const currentTitle = clamp(milestone?.title, 160)
  const currentDesc = clamp(milestone?.description, 1000)
  const currentTime = clamp(milestone?.estimated_time, 60)

  if (!cleanProject || !currentTitle) {
    return res.status(400).json({ error: 'Project title and current milestone title are required.' })
  }

  const mode = Object.hasOwn(DIRECTIONS, direction) ? direction : 'alternative'
  const stackList = (Array.isArray(techStack) ? techStack : [])
    .slice(0, 25)
    .map((s) => clamp(s, 50))
    .filter(Boolean)
  const otherTitles = (Array.isArray(allTitles) ? allTitles : [])
    .slice(0, 25)
    .map((t) => clamp(t, 120))
    .filter(Boolean)

  const prompt = `Rewrite ONE single milestone inside a software project roadmap.

Project: ${cleanProject}
Project Summary: ${cleanDesc || 'Not provided'}
Tech Stack: ${stackList.join(', ') || 'General'}
Other milestones in this roadmap (avoid duplicating these): ${otherTitles.join(' | ') || 'None'}

Current milestone to replace:
- Title: ${currentTitle}
- Description: ${currentDesc || 'None'}
- Estimated time: ${currentTime || 'Day 1 - 2'}

Instruction: ${DIRECTIONS[mode]}

Keep "estimated_time" concise (e.g. "Day 3 - 4" or "2-3 hrs"). Return ONLY valid JSON matching the schema.`

  try {
    const { data } = await generateStructuredJson({
      model: DEFAULT_MODEL,
      input: prompt,
      systemInstruction:
        'You are a pragmatic technical mentor rewriting a single milestone. Return strictly valid JSON matching the schema.',
      schema: SCHEMA,
      thinkingLevel: 'low',
    })
    if (!data?.title || !data?.description) {
      return res.status(502).json({ error: 'Regenerated milestone was incomplete. Please retry.' })
    }
    return res.status(200).json({
      title: clamp(data.title, 160),
      description: clamp(data.description, 1000),
      estimated_time: clamp(data.estimated_time, 60) || currentTime || 'TBD',
    })
  } catch (err) {
    const rawCode = Number(err?.statusCode || 0)
    const statusCode = [400, 401, 403, 429, 500, 502, 503].includes(rawCode) ? rawCode : 502
    return res.status(statusCode).json({
      error: err?.message || 'Could not regenerate milestone.',
    })
  }
}
