import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, PageHeader, PageSkeleton, Section, Stat, Surface } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { DECISION, SUBMISSION_STATUS } from '@/lib/status'
import { errorMessage } from '@/lib/errors'
import { fmtDate, fmtDateTime, fmtNum } from '@/lib/format'
import type { Decision, Profile, SubmissionStatus } from '@/lib/types'

const EVENT_LABEL: Record<string, string> = {
  'auth.registered': 'إنشاء الحساب', 'auth.login': 'تسجيل الدخول', 'auth.logout': 'تسجيل الخروج',
  'book.started': 'بدء قراءة كتاب', 'book.downloaded': 'تحميل كتاب', 'submission.submitted': 'إرسال سجل قرائي',
  'assessment.started': 'بدء تقييم معرفي', 'assessment.completed': 'إكمال تقييم معرفي', 'assessment.skipped': 'تجاوز التقييم',
  'account.activated': 'تفعيل الحساب', 'account.deactivated': 'إيقاف الحساب',
}

export default function ReaderDetail() {
  const { id } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  const q = useQuery({
    queryKey: ['admin-reader', id],
    queryFn: async () => {
      const [p, subs, act, assess, audit, passport] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', id!).maybeSingle(),
        supabase.from('reading_submissions').select('id, reference, status, submitted_at, updated_at, books(title), evaluations(decision, total_score, max_total, finalized_at)').eq('reader_id', id!).order('updated_at', { ascending: false }),
        supabase.from('reader_book_activity').select('id, activity_type, created_at, books(title)').eq('reader_id', id!).eq('activity_type', 'downloaded').order('created_at', { ascending: false }).limit(50),
        supabase.from('assessments').select('id, attempt_no, status, started_at, submitted_at, score, max_score, auto_submitted, reading_submissions(reference)').eq('reader_id', id!).order('started_at', { ascending: false }),
        supabase.from('audit_logs').select('id, action, created_at').eq('actor_id', id!).order('created_at', { ascending: false }).limit(40),
        supabase.from('reading_passports').select('passport_no').eq('reader_id', id!).maybeSingle(),
      ])
      return {
        profile: unwrap(p) as Profile | null,
        subs: unwrap(subs) as unknown as { id: string; reference: string | null; status: SubmissionStatus; submitted_at: string | null; updated_at: string; books: { title: string } | null; evaluations: { decision: Decision; total_score: number; max_total: number; finalized_at: string }[] }[],
        downloads: unwrap(act) as unknown as { id: string; created_at: string; books: { title: string } | null }[],
        assessments: unwrap(assess) as unknown as { id: string; attempt_no: number; status: string; started_at: string; submitted_at: string | null; score: number | null; max_score: number | null; auto_submitted: boolean; reading_submissions: { reference: string | null } | null }[],
        audit: unwrap(audit) as { id: number; action: string; created_at: string }[],
        passport: unwrap(passport) as { passport_no: string } | null,
      }
    },
  })

  async function toggleActive() {
    if (!q.data?.profile) return
    setBusy(true)
    try {
      await rpc('admin_set_user_active', { _user: id, _active: !q.data.profile.is_active })
      toast.success(q.data.profile.is_active ? 'أُوقف الحساب.' : 'فُعّل الحساب.')
      qc.invalidateQueries({ queryKey: ['admin-reader', id] })
      qc.invalidateQueries({ queryKey: ['admin-readers'] })
    } catch (e) { toast.error(errorMessage(e)) } finally { setBusy(false); setConfirm(false) }
  }

  if (q.isLoading) return <PageSkeleton />
  if (q.error) return <ErrorState error={errorMessage(q.error)} onRetry={() => q.refetch()} />
  const d = q.data!
  if (!d.profile) return <EmptyState title="القارئ غير موجود" />
  const p = d.profile

  return (
    <>
      <PageHeader eyebrow={<Link to="/admin/readers" className="hover:text-navy">القرّاء</Link>} title={p.full_name}
        description={[p.institutional_number, p.department].filter(Boolean).join(' · ')}
        actions={<Button variant={p.is_active ? 'secondary' : 'primary'} onClick={() => setConfirm(true)}>{p.is_active ? 'إيقاف الحساب' : 'تفعيل الحساب'}</Button>} />

      <Surface className="mb-10 p-6">
        <dl className="grid grid-cols-2 gap-6 md:grid-cols-4">
          <Stat label="كتب معتمدة" value={fmtNum(d.subs.filter((s) => s.status === 'approved').length)} />
          <Stat label="سجلات مرسلة" value={fmtNum(d.subs.filter((s) => s.status !== 'draft').length)} />
          <Stat label="عمليات التحميل" value={fmtNum(d.downloads.length)} hint="لا تُحتسب إنجازاً" />
          <Stat label="محاولات التقييم" value={fmtNum(d.assessments.length)} />
        </dl>
        <dl className="mt-6 grid gap-4 border-t border-line pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-muted">البريد</dt><dd className="latin truncate">{p.email}</dd></div>
          <div><dt className="text-muted">الهاتف</dt><dd className="latin">{p.phone ?? '—'}</dd></div>
          <div><dt className="text-muted">رقم الجواز</dt><dd className="latin">{d.passport?.passport_no ?? '—'}</dd></div>
          <div><dt className="text-muted">الحالة</dt><dd><Badge tone={p.is_active ? 'success' : 'neutral'}>{p.is_active ? 'نشط' : 'موقوف'}</Badge></dd></div>
        </dl>
      </Surface>

      <div className="grid gap-10 lg:grid-cols-2">
        <Section title="السجلات القرائية">
          {d.subs.length === 0 ? <Surface className="p-6 text-center text-sm text-muted">لا توجد سجلات.</Surface> : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-white">
              {d.subs.map((s) => {
                const ev = s.evaluations.sort((a, b) => b.finalized_at.localeCompare(a.finalized_at))[0]
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{s.books?.title}</p>
                      <p className="text-xs text-muted"><span className="latin">{s.reference ?? 'مسودة'}</span> · {fmtDate(s.submitted_at ?? s.updated_at)}
                        {ev && <> · {DECISION[ev.decision].label} <span className="num">{fmtNum(Number(ev.total_score))}/{fmtNum(Number(ev.max_total))}</span></>}</p>
                    </div>
                    <Badge tone={SUBMISSION_STATUS[s.status].tone}>{SUBMISSION_STATUS[s.status].label}</Badge>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>

        <Section title="التسلسل الزمني للنشاط">
          {d.audit.length === 0 ? <Surface className="p-6 text-center text-sm text-muted">لا يوجد نشاط مسجّل.</Surface> : (
            <ol className="relative space-y-4 border-s border-line ps-5">
              {d.audit.map((a) => (
                <li key={a.id} className="relative">
                  <span className="absolute -start-[25px] top-2 size-2 rounded-full bg-navy/40" />
                  <p className="text-sm">{EVENT_LABEL[a.action] ?? a.action}</p>
                  <p className="text-xs text-muted">{fmtDateTime(a.created_at)}</p>
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section title="محاولات التقييم المعرفي">
          {d.assessments.length === 0 ? <Surface className="p-6 text-center text-sm text-muted">لا توجد محاولات.</Surface> : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-white text-sm">
              {d.assessments.map((a) => (
                <li key={a.id} className="flex justify-between gap-3 px-4 py-3">
                  <span><span className="latin">{a.reading_submissions?.reference}</span> · محاولة <span className="num">{a.attempt_no}</span> · {fmtDateTime(a.started_at)}</span>
                  <span className="num">{a.score != null ? `${fmtNum(Number(a.score))}/${fmtNum(Number(a.max_score))}` : a.status === 'in_progress' ? 'جارٍ' : '—'}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="سجل التحميل">
          {d.downloads.length === 0 ? <Surface className="p-6 text-center text-sm text-muted">لم يُحمّل أي كتاب.</Surface> : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-white text-sm">
              {d.downloads.map((x) => (
                <li key={x.id} className="flex justify-between gap-3 px-4 py-3"><span className="truncate">{x.books?.title}</span><span className="shrink-0 text-xs text-muted">{fmtDateTime(x.created_at)}</span></li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={toggleActive} loading={busy} danger={p.is_active}
        title={p.is_active ? 'إيقاف حساب القارئ' : 'تفعيل حساب القارئ'} confirmLabel={p.is_active ? 'إيقاف' : 'تفعيل'}
        body={p.is_active ? 'لن يتمكن القارئ من الدخول أو الوصول إلى بياناته حتى يُعاد تفعيل الحساب. تبقى سجلاته محفوظة.' : 'سيستعيد القارئ إمكانية الدخول إلى المنصة.'} />
    </>
  )
}
