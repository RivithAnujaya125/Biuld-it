import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Github, Loader2, Search, Star } from 'lucide-react'

const SAFE_USER_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/

export default function RepoPicker({ githubUsername, onSelectRepo }) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [repos, setRepos] = useState([])
  const [fetchError, setFetchError] = useState('')
  const [query, setQuery] = useState('')
  const [loadedFor, setLoadedFor] = useState('')
  const rootRef = useRef(null)

  const handle = String(githubUsername || '').trim().replace(/^@/, '')
  const canFetch = SAFE_USER_RE.test(handle)

  useEffect(() => {
    if (!open) return undefined
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const loadRepos = async () => {
    if (!canFetch || loadedFor === handle) return
    setLoading(true)
    setFetchError('')
    try {
      const res = await fetch(
        `https://api.github.com/users/${encodeURIComponent(handle)}/repos?per_page=50&sort=updated`,
        { headers: { Accept: 'application/vnd.github.v3+json' } }
      )
      if (!res.ok) {
        setFetchError(
          res.status === 403
            ? 'GitHub rate limit reached — paste the URL manually.'
            : `Could not load repos for @${handle}.`
        )
        return
      }
      const data = await res.json()
      const list = (Array.isArray(data) ? data : [])
        .filter((r) => r && !r.private && typeof r.full_name === 'string')
        .map((r) => ({
          id: r.id,
          name: r.name,
          fullName: r.full_name,
          language: r.language || '',
          stars: Number(r.stargazers_count || 0),
          url: r.html_url || `https://github.com/${r.full_name}`,
        }))
      setRepos(list)
      setLoadedFor(handle)
    } catch {
      setFetchError('Network error — paste the repo URL manually.')
    } finally {
      setLoading(false)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return repos
    return repos.filter(
      (r) => r.name.toLowerCase().includes(q) || r.language.toLowerCase().includes(q)
    )
  }, [repos, query])

  if (!canFetch) return null

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) loadRepos()
        }}
        className="flex items-center gap-1.5 text-[11px] font-mono text-textMuted hover:text-accent border border-border hover:border-accent/50 bg-surface rounded-md px-3 py-2.5 h-full transition-colors cursor-pointer shrink-0"
      >
        <Github size={12} />
        <span>Pick repo</span>
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 sm:left-auto sm:right-0 mt-1.5 w-72 rounded-md border border-border bg-surface shadow-2xl z-40 p-2 flex flex-col gap-2">
          <div className="relative flex items-center">
            <Search size={12} className="absolute left-2.5 text-textFaint pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search @${handle} repos…`}
              className="w-full bg-surfaceMuted border border-border rounded px-2.5 py-1.5 pl-7 text-xs font-mono text-textPrimary placeholder:text-textFaint focus:outline-none focus:border-accent"
            />
          </div>

          <div className="max-h-56 overflow-y-auto flex flex-col gap-1">
            {loading && (
              <div className="flex items-center justify-center gap-2 py-6 text-xs font-mono text-textFaint">
                <Loader2 size={13} className="animate-spin" />
                <span>Loading repos…</span>
              </div>
            )}
            {!loading && fetchError && (
              <p className="text-[11px] font-mono text-amber-300 px-2 py-3">{fetchError}</p>
            )}
            {!loading && !fetchError && filtered.length === 0 && (
              <p className="text-[11px] font-mono text-textFaint px-2 py-3 text-center">
                No public repos match.
              </p>
            )}
            {!loading &&
              !fetchError &&
              filtered.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onSelectRepo(r.url)
                    setOpen(false)
                  }}
                  className="text-left rounded px-2.5 py-2 hover:bg-surfaceMuted transition-colors cursor-pointer flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-textPrimary truncate">{r.name}</div>
                    {r.language && (
                      <div className="text-[10px] font-mono text-textFaint">{r.language}</div>
                    )}
                  </div>
                  {r.stars > 0 && (
                    <span className="flex items-center gap-1 text-[10px] font-mono text-textFaint shrink-0">
                      <Star size={10} />
                      {r.stars}
                    </span>
                  )}
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
