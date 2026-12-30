/**
 * Pure roadmap formatting, sorting, and duplication helpers for the Dashboard.
 */

export function slugifyTitle(title, fallback = 'roadmap') {
  const clean = String(title || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return clean || fallback
}

function getCompletionRatio(roadmap) {
  const milestones = Array.isArray(roadmap?.milestones) ? roadmap.milestones : []
  if (milestones.length === 0) return 0
  const statuses = Array.isArray(roadmap?.verification?.milestone_statuses)
    ? roadmap.verification.milestone_statuses
    : []
  if (statuses.length === 0) return 0
  const done = statuses.filter((s) => {
    const val = String(s?.status || s || '').toLowerCase()
    return val === 'complete' || val === 'completed' || val === 'done'
  }).length
  return done / milestones.length
}

function getTimestampMs(val) {
  if (!val) return 0
  if (typeof val.toMillis === 'function') return val.toMillis()
  if (typeof val.seconds === 'number') return val.seconds * 1000
  const parsed = Date.parse(String(val))
  return Number.isNaN(parsed) ? 0 : parsed
}

export function sortRoadmaps(list, sortKey = 'newest') {
  const copy = [...(Array.isArray(list) ? list : [])]
  switch (sortKey) {
    case 'oldest':
      return copy.sort((a, b) => getTimestampMs(a.createdAt) - getTimestampMs(b.createdAt))
    case 'title':
      return copy.sort((a, b) =>
        String(a.project_title || '').localeCompare(String(b.project_title || ''))
      )
    case 'progress':
      return copy.sort((a, b) => getCompletionRatio(b) - getCompletionRatio(a))
    case 'newest':
    default:
      return copy.sort((a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt))
  }
}

export function getDuplicatePayload(roadmap) {
  const baseTitle = String(roadmap?.project_title || 'Untitled Roadmap').trim()
  const suffix = ' (copy)'
  const nextTitle = `${baseTitle.slice(0, 120 - suffix.length)}${suffix}`
  const omitted = new Set(['id', 'createdAt', 'updatedAt', 'lastVerifiedAt', 'verification'])
  const rest = Object.fromEntries(
    Object.entries(roadmap || {}).filter(([key]) => !omitted.has(key))
  )
  return {
    ...rest,
    project_title: nextTitle,
    description: typeof rest.description === 'string' ? rest.description : '',
    milestones: Array.isArray(rest.milestones) ? rest.milestones : [],
  }
}

export function roadmapToMarkdown(roadmap) {
  const title = roadmap?.project_title || 'Untitled Roadmap'
  const lines = [`# ${title}`]
  if (roadmap?.description) {
    lines.push('', roadmap.description)
  }
  if (roadmap?.why_it_fits) {
    lines.push('', '## Why It Fits', roadmap.why_it_fits)
  }
  if (Array.isArray(roadmap?.tech_stack) && roadmap.tech_stack.length > 0) {
    lines.push('', '## Tech Stack', roadmap.tech_stack.join(', '))
  }
  if (Array.isArray(roadmap?.milestones) && roadmap.milestones.length > 0) {
    lines.push('', '## Milestones')
    const statuses = Array.isArray(roadmap?.verification?.milestone_statuses)
      ? roadmap.verification.milestone_statuses
      : []
    roadmap.milestones.forEach((m, idx) => {
      const statusRaw = String(statuses[idx]?.status || '').toLowerCase()
      const checked = statusRaw === 'complete' || statusRaw === 'completed' || statusRaw === 'done'
      const time = m?.estimated_time ? ` _(${m.estimated_time})_` : ''
      lines.push(`- [${checked ? 'x' : ' '}] **${m?.title || `Milestone ${idx + 1}`}**${time}`)
      if (m?.description) {
        lines.push(`  ${m.description}`)
      }
    })
  }
  return lines.join('\n')
}

export function escapeCsvCell(value) {
  let str = String(value ?? '')
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function isSafeHttpsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false
  try {
    const parsed = new URL(value.trim())
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}
