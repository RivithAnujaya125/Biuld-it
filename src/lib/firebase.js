import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth, GithubAuthProvider } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

function isConfiguredValue(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed) return false
  if (/^(your_|placeholder|replace|changeme|xxx|todo)/i.test(trimmed)) return false
  return true
}

const isFirebaseConfigured = Boolean(
  isConfiguredValue(firebaseConfig.apiKey) &&
  firebaseConfig.apiKey.trim().startsWith('AIza') &&
  firebaseConfig.apiKey.trim().length >= 20 &&
  isConfiguredValue(firebaseConfig.projectId)
)

let app = null
let auth = null
let githubProvider = null
let db = null

if (isFirebaseConfigured) {
  try {
    // Initialize Firebase without analytics/measurementId for optimal bundle size
    app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)
    auth = getAuth(app)
    githubProvider = new GithubAuthProvider()
    db = getFirestore(app)
  } catch (err) {
    console.warn('Firebase initialization failed — running without cloud persistence:', err.message)
    app = null
    auth = null
    githubProvider = null
    db = null
  }
} else {
  console.warn('Firebase env vars not set — running in local preview mode.')
}

export { auth, githubProvider, db, isFirebaseConfigured }
export default app
