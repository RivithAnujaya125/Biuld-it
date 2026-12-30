import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { parseGitHubUrl } from '../api/verify.js'
import { authenticate, checkRateLimit, getBearerToken, parseJsonBody } from '../api/_shared.js'
import {
  formatFirestoreUserMessage,
  isPermissionDeniedError,
} from '../src/lib/firebaseErrors.js'
import {
  escapeCsvCell,
  getDuplicatePayload,
  isSafeHttpsUrl,
  roadmapToMarkdown,
  slugifyTitle,
  sortRoadmaps,
} from '../src/lib/roadmapActions.js'
import { buildGitHubIssuesMarkdown, buildStarterReadme } from '../src/lib/roadmapExport.js'
import { decodeSharedProof, encodeSharedProof } from '../src/lib/shareRoadmap.js'
import {
  appendVerificationHistory,
  buildVerificationSnapshot,
  computeVerificationDiff,
} from '../src/lib/progressDiff.js'
import { ROADMAP_TEMPLATES } from '../src/lib/roadmapTemplates.js'

test('parseGitHubUrl accepts full HTTPS URLs and owner/repo shorthand', () => {
  assert.deepEqual(parseGitHubUrl('https://github.com/octocat/hello-world'), {
    owner: 'octocat',
    repo: 'hello-world',
  })
  assert.deepEqual(parseGitHubUrl('https://github.com/octocat/hello-world.git/'), {
    owner: 'octocat',
    repo: 'hello-world',
  })
  assert.deepEqual(parseGitHubUrl('octocat/hello_world.js'), {
    owner: 'octocat',
    repo: 'hello_world.js',
  })
})

test('parseGitHubUrl rejects invalid or unsafe inputs', () => {
  assert.equal(parseGitHubUrl(''), null)
  assert.equal(parseGitHubUrl(null), null)
  assert.equal(parseGitHubUrl('../etc/passwd'), null)
  assert.equal(parseGitHubUrl('https://github.com/.hidden/repo'), null)
  assert.equal(parseGitHubUrl('https://github.com/bad owner/repo'), null)
  assert.equal(parseGitHubUrl('only-one-segment'), null)
})

test('getBearerToken parses valid Authorization headers', () => {
  assert.equal(
    getBearerToken({ headers: { authorization: 'Bearer abc.def.ghi' } }),
    'abc.def.ghi'
  )
  assert.equal(getBearerToken({ headers: { Authorization: 'bearer token123' } }), 'token123')
  assert.equal(getBearerToken({ headers: { authorization: 'Basic xyz' } }), null)
  assert.equal(getBearerToken({ headers: {} }), null)
})

test('checkRateLimit enforces per-IP limits within window', () => {
  const req = { headers: { 'x-forwarded-for': '203.0.113.42' } }
  const r1 = checkRateLimit(req, { limit: 2, windowMs: 60_000 })
  const r2 = checkRateLimit(req, { limit: 2, windowMs: 60_000 })
  const r3 = checkRateLimit(req, { limit: 2, windowMs: 60_000 })
  assert.equal(r1.allowed, true)
  assert.equal(r2.allowed, true)
  assert.equal(r3.allowed, false)
  assert.equal(r3.remaining, 0)
})

test('isPermissionDeniedError detects Firebase permission denials', () => {
  assert.equal(isPermissionDeniedError({ code: 'permission-denied' }), true)
  assert.equal(isPermissionDeniedError({ code: 'firestore/permission-denied' }), true)
  assert.equal(
    isPermissionDeniedError(new Error('FirebaseError: Missing or insufficient permissions.')),
    true
  )
  assert.equal(isPermissionDeniedError({ code: 'unavailable', message: 'offline' }), false)
  assert.equal(isPermissionDeniedError(null), false)
})

test('formatFirestoreUserMessage returns actionable guidance for rule denials', () => {
  const msg = formatFirestoreUserMessage(
    { code: 'permission-denied', message: 'Missing or insufficient permissions.' },
    'load your saved roadmaps'
  )
  assert.match(msg, /firestore\.rules/i)
  assert.match(msg, /load your saved roadmaps/i)
  const offline = formatFirestoreUserMessage(
    new Error('Failed to get document because the client is offline.'),
    'save your profile'
  )
  assert.match(offline, /Could not reach Firestore/i)
})

test('slugifyTitle produces clean lowercase filenames', () => {
  assert.equal(slugifyTitle('DevLog — Markdown Journal!'), 'devlog-markdown-journal')
  assert.equal(slugifyTitle(''), 'roadmap')
})

test('sortRoadmaps orders by title, oldest, and completion progress', () => {
  const items = [
    {
      project_title: 'Zeta',
      createdAt: '2026-02-01T00:00:00Z',
      milestones: [{ title: 'M1' }, { title: 'M2' }],
      verification: { milestone_statuses: [{ status: 'Complete' }, { status: 'Complete' }] },
    },
    {
      project_title: 'Alpha',
      createdAt: '2026-01-01T00:00:00Z',
      milestones: [{ title: 'M1' }, { title: 'M2' }],
      verification: { milestone_statuses: [] },
    },
  ]
  assert.deepEqual(
    sortRoadmaps(items, 'title').map((r) => r.project_title),
    ['Alpha', 'Zeta']
  )
  assert.deepEqual(
    sortRoadmaps(items, 'oldest').map((r) => r.project_title),
    ['Alpha', 'Zeta']
  )
  assert.deepEqual(
    sortRoadmaps(items, 'progress').map((r) => r.project_title),
    ['Zeta', 'Alpha']
  )
})

test('getDuplicatePayload strips ids and timestamps and appends copy suffix', () => {
  const dup = getDuplicatePayload({
    id: 'abc123',
    project_title: 'CLI Tool',
    description: 'Build a CLI',
    createdAt: { seconds: 10 },
    verification: { repo: 'user/repo' },
    milestones: [{ title: 'Init' }],
  })
  assert.equal(dup.project_title, 'CLI Tool (copy)')
  assert.equal('id' in dup, false)
  assert.equal('createdAt' in dup, false)
  assert.equal('verification' in dup, false)
})

test('roadmapToMarkdown formats checked milestones cleanly', () => {
  const md = roadmapToMarkdown({
    project_title: 'DevLog',
    description: 'A journal',
    tech_stack: ['React', 'Tailwind'],
    milestones: [
      { title: 'Editor', estimated_time: '2 days', description: 'Write markdown' },
      { title: 'Export', estimated_time: '1 day' },
    ],
    verification: { milestone_statuses: [{ status: 'Complete' }, { status: 'Not Started' }] },
  })
  assert.match(md, /# DevLog/)
  assert.match(md, /- \[x\] \*\*Editor\*\* _\(2 days\)_/)
  assert.match(md, /- \[ \] \*\*Export\*\* _\(1 day\)_/)
})

test('escapeCsvCell neutralizes spreadsheet formula prefixes and quotes delimiters', () => {
  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"')
  assert.equal(escapeCsvCell('+1+2'), "'+1+2")
  assert.equal(escapeCsvCell('@SUM(A1)'), "'@SUM(A1)")
  assert.equal(escapeCsvCell('Normal, Title'), '"Normal, Title"')
  assert.equal(escapeCsvCell('Simple'), 'Simple')
})

test('isSafeHttpsUrl allows only https URLs', () => {
  assert.equal(isSafeHttpsUrl('https://avatars.githubusercontent.com/u/1?v=4'), true)
  assert.equal(isSafeHttpsUrl('http://example.com/a.png'), false)
  assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false)
  assert.equal(isSafeHttpsUrl('data:image/svg+xml,<svg/>'), false)
  assert.equal(isSafeHttpsUrl(''), false)
})

test('parseJsonBody rejects oversized payloads with statusCode 413', async () => {
  const big = 'a'.repeat(300)
  await assert.rejects(
    () => parseJsonBody({ body: JSON.stringify({ x: big }) }, { maxBytes: 100 }),
    (err) => err?.statusCode === 413
  )
})

test('checkRateLimit isolates buckets by scope', () => {
  const req = { headers: { 'x-real-ip': '198.51.100.7' } }
  assert.equal(checkRateLimit(req, { limit: 1, scope: 'generate' }).allowed, true)
  assert.equal(checkRateLimit(req, { limit: 1, scope: 'generate' }).allowed, false)
  assert.equal(checkRateLimit(req, { limit: 1, scope: 'verify' }).allowed, true)
})

test('ROADMAP_TEMPLATES provides valid quick-start presets', () => {
  assert.ok(ROADMAP_TEMPLATES.length >= 4)
  for (const tpl of ROADMAP_TEMPLATES) {
    assert.ok(tpl.id && tpl.label && tpl.values.goal && tpl.values.timeFrame)
  }
})

test('buildStarterReadme and buildGitHubIssuesMarkdown include manual checks and notes', () => {
  const roadmap = {
    project_title: 'CachePulse',
    description: 'CLI cache inspector',
    tech_stack: ['TypeScript', 'Node.js'],
    milestones: [
      { title: 'Parser', description: 'Read cache files', estimated_time: 'Day 1' },
      { title: 'Report', description: 'Print stats', estimated_time: 'Day 2' },
    ],
  }
  const readme = buildStarterReadme(roadmap, {
    manualChecks: { 0: true },
    notes: { 0: 'Used streaming reader' },
  })
  assert.match(readme, /# CachePulse/)
  assert.match(readme, /1\/2 Complete/)
  assert.match(readme, /- \[x\] \*\*Parser\*\*/)
  assert.match(readme, /Used streaming reader/)

  const issues = buildGitHubIssuesMarkdown(roadmap)
  assert.match(issues, /## Issue 1: Parser/)
  assert.match(issues, /## Issue 2: Report/)
})

test('encodeSharedProof and decodeSharedProof round-trip safely and reject bad input', () => {
  const encoded = encodeSharedProof(
    {
      project_title: 'LogSift',
      description: 'Fast log viewer',
      tech_stack: ['React', 'TypeScript'],
      verification: {
        repo: 'octocat/logsift',
        milestone_statuses: [{ milestone_index: 0, status: 'Complete' }],
      },
      milestones: [{ title: 'Parser', description: 'Stream NDJSON', estimated_time: 'Day 1 - 2' }],
    },
    { manualChecks: {} }
  )
  const decoded = decodeSharedProof(encoded)
  assert.equal(decoded.project_title, 'LogSift')
  assert.equal(decoded.repo, 'octocat/logsift')
  assert.equal(decoded.milestone_statuses[0].status, 'Complete')
  assert.equal(decodeSharedProof('not-valid!!!'), null)
  assert.equal(decodeSharedProof('a'.repeat(13_000)), null)
})

test('computeVerificationDiff detects milestone progressions and history caps cleanly', () => {
  const milestones = [{ title: 'Setup' }, { title: 'Core' }]
  const prev = buildVerificationSnapshot(
    {
      repo: 'octocat/demo',
      verifiedAt: '2026-12-01T00:00:00Z',
      milestone_statuses: [
        { milestone_index: 0, status: 'In Progress' },
        { milestone_index: 1, status: 'Not Started' },
      ],
    },
    2
  )
  const next = {
    repo: 'octocat/demo',
    verifiedAt: '2026-12-02T00:00:00Z',
    milestone_statuses: [
      { milestone_index: 0, status: 'Complete' },
      { milestone_index: 1, status: 'In Progress' },
    ],
  }
  const diff = computeVerificationDiff(prev, next, milestones)
  assert.equal(diff.completedDelta, 1)
  assert.equal(diff.changes.length, 2)
  assert.equal(diff.changes[0].after, 'Complete')

  let hist = []
  for (let i = 0; i < 12; i++) {
    hist = appendVerificationHistory(hist, { verifiedAt: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z` })
  }
  assert.equal(hist.length, 8)
})

test('authenticate rejects missing or invalid tokens with 401 by default', async () => {
  const makeRes = () => {
    const out = { statusCode: 200, body: null }
    out.status = (code) => {
      out.statusCode = code
      return out
    }
    out.json = (data) => {
      out.body = data
      return out
    }
    return out
  }

  const resMissing = makeRes()
  const authMissing = await authenticate({ headers: {} }, resMissing)
  assert.equal(authMissing, null)
  assert.equal(resMissing.statusCode, 401)
  assert.match(resMissing.body.error, /Authentication required/i)

  const resBad = makeRes()
  const authBad = await authenticate({ headers: { authorization: 'Bearer not-a-jwt' } }, resBad)
  assert.equal(authBad, null)
  assert.equal(resBad.statusCode, 401)
})

test('checkRateLimit supports per-account subjectKey across different IPs', () => {
  const reqIp1 = { headers: { 'x-real-ip': '203.0.113.10' } }
  const reqIp2 = { headers: { 'x-real-ip': '198.51.100.20' } }
  assert.equal(
    checkRateLimit(reqIp1, { limit: 1, scope: 'uid-test', subjectKey: 'user-abc' }).allowed,
    true
  )
  assert.equal(
    checkRateLimit(reqIp2, { limit: 1, scope: 'uid-test', subjectKey: 'user-abc' }).allowed,
    false
  )
  assert.equal(
    checkRateLimit(reqIp2, { limit: 1, scope: 'uid-test', subjectKey: 'user-xyz' }).allowed,
    true
  )
})

test('security config invariants hold for firestore.rules, vercel.json, and vite.config.js', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8')
  assert.match(rules, /allow read, write: if false;/)
  assert.match(rules, /match \/users\/\{userId\}/)
  assert.match(rules, /allow list: if false;/)
  assert.match(rules, /isOwner\(userId\)/)
  assert.match(rules, /request\.time/)

  const vercel = JSON.parse(fs.readFileSync('vercel.json', 'utf8'))
  const globalHeaders = vercel.headers.find((h) => h.source === '/(.*)')?.headers || []
  const byKey = Object.fromEntries(globalHeaders.map((h) => [h.key, h.value]))
  assert.equal(byKey['X-Content-Type-Options'], 'nosniff')
  assert.equal(byKey['X-Frame-Options'], 'DENY')
  assert.match(byKey['Strict-Transport-Security'] || '', /max-age=/)
  assert.match(byKey['Content-Security-Policy'] || '', /frame-ancestors 'none'/)

  const viteCfg = fs.readFileSync('vite.config.js', 'utf8')
  assert.match(viteCfg, /server\.js/)
  assert.match(viteCfg, /package\.json/)
  assert.match(viteCfg, /firestore\.rules/)
})


