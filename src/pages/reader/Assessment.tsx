import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Clock, Timer } from 'lucide-react'
import {
  Button, ButtonLink, ConfirmDialog, EmptyState, ErrorState, Notice, PageHeader, PageSkeleton, Progress, Surface, Textarea, cx,
} from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { useSettings } from '@/lib/queries'
import { errorMessage } from '@/lib/errors'
import { fmtDateTime, fmtNum } from '@/lib/format'

interface AQuestion {
  id: string; type: 'mcq' | 'true_false' | 'short_answer'; prompt: string; options: string[]; points: number
  answer: string | null; is_correct: boolean | null; correct_answer: string | null
}
interface AState {
  id: string; submission_id: string; status: 'in_progress' | 'completed' | 'expired'; attempt_no: number
  started_at: string; deadline_at: string; submitted_at: string | null; auto_submitted: boolean; server_now: string
  book_title: string; score: number | null; max_score: number | null; questions: AQuestion[]
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export default function Assessment() {
  const { submissionId } = useParams()
  const qc = useQueryClient()
  const toast = useToast()
  const settings = useSettings()

  const [state, setState] = useState<AState | null>(null)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [idx, setIdx] = useState(0)
  const [offset, setOffset] = useState(0) // server clock − client clock
  const [now, setNow] = useState(Date.now())
  const [starting, setStarting] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [skipped, setSkipped] = useState<string | null>(null)
  const [saveError, setSaveError] = useState(false)
  const finishedRef = useRef(false)
  const pending = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  const sub = useQuery({
    queryKey: ['submission-lite', submissionId],
    queryFn: async () => unwrap(await supabase.from('reading_submissions')
      .select('id, status, books(title)').eq('id', submissionId!).maybeSingle()) as
      { id: string; status: string; books: { title: string } | null } | null,
  })
  // Resume an open or show the latest finished attempt.
  const latest = useQuery({
    queryKey: ['assessment-latest', submissionId],
    queryFn: async () => unwrap(await supabase.from('assessments').select('id, status')
      .eq('submission_id', submissionId!).order('attempt_no', { ascending: false }).limit(1).maybeSingle()) as
      { id: string; status: string } | null,
  })

  const load = useCallback(async (assessmentId: string) => {
    const a = await rpc<AState>('get_assessment', { _assessment: assessmentId })
    setOffset(new Date(a.server_now).getTime() - Date.now())
    setState(a)
    setAnswers(Object.fromEntries(a.questions.filter((q) => q.answer != null).map((q) => [q.id, q.answer!])))
    if (a.status !== 'in_progress') finishedRef.current = true
  }, [])

  useEffect(() => {
    if (latest.data?.id && !state) load(latest.data.id).catch((e) => toast.error(errorMessage(e)))
  }, [latest.data?.id, state, load, toast])

  // Display clock only; the server enforces the deadline independently.
  useEffect(() => {
    if (state?.status !== 'in_progress') return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [state?.status])

  const remaining = state ? new Date(state.deadline_at).getTime() - (now + offset) : 0

  const finish = useCallback(async () => {
    if (!state || finishedRef.current) return
    finishedRef.current = true
    setFinishing(true)
    try {
      // Flush pending short-answer saves first.
      await Promise.all(Object.keys(pending.current).map(async (qid) => {
        clearTimeout(pending.current[qid])
        delete pending.current[qid]
        await rpc('save_assessment_answer', { _assessment: state.id, _question: qid, _answer: answers[qid] ?? '' }).catch(() => {})
      }))
      const a = await rpc<AState>('finish_assessment', { _assessment: state.id })
      setState(a)
      qc.invalidateQueries({ queryKey: ['my-submissions'] })
      qc.invalidateQueries({ queryKey: ['submission', submissionId] })
    } catch (e) {
      finishedRef.current = false
      toast.error(errorMessage(e))
    } finally {
      setFinishing(false)
      setConfirm(false)
    }
  }, [state, answers, qc, submissionId, toast])

  useEffect(() => {
    if (state?.status === 'in_progress' && remaining <= 0) void finish()
  }, [remaining, state?.status, finish])

  // One spoken/visible warning when a minute is left.
  const warned = useRef(false)
  useEffect(() => {
    if (state?.status === 'in_progress' && remaining > 0 && remaining <= 60_000 && !warned.current) {
      warned.current = true
      toast.error('بقيت دقيقة واحدة. يُغلق التقييم تلقائياً عند انتهاء الوقت.')
    }
  }, [remaining, state?.status, toast])

  async function start() {
    setStarting(true)
    try {
      const r = await rpc<{ assessment_id?: string; skipped?: boolean; reason?: string }>('start_assessment', { _submission: submissionId })
      if (r.skipped) {
        setSkipped(r.reason ?? '')
        qc.invalidateQueries({ queryKey: ['my-submissions'] })
      } else if (r.assessment_id) {
        await load(r.assessment_id)
      }
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setStarting(false)
    }
  }

  function answer(q: AQuestion, value: string) {
    if (!state || state.status !== 'in_progress') return
    setAnswers((a) => ({ ...a, [q.id]: value }))
    clearTimeout(pending.current[q.id])
    const send = () => {
      delete pending.current[q.id]
      rpc('save_assessment_answer', { _assessment: state.id, _question: q.id, _answer: value })
        .then(() => setSaveError(false))
        .catch((e) => { setSaveError(true); if (errorMessage(e).includes('انتهى')) void finish() })
    }
    if (q.type === 'short_answer') pending.current[q.id] = setTimeout(send, 800)
    else send()
  }

  if (sub.isLoading || latest.isLoading || settings.isLoading) return <PageSkeleton />
  if (sub.error) return <ErrorState error={errorMessage(sub.error)} />
  if (!sub.data) return <EmptyState title="السجل غير موجود" />

  const title = sub.data.books?.title ?? ''
  const back = <Link to={`/app/passport/${submissionId}`} className="hover:text-navy">{title}</Link>

  if (skipped) {
    return (
      <EmptyState icon={<CheckCircle2 className="size-5" />} title="انتقل سجلّك إلى قائمة التحكيم"
        body={skipped === 'no_questions' ? 'لا توجد أسئلة تقييم مضافة لهذا الكتاب حالياً، لذلك أُحيل السجل مباشرة إلى التحكيم.'
          : 'استُنفدت محاولات التقييم المسموح بها، وأُحيل السجل إلى التحكيم بنتيجة آخر محاولة.'}
        action={<ButtonLink to={`/app/passport/${submissionId}`}>عرض السجل</ButtonLink>} />
    )
  }

  // ----- Results -----
  if (state && state.status !== 'in_progress') {
    return (
      <>
        <PageHeader eyebrow={back} title="اكتمل التقييم المعرفي" />
        <Surface className="mx-auto max-w-xl p-8 text-center">
          <CheckCircle2 className="mx-auto size-10 text-success" />
          <p className="mt-4 text-base font-semibold">تم استلام إجاباتك</p>
          {state.auto_submitted && <p className="mt-1 text-sm text-warning">أُغلق التقييم تلقائياً عند انتهاء الوقت.</p>}
          {state.score != null && (
            <p className="mt-6 text-sm text-muted">الدرجة الآلية
              <span className="num mx-2 text-2xl font-semibold text-ink">{fmtNum(Number(state.score))}</span>
              <span className="num">/ {fmtNum(Number(state.max_score))}</span></p>
          )}
          <p className="mt-4 text-sm text-muted">اكتمل في {fmtDateTime(state.submitted_at)}. سجلّك الآن في قائمة التحكيم، وستصلك نتيجته عند صدورها.</p>
          {state.questions.some((q) => q.is_correct != null) && (
            <ul className="mt-6 space-y-2 text-start text-sm">
              {state.questions.map((q, i) => (
                <li key={q.id} className="flex justify-between gap-3 border-t border-line pt-2">
                  <span>{i + 1}. {q.prompt}</span>
                  <span className={q.is_correct ? 'text-success' : q.is_correct === false ? 'text-danger' : 'text-muted'}>
                    {q.is_correct ? 'صحيحة' : q.is_correct === false ? 'خاطئة' : 'تُقيَّم من المحكّم'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-8"><ButtonLink to={`/app/passport/${submissionId}`}>العودة إلى السجل</ButtonLink></div>
        </Surface>
      </>
    )
  }

  // ----- Intro -----
  if (!state) {
    if (sub.data.status !== 'submitted') {
      return <EmptyState title="لا يوجد تقييم متاح لهذا السجل" body="يُتاح التقييم مباشرة بعد إرسال السجل القرائي."
        action={<ButtonLink to={`/app/passport/${submissionId}`} variant="secondary">عرض السجل</ButtonLink>} />
    }
    const minutes = Number(settings.data?.assessment_duration_minutes ?? 10)
    const count = Number(settings.data?.questions_per_assessment ?? 5)
    return (
      <>
        <PageHeader eyebrow={back} title="التقييم المعرفي" description={`كتاب «${title}»`} />
        <Surface className="mx-auto max-w-xl p-6 sm:p-8">
          <dl className="grid grid-cols-2 gap-6 border-b border-line pb-6">
            <div><dt className="text-xs text-muted">المدة</dt><dd className="num mt-1 text-xl font-semibold">{fmtNum(minutes)} دقائق</dd></div>
            <div><dt className="text-xs text-muted">عدد الأسئلة</dt><dd className="num mt-1 text-xl font-semibold">حتى {fmtNum(count)}</dd></div>
          </dl>
          <ul className="mt-6 space-y-2.5 text-sm leading-7 text-ink/85">
            <li>• يبدأ العدّ التنازلي فور الضغط على «ابدأ» ولا يتوقف عند مغادرة الصفحة.</li>
            <li>• تُحفظ كل إجابة تلقائياً لحظة اختيارها.</li>
            <li>• يُغلق التقييم تلقائياً عند انتهاء الوقت، وتُعتمد الإجابات المحفوظة.</li>
            <li>• عدد المحاولات محدود وفق إعدادات المنصة.</li>
          </ul>
          <Button size="lg" className="mt-8 w-full" onClick={start} loading={starting} icon={<Timer className="size-4" />}>ابدأ التقييم</Button>
        </Surface>
      </>
    )
  }

  // ----- In progress -----
  const q = state.questions[idx]
  const answered = state.questions.filter((x) => (answers[x.id] ?? '').trim() !== '').length
  const low = remaining < 60_000

  return (
    <>
      <div className="sticky top-14 z-20 -mx-4 mb-6 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-10 lg:px-10">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{state.book_title}</p>
            <p className="text-xs text-muted">السؤال <span className="num">{idx + 1}</span> من <span className="num">{state.questions.length}</span> · أُجيب عن <span className="num">{answered}</span></p>
          </div>
          <div className={cx('num flex items-center gap-2 rounded-md px-3 py-2 text-lg font-semibold', low ? 'bg-danger-50 text-danger' : 'bg-white text-navy ring-1 ring-line')}
            role="timer" aria-live={low ? 'assertive' : 'off'} aria-label="الوقت المتبقي">
            <Clock className="size-4" />{mmss(remaining)}
          </div>
        </div>
        <div className="mt-3"><Progress value={((idx + 1) / state.questions.length) * 100} label="التقدّم" /></div>
      </div>

      {saveError && <div className="mb-4"><Notice tone="danger">تعذّر حفظ آخر إجابة. تحقق من الاتصال؛ ستُعاد المحاولة عند تغيير الإجابة.</Notice></div>}

      <Surface className="mx-auto max-w-2xl p-6 sm:p-8">
        <fieldset>
          <legend className="text-lg font-semibold leading-8">{q.prompt}</legend>
          <p className="mt-1 text-xs text-muted">{q.type === 'short_answer' ? 'إجابة قصيرة' : q.type === 'true_false' ? 'صح أم خطأ' : 'اختيار من متعدد'} · <span className="num">{q.points}</span> درجة</p>
          <div className="mt-6 space-y-2.5">
            {q.type === 'short_answer' ? (
              <Textarea rows={4} maxLength={2000} value={answers[q.id] ?? ''} onChange={(e) => answer(q, e.target.value)} aria-label="إجابتك" />
            ) : (
              (q.type === 'true_false' ? [['true', 'صحيح'], ['false', 'خطأ']] : q.options.map((o, i) => [String(i), o])).map(([val, label]) => {
                const checked = answers[q.id] === val
                return (
                  <label key={val} className={cx('flex cursor-pointer items-center gap-3 rounded-md border px-4 py-3 text-base transition-colors',
                    checked ? 'border-navy bg-navy-50' : 'border-line hover:border-navy/30')}>
                    <input type="radio" name={q.id} value={val} checked={checked} onChange={() => answer(q, val)} className="size-4 accent-navy" />
                    {label}
                  </label>
                )
              })
            )}
          </div>
        </fieldset>

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
          <Button variant="secondary" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>السابق</Button>
          <nav className="flex flex-wrap justify-center gap-1.5" aria-label="الانتقال بين الأسئلة">
            {state.questions.map((x, i) => {
              const done = (answers[x.id] ?? '').trim() !== ''
              return (
                <button key={x.id} onClick={() => setIdx(i)} aria-current={i === idx ? 'step' : undefined}
                  aria-label={`السؤال ${i + 1}${done ? '، مُجاب' : '، دون إجابة'}`}
                  className={cx('press num grid size-8 place-items-center rounded-md text-sm font-semibold ring-1 ring-inset',
                    i === idx ? 'bg-navy text-white ring-navy' : done ? 'bg-brand-50 text-brand-ink ring-brand/40' : 'bg-white text-muted ring-line')}>
                  {i + 1}
                </button>
              )
            })}
          </nav>
          {idx < state.questions.length - 1
            ? <Button onClick={() => setIdx(idx + 1)}>التالي</Button>
            : <Button variant="brand" onClick={() => setConfirm(true)}>إنهاء التقييم</Button>}
        </div>
      </Surface>

      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={finish} loading={finishing}
        title="إنهاء التقييم" confirmLabel="إنهاء وإرسال"
        body={answered < state.questions.length
          ? <>لم تُجب عن <span className="num">{state.questions.length - answered}</span> من الأسئلة. هل تريد الإنهاء الآن؟</>
          : 'لن تتمكن من تعديل إجاباتك بعد الإنهاء.'} />
    </>
  )
}
