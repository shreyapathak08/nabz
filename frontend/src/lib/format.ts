/* Dates and times are always shown in the clinic's zone (IST), whatever the device's zone. */

export const CLINIC_TZ = 'Asia/Kolkata'

const locale = () => (document.documentElement.lang === 'hi' ? 'hi-IN' : 'en-IN')

/** YYYY-MM-DD for a Date, in IST. */
export function isoDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** Adds days to a YYYY-MM-DD string. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12))
  return dt.toISOString().slice(0, 10)
}

/** Noon UTC of a YYYY-MM-DD, safe for formatting the calendar date in any zone. */
function dateOnly(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

export function formatTime(iso: string): string {
  // Times stay in the familiar "11:30 AM" form in both languages
  return new Intl.DateTimeFormat('en-IN', { timeZone: CLINIC_TZ, hour: 'numeric', minute: '2-digit', hour12: true })
    .format(new Date(iso))
    .replace(/\s?(am|pm)$/i, (m) => m.toUpperCase())
}

export function formatDateLong(isoOrDate: string): string {
  const d = isoOrDate.length === 10 ? dateOnly(isoOrDate) : new Date(isoOrDate)
  return new Intl.DateTimeFormat(locale(), {
    timeZone: isoOrDate.length === 10 ? 'UTC' : CLINIC_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(d)
}

export function weekdayShort(date: string): string {
  return new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', weekday: 'short' }).format(dateOnly(date))
}

export function dayOfMonth(date: string): string {
  return String(dateOnly(date).getUTCDate())
}

export function monthShort(date: string): string {
  return new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', month: 'short' }).format(dateOnly(date))
}

/** ISO weekday (1 = Mon ... 7 = Sun) of a YYYY-MM-DD string. */
export function isoWeekday(date: string): number {
  const wd = dateOnly(date).getUTCDay()
  return wd === 0 ? 7 : wd
}

export function formatInr(n: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)
}

/** "Today", "Tomorrow" or the weekday, relative to the clinic's today. */
export function relativeDay(date: string, today: string, t: (k: string) => string): string {
  if (date === today) return t('common.today')
  if (date === addDays(today, 1)) return t('common.tomorrow')
  return weekdayShort(date)
}

export function mmss(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** Strips everything but digits and trims an Indian country code. */
export function normalisePhone(raw: string): string {
  let d = raw.replace(/\D/g, '')
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return d
}

export function isValidPhone(raw: string): boolean {
  return /^[6-9]\d{9}$/.test(normalisePhone(raw))
}
