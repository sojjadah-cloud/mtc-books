import { useState } from 'react'
import { FileSpreadsheet, Printer } from 'lucide-react'
import { Button, ButtonLink, PageHeader, Surface } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { downloadCsv } from '@/lib/csv'
import { errorMessage } from '@/lib/errors'
import { SUBMISSION_STATUS, DECISION } from '@/lib/status'
import type { Overview } from './Overview'
import type { ReaderRow } from './Readers'
import type { Decision, SubmissionStatus } from '@/lib/types'

const today = () => new Date().toISOString().slice(0, 10)
const iso = (v: string | null) => (v ? new Date(v).toISOString().replace('T', ' ').slice(0, 16) : '')

/** All exports read live data under the caller's own permissions (RLS + staff-only functions). */
const REPORTS: { key: string; title: string; body: string; run: () => Promise<void> }[] = [
  {
    key: 'readers', title: 'مشاركة القرّاء', body: 'كل قارئ مع عدد السجلات المرسلة والمعتمدة وعمليات التحميل وآخر نشاط.',
    run: async () => {
      const rows: ReaderRow[] = []
      for (let off = 0; ; off += 100) {
        const page = await rpc<ReaderRow[]>('admin_readers', { _limit: 100, _offset: off })
        rows.push(...page)
        if (page.length < 100) break
      }
      downloadCsv(`readers-${today()}.csv`,
        ['الاسم', 'الرقم المؤسسي', 'القسم', 'البريد', 'تاريخ التسجيل', 'آخر نشاط', 'سجلات مرسلة', 'معتمدة', 'قيد المعالجة', 'تحميلات', 'الحساب'],
        rows.map((r) => [r.full_name, r.institutional_number, r.department, r.email, iso(r.created_at), iso(r.last_activity_at), r.submitted, r.approved, r.pending, r.downloads, r.is_active ? 'نشط' : 'موقوف']))
    },
  },
  {
    key: 'submissions', title: 'السجلات ونتائج التحكيم', body: 'كل سجل مرسل مع حالته ودرجة التقييم المعرفي ونتيجة التحكيم.',
    run: async () => {
      const data = unwrap(await supabase.from('reading_submissions')
        .select('reference, status, submitted_at, decided_at, revision_count, profiles(full_name, institutional_number), books(title, reading_categories(name_ar)), assessments(score, max_score, attempt_no), evaluations(total_score, max_total, decision, finalized_at)')
        .neq('status', 'draft').order('submitted_at')) as unknown as {
          reference: string; status: SubmissionStatus; submitted_at: string; decided_at: string | null; revision_count: number
          profiles: { full_name: string; institutional_number: string | null } | null
          books: { title: string; reading_categories: { name_ar: string } | null } | null
          assessments: { score: number | null; max_score: number | null; attempt_no: number }[]
          evaluations: { total_score: number; max_total: number; decision: Decision; finalized_at: string }[]
        }[]
      downloadCsv(`submissions-${today()}.csv`,
        ['المرجع', 'القارئ', 'الرقم المؤسسي', 'الكتاب', 'المجال', 'الحالة', 'تاريخ الإرسال', 'التعديلات', 'التقييم المعرفي', 'درجة التحكيم', 'القرار', 'تاريخ القرار'],
        data.map((s) => {
          const a = [...s.assessments].sort((x, y) => y.attempt_no - x.attempt_no)[0]
          const e = [...s.evaluations].sort((x, y) => y.finalized_at.localeCompare(x.finalized_at))[0]
          return [s.reference, s.profiles?.full_name, s.profiles?.institutional_number, s.books?.title, s.books?.reading_categories?.name_ar,
            SUBMISSION_STATUS[s.status].label, iso(s.submitted_at), s.revision_count,
            a?.score != null ? `${a.score}/${a.max_score}` : '', e ? `${e.total_score}/${e.max_total}` : '', e ? DECISION[e.decision].label : '', iso(s.decided_at)]
        }))
    },
  },
  {
    key: 'categories', title: 'إحصاءات المجالات', body: 'عدد الكتب المنشورة والسجلات والمعتمد في كل مجال.',
    run: async () => {
      const o = await rpc<Overview>('admin_overview')
      downloadCsv(`categories-${today()}.csv`, ['المجال', 'السعة', 'كتب منشورة', 'سجلات مرسلة', 'معتمدة'],
        o.categories.map((c) => [c.name_ar, c.capacity, c.books, c.submissions, c.approved]))
    },
  },
  {
    key: 'assessments', title: 'أداء التقييم المعرفي', body: 'كل محاولة تقييم مع مدتها ودرجتها وما إذا أُغلقت تلقائياً.',
    run: async () => {
      const data = unwrap(await supabase.from('assessments')
        .select('attempt_no, status, started_at, submitted_at, auto_submitted, score, max_score, reading_submissions(reference, books(title))')
        .order('started_at')) as unknown as { attempt_no: number; status: string; started_at: string; submitted_at: string | null; auto_submitted: boolean; score: number | null; max_score: number | null; reading_submissions: { reference: string; books: { title: string } | null } | null }[]
      downloadCsv(`assessments-${today()}.csv`, ['المرجع', 'الكتاب', 'المحاولة', 'البدء', 'الإنهاء', 'المدة (دقائق)', 'إغلاق تلقائي', 'الدرجة', 'من'],
        data.map((a) => [a.reading_submissions?.reference, a.reading_submissions?.books?.title, a.attempt_no, iso(a.started_at), iso(a.submitted_at),
          a.submitted_at ? Math.round((new Date(a.submitted_at).getTime() - new Date(a.started_at).getTime()) / 6000) / 10 : '',
          a.auto_submitted ? 'نعم' : 'لا', a.score, a.max_score]))
    },
  },
  {
    key: 'activity', title: 'سجل النشاط', body: 'آخر 5000 حدث مسجّل في المنصة (دخول، تحميل، إرسال، تقييم، تحكيم، تغييرات إدارية).',
    run: async () => {
      const data = unwrap(await supabase.from('audit_logs').select('created_at, action, entity_type, entity_id, profiles(full_name)').order('created_at', { ascending: false }).limit(5000)) as unknown as
        { created_at: string; action: string; entity_type: string | null; entity_id: string | null; profiles: { full_name: string } | null }[]
      downloadCsv(`activity-${today()}.csv`, ['الوقت (UTC)', 'المستخدم', 'الحدث', 'النوع', 'المعرّف'],
        data.map((a) => [iso(a.created_at), a.profiles?.full_name, a.action, a.entity_type, a.entity_id]))
    },
  },
]

export default function Reports() {
  const toast = useToast()
  const [running, setRunning] = useState<string | null>(null)

  async function run(r: (typeof REPORTS)[number]) {
    setRunning(r.key)
    try { await r.run(); toast.success('جُهّز التقرير.') } catch (e) { toast.error(errorMessage(e)) } finally { setRunning(null) }
  }

  return (
    <>
      <PageHeader title="التقارير" description="تصدير بيانات حيّة بصيغة CSV تُفتح مباشرة في Excel، مع دعم كامل للعربية." />
      <Surface className="divide-y divide-line">
        {REPORTS.map((r) => (
          <div key={r.key} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-base font-medium">{r.title}</p>
              <p className="text-sm text-muted">{r.body}</p>
            </div>
            <Button variant="secondary" size="sm" icon={<FileSpreadsheet className="size-4" />} loading={running === r.key} onClick={() => run(r)}>تصدير CSV / Excel</Button>
          </div>
        ))}
      </Surface>
      <div className="mt-6 flex flex-col gap-3 rounded-lg bg-paper px-5 py-4 text-sm text-muted ring-1 ring-line sm:flex-row sm:items-center sm:justify-between">
        <p>لنسخة PDF من مؤشرات المنصة: افتح «نظرة عامة» واضغط «طباعة / PDF».</p>
        <ButtonLink to="/admin" size="sm" variant="ghost" icon={<Printer className="size-4" />}>فتح «نظرة عامة»</ButtonLink>
      </div>
    </>
  )
}
