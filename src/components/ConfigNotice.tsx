import { isDemo } from '@/lib/supabase'
import { resetDemo } from '@/lib/demo/client'

/** Demo-mode notice for sign-in pages. */
export function ConfigNotice() {
  if (!isDemo) return null
  return (
    <div role="note" className="rounded-lg bg-brand-50 px-4 py-3 text-sm leading-6 text-brand-ink ring-1 ring-inset ring-brand/30">
      <p className="font-bold">وضع العرض التجريبي</p>
      <p>المنصة غير مربوطة بقاعدة بيانات بعد. ادخل بأحد الأدوار أدناه لتجربة الصفحات ببيانات نموذجية؛ لا يُحفظ شيء خارج هذا المتصفح.</p>
    </div>
  )
}

/** Thin bar shown inside the portals while in demo mode. */
export function DemoBar() {
  if (!isDemo) return null
  return (
    <div className="no-print flex items-center justify-center gap-3 border-b border-brand/30 bg-brand-50 px-4 py-2 text-center text-xs font-medium text-brand-ink">
      <span>عرض تجريبي — جميع البيانات نموذجية وغير حقيقية</span>
      <button className="underline underline-offset-2" onClick={() => { resetDemo(); location.reload() }}>إعادة ضبط البيانات</button>
    </div>
  )
}
