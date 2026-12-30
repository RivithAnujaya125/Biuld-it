import { auth } from './firebase'

/**
 * Flatten the grouped stack object into a single string array.
 * Also handles the legacy flat-array format for backwards compat.
 */
export function flattenStack(stack) {
  if (!stack) return []
  if (Array.isArray(stack)) return stack
  return [
    ...(stack.languages || []),
    ...(stack.frameworks || []),
    ...(stack.databases || []),
    ...(stack.cloud || []),
  ].filter(Boolean)
}

/**
 * Require an active Firebase user and return a fresh ID token for API calls.
 */
export async function requireIdToken() {
  const current = auth?.currentUser
  if (!current) {
    throw new Error('Please sign in with GitHub to continue.')
  }
  const token = await current.getIdToken()
  if (!token) {
    throw new Error('Could not verify your session. Please sign in again.')
  }
  return token
}

/**
 * Generate a roadmap via the authenticated /api/generate endpoint.
 * The Gemini API key lives only on the server (GEMINI_API_KEY) and is
 * never exposed to the browser.
 */
export async function generateRoadmap(payload) {
  const token = await requireIdToken()
  const response = await fetch('/api/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || `Generation failed (${response.status})`)
  }
  if (!data || !data.project_title || !Array.isArray(data.milestones) || data.milestones.length === 0) {
    throw new Error('Generated roadmap was incomplete. Please try again.')
  }
  return {
    ...data,
    tech_stack: Array.isArray(data.tech_stack) ? data.tech_stack : [],
  }
}

export async function regenerateMilestone(payload) {
  const token = await requireIdToken()
  const response = await fetch('/api/milestone', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || `Milestone regenerate failed (${response.status})`)
  }
  if (!data?.title || !data?.description) {
    throw new Error('Regenerated milestone was incomplete. Please try again.')
  }
  return data
}
