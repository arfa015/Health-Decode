import { createContext, useContext, useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  ChevronDown,
  CircleHelp,
  FileText,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Moon,
  Upload,
  X, Check, Eye, EyeOff, Printer, Languages, Tag,
} from 'lucide-react'
import { demoUsers, doctorQuestions, numericLabValue, type EditableLabValue, type LabStatus, type LabResult, type FamilyProfile, type LabLanguage } from '../data/sampleData'
import { demoAuth, healthDecodeAuthApi } from '../lib/api'

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return <Link to="/" className="brand-lockup flex items-center gap-2.5" aria-label="HealthDecode home"><span className="brand-mark" aria-hidden="true"><span /><span /><i /></span>{!compact && <span className="brand-wordmark text-[17px] font-extrabold tracking-[-0.04em] text-navy">Health<span className="font-medium text-cobalt">Decode</span></span>}</Link>
}

export function DemoPill({ children = 'Demo prototype', className = '' }: { children?: ReactNode; className?: string }) {
  return <span className={`demo-pill ${className}`}><span className="h-1.5 w-1.5 rounded-full bg-cobalt" />{children}</span>
}

export function statusLabel(status: LabStatus) {
  if (status === 'Within range' || status === 'Within Lab Range') return 'Within Lab Range'
  if (status === 'Below range' || status === 'Below Lab Range') return 'Below Lab Range'
  if (status === 'Above range' || status === 'Above Lab Range') return 'Above Lab Range'
  return 'Range Not Listed'
}

export function StatusBadge({ status }: { status: LabStatus }) {
  const label = statusLabel(status)
  const tone = label === 'Within Lab Range' ? 'status-good' : label === 'Range Not Listed' ? 'status-neutral' : label === 'Below Lab Range' ? 'status-warn' : 'status-danger'
  return <span className={`status-badge ${tone}`} role="status"><span className="h-1.5 w-1.5 rounded-full bg-current" />{label}</span>
}

export function ActionButton({ to, children, variant = 'primary', className = '', ...props }: { to?: string; children: ReactNode; variant?: 'primary' | 'secondary' | 'ghost' | 'soft' } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const classes = `action-button button-${variant} ${className}`
  return to ? <Link className={classes} to={to}>{children}</Link> : <button className={classes} {...props}>{children}</button>
}

export function SectionHeading({ eyebrow, title, copy, align = 'left' }: { eyebrow?: string; title: string; copy?: string; align?: 'left' | 'center' }) {
  return <div className={`${align === 'center' ? 'mx-auto text-center' : ''} max-w-2xl`}>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2 className="mt-3 text-3xl font-extrabold tracking-[-0.04em] text-navy sm:text-4xl">{title}</h2>{copy && <p className="mt-4 text-base leading-7 text-slate-500">{copy}</p>}</div>
}

export function Card({ children, className = '', as = 'div' }: { children: ReactNode; className?: string; as?: 'div' | 'section' }) {
  const Tag = as
  return <Tag className={`surface-card ${className}`}>{children}</Tag>
}

export function Disclaimer({ compact = false }: { compact?: boolean }) {
  return <div className={`disclaimer ${compact ? 'py-3' : ''}`}><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal" /><p>Educational information only. HealthDecode does not diagnose conditions or recommend treatment. Reference ranges vary by laboratory and patient population.</p></div>
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const stored = window.localStorage.getItem('healthdecode-theme')
    if (stored === 'light' || stored === 'dark') return stored
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); window.localStorage.setItem('healthdecode-theme', theme) }, [theme])
  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>
}

const ThemeContext = createContext<{ theme: 'light' | 'dark'; setTheme: (theme: 'light' | 'dark') => void }>({ theme: 'light', setTheme: () => undefined })
export function useTheme() { return useContext(ThemeContext) }

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  const nextTheme = theme === 'dark' ? 'light' : 'dark'
  return <button onClick={() => setTheme(nextTheme)} className={`theme-toggle ${className}`} aria-label={`Switch to ${nextTheme} theme`} title={`Switch to ${nextTheme} theme`}>{theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}<span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span></button>
}

const sidebarItems: { label: string; to: string; icon: LucideIcon }[] = [
  { label: 'Overview', to: '/dashboard', icon: Home }, { label: 'Analyze report', to: '/analyze', icon: Upload }, { label: 'My reports', to: '/reports', icon: FileText }, { label: 'Health trends', to: '/trends', icon: BarChart3 }, { label: 'Connect the dots', to: '/connect-the-dots', icon: Network }, { label: 'Medical glossary', to: '/glossary', icon: BookOpen }, { label: 'Ask HealthDecode', to: '/ask', icon: MessageCircle }, { label: 'Settings', to: '/settings', icon: Settings },
]

function Sidebar({ closeMobile }: { closeMobile: () => void }) {
  const navigate = useNavigate()
  const handleSignOut = async () => {
    try {
      await healthDecodeAuthApi.signOut()
    } catch {
      /* ignore logout errors */
    }
    window.sessionStorage.removeItem('healthdecode-review-rows')
    navigate('/login')
  }
  return <aside className="flex h-full w-[264px] flex-col border-r border-slate-200/80 bg-white px-4 py-5"><div className="flex items-center justify-between px-2"><BrandMark /><button onClick={closeMobile} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 lg:hidden" aria-label="Close menu"><X className="h-4 w-4" /></button></div><div className="mt-8 flex-1 space-y-1"><p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Workspace</p>{sidebarItems.map(({ label, to, icon: Icon }) => <NavLink onClick={closeMobile} key={to} to={to} className={({ isActive }) => `side-link ${isActive ? 'side-link-active' : ''}`}><Icon className="h-[17px] w-[17px]" /><span>{label}</span></NavLink>)}</div><div className="rounded-2xl bg-slate-50 p-4"><div className="flex items-center gap-2 text-xs font-semibold text-navy"><Sparkles className="h-4 w-4 text-cobalt" />Getting started</div><p className="mt-2 text-xs leading-5 text-slate-500">Explore the sample report to see how HealthDecode explains a result.</p><button onClick={() => navigate('/analyze')} className="mt-3 text-xs font-bold text-cobalt hover:text-navy">Open sample report <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></button></div><button onClick={() => void handleSignOut()} className="mt-4 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-navy"><LogOut className="h-[17px] w-[17px]" />Sign out</button></aside>
}

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [session, setSession] = useState(() => demoAuth.getSession())
  const location = useLocation()
  const activeItem = sidebarItems.find(item => location.pathname === item.to || (item.to !== '/dashboard' && location.pathname.startsWith(item.to)))
  const activeUser = demoUsers.find(user => user.id === session?.userId) ?? demoUsers[0]
  const displayName = session?.displayName || activeUser.name
  const displayRole = session?.isDemo === false ? 'Signed-in account' : activeUser.role
  useEffect(() => {
    const hasToken = Boolean(window.localStorage.getItem('healthdecode_access_token'))
    if (!session && !hasToken) navigate('/login')
  }, [navigate, session])
  const switchUser = (user: typeof demoUsers[number]) => { window.sessionStorage.removeItem('healthdecode-review-rows'); setSession(demoAuth.signIn(user)); setProfileOpen(false); navigate('/dashboard') }
  const signOut = async () => {
    try {
      await healthDecodeAuthApi.signOut()
    } catch {
      /* ignore logout errors */
    }
    window.sessionStorage.removeItem('healthdecode-review-rows')
    setSession(null)
    setProfileOpen(false)
    navigate('/login')
  }
  return <div className="workspace-shell relative z-10 min-h-screen bg-transparent lg:flex"><div className={`fixed inset-0 z-40 bg-navy/30 transition lg:hidden ${mobileOpen ? 'visible opacity-100' : 'pointer-events-none invisible opacity-0'}`} onClick={() => setMobileOpen(false)} /><div className={`fixed inset-y-0 left-0 z-50 transition-transform duration-300 lg:static lg:block ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}><Sidebar closeMobile={() => setMobileOpen(false)} /></div><main className="min-w-0 flex-1"><header className="workspace-header sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-slate-200/70 bg-white/85 px-5 backdrop-blur-xl sm:px-8 lg:px-10"><div className="flex items-center gap-3"><button onClick={() => setMobileOpen(true)} className="workspace-menu-button rounded-xl p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button><div><p className="workspace-header-subtitle hidden text-xs font-semibold text-slate-400 sm:block">HealthDecode workspace</p><h1 className="workspace-header-title text-sm font-bold text-navy sm:mt-0.5 sm:text-base">{activeItem?.label ?? 'Overview'}</h1></div></div><div className="flex items-center gap-2 sm:gap-3"><ThemeToggle className="workspace-theme-toggle" /><div className="relative"><button onClick={() => setProfileOpen(!profileOpen)} className="workspace-profile-button flex items-center gap-2 rounded-xl border border-transparent px-2 py-1.5 text-left transition hover:bg-slate-50 sm:flex" aria-expanded={profileOpen} aria-haspopup="menu" aria-label="Open profile menu"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-cobalt text-xs font-bold text-white shadow-sm">{displayName.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()}</span><span className="hidden max-w-[150px] lg:block"><span className="block truncate text-xs font-bold text-navy">{displayName}</span><span className="mt-0.5 block truncate text-[10px] text-slate-400">{displayRole}</span></span></button>{profileOpen && <div className="workspace-profile-menu absolute right-0 top-12 z-50 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-lift" role="menu"><div className="border-b border-slate-100 px-2 pb-3"><p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-cobalt">Workspace Session</p><p className="mt-1 text-xs leading-5 text-slate-500">Signed in as {displayName}.</p></div><div className="mt-2 grid gap-1">{demoUsers.map(user => <button key={user.id} onClick={() => switchUser(user)} className={`workspace-profile-option flex items-center gap-3 rounded-xl px-2 py-2 text-left transition ${user.id === activeUser.id ? 'workspace-profile-active bg-cobalt/[0.06]' : 'hover:bg-slate-50'}`} role="menuitem"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-cobalt/10 text-[10px] font-extrabold text-cobalt">{user.name.split(' ').map(part => part[0]).join('').slice(0, 2)}</span><span><span className="block text-xs font-bold text-navy">{user.name}</span><span className="mt-0.5 block text-[10px] text-slate-400">{user.role}</span></span></button>)}</div><button onClick={() => void signOut()} className="workspace-signout mt-2 flex w-full items-center gap-2 border-t border-slate-100 px-2 pt-3 text-xs font-bold text-slate-500 hover:text-red-600" role="menuitem"><LogOut className="h-3.5 w-3.5" />Sign out</button></div>}</div></div></header><div className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-10">{children}</div></main></div>
}

export function PublicHeader() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const links = [['Home', '/'], ['Features', '/features'], ['How it works', '/how-it-works'], ['About', '/about']]
  return <header className="public-header relative z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8 lg:px-10"><BrandMark /><nav className="hidden items-center gap-7 md:flex">{links.map(([label, to]) => <Link key={to} to={to} className={`public-nav-link text-sm font-semibold transition ${location.pathname === to ? 'text-cobalt' : 'text-slate-500 hover:text-navy'}`}>{label}</Link>)}</nav><div className="hidden items-center gap-3 md:flex"><ThemeToggle /><Link to="/login" className="public-login px-3 py-2 text-sm font-bold text-slate-600 hover:text-navy">Log in</Link><ActionButton to="/analyze" className="public-cta !px-4 !py-2.5 !text-xs">Analyze a report <ArrowRight className="h-3.5 w-3.5" /></ActionButton></div><button onClick={() => setOpen(!open)} className="public-menu-button rounded-xl p-2 text-slate-500 md:hidden" aria-label="Toggle menu">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button></div>{open && <div className="public-mobile-menu border-t border-slate-100 bg-white px-5 pb-5 pt-3 md:hidden"><nav className="grid gap-1">{links.map(([label, to]) => <Link onClick={() => setOpen(false)} key={to} to={to} className="public-mobile-link rounded-xl px-3 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50">{label}</Link>)}<Link to="/login" className="public-mobile-link rounded-xl px-3 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50">Log in</Link><div className="public-appearance mt-2 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2"><span className="text-xs font-bold text-slate-500">Appearance</span><ThemeToggle /></div><ActionButton to="/analyze" className="mt-2 justify-center">Analyze a report <ArrowRight className="h-4 w-4" /></ActionButton></nav></div>}</header>
}

export function PublicFooter() {
  return <footer className="border-t border-slate-200 bg-white"><div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10"><div className="grid gap-8 md:grid-cols-[1.6fr_1fr_1fr_1fr]"><div><BrandMark /><p className="mt-4 max-w-xs text-sm leading-6 text-slate-500">A plain-language companion for reading medical laboratory reports.</p><DemoPill>Frontend demonstration</DemoPill></div><div><p className="footer-heading">Explore</p><div className="mt-4 grid gap-3 text-sm text-slate-500"><Link to="/features" className="hover:text-cobalt">Features</Link><Link to="/how-it-works" className="hover:text-cobalt">How it works</Link><Link to="/about" className="hover:text-cobalt">About</Link></div></div><div><p className="footer-heading">Workspace</p><div className="mt-4 grid gap-3 text-sm text-slate-500"><Link to="/analyze" className="hover:text-cobalt">Analyze a report</Link><Link to="/glossary" className="hover:text-cobalt">Medical glossary</Link><Link to="/ask" className="hover:text-cobalt">Ask HealthDecode</Link></div></div><div><p className="footer-heading">Good to know</p><div className="mt-4 grid gap-3 text-sm text-slate-500"><Link to="/settings" className="hover:text-cobalt">Privacy & settings</Link><a href="mailto:hello@healthdecode.example" className="hover:text-cobalt">Contact</a></div></div></div><div className="mt-12 flex flex-col gap-3 border-t border-slate-100 pt-5 text-xs leading-5 text-slate-400 sm:flex-row sm:items-center sm:justify-between"><p>© 2024 HealthDecode. Prototype interface for education.</p><p>HealthDecode does not diagnose, prescribe, or replace a clinician.</p></div></div></footer>
}

export function AmbientBackground() {
  const wavePath = 'M0 190 H150 L172 190 L190 168 L208 212 L230 190 H390 L410 190 L430 178 L448 202 L466 190 H620 L640 190 L660 168 L678 212 L700 190 H860 L880 190 L900 178 L918 202 L936 190 H1100 L1120 190 L1140 168 L1158 212 L1180 190 H1320'
  return <div className="ambient-background" aria-hidden="true"><div className="ambient-bokeh ambient-bokeh-one"/><div className="ambient-bokeh ambient-bokeh-two"/><div className="ambient-bokeh ambient-bokeh-three"/><svg className="ambient-ecg" viewBox="0 0 1320 260" preserveAspectRatio="none"><defs><filter id="ecg-glow" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="5"/></filter></defs><path d={wavePath} className="ecg-wave-glow" filter="url(#ecg-glow)"/><path d={wavePath} className="ecg-wave"/><circle className="ecg-pulse-dot" r="5"><animateMotion dur="8s" repeatCount="indefinite" path={wavePath}/></circle></svg></div>
}

export function PublicLayout({ children }: { children: ReactNode }) { return <div className="public-layout relative z-10 min-h-screen bg-transparent"><PublicHeader />{children}<PublicFooter /></div> }
export function PageIntro({ eyebrow, title, copy, actions, children }: { eyebrow?: string; title: string; copy?: string; actions?: ReactNode; children?: ReactNode }) { return <div className="mb-8 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between"><div className="max-w-3xl">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2 className="mt-2 text-3xl font-extrabold tracking-[-0.05em] text-navy sm:text-4xl">{title}</h2>{copy && <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">{copy}</p>}</div>{(actions || children) && <div className="flex flex-wrap items-center gap-3">{actions}{children}</div>}</div> }
export function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) { return <label className="grid gap-2 text-xs font-bold text-slate-500"><span>{label}</span><span className="relative"><select aria-label={label || 'Select an option'} value={value} onChange={e => onChange(e.target.value)} className="input-field appearance-none pr-9 text-sm font-semibold text-navy">{options.map(option => <option key={option}>{option}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /></span></label> }
export function MetricCard({ icon: Icon, label, value, helper, tone = 'blue' }: { icon: LucideIcon; label: string; value: string; helper: string; tone?: 'blue' | 'teal' | 'amber' | 'violet' }) { return <Card className="p-5"><div className="flex items-start justify-between"><span className={`metric-icon metric-${tone}`}><Icon className="h-4 w-4" /></span><span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">{label}</span></div><p className="mt-5 text-2xl font-extrabold tracking-[-0.04em] text-navy">{value}</p><p className="mt-1 text-xs leading-5 text-slate-500">{helper}</p></Card> }
export function EmptyState({ icon: Icon = CircleHelp, title, copy, action }: { icon?: LucideIcon; title: string; copy: string; action?: ReactNode }) { return <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center"><span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white text-cobalt shadow-sm"><Icon className="h-5 w-5" /></span><h3 className="mt-4 text-sm font-bold text-navy">{title}</h3><p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-slate-500">{copy}</p>{action && <div className="mt-4">{action}</div>}</div> }
export function RetryState({ message, onRetry }: { message: string; onRetry: () => void }) { return <div className="rounded-2xl border border-red-200 bg-red-50 p-5"><p className="text-sm font-bold text-red-800">Something needs another try</p><p className="mt-1 text-xs leading-5 text-red-700/80">{message}</p><button onClick={onRetry} className="mt-4 rounded-xl bg-white px-3 py-2 text-xs font-bold text-red-700 shadow-sm hover:bg-red-100">Retry</button></div> }
export function Skeleton({ className = '' }: { className?: string }) { return <div className={`skeleton ${className}`} aria-hidden="true" /> }

export function Expandable({ title, subtitle, children, openByDefault = false }: { title: string; subtitle?: string; children: ReactNode; openByDefault?: boolean }) { const [open, setOpen] = useState(openByDefault); return <div className={`overflow-hidden rounded-2xl border bg-white transition ${open ? 'border-cobalt/25 shadow-sm' : 'border-slate-200'}`}><button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left sm:px-5"><span><span className="block text-sm font-bold text-navy">{title}</span>{subtitle && <span className="mt-1 block text-xs text-slate-500">{subtitle}</span>}</span><ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${open ? 'rotate-180 text-cobalt' : ''}`} /></button>{open && <div className="border-t border-slate-100 px-4 pb-5 pt-4 sm:px-5">{children}</div>}</div> }
export function SplitFeature({ icon: Icon, eyebrow, title, copy, children, tone = 'blue' }: { icon: LucideIcon; eyebrow: string; title: string; copy: string; children: ReactNode; tone?: 'blue' | 'teal' }) { return <div className="grid items-center gap-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16"><div><span className={`feature-icon ${tone === 'teal' ? 'bg-teal/10 text-teal' : 'bg-cobalt/10 text-cobalt'}`}><Icon className="h-5 w-5" /></span><p className="eyebrow mt-5">{eyebrow}</p><h3 className="mt-3 text-3xl font-extrabold tracking-[-0.05em] text-navy">{title}</h3><p className="mt-4 text-sm leading-7 text-slate-500">{copy}</p></div>{children}</div> }
export function PrivacyNotice() { return <div className="flex gap-3 rounded-2xl border border-teal/15 bg-teal/[0.05] p-4 text-xs leading-5 text-slate-600"><ShieldCheck className="h-4 w-4 shrink-0 text-teal" /><p><span className="font-bold text-navy">Privacy note.</span> Your reports and account session are protected. Reference ranges vary by laboratory and patient population.</p></div> }

export function LabValueReviewTable({ rows, onChange, onRemove, onAdd }: { rows: EditableLabValue[]; onChange: (id: string, field: keyof EditableLabValue, value: string) => void; onRemove: (id: string) => void; onAdd: () => void }) {
  return <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/80 p-4"><div><p className="eyebrow">Review extracted values</p><p className="mt-1 text-xs leading-5 text-slate-500">Edit the report values before opening explanations. The reference range comes from the report you are reviewing.</p></div><button onClick={onAdd} className="action-button button-soft !px-3 !py-2 text-xs"><span aria-hidden="true">+</span>Add row</button></div><div className="overflow-x-auto"><table className="min-w-[720px] w-full text-left text-xs"><caption className="sr-only">Editable laboratory values</caption><thead className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-400"><tr><th scope="col" className="px-4 py-3">Parameter name</th><th scope="col" className="px-4 py-3">Value</th><th scope="col" className="px-4 py-3">Unit</th><th scope="col" className="px-4 py-3">Reference range</th><th scope="col" className="px-4 py-3"><span className="sr-only">Remove</span></th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map(row => <tr key={row.id}><td className="px-4 py-3"><input aria-label={`Parameter name for ${row.name || 'new row'}`} className="table-input min-w-44" value={row.name} onChange={e => onChange(row.id, 'name', e.target.value)} /></td><td className="px-4 py-3"><input aria-label={`Value for ${row.name || 'new row'}`} className="table-input w-28 data-number" value={row.value} onChange={e => onChange(row.id, 'value', e.target.value)} /></td><td className="px-4 py-3"><input aria-label={`Unit for ${row.name || 'new row'}`} className="table-input w-28" value={row.unit} onChange={e => onChange(row.id, 'unit', e.target.value)} /></td><td className="px-4 py-3"><input aria-label={`Reference range for ${row.name || 'new row'}`} className="table-input w-36" value={row.referenceRange} placeholder="Not listed" onChange={e => onChange(row.id, 'referenceRange', e.target.value)} /></td><td className="px-4 py-3 text-right"><button onClick={() => onRemove(row.id)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Remove ${row.name || 'row'}`}><X className="h-4 w-4" /></button></td></tr>)}</tbody></table></div>{!rows.length && <EmptyState icon={FileText} title="No values yet" copy="Add a row to start a manual lab entry." action={<button onClick={onAdd} className="action-button button-soft !px-3 !py-2 text-xs">Add first row</button>} />}</div>
}

export function GlossaryTermLink({ term }: { term: string }) { return <Link to={`/glossary?term=${encodeURIComponent(term)}`} className="font-bold text-cobalt underline decoration-cobalt/25 underline-offset-2 hover:decoration-cobalt">{term}</Link> }
const medicalTerms = ['Haemoglobin', 'RBC', 'MCV', 'MCH', 'Glucose', 'Cholesterol', 'HDL', 'LDL', 'Creatinine', 'Urea', 'TSH', 'Platelets', 'WBC']
export function MedicalText({ text }: { text: string }) {
  const expression = new RegExp(`(${medicalTerms.join('|')})`, 'gi')
  return <>{text.split(expression).map((part, index) => medicalTerms.some(term => term.toLowerCase() === part.toLowerCase()) ? <GlossaryTermLink key={`${part}-${index}`} term={part} /> : part)}</>
}

export function RangeBar({ result }: { result: LabResult }) { const n=result.range.replace(/,/g,'').match(/-?\d+(?:\.\d+)?/g)?.map(Number)??[]; const min=n[0]??result.numericValue-1; const max=n[1]??result.numericValue+1; const pos=n.length>1?Math.min(100,Math.max(0,(result.numericValue-min)/Math.max(1,max-min)*100)):50; return <div className="mt-5"><div className="flex justify-between text-[10px] font-bold uppercase tracking-[.12em] text-slate-400"><span>Reference range</span><span className="data-number normal-case tracking-normal">{result.range} {result.unit}</span></div><div className="range-track mt-3"><span className="range-safe" style={{left:n.length>1?'10%':'0%',width:n.length>1?'80%':'100%'}}/><span className="range-marker" style={{left:`${pos}%`}}><span className="range-marker-label">{result.value}</span></span></div></div> }
export function DeltaCallout({ result }: { result: LabResult }) { if(result.previousValue===undefined)return null; const d=result.numericValue-result.previousValue; return <div className="delta-callout mt-4 rounded-xl border border-cobalt/10 bg-cobalt/[.04] p-3 text-xs text-slate-500"><b className="text-navy">What changed since last report:</b> {d>=0?'+':''}{result.unit==='/µL'?d.toLocaleString():d.toFixed(1)} {result.unit} since {result.previousDate??'previous report'}.</div> }
export function LanguageSelector({ value,onChange }: { value: LabLanguage; onChange:(v:LabLanguage)=>void }) { return <div className="language-selector rounded-2xl border border-slate-200 bg-white p-3"><p className="text-xs font-bold text-navy">Explanation language</p><div className="mt-2 flex gap-2">{(['English','Kannada','Hindi'] as LabLanguage[]).map(v=><button type="button" key={v} onClick={()=>onChange(v)} className={`rounded-full border px-3 py-1.5 text-[11px] font-bold ${value===v?'border-cobalt bg-cobalt text-white':'border-slate-200 text-slate-500'}`}>{v==='Kannada'?'ಕನ್ನಡ':v==='Hindi'?'हिन्दी':v}</button>)}</div><p className="mt-2 text-[10px] text-slate-400">Names, numbers, units, and ranges stay in English for printed-report matching.</p></div> }
export function PrivacyScrubPreview({ enabled,onChange }: { enabled:boolean; onChange:(v:boolean)=>void }) { return <Card className="privacy-scrub-card p-5"><div className="flex justify-between gap-3"><div><p className="text-sm font-bold text-navy">Privacy Scrub Preview</p><p className="mt-1 text-xs text-slate-500">Mask personal identifiers before explanation.</p></div><button type="button" onClick={()=>onChange(!enabled)} aria-pressed={enabled} className={`relative h-6 w-11 rounded-full ${enabled?'bg-teal':'bg-slate-200'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${enabled?'left-6':'left-1'}`}/></button></div>{enabled&&<div className="privacy-preview mt-4 grid gap-1 rounded-xl bg-teal/[.04] p-3 text-xs"><p>Patient name: <b>████████</b></p><p>Phone: <b>████ •••• 42</b></p><p>Address: <b>████████████</b></p><p>Lab ID: <b>HD-████-24</b></p><p className="mt-2 border-t border-teal/20 pt-2 font-semibold text-teal">Only anonymized parameters, values, units, and reference ranges are sent for plain-language explanation.</p></div>}</Card> }
export function FamilyProfileSelector({ value,onChange }: { value:FamilyProfile; onChange:(v:FamilyProfile)=>void }) { return <label className="grid gap-2 text-xs font-bold text-slate-500"><span><Tag className="mr-1 inline h-3.5 w-3.5 text-cobalt"/>Family profile tag</span><select className="input-field" value={value} onChange={e=>onChange(e.target.value as FamilyProfile)}>{(['Self','Mother','Father','Family'] as FamilyProfile[]).map(v=><option key={v}>{v}</option>)}</select><span className="text-[10px] font-normal text-slate-400">Trends stay separate for each profile.</span></label> }
export function QuestionsForDoctor({ markers, selected=[], onToggle }: { markers:string[]; selected?:string[]; onToggle?:(q:string)=>void }) { return <Card className="border-cobalt/15 bg-cobalt/[.035] p-5"><div className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-cobalt"/><h3 className="text-sm font-bold text-navy">Questions for your doctor</h3></div><div className="mt-4 grid gap-2">{doctorQuestions.map(q=><label key={q} className="flex gap-2 text-xs leading-5 text-slate-600"><input type="checkbox" className="mt-1 accent-cobalt" checked={selected.includes(q)} onChange={()=>onToggle?.(q)}/>{q}</label>)}</div>{markers.length>0&&<p className="mt-3 text-[10px] font-bold text-cobalt">Selected markers: {markers.join(', ')}</p>}</Card> }
export function DoctorBrief({ results,questions,onClose }: { results:LabResult[]; questions:string[]; onClose:()=>void }) { return <div className="brief-overlay fixed inset-0 z-[80] overflow-y-auto bg-navy/50 p-5"><div className="doctor-brief mx-auto max-w-[794px] rounded-2xl bg-white p-7 shadow-lift"><div className="flex justify-between border-b border-slate-200 pb-4"><div><p className="eyebrow">HealthDecode · Doctor Visit Brief</p><h2 className="mt-2 text-2xl font-extrabold text-navy">Topics to discuss</h2></div><div className="print:hidden flex gap-2"><button onClick={()=>window.print()} className="action-button button-soft !px-3 !py-2 text-xs"><Printer className="h-4 w-4"/>Print</button><button onClick={onClose} className="p-2 text-slate-400"><X className="h-5 w-5"/></button></div></div><h3 className="mt-6 text-sm font-bold text-navy">Selected markers</h3><div className="mt-3 grid gap-2">{results.map(r=><div key={r.id} className="rounded-xl border border-slate-200 p-3 text-xs"><b className="text-navy">{r.name}</b> {r.value} {r.unit} · {r.range}<p className="mt-1 text-slate-500">{r.previousValue===undefined?'No previous comparison.':`${r.numericValue-r.previousValue>=0?'+':''}${r.numericValue-r.previousValue} ${r.unit} since ${r.previousDate}.`}</p></div>)}</div><h3 className="mt-6 text-sm font-bold text-navy">Questions to bring</h3><ul className="mt-3 grid gap-2 text-xs text-slate-600">{questions.map(q=><li key={q}>✓ {q}</li>)}</ul><p className="mt-7 border-t border-slate-200 pt-4 text-[10px] text-slate-500">Educational information only. HealthDecode does not diagnose or recommend treatment.</p></div></div> }

export function Toast({ message, onClose }: { message: string; onClose: () => void }) { return <div className="fixed bottom-5 right-5 z-[60] flex max-w-xs items-center gap-3 rounded-2xl bg-navy px-4 py-3 text-sm font-semibold text-white shadow-lift"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15"><Sparkles className="h-3.5 w-3.5 text-teal" /></span><span className="flex-1">{message}</span><button onClick={onClose} className="text-white/60 hover:text-white" aria-label="Dismiss"><X className="h-4 w-4" /></button></div> }
export function MobileOnlyMenuButton({ onClick }: { onClick: () => void }) { return <button onClick={onClick} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Open sidebar"><PanelLeftOpen className="h-5 w-5" /></button> }
export const decorativeClose = PanelLeftClose