export type ApiConfig = { baseUrl: string }
export type FamilyProfile = 'Self' | 'Mother' | 'Father' | 'Family'
export type UploadValidation = { accepted: boolean; code: string; message: string; supportedFormats: string[] }
export type DoctorBriefRequest = { reportId: string; selectedMarkerIds: string[]; selectedQuestions: string[]; familyProfile: FamilyProfile }
export type DoctorBriefResponse = { markers: string[]; questions: string[]; disclaimer?: string }
export type ReportSummary = { id: string; name: string; date: string; parameters: number }
export type AsyncState<T> =
  | { status: 'idle'; data: null; error: null }
  | { status: 'loading'; data: T | null; error: null }
  | { status: 'success'; data: T; error: null }
  | { status: 'error'; data: T | null; error: string }

export class ApiError extends Error {
  constructor(message: string, public readonly code = 'API_ERROR', public readonly status?: number) {
    super(message)
    this.name = 'ApiError'
  }
}

export type AuthSession = { userId: string; displayName: string; role: string; email?: string; isDemo: boolean }
export type AuthCredentials = { email: string; password: string }
export type RegisterPayload = { name: string; email: string; password: string; confirm_password?: string }

const demoSessionKey = 'healthdecode-demo-session'
const tokenStorageKey = 'healthdecode_access_token'

export function getAccessToken(): string | null {
  try {
    return window.localStorage.getItem(tokenStorageKey)
  } catch {
    return null
  }
}

export function setAccessToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(tokenStorageKey, token)
    } else {
      window.localStorage.removeItem(tokenStorageKey)
    }
  } catch {
    // ignore storage errors
  }
}

export const demoAuth = {
  getSession(): AuthSession | null {
    try {
      const value = window.sessionStorage.getItem(demoSessionKey)
      return value ? (JSON.parse(value) as AuthSession) : null
    } catch {
      return null
    }
  },
  signIn(user: { id: string; name: string; role: string; email?: string }): AuthSession {
    const session: AuthSession = {
      userId: user.id,
      displayName: user.name,
      role: user.role,
      email: user.email,
      isDemo: true,
    }
    window.sessionStorage.setItem(demoSessionKey, JSON.stringify(session))
    return session
  },
  signOut() {
    window.sessionStorage.removeItem(demoSessionKey)
    setAccessToken(null)
  },
}

export type HealthDecodeApi = {
  uploadReport: (file: File, opts?: { title?: string; sex?: 'male' | 'female' }) => Promise<ReportSummary>
  getReport: (id: string) => Promise<ReportSummary>
  listReports: (params?: { page?: number; limit?: number; search?: string }) => Promise<{ reports: ReportSummary[]; total: number }>
  getTrends: (test: string) => Promise<{ test_key: string; name: string; points: Array<{ report_id: string; date: string; value: number | string; unit: string | null; status: string }> }>
  deleteReport: (id: string) => Promise<void>
  askQuestion: (reportId: string, question: string) => Promise<{ answer: string; disclaimer?: string }>
  validateUpload: (file: File) => Promise<UploadValidation>
  generateDoctorBrief: (request: DoctorBriefRequest) => Promise<DoctorBriefResponse>
}

export type HealthDecodeAuthApi = {
  getSession: () => Promise<AuthSession | null>
  signIn: (credentials: AuthCredentials) => Promise<AuthSession>
  register: (payload: RegisterPayload) => Promise<AuthSession>
  signOut: () => Promise<void>
}

// Normalizes VITE_API_BASE_URL (e.g. http://127.0.0.1:5000) without duplicating /api
const rawBase = String(import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:5000')
  .trim()
  .replace(/\/+$/, '')
const normalizedRoot = rawBase.endsWith('/api') ? rawBase.slice(0, -4) : rawBase

export const apiConfig: ApiConfig = {
  baseUrl: `${normalizedRoot}/api`,
}

function mapUserToSession(user: { id?: string; name?: string; role?: string; email?: string }, isDemo = false): AuthSession {
  return {
    userId: String(user.id ?? user.email ?? 'user'),
    displayName: String(user.name ?? 'User'),
    role: String(user.role ?? 'user'),
    email: user.email,
    isDemo,
  }
}

function mapBackendReportToSummary(raw: any): ReportSummary {
  const report = raw?.report ?? raw ?? {}
  const results = Array.isArray(report.results) ? report.results : []
  const summaryTotal = typeof report.summary?.total === 'number' ? report.summary.total : results.length
  const dateStr = report.created_at
    ? new Date(report.created_at).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })

  return {
    id: String(report.id ?? 'report'),
    name: String(report.title ?? report.file_name ?? 'Health report'),
    date: dateStr,
    parameters: summaryTotal,
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = false, headers, body, ...rest } = init
  const reqHeaders = new Headers(headers)

  if (auth) {
    const token = getAccessToken()
    if (token) {
      reqHeaders.set('Authorization', `Bearer ${token}`)
    }
  }

  if (!(body instanceof FormData) && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${apiConfig.baseUrl}${path}`, {
    ...rest,
    headers: reqHeaders,
    body,
  })

  const data = await response.json().catch(() => ({} as any))

  if (!response.ok) {
    const message =
      data?.error?.message ||
      data?.message ||
      (typeof data?.error === 'string' ? data.error : '') ||
      `Request failed (${response.status})`
    const code = data?.error?.code || `HTTP_${response.status}`
    throw new ApiError(message, code, response.status)
  }

  if (response.status === 204) return undefined as T
  return data as T
}

export async function withRetry<T>(request: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await request()
    } catch (error) {
      lastError = error
      if (attempt < retries) {
        await new Promise((resolve) => window.setTimeout(resolve, 250 * (attempt + 1)))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new ApiError('The request could not be completed.')
}

export const healthDecodeAuthApi: HealthDecodeAuthApi = {
  async getSession() {
    const token = getAccessToken()
    if (!token) return demoAuth.getSession()
    try {
      const res = await requestJson<{ user: { id: string; name: string; role: string; email?: string } }>(
        '/auth/me',
        { auth: true }
      )
      return mapUserToSession(res.user, false)
    } catch {
      return demoAuth.getSession()
    }
  },

  async signIn(credentials) {
    try {
      const res = await requestJson<{
        token: string
        user: { id: string; name: string; role: string; email?: string }
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      })
      if (res.token) setAccessToken(res.token)
      const session = mapUserToSession(res.user, false)
      window.sessionStorage.setItem(demoSessionKey, JSON.stringify(session))
      return session
    } catch (err) {
      if (err instanceof ApiError && (err.status === 400 || err.status === 401 || err.status === 403)) {
        throw err
      }
      return demoAuth.signIn({
        id: credentials.email.split('@')[0] || 'demo-user',
        name: 'Demo User',
        role: 'Demo patient',
        email: credentials.email,
      })
    }
  },

  async register(payload) {
    const res = await requestJson<{
      token?: string
      user: { id: string; name: string; role: string; email?: string }
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    if (res.token) setAccessToken(res.token)
    const session = mapUserToSession(res.user, false)
    window.sessionStorage.setItem(demoSessionKey, JSON.stringify(session))
    return session
  },

  async signOut() {
    try {
      if (getAccessToken()) {
        await requestJson<void>('/auth/logout', { method: 'POST', auth: true })
      }
    } catch {
      // ignore logout error if token already expired
    } finally {
      demoAuth.signOut()
    }
  },
}

export const demoApi = {
  async loadReport(simulateError = false): Promise<ReportSummary> {
    await new Promise((resolve) => window.setTimeout(resolve, 550))
    if (simulateError) {
      throw new ApiError('The sample report could not be loaded. Retry the demo request.', 'DEMO_LOAD_FAILED')
    }
    return { id: 'demo-jun-2024', name: 'Routine panel', date: '21 Jun 2024', parameters: 5 }
  },
}

const offlineReport: ReportSummary = { id: 'demo-jun-2024', name: 'Routine panel', date: '21 Jun 2024', parameters: 5 }

export const healthDecodeApi: HealthDecodeApi = {
  async uploadReport(file, opts) {
    const body = new FormData()
    body.append('file', file)
    if (opts?.title) body.append('title', opts.title)
    if (opts?.sex) body.append('sex', opts.sex)
    try {
      const response = await requestJson<{ report: any }>('/reports/upload', {
        method: 'POST',
        body,
        auth: true,
      })
      return mapBackendReportToSummary(response)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) throw err
      return offlineReport
    }
  },

  async getReport(id) {
    try {
      const response = await requestJson<{ report: any }>(`/reports/${encodeURIComponent(id)}`, {
        auth: true,
      })
      return mapBackendReportToSummary(response)
    } catch {
      return { ...offlineReport, id }
    }
  },

  async listReports(params) {
    const qs = new URLSearchParams()
    if (params?.page) qs.set('page', String(params.page))
    if (params?.limit) qs.set('limit', String(params.limit))
    if (params?.search) qs.set('search', params.search)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    const res = await requestJson<{ reports: any[]; total: number }>(`/reports${suffix}`, {
      auth: true,
    })
    return {
      reports: (res.reports ?? []).map((r) => mapBackendReportToSummary({ report: r })),
      total: res.total ?? 0,
    }
  },

  async getTrends(test) {
    const qs = new URLSearchParams({ test })
    return requestJson(`/reports/trends?${qs.toString()}`, { auth: true })
  },

  async deleteReport(id) {
    await requestJson(`/reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      auth: true,
    })
  },

  async validateUpload(file) {
    const ext = file.name.toLowerCase().split('.').pop()
    const ok = ['pdf', 'jpg', 'jpeg', 'png'].includes(ext ?? '')
    return {
      accepted: ok,
      code: ok ? 'ok' : 'unsupported-format',
      message: ok ? 'Supported laboratory report format.' : 'Choose a PDF, JPG, or PNG laboratory report.',
      supportedFormats: ['PDF', 'JPG', 'PNG'],
    }
  },

  async generateDoctorBrief(request) {
    return {
      markers: request.selectedMarkerIds,
      questions: request.selectedQuestions,
      disclaimer: 'Educational information only. HealthDecode does not diagnose conditions or recommend treatment.',
    }
  },

  async askQuestion(_reportId, _question) {
    return {
      answer:
        'Use this as a prompt to discuss the displayed result, its laboratory-supplied reference range, your symptoms, and your history with a qualified healthcare professional.',
      disclaimer: 'Educational information only. HealthDecode does not diagnose conditions or recommend treatment.',
    }
  },
}