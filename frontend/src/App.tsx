import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Link, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  CloudUpload,
  Download,
  FileCheck2,
  FileText,
  Filter,
  HeartPulse,
  HelpCircle,
  Info,
  Languages,
  LineChart as LineChartIcon,
  LockKeyhole,
  Mail,
  MessageCircle,
  Microscope,
  Network,
  Paperclip,
  Plus,
  Search,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UploadCloud,
  UserRound,
  UsersRound,
  X,
  Eye,
  EyeOff,
} from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AppShell, ActionButton, Card, DemoPill, Disclaimer, EmptyState, Expandable, LabValueReviewTable, MedicalText, MetricCard, PageIntro, AmbientBackground, PrivacyNotice, PrivacyScrubPreview, FamilyProfileSelector, LanguageSelector, RangeBar, DeltaCallout, DoctorBrief, PublicLayout, QuestionsForDoctor, RetryState, SectionHeading, SelectField, Skeleton, SplitFeature, StatusBadge, ThemeProvider, Toast, statusLabel } from './components/ui'
import { demoAnswers, faqs, getDemoUser, getLabStatus, glossaryEntries, labResults, numericLabValue, relationshipNodes, trendData, type DemoUser, type EditableLabValue, type LabResult, type FamilyProfile, type LabLanguage } from './data/sampleData'
import { healthDecodeAuthApi, healthDecodeApi, ApiError, demoApi, demoAuth, withRetry, type AsyncState, type ReportSummary } from './lib/api'

type ExtractedLabItem = {
  name?: string | null
  value?: string | number | null
  unit?: string | null
  ref_low?: string | number | null
  ref_high?: string | number | null
}

type ReviewRowEvaluation = {
  level: 'low' | 'high' | 'normal' | 'unlisted'
  label: string
  markerPercent: number | null
}

function parseReferenceBounds(rangeText: string): { low: number | null; high: number | null } {
  const clean = rangeText.trim()
  if (!clean || clean.toLowerCase() === 'not listed') {
    return { low: null, high: null }
  }

  const rangeMatch = clean.match(/(-?\d+(?:\.\d+)?)\s*(?:–|-|to)\s*(-?\d+(?:\.\d+)?)/i)
  if (rangeMatch) {
    const low = Number(rangeMatch[1])
    const high = Number(rangeMatch[2])
    if (!Number.isNaN(low) && !Number.isNaN(high)) {
      return { low, high }
    }
  }

  const minMatch = clean.match(/(?:>=|>|min(?:imum)?\s*)\s*(-?\d+(?:\.\d+)?)/i)
  if (minMatch) {
    const low = Number(minMatch[1])
    if (!Number.isNaN(low)) return { low, high: null }
  }

  const maxMatch = clean.match(/(?:<=|<|max(?:imum)?\s*)\s*(-?\d+(?:\.\d+)?)/i)
  if (maxMatch) {
    const high = Number(maxMatch[1])
    if (!Number.isNaN(high)) return { low: null, high }
  }

  return { low: null, high: null }
}

function evaluateReviewRow(row: EditableLabValue): ReviewRowEvaluation {
  const numVal = numericLabValue(row.value)
  const { low, high } = parseReferenceBounds(row.referenceRange)

  if (numVal !== null && low !== null && high !== null && high > low) {
    const span = high - low
    const ratio = (numVal - low) / span
    const clampedPct = Math.max(4, Math.min(96, 25 + ratio * 50))
    if (numVal < low) return { level: 'low', label: 'Low', markerPercent: clampedPct }
    if (numVal > high) return { level: 'high', label: 'High', markerPercent: clampedPct }
    return { level: 'normal', label: 'Normal', markerPercent: clampedPct }
  }

  const status = getLabStatus(row.value, row.referenceRange)
  if (status === 'Below Lab Range') return { level: 'low', label: 'Low', markerPercent: null }
  if (status === 'Above Lab Range') return { level: 'high', label: 'High', markerPercent: null }
  if (status === 'Within Lab Range') return { level: 'normal', label: 'Normal', markerPercent: null }
  return { level: 'unlisted', label: 'Range Not Listed', markerPercent: null }
}

function ReviewRangeGauge({ row }: { row: EditableLabValue }) {
  const { level, label, markerPercent } = evaluateReviewRow(row)

  const badgeClass: Record<ReviewRowEvaluation['level'], string> = {
    low: 'bg-amber-50 text-amber-700 border-amber-200',
    high: 'bg-rose-50 text-rose-700 border-rose-200',
    normal: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    unlisted: 'bg-slate-100 text-slate-600 border-slate-200',
  }

  const dotClass: Record<ReviewRowEvaluation['level'], string> = {
    low: 'bg-amber-500 ring-amber-500/25',
    high: 'bg-rose-500 ring-rose-500/25',
    normal: 'bg-emerald-500 ring-emerald-500/25',
    unlisted: 'bg-slate-400 ring-slate-400/25',
  }

  return (
    <div className="flex min-w-[165px] flex-col gap-1.5 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className={`rounded-full border px-2 py-0.5 font-bold ${badgeClass[level]}`}>
          {label}
        </span>
        {row.referenceRange.trim() ? (
          <span className="truncate font-semibold text-slate-500">{row.referenceRange.trim()}</span>
        ) : (
          <span className="text-slate-400">No range</span>
        )}
      </div>

      {markerPercent !== null && (
        <div className="relative h-2 w-full rounded-full bg-slate-200">
          <div
            className="absolute top-0 bottom-0 rounded-sm bg-emerald-500/25 border-x border-emerald-500/50"
            style={{ left: '25%', width: '50%' }}
          />
          <div
            className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ${dotClass[level]}`}
            style={{ left: `${markerPercent}%` }}
            title={`Value: ${row.value || '—'} (${label})`}
          />
        </div>
      )}
    </div>
  )
}

function formatRefLowHigh(
  refLow?: string | number | null,
  refHigh?: string | number | null
): string {
  const hasLow =
    refLow !== undefined && refLow !== null && String(refLow).trim() !== ''
  const hasHigh =
    refHigh !== undefined && refHigh !== null && String(refHigh).trim() !== ''

  if (hasLow && hasHigh) {
    return `${String(refLow).trim()}–${String(refHigh).trim()}`
  }
  if (hasLow) {
    return `>= ${String(refLow).trim()}`
  }
  if (hasHigh) {
    return `<= ${String(refHigh).trim()}`
  }
  return ''
}

function mapExtractedItemsToReviewRows(
  items: ExtractedLabItem[]
): EditableLabValue[] {
  return items.map((item, idx) => ({
    id: `extracted-${Date.now()}-${idx}`,
    name: item.name != null ? String(item.name) : '',
    value: item.value != null ? String(item.value) : '',
    unit: item.unit != null ? String(item.unit) : '',
    referenceRange: formatRefLowHigh(item.ref_low, item.ref_high),
  }))
}

function editableToResult(row: EditableLabValue): LabResult {
  const range = row.referenceRange.trim() || 'Not listed'
  const numeric = numericLabValue(row.value) ?? 0
  const status = getLabStatus(row.value, range)
  return { id: row.id, name: row.name || 'Unnamed parameter', value: row.value, numericValue: numeric, unit: row.unit, range, status, testType: 'Reviewed value', measures: `${row.name || 'This parameter'} is a laboratory value from the report.`, simple: `The displayed value is ${row.value || 'not entered'} ${row.unit}. Compare it with the reference range supplied by the laboratory.`, purpose: 'This value can be discussed as part of the wider report and your health history.', interpretation: status === 'Range Not Listed' ? 'No reference range was listed for this row, so HealthDecode keeps the comparison open for a clinician to review.' : `This value is marked ${statusLabel(status).toLowerCase()} using the range supplied by the report.` }
}

function activeDemoUser(): DemoUser {
  return getDemoUser(demoAuth.getSession()?.userId)
}

function resultToEditable(row: LabResult): EditableLabValue {
  return { id: row.id, name: row.name, value: row.value, unit: row.unit, referenceRange: row.range }
}

function loadReviewedResults(fallback: LabResult[] = labResults): LabResult[] {
  try {
    const saved = window.sessionStorage.getItem('healthdecode-review-rows')
    if (!saved) return fallback
    const rows = JSON.parse(saved) as EditableLabValue[]
    return rows.map(editableToResult)
  } catch {
    return fallback
  }
}

function HeroPreview() {
  return <div className="relative mx-auto max-w-[560px] lg:ml-auto">
    <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-teal/10 blur-3xl" />
    <div className="hero-grid relative rounded-[28px] border border-slate-200/80 bg-white p-4 shadow-lift sm:p-5">
      <div className="flex items-center justify-between border-b border-slate-100 pb-4"><div className="flex items-center gap-2"><div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cobalt/10 text-cobalt"><FileText className="h-4 w-4" /></div><div><p className="text-xs font-bold text-navy">Annual health panel</p><p className="text-[10px] text-slate-400">Uploaded 21 Jun 2024</p></div></div><DemoPill>Sample report</DemoPill></div>
      <div className="grid grid-cols-3 gap-2.5 py-5"><div className="rounded-2xl bg-slate-50 p-3"><p className="text-[10px] font-semibold text-slate-400">Parameters</p><p className="mt-1 text-xl font-extrabold text-navy">04</p></div><div className="rounded-2xl bg-emerald-50 p-3"><p className="text-[10px] font-semibold text-emerald-600">Within range</p><p className="mt-1 text-xl font-extrabold text-emerald-700">03</p></div><div className="rounded-2xl bg-amber-50 p-3"><p className="text-[10px] font-semibold text-amber-600">Review</p><p className="mt-1 text-xl font-extrabold text-amber-700">01</p></div></div>
      <div className="rounded-2xl border border-slate-100 bg-white p-3 shadow-sm"><div className="flex items-center justify-between"><p className="text-xs font-bold text-navy">Results at a glance</p><span className="text-[10px] font-semibold text-cobalt">Plain English</span></div><div className="mt-3 grid gap-2.5">{labResults.slice(0, 3).map(result => <div key={result.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${result.status === 'Within range' ? 'bg-emerald-500' : 'bg-amber-500'}`} /><span className="text-xs font-semibold text-slate-600">{result.name}</span></div><div className="flex items-center gap-2"><span className="data-number text-xs font-bold text-navy">{result.value}</span><span className="text-[10px] text-slate-400">{result.unit}</span></div></div>)}</div></div>
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-cobalt/[0.06] p-3"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-cobalt shadow-sm"><Sparkles className="h-4 w-4" /></span><div><p className="text-[11px] font-bold text-navy">Plain-language layer</p><p className="mt-0.5 text-[10px] leading-4 text-slate-500">See what each result measures and how it compares.</p></div></div>
    </div>
    <div className="absolute -bottom-7 -left-7 hidden items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-soft sm:flex"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal/10 text-teal"><ShieldCheck className="h-4 w-4" /></span><div><p className="text-xs font-bold text-navy">Education first</p><p className="text-[10px] text-slate-400">No diagnosis. Just context.</p></div></div>
  </div>
}

function LandingPage() {
  const [openFaq, setOpenFaq] = useState(0)
  return <PublicLayout><main>
    <section className="mesh-bg relative z-10 overflow-hidden bg-transparent"><div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-16 sm:px-8 sm:pt-24 lg:grid-cols-[0.88fr_1.12fr] lg:px-10 lg:pb-28"><div><DemoPill>Healthcare clarity, in one place</DemoPill><h1 className="mt-6 max-w-xl text-5xl font-extrabold leading-[1.03] tracking-[-0.065em] text-navy sm:text-6xl">Understand your health reports. <span className="hero-accent text-cobalt">Not just the numbers.</span></h1><p className="mt-6 max-w-lg text-base leading-7 text-slate-500 sm:text-lg">HealthDecode turns complicated laboratory language into a calm, plain-English layer you can read before your next conversation with a clinician.</p><div className="mt-8 flex flex-wrap gap-3"><ActionButton to="/analyze">Analyze my report <ArrowRight className="h-4 w-4" /></ActionButton><ActionButton to="/features" variant="secondary">Explore features</ActionButton></div><div className="mt-9 flex flex-wrap items-center gap-5 text-xs font-semibold text-slate-500"><span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-teal" />Educational by design</span><span className="flex items-center gap-2"><LockKeyhole className="h-4 w-4 text-cobalt" />Prototype privacy</span></div></div><HeroPreview /></div></section>
    <section className="border-y border-slate-100 bg-white"><div className="mx-auto grid max-w-7xl gap-0 px-5 sm:grid-cols-3 sm:px-8 lg:px-10"><div className="border-b border-slate-100 px-0 py-6 sm:border-b-0 sm:border-r sm:px-8 sm:first:pl-0"><p className="text-2xl font-extrabold tracking-[-0.05em] text-navy">04</p><p className="mt-1 text-xs text-slate-500">illustrative lab parameters</p></div><div className="border-b border-slate-100 px-0 py-6 sm:border-b-0 sm:border-r sm:px-8"><p className="text-2xl font-extrabold tracking-[-0.05em] text-navy">03</p><p className="mt-1 text-xs text-slate-500">ways to add context</p></div><div className="px-0 py-6 sm:px-8 sm:pr-0"><p className="text-2xl font-extrabold tracking-[-0.05em] text-navy">∞</p><p className="mt-1 text-xs text-slate-500">better questions for your care team</p></div></div></section>
    <section className="relative z-10 bg-transparent px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto max-w-7xl"><SectionHeading eyebrow="One report, more context" title="Read the result and the reason behind it." copy="HealthDecode keeps the number, its supplied reference range, and a plain-language explanation in the same view."/><div className="mt-12 grid gap-5 md:grid-cols-3"><FeatureCard icon={Microscope} title="Plain-language results" copy="Expand a parameter to see what it measures, why it is tested, and how the displayed value compares with the supplied range." tone="blue"/><FeatureCard icon={Network} title="Connect the Dots" copy="Explore how related blood-count markers are commonly read together, without turning associations into diagnoses." tone="teal"/><FeatureCard icon={TrendingUp} title="See changes over time" copy="Compare sample reports with a neutral view of numerical change, so the trend has room for clinical context." tone="violet"/></div></div></section>
    <section className="relative z-10 bg-transparent px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto max-w-7xl"><SplitFeature icon={UploadCloud} eyebrow="How it works" title="Start with the result you have." copy="The experience is designed to feel more like a guided read than a spreadsheet. Use the sample report if you are only exploring." tone="blue"><div className="grid gap-4 sm:grid-cols-3"><StepCard number="01" title="Upload" copy="Choose a PDF, JPG, or PNG, or open the sample report."/><StepCard number="02" title="Understand" copy="Read a quick summary and open each result for context."/><StepCard number="03" title="Explore" copy="Trace relationships, compare dates, or ask a question."/></div></SplitFeature></div></section>
    <section className="relative z-10 bg-transparent px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1fr_0.9fr]"><div><p className="eyebrow">Built for the next conversation</p><h2 className="mt-3 max-w-xl text-3xl font-extrabold tracking-[-0.05em] text-navy sm:text-4xl">A clearer first read can lead to better questions.</h2><div className="mt-8 grid gap-5 sm:grid-cols-2"><Benefit title="Get oriented" copy="See which terms appear in your report and what they refer to."/><Benefit title="Stay grounded" copy="Keep the laboratory's supplied range visible beside the result."/><Benefit title="Learn connections" copy="Explore related parameters in one visual, guided view."/><Benefit title="Bring questions" copy="Generate a short list of topics to discuss with a clinician."/></div></div><div className="relative overflow-hidden rounded-[28px] bg-navy p-7 text-white shadow-lift sm:p-9"><div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-cobalt/30 blur-2xl"/><div className="relative"><div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10"><ShieldCheck className="h-6 w-6 text-teal" /></div><h3 className="mt-7 text-2xl font-extrabold tracking-[-0.04em]">Privacy is part of the interface.</h3><p className="mt-4 text-sm leading-6 text-blue-100/70">This frontend uses sample data and clearly labels demonstration features. It does not claim to securely store medical records or replace a care professional.</p><div className="mt-7 flex items-center gap-2 text-xs font-bold text-teal"><Check className="h-4 w-4" />Use the sample before you add anything personal</div></div></div></div></section>
    <section className="relative z-10 bg-transparent px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto max-w-3xl"><SectionHeading eyebrow="Questions, answered" title="A calmer way to get started." align="center"/ ><div className="mt-10 grid gap-3">{faqs.map((faq, index) => <div key={faq.q} className="rounded-2xl border border-slate-200 bg-white"><button onClick={() => setOpenFaq(openFaq === index ? -1 : index)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-navy"><span>{faq.q}</span><ChevronRight className={`h-4 w-4 shrink-0 text-slate-400 transition ${openFaq === index ? 'rotate-90 text-cobalt' : ''}`} /></button>{openFaq === index && <p className="border-t border-slate-100 px-5 pb-5 pt-4 text-sm leading-6 text-slate-500">{faq.a}</p>}</div>)}</div></div></section>
    <section className="px-5 py-16 sm:px-8 lg:px-10"><div className="mx-auto max-w-7xl overflow-hidden rounded-[28px] brand-gradient px-6 py-12 text-center text-white shadow-lift sm:px-12"><p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/70">Your next step can be simple</p><h2 className="mx-auto mt-4 max-w-xl text-3xl font-extrabold tracking-[-0.05em] sm:text-4xl">See the plain-English layer.</h2><p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-white/75">Open the demonstration workspace and explore a sample report in a few clicks.</p><div className="mt-7"><ActionButton to="/analyze" variant="secondary" className="border-0 text-navy">Open the sample report <ArrowRight className="h-4 w-4" /></ActionButton></div></div></section>
  </main></PublicLayout>
}

function FeatureCard({ icon: Icon, title, copy, tone }: { icon: typeof Activity; title: string; copy: string; tone: 'blue' | 'teal' | 'violet' }) {
  return <Card className="p-6"><span className={`feature-icon ${tone === 'blue' ? 'bg-cobalt/10 text-cobalt' : tone === 'teal' ? 'bg-teal/10 text-teal' : 'bg-violet-100 text-violet-600'}`}><Icon className="h-5 w-5" /></span><h3 className="mt-6 text-lg font-extrabold tracking-[-0.03em] text-navy">{title}</h3><p className="mt-3 text-sm leading-6 text-slate-500">{copy}</p><Link to="/features" className="mt-5 inline-flex items-center gap-1 text-xs font-bold text-cobalt">Explore feature <ArrowRight className="h-3.5 w-3.5" /></Link></Card>
}

function StepCard({ number, title, copy }: { number: string; title: string; copy: string }) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="data-number text-xs font-bold text-cobalt">{number}</p><h3 className="mt-6 text-sm font-extrabold text-navy">{title}</h3><p className="mt-2 text-xs leading-5 text-slate-500">{copy}</p></div>
}

function Benefit({ title, copy }: { title: string; copy: string }) {
  return <div className="flex gap-3"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal/10 text-teal"><Check className="h-3 w-3" /></span><div><h3 className="text-sm font-bold text-navy">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{copy}</p></div></div>
}

function PublicInfoPage({ kind }: { kind: 'features' | 'how' | 'about' }) {
  const content = {
    features: { eyebrow: 'Product tour', title: 'A guided workspace for understanding the report you already have.', copy: 'HealthDecode brings explanation, comparison, and question-building into one quiet place.', icon: Sparkles },
    how: { eyebrow: 'How it works', title: 'One calm flow from upload to better questions.', copy: 'The interface moves from orientation to context, with each step clearly labeled as educational.', icon: ClipboardList },
    about: { eyebrow: 'About HealthDecode', title: 'Health literacy can start with a clearer first read.', copy: 'HealthDecode is a frontend concept for helping people meet medical language with less friction and more context.', icon: HeartPulse },
  }[kind]
  return <PublicLayout><main><section className="mesh-bg relative z-10 bg-transparent px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto max-w-7xl"><div className="max-w-2xl"><p className="eyebrow">{content.eyebrow}</p><h1 className="mt-4 text-4xl font-extrabold leading-[1.05] tracking-[-0.06em] text-navy sm:text-6xl">{content.title}</h1><p className="mt-5 max-w-xl text-base leading-7 text-slate-500">{content.copy}</p><div className="mt-8 flex gap-3"><ActionButton to="/analyze">Explore the prototype <ArrowRight className="h-4 w-4" /></ActionButton><ActionButton to="/login" variant="secondary">Log in</ActionButton></div></div></div></section><section className="relative z-10 bg-transparent px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto max-w-7xl"><SectionHeading eyebrow={kind === 'about' ? 'The point of view' : 'Inside the experience'} title={kind === 'features' ? 'The signal stays visible.' : kind === 'how' ? 'Each step leaves the user oriented.' : 'Useful context has a human shape.'} copy="Every surface keeps the report, its supplied range, and the limits of the prototype visible."/><div className="mt-12 grid gap-5 md:grid-cols-3"><FeatureCard icon={content.icon} title="Explain the term" copy="See what a parameter measures and why a clinician may include it." tone="blue"/><FeatureCard icon={Network} title="Show relationships" copy="Learn which markers are commonly read together and why they may be grouped." tone="teal"/><FeatureCard icon={ShieldCheck} title="Respect the boundary" copy="Keep educational information separate from diagnoses or treatment recommendations." tone="violet"/></div></div></section><section className="relative z-10 bg-transparent px-5 py-20 sm:px-8 lg:px-10 lg:py-28"><div className="mx-auto max-w-4xl"><Disclaimer/><div className="mt-8 rounded-[28px] border border-slate-200 bg-white p-7 shadow-soft sm:p-10"><h2 className="text-2xl font-extrabold tracking-[-0.04em] text-navy">A note on what this prototype is showing</h2><p className="mt-4 text-sm leading-7 text-slate-500">This product concept uses local sample data. It does not extract a real PDF, connect to an AI model, or store your medical records. The interface is shaped for a future Flask and MongoDB backend, where each integration would be reviewed for privacy, access control, and the quality of its explanations.</p><div className="mt-7 flex flex-wrap gap-3"><ActionButton to="/dashboard" variant="soft">Open dashboard <ArrowRight className="h-4 w-4" /></ActionButton><ActionButton to="/settings" variant="ghost">Privacy & settings</ActionButton></div></div></div></section></main></PublicLayout>
}

function AuthPage({ register = false }: { register?: boolean }) {
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const update = (key: keyof typeof form, value: string) => setForm(prev => ({ ...prev, [key]: value }))
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (!form.email || !form.password || (register && (!form.name || form.password !== form.confirm))) {
      setError(register && form.password !== form.confirm ? 'Passwords need to match.' : 'Complete the required fields to continue.')
      return
    }
    try {
      window.sessionStorage.removeItem('healthdecode-review-rows')
      if (register) {
        await healthDecodeAuthApi.register({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          confirm_password: form.confirm,
        })
      } else {
        await healthDecodeAuthApi.signIn({
          email: form.email.trim(),
          password: form.password,
        })
      }
      navigate('/dashboard')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to connect to the server.')
    }
  }
  return (
    <div className="min-h-screen bg-mist">
      <div className="mx-auto grid min-h-screen max-w-7xl items-center gap-12 px-5 py-10 sm:px-8 lg:grid-cols-[1fr_0.8fr] lg:px-10">
        <div className="hidden lg:block">
          <BrandPanel register={register} />
        </div>
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <Link to="/">
              <span className="sr-only">Back to home</span>
              <span className="text-sm font-bold text-slate-500 hover:text-navy">← Back to home</span>
            </Link>
            <DemoPill>Secure access</DemoPill>
          </div>
          <Card className="p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cobalt/10 text-cobalt">
                <LockKeyhole className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-[-0.04em] text-navy">
                  {register ? 'Create your account' : 'Welcome back'}
                </h1>
                <p className="mt-0.5 text-xs text-slate-500">
                  {register ? 'Sign up to decode and manage your lab reports.' : 'Sign in to access your HealthDecode workspace.'}
                </p>
              </div>
            </div>
            <form onSubmit={submit} className="mt-6 grid gap-4">
              {register && (
                <label className="grid gap-2 text-xs font-bold text-slate-600">
                  Full name
                  <input className="input-field" placeholder="Ananya Rao" value={form.name} onChange={e => update('name', e.target.value)} />
                </label>
              )}
              <label className="grid gap-2 text-xs font-bold text-slate-600">
                Email
                <input type="email" className="input-field" placeholder="you@example.com" value={form.email} onChange={e => update('email', e.target.value)} />
              </label>
              <label className="grid gap-2 text-xs font-bold text-slate-600">
                Password
                <span className="relative">
                  <input type={showPassword ? 'text' : 'password'} className="input-field pr-10" placeholder="••••••••" value={form.password} onChange={e => update('password', e.target.value)} />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </span>
              </label>
              {register && (
                <label className="grid gap-2 text-xs font-bold text-slate-600">
                  Confirm password
                  <input type={showPassword ? 'text' : 'password'} className="input-field" placeholder="••••••••" value={form.confirm} onChange={e => update('confirm', e.target.value)} />
                </label>
              )}
              {!register && (
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 text-slate-500">
                    <input type="checkbox" className="accent-cobalt" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} />
                    Remember me
                  </label>
                  <button type="button" onClick={() => setError('Password reset is not connected yet.')} className="font-bold text-cobalt">
                    Forgot password?
                  </button>
                </div>
              )}
              {error && (
                <p className="flex items-center gap-2 text-xs font-semibold text-red-600">
                  <CircleAlert className="h-4 w-4" />
                  {error}
                </p>
              )}
              <button className="action-button button-primary mt-1 w-full justify-center">
                {register ? 'Create account' : 'Log in'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
            <p className="mt-6 text-center text-xs text-slate-500">
              {register ? 'Already have an account?' : 'New to HealthDecode?'}{' '}
              <Link to={register ? '/login' : '/register'} className="font-bold text-cobalt">
                {register ? 'Log in' : 'Create one'}
              </Link>
            </p>
          </Card>
          <div className="mt-5">
            <PrivacyNotice />
          </div>
        </div>
      </div>
    </div>
  )
}

function BrandPanel({ register }: { register: boolean }) {
  return <div className="relative overflow-hidden rounded-[32px] bg-navy p-10 text-white shadow-lift"><div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-cobalt/30 blur-3xl"/><div className="relative"><div className="flex items-center gap-2"><span className="brand-mark"><span/><span/><i/></span><span className="text-[17px] font-extrabold tracking-[-0.04em] text-white">Health<span className="font-medium text-teal">Decode</span></span></div><p className="eyebrow mt-24 !text-teal">{register ? 'Your learning space' : 'Good to see you'}</p><h2 className="mt-3 max-w-md text-4xl font-extrabold leading-tight tracking-[-0.06em]">A clearer first read is closer than you think.</h2><p className="mt-5 max-w-sm text-sm leading-6 text-blue-100/70">Explore your laboratory results, learn the medical vocabulary, and prepare clear questions for your clinician.</p><div className="mt-12 grid gap-3"><div className="flex items-center gap-3 rounded-2xl bg-white/10 p-3"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal/15 text-teal"><FileCheck2 className="h-4 w-4"/></span><span className="text-xs font-semibold text-white/80">Your saved reports stay organized</span></div><div className="flex items-center gap-3 rounded-2xl bg-white/10 p-3"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-cobalt"><BookOpen className="h-4 w-4"/></span><span className="text-xs font-semibold text-white/80">Explanations stay in plain English</span></div></div></div></div>
}

function DashboardPage() {
  const user = activeDemoUser()
  const session = demoAuth.getSession()
  const greetingName = session?.displayName || user.name
  return <AppShell><PageIntro eyebrow="HealthDecode Workspace" title={`Welcome, ${greetingName}.`} copy="Your workspace is ready. Upload a new laboratory report or review your saved history." actions={<ActionButton to="/analyze">Analyze a report <ArrowRight className="h-4 w-4" /></ActionButton>} /><div className="mb-6 rounded-[24px] brand-gradient p-5 text-white shadow-lift sm:p-6"><div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between"><div><DemoPill>Plain-English layer</DemoPill><h3 className="mt-4 text-2xl font-extrabold tracking-[-0.04em]">Your report, decoded one layer at a time.</h3><p className="mt-2 max-w-xl text-sm leading-6 text-white/75">Open a report to see how the interface pairs each laboratory value with a clear explanation.</p></div><ActionButton to="/reports" variant="secondary" className="w-fit border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white">View my reports <ArrowRight className="h-4 w-4" /></ActionButton></div></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><MetricCard icon={FileText} label="Reports analyzed" value="03" helper="Reports in your workspace"/><MetricCard icon={CircleCheck} label="Within supplied range" value="11" helper="Across your report history" tone="teal"/><MetricCard icon={CircleAlert} label="Worth a closer read" value="02" helper="Open the explanation before interpreting" tone="amber"/><MetricCard icon={Languages} label="Language ready" value="03" helper="English · Kannada · Hindi" tone="violet"/></div><div className="mt-6 grid gap-6 xl:grid-cols-[1.1fr_0.9fr]"><Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Recent reports</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">A small history, easy to scan.</h3></div><Link to="/reports" className="text-xs font-bold text-cobalt">View all</Link></div><div className="mt-6 grid gap-3">{user.reportHistory.map((report, index) => <Link to={index === 0 ? '/reports/demo-results' : '/trends'} key={report.id} className="group flex items-center justify-between rounded-2xl border border-slate-100 p-3 transition hover:border-cobalt/20 hover:bg-cobalt/[0.03]"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-cobalt"><FileText className="h-4 w-4" /></span><div><p className="text-sm font-bold text-navy">{report.label}</p><p className="mt-1 text-xs text-slate-400">{report.meta}</p></div></div><ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-cobalt" /></Link>)}</div></Card><Card className="p-5 sm:p-6"><div className="flex items-start justify-between"><div><p className="eyebrow">Quick access</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Keep learning</h3></div><Sparkles className="h-5 w-5 text-cobalt" /></div><div className="mt-6 grid gap-3"><QuickLink to="/glossary" icon={BookOpen} title="Medical glossary" copy="Look up a term in plain English."/><QuickLink to="/connect-the-dots" icon={Network} title="Connect the Dots" copy="See how blood-count markers relate."/><QuickLink to="/ask" icon={MessageCircle} title="Ask HealthDecode" copy="Explore questions about your report."/></div></Card></div><div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_0.65fr]"><Card className="p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="eyebrow">Health Trend Tracker</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Numbers across your reports.</h3></div><Link to="/trends" className="flex items-center gap-1 text-xs font-bold text-cobalt">Open tracker <ArrowRight className="h-3.5 w-3.5"/></Link></div><div className="mt-6 h-56"><TrendChart test="haemoglobin" compact data={user.trendData} /></div></Card><Card className="p-5 sm:p-6"><p className="eyebrow">A useful reminder</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Ranges are part of the story.</h3><p className="mt-4 text-sm leading-6 text-slate-500">A value can sit outside a supplied range for many reasons. HealthDecode keeps the comparison visible without turning it into a conclusion.</p><Link to="/reports/demo-results" className="mt-6 inline-flex items-center gap-2 text-xs font-bold text-cobalt">Read the explanation <ArrowRight className="h-3.5 w-3.5" /></Link></Card></div></AppShell>
}

function QuickLink({ to, icon: Icon, title, copy }: { to: string; icon: typeof Activity; title: string; copy: string }) {
  return <Link to={to} className="flex items-center gap-3 rounded-2xl border border-slate-100 p-3 transition hover:border-cobalt/20 hover:bg-cobalt/[0.03]"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt"><Icon className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-navy">{title}</p><p className="mt-1 truncate text-xs text-slate-400">{copy}</p></div><ArrowRight className="h-4 w-4 text-slate-300" /></Link>
}

function AnalyzePage() {
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const [mode, setMode] = useState<'upload' | 'manual'>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [reviewRows, setReviewRows] = useState<EditableLabValue[]>(() => activeDemoUser().labResults.map(resultToEditable))
  const [rowFilter, setRowFilter] = useState<'all' | 'attention'>('all')
  const [sampleLoaded, setSampleLoaded] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [error, setError] = useState('')
  const [simulateError, setSimulateError] = useState(false)
  const [privacyScrub, setPrivacyScrub] = useState(false)
  const [familyProfile, setFamilyProfile] = useState<FamilyProfile>('Self')
  const [request, setRequest] = useState<AsyncState<ReportSummary>>({ status: 'idle', data: null, error: null })
  const [uploadedReport, setUploadedReport] = useState<ReportSummary | null>(null)

  const reviewSummary = useMemo(() => {
    let normal = 0
    let attention = 0
    let unlisted = 0
    for (const row of reviewRows) {
      const evalResult = evaluateReviewRow(row)
      if (evalResult.level === 'low' || evalResult.level === 'high') attention += 1
      else if (evalResult.level === 'normal') normal += 1
      else unlisted += 1
    }
    return { total: reviewRows.length, normal, attention, unlisted }
  }, [reviewRows])

  const filteredReviewRows = useMemo(() => {
    if (rowFilter === 'all') return reviewRows
    return reviewRows.filter(row => {
      const level = evaluateReviewRow(row).level
      return level === 'low' || level === 'high'
    })
  }, [reviewRows, rowFilter])

  const handleFile = async (nextFile?: File) => {
    if (!nextFile) return
    const allowed = ['application/pdf', 'image/jpeg', 'image/png']
    if (!allowed.includes(nextFile.type)) {
      setError('Choose a readable PDF, JPG, or PNG laboratory report. Other documents are not supported.')
      return
    }
    if (nextFile.size > 10 * 1024 * 1024) {
      setError('Keep the file under 10 MB for this prototype.')
      return
    }
    setError('')
    setUploadedReport(null)
    setSampleLoaded(false)
    setMode('upload')
    setFile(nextFile)
    setProcessing(true)
    setRequest({ status: 'loading', data: null, error: null })
    try {
      const summary = await healthDecodeApi.uploadReport(nextFile)
      setUploadedReport(summary)
      setRequest({ status: 'success', data: summary, error: null })

      try {
        const formData = new FormData()
        formData.append('file', nextFile)
        const extractBase = String(
          import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:5000'
        )
          .trim()
          .replace(/\/+$/, '')
          .replace(/\/api$/, '')
        const token = window.localStorage.getItem('healthdecode_access_token')
        const extractRes = await fetch(`${extractBase}/api/reports/extract`, {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          body: formData,
        })
        if (extractRes.ok) {
          const extracted = (await extractRes.json()) as {
            items?: ExtractedLabItem[]
          }
          if (Array.isArray(extracted.items) && extracted.items.length > 0) {
            setReviewRows(mapExtractedItemsToReviewRows(extracted.items))
          }
        }
      } catch {
        // Keep existing reviewRows if extract call is unavailable
      }
    } catch (uploadError) {
      const message =
        uploadError instanceof ApiError
          ? uploadError.message
          : uploadError instanceof Error
            ? uploadError.message
            : 'Report upload failed.'
      setError(message)
      setRequest({ status: 'error', data: null, error: message })
    } finally {
      setProcessing(false)
    }
  }

  const loadSample = async () => {
    setError('')
    setUploadedReport(null)
    setRequest({ status: 'loading', data: null, error: null })
    setProcessing(true)
    try {
      const data = await withRetry(() => demoApi.loadReport(simulateError), 1)
      setRequest({ status: 'success', data, error: null })
      setSampleLoaded(true)
      setFile(null)
      setProcessing(false)
      setSimulateError(false)
    } catch (requestError) {
      setRequest({
        status: 'error',
        data: null,
        error: requestError instanceof Error ? requestError.message : 'The sample report could not be loaded.',
      })
      setProcessing(false)
    }
  }

  const addRow = () => setReviewRows(rows => [...rows, { id: `manual-${Date.now()}`, name: '', value: '', unit: '', referenceRange: '' }])
  const updateRow = (id: string, field: keyof EditableLabValue, value: string) => setReviewRows(rows => rows.map(row => row.id === id ? { ...row, [field]: value } : row))
  const removeRow = (id: string) => setReviewRows(rows => rows.filter(row => row.id !== id))
  const openReviewedResults = () => {
    const hasValue = reviewRows.some(row => row.name.trim() && row.value.trim())
    if (!hasValue) {
      setError('Add at least one parameter name and value before reviewing.')
      return
    }
    window.sessionStorage.setItem('healthdecode-review-rows', JSON.stringify(reviewRows))
    navigate(uploadedReport ? `/reports/${encodeURIComponent(uploadedReport.id)}` : '/reports/demo-results')
  }

  return <AppShell><PageIntro eyebrow="Analyze a report" title="Bring the report into focus." copy="Upload a file or enter values manually, then review the extracted table before opening plain-language explanations." actions={<DemoPill>Report upload</DemoPill>} /><Card className="mb-6 p-2"><div className="grid grid-cols-2 gap-2"><button onClick={() => setMode('upload')} className={`rounded-xl px-4 py-3 text-sm font-bold transition ${mode === 'upload' ? 'bg-cobalt text-white' : 'text-slate-500 hover:bg-slate-50'}`} aria-pressed={mode === 'upload'}><CloudUpload className="mr-2 inline h-4 w-4" />Upload report</button><button onClick={() => setMode('manual')} className={`rounded-xl px-4 py-3 text-sm font-bold transition ${mode === 'manual' ? 'bg-cobalt text-white' : 'text-slate-500 hover:bg-slate-50'}`} aria-pressed={mode === 'manual'}><ClipboardList className="mr-2 inline h-4 w-4" />Enter values manually</button></div></Card><div className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]"><Card className="p-5 sm:p-8">{mode === 'upload' && <><div onDragOver={e => { e.preventDefault(); setDragActive(true) }} onDragLeave={() => setDragActive(false)} onDrop={e => { e.preventDefault(); setDragActive(false); void handleFile(e.dataTransfer.files[0]) }} className={`rounded-[22px] border-2 border-dashed p-7 text-center transition sm:p-12 ${dragActive ? 'border-cobalt bg-cobalt/[0.05]' : 'border-slate-200 bg-slate-50/70'}`}><span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-cobalt shadow-sm"><CloudUpload className="h-7 w-7" /></span><h3 className="mt-5 text-lg font-extrabold tracking-[-0.03em] text-navy">Drop your report here</h3><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">PDF, JPG, or PNG up to 10 MB. Files are sent to your configured Flask backend when available.</p><input ref={inputRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={e => void handleFile(e.target.files?.[0])} /><div className="mt-6 flex flex-wrap justify-center gap-3"><button onClick={() => inputRef.current?.click()} className="action-button button-primary"><UploadCloud className="h-4 w-4" />Browse files</button><button onClick={() => void loadSample()} className="action-button button-secondary">Use sample report</button></div><p className="mt-5 flex items-center justify-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400"><LockKeyhole className="h-3 w-3" />Connected upload handler</p></div>{file && <div className="mt-5 flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-3"><div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt"><Paperclip className="h-4 w-4" /></span><div className="min-w-0"><p className="truncate text-sm font-bold text-navy">{file.name}</p><p className="mt-1 text-xs text-slate-400">{(file.size / 1024 / 1024).toFixed(2)} MB · {processing ? 'Uploading to backend…' : 'Ready for review'}</p></div></div><button onClick={() => { setFile(null); setUploadedReport(null) }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50 hover:text-red-500" aria-label="Remove file"><X className="h-4 w-4" /></button></div>}{error && <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-red-600"><CircleAlert className="h-4 w-4 shrink-0" /><span>{error}</span></p>}{uploadedReport && !error && <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900"><p className="font-bold">Uploaded to Flask backend</p><p className="mt-0.5">{file?.name ?? 'Report'} · ID: <span className="font-mono">{uploadedReport.id}</span></p></div>}</>}{mode === 'manual' && <div className="rounded-2xl bg-cobalt/[0.05] p-4"><p className="text-sm font-bold text-navy">Manual entry mode</p><p className="mt-1 text-xs leading-5 text-slate-500">Use the fields below when you want to review values without uploading a file.</p></div>}{processing && <div className="mt-5 space-y-3"><Skeleton className="h-4 w-2/3"/><Skeleton className="h-12 w-full"/><Skeleton className="h-12 w-full"/></div>}{request.status === 'error' && <div className="mt-5"><RetryState message={request.error} onRetry={() => { setSimulateError(false); void loadSample() }} /></div>}{(mode === 'manual' || file || sampleLoaded) && !processing && request.status !== 'error' && <div className="mt-6">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="rounded-lg bg-white px-2.5 py-1 text-navy shadow-2xs">Total: {reviewSummary.total}</span>
        <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700 border border-emerald-200">Within Range: {reviewSummary.normal}</span>
        <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700 border border-rose-200">Needs Attention: {reviewSummary.attention}</span>
        {reviewSummary.unlisted > 0 && (
          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600 border border-slate-200">Unlisted: {reviewSummary.unlisted}</span>
        )}
      </div>
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
        <button type="button" onClick={() => setRowFilter('all')} className={`rounded-lg px-3 py-1.5 transition ${rowFilter === 'all' ? 'bg-cobalt text-white' : 'text-slate-500 hover:text-navy'}`}>
          All ({reviewSummary.total})
        </button>
        <button type="button" onClick={() => setRowFilter('attention')} className={`rounded-lg px-3 py-1.5 transition ${rowFilter === 'attention' ? 'bg-rose-600 text-white' : 'text-slate-500 hover:text-navy'}`}>
          Needs Attention ({reviewSummary.attention})
        </button>
      </div>
    </div>
    <LabValueReviewTable rows={filteredReviewRows} onChange={updateRow} onRemove={removeRow} onAdd={addRow}/>
    {filteredReviewRows.length > 0 && (
      <div className="mt-4 rounded-2xl border border-slate-100 bg-white p-4">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-400">Range gauge preview</p>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {filteredReviewRows.map(row => (
            <div key={row.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-navy">{row.name || 'Unnamed parameter'}</p>
                <p className="text-[11px] text-slate-500">{row.value || '—'} {row.unit}</p>
              </div>
              <ReviewRangeGauge row={row} />
            </div>
          ))}
        </div>
      </div>
    )}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">Review the extracted parameters before opening explanations.</p><ActionButton onClick={openReviewedResults}>Review explanations <ArrowRight className="h-4 w-4"/></ActionButton></div>
  </div>}</Card><div className="space-y-5"><FamilyProfileSelector value={familyProfile} onChange={setFamilyProfile}/><PrivacyScrubPreview enabled={privacyScrub} onChange={setPrivacyScrub}/><PrivacyNotice/><Card className="p-5"><div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal/10 text-teal"><FileCheck2 className="h-4 w-4" /></span><h3 className="text-sm font-bold text-navy">What happens next?</h3></div><div className="mt-5 grid gap-4">{['Choose upload or manual entry', 'Review names, values, units, and ranges', 'Open explanations and doctor prompts'].map((item, index) => <div key={item} className="flex gap-3"><span className="data-number text-xs font-bold text-cobalt">0{index + 1}</span><p className="text-xs leading-5 text-slate-500">{item}</p></div>)}</div></Card><Card className="p-5"><p className="eyebrow">Testing states</p><p className="mt-3 text-xs leading-5 text-slate-500">The retryable error state is wired through the local demo API seam for frontend testing.</p><button onClick={() => { setSimulateError(true); void loadSample() }} className="mt-4 text-xs font-bold text-cobalt hover:text-navy">Simulate a retryable error</button></Card></div></div></AppShell>
}

function ReportResultsPage() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All statuses')
  const [toast, setToast] = useState('')
  const [language, setLanguage] = useState<LabLanguage>('English')
  const [selectedMarkers, setSelectedMarkers] = useState<string[]>([])
  const [selectedQuestions, setSelectedQuestions] = useState<string[]>([])
  const [briefOpen, setBriefOpen] = useState(false)
  const [results] = useState<LabResult[]>(() => loadReviewedResults(activeDemoUser().labResults))
  const filtered = results.filter(result => result.name.toLowerCase().includes(query.toLowerCase()) && (filter === 'All statuses' || statusLabel(result.status) === filter))
  const within = results.filter(result => statusLabel(result.status) === 'Within Lab Range').length
  const toggleMarker=(id:string)=>setSelectedMarkers(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id])
  const toggleQuestion=(q:string)=>setSelectedQuestions(v=>v.includes(q)?v.filter(x=>x!==q):[...v,q])
  return <AppShell><PageIntro eyebrow="Laboratory report" title="Your results, in plain English." copy="Every comparison below uses the reference range supplied by this report." actions={<><ActionButton to="/analyze" variant="secondary"><Plus className="h-4 w-4" />New report</ActionButton><button onClick={() => setToast('Export is not connected in this prototype.')} className="action-button button-ghost"><Download className="h-4 w-4" />Export view</button></>} /><Disclaimer/><div className="mt-5 grid gap-4 lg:grid-cols-[1fr_auto]"><LanguageSelector value={language} onChange={setLanguage}/><ActionButton onClick={()=>setBriefOpen(true)} variant="soft">Generate Doctor Visit Brief</ActionButton></div><div className="mt-6 grid gap-4 sm:grid-cols-3"><MetricCard icon={ClipboardList} label="Parameters" value={String(results.length).padStart(2, '0')} helper="Values shown in this report"/><MetricCard icon={CircleCheck} label="Within supplied range" value={`0${within}`} helper="Comparison only, not a conclusion" tone="teal"/><MetricCard icon={CircleAlert} label="Review" value={`0${results.length - within}`} helper="Open the explanation below" tone="amber"/></div><Card className="mt-6 overflow-hidden"><div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-end sm:justify-between"><div><p className="eyebrow">Parameter explorer</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Tap a row to see the why.</h3></div><div className="flex flex-col gap-2 sm:flex-row"><label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={query} onChange={e => setQuery(e.target.value)} className="input-field pl-9 sm:w-48" placeholder="Search tests" /></label><SelectField label="" value={filter} onChange={setFilter} options={['All statuses', 'Within Lab Range', 'Below Lab Range', 'Above Lab Range', 'Range Not Listed']} /></div></div><div className="hidden grid-cols-[1.4fr_0.7fr_0.8fr_1fr_0.8fr] gap-4 bg-slate-50/80 px-5 py-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-400 md:grid"><span>Test</span><span>Result</span><span>Unit</span><span>Reference range</span><span>Status</span></div><div className="grid gap-3 p-3 sm:p-4">{filtered.length ? filtered.map(result => <ResultRow key={result.id} result={result} language={language} selected={selectedMarkers.includes(result.id)} onToggle={()=>toggleMarker(result.id)} />) : <EmptyState icon={Search} title="No parameters found" copy="Try a different search or clear the status filter."/>}</div></Card><div className="mt-6 grid gap-6 lg:grid-cols-[1fr_0.8fr]"><Card className="p-5 sm:p-6"><p className="eyebrow">Understanding the display</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">The supplied range stays attached.</h3><p className="mt-4 text-sm leading-6 text-slate-500">Reference ranges can vary between laboratories and patient populations. HealthDecode shows the range from the report you are viewing. It does not create a new range or diagnose from one value.</p></Card><Card className="p-5 sm:p-6"><p className="eyebrow">Next step</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Connect the related markers.</h3><p className="mt-4 text-sm leading-6 text-slate-500">Haemoglobin, RBC, MCV, and MCH are often discussed as a group. Explore the educational relationship view.</p><ActionButton to="/connect-the-dots" variant="soft" className="mt-5">Open Connect the Dots <ArrowRight className="h-4 w-4" /></ActionButton></Card></div><div className="mt-6"><QuestionsForDoctor markers={results.filter(result => selectedMarkers.includes(result.id)).map(result => result.name)} selected={selectedQuestions} onToggle={toggleQuestion} /></div>{toast && <Toast message={toast} onClose={() => setToast('')} />}{briefOpen && <DoctorBrief results={results.filter(r=>selectedMarkers.includes(r.id))} questions={selectedQuestions} onClose={()=>setBriefOpen(false)} />}</AppShell>
}

function ResultRow({ result, language, selected, onToggle }: { result: LabResult; language: LabLanguage; selected: boolean; onToggle:()=>void }) { const copy=language==='English'?result.simple:result.explanationTranslations?.[language]??result.simple; return <Expandable title={result.name} subtitle={`${result.bodySystem??result.testType} · Click to read the explanation`}><label className="mb-4 flex items-center gap-2 text-xs font-bold text-slate-600"><input type="checkbox" className="accent-cobalt" checked={selected} onChange={onToggle}/>Include in Doctor Visit Brief</label><div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]"><div><div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><DataPoint label="Result" value={result.value}/><DataPoint label="Unit" value={result.unit}/><DataPoint label="Range" value={result.range}/><div><p className="text-[10px] font-bold uppercase tracking-[.12em] text-slate-400">Status</p><div className="mt-2"><StatusBadge status={result.status}/></div></div></div><RangeBar result={result}/><DeltaCallout result={result}/><div className="mt-5 rounded-2xl bg-slate-50 p-4"><p className="text-xs font-bold text-navy">What this displayed result means</p><p className="mt-1 text-xs leading-5 text-slate-500">{result.interpretation}</p></div></div><div className="grid gap-3"><Explanation label="What it measures" text={result.measures}/><Explanation label="In your selected language" text={copy}/><Explanation label="Why it is tested" text={result.purpose}/></div></div></Expandable> }

function DataPoint({ label, value }: { label: string; value: string }) { return <div><p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">{label}</p><p className="data-number mt-2 text-sm font-bold text-navy">{value}</p></div> }
function Explanation({ label, text }: { label: string; text: ReactNode }) { return <div><p className="text-xs font-bold text-navy">{label}</p><p className="mt-1 text-xs leading-5 text-slate-500">{typeof text === 'string' ? <MedicalText text={text} /> : text}</p></div> }

function ReportsPage() {
  const user = activeDemoUser()
  const [familyProfile, setFamilyProfile] = useState<FamilyProfile>('Self')
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [isDemoFallback, setIsDemoFallback] = useState(false)

  const loadReports = async () => {
    setLoading(true)
    setError('')
    const hasToken = Boolean(window.localStorage.getItem('healthdecode_access_token'))
    if (!hasToken) {
      setReports(
        user.reportHistory.map((item, idx) => ({
          id: idx === 0 ? 'demo-results' : item.id,
          name: item.label,
          date: item.meta,
          parameters: 4,
        }))
      )
      setIsDemoFallback(true)
      setLoading(false)
      return
    }

    try {
      const res = await healthDecodeApi.listReports({ page: 1, limit: 20 })
      setReports(res.reports)
      setIsDemoFallback(false)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load saved reports from the server.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadReports()
  }, [])

  return (
    <AppShell>
      <PageIntro
        eyebrow="My reports"
        title="Keep the story together."
        copy="View saved laboratory reports from your account or upload a new report to analyze."
        actions={
          <ActionButton to="/analyze">
            <Plus className="h-4 w-4" />
            Analyze new report
          </ActionButton>
        }
      />
      <PrivacyNotice />
      <div className="mt-5 max-w-xs">
        <FamilyProfileSelector value={familyProfile} onChange={setFamilyProfile} />
      </div>

      {loading && (
        <div className="mt-6 space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}

      {!loading && error && (
        <div className="mt-6">
          <RetryState message={error} onRetry={() => void loadReports()} />
        </div>
      )}

      {!loading && !error && reports.length > 0 && (
        <div className="mt-6 grid gap-4">
          {reports.map((report, index) => {
            const targetPath =
              isDemoFallback && index === 0
                ? '/reports/demo-results'
                : `/reports/${encodeURIComponent(report.id)}`
            return (
              <Card key={report.id} className="p-5">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cobalt/10 text-cobalt">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold tracking-[-0.03em] text-navy">
                          {report.name}
                        </h3>
                        {index === 0 && <DemoPill>{isDemoFallback ? 'Demo' : 'Latest'}</DemoPill>}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {report.date} · {report.parameters} parameters
                      </p>
                    </div>
                  </div>
                  <Link
                    to={targetPath}
                    className="action-button button-secondary !px-3 !py-2 text-xs"
                  >
                    View results <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {!loading && !error && reports.length === 0 && (
        <div className="mt-6">
          <EmptyState
            icon={CloudUpload}
            title="No saved reports yet"
            copy="Upload a PDF, JPG, or PNG report on the Analyze page to store and view it here."
          />
        </div>
      )}
    </AppShell>
  )
}

function TrendChart({ test, compact = false, data = activeDemoUser().trendData }: { test: string; compact?: boolean; data?: typeof trendData }) {
  const key = test as keyof typeof trendData[number]
  const labels: Record<string, string> = { haemoglobin: 'Haemoglobin', glucose: 'Glucose', platelets: 'Platelets', cholesterol: 'Cholesterol' }
  const label = labels[test] ?? test
  return <div role="img" aria-label={`${label} trend across sample report dates`} className="h-full w-full"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: compact ? 8 : 18, left: compact ? -22 : -12, bottom: 0 }}><CartesianGrid stroke="#e2e8f0" strokeDasharray="4 4" vertical={false}/><XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false}/><YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={compact ? 34 : 45}/><Tooltip contentStyle={{ borderRadius: 14, border: '1px solid #e2e8f0', boxShadow: '0 10px 30px rgba(15,23,42,.08)', fontSize: 12 }} formatter={value => [String(value ?? ''), label]}/><Line type="monotone" dataKey={key} stroke="#2563eb" strokeWidth={3} dot={{ r: compact ? 3 : 4, fill: '#2563eb', stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 6 }} /></LineChart></ResponsiveContainer></div>
}

function TrendsPage() {
  const user = activeDemoUser()
  const configs = { haemoglobin: { label: 'Haemoglobin', unit: 'g/dL', range: '12–16', values: user.trendData.map(item => item.haemoglobin) }, glucose: { label: 'Glucose', unit: 'mg/dL', range: '70–100', values: user.trendData.map(item => item.glucose) }, platelets: { label: 'Platelets', unit: '/µL', range: '150,000–450,000', values: user.trendData.map(item => item.platelets) }, cholesterol: { label: 'Cholesterol', unit: 'mg/dL', range: '120–200', values: user.trendData.map(item => item.cholesterol) } } as const
  const [test, setTest] = useState<keyof typeof configs>('haemoglobin')
  const [currentDate, setCurrentDate] = useState('21 Jun 2024')
  const [compareDate, setCompareDate] = useState('08 Mar 2024')
  const [dateWindow, setDateWindow] = useState('All dates')
  const dateLabels = ['12 Jan 2024', '08 Mar 2024', '21 Jun 2024']
  const indexFor = (date: string) => Math.max(0, dateLabels.indexOf(date))
  const config = configs[test]
  const current = config.values[indexFor(currentDate)]
  const previous = config.values[indexFor(compareDate)]
  const change = current - previous
  const displayChange = test === 'platelets' ? change.toLocaleString() : change.toFixed(1)
  const visibleTrendData = dateWindow === 'All dates' ? trendData : dateWindow === 'Recent two' ? trendData.slice(1) : trendData.slice(0, 2)
  const selectTest = (value: string) => { const next = (Object.keys(configs) as Array<keyof typeof configs>).find(key => configs[key].label === value); if (next) setTest(next) }
  return <AppShell><PageIntro eyebrow="Health Trend Tracker" title="See the change, keep the context." copy="Compare sample report values across dates without labeling a number as better or worse health." actions={<DemoPill>Sample history</DemoPill>} /><Disclaimer/><div className="mt-6 grid gap-4 lg:grid-cols-3"><Card className="p-5"><SelectField label="Biomarker" value={config.label} onChange={selectTest} options={Object.values(configs).map(item => item.label)}/><p className="mt-6 text-3xl font-extrabold tracking-[-0.05em] text-navy">{current.toLocaleString()}</p><p className="mt-1 text-xs text-slate-500">Current sample value · {currentDate}</p></Card><Card className="p-5"><p className="text-xs font-bold text-slate-500">Previous value</p><p className="mt-4 text-3xl font-extrabold tracking-[-0.05em] text-navy">{previous.toLocaleString()}</p><p className="mt-1 text-xs text-slate-500">{compareDate} · {config.unit}</p></Card><Card className="p-5"><p className="text-xs font-bold text-slate-500">Numerical change</p><p className="mt-4 flex items-center gap-2 text-3xl font-extrabold tracking-[-0.05em] text-navy">{change > 0 ? <ArrowUpRight className="h-6 w-6 text-teal"/> : <ArrowDownRight className="h-6 w-6 text-amber-600"/>}{displayChange}</p><p className="mt-1 text-xs text-slate-500">A numerical comparison, not a health verdict.</p></Card></div><Card className="mt-6 p-5 sm:p-6"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="eyebrow">Report history</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">{config.label} across the selected sample dates.</h3><p className="mt-2 text-xs text-slate-500">Sample report reference range: <span className="font-bold text-navy">{config.range} {config.unit}</span>. The range is context for this report, not a universal target.</p></div><SelectField label="Date view" value={dateWindow} onChange={setDateWindow} options={['All dates', 'Recent two', 'Earlier two']}/></div><div className="mt-6 h-72"><TrendChart test={test} data={visibleTrendData}/></div></Card><div className="mt-6 grid gap-6 lg:grid-cols-2"><Card className="p-5"><div className="flex items-center gap-2"><Filter className="h-4 w-4 text-cobalt"/><p className="text-sm font-bold text-navy">Compare reports</p></div><div className="mt-5 grid gap-3"><SelectField label="Current report" value={currentDate} onChange={setCurrentDate} options={dateLabels.slice().reverse()}/><SelectField label="Compare with" value={compareDate} onChange={setCompareDate} options={dateLabels.slice().reverse()}/></div></Card><Card className="p-5"><div className="flex items-center gap-2"><Info className="h-4 w-4 text-teal"/><p className="text-sm font-bold text-navy">Read the change with care</p></div><p className="mt-4 text-xs leading-5 text-slate-500">A trend can be useful to discuss with a clinician. Meaning depends on the person, test conditions, laboratory methods, and the wider report.</p><Link to="/ask" className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-cobalt">Build a question <ArrowRight className="h-3.5 w-3.5"/></Link></Card></div></AppShell>
}

function ConnectDotsPage() {
  const [selected, setSelected] = useState('haemoglobin')
  const node = relationshipNodes.find(item => item.id === selected) ?? relationshipNodes[0]
  return <AppShell><PageIntro eyebrow="Signature feature" title="Connect the Dots." copy="Explore how related blood-count parameters are commonly read together. This view shows educational associations, not diagnostic conclusions." actions={<DemoPill>Educational associations</DemoPill>} /><div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]"><Card className="p-5 sm:p-8"><div className="flex items-center justify-between"><div><p className="eyebrow">Red-cell group</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Four values, one conversation.</h3></div><Network className="h-5 w-5 text-teal"/></div><div className="relative mx-auto mt-8 aspect-[1.2/0.8] max-w-[620px] overflow-hidden rounded-[24px] bg-slate-50/80"><svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="50" y1="27" x2="26" y2="58" className="relationship-line"/><line x1="50" y1="27" x2="50" y2="72" className="relationship-line"/><line x1="50" y1="27" x2="74" y2="58" className="relationship-line"/></svg>{relationshipNodes.map(item => <button key={item.id} onClick={() => setSelected(item.id)} style={{ left: `${item.x}%`, top: `${item.y}%` }} className={`relationship-node absolute -translate-x-1/2 -translate-y-1/2 ${selected === item.id ? 'z-10 scale-105' : ''}`}><div className={`flex h-16 w-16 flex-col items-center justify-center rounded-2xl border-2 bg-white shadow-soft sm:h-20 sm:w-20 ${selected === item.id ? 'border-cobalt ring-8 ring-cobalt/10' : item.color === 'teal' ? 'border-teal/25' : item.color === 'amber' ? 'border-amber-300' : item.color === 'violet' ? 'border-violet-300' : 'border-cobalt/25'}`}><span className={`text-sm font-extrabold ${selected === item.id ? 'text-cobalt' : 'text-navy'}`}>{item.short}</span><span className="mt-1 text-[9px] font-semibold text-slate-400">{item.label}</span></div></button>)}</div><div className="mt-5 flex flex-wrap justify-center gap-2 text-[10px] font-semibold text-slate-500"><span className="rounded-full bg-white px-3 py-1.5 shadow-sm">Tap a node</span><span className="rounded-full bg-white px-3 py-1.5 shadow-sm">Follow the relationship</span><span className="rounded-full bg-white px-3 py-1.5 shadow-sm">Bring questions forward</span></div></Card><Card className="p-5 sm:p-7"><div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt"><Sparkles className="h-4 w-4"/></span><div><p className="eyebrow">Selected parameter</p><h3 className="mt-1 text-xl font-extrabold tracking-[-0.04em] text-navy">{node.label}</h3></div></div><p className="mt-6 text-sm leading-6 text-slate-500"><MedicalText text={node.description} /></p><div className="mt-6 rounded-2xl bg-cobalt/[0.06] p-4"><p className="text-xs font-bold text-navy">Why these can be read together</p><p className="mt-2 text-xs leading-5 text-slate-500"><MedicalText text={node.relationship} /></p></div><div className="mt-6"><p className="text-xs font-bold text-navy">Try another point</p><div className="mt-3 grid grid-cols-2 gap-2">{relationshipNodes.map(item => <button key={item.id} onClick={() => setSelected(item.id)} className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${selected === item.id ? 'border-cobalt bg-cobalt/[0.06] text-cobalt' : 'border-slate-200 text-slate-500 hover:border-cobalt/20'}`}>{item.label}</button>)}</div></div><div className="mt-7"><Disclaimer compact/></div></Card></div></AppShell>
}

function GlossaryPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All categories')
  const [sortAlpha, setSortAlpha] = useState(false)
  const [selected, setSelected] = useState(glossaryEntries[0])
  const categories = ['All categories', ...Array.from(new Set(glossaryEntries.map(entry => entry.category)))]
  useEffect(() => {
    const term = searchParams.get('term')
    if (!term) return
    const next = glossaryEntries.find(entry => entry.term.toLowerCase() === term.toLowerCase())
    if (next) { setSelected(next); setQuery(next.term) }
  }, [searchParams])
  const entries = useMemo(() => {
    const filtered = glossaryEntries.filter(entry => entry.term.toLowerCase().includes(query.toLowerCase()) && (category === 'All categories' || entry.category === category))
    return sortAlpha ? [...filtered].sort((a, b) => a.term.localeCompare(b.term)) : filtered
  }, [query, category, sortAlpha])
  const choose = (entry: typeof glossaryEntries[number]) => { setSelected(entry); setSearchParams({ term: entry.term }) }
  return <AppShell><PageIntro eyebrow="Medical glossary" title="Words that feel easier to read." copy="Search a term, filter by category, or browse the alphabet. Every entry includes a medical definition and a simple-language layer." actions={<DemoPill>13 demo terms</DemoPill>} /><div className="grid gap-6 xl:grid-cols-[0.75fr_1.25fr]"><Card className="p-4 sm:p-5"><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input aria-label="Search the glossary" className="input-field pl-9" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search the glossary" /></div><div className="mt-4 flex flex-wrap gap-2"><button onClick={() => setSortAlpha(!sortAlpha)} className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${sortAlpha ? 'bg-teal text-white' : 'bg-teal/10 text-teal hover:bg-teal/15'}`}>{sortAlpha ? 'A–Z browsing on' : 'Browse A–Z'}</button>{categories.map(item => <button key={item} onClick={() => setCategory(item)} aria-pressed={category === item} className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${category === item ? 'bg-cobalt text-white' : 'bg-slate-50 text-slate-500 hover:bg-cobalt/10 hover:text-cobalt'}`}>{item}</button>)}</div><div className="mt-5 grid gap-2">{entries.map(entry => <button key={entry.term} onClick={() => choose(entry)} className={`flex items-center justify-between rounded-xl px-3 py-3 text-left transition ${selected.term === entry.term ? 'bg-cobalt/[0.07] ring-2 ring-cobalt/20' : 'hover:bg-slate-50'}`} aria-current={selected.term === entry.term ? 'true' : undefined}><span><span className={`block text-sm font-bold ${selected.term === entry.term ? 'text-cobalt' : 'text-navy'}`}>{entry.term}</span><span className="mt-1 block text-[10px] font-semibold text-slate-400">{entry.category}</span></span><ChevronRight className={`h-4 w-4 ${selected.term === entry.term ? 'text-cobalt' : 'text-slate-300'}`}/></button>)}{!entries.length && <EmptyState icon={Search} title="No glossary terms found" copy="Try a shorter search or clear the category filter."/>}</div></Card><Card className="p-5 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><DemoPill>{selected.category}</DemoPill><h3 className="mt-4 text-3xl font-extrabold tracking-[-0.05em] text-navy">{selected.term}</h3></div><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal/10 text-teal"><BookOpen className="h-5 w-5"/></span></div><div className="mt-8 grid gap-6"><Explanation label="Medical definition" text={selected.definition}/><Explanation label="In simple English" text={selected.simple}/><Explanation label="Why it may be tested" text={selected.purpose}/><div><p className="text-xs font-bold text-navy">Related parameters</p><div className="mt-3 flex flex-wrap gap-2">{selected.related.map(item => <button key={item} onClick={() => { const next = glossaryEntries.find(entry => entry.term === item); if (next) choose(next) }} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-500 hover:border-cobalt/25 hover:text-cobalt">{item}</button>)}</div></div></div><div className="mt-8"><Disclaimer compact/></div></Card></div></AppShell>
}

function AskPage() {
  type ChatMessage = { role: 'user' | 'assistant'; text: string }
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: 'assistant', text: 'Hi, I’m the HealthDecode demo assistant. Ask about a lab term or choose a suggested question below.' }])
  const [input, setInput] = useState('')
  const suggestions = Object.keys(demoAnswers)
  const send = (text = input) => {
    const clean = text.trim()
    if (!clean) return
    const answer = demoAnswers[clean] ?? 'This demo can answer a few sample questions about the report. Try one of the suggestions below, or use the glossary for a broader term lookup.'
    setMessages(prev => [...prev, { role: 'user', text: clean }, { role: 'assistant', text: answer }])
    setInput('')
  }
  return <AppShell><PageIntro eyebrow="Ask HealthDecode" title="Turn a question into a next step." copy="Use the demonstration assistant to explore sample questions about your report. Responses are predefined for this prototype." actions={<DemoPill>Prewritten demo responses</DemoPill>} /><div className="grid gap-6 xl:grid-cols-[1fr_0.7fr]"><Card className="flex min-h-[560px] flex-col overflow-hidden"><div className="flex items-center gap-3 border-b border-slate-100 p-5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cobalt/10 text-cobalt"><Sparkles className="h-4 w-4"/></span><div><p className="text-sm font-bold text-navy">HealthDecode demo assistant</p><p className="mt-0.5 text-xs text-slate-400">Sample-report context · not connected to an AI model</p></div></div><div className="flex-1 space-y-4 overflow-auto bg-slate-50/60 p-5">{messages.map((message, index) => <div key={`${message.role}-${index}`} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${message.role === 'user' ? 'rounded-br-md bg-cobalt text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-600'}`}><p>{message.text}</p></div></div>)}</div><form onSubmit={e => { e.preventDefault(); send() }} className="border-t border-slate-100 bg-white p-4"><div className="flex items-center gap-2"><input value={input} onChange={e => setInput(e.target.value)} className="input-field" placeholder="Ask about a sample result…"/><button className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cobalt text-white hover:bg-blue-700" aria-label="Send question"><Send className="h-4 w-4"/></button></div></form></Card><div className="space-y-5"><Card className="p-5"><p className="eyebrow">Suggested questions</p><h3 className="mt-2 text-lg font-extrabold tracking-[-0.03em] text-navy">Start with one of these.</h3><div className="mt-5 grid gap-2">{suggestions.map(question => <button key={question} onClick={() => send(question)} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-3 text-left text-xs font-semibold text-slate-600 transition hover:border-cobalt/25 hover:bg-cobalt/[0.04] hover:text-cobalt"><span>{question}</span><ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300"/></button>)}</div></Card><Disclaimer/><Card className="p-5"><div className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-teal"/><p className="text-sm font-bold text-navy">Use the answer as a prompt</p></div><p className="mt-3 text-xs leading-5 text-slate-500">The useful output may be the follow-up question you bring to a qualified healthcare professional.</p></Card></div></div></AppShell>
}

function SettingsPage() {
  const user = activeDemoUser()
  const session = demoAuth.getSession()
  const navigate = useNavigate()
  const [language, setLanguage] = useState('English')
  const [notifications, setNotifications] = useState(true)
  const [privacy, setPrivacy] = useState(true)
  const [privacyHints, setPrivacyHints] = useState(true)
  const [modal, setModal] = useState('')
  const [toast, setToast] = useState('')
  return <AppShell><PageIntro eyebrow="Settings & privacy" title="Make the workspace yours." copy="Manage your account preferences and session settings." actions={<DemoPill>Preferences</DemoPill>} /><div className="grid gap-6 lg:grid-cols-[1fr_0.7fr]"><div className="space-y-6"><Card className="p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-cobalt/10 text-cobalt"><UserRound className="h-5 w-5"/></span><div><h3 className="text-base font-extrabold text-navy">Profile information</h3><p className="mt-1 text-xs text-slate-400">Account details</p></div></div><div className="mt-6 grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-xs font-bold text-slate-600">Full name<input className="input-field" value={session?.displayName || user.name} readOnly/></label><label className="grid gap-2 text-xs font-bold text-slate-600">Email<input className="input-field" value={session?.email || user.email} readOnly/></label></div></Card><Card className="p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-teal/10 text-teal"><Languages className="h-5 w-5"/></span><div><h3 className="text-base font-extrabold text-navy">Regional language support</h3><p className="mt-1 text-xs text-slate-400">Interface-ready selector</p></div></div><div className="mt-6 grid gap-2 sm:grid-cols-3">{['English', 'ಕನ್ನಡ', 'हिन्दी'].map(item => <button key={item} onClick={() => setLanguage(item)} className={`rounded-xl border px-4 py-3 text-sm font-bold transition ${language === item ? 'border-cobalt bg-cobalt/[0.06] text-cobalt' : 'border-slate-200 text-slate-500 hover:border-cobalt/25'}`}>{item}</button>)}</div><p className="mt-4 text-xs leading-5 text-slate-500">Selected: <span className="font-bold text-navy">{language}</span>.</p></Card><Card className="p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-700"><Bell className="h-5 w-5"/></span><div><h3 className="text-base font-extrabold text-navy">Notifications</h3><p className="mt-1 text-xs text-slate-400">Local preferences</p></div></div><ToggleRow title="Learning reminders" copy="Show gentle prompts to explore the glossary or trends." on={notifications} onClick={() => setNotifications(!notifications)}/><ToggleRow title="Report activity" copy="Notify me when report processing completes." on={privacy} onClick={() => setPrivacy(!privacy)}/><ToggleRow title="Privacy reminders" copy="Keep the privacy note visible in the workspace." on={privacyHints} onClick={() => setPrivacyHints(!privacyHints)}/></Card></div><div className="space-y-6"><Card className="p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-navy"><ShieldCheck className="h-5 w-5"/></span><div><h3 className="text-base font-extrabold text-navy">Privacy controls</h3><p className="mt-1 text-xs text-slate-400">Data controls</p></div></div><p className="mt-5 text-sm leading-6 text-slate-500">Manage your stored reports and session preferences below.</p><button onClick={() => setModal('report')} className="mt-5 w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-xs font-bold text-slate-600 hover:border-red-200 hover:text-red-600">Delete a report <span className="float-right text-slate-300">→</span></button><button onClick={() => setModal('account')} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-xs font-bold text-slate-600 hover:border-red-200 hover:text-red-600">Delete account <span className="float-right text-slate-300">→</span></button></Card><Disclaimer/><Card className="p-5 sm:p-6"><h3 className="text-base font-extrabold text-navy">Session</h3><p className="mt-2 text-xs leading-5 text-slate-500">Signing out ends your current session and returns to the login screen.</p><button onClick={async () => { try { await healthDecodeAuthApi.signOut() } catch { /* ignore network errors on logout */ } window.sessionStorage.removeItem('healthdecode-review-rows'); navigate('/login') }} className="action-button button-secondary mt-5 w-full justify-center">Sign out</button></Card></div></div>{modal && <ConfirmModal title={modal === 'report' ? 'Delete the selected report?' : 'Delete your account?'} copy="This action is a confirmation placeholder." onClose={() => setModal('')} onConfirm={() => { setModal(''); setToast('Action confirmed.') }}/>} {toast && <Toast message={toast} onClose={() => setToast('')} />}</AppShell>
}

function ToggleRow({ title, copy, on, onClick }: { title: string; copy: string; on: boolean; onClick: () => void }) {
  return <div className="mt-5 flex items-center justify-between gap-4 border-t border-slate-100 pt-5"><div><p className="text-sm font-bold text-navy">{title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{copy}</p></div><button onClick={onClick} className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? 'bg-cobalt' : 'bg-slate-200'}`} aria-label={`Toggle ${title}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow-sm transition ${on ? 'left-6' : 'left-1'}`}/></button></div>
}

function ConfirmModal({ title, copy, onClose, onConfirm }: { title: string; copy: string; onClose: () => void; onConfirm: () => void }) {
  return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-navy/35 px-5"><div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-lift"><div className="flex items-start justify-between"><div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-red-50 text-red-600"><CircleAlert className="h-5 w-5"/></div><button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-50"><X className="h-4 w-4"/></button></div><h3 className="mt-5 text-lg font-extrabold tracking-[-0.03em] text-navy">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{copy}</p><div className="mt-6 flex justify-end gap-2"><ActionButton onClick={onClose} variant="ghost">Cancel</ActionButton><ActionButton onClick={onConfirm} className="!bg-red-600 hover:!bg-red-700">Confirm</ActionButton></div></div></div>
}

export default function App() {
  return <ThemeProvider><div className="healthdecode-app"><AmbientBackground/><div className="app-content"><BrowserRouter><Routes><Route path="/" element={<LandingPage/>}/><Route path="/features" element={<PublicInfoPage kind="features"/>}/><Route path="/how-it-works" element={<PublicInfoPage kind="how"/>}/><Route path="/about" element={<PublicInfoPage kind="about"/>}/><Route path="/login" element={<AuthPage/>}/><Route path="/register" element={<AuthPage register/>}/><Route path="/dashboard" element={<DashboardPage/>}/><Route path="/analyze" element={<AnalyzePage/>}/><Route path="/reports" element={<ReportsPage/>}/><Route path="/reports/demo-results" element={<ReportResultsPage/>}/><Route path="/reports/:id" element={<ReportResultsPage/>}/><Route path="/trends" element={<TrendsPage/>}/><Route path="/connect-the-dots" element={<ConnectDotsPage/>}/><Route path="/glossary" element={<GlossaryPage/>}/><Route path="/ask" element={<AskPage/>}/><Route path="/settings" element={<SettingsPage/>}/><Route path="*" element={<LandingPage/>}/></Routes></BrowserRouter></div></div></ThemeProvider>
}