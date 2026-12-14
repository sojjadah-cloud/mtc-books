import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { MailCheck } from 'lucide-react'
import { Button, EmptyState, Field, Input, Notice } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { isDemo, supabase } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { registerSchema } from '@/lib/validation'
import { AuthFrame } from './AuthFrame'

type Values = z.infer<typeof registerSchema>

export default function Register() {
  const auth = useAuth()
  const nav = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Values>({ resolver: zodResolver(registerSchema) })

  if (!auth.loading && auth.session) return <Navigate to={auth.home} replace />

  const onSubmit = handleSubmit(async (v) => {
    setError(null)
    // Only descriptive fields go in user metadata. The role is always assigned server-side.
    const { data, error } = await supabase.auth.signUp({
      email: v.email,
      password: v.password,
      options: {
        emailRedirectTo: `${window.location.origin}/login`,
        data: { full_name: v.full_name, institutional_number: v.institutional_number, department: v.department },
      },
    })
    if (error) return setError(errorMessage(error))
    if (data.session) {
      await supabase.rpc('log_session_event', { _event: 'login' })
      nav('/app', { replace: true })
    } else {
      setSentTo(v.email)
    }
  })

  if (sentTo) {
    return (
      <AuthFrame title="تحقق من بريدك">
        <EmptyState icon={<MailCheck className="size-5" />} title="أرسلنا رابط التفعيل"
          body={`أرسلنا رسالة تأكيد إلى ${sentTo}. افتح الرابط لتفعيل حسابك ثم سجّل الدخول.`}
          action={<Link to="/login" className="font-medium text-navy hover:underline">الانتقال إلى تسجيل الدخول</Link>} />
      </AuthFrame>
    )
  }

  return (
    <AuthFrame title="إنشاء حساب قارئ" description="سجّل ببياناتك المؤسسية لتبدأ جواز القراءة الخاص بك."
      footer={<>لديك حساب؟ <Link to="/login" className="font-medium text-navy underline-offset-4 hover:underline">تسجيل الدخول</Link></>}>
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="الاسم الكامل" htmlFor="full_name" required error={errors.full_name?.message}>
          <Input id="full_name" autoComplete="name" aria-invalid={!!errors.full_name} {...register('full_name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="الرقم المؤسسي" htmlFor="inst" required error={errors.institutional_number?.message}>
            <Input id="inst" dir="ltr" aria-invalid={!!errors.institutional_number} {...register('institutional_number')} />
          </Field>
          <Field label="القسم / الجهة" htmlFor="dept" required error={errors.department?.message}>
            <Input id="dept" aria-invalid={!!errors.department} {...register('department')} />
          </Field>
        </div>
        <Field label="البريد الإلكتروني" htmlFor="email" required error={errors.email?.message}>
          <Input id="email" type="email" dir="ltr" autoComplete="email" aria-invalid={!!errors.email} {...register('email')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="كلمة المرور" htmlFor="password" required error={errors.password?.message} hint="10 أحرف على الأقل، تتضمن حرفاً ورقماً.">
            <Input id="password" type="password" dir="ltr" autoComplete="new-password" aria-invalid={!!errors.password} {...register('password')} />
          </Field>
          <Field label="تأكيد كلمة المرور" htmlFor="confirm" required error={errors.confirm?.message}>
            <Input id="confirm" type="password" dir="ltr" autoComplete="new-password" aria-invalid={!!errors.confirm} {...register('confirm')} />
          </Field>
        </div>
        <div>
          <label className="flex items-start gap-3 text-sm leading-6 text-muted">
            <input type="checkbox" className="mt-1 size-4 accent-navy" {...register('accept')} />
            <span>أوافق على <Link to="/terms" target="_blank" className="text-navy underline">الشروط والأحكام</Link> و<Link to="/privacy" target="_blank" className="text-navy underline">سياسة الخصوصية</Link>.</span>
          </label>
          {errors.accept && <p role="alert" className="mt-1 text-xs text-danger">{errors.accept.message}</p>}
        </div>
        <Button type="submit" className="w-full" size="lg" loading={isSubmitting} disabled={isDemo}>إنشاء الحساب</Button>
        {isDemo && <p className="text-center text-xs text-muted">إنشاء الحسابات متاح بعد ربط قاعدة البيانات. للتجربة استخدم <Link to="/login" className="text-navy underline">الدخول التجريبي</Link>.</p>}
      </form>
    </AuthFrame>
  )
}
