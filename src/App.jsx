import { useState, useRef, useLayoutEffect, useEffect } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Loader2, X } from 'lucide-react'
import HeroLogin from './components/HeroLogin'
import HomePage from './pages/HomePage'
import InputForm, { DRAFT_STORAGE_KEY } from './components/InputForm'
import LoadingState from './components/LoadingState'
import ResultsScreen from './components/ResultsScreen'
import SharedProofView from './components/SharedProofView'
import Dashboard from './components/Dashboard'
import { generateRoadmap } from './lib/gemini'
import { decodeSharedProof } from './lib/shareRoadmap'
import { AuthProvider, useAuth } from './context/AuthContext'
import { saveRoadmap } from './lib/roadmaps'
import { formatFirestoreUserMessage, isPermissionDeniedError } from './lib/firebaseErrors'
import { isReducedMotion } from './lib/motion'

gsap.registerPlugin(ScrollTrigger)

const LEGACY_GUEST_KEY = 'buildit_guest_username'
const PROTECTED_VIEWS = new Set(['home', 'input', 'loading', 'results', 'dashboard'])

function viewToHash(viewName) {
  if (viewName === 'input') return '#generator'
  return `#${viewName}`
}

function AppContent() {
  // 'hero' = mandatory GitHub sign-in gate | 'proof' = public read-only shared link
  const [view, setView] = useState('hero') // 'hero' | 'home' | 'input' | 'loading' | 'results' | 'dashboard' | 'proof'
  const [inputInitialStep, setInputInitialStep] = useState(0)
  const [sharedProof, setSharedProof] = useState(null)
  const [inputs, setInputs] = useState(null)
  const [result, setResult] = useState(null)
  const [authNotice, setAuthNotice] = useState('')
  const [pendingView, setPendingView] = useState(null)
  const [error, setError] = useState(null)
  const viewContainerRef = useRef(null)
  const transitionIdRef = useRef(0)
  const resultRef = useRef(null)
  const hasInitializedHashRef = useRef(false)
  const isFirstSyncRef = useRef(true)
  const { user, loading: authLoading } = useAuth()

  useEffect(() => {
    resultRef.current = result
  }, [result])

  // Clear any legacy guest username stored before sign-in enforcement
  useEffect(() => {
    try {
      window.localStorage.removeItem(LEGACY_GUEST_KEY)
    } catch {
      // ignore storage errors
    }
  }, [])

  // Smooth GSAP screen transition helper with stale-transition cancellation
  const transitionTo = (nextView, updateFn) => {
    if (PROTECTED_VIEWS.has(nextView) && !user) {
      setPendingView(nextView)
      setAuthNotice('Sign in with GitHub to access this page.')
      if (view !== 'hero') {
        setView('hero')
      }
      return
    }

    const thisTransitionId = ++transitionIdRef.current
    const container = viewContainerRef.current

    if (container) {
      gsap.killTweensOf(container)
    }

    if (isReducedMotion() || !container) {
      if (container) gsap.set(container, { opacity: 1 })
      if (updateFn) updateFn()
      setView(nextView)
      window.scrollTo(0, 0)
      return
    }

    gsap.to(container, {
      opacity: 0,
      duration: 0.15,
      ease: 'power2.in',
      onComplete: () => {
        if (transitionIdRef.current !== thisTransitionId) return
        if (updateFn) updateFn()
        setView(nextView)
        window.scrollTo(0, 0)
        requestAnimationFrame(() => {
          if (transitionIdRef.current !== thisTransitionId) return
          gsap.fromTo(
            container,
            { opacity: 0 },
            {
              opacity: 1,
              duration: 0.2,
              ease: 'power2.out',
              onComplete: () => {
                if (transitionIdRef.current === thisTransitionId) {
                  ScrollTrigger.refresh()
                }
              },
            }
          )
        })
      },
    })
  }

  // Handle initial hash & live hashchange events
  useEffect(() => {
    const handleHash = () => {
      const rawHash = window.location.hash || ''
      if (rawHash.startsWith('#proof=')) {
        const decoded = decodeSharedProof(rawHash.slice('#proof='.length))
        if (decoded) {
          setSharedProof(decoded)
          setView('proof')
          hasInitializedHashRef.current = true
          return
        }
      }
      const hash = rawHash.replace('#', '')
      let target = null
      if (hash === 'dashboard') target = 'dashboard'
      else if (hash === 'generator' || hash === 'input') target = 'input'
      else if (hash === 'home') target = 'home'
      else if (hash === 'hero') target = 'hero'
      else if (hash === 'results') target = resultRef.current ? 'results' : 'dashboard'

      hasInitializedHashRef.current = true
      if (target && target !== 'hero') {
        setPendingView(target)
      }
    }
    handleHash()
    window.addEventListener('hashchange', handleHash)
    return () => window.removeEventListener('hashchange', handleHash)
  }, [])

  // Enforce sign-in strictly once Firebase auth state finishes loading
  useEffect(() => {
    if (authLoading) return

    if (!user) {
      if (PROTECTED_VIEWS.has(view)) {
        setResult(null)
        setInputs(null)
        setAuthNotice('Sign in with GitHub to access your workspace.')
        setView('hero')
      } else if (pendingView && PROTECTED_VIEWS.has(pendingView)) {
        setAuthNotice('Sign in with GitHub to continue.')
        setView('hero')
      }
      return
    }

    // User just signed in — advance them to their intended page or home
    if (pendingView && PROTECTED_VIEWS.has(pendingView)) {
      const dest = pendingView
      setPendingView(null)
      setAuthNotice('')
      transitionTo(dest)
    } else if (authNotice) {
      setAuthNotice('')
    }
  }, [authLoading, user, view, pendingView]) // eslint-disable-line react-hooks/exhaustive-deps

  // Sync URL hash to active view (never overwrite #proof= deep links on mount)
  useEffect(() => {
    if (isFirstSyncRef.current) {
      isFirstSyncRef.current = false
      return
    }
    if (!hasInitializedHashRef.current || authLoading) return
    const syncHash = (nextView) => {
      if (nextView === 'loading' || nextView === 'proof') return
      if (window.location.hash.startsWith('#proof=')) return
      const target = viewToHash(nextView)
      if (window.location.hash !== target) {
        window.history.replaceState(null, '', target)
      }
    }
    syncHash(view)
  }, [view, authLoading])

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    const id = requestAnimationFrame(() => ScrollTrigger.refresh())
    return () => cancelAnimationFrame(id)
  }, [view])

  const handleGenerate = (formInputs) => {
    if (!user) {
      setPendingView('input')
      setAuthNotice('Sign in with GitHub to generate a roadmap.')
      setView('hero')
      return
    }
    setInputs(formInputs)
    setError(null)
    transitionTo('loading')

    ;(async () => {
      try {
        const data = await generateRoadmap(formInputs)
        try {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY)
        } catch {
          // ignore storage errors
        }
        const fullResult = {
          ...data,
          timeframe_label: formInputs.timeFrame,
          growthFocus: formInputs.growthFocus,
          projectPurpose: formInputs.projectPurpose,
          weeklyHours: formInputs.weeklyHours,
        }
        setResult(fullResult)
        setInputInitialStep(0)
        transitionTo('results')

        try {
          const savedId = await saveRoadmap(user.uid, fullResult)
          if (savedId) {
            setResult((prev) =>
              prev && prev.project_title === fullResult.project_title
                ? { ...prev, id: savedId }
                : prev
            )
          }
        } catch (saveErr) {
          if (isPermissionDeniedError(saveErr)) {
            console.warn(
              'Firestore rules denied saving roadmap:',
              saveErr.firestoreContext || saveErr.message
            )
            setError(formatFirestoreUserMessage(saveErr, 'save your generated roadmap'))
          } else {
            console.warn('Could not save roadmap to Firestore:', saveErr)
          }
        }
      } catch (err) {
        console.error(err)
        setError(err?.message || 'Failed to generate roadmap. Please try again.')
        transitionTo('input', () => setInputInitialStep(4))
      }
    })()
  }

  const handleRegenerate = () => inputs && handleGenerate(inputs)
  const handleAdjust = () => transitionTo('input', () => setInputInitialStep(4))

  // While Firebase verifies persisted session, hold on a clean loader (except public proof links)
  if (authLoading && view !== 'proof') {
    return (
      <div className="min-h-screen bg-[#060709] flex items-center justify-center">
        <div className="flex items-center gap-3 font-mono text-xs text-textMuted">
          <Loader2 size={16} className="animate-spin text-accent" />
          <span>Checking session…</span>
        </div>
      </div>
    )
  }

  // Final render-time guard: never render a protected screen when signed out
  const effectiveView = !user && PROTECTED_VIEWS.has(view) ? 'hero' : view

  return (
    <div className="relative min-h-screen bg-[#060709]">
      <div className="relative z-10">
        <div ref={viewContainerRef} className="w-full">
          {effectiveView === 'hero' && (
            <HeroLogin
              authNotice={authNotice}
              onDismissNotice={() => setAuthNotice('')}
              onProceed={() => transitionTo('home')}
              onNavigate={(targetView) => transitionTo(targetView)}
            />
          )}
          {effectiveView === 'home' && user && (
            <HomePage
              user={user}
              onOpenDashboard={() => transitionTo('dashboard')}
              onGenerate={() => transitionTo('input')}
              onHome={() => transitionTo('hero')}
            />
          )}
          {effectiveView === 'input' && user && (
            <InputForm
              initialStep={inputInitialStep}
              onGenerate={handleGenerate}
              onOpenDashboard={() => transitionTo('dashboard')}
              onBackToHero={() => transitionTo('home')}
            />
          )}
          {effectiveView === 'loading' && user && inputs && <LoadingState inputs={inputs} />}
          {effectiveView === 'results' && user && result && (
            <ResultsScreen
              result={result}
              onRegenerate={handleRegenerate}
              onAdjust={handleAdjust}
              onOpenDashboard={() => transitionTo('dashboard')}
              onBackToHero={() => transitionTo('home')}
              onRoadmapUpdated={(next) => setResult(next)}
              onVerificationSaved={(verification) => {
                setResult((prev) => (prev ? { ...prev, verification } : prev))
              }}
            />
          )}
          {effectiveView === 'proof' && sharedProof && (
            <SharedProofView
              proof={sharedProof}
              onGenerateOwn={() =>
                user ? transitionTo('input', () => setInputInitialStep(0)) : transitionTo('input')
              }
              onOpenDashboard={() => transitionTo('dashboard')}
            />
          )}
          {effectiveView === 'dashboard' && user && (
            <Dashboard
              onNewRoadmap={() => transitionTo('input', () => setInputInitialStep(0))}
              onSelectRoadmap={(selectedRoadmap) => {
                setResult(selectedRoadmap)
                transitionTo('results')
              }}
              onHome={() => transitionTo('home')}
            />
          )}
        </div>
        {error && (
          <div
            role="alert"
            className="fixed bottom-4 right-4 bg-red-950/95 border border-red-700 text-red-200 text-sm px-4 py-3 rounded-md max-w-sm z-50 flex items-start gap-3 shadow-lg"
          >
            <span className="flex-1 leading-relaxed">{error}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setError(null)}
              className="text-red-300 hover:text-white transition-colors shrink-0 mt-0.5 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
