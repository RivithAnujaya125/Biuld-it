import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { auth, db } from './firebase'
import { OperationType, buildFirestoreErrorContext } from './firebaseErrors'

/**
 * Extra profile fields that don't fit in the Firebase Auth user record
 * (e.g. phone) live on the user document at /users/{userId}.
 * Display name itself is stored in Firebase Auth — see
 * updateDisplayName in context/AuthContext.jsx.
 */

function attachFirestoreMeta(err, operationType, path) {
  if (err && typeof err === 'object') {
    err.firestoreContext = buildFirestoreErrorContext(err, operationType, path, auth?.currentUser)
  }
  return err
}

export async function getUserProfile(userId) {
  if (!userId) {
    throw new Error('User ID is required to load profile.')
  }
  if (!db) return null
  const path = `users/${userId}`
  try {
    const snap = await getDoc(doc(db, 'users', userId))
    if (!snap.exists()) return null
    const data = snap.data()
    return {
      phone: typeof data.phone === 'string' ? data.phone : '',
      updatedAt: data.updatedAt ?? null,
    }
  } catch (err) {
    throw attachFirestoreMeta(err, OperationType.GET, path)
  }
}

export async function saveUserProfile(userId, { phone }) {
  if (!userId) {
    throw new Error('User ID is required to save profile.')
  }
  if (!db) {
    throw new Error('Firestore is not configured. Set VITE_FIREBASE_* env vars to save profile.')
  }
  const cleanPhone = String(phone ?? '').trim().slice(0, 30)
  if (cleanPhone && !/^[+()\-.\s\d]{7,30}$/.test(cleanPhone)) {
    throw new Error('Enter a valid phone number, or leave it blank.')
  }
  const path = `users/${userId}`
  try {
    await setDoc(
      doc(db, 'users', userId),
      { phone: cleanPhone, updatedAt: serverTimestamp() },
      { merge: true }
    )
    return cleanPhone
  } catch (err) {
    throw attachFirestoreMeta(err, OperationType.WRITE, path)
  }
}
