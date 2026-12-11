import { LoaderCircle, X } from 'lucide-react'
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ')
}

// ---------------------------------------------------------------- Button

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'clay' | 'outline'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-sage-700 text-white hover:bg-sage-800 active:bg-sage-900 shadow-sm',
  secondary: 'bg-sage-50 text-sage-800 hover:bg-sage-100 active:bg-sage-200',
  outline: 'border border-line bg-white text-ink hover:bg-cream active:bg-sage-50',
  ghost: 'text-sage-800 hover:bg-sage-50 active:bg-sage-100',
  danger: 'bg-white border border-urgent/30 text-urgent hover:bg-urgent-soft',
  clay: 'bg-clay-600 text-white hover:bg-clay-700 shadow-sm',
}

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-xl',
  md: 'h-11 px-4 text-[15px] gap-2 rounded-xl',
  lg: 'h-13 px-6 text-base gap-2 rounded-2xl',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
  block?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, block, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-semibold transition-colors select-none',
        'disabled:opacity-55',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
})

// ---------------------------------------------------------------- Card

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-(--radius-card) bg-white shadow-(--shadow-card) border border-line/70', className)} {...rest}>
      {children}
    </div>
  )
}

// ---------------------------------------------------------------- Form fields

interface FieldProps {
  label: string
  error?: string
  help?: string
  children: (id: string, describedBy?: string) => ReactNode
  className?: string
}

export function Field({ label, error, help, children, className }: FieldProps) {
  const id = useId()
  const descId = error || help ? `${id}-desc` : undefined
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      {children(id, descId)}
      {(error || help) && (
        <p id={descId} className={cn('text-[13px] leading-snug', error ? 'text-urgent font-medium' : 'text-stone')}>
          {error || help}
        </p>
      )}
    </div>
  )
}

const inputBase =
  'w-full rounded-xl border bg-white px-3.5 text-[15px] text-ink placeholder:text-stone/70 transition-colors ' +
  'focus:outline-none focus:ring-3 focus:ring-sage-200 focus:border-sage-500'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(
  function Input({ className, invalid, ...rest }, ref) {
    return (
      <input
        ref={ref}
        aria-invalid={invalid || undefined}
        className={cn(inputBase, 'h-12', invalid ? 'border-urgent' : 'border-line', className)}
        {...rest}
      />
    )
  },
)

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(function Textarea({ className, invalid, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(inputBase, 'py-3 min-h-28 resize-y leading-relaxed', invalid ? 'border-urgent' : 'border-line', className)}
      {...rest}
    />
  )
})

/** Pill toggle group, e.g. gender. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  labelledBy,
}: {
  value?: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  labelledBy?: string
}) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'h-11 min-w-20 rounded-xl border px-4 text-[15px] font-medium transition-colors',
              active ? 'border-sage-700 bg-sage-700 text-white' : 'border-line bg-white text-ink hover:bg-sage-50',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- Feedback

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('size-5 animate-spin text-sage-600', className)} aria-label="Loading" />
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-sage-100/70', className)} aria-hidden />
}

export function EmptyState({
  icon,
  title,
  text,
  action,
  className,
}: {
  icon?: ReactNode
  title: string
  text?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center px-6 py-10', className)}>
      {icon && <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-sage-50 text-sage-700">{icon}</div>}
      <p className="font-display text-lg font-bold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-stone">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Notice({
  tone = 'info',
  children,
  className,
}: {
  tone?: 'info' | 'warn' | 'error' | 'success'
  children: ReactNode
  className?: string
}) {
  const tones = {
    info: 'bg-sage-50 text-sage-900 border-sage-200',
    warn: 'bg-waiting-soft text-[#6b4c06] border-waiting/30',
    error: 'bg-urgent-soft text-[#8a1c1c] border-urgent/25',
    success: 'bg-done-soft text-[#1f5137] border-done/30',
  }
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded-xl border px-4 py-3 text-sm', tones[tone], className)}>
      {children}
    </div>
  )
}

// ---------------------------------------------------------------- Dialog

export function Dialog({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn(
        'm-0 mt-auto w-full max-w-none rounded-t-3xl bg-white p-0 text-ink shadow-(--shadow-lift) backdrop:bg-ink/40',
        'sm:m-auto sm:rounded-3xl',
        wide ? 'sm:max-w-xl' : 'sm:max-w-md',
      )}
    >
      {open && (
        <div className="max-h-[88dvh] overflow-y-auto">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-4">
            <h2 className="text-lg font-bold">{title}</h2>
            <button onClick={onClose} className="grid size-9 place-items-center rounded-full hover:bg-sage-50" aria-label="Close">
              <X className="size-5" />
            </button>
          </div>
          <div className="px-5 py-5 safe-bottom">{children}</div>
        </div>
      )}
    </dialog>
  )
}
