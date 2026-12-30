import Brand from './Brand'
import { Github, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function AppShell({ onOpenDashboard, children }) {
  const { user, signOut } = useAuth()
  const handle =
    user?.reloadUserInfo?.screenName ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    ''

  return (
    <div className="relative flex min-h-screen flex-col bg-[#060709]">
      <header className="relative z-10 flex h-16 shrink-0 items-center justify-between border-b border-white/10 bg-[#06090f]/65 px-6 backdrop-blur-md sm:px-12">
        <div className="flex items-center gap-3">
          <Brand size="md" />
          <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-textMuted">
            v1.0.4
          </span>
        </div>
        <div className="flex items-center gap-4 sm:gap-6 text-[13px] text-textMuted">
          <span className="hidden md:inline">Documentation</span>
          {onOpenDashboard ? (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="cursor-pointer text-[13px] transition-colors hover:text-textPrimary"
            >
              Dashboard
            </button>
          ) : (
            <span>Dashboard</span>
          )}
          <div className="hidden h-4 w-px bg-white/15 sm:block" />
          {user ? (
            <div className="flex items-center gap-3">
              <span className="hidden sm:flex items-center gap-1.5 font-mono text-xs text-textPrimary">
                <Github size={14} className="text-accent" />
                <span>@{handle || 'builder'}</span>
              </span>
              <button
                type="button"
                onClick={() => signOut()}
                title="Sign out"
                aria-label="Sign out"
                className="flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1 font-mono text-[11px] text-textMuted transition-colors hover:border-white/25 hover:text-textPrimary cursor-pointer"
              >
                <LogOut size={12} />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <div className="hidden items-center gap-2 font-mono text-xs sm:flex">
              <Github size={16} />
              <span>build-it-labs</span>
            </div>
          )}
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center overflow-hidden px-4 py-12 sm:px-12 sm:py-16">
        <div className="relative z-10 flex w-full justify-center">{children}</div>
      </main>

      <footer className="relative z-10 flex shrink-0 items-center justify-between border-t border-white/10 bg-[#06090f]/55 px-6 py-6 text-xs text-textFaint backdrop-blur-md sm:px-12">
        <span>© 2026 <Brand size="sm" className="inline" />. Under MIT License.</span>
        <div className="flex gap-4 font-mono text-[11px]">
          <span>Terms</span>
          <span>Telemetry: Off</span>
        </div>
      </footer>
    </div>
  )
}
