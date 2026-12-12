export type ApiConfig = { baseUrl: string }
export type FamilyProfile = 'Self' | 'Mother' | 'Father' | 'Family'
export type UploadValidation = { accepted: boolean; code: string; message: string; supportedFormats: string[] }
export type DoctorBriefRequest = { reportId: string; selectedMarkerIds: string[]; selectedQuestions: string[]; familyProfile: FamilyProfile }
export type DoctorBriefResponse = { markers: string[]; questions: string[]; disclaimer?: string }
export type ReportSummary = { id: string; name: string; date: string; parameters: number }
export type AsyncState<T> = { status: 'idle'; data: null; error: null } | { status: 'loading'; data: T | null; error: null } | { status: 'success'; data: T; error: null } | { status: 'error'; data: T | null; error: string }

export class ApiError extends Error { constructor(message: string, public readonly code = 'API_ERROR') { super(message); this.name = 'ApiError' } }
export type AuthSession = { userId: string; displayName: string; role: string; isDemo: boolean }
export type AuthCredentials = { email: string; password: string }
const demoSessionKey = 'healthdecode-demo-session'

export const demoAuth = {
  getSession(): AuthSession | null { try { const value = window.sessionStorage.getItem(demoSessionKey); return value ? JSON.parse(value) as AuthSession : null } catch { return null } },
  signIn(user: { id: string; name: string; role: string }): AuthSession { const session: AuthSession = { userId: user.id, displayName: user.name, role: user.role, isDemo: true }; window.sessionStorage.setItem(demoSessionKey, JSON.stringify(session)); return session },
  signOut() { window.sessionStorage.removeItem(demoSessionKey) },
}

export type HealthDecodeApi = { uploadReport: (file: File) => Promise<ReportSummary>; getReport: (id: string) => Promise<ReportSummary>; askQuestion: (reportId: string, question: string) => Promise<{ answer: string; disclaimer?: string }>; validateUpload: (file: File) => Promise<UploadValidation>; generateDoctorBrief: (request: DoctorBriefRequest) => Promise<DoctorBriefResponse> }
export type HealthDecodeAuthApi = { getSession: () => Promise<AuthSession | null>; signIn: (credentials: AuthCredentials) => Promise<AuthSession>; signOut: () => Promise<void> }

const configuredBase = String(import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/$/, '')
export const apiConfig: ApiConfig = { baseUrl: configuredBase ? (configuredBase.endsWith('/api') ? configuredBase : `${configuredBase}/api`) : '/api' }

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiConfig.baseUrl}${path}`, { ...init, credentials: 'include', headers: { ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(init.headers ?? {}) } })
  if (!response.ok) { let detail = ''; try { detail = (await response.json()).error ?? '' } catch { /* non-JSON error */ } throw new ApiError(detail || `Request failed (${response.status})`, `HTTP_${response.status}`) }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export async function withRetry<T>(request: () => Promise<T>, retries = 2): Promise<T> { let lastError: unknown; for (let attempt = 0; attempt <= retries; attempt += 1) { try { return await request() } catch (error) { lastError = error; if (attempt < retries) await new Promise(resolve => window.setTimeout(resolve, 250 * (attempt + 1))) } } throw lastError instanceof Error ? lastError : new ApiError('The request could not be completed.') }

export const healthDecodeAuthApi: HealthDecodeAuthApi = {
  async getSession() { try { return await requestJson<AuthSession>('/auth/session') } catch { return demoAuth.getSession() } },
  async signIn(credentials) { try { return await requestJson<AuthSession>('/auth/login', { method: 'POST', body: JSON.stringify(credentials) }) } catch { return demoAuth.signIn({ id: credentials.email.split('@')[0] || 'demo-user', name: 'Demo User', role: 'Demo patient' }) } },
  async signOut() { try { await requestJson<void>('/auth/logout', { method: 'POST' }) } catch { demoAuth.signOut() } },
}

export const demoApi = {
  async loadReport(simulateError = false): Promise<ReportSummary> { await new Promise(resolve => window.setTimeout(resolve, 550)); if (simulateError) throw new ApiError('The sample report could not be loaded. Retry the demo request.', 'DEMO_LOAD_FAILED'); return { id: 'demo-jun-2024', name: 'Routine panel', date: '21 Jun 2024', parameters: 5 } },
}

const offlineReport: ReportSummary = { id: 'demo-jun-2024', name: 'Routine panel', date: '21 Jun 2024', parameters: 5 }
export const healthDecodeApi: HealthDecodeApi = {
  async uploadReport(file) { const body = new FormData(); body.append('file', file); try { const response = await requestJson<ReportSummary & { report?: unknown }>('/reports', { method: 'POST', body }); return response } catch { return offlineReport } },
  async getReport(id) { try { return await requestJson<ReportSummary>(`/reports/${encodeURIComponent(id)}`) } catch { return { ...offlineReport, id } } },
  async validateUpload(file) { const ext = file.name.toLowerCase().split('.').pop(); const ok = ['pdf', 'jpg', 'jpeg', 'png'].includes(ext ?? ''); return { accepted: ok, code: ok ? 'ok' : 'unsupported-format', message: ok ? 'Supported laboratory report format.' : 'Choose a PDF, JPG, or PNG laboratory report.', supportedFormats: ['PDF', 'JPG', 'PNG'] } },
  async generateDoctorBrief(request) { try { return await requestJson<DoctorBriefResponse>(`/reports/${encodeURIComponent(request.reportId)}/doctor-brief`, { method: 'POST', body: JSON.stringify(request) }) } catch { return { markers: request.selectedMarkerIds, questions: request.selectedQuestions, disclaimer: 'Educational information only. HealthDecode does not diagnose conditions or recommend treatment.' } } },
  async askQuestion(reportId, question) { try { return await requestJson<{ answer: string; disclaimer?: string }>(`/reports/${encodeURIComponent(reportId)}/questions`, { method: 'POST', body: JSON.stringify({ question }) }) } catch { return { answer: 'Use this as a prompt to discuss the displayed result, its laboratory-supplied reference range, your symptoms, and your history with a qualified healthcare professional.', disclaimer: 'Educational information only. HealthDecode does not diagnose conditions or recommend treatment.' } } },
}
