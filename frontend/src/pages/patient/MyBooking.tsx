import { useQuery } from '@tanstack/react-query'
import { DoorOpen, Search, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Button, Card, Field, Input, Notice, Skeleton } from '../../components/ui'
import { ApiError, api, type Booking } from '../../lib/api'
import { isValidPhone, normalisePhone } from '../../lib/format'
import { useClinic } from '../../lib/hooks'
import { KEYS, load, save, type SavedBooking } from '../../lib/storage'
import { BookingView } from './BookingView'

export default function MyBooking() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const saved = load<SavedBooking | null>(KEYS.lastBooking, null)
  const urlCode = params.get('code') ?? ''
  const knownPhone = saved && (!urlCode || saved.code === urlCode) ? saved.phone : ''

  const [code, setCode] = useState(urlCode || saved?.code || '')
  const [phone, setPhone] = useState(knownPhone)
  const [lookup, setLookup] = useState<{ code: string; phone: string } | null>(
    (urlCode || saved?.code) && knownPhone ? { code: urlCode || saved!.code, phone: knownPhone } : null,
  )
  const [phoneError, setPhoneError] = useState<string>()
  const clinic = useClinic()

  const booking = useQuery({
    queryKey: ['booking', lookup?.code],
    queryFn: () => api.booking(lookup!.code, lookup!.phone),
    enabled: !!lookup,
    refetchInterval: 20_000, // live queue position
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!isValidPhone(phone)) {
      setPhoneError(t('book.errors.phone'))
      return
    }
    setPhoneError(undefined)
    const c = code.trim().toUpperCase()
    const p = normalisePhone(phone)
    setLookup({ code: c, phone: p })
    setParams({ code: c }, { replace: true })
    save(KEYS.lastBooking, { code: c, phone: p })
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-[1fr_1.1fr] md:items-start">
      <div>
        <h1 className="text-3xl font-extrabold text-sage-900">{t('my.title')}</h1>
        <p className="mt-1 text-stone">{t('my.subtitle')}</p>
        <Card className="mt-5 p-4 sm:p-5">
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label={t('my.code')}>
              {(id) => (
                <Input
                  id={id}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder={t('my.codePh')}
                  className="font-mono tracking-wider"
                  autoCapitalize="characters"
                  required
                />
              )}
            </Field>
            <Field label={t('book.phone')} error={phoneError}>
              {(id, d) => (
                <Input
                  id={id}
                  aria-describedby={d}
                  invalid={!!phoneError}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t('book.phonePh')}
                  inputMode="numeric"
                  autoComplete="tel-national"
                />
              )}
            </Field>
            <Button type="submit" block size="lg" icon={<Search className="size-5" />} loading={booking.isFetching && !booking.data}>
              {t('my.find')}
            </Button>
          </form>
        </Card>
      </div>

      <div className="space-y-4">
        {booking.isLoading && <Skeleton className="h-80 rounded-(--radius-card)" />}
        {booking.isError && (
          <Notice tone="error">
            {booking.error instanceof ApiError && booking.error.status === 404 ? t('my.notFound') : t('errors.network')}
          </Notice>
        )}
        {booking.data && lookup && (
          <>
            <QueuePanel booking={booking.data} />
            <BookingView booking={booking.data} phone={lookup.phone} clinic={clinic.data} />
          </>
        )}
      </div>
    </div>
  )
}

function QueuePanel({ booking }: { booking: Booking }) {
  const { t } = useTranslation()
  const q = booking.queue
  if (!q || booking.status === 'CANCELLED' || booking.status === 'DONE' || booking.status === 'NO_SHOW') return null
  if (!q.today) return <Notice tone="info">{t('my.notToday')}</Notice>

  if (booking.status === 'IN_CONSULTATION' || q.position === 0) {
    return (
      <Card className="flex items-center gap-4 border-consult/30 bg-consult-soft p-5">
        <DoorOpen className="size-9 text-consult" aria-hidden />
        <p className="font-display text-xl font-bold text-[#4b3290]">{t('my.yourTurn')}</p>
      </Card>
    )
  }

  return (
    <Card className="flex items-center gap-5 p-5" aria-live="polite">
      <div className="grid size-20 shrink-0 place-items-center rounded-3xl bg-clay-600 text-white">
        <span className="font-display text-4xl font-extrabold tabular-nums">{q.position}</span>
      </div>
      <div>
        <p className="text-sm text-stone">
          {t('my.youAre')} <span className="font-bold text-ink">#{q.position}</span> {t('my.inLine')}
        </p>
        {q.estimatedWaitMinutes !== undefined && (
          <p className="font-display text-xl font-bold text-ink">{t('my.wait', { n: q.estimatedWaitMinutes })}</p>
        )}
        <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-stone">
          <Users className="size-3.5" aria-hidden /> {t('my.updated')}
        </p>
      </div>
    </Card>
  )
}
