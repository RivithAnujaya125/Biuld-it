import test from 'node:test'
import assert from 'node:assert/strict'
import { parseGitHubUrl } from '../api/verify.js'
import { checkRateLimit, getBearerToken } from '../api/_shared.js'
import {
  formatFirestoreUserMessage,
  isPermissionDeniedError,
} from '../src/lib/firebaseErrors.js'
import {
  getDuplicatePayload,
  roadmapToMarkdown,
  slugifyTitle,
  sortRoadmaps,
} from '../src/lib/roadmapActions.js'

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
