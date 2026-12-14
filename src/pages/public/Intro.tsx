import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { HeroArt, Pattern } from '@/components/Art'
import { useAuth } from '@/lib/auth'
import { isDemo } from '@/lib/supabase'

const STEPS = [
  { title: 'اقرأ', body: 'اختر كتاباً من المكتبة الرقمية في ستة مجالات معرفية.' },
  { title: 'وثّق', body: 'سجّل ملخصك وأفكارك وتحليلك في جواز القراءة.' },
  { title: 'أجب', body: 'أكمل تقييماً معرفياً قصيراً موقوتاً عن الكتاب.' },
  { title: 'اعتمد', body: 'يُحكَّم سجلّك دون كشف هويتك، ويُعتمد في جوازك.' },
]

const primary =
  'press inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand px-7 text-base font-bold text-white hover:bg-brand-ink'
const secondary =
  'press inline-flex h-12 items-center justify-center rounded-lg bg-white px-6 text-base font-medium text-ink ring-1 ring-inset ring-line-strong hover:bg-mist'

/** Short intro before sign-in: what the platform is, then straight to the service. */
export default function Intro() {
  const auth = useAuth()
  const cta = auth.session
    ? { to: auth.home, label: 'متابعة إلى المنصة' }
    : { to: isDemo ? '/login' : '/register', label: isDemo ? 'جرّب المنصة' : 'إنشاء حساب' }

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <section className="relative overflow-hidden bg-gradient-to-b from-brand-50 via-mist to-white">
        <Pattern opacity={0.06} />
        <header className="relative mx-auto flex h-16 max-w-5xl items-center justify-between px-5 sm:px-8">
          <Logo to="/" />
          {!auth.session && (
            <Link to="/login" className="text-sm text-muted transition-colors hover:text-ink">تسجيل الدخول</Link>
          )}
        </header>

        <div className="relative mx-auto grid max-w-5xl items-center gap-10 px-5 pb-16 pt-10 sm:px-8 sm:pb-20 sm:pt-16 lg:grid-cols-[1.1fr_1fr]">
         <div>
          <p className="animate-slide-up text-sm font-medium text-brand-ink">الكلية العسكرية التقنية</p>
          <h1 className="mt-4 max-w-2xl animate-slide-up text-3xl font-bold leading-[1.15] text-navy [animation-delay:40ms] [animation-fill-mode:backwards] sm:text-4xl">
            ما بعد الكتاب
          </h1>
          <p className="mt-6 max-w-xl animate-slide-up text-lg leading-8 text-muted [animation-delay:80ms] [animation-fill-mode:backwards]">
            اقرأ، ووثّق ما تعلّمته، وأثبت فهمك — في منصة واحدة تحفظ رحلتك المعرفية وتعتمدها.
          </p>
          <div className="mt-10 flex animate-slide-up flex-col gap-3 [animation-delay:120ms] [animation-fill-mode:backwards] sm:flex-row">
            <Link to={cta.to} className={primary}>
              {cta.label}
              <ArrowLeft className="size-4" aria-hidden />
            </Link>
            {!auth.session && <Link to="/login" className={secondary}>تسجيل الدخول</Link>}
          </div>
         </div>
          <HeroArt className="mx-auto w-full max-w-md animate-fade-in" />
        </div>
        <div className="relative h-px bg-line" aria-hidden />
      </section>

      <section className="mx-auto w-full max-w-5xl flex-1 px-5 py-16 sm:px-8 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
          <div>
            <h2 className="text-2xl font-bold text-navy">ما هي المنصة؟</h2>
            <p className="mt-3 text-base leading-8 text-muted">
              منصة الكلية للقراءة وتوثيق المعرفة: تقرأ كتاباً معتمداً، وتوثّق فهمك له، ثم يُقيَّم عملك ويُعتمد في جواز القراءة الرقمي الخاص بك.
            </p>
          </div>
          <ol className="divide-y divide-line border-y border-line">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex items-baseline gap-6 py-5">
                <span className="num w-6 shrink-0 text-base font-semibold text-brand-ink">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <p className="text-lg font-bold text-ink">{s.title}</p>
                  <p className="mt-1 text-base leading-7 text-muted">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-5 py-5 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© <span className="num">{new Date().getFullYear()}</span> الكلية العسكرية التقنية</p>
          <nav className="flex gap-6" aria-label="روابط قانونية">
            <Link to="/privacy" className="hover:text-ink">سياسة الخصوصية</Link>
            <Link to="/terms" className="hover:text-ink">الشروط والأحكام</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
