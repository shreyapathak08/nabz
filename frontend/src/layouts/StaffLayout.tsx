import { ExternalLink, ListOrdered, LogOut, UserPlus } from 'lucide-react'
import { Link, NavLink, Outlet, useNavigate, useSearchParams } from 'react-router-dom'
import { Logo, LogoMark } from '../components/Brand'
import { cn } from '../components/ui'
import { useAuth } from '../lib/auth'
import { useLiveQueue, type LiveState } from '../lib/hooks'
import { WalkInDialog } from '../pages/staff/WalkInDialog'

/**
 * Phone: top bar + bottom tabs.  Tablet/laptop: slim icon rail.  Wide screens (1280px+): full sidebar.
 */
export default function StaffLayout() {
  const { session, logout } = useAuth()
  const live = useLiveQueue(!!session)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const openWalkIn = () => {
    const next = new URLSearchParams(params)
    next.set('walkin', '1')
    setParams(next)
  }
  const closeWalkIn = () => {
    const next = new URLSearchParams(params)
    next.delete('walkin')
    setParams(next, { replace: true })
  }
  const doctorParam = params.get('doctor')

  const items = [
    { kind: 'link' as const, to: '/staff', label: 'Today’s queue', icon: ListOrdered },
    { kind: 'action' as const, onClick: openWalkIn, label: 'Add walk-in', icon: UserPlus },
    { kind: 'external' as const, to: '/', label: 'Patient booking site', icon: ExternalLink },
  ]

  return (
    <div className="min-h-dvh bg-[#f6f3ed] md:flex">
      {/* ---------- rail (tablet) / sidebar (laptop+) ---------- */}
      <aside className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-white md:flex md:w-20 xl:w-64">
        <div className="flex h-16 items-center justify-center px-4 xl:justify-start">
          <Link to="/staff" className="xl:hidden" aria-label="Queue">
            <LogoMark />
          </Link>
          <Link to="/staff" className="hidden xl:block">
            <Logo sub="Front desk" />
          </Link>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 py-3" aria-label="Staff">
          {items.map((it) => {
            const inner = (active = false) => (
              <span
                className={cn(
                  'flex h-12 items-center justify-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors xl:justify-start',
                  active ? 'bg-sage-700 text-white' : 'text-stone hover:bg-sage-50 hover:text-ink',
                )}
                title={it.label}
              >
                <it.icon className="size-5 shrink-0" aria-hidden />
                <span className="hidden xl:inline">{it.label}</span>
              </span>
            )
            if (it.kind === 'link')
              return (
                <NavLink key={it.label} to={it.to} end aria-label={it.label}>
                  {({ isActive }) => inner(isActive)}
                </NavLink>
              )
            if (it.kind === 'external')
              return (
                <a key={it.label} href={it.to} target="_blank" rel="noreferrer" aria-label={it.label}>
                  {inner()}
                </a>
              )
            return (
              <button key={it.label} onClick={it.onClick} className="text-left" aria-label={it.label}>
                {inner()}
              </button>
            )
          })}
        </nav>
        <div className="border-t border-line p-3">
          <LiveDot state={live} className="mb-3 justify-center xl:justify-start" />
          <div className="hidden px-2 pb-2 xl:block">
            <p className="truncate text-sm font-semibold">{session?.name}</p>
            <p className="truncate text-xs text-stone">{session?.email}</p>
          </div>
          <button
            onClick={logout}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-stone hover:bg-sage-50 hover:text-ink xl:justify-start xl:px-3"
            title="Log out"
            aria-label="Log out"
          >
            <LogOut className="size-5" aria-hidden />
            <span className="hidden xl:inline">Log out</span>
          </button>
        </div>
      </aside>

      {/* ---------- top bar (phone) ---------- */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-white/95 px-4 backdrop-blur md:hidden">
        <Link to="/staff">
          <Logo sub="Front desk" />
        </Link>
        <LiveDot state={live} className="ml-auto" />
        <button onClick={logout} className="grid size-10 place-items-center rounded-full text-stone hover:bg-sage-50" aria-label="Log out">
          <LogOut className="size-5" />
        </button>
      </header>

      <main className="min-w-0 flex-1 pb-24 md:pb-0">
        <Outlet />
      </main>

      <WalkInDialog
        open={params.get('walkin') === '1'}
        onClose={closeWalkIn}
        defaultDoctorId={doctorParam ? Number(doctorParam) : undefined}
        onAdded={(item) => navigate(`/staff?selected=${item.id}`, { replace: true })}
      />

      {/* ---------- bottom tabs (phone) ---------- */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur md:hidden" aria-label="Staff">
        <div className="grid grid-cols-3 px-2 pt-1.5">
          <NavLink to="/staff" end className={({ isActive }) => tabCls(isActive)}>
            <ListOrdered className="size-5" aria-hidden />
            Queue
          </NavLink>
          <button onClick={openWalkIn} className={tabCls(false)}>
            <span className="grid size-9 place-items-center rounded-full bg-clay-600 text-white shadow-sm">
              <UserPlus className="size-5" aria-hidden />
            </span>
            Walk-in
          </button>
          <a href="/" target="_blank" rel="noreferrer" className={tabCls(false)}>
            <ExternalLink className="size-5" aria-hidden />
            Booking site
          </a>
        </div>
      </nav>
    </div>
  )
}

function tabCls(active: boolean) {
  return cn('flex flex-col items-center justify-end gap-0.5 rounded-xl pb-1 pt-1 text-[11px] font-semibold', active ? 'text-sage-800' : 'text-stone')
}

function LiveDot({ state, className }: { state: LiveState; className?: string }) {
  const text = state === 'live' ? 'Live' : state === 'connecting' ? 'Connecting' : 'Reconnecting'
  return (
    <span className={cn('flex items-center gap-2 text-xs font-semibold text-stone', className)} role="status">
      <span className="relative flex size-2.5">
        {state === 'live' && <span className="absolute inline-flex size-full animate-ping rounded-full bg-done opacity-60" />}
        <span className={cn('relative inline-flex size-2.5 rounded-full', state === 'live' ? 'bg-done' : state === 'connecting' ? 'bg-waiting' : 'bg-noshow')} />
      </span>
      <span className="md:hidden xl:inline">{text}</span>
    </span>
  )
}
