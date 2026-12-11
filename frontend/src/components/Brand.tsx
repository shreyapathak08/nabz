import { Languages } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from './ui'

export function LogoMark({ className, animated }: { className?: string; animated?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9', className)} aria-hidden>
      <rect width="64" height="64" rx="16" fill="#2F5D50" />
      <path
        d="M10 34h12l5-12 8 22 6-14 3 4h10"
        fill="none"
        stroke="#F3C9B6"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={animated ? 'animate-pulse-line' : undefined}
      />
    </svg>
  )
}

export function Logo({ className, sub }: { className?: string; sub?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="leading-none">
        <span className="block font-display text-xl font-extrabold tracking-tight text-sage-800">Nabz</span>
        {sub && <span className="mt-0.5 block text-[11px] font-medium uppercase tracking-[0.12em] text-stone">{sub}</span>}
      </span>
    </span>
  )
}

export function LanguageToggle({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  return (
    <button
      type="button"
      onClick={() => i18n.changeLanguage(i18n.language === 'hi' ? 'en' : 'hi')}
      aria-label={t('common.languageLabel')}
      className={cn(
        'inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-sm font-semibold text-sage-800 hover:bg-sage-50',
        className,
      )}
    >
      <Languages className="size-4" aria-hidden />
      {t('common.language')}
    </button>
  )
}
