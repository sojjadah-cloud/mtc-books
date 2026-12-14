import { Link } from 'react-router-dom'
import { cx } from './ui'

/**
 * Platform mark. The official MTC crest must replace the placeholder
 * monogram (see docs/CONTENT-PLACEHOLDERS.md) — we do not reproduce it here.
 */
export function Mark({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={cx('size-8 shrink-0', className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill={inverted ? '#ffffff1f' : '#0B2545'} />
      <path d="M9 10.5c2.6-.9 5-.6 7 .8 2-1.4 4.4-1.7 7-.8v11c-2.6-.9-5-.6-7 .8-2-1.4-4.4-1.7-7-.8z"
        fill="none" stroke="#93C5FD" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M16 11.3v11" stroke="#93C5FD" strokeWidth="1.6" />
    </svg>
  )
}

export function Logo({ inverted, to = '/', compact }: { inverted?: boolean; to?: string; compact?: boolean }) {
  return (
    <Link to={to} className="flex items-center gap-3" aria-label="ما بعد الكتاب — الصفحة الرئيسية">
      <Mark inverted={inverted} />
      {!compact && (
        <span className="leading-tight">
          <span className={cx('block text-base font-bold', inverted ? 'text-white' : 'text-navy')}>ما بعد الكتاب</span>
          <span className={cx('latin block text-xs font-medium tracking-[0.14em]', inverted ? 'text-brand-soft/80' : 'text-subtle')}>
            MTC BEYOND THE BOOK
          </span>
        </span>
      )}
    </Link>
  )
}
