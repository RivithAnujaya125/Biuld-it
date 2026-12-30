import { useEffect, useRef, useState } from 'react'
import { animate } from 'animejs'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import {
  Lightbulb,
  Github,
  CheckCircle2,
  Clock,
  Circle,
  ChevronDown,
  ChevronUp,
  FileCode2,
  Sparkles,
  AlertTriangle,
  RotateCcw,
  Download,
  Share2,
  ClipboardList,
  StickyNote,
  RefreshCw,
  ArrowRight,
  Loader2,
  Check,
  History,
  MoreHorizontal,
} from 'lucide-react'
import AppShell from './AppShell'
import VerificationLoading from './VerificationLoading'
import RepoPicker from './RepoPicker'
import { ResumeBulletCallout } from './ResumeBulletCallout'
import { isReducedMotion, triggerBounce } from '../lib/motion'
import { saveRoadmapVerification } from '../lib/roadmaps'
import { regenerateMilestone, requireIdToken } from '../lib/gemini'
import { buildGitHubIssuesMarkdown, buildStarterReadme } from '../lib/roadmapExport'
import { buildShareUrl } from '../lib/shareRoadmap'
import {
  appendVerificationHistory,
  buildVerificationSnapshot,
  computeVerificationDiff,
} from '../lib/progressDiff'
import { useAuth } from '../context/AuthContext'

const META_PREFIX = 'buildit_rm_meta_v1_'

function getRoadmapStorageKey(result) {
  const idPart = result?.id || String(result?.project_title || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)
  return `${META_PREFIX}${idPart}`
}

function loadRoadmapMeta(result) {
  try {
    const raw = window.localStorage.getItem(getRoadmapStorageKey(result))
    if (!raw) return { manualChecks: {}, notes: {}, history: [] }
    const parsed = JSON.parse(raw)
    return {
      manualChecks: parsed?.manualChecks && typeof parsed.manualChecks === 'object' ? parsed.manualChecks : {},
      notes: parsed?.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
      history: Array.isArray(parsed?.history) ? parsed.history : [],
    }
  } catch {
    return { manualChecks: {}, notes: {}, history: [] }
  }
}

function saveRoadmapMeta(result, meta) {
  try {
    window.localStorage.setItem(getRoadmapStorageKey(result), JSON.stringify(meta))
  } catch {
    // ignore storage errors
  }
}

function buildExpandedMap(verification) {
  const expanded = {}
  verification?.milestone_statuses?.forEach((item) => {
    if (item.status === 'Complete' || item.status === 'In Progress') {
      expanded[item.milestone_index] = true
    }
  })
  return expanded
}

function formatModelLabel(modelId) {
  if (!modelId) return 'Gemini Helium'
  if (modelId === 'gemini-helium') return 'Gemini Helium'
  return modelId
}

export default function ResultsScreen({
  result,
  onRegenerate,
  onAdjust,
  onOpenDashboard,
  onVerificationSaved,
  onRoadmapUpdated,
}) {
  const { user } = useAuth()
  const containerRef = useRef(null)
  const milestoneRefs = useRef([])
  milestoneRefs.current = []

  // Verification state (hydrated from saved Firestore roadmap when available)
  const [repoUrl, setRepoUrl] = useState(result?.verification?.repo || '')
  const [isVerifying, setIsVerifying] = useState(false)
  const [verificationData, setVerificationData] = useState(result?.verification || null)
  const [verificationDiff, setVerificationDiff] = useState(null)
  const [saveNotice, setSaveNotice] = useState(null)
  const [error, setError] = useState(null)
  const [expandedEvidence, setExpandedEvidence] = useState(() => buildExpandedMap(result?.verification))
  const [showHistory, setShowHistory] = useState(false)

  // Local enhancements: manual check-offs, notes, verification history
  const [manualChecks, setManualChecks] = useState(() => loadRoadmapMeta(result).manualChecks)
  const [notes, setNotes] = useState(() => loadRoadmapMeta(result).notes)
  const [localHistory, setLocalHistory] = useState(() => {
    const savedHist = Array.isArray(result?.verification?.history) ? result.verification.history : []
    return savedHist.length > 0 ? savedHist : loadRoadmapMeta(result).history
  })
  const [openNoteIdx, setOpenNoteIdx] = useState(null)
  const [openRegenMenu, setOpenRegenMenu] = useState(null)
  const [regenIdx, setRegenIdx] = useState(null)
  const [regenError, setRegenError] = useState('')
  const [toolbarFeedback, setToolbarFeedback] = useState('')

  const githubHandle = user?.reloadUserInfo?.screenName || ''

  // Re-sync verification UI when switching between roadmaps
  useEffect(() => {
    const saved = result?.verification || null
    const meta = loadRoadmapMeta(result)
    setVerificationData(saved)
    setRepoUrl(saved?.repo || '')
    setExpandedEvidence(buildExpandedMap(saved))
    setManualChecks(meta.manualChecks)
    setNotes(meta.notes)
    setLocalHistory(Array.isArray(saved?.history) && saved.history.length > 0 ? saved.history : meta.history)
    setVerificationDiff(null)
    setOpenNoteIdx(null)
    setOpenRegenMenu(null)
    setRegenError('')
    setError(null)
    setSaveNotice(null)
  }, [result?.id, result?.project_title]) // eslint-disable-line react-hooks/exhaustive-deps

  // Close milestone regenerate menu on outside click / Escape
  useEffect(() => {
    if (openRegenMenu === null) return undefined
    const close = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return
      if (e.type === 'mousedown' && e.target?.closest?.('[data-milestone-menu]')) return
      setOpenRegenMenu(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [openRegenMenu])

  const flashToolbar = (msg) => {
    setToolbarFeedback(msg)
    window.setTimeout(() => setToolbarFeedback((cur) => (cur === msg ? '' : cur)), 2400)
  }

  const persistMeta = (nextChecks, nextNotes, nextHistory) => {
    saveRoadmapMeta(result, {
      manualChecks: nextChecks,
      notes: nextNotes,
      history: nextHistory,
    })
  }

  const toggleManualCheck = (idx) => {
    setManualChecks((prev) => {
      const next = { ...prev, [idx]: !prev[idx] }
      persistMeta(next, notes, localHistory)
      return next
    })
  }

  const updateNote = (idx, value) => {
    const clean = String(value ?? '').slice(0, 500)
    setNotes((prev) => {
      const next = { ...prev, [idx]: clean }
      persistMeta(manualChecks, next, localHistory)
      return next
    })
  }

  const handleExportReadme = () => {
    const content = buildStarterReadme(result, { manualChecks, notes })
    try {
      const slug = String(result?.project_title || 'project')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40)
      const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${slug || 'project'}-README.md`
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      flashToolbar('README.md exported')
    } catch {
      flashToolbar('Could not export file')
    }
  }

  const handleCopyIssues = async () => {
    const md = buildGitHubIssuesMarkdown(result)
    try {
      await navigator.clipboard.writeText(md)
      flashToolbar('GitHub Issues copied')
    } catch {
      flashToolbar('Clipboard unavailable')
    }
  }

  const handleShareProof = async () => {
    const url = buildShareUrl(
      { ...result, verification: verificationData || result?.verification },
      { manualChecks }
    )
    if (!url) {
      flashToolbar('Could not build link')
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      flashToolbar('Proof link copied')
    } catch {
      flashToolbar('Clipboard unavailable')
    }
  }

  const handleRegenerateSingleMilestone = async (idx, direction) => {
    const target = result?.milestones?.[idx]
    if (!target || regenIdx !== null) return
    setOpenRegenMenu(null)
    setRegenIdx(idx)
    setRegenError('')
    try {
      const otherTitles = (result.milestones || [])
        .filter((_, i) => i !== idx)
        .map((m) => m.title)
      const updated = await regenerateMilestone({
        projectTitle: result.project_title,
        description: result.description,
        techStack: result.tech_stack || [],
        milestone: target,
        direction,
        allTitles: otherTitles,
      })
      const nextMilestones = (result.milestones || []).map((m, i) => (i === idx ? updated : m))
      onRoadmapUpdated?.({ ...result, milestones: nextMilestones })
      flashToolbar(`Milestone ${idx + 1} updated`)
    } catch (err) {
      setRegenError(err?.message || 'Could not regenerate milestone.')
    } finally {
      setRegenIdx(null)
    }
  }

  const registerMilestoneRef = (el) => {
    if (el) milestoneRefs.current.push(el)
  }

  useEffect(() => {
    if (isReducedMotion()) {
      if (containerRef.current) {
        containerRef.current.style.opacity = '1'
        containerRef.current.style.transform = 'none'
      }
      return
    }

    // Card entrance
    animate(containerRef.current, {
      opacity: [0, 1],
      y: [16, 0],
      duration: 500,
      ease: 'outQuad',
    })

    // Inner sections stagger in right after
    const staggerItems = containerRef.current?.querySelectorAll('.results-stagger-item')
    if (staggerItems && staggerItems.length > 0) {
      gsap.fromTo(
        staggerItems,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.4,
          stagger: 0.06,
          ease: 'power2.out',
          delay: 0.04,
        }
      )
    }

    const ctx = gsap.context(() => {
      gsap.from(milestoneRefs.current, {
        opacity: 0,
        y: 24,
        stagger: 0.15,
        duration: 0.5,
        ease: 'power2.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 80%',
        },
      })
    }, containerRef)
    return () => ctx.revert()
  }, [result])

  const toggleEvidence = (index) => {
    setExpandedEvidence((prev) => {
      const updated = { ...prev, [index]: !prev[index] }
      setTimeout(() => ScrollTrigger.refresh(), 50)
      return updated
    })
  }

  const handleVerify = async (e) => {
    e?.preventDefault()
    if (!repoUrl.trim() || isVerifying) return

    setIsVerifying(true)
    setError(null)

    try {
      const token = await requireIdToken()
      const response = await fetch('/api/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          repoUrl: repoUrl.trim(),
          milestones: result.milestones,
          techStack: result.tech_stack,
        }),
      })

      const data = await response.json()
      if (!response.ok) {
        throw new Error(data.error || `Verification failed (${response.status})`)
      }

      const previousSnap =
        localHistory[0] ||
        (verificationData
          ? buildVerificationSnapshot(verificationData, result.milestones?.length || 0)
          : null)
      const diff = computeVerificationDiff(previousSnap, data, result.milestones || [])
      const nextSnap = buildVerificationSnapshot(data, result.milestones?.length || 0)
      const nextHistory = appendVerificationHistory(localHistory, nextSnap)
      const enrichedData = { ...data, history: nextHistory }

      setVerificationDiff(diff)
      setLocalHistory(nextHistory)
      persistMeta(manualChecks, notes, nextHistory)
      setVerificationData(enrichedData)
      setExpandedEvidence(buildExpandedMap(enrichedData))
      setSaveNotice(null)

      // Persist verification snapshot back to Firestore when signed in with a saved roadmap
      if (user?.uid && result?.id) {
        try {
          const saved = await saveRoadmapVerification(user.uid, result.id, enrichedData)
          if (saved) {
            setSaveNotice('Saved to your dashboard')
            onVerificationSaved?.(enrichedData)
          }
        } catch (saveErr) {
          console.warn('Could not persist verification to Firestore:', saveErr)
          setSaveNotice('Verification complete (could not sync to cloud)')
        }
      }

      setTimeout(() => ScrollTrigger.refresh(), 100)
    } catch (err) {
      console.error('Verification error:', err)
      setError(err.message)
    } finally {
      setIsVerifying(false)
    }
  }

  const handleResetVerification = () => {
    setVerificationData(null)
    setError(null)
    setSaveNotice(null)
    setTimeout(() => ScrollTrigger.refresh(), 50)
  }

  // Calculate completion statistics (verified or manually checked)
  const totalMilestones = result.milestones?.length || 0
  const completedCount = (result.milestones || []).filter((_, idx) => {
    const status = verificationData?.milestone_statuses?.find((s) => s.milestone_index === idx)?.status
    return status === 'Complete' || Boolean(manualChecks[idx])
  }).length
  const inProgressCount =
    verificationData?.milestone_statuses?.filter((s) => s.status === 'In Progress').length || 0

  return (
    <AppShell
      onOpenDashboard={onOpenDashboard}
    >
      <div
        ref={containerRef}
        style={{ opacity: 0 }}
        className="bg-surface border border-border rounded-lg p-5 sm:p-10 w-full max-w-[760px] shadow-[0_8px_12px_rgba(0,0,0,0.5)] flex flex-col gap-8"
      >
        {/* Header Specification */}
        <div className="results-stagger-item flex flex-col gap-3">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="text-accent uppercase font-semibold">Recommended Specification</span>
            <span className="w-2 h-px bg-border" />
            <span className="text-textMuted">Generated Roadmap</span>
          </div>
          <h1 className="text-[32px] font-extrabold leading-tight text-textPrimary">
            {result.project_title}
          </h1>
          <p className="text-textMuted text-base">{result.description}</p>

          {/* Compact Action Bar: README Export, Issues Copy, Share Proof */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleExportReadme}
              className="flex items-center gap-1.5 text-[11px] font-mono text-textMuted hover:text-accent border border-border hover:border-accent/50 bg-surfaceMuted rounded-md px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              <Download size={12} />
              <span>Export README</span>
            </button>
            <button
              type="button"
              onClick={handleCopyIssues}
              className="flex items-center gap-1.5 text-[11px] font-mono text-textMuted hover:text-accent border border-border hover:border-accent/50 bg-surfaceMuted rounded-md px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              <ClipboardList size={12} />
              <span>Copy Issues</span>
            </button>
            <button
              type="button"
              onClick={handleShareProof}
              className="flex items-center gap-1.5 text-[11px] font-mono text-textMuted hover:text-accent border border-border hover:border-accent/50 bg-surfaceMuted rounded-md px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              <Share2 size={12} />
              <span>Share Proof</span>
            </button>
            {toolbarFeedback && (
              <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-400 pl-1">
                <Check size={12} />
                {toolbarFeedback}
              </span>
            )}
          </div>
        </div>

        {/* Resume one-liner — only when the model returns it (Resume Bullet purpose) */}
        {result.resume_bullet && String(result.resume_bullet).trim() && (
          <ResumeBulletCallout text={result.resume_bullet} />
        )}

        {/* Why this fits */}
        <div className="results-stagger-item bg-accent/[0.03] border border-accent rounded-md p-5 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Lightbulb size={14} className="text-accent" />
            <span className="text-accent font-bold text-[13px]">Why this fits your profile</span>
          </div>
          <p className="text-textMuted text-[13px] leading-relaxed">{result.why_it_fits}</p>
        </div>

        {/* Tech Stack */}
        <div className="results-stagger-item flex flex-col gap-2">
          <label className="text-xs font-semibold uppercase text-textMuted">Project Tech Stack</label>
          <div className="flex flex-wrap gap-2">
            {(result.tech_stack || []).map((tech) => (
              <span
                key={tech}
                className="bg-accent/10 border border-accent rounded-md px-2.5 py-1.5 font-mono text-xs text-accent"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>

        <div className="h-px bg-border" />

        {/* Milestones Timeline */}
        <div className={`results-stagger-item flex flex-col gap-6 relative ${openRegenMenu !== null ? 'z-30' : 'z-10'}`}>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold uppercase text-textMuted">
                Milestone Execution Breakdown
              </label>
              <span className="font-mono text-[11px] bg-surfaceMuted border border-border px-2 py-0.5 rounded text-accent">
                {completedCount}/{totalMilestones} Done
              </span>
            </div>
            <span className="font-mono text-[11px] text-textFaint">{result.timeframe_label}</span>
          </div>
          {regenError && (
            <p role="alert" className="font-mono text-[11px] text-red-400 -mt-3">
              {regenError}
            </p>
          )}

          <div className="flex flex-col">
            {(result.milestones || []).map((m, i) => {
              const statusInfo = verificationData?.milestone_statuses?.find(
                (s) => s.milestone_index === i
              )
              const isExpanded = !!expandedEvidence[i]

              const isManuallyDone = Boolean(manualChecks[i])
              const isNodeDone = statusInfo?.status === 'Complete' || isManuallyDone

              // Dynamic timeline indicator style based on verification status or manual check-off
              let circleBorder = 'border-accent text-accent'
              let circleBg = 'bg-border'
              if (isNodeDone) {
                circleBorder = 'border-emerald-500 text-emerald-400'
                circleBg = 'bg-emerald-950/40'
              } else if (statusInfo?.status === 'In Progress') {
                circleBorder = 'border-amber-500 text-amber-400'
                circleBg = 'bg-amber-950/40'
              } else if (statusInfo) {
                circleBorder = 'border-zinc-700 text-zinc-500'
                circleBg = 'bg-zinc-900'
              }

              return (
                <div key={i} ref={registerMilestoneRef} className={`flex gap-5 relative ${openRegenMenu === i ? 'z-30' : 'z-0'}`}>
                  {/* Interactive timeline node (click to check off manually) */}
                  <div className="flex flex-col items-center w-6">
                    <button
                      type="button"
                      onClick={() => toggleManualCheck(i)}
                      aria-label={isNodeDone ? `Uncheck milestone ${i + 1}` : `Check off milestone ${i + 1}`}
                      title={isNodeDone ? 'Mark incomplete' : 'Mark complete'}
                      className={`w-6 h-6 rounded-full ${circleBg} border-2 ${circleBorder} flex items-center justify-center font-mono font-bold text-[10px] transition-colors cursor-pointer hover:scale-105`}
                    >
                      {isNodeDone ? <Check size={12} /> : String(i + 1).padStart(2, '0')}
                    </button>
                    {i < (result.milestones || []).length - 1 && <div className="w-px flex-1 bg-border mt-1" />}
                  </div>

                  {/* Milestone Content */}
                  <div className={`flex-1 flex flex-col ${i < (result.milestones || []).length - 1 ? 'pb-7' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <p className={`font-bold text-base ${isNodeDone ? 'text-textMuted line-through decoration-emerald-500/40' : 'text-textPrimary'}`}>
                          {m.title}
                        </p>
                        {regenIdx === i && (
                          <span className="font-mono text-[10px] text-accent flex items-center gap-1">
                            <Loader2 size={11} className="animate-spin" />
                            Re-scoping…
                          </span>
                        )}
                        {statusInfo && (
                          <>
                            {statusInfo.status === 'Complete' && (
                              <span className="bg-emerald-950/60 border border-emerald-500/40 text-emerald-400 font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1.5 shrink-0 shadow-[0_0_10px_rgba(16,185,129,0.15)]">
                                <CheckCircle2 size={12} className="text-emerald-400" />
                                Complete
                              </span>
                            )}
                            {statusInfo.status === 'In Progress' && (
                              <span className="bg-amber-950/60 border border-amber-500/40 text-amber-400 font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1.5 shrink-0 shadow-[0_0_10px_rgba(245,158,11,0.15)]">
                                <Clock size={12} className="text-amber-400" />
                                In Progress
                              </span>
                            )}
                            {statusInfo.status === 'Not Started' && (
                              <span className="bg-zinc-800/80 border border-zinc-700 text-zinc-400 font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1.5 shrink-0">
                                <Circle size={12} className="text-zinc-500" />
                                Not Started
                              </span>
                            )}
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="bg-border rounded px-2 py-1 font-mono text-[11px] text-textMuted">
                          {m.estimated_time}
                        </span>
                        <div className="relative" data-milestone-menu>
                          <button
                            type="button"
                            aria-label={`Milestone ${i + 1} options`}
                            disabled={regenIdx !== null}
                            onClick={() => setOpenRegenMenu((cur) => (cur === i ? null : i))}
                            className="p-1 rounded border border-transparent hover:border-border text-textFaint hover:text-textPrimary transition-colors cursor-pointer disabled:opacity-40"
                          >
                            <MoreHorizontal size={14} />
                          </button>
                          {openRegenMenu === i && (
                            <div className="absolute right-0 mt-1 w-40 rounded-md border border-border bg-surface shadow-2xl z-40 p-1 flex flex-col gap-0.5">
                              <button
                                type="button"
                                onClick={() => handleRegenerateSingleMilestone(i, 'easier')}
                                className="text-left text-[11px] font-mono text-textMuted hover:text-textPrimary hover:bg-surfaceMuted rounded px-2.5 py-1.5 flex items-center gap-2 cursor-pointer"
                              >
                                <RefreshCw size={11} />
                                Make easier
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegenerateSingleMilestone(i, 'harder')}
                                className="text-left text-[11px] font-mono text-textMuted hover:text-textPrimary hover:bg-surfaceMuted rounded px-2.5 py-1.5 flex items-center gap-2 cursor-pointer"
                              >
                                <Sparkles size={11} />
                                Make harder
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRegenerateSingleMilestone(i, 'alternative')}
                                className="text-left text-[11px] font-mono text-textMuted hover:text-textPrimary hover:bg-surfaceMuted rounded px-2.5 py-1.5 flex items-center gap-2 cursor-pointer"
                              >
                                <RotateCcw size={11} />
                                Swap idea
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <p className="text-textMuted text-[13px] leading-relaxed mt-1">{m.description}</p>

                    {/* Manual note trigger & inline note editor */}
                    <div className="mt-2 flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => setOpenNoteIdx((cur) => (cur === i ? null : i))}
                        className="flex items-center gap-1.5 text-[11px] font-mono text-textFaint hover:text-accent transition-colors self-start cursor-pointer"
                      >
                        <StickyNote size={11} />
                        <span>{notes[i] ? 'Edit note' : 'Add note'}</span>
                      </button>
                      {openNoteIdx === i && (
                        <textarea
                          rows={2}
                          value={notes[i] || ''}
                          onChange={(e) => updateNote(i, e.target.value)}
                          placeholder="Jot down a link, blocker, or commit note…"
                          className="w-full bg-surfaceMuted border border-border focus:border-accent rounded px-2.5 py-1.5 text-xs font-mono text-textPrimary placeholder:text-textFaint focus:outline-none"
                        />
                      )}
                      {openNoteIdx !== i && notes[i] && (
                        <p className="text-[11px] font-mono text-textFaint bg-surfaceMuted/60 border border-border/60 rounded px-2.5 py-1.5">
                          {notes[i]}
                        </p>
                      )}
                    </div>

                    {/* Expandable Verification Evidence & Diagnostics */}
                    {statusInfo && (
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => toggleEvidence(i)}
                          className="flex items-center gap-1.5 text-xs font-mono text-textMuted hover:text-accent transition-colors self-start"
                        >
                          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          <span>{isExpanded ? 'Hide Verification Evidence' : 'View Verification Evidence'}</span>
                          {statusInfo.evidence?.length > 0 && (
                            <span className="bg-surface border border-border text-accent text-[10px] px-1.5 py-0.5 rounded ml-1 font-mono">
                              {statusInfo.evidence.length} file{statusInfo.evidence.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </button>

                        {isExpanded && (
                          <div className="mt-2.5 bg-surfaceMuted/80 border border-border rounded-md p-4 flex flex-col gap-3">
                            {statusInfo.evidence?.length > 0 ? (
                              <div className="flex flex-col gap-1.5">
                                <span className="font-mono text-[10px] uppercase font-semibold text-textFaint tracking-wider">
                                  Relevant Code Evidence:
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {statusInfo.evidence.map((filePath) => (
                                    <span
                                      key={filePath}
                                      className="bg-surface border border-border text-accent font-mono text-[11px] px-2 py-0.5 rounded flex items-center gap-1.5"
                                    >
                                      <FileCode2 size={11} className="text-accent/70" />
                                      {filePath}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-textFaint font-mono text-[11px] italic">
                                <span>No source files in the repo meet this milestone's requirements yet.</span>
                              </div>
                            )}

                            <div className="flex flex-col gap-1 pt-2 border-t border-border/40">
                              <span className="font-mono text-[10px] uppercase font-semibold text-textFaint tracking-wider">
                                Code Reasoning Evaluation:
                              </span>
                              <p className="text-textMuted text-xs leading-relaxed">
                                {statusInfo.notes}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="h-px bg-border" />

        {/* VERIFY MY PROGRESS SECTION */}
        <div className="results-stagger-item bg-surfaceMuted border border-border rounded-lg p-6 flex flex-col gap-5 relative z-20">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-accent/10 border border-accent/30 flex items-center justify-center text-accent">
                <Github size={18} />
              </div>
              <div>
                <h3 className="font-bold text-textPrimary text-base">Verify My Progress</h3>
                <p className="text-textMuted text-xs">
                  Inspect your actual GitHub repository commits against this milestone roadmap
                </p>
              </div>
            </div>
            <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded border border-border text-accent bg-accent/5">
              Gemini Helium • High Reasoning
            </span>
          </div>

          {/* Verification Loading State */}
          {isVerifying && <VerificationLoading repoUrl={repoUrl} />}

          {/* Error Message */}
          {!isVerifying && error && (
            <div className="bg-red-950/40 border border-red-800/80 rounded-md p-4 flex items-start gap-3 text-red-200 text-xs">
              <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" />
              <div className="flex-1 flex flex-col gap-1">
                <span className="font-semibold text-red-300">Verification Notice</span>
                <p className="text-red-200/90 leading-relaxed font-mono text-[11px]">{error}</p>
              </div>
            </div>
          )}

          {/* Verification Result Summary */}
          {!isVerifying && verificationData && (
            <div className="flex flex-col gap-4">
              <div className="bg-surface border border-border rounded-md p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-textPrimary text-sm font-mono">
                      {verificationData.repo}
                    </span>
                    <span className="bg-border text-textMuted font-mono text-[10px] px-1.5 py-0.5 rounded">
                      branch: {verificationData.branch}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="bg-emerald-950/40 border border-emerald-500/30 text-emerald-400 font-mono text-xs px-2.5 py-1 rounded">
                      {completedCount} of {totalMilestones} Milestones Complete
                    </span>
                    {inProgressCount > 0 && (
                      <span className="bg-amber-950/40 border border-amber-500/30 text-amber-400 font-mono text-xs px-2.5 py-1 rounded">
                        {inProgressCount} In Progress
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-textMuted text-xs leading-relaxed">
                  {verificationData.summary}
                </p>

                {verificationData.warnings && verificationData.warnings.length > 0 && (
                  <div className="flex flex-col gap-1.5 pt-2 border-t border-border/40">
                    {verificationData.warnings.map((w, idx) => (
                      <div
                        key={idx}
                        className="bg-amber-950/30 border border-amber-800/50 rounded p-2 text-amber-300 font-mono text-[10px] flex items-center gap-2"
                      >
                        <AlertTriangle size={13} className="shrink-0 text-amber-400" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

                {verificationDiff && verificationDiff.changes.length > 0 && (
                  <div className="bg-surface border border-accent/30 rounded-md p-3.5 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-accent font-semibold">Changes since last check</span>
                      <span className={verificationDiff.completedDelta >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
                        {verificationDiff.completedDelta > 0 ? `+${verificationDiff.completedDelta}` : verificationDiff.completedDelta} completed
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {verificationDiff.changes.map((c) => (
                        <div key={c.index} className="text-[11px] font-mono text-textMuted flex items-center gap-2 flex-wrap">
                          <span className="text-textPrimary font-semibold">{c.title}:</span>
                          <span>{c.before}</span>
                          <ArrowRight size={10} className="text-textFaint" />
                          <span className={c.direction === 'up' ? 'text-emerald-400' : 'text-amber-400'}>
                            {c.after}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="font-mono text-[11px] text-textFaint">
                      Verified with {formatModelLabel(verificationData.verifiedWith)}
                      {verificationData.thinkingLevel
                        ? ` (Thinking: ${String(verificationData.thinkingLevel).toUpperCase()})`
                        : ''}
                    </span>
                    {saveNotice && (
                      <span className="font-mono text-[11px] text-emerald-400">
                        • {saveNotice}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {localHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowHistory((v) => !v)}
                        className="flex items-center gap-1.5 text-xs font-mono text-textMuted hover:text-accent transition-colors cursor-pointer"
                      >
                        <History size={12} />
                        <span>History ({localHistory.length})</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        triggerBounce(e.currentTarget)
                        handleResetVerification()
                      }}
                      className="flex items-center gap-1.5 text-xs font-mono text-textMuted hover:text-textPrimary transition-colors cursor-pointer"
                    >
                      <RotateCcw size={12} />
                      <span>Verify another repository</span>
                    </button>
                  </div>
                </div>

                {showHistory && localHistory.length > 0 && (
                  <div className="bg-surface border border-border rounded-md p-3 flex flex-col gap-1.5">
                    {localHistory.map((snap, idx) => (
                      <div
                        key={snap.verifiedAt || idx}
                        className="flex items-center justify-between gap-2 text-[11px] font-mono text-textMuted"
                      >
                        <span className="truncate">{snap.repo || 'repository'}</span>
                        <span className="shrink-0">
                          {snap.completedCount}/{snap.totalMilestones} complete ·{' '}
                          {snap.verifiedAt ? new Date(snap.verifiedAt).toLocaleDateString() : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          )}

          {/* Repository Input Form */}
          {!isVerifying && !verificationData && (
            <form onSubmit={handleVerify} className="flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={repoUrl}
                    onChange={(e) => {
                      setRepoUrl(e.target.value)
                      setError(null)
                    }}
                    placeholder="https://github.com/username/repository or username/repository"
                    className="w-full bg-surface border border-border focus:border-accent rounded-md px-3.5 py-2.5 text-textPrimary font-mono text-xs placeholder:text-textFaint focus:outline-none transition-colors"
                  />
                </div>
                <RepoPicker
                  githubUsername={githubHandle}
                  onSelectRepo={(url) => {
                    setRepoUrl(url)
                    setError(null)
                  }}
                />
                <button
                  type="submit"
                  disabled={!repoUrl.trim()}
                  onClick={(e) => triggerBounce(e.currentTarget)}
                  className="bg-accent text-bg hover:bg-accent/90 disabled:opacity-40 disabled:hover:bg-accent px-5 py-2.5 rounded-md font-bold text-xs flex items-center gap-2 transition-colors shrink-0"
                >
                  <Sparkles size={14} />
                  <span>Verify Progress</span>
                </button>
              </div>
              <p className="font-mono text-[11px] text-textFaint">
                * Evaluates public repositories (GitHub REST API limit: 60 req/hr unauthenticated).
              </p>
            </form>
          )}
        </div>

        <div className="h-px bg-border" />

        {/* Footer actions */}
        <div className="results-stagger-item flex items-center justify-between">
          <button
            type="button"
            onClick={(e) => {
              triggerBounce(e.currentTarget)
              onRegenerate()
            }}
            className="bg-border px-5 py-3 rounded-md font-semibold text-textPrimary text-[13px] hover:bg-border/80 transition-colors"
          >
            Regenerate Idea
          </button>
          <button
            type="button"
            onClick={(e) => {
              triggerBounce(e.currentTarget)
              onAdjust()
            }}
            className="px-5 py-3 rounded-md font-medium text-textMuted text-[13px] hover:text-textPrimary transition-colors"
          >
            Adjust inputs
          </button>
        </div>
      </div>
    </AppShell>
  )
}
