/**
 * Stateless, strictly validated shareable roadmap proof link encoder/decoder.
 * Encodes a public read-only snapshot into the URL hash (#proof=...) without
 * exposing any private user account fields or requiring extra database writes.
 */

const MAX_ENCODED_LEN = 12_000
const SAFE_REPO_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9_.-]{0,99})\/[a-zA-Z0-9](?:[a-zA-Z0-9_.-]{0,99})$/

function toStr(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(b64url) {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/')
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

export function encodeSharedProof(roadmap, { manualChecks = {} } = {}) {
  if (!roadmap || typeof roadmap !== 'object') return ''
  const milestones = (Array.isArray(roadmap.milestones) ? roadmap.milestones : [])
    .slice(0, 20)
    .map((m, idx) => {
      const statuses = Array.isArray(roadmap?.verification?.milestone_statuses)
        ? roadmap.verification.milestone_statuses
        : []
      const verifiedStatus = statuses.find((s) => s?.milestone_index === idx)?.status
      const status = manualChecks?.[idx]
        ? 'Complete'
        : verifiedStatus === 'Complete' || verifiedStatus === 'In Progress'
          ? verifiedStatus
          : 'Not Started'
      return {
        t: toStr(m?.title, 120) || `Milestone ${idx + 1}`,
        d: toStr(m?.description, 240),
        e: toStr(m?.estimated_time, 40),
        s: status === 'Complete' ? 2 : status === 'In Progress' ? 1 : 0,
      }
    })

  const rawRepo = toStr(roadmap?.verification?.repo, 200)
  const payload = {
    v: 1,
    t: toStr(roadmap.project_title, 140) || 'Untitled Project',
    d: toStr(roadmap.description, 420),
    w: toStr(roadmap.why_it_fits, 320),
    r: toStr(roadmap.resume_bullet, 240),
    f: toStr(roadmap.timeframe_label, 40),
    k: (Array.isArray(roadmap.tech_stack) ? roadmap.tech_stack : [])
      .filter((x) => typeof x === 'string' && x.trim())
      .slice(0, 16)
      .map((x) => x.trim().slice(0, 40)),
    p: SAFE_REPO_RE.test(rawRepo) ? rawRepo : '',
    m: milestones,
  }

  return toBase64Url(JSON.stringify(payload))
}

export function decodeSharedProof(encoded) {
  if (typeof encoded !== 'string') return null
  const clean = encoded.trim()
  if (!clean || clean.length > MAX_ENCODED_LEN) return null
  if (!/^[a-zA-Z0-9_-]+$/.test(clean)) return null

  try {
    const parsed = JSON.parse(fromBase64Url(clean))
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return null
    const title = toStr(parsed.t, 140)
    if (!title) return null

    const rawMilestones = Array.isArray(parsed.m) ? parsed.m.slice(0, 20) : []
    const milestones = rawMilestones.map((m, idx) => ({
      title: toStr(m?.t, 120) || `Milestone ${idx + 1}`,
      description: toStr(m?.d, 240),
      estimated_time: toStr(m?.e, 40),
    }))
    const milestoneStatuses = rawMilestones.map((m, idx) => ({
      milestone_index: idx,
      status: m?.s === 2 ? 'Complete' : m?.s === 1 ? 'In Progress' : 'Not Started',
    }))

    const rawRepo = toStr(parsed.p, 200)
    const safeRepo = SAFE_REPO_RE.test(rawRepo) ? rawRepo : ''

    return {
      project_title: title,
      description: toStr(parsed.d, 420),
      why_it_fits: toStr(parsed.w, 320),
      resume_bullet: toStr(parsed.r, 240),
      timeframe_label: toStr(parsed.f, 40),
      tech_stack: (Array.isArray(parsed.k) ? parsed.k : [])
        .filter((x) => typeof x === 'string' && x.trim())
        .slice(0, 16)
        .map((x) => x.trim().slice(0, 40)),
      repo: safeRepo,
      milestones,
      milestone_statuses: milestoneStatuses,
    }
  } catch {
    return null
  }
}

export function buildShareUrl(roadmap, options = {}) {
  const encoded = encodeSharedProof(roadmap, options)
  if (!encoded || typeof window === 'undefined') return ''
  return `${window.location.origin}${window.location.pathname}#proof=${encoded}`
}
