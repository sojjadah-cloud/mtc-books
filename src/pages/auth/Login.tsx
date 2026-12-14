import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Field, Input, Notice } from '@/components/ui'
import { useAuth, homeFor } from '@/lib/auth'
import { isDemo, supabase } from '@/lib/supabase'
import { demoSignIn } from '@/lib/demo/client'
import { errorMessage } from '@/lib/errors'
import { loginSchema } from '@/lib/validation'
import type { AppRole } from '@/lib/types'
import { AuthFrame } from './AuthFrame'

type Values = z.infer<typeof loginSchema>

export default function Login() {
  const auth = useAuth()
  const nav = useNavigate()
  const [params] = useSearchParams()
  const [error, setError] = useState<string | null>(null)
  const [deactivated] = useState(() => sessionStorage.getItem('btb:deactivated') === '1')
  const { register, handleSubmit, formState } = useForm<Values>({ resolver: zodResolver(loginSchema) })

  useEffect(() => { sessionStorage.removeItem('btb:deactivated') }, [])

  const next = params.get('next')
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : null
  if (!auth.loading && auth.session) return <Navigate to={safeNext ?? auth.home} replace />

  const onSubmit = handleSubmit(async (v) => {
    setError(null)
    const { data, error } = await supabase.auth.signInWithPassword({ email: v.email, password: v.password })
    if (error) return setError(errorMessage(error))
    await supabase.rpc('log_session_event', { _event: 'login' })
    const { data: roles } = await supabase.from('user_roles').select('role').eq('user_id', data.user.id)
    nav(safeNext ?? homeFor(((roles ?? []) as { role: AppRole }[]).map((r) => r.role)), { replace: true })
  })

  return (
    <AuthFrame title="تسجيل الدخول" description="منصة القراءة وتوثيق المعرفة — الكلية العسكرية التقنية."
      footer={<>ليس لديك حساب؟ <Link to="/register" className="font-medium text-navy underline-offset-4 hover:underline">إنشاء حساب</Link></>}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {deactivated && <Notice tone="danger">تم إيقاف هذا الحساب. تواصل مع إدارة المنصة.</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
        {!isDemo && <>
        <Field label="البريد الإلكتروني" htmlFor="email" error={formState.errors.email?.message}>
          <Input id="email" type="email" dir="ltr" autoComplete="email" aria-invalid={!!formState.errors.email} {...register('email')} />
        </Field>
        <Field label="كلمة المرور" htmlFor="password" error={formState.errors.password?.message}>
          <Input id="password" type="password" dir="ltr" autoComplete="current-password" aria-invalid={!!formState.errors.password} {...register('password')} />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm text-muted hover:text-navy">نسيت كلمة المرور؟</Link>
        </div>
        </>}
        {isDemo ? (
          <div className="space-y-2 pt-1">
            <p className="text-sm font-bold text-ink">دخول تجريبي بدون بيانات:</p>
            <div className="grid grid-cols-3 gap-2">
              {([['reader', 'قارئ'], ['judge', 'محكّم'], ['admin', 'مشرف']] as const).map(([r, l]) => (
                <Button key={r} type="button" variant={r === 'reader' ? 'primary' : 'secondary'} onClick={() => demoSignIn(r)}>{l}</Button>
              ))}
            </div>
          </div>
        ) : (
          <Button type="submit" className="w-full" size="lg" loading={formState.isSubmitting}>دخول</Button>
        )}
      </form>
    </AuthFrame>
  )
}
