import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, Check, Clock, Hourglass, IndianRupee, RefreshCw, Stethoscope } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Avatar } from '../../components/Badges'
import { useToast } from '../../components/Toast'
import { Button, Card, EmptyState, Field, Input, Notice, Segmented, Skeleton, Textarea, cn } from '../../components/ui'
import { ApiError, api, type Doctor, type Hold, type Slot } from '../../lib/api'
import {
  addDays,
  dayOfMonth,
  formatDateLong,
  formatInr,
  formatTime,
  isValidPhone,
  isoDate,
  isoWeekday,
  mmss,
  monthShort,
  normalisePhone,
  relativeDay,
} from '../../lib/format'
import { useClinic, useCountdown, useMediaQuery } from '../../lib/hooks'
import { KEYS, load, save, type SavedPatient } from '../../lib/storage'

type Step = 'doctor' | 'slot' | 'details'
type Gender = 'Female' | 'Male' | 'Other'

interface RescheduleState {
  reschedule?: { code: string; phone: string; doctorId: number }
}

export default function Book() {
  const { t } = useTranslation()
  const toast = useToast()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const isTablet = useMediaQuery('(min-width: 768px)')
  const clinic = useClinic()
  const today = clinic.data?.today ?? isoDate()
  const windowDays = clinic.data?.bookingWindowDays ?? 14
  const reschedule = (location.state as RescheduleState | null)?.reschedule

  const doctors = useQuery({ queryKey: ['doctors'], queryFn: api.doctors })
  const initialDoctor = Number(params.get('doctor')) || reschedule?.doctorId || null
  const [doctorId, setDoctorId] = useState<number | null>(initialDoctor)
  const [date, setDate] = useState<string | null>(null)
  const [step, setStep] = useState<Step>(initialDoctor ? 'slot' : 'doctor')
  const [hold, setHold] = useState<Hold | null>(null)
  const [holding, setHolding] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const holdRef = useRef<Hold | null>(null)
  holdRef.current = hold

  const doctor = doctors.data?.find((d) => d.id === doctorId) ?? null

  // Tablet & up show the doctor list and slots side by side, so pre-select the first doctor
  useEffect(() => {
    if (isTablet && !doctorId && doctors.data?.length) {
      setDoctorId(doctors.data[0].id)
      setStep('slot')
    }
  }, [isTablet, doctorId, doctors.data])

  // Default date: the doctor's next free day (or today)
  useEffect(() => {
    if (!doctor) return
    setDate(doctor.nextAvailable ? isoDate(new Date(doctor.nextAvailable)) : today)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctor?.id])

  // Release a held slot if the patient walks away from the page
  useEffect(
    () => () => {
      if (holdRef.current) api.releaseHold(holdRef.current.holdToken).catch(() => {})
    },
    [],
  )

  const slots = useQuery({
    queryKey: ['slots', doctorId, date],
    queryFn: () => api.slots(doctorId!, date!),
    enabled: !!doctorId && !!date,
    refetchInterval: 15_000,
  })

  const secondsLeft = useCountdown(hold?.expiresAt)
  useEffect(() => {
    if (hold && secondsLeft === 0) {
      setHold(null)
      setStep('slot')
      setNotice(t('book.holdExpired'))
      qc.invalidateQueries({ queryKey: ['slots'] })
    }
  }, [secondsLeft, hold, qc, t])

  const dates = useMemo(() => Array.from({ length: windowDays + 1 }, (_, i) => addDays(today, i)), [today, windowDays])

  function chooseDoctor(d: Doctor) {
    if (hold) {
      api.releaseHold(hold.holdToken).catch(() => {})
      setHold(null)
    }
    setDoctorId(d.id)
    setNotice(null)
    setStep('slot')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function chooseSlot(s: Slot) {
    if (!doctorId || s.state !== 'AVAILABLE' || holding) return
    setHolding(s.start)
    setNotice(null)
    try {
      const h = await api.hold(doctorId, s.start, hold?.holdToken)
      setHold(h)
      setStep('details')
      if (!isTablet) window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SLOT_TAKEN') toast(t('book.slotTaken'), 'error')
      else toast(e instanceof ApiError ? e.message : t('errors.generic'), 'error')
    } finally {
      setHolding(null)
      qc.invalidateQueries({ queryKey: ['slots', doctorId] })
    }
  }

  function backFromDetails() {
    if (hold) api.releaseHold(hold.holdToken).catch(() => {})
    setHold(null)
    setStep('slot')
    qc.invalidateQueries({ queryKey: ['slots', doctorId] })
  }

  const stepIndex = { doctor: 0, slot: 1, details: 2 }[step]

  return (
    <div>
      {/* ---------------- header + stepper ---------------- */}
      <div className="mb-5 flex items-center gap-3">
        {step !== 'doctor' && (
          <button
            onClick={() => (step === 'details' ? backFromDetails() : setStep('doctor'))}
            className={cn('grid size-10 place-items-center rounded-full border border-line bg-white', step === 'slot' && 'md:hidden', step === 'details' && 'lg:hidden')}
            aria-label={t('common.back')}
          >
            <ArrowLeft className="size-5" />
          </button>
        )}
        <h1 className="text-2xl font-extrabold text-sage-900 sm:text-3xl">
          {step === 'doctor' ? t('book.chooseDoctor') : step === 'slot' ? t('book.pickSlot') : t('book.yourDetails')}
        </h1>
      </div>

      <ol className="mb-6 flex items-center gap-2 lg:hidden" aria-label="Progress">
        {(['doctor', 'slot', 'details'] as const).map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span
              className={cn(
                'grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold',
                i < stepIndex ? 'bg-sage-700 text-white' : i === stepIndex ? 'bg-clay-600 text-white' : 'bg-sage-100 text-stone',
              )}
              aria-current={i === stepIndex ? 'step' : undefined}
            >
              {i < stepIndex ? <Check className="size-4" /> : i + 1}
            </span>
            <span className={cn('text-xs font-semibold', i === stepIndex ? 'text-ink' : 'text-stone')}>{t(`book.steps.${s}`)}</span>
            {i < 2 && <span className="h-px flex-1 bg-line" />}
          </li>
        ))}
      </ol>

      {reschedule && (
        <Notice tone="info" className="mb-5">
          {t('book.rescheduling', { code: reschedule.code })}
        </Notice>
      )}
      {notice && (
        <Notice tone="warn" className="mb-5">
          {notice}
        </Notice>
      )}

      <div className="grid gap-6 md:grid-cols-[280px_1fr] lg:grid-cols-[300px_1fr_360px]">
        {/* ---------------- doctors ---------------- */}
        <section className={cn(step === 'doctor' ? 'block' : 'hidden md:block')} aria-label={t('book.chooseDoctor')}>
          <div className="space-y-3 md:sticky md:top-24">
            {doctors.isLoading && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
            {doctors.isError && <RetryBox onRetry={() => doctors.refetch()} />}
            {doctors.data?.map((d) => (
              <DoctorCard key={d.id} doctor={d} active={d.id === doctorId} today={today} onClick={() => chooseDoctor(d)} />
            ))}
          </div>
        </section>

        {/* ---------------- date + slots ---------------- */}
        <section
          className={cn(step === 'slot' ? 'block' : step === 'details' ? 'hidden lg:block' : 'hidden md:block', 'min-w-0')}
          aria-label={t('book.pickSlot')}
        >
          {!doctor ? (
            <Card className="p-6">
              <EmptyState icon={<Stethoscope />} title={t('book.chooseDoctor')} />
            </Card>
          ) : (
            <Card className="p-4 sm:p-5">
              <DateStrip dates={dates} value={date} onChange={(d) => setDate(d)} doctor={doctor} today={today} />
              <div className="mt-5">
                {slots.isLoading || !date ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <Skeleton key={i} className="h-12" />
                    ))}
                  </div>
                ) : slots.isError ? (
                  <RetryBox onRetry={() => slots.refetch()} />
                ) : !slots.data?.working ? (
                  <EmptyState icon={<CalendarDays />} title={t('book.notWorking', { name: doctor.name })} />
                ) : (
                  <SlotGrid
                    slots={slots.data.slots}
                    heldByMe={hold?.slotStart}
                    pending={holding}
                    onPick={chooseSlot}
                  />
                )}
              </div>
              <Legend />
            </Card>
          )}
        </section>

        {/* ---------------- details / summary ---------------- */}
        <section className={cn(step === 'details' ? 'block' : 'hidden lg:block', 'md:col-span-2 lg:col-span-1')}>
          <div className="space-y-4 lg:sticky lg:top-24">
            <SummaryCard doctor={doctor} hold={hold} secondsLeft={secondsLeft} />
            {hold && doctor ? (
              <DetailsForm
                key={hold.holdToken}
                hold={hold}
                reschedule={reschedule}
                onDone={(code) => navigate(`/booking/${code}`, { replace: true })}
                onHoldLost={(msg) => {
                  setHold(null)
                  setStep('slot')
                  setNotice(msg)
                  qc.invalidateQueries({ queryKey: ['slots'] })
                }}
              />
            ) : (
              <p className="hidden px-1 text-sm text-stone lg:block">{t('book.pickToSee')}</p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

// =====================================================================================

function DoctorCard({ doctor, active, today, onClick }: { doctor: Doctor; active: boolean; today: string; onClick: () => void }) {
  const { t } = useTranslation()
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'flex w-full items-center gap-3.5 rounded-(--radius-card) border bg-white p-4 text-left transition-all',
        active ? 'border-sage-700 ring-2 ring-sage-700/15 shadow-(--shadow-card)' : 'border-line hover:border-sage-300',
      )}
    >
      <Avatar initials={doctor.initials} className={active ? 'bg-sage-700 text-white' : undefined} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display font-bold">{doctor.name}</p>
        <p className="truncate text-sm text-stone">
          {doctor.speciality} · {formatInr(doctor.feeInr)}
        </p>
        <p className="mt-1 text-xs font-semibold text-clay-700">
          {doctor.nextAvailable
            ? `${t('home.next')}: ${relativeDay(isoDate(new Date(doctor.nextAvailable)), today, t)}, ${formatTime(doctor.nextAvailable)}`
            : t('home.noSlots')}
        </p>
      </div>
    </button>
  )
}

function DateStrip({
  dates,
  value,
  onChange,
  doctor,
  today,
}: {
  dates: string[]
  value: string | null
  onChange: (d: string) => void
  doctor: Doctor
  today: string
}) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [value])

  return (
    <div ref={ref} className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Date">
      {dates.map((d) => {
        const works = doctor.workDays.includes(isoWeekday(d))
        const active = d === value
        return (
          <button
            key={d}
            onClick={() => onChange(d)}
            disabled={!works}
            aria-pressed={active}
            aria-label={formatDateLong(d)}
            className={cn(
              'flex min-w-16 shrink-0 flex-col items-center rounded-2xl border px-2.5 py-2 transition-colors',
              active
                ? 'border-sage-700 bg-sage-700 text-white'
                : works
                  ? 'border-line bg-white hover:border-sage-300'
                  : 'border-transparent bg-cream text-stone/50 line-through',
            )}
          >
            <span className={cn('text-[11px] font-semibold uppercase', active ? 'text-sage-100' : 'text-stone')}>
              {relativeDay(d, today, t)}
            </span>
            <span className="font-display text-xl font-extrabold leading-tight">{dayOfMonth(d)}</span>
            <span className={cn('text-[11px]', active ? 'text-sage-100' : 'text-stone')}>{monthShort(d)}</span>
          </button>
        )
      })}
    </div>
  )
}

function SlotGrid({
  slots,
  heldByMe,
  pending,
  onPick,
}: {
  slots: Slot[]
  heldByMe?: string
  pending: string | null
  onPick: (s: Slot) => void
}) {
  const { t } = useTranslation()
  const visible = slots.filter((s) => s.state !== 'PAST')
  if (visible.length === 0 || visible.every((s) => s.state === 'BOOKED')) {
    return <EmptyState icon={<Clock />} title={t('book.noSlotsLeft')} />
  }

  const hourOf = (iso: string) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date(iso)))
  const groups = [
    { key: 'morning', items: visible.filter((s) => hourOf(s.start) < 12) },
    { key: 'afternoon', items: visible.filter((s) => hourOf(s.start) >= 12 && hourOf(s.start) < 17) },
    { key: 'evening', items: visible.filter((s) => hourOf(s.start) >= 17) },
  ].filter((g) => g.items.length)

  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.key}>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-stone">{t(`book.${g.key}`)}</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {g.items.map((s) => {
              const mine = heldByMe === s.start
              const state = mine ? 'MINE' : s.state
              return (
                <button
                  key={s.start}
                  onClick={() => onPick(s)}
                  disabled={state !== 'AVAILABLE' || !!pending}
                  aria-pressed={mine}
                  aria-label={`${formatTime(s.start)} – ${state === 'AVAILABLE' ? t('book.legendFree') : state === 'HELD' ? t('book.legendHeld') : state === 'MINE' ? t('book.holding') : t('book.legendBooked')}`}
                  className={cn(
                    'relative h-12 rounded-xl border text-[15px] font-semibold tabular-nums transition-all',
                    state === 'AVAILABLE' && 'border-sage-200 bg-white text-sage-800 hover:border-sage-700 hover:bg-sage-50 active:scale-[0.97]',
                    state === 'MINE' && 'border-clay-600 bg-clay-600 text-white shadow-sm',
                    state === 'HELD' && 'slot-held border-clay-200 bg-white text-clay-700/70',
                    state === 'BOOKED' && 'border-transparent bg-sage-50/70 text-stone/45 line-through',
                    pending === s.start && 'animate-pulse',
                  )}
                >
                  {formatTime(s.start)}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

function Legend() {
  const { t } = useTranslation()
  return (
    <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-4 text-xs text-stone">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-3.5 rounded border border-sage-200 bg-white" /> {t('book.legendFree')}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-3.5 rounded bg-sage-50" /> {t('book.legendBooked')}
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="slot-held size-3.5 rounded border border-clay-200" /> {t('book.legendHeld')}
      </span>
    </div>
  )
}

function SummaryCard({ doctor, hold, secondsLeft }: { doctor: Doctor | null; hold: Hold | null; secondsLeft: number }) {
  const { t } = useTranslation()
  if (!doctor) return null
  const urgent = secondsLeft > 0 && secondsLeft <= 60
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 p-4">
        <Avatar initials={doctor.initials} className="size-11 rounded-xl" />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone">{t('book.summary')}</p>
          <p className="truncate font-display font-bold">{doctor.name}</p>
          <p className="text-sm text-stone">{doctor.speciality}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-px border-t border-line bg-line text-sm">
        <div className="bg-white p-3">
          <dt className="flex items-center gap-1 text-[11px] font-semibold uppercase text-stone">
            <CalendarDays className="size-3.5" /> {t('confirm.when')}
          </dt>
          <dd className="mt-0.5 font-semibold">{hold ? `${formatDateLong(hold.slotStart)}, ${formatTime(hold.slotStart)}` : '—'}</dd>
        </div>
        <div className="bg-white p-3">
          <dt className="flex items-center gap-1 text-[11px] font-semibold uppercase text-stone">
            <IndianRupee className="size-3.5" /> {t('book.fee')}
          </dt>
          <dd className="mt-0.5 font-semibold">
            {formatInr(doctor.feeInr)} <span className="font-normal text-stone">· {t('book.perSlot', { n: doctor.slotMinutes })}</span>
          </dd>
        </div>
      </dl>
      {hold && (
        <div className={cn('flex items-center gap-3 px-4 py-3', urgent ? 'bg-urgent-soft' : 'bg-clay-50')} role="timer" aria-live="off">
          <Hourglass className={cn('size-5 shrink-0', urgent ? 'text-urgent' : 'text-clay-600')} aria-hidden />
          <div className="flex-1 text-sm">
            <p className="font-semibold text-ink">{t('book.holding')}</p>
            <p className="text-xs text-stone">{t('book.holdExplain')}</p>
          </div>
          <span className={cn('font-display text-2xl font-extrabold tabular-nums', urgent ? 'text-urgent' : 'text-clay-600')}>
            {mmss(secondsLeft)}
          </span>
        </div>
      )}
    </Card>
  )
}

// =====================================================================================

function DetailsForm({
  hold,
  reschedule,
  onDone,
  onHoldLost,
}: {
  hold: Hold
  reschedule?: { code: string; phone: string }
  onDone: (code: string) => void
  onHoldLost: (message: string) => void
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const saved = load<SavedPatient | null>(KEYS.patient, null)
  const [name, setName] = useState(saved?.name ?? '')
  const [phone, setPhone] = useState(reschedule?.phone ?? saved?.phone ?? '')
  const [age, setAge] = useState(saved?.age?.toString() ?? '')
  const [gender, setGender] = useState<Gender | undefined>(saved?.gender as Gender | undefined)
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  function validate() {
    const e: Record<string, string> = {}
    if (!reschedule) {
      if (name.trim().length < 2) e.name = t('book.errors.name')
      if (age && (Number(age) < 0 || Number(age) > 120 || !Number.isInteger(Number(age)))) e.age = t('book.errors.age')
      if (reason.trim().length < 3) e.reason = t('book.errors.reason')
    }
    if (!isValidPhone(phone)) e.phone = t('book.errors.phone')
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (!validate()) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    setSubmitting(true)
    try {
      const p = normalisePhone(phone)
      const booking = reschedule
        ? await api.reschedule(reschedule.code, p, hold.holdToken)
        : await api.book(hold.holdToken, {
            name: name.trim(),
            phone: p,
            age: age ? Number(age) : undefined,
            gender,
            reason: reason.trim(),
          })
      if (!reschedule) save(KEYS.patient, { name: name.trim(), phone: p, age: age ? Number(age) : undefined, gender })
      save(KEYS.lastBooking, { code: booking.code, phone: p })
      onDone(booking.code)
    } catch (e) {
      if (e instanceof ApiError && (e.code === 'HOLD_EXPIRED' || e.code === 'SLOT_TAKEN')) {
        onHoldLost(e.code === 'HOLD_EXPIRED' ? t('book.holdExpired') : t('book.slotTaken'))
      } else if (e instanceof ApiError && e.code === 'INVALID_PHONE') {
        setErrors({ phone: t('book.errors.phone') })
      } else {
        toast(e instanceof ApiError ? e.message : t('errors.generic'), 'error')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <form id="booking-form" onSubmit={submit} noValidate className="space-y-4">
        {!reschedule && (
          <Field label={t('book.name')} error={errors.name}>
            {(id, d) => (
              <Input
                id={id}
                aria-describedby={d}
                invalid={!!errors.name}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('book.namePh')}
                autoComplete="name"
                maxLength={120}
              />
            )}
          </Field>
        )}
        <Field label={t('book.phone')} error={errors.phone} help={t('book.phoneHelp')}>
          {(id, d) => (
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[15px] text-stone">+91</span>
              <Input
                id={id}
                aria-describedby={d}
                invalid={!!errors.phone}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t('book.phonePh')}
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={14}
                className="pl-12 tabular-nums"
                readOnly={!!reschedule}
              />
            </div>
          )}
        </Field>
        {!reschedule && (
          <>
            <div className="grid grid-cols-[96px_1fr] gap-3">
              <Field label={t('book.age')} error={errors.age}>
                {(id, d) => (
                  <Input
                    id={id}
                    aria-describedby={d}
                    invalid={!!errors.age}
                    value={age}
                    onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))}
                    inputMode="numeric"
                    placeholder="—"
                  />
                )}
              </Field>
              <div className="space-y-1.5">
                <span id="gender-label" className="block text-sm font-semibold">
                  {t('book.gender')}
                </span>
                <Segmented<Gender>
                  labelledBy="gender-label"
                  value={gender}
                  onChange={setGender}
                  options={(['Female', 'Male', 'Other'] as const).map((g) => ({ value: g, label: t(`book.genders.${g}`) }))}
                />
              </div>
            </div>
            <Field label={t('book.reason')} error={errors.reason} help={t('book.reasonHelp')}>
              {(id, d) => (
                <Textarea
                  id={id}
                  aria-describedby={d}
                  invalid={!!errors.reason}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={t('book.reasonPh')}
                  maxLength={1000}
                  rows={3}
                />
              )}
            </Field>
          </>
        )}

        {/* desktop / tablet submit */}
        <Button type="submit" size="lg" block loading={submitting} className="hidden md:inline-flex" icon={<Check className="size-5" />}>
          {submitting ? t('book.confirming') : reschedule ? t('book.rescheduleConfirm') : t('book.confirm')}
        </Button>
      </form>

      {/* phone: sticky action bar within thumb reach */}
      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 px-4 pt-3 backdrop-blur md:hidden">
        <Button type="submit" form="booking-form" size="lg" block loading={submitting} icon={<Check className="size-5" />}>
          {submitting ? t('book.confirming') : reschedule ? t('book.rescheduleConfirm') : t('book.confirm')}
        </Button>
      </div>
      <div className="h-20 md:hidden" aria-hidden />
    </Card>
  )
}

function RetryBox({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <EmptyState
      icon={<RefreshCw />}
      title={t('errors.network')}
      action={
        <Button variant="secondary" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      }
    />
  )
}
