import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link } from 'react-router-dom'
import { Button, Field, Input, Notice } from '@/components/ui'
import { isDemo, supabase } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { emailSchema } from '@/lib/validation'
import { AuthFrame } from './AuthFrame'

const schema = z.object({ email: emailSchema })

export default function ForgotPassword() {
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<{ email: string }>({ resolver: zodResolver(schema) })

  const onSubmit = handleSubmit(async ({ email }) => {
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
    // Same message whether or not the account exists (prevents account enumeration).
    if (error && !/not found/i.test(error.message)) return setError(errorMessage(error))
    setDone(true)
  })

  return (
    <AuthFrame title="استعادة كلمة المرور" description="أدخل بريدك وسنرسل لك رابطاً لتعيين كلمة مرور جديدة."
      footer={<Link to="/login" className="text-navy hover:underline">العودة إلى تسجيل الدخول</Link>}>
      {done ? (
        <Notice tone="success">إن كان البريد مسجلاً لدينا فستصلك رسالة خلال دقائق. تحقق من صندوق الوارد والبريد غير المرغوب.</Notice>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Notice tone="danger">{error}</Notice>}
          <Field label="البريد الإلكتروني" htmlFor="email" error={formState.errors.email?.message}>
            <Input id="email" type="email" dir="ltr" autoComplete="email" {...register('email')} />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={formState.isSubmitting} disabled={isDemo}>إرسال الرابط</Button>
        </form>
      )}
    </AuthFrame>
  )
}
