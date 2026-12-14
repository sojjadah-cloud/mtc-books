import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Gavel, UserPlus } from 'lucide-react'
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Input, PageHeader, PageSkeleton, Surface } from '@/components/ui'
import { DataTable } from '@/components/DataTable'
import { useToast } from '@/components/ui/toast'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { createStaffAccount, STAFF_ERRORS } from '@/lib/staff'
import { errorMessage } from '@/lib/errors'
import { fmtNum } from '@/lib/format'

export interface JudgeLoad {
  user_id: string; display_code: string; full_name: string; email: string; specialization: string | null
  is_active: boolean; max_load: number; open_count: number; completed_count: number; overdue_count: number; avg_hours_to_complete: number | null
}

export default function Judges() {
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['judge-workload'], queryFn: () => rpc<JudgeLoad[]>('admin_judge_workload') })
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)

  async function toggle(j: JudgeLoad) {
    setBusy(j.user_id)
    try {
      unwrap(await supabase.from('judges').update({ is_active: !j.is_active }).eq('user_id', j.user_id).select('user_id').single())
      qc.invalidateQueries({ queryKey: ['judge-workload'] })
      toast.success(j.is_active ? 'أُوقف المحكّم عن استلام سجلات جديدة.' : 'أُعيد تفعيل المحكّم.')
    } catch (e) { toast.error(errorMessage(e)) } finally { setBusy(null) }
  }

  if (q.isLoading) return <PageSkeleton kind="list" />
  if (q.error) return <ErrorState error={errorMessage(q.error)} onRetry={() => q.refetch()} />

  return (
    <>
      <PageHeader title="المحكّمون" description="حسابات المحكّمين وأعباء التقييم ومؤشرات الإنجاز."
        actions={<Button icon={<UserPlus className="size-4" />} onClick={() => setCreating(true)}>إضافة محكّم</Button>} />
      <Surface>
        <DataTable rows={q.data ?? []} rowKey={(j) => j.user_id}
          empty={<EmptyState icon={<Gavel className="size-5" />} title="لا يوجد محكّمون بعد" body="أضف حسابات المحكّمين المعتمدين من الكلية." />}
          columns={[
            { key: 'name', header: 'المحكّم', primary: true, render: (j) => <><span>{j.full_name}</span> <span className="latin text-xs text-muted">{j.display_code}</span></> },
            { key: 'spec', header: 'التخصص', render: (j) => j.specialization ?? '—' },
            { key: 'open', header: 'مفتوحة', render: (j) => <span className="num">{fmtNum(Number(j.open_count))} / {fmtNum(j.max_load)}</span> },
            { key: 'late', header: 'متأخرة', render: (j) => <span className={`num ${Number(j.overdue_count) ? 'text-danger' : ''}`}>{fmtNum(Number(j.overdue_count))}</span> },
            { key: 'done', header: 'مكتملة', render: (j) => <span className="num">{fmtNum(Number(j.completed_count))}</span> },
            { key: 'avg', header: 'متوسط الإنجاز', render: (j) => j.avg_hours_to_complete != null ? `${fmtNum(Number(j.avg_hours_to_complete))} ساعة` : '—' },
            { key: 'st', header: 'الحالة', render: (j) => <Badge tone={j.is_active ? 'success' : 'neutral'}>{j.is_active ? 'نشط' : 'موقوف'}</Badge> },
            { key: 'act', header: '', className: 'text-end', render: (j) => (
              <Button size="sm" variant="ghost" loading={busy === j.user_id} onClick={() => toggle(j)}>{j.is_active ? 'إيقاف' : 'تفعيل'}</Button>
            ) },
          ]} />
      </Surface>
      {creating && <CreateStaffDialog role="judge" onClose={() => setCreating(false)} onCreated={() => qc.invalidateQueries({ queryKey: ['judge-workload'] })} />}
    </>
  )
}

export function CreateStaffDialog({ role, onClose, onCreated }: { role: 'judge' | 'admin' | 'super_admin'; onClose: () => void; onCreated: () => void }) {
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [spec, setSpec] = useState('')
  const [saving, setSaving] = useState(false)
  const label = role === 'judge' ? 'محكّم' : role === 'admin' ? 'مشرف' : 'مدير نظام'

  async function save() {
    setSaving(true)
    try {
      await createStaffAccount({ email, full_name: name, role, specialization: spec })
      toast.success(`أُنشئ حساب ال${label} وأُرسل إليه رابط تعيين كلمة المرور.`)
      onCreated()
      onClose()
    } catch (e) {
      toast.error(STAFF_ERRORS[(e as Error).message] ?? errorMessage(e))
    } finally { setSaving(false) }
  }

  return (
    <Dialog open onClose={onClose} title={`إضافة ${label}`}
      footer={<><Button variant="secondary" onClick={onClose}>إلغاء</Button><Button onClick={save} loading={saving} disabled={!email || name.trim().length < 2}>إنشاء الحساب</Button></>}>
      <div className="space-y-4">
        <Field label="الاسم الكامل" htmlFor="sname" required><Input id="sname" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="البريد الإلكتروني" htmlFor="semail" required hint="سيُرسل إليه رابط لتعيين كلمة المرور.">
          <Input id="semail" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {role === 'judge' && <Field label="التخصص" htmlFor="sspec"><Input id="sspec" value={spec} onChange={(e) => setSpec(e.target.value)} /></Field>}
      </div>
    </Dialog>
  )
}
