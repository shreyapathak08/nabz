import { CalendarPlus, House, Ticket } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { LanguageToggle, Logo } from '../components/Brand'
import { cn } from '../components/ui'

const links = [
  { to: '/', key: 'nav.home', icon: House, end: true },
  { to: '/book', key: 'nav.book', icon: CalendarPlus, end: false },
  { to: '/my-booking', key: 'nav.myBooking', icon: Ticket, end: false },
]

export default function PatientLayout() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  // The booking flow has its own sticky action bar on phones, so the tab bar steps aside
  const hideTabs = pathname.startsWith('/book')

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line/80 bg-cream/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="Nabz home">
            <Logo />
          </Link>
          <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors',
                    isActive ? 'bg-sage-100 text-sage-900' : 'text-stone hover:bg-sage-50 hover:text-ink',
                  )
                }
              >
                {t(l.key)}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/staff"
              className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-stone hover:bg-sage-50 hover:text-ink lg:inline-flex"
            >
              {t('nav.staff')}
            </Link>
            <LanguageToggle />
          </div>
        </div>
      </header>

      <main className={cn('mx-auto w-full max-w-7xl flex-1 px-4 pt-5 sm:px-6 sm:pt-8', hideTabs ? 'pb-8' : 'pb-28 md:pb-12')}>
        <Outlet />
      </main>

      {!hideTabs && (
        <nav
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur md:hidden"
          aria-label="Main"
        >
          <div className="mx-auto grid max-w-md grid-cols-3 px-2 pt-1.5">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold',
                    isActive ? 'text-sage-800' : 'text-stone',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={cn('grid h-8 w-14 place-items-center rounded-full transition-colors', isActive && 'bg-sage-100')}>
                      <l.icon className="size-5" aria-hidden />
                    </span>
                    {t(l.key)}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  )
}
