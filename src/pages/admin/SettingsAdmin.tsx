import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, ErrorState, Field, Input, Notice, PageHeader, PageSkeleton, Section, Surface } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { supabase, unwrap } from '@/lib/supabase'
import { useSettings } from '@/lib/queries'
import { errorMessage } from '@/lib/errors'
import type { Criterion } from '@/lib/types'

const NUMERIC = [
  { key: 'assessment_duration_minutes', label: 'مدة التقييم المعرفي (دقائق)', min: 1, max: 120 },
  { key: 'questions_per_assessment', label: 'عدد الأسئلة في كل تقييم', min: 1, max: 20 },
  { key: 'max_attempts', label: 'عدد المحاولات المسموحة', min: 1, max: 5 },
  { key: 'evaluation_due_days', label: 'مهلة التحكيم الافتراضية (أيام)', min: 1, max: 60 },
]
const BOOLS = [
  { key: 'registration_open', label: 'التسجيل مفتوح للقرّاء الجدد' },
  { key: 'show_score_to_reader', label: 'إظهار الدرجات للقارئ' },
  { key: 'show_answers_to_reader', label: 'إظهار الإجابات الصحيحة للقارئ بعد التقييم' },
]

export default function SettingsAdmin() {
  const qc = useQueryClient()
  const toast = useToast()
  const { session } = useAuth()
  const settings = useSettings()
  const criteria = useQuery({ queryKey: ['criteria'], queryFn: async () => unwrap(await supabase.from('evaluation_criteria').select('*').order('sort_order')) as Criterion[] })
  const [vals, setVals] = useState<Record<string, string | boolean>>({})
  const [crit, setCrit] = useState<Criterion[]>([])
  const [saving, setSaving] = useState<string | null>(null)

  useEffect(() => { if (settings.data) setVals(Object.fromEntries(Object.entries(settings.data).map(([k, v]) => [k, typeof v === 'boolean' ? v : String(v)]))) }, [settings.data])
  useEffect(() => { if (criteria.data) setCrit(criteria.data) }, [criteria.data])

  async function saveSettings() {
    for (const n of NUMERIC) {
      const v = Number(vals[n.key])
      if (!Number.isInteger(v) || v < n.min || v > n.max) return toast.error(`«${n.label}» يجب أن يكون بين ${n.min} و${n.max}.`)
    }
    setSaving('settings')
    try {
      const rows = [...NUMERIC.map((n) => ({ key: n.key, value: Number(vals[n.key]) })), ...BOOLS.map((b) => ({ key: b.key, value: !!vals[b.key] }))]
        .map((r) => ({ ...r, updated_by: session!.user.id, updated_at: new Date().toISOString() }))
      unwrap(await supabase.from('system_settings').upsert(rows).select('key'))
      qc.invalidateQueries({ queryKey: ['settings'] })
      toast.success('حُفظت الإعدادات.')
    } catch (e) { toast.error(errorMessage(e)) } finally { setSaving(null) }
  }

  async function saveCriteria() {
    if (crit.some((c) => !c.label_ar.trim() || c.max_score < 1 || c.max_score > 100)) return toast.error('تحقق من أسماء المعايير ودرجاتها.')
    setSaving('criteria')
    try {
      for (const c of crit) {
        unwrap(await supabase.from('evaluation_criteria').update({ label_ar: c.label_ar.trim(), max_score: c.max_score, is_active: c.is_active }).eq('id', c.id).select('id').single())
      }
      qc.invalidateQueries({ queryKey: ['criteria'] })
      toast.success('حُفظت معايير التحكيم.')
    } catch (e) { toast.error(errorMessage(e)) } finally { setSaving(null) }
  }

  if (settings.isLoading || criteria.isLoading) return <PageSkeleton />
  if (settings.error || criteria.error) return <ErrorState error={errorMessage(settings.error ?? criteria.error)} />
  const total = crit.filter((c) => c.is_active).reduce((s, c) => s + c.max_score, 0)

  return (
    <>
      <PageHeader title="الإعدادات" description="قواعد المسابقة والتقييم والتحكيم. تُسجَّل كل التغييرات في سجل النشاط." />
      <div className="grid gap-10 lg:grid-cols-2">
        <Section title="التقييم والمشاركة">
          <Surface className="space-y-4 p-6">
            {NUMERIC.map((n) => (
              <Field key={n.key} label={n.label} htmlFor={n.key}>
                <Input id={n.key} type="number" min={n.min} max={n.max} dir="ltr" className="max-w-32" value={String(vals[n.key] ?? '')} onChange={(e) => setVals({ ...vals, [n.key]: e.target.value })} />
              </Field>
            ))}
            <div className="space-y-3 border-t border-line pt-4">
              {BOOLS.map((b) => (
                <label key={b.key} className="flex items-center gap-3 text-sm">
                  <input type="checkbox" className="size-4 accent-navy" checked={!!vals[b.key]} onChange={(e) => setVals({ ...vals, [b.key]: e.target.checked })} />{b.label}
                </label>
              ))}
            </div>
            <div className="flex justify-end border-t border-line pt-4"><Button onClick={saveSettings} loading={saving === 'settings'}>حفظ الإعدادات</Button></div>
          </Surface>
        </Section>

        <Section title="معايير التحكيم">
          <Surface className="space-y-3 p-6">
            {crit.map((c, i) => (
              <div key={c.id} className="grid grid-cols-[auto_1fr_88px] items-center gap-3">
                <input type="checkbox" className="size-4 accent-navy" checked={c.is_active} aria-label={`تفعيل ${c.label_ar}`}
                  onChange={(e) => setCrit(crit.map((x, j) => (j === i ? { ...x, is_active: e.target.checked } : x)))} />
                <Input value={c.label_ar} aria-label="اسم المعيار" onChange={(e) => setCrit(crit.map((x, j) => (j === i ? { ...x, label_ar: e.target.value } : x)))} />
                <Input type="number" min={1} max={100} dir="ltr" aria-label="الدرجة القصوى" value={c.max_score}
                  onChange={(e) => setCrit(crit.map((x, j) => (j === i ? { ...x, max_score: Number(e.target.value) } : x)))} />
              </div>
            ))}
            <p className="flex justify-between border-t border-line pt-3 text-sm"><span>المجموع</span><span className="num font-semibold">{total}</span></p>
            {total !== 100 && <Notice tone="warning">مجموع المعايير النشطة {total} وليس 100.</Notice>}
            <p className="text-xs text-muted">التعديل يسري على التقييمات الجديدة فقط؛ تُحفظ نسخة من المعايير مع كل تقييم معتمد.</p>
            <div className="flex justify-end"><Button onClick={saveCriteria} loading={saving === 'criteria'}>حفظ المعايير</Button></div>
          </Surface>
        </Section>
      </div>
    </>
  )
}
