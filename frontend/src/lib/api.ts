// HealthDecode API client: every call goes to the Flask backend. There are no demo fallbacks;
// failures surface as ApiError so the UI can show a real message.
import type { FamilyProfile } from '../data/sampleData'

export type { FamilyProfile }
export type AsyncState<T> =
  | { status: 'idle'; data: null; error: null }
  | { status: 'loading'; data: T | null; error: null }
  | { status: 'success'; data: T; error: null }
  | { status: 'error'; data: T | null; error: string }

export class ApiError extends Error {
  constructor(message: string, public readonly code = 'API_ERROR', public readonly status?: number, public readonly field?: string) {
    super(message)
    this.name = 'ApiError'
  }
}

export type User = { id: string; name: string; email: string; role: string; created_at: string | null }
export type AuthSession = { userId: string; displayName: string; role: string; email: string }
export type AuthCredentials = { email: string; password: string }
export type RegisterPayload = { name: string; email: string; password: string; confirm_password?: string }

export type ResultStatus = 'low' | 'normal' | 'high' | 'unknown'
export type BackendResult = {
  test_key: string | null
  name: string
  category: string | null
  value: number | string
  unit: string | null
  ref_low: number | null
  ref_high: number | null
  ref_source: 'report' | 'default' | null
  status: ResultStatus | string
  explanation?: string
  note?: string | null
  reference_range?: string | null // imported (database-team) reports
}
export type ReportSummaryCounts = { total?: number; normal?: number; low?: number; high?: number; unknown?: number; needs_review?: number; overall?: string }
export type BackendReport = {
  id: string
  title: string
  source: string
  file_name: string | null
  file_type: string | null
  extraction_method: string | null
  sex: 'male' | 'female' | null
  profile: FamilyProfile
  summary: ReportSummaryCounts
  results?: BackendResult[]
  disclaimer?: string
  created_at: string | null
  updated_at: string | null
}
export type ReportItem = { name: string; value: number; unit?: string | null; ref_low?: number | null; ref_high?: number | null }
export type ReportPayload = { title?: string; sex?: 'male' | 'female' | null; profile?: FamilyProfile; source?: 'manual' | 'upload'; file_name?: string | null; items: ReportItem[] }
export type ExtractedItem = { name: string; value: number | string; unit: string | null; ref_low: number | null; ref_high: number | null }
export type ExtractResponse = { extraction_method: string; pages: number; items: ExtractedItem[]; text_preview: string }
export type TrendPoint = { report_id: string; report_title: string | null; date: string; value: number; unit: string | null; ref_low: number | null; ref_high: number | null; status: string }
export type TrendResponse = { test_key: string; name: string; points: TrendPoint[] }
export type AvailableTest = { test_key: string; name: string; category: string; unit: string; reports: number }
export type GlossaryTest = {
  test_key: string; name: string; category: string; unit: string
  what_it_measures: string; if_low: string; if_high: string
  typical_range: Record<string, { low: number | null; high: number | null }>
  note: string | null
  translations?: Partial<Record<'kn' | 'hi', GlossaryText>>
}
export type GlossaryText = { name: string; what: string; low: string; high: string; note?: string; category: string }
export type AskResponse = { answer: string; test_key: string | null; report_id: string | null; disclaimer?: string }

// ---------------------------------------------------------------- config
const rawBase = String(import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:5000').trim().replace(/\/+$/, '')
export const apiConfig = { baseUrl: `${rawBase.endsWith('/api') ? rawBase.slice(0, -4) : rawBase}/api` }

// ---------------------------------------------------------------- token + session storage
const TOKEN_KEY = 'healthdecode_access_token'
const SESSION_KEY = 'healthdecode-session'

function stores(): Storage[] {
  try { return [window.localStorage, window.sessionStorage] } catch { return [] }
}

export function getAccessToken(): string | null {
  for (const s of stores()) {
    const t = s.getItem(TOKEN_KEY)
    if (t) return t
  }
  return null
}

/** remember=true keeps the token after the browser closes; otherwise it lasts for this tab session. */
export function setAccessToken(token: string | null, remember = true): void {
  for (const s of stores()) s.removeItem(TOKEN_KEY)
  if (token) (remember ? window.localStorage : window.sessionStorage).setItem(TOKEN_KEY, token)
}

export function getCachedSession(): AuthSession | null {
  if (!getAccessToken()) return null
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY) ?? window.localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as AuthSession) : null
  } catch {
    return null
  }
}

function cacheSession(user: User): AuthSession {
  const session: AuthSession = { userId: user.id, displayName: user.name, role: user.role, email: user.email }
  const json = JSON.stringify(session)
  window.sessionStorage.setItem(SESSION_KEY, json)
  if (window.localStorage.getItem(TOKEN_KEY)) window.localStorage.setItem(SESSION_KEY, json)
  window.dispatchEvent(new CustomEvent('healthdecode:session', { detail: session }))
  return session
}

export function clearSession(): void {
  setAccessToken(null)
  for (const s of stores()) {
    s.removeItem(SESSION_KEY)
    s.removeItem('healthdecode-review-rows')
  }
}

// ---------------------------------------------------------------- request helper
async function request<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const { auth = true, headers, body, ...rest } = init
  const reqHeaders = new Headers(headers)
  if (auth) {
    const token = getAccessToken()
    if (token) reqHeaders.set('Authorization', `Bearer ${token}`)
  }
  if (body !== undefined && !(body instanceof FormData) && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`${apiConfig.baseUrl}${path}`, { ...rest, headers: reqHeaders, body })
  } catch {
    throw new ApiError('Cannot reach the HealthDecode server. Check that the backend is running.', 'NETWORK_ERROR')
  }

  const data = await response.json().catch(() => ({}) as Record<string, any>)
  if (!response.ok) {
    const message = data?.error?.message || data?.message || `Request failed (${response.status})`
    const code = data?.error?.code || `HTTP_${response.status}`
    if (auth && response.status === 401 && path !== '/auth/change-password' && path !== '/auth/me') {
      // Session expired or revoked: send the user back to login.
      clearSession()
      window.dispatchEvent(new CustomEvent('healthdecode:unauthorized', { detail: code }))
    }
    throw new ApiError(message, code, response.status, data?.error?.details?.field)
  }
  return data as T
}

const json = (value: unknown) => JSON.stringify(value)

// ---------------------------------------------------------------- auth
export const authApi = {
  async signIn(credentials: AuthCredentials, remember = true): Promise<AuthSession> {
    const res = await request<{ token: string; user: User }>('/auth/login', { method: 'POST', body: json(credentials), auth: false })
    setAccessToken(res.token, remember)
    return cacheSession(res.user)
  },
  async register(payload: RegisterPayload): Promise<AuthSession> {
    const res = await request<{ token: string; user: User }>('/auth/register', { method: 'POST', body: json(payload), auth: false })
    setAccessToken(res.token, true)
    return cacheSession(res.user)
  },
  async me(): Promise<AuthSession> {
    const res = await request<{ user: User }>('/auth/me')
    return cacheSession(res.user)
  },
  async signOut(): Promise<void> {
    try {
      if (getAccessToken()) await request('/auth/logout', { method: 'POST' })
    } catch {
      /* token may already be expired */
    } finally {
      clearSession()
    }
  },
  async updateProfile(changes: { name?: string; email?: string }): Promise<AuthSession> {
    const res = await request<{ user: User }>('/auth/me', { method: 'PATCH', body: json(changes) })
    return cacheSession(res.user)
  },
  changePassword: (current_password: string, new_password: string) =>
    request<{ message: string }>('/auth/change-password', { method: 'POST', body: json({ current_password, new_password }) }),
  async deleteAccount(password: string): Promise<void> {
    await request('/auth/me', { method: 'DELETE', body: json({ password }) })
    clearSession()
  },
}

// ---------------------------------------------------------------- reports
function qs(params: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}

export const reportsApi = {
  extract(file: File) {
    const body = new FormData()
    body.append('file', file)
    return request<ExtractResponse>('/reports/extract', { method: 'POST', body })
  },
  create: (payload: ReportPayload) => request<{ report: BackendReport }>('/reports', { method: 'POST', body: json(payload) }).then(r => r.report),
  update: (id: string, payload: Partial<ReportPayload>) =>
    request<{ report: BackendReport }>(`/reports/${encodeURIComponent(id)}`, { method: 'PUT', body: json(payload) }).then(r => r.report),
  get: (id: string) => request<{ report: BackendReport }>(`/reports/${encodeURIComponent(id)}`).then(r => r.report),
  list: (params: { page?: number; limit?: number; search?: string; profile?: FamilyProfile | null } = {}) =>
    request<{ reports: BackendReport[]; total: number; page: number; limit: number }>(`/reports${qs(params)}`),
  remove: (id: string) => request<{ message: string }>(`/reports/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  trends: (test: string, profile?: FamilyProfile | null) => request<TrendResponse>(`/reports/trends${qs({ test, profile })}`),
  availableTests: (profile?: FamilyProfile | null) =>
    request<{ tests: AvailableTest[] }>(`/reports/trends/available${qs({ profile })}`).then(r => r.tests),
}

// ---------------------------------------------------------------- glossary + ask
let glossaryCache: Promise<GlossaryTest[]> | null = null
export const glossaryApi = {
  list(): Promise<GlossaryTest[]> {
    glossaryCache ??= request<{ tests: GlossaryTest[] }>('/glossary', { auth: false })
      .then(r => r.tests)
      .catch(err => { glossaryCache = null; throw err })
    return glossaryCache
  },
}

export const askApi = {
  ask: (question: string, profile?: FamilyProfile | null) =>
    request<AskResponse>('/ask', { method: 'POST', body: json({ question, profile: profile ?? undefined }) }),
  suggestions: (profile?: FamilyProfile | null) =>
    request<{ suggestions: string[] }>(`/ask/suggestions${qs({ profile })}`).then(r => r.suggestions),
}

export function errorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  return err instanceof Error && err.message ? err.message : fallback
}
