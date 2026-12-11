/* Typed client for the Nabz Spring Boot API. */

export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8080').replace(/\/$/, '')

// ---------------------------------------------------------------- types

export type SlotState = 'AVAILABLE' | 'BOOKED' | 'HELD' | 'PAST'
export type AppointmentStatus = 'BOOKED' | 'CHECKED_IN' | 'IN_CONSULTATION' | 'DONE' | 'NO_SHOW' | 'CANCELLED'
export type Triage = 'ROUTINE' | 'SOON' | 'URGENT'
export type SummaryStatus = 'PENDING' | 'AI' | 'BASIC' | 'FAILED'

export interface Clinic {
  name: string
  address: string
  phone: string
  hours: string
  timezone: string
  today: string
  holdMinutes: number
  bookingWindowDays: number
}

export interface Doctor {
  id: number
  name: string
  speciality: string
  feeInr: number
  slotMinutes: number
  initials: string
  workDays: number[]
  nextAvailable?: string
}

export interface Slot {
  start: string
  end: string
  tokenNo: number
  state: SlotState
}

export interface DaySlots {
  doctorId: number
  date: string
  working: boolean
  slots: Slot[]
}

export interface Hold {
  holdToken: string
  doctorId: number
  slotStart: string
  expiresAt: string
  secondsLeft: number
}

export interface DoctorRef {
  id: number
  name: string
  speciality: string
}

export interface Booking {
  code: string
  status: AppointmentStatus
  tokenNo: number
  slotStart: string
  slotEnd: string
  doctor: DoctorRef
  patientName: string
  phoneMasked: string
  reason: string
  queue?: { position?: number; estimatedWaitMinutes?: number; today: boolean }
}

export interface PatientDetails {
  name: string
  phone: string
  age?: number
  gender?: string
  reason: string
}

export interface Session {
  token: string
  expiresAt: string
  name: string
  email: string
}

export interface QueueItem {
  id: number
  code: string
  tokenNo: number
  slotStart: string
  status: AppointmentStatus
  walkIn: boolean
  patient: { id: number; name: string; phone: string; age?: number; gender?: string }
  doctor: DoctorRef
  reason: string
  oneLiner?: string
  triage?: Triage
  summaryStatus: SummaryStatus
}

export interface QueueData {
  date: string
  counts: { total: number; waiting: number; inConsultation: number; done: number; noShow: number; urgent: number }
  items: QueueItem[]
}

export interface NoteSummary {
  oneLiner: string
  chiefComplaint: string
  symptoms: string[]
  duration?: string
  medications: string[]
  allergies: string[]
  redFlags: string[]
  followUps: string[]
  triage: Triage
  triageReason: string
}

export interface Visit {
  id: number
  code: string
  slotStart: string
  doctorName: string
  status: AppointmentStatus
  oneLiner?: string
}

export interface AppointmentDetail {
  item: QueueItem
  consultationNotes?: string
  summary?: NoteSummary
  history: Visit[]
}

// ---------------------------------------------------------------- errors

export class ApiError extends Error {
  status: number
  code: string
  details: string[]
  constructor(status: number, code: string, message: string, details: string[] = []) {
    super(message)
    this.status = status
    this.code = code
    this.details = details
  }
}

// ---------------------------------------------------------------- transport

let authToken: string | null = null
let onUnauthorized: (() => void) | null = null

export function setAuthToken(token: string | null) {
  authToken = token
}

export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (authToken && path.startsWith('/api/staff')) headers.Authorization = `Bearer ${authToken}`

  let res: Response
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Can’t reach the clinic server. Check your connection and try again.')
  }

  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && path.startsWith('/api/staff')) onUnauthorized?.()
    throw new ApiError(
      res.status,
      data?.code ?? 'ERROR',
      data?.message ?? 'Something went wrong. Please try again.',
      data?.details ?? [],
    )
  }
  return data as T
}

const enc = encodeURIComponent

// ---------------------------------------------------------------- endpoints

export const api = {
  clinic: () => request<Clinic>('GET', '/api/public/clinic'),
  doctors: () => request<Doctor[]>('GET', '/api/public/doctors'),
  slots: (doctorId: number, date: string) =>
    request<DaySlots>('GET', `/api/public/doctors/${doctorId}/slots?date=${date}`),
  hold: (doctorId: number, slotStart: string, releaseToken?: string) =>
    request<Hold>('POST', '/api/public/holds', { doctorId, slotStart, releaseToken }),
  releaseHold: (token: string) => request<void>('DELETE', `/api/public/holds/${token}`),
  book: (holdToken: string, details: PatientDetails) =>
    request<Booking>('POST', '/api/public/bookings', { holdToken, ...details }),
  booking: (code: string, phone: string) =>
    request<Booking>('GET', `/api/public/bookings/${enc(code)}?phone=${enc(phone)}`),
  cancel: (code: string, phone: string) =>
    request<Booking>('POST', `/api/public/bookings/${enc(code)}/cancel`, { phone }),
  reschedule: (code: string, phone: string, holdToken: string) =>
    request<Booking>('POST', `/api/public/bookings/${enc(code)}/reschedule`, { phone, holdToken }),

  login: (email: string, password: string) => request<Session>('POST', '/api/auth/login', { email, password }),

  staffDoctors: () => request<Doctor[]>('GET', '/api/staff/doctors'),
  queue: (date: string, doctorId?: number) =>
    request<QueueData>('GET', `/api/staff/queue?date=${date}${doctorId ? `&doctorId=${doctorId}` : ''}`),
  appointment: (id: number) => request<AppointmentDetail>('GET', `/api/staff/appointments/${id}`),
  setStatus: (id: number, status: AppointmentStatus) =>
    request<QueueItem>('PATCH', `/api/staff/appointments/${id}/status`, { status }),
  saveNotes: (id: number, notes: string) =>
    request<AppointmentDetail>('PUT', `/api/staff/appointments/${id}/notes`, { notes }),
  resummarise: (id: number) => request<AppointmentDetail>('POST', `/api/staff/appointments/${id}/summarise`),
  walkIn: (doctorId: number, details: PatientDetails) =>
    request<QueueItem>('POST', '/api/staff/walk-ins', { doctorId, ...details }),
  streamUrl: () => `${API_URL}/api/staff/stream?access_token=${enc(authToken ?? '')}`,
}
