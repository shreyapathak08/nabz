import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Clock, FileText, History, NotebookPen, Phone, Save, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AiSummaryCard } from '../../components/AiSummaryCard'
import { StatusBadge, TriageBadge } from '../../components/Badges'
import { useToast } from '../../components/Toast'
import { Button, Card, EmptyState, Skeleton, Textarea } from '../../components/ui'
import { ApiError, api } from '../../lib/api'
import { formatDateLong, formatTime } from '../../lib/format'
import { StatusActions } from './StatusActions'

/** Full-screen page on phones. */
export function PatientDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  return (
    <div className="mx-auto max-w-2xl p-4">
      <button onClick={() => navigate('/staff')} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-sage-700">
        <ArrowLeft className="size-4" /> Queue
      </button>
      <PatientDetail id={Number(id)} />
    </div>
  )
}

/** Patient panel: who, AI summary, original notes, consultation notes, past visits. */
export function PatientDetail({ id, onClose }: { id: number; onClose?: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const detail = useQuery({
    queryKey: ['appointment', id],
    queryFn: () => api.appointment(id),
    // keep polling while the summary is being written, in case the live stream is down
    refetchInterval: (q) => (q.state.data?.item.summaryStatus === 'PENDING' ? 3000 : false),
  })
  const [notes, setNotes] = useState('')
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (detail.data && !dirty) setNotes(detail.data.consultationNotes ?? '')
  }, [detail.data, dirty])
  useEffect(() => setDirty(false), [id])

  const saveNotes = useMutation({
    mutationFn: () => api.saveNotes(id, notes),
    onSuccess: (d) => {
      qc.setQueryData(['appointment', id], d)
      qc.invalidateQueries({ queryKey: ['queue'] })
      setDirty(false)
      toast('Notes saved — updating summary', 'success')
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : 'Could not save notes', 'error'),
  })

  const retry = useMutation({
    mutationFn: () => api.resummarise(id),
    onSuccess: (d) => qc.setQueryData(['appointment', id], d),
  })

  if (detail.isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-56" />
        <Skeleton className="h-32" />
      </div>
    )
  }
  if (detail.isError || !detail.data) {
    return <EmptyState title="Couldn’t load this patient" action={<Button onClick={() => detail.refetch()}>Try again</Button>} />
  }

  const { item, summary, history } = detail.data
  const p = item.patient

  return (
    <div className="space-y-4">
      {/* who */}
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sage-700 font-display text-lg font-extrabold text-white">
            #{item.tokenNo}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-xl font-bold">{p.name}</h2>
              <TriageBadge triage={item.triage} />
            </div>
            <p className="text-sm text-stone">
              {[p.age !== undefined && p.age !== null ? `${p.age} yrs` : null, p.gender].filter(Boolean).join(' · ') || 'Age/gender not given'}
              {item.walkIn && <span className="ml-2 rounded bg-clay-50 px-1.5 py-0.5 text-xs font-semibold text-clay-700">Walk-in</span>}
            </p>
          </div>
          {onClose && (
            <button onClick={onClose} className="grid size-9 place-items-center rounded-full text-stone hover:bg-sage-50" aria-label="Close panel">
              <X className="size-5" />
            </button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-stone">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-4" /> {formatTime(item.slotStart)} · {item.doctor.name}
          </span>
          <a href={`tel:+91${p.phone}`} className="inline-flex items-center gap-1.5 font-semibold text-sage-700">
            <Phone className="size-4" /> {p.phone}
          </a>
          <StatusBadge status={item.status} />
        </div>
        <StatusActions item={item} className="mt-4" />
      </Card>

      {/* AI */}
      <AiSummaryCard summary={summary} status={item.summaryStatus} onRetry={() => retry.mutate()} retrying={retry.isPending} />

      {/* original words */}
      <Card className="p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <FileText className="size-4 text-sage-600" /> Patient’s own words
        </h3>
        <p className="mt-2 whitespace-pre-wrap rounded-xl bg-cream px-3.5 py-3 text-[15px] leading-relaxed">{item.reason}</p>
      </Card>

      {/* consultation notes */}
      <Card className="p-4">
        <label htmlFor={`notes-${id}`} className="flex items-center gap-2 text-sm font-bold">
          <NotebookPen className="size-4 text-sage-600" /> Consultation notes
        </label>
        <Textarea
          id={`notes-${id}`}
          className="mt-2"
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value)
            setDirty(true)
          }}
          placeholder="Findings, advice, medicines, follow-up… Saving updates the summary."
          maxLength={4000}
        />
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-xs text-stone">{dirty ? 'Unsaved changes' : ' '}</p>
          <Button onClick={() => saveNotes.mutate()} disabled={!dirty} loading={saveNotes.isPending} icon={<Save className="size-4" />}>
            Save notes
          </Button>
        </div>
      </Card>

      {/* history */}
      <Card className="p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold">
          <History className="size-4 text-sage-600" /> Past visits
        </h3>
        {history.length === 0 ? (
          <p className="mt-2 text-sm text-stone">First visit to the clinic.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {history.map((v) => (
              <li key={v.id} className="py-2.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold">{formatDateLong(v.slotStart)}</span>
                  <StatusBadge status={v.status} />
                </div>
                <p className="text-sm text-stone">
                  {v.doctorName} — {v.oneLiner}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
