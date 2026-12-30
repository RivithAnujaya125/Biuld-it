import { createContext, useContext, useEffect, useState } from 'react'
import {
  signInWithPopup,
  signOut as fbSignOut,
  onAuthStateChanged,
  updateProfile as fbUpdateProfile,
  reload as fbReload,
} from 'firebase/auth'
import { auth, githubProvider, isFirebaseConfigured } from '../lib/firebase'

const AuthContext = createContext({
  user: null,
  loading: true,
  isAuthenticated: false,
  isFirebaseConfigured: false,
  signInWithGithub: async () => {},
  signOut: async () => {},
  updateDisplayName: async () => {},
})

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!auth) {
      setLoading(false)
      return undefined
    }
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser)
      setLoading(false)
    })
    return () => unsubscribe()
  }, [])

  const signInWithGithub = async () => {
    if (!auth || !githubProvider) {
      throw new Error(
        'GitHub sign-in is required and is not configured yet. Set valid VITE_FIREBASE_* values in your environment.'
      )
    }
    try {
      const result = await signInWithPopup(auth, githubProvider)
      return result.user
    } catch (error) {
      const code = error?.code || ''
      if (code === 'auth/api-key-not-valid' || code === 'auth/api-key-not-valid.-please-pass-a-valid-api-key.') {
        throw new Error(
          'Firebase API key is invalid. Update VITE_FIREBASE_API_KEY in your environment and retry.',
          { cause: error }
        )
      }
      if (code === 'auth/popup-closed-by-user') {
        throw new Error('GitHub sign-in popup was closed before completing login.', {
          cause: error,
        })
      }
      console.warn('Error signing in with GitHub:', error?.message || error)
      throw error
    }
  }

  const signOut = async () => {
    try {
      if (auth) await fbSignOut(auth)
    } catch (error) {
      console.error('Error signing out:', error)
      throw error
    }
  }

  // Persist a new display name to the Firebase user profile so every
  // consumer of `user` (dashboard header, greetings) picks it up.
  const updateDisplayName = async (displayName) => {
    const current = auth?.currentUser
    if (!current) {
      throw new Error('You are signed out. Sign in with GitHub to update your profile.')
    }
    const clean = String(displayName ?? '').trim()
    if (!clean) {
      throw new Error('Display name cannot be empty.')
    }
    await fbUpdateProfile(current, { displayName: clean.slice(0, 100) })
    await fbReload(current)
    const fresh = auth.currentUser
    // updateProfile mutates in place without firing onAuthStateChanged,
    // so publish a new object identity (prototype preserved so methods
    // like getIdToken keep working) to trigger a re-render.
    setUser(Object.assign(Object.create(Object.getPrototypeOf(fresh)), fresh))
    return fresh
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        isFirebaseConfigured,
        signInWithGithub,
        signOut,
        updateDisplayName,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export default AuthContext
