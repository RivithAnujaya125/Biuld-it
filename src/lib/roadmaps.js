import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  orderBy,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import { OperationType, buildFirestoreErrorContext } from './firebaseErrors'

/**
 * Removes undefined values so Firestore updates never fail on optional fields.
 */
function stripUndefined(obj) {
  return Object.fromEntries(
    Object.entries(obj).filter(([, value]) => value !== undefined)
  )
}

function attachFirestoreMeta(err, operationType, path) {
  if (err && typeof err === 'object') {
    err.firestoreContext = buildFirestoreErrorContext(err, operationType, path, auth?.currentUser)
  }
  return err
}

/**
 * Writes a roadmap to /users/{userId}/roadmaps/{auto-id} with createdAt timestamp
 * @param {string} userId - Firebase Auth user UID
 * @param {object} roadmapData - Roadmap specification data
 * @returns {Promise<string>} The created document ID
 */
export async function saveRoadmap(userId, roadmapData) {
  if (!userId) {
    throw new Error('User ID is required to save roadmap.')
  }

  if (!db) {
    throw new Error('Firestore is not configured. Set VITE_FIREBASE_* env vars to save roadmaps.')
  }

  const path = `users/${userId}/roadmaps`
  try {
    const roadmapsRef = collection(db, 'users', userId, 'roadmaps')
    const docRef = await addDoc(roadmapsRef, {
      ...stripUndefined(roadmapData),
      createdAt: serverTimestamp(),
    })
    return docRef.id
  } catch (err) {
    throw attachFirestoreMeta(err, OperationType.CREATE, path)
  }
}

/**
 * Persists repository verification results on an existing roadmap document.
 * @param {string} userId - Firebase Auth user UID
 * @param {string} roadmapId - Firestore document ID
 * @param {object} verificationData - Verification payload returned by /api/verify
 */
export async function saveRoadmapVerification(userId, roadmapId, verificationData) {
  if (!userId || !roadmapId) return false
  if (!db) return false

  const path = `users/${userId}/roadmaps/${roadmapId}`
  try {
    const roadmapRef = doc(db, 'users', userId, 'roadmaps', roadmapId)
    await updateDoc(roadmapRef, {
      verification: stripUndefined({
        repo: verificationData.repo,
        branch: verificationData.branch,
        milestone_statuses: Array.isArray(verificationData.milestone_statuses)
          ? verificationData.milestone_statuses
          : [],
        summary: verificationData.summary || '',
        warnings: verificationData.warnings,
        skippedDirectories: verificationData.skippedDirectories,
        verifiedWith: verificationData.verifiedWith,
        thinkingLevel: verificationData.thinkingLevel,
        verifiedAt: verificationData.verifiedAt || new Date().toISOString(),
        history: Array.isArray(verificationData.history) ? verificationData.history.slice(0, 8) : undefined,
      }),
      lastVerifiedAt: serverTimestamp(),
    })
    return true
  } catch (err) {
    throw attachFirestoreMeta(err, OperationType.UPDATE, path)
  }
}

/**
 * Reads saved roadmaps under /users/{userId}/roadmaps, ordered by createdAt descending
 * @param {string} userId - Firebase Auth user UID
 * @returns {Promise<Array>} Array of roadmap objects with document IDs
 */
export async function getUserRoadmaps(userId) {
  if (!userId) {
    throw new Error('User ID is required to fetch roadmaps.')
  }

  if (!db) {
    return []
  }

  const path = `users/${userId}/roadmaps`
  try {
    const roadmapsRef = collection(db, 'users', userId, 'roadmaps')
    const q = query(roadmapsRef, orderBy('createdAt', 'desc'), limit(100))
    const querySnapshot = await getDocs(q)

    return querySnapshot.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }))
  } catch (err) {
    throw attachFirestoreMeta(err, OperationType.LIST, path)
  }
}

/**
 * Updates the title of a saved roadmap.
 */
export async function renameRoadmap(userId, roadmapId, nextTitle) {
  if (!userId || !roadmapId) {
    throw new Error('User ID and roadmap ID are required.')
  }
  if (!db) {
    throw new Error('Firestore is not configured. Set VITE_FIREBASE_* env vars to rename roadmaps.')
  }
  const cleanTitle = String(nextTitle ?? '').trim().slice(0, 120)
  if (!cleanTitle) {
    throw new Error('Roadmap title cannot be empty.')
  }
  const path = `users/${userId}/roadmaps/${roadmapId}`
  try {
    const roadmapRef = doc(db, 'users', userId, 'roadmaps', roadmapId)
    await updateDoc(roadmapRef, {
      project_title: cleanTitle,
      updatedAt: serverTimestamp(),
    })
    return cleanTitle
  } catch (err) {
    throw attachFirestoreMeta(err, OperationType.UPDATE, path)
  }
}

/**
 * Deletes a saved roadmap document for the authenticated user.
 */
export async function deleteRoadmap(userId, roadmapId) {
  if (!userId || !roadmapId) {
    throw new Error('User ID and roadmap ID are required.')
  }
  if (!db) {
    throw new Error('Firestore is not configured. Set VITE_FIREBASE_* env vars to delete roadmaps.')
  }
  const path = `users/${userId}/roadmaps/${roadmapId}`
  try {
    await deleteDoc(doc(db, 'users', userId, 'roadmaps', roadmapId))
    return true
  } catch (err) {
    throw attachFirestoreMeta(err, OperationType.DELETE, path)
  }
}
