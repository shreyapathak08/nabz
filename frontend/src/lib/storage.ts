/*
 * Browser storage can be unavailable (private mode, embedded views), so every access is guarded.
 * Only light conveniences live here: the returning patient's details on this device,
 * their last booking, the chosen language and the staff session.
 */

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function save(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable – the app still works, it just won't remember */
  }
}

export const KEYS = {
  patient: 'nabz.patient',
  lastBooking: 'nabz.lastBooking',
  lang: 'nabz.lang',
  session: 'nabz.session',
} as const

export interface SavedPatient {
  name: string
  phone: string
  age?: number
  gender?: string
}

export interface SavedBooking {
  code: string
  phone: string
}
