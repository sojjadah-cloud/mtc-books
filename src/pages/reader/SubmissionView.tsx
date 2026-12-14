import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Award, PenLine, Timer, Trash2 } from 'lucide-react'
import {
  Badge, Button, ButtonLink, ConfirmDialog, EmptyState, ErrorState, Notice, PageHeader, PageSkeleton, Section, Surface, cx,
} from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { DECISION, SUBMISSION_STATUS } from '@/lib/status'
import { SUBMISSION_FIELDS } from '@/lib/validation'
import { errorMessage } from '@/lib/errors'
import { fmtDate, fmtDateTime, fmtNum } from '@/lib/format'
import type { Decision, Submission } from '@/lib/types'

interface Results {
  assessments: { id: string; attempt_no: number; status: string; started_at: string; submitted_at: string | null; auto_submitted: boolean; score: number | null; max_score: number | null }[]
  evaluations: { decision: Decision; total_score: number | null; max_total: number | null; scores: { label_ar: string; score: number; max_score: number }[] | null; notes_to_reader: string | null; finalized_at: string }[]
}

const TIMELINE: { key: string; label: string }[] = [
  { key: 'draft', label: 'التوثيق' },
  { key: 'submitted', label: 'الإرسال' },
  { key: 'awaiting_assignment', label: 'التقييم المعرفي' },
  { key: 'under_evaluation', label: 'التحكيم' },
  { key: 'decided', label: 'القرار' },
]
const stageIndex = (s: Submission['status']) =>
  s === 'draft' ? 0 : s === 'submitted' ? 1 : s === 'awaiting_assignment' ? 2 : s === 'under_evaluation' ? 3 : 4

export default function SubmissionView() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const sub = useQuery({
    queryKey: ['submission', id],
    queryFn: async () => unwrap(await supabase.from('reading_submissions')
      .select('*, books(title, author, reading_categories(name_ar))').eq('id', id!).maybeSingle()) as
      (Submission & { books: { title: string; author: string; reading_categories: { name_ar: string } | null } | null }) | null,
  })
  const results = useQuery({
    queryKey: ['submission-results', id],
    enabled: !!sub.data && sub.data.status !== 'draft',
    queryFn: () => rpc<Results>('reader_submission_results', { _submission: id }),
  })

  const del = useMutation({
    mutationFn: async () => unwrap(await supabase.from('reading_submissions').delete().eq('id', id!).select('id')),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['my-submissions'] }); toast.success('حُذفت المسودة.'); nav('/app/passport') },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (sub.isLoading) return <PageSkeleton />
  if (sub.error) return <ErrorState error={errorMessage(sub.error)} onRetry={() => sub.refetch()} />
  const s = sub.data
  if (!s) return <EmptyState title="السجل غير موجود" action={<Link to="/app/passport" className="text-navy hover:underline">العودة إلى الجواز</Link>} />

  const st = SUBMISSION_STATUS[s.status]
  const stage = stageIndex(s.status)
  const latestEval = results.data?.evaluations[0]

  return (
    <>
      <PageHeader eyebrow={<Link to="/app/passport" className="hover:text-navy">جواز القراءة</Link>}
        title={s.books?.title ?? 'سجل قرائي'}
        description={`${s.books?.author ?? ''} · ${s.books?.reading_categories?.name_ar ?? ''}`}
        actions={<>
          {s.status === 'draft' && <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>حذف المسودة</Button>}
          {(s.status === 'draft' || s.status === 'revision_required') &&
            <ButtonLink to={`/app/passport/${s.id}/edit`} icon={<PenLine className="size-4" />}>{s.status === 'draft' ? 'متابعة الكتابة' : 'تعديل وإعادة الإرسال'}</ButtonLink>}
          {s.status === 'approved' && <ButtonLink to={`/app/passport/${s.id}/certificate`} variant="brand" icon={<Award className="size-4" />}>عرض الشهادة</ButtonLink>}
          {s.status === 'submitted' && <ButtonLink to={`/app/assessment/${s.id}`} icon={<Timer className="size-4" />}>بدء التقييم المعرفي</ButtonLink>}
        </>} />

      <Surface className="mb-10 p-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
          <Badge tone={st.tone}>{st.label}</Badge>
          {s.reference && <span>المرجع <span className="latin text-ink">{s.reference}</span></span>}
          {s.submitted_at && <span>أُرسل {fmtDate(s.submitted_at)}</span>}
          {s.revision_count > 0 && <span>عدد التعديلات <span className="num">{fmtNum(s.revision_count)}</span></span>}
        </div>
        <ol className="mt-6 grid grid-cols-5 gap-2" aria-label="مراحل السجل">
          {TIMELINE.map((t, i) => (
            <li key={t.key}>
              <div className={cx('h-1 rounded-full', i <= stage ? (i === 4 && s.status !== 'approved' ? 'bg-warning' : 'bg-navy') : 'bg-line')} />
              <p className={cx('mt-2 text-xs', i <= stage ? 'text-ink' : 'text-subtle')}>{t.label}</p>
            </li>
          ))}
        </ol>
      </Surface>

      {latestEval && (
        <Section title="نتيجة التحكيم" className="mb-10">
          <Surface className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Badge tone={DECISION[latestEval.decision].tone}>{DECISION[latestEval.decision].label}</Badge>
              {latestEval.total_score != null && (
                <p className="text-sm">الدرجة <span className="num text-xl font-semibold">{fmtNum(Number(latestEval.total_score))}</span>
                  <span className="num text-muted"> / {fmtNum(Number(latestEval.max_total))}</span></p>
              )}
            </div>
            {latestEval.scores && (
              <dl className="mt-4 grid gap-x-8 gap-y-2 border-t border-line pt-4 text-sm sm:grid-cols-2">
                {latestEval.scores.map((c) => (
                  <div key={c.label_ar} className="flex justify-between gap-3">
                    <dt className="text-muted">{c.label_ar}</dt>
                    <dd className="num">{fmtNum(c.score)} / {fmtNum(c.max_score)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {latestEval.notes_to_reader && (
              <div className="mt-4 border-t border-line pt-4">
                <p className="text-xs font-medium text-muted">ملاحظات المحكّم</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-7">{latestEval.notes_to_reader}</p>
              </div>
            )}
            <p className="mt-4 text-xs text-subtle">صدر القرار {fmtDateTime(latestEval.finalized_at)}</p>
          </Surface>
        </Section>
      )}

      {(results.data?.assessments.length ?? 0) > 0 && (
        <Section title="التقييم المعرفي" className="mb-10">
          <ul className="divide-y divide-line rounded-lg border border-line bg-white">
            {results.data!.assessments.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>المحاولة <span className="num">{fmtNum(a.attempt_no)}</span> · {fmtDateTime(a.submitted_at ?? a.started_at)}
                  {a.auto_submitted && <span className="text-xs text-warning"> (أُغلق تلقائياً عند انتهاء الوقت)</span>}</span>
                {a.status === 'in_progress' ? <Badge tone="brand">جارٍ</Badge>
                  : a.score != null ? <span className="num font-medium">{fmtNum(Number(a.score))} / {fmtNum(Number(a.max_score))}</span>
                  : <Badge tone="success">مكتمل</Badge>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {s.status === 'submitted' && (
        <div className="mb-10"><Notice tone="brand" title="بقيت خطوة واحدة">أكمل التقييم المعرفي القصير ليدخل سجلّك قائمة التحكيم.</Notice></div>
      )}

      <Section title="محتوى السجل">
        <Surface className="divide-y divide-line">
          {SUBMISSION_FIELDS.map((f) => (
            <div key={f.key} className="px-5 py-5">
              <h3 className="text-sm font-medium text-muted">{f.label}</h3>
              <p className="mt-2 whitespace-pre-line text-base leading-8">{s[f.key] || <span className="text-subtle">—</span>}</p>
            </div>
          ))}
        </Surface>
      </Section>

      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => del.mutate()} loading={del.isPending}
        danger title="حذف المسودة" confirmLabel="حذف نهائياً" body="سيُحذف محتوى هذه المسودة نهائياً ولا يمكن استرجاعه." />
    </>
  )
}
