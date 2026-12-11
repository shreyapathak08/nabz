import { KeyRound, LogIn } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Logo } from '../../components/Brand'
import { Button, Card, Field, Input, Notice } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { useAuth } from '../../lib/auth'

const DEMO = { email: 'staff@nabz.clinic', password: 'nabz@123' }

export default function Login() {
  const { session, login } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/staff'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to={from} replace />

  async function submit(e: FormEvent, creds = { email, password }) {
    e.preventDefault()
    setBusy(true)
    setError(undefined)
    try {
      await login(creds.email, creds.password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not sign in. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-[#f6f3ed] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Link to="/">
            <Logo sub="Front desk" />
          </Link>
        </div>
        <Card className="p-5 sm:p-6">
          <h1 className="text-2xl font-extrabold text-sage-900">Staff sign in</h1>
          <p className="mt-1 text-sm text-stone">See today’s queue, update statuses and read AI note summaries.</p>
          <form onSubmit={submit} className="mt-5 space-y-4">
            <Field label="Email">
              {(id) => (
                <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
              )}
            </Field>
            <Field label="Password">
              {(id) => (
                <Input
                  id={id}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              )}
            </Field>
            {error && <Notice tone="error">{error}</Notice>}
            <Button type="submit" block size="lg" loading={busy} icon={<LogIn className="size-5" />}>
              Sign in
            </Button>
          </form>
          <div className="mt-5 rounded-2xl border border-dashed border-clay-200 bg-clay-50 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-clay-700">
              <KeyRound className="size-4" aria-hidden /> Demo access for judges
            </p>
            <p className="mt-1 font-mono text-xs text-ink">
              {DEMO.email} · {DEMO.password}
            </p>
            <Button
              variant="clay"
              size="sm"
              className="mt-3"
              disabled={busy}
              onClick={(e) => {
                setEmail(DEMO.email)
                setPassword(DEMO.password)
                submit(e as unknown as FormEvent, DEMO)
              }}
            >
              Use demo login
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}
