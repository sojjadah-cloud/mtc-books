import { Link } from 'react-router-dom'
import { BooksArt } from '@/components/Art'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { Button, ButtonLink, ErrorState, Notice, PageHeader, PageSkeleton, Progress, Section, Stat, Surface } from '@/components/ui'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { WeeklyChart, type WeekPoint } from '@/components/WeeklyChart'
import { errorMessage } from '@/lib/errors'
import { fmtDateTime, fmtNum, pct } from '@/lib/format'

export interface Overview {
  readers_total: number; readers_active_30d: number; books_active: number; downloads_total: number
  submissions_total: number; drafts: number; approved: number; rejected: number; revision_required: number
  awaiting_assignment: number; under_evaluation: number; in_assessment: number
  assignments_completed: number; assignments_open: number; assignments_overdue: number
  categories: { id: string; name_ar: string; capacity: number; books: number; submissions: number; approved: number }[]
}

export default function AdminOverview() {
  const q = useQuery({ queryKey: ['admin-overview'], queryFn: () => rpc<Overview>('admin_overview') })
  const weekly = useQuery({
    queryKey: ['admin-weekly'],
    queryFn: async () => {
      const since = new Date(Date.now() - 8 * 7 * 86_400_000).toISOString()
      const rows = unwrap(await supabase.from('reading_submissions').select('submitted_at, decided_at, status')
        .neq('status', 'draft')) as { submitted_at: string | null; decided_at: string | null; status: string }[]
      const weeks: WeekPoint[] = Array.from({ length: 8 }, (_, i) => {
        const start = new Date(Date.now() - (8 - i) * 7 * 86_400_000)
        return { label: new Intl.DateTimeFormat('ar-OM', { day: 'numeric', month: 'short' }).format(start), sent: 0, approved: 0 }
      })
      const idx = (iso: string | null) => {
        if (!iso || iso < since) return -1
        return Math.min(7, Math.floor((new Date(iso).getTime() - new Date(since).getTime()) / (7 * 86_400_000)))
      }
      for (const r of rows) {
        const a = idx(r.submitted_at); if (a >= 0) weeks[a].sent++
        const b = r.status === 'approved' ? idx(r.decided_at) : -1; if (b >= 0) weeks[b].approved++
      }
      return weeks
    },
  })
  if (q.isLoading) return <PageSkeleton kind="banner" />
  if (q.error) return <ErrorState error={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const o = q.data!
  const pending = o.in_assessment + o.awaiting_assignment + o.under_evaluation
  const completion = pct(o.assignments_completed, o.assignments_completed + o.assignments_open)
  const maxSubs = Math.max(1, ...o.categories.map((c) => c.submissions))

  return (
    <>
      <PageHeader art={<BooksArt className="h-28" />} title="نظرة عامة" description={`مؤشرات المنصة محسوبة مباشرة من قاعدة البيانات · ${fmtDateTime(new Date().toISOString())}`}
        actions={<Button variant="secondary" size="sm" className="no-print" icon={<Printer className="size-4" />} onClick={() => window.print()}>طباعة / PDF</Button>} />

      {o.awaiting_assignment > 0 && (
        <Surface className="mb-10 flex flex-col gap-3 bg-brand-50/60 ring-1 ring-inset ring-brand/25 border-transparent p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-base font-semibold"><span className="num">{fmtNum(o.awaiting_assignment)}</span> سجلات بانتظار إسنادها إلى محكّم</p>
            <p className="text-sm text-muted">أكملت التقييم المعرفي وهي جاهزة للتحكيم.</p>
          </div>
          <ButtonLink to="/admin/submissions?status=awaiting_assignment">إسناد السجلات <ArrowLeft className="size-4" aria-hidden /></ButtonLink>
        </Surface>
      )}
      {o.books_active === 0 && <div className="mb-10"><Notice tone="brand" title="المكتبة فارغة">ابدأ برفع الكتب المعتمدة من <Link to="/admin/library" className="underline">إدارة المكتبة</Link> ليتمكن القرّاء من البدء.</Notice></div>}

      <Surface className="mb-10 p-6">
        <dl className="grid grid-cols-2 gap-6 md:grid-cols-4">
          <Stat label="القرّاء المسجلون" value={fmtNum(o.readers_total)} hint={`${fmtNum(o.readers_active_30d)} نشط خلال 30 يوماً`} />
          <Stat label="الكتب المتاحة" value={fmtNum(o.books_active)} hint={`${fmtNum(o.downloads_total)} عملية تحميل`} />
          <Stat label="السجلات المرسلة" value={fmtNum(o.submissions_total)} hint={`${fmtNum(o.drafts)} مسودة لم تُرسل`} />
          <Stat label="إنجاز التحكيم" value={`${completion}%`} hint={o.assignments_overdue ? <span className="text-danger">{fmtNum(o.assignments_overdue)} متأخرة</span> : 'لا تأخير'} />
        </dl>
      </Surface>

      <Section title="النشاط الأسبوعي" className="mb-10">
        <Surface className="p-6">
          {weekly.data ? <WeeklyChart data={weekly.data} /> : <div className="h-52 animate-pulse rounded-md bg-line/60" />}
          <p className="mt-2 text-xs text-muted">آخر ثمانية أسابيع · كل عمود يبدأ من تاريخ أول يوم في الأسبوع.</p>
        </Surface>
      </Section>

      <div className="grid gap-10 lg:grid-cols-2">
        <Section title="حالة السجلات">
          <Surface className="divide-y divide-line">
            {[
              ['معتمدة', o.approved, 'success'],
              ['قيد المعالجة', pending, 'navy'],
              ['مطلوب تعديل', o.revision_required, 'brand'],
              ['غير معتمدة', o.rejected, 'navy'],
            ].map(([label, v]) => (
              <div key={label as string} className="flex items-center justify-between px-5 py-4 text-sm">
                <span>{label}</span>
                <span className="flex items-center gap-3">
                  <span className="num font-semibold">{fmtNum(v as number)}</span>
                  <span className="num w-12 text-end text-xs text-muted">{pct(v as number, o.submissions_total)}%</span>
                </span>
              </div>
            ))}
            <div className="px-5 py-4 text-xs text-muted">
              قيد المعالجة: <span className="num">{fmtNum(o.in_assessment)}</span> في التقييم المعرفي · <span className="num">{fmtNum(o.awaiting_assignment)}</span> بانتظار الإسناد · <span className="num">{fmtNum(o.under_evaluation)}</span> قيد التحكيم
            </div>
          </Surface>
        </Section>

        <Section title="المشاركة حسب المجال">
          <Surface className="space-y-4 p-6">
            {o.categories.map((c) => (
              <div key={c.id}>
                <div className="mb-2 flex justify-between gap-3 text-sm">
                  <span>{c.name_ar}</span>
                  <span className="num text-muted">{fmtNum(c.submissions)} سجل · {fmtNum(c.approved)} معتمد · {fmtNum(c.books)}/{fmtNum(c.capacity)} كتب</span>
                </div>
                <Progress value={(c.submissions / maxSubs) * 100} label={c.name_ar} />
              </div>
            ))}
          </Surface>
        </Section>
      </div>
    </>
  )
}
