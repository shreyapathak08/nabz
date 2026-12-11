import { CircleAlert, Clock3 } from 'lucide-react'
import type { AppointmentStatus, Triage } from '../lib/api'
import { cn } from './ui'

export const STATUS_META: Record<AppointmentStatus, { label: string; dot: string; chip: string }> = {
  BOOKED: { label: 'Waiting', dot: 'bg-waiting', chip: 'bg-waiting-soft text-[#7a5508]' },
  CHECKED_IN: { label: 'Checked in', dot: 'bg-waiting', chip: 'bg-waiting-soft text-[#7a5508]' },
  IN_CONSULTATION: { label: 'In consultation', dot: 'bg-consult', chip: 'bg-consult-soft text-[#4b3290]' },
  DONE: { label: 'Done', dot: 'bg-done', chip: 'bg-done-soft text-[#235a3c]' },
  NO_SHOW: { label: 'No-show', dot: 'bg-noshow', chip: 'bg-noshow-soft text-[#55554f]' },
  CANCELLED: { label: 'Cancelled', dot: 'bg-noshow', chip: 'bg-noshow-soft text-[#55554f]' },
}

export function StatusBadge({ status, label, className }: { status: AppointmentStatus; label?: string; className?: string }) {
  const m = STATUS_META[status]
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', m.chip, className)}>
      <span className={cn('size-1.5 rounded-full', m.dot)} aria-hidden />
      {label ?? m.label}
    </span>
  )
}

export const TRIAGE_META: Record<Triage, { label: string; chip: string }> = {
  URGENT: { label: 'Urgent', chip: 'bg-urgent text-white' },
  SOON: { label: 'See soon', chip: 'bg-clay-100 text-clay-700' },
  ROUTINE: { label: 'Routine', chip: 'bg-sage-50 text-sage-700' },
}

export function TriageBadge({ triage, className }: { triage?: Triage; className?: string }) {
  if (!triage) return null
  const m = TRIAGE_META[triage]
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide', m.chip, className)}
      title="AI-suggested priority — not a diagnosis"
    >
      {triage === 'URGENT' ? <CircleAlert className="size-3" aria-hidden /> : triage === 'SOON' ? <Clock3 className="size-3" aria-hidden /> : null}
      {m.label}
    </span>
  )
}

export function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      className={cn(
        'grid size-12 shrink-0 place-items-center rounded-2xl bg-clay-100 font-display text-base font-bold text-clay-700',
        className,
      )}
      aria-hidden
    >
      {initials}
    </span>
  )
}
