import {
  forwardRef, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes,
  type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react'
import { Link } from 'react-router-dom'
import { Loader2, X } from 'lucide-react'
import type { Tone } from '@/lib/status'
import { EmptyArt, Pattern } from '@/components/Art'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/* ---------- Button ---------- */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'brand'
type Size = 'sm' | 'md' | 'lg'
const VARIANT: Record<Variant, string> = {
  primary: 'bg-navy text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] hover:bg-navy-700',
  secondary: 'bg-white text-ink border border-line-strong shadow-soft hover:bg-paper',
  ghost: 'text-ink hover:bg-navy-50',
  danger: 'bg-danger text-white hover:brightness-95',
  brand: 'bg-brand text-white hover:bg-brand-ink',
}
const SIZE: Record<Size, string> = {
  sm: 'h-8 px-3 text-sm gap-2',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2',
}
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md', extra?: string) =>
  cx(
    'inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap select-none',
    'press disabled:opacity-50 disabled:pointer-events-none',
    VARIANT[variant], SIZE[size], extra,
  )

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, loading, icon, children, className, disabled, type = 'button', ...rest }, ref,
) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)}
      disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
})

export function ButtonLink({ to, variant, size, className, children, icon }: {
  to: string; variant?: Variant; size?: Size; className?: string; children: ReactNode; icon?: ReactNode
}) {
  return <Link to={to} className={buttonClass(variant, size, className)}>{icon}{children}</Link>
}

/* ---------- Form fields ---------- */
const inputBase =
  'w-full rounded-md border border-line bg-white px-3 text-sm text-ink placeholder:text-subtle ' +
  'transition-[border-color,box-shadow] duration-150 ease-(--ease-out) hover:border-line-strong focus:border-navy focus:outline-none focus:ring-[3px] focus:ring-navy/10 ' +
  'disabled:bg-paper disabled:text-muted aria-[invalid=true]:border-danger'

export function Field({ label, hint, error, required, children, htmlFor, counter }: {
  label: string; hint?: string; error?: string; required?: boolean; children: ReactNode; htmlFor?: string
  counter?: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
          {label}{required && <span className="text-danger ms-0.5" aria-hidden>*</span>}
        </label>
        {counter}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-danger">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest }, ref,
) {
  return <input ref={ref} className={cx(inputBase, 'h-10', className)} {...rest} />
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) {
    return <textarea ref={ref} className={cx(inputBase, 'py-2.5 min-h-28 leading-7 resize-y', className)} {...rest} />
  },
)

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest }, ref,
) {
  return <select ref={ref} className={cx(inputBase, 'h-10 pe-8', className)} {...rest}>{children}</select>
})

/* ---------- Status ---------- */
const TONE: Record<Tone, string> = {
  neutral: 'bg-paper text-muted ring-line',
  navy: 'bg-navy-50 text-navy ring-navy/10',
  brand: 'bg-brand-50 text-brand-ink ring-brand/30',
  success: 'bg-success-50 text-success ring-success/15',
  warning: 'bg-warning-50 text-warning ring-warning/20',
  danger: 'bg-danger-50 text-danger ring-danger/15',
}
const DOT: Record<Tone, string> = {
  neutral: 'bg-subtle', navy: 'bg-navy', brand: 'bg-brand', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger',
}
/** Status always pairs a text label with color (never color alone). */
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-2 rounded-sm px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TONE[tone])}>
      <span className={cx('size-1.5 rounded-full', DOT[tone])} aria-hidden />
      {children}
    </span>
  )
}

export function Progress({ value, label, tone = 'navy' }: { value: number; label?: string; tone?: 'navy' | 'brand' | 'success' }) {
  const v = Math.max(0, Math.min(100, value))
  const color = tone === 'brand' ? 'bg-brand' : tone === 'success' ? 'bg-success' : 'bg-navy'
  return (
    <div role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}
      className="h-1.5 w-full overflow-hidden rounded-full bg-line">
      <div className={cx('h-full rounded-full transition-[width] duration-500 ease-(--ease-out)', color)} style={{ width: `${v}%` }} />
    </div>
  )
}

/* ---------- Feedback ---------- */
export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('size-5 animate-spin text-navy', className)} aria-label="جارٍ التحميل" />
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-md bg-line/70', className)} aria-hidden />
}

type SkeletonKind = 'page' | 'banner' | 'grid' | 'list' | 'detail' | 'form'

/** Loading placeholders shaped like the page that will appear, so nothing jumps when data arrives. */
export function PageSkeleton({ kind = 'page' }: { kind?: SkeletonKind }) {
  const head = (
    <div className="mb-10 space-y-3">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-0.5 w-10" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
  )
  return (
    <div aria-busy="true" aria-label="جارٍ التحميل">
      {kind === 'banner' ? (
        <>
          <Skeleton className="mb-10 h-40 rounded-xl" />
          <Skeleton className="mb-10 h-28 rounded-lg" />
          <div className="grid gap-10 lg:grid-cols-2"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>
        </>
      ) : kind === 'grid' ? (
        <>
          {head}
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2"><Skeleton className="aspect-[2/3]" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
            ))}
          </div>
        </>
      ) : kind === 'list' ? (
        <>
          {head}
          <Skeleton className="mb-10 h-24 rounded-lg" />
          <div className="divide-y divide-line rounded-lg border border-line bg-white">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-4 p-4"><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-1/4" /></div><Skeleton className="h-6 w-20" /></div>
            ))}
          </div>
        </>
      ) : kind === 'detail' ? (
        <div className="grid gap-10 md:grid-cols-[220px_1fr]">
          <Skeleton className="mx-auto aspect-[2/3] w-44 md:w-full" />
          <div className="space-y-4"><Skeleton className="h-6 w-24" /><Skeleton className="h-8 w-2/3" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-16" /><Skeleton className="h-10 w-72 max-w-full" /><Skeleton className="h-32" /></div>
        </div>
      ) : kind === 'form' ? (
        <>
          {head}
          <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
            <div className="space-y-2"><Skeleton className="h-10" /><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
            <div className="space-y-6 rounded-lg border border-line bg-white p-6"><Skeleton className="h-5 w-32" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
          </div>
        </>
      ) : (
        <>
          {head}
          <div className="mb-10 grid gap-4 sm:grid-cols-3"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
          <Skeleton className="h-64" />
        </>
      )}
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon !== undefined && <EmptyArt className="mb-4 h-20 w-28" />}
      <h3 className="text-base font-semibold">{title}</h3>
      {body && <p className="mt-2 max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-danger/20 bg-danger-50 px-5 py-4 text-sm text-danger">
      <p>{error}</p>
      {onRetry && <button onClick={onRetry} className="mt-2 font-medium underline underline-offset-4">إعادة المحاولة</button>}
    </div>
  )
}

export function Notice({ tone = 'navy', title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div className={cx('rounded-lg px-4 py-3 text-sm ring-1 ring-inset', TONE[tone])}>
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? 'mt-0.5' : ''}>{children}</div>
    </div>
  )
}

/* ---------- Layout primitives ---------- */
/** Page title block. With `art`, it becomes a mist banner with the brand lattice and an illustration. */
export function PageHeader({ title, description, actions, eyebrow, art }: {
  title: string; description?: string; actions?: ReactNode; eyebrow?: ReactNode; art?: ReactNode
}) {
  const body = (
    <div className="relative">
      {eyebrow && <div className="mb-2 text-sm text-muted">{eyebrow}</div>}
      <h1 className="text-2xl font-bold">{title}</h1>
      <span className="mt-3 block h-0.5 w-10 rounded-full bg-brand" aria-hidden />
      {description && <p className="mt-3 max-w-2xl text-sm text-muted">{description}</p>}
      {actions && art && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
  if (art) {
    return (
      <header className="relative mb-10 overflow-hidden rounded-xl border border-line bg-gradient-to-l from-brand-50 via-white to-white px-6 py-8 shadow-soft sm:px-8">
        <Pattern opacity={0.07} />
        <div className="relative flex items-center justify-between gap-6">
          {body}
          <div className="hidden shrink-0 sm:block">{art}</div>
        </div>
      </header>
    )
  }
  return (
    <header className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      {body}
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

export function Section({ title, action, children, className }: {
  title?: string; action?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={className}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Surface({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-lg border border-line bg-white', className)}>{children}</div>
}

/** Compact inline statistic — used instead of one big card per number. */
export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-muted">{label}</dt>
      <dd className="num mt-1 text-xl font-semibold leading-none text-ink">{value}</dd>
      {hint && <dd className="mt-2 text-xs text-muted">{hint}</dd>}
    </div>
  )
}

/* ---------- Dialog ---------- */
export function Dialog({ open, onClose, title, children, footer, size = 'md' }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; size?: 'md' | 'lg'
}) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('input,textarea,select,button')?.focus())
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
      prev?.focus()
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 animate-fade-in bg-navy-deep/45" onClick={onClose} aria-hidden />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id}
        className={cx('relative flex max-h-[92vh] w-full animate-slide-up flex-col rounded-t-xl bg-white shadow-pop sm:animate-pop-in sm:rounded-xl',
          size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-md')}>
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={id} className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="press rounded-md p-1 text-muted hover:bg-paper hover:text-ink" aria-label="إغلاق">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = 'تأكيد', danger, loading }: {
  open: boolean; onClose: () => void; onConfirm: () => void; title: string; body: ReactNode
  confirmLabel?: string; danger?: boolean; loading?: boolean
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={loading}>إلغاء</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
      </>}>
      <div className="text-sm leading-7 text-muted">{body}</div>
    </Dialog>
  )
}

/* ---------- Pagination ---------- */
export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null
  return (
    <nav className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-muted" aria-label="ترقيم الصفحات">
      <span>صفحة <span className="num">{page + 1}</span> من <span className="num">{pages}</span></span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => onPage(page - 1)}>السابق</Button>
        <Button size="sm" variant="secondary" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>التالي</Button>
      </div>
    </nav>
  )
}
