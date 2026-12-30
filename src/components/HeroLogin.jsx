import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'

const TARGET_TITLE = 'build.it'

export default function HeroLogin({ onProceed, onNavigate, authNotice = '', onDismissNotice }) {
  const { user, signInWithGithub, signOut } = useAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [typedTitle, setTypedTitle] = useState('')
  const [activeModal, setActiveModal] = useState(null)

  const hamburgerRef = useRef(null)

  const signedInUsername =
    user?.reloadUserInfo?.screenName ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'builder'

  // Typing effect on mount
  useEffect(() => {
    let index = 0
    setTypedTitle('')
    const timer = setInterval(() => {
      if (index < TARGET_TITLE.length) {
        setTypedTitle(TARGET_TITLE.slice(0, index + 1))
        index++
      } else {
        clearInterval(timer)
      }
    }, 110)

    return () => clearInterval(timer)
  }, [])

  // Manage body overflow & resize handler for mobile menu
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.classList.add('menu-open')
    } else {
      document.body.classList.remove('menu-open')
    }

    const handleResize = () => {
      if (window.innerWidth >= 901) {
        setMobileMenuOpen(false)
      }
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (activeModal) {
          setActiveModal(null)
        } else if (mobileMenuOpen) {
          setMobileMenuOpen(false)
          hamburgerRef.current?.focus()
        }
      }
    }

    window.addEventListener('resize', handleResize)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.classList.remove('menu-open')
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [mobileMenuOpen, activeModal])

  const toggleMobileMenu = () => setMobileMenuOpen((prev) => !prev)
  const closeMobileMenu = () => setMobileMenuOpen(false)

  const requireLoginModal = (label) => {
    setActiveModal({
      title: 'SIGN IN REQUIRED',
      text: `Sign in with your GitHub account to access ${label}. Every roadmap, verification check, and history snapshot is synced securely to your account.`,
    })
  }

  const handleLinkClick = (section) => {
    closeMobileMenu()
    if (section === 'Dashboard') {
      if (!user) {
        requireLoginModal('your Dashboard')
        return
      }
      onNavigate?.('dashboard')
      return
    }
    if (section === 'Generator') {
      if (!user) {
        requireLoginModal('the Roadmap Generator')
        return
      }
      onNavigate?.('input')
      return
    }
    if (section === 'Get Started') {
      if (user) {
        onProceed?.()
      } else {
        handleProceedGithub()
      }
      return
    }
    setActiveModal({
      title: section.toUpperCase(),
      text: 'build.it scopes tailored engineering project roadmaps based on your stack, skill level, and time budget — then verifies real progress against your public GitHub repository. Sign in with GitHub to save roadmaps and run verifications.',
    })
  }

  // Strictly require GitHub OAuth Sign-In
  const handleProceedGithub = async () => {
    onDismissNotice?.()
    try {
      setIsSigningIn(true)
      await signInWithGithub()
    } catch (err) {
      console.warn('GitHub Sign-in cancelled or failed:', err?.message)
      setActiveModal({
        title: 'GITHUB SIGN-IN REQUIRED',
        text:
          err?.message ||
          'GitHub authentication was cancelled or failed. Sign in with GitHub to access build.it.',
      })
    } finally {
      setIsSigningIn(false)
    }
  }

  const handleSignOut = async () => {
    try {
      await signOut()
    } catch (err) {
      setActiveModal({
        title: 'SIGN OUT ERROR',
        text: err?.message || 'Could not sign out. Please try again.',
      })
    }
  }

  return (
    <div className="hero">
      {/* MEDIA LAYER — exact pure-black luminous prism orb hero background */}
      <div className="hero__media bg-black" aria-hidden="true">
        <img
          src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260806_132328_5f9029c8-218f-4489-82b6-29ff2849920e.png"
          alt=""
          decoding="async"
          className="hero__video select-none"
        />
        <div className="hero__scrim" />
      </div>

      {/* ROW 1: NAVBAR */}
      <header className="navbar">
        <a
          href="#hero"
          className="logo"
          onClick={(e) => {
            e.preventDefault()
            closeMobileMenu()
          }}
        >
          build.it
        </a>

        <div className="nav__cluster">
          <nav className="nav__links" aria-label="Main Navigation">
            <button
              type="button"
              className="nav__link"
              onClick={() => handleLinkClick('How It Works')}
            >
              How It Works
            </button>
            <button
              type="button"
              className="nav__link"
              onClick={() => handleLinkClick('Dashboard')}
            >
              Dashboard
            </button>
            <button
              type="button"
              className="nav__link"
              onClick={() => handleLinkClick('Generator')}
            >
              Generator
            </button>
          </nav>

          <button
            type="button"
            className="nav__cta"
            onClick={() => handleLinkClick('Get Started')}
            disabled={isSigningIn}
          >
            {user ? 'OPEN APP' : isSigningIn ? 'CONNECTING...' : 'SIGN IN'}
          </button>

          <button
            ref={hamburgerRef}
            type="button"
            className={`hamburger ${mobileMenuOpen ? 'hamburger--active' : ''}`}
            onClick={toggleMobileMenu}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobileMenu"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          >
            <span className="hamburger__bar hamburger__bar--1" />
            <span className="hamburger__bar hamburger__bar--2" />
            <span className="hamburger__bar hamburger__bar--3" />
          </button>
        </div>
      </header>

      {/* MOBILE MENU OVERLAY */}
      <div
        id="mobileMenu"
        className={`mobile-menu ${mobileMenuOpen ? 'mobile-menu--open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Site menu"
        aria-hidden={!mobileMenuOpen}
      >
        <button
          type="button"
          className="mobile-menu__item"
          style={{ '--i': 0 }}
          onClick={() => handleLinkClick('How It Works')}
        >
          How It Works
        </button>
        <button
          type="button"
          className="mobile-menu__item"
          style={{ '--i': 1 }}
          onClick={() => handleLinkClick('Dashboard')}
        >
          Dashboard
        </button>
        <button
          type="button"
          className="mobile-menu__item"
          style={{ '--i': 2 }}
          onClick={() => handleLinkClick('Generator')}
        >
          Generator
        </button>
        <button
          type="button"
          className="mobile-menu__cta"
          style={{ '--i': 3 }}
          onClick={() => handleLinkClick('Get Started')}
        >
          {user ? 'OPEN APP' : 'SIGN IN WITH GITHUB'}
        </button>
      </div>

      {/* ROW 2: RIGHT PANEL (MANDATORY GITHUB SIGN-IN) */}
      <main className="hero__body">
        <div className="panel">
          {/* 1) CHIP */}
          <div className="chip">[ AI ROADMAP SCOPER ]</div>

          {/* 2) H1 */}
          <h1 className="hero__h1">
            <span>{typedTitle}</span>
            <span className="hero__h1-cursor" aria-hidden="true" />
          </h1>

          {/* 3) TAGLINE */}
          <p className="hero__tagline">SCOPE A REAL PROJECT. PROVE IT WITH CODE.</p>

          {/* 4) AUTH GATE OR SIGNED-IN STATE */}
          {!user ? (
            <div className="form-container">
              <div className="form">
                {authNotice && (
                  <p
                    role="status"
                    className="success-msg"
                    style={{
                      marginBottom: '6px',
                      fontSize: '11px',
                      color: '#fca5a5',
                      borderLeft: '2px solid #ef4444',
                      paddingLeft: '10px',
                    }}
                  >
                    {authNotice}
                  </p>
                )}

                <p className="success-msg" style={{ fontSize: '12px', marginBottom: '4px' }}>
                  Account required. Sign in with GitHub to generate roadmaps, save progress, and
                  verify repositories.
                </p>

                <button
                  type="button"
                  className="btn btn--solid"
                  onClick={handleProceedGithub}
                  disabled={isSigningIn}
                >
                  {isSigningIn ? 'CONNECTING TO GITHUB...' : 'SIGN IN WITH GITHUB'}
                </button>
              </div>
            </div>
          ) : (
            <div className="success-card success-card--visible">
              <div className="success-badge">
                <svg
                  className="success-badge__icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M20 6L9 17L4 12"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="square"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>SIGNED IN</span>
              </div>

              <h2 className="success-title">READY TO BUILD</h2>

              <p className="success-msg">
                Welcome back, <span className="success-user">@{signedInUsername}</span>. Your
                GitHub account is linked for roadmap scoping and repository verification.
              </p>

              <button
                type="button"
                className="btn btn--solid"
                onClick={() => onProceed?.()}
                style={{ marginTop: '8px' }}
              >
                CONTINUE TO HOMEPAGE
              </button>

              <button
                type="button"
                className="btn btn--ghost"
                onClick={handleSignOut}
                style={{ marginTop: '8px' }}
              >
                SIGN OUT
              </button>
            </div>
          )}
        </div>
      </main>

      {/* ROW 3: LEGAL FOOTER */}
      <footer className="footer">
        <p className="footer__text">
          Using build.it signals that you accept our{' '}
          <a
            href="#privacy-notice"
            className="footer__link"
            onClick={(e) => {
              e.preventDefault()
              setActiveModal({
                title: 'PRIVACY NOTICE',
                text: 'build.it requires GitHub sign-in to keep your roadmaps private under your Firebase account and only reads public repository metadata when you run verification.',
              })
            }}
          >
            Privacy Notice
          </a>{' '}
          and{' '}
          <a
            href="#terms"
            className="footer__link"
            onClick={(e) => {
              e.preventDefault()
              setActiveModal({
                title: 'TERMS OF USE',
                text: 'build.it is an open-source project scoper and GitHub progress verifier. You remain responsible for your repositories and API usage.',
              })
            }}
          >
            Terms of Use
          </a>
          .
        </p>
      </footer>

      {/* INTERACTIVE MODAL */}
      {activeModal && (
        <div
          className="modal-backdrop"
          onClick={() => setActiveModal(null)}
          role="presentation"
        >
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modalTitle"
          >
            <h2 id="modalTitle" className="modal-title">
              {activeModal.title}
            </h2>
            <p className="modal-text">{activeModal.text}</p>

            <button
              type="button"
              className="modal-close"
              onClick={() => setActiveModal(null)}
            >
              CLOSE
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
