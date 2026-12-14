import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate } from 'react-router-dom'
import { Button, Field, Input, Notice } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { passwordSchema } from '@/lib/validation'
import { useToast } from '@/components/ui/toast'
import { AuthFrame } from './AuthFrame'

const schema = z.object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'كلمتا المرور غير متطابقتين' })

export default function ResetPassword() {
  const auth = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const [error, setError] = useState<string | null>(null)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) })

  const onSubmit = handleSubmit(async ({ password }) => {
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) return setError(errorMessage(error))
    toast.success('تم تعيين كلمة المرور الجديدة.')
    nav(auth.home, { replace: true })
  })

  return (
    <AuthFrame title="تعيين كلمة مرور جديدة">
      {!auth.loading && !auth.session ? (
        <Notice tone="warning">الرابط غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً من صفحة استعادة كلمة المرور.</Notice>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error && <Notice tone="danger">{error}</Notice>}
          <Field label="كلمة المرور الجديدة" htmlFor="password" error={errors.password?.message} hint="10 أحرف على الأقل، تتضمن حرفاً ورقماً.">
            <Input id="password" type="password" dir="ltr" autoComplete="new-password" {...register('password')} />
          </Field>
          <Field label="تأكيد كلمة المرور" htmlFor="confirm" error={errors.confirm?.message}>
            <Input id="confirm" type="password" dir="ltr" autoComplete="new-password" {...register('confirm')} />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>حفظ كلمة المرور</Button>
        </form>
      )}
    </AuthFrame>
  )
}
