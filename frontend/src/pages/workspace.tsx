// Signed-in workspace pages. Everything here reads from and writes to the Flask API.
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, ChevronRight, CircleAlert, CircleCheck, ClipboardList,
  CloudUpload, Eye, EyeOff, FileCheck2, FileText, Filter, Info, Languages, LockKeyhole, Minus, MessageCircle, Network,
  Paperclip, Pencil, Plus, Printer, Search, Send, ShieldCheck, Sparkles, Trash2, UploadCloud, UserRound, Users, X,
} from 'lucide-react'
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AppShell, ActionButton, Card, DemoPill, Disclaimer, EmptyState, Expandable, LabValueReviewTable, MedicalText, MetricCard,
  PageIntro, PrivacyNotice, FamilyProfileSelector, LanguageSelector, RangeBar, DeltaCallout, DoctorBrief, QuestionsForDoctor,
  RetryState, SelectField, Skeleton, StatusBadge, Toast, statusLabel,
} from '../components/ui'
import { getLabStatus, labResults as sampleResults, numericLabValue, relationshipNodes, type EditableLabValue, type FamilyProfile, type LabLanguage, type LabResult } from '../data/sampleData'
import {
  ApiError, askApi, authApi, errorMessage, getAccessToken, getCachedSession, glossaryApi, reportsApi,
  type BackendReport, type GlossaryTest, type TrendPoint,
} from '../lib/api'
import { LABELS, glossaryText } from '../lib/i18n'
import {
  PROFILES, formatDate, formatNumber, isFlagged, itemsFromRows, parseRange, rangeText, reportCounts, rowsFromResults,
  toLabResult, toLabStatus, useActiveProfile, useLoad, type PreviousValue,
} from '../lib/reports'

// ================================================================ shared bits
function useGlossaryMap() {
  const { data } = useLoad(() => glossaryApi.list(), [])
  return useMemo(() => new Map((data ?? []).map(t => [t.test_key, t])), [data])
}

function LoadingBlock() {
  return <div className="space-y-3"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div>
}

function ErrorText({ children }: { children: ReactNode }) {
  return <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-red-600"><CircleAlert className="h-4 w-4 shrink-0" /><span>{children}</span></p>
}

function ConfirmModal({ title, copy, confirmLabel = 'Confirm', busy = false, error, onClose, onConfirm, children }: { title: string; copy: string; confirmLabel?: string; busy?: boolean; error?: string; onClose: () => void; onConfirm: () => void; children?: ReactNode }) {
  return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy/35 px-5" role="dialog" aria-modal="true" aria-label={title}><div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-lift"><div className="flex items-start justify-between"><div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600"><CircleAlert className="h-5 w-5" /></div><button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50" aria-label="Close"><X className="h-4 w-4" /></button></div><h3 className="mt-5 text-lg font-extrabold tracking-[-0.03em] text-navy">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{copy}</p>{children}{error && <ErrorText>{error}</ErrorText>}<div className="mt-6 flex justify-end gap-2"><ActionButton onClick={onClose} variant="ghost" disabled={busy}>Cancel</ActionButton><ActionButton onClick={onConfirm} disabled={busy} className="!bg-red-600 hover:!bg-red-700">{busy ? 'Working…' : confirmLabel}</ActionButton></div></div></div>
}

type ChartPoint = { label: string; value: number }
function TrendChart({ data, name, unit, compact = false, low, high }: { data: ChartPoint[]; name: string; unit?: string | null; compact?: boolean; low?: number | null; high?: number | null }) {
  const showBand = low !== null && low !== undefined && high !== null && high !== undefined
  return <div role="img" aria-label={`${name} values across your reports`} className="h-full w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: compact ? 8 : 18, left: compact ? -22 : -12, bottom: 0 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false} />{showBand && <ReferenceArea y1={low!} y2={high!} fill="#10b981" fillOpacity={0.08} />}<XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={compact ? 34 : 52} domain={['auto', 'auto']} /><Tooltip contentStyle={{ borderRadius: 14, border: '1px solid #e2e8f0', boxShadow: '0 10px 30px rgba(15,23,42,.08)', fontSize: 12 }} formatter={value => [`${formatNumber(value as number)} ${unit ?? ''}`, name]} /><Line type="monotone" dataKey="value" stroke="#2563eb" strokeWidth={3} dot={{ r: compact ? 3 : 4, fill: '#2563eb', stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 6 }} /></LineChart></ResponsiveContainer></div>
}

const pointsToChart = (points: TrendPoint[]) => points.map(p => ({ label: formatDate(p.date, false), value: Number(p.value) }))

function QuickLink({ to, icon: Icon, title, copy }: { to: string; icon: typeof FileText; title: string; copy: string }) {
  return <Link to={to} className="flex items-center gap-3 rounded-2xl border border-slate-100 p-3 transition hover:border-cobalt/20 hover:bg-cobalt/[0.03]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt"><Icon className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-navy">{title}</p><p className="mt-1 truncate text-xs text-slate-400">{copy}</p></div><ArrowRight className="h-4 w-4 text-slate-300" /></Link>
}

function ProfilePill({ profile }: { profile: string }) {
  return <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500"><Users className="h-3 w-3" />{profile}</span>
}

function useLanguagePref(): [LabLanguage, (l: LabLanguage) => void] {
  const [language, setLanguage] = useState<LabLanguage>(() => (readPrefs().language as LabLanguage) ?? 'English')
  const update = (l: LabLanguage) => { setLanguage(l); writePrefs({ ...readPrefs(), language: l }) }
  return [language, update]
}

// ================================================================ auth
function BrandPanel({ register }: { register: boolean }) {
  return <div className="relative overflow-hidden rounded-[32px] bg-navy p-10 text-white shadow-lift"><div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-cobalt/30 blur-3xl" /><div className="relative"><div className="flex items-center gap-2"><span className="brand-mark"><span /><span /><i /></span><span className="text-[17px] font-extrabold tracking-[-0.04em] text-white">Health<span className="font-medium text-teal">Decode</span></span></div><p className="eyebrow mt-24 !text-teal">{register ? 'Your learning space' : 'Good to see you'}</p><h2 className="mt-3 max-w-md text-4xl font-extrabold leading-tight tracking-[-0.06em]">A clearer first read is closer than you think.</h2><p className="mt-5 max-w-sm text-sm leading-6 text-blue-100/70">Explore your laboratory results, learn the medical vocabulary, and prepare clear questions for your clinician.</p><div className="mt-12 grid gap-3"><div className="flex items-center gap-3 rounded-2xl bg-white/10 p-3"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal/15 text-teal"><FileCheck2 className="h-4 w-4" /></span><span className="text-xs font-semibold text-white/80">Your saved reports stay organized</span></div><div className="flex items-center gap-3 rounded-2xl bg-white/10 p-3"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-cobalt"><BookOpen className="h-4 w-4" /></span><span className="text-xs font-semibold text-white/80">Explanations stay in plain English</span></div></div></div></div>
}

export function AuthPage({ register = false }: { register?: boolean }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState('')
  const [info, setInfo] = useState(params.get('expired') ? 'Your session ended. Please log in again.' : '')
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const update = (key: keyof typeof form, value: string) => setForm(prev => ({ ...prev, [key]: value }))

  useEffect(() => {
    if (getAccessToken() && getCachedSession()) navigate('/dashboard', { replace: true })
  }, [navigate])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setInfo('')
    if (!form.email.trim() || !form.password || (register && !form.name.trim())) return setError('Complete the required fields to continue.')
    if (register && form.password !== form.confirm) return setError('Passwords need to match.')
    setBusy(true)
    try {
      if (register) await authApi.register({ name: form.name.trim(), email: form.email.trim(), password: form.password, confirm_password: form.confirm })
      else await authApi.signIn({ email: form.email.trim(), password: form.password }, rememberMe)
      navigate(next && next.startsWith('/') ? next : '/dashboard', { replace: true })
    } catch (err) {
      setError(errorMessage(err, 'Unable to connect to the server.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="min-h-screen bg-mist">
      <div className="mx-auto grid min-h-screen max-w-7xl items-center gap-12 px-5 py-10 sm:px-8 lg:grid-cols-[1fr_0.8fr] lg:px-10">
        <div className="hidden lg:block"><BrandPanel register={register} /></div>
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <Link to="/"><span className="text-sm font-bold text-slate-500 hover:text-navy">← Back to home</span></Link>
            <DemoPill>Secure access</DemoPill>
          </div>
          <Card className="p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cobalt/10 text-cobalt"><LockKeyhole className="h-5 w-5" /></div>
              <div>
                <h1 className="text-xl font-extrabold tracking-[-0.04em] text-navy">{register ? 'Create your account' : 'Welcome back'}</h1>
                <p className="mt-0.5 text-xs text-slate-500">{register ? 'Sign up to decode and manage your lab reports.' : 'Sign in to access your HealthDecode workspace.'}</p>
              </div>
            </div>
            {info && <p className="mt-5 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"><Info className="h-4 w-4" />{info}</p>}
            <form onSubmit={submit} className="mt-6 grid gap-4" noValidate>
              {register && <label className="grid gap-2 text-xs font-bold text-slate-600">Full name<input className="input-field" autoComplete="name" placeholder="Ananya Rao" value={form.name} onChange={e => update('name', e.target.value)} /></label>}
              <label className="grid gap-2 text-xs font-bold text-slate-600">Email<input type="email" autoComplete="email" className="input-field" placeholder="you@example.com" value={form.email} onChange={e => update('email', e.target.value)} /></label>
              <label className="grid gap-2 text-xs font-bold text-slate-600">
                Password
                <span className="relative">
                  <input type={showPassword ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} className="input-field pr-10" placeholder="••••••••" value={form.password} onChange={e => update('password', e.target.value)} />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                </span>
                {register && <span className="text-[10px] font-normal text-slate-400">At least 8 characters, with letters and numbers.</span>}
              </label>
              {register && <label className="grid gap-2 text-xs font-bold text-slate-600">Confirm password<input type={showPassword ? 'text' : 'password'} autoComplete="new-password" className="input-field" placeholder="••••••••" value={form.confirm} onChange={e => update('confirm', e.target.value)} /></label>}
              {!register && (
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 text-slate-500"><input type="checkbox" className="accent-cobalt" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} />Remember me</label>
                  <button type="button" onClick={() => setInfo('Password reset by email is not available yet. If you are signed in elsewhere, change it from Settings; otherwise ask the HealthDecode admin to reset it.')} className="font-bold text-cobalt">Forgot password?</button>
                </div>
              )}
              {error && <ErrorText>{error}</ErrorText>}
              <button className="action-button button-primary mt-1 w-full justify-center" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Log in'}<ArrowRight className="h-4 w-4" /></button>
            </form>
            <p className="mt-6 text-center text-xs text-slate-500">{register ? 'Already have an account?' : 'New to HealthDecode?'}{' '}<Link to={register ? '/login' : '/register'} className="font-bold text-cobalt">{register ? 'Log in' : 'Create one'}</Link></p>
          </Card>
          <div className="mt-5"><PrivacyNotice /></div>
        </div>
      </div>
    </div>
  )
}

// ================================================================ dashboard
export function DashboardPage() {
  const session = getCachedSession()
  const [profile, setProfile] = useActiveProfile()
  const { data, error, loading, reload } = useLoad(async () => {
    const [list, tests] = await Promise.all([reportsApi.list({ limit: 50, profile }), reportsApi.availableTests(profile)])
    const trendTest = tests.find(t => t.reports > 1) ?? tests[0]
    const trend = trendTest ? await reportsApi.trends(trendTest.test_key, profile) : null
    return { list, trend }
  }, [profile])

  const reports = data?.list.reports ?? []
  const totals = reports.reduce((acc, r) => { const c = reportCounts(r); acc.normal += c.normal; acc.flagged += c.flagged; return acc }, { normal: 0, flagged: 0 })
  const latest = reports[0]
  const glossaryCount = useGlossaryMap().size
  const pad = (n: number) => String(n).padStart(2, '0')

  return <AppShell>
    <PageIntro eyebrow="HealthDecode Workspace" title={`Welcome, ${session?.displayName?.split(' ')[0] ?? 'there'}.`} copy="Upload a new laboratory report or review your saved history." actions={<><div className="w-40"><FamilyProfileSelector value={profile} onChange={setProfile} /></div><ActionButton to="/analyze">Analyze a report <ArrowRight className="h-4 w-4" /></ActionButton></>} />
    {error && <div className="mb-6"><RetryState message={error} onRetry={reload} /></div>}
    <div className="mb-6 rounded-[24px] brand-gradient p-5 text-white shadow-lift sm:p-6"><div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between"><div><span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white">Plain-English layer</span><h3 className="mt-4 text-2xl font-extrabold tracking-[-0.04em]">{latest ? `Latest: ${latest.title}` : 'Your report, decoded one layer at a time.'}</h3><p className="mt-2 max-w-xl text-sm leading-6 text-white/75">{latest ? `Saved ${formatDate(latest.created_at)} · ${reportCounts(latest).total} values · ${reportCounts(latest).flagged} outside the reference range.` : 'Upload a report or type in values to see each result paired with a clear explanation.'}</p></div><ActionButton to={latest ? `/reports/${latest.id}` : '/analyze'} variant="secondary" className="w-fit border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white">{latest ? 'Open latest report' : 'Analyze your first report'} <ArrowRight className="h-4 w-4" /></ActionButton></div></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard icon={FileText} label="Reports saved" value={loading ? '…' : pad(data?.list.total ?? 0)} helper={`For the ${profile} profile`} />
      <MetricCard icon={CircleCheck} label="Within range" value={loading ? '…' : pad(totals.normal)} helper="Values across these reports" tone="teal" />
      <MetricCard icon={CircleAlert} label="Worth a closer read" value={loading ? '…' : pad(totals.flagged)} helper="Outside the supplied range" tone="amber" />
      <MetricCard icon={Languages} label="Glossary" value={glossaryCount ? String(glossaryCount) : '…'} helper="Lab tests explained in plain English" tone="violet" />
    </div>
    <div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Recent reports</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Your latest uploads.</h3></div><Link to="/reports" className="text-xs font-bold text-cobalt">View all</Link></div>
        <div className="mt-6 grid gap-3">
          {loading && <LoadingBlock />}
          {!loading && !reports.length && <EmptyState icon={CloudUpload} title="No reports yet" copy="Analyze a report and it will appear here." action={<ActionButton to="/analyze" variant="soft">Analyze a report</ActionButton>} />}
          {reports.slice(0, 4).map(report => { const c = reportCounts(report); return <Link to={`/reports/${report.id}`} key={report.id} className="group flex items-center justify-between rounded-2xl border border-slate-100 p-3 transition hover:border-cobalt/20 hover:bg-cobalt/[0.03]"><div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-cobalt"><FileText className="h-4 w-4" /></span><div className="min-w-0"><p className="truncate text-sm font-bold text-navy">{report.title}</p><p className="mt-1 text-xs text-slate-400">{formatDate(report.created_at)} · {c.total} values{c.flagged ? ` · ${c.flagged} to review` : ''}</p></div></div><ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-cobalt" /></Link> })}
        </div>
      </Card>
      <Card className="p-5 sm:p-6"><div className="flex items-start justify-between"><div><p className="eyebrow">Quick access</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Keep learning</h3></div><Sparkles className="h-5 w-5 text-cobalt" /></div><div className="mt-6 grid gap-3"><QuickLink to="/glossary" icon={BookOpen} title="Medical glossary" copy="Look up a term in plain English." /><QuickLink to="/connect-the-dots" icon={Network} title="Connect the Dots" copy="See how blood-count markers relate." /><QuickLink to="/ask" icon={MessageCircle} title="Ask HealthDecode" copy="Ask about your own results." /></div></Card>
    </div>
    <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
      <Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Health Trend Tracker</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">{data?.trend ? `${data.trend.name} across your reports.` : 'Numbers across your reports.'}</h3></div><Link to="/trends" className="flex items-center gap-1 text-xs font-bold text-cobalt">Open tracker <ArrowRight className="h-3.5 w-3.5" /></Link></div>
        <div className="mt-6 h-56">{data?.trend && data.trend.points.length ? <TrendChart compact data={pointsToChart(data.trend.points)} name={data.trend.name} unit={data.trend.points[0]?.unit} /> : <EmptyState icon={ArrowUpRight} title="No trend yet" copy="Save two or more reports with the same test to see a trend line." />}</div>
      </Card>
      <Card className="p-5 sm:p-6"><p className="eyebrow">A useful reminder</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Ranges are part of the story.</h3><p className="mt-4 text-sm leading-6 text-slate-500">A value can sit outside a supplied range for many reasons. HealthDecode keeps the comparison visible without turning it into a conclusion.</p>{latest && <Link to={`/reports/${latest.id}`} className="mt-6 inline-flex items-center gap-2 text-xs font-bold text-cobalt">Read your latest explanations <ArrowRight className="h-3.5 w-3.5" /></Link>}</Card>
    </div>
  </AppShell>
}

// ================================================================ analyze (upload / manual / edit)
type RowLevel = 'low' | 'high' | 'normal' | 'unlisted'
function evaluateRow(row: EditableLabValue): { level: RowLevel; label: string; markerPercent: number | null } {
  const value = numericLabValue(row.value)
  const { low, high } = parseRange(row.referenceRange)
  if (value !== null && low !== null && high !== null && high > low) {
    const pct = Math.max(4, Math.min(96, 25 + ((value - low) / (high - low)) * 50))
    if (value < low) return { level: 'low', label: 'Low', markerPercent: pct }
    if (value > high) return { level: 'high', label: 'High', markerPercent: pct }
    return { level: 'normal', label: 'Normal', markerPercent: pct }
  }
  const status = statusLabel(getLabStatus(row.value, row.referenceRange))
  if (status === 'Below Lab Range') return { level: 'low', label: 'Low', markerPercent: null }
  if (status === 'Above Lab Range') return { level: 'high', label: 'High', markerPercent: null }
  if (status === 'Within Lab Range') return { level: 'normal', label: 'Normal', markerPercent: null }
  return { level: 'unlisted', label: 'No range yet', markerPercent: null }
}

function ReviewRangeGauge({ row }: { row: EditableLabValue }) {
  const { level, label, markerPercent } = evaluateRow(row)
  const badge: Record<RowLevel, string> = { low: 'bg-amber-50 text-amber-700 border-amber-200', high: 'bg-rose-50 text-rose-700 border-rose-200', normal: 'bg-emerald-50 text-emerald-700 border-emerald-200', unlisted: 'bg-slate-100 text-slate-600 border-slate-200' }
  const dot: Record<RowLevel, string> = { low: 'bg-amber-500 ring-amber-500/25', high: 'bg-rose-500 ring-rose-500/25', normal: 'bg-emerald-500 ring-emerald-500/25', unlisted: 'bg-slate-400 ring-slate-400/25' }
  return <div className="flex min-w-[165px] flex-col gap-1.5 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2"><div className="flex items-center justify-between gap-2 text-[11px]"><span className={`rounded-full border px-2 py-0.5 font-bold ${badge[level]}`}>{label}</span>{row.referenceRange.trim() ? <span className="truncate font-semibold text-slate-500">{row.referenceRange.trim()}</span> : <span className="text-slate-400">Typical range used</span>}</div>{markerPercent !== null && <div className="relative h-2 w-full rounded-full bg-slate-200"><div className="absolute bottom-0 top-0 rounded-sm border-x border-emerald-500/50 bg-emerald-500/25" style={{ left: '25%', width: '50%' }} /><div className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ${dot[level]}`} style={{ left: `${markerPercent}%` }} title={`Value: ${row.value || '—'} (${label})`} /></div>}</div>
}

const blankRow = (): EditableLabValue => ({ id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: '', value: '', unit: '', referenceRange: '' })

export function AnalyzePage() {
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const editId = params.get('edit')
  const [profile, setProfile] = useActiveProfile()
  const [mode, setMode] = useState<'upload' | 'manual'>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [rows, setRows] = useState<EditableLabValue[]>([])
  const [title, setTitle] = useState('')
  const [sex, setSex] = useState<'' | 'male' | 'female'>('')
  const [source, setSource] = useState<'none' | 'upload' | 'manual' | 'sample' | 'edit'>('none')
  const [extractInfo, setExtractInfo] = useState('')
  const [rowFilter, setRowFilter] = useState<'all' | 'attention'>('all')
  const [busy, setBusy] = useState<'' | 'extracting' | 'saving' | 'loading'>('')
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!editId) return
    setBusy('loading')
    reportsApi.get(editId)
      .then(report => {
        setRows(rowsFromResults(report.results))
        setTitle(report.title)
        setSex(report.sex ?? '')
        if (report.profile) setProfile(report.profile)
        setSource('edit')
        setMode('manual')
      })
      .catch(err => setError(errorMessage(err)))
      .finally(() => setBusy(''))
  }, [editId, setProfile])

  const summary = useMemo(() => {
    let normal = 0, attention = 0, unlisted = 0
    for (const row of rows) {
      const level = evaluateRow(row).level
      if (level === 'low' || level === 'high') attention += 1
      else if (level === 'normal') normal += 1
      else unlisted += 1
    }
    return { total: rows.length, normal, attention, unlisted }
  }, [rows])
  const visibleRows = rowFilter === 'all' ? rows : rows.filter(r => ['low', 'high'].includes(evaluateRow(r).level))

  const handleFile = async (next?: File) => {
    if (!next) return
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(next.type)) return setError('Choose a PDF, JPG, or PNG laboratory report.')
    if (next.size > 10 * 1024 * 1024) return setError('The file is larger than the 10 MB limit.')
    setError('')
    setExtractInfo('')
    setMode('upload')
    setFile(next)
    setRows([])
    setBusy('extracting')
    try {
      const res = await reportsApi.extract(next)
      setRows(res.items.map((item, i) => ({ id: `extracted-${i}`, name: item.name, value: String(item.value ?? ''), unit: item.unit ?? '', referenceRange: rangeText(item.ref_low, item.ref_high) })))
      setTitle(t => t || next.name.replace(/\.[^.]+$/, ''))
      setSource('upload')
      const method = res.extraction_method.includes('ocr') ? 'text recognition (OCR)' : 'the PDF text'
      setExtractInfo(`Found ${res.items.length} values using ${method}. Check each row against your report before saving.`)
    } catch (err) {
      const hint = err instanceof ApiError && ['no_tests_found', 'no_text_found', 'ocr_unavailable', 'ocr_failed'].includes(err.code) ? ' You can switch to “Enter values manually” instead.' : ''
      setError(errorMessage(err) + hint)
    } finally {
      setBusy('')
    }
  }

  const loadSample = () => {
    setError('')
    setFile(null)
    setMode('upload')
    setRows(sampleResults.map((r, i) => ({ id: `sample-${i}`, name: r.name, value: r.value, unit: r.unit, referenceRange: r.range })))
    setTitle('Sample routine panel')
    setSource('sample')
    setExtractInfo('Sample values loaded. Saving creates a report in your account that you can delete later.')
  }

  const startManual = () => {
    setMode('manual')
    setError('')
    if (source === 'none' || (!rows.length && source !== 'edit')) {
      setRows([blankRow(), blankRow(), blankRow()])
      setSource('manual')
      setTitle(t => t || 'Manual entry')
    }
  }

  const save = async () => {
    const { items, error: rowError } = itemsFromRows(rows)
    if (rowError) return setError(rowError)
    setError('')
    setBusy('saving')
    try {
      const payload = { title: title.trim() || undefined, sex: sex || null, profile, items }
      const report = editId
        ? await reportsApi.update(editId, payload)
        : await reportsApi.create({ ...payload, source: source === 'upload' ? 'upload' : 'manual', file_name: source === 'upload' ? file?.name ?? null : null })
      navigate(`/reports/${report.id}`)
    } catch (err) {
      setError(errorMessage(err))
      setBusy('')
    }
  }

  const hasTable = rows.length > 0 || mode === 'manual'
  return <AppShell>
    <PageIntro eyebrow={editId ? 'Edit report' : 'Analyze a report'} title={editId ? 'Correct the values.' : 'Bring the report into focus.'} copy={editId ? 'Fix any value, unit or range. The explanations are recalculated when you save.' : 'Upload a file or enter values manually, then review the table before saving and opening plain-language explanations.'} />
    {!editId && <Card className="mb-6 p-2"><div className="grid grid-cols-2 gap-2"><button onClick={() => setMode('upload')} className={`rounded-xl px-4 py-3 text-sm font-bold transition ${mode === 'upload' ? 'bg-cobalt text-white' : 'text-slate-500 hover:bg-slate-50'}`} aria-pressed={mode === 'upload'}><CloudUpload className="mr-2 inline h-4 w-4" />Upload report</button><button onClick={startManual} className={`rounded-xl px-4 py-3 text-sm font-bold transition ${mode === 'manual' ? 'bg-cobalt text-white' : 'text-slate-500 hover:bg-slate-50'}`} aria-pressed={mode === 'manual'}><ClipboardList className="mr-2 inline h-4 w-4" />Enter values manually</button></div></Card>}
    <div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
      <Card className="min-w-0 p-5 sm:p-8">
        {mode === 'upload' && !editId && <>
          <div onDragOver={e => { e.preventDefault(); setDragActive(true) }} onDragLeave={() => setDragActive(false)} onDrop={e => { e.preventDefault(); setDragActive(false); void handleFile(e.dataTransfer.files[0]) }} className={`rounded-[22px] border-2 border-dashed p-7 text-center transition sm:p-12 ${dragActive ? 'border-cobalt bg-cobalt/[0.05]' : 'border-slate-200 bg-slate-50/70'}`}>
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-cobalt shadow-sm"><CloudUpload className="h-7 w-7" /></span>
            <h3 className="mt-5 text-lg font-extrabold tracking-[-0.03em] text-navy">Drop your report here</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">PDF, JPG, or PNG up to 10 MB. HealthDecode reads the values so you can check them before anything is saved.</p>
            <input ref={inputRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={e => { void handleFile(e.target.files?.[0]); e.target.value = '' }} />
            <div className="mt-6 flex flex-wrap justify-center gap-3"><button onClick={() => inputRef.current?.click()} className="action-button button-primary" disabled={busy === 'extracting'}><UploadCloud className="h-4 w-4" />Browse files</button><button onClick={loadSample} className="action-button button-secondary">Use sample values</button></div>
          </div>
          {file && <div className="mt-5 flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3"><div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt"><Paperclip className="h-4 w-4" /></span><div className="min-w-0"><p className="truncate text-sm font-bold text-navy">{file.name}</p><p className="mt-1 text-xs text-slate-400">{(file.size / 1024 / 1024).toFixed(2)} MB · {busy === 'extracting' ? 'Reading values…' : rows.length ? 'Ready for review' : 'Not read'}</p></div></div><button onClick={() => { setFile(null); setRows([]); setSource('none'); setExtractInfo('') }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-red-500" aria-label="Remove file"><X className="h-4 w-4" /></button></div>}
        </>}
        {mode === 'manual' && !editId && <div className="rounded-2xl bg-cobalt/[0.05] p-4"><p className="text-sm font-bold text-navy">Manual entry</p><p className="mt-1 text-xs leading-5 text-slate-500">Type each test as printed on your report. Leave the range empty if your report doesn’t show one; HealthDecode will use a typical adult range where it knows the test.</p></div>}
        {extractInfo && !error && <p className="mt-4 flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900"><CircleCheck className="mt-0.5 h-4 w-4 shrink-0" />{extractInfo}</p>}
        {error && <ErrorText>{error}</ErrorText>}
        {(busy === 'extracting' || busy === 'loading') && <div className="mt-5 space-y-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>}
        {hasTable && !busy.startsWith('extract') && busy !== 'loading' && <div className="mt-6">
          <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]"><label className="grid gap-2 text-xs font-bold text-slate-600">Report title<input className="input-field" value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Annual health panel" maxLength={120} /></label><label className="grid gap-2 text-xs font-bold text-slate-600">Sex (for typical ranges)<select className="input-field" value={sex} onChange={e => setSex(e.target.value as typeof sex)}><option value="">Not specified</option><option value="female">Female</option><option value="male">Male</option></select></label></div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold"><span className="rounded-lg bg-white px-2.5 py-1 text-navy">Total: {summary.total}</span><span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-700">Within range: {summary.normal}</span><span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-rose-700">Needs attention: {summary.attention}</span>{summary.unlisted > 0 && <span className="rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-slate-600">No range: {summary.unlisted}</span>}</div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold"><button type="button" onClick={() => setRowFilter('all')} className={`rounded-lg px-3 py-1.5 ${rowFilter === 'all' ? 'bg-cobalt text-white' : 'text-slate-500 hover:text-navy'}`}>All ({summary.total})</button><button type="button" onClick={() => setRowFilter('attention')} className={`rounded-lg px-3 py-1.5 ${rowFilter === 'attention' ? 'bg-rose-600 text-white' : 'text-slate-500 hover:text-navy'}`}>Needs attention ({summary.attention})</button></div>
          </div>
          <LabValueReviewTable rows={visibleRows} onChange={(id, field, value) => setRows(rs => rs.map(r => r.id === id ? { ...r, [field]: value } : r))} onRemove={id => setRows(rs => rs.filter(r => r.id !== id))} onAdd={() => setRows(rs => [...rs, blankRow()])} />
          {visibleRows.length > 0 && <div className="mt-4 rounded-2xl border border-slate-100 bg-white p-4"><p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-400">Range gauge preview</p><div className="mt-3 grid gap-2.5 sm:grid-cols-2">{visibleRows.map(row => <div key={row.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2"><div className="min-w-0"><p className="truncate text-xs font-bold text-navy">{row.name || 'Unnamed parameter'}</p><p className="text-[11px] text-slate-500">{row.value || '—'} {row.unit}</p></div><ReviewRangeGauge row={row} /></div>)}</div></div>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">Saving stores the values in your account under the <b>{profile}</b> profile.</p><ActionButton onClick={() => void save()} disabled={busy === 'saving'}>{busy === 'saving' ? 'Saving…' : editId ? 'Save changes' : 'Save & see explanations'} <ArrowRight className="h-4 w-4" /></ActionButton></div>
        </div>}
      </Card>
      <div className="space-y-5">
        <Card className="p-5"><FamilyProfileSelector value={profile} onChange={setProfile} /></Card>
        <Card className="p-5"><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal/10 text-teal"><ShieldCheck className="h-4 w-4" /></span><h3 className="text-sm font-bold text-navy">What gets stored</h3></div><p className="mt-3 text-xs leading-5 text-slate-500">Your file is read on the server to find test values and is not kept. Only the reviewed test names, values, units, reference ranges, the title and the file name are saved to your account. You can delete any report, or your whole account, from Settings.</p></Card>
        <Card className="p-5"><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt"><FileCheck2 className="h-4 w-4" /></span><h3 className="text-sm font-bold text-navy">What happens next?</h3></div><div className="mt-5 grid gap-4">{['Upload a file or type the values', 'Check names, values, units, and ranges', 'Save to open explanations, trends and doctor prompts'].map((item, i) => <div key={item} className="flex gap-3"><span className="data-number text-xs font-bold text-cobalt">0{i + 1}</span><p className="text-xs leading-5 text-slate-500">{item}</p></div>)}</div></Card>
      </div>
    </div>
  </AppShell>
}

// ================================================================ report results
function DataPoint({ label, value }: { label: string; value: string }) { return <div><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">{label}</p><p className="data-number mt-2 text-sm font-bold text-navy">{value}</p></div> }
function Explanation({ label, text }: { label: string; text: ReactNode }) { return <div><p className="text-xs font-bold text-navy">{label}</p><p className="mt-1 text-xs leading-5 text-slate-500">{typeof text === 'string' ? <MedicalText text={text} /> : text}</p></div> }

function ResultRow({ result, language, selected, onToggle }: { result: LabResult; language: LabLanguage; selected: boolean; onToggle: () => void }) {
  const loc = language === 'English' ? undefined : result.localized?.[language]
  const L = LABELS[language]
  const measures = loc?.measures || result.measures
  const simple = loc?.simple || result.simple
  const purpose = loc?.purpose || result.purpose
  return <Expandable title={result.name} subtitle={`${result.value} ${result.unit} · ${statusLabel(result.status)}`}><label className="mb-4 flex items-center gap-2 text-xs font-bold text-slate-600"><input type="checkbox" className="accent-cobalt" checked={selected} onChange={onToggle} />Include in Doctor Visit Brief</label><div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]"><div><div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><DataPoint label="Result" value={result.value} /><DataPoint label="Unit" value={result.unit || '—'} /><DataPoint label="Range" value={result.range} /><div><p className="text-[10px] font-bold uppercase tracking-[.12em] text-slate-400">Status</p><div className="mt-2"><StatusBadge status={result.status} /></div></div></div>{result.range !== 'Not listed' && <RangeBar result={result} />}<DeltaCallout result={result} /><div className="mt-5 rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold text-navy">{L.about}</p><p className="mt-1 text-xs leading-5 text-slate-500">{loc?.interpretation || result.interpretation}</p></div></div><div className="grid gap-3" lang={language === 'Kannada' ? 'kn' : language === 'Hindi' ? 'hi' : 'en'}>{loc?.name && <p className="text-sm font-extrabold text-cobalt">{loc.name}</p>}<Explanation label={L.measures} text={measures} /><Explanation label={L.result} text={simple} />{loc?.notice && <p className="text-[10px] font-semibold text-amber-700">{loc.notice}</p>}{purpose && <Explanation label={L.purpose} text={purpose} />}</div></div></Expandable>
}

export function ReportResultsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const glossary = useGlossaryMap()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All statuses')
  const [toast, setToast] = useState('')
  const [language, setLanguage] = useLanguagePref()
  const [selectedMarkers, setSelectedMarkers] = useState<string[]>([])
  const [selectedQuestions, setSelectedQuestions] = useState<string[]>([])
  const [briefOpen, setBriefOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const { data, error, loading, reload } = useLoad(async () => {
    const report = await reportsApi.get(id)
    // Find the previous report of the same profile to show "what changed".
    const previous = new Map<string, PreviousValue>()
    try {
      const list = await reportsApi.list({ limit: 50, profile: report.profile })
      const index = list.reports.findIndex(r => r.id === report.id)
      const older = index >= 0 ? list.reports[index + 1] : undefined
      if (older) {
        const prev = await reportsApi.get(older.id)
        for (const r of prev.results ?? []) {
          const v = Number(r.value)
          if (r.test_key && Number.isFinite(v)) previous.set(r.test_key, { value: v, date: prev.created_at ?? '' })
        }
      }
    } catch { /* comparison is optional */ }
    return { report, previous }
  }, [id])

  const report = data?.report
  const results = useMemo(() => (report?.results ?? []).map((r, i) => toLabResult(r, i, glossary, r.test_key ? data?.previous.get(r.test_key) : undefined)), [report, glossary, data])
  const filtered = results.filter(r => r.name.toLowerCase().includes(query.toLowerCase()) && (filter === 'All statuses' || statusLabel(r.status) === filter))
  const within = results.filter(r => statusLabel(r.status) === 'Within Lab Range').length
  const flagged = results.filter(r => ['Below Lab Range', 'Above Lab Range'].includes(statusLabel(r.status))).length
  const pad = (n: number) => String(n).padStart(2, '0')

  const doDelete = async () => {
    setDeleting(true)
    setDeleteError('')
    try {
      await reportsApi.remove(id)
      navigate('/reports', { replace: true })
    } catch (err) {
      setDeleteError(errorMessage(err))
      setDeleting(false)
    }
  }

  if (loading) return <AppShell><LoadingBlock /></AppShell>
  if (error || !report) return <AppShell><PageIntro eyebrow="Laboratory report" title="We couldn’t open this report." /><RetryState message={error || 'Report not found.'} onRetry={reload} /><div className="mt-5"><ActionButton to="/reports" variant="secondary">Back to my reports</ActionButton></div></AppShell>

  const imported = report.source === 'imported'
  return <AppShell>
    <PageIntro eyebrow={`Laboratory report · ${formatDate(report.created_at)}`} title={report.title} copy={`${report.file_name ? `From ${report.file_name}. ` : ''}Each comparison uses the range printed on your report, or a typical adult range where the report didn’t print one.`} actions={<><ActionButton to="/analyze" variant="secondary"><Plus className="h-4 w-4" />New report</ActionButton>{!imported && <ActionButton to={`/analyze?edit=${report.id}`} variant="ghost"><Pencil className="h-4 w-4" />Edit values</ActionButton>}<button onClick={() => window.print()} className="action-button button-ghost"><Printer className="h-4 w-4" />Print</button><button onClick={() => setConfirmDelete(true)} className="action-button button-ghost text-red-600"><Trash2 className="h-4 w-4" />Delete</button></>} />
    <div className="mb-4 flex flex-wrap gap-2"><ProfilePill profile={report.profile} />{report.sex && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">Ranges for {report.sex}</span>}<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">{report.source === 'upload' ? 'Uploaded file' : report.source === 'imported' ? 'Imported record' : 'Entered manually'}</span></div>
    <Disclaimer />
    <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_auto]"><LanguageSelector value={language} onChange={setLanguage} /><ActionButton onClick={() => selectedMarkers.length || selectedQuestions.length ? setBriefOpen(true) : setToast('Tick “Include in Doctor Visit Brief” on a result, or pick a question below, first.')} variant="soft">Generate Doctor Visit Brief</ActionButton></div>
    <div className="mt-6 grid gap-4 sm:grid-cols-3"><MetricCard icon={ClipboardList} label="Parameters" value={pad(results.length)} helper="Values in this report" /><MetricCard icon={CircleCheck} label="Within range" value={pad(within)} helper="Comparison only, not a conclusion" tone="teal" /><MetricCard icon={CircleAlert} label="Review" value={pad(flagged)} helper="Open the explanation below" tone="amber" /></div>
    <Card className="mt-6 overflow-hidden"><div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">Parameter explorer</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Tap a row to see the why.</h3></div><div className="flex flex-col gap-2 sm:flex-row"><label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={query} onChange={e => setQuery(e.target.value)} className="input-field pl-9 sm:w-48" placeholder="Search tests" aria-label="Search tests" /></label><SelectField label="" value={filter} onChange={setFilter} options={['All statuses', 'Within Lab Range', 'Below Lab Range', 'Above Lab Range', 'Range Not Listed']} /></div></div><div className="grid gap-3 p-3 sm:p-4">{filtered.length ? filtered.map(r => <ResultRow key={r.id} result={r} language={language} selected={selectedMarkers.includes(r.id)} onToggle={() => setSelectedMarkers(v => v.includes(r.id) ? v.filter(x => x !== r.id) : [...v, r.id])} />) : <EmptyState icon={Search} title="No parameters found" copy="Try a different search or clear the status filter." />}</div></Card>
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_0.8fr]"><Card className="p-5 sm:p-6"><p className="eyebrow">Understanding the display</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">The supplied range stays attached.</h3><p className="mt-4 text-sm leading-6 text-slate-500">Reference ranges can vary between laboratories and patient populations. HealthDecode does not diagnose from one value. Ask about any result on the Ask HealthDecode page.</p><ActionButton to="/ask" variant="soft" className="mt-5">Ask about this report <ArrowRight className="h-4 w-4" /></ActionButton></Card><Card className="p-5 sm:p-6"><p className="eyebrow">Next step</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Connect the related markers.</h3><p className="mt-4 text-sm leading-6 text-slate-500">Haemoglobin, RBC, MCV, and MCH are often discussed as a group. See your own values in the relationship view.</p><ActionButton to="/connect-the-dots" variant="soft" className="mt-5">Open Connect the Dots <ArrowRight className="h-4 w-4" /></ActionButton></Card></div>
    <div className="mt-6"><QuestionsForDoctor markers={results.filter(r => selectedMarkers.includes(r.id)).map(r => r.name)} selected={selectedQuestions} onToggle={q => setSelectedQuestions(v => v.includes(q) ? v.filter(x => x !== q) : [...v, q])} /></div>
    {toast && <Toast message={toast} onClose={() => setToast('')} />}
    {briefOpen && <DoctorBrief results={results.filter(r => selectedMarkers.includes(r.id))} questions={selectedQuestions} onClose={() => setBriefOpen(false)} />}
    {confirmDelete && <ConfirmModal title="Delete this report?" copy={`“${report.title}” and all its values will be permanently removed from your account.`} confirmLabel="Delete report" busy={deleting} error={deleteError} onClose={() => setConfirmDelete(false)} onConfirm={() => void doDelete()} />}
  </AppShell>
}

// ================================================================ reports list
export function ReportsPage() {
  const [activeProfile] = useActiveProfile()
  const [profileFilter, setProfileFilter] = useState<string>(activeProfile)
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [page, setPage] = useState(1)
  const [toDelete, setToDelete] = useState<BackendReport | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const limit = 10
  useEffect(() => { const t = window.setTimeout(() => { setDebounced(search.trim()); setPage(1) }, 300); return () => window.clearTimeout(t) }, [search])
  const profile = profileFilter === 'All profiles' ? null : profileFilter as FamilyProfile
  const { data, error, loading, reload } = useLoad(() => reportsApi.list({ page, limit, search: debounced, profile }), [page, debounced, profileFilter])
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / limit))

  const doDelete = async () => {
    if (!toDelete) return
    setDeleting(true)
    setDeleteError('')
    try {
      await reportsApi.remove(toDelete.id)
      setToDelete(null)
      reload()
    } catch (err) {
      setDeleteError(errorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  return <AppShell>
    <PageIntro eyebrow="My reports" title="Keep the story together." copy="Every report saved to your account, newest first." actions={<ActionButton to="/analyze"><Plus className="h-4 w-4" />Analyze new report</ActionButton>} />
    <div className="grid gap-3 sm:grid-cols-[1fr_200px]"><label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={e => setSearch(e.target.value)} className="input-field pl-9" placeholder="Search by report title" aria-label="Search reports" /></label><SelectField label="" value={profileFilter} onChange={v => { setProfileFilter(v); setPage(1) }} options={['All profiles', ...PROFILES]} /></div>
    {loading && <div className="mt-6"><LoadingBlock /></div>}
    {!loading && error && <div className="mt-6"><RetryState message={error} onRetry={reload} /></div>}
    {!loading && !error && data && data.reports.length > 0 && <div className="mt-6 grid gap-4">{data.reports.map((report, index) => { const c = reportCounts(report); return <Card key={report.id} className="p-5"><div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between"><div className="flex min-w-0 items-center gap-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-cobalt/10 text-cobalt"><FileText className="h-5 w-5" /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-base font-extrabold tracking-[-0.03em] text-navy">{report.title}</h3>{index === 0 && page === 1 && !debounced && <DemoPill>Latest</DemoPill>}<ProfilePill profile={report.profile} /></div><p className="mt-1 text-xs text-slate-500">{formatDate(report.created_at)} · {c.total} values · <span className={c.flagged ? 'font-bold text-amber-700' : ''}>{c.flagged} to review</span>{report.file_name ? ` · ${report.file_name}` : ''}</p></div></div><div className="flex shrink-0 gap-2"><Link to={`/reports/${encodeURIComponent(report.id)}`} className="action-button button-secondary !px-3 !py-2 text-xs">View results <ArrowRight className="h-3.5 w-3.5" /></Link><button onClick={() => { setDeleteError(''); setToDelete(report) }} className="rounded-xl p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Delete ${report.title}`}><Trash2 className="h-4 w-4" /></button></div></div></Card> })}
      {pages > 1 && <div className="flex items-center justify-between"><button className="action-button button-ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Newer</button><span className="text-xs font-semibold text-slate-500">Page {page} of {pages}</span><button className="action-button button-ghost" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Older →</button></div>}
    </div>}
    {!loading && !error && data && data.reports.length === 0 && <div className="mt-6"><EmptyState icon={CloudUpload} title={debounced ? 'No matching reports' : 'No saved reports yet'} copy={debounced ? 'Try a different title or profile.' : 'Upload a PDF, JPG, or PNG report on the Analyze page, or enter values manually.'} action={<ActionButton to="/analyze" variant="soft">Analyze a report</ActionButton>} /></div>}
    {toDelete && <ConfirmModal title="Delete this report?" copy={`“${toDelete.title}” and all its values will be permanently removed.`} confirmLabel="Delete report" busy={deleting} error={deleteError} onClose={() => setToDelete(null)} onConfirm={() => void doDelete()} />}
  </AppShell>
}

// ================================================================ trends
export function TrendsPage() {
  const [profile, setProfile] = useActiveProfile()
  const glossary = useGlossaryMap()
  const tests = useLoad(() => reportsApi.availableTests(profile), [profile])
  const [testKey, setTestKey] = useState('')
  const [windowSize, setWindowSize] = useState('All reports')
  const [compareId, setCompareId] = useState('')
  useEffect(() => { if (tests.data?.length && !tests.data.some(t => t.test_key === testKey)) setTestKey((tests.data.find(t => t.reports > 1) ?? tests.data[0]).test_key) }, [tests.data, testKey])
  const trend = useLoad(() => testKey ? reportsApi.trends(testKey, profile) : Promise.resolve(null), [testKey, profile])

  const all = trend.data?.points ?? []
  const points = windowSize === 'Last 3' ? all.slice(-3) : windowSize === 'Last 6' ? all.slice(-6) : all
  const current = all[all.length - 1]
  const earlier = all.slice(0, -1)
  const previous = earlier.find(p => p.report_id === compareId) ?? earlier[earlier.length - 1]
  useEffect(() => { setCompareId('') }, [testKey, profile])
  const change = current && previous ? Number(current.value) - Number(previous.value) : null
  const info = glossary.get(testKey)
  const typical = info?.typical_range.general
  const low = current?.ref_low ?? typical?.low ?? null
  const high = current?.ref_high ?? typical?.high ?? null
  const unit = current?.unit ?? info?.unit ?? ''
  const testOptions = tests.data ?? []
  const nameFor = (key: string) => testOptions.find(t => t.test_key === key)?.name ?? key

  return <AppShell>
    <PageIntro eyebrow="Health Trend Tracker" title="See the change, keep the context." copy="Compare a test across your saved reports without labelling a number as better or worse health." actions={<div className="w-44"><FamilyProfileSelector value={profile} onChange={setProfile} /></div>} />
    <Disclaimer />
    {tests.loading && <div className="mt-6"><LoadingBlock /></div>}
    {tests.error && <div className="mt-6"><RetryState message={tests.error} onRetry={tests.reload} /></div>}
    {!tests.loading && !tests.error && !testOptions.length && <div className="mt-6"><EmptyState icon={ArrowUpRight} title="No trends yet" copy={`Save a report for the ${profile} profile to start tracking. Trends appear once the same test is in two or more reports.`} action={<ActionButton to="/analyze" variant="soft">Analyze a report</ActionButton>} /></div>}
    {testOptions.length > 0 && <>
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5"><SelectField label="Biomarker" value={nameFor(testKey)} onChange={name => setTestKey(testOptions.find(t => t.name === name)?.test_key ?? testKey)} options={testOptions.map(t => t.name)} /><p className="mt-6 text-3xl font-extrabold tracking-[-0.05em] text-navy">{current ? `${formatNumber(current.value)}` : '—'} <span className="text-sm font-semibold text-slate-400">{unit}</span></p><p className="mt-1 text-xs text-slate-500">Latest · {current ? formatDate(current.date) : '—'}</p></Card>
        <Card className="p-5"><p className="text-xs font-bold text-slate-500">Compared with</p>{earlier.length ? <><p className="mt-4 text-3xl font-extrabold tracking-[-0.05em] text-navy">{formatNumber(previous?.value)} <span className="text-sm font-semibold text-slate-400">{previous?.unit ?? unit}</span></p><div className="mt-2"><SelectField label="" value={previous ? `${formatDate(previous.date)} · ${previous.report_title ?? 'Report'}` : ''} onChange={v => setCompareId(earlier.find(p => `${formatDate(p.date)} · ${p.report_title ?? 'Report'}` === v)?.report_id ?? '')} options={earlier.slice().reverse().map(p => `${formatDate(p.date)} · ${p.report_title ?? 'Report'}`)} /></div></> : <p className="mt-4 text-sm leading-6 text-slate-500">Only one report has this test so far.</p>}</Card>
        <Card className="p-5"><p className="text-xs font-bold text-slate-500">Numerical change</p><p className="mt-4 flex items-center gap-2 text-3xl font-extrabold tracking-[-0.05em] text-navy">{change === null ? '—' : <>{change > 0 ? <ArrowUpRight className="h-6 w-6 text-teal" /> : change < 0 ? <ArrowDownRight className="h-6 w-6 text-amber-600" /> : <Minus className="h-6 w-6 text-slate-400" />}{change > 0 ? '+' : ''}{formatNumber(change)}</>}</p><p className="mt-1 text-xs text-slate-500">A numerical comparison, not a health verdict.</p></Card>
      </div>
      <Card className="mt-6 p-5 sm:p-6"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="eyebrow">Report history</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">{trend.data?.name ?? nameFor(testKey)} across {all.length} report{all.length === 1 ? '' : 's'}.</h3>{(low !== null || high !== null) && <p className="mt-2 text-xs text-slate-500">{current?.ref_low != null || current?.ref_high != null ? 'Range on your latest report' : 'Typical adult range'}: <span className="font-bold text-navy">{rangeText(low, high)} {unit}</span> (shaded). The range is context, not a target.</p>}</div><SelectField label="Show" value={windowSize} onChange={setWindowSize} options={['All reports', 'Last 3', 'Last 6']} /></div><div className="mt-6 h-72">{trend.loading ? <Skeleton className="h-full w-full" /> : trend.error ? <RetryState message={trend.error} onRetry={trend.reload} /> : <TrendChart data={pointsToChart(points)} name={trend.data?.name ?? ''} unit={unit} low={low} high={high} />}</div>
        {all.length > 0 && <div className="mt-5 grid gap-2">{all.slice().reverse().map(p => <Link key={p.report_id} to={`/reports/${p.report_id}`} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs hover:border-cobalt/20"><span className="font-semibold text-navy">{formatDate(p.date)} · {p.report_title ?? 'Report'}</span><span className="flex items-center gap-3"><span className="data-number font-bold text-navy">{formatNumber(p.value)} {p.unit}</span><StatusBadge status={toLabStatus(p.status)} /></span></Link>)}</div>}
      </Card>
      <div className="mt-6 grid gap-6 lg:grid-cols-2"><Card className="p-5"><div className="flex items-center gap-2"><Info className="h-4 w-4 text-teal" /><p className="text-sm font-bold text-navy">Read the change with care</p></div><p className="mt-4 text-xs leading-5 text-slate-500">A trend can be useful to discuss with a clinician. Meaning depends on the person, test conditions, laboratory methods, and the wider report.</p></Card><Card className="p-5"><div className="flex items-center gap-2"><Filter className="h-4 w-4 text-cobalt" /><p className="text-sm font-bold text-navy">Turn it into a question</p></div><p className="mt-4 text-xs leading-5 text-slate-500">Ask HealthDecode how this value has changed and what the test measures.</p><Link to={`/ask?q=${encodeURIComponent(`How has my ${nameFor(testKey)} changed?`)}`} className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-cobalt">Ask about {nameFor(testKey)} <ArrowRight className="h-3.5 w-3.5" /></Link></Card></div>
    </>}
  </AppShell>
}

// ================================================================ connect the dots
const NODE_TEST_KEYS: Record<string, string> = { haemoglobin: 'hemoglobin', rbc: 'rbc', mcv: 'mcv', mch: 'mch' }

export function ConnectDotsPage() {
  const [profile] = useActiveProfile()
  const [selected, setSelected] = useState('haemoglobin')
  const { data: latest } = useLoad(async () => {
    const entries = await Promise.all(Object.entries(NODE_TEST_KEYS).map(async ([nodeId, key]) => {
      try {
        const t = await reportsApi.trends(key, profile)
        return [nodeId, t.points[t.points.length - 1] ?? null] as const
      } catch { return [nodeId, null] as const }
    }))
    return new Map<string, TrendPoint | null>(entries)
  }, [profile])
  const node = relationshipNodes.find(item => item.id === selected) ?? relationshipNodes[0]
  const mine = latest?.get(node.id) ?? null
  return <AppShell><PageIntro eyebrow="Signature feature" title="Connect the Dots." copy="Explore how related blood-count parameters are commonly read together, with your own latest values. This view shows educational associations, not diagnostic conclusions." actions={<ProfilePill profile={profile} />} />
    <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]"><Card className="p-5 sm:p-8"><div className="flex items-center justify-between"><div><p className="eyebrow">Red-cell group</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Four values, one conversation.</h3></div><Network className="h-5 w-5 text-teal" /></div><div className="relative mx-auto mt-8 aspect-[1.2/0.8] max-w-[620px] overflow-hidden rounded-[24px] bg-slate-50/80"><svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="50" y1="27" x2="26" y2="58" className="relationship-line" /><line x1="50" y1="27" x2="50" y2="72" className="relationship-line" /><line x1="50" y1="27" x2="74" y2="58" className="relationship-line" /></svg>{relationshipNodes.map(item => { const p = latest?.get(item.id); const flag = p && isFlagged(p.status); return <button key={item.id} onClick={() => setSelected(item.id)} style={{ left: `${item.x}%`, top: `${item.y}%` }} className={`relationship-node absolute -translate-x-1/2 -translate-y-1/2 ${selected === item.id ? 'z-10 scale-105' : ''}`} aria-label={`${item.label}${p ? `, your value ${formatNumber(p.value)}` : ''}`}><div className={`flex h-16 w-16 flex-col items-center justify-center rounded-2xl border-2 bg-white shadow-soft sm:h-20 sm:w-20 ${selected === item.id ? 'border-cobalt ring-8 ring-cobalt/10' : flag ? 'border-amber-400' : 'border-cobalt/25'}`}><span className={`text-sm font-extrabold ${selected === item.id ? 'text-cobalt' : 'text-navy'}`}>{item.short}</span><span className={`mt-1 text-[9px] font-semibold ${flag ? 'text-amber-700' : 'text-slate-400'}`}>{p ? formatNumber(p.value) : item.label}</span></div></button> })}</div><div className="mt-5 flex flex-wrap justify-center gap-2 text-[10px] font-semibold text-slate-500"><span className="rounded-full bg-white px-3 py-1.5 shadow-sm">Tap a node</span><span className="rounded-full bg-white px-3 py-1.5 shadow-sm">Amber border = outside your report’s range</span></div></Card>
      <Card className="p-5 sm:p-7"><div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt"><Sparkles className="h-4 w-4" /></span><div><p className="eyebrow">Selected parameter</p><h3 className="mt-1 text-xl font-extrabold tracking-[-0.04em] text-navy">{node.label}</h3></div></div>
        <div className="mt-5 rounded-2xl border border-slate-100 p-4">{mine ? <><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">Your latest value</p><p className="mt-1 flex flex-wrap items-center gap-2 text-lg font-extrabold text-navy">{formatNumber(mine.value)} <span className="text-xs font-semibold text-slate-400">{mine.unit}</span><StatusBadge status={toLabStatus(mine.status)} /></p><Link to={`/reports/${mine.report_id}`} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-cobalt">{mine.report_title ?? 'Report'} · {formatDate(mine.date)} <ArrowRight className="h-3.5 w-3.5" /></Link></> : <p className="text-xs leading-5 text-slate-500">{latest ? `${node.label} isn’t in your saved reports for the ${profile} profile yet.` : 'Loading your values…'}</p>}</div>
        <p className="mt-6 text-sm leading-6 text-slate-500"><MedicalText text={node.description} /></p><div className="mt-6 rounded-2xl bg-cobalt/[0.06] p-4"><p className="text-xs font-bold text-navy">Why these can be read together</p><p className="mt-2 text-xs leading-5 text-slate-500"><MedicalText text={node.relationship} /></p></div><div className="mt-6"><p className="text-xs font-bold text-navy">Try another point</p><div className="mt-3 grid grid-cols-2 gap-2">{relationshipNodes.map(item => <button key={item.id} onClick={() => setSelected(item.id)} className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${selected === item.id ? 'border-cobalt bg-cobalt/[0.06] text-cobalt' : 'border-slate-200 text-slate-500 hover:border-cobalt/20'}`}>{item.label}</button>)}</div></div><div className="mt-7"><Disclaimer compact /></div></Card></div></AppShell>
}

// ================================================================ glossary
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function GlossaryPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [profile] = useActiveProfile()
  const { data, error, loading, reload } = useLoad(() => glossaryApi.list(), [])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All categories')
  const [sortAlpha, setSortAlpha] = useState(false)
  const [language, setLanguage] = useLanguagePref()
  const L = LABELS[language]
  const tests = data ?? []
  const termParam = searchParams.get('term')?.toLowerCase() ?? ''
  const selected = tests.find(t => t.test_key === termParam || t.name.toLowerCase() === termParam || t.name.toLowerCase().startsWith(termParam + ' ')) ?? tests[0]
  const categories = ['All categories', ...Array.from(new Set(tests.map(t => t.category)))]
  const entries = useMemo(() => {
    const q = query.toLowerCase()
    const list = tests.filter(t => (t.name.toLowerCase().includes(q) || t.test_key.includes(q) || Object.values(t.translations ?? {}).some(x => x?.name.toLowerCase().includes(q))) && (category === 'All categories' || t.category === category))
    return sortAlpha ? [...list].sort((a, b) => a.name.localeCompare(b.name)) : list
  }, [tests, query, category, sortAlpha])
  const mine = useLoad(() => selected ? reportsApi.trends(selected.test_key, profile).catch(() => null) : Promise.resolve(null), [selected?.test_key, profile])
  const choose = (t: GlossaryTest) => setSearchParams({ term: t.test_key })
  const related = selected ? tests.filter(t => t.category === selected.category && t.test_key !== selected.test_key).slice(0, 6) : []
  const ranges = selected ? Object.entries(selected.typical_range) : []
  const lastPoint = mine.data?.points[mine.data.points.length - 1]
  const gt = glossaryText(selected, language)
  const whoLabel = (who: string) => who === 'general' ? L.adults : who === 'male' ? L.male : who === 'female' ? L.female : who

  return <AppShell><PageIntro eyebrow="Medical glossary" title="Words that feel easier to read." copy="Search a test, filter by category, or browse A–Z. Each entry explains what it measures and what low or high values can mean." actions={<DemoPill>{tests.length || '…'} lab tests</DemoPill>} />
    {error && <RetryState message={error} onRetry={reload} />}
    {loading && <LoadingBlock />}
    {selected && <div className="mb-5"><LanguageSelector value={language} onChange={setLanguage} /></div>}
    {selected && <div className="grid gap-6 xl:grid-cols-[0.75fr_1.25fr]"><Card className="p-4 sm:p-5"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input aria-label="Search the glossary" className="input-field pl-9" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search the glossary" /></div><div className="mt-4 flex flex-wrap gap-2"><button onClick={() => setSortAlpha(!sortAlpha)} className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${sortAlpha ? 'bg-teal text-white' : 'bg-teal/10 text-teal hover:bg-teal/15'}`}>{sortAlpha ? 'A–Z browsing on' : 'Browse A–Z'}</button>{categories.map(item => <button key={item} onClick={() => setCategory(item)} aria-pressed={category === item} className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${category === item ? 'bg-cobalt text-white' : 'bg-slate-50 text-slate-500 hover:bg-cobalt/10 hover:text-cobalt'}`}>{item}</button>)}</div><div className="mt-5 grid max-h-[640px] gap-2 overflow-auto pr-1">{entries.map(t => <button key={t.test_key} onClick={() => choose(t)} className={`flex items-center justify-between rounded-xl px-3 py-3 text-left transition ${selected.test_key === t.test_key ? 'bg-cobalt/[0.07] ring-2 ring-cobalt/20' : 'hover:bg-slate-50'}`} aria-current={selected.test_key === t.test_key ? 'true' : undefined}><span><span className={`block text-sm font-bold ${selected.test_key === t.test_key ? 'text-cobalt' : 'text-navy'}`}>{t.name}</span><span className="mt-1 block text-[10px] font-semibold text-slate-400">{glossaryText(t, language) ? `${glossaryText(t, language)!.name} · ${glossaryText(t, language)!.category}` : t.category}</span></span><ChevronRight className={`h-4 w-4 ${selected.test_key === t.test_key ? 'text-cobalt' : 'text-slate-300'}`} /></button>)}{!entries.length && <EmptyState icon={Search} title="No glossary terms found" copy="Try a shorter search or clear the category filter." />}</div></Card>
      <Card className="p-5 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><DemoPill>{gt?.category ?? selected.category}</DemoPill><h3 className="mt-4 text-3xl font-extrabold tracking-[-0.05em] text-navy">{selected.name}</h3>{gt && <p className="mt-1 text-lg font-bold text-cobalt">{gt.name}</p>}</div><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal/10 text-teal"><BookOpen className="h-5 w-5" /></span></div>
        <div className="mt-8 grid gap-6" lang={language === 'Kannada' ? 'kn' : language === 'Hindi' ? 'hi' : 'en'}><Explanation label={L.measures} text={gt?.what ?? `${capitalize(selected.what_it_measures)}.`} /><Explanation label={L.ifLow} text={gt?.low ?? selected.if_low} /><Explanation label={L.ifHigh} text={gt?.high ?? selected.if_high} />
          <div><p className="text-xs font-bold text-navy">{L.typicalRange}</p><div className="mt-2 flex flex-wrap gap-2">{ranges.map(([who, r]) => <span key={who} className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-600"><b className="capitalize text-navy">{whoLabel(who)}</b> {rangeText(r.low, r.high)} {selected.unit}</span>)}</div><p className="mt-2 text-[11px] text-slate-400">{L.rangeNote}{(gt?.note ?? selected.note) ? ` ${gt?.note ?? selected.note}` : ''}</p></div>
          <div className="rounded-2xl border border-slate-100 p-4"><p className="text-xs font-bold text-navy">{L.inYourReports} ({profile})</p>{mine.loading ? <Skeleton className="mt-2 h-5 w-1/2" /> : lastPoint ? <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">Latest <b className="text-navy">{formatNumber(lastPoint.value)} {lastPoint.unit}</b> on {formatDate(lastPoint.date)} <StatusBadge status={toLabStatus(lastPoint.status)} /> <Link to={`/reports/${lastPoint.report_id}`} className="font-bold text-cobalt">Open report</Link>{(mine.data?.points.length ?? 0) > 1 && <Link to="/trends" className="font-bold text-cobalt">See trend</Link>}</p> : <p className="mt-2 text-xs text-slate-500">{L.notInReports}</p>}</div>
          {related.length > 0 && <div><p className="text-xs font-bold text-navy">{L.relatedTests}</p><div className="mt-3 flex flex-wrap gap-2">{related.map(t => <button key={t.test_key} onClick={() => choose(t)} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-500 hover:border-cobalt/25 hover:text-cobalt">{t.name}</button>)}</div></div>}
        </div><div className="mt-8"><Disclaimer compact /></div></Card></div>}
  </AppShell>
}

// ================================================================ ask
type ChatMessage = { role: 'user' | 'assistant'; text: string; reportId?: string | null; error?: boolean }

export function AskPage() {
  const [params] = useSearchParams()
  const [profile] = useActiveProfile()
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: 'assistant', text: 'Hi, I’m HealthDecode. Ask about a lab test by name, ask me to summarise your latest report, or ask how a value has changed. I answer from the glossary and your saved reports.' }])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const suggestions = useLoad(() => askApi.suggestions(profile), [profile])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [messages])

  const send = async (text = input) => {
    const clean = text.trim()
    if (!clean || sending) return
    setInput('')
    setSending(true)
    setMessages(prev => [...prev, { role: 'user', text: clean }])
    try {
      const res = await askApi.ask(clean, profile)
      setMessages(prev => [...prev, { role: 'assistant', text: res.answer, reportId: res.report_id }])
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', text: errorMessage(err, 'I could not answer that right now.'), error: true }])
    } finally {
      setSending(false)
    }
  }
  const askedFromLink = useRef(false)
  useEffect(() => {
    const q = params.get('q')
    if (q && !askedFromLink.current) { askedFromLink.current = true; void send(q) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <AppShell><PageIntro eyebrow="Ask HealthDecode" title="Turn a question into a next step." copy="Answers come from HealthDecode’s lab-test reference and your own saved reports. It explains; it does not diagnose." actions={<ProfilePill profile={profile} />} />
    <div className="grid gap-6 xl:grid-cols-[1fr_0.7fr]"><Card className="flex min-h-[560px] flex-col overflow-hidden"><div className="flex items-center gap-3 border-b border-slate-100 p-5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt"><Sparkles className="h-4 w-4" /></span><div><p className="text-sm font-bold text-navy">HealthDecode assistant</p><p className="mt-0.5 text-xs text-slate-400">Uses your {profile} reports · educational only</p></div></div>
      <div className="flex-1 space-y-4 overflow-auto bg-slate-50/60 p-5" aria-live="polite">{messages.map((m, i) => <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${m.role === 'user' ? 'rounded-br-md bg-cobalt text-white' : m.error ? 'rounded-bl-md border border-red-200 bg-red-50 text-red-700' : 'rounded-bl-md border border-slate-200 bg-white text-slate-600'}`}><p>{m.text}</p>{m.reportId && <Link to={`/reports/${m.reportId}`} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-cobalt">Open the report <ArrowRight className="h-3 w-3" /></Link>}</div></div>)}{sending && <div className="flex justify-start"><div className="rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-400">Thinking…</div></div>}<div ref={endRef} /></div>
      <form onSubmit={e => { e.preventDefault(); void send() }} className="border-t border-slate-100 bg-white p-4"><div className="flex items-center gap-2"><input value={input} onChange={e => setInput(e.target.value)} className="input-field" placeholder="e.g. What does my haemoglobin result mean?" maxLength={500} aria-label="Your question" /><button disabled={sending || !input.trim()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cobalt text-white hover:bg-blue-700 disabled:opacity-50" aria-label="Send question"><Send className="h-4 w-4" /></button></div></form></Card>
      <div className="space-y-5"><Card className="p-5"><p className="eyebrow">Suggested questions</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Based on your latest report.</h3><div className="mt-5 grid gap-2">{suggestions.loading && <Skeleton className="h-10 w-full" />}{(suggestions.data ?? []).map(q => <button key={q} onClick={() => void send(q)} disabled={sending} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-3 text-left text-xs font-semibold text-slate-600 transition hover:border-cobalt/25 hover:bg-cobalt/[0.04] hover:text-cobalt"><span>{q}</span><ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300" /></button>)}</div></Card><Disclaimer /><Card className="p-5"><div className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-teal" /><p className="text-sm font-bold text-navy">Use the answer as a prompt</p></div><p className="mt-3 text-xs leading-5 text-slate-500">The most useful output may be the follow-up question you bring to a qualified healthcare professional.</p></Card></div></div></AppShell>
}

// ================================================================ settings
type Prefs = { language?: string }
const PREFS_KEY = 'healthdecode-preferences'
function readPrefs(): Prefs { try { return JSON.parse(window.localStorage.getItem(PREFS_KEY) ?? '{}') as Prefs } catch { return {} } }
function writePrefs(p: Prefs) { window.localStorage.setItem(PREFS_KEY, JSON.stringify(p)) }


export function SettingsPage() {
  const navigate = useNavigate()
  const session = getCachedSession()
  const [prefs, setPrefs] = useState<Prefs>(() => ({ language: 'English', ...readPrefs() }))
  const updatePrefs = (p: Prefs) => { const next = { ...prefs, ...p }; setPrefs(next); writePrefs(next) }
  const [profile, setProfile] = useState({ name: session?.displayName ?? '', email: session?.email ?? '' })
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [savingProfile, setSavingProfile] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [savingPw, setSavingPw] = useState(false)
  const [modal, setModal] = useState<'' | 'report' | 'account'>('')
  const [modalBusy, setModalBusy] = useState(false)
  const [modalError, setModalError] = useState('')
  const [reportToDelete, setReportToDelete] = useState('')
  const [deletePassword, setDeletePassword] = useState('')
  const [toast, setToast] = useState('')
  const reports = useLoad(() => modal === 'report' ? reportsApi.list({ limit: 50 }) : Promise.resolve(null), [modal])

  useEffect(() => { authApi.me().then(s => setProfile({ name: s.displayName, email: s.email })).catch(() => {}) }, [])

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    setSavingProfile(true)
    setProfileMsg(null)
    try {
      const changes: { name?: string; email?: string } = {}
      if (profile.name.trim() !== session?.displayName) changes.name = profile.name.trim()
      if (profile.email.trim().toLowerCase() !== session?.email) changes.email = profile.email.trim()
      if (!Object.keys(changes).length) { setProfileMsg({ ok: true, text: 'Nothing to update.' }); return }
      const s = await authApi.updateProfile(changes)
      setProfile({ name: s.displayName, email: s.email })
      setProfileMsg({ ok: true, text: 'Profile saved.' })
    } catch (err) {
      setProfileMsg({ ok: false, text: errorMessage(err) })
    } finally {
      setSavingProfile(false)
    }
  }

  const savePassword = async (e: FormEvent) => {
    e.preventDefault()
    setPwMsg(null)
    if (pw.next !== pw.confirm) return setPwMsg({ ok: false, text: 'The new passwords do not match.' })
    setSavingPw(true)
    try {
      await authApi.changePassword(pw.current, pw.next)
      setPw({ current: '', next: '', confirm: '' })
      setPwMsg({ ok: true, text: 'Password changed.' })
    } catch (err) {
      setPwMsg({ ok: false, text: errorMessage(err) })
    } finally {
      setSavingPw(false)
    }
  }

  const closeModal = () => { setModal(''); setModalError(''); setDeletePassword(''); setReportToDelete('') }
  const confirmModal = async () => {
    setModalBusy(true)
    setModalError('')
    try {
      if (modal === 'report') {
        if (!reportToDelete) throw new Error('Choose a report to delete.')
        await reportsApi.remove(reportToDelete)
        closeModal()
        setToast('Report deleted.')
      } else {
        if (!deletePassword) throw new Error('Enter your password to confirm.')
        await authApi.deleteAccount(deletePassword)
        navigate('/', { replace: true })
      }
    } catch (err) {
      setModalError(errorMessage(err))
    } finally {
      setModalBusy(false)
    }
  }

  const Msg = ({ m }: { m: { ok: boolean; text: string } | null }) => m ? <p className={`mt-3 text-xs font-semibold ${m.ok ? 'text-emerald-700' : 'text-red-600'}`}>{m.text}</p> : null
  return <AppShell><PageIntro eyebrow="Settings & privacy" title="Make the workspace yours." copy="Manage your account, password, preferences and data." />
    <div className="grid gap-6 lg:grid-cols-[1fr_0.7fr]"><div className="space-y-6">
      <Card className="p-5 sm:p-6"><form onSubmit={saveProfile}><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cobalt/10 text-cobalt"><UserRound className="h-5 w-5" /></span><div><h3 className="text-base font-extrabold text-navy">Profile information</h3><p className="mt-1 text-xs text-slate-400">Saved to your account</p></div></div><div className="mt-6 grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-xs font-bold text-slate-600">Full name<input className="input-field" value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} autoComplete="name" /></label><label className="grid gap-2 text-xs font-bold text-slate-600">Email<input type="email" className="input-field" value={profile.email} onChange={e => setProfile(p => ({ ...p, email: e.target.value }))} autoComplete="email" /></label></div><Msg m={profileMsg} /><ActionButton className="mt-5" disabled={savingProfile}>{savingProfile ? 'Saving…' : 'Save profile'}</ActionButton></form></Card>
      <Card className="p-5 sm:p-6"><form onSubmit={savePassword}><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-navy"><LockKeyhole className="h-5 w-5" /></span><div><h3 className="text-base font-extrabold text-navy">Change password</h3><p className="mt-1 text-xs text-slate-400">At least 8 characters, with letters and numbers</p></div></div><div className="mt-6 grid gap-4 sm:grid-cols-3"><label className="grid gap-2 text-xs font-bold text-slate-600">Current<input type="password" className="input-field" value={pw.current} onChange={e => setPw(p => ({ ...p, current: e.target.value }))} autoComplete="current-password" /></label><label className="grid gap-2 text-xs font-bold text-slate-600">New<input type="password" className="input-field" value={pw.next} onChange={e => setPw(p => ({ ...p, next: e.target.value }))} autoComplete="new-password" /></label><label className="grid gap-2 text-xs font-bold text-slate-600">Confirm new<input type="password" className="input-field" value={pw.confirm} onChange={e => setPw(p => ({ ...p, confirm: e.target.value }))} autoComplete="new-password" /></label></div><Msg m={pwMsg} /><ActionButton className="mt-5" variant="secondary" disabled={savingPw || !pw.current || !pw.next}>{savingPw ? 'Changing…' : 'Change password'}</ActionButton></form></Card>
      <Card className="p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal/10 text-teal"><Languages className="h-5 w-5" /></span><div><h3 className="text-base font-extrabold text-navy">Explanation language</h3><p className="mt-1 text-xs text-slate-400">Default for report explanations · saved on this device</p></div></div><div className="mt-6 grid gap-2 sm:grid-cols-3">{([['English', 'English'], ['Kannada', 'ಕನ್ನಡ'], ['Hindi', 'हिन्दी']] as const).map(([value, label]) => <button key={value} onClick={() => updatePrefs({ language: value })} className={`rounded-xl border px-4 py-3 text-sm font-bold transition ${prefs.language === value ? 'border-cobalt bg-cobalt/[0.06] text-cobalt' : 'border-slate-200 text-slate-500 hover:border-cobalt/25'}`}>{label}</button>)}</div><p className="mt-4 text-xs leading-5 text-slate-500">Report explanations and the glossary use this language. Test names, numbers, units and ranges stay as printed on your report.</p></Card>
    </div><div className="space-y-6">
      <Card className="p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-navy"><ShieldCheck className="h-5 w-5" /></span><div><h3 className="text-base font-extrabold text-navy">Your data</h3><p className="mt-1 text-xs text-slate-400">Permanent actions</p></div></div><p className="mt-5 text-sm leading-6 text-slate-500">Delete a single report, or your account together with every report saved to it.</p><button onClick={() => setModal('report')} className="mt-5 w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-xs font-bold text-slate-600 hover:border-red-200 hover:text-red-600">Delete a report <span className="float-right text-slate-300">→</span></button><button onClick={() => setModal('account')} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-xs font-bold text-slate-600 hover:border-red-200 hover:text-red-600">Delete account <span className="float-right text-slate-300">→</span></button></Card>
      <Disclaimer />
      <Card className="p-5 sm:p-6"><h3 className="text-base font-extrabold text-navy">Session</h3><p className="mt-2 text-xs leading-5 text-slate-500">Signing out ends this session on the server and returns to the login screen.</p><button onClick={async () => { await authApi.signOut(); navigate('/login') }} className="action-button button-secondary mt-5 w-full justify-center">Sign out</button></Card>
    </div></div>
    {modal === 'report' && <ConfirmModal title="Delete a report" copy="Choose the report to remove. This cannot be undone." confirmLabel="Delete report" busy={modalBusy} error={modalError} onClose={closeModal} onConfirm={() => void confirmModal()}>{reports.loading ? <Skeleton className="mt-4 h-10 w-full" /> : (reports.data?.reports.length ?? 0) === 0 ? <p className="mt-4 text-xs text-slate-500">You have no saved reports.</p> : <select className="input-field mt-4" value={reportToDelete} onChange={e => setReportToDelete(e.target.value)} aria-label="Report to delete"><option value="">Choose a report…</option>{reports.data!.reports.map(r => <option key={r.id} value={r.id}>{r.title} · {formatDate(r.created_at)} · {r.profile}</option>)}</select>}</ConfirmModal>}
    {modal === 'account' && <ConfirmModal title="Delete your account?" copy="Your account and every saved report will be permanently deleted. Enter your password to confirm." confirmLabel="Delete account" busy={modalBusy} error={modalError} onClose={closeModal} onConfirm={() => void confirmModal()}><input type="password" className="input-field mt-4" placeholder="Your password" value={deletePassword} onChange={e => setDeletePassword(e.target.value)} autoComplete="current-password" aria-label="Password" /></ConfirmModal>}
    {toast && <Toast message={toast} onClose={() => setToast('')} />}
  </AppShell>
}
