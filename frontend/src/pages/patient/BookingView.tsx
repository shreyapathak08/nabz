import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, MapPin, MessageCircle, Repeat, Stethoscope, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { StatusBadge } from '../../components/Badges'
import { useToast } from '../../components/Toast'
import { Button, Card, Dialog, cn } from '../../components/ui'
import { ApiError, api, type Booking, type Clinic } from '../../lib/api'
import { formatDateLong, formatTime } from '../../lib/format'

/** Ticket-style card for a booking, plus WhatsApp / calendar / reschedule / cancel actions. */
export function BookingView({
  booking,
  phone,
  clinic,
  highlight,
}: {
  booking: Booking
  phone: string
  clinic?: Clinic
  highlight?: boolean
}) {
  const { t } = useTranslation()
  const toast = useToast()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [askCancel, setAskCancel] = useState(false)
  const active = booking.status === 'BOOKED' || booking.status === 'CHECKED_IN'
  const upcoming = booking.status === 'BOOKED' && new Date(booking.slotStart).getTime() > Date.now()

  const cancel = useMutation({
    mutationFn: () => api.cancel(booking.code, phone),
    onSuccess: (b) => {
      qc.setQueryData(['booking', booking.code], b)
      setAskCancel(false)
      toast(t('confirm.cancelled'), 'success')
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : t('errors.generic'), 'error'),
  })

  const when = `${formatDateLong(booking.slotStart)}, ${formatTime(booking.slotStart)}`
  const trackLink = `${window.location.origin}/my-booking?code=${encodeURIComponent(booking.code)}`
  const shareText = t('confirm.shareText', {
    clinic: clinic?.name ?? 'Nabz',
    doctor: `${booking.doctor.name} (${booking.doctor.speciality})`,
    when,
    token: booking.tokenNo,
    code: booking.code,
    link: trackLink,
  })

  return (
    <>
      <Card className={cn('overflow-hidden', highlight && 'animate-rise')}>
        {/* ticket head */}
        <div className="relative bg-sage-700 px-5 pb-6 pt-5 text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sage-200">{t('confirm.token')}</p>
              <p className="font-display text-5xl font-extrabold leading-none tabular-nums">#{booking.tokenNo}</p>
            </div>
            <StatusBadge status={booking.status} label={t(`my.status.${booking.status}`)} className="bg-white/95" />
          </div>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-sage-200">{t('confirm.code')}</p>
          <p className="font-mono text-lg font-bold tracking-wider">{booking.code}</p>
        </div>
        {/* perforation */}
        <div className="relative h-0">
          <span className="absolute -left-3 -top-3 size-6 rounded-full bg-cream" />
          <span className="absolute -right-3 -top-3 size-6 rounded-full bg-cream" />
          <span className="absolute inset-x-5 top-0 border-t-2 border-dashed border-line" />
        </div>

        <dl className="space-y-4 p-5">
          <Row icon={<CalendarPlus />} label={t('confirm.when')}>
            <span className="font-semibold">{when}</span>
          </Row>
          <Row icon={<Stethoscope />} label={t('confirm.doctor')}>
            <span className="font-semibold">{booking.doctor.name}</span>
            <span className="text-stone"> · {booking.doctor.speciality}</span>
          </Row>
          {clinic && (
            <Row icon={<MapPin />} label={t('confirm.where')}>
              {clinic.name}, {clinic.address}
            </Row>
          )}
        </dl>

        {active && (
          <div className="grid gap-2 border-t border-line p-4 sm:grid-cols-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noreferrer">
              <Button block className="bg-[#1f7a4d] hover:bg-[#186540]" icon={<MessageCircle className="size-4" />}>
                {t('confirm.whatsapp')}
              </Button>
            </a>
            <a href={calendarLink(booking, clinic)} target="_blank" rel="noreferrer">
              <Button block variant="outline" icon={<CalendarPlus className="size-4" />}>
                {t('confirm.calendar')}
              </Button>
            </a>
            {upcoming && (
              <Button
                variant="secondary"
                icon={<Repeat className="size-4" />}
                onClick={() =>
                  navigate('/book', {
                    state: { reschedule: { code: booking.code, phone, doctorId: booking.doctor.id } },
                  })
                }
              >
                {t('confirm.reschedule')}
              </Button>
            )}
            <Button variant="danger" icon={<X className="size-4" />} onClick={() => setAskCancel(true)}>
              {t('confirm.cancel')}
            </Button>
          </div>
        )}
      </Card>

      <Dialog open={askCancel} onClose={() => setAskCancel(false)} title={t('confirm.cancel')}>
        <p className="text-[15px] text-ink">{t('confirm.cancelAsk')}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => setAskCancel(false)}>
            {t('confirm.keep')}
          </Button>
          <Button className="bg-urgent hover:bg-[#a51f1f]" loading={cancel.isPending} onClick={() => cancel.mutate()}>
            {t('confirm.cancelYes')}
          </Button>
        </div>
      </Dialog>
    </>
  )
}

function Row({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 text-sage-600 [&>svg]:size-5" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-[11px] font-semibold uppercase tracking-wide text-stone">{label}</dt>
        <dd className="text-[15px] text-ink">{children}</dd>
      </div>
    </div>
  )
}

/** Google Calendar "add event" link – works on every phone without a file download. */
function calendarLink(b: Booking, clinic?: Clinic) {
  const fmt = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${b.doctor.name} – ${clinic?.name ?? 'Clinic'} (Token #${b.tokenNo})`,
    dates: `${fmt(b.slotStart)}/${fmt(b.slotEnd)}`,
    details: `Booking ID ${b.code}. Please arrive 10 minutes early.`,
    location: clinic ? `${clinic.name}, ${clinic.address}` : '',
  })
  return `https://calendar.google.com/calendar/render?${p.toString()}`
}
