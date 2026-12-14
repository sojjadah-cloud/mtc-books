import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertCircle, X } from 'lucide-react'
import { cx } from './index'

type ToastKind = 'success' | 'error'
interface Toast { id: number; kind: ToastKind; message: string }
const Ctx = createContext<(kind: ToastKind, message: string) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((kind: ToastKind, message: string) => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x.slice(-2), { id, kind, message }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), kind === 'error' ? 7000 : 4000)
  }, [])
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6"
        aria-live="polite" role="status">
        {items.map((t) => (
          <div key={t.id} className={cx(
            'pointer-events-auto flex w-full max-w-sm animate-slide-up items-start ring-1 ring-white/10 gap-3 rounded-lg bg-navy-deep px-4 py-3 text-sm text-white shadow-pop')}>
            {t.kind === 'success'
              ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
              : <AlertCircle className="mt-0.5 size-4 shrink-0 text-brand-soft" aria-hidden />}
            <p className="flex-1 leading-6">{t.message}</p>
            <button onClick={() => setItems((x) => x.filter((y) => y.id !== t.id))} aria-label="إغلاق" className="text-white/60 hover:text-white">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export const useToast = () => {
  const push = useContext(Ctx)
  return { success: (m: string) => push('success', m), error: (m: string) => push('error', m) }
}
