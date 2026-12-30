import { CheckCircle2, Circle, Clock, Github, Sparkles } from 'lucide-react'
import AppShell from './AppShell'

import { useAuth } from '../context/AuthContext'

export default function SharedProofView({ proof, onGenerateOwn, onOpenDashboard }) {
  const { user } = useAuth()
  const milestones = Array.isArray(proof?.milestones) ? proof.milestones : []
  const statuses = Array.isArray(proof?.milestone_statuses) ? proof.milestone_statuses : []
  const completedCount = statuses.filter((s) => s?.status === 'Complete').length
  const totalCount = milestones.length
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0

  return (
    <AppShell onOpenDashboard={onOpenDashboard}>
      <div className="bg-surface border border-border rounded-lg p-6 sm:p-10 w-full max-w-[760px] shadow-[0_8px_12px_rgba(0,0,0,0.5)] flex flex-col gap-7">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="text-accent uppercase font-semibold">Shared Proof</span>
            <span className="w-2 h-px bg-border" />
            <span className="text-textMuted">Read-Only Roadmap</span>
          </div>
          <span className="bg-accent/10 border border-accent/40 text-accent font-mono text-[11px] px-2.5 py-1 rounded">
            {completedCount}/{totalCount} Complete ({percent}%)
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="text-[30px] font-extrabold leading-tight text-textPrimary">
            {proof.project_title}
          </h1>
          {proof.description && <p className="text-textMuted text-sm leading-relaxed">{proof.description}</p>}
          {proof.repo && (
            <div className="flex items-center gap-2 pt-1 font-mono text-xs text-textFaint">
              <Github size={13} className="text-accent" />
              <a
                href={`https://github.com/${proof.repo}`}
                target="_blank"
                rel="noreferrer noopener"
                className="text-accent hover:underline"
              >
                {proof.repo}
              </a>
              {proof.timeframe_label && <span>· {proof.timeframe_label}</span>}
            </div>
          )}
        </div>

        {proof.resume_bullet && (
          <div className="bg-surfaceMuted border border-border rounded-md p-4">
            <div className="font-mono text-[10px] uppercase text-textFaint mb-1">Resume One-Liner</div>
            <p className="text-textPrimary text-xs leading-relaxed">{proof.resume_bullet}</p>
          </div>
        )}

        {proof.tech_stack?.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {proof.tech_stack.map((tech) => (
              <span
                key={tech}
                className="bg-accent/10 border border-accent/50 rounded-md px-2.5 py-1 font-mono text-xs text-accent"
              >
                {tech}
              </span>
            ))}
          </div>
        )}

        <div className="h-px bg-border" />

        <div className="flex flex-col gap-4">
          <div className="text-xs font-semibold uppercase text-textMuted">Milestones</div>
          {milestones.map((m, idx) => {
            const status = statuses[idx]?.status || 'Not Started'
            const Icon =
              status === 'Complete' ? CheckCircle2 : status === 'In Progress' ? Clock : Circle
            const tone =
              status === 'Complete'
                ? 'text-emerald-400'
                : status === 'In Progress'
                  ? 'text-amber-400'
                  : 'text-zinc-500'
            return (
              <div
                key={idx}
                className="bg-surfaceMuted border border-border rounded-md p-4 flex items-start gap-3"
              >
                <Icon size={16} className={`${tone} shrink-0 mt-0.5`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <span className="font-semibold text-sm text-textPrimary">{m.title}</span>
                    {m.estimated_time && (
                      <span className="font-mono text-[10px] text-textMuted bg-border rounded px-2 py-0.5">
                        {m.estimated_time}
                      </span>
                    )}
                  </div>
                  {m.description && (
                    <p className="text-xs text-textMuted mt-1 leading-relaxed">{m.description}</p>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="h-px bg-border" />

        <div className="flex items-center justify-between flex-wrap gap-3">
          <span className="font-mono text-[11px] text-textFaint">
            Scoped with build.it
          </span>
          <button
            type="button"
            onClick={onGenerateOwn}
            className="bg-accent text-bg font-bold text-xs px-4 py-2.5 rounded-md flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Sparkles size={13} />
            <span>{user ? 'Generate Your Own Roadmap' : 'Sign in to Build Yours'}</span>
          </button>
        </div>
      </div>
    </AppShell>
  )
}
