// Helpers that turn backend report data into the shapes the UI components use.
import { useCallback, useEffect, useState } from 'react'
import { localizeResult } from './i18n'
import type { EditableLabValue, FamilyProfile, LabResult, LabStatus } from '../data/sampleData'
import { numericLabValue } from '../data/sampleData'
import { errorMessage, type BackendReport, type BackendResult, type GlossaryTest, type ReportItem } from './api'

// ---------------------------------------------------------------- formatting
export function formatNumber(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—'
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''))
  if (!Number.isFinite(n)) return String(value)
  return Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-IN') : String(Math.round(n * 100) / 100)
}

export function formatDate(iso: string | null | undefined, withYear = true): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-GB', withYear ? { day: '2-digit', month: 'short', year: 'numeric' } : { day: '2-digit', month: 'short' })
}

export function rangeText(low: number | null | undefined, high: number | null | undefined): string {
  const hasLow = low !== null && low !== undefined
  const hasHigh = high !== null && high !== undefined
  if (hasLow && hasHigh) return `${formatNumber(low)}–${formatNumber(high)}`
  if (hasLow) return `>= ${formatNumber(low)}`
  if (hasHigh) return `<= ${formatNumber(high)}`
  return ''
}

/** "12–15.5", ">= 40", "< 200", "70 to 99" -> numeric bounds */
export function parseRange(text: string): { low: number | null; high: number | null } {
  const clean = text.replace(/,/g, '').trim()
  if (!clean || /not listed/i.test(clean)) return { low: null, high: null }
  const both = clean.match(/(-?\d+(?:\.\d+)?)\s*(?:–|—|-|to)\s*(-?\d+(?:\.\d+)?)/i)
  if (both) return { low: Number(both[1]), high: Number(both[2]) }
  const min = clean.match(/(?:>=|≥|>|min(?:imum)?)\s*(-?\d+(?:\.\d+)?)/i)
  if (min) return { low: Number(min[1]), high: null }
  const max = clean.match(/(?:<=|≤|<|max(?:imum)?|up to)\s*(-?\d+(?:\.\d+)?)/i)
  if (max) return { low: null, high: Number(max[1]) }
  return { low: null, high: null }
}

// ---------------------------------------------------------------- status
export function toLabStatus(status: string | null | undefined): LabStatus {
  switch (String(status ?? '').toLowerCase()) {
    case 'low': return 'Below Lab Range'
    case 'high': return 'Above Lab Range'
    case 'normal': return 'Within Lab Range'
    default: return 'Range Not Listed'
  }
}

export function isFlagged(status: string | null | undefined) {
  const s = String(status ?? '').toLowerCase()
  return s === 'low' || s === 'high'
}

// ---------------------------------------------------------------- backend result -> LabResult
export type PreviousValue = { value: number; date: string }

export function toLabResult(r: BackendResult, index: number, glossary: Map<string, GlossaryTest>, previous?: PreviousValue): LabResult {
  const info = r.test_key ? glossary.get(r.test_key) : undefined
  const status = toLabStatus(r.status)
  const range = rangeText(r.ref_low, r.ref_high) || r.reference_range || 'Not listed'
  const numeric = typeof r.value === 'number' ? r.value : numericLabValue(String(r.value ?? '')) ?? 0
  const rangeOrigin =
    r.ref_source === 'report' ? 'The range shown is the one printed on your report.'
      : r.ref_source === 'default' ? 'Your report did not print a range, so HealthDecode used a typical adult range. Your lab’s own range may differ.'
        : 'No reference range was available, so this value was not compared.'
  return {
    id: `${r.test_key ?? 'row'}-${index}`,
    name: r.name,
    value: formatNumber(r.value),
    numericValue: numeric,
    unit: r.unit ?? '',
    range,
    status,
    testType: r.category ?? 'Lab test',
    bodySystem: r.category ?? undefined,
    measures: info ? `${info.name} measures ${info.what_it_measures}.` : `${r.name} is a value from your laboratory report.`,
    simple: r.explanation ?? 'Compare this value with the reference range supplied by the laboratory.',
    purpose: info
      ? `${info.name} is commonly checked as part of a ${info.category.toLowerCase()} panel.${info.note ? ' ' + info.note : ''}`
      : 'This value can be discussed as part of the wider report and your health history.',
    interpretation: [rangeOrigin, r.note && !info?.note?.includes(r.note) ? `Note: ${r.note}.` : ''].filter(Boolean).join(' '),
    previousValue: previous?.value,
    previousDate: previous ? formatDate(previous.date) : undefined,
    localized: { Kannada: localizeResult(r, info, 'Kannada'), Hindi: localizeResult(r, info, 'Hindi') },
  }
}

// ---------------------------------------------------------------- review table rows <-> API items
export function rowsFromResults(results: BackendResult[] | undefined): EditableLabValue[] {
  return (results ?? []).map((r, i) => ({
    id: `row-${i}-${r.name}`,
    name: r.name,
    value: r.value === null || r.value === undefined ? '' : String(r.value),
    unit: r.unit ?? '',
    referenceRange: r.ref_source === 'report' ? rangeText(r.ref_low, r.ref_high) : '',
  }))
}

export function itemsFromRows(rows: EditableLabValue[]): { items: ReportItem[]; error: string | null } {
  const items: ReportItem[] = []
  for (const row of rows) {
    const name = row.name.trim()
    if (!name && !row.value.trim()) continue
    const value = numericLabValue(row.value)
    if (!name) return { items, error: 'Every row with a value needs a parameter name.' }
    if (value === null) return { items, error: `“${name}” needs a numeric value (for example 13.5).` }
    const { low, high } = parseRange(row.referenceRange)
    if (row.referenceRange.trim() && low === null && high === null) {
      return { items, error: `The reference range for “${name}” should look like 12–15.5, < 200 or >= 40.` }
    }
    items.push({ name, value, unit: row.unit.trim() || null, ref_low: low, ref_high: high })
  }
  if (!items.length) return { items, error: 'Add at least one parameter name and value.' }
  return { items, error: null }
}

export function reportCounts(report: BackendReport) {
  const s = report.summary ?? {}
  const total = s.total ?? report.results?.length ?? 0
  const flagged = s.needs_review ?? ((s.low ?? 0) + (s.high ?? 0))
  return { total, normal: s.normal ?? 0, flagged, unknown: s.unknown ?? 0 }
}

// ---------------------------------------------------------------- active family profile (shared across pages)
const PROFILE_KEY = 'healthdecode-profile'
export const PROFILES: FamilyProfile[] = ['Self', 'Mother', 'Father', 'Family']

export function useActiveProfile(): [FamilyProfile, (p: FamilyProfile) => void] {
  const [profile, setProfileState] = useState<FamilyProfile>(() => {
    const saved = window.localStorage.getItem(PROFILE_KEY) as FamilyProfile | null
    return saved && PROFILES.includes(saved) ? saved : 'Self'
  })
  useEffect(() => {
    const onChange = (e: Event) => setProfileState((e as CustomEvent<FamilyProfile>).detail)
    window.addEventListener('healthdecode:profile', onChange)
    return () => window.removeEventListener('healthdecode:profile', onChange)
  }, [])
  const setProfile = useCallback((p: FamilyProfile) => {
    window.localStorage.setItem(PROFILE_KEY, p)
    window.dispatchEvent(new CustomEvent('healthdecode:profile', { detail: p }))
  }, [])
  return [profile, setProfile]
}

// ---------------------------------------------------------------- tiny data-loading hook
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    load()
      .then(d => { if (!cancelled) setData(d) })
      .catch(e => { if (!cancelled) setError(errorMessage(e)) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  return { data, error, loading, reload: () => setTick(t => t + 1), setData }
}
