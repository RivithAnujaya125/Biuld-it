import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  BrainCircuit,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleCheck,
  Clock,
  CodeXml,
  FolderGit2,
  GitPullRequest,
  History,
  LayoutDashboard,
  Lightbulb,
  SlidersHorizontal,
} from 'lucide-react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { createScope, createTimeline, stagger } from 'animejs'
import Brand from '../components/Brand'
import HeroScene3D from '../components/HeroScene3D'
import { ContainerScroll } from '../components/ui/container-scroll-animation'

gsap.registerPlugin(ScrollTrigger)

const steps = [
  {
    icon: SlidersHorizontal,
    title: "Tell us where you're at",
    description: 'Your skill level, stack, career goal, and how much time you have.',
  },
  {
    icon: Lightbulb,
    title: 'Get a real, scoped project',
    description: 'Gemini generates one specific project with a milestone-by-milestone breakdown.',
  },
  {
    icon: CircleCheck,
    title: 'Build it, then prove it',
    description: 'Connect your repo and build.it verifies progress milestone by milestone.',
  },
]

const features = [
  {
    icon: BrainCircuit,
    title: 'AI that actually reasons',
    description: 'Powered by Gemini Helium with structured reasoning, not a generic prompt wrapper.',
  },
  {
    icon: GitPullRequest,
    title: 'Real GitHub verification',
    description: 'We check your actual code against your roadmap.',
  },
  {
    icon: History,
    title: 'Your dashboard, your history',
    description: 'Every roadmap you generate and verify, tracked in one place.',
  },
  {
    icon: CodeXml,
    title: 'Open source, always',
    description: 'No paywalls, no tiers. Self-hosted and transparent by design.',
  },
]

const heroPillars = [
  { id: 'how-it-works', label: '01. Scope', sub: 'Tailored spec' },
  { id: 'toolkit', label: '02. Build', sub: 'AI + milestones' },
  { id: 'preview', label: '03. Verify', sub: 'GitHub checked' },
]

/* Sample roadmap illustrating the real ResultsScreen UI shape.
   Explicitly labeled as a sample — never a metric or testimonial. */
const SAMPLE_MILESTONES = [
  { title: 'Markdown editor + local persistence', time: '3 days', status: 'Complete' },
  { title: 'Project tags + filtering', time: '3 days', status: 'Complete' },
  { title: 'Weekly timeline view', time: '4 days', status: 'In Progress' },
  { title: 'Export + polish', time: '4 days', status: 'Not Started' },
]
const SAMPLE_STACK = ['React', 'TypeScript', 'Tailwind CSS', 'localStorage']

const primaryButtonClass =
  'inline-flex items-center justify-center gap-2.5 rounded-full bg-accent px-5 py-2.5 font-mono text-xs font-semibold text-[#060709] transition duration-200 hover:bg-white hover:shadow-[0_10px_32px_-10px_rgba(237,237,235,0.38)] focus-visible:outline-accent whitespace-nowrap shrink-0'

const FRAME_BEZEL_COLOR = '#060709'

/**
 * Concave SVG fillet used to sculpt smooth inverted corners
 * where the top-right and bottom-left notch cutouts meet the
 * outer rounded hero frame.
 */
function CornerFillet({ className = '', rotate = false }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 28"
      className={`pointer-events-none h-7 w-7 ${rotate ? 'rotate-180' : ''} ${className}`}
      fill="none"
    >
      <path d="M0 0 H28 V28 A28 28 0 0 0 0 0 Z" fill={FRAME_BEZEL_COLOR} />
      <path
        d="M0 0.5 A27.5 27.5 0 0 1 27.5 28"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1"
      />
    </svg>
  )
}

function tiltCard(event) {
  if (
    event.pointerType !== 'mouse' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return
  }
  const bounds = event.currentTarget.getBoundingClientRect()
  gsap.to(event.currentTarget, {
    rotationY: ((event.clientX - bounds.left) / bounds.width - 0.5) * 8,
    rotationX: -((event.clientY - bounds.top) / bounds.height - 0.5) * 8,
    transformPerspective: 1000,
    duration: 0.35,
    overwrite: 'auto',
    ease: 'power2.out',
  })
}

function resetCard(event) {
  gsap.to(event.currentTarget, {
    rotationX: 0,
    rotationY: 0,
    duration: 0.5,
    overwrite: 'auto',
    ease: 'power2.out',
  })
}

function RoadmapBackground({ children, className = '' }) {
  return <div className={`relative z-10 w-full bg-transparent ${className}`}>{children}</div>
}

export { RoadmapBackground }

function displayNameFor(user, guestUsername) {
  if (user) {
    return (
      user.reloadUserInfo?.screenName ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'builder'
    )
  }
  return guestUsername || 'builder'
}

function SampleRoadmapPreview() {
  return (
    <div aria-label="Sample roadmap preview" className="flex flex-col gap-5 text-left">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 font-mono text-[11px] text-textMuted">
          <span className="font-semibold text-accent">Recommended Specification</span>
          <span aria-hidden="true">·</span>
          <span>Sample roadmap</span>
        </div>
        <p className="text-xl font-extrabold leading-snug text-textPrimary sm:text-2xl">
          DevLog — a markdown journal for ship logs
        </p>
        <p className="text-sm text-textMuted">
          Write daily ship logs in markdown, tag them by project, and review a weekly timeline of
          what you built.
        </p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border border-accent/40 bg-accent/[0.04] p-4">
        <div className="flex items-center gap-2">
          <Lightbulb size={14} className="text-accent" />
          <span className="text-[13px] font-bold text-accent">Why this fits your profile</span>
        </div>
        <p className="text-[13px] leading-relaxed text-textMuted">
          Frontend focus, 2-week window, Frontend Role goal: one scoped shippable app with visible
          UI progress every milestone.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-textMuted">Project Tech Stack</span>
        <div className="flex flex-wrap gap-2 text-xs font-mono text-accent">
          {SAMPLE_STACK.map((tech, idx) => (
            <span key={tech} className="inline-flex items-center gap-2">
              {idx > 0 && (
                <span aria-hidden="true" className="text-textFaint">
                  /
                </span>
              )}
              <span>{tech}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="h-px bg-border" />
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-textMuted">
            Milestone Execution Breakdown
          </span>
          <span className="font-mono text-[11px] text-textFaint tabular-nums">2 Weeks</span>
        </div>
        <div className="flex flex-col">
          {SAMPLE_MILESTONES.map((m, i) => (
            <div key={m.title} className="flex gap-4">
              <div className="flex w-6 flex-col items-center">
                <div
                  className={`flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[10px] font-bold tabular-nums ${
                    m.status === 'Complete'
                      ? 'border-emerald-500/70 bg-emerald-950/40 text-emerald-400'
                      : m.status === 'In Progress'
                        ? 'border-amber-500/70 bg-amber-950/40 text-amber-400'
                        : 'border-zinc-700 bg-zinc-900 text-zinc-500'
                  }`}
                >
                  {String(i + 1).padStart(2, '0')}
                </div>
                {i < SAMPLE_MILESTONES.length - 1 && (
                  <div className="mt-1 w-px flex-1 bg-border" />
                )}
              </div>
              <div
                className={`flex flex-1 flex-col ${i < SAMPLE_MILESTONES.length - 1 ? 'pb-6' : ''}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <p className="text-[15px] font-semibold text-textPrimary">{m.title}</p>
                    {m.status === 'Complete' && (
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-emerald-400">
                        <CheckCircle2 size={12} /> Complete
                      </span>
                    )}
                    {m.status === 'In Progress' && (
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-amber-400">
                        <Clock size={12} /> In Progress
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-textFaint tabular-nums">
                    {m.time}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function HomePage({
  user,
  guestUsername = '',
  onOpenDashboard,
  onGenerate,
  onHome,
}) {
  const page = useRef(null)
  const [showStickyNav, setShowStickyNav] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)

  const name = displayNameFor(user, guestUsername)
  const firstName = String(name).split(/[^a-zA-Z0-9_]+/)[0] || name
  const handle = `@${name}`
  const initial = (firstName[0] || 'B').toUpperCase()

  const scrollToSection = (id) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  useEffect(() => {
    document.title = 'Welcome to build.it'
    const onScroll = () => {
      const y = window.scrollY
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      setShowStickyNav(y > window.innerHeight * 0.72)
      setScrollProgress(Math.min(1, Math.max(0, y / max)))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  useEffect(() => {
    const scope = createScope({
      root: page,
      mediaQueries: { reduced: '(prefers-reduced-motion: reduce)' },
    })
    scope.add(() => {
      if (scope.matches.reduced) return
      createTimeline({ defaults: { ease: 'out(3)' } })
        .add('[data-hero-stagger]', { opacity: [0, 1], translateY: [16, 0], delay: stagger(75), duration: 600 }, 80)
        .add('[data-hero-card]', { opacity: [0, 1], translateY: [20, 0], duration: 650 }, 300)
    })
    return () => scope.revert()
  }, [])

  useEffect(() => {
    const media = gsap.matchMedia()
    media.add(
      {
        motion: '(prefers-reduced-motion: no-preference)',
        reduced: '(prefers-reduced-motion: reduce)',
      },
      (context) => {
        if (!page.current) return
        const reduced = context.conditions?.reduced
        gsap.utils.toArray('[data-reveal-grid]', page.current).forEach((grid) => {
          gsap.fromTo(
            grid.querySelectorAll('[data-reveal]'),
            { opacity: 0, y: reduced ? 0 : 28 },
            {
              opacity: 1,
              y: 0,
              duration: reduced ? 0 : 0.6,
              stagger: reduced ? 0 : 0.1,
              ease: 'power2.out',
              scrollTrigger: { trigger: grid, start: 'top 88%', once: true },
            }
          )
        })
      },
      page
    )
    return () => media.revert()
  }, [])

  return (
    <div ref={page} className="min-h-screen bg-[#060709] text-foreground antialiased">
      {/* Compact sticky navigation shown only once scrolled past the hero frame */}
      <header
        className={`fixed inset-x-0 top-0 z-40 border-b border-white/10 bg-[#060709]/90 backdrop-blur-xl transition duration-200 ${
          showStickyNav
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none -translate-y-full opacity-0'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-6 lg:px-10">
          <button
            type="button"
            onClick={onHome}
            aria-label="build.it home"
            className="cursor-pointer bg-transparent whitespace-nowrap shrink-0"
          >
            <Brand size="md" />
          </button>
          <nav
            aria-label="Section navigation"
            className="hidden items-center gap-7 font-mono text-xs text-textMuted md:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection('how-it-works')}
              className="whitespace-nowrap shrink-0 bg-transparent transition hover:text-white"
            >
              How it works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('toolkit')}
              className="whitespace-nowrap shrink-0 bg-transparent transition hover:text-white"
            >
              Toolkit
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('preview')}
              className="whitespace-nowrap shrink-0 bg-transparent transition hover:text-white"
            >
              Preview
            </button>
            <button
              type="button"
              onClick={onOpenDashboard}
              className="whitespace-nowrap shrink-0 bg-transparent transition hover:text-white"
            >
              Dashboard
            </button>
          </nav>
          <button
            type="button"
            onClick={onGenerate}
            className={`${primaryButtonClass} px-4 py-2`}
          >
            Generate Roadmap
            <ArrowRight className="size-3.5" />
          </button>
        </div>
      </header>

      {/* Architectural notched hero frame inspired by the wireframe blueprint */}
      <section className="relative z-10 bg-[#060709] p-2.5 sm:p-3 lg:p-4">
        <div className="relative mx-auto flex min-h-[calc(100svh-20px)] max-w-[1440px] flex-col justify-between overflow-hidden rounded-[22px] border border-white/[0.14] bg-[#0b0d13] sm:min-h-[calc(100svh-24px)] sm:rounded-[28px] lg:min-h-[calc(100svh-32px)]">
          {/* Subtle top sheen & diagonal specular accent letting the global shader shine through */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-white/20 via-white/10 to-transparent" />
            <div
              className="absolute -top-24 -right-24 h-[520px] w-[520px] rotate-12 opacity-[0.06]"
              style={{
                background: 'linear-gradient(180deg, rgba(255,255,255,0.65) 0%, transparent 70%)',
              }}
            />
          </div>

          {/* ── TOP-RIGHT RECESSED NOTCH (Desktop) ── */}
          <div className="absolute top-[-1px] right-[-1px] z-20 hidden items-center gap-2.5 rounded-bl-[28px] border-b border-l border-white/[0.14] bg-[#060709] pt-2 pr-2 pb-3 pl-4 lg:flex">
            <CornerFillet className="absolute top-0 -left-7" />
            <CornerFillet className="absolute -bottom-7 right-0" />

            <button
              type="button"
              onClick={onGenerate}
              title="Generate Roadmap"
              aria-label="Generate a new roadmap"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-[#161920] text-white/75 transition duration-200 hover:border-accent/60 hover:bg-accent/10 hover:text-accent"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('preview')}
              title="Sample Roadmap Preview"
              aria-label="Jump to sample roadmap preview"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-[#161920] text-white/75 transition duration-200 hover:border-accent/60 hover:bg-accent/10 hover:text-accent"
            >
              <FolderGit2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenDashboard}
              title="Open Dashboard"
              aria-label="Open dashboard"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/12 bg-[#161920] text-white/75 transition duration-200 hover:border-accent/60 hover:bg-accent/10 hover:text-accent"
            >
              <LayoutDashboard className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onOpenDashboard}
              className="ml-1 flex h-10 items-center gap-2.5 rounded-full border border-white/12 bg-[#161920] py-1 pr-1.5 pl-4 font-mono text-xs text-white/90 transition duration-200 hover:border-accent/60 hover:text-white whitespace-nowrap shrink-0"
            >
              <span className="max-w-[140px] truncate">{handle}</span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent font-mono text-[11px] font-bold text-[#060709]">
                {initial}
              </span>
            </button>
          </div>

          {/* ── TOP-LEFT BRAND + NAV LINKS ── */}
          <header className="relative z-10 flex items-center justify-between gap-6 px-5 pt-5 sm:px-8 sm:pt-7 lg:px-10 lg:pt-8">
            <div className="flex items-center gap-7 lg:gap-10">
              <button
                type="button"
                onClick={onHome}
                aria-label="build.it home"
                className="flex cursor-pointer items-center gap-3 bg-transparent whitespace-nowrap shrink-0"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent/15 border border-accent/40 text-accent shadow-[0_0_20px_-6px_rgba(237,237,235,0.28)]">
                  <CodeXml className="h-4 w-4" />
                </span>
                <Brand size="md" />
              </button>

              <nav
                aria-label="Primary navigation"
                className="hidden items-center gap-7 font-mono text-xs text-white/65 md:flex"
              >
                <button
                  type="button"
                  onClick={() => scrollToSection('how-it-works')}
                  className="whitespace-nowrap shrink-0 bg-transparent py-1 transition hover:text-white hover:underline hover:underline-offset-8"
                >
                  How it works
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('toolkit')}
                  className="whitespace-nowrap shrink-0 bg-transparent py-1 transition hover:text-white hover:underline hover:underline-offset-8"
                >
                  Toolkit
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('preview')}
                  className="whitespace-nowrap shrink-0 bg-transparent py-1 transition hover:text-white hover:underline hover:underline-offset-8"
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="whitespace-nowrap shrink-0 bg-transparent py-1 transition hover:text-white hover:underline hover:underline-offset-8"
                >
                  Dashboard
                </button>
              </nav>
            </div>

            {/* Mobile/tablet primary Dashboard button */}
            <button
              type="button"
              onClick={onOpenDashboard}
              className="flex h-9 items-center gap-2 rounded-full border border-white/15 bg-[#161920]/90 py-1 pr-1.5 pl-3.5 font-mono text-xs text-white transition hover:border-accent/60 lg:hidden whitespace-nowrap shrink-0"
            >
              <span>Dashboard</span>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-[#060709]">
                {initial}
              </span>
            </button>
          </header>

          {/* ── RIGHT-EDGE VERTICAL SCROLL INDICATOR ── */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[26%] right-5 bottom-[30%] z-10 hidden w-[3px] overflow-hidden rounded-full bg-white/12 lg:block"
          >
            <div
              className="w-full rounded-full bg-gradient-to-b from-white via-accent to-accent transition-transform duration-150"
              style={{
                height: '38%',
                transform: `translateY(${scrollProgress * 163}%)`,
              }}
            />
          </div>

          {/* ── MAIN ASYMMETRIC HERO CANVAS ── */}
          <div className="relative z-10 grid flex-1 grid-cols-1 items-center gap-8 px-5 pt-6 pb-4 sm:px-8 lg:grid-cols-12 lg:gap-6 lg:px-14 lg:pt-4 lg:pb-2">
            {/* Left-aligned 3-line display headline + avatar line (mirrors wireframe) */}
            <div className="flex flex-col items-start lg:col-span-7">
              <h1
                data-hero-stagger
                className="font-mono text-[clamp(2rem,4.4vw,4.15rem)] font-medium leading-[1.08] tracking-[-0.03em] text-white"
                style={{ textWrap: 'balance' }}
              >
                <span className="block">Welcome to build.it,</span>
                <span className="mt-1 flex flex-wrap items-baseline">
                  <span className="welcome-username inline-block text-[1.12em] leading-[1.06]">
                    {firstName}
                  </span>
                  <span className="text-white/80">.</span>
                  <span
                    aria-hidden="true"
                    className="ml-2 inline-block h-[0.76em] w-[0.24em] bg-gradient-to-b from-[#fbbf77] via-[#f3e8ff] to-[#7dd3fc] align-baseline animate-[cursor-blink_1.1s_steps(1,end)_infinite]"
                  />
                </span>
                <span className="mt-1 block text-white/85">Ship what proves it.</span>
              </h1>

              {/* Circular avatar/emblem + short supporting line directly below headline */}
              <div
                data-hero-stagger
                className="mt-8 flex items-center gap-3.5 text-sm text-white/70 sm:text-base"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-accent/45 bg-accent/10 font-mono text-xs font-semibold text-accent">
                  {initial}
                </span>
                <div className="flex flex-col leading-snug">
                  <span className="font-medium text-white">
                    Stop guessing what to build next.
                  </span>
                  <span className="font-mono text-xs text-white/50">
                    Signed in as {handle} · Powered by Gemini Helium
                  </span>
                </div>
              </div>
            </div>

            {/* Right-center open stage with interactive Three.js 3D Build-Core */}
            <div className="relative flex items-center justify-center lg:col-span-5 lg:justify-center lg:pb-4">
              <HeroScene3D />
            </div>
          </div>

          {/* ── BOTTOM ROW: RECESSED NOTCH (Left) + FLOATING ACTION CARD (Right) ── */}
          <div className="relative z-20 mt-auto flex flex-col gap-6 px-5 pb-6 sm:px-8 lg:flex-row lg:items-end lg:justify-between lg:px-0 lg:pb-0">
            {/* Bottom-Left Recessed Notch (Desktop curved cutout, inline strip on mobile) */}
            <div className="grid grid-cols-3 gap-3 rounded-2xl border border-white/10 bg-[#060709]/80 p-3.5 lg:relative lg:flex lg:items-center lg:gap-7 lg:rounded-none lg:rounded-tr-[28px] lg:border-t lg:border-r lg:border-b-0 lg:border-l-0 lg:border-white/[0.14] lg:bg-[#060709] lg:pt-4 lg:pr-7 lg:pb-3 lg:pl-6">
              <CornerFillet rotate className="absolute -top-7 left-0 hidden lg:block" />
              <CornerFillet rotate className="absolute bottom-0 -right-7 hidden lg:block" />

              {heroPillars.map((pillar) => (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => scrollToSection(pillar.id)}
                  className="group flex flex-col items-start gap-0.5 bg-transparent text-left transition"
                >
                  <span className="font-mono text-[11px] font-semibold text-white transition group-hover:text-accent sm:text-xs whitespace-nowrap">
                    {pillar.label}
                  </span>
                  <span className="font-mono text-[10px] text-white/45 transition group-hover:text-white/70 sm:text-[11px] whitespace-nowrap">
                    {pillar.sub}
                  </span>
                </button>
              ))}
            </div>

            {/* Bottom-Right Floating Action Card (solid translucent surface over WebGL) */}
            <div
              data-hero-card
              className="w-full rounded-2xl border border-white/[0.14] bg-[#10131a]/[0.92] p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)] sm:p-5 lg:mr-6 lg:mb-6 lg:max-w-[356px]"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-mono text-base font-semibold tracking-tight text-white">
                  Scope your next build
                </h2>
                <button
                  type="button"
                  onClick={() => scrollToSection('how-it-works')}
                  aria-label="Scroll down to learn how it works"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 text-white/60 transition hover:border-accent/50 hover:text-accent"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-2.5 text-[13px] leading-relaxed text-white/65">
                Pick your stack, skill level, and time window. Get one tailored project spec with
                milestones verified directly against your GitHub repo.
              </p>
              <button
                type="button"
                data-anime-cta
                onClick={onGenerate}
                className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full border border-accent/60 bg-accent/10 px-5 font-mono text-xs font-semibold text-accent transition duration-200 hover:bg-accent hover:text-[#060709] hover:shadow-[0_12px_32px_-10px_rgba(237,237,235,0.38)]"
              >
                Generate My Roadmap
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Lower sections floating over the shared global shader background */}
      <div className="relative bg-transparent">
        <main className="relative z-10">
          <section
            id="how-it-works"
            className="scroll-mt-20 border-t border-white/10 px-6 py-24 md:px-10 md:py-28"
          >
            <div className="mx-auto max-w-6xl">
              <div className="text-center">
                <p className="mb-3 font-mono text-xs text-accent">Process</p>
                <h2 className="font-mono text-[clamp(28px,3vw,42px)] font-medium tracking-tight text-white">
                  01. How it works
                </h2>
              </div>
              <div data-reveal-grid className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-3">
                {steps.map((step, index) => (
                  <article
                    data-reveal
                    onPointerMove={tiltCard}
                    onPointerLeave={resetCard}
                    key={step.title}
                    className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#12141a]/90 p-8"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute top-5 right-6 font-mono text-4xl font-normal text-white/15 tabular-nums"
                    >
                      0{index + 1}
                    </span>
                    <step.icon className="relative mb-8 size-7 text-accent" strokeWidth={1.5} />
                    <h3 className="relative mb-3 font-mono text-base font-semibold text-white">
                      {step.title}
                    </h3>
                    <p className="relative text-sm leading-7 text-textMuted">
                      {step.description}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section
            id="toolkit"
            className="scroll-mt-20 border-t border-white/10 px-6 py-24 md:px-10 md:py-28"
          >
            <div className="mx-auto max-w-6xl">
              <div className="text-center">
                <p className="mb-3 font-mono text-xs text-accent">Toolkit</p>
                <h2 className="font-mono text-[clamp(28px,3vw,42px)] font-medium tracking-tight text-white">
                  02. What you get
                </h2>
              </div>
              <div data-reveal-grid className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2">
                {features.map((feature) => (
                  <article
                    data-reveal
                    onPointerMove={tiltCard}
                    onPointerLeave={resetCard}
                    key={feature.title}
                    className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-[#12141a]/90 p-8 sm:flex-row sm:gap-6"
                  >
                    <feature.icon className="size-7 shrink-0 text-accent" strokeWidth={1.5} />
                    <div>
                      <h3 className="mb-2.5 font-mono text-base font-semibold text-white">
                        {feature.title}
                      </h3>
                      <p className="max-w-md text-sm leading-7 text-textMuted">
                        {feature.description}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section id="preview" className="scroll-mt-20 border-t border-white/10">
            <ContainerScroll
              titleComponent={
                <>
                  <p className="mb-3 font-mono text-xs text-accent">Live Roadmap Format</p>
                  <h2
                    className="font-mono text-[clamp(28px,3vw,42px)] font-semibold leading-tight tracking-tight text-white"
                    style={{ textWrap: 'balance' }}
                  >
                    03. Here&apos;s what your spec looks like.
                  </h2>
                  <p className="mx-auto mt-4 max-w-[560px] text-sm leading-7 text-textMuted">
                    One specific project, a clear reason it fits you, and milestones you can
                    actually verify against your code.
                  </p>
                </>
              }
            >
              <div
                className="flex items-center gap-1.5 border-b border-border bg-surfaceMuted px-4 py-3"
                aria-hidden="true"
              >
                <span className="size-2.5 rounded-full bg-border" />
                <span className="size-2.5 rounded-full bg-border" />
                <span className="size-2.5 rounded-full bg-border" />
                <span className="ml-3 hidden font-mono text-[11px] text-textFaint sm:block">
                  build.it — sample roadmap
                </span>
              </div>
              <div className="p-6 text-left sm:p-8">
                <SampleRoadmapPreview />
              </div>
            </ContainerScroll>
            <p className="mx-auto max-w-3xl px-6 pb-24 text-center font-mono text-[11px] text-textFaint">
              Sample roadmap layout from build.it — powered by Gemini Helium, generated in seconds.
            </p>
          </section>

          <section className="relative overflow-hidden border-t border-white/10 px-6 py-[clamp(80px,10vw,140px)] text-center">
            <div className="relative mx-auto max-w-3xl">
              <div className="mb-6 flex items-center justify-center gap-2 font-mono text-xs text-textFaint">
                <Check className="size-3.5 text-accent" /> Ready when you are
              </div>
              <h2
                className="font-mono text-[clamp(28px,3.5vw,48px)] font-light leading-[1.28] text-white"
                style={{ textWrap: 'balance' }}
              >
                Ready to find out what you should build next?
              </h2>
              <button
                type="button"
                data-anime-cta
                onClick={onGenerate}
                className={`${primaryButtonClass} mt-9 min-h-12 cursor-pointer px-7 text-sm`}
              >
                Generate My First Roadmap
                <ArrowRight className="size-4" />
              </button>
              <div className="mt-5">
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="cursor-pointer bg-transparent font-mono text-xs text-textMuted underline-offset-4 hover:text-white hover:underline"
                >
                  Or explore your dashboard first
                </button>
              </div>
            </div>
          </section>
        </main>
        <footer className="relative z-10 border-t border-white/10 bg-[#060709]/65 px-6 py-7 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-4 font-mono text-xs text-textMuted sm:flex-row sm:gap-6">
            <span>
              © {new Date().getFullYear()} <Brand size="sm" className="inline" />. Built for what
              comes next.
            </span>
          </div>
        </footer>
      </div>
    </div>
  )
}
