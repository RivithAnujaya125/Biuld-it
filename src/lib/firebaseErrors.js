export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
})

export function isPermissionDeniedError(err) {
  const code = String(err?.code || '').toLowerCase()
  const msg = String(err?.message || '').toLowerCase()
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    msg.includes('missing or insufficient permissions')
  )
}

export function formatFirestoreUserMessage(err, action = 'access your cloud data') {
  if (isPermissionDeniedError(err)) {
    return `Firestore security rules blocked trying to ${action}. Publish firestore.rules in your Firebase Console to enable cloud sync.`
  }
  const msg = String(err?.message || '')
  if (/client is offline|unavailable|network/i.test(msg)) {
    return `Could not reach Firestore to ${action}. Check your connection and try again.`
  }
  return msg || `Could not ${action}. Please try again.`
}

export function buildFirestoreErrorContext(err, operationType, path, currentUser) {
  return {
    error: err instanceof Error ? err.message : String(err),
    code: err?.code || null,
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid || null,
      email: currentUser?.email || null,
      emailVerified: Boolean(currentUser?.emailVerified),
      isAnonymous: Boolean(currentUser?.isAnonymous),
    },
  }
}
