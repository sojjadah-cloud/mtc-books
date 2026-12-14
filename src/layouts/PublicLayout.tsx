import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '@/components/Logo'
import { buttonClass } from '@/components/ui'
import { useAuth } from '@/lib/auth'

/** Minimal frame for sign-in, registration and legal pages — no marketing content. */
export function PublicLayout() {
  const auth = useAuth()
  const { pathname } = useLocation()
  const onRegister = pathname === '/register'

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo to="/" />
          {auth.session ? (
            <Link to={auth.home} className={buttonClass('primary', 'sm')}>الدخول إلى المنصة</Link>
          ) : onRegister ? (
            <NavLink to="/login" className={buttonClass('secondary', 'sm')}>تسجيل الدخول</NavLink>
          ) : (
            <NavLink to="/register" className={buttonClass('secondary', 'sm')}>إنشاء حساب</NavLink>
          )}
        </div>
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-line bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-4 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© <span className="num">{new Date().getFullYear()}</span> الكلية العسكرية التقنية</p>
          <nav className="flex gap-4" aria-label="روابط قانونية">
            <Link to="/privacy" className="hover:text-ink">سياسة الخصوصية</Link>
            <Link to="/terms" className="hover:text-ink">الشروط والأحكام</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
