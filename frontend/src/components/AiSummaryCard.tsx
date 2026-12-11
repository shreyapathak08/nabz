import { CircleAlert, FileText, Pill, RefreshCw, ShieldAlert, Sparkles, Stethoscope, Timer, ListChecks } from 'lucide-react'
import type { NoteSummary, SummaryStatus } from '../lib/api'
import { TriageBadge } from './Badges'
import { Button, Skeleton, cn } from './ui'

/**
 * The AI summary, laid out the way a doctor scans: allergies and red flags first,
 * then complaint, duration, medicines and follow-ups. Always labelled as AI output.
 */
export function AiSummaryCard({
  summary,
  status,
  onRetry,
  retrying,
}: {
  summary?: NoteSummary
  status: SummaryStatus
  onRetry?: () => void
  retrying?: boolean
}) {
  if (status === 'PENDING') {
    return (
      <section className="rounded-2xl border border-sage-200 bg-sage-50/60 p-4" aria-busy>
        <Header status={status} />
        <div className="mt-3 space-y-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <p className="mt-3 text-xs text-stone">Summarising the notes…</p>
      </section>
    )
  }

  if (!summary) {
    return (
      <section className="rounded-2xl border border-line bg-white p-4">
        <Header status={status} />
        <p className="mt-2 text-sm text-stone">
          Summary unavailable right now — please read the original notes below.
        </p>
        {onRetry && (
          <Button size="sm" variant="secondary" className="mt-3" onClick={onRetry} loading={retrying} icon={<RefreshCw className="size-4" />}>
            Try again
          </Button>
        )}
      </section>
    )
  }

  return (
    <section className="rounded-2xl border border-sage-200 bg-gradient-to-b from-sage-50 to-white p-4">
      <Header status={status} triage={summary} onRetry={onRetry} retrying={retrying} />

      {summary.allergies.length > 0 && (
        <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-urgent-soft px-3.5 py-2.5 text-[#8a1c1c]">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="text-sm">
            <span className="font-bold">Allergies: </span>
            {summary.allergies.join(', ')}
          </p>
        </div>
      )}

      {summary.redFlags.length > 0 && (
        <div className="mt-2 flex items-start gap-2.5 rounded-xl border border-urgent/30 bg-white px-3.5 py-2.5 text-[#8a1c1c]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p className="text-sm">
            <span className="font-bold">Red flags: </span>
            {summary.redFlags.join(', ')}
          </p>
        </div>
      )}

      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        <Row icon={<Stethoscope />} label="Chief complaint" wide>
          {summary.chiefComplaint || 'Not mentioned'}
        </Row>
        <Row icon={<Timer />} label="Duration">
          {summary.duration || 'Not mentioned'}
        </Row>
        <Row icon={<FileText />} label="Symptoms">
          {summary.symptoms.length ? summary.symptoms.join(', ') : 'Not mentioned'}
        </Row>
        <Row icon={<Pill />} label="Current medicines">
          {summary.medications.length ? summary.medications.join(', ') : 'None mentioned'}
        </Row>
        <Row icon={<ListChecks />} label="Follow-ups">
          {summary.followUps.length ? summary.followUps.join('; ') : 'None noted'}
        </Row>
      </dl>

      <p className="mt-3 rounded-lg bg-white/70 px-3 py-2 text-xs text-stone">
        <span className="font-semibold text-ink">Why {summary.triage.toLowerCase()}:</span> {summary.triageReason}
      </p>
    </section>
  )
}

function Header({
  status,
  triage,
  onRetry,
  retrying,
}: {
  status: SummaryStatus
  triage?: NoteSummary
  onRetry?: () => void
  retrying?: boolean
}) {
  const label =
    status === 'AI' ? 'AI summary' : status === 'BASIC' ? 'Quick summary (keyword-based)' : status === 'PENDING' ? 'AI summary' : 'Summary'
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-sage-800">
        <Sparkles className="size-4 text-clay-500" aria-hidden />
        {label}
      </span>
      {triage && <TriageBadge triage={triage.triage} />}
      <span className="ml-auto inline-flex items-center gap-2">
        <span className="rounded-full border border-line bg-white px-2 py-0.5 text-[11px] font-medium text-stone">
          {status === 'BASIC' ? 'Automated' : 'AI-generated'} · verify with notes
        </span>
        {onRetry && status !== 'PENDING' && (
          <button
            onClick={onRetry}
            disabled={retrying}
            className="grid size-7 place-items-center rounded-full text-stone hover:bg-sage-100"
            aria-label="Regenerate summary"
            title="Regenerate summary"
          >
            <RefreshCw className={cn('size-3.5', retrying && 'animate-spin')} />
          </button>
        )}
      </span>
    </div>
  )
}

function Row({ icon, label, children, wide }: { icon: React.ReactNode; label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn('flex gap-2.5', wide && 'sm:col-span-2')}>
      <span className="mt-0.5 text-sage-600 [&>svg]:size-4" aria-hidden>
        {icon}
      </span>
      <div>
        <dt className="text-[11px] font-semibold uppercase tracking-wide text-stone">{label}</dt>
        <dd className="text-sm text-ink">{children}</dd>
      </div>
    </div>
  )
}
