import { useQuery } from '@tanstack/react-query'
import { ArrowRight, CalendarCheck, Clock, Lock, MapPin, Phone, ShieldCheck, Ticket, UsersRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Avatar } from '../../components/Badges'
import { LogoMark } from '../../components/Brand'
import { Button, Card, Skeleton } from '../../components/ui'
import { api } from '../../lib/api'
import { formatInr, formatTime, isoDate, relativeDay } from '../../lib/format'
import { useClinic } from '../../lib/hooks'
import { KEYS, load, type SavedBooking, type SavedPatient } from '../../lib/storage'

export default function Home() {
  const { t } = useTranslation()
  const clinic = useClinic()
  const doctors = useQuery({ queryKey: ['doctors'], queryFn: api.doctors, refetchInterval: 60_000 })
  const patient = load<SavedPatient | null>(KEYS.patient, null)
  const last = load<SavedBooking | null>(KEYS.lastBooking, null)
  const today = clinic.data?.today ?? isoDate()

  return (
    <div className="space-y-10 lg:space-y-14">
      {/* ---------------- hero ---------------- */}
      <section className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
        <div className="animate-rise pt-2 lg:pt-8">
          {patient && (
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-clay-50 px-3 py-1.5 text-sm font-semibold text-clay-700">
              👋 {t('home.welcomeBack', { name: patient.name.split(' ')[0] })}
            </p>
          )}
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-clay-600">{t('home.eyebrow')}</p>
          <h1 className="mt-3 text-[2rem] leading-[1.1] font-extrabold text-sage-900 sm:text-5xl lg:text-[3.4rem]">
            {t('home.title')}
          </h1>
          <p className="mt-4 max-w-xl text-base text-stone sm:text-lg">{t('home.subtitle')}</p>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link to="/book">
              <Button size="lg" block className="sm:w-auto" icon={<CalendarCheck className="size-5" />}>
                {t('home.cta')}
              </Button>
            </Link>
            <Link to={last ? `/my-booking?code=${encodeURIComponent(last.code)}` : '/my-booking'}>
              <Button size="lg" variant="outline" block className="sm:w-auto" icon={<Ticket className="size-5" />}>
                {last ? t('home.lastBooking', { code: last.code }) : t('home.track')}
              </Button>
            </Link>
          </div>

          <ul className="mt-8 grid gap-3 sm:grid-cols-3">
            {[
              { icon: ShieldCheck, text: t('home.why1') },
              { icon: UsersRound, text: t('home.why2') },
              { icon: Lock, text: t('home.why3') },
            ].map((w) => (
              <li key={w.text} className="flex items-start gap-2.5 text-sm font-medium text-ink">
                <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-sage-100 text-sage-700">
                  <w.icon className="size-4" aria-hidden />
                </span>
                <span className="pt-1">{w.text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* clinic card */}
        <Card className="animate-rise overflow-hidden">
          <div className="relative bg-sage-700 px-5 py-6 text-white">
            <svg viewBox="0 0 400 80" className="absolute inset-x-0 bottom-0 h-16 w-full opacity-25" aria-hidden preserveAspectRatio="none">
              <path d="M0 50h120l14-30 22 52 16-36 8 10h220" fill="none" stroke="#F3C9B6" strokeWidth="3" className="animate-pulse-line" />
            </svg>
            <div className="relative flex items-center gap-3">
              <LogoMark className="size-11 ring-2 ring-white/20 rounded-2xl" />
              <div>
                {clinic.isLoading ? (
                  <Skeleton className="h-6 w-48 bg-white/20" />
                ) : (
                  <h2 className="text-xl font-bold">{clinic.data?.name ?? 'Nabz Clinic'}</h2>
                )}
                <p className="text-sm text-sage-100">{t('home.eyebrow')}</p>
              </div>
            </div>
          </div>
          <div className="space-y-4 p-5">
            <InfoRow icon={<MapPin />} label={clinic.data?.address} />
            <InfoRow icon={<Clock />} label={clinic.data?.hours} sub={t('home.hours')} />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <a href={clinic.data ? `tel:${clinic.data.phone.replace(/\s/g, '')}` : undefined}>
                <Button variant="secondary" block icon={<Phone className="size-4" />}>
                  {t('home.call')}
                </Button>
              </a>
              <a
                href={clinic.data ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clinic.data.address)}` : undefined}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="secondary" block icon={<MapPin className="size-4" />}>
                  {t('home.directions')}
                </Button>
              </a>
            </div>
          </div>
        </Card>
      </section>

      {/* ---------------- doctors ---------------- */}
      <section>
        <h2 className="mb-4 text-xl font-bold sm:text-2xl">{t('home.doctorsToday')}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {doctors.isLoading &&
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-[104px] rounded-(--radius-card)" />)}
          {doctors.data?.map((d) => (
            <Link key={d.id} to={`/book?doctor=${d.id}`} className="group">
              <Card className="flex items-center gap-4 p-4 transition-shadow group-hover:shadow-(--shadow-lift)">
                <Avatar initials={d.initials} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display font-bold">{d.name}</p>
                  <p className="text-sm text-stone">
                    {d.speciality} · {formatInr(d.feeInr)}
                  </p>
                  <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-clay-50 px-2 py-0.5 text-xs font-semibold text-clay-700">
                    {d.nextAvailable
                      ? `${t('home.next')}: ${relativeDay(isoDate(new Date(d.nextAvailable)), today, t)} ${formatTime(d.nextAvailable)}`
                      : t('home.noSlots')}
                  </p>
                </div>
                <ArrowRight className="size-5 text-stone transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------------- staff entry ---------------- */}
      <section>
        <Link
          to="/staff"
          className="flex flex-col gap-3 rounded-(--radius-card) border border-dashed border-sage-300 bg-white/60 p-5 transition-colors hover:bg-white sm:flex-row sm:items-center"
        >
          <div className="flex-1">
            <p className="font-display font-bold text-sage-800">{t('home.tryStaff')}</p>
            <p className="mt-1 text-sm text-stone">
              Demo login: <code className="rounded bg-sage-50 px-1.5 py-0.5 text-ink">staff@nabz.clinic</code> /{' '}
              <code className="rounded bg-sage-50 px-1.5 py-0.5 text-ink">nabz@123</code>
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-sage-700">
            Front desk <ArrowRight className="size-4" />
          </span>
        </Link>
      </section>
    </div>
  )
}

function InfoRow({ icon, label, sub }: { icon: React.ReactNode; label?: string; sub?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-sage-600 [&>svg]:size-5" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        {sub && <p className="text-[11px] font-semibold uppercase tracking-wide text-stone">{sub}</p>}
        {label ? <p className="text-[15px] text-ink">{label}</p> : <Skeleton className="h-5 w-52" />}
      </div>
    </div>
  )
}
