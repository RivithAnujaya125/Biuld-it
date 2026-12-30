/**
 * Pure helpers to track verification snapshots and compute milestone diffs
 * between consecutive repository verification runs.
 */

const STATUS_RANK = {
  'Not Started': 0,
  'In Progress': 1,
  Complete: 2,
}

export const MAX_HISTORY_SNAPSHOTS = 8

export function buildVerificationSnapshot(verificationData, totalMilestones = 0) {
  const statuses = Array.isArray(verificationData?.milestone_statuses)
    ? verificationData.milestone_statuses
    : []
  const completedCount = statuses.filter((s) => s?.status === 'Complete').length
  const inProgressCount = statuses.filter((s) => s?.status === 'In Progress').length
  return {
    repo: String(verificationData?.repo || ''),
    verifiedAt: String(verificationData?.verifiedAt || new Date().toISOString()),
    completedCount,
    inProgressCount,
    totalMilestones: Number(totalMilestones) || statuses.length,
    statuses: statuses.map((s) => ({
      milestone_index: Number(s?.milestone_index) || 0,
      status: s?.status || 'Not Started',
    })),
  }
}

export function appendVerificationHistory(existingHistory, nextSnapshot) {
  const prev = Array.isArray(existingHistory) ? existingHistory : []
  const filtered = prev.filter((item) => item?.verifiedAt !== nextSnapshot.verifiedAt)
  return [nextSnapshot, ...filtered].slice(0, MAX_HISTORY_SNAPSHOTS)
}

export function computeVerificationDiff(previousSnapshot, currentVerification, milestones = []) {
  if (!previousSnapshot || !currentVerification) return null
  const prevStatuses = Array.isArray(previousSnapshot.statuses)
    ? previousSnapshot.statuses
    : Array.isArray(previousSnapshot.milestone_statuses)
      ? previousSnapshot.milestone_statuses
      : []
  const nextStatuses = Array.isArray(currentVerification.milestone_statuses)
    ? currentVerification.milestone_statuses
    : []

  const prevMap = new Map(prevStatuses.map((s) => [Number(s.milestone_index), s.status || 'Not Started']))
  const changes = []
  let completedDelta = 0

  nextStatuses.forEach((entry) => {
    const idx = Number(entry?.milestone_index)
    const before = prevMap.get(idx) || 'Not Started'
    const after = entry?.status || 'Not Started'
    if (before !== after) {
      const title = milestones[idx]?.title || `Milestone ${idx + 1}`
      const direction =
        (STATUS_RANK[after] ?? 0) > (STATUS_RANK[before] ?? 0) ? 'up' : 'down'
      changes.push({ index: idx, title, before, after, direction })
    }
    if (before !== 'Complete' && after === 'Complete') completedDelta += 1
    if (before === 'Complete' && after !== 'Complete') completedDelta -= 1
  })

  return {
    previousRepo: previousSnapshot.repo || '',
    previousVerifiedAt: previousSnapshot.verifiedAt || '',
    completedDelta,
    changes,
  }
}
