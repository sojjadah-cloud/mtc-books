import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { EyeOff, GitCompare } from 'lucide-react'
import {
  Badge, Button, ConfirmDialog, EmptyState, ErrorState, Field, Input, Notice, PageHeader, PageSkeleton, Section, Surface, Textarea, cx,
} from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { rpc } from '@/lib/supabase'
import { DECISION } from '@/lib/status'
import { SUBMISSION_FIELDS, type SubmissionFieldKey } from '@/lib/validation'
import { diffWords } from '@/lib/diff'
import { errorMessage } from '@/lib/errors'
import { fmtDate, fmtDateTime, fmtNum } from '@/lib/format'
import type { Decision } from '@/lib/types'

/** Everything here comes from judge_get_submission(), which never selects identity columns. */
interface AnonSubmission {
  assignment_id: string; assignment_status: 'assigned' | 'completed'; due_at: string | null
  reference: string; submitted_at: string; revision_count: number
  book: { title: string; author: string; page_count: number | null; category: string }
  book_description: string; summary: string; main_ideas: string; learnings: string; personal_analysis: string; practical_applications: string
  assessment: { score: number; max_score: number; auto_submitted: boolean; short_answers: { prompt: string; answer: string | null }[] } | null
  previous_feedback: { decision: Decision; notes_to_reader: string | null; finalized_at: string }[]
  /** The text the reader sent last time (only for revised records). */
  previous_version: (Record<SubmissionFieldKey, string> & { submitted_at: string }) | null
  criteria: { key: string; label_ar: string; max_score: number }[]
  evaluation: { scores: { label_ar: string; score: number; max_score: number }[]; total_score: number; max_total: number; decision: Decision; notes_to_reader: string | null; private_notes: string | null; finalized_at: string } | null
}

/** Generic score bands to keep judging consistent (draft guidance; the college may refine it). */
const BANDS = [
  { label: 'ممتاز', share: 0.9, body: 'فهم عميق ودقيق، وأمثلة واضحة، ولغة سليمة.' },
  { label: 'جيد', share: 0.75, body: 'فهم واضح مع نقص بسيط في العمق أو الأمثلة.' },
  { label: 'مقبول', share: 0.6, body: 'فهم عام، وعرض سطحي أو غير مترابط في أجزاء منه.' },
  { label: 'ضعيف', share: 0.4, body: 'لا يعكس قراءة فعلية أو يفتقر إلى الحد الأدنى من التحليل.' },
]
const bandOf = (v: number, max: number) => BANDS.find((b) => v / max >= b.share - 0.075) ?? BANDS[BANDS.length - 1]

function ChangedText({ before, after }: { before: string; after: string }) {
  return (
    <p className="mt-2 whitespace-pre-line text-base leading-8">
      {diffWords(before, after).map((p, i) => p.kind === 'same' ? <span key={i}>{p.text}</span>
        : p.kind === 'added' ? <ins key={i} className="rounded-sm bg-brand-50 text-ink no-underline ring-1 ring-brand/30">{p.text}</ins>
        : <del key={i} className="text-subtle">{p.text}</del>)}
    </p>
  )
}

export default function Review() {
  const { assignmentId } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['judge-submission', assignmentId], queryFn: () => rpc<AnonSubmission>('judge_get_submission', { _assignment: assignmentId }) })

  const [scores, setScores] = useState<Record<string, string>>({})
  const [decision, setDecision] = useState<Decision | ''>('')
  const [notes, setNotes] = useState('')
  const [privateNotes, setPrivateNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showChanges, setShowChanges] = useState(true)

  const total = useMemo(() => Object.values(scores).reduce((s, v) => s + (Number(v) || 0), 0), [scores])

  if (q.isLoading) return <PageSkeleton />
  if (q.error) return <ErrorState error={errorMessage(q.error)} />
  const s = q.data
  if (!s) return <EmptyState title="السجل غير متاح" />
  const maxTotal = s.criteria.reduce((a, c) => a + c.max_score, 0)

  function validate(): boolean {
    for (const c of s!.criteria) {
      const v = scores[c.key]
      if (v === undefined || v === '' || isNaN(Number(v)) || Number(v) < 0 || Number(v) > c.max_score) {
        setFormError(`أدخل درجة صحيحة لمعيار «${c.label_ar}» بين 0 و${c.max_score}.`)
        return false
      }
    }
    if (!decision) { setFormError('اختر قرار التحكيم.'); return false }
    if (decision !== 'approved' && notes.trim().length < 10) { setFormError('اكتب ملاحظات واضحة للقارئ عند الرفض أو طلب التعديل.'); return false }
    setFormError(null)
    return true
  }

  async function submit() {
    setSaving(true)
    try {
      await rpc('judge_submit_evaluation', {
        _assignment: assignmentId,
        _scores: Object.fromEntries(s!.criteria.map((c) => [c.key, Number(scores[c.key])])),
        _decision: decision, _notes_to_reader: notes, _private_notes: privateNotes,
      })
      toast.success('اعتُمد التقييم.')
      qc.invalidateQueries({ queryKey: ['judge-assignments'] })
      nav('/judge', { replace: true })
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSaving(false)
      setConfirm(false)
    }
  }

  const done = s.assignment_status === 'completed'

  return (
    <>
      <PageHeader eyebrow={<Link to={done ? '/judge/history' : '/judge'} className="hover:text-navy">{done ? 'التقييمات السابقة' : 'السجلات المسندة'}</Link>}
        title={s.book.title}
        description={`${s.book.author} · ${s.book.category}${s.book.page_count ? ` · ${fmtNum(s.book.page_count)} صفحة` : ''}`} />

      <div className="mb-10 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-navy-50 px-4 py-3 text-sm text-navy">
        <span className="flex items-center gap-2 font-medium"><EyeOff className="size-4" /> تحكيم مجهول الهوية</span>
        <span>المرجع <span className="latin">{s.reference}</span></span>
        <span>أُرسل {fmtDate(s.submitted_at)}</span>
        {s.due_at && !done && <span>موعد التقييم {fmtDate(s.due_at)}</span>}
        {s.revision_count > 0 && <span>نسخة معدّلة رقم <span className="num">{s.revision_count}</span></span>}
      </div>

      <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="space-y-10">
          {s.previous_feedback.length > 0 && (
            <Notice tone="warning" title="ملاحظات تحكيم سابقة على هذا السجل">
              {s.previous_feedback.map((f) => (
                <p key={f.finalized_at} className="mt-1">{DECISION[f.decision].label} ({fmtDate(f.finalized_at)}): {f.notes_to_reader ?? '—'}</p>
              ))}
            </Notice>
          )}
          <Section title="محتوى السجل" action={s.previous_version && (
            <Button size="sm" variant={showChanges ? 'primary' : 'secondary'} icon={<GitCompare className="size-4" />}
              aria-pressed={showChanges} onClick={() => setShowChanges((x) => !x)}>
              {showChanges ? 'إخفاء التغييرات' : 'إظهار التغييرات'}
            </Button>
          )}>
            {s.previous_version && showChanges && (
              <p className="mb-3 text-xs text-muted">
                مقارنة بالنسخة المرسلة في {fmtDate(s.previous_version.submitted_at)}:
                <ins className="mx-1 rounded-sm bg-brand-50 px-1 text-ink no-underline ring-1 ring-brand/30">مضاف</ins>
                <del className="mx-1 text-subtle">محذوف</del>
              </p>
            )}
            <Surface className="divide-y divide-line">
              {SUBMISSION_FIELDS.map((f) => {
                const prev = s.previous_version?.[f.key]
                const changed = prev != null && prev !== s[f.key]
                return (
                  <div key={f.key} className="px-6 py-6">
                    <h3 className="flex items-center gap-2 text-sm font-medium text-muted">
                      {f.label}
                      {s.previous_version && (changed ? <Badge tone="brand">معدّل</Badge> : <span className="text-xs text-subtle">دون تغيير</span>)}
                    </h3>
                    {changed && showChanges
                      ? <ChangedText before={prev!} after={s[f.key]} />
                      : <p className="mt-2 whitespace-pre-line text-base leading-8">{s[f.key]}</p>}
                  </div>
                )
              })}
            </Surface>
          </Section>
          <Section title="نتيجة التقييم المعرفي">
            {s.assessment ? (
              <Surface className="p-6 text-sm">
                <p>الدرجة الآلية: <span className="num font-semibold">{fmtNum(Number(s.assessment.score))} / {fmtNum(Number(s.assessment.max_score))}</span>
                  {s.assessment.auto_submitted && <span className="text-xs text-warning"> — أُغلق تلقائياً عند انتهاء الوقت</span>}</p>
                {s.assessment.short_answers.length > 0 && (
                  <div className="mt-4 space-y-4 border-t border-line pt-4">
                    <p className="text-xs font-medium text-muted">الإجابات القصيرة (للتقدير اليدوي)</p>
                    {s.assessment.short_answers.map((a, i) => (
                      <div key={i}>
                        <p className="font-medium">{a.prompt}</p>
                        <p className="mt-1 whitespace-pre-line text-muted">{a.answer || '— لم يُجب —'}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Surface>
            ) : <Surface className="p-6 text-sm text-muted">لم يُجرَ تقييم معرفي لهذا السجل (لا توجد أسئلة للكتاب).</Surface>}
          </Section>
        </div>

        <aside className="lg:sticky lg:top-8 lg:max-h-[calc(100dvh-4rem)] lg:self-start lg:overflow-y-auto">
          {done && s.evaluation ? (
            <Surface className="p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">تقييمك المعتمد</h2>
                <Badge tone={DECISION[s.evaluation.decision].tone}>{DECISION[s.evaluation.decision].label}</Badge>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                {s.evaluation.scores.map((c) => (
                  <div key={c.label_ar} className="flex justify-between"><dt className="text-muted">{c.label_ar}</dt><dd className="num">{c.score} / {c.max_score}</dd></div>
                ))}
                <div className="flex justify-between border-t border-line pt-2 font-semibold"><dt>المجموع</dt><dd className="num">{fmtNum(Number(s.evaluation.total_score))} / {fmtNum(Number(s.evaluation.max_total))}</dd></div>
              </dl>
              {s.evaluation.notes_to_reader && <p className="mt-4 text-sm"><span className="text-muted">للقارئ: </span>{s.evaluation.notes_to_reader}</p>}
              {s.evaluation.private_notes && <p className="mt-2 text-sm"><span className="text-muted">ملاحظات خاصة: </span>{s.evaluation.private_notes}</p>}
              <p className="mt-4 text-xs text-subtle">اعتُمد {fmtDateTime(s.evaluation.finalized_at)} · التقييمات المعتمدة غير قابلة للتعديل.</p>
            </Surface>
          ) : (
            <Surface className="p-6">
              <h2 className="text-base font-semibold">نموذج التقييم</h2>
              <div className="mt-6 space-y-4">
                {s.criteria.map((c) => {
                  const v = scores[c.key]
                  const has = v !== undefined && v !== '' && !isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= c.max_score
                  const band = has ? bandOf(Number(v), c.max_score) : null
                  return (
                    <div key={c.key} className="space-y-2">
                      <Field label={c.label_ar} htmlFor={c.key} counter={<span className="num text-xs text-muted">من {c.max_score}</span>}>
                        <Input id={c.key} type="number" inputMode="decimal" min={0} max={c.max_score} step="0.5" dir="ltr"
                          value={v ?? ''} onChange={(e) => setScores((x) => ({ ...x, [c.key]: e.target.value }))}
                          aria-invalid={v !== undefined && v !== '' && !has} aria-describedby={`${c.key}-band`} />
                      </Field>
                      <div className="flex gap-1" role="group" aria-label={`مستويات ${c.label_ar}`}>
                        {BANDS.map((b) => {
                          const val = Math.round(c.max_score * b.share * 2) / 2
                          return (
                            <button key={b.label} type="button" title={b.body}
                              onClick={() => setScores((x) => ({ ...x, [c.key]: String(val) }))}
                              className={cx('press flex-1 rounded-md px-1 py-1 text-xs ring-1 ring-inset',
                                band?.label === b.label ? 'bg-brand-50 font-bold text-brand-ink ring-brand/40' : 'text-muted ring-line hover:bg-mist')}>
                              {b.label} <span className="num">{fmtNum(val)}</span>
                            </button>
                          )
                        })}
                      </div>
                      <p id={`${c.key}-band`} className="min-h-5 text-xs text-muted">{band ? `${band.label}: ${band.body}` : ''}</p>
                    </div>
                  )
                })}
                <div className="flex items-baseline justify-between border-t border-line pt-3">
                  <span className="text-sm font-medium">المجموع</span>
                  <span className="num text-xl font-semibold">{fmtNum(total)} <span className="text-sm text-muted">/ {fmtNum(maxTotal)}</span></span>
                </div>

                <fieldset>
                  <legend className="mb-2 text-sm font-medium">القرار</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {(['approved', 'revision_required', 'rejected'] as Decision[]).map((d) => (
                      <label key={d} className={cx('cursor-pointer rounded-md border px-2 py-2 text-center text-sm transition-colors',
                        decision === d ? 'border-navy bg-navy text-white' : 'border-line hover:border-navy/30')}>
                        <input type="radio" name="decision" value={d} className="sr-only" checked={decision === d} onChange={() => setDecision(d)} />
                        {DECISION[d].label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <Field label="ملاحظات للقارئ" htmlFor="notes" hint={decision && decision !== 'approved' ? 'مطلوبة عند الرفض أو طلب التعديل.' : 'تظهر للقارئ دون اسمك.'}>
                  <Textarea id="notes" rows={4} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </Field>
                <Field label="ملاحظات خاصة" htmlFor="pnotes" hint="لا تظهر للقارئ؛ يطّلع عليها المشرفون فقط.">
                  <Textarea id="pnotes" rows={3} maxLength={4000} value={privateNotes} onChange={(e) => setPrivateNotes(e.target.value)} />
                </Field>
                {formError && <Notice tone="danger">{formError}</Notice>}
                <Button className="w-full" size="lg" onClick={() => validate() && setConfirm(true)}>اعتماد التقييم</Button>
              </div>
            </Surface>
          )}
        </aside>
      </div>

      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={submit} loading={saving}
        title="اعتماد التقييم النهائي" confirmLabel="اعتماد نهائي"
        body={<>المجموع <strong className="num text-ink">{fmtNum(total)} / {fmtNum(maxTotal)}</strong>، والقرار <strong className="text-ink">{decision && DECISION[decision].label}</strong>.
          لا يمكن تعديل التقييم بعد اعتماده، وسيُبلَّغ القارئ بالنتيجة.</>} />
    </>
  )
}
