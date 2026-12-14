import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link } from 'react-router-dom'
import { Button, Field, Input, PageHeader, Section, Surface } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { supabase, unwrap } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { fmtDate } from '@/lib/format'

const schema = z.object({
  full_name: z.string().trim().min(3, 'أدخل الاسم الكامل').max(120),
  department: z.string().trim().max(120),
  phone: z.string().trim().regex(/^$|^[0-9+\- ]{6,20}$/, 'رقم هاتف غير صالح'),
})
type Values = z.infer<typeof schema>

export default function Profile() {
  const { profile, refreshProfile } = useAuth()
  const toast = useToast()
  const [sendingReset, setSendingReset] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting, isDirty }, reset } = useForm<Values>({
    resolver: zodResolver(schema),
    values: { full_name: profile?.full_name ?? '', department: profile?.department ?? '', phone: profile?.phone ?? '' },
  })

  const onSubmit = handleSubmit(async (v) => {
    try {
      // Only these columns are writable by the user (column-level grants in the database).
      unwrap(await supabase.from('profiles').update({
        full_name: v.full_name, department: v.department || null, phone: v.phone || null,
      }).eq('id', profile!.id).select('id').single())
      await refreshProfile()
      reset(v)
      toast.success('تم حفظ بياناتك.')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  })

  async function sendReset() {
    if (!profile) return
    setSendingReset(true)
    const { error } = await supabase.auth.resetPasswordForEmail(profile.email, { redirectTo: `${window.location.origin}/reset-password` })
    setSendingReset(false)
    if (error) toast.error(errorMessage(error))
    else toast.success('أرسلنا رابط تغيير كلمة المرور إلى بريدك.')
  }

  return (
    <>
      <PageHeader title="الملف الشخصي" description="بياناتك المؤسسية وإعدادات حسابك." />
      <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
        <Section title="البيانات الشخصية">
          <Surface className="p-6">
            <form onSubmit={onSubmit} className="space-y-6" noValidate>
              <Field label="الاسم الكامل" htmlFor="full_name" required error={errors.full_name?.message}>
                <Input id="full_name" {...register('full_name')} aria-invalid={!!errors.full_name} />
              </Field>
              <div className="grid gap-6 sm:grid-cols-2">
                <Field label="القسم / الجهة" htmlFor="department" error={errors.department?.message}>
                  <Input id="department" {...register('department')} />
                </Field>
                <Field label="رقم الهاتف" htmlFor="phone" error={errors.phone?.message}>
                  <Input id="phone" dir="ltr" inputMode="tel" {...register('phone')} aria-invalid={!!errors.phone} />
                </Field>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <Field label="البريد الإلكتروني" htmlFor="email" hint="لا يمكن تغييره من هنا.">
                  <Input id="email" dir="ltr" value={profile?.email ?? ''} disabled readOnly />
                </Field>
                <Field label="الرقم المؤسسي" htmlFor="inst" hint="يُعدَّل من قِبل الإدارة فقط.">
                  <Input id="inst" dir="ltr" value={profile?.institutional_number ?? ''} disabled readOnly />
                </Field>
              </div>
              <div className="flex justify-end border-t border-line pt-5">
                <Button type="submit" loading={isSubmitting} disabled={!isDirty}>حفظ التغييرات</Button>
              </div>
            </form>
          </Surface>
        </Section>
        <Section title="الأمان والخصوصية">
          <Surface className="space-y-6 p-6 text-sm">
            <div>
              <p className="font-medium">كلمة المرور</p>
              <p className="mt-1 text-sm text-muted">سنرسل لك رابطاً آمناً لتعيين كلمة مرور جديدة.</p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={sendReset} loading={sendingReset}>تغيير كلمة المرور</Button>
            </div>
            <div className="border-t border-line pt-5">
              <p className="font-medium">بياناتك</p>
              <p className="mt-1 text-sm leading-6 text-muted">
                لطلب نسخة من بياناتك أو إيقاف حسابك، تواصل مع إدارة المنصة. اطّلع على <Link to="/privacy" className="text-navy underline">سياسة الخصوصية</Link>.
              </p>
            </div>
            <p className="border-t border-line pt-5 text-xs text-muted">عضو منذ {fmtDate(profile?.created_at)}</p>
          </Surface>
        </Section>
      </div>
    </>
  )
}
