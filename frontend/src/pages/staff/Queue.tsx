import { useQuery } from '@tanstack/react-query'
import { ArrowDownWideNarrow, ChevronLeft, ChevronRight, Clock, Coffee, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { StatusBadge, TriageBadge } from '../../components/Badges'
import { Button, Card, EmptyState, Skeleton, cn } from '../../components/ui'
import { api, type QueueItem, type Triage } from '../../lib/api'
import { addDays, formatDateLong, formatTime, isoDate } from '../../lib/format'
import { useClinic, useMediaQuery } from '../../lib/hooks'
import { PatientDetail } from './PatientDetail'
import { StatusActions } from './StatusActions'

type Filter = 'all' | 'waiting' | 'room' | 'finished'
type Sort = 'time' | 'priority'

const TRIAGE_RANK: Record<Triage, number> = { URGENT: 0, SOON: 1, ROUTINE: 2 }
const isActive = (i: QueueItem) => i.status === 'BOOKED' || i.status === 'CHECKED_IN' || i.status === 'IN_CONSULTATION'

export default function Queue() {
  const clinic = useClinic()
  const today = clinic.data?.today ?? isoDate()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const wide = useMediaQuery('(min-width: 768px)')

  const date = params.get('date') ?? today
  const doctorId = params.get('doctor') ? Number(params.get('doctor')) : undefined
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('time')
  const [selected, setSelected] = useState<number | null>(null)

  const doctors = useQuery({ queryKey: ['staff-doctors'], queryFn: api.staffDoctors })
  const queue = useQuery({
    queryKey: ['queue', date, doctorId],
    queryFn: () => api.queue(date, doctorId),
    refetchInterval: 60_000, // safety net; the live stream normally triggers refreshes
  })

  const setParam = (key: string, value?: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const items = useMemo(() => {
    let list = queue.data?.items ?? []
    if (filter === 'waiting') list = list.filter((i) => i.status === 'BOOKED' || i.status === 'CHECKED_IN')
    if (filter === 'room') list = list.filter((i) => i.status === 'IN_CONSULTATION')
    if (filter === 'finished') list = list.filter((i) => i.status === 'DONE' || i.status === 'NO_SHOW')
    if (sort === 'priority') {
      list = [...list].sort((a, b) => {
        const act = Number(isActive(b)) - Number(isActive(a))
        if (act) return act
        const tr = TRIAGE_RANK[a.triage ?? 'ROUTINE'] - TRIAGE_RANK[b.triage ?? 'ROUTINE']
        return tr || a.slotStart.localeCompare(b.slotStart)
      })
    }
    return list
  }, [queue.data, filter, sort])

  // A walk-in was just added (or a link pointed at a patient): open it
  const selectedParam = params.get('selected')
  useEffect(() => {
    if (!selectedParam) return
    if (wide) setSelected(Number(selectedParam))
    else navigate(`/staff/appointments/${selectedParam}`)
    setParam('selected', undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedParam])

  // Desktop: open the first active patient so the panel is never empty
  useEffect(() => {
    if (wide && selected === null && queue.data?.items.length) {
      const first = queue.data.items.find(isActive) ?? queue.data.items[0]
      setSelected(first.id)
    }
  }, [wide, selected, queue.data])

  const open = (i: QueueItem) => (wide ? setSelected(i.id) : navigate(`/staff/appointments/${i.id}`))
  const c = queue.data?.counts

  return (
    <div className="mx-auto max-w-[1400px] p-4 sm:p-6">
      {/* ---------- header ---------- */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-extrabold text-sage-900 sm:text-3xl">{date === today ? 'Today’s queue' : 'Queue'}</h1>
          <p className="text-sm text-stone">{formatDateLong(date)}</p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1">
          <IconBtn label="Previous day" onClick={() => setParam('date', addDays(date, -1))}>
            <ChevronLeft className="size-5" />
          </IconBtn>
          <button
            onClick={() => setParam('date', undefined)}
            className={cn('h-9 rounded-lg px-3 text-sm font-semibold', date === today ? 'bg-sage-700 text-white' : 'hover:bg-sage-50')}
          >
            Today
          </button>
          <IconBtn label="Next day" onClick={() => setParam('date', addDays(date, 1))}>
            <ChevronRight className="size-5" />
          </IconBtn>
        </div>
      </div>

      {/* ---------- doctor filter ---------- */}
      <div className="scrollbar-none -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Doctor">
        <Chip active={!doctorId} onClick={() => setParam('doctor', undefined)}>
          All doctors
        </Chip>
        {doctors.data?.map((d) => (
          <Chip key={d.id} active={doctorId === d.id} onClick={() => setParam('doctor', String(d.id))}>
            {d.name.replace(/^Dr\.?\s*/, 'Dr. ')}
            <span className={cn('ml-1 font-normal', doctorId === d.id ? 'text-sage-100' : 'text-stone')}>· {d.speciality}</span>
          </Chip>
        ))}
      </div>

      {/* ---------- counters ---------- */}
      <div className="scrollbar-none -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-6">
        <Counter label="Booked today" value={c?.total} />
        <Counter label="Waiting" value={c?.waiting} dot="bg-waiting" onClick={() => setFilter('waiting')} active={filter === 'waiting'} />
        <Counter label="In consultation" value={c?.inConsultation} dot="bg-consult" onClick={() => setFilter('room')} active={filter === 'room'} />
        <Counter label="Done" value={c?.done} dot="bg-done" onClick={() => setFilter('finished')} active={filter === 'finished'} />
        <Counter label="No-show" value={c?.noShow} dot="bg-noshow" onClick={() => setFilter('finished')} active={false} />
        <Counter label="Urgent waiting" value={c?.urgent} tone={c?.urgent ? 'urgent' : undefined} onClick={() => setSort('priority')} active={false} />
      </div>

      {/* ---------- list + panel ---------- */}
      <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px] 2xl:grid-cols-[minmax(0,1fr)_480px]">
        <section aria-label="Patients" className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(
              [
                ['all', 'All'],
                ['waiting', 'Waiting'],
                ['room', 'In room'],
                ['finished', 'Finished'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={cn('h-9 rounded-full px-3.5 text-sm font-semibold', filter === k ? 'bg-ink text-white' : 'text-stone hover:bg-white')}
              >
                {label}
              </button>
            ))}
            <button
              onClick={() => setSort(sort === 'time' ? 'priority' : 'time')}
              className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-sm font-semibold text-stone hover:text-ink"
              aria-label={`Sort by ${sort === 'time' ? 'priority' : 'time'}`}
            >
              {sort === 'time' ? <Clock className="size-4" /> : <ArrowDownWideNarrow className="size-4" />}
              {sort === 'time' ? 'By time' : 'Urgent first'}
            </button>
          </div>

          {queue.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-24" />
              ))}
            </div>
          ) : queue.isError ? (
            <Card>
              <EmptyState title="Couldn’t load the queue" text="Check your connection." action={<Button onClick={() => queue.refetch()}>Try again</Button>} />
            </Card>
          ) : items.length === 0 ? (
            <Card>
              <EmptyState
                icon={<Coffee />}
                title={filter === 'all' ? 'No patients yet' : 'Nobody here right now'}
                text={filter === 'all' ? 'Bookings and walk-ins will appear here the moment they happen.' : undefined}
              />
            </Card>
          ) : (
            <ul className="space-y-2">
              {items.map((i) => (
                <QueueRow key={i.id} item={i} showDoctor={!doctorId} selected={wide && selected === i.id} onOpen={() => open(i)} />
              ))}
            </ul>
          )}
        </section>

        {/* desktop / tablet panel */}
        <aside className="hidden md:block" aria-label="Patient details">
          <div className="sticky top-6 max-h-[calc(100dvh-3rem)] overflow-y-auto pb-6">
            {selected ? (
              <PatientDetail id={selected} onClose={() => setSelected(null)} />
            ) : (
              <Card>
                <EmptyState icon={<Sparkles />} title="Select a patient" text="Their AI summary, notes and history appear here." />
              </Card>
            )}
          </div>
        </aside>
      </div>

    </div>
  )
}

// ----------------------------------------------------------------------------

function QueueRow({ item, showDoctor, selected, onOpen }: { item: QueueItem; showDoctor: boolean; selected: boolean; onOpen: () => void }) {
  const urgent = item.triage === 'URGENT' && isActive(item)
  const faded = item.status === 'DONE' || item.status === 'NO_SHOW'
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
        aria-current={selected || undefined}
        className={cn(
          'relative flex cursor-pointer items-center gap-3 overflow-hidden rounded-2xl border bg-white p-3 pl-4 transition-all sm:gap-4 sm:p-4 sm:pl-5',
          selected ? 'border-sage-700 ring-2 ring-sage-700/15' : 'border-line hover:border-sage-300 hover:shadow-(--shadow-card)',
          faded && 'opacity-60',
          item.status === 'IN_CONSULTATION' && 'bg-consult-soft/40',
        )}
      >
        {urgent && <span className="absolute inset-y-0 left-0 w-1.5 bg-urgent" aria-hidden />}
        <div className="w-16 shrink-0 text-center">
          <p className="font-display text-xl font-extrabold leading-none text-sage-800 tabular-nums">#{item.tokenNo}</p>
          <p className="mt-1 whitespace-nowrap text-[11px] font-semibold text-stone tabular-nums">{formatTime(item.slotStart)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="truncate font-semibold">{item.patient.name}</p>
            {item.patient.age !== undefined && item.patient.age !== null && (
              <span className="text-xs text-stone">
                {item.patient.age}
                {item.patient.gender ? item.patient.gender[0] : ''}
              </span>
            )}
            {item.walkIn && <span className="rounded bg-clay-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-clay-700">Walk-in</span>}
            <TriageBadge triage={item.triage} />
          </div>
          <p className="mt-0.5 line-clamp-1 text-sm text-stone">
            {item.summaryStatus === 'PENDING' ? (
              <span className="inline-flex items-center gap-1 italic">
                <Sparkles className="size-3.5 animate-pulse text-clay-500" /> Summarising…
              </span>
            ) : (
              item.oneLiner ?? item.reason
            )}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <StatusBadge status={item.status} />
            {showDoctor && <span className="truncate text-xs text-stone">{item.doctor.name}</span>}
          </div>
        </div>
        <StatusActions item={item} compact className="hidden sm:inline-flex" />
      </div>
    </li>
  )
}

function Counter({
  label,
  value,
  dot,
  tone,
  onClick,
  active,
}: {
  label: string
  value?: number
  dot?: string
  tone?: 'urgent'
  onClick?: () => void
  active?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={!onClick}
      className={cn(
        'min-w-[120px] shrink-0 rounded-2xl border p-3 text-left transition-colors sm:min-w-0',
        tone === 'urgent' ? 'border-urgent/30 bg-urgent-soft' : 'border-line bg-white',
        active && 'ring-2 ring-sage-700/20',
        onClick && 'hover:border-sage-300',
        'disabled:cursor-default',
      )}
    >
      <p className={cn('flex items-center gap-1.5 text-xs font-semibold', tone === 'urgent' ? 'text-urgent' : 'text-stone')}>
        {dot && <span className={cn('size-2 rounded-full', dot)} />}
        {label}
      </p>
      <p className={cn('mt-1 font-display text-2xl font-extrabold tabular-nums', tone === 'urgent' ? 'text-urgent' : 'text-ink')}>
        {value ?? '–'}
      </p>
    </button>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-10 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors',
        active ? 'border-sage-700 bg-sage-700 text-white' : 'border-line bg-white text-ink hover:bg-sage-50',
      )}
    >
      {children}
    </button>
  )
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} className="grid size-9 place-items-center rounded-lg text-stone hover:bg-sage-50 hover:text-ink">
      {children}
    </button>
  )
}
