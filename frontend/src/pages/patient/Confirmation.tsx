import { useQuery } from '@tanstack/react-query'
import { PartyPopper, Radio } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Button, Skeleton } from '../../components/ui'
import { api } from '../../lib/api'
import { useClinic } from '../../lib/hooks'
import { KEYS, load, type SavedBooking } from '../../lib/storage'
import { BookingView } from './BookingView'

export default function Confirmation() {
  const { t } = useTranslation()
  const { code = '' } = useParams()
  const saved = load<SavedBooking | null>(KEYS.lastBooking, null)
  const phone = saved?.code === code ? saved.phone : null
  const clinic = useClinic()
  const booking = useQuery({
    queryKey: ['booking', code],
    queryFn: () => api.booking(code, phone!),
    enabled: !!phone,
  })

  if (!phone) return <Navigate to={`/my-booking?code=${encodeURIComponent(code)}`} replace />

  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-6 text-center">
        <span className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-clay-100 text-clay-600">
          <PartyPopper className="size-7" aria-hidden />
        </span>
        <h1 className="text-3xl font-extrabold text-sage-900">{t('confirm.title')}</h1>
        <p className="mt-1 text-stone">{t('confirm.subtitle')}</p>
      </div>

      {booking.isLoading && <Skeleton className="h-96 rounded-(--radius-card)" />}
      {booking.data && <BookingView booking={booking.data} phone={phone} clinic={clinic.data} highlight />}

      <Link to={`/my-booking?code=${encodeURIComponent(code)}`} className="mt-4 block">
        <Button variant="ghost" block icon={<Radio className="size-4" />}>
          {t('confirm.track')}
        </Button>
      </Link>
    </div>
  )
}
