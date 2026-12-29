import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  AnimatePresence,
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from 'motion/react'
import {
  ArrowRight,
  Bell,
  Check,
  CheckSquare,
  ClipboardCopy,
  Clock,
  CodeXml,
  Copy,
  Download,
  Eye,
  FileJson,
  FolderGit2,
  Github,
  Home,
  LayoutGrid,
  LogOut,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import Brand from './Brand'
import ProfileSettings from './ProfileSettings'
import { deleteRoadmap, getUserRoadmaps, renameRoadmap, saveRoadmap } from '../lib/roadmaps'
import { formatFirestoreUserMessage, isPermissionDeniedError } from '../lib/firebaseErrors'
import {
  getDuplicatePayload,
  roadmapToMarkdown,
  slugifyTitle,
  sortRoadmaps,
} from '../lib/roadmapActions'

/* ── Palette & Theme Persistence ─────────────────────────────────────────── */
const THEME_KEY = 'buildit_dash_theme'
const PALETTE_KEY = 'buildit_dash_palette'

const PALETTE_OPTS = [
  { id: 'ocean', label: 'Ocean', sw: ['#173f5f', '#9fcbef', '#9fdce0', '#8fc6d6'] },
  { id: 'mono', label: 'Mono', sw: ['#121212', '#ffffff', '#e2e2de', '#a6a6a1'] },
  { id: 'sage', label: 'Sage', sw: ['#234a3a', '#bfe0c4', '#ece2a8', '#e9c9a7'] },
  { id: 'pastel', label: 'Pastel', sw: ['#a9d2f1', '#a7e1ca', '#f1e08f', '#f6b4a3'] },
]

// Common GitHub language colors
const LANG_COLORS = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572A5',
  Java: '#b07219',
  Go: '#00ADD8',
  Rust: '#dea584',
  HTML: '#e34c26',
  CSS: '#563d7c',
  C: '#555555',
  'C++': '#f34b7d',
  'C#': '#178600',
  Ruby: '#701516',
  PHP: '#4F5D95',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
}

/* ── Motion Curves ───────────────────────────────────────────────────────── */
const EXPO = [0.16, 1, 0.3, 1]
const IN_OUT = [0.65, 0, 0.35, 1]
const CALM = [0.22, 1, 0.36, 1]

/* ── Scoped Corbel Design Tokens (adapted for build.it) ──────────────────── */
const CORBEL_STYLE = `
.cb{
  --cb-bg:#e6ecef;--cb-mesh-a:#bcd9f2;--cb-mesh-b:#bfe6d6;--cb-mesh-c:#f6cfc7;
  --cb-glass:rgba(255,255,255,.54);--cb-glass-2:rgba(255,255,255,.7);--cb-glass-3:rgba(255,255,255,.9);--cb-rim:rgba(255,255,255,.85);
  --cb-float:#fbfcfd;--cb-surface:#fbfcfd;--cb-surface-2:rgba(255,255,255,.55);
  --cb-well:rgba(20,32,42,.06);--cb-line:rgba(20,32,42,.09);--cb-line-2:rgba(20,32,42,.16);
  --cb-shadow:0 1px 0 rgba(255,255,255,.7) inset,0 24px 48px -30px rgba(28,60,82,.26);
  --cb-shadow-pop:0 24px 60px -18px rgba(20,40,56,.34),0 2px 6px rgba(20,40,56,.08);
  --cb-text:#14202a;--cb-muted:#4c5a65;--cb-faint:#5f6d78;
  --cb-primary:#2a6f9a;--cb-primary-2:#8ec3ea;--cb-primary-ink:#1d5578;--cb-primary-soft:#d6e8f5;
  --cb-pill:#14202a;--cb-on-pill:#f3f7f8;--cb-dock:#14202a;--cb-on-dock:#f3f7f8;
  --cb-sky:#a9d2f1;--cb-mint:#a7e1ca;--cb-coral:#f6b4a3;--cb-lemon:#f1e08f;
  --cb-ocean:#173f5f;--cb-oc-1:#9fcbef;--cb-oc-2:#9fdce0;--cb-oc-3:#ffffff;--cb-sat:1;
  --cb-c1:#2a6f9a;--cb-c2:#8ec3ea;--cb-c3:#2f9a7e;--cb-c4:#df7659;--cb-c5:#cf9426;
  --cb-hatch:rgba(42,111,154,.22);--cb-hatch-bg:rgba(42,111,154,.05);
  --cb-up:#22735c;--cb-up-soft:#d5eee4;--cb-down:#b1412a;--cb-down-soft:#f8e1da;
  --cb-warn:#85580a;--cb-warn-soft:#f5ead2;--cb-sea:#1b6e78;--cb-sea-soft:#d3ecee;
  color-scheme:light;color:var(--cb-text);background:var(--cb-bg);
  font-family:'Sora','Inter',ui-sans-serif,system-ui,-apple-system,sans-serif;
  font-size:14px;font-weight:500;line-height:1.45;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;
}
.cb[data-theme="dark"]{
  --cb-bg:#080c12;--cb-mesh-a:rgba(0,180,220,.22);--cb-mesh-b:rgba(46,160,128,.16);--cb-mesh-c:rgba(30,64,120,.24);
  --cb-glass:rgba(255,255,255,.045);--cb-glass-2:rgba(255,255,255,.08);--cb-glass-3:#16202a;--cb-rim:rgba(255,255,255,.085);
  --cb-float:#121922;--cb-surface:#121a23;--cb-surface-2:rgba(255,255,255,.05);
  --cb-well:rgba(255,255,255,.065);--cb-line:rgba(255,255,255,.09);--cb-line-2:rgba(255,255,255,.16);
  --cb-shadow:0 1px 0 rgba(255,255,255,.05) inset,0 24px 48px -30px rgba(0,0,0,.72);
  --cb-shadow-pop:0 24px 60px -18px rgba(0,0,0,.78),0 0 0 1px rgba(255,255,255,.08);
  --cb-text:#edf3f7;--cb-muted:#9eabb5;--cb-faint:#7d8b96;
  --cb-primary:#00d8ea;--cb-primary-2:#7de9f5;--cb-primary-ink:#7de9f5;--cb-primary-soft:rgba(0,216,234,.14);
  --cb-pill:#e8f2f7;--cb-on-pill:#091117;--cb-dock:rgba(255,255,255,.075);--cb-on-dock:#edf3f7;--cb-ocean:#103047;
  --cb-c1:#00d8ea;--cb-c2:#8fd8eb;--cb-c3:#5fcaa8;--cb-c4:#f09a82;--cb-c5:#e7b552;
  --cb-hatch:rgba(0,216,234,.22);--cb-hatch-bg:rgba(0,216,234,.05);
  --cb-up:#6fd3b0;--cb-up-soft:rgba(111,211,176,.14);--cb-down:#f2937c;--cb-down-soft:rgba(242,147,124,.14);
  --cb-warn:#e8bd62;--cb-warn-soft:rgba(232,189,98,.14);--cb-sea:#6ccbd3;--cb-sea-soft:rgba(108,203,211,.14);
  color-scheme:dark;
}
.cb[data-theme="light"] .brand-wordmark{color:var(--cb-text)}
.cb[data-palette="mono"]{
  --cb-bg:#efefed;--cb-mesh-a:#e1e1de;--cb-mesh-b:#f9f9f7;--cb-mesh-c:#e6e6e3;
  --cb-glass:rgba(255,255,255,.64);--cb-glass-2:rgba(255,255,255,.78);--cb-glass-3:rgba(255,255,255,.94);--cb-rim:rgba(255,255,255,.92);
  --cb-text:#121212;--cb-muted:#4f4f4c;--cb-faint:#636360;
  --cb-primary:#121212;--cb-primary-2:#a3a39e;--cb-primary-ink:#121212;--cb-primary-soft:#e4e4e1;
  --cb-pill:#121212;--cb-on-pill:#f6f6f4;--cb-dock:#121212;--cb-on-dock:#f6f6f4;
  --cb-sky:#121212;--cb-mint:#ffffff;--cb-lemon:#e2e2de;--cb-coral:#d2d2cd;
  --cb-ocean:#121212;--cb-oc-1:#ffffff;--cb-oc-2:#8e8e89;--cb-oc-3:#cfcfca;
  --cb-c1:#121212;--cb-c2:#b4b4af;--cb-c3:#6a6a66;--cb-c4:#8e8e89;--cb-c5:#c8c8c3;
  --cb-hatch:rgba(0,0,0,.16);--cb-hatch-bg:rgba(0,0,0,.035);--cb-sat:0;
}
.cb[data-palette="mono"][data-theme="dark"]{
  --cb-bg:#080c12;--cb-mesh-a:rgba(255,255,255,.05);--cb-mesh-b:rgba(255,255,255,.025);--cb-mesh-c:rgba(255,255,255,.035);
  --cb-glass:rgba(255,255,255,.045);--cb-glass-2:rgba(255,255,255,.08);--cb-glass-3:#1e1e21;--cb-rim:rgba(255,255,255,.075);
  --cb-float:#18181b;--cb-surface:#161618;
  --cb-text:#ededeb;--cb-muted:#a9a9a5;--cb-faint:#8e8e8a;
  --cb-primary:#ededeb;--cb-primary-2:#6c6c68;--cb-primary-ink:#ffffff;--cb-primary-soft:rgba(255,255,255,.1);
  --cb-pill:#ededeb;--cb-on-pill:#111111;--cb-dock:rgba(255,255,255,.08);--cb-on-dock:#ededeb;
  --cb-sky:#f0f0ee;--cb-mint:#d6d6d2;--cb-lemon:#c2c2bd;--cb-coral:#ababa6;--cb-ocean:#1e1e22;
  --cb-c1:#ededeb;--cb-c2:#6c6c68;--cb-c3:#a9a9a5;--cb-c4:#8e8e8a;--cb-c5:#c4c4bf;
  --cb-hatch:rgba(255,255,255,.2);--cb-hatch-bg:rgba(255,255,255,.04);
}
.cb[data-palette="ocean"]{
  --cb-bg:#e4ebf0;--cb-mesh-a:#b4d3ef;--cb-mesh-b:#b6e2e6;--cb-mesh-c:#cfe0f3;
  --cb-sky:#9fcbef;--cb-mint:#9fdce0;--cb-lemon:#cfe3f5;--cb-coral:#8fc6d6;
  --cb-ocean:#173f5f;--cb-oc-1:#9fcbef;--cb-oc-2:#9fdce0;--cb-oc-3:#ffffff;
}
.cb[data-palette="ocean"][data-theme="dark"]{
  --cb-bg:#080e14;--cb-mesh-a:rgba(0,185,220,.26);--cb-mesh-b:rgba(40,160,170,.2);--cb-mesh-c:rgba(45,100,180,.2);
  --cb-ocean:#143a56;--cb-sky:#9fcbef;--cb-mint:#9fdce0;--cb-lemon:#cfe3f5;--cb-coral:#8fc6d6;
}
.cb[data-palette="sage"]{
  --cb-bg:#e9ebe4;--cb-mesh-a:#cfe3c8;--cb-mesh-b:#e6e2c6;--cb-mesh-c:#c9e2d6;
  --cb-primary:#2f6b4f;--cb-primary-2:#9ccdb2;--cb-primary-ink:#245640;--cb-primary-soft:#dcede3;
  --cb-sky:#bfe0c4;--cb-mint:#a9dcc6;--cb-lemon:#ece2a8;--cb-coral:#e9c9a7;
  --cb-ocean:#234a3a;--cb-oc-1:#bfe0c4;--cb-oc-2:#ece2a8;--cb-oc-3:#ffffff;
  --cb-c1:#2f6b4f;--cb-c2:#9ccdb2;--cb-c3:#5c9a3e;--cb-c4:#d0864f;--cb-c5:#c79a2a;
  --cb-hatch:rgba(47,107,79,.22);--cb-hatch-bg:rgba(47,107,79,.05);
}
.cb[data-palette="sage"][data-theme="dark"]{
  --cb-bg:#0c120f;--cb-mesh-a:rgba(80,160,110,.26);--cb-mesh-b:rgba(200,180,90,.12);--cb-mesh-c:rgba(60,150,130,.18);
  --cb-primary:#8fd1ad;--cb-primary-2:#b9e3c8;--cb-primary-ink:#b9e3c8;--cb-primary-soft:rgba(143,209,173,.15);--cb-ocean:#234c3b;
  --cb-sky:#bfe0c4;--cb-mint:#a9dcc6;--cb-lemon:#ece2a8;--cb-coral:#e9c9a7;
  --cb-c1:#8fd1ad;--cb-c2:#c9e8d3;--cb-c3:#a6d36f;--cb-c4:#f0a576;--cb-c5:#e7c159;
  --cb-hatch:rgba(150,215,175,.26);--cb-hatch-bg:rgba(150,215,175,.06);
}
.cb[data-palette="pastel"][data-theme="dark"]{
  --cb-bg:#0c1117;--cb-mesh-a:rgba(90,155,220,.26);--cb-mesh-b:rgba(60,175,140,.2);--cb-mesh-c:rgba(230,135,110,.16);
  --cb-sky:#a9d2f1;--cb-mint:#a7e1ca;--cb-lemon:#f1e08f;--cb-coral:#f6b4a3;--cb-ocean:#1e425e;
}
.cb *,.cb *::before,.cb *::after{box-sizing:border-box}
.cb-muted{color:var(--cb-muted)}.cb-faint{color:var(--cb-faint)}
.cb-pane{position:relative;min-width:0;border-radius:22px;background:var(--cb-glass);box-shadow:inset 0 0 0 1px var(--cb-rim),var(--cb-shadow)}
.cb-float{background:var(--cb-float);box-shadow:var(--cb-shadow-pop),inset 0 0 0 1px var(--cb-line)}
.cb-well{background:var(--cb-well)}
.cb-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:40px;padding:0 16px;border-radius:999px;background:var(--cb-glass-2);box-shadow:inset 0 0 0 1px var(--cb-line-2);color:var(--cb-text);font-weight:600;font-size:13px;white-space:nowrap;transition:background-color .2s,color .2s,transform .15s}
.cb-btn:hover{background:var(--cb-glass-3)}
.cb-btn-ink{background:var(--cb-pill);color:var(--cb-on-pill);box-shadow:none}
.cb-btn-ink:hover{background:color-mix(in srgb,var(--cb-pill) 86%,var(--cb-primary))}
.cb-btn-ghost{background:transparent;box-shadow:none;color:var(--cb-muted)}
.cb-btn-ghost:hover{background:var(--cb-well);color:var(--cb-text)}
.cb-btn-sm{height:34px;padding:0 13px;font-size:12px}
.cb-input{width:100%;height:40px;padding:0 14px;border:0;border-radius:999px;background:var(--cb-glass-2);box-shadow:inset 0 0 0 1px var(--cb-line-2);color:var(--cb-text);font:inherit;transition:box-shadow .2s}
.cb-input-search{height:36px;padding-left:38px;font-size:12.5px}
.cb-select{width:auto;min-width:124px;height:36px;padding:0 32px 0 14px;font-size:12px;font-weight:500;cursor:pointer;appearance:none;-webkit-appearance:none;background-image:linear-gradient(45deg,transparent 50%,var(--cb-faint) 50%),linear-gradient(135deg,var(--cb-faint) 50%,transparent 50%);background-position:calc(100% - 17px) 16px,calc(100% - 12px) 16px;background-size:5px 5px,5px 5px;background-repeat:no-repeat}
.cb-select option{background:var(--cb-dock);color:var(--cb-text)}
.cb-input::placeholder{color:var(--cb-faint)}
.cb-input:focus{outline:none;box-shadow:inset 0 0 0 1.5px var(--cb-primary)}
.cb-tile{
  --cb-text:#14202a;--cb-muted:rgba(20,32,42,.78);--cb-faint:rgba(20,32,42,.72);
  --cb-well:rgba(20,32,42,.08);--cb-line:rgba(20,32,42,.12);--cb-line-2:rgba(20,32,42,.22);
  --cb-surface:rgba(255,255,255,.72);--cb-primary:#14202a;--cb-primary-ink:#14202a;
  --cb-c1:#14202a;--cb-c2:rgba(20,32,42,.32);--cb-c3:#14202a;
  color:var(--cb-text);border-radius:22px;
}
.cb-sky{background:var(--cb-sky)}.cb-mint{background:var(--cb-mint)}.cb-lemon{background:var(--cb-lemon)}.cb-coral{background:var(--cb-coral)}
.cb-ocean,.cb[data-palette="mono"]:not([data-theme="dark"]) .cb-sky{
  --cb-text:#f3f7f8;--cb-muted:rgba(243,247,248,.8);--cb-faint:rgba(243,247,248,.7);
  --cb-well:rgba(255,255,255,.12);--cb-line:rgba(255,255,255,.14);--cb-line-2:rgba(255,255,255,.24);
  --cb-surface:var(--cb-ocean);--cb-primary:#f3f7f8;--cb-primary-ink:#f3f7f8;
  --cb-c1:var(--cb-oc-1);--cb-c2:var(--cb-oc-2);--cb-c4:var(--cb-oc-3);
  color:var(--cb-text);
}
.cb-ocean{background:var(--cb-ocean);border-radius:22px}
.cb-hatch{background:repeating-linear-gradient(-45deg,var(--cb-hatch) 0 2px,transparent 2px 7px),var(--cb-hatch-bg)}
.cb-lens{background:linear-gradient(180deg,var(--cb-primary-2),var(--cb-primary) 45%,var(--cb-primary-ink));box-shadow:inset 0 1px 0 rgba(255,255,255,.35)}
.cb-tip{background:var(--cb-pill);color:var(--cb-on-pill);box-shadow:var(--cb-shadow-pop)}
.cb-mesh i{position:absolute;border-radius:50%;filter:blur(64px);opacity:.92}
.cb-mesh i:nth-child(1){width:58vmax;height:58vmax;left:-16vmax;top:-20vmax;background:radial-gradient(closest-side,var(--cb-mesh-a),transparent);animation:cb-drift-a 28s ease-in-out infinite alternate}
.cb-mesh i:nth-child(2){width:64vmax;height:64vmax;right:-20vmax;bottom:-24vmax;background:radial-gradient(closest-side,var(--cb-mesh-b),transparent);animation:cb-drift-b 34s ease-in-out infinite alternate}
.cb-mesh i:nth-child(3){width:44vmax;height:44vmax;right:10vmax;top:-14vmax;background:radial-gradient(closest-side,var(--cb-mesh-c),transparent);animation:cb-drift-c 24s ease-in-out infinite alternate}
@keyframes cb-drift-a{to{transform:translate3d(7vmax,5vmax,0) scale(1.06)}}
@keyframes cb-drift-b{to{transform:translate3d(-6vmax,-4vmax,0) scale(1.08)}}
@keyframes cb-drift-c{to{transform:translate3d(-5vmax,6vmax,0) scale(.94)}}
.cb-dock-btn{position:relative;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;opacity:.76;transition:opacity .2s,background-color .2s;color:var(--cb-on-dock)}
.cb-dock-btn:hover,.cb-dock-btn:focus-visible,.cb-dock-btn[aria-current="page"],.cb-dock-btn[aria-expanded="true"]{opacity:1;background:rgba(255,255,255,.14)}
.cb-dock-btn[aria-current="page"]::after{content:'';position:absolute;right:3px;top:50%;width:5px;height:5px;margin-top:-2.5px;border-radius:50%;background:var(--cb-primary)}
.cb-tipr{position:absolute;left:calc(100% + 14px);top:50%;translate:0 -50%;padding:6px 10px;border-radius:10px;background:var(--cb-float);color:var(--cb-text);box-shadow:var(--cb-shadow-pop);font-size:12px;font-weight:600;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .18s}
.cb-dock-btn:hover .cb-tipr,.cb-dock-btn:focus-visible .cb-tipr{opacity:1}
@media (max-width:1023.98px){
  .cb-dock-btn[aria-current="page"]::after{right:auto;left:50%;top:auto;bottom:3px;margin:0 0 0 -2.5px}
  .cb-tipr{display:none}
}
.cb-row{transition:background-color .15s}
.cb-row:hover{background:var(--cb-surface-2)}
.cb-profile-wrap{color:var(--cb-text)}
.cb-profile-wrap .max-w-md{max-width:none!important;margin-left:0!important;margin-right:0!important}
.cb-profile-wrap .bg-card{background:transparent!important;border-color:transparent!important;box-shadow:none!important;color:var(--cb-text)!important}
.cb-profile-wrap .bg-card>div,.cb-profile-wrap .bg-card form>div{padding:0!important}
.cb-profile-wrap .bg-card>div+div,.cb-profile-wrap .bg-card form{margin-top:16px!important}
.cb-profile-wrap .bg-card form>div+div{margin-top:16px!important}
.cb-profile-wrap .bg-card h3{color:var(--cb-text)!important;font-size:16px!important;font-weight:700!important}
.cb-profile-wrap .text-muted-foreground,.cb-profile-wrap .text-textFaint{color:var(--cb-muted)!important}
.cb-profile-wrap label{color:var(--cb-text)!important;font-size:12px!important;font-weight:600!important}
.cb-profile-wrap input{background:var(--cb-glass-2)!important;border-color:var(--cb-line-2)!important;color:var(--cb-text)!important;border-radius:999px!important;padding-left:14px!important;padding-right:14px!important}
.cb-profile-wrap input::placeholder{color:var(--cb-faint)!important}
.cb-profile-wrap input:focus-visible{border-color:var(--cb-primary)!important;box-shadow:inset 0 0 0 1px var(--cb-primary)!important}
.cb-profile-wrap button{background:var(--cb-pill)!important;color:var(--cb-on-pill)!important;border-radius:999px!important;height:38px!important;padding:0 18px!important;font-weight:600!important;font-size:12.5px!important}
.cb-profile-wrap button:hover{opacity:.9}
.cb-profile-wrap [role="status"]{color:var(--cb-up)!important}
.cb-profile-wrap [role="alert"]{background:var(--cb-down-soft)!important;border-color:color-mix(in srgb,var(--cb-down) 35%,transparent)!important;color:var(--cb-down)!important}
.cb-profile-wrap [role="alert"] svg{color:var(--cb-down)!important}
.cb-scroll{scrollbar-width:thin;scrollbar-color:var(--cb-line-2) transparent}
.cb-noscroll{scrollbar-width:none}.cb-noscroll::-webkit-scrollbar{display:none}
@media (prefers-reduced-motion:reduce){.cb-mesh i{animation:none}}
::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}
`

/* ── Formatters & Helpers ────────────────────────────────────────────────── */
function formatDate(timestamp) {
  if (!timestamp) return 'Recent'
  let date
  if (timestamp.toDate) date = timestamp.toDate()
  else if (timestamp.seconds) date = new Date(timestamp.seconds * 1000)
  else date = new Date(timestamp)
  if (isNaN(date.getTime())) return 'Recent'
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function formatMemberSince(user) {
  if (user?.metadata?.creationTime) {
    const d = new Date(user.metadata.creationTime)
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  }
  return 'Active'
}

function timeAgo(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  if (isNaN(date.getTime())) return ''
  const diffInDays = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60 * 24))
  if (diffInDays <= 0) return 'today'
  if (diffInDays === 1) return 'yesterday'
  if (diffInDays < 7) return `${diffInDays}d ago`
  if (diffInDays < 30) return `${Math.floor(diffInDays / 7)}w ago`
  return `${Math.floor(diffInDays / 30)}mo ago`
}

function getProgress(r) {
  const totalM = Array.isArray(r.milestones) ? r.milestones.length : 0
  const statuses = Array.isArray(r.verification?.milestone_statuses)
    ? r.verification.milestone_statuses
    : []
  const doneM = statuses.filter((s) => s.status === 'Complete').length
  const percent = totalM > 0 ? Math.round((doneM / totalM) * 100) : 0
  return { totalM, doneM, percent, isVerified: statuses.length > 0 }
}

const fillY = (v, max) => (max <= 0 ? 100 : (1 - Math.min(1, v / max)) * 100)

/* ── Corbel UI Primitives ────────────────────────────────────────────────── */
function Count({ value, format = (n) => String(Math.round(n)), duration = 1.0, delay = 0, className = '' }) {
  const reduce = useReducedMotion()
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => format(v))
  useEffect(() => {
    if (reduce) {
      mv.set(value)
      return undefined
    }
    const c = animate(mv, value, { duration, delay, ease: [0.33, 1, 0.68, 1] })
    return () => c.stop()
  }, [value, duration, delay, reduce, mv])
  return <motion.span className={className}>{text}</motion.span>
}

function RiseTitle({ text }) {
  const words = text.split(' ')
  let n = 0
  return (
    <h1
      aria-label={text}
      className="whitespace-nowrap text-[28px] font-semibold leading-[1.06] tracking-[-0.03em] lg:text-[clamp(28px,2.4vw,38px)]"
    >
      {words.map((w, wi) => (
        <span key={`${text}-${wi}`} aria-hidden="true">
          <span className="-mb-[.08em] inline-block overflow-hidden pb-[.08em] align-top">
            {[...w].map((c, ci) => {
              const d = n++ * 0.02
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: '110%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.75, ease: EXPO, delay: d }}
                >
                  {c}
                </motion.span>
              )
            })}
          </span>
          {wi < words.length - 1 ? ' ' : null}
        </span>
      ))}
    </h1>
  )
}

function Segmented({ items, value, onChange, label, small = false, counts }) {
  const i = Math.max(0, items.findIndex((x) => x.id === value))
  return (
    <div
      role="group"
      aria-label={label}
      className="cb-well relative inline-grid auto-cols-fr grid-flow-col rounded-full p-[3px]"
    >
      <span
        className="pointer-events-none absolute inset-y-[3px] left-[3px]"
        style={{ width: `calc((100% - 6px) / ${items.length})` }}
        aria-hidden="true"
      >
        <motion.span
          className="block h-full rounded-full bg-[var(--cb-glass-3)] shadow-[0_2px_8px_rgba(0,0,0,.15)]"
          initial={false}
          animate={{ x: `${i * 100}%` }}
          transition={{ duration: 0.45, ease: EXPO }}
        />
      </span>
      {items.map((it) => {
        const on = it.id === value
        const n = counts?.[it.id]
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(it.id)}
            className={`relative z-[1] inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold transition-colors ${
              small ? 'h-7 px-3 text-xs' : 'h-8 px-3.5 text-[12.5px]'
            } ${on ? 'text-[var(--cb-text)]' : 'cb-muted hover:text-[var(--cb-text)]'}`}
          >
            {it.label}
            {n !== undefined && (
              <span
                className={`min-w-5 rounded-full px-1.5 text-center font-mono text-[10px] leading-[17px] ${
                  on ? 'bg-[var(--cb-primary-soft)] text-[var(--cb-primary-ink)]' : 'cb-well cb-faint'
                }`}
              >
                {n}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function PillTabs({ items, value, onSelect, label }) {
  const track = useRef(null)
  const l = useMotionValue(0)
  const r = useMotionValue(0)
  const t = useMotionValue(0)
  const b = useMotionValue(0)
  const op = useMotionValue(0)
  const clip = useTransform([l, r, t, b], ([a, c, d, e]) => `inset(${d}px ${c}px ${e}px ${a}px round 999px)`)
  const prev = useRef(null)
  const reduce = useReducedMotion()

  const place = useCallback(
    (animated) => {
      const box = track.current
      if (!box) return
      const el = value ? box.querySelector(`[data-tab="${value}"]`) : null
      if (!el || !el.offsetWidth) {
        animate(op, 0, { duration: 0.2 })
        prev.current = null
        return
      }
      const W = box.scrollWidth
      const H = box.offsetHeight
      const L0 = el.offsetLeft
      const R0 = W - (el.offsetLeft + el.offsetWidth)
      t.set(el.offsetTop)
      b.set(H - (el.offsetTop + el.offsetHeight))
      const p = prev.current
      prev.current = [L0, R0]
      if (!animated || reduce || !p) {
        l.set(L0)
        r.set(R0)
        animate(op, 1, { duration: 0.15 })
        return
      }
      animate(op, 1, { duration: 0.2 })
      const right = L0 > p[0]
      animate(l, L0, { duration: right ? 0.52 : 0.34, ease: right ? IN_OUT : CALM })
      animate(r, R0, { duration: right ? 0.34 : 0.52, ease: right ? CALM : IN_OUT })
    },
    [value, reduce, l, r, t, b, op]
  )

  useLayoutEffect(() => {
    place(true)
  }, [place])

  useEffect(() => {
    const box = track.current
    if (!box) return undefined
    const ro = new ResizeObserver(() => place(false))
    ro.observe(box)
    return () => ro.disconnect()
  }, [place])

  const row = (copy) =>
    items.map((it) => {
      const inner = (
        <>
          {it.label}
          {typeof it.count === 'number' && it.count > 0 && (
            <span
              className={`min-w-5 rounded-full px-1.5 text-center font-mono text-[10px] font-bold leading-4 ${
                copy ? 'bg-black/15' : 'cb-well'
              }`}
            >
              {it.count}
            </span>
          )}
        </>
      )
      const cls =
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-semibold'
      return copy ? (
        <span key={it.id} className={cls}>
          {inner}
        </span>
      ) : (
        <button
          key={it.id}
          type="button"
          data-tab={it.id}
          aria-current={it.id === value ? 'page' : undefined}
          onClick={() => onSelect(it.id)}
          className={`${cls} relative z-[1] transition-colors ${
            it.id === value ? '' : 'hover:bg-[var(--cb-well)]'
          }`}
        >
          {inner}
        </button>
      )
    })

  return (
    <nav
      aria-label={label}
      className="cb-noscroll min-w-0 max-w-full overflow-x-auto rounded-full bg-[var(--cb-glass)] shadow-[inset_0_0_0_1px_var(--cb-rim)]"
    >
      <div ref={track} className="relative flex w-max gap-0.5 p-1">
        {row(false)}
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[2] flex gap-0.5 bg-[var(--cb-pill)] p-1 text-[var(--cb-on-pill)]"
          style={{ clipPath: clip, opacity: op }}
        >
          {row(true)}
        </motion.span>
      </div>
    </nav>
  )
}

function Land({ i = 0, className = '', children, label }) {
  return (
    <motion.section
      aria-label={label}
      className={className}
      initial={{ opacity: 0, y: 20, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.72, ease: EXPO, delay: 0.05 + i * 0.06 }}
    >
      {children}
    </motion.section>
  )
}

function KpiTile({ i, tone, label, valueText, countValue, format, sub, more, onMore, children }) {
  return (
    <motion.article
      className={`cb-tile cb-${tone} grid min-w-0 gap-3 px-5 pb-4 pt-[18px] max-sm:gap-2 max-sm:p-3.5`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: CALM, delay: 0.14 + i * 0.07 }}
      whileHover={{ y: -3, transition: { duration: 0.35, ease: CALM } }}
    >
      <h2 className="cb-muted text-[12px] font-semibold">{label}</h2>
      <div className="flex items-end justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <p className="truncate whitespace-nowrap text-[24px] font-semibold leading-[1.1] tracking-[-0.025em] max-sm:text-[20px]">
            {typeof countValue === 'number' ? (
              <Count value={countValue} format={format} duration={1.1} delay={0.25} />
            ) : (
              valueText
            )}
          </p>
          <p className="cb-faint truncate text-[12px]">{sub}</p>
        </div>
        <div className="flex h-11 w-[74px] flex-none items-end justify-end max-sm:hidden" aria-hidden="true">
          {children}
        </div>
      </div>
      <button
        type="button"
        onClick={onMore}
        className="cb-muted inline-flex w-full items-center gap-1.5 border-t border-dashed border-[var(--cb-line-2)] pt-2.5 text-left text-[12px] font-semibold underline decoration-[var(--cb-line-2)] underline-offset-[3px] hover:decoration-current"
      >
        {more}
      </button>
    </motion.article>
  )
}

function MiniBars({ values, delay = 0.3 }) {
  const safe = values.length > 0 ? values : [0, 0, 0, 0]
  const max = Math.max(1, ...safe)
  return (
    <span className="flex h-[40px] items-stretch gap-[5px]">
      {safe.map((v, i) => (
        <span key={i} className="cb-well relative w-[12px] overflow-hidden rounded-[5px]">
          <motion.span
            className="absolute inset-0 rounded-[5px]"
            style={{ background: i === safe.length - 1 ? 'var(--cb-primary)' : 'var(--cb-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${v <= 0 ? 94 : fillY(v, max)}%` }}
            transition={{ duration: 0.9, ease: EXPO, delay: delay + i * 0.07 }}
          />
        </span>
      ))}
    </span>
  )
}

function MiniRing({ share, delay = 0.3 }) {
  return (
    <span className="relative h-[44px] w-[44px]">
      <svg viewBox="0 0 44 44" className="h-full w-full -rotate-90">
        <circle cx="22" cy="22" r="17" fill="none" strokeWidth={5} stroke="var(--cb-well)" />
        <motion.circle
          cx="22"
          cy="22"
          r="17"
          fill="none"
          strokeWidth={5}
          stroke="var(--cb-c3)"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: Math.max(0, Math.min(1, share)) }}
          transition={{ duration: 1.2, ease: IN_OUT, delay }}
        />
      </svg>
      <b className="absolute inset-0 grid place-items-center font-mono text-[10px] font-semibold">
        <Count value={Math.round(share * 100)} format={(n) => `${Math.round(n)}%`} duration={1.1} delay={delay} />
      </b>
    </span>
  )
}

function Equaliser({ values, delay = 0.3 }) {
  const safe = values.length > 0 ? values : [0, 0, 0, 0, 0, 0, 0]
  return (
    <span className="flex h-[40px] items-stretch gap-[3px]">
      {safe.slice(0, 7).map((v, i) => (
        <span key={i} className="cb-well relative w-[5px] overflow-hidden rounded-[3px]">
          <motion.span
            className="absolute inset-0 rounded-[3px]"
            style={{ background: i === Math.min(safe.length, 7) - 1 ? 'var(--cb-primary)' : 'var(--cb-c2)' }}
            initial={{ y: '100%' }}
            animate={{ y: `${v <= 0 ? 92 : fillY(v, 100)}%` }}
            transition={{ duration: 0.85, ease: EXPO, delay: delay + i * 0.04 }}
          />
        </span>
      ))}
    </span>
  )
}

const TICKS = 31
const GAUGE_ARC = 'M30 125 A90 90 0 0 1 210 125'
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI
  const r1 = 104
  const r2 = i % 5 === 0 ? 113 : 109
  return {
    x1: 120 + r1 * Math.cos(a),
    y1: 125 - r1 * Math.sin(a),
    x2: 120 + r2 * Math.cos(a),
    y2: 125 - r2 * Math.sin(a),
  }
})

function CompletionGauge({ score }) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const v = useMotionValue(0)
  useEffect(() => {
    if (reduce) {
      v.set(score)
      return undefined
    }
    const c = animate(v, score, { duration: 1.4, delay: 0.25, ease: IN_OUT })
    return () => c.stop()
  }, [score, reduce, v])
  const len = useTransform(v, (x) => Math.max(0.001, x / 100))
  const kx = useTransform(v, (x) => 120 + 90 * Math.cos(Math.PI - (x / 100) * Math.PI))
  const ky = useTransform(v, (x) => 125 - 90 * Math.sin(Math.PI - (x / 100) * Math.PI))
  const txt = useTransform(v, (x) => `${Math.round(x)}%`)
  const [lit, setLit] = useState(-1)
  useMotionValueEvent(v, 'change', (x) => {
    const n = x > 0.5 ? Math.round((x / 100) * (TICKS - 1)) : -1
    setLit((p) => (p === n ? p : n))
  })
  return (
    <div className="relative mx-auto mt-1 w-full max-w-[270px]">
      <svg viewBox="0 0 240 136" className="block h-auto w-full overflow-visible" role="img" aria-label={`Overall milestone completion ${score}%`}>
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" style={{ stopColor: 'var(--cb-c2)' }} />
            <stop offset=".6" style={{ stopColor: 'var(--cb-c1)' }} />
            <stop offset="1" style={{ stopColor: 'var(--cb-c4)' }} />
          </linearGradient>
        </defs>
        <g>
          {TICK_LINES.map((t, i) => (
            <line
              key={i}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="var(--cb-primary)"
              strokeWidth={2}
              strokeLinecap="round"
              style={{ opacity: i <= lit ? 0.85 : 0.16, transition: 'opacity .25s' }}
            />
          ))}
        </g>
        <path d={GAUGE_ARC} fill="none" stroke="var(--cb-well)" strokeWidth={16} strokeLinecap="round" />
        <motion.path d={GAUGE_ARC} fill="none" stroke={`url(#${id}g)`} strokeWidth={16} strokeLinecap="round" style={{ pathLength: len }} />
        <motion.circle r={9} cx={kx} cy={ky} fill="var(--cb-surface)" stroke="var(--cb-primary)" strokeWidth={3} />
        <motion.circle r={3.5} cx={kx} cy={ky} fill="var(--cb-primary)" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-0.5">
        <motion.b className="text-[32px] font-semibold leading-none tracking-[-0.03em]">{txt}</motion.b>
        <small className="cb-faint text-xs">milestones verified</small>
      </div>
    </div>
  )
}

function RoadmapProgressChart({ roadmaps, onSelectRoadmap, onNewRoadmap }) {
  const [hovered, setHovered] = useState(0)
  const items = roadmaps.slice(0, 6)
  const maxM = Math.max(1, ...items.map((r) => getProgress(r).totalM))

  if (items.length === 0) {
    return (
      <div className="flex h-[240px] flex-col items-center justify-center gap-3 text-center">
        <FolderGit2 className="h-8 w-8 text-[var(--cb-faint)]" strokeWidth={1.5} />
        <div className="grid gap-1">
          <p className="text-sm font-semibold">No roadmap activity yet</p>
          <p className="cb-muted max-w-xs text-xs">
            Generate your first scoped roadmap to see milestone progress visualized here.
          </p>
        </div>
        <button type="button" className="cb-btn cb-btn-ink cb-btn-sm mt-1" onClick={onNewRoadmap}>
          <Plus className="h-3.5 w-3.5" />
          Generate Roadmap
        </button>
      </div>
    )
  }

  const active = items[Math.min(hovered, items.length - 1)]
  const activeProg = getProgress(active)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold">Milestone progress by roadmap</h2>
          <p className="cb-faint text-xs">Click any bar to open and verify against GitHub.</p>
        </div>
        <span className="cb-well rounded-full px-3 py-1 font-mono text-[11px] font-semibold text-[var(--cb-text)]">
          {active.project_title || 'Roadmap'}: {activeProg.doneM}/{activeProg.totalM} done ({activeProg.percent}%)
        </span>
      </div>

      <div className="grid h-[210px] grid-cols-2 items-end gap-3 pt-4 sm:flex sm:items-end sm:gap-5">
        {items.map((r, i) => {
          const prog = getProgress(r)
          const isHot = i === Math.min(hovered, items.length - 1)
          const totalHeightPct = Math.max(18, Math.round((prog.totalM / maxM) * 100))
          const doneHeightPct = prog.totalM > 0 ? Math.round((prog.doneM / prog.totalM) * 100) : 0
          return (
            <button
              key={r.id || r.project_title || i}
              type="button"
              onMouseEnter={() => setHovered(i)}
              onFocus={() => setHovered(i)}
              onClick={() => onSelectRoadmap?.(r)}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-2 bg-transparent text-center"
            >
              <span className="font-mono text-[10px] font-semibold text-[var(--cb-muted)] transition group-hover:text-[var(--cb-text)]">
                {prog.percent}%
              </span>
              <div
                className="relative flex w-full max-w-[54px] items-end overflow-hidden rounded-full cb-hatch"
                style={{ height: `${totalHeightPct}%` }}
              >
                <motion.div
                  className={`w-full rounded-full ${isHot ? 'cb-lens' : 'bg-[var(--cb-primary)]/70'}`}
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(prog.doneM > 0 ? 12 : 0, doneHeightPct)}%` }}
                  transition={{ duration: 0.7, ease: EXPO, delay: i * 0.06 }}
                />
              </div>
              <span
                className={`max-w-[92px] truncate text-[11px] font-medium transition ${
                  isHot ? 'text-[var(--cb-text)]' : 'cb-faint'
                }`}
              >
                {r.project_title || `Spec ${i + 1}`}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function TechStackDonut({ roadmaps }) {
  const [focus, setFocus] = useState(-1)
  const parts = useMemo(() => {
    const counts = new Map()
    roadmaps.forEach((r) => {
      if (!Array.isArray(r.tech_stack)) return
      r.tech_stack.forEach((tech) => {
        const key = String(tech).trim()
        if (!key) return
        counts.set(key, (counts.get(key) || 0) + 1)
      })
    })
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1])
    if (sorted.length === 0) return []
    const top = sorted.slice(0, 4).map(([label, value]) => ({ label, value }))
    const rest = sorted.slice(4).reduce((s, [, v]) => s + v, 0)
    if (rest > 0) top.push({ label: 'Other', value: rest })
    return top
  }, [roadmaps])

  const total = parts.reduce((s, p) => s + p.value, 0)

  if (parts.length === 0) {
    return (
      <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 text-center">
        <CodeXml className="h-7 w-7 text-[var(--cb-faint)]" strokeWidth={1.5} />
        <p className="text-sm font-semibold">Tech stack breakdown</p>
        <p className="cb-muted max-w-xs text-xs">
          Once you generate roadmaps, your most-used languages and frameworks appear here.
        </p>
      </div>
    )
  }

  let acc = 0
  const segs = parts.map((p) => {
    const s = { start: acc, len: (p.value / total) * 100 }
    acc += s.len
    return s
  })
  const activeIdx = focus < 0 ? 0 : focus
  const active = parts[activeIdx]

  return (
    <>
      <header className="mb-3 flex min-h-7 items-center justify-between">
        <h2 className="text-[15px] font-semibold">Tech stack mix</h2>
        <span className="cb-faint font-mono text-[11px]">{total} tags</span>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_150px] items-center gap-4 max-sm:grid-cols-1">
        <ul className="m-0 grid list-none gap-1 p-0">
          {parts.map((part, i) => (
            <li key={part.label}>
              <button
                type="button"
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                onClick={() => setFocus((f) => (f === i ? -1 : i))}
                className={`-ml-2 flex w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left transition ${
                  focus >= 0 && focus !== i ? 'opacity-45' : 'hover:bg-[var(--cb-well)]'
                }`}
              >
                <i className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: `var(--cb-c${(i % 5) + 1})` }} />
                <span className="cb-muted flex-1 truncate text-xs font-medium">{part.label}</span>
                <b className="font-mono text-xs font-semibold">{part.value}</b>
              </button>
            </li>
          ))}
        </ul>
        <div className="relative aspect-square w-[150px] max-sm:row-start-1 max-sm:justify-self-center">
          <svg viewBox="0 0 160 160" className="block h-full w-full overflow-visible" role="img" aria-label="Tech stack distribution">
            <circle cx="80" cy="80" r="60" fill="none" stroke="var(--cb-well)" strokeWidth={18} />
            {segs.map((s, i) => (
              <motion.circle
                key={parts[i].label}
                cx="80"
                cy="80"
                r="60"
                fill="none"
                strokeWidth={18}
                stroke={`var(--cb-c${(i % 5) + 1})`}
                className="cursor-pointer"
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                initial={{ pathLength: 0, rotate: -90 }}
                animate={{
                  pathLength: Math.max(0.01, (s.len - 1.5) / 100),
                  rotate: -90 + (s.start + 0.75) * 3.6,
                  opacity: focus < 0 || focus === i ? 1 : 0.3,
                  scale: focus === i ? 1.05 : 1,
                }}
                transition={{ duration: 0.7, ease: IN_OUT }}
                style={{ originX: '50%', originY: '50%' }}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <b className="text-[22px] font-semibold leading-none tracking-[-0.03em]">
              {Math.round((active.value / total) * 100)}%
            </b>
            <small className="cb-faint mt-1 max-w-[82px] truncate text-[11px]">{active.label}</small>
          </div>
        </div>
      </div>
    </>
  )
}

function AppearanceCard({ theme, palette, onTheme, onPalette }) {
  return (
    <section className="cb-pane grid gap-5 p-5 sm:p-6" aria-label="Appearance settings">
      <div>
        <h2 className="text-[16px] font-semibold">Appearance</h2>
        <p className="cb-faint mt-0.5 text-xs">Choose your preferred dashboard theme and color palette.</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid gap-0.5">
          <b className="text-[13px] font-semibold">Theme</b>
          <small className="cb-faint text-xs">Switch between dark and light surfaces.</small>
        </div>
        <Segmented
          label="Dashboard theme"
          value={theme}
          onChange={(t) => onTheme(t, document.activeElement instanceof HTMLElement ? document.activeElement : null)}
          items={[
            { id: 'dark', label: 'Dark' },
            { id: 'light', label: 'Light' },
          ]}
        />
      </div>
      <div className="border-t border-[var(--cb-line)] pt-4">
        <div className="mb-3 grid gap-0.5">
          <b className="text-[13px] font-semibold">Palette</b>
          <small className="cb-faint text-xs">Mono is the default monochrome palette across build.it.</small>
        </div>
        <div role="radiogroup" aria-label="Color palette" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PALETTE_OPTS.map((p) => {
            const on = p.id === palette
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onPalette(p.id)}
                className={`flex items-center gap-2.5 rounded-[14px] p-2 pr-3 text-xs font-semibold transition ${
                  on
                    ? 'bg-[var(--cb-glass-3)] shadow-[inset_0_0_0_1.5px_var(--cb-primary)]'
                    : 'bg-[var(--cb-glass-2)] shadow-[inset_0_0_0_1px_var(--cb-line-2)] hover:bg-[var(--cb-glass-3)]'
                }`}
              >
                <span className="grid h-7 w-7 flex-none grid-cols-2 overflow-hidden rounded-[9px]" aria-hidden="true">
                  {p.sw.map((c) => (
                    <i key={c} style={{ background: c }} />
                  ))}
                </span>
                <span>{p.label}</span>
                {on && <Check className="ml-auto h-3.5 w-3.5 text-[var(--cb-primary-ink)]" />}
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/* ── Main Dashboard Component ────────────────────────────────────────────── */
const NAV_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'roadmaps', label: 'Roadmaps' },
  { id: 'repos', label: 'Repositories' },
  { id: 'profile', label: 'Profile' },
]

const TITLES = {
  overview: 'Dashboard',
  roadmaps: 'Roadmaps',
  repos: 'Repositories',
  profile: 'Profile & Theme',
}

export default function Dashboard({ guestUsername = '', onNewRoadmap, onSelectRoadmap, onHome }) {
  const { user, signOut, signInWithGithub } = useAuth()
  const reduce = useReducedMotion()
  const rootRef = useRef(null)

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })
  const [palette, setPalette] = useState(() => {
    try {
      const saved = localStorage.getItem(PALETTE_KEY)
      return PALETTE_OPTS.some((p) => p.id === saved) ? saved : 'mono'
    } catch {
      return 'mono'
    }
  })

  const [view, setView] = useState('overview')
  const [scope, setScope] = useState('all')
  const [roadmaps, setRoadmaps] = useState([])
  const [githubRepos, setGithubRepos] = useState([])
  const [loadingRoadmaps, setLoadingRoadmaps] = useState(true)
  const [loadingRepos, setLoadingRepos] = useState(false)
  const [roadmapSearch, setRoadmapSearch] = useState('')
  const [repoSearch, setRepoSearch] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [deletingId, setDeletingId] = useState(null)
  const [sortBy, setSortBy] = useState('newest')
  const [openMenuId, setOpenMenuId] = useState(null)
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState(() => new Set())
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [duplicatingId, setDuplicatingId] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [bellOpen, setBellOpen] = useState(false)
  const [toasts, setToasts] = useState([])

  const username =
    user?.reloadUserInfo?.screenName ||
    user?.displayName?.toLowerCase().replace(/\s+/g, '-') ||
    user?.email?.split('@')[0] ||
    guestUsername ||
    'builder'

  const displayName =
    user?.displayName?.split(' ')[0] ||
    user?.reloadUserInfo?.screenName ||
    guestUsername ||
    'Builder'

  const userInitials =
    (user?.displayName
      ? user.displayName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2)
      : username.slice(0, 2).toUpperCase()) || 'BI'

  const toast = useCallback((text) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-2), { id, text }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600)
  }, [])

  const applyTheme = useCallback(
    (next, triggerEl) => {
      if (next === theme) return
      const commit = () => {
        if (rootRef.current) rootRef.current.dataset.theme = next
        setTheme(next)
        try {
          localStorage.setItem(THEME_KEY, next)
        } catch {
          /* ignore storage restrictions */
        }
      }
      if (!document.startViewTransition || reduce || !triggerEl) {
        commit()
        return
      }
      const r = triggerEl.getBoundingClientRect()
      const x = r.left + r.width / 2
      const y = r.top + r.height / 2
      const end = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
      document
        .startViewTransition(commit)
        .ready.then(() => {
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
            { duration: 540, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' }
          )
        })
        .catch(() => {})
    },
    [theme, reduce]
  )

  const applyPalette = useCallback((next) => {
    setPalette(next)
    try {
      localStorage.setItem(PALETTE_KEY, next)
    } catch {
      /* ignore storage restrictions */
    }
  }, [])

  // Fetch saved roadmaps from Firestore
  const loadUserRoadmaps = useCallback(async (isActiveRef = { current: true }) => {
    if (user?.uid) {
      setLoadingRoadmaps(true)
      try {
        const data = await getUserRoadmaps(user.uid)
        if (isActiveRef.current) {
          setRoadmaps(data)
          setActionError((prev) =>
            prev && /Firestore security rules/i.test(prev) ? null : prev
          )
        }
      } catch (err) {
        if (isActiveRef.current) {
          setActionError(formatFirestoreUserMessage(err, 'load your saved roadmaps'))
        }
        if (isPermissionDeniedError(err)) {
          console.warn('Firestore rules denied reading roadmaps:', err.firestoreContext || err.message)
        } else {
          console.warn('Could not load user roadmaps:', err)
        }
      } finally {
        if (isActiveRef.current) setLoadingRoadmaps(false)
      }
    } else {
      setRoadmaps([])
      setLoadingRoadmaps(false)
    }
  }, [user])

  useEffect(() => {
    const activeRef = { current: true }
    loadUserRoadmaps(activeRef)
    return () => {
      activeRef.current = false
    }
  }, [loadUserRoadmaps])

  // Close per-roadmap options menu on Escape or outside click
  useEffect(() => {
    if (!openMenuId) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenMenuId(null)
    }
    const onDown = (e) => {
      if (!e.target.closest?.('[data-roadmap-menu]')) setOpenMenuId(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [openMenuId])

  // Fetch real public GitHub repos
  useEffect(() => {
    let active = true
    async function loadRepos() {
      if (username && username !== 'builder') {
        setLoadingRepos(true)
        try {
          const res = await fetch(
            `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=12`,
            {
              headers: {
                Accept: 'application/vnd.github.v3+json',
                'User-Agent': 'build-it-verifier',
              },
            }
          )
          if (res.ok) {
            const data = await res.json()
            if (active && Array.isArray(data)) setGithubRepos(data)
          }
        } catch (err) {
          console.warn('Could not fetch GitHub repos:', err)
        } finally {
          if (active) setLoadingRepos(false)
        }
      }
    }
    loadRepos()
    return () => {
      active = false
    }
  }, [username])

  // Close notifications popover on outside click / Escape
  useEffect(() => {
    if (!bellOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setBellOpen(false)
    }
    const onDown = (e) => {
      if (!e.target.closest?.('[data-cb-bell]')) setBellOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onDown)
    }
  }, [bellOpen])

  const handleSignIn = async () => {
    setActionError(null)
    try {
      await signInWithGithub()
    } catch (err) {
      setActionError(err.message || 'Could not sign in with GitHub.')
    }
  }

  const handleRenameSubmit = async (roadmapId) => {
    if (!user?.uid || !roadmapId) return
    setActionError(null)
    try {
      const updatedTitle = await renameRoadmap(user.uid, roadmapId, editingTitle)
      setRoadmaps((prev) =>
        prev.map((item) => (item.id === roadmapId ? { ...item, project_title: updatedTitle } : item))
      )
      setEditingId(null)
      setEditingTitle('')
      toast('Roadmap renamed')
    } catch (err) {
      setActionError(formatFirestoreUserMessage(err, 'rename this roadmap'))
    }
  }

  const handleDeleteConfirm = async (roadmapId) => {
    if (!user?.uid || !roadmapId) return
    setActionError(null)
    try {
      await deleteRoadmap(user.uid, roadmapId)
      setRoadmaps((prev) => prev.filter((item) => item.id !== roadmapId))
      setSelectedIds((prev) => {
        if (!prev.has(roadmapId)) return prev
        const next = new Set(prev)
        next.delete(roadmapId)
        return next
      })
      setDeletingId(null)
      toast('Roadmap deleted')
    } catch (err) {
      setActionError(formatFirestoreUserMessage(err, 'delete this roadmap'))
    }
  }

  const handleDuplicate = async (roadmap) => {
    if (!user?.uid) {
      setActionError('Sign in with GitHub to duplicate saved roadmaps.')
      return
    }
    setOpenMenuId(null)
    setActionError(null)
    setDuplicatingId(roadmap.id)
    try {
      const payload = getDuplicatePayload(roadmap)
      const createdId = await saveRoadmap(user.uid, payload)
      setRoadmaps((prev) => [
        { ...payload, id: createdId, createdAt: new Date().toISOString() },
        ...prev,
      ])
      toast('Roadmap duplicated')
    } catch (err) {
      setActionError(formatFirestoreUserMessage(err, 'duplicate this roadmap'))
    } finally {
      setDuplicatingId(null)
    }
  }

  const handleCopyMarkdown = async (roadmap) => {
    setOpenMenuId(null)
    try {
      const md = roadmapToMarkdown(roadmap)
      await navigator.clipboard.writeText(md)
      toast('Copied roadmap as Markdown')
    } catch {
      toast('Could not access clipboard')
    }
  }

  const handleExportJson = (roadmap) => {
    setOpenMenuId(null)
    try {
      const omitted = new Set(['id', 'createdAt', 'updatedAt', 'lastVerifiedAt'])
      const clean = Object.fromEntries(
        Object.entries(roadmap).filter(([key]) => !omitted.has(key))
      )
      const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${slugifyTitle(roadmap.project_title)}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast('Exported roadmap JSON')
    } catch {
      toast('Could not export JSON')
    }
  }

  const toggleSelectId = (id) => {
    if (!id) return
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleBulkDelete = async () => {
    if (!user?.uid || selectedIds.size === 0 || bulkDeleting) return
    setBulkDeleting(true)
    setActionError(null)
    const ids = Array.from(selectedIds)
    const deleted = []
    try {
      for (const id of ids) {
        await deleteRoadmap(user.uid, id)
        deleted.push(id)
      }
      setRoadmaps((prev) => prev.filter((item) => !deleted.includes(item.id)))
      setSelectedIds(new Set())
      setSelectMode(false)
      setConfirmBulkDelete(false)
      toast(`Deleted ${deleted.length} roadmap${deleted.length === 1 ? '' : 's'}`)
    } catch (err) {
      if (deleted.length > 0) {
        setRoadmaps((prev) => prev.filter((item) => !deleted.includes(item.id)))
      }
      setConfirmBulkDelete(false)
      setActionError(formatFirestoreUserMessage(err, 'delete selected roadmaps'))
    } finally {
      setBulkDeleting(false)
    }
  }

  const handleRefreshRoadmaps = () => {
    if (!user?.uid) {
      toast('Sign in to sync saved roadmaps')
      return
    }
    loadUserRoadmaps({ current: true })
  }

  const renderRoadmapMenu = (r, menuKey) => {
    const isOpen = openMenuId === menuKey
    return (
      <div className="relative" data-roadmap-menu>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={isOpen}
          aria-label={`More options for ${r.project_title || 'roadmap'}`}
          onClick={() => setOpenMenuId(isOpen ? null : menuKey)}
          className="rounded-full p-1.5 text-[var(--cb-faint)] transition hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
        <AnimatePresence>
          {isOpen && (
            <motion.div
              role="menu"
              initial={{ opacity: 0, scale: 0.95, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 2, transition: { duration: 0.12 } }}
              transition={{ duration: 0.16, ease: CALM }}
              className="cb-float absolute right-0 top-[calc(100%+6px)] z-30 min-w-[184px] overflow-hidden rounded-2xl p-1.5 text-[var(--cb-text)]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpenMenuId(null)
                  onSelectRoadmap?.(r)
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-[var(--cb-well)]"
              >
                <Eye className="h-3.5 w-3.5 text-[var(--cb-faint)]" />
                Open / Verify
              </button>
              {user && r.id && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenuId(null)
                    setDeletingId(null)
                    setEditingId(r.id)
                    setEditingTitle(r.project_title || '')
                    setView('roadmaps')
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-[var(--cb-well)]"
                >
                  <Pencil className="h-3.5 w-3.5 text-[var(--cb-faint)]" />
                  Rename
                </button>
              )}
              {user && r.id && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={duplicatingId === r.id}
                  onClick={() => handleDuplicate(r)}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-[var(--cb-well)] disabled:opacity-50"
                >
                  <Copy className="h-3.5 w-3.5 text-[var(--cb-faint)]" />
                  {duplicatingId === r.id ? 'Duplicating…' : 'Duplicate'}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => handleCopyMarkdown(r)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-[var(--cb-well)]"
              >
                <ClipboardCopy className="h-3.5 w-3.5 text-[var(--cb-faint)]" />
                Copy Markdown
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleExportJson(r)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-[var(--cb-well)]"
              >
                <FileJson className="h-3.5 w-3.5 text-[var(--cb-faint)]" />
                Export JSON
              </button>
              {user && r.id && (
                <>
                  <div className="my-1 h-px bg-[var(--cb-line)]" aria-hidden="true" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenuId(null)
                      setEditingId(null)
                      setDeletingId(r.id)
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-red-400 hover:bg-red-500/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete roadmap
                  </button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    )
  }

  // Real filtered & sorted collections
  const scopedRoadmaps = useMemo(() => {
    if (scope === 'verified') return roadmaps.filter((r) => getProgress(r).isVerified)
    if (scope === 'unverified') return roadmaps.filter((r) => !getProgress(r).isVerified)
    return roadmaps
  }, [roadmaps, scope])

  const filteredRoadmaps = useMemo(() => {
    const q = roadmapSearch.trim().toLowerCase()
    const matched = scopedRoadmaps.filter((r) => {
      if (!q) return true
      const stack = Array.isArray(r.tech_stack) ? r.tech_stack.join(' ') : ''
      return `${r.project_title || ''} ${r.description || ''} ${stack}`.toLowerCase().includes(q)
    })
    return sortRoadmaps(matched, sortBy)
  }, [scopedRoadmaps, roadmapSearch, sortBy])

  const filteredRepos = useMemo(() => {
    const q = repoSearch.trim().toLowerCase()
    return githubRepos.filter((repo) => {
      if (!q) return true
      return `${repo.name || ''} ${repo.language || ''} ${repo.description || ''}`.toLowerCase().includes(q)
    })
  }, [githubRepos, repoSearch])

  // Real aggregate stats
  const totalMilestonesAll = scopedRoadmaps.reduce(
    (sum, r) => sum + (Array.isArray(r.milestones) ? r.milestones.length : 0),
    0
  )
  const totalCompletedAll = scopedRoadmaps.reduce((sum, r) => sum + getProgress(r).doneM, 0)
  const overallPercent =
    totalMilestonesAll > 0 ? Math.round((totalCompletedAll / totalMilestonesAll) * 100) : 0
  const distinctVerifiedRepos = useMemo(() => {
    const set = new Set()
    scopedRoadmaps.forEach((r) => {
      if (r.verification?.repo) set.add(r.verification.repo)
    })
    return set.size
  }, [scopedRoadmaps])
  const lastVerified = useMemo(() => {
    const sorted = roadmaps
      .filter((r) => r.verification?.verifiedAt)
      .sort((a, b) => new Date(b.verification.verifiedAt) - new Date(a.verification.verifiedAt))
    return sorted[0] || null
  }, [roadmaps])

  const scopeCounts = useMemo(
    () => ({
      all: roadmaps.length,
      verified: roadmaps.filter((r) => getProgress(r).isVerified).length,
      unverified: roadmaps.filter((r) => !getProgress(r).isVerified).length,
    }),
    [roadmaps]
  )

  const miniBarValues = useMemo(
    () => roadmaps.slice(0, 4).map((r) => (Array.isArray(r.milestones) ? r.milestones.length : 0)),
    [roadmaps]
  )
  const eqValues = useMemo(() => roadmaps.slice(0, 7).map((r) => getProgress(r).percent), [roadmaps])

  // Real activity items for notifications popover
  const notices = useMemo(() => {
    const list = []
    if (lastVerified) {
      list.push({
        id: 'verified',
        icon: ShieldCheck,
        text: `Verified ${lastVerified.project_title || 'roadmap'} against ${lastVerified.verification.repo}`,
        sub: timeAgo(lastVerified.verification.verifiedAt) || 'recently',
      })
    }
    if (roadmaps[0]) {
      list.push({
        id: 'latest',
        icon: FolderGit2,
        text: `Latest roadmap: ${roadmaps[0].project_title || 'Untitled Roadmap'}`,
        sub: formatDate(roadmaps[0].createdAt),
      })
    }
    if (!user) {
      list.push({
        id: 'guest',
        icon: Github,
        text: 'Sign in with GitHub to save roadmaps to Firestore.',
        sub: 'Guest mode active',
      })
    }
    return list
  }, [lastVerified, roadmaps, user])

  const handleExportCsv = () => {
    if (roadmaps.length === 0) {
      toast('Generate a roadmap first to export CSV')
      return
    }
    const rows = [
      ['Title', 'Status', 'Completed Milestones', 'Total Milestones', 'Completion %', 'Verified Repo', 'Tech Stack'],
      ...roadmaps.map((r) => {
        const p = getProgress(r)
        return [
          r.project_title || 'Untitled',
          p.isVerified ? 'Verified' : 'Unverified',
          p.doneM,
          p.totalM,
          `${p.percent}%`,
          r.verification?.repo || '',
          Array.isArray(r.tech_stack) ? r.tech_stack.join('; ') : '',
        ]
      }),
    ]
    const csv = rows
      .map((row) => row.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(','))
      .join('\n')
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
      const a = document.createElement('a')
      a.href = url
      a.download = 'buildit-roadmaps.csv'
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      /* sandbox may block download */
    }
    toast('Exported buildit-roadmaps.csv')
  }

  const gaugeHeadline =
    scopedRoadmaps.length === 0
      ? 'Ready for your first build'
      : overallPercent === 100
        ? 'Every milestone verified'
        : overallPercent > 0
          ? 'Making real progress'
          : 'Waiting on verification'

  const gaugeCaption =
    scopedRoadmaps.length === 0
      ? 'Generate a scoped project spec and verify real commits from GitHub.'
      : overallPercent === 100
        ? 'All tracked milestones across your saved roadmaps are complete.'
        : 'Connect a public GitHub repo on any roadmap to verify completed code.'

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={rootRef}
        data-theme={theme}
        data-palette={palette}
        className="cb relative isolate min-h-screen w-full min-w-0 overflow-x-clip lg:h-[100dvh] lg:overflow-hidden"
      >
        <style>{CORBEL_STYLE}</style>
        {theme !== 'dark' && (
          <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:absolute" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        )}

        <div className="relative mx-auto flex w-full max-w-[100rem] flex-col lg:h-full">
          {/* Floating Left Pill Dock (desktop) / Bottom Bar (mobile) */}
          <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:absolute lg:inset-x-auto lg:bottom-0 lg:left-5 lg:top-0 lg:items-center">
            <motion.nav
              aria-label="Workspace actions"
              data-cb-bell=""
              className="relative flex gap-1 rounded-full bg-[var(--cb-dock)] p-1.5 shadow-[0_20px_40px_-18px_rgba(10,20,30,.55)] lg:flex-col lg:p-2"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, ease: EXPO }}
            >
              <button type="button" onClick={onHome} aria-label="Home" className="cb-dock-btn">
                <Home className="h-[18px] w-[18px]" />
                <span className="cb-tipr">Home</span>
              </button>
              <button
                type="button"
                onClick={() => setView('overview')}
                aria-current={view === 'overview' ? 'page' : undefined}
                aria-label="Overview"
                className="cb-dock-btn"
              >
                <LayoutGrid className="h-[18px] w-[18px]" />
                <span className="cb-tipr">Overview</span>
              </button>
              <button
                type="button"
                onClick={() => setView('roadmaps')}
                aria-current={view === 'roadmaps' ? 'page' : undefined}
                aria-label={`Roadmaps, ${roadmaps.length} saved`}
                className="cb-dock-btn"
              >
                <FolderGit2 className="h-[18px] w-[18px]" />
                <span className="cb-tipr">Roadmaps</span>
              </button>
              <button
                type="button"
                onClick={() => setView('repos')}
                aria-current={view === 'repos' ? 'page' : undefined}
                aria-label="Repositories"
                className="cb-dock-btn"
              >
                <Github className="h-[18px] w-[18px]" />
                <span className="cb-tipr">Repositories</span>
              </button>
              <button
                type="button"
                onClick={() => setView('profile')}
                aria-current={view === 'profile' ? 'page' : undefined}
                aria-label="Profile & Theme"
                className="cb-dock-btn"
              >
                <User className="h-[18px] w-[18px]" />
                <span className="cb-tipr">Profile</span>
              </button>

              <span className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto" aria-hidden="true" />

              <button
                type="button"
                onClick={() => setBellOpen((b) => !b)}
                aria-expanded={bellOpen}
                aria-label="Recent activity"
                className="cb-dock-btn"
              >
                <Bell className="h-[18px] w-[18px]" />
                <span className="cb-tipr">Activity</span>
              </button>

              <button
                type="button"
                onClick={(e) => applyTheme(theme === 'dark' ? 'light' : 'dark', e.currentTarget)}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="cb-dock-btn"
              >
                {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
                <span className="cb-tipr">Theme</span>
              </button>

              <AnimatePresence>
                {bellOpen && (
                  <div className="absolute bottom-[calc(100%+10px)] left-1/2 w-[min(320px,calc(100vw-24px))] -translate-x-1/2 lg:bottom-auto lg:left-[calc(100%+14px)] lg:top-1/2 lg:translate-x-0 lg:-translate-y-1/2">
                    <motion.div
                      role="dialog"
                      aria-label="Recent activity"
                      className="cb-float overflow-hidden rounded-[22px] text-[var(--cb-text)]"
                      initial={{ opacity: 0, scale: 0.95, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.14 } }}
                      transition={{ duration: 0.25, ease: CALM }}
                    >
                      <div className="border-b border-[var(--cb-line)] px-4 py-3 text-sm font-bold">
                        Recent activity
                      </div>
                      {notices.length === 0 ? (
                        <p className="cb-muted px-4 py-6 text-center text-xs">No recent activity yet.</p>
                      ) : (
                        <ul className="m-0 list-none p-0">
                          {notices.map((n) => (
                            <li
                              key={n.id}
                              className="flex gap-3 border-b border-[var(--cb-line)] px-4 py-3 last:border-b-0"
                            >
                              <span className="cb-well grid h-8 w-8 flex-none place-items-center rounded-full text-[var(--cb-primary-ink)]">
                                <n.icon className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-medium">{n.text}</p>
                                <small className="cb-faint text-[11px]">{n.sub}</small>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>
            </motion.nav>
          </div>

          {/* Top Bar */}
          <motion.header
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 pb-3 pt-4 sm:px-6 lg:grid-cols-[auto_1fr_auto] lg:gap-5 lg:pb-5 lg:pl-[104px] lg:pr-7 lg:pt-[22px]"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EXPO }}
          >
            <button
              type="button"
              onClick={onHome}
              className="inline-flex min-w-0 items-center gap-3 text-left whitespace-nowrap shrink-0"
              aria-label="build.it home"
            >
              <span
                className={
                  theme === 'dark'
                    ? 'flex h-9 w-9 flex-none items-center justify-center rounded-lg border border-accent/40 bg-accent/15 text-accent shadow-[0_0_20px_-6px_rgba(237,237,235,0.28)]'
                    : 'flex h-9 w-9 flex-none items-center justify-center rounded-lg border border-[var(--cb-primary)]/35 bg-[var(--cb-primary-soft)] text-[var(--cb-primary)]'
                }
              >
                <CodeXml className="h-4 w-4" />
              </span>
              <Brand size="md" />
            </button>

            <div className="hidden justify-self-center lg:block">
              <PillTabs
                label="Dashboard sections"
                value={view}
                onSelect={setView}
                items={NAV_TABS.map((t) => ({
                  ...t,
                  count: t.id === 'roadmaps' ? roadmaps.length : t.id === 'repos' ? githubRepos.length : undefined,
                }))}
              />
            </div>

            <div className="flex items-center gap-2.5 justify-self-end">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="cb-btn cb-btn-ghost cb-btn-sm max-sm:px-2"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="max-sm:hidden">Sign out</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('profile')}
                    title={displayName}
                    className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-[var(--cb-glass-2)] p-0.5 shadow-[inset_0_0_0_1px_var(--cb-rim)]"
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        className="h-full w-full rounded-full object-cover"
                      />
                    ) : (
                      <span className="grid h-full w-full place-items-center rounded-full bg-[var(--cb-primary)] text-xs font-bold text-[#060a10]">
                        {userInitials}
                      </span>
                    )}
                  </button>
                </>
              ) : (
                <button type="button" onClick={handleSignIn} className="cb-btn cb-btn-ink cb-btn-sm">
                  <Github className="h-3.5 w-3.5" />
                  <span>Sign in</span>
                </button>
              )}
            </div>
          </motion.header>

          {/* Main Scrollable Content */}
          <main className="cb-scroll min-w-0 flex-1 px-4 pb-[112px] sm:px-6 lg:overflow-y-auto lg:pb-10 lg:pl-[104px] lg:pr-7">
            {/* Page Header */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <RiseTitle key={view} text={TITLES[view]} />
                <span className="cb-well rounded-full px-3 py-1 font-mono text-[11px] font-semibold text-[var(--cb-muted)]">
                  {user ? `@${username}` : guestUsername ? `@${guestUsername} · guest` : 'Guest mode'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button type="button" onClick={onNewRoadmap} className="cb-btn cb-btn-ink">
                  <Plus className="h-4 w-4" />
                  New Roadmap
                </button>
              </div>
            </div>

            {actionError && (
              <div
                role="alert"
                className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-red-500/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-100"
              >
                <span>{actionError}</span>
                <button
                  type="button"
                  onClick={() => setActionError(null)}
                  aria-label="Dismiss error"
                  className="text-red-200 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <AnimatePresence mode="wait" initial={false}>
              {/* ── OVERVIEW VIEW ── */}
              {view === 'overview' && (
                <motion.div
                  key="overview"
                  className="flex flex-col gap-4"
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.16 } }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Segmented
                      label="Roadmap status filter"
                      value={scope}
                      onChange={setScope}
                      counts={scopeCounts}
                      items={[
                        { id: 'all', label: 'All' },
                        { id: 'verified', label: 'Verified' },
                        { id: 'unverified', label: 'Unverified' },
                      ]}
                    />
                    <div className="flex gap-2">
                      <button type="button" className="cb-btn cb-btn-sm" onClick={() => setView('repos')}>
                        <Github className="h-3.5 w-3.5" />
                        Browse repos
                      </button>
                      <button type="button" className="cb-btn cb-btn-sm" onClick={handleExportCsv}>
                        <Download className="h-3.5 w-3.5" />
                        Export CSV
                      </button>
                    </div>
                  </div>

                  {/* 4 Solid-Tone Corbel KPI Tiles (100% real data) */}
                  <section aria-label="Key metrics" className="grid grid-cols-2 gap-4 max-sm:gap-2.5 xl:grid-cols-4">
                    <KpiTile
                      i={0}
                      tone="sky"
                      label="Roadmaps saved"
                      countValue={scopedRoadmaps.length}
                      sub={user ? 'synced to Firestore' : 'sign in to save'}
                      more="View roadmaps"
                      onMore={() => setView('roadmaps')}
                    >
                      <MiniBars values={miniBarValues} />
                    </KpiTile>
                    <KpiTile
                      i={1}
                      tone="mint"
                      label="Milestones done"
                      valueText={`${totalCompletedAll}/${totalMilestonesAll}`}
                      sub={totalMilestonesAll > 0 ? `${overallPercent}% verified` : 'no milestones yet'}
                      more="Check progress"
                      onMore={() => setView('roadmaps')}
                    >
                      <MiniRing share={totalMilestonesAll > 0 ? totalCompletedAll / totalMilestonesAll : 0} />
                    </KpiTile>
                    <KpiTile
                      i={2}
                      tone="lemon"
                      label="Verified repos"
                      countValue={distinctVerifiedRepos}
                      sub={githubRepos.length > 0 ? `${githubRepos.length} public on GitHub` : 'public GitHub repos'}
                      more="See repositories"
                      onMore={() => setView('repos')}
                    >
                      <Equaliser values={eqValues} />
                    </KpiTile>
                    <KpiTile
                      i={3}
                      tone="coral"
                      label="Last verified"
                      valueText={lastVerified ? timeAgo(lastVerified.verification.verifiedAt) : 'None yet'}
                      sub={lastVerified ? lastVerified.project_title : user ? `member since ${formatMemberSince(user)}` : 'guest session'}
                      more="Open profile"
                      onMore={() => setView('profile')}
                    >
                      <Clock className="h-8 w-8 opacity-45" strokeWidth={1.5} />
                    </KpiTile>
                  </section>

                  {/* Featured Ocean Completion Gauge + Roadmap Progress Chart */}
                  <div className="grid grid-cols-12 gap-4">
                    <Land
                      i={1}
                      label="Overall completion"
                      className="cb-ocean col-span-12 flex flex-col justify-between p-5 lg:col-span-4"
                    >
                      <header className="mb-2 flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold">Completion score</h2>
                        <span className="font-mono text-[11px] opacity-70">{totalCompletedAll}/{totalMilestonesAll}</span>
                      </header>
                      <CompletionGauge score={overallPercent} />
                      <div className="mt-4 grid gap-1">
                        <h3 className="text-sm font-semibold">{gaugeHeadline}</h3>
                        <p className="cb-muted text-xs">{gaugeCaption}</p>
                      </div>
                      <button
                        type="button"
                        onClick={onNewRoadmap}
                        className="mt-4 inline-flex items-center gap-1.5 self-start text-xs font-semibold underline decoration-[var(--cb-line-2)] underline-offset-4 hover:decoration-current"
                      >
                        {scopedRoadmaps.length === 0 ? 'Generate first roadmap' : 'Scope another project'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </Land>

                    <Land i={2} label="Roadmap progress chart" className="cb-pane col-span-12 p-5 lg:col-span-8">
                      <RoadmapProgressChart
                        roadmaps={scopedRoadmaps}
                        onSelectRoadmap={onSelectRoadmap}
                        onNewRoadmap={onNewRoadmap}
                      />
                    </Land>
                  </div>

                  {/* Tech Stack Donut + Recent Saved Specs */}
                  <div className="grid grid-cols-12 gap-4">
                    <Land i={3} label="Tech stack mix" className="cb-pane col-span-12 p-5 lg:col-span-5">
                      <TechStackDonut roadmaps={roadmaps} />
                    </Land>

                    <Land i={4} label="Recent roadmaps" className="cb-pane col-span-12 overflow-hidden p-5 lg:col-span-7">
                      <header className="mb-3 flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold">Recent roadmaps</h2>
                        <button
                          type="button"
                          onClick={() => setView('roadmaps')}
                          className="cb-btn cb-btn-ghost cb-btn-sm"
                        >
                          Manage all
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </header>
                      {loadingRoadmaps ? (
                        <div className="grid gap-3 py-4">
                          {[0, 1, 2].map((idx) => (
                            <div key={idx} className="cb-well h-12 animate-pulse rounded-xl" />
                          ))}
                        </div>
                      ) : roadmaps.length === 0 ? (
                        <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                          <p className="cb-muted max-w-sm text-xs">
                            {user
                              ? 'You have not saved any roadmaps yet. Create one to start tracking verified milestones.'
                              : 'Sign in with GitHub to save roadmaps to your account, or generate one in guest mode now.'}
                          </p>
                          <div className="flex flex-wrap justify-center gap-2">
                            <button type="button" className="cb-btn cb-btn-ink cb-btn-sm" onClick={onNewRoadmap}>
                              <Plus className="h-3.5 w-3.5" />
                              Generate Roadmap
                            </button>
                            {!user && (
                              <button type="button" className="cb-btn cb-btn-sm" onClick={handleSignIn}>
                                <Github className="h-3.5 w-3.5" />
                                Sign in with GitHub
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <ul className="m-0 grid list-none divide-y divide-[var(--cb-line)] p-0">
                          {roadmaps.slice(0, 4).map((r, i) => {
                            const prog = getProgress(r)
                            const isConfirming = deletingId === r.id
                            return (
                              <li key={r.id || i} className="cb-row flex flex-col gap-2 rounded-xl px-2 py-3">
                                <div className="flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold">{r.project_title || 'Untitled Roadmap'}</p>
                                    <p className="cb-faint font-mono text-[11px]">
                                      {prog.isVerified ? `${prog.doneM}/${prog.totalM} complete` : `${prog.totalM} milestones · unverified`} · {formatDate(r.createdAt)}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => onSelectRoadmap?.(r)}
                                      className="cb-btn cb-btn-sm shrink-0"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                      Open
                                    </button>
                                    {user && r.id && (
                                      <button
                                        type="button"
                                        aria-label={`Delete ${r.project_title || 'roadmap'}`}
                                        onClick={() => setDeletingId(isConfirming ? null : r.id)}
                                        className="rounded-full p-1.5 text-[var(--cb-faint)] transition hover:bg-red-500/15 hover:text-red-400"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                    {renderRoadmapMenu(r, `overview-${r.id || i}`)}
                                  </div>
                                </div>
                                {isConfirming && (
                                  <div className="flex items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-950/35 px-3 py-2 text-xs">
                                    <span className="text-red-200">Delete this roadmap?</span>
                                    <div className="flex gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteConfirm(r.id)}
                                        className="rounded-full bg-red-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                                      >
                                        Delete
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setDeletingId(null)}
                                        className="cb-well rounded-full px-2.5 py-1 text-[11px]"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </Land>
                  </div>
                </motion.div>
              )}

              {/* ── ROADMAPS CRUD VIEW ── */}
              {view === 'roadmaps' && (
                <motion.div
                  key="roadmaps"
                  className="flex flex-col gap-4"
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.16 } }}
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Segmented
                      label="Filter roadmaps"
                      value={scope}
                      onChange={setScope}
                      counts={scopeCounts}
                      items={[
                        { id: 'all', label: 'All' },
                        { id: 'verified', label: 'Verified' },
                        { id: 'unverified', label: 'Unverified' },
                      ]}
                    />
                    <div className="ml-auto flex flex-wrap items-center gap-2 lg:flex-nowrap">
                      <label className="relative w-[200px] shrink-0 sm:w-[220px]">
                        <span className="sr-only">Search roadmaps</span>
                        <Search className="cb-faint pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
                        <input
                          className="cb-input cb-input-search"
                          placeholder="Search roadmaps"
                          value={roadmapSearch}
                          onChange={(e) => setRoadmapSearch(e.target.value)}
                        />
                      </label>
                      <label className="sr-only" htmlFor="roadmap-sort">
                        Sort roadmaps
                      </label>
                      <select
                        id="roadmap-sort"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        className="cb-input cb-select shrink-0"
                      >
                        <option value="newest">Newest</option>
                        <option value="oldest">Oldest</option>
                        <option value="title">Title A–Z</option>
                        <option value="progress">Most progress</option>
                      </select>
                      {user && filteredRoadmaps.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectMode((s) => !s)
                            setSelectedIds(new Set())
                            setConfirmBulkDelete(false)
                          }}
                          className="cb-btn cb-btn-sm"
                        >
                          <CheckSquare className="h-3.5 w-3.5" />
                          {selectMode ? 'Done' : 'Select'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="cb-btn cb-btn-sm"
                      >
                        <Download className="h-3.5 w-3.5" />
                        CSV
                      </button>
                      <button
                        type="button"
                        aria-label="Refresh saved roadmaps"
                        onClick={handleRefreshRoadmaps}
                        disabled={loadingRoadmaps}
                        className="cb-btn cb-btn-sm"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${loadingRoadmaps ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {selectMode && user && filteredRoadmaps.length > 0 && (
                    <div className="cb-pane flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            const allIds = filteredRoadmaps.map((r) => r.id).filter(Boolean)
                            if (selectedIds.size === allIds.length && allIds.length > 0) {
                              setSelectedIds(new Set())
                            } else {
                              setSelectedIds(new Set(allIds))
                            }
                          }}
                          className="cb-btn cb-btn-sm"
                        >
                          {selectedIds.size === filteredRoadmaps.filter((r) => r.id).length && selectedIds.size > 0
                            ? 'Deselect all'
                            : 'Select all'}
                        </button>
                        <span className="cb-muted font-mono text-[11px]">
                          {selectedIds.size} selected
                        </span>
                      </div>
                      {selectedIds.size > 0 && (
                        confirmBulkDelete ? (
                          <div className="flex items-center gap-2">
                            <span className="text-red-300">
                              Delete {selectedIds.size} roadmap{selectedIds.size === 1 ? '' : 's'}?
                            </span>
                            <button
                              type="button"
                              disabled={bulkDeleting}
                              onClick={handleBulkDelete}
                              className="rounded-full bg-red-500 px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                            >
                              {bulkDeleting ? 'Deleting…' : 'Confirm delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmBulkDelete(false)}
                              className="cb-well rounded-full px-3 py-1 text-[11px]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmBulkDelete(true)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-950/40 px-3 py-1.5 text-[11px] font-semibold text-red-200 hover:bg-red-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete selected ({selectedIds.size})
                          </button>
                        )
                      )}
                    </div>
                  )}

                  {loadingRoadmaps ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="cb-pane h-52 animate-pulse p-5" />
                      ))}
                    </div>
                  ) : filteredRoadmaps.length === 0 ? (
                    <div className="cb-pane flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
                      <p className="text-base font-semibold">
                        {user ? 'No matching roadmaps' : 'Sign in to save your roadmaps'}
                      </p>
                      <p className="cb-muted max-w-md text-xs">
                        {user
                          ? 'Try adjusting your filter or generate a new project roadmap.'
                          : 'You can generate and verify a roadmap right now, or sign in with GitHub to persist your history here.'}
                      </p>
                      <div className="mt-1 flex flex-wrap justify-center gap-2">
                        <button type="button" className="cb-btn cb-btn-ink" onClick={onNewRoadmap}>
                          <Plus className="h-4 w-4" />
                          Generate Roadmap
                        </button>
                        {!user && (
                          <button type="button" className="cb-btn" onClick={handleSignIn}>
                            <Github className="h-4 w-4" />
                            Sign in with GitHub
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {filteredRoadmaps.map((r, idx) => {
                        const stack = Array.isArray(r.tech_stack) ? r.tech_stack : []
                        const { totalM, doneM, percent, isVerified } = getProgress(r)
                        const isEditing = editingId === r.id
                        const isConfirmingDelete = deletingId === r.id
                        return (
                          <Land
                            i={idx % 6}
                            key={r.id || r.project_title || idx}
                            className="cb-pane flex flex-col justify-between gap-4 p-5"
                          >
                            <div className="flex flex-col gap-2.5">
                              <div className="flex items-start justify-between gap-2">
                                {isEditing ? (
                                  <form
                                    onSubmit={(e) => {
                                      e.preventDefault()
                                      handleRenameSubmit(r.id)
                                    }}
                                    className="flex flex-1 items-center gap-1.5"
                                  >
                                    <input
                                      className="cb-input h-8 rounded-lg px-2.5 text-xs"
                                      value={editingTitle}
                                      onChange={(e) => setEditingTitle(e.target.value)}
                                      maxLength={120}
                                      autoFocus
                                    />
                                    <button
                                      type="submit"
                                      aria-label="Save title"
                                      className="grid h-8 w-8 place-items-center rounded-full bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label="Cancel rename"
                                      onClick={() => {
                                        setEditingId(null)
                                        setEditingTitle('')
                                      }}
                                      className="cb-well grid h-8 w-8 place-items-center rounded-full"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </form>
                                ) : (
                                  <div className="flex min-w-0 items-start gap-2">
                                    {selectMode && r.id && (
                                      <button
                                        type="button"
                                        aria-label={`Select ${r.project_title || 'roadmap'}`}
                                        onClick={() => toggleSelectId(r.id)}
                                        className="mt-0.5 shrink-0 text-[var(--cb-text)]"
                                      >
                                        {selectedIds.has(r.id) ? (
                                          <CheckSquare className="h-4 w-4" />
                                        ) : (
                                          <Square className="h-4 w-4 text-[var(--cb-faint)]" />
                                        )}
                                      </button>
                                    )}
                                    <h3 className="text-[15px] font-semibold leading-snug">
                                      {r.project_title || 'Untitled Roadmap'}
                                    </h3>
                                  </div>
                                )}
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <span className="cb-faint mr-1 font-mono text-[11px]">{formatDate(r.createdAt)}</span>
                                  {user && r.id && !isEditing && (
                                    <>
                                      <button
                                        type="button"
                                        aria-label={`Rename ${r.project_title || 'roadmap'}`}
                                        onClick={() => {
                                          setDeletingId(null)
                                          setEditingId(r.id)
                                          setEditingTitle(r.project_title || '')
                                        }}
                                        className="rounded-full p-1.5 text-[var(--cb-faint)] hover:bg-[var(--cb-well)] hover:text-[var(--cb-text)]"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Delete ${r.project_title || 'roadmap'}`}
                                        onClick={() => {
                                          setEditingId(null)
                                          setDeletingId(isConfirmingDelete ? null : r.id)
                                        }}
                                        className="rounded-full p-1.5 text-[var(--cb-faint)] hover:bg-red-500/15 hover:text-red-400"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </>
                                  )}
                                  {!isEditing && renderRoadmapMenu(r, `card-${r.id || idx}`)}
                                </div>
                              </div>

                              {isConfirmingDelete && (
                                <div className="flex items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-950/35 px-3 py-2 text-xs">
                                  <span className="text-red-200">Delete this roadmap?</span>
                                  <div className="flex gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteConfirm(r.id)}
                                      className="rounded-full bg-red-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeletingId(null)}
                                      className="cb-well rounded-full px-2.5 py-1 text-[11px]"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}

                              <p className="cb-muted line-clamp-2 text-xs leading-relaxed">
                                {r.description || 'AI-generated project spec with demoable milestones.'}
                              </p>

                              {stack.length > 0 && (
                                <p className="font-mono text-[11px] text-[var(--cb-primary-ink)]">
                                  {stack.slice(0, 4).join(' · ')}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-col gap-3">
                              <div className="grid gap-1.5">
                                <div className="cb-well h-2 overflow-hidden rounded-full">
                                  <div
                                    className="h-full rounded-full bg-[var(--cb-primary)] transition-all duration-500"
                                    style={{ width: `${percent}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between font-mono text-[11px]">
                                  <span className="cb-faint">
                                    {isVerified ? `${doneM}/${totalM} done` : `Unverified (${totalM} milestones)`}
                                  </span>
                                  <span className="font-semibold text-[var(--cb-primary-ink)]">{percent}%</span>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => onSelectRoadmap?.(r)}
                                  className="cb-btn cb-btn-sm flex-1"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  View
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSelectRoadmap?.(r)}
                                  className="cb-btn cb-btn-ink cb-btn-sm flex-1"
                                >
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  {isVerified ? 'Re-verify' : 'Verify'}
                                </button>
                              </div>
                            </div>
                          </Land>
                        )
                      })}
                    </div>
                  )}
                </motion.div>
              )}

              {/* ── REPOSITORIES VIEW ── */}
              {view === 'repos' && (
                <motion.div
                  key="repos"
                  className="flex flex-col gap-4"
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.16 } }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="cb-muted text-xs">
                      {githubRepos.length > 0
                        ? `Live public repositories for @${username}`
                        : user
                          ? `No public repositories found for @${username}`
                          : 'Sign in with GitHub or enter your handle on the welcome screen to browse repos.'}
                    </p>
                    <label className="relative min-w-[200px] sm:w-[280px]">
                      <span className="sr-only">Search repositories</span>
                      <Search className="cb-faint pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
                      <input
                        className="cb-input cb-input-search"
                        placeholder="Filter repositories"
                        value={repoSearch}
                        onChange={(e) => setRepoSearch(e.target.value)}
                      />
                    </label>
                  </div>

                  <Land i={0} label="GitHub repositories" className="cb-pane overflow-hidden">
                    {loadingRepos ? (
                      <div className="grid gap-3 p-5">
                        {[0, 1, 2, 3].map((i) => (
                          <div key={i} className="cb-well h-14 animate-pulse rounded-xl" />
                        ))}
                      </div>
                    ) : filteredRepos.length === 0 ? (
                      <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                        <Github className="h-8 w-8 text-[var(--cb-faint)]" />
                        <p className="cb-muted max-w-sm text-xs">
                          {user
                            ? 'No repositories match this filter.'
                            : 'Connect your GitHub account to browse and verify your public repositories.'}
                        </p>
                        {!user && (
                          <button type="button" className="cb-btn cb-btn-ink cb-btn-sm" onClick={handleSignIn}>
                            <Github className="h-3.5 w-3.5" />
                            Sign in with GitHub
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--cb-line)]">
                        {filteredRepos.map((repo) => {
                          const lang = repo.language || 'Code'
                          const dotColor = LANG_COLORS[lang] || '#ededeb'
                          return (
                            <div
                              key={repo.id || repo.name}
                              className="cb-row flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span className="cb-well grid h-9 w-9 flex-none place-items-center rounded-xl">
                                  <Github className="h-4 w-4 text-[var(--cb-muted)]" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold">{repo.name}</p>
                                  <p className="cb-faint flex items-center gap-1.5 font-mono text-[11px]">
                                    <span
                                      className="inline-block h-2 w-2 rounded-full"
                                      style={{ background: dotColor }}
                                    />
                                    <span>{lang}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>updated {timeAgo(repo.updated_at)}</span>
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={onNewRoadmap}
                                className="cb-btn cb-btn-sm shrink-0"
                              >
                                Verify with roadmap
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </Land>
                </motion.div>
              )}

              {/* ── PROFILE & APPEARANCE VIEW ── */}
              {view === 'profile' && (
                <motion.div
                  key="profile"
                  className="mx-auto grid w-full max-w-2xl gap-4"
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.16 } }}
                >
                  <AppearanceCard
                    theme={theme}
                    palette={palette}
                    onTheme={applyTheme}
                    onPalette={applyPalette}
                  />
                  <div className="cb-pane cb-profile-wrap p-5 sm:p-6">
                    <ProfileSettings />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </main>
        </div>

        {/* Toasts */}
        <div
          className="pointer-events-none fixed inset-x-3 bottom-[84px] z-[90] grid justify-items-center gap-2 lg:bottom-5"
          role="status"
          aria-live="polite"
        >
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                layout
                className="pointer-events-auto flex items-center gap-2.5 rounded-full bg-[var(--cb-pill)] py-2 pl-2.5 pr-4 text-xs font-semibold text-[var(--cb-on-pill)] shadow-[var(--cb-shadow-pop)]"
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.18 } }}
                transition={{ duration: 0.35, ease: CALM }}
              >
                <span className="grid h-5 w-5 flex-none place-items-center rounded-full bg-[var(--cb-mint)] text-[#14202a]">
                  <Check className="h-3 w-3" strokeWidth={2.6} />
                </span>
                {t.text}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  )
}
