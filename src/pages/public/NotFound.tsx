import { ButtonLink } from '@/components/ui'
import { Logo } from '@/components/Logo'

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center bg-paper px-6">
      <div className="text-center">
        <div className="mb-10 flex justify-center"><Logo /></div>
        <p className="num text-sm font-medium text-brand-ink">404</p>
        <h1 className="mt-2 text-2xl font-bold">الصفحة غير موجودة</h1>
        <p className="mt-2 text-sm text-muted">ربما نُقلت الصفحة أو أن الرابط غير صحيح.</p>
        <div className="mt-8"><ButtonLink to="/">العودة إلى الرئيسية</ButtonLink></div>
      </div>
    </div>
  )
}
