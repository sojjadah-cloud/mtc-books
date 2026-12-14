import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Lightbulb, Save, Send } from 'lucide-react'
import {
  Button, ConfirmDialog, EmptyState, ErrorState, Field, Notice, PageHeader, PageSkeleton, Select, Surface, Textarea, cx,
} from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { useBooks, useCategories, useMySubmissions, usePassport } from '@/lib/queries'
import { FIELD_GUIDE, SUBMISSION_FIELDS, submissionSchema, type SubmissionFieldKey } from '@/lib/validation'
import { errorMessage } from '@/lib/errors'
import { fmtDateTime, fmtNum } from '@/lib/format'
import type { Submission } from '@/lib/types'

type Values = Record<SubmissionFieldKey, string>
const EMPTY: Values = Object.fromEntries(SUBMISSION_FIELDS.map((f) => [f.key, ''])) as Values

/** Three short steps instead of one long form (progressive disclosure). */
const STEPS: { title: string; fields: SubmissionFieldKey[] }[] = [
  { title: 'الكتاب', fields: ['book_description'] },
  { title: 'المحتوى', fields: ['summary', 'main_ideas'] },
  { title: 'التأمل والتطبيق', fields: ['learnings', 'personal_analysis', 'practical_applications'] },
]

export default function SubmissionEditor() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { session } = useAuth()
  const passport = usePassport()
  const books = useBooks()
  const cats = useCategories()
  const mine = useMySubmissions()

  const existing = useQuery({
    queryKey: ['submission', id],
    enabled: !!id,
    queryFn: async () => unwrap(await supabase.from('reading_submissions').select('*').eq('id', id!).maybeSingle()) as Submission | null,
  })

  const [recordId, setRecordId] = useState<string | null>(id ?? null)
  const [bookId, setBookId] = useState<string>(params.get('book') ?? '')
  const [values, setValues] = useState<Values>(EMPTY)
  const [step, setStep] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [errors, setErrors] = useState<Partial<Record<SubmissionFieldKey, string>>>({})
  const [confirm, setConfirm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const hydrated = useRef(false)

  useEffect(() => {
    if (hydrated.current || !existing.data) return
    hydrated.current = true
    const s = existing.data
    setBookId(s.book_id)
    setValues(Object.fromEntries(SUBMISSION_FIELDS.map((f) => [f.key, s[f.key] ?? ''])) as Values)
    setSavedAt(s.updated_at)
  }, [existing.data])

  const editable = !existing.data || ['draft', 'revision_required'].includes(existing.data.status)

  // Books already documented cannot be started twice (one record per book).
  const usedBooks = useMemo(() => new Set((mine.data ?? []).map((s) => s.book_id)), [mine.data])
  const availableBooks = (books.data ?? []).filter((b) => b.id === bookId || !usedBooks.has(b.id))
  const book = (books.data ?? []).find((b) => b.id === bookId)
  const category = cats.data?.find((c) => c.id === book?.category_id)

  const save = useCallback(async (silent = false): Promise<string | null> => {
    if (!bookId || !session || !passport.data) {
      if (!silent) toast.error('اختر الكتاب أولاً.')
      return null
    }
    setSaving(true)
    try {
      let rid = recordId
      if (!rid) {
        const created = unwrap(await supabase.from('reading_submissions').insert({
          passport_id: passport.data.id, reader_id: session.user.id, book_id: bookId, ...values,
        }).select('id').single()) as { id: string }
        rid = created.id
        setRecordId(rid)
        window.history.replaceState(null, '', `/app/passport/${rid}/edit`)
      } else {
        unwrap(await supabase.from('reading_submissions').update(values).eq('id', rid).select('id').single())
      }
      setDirty(false)
      setSavedAt(new Date().toISOString())
      qc.invalidateQueries({ queryKey: ['my-submissions'] })
      if (!silent) toast.success('تم حفظ المسودة.')
      return rid
    } catch (e) {
      toast.error(errorMessage(e))
      return null
    } finally {
      setSaving(false)
    }
  }, [bookId, session, passport.data, recordId, values, qc, toast])

  // Autosave 3s after the last change, so progress survives leaving the page.
  useEffect(() => {
    if (!dirty || !bookId || !editable) return
    const t = setTimeout(() => { void save(true) }, 3000)
    return () => clearTimeout(t)
  }, [dirty, values, bookId, editable, save])

  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  function validate(): boolean {
    const r = submissionSchema.safeParse(values)
    if (r.success) { setErrors({}); return true }
    const errs: Partial<Record<SubmissionFieldKey, string>> = {}
    for (const i of r.error.issues) errs[i.path[0] as SubmissionFieldKey] ??= i.message
    setErrors(errs)
    const firstStep = STEPS.findIndex((s) => s.fields.some((f) => errs[f]))
    if (firstStep >= 0) setStep(firstStep)
    return false
  }

  async function submit() {
    setSubmitting(true)
    try {
      const rid = await save(true)
      if (!rid) return
      await rpc('submit_reading', { _submission: rid })
      qc.invalidateQueries({ queryKey: ['my-submissions'] })
      toast.success('تم إرسال السجل. بقي التقييم المعرفي.')
      nav(`/app/assessment/${rid}`, { replace: true })
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setSubmitting(false)
      setConfirm(false)
    }
  }

  if (books.isLoading || passport.isLoading || (id && existing.isLoading)) return <PageSkeleton kind="form" />
  if (existing.error) return <ErrorState error={errorMessage(existing.error)} />
  if (id && !existing.data) return <EmptyState title="السجل غير موجود" action={<Link to="/app/passport" className="text-navy hover:underline">العودة إلى الجواز</Link>} />
  if (!editable) {
    return <EmptyState title="لا يمكن تعديل هذا السجل" body="أُرسل السجل للتقييم ولم يعد قابلاً للتعديل."
      action={<Link to={`/app/passport/${id}`} className="text-navy hover:underline">عرض السجل</Link>} />
  }
  if (!passport.data) return <ErrorState error="لم يُعثر على جواز قراءة لحسابك. تواصل مع إدارة المنصة." />
  if (!books.data?.length) {
    return <EmptyState title="لا توجد كتب متاحة بعد" body="يمكنك إضافة سجل قرائي بعد أن تنشر الإدارة كتب المكتبة." />
  }

  const total = SUBMISSION_FIELDS.length
  const complete = SUBMISSION_FIELDS.filter((f) => values[f.key].trim().length >= f.min).length

  return (
    <>
      <PageHeader eyebrow={<Link to="/app/passport" className="hover:text-navy">جواز القراءة</Link>}
        title={existing.data?.status === 'revision_required' ? 'تعديل السجل القرائي' : id ? 'متابعة السجل القرائي' : 'سجل قرائي جديد'}
        description="وثّق فهمك للكتاب بأسلوبك. تُحفظ مسودتك تلقائياً." />

      {existing.data?.status === 'revision_required' && (
        <div className="mb-6"><Notice tone="warning" title="مطلوب تعديل">
          راجع ملاحظات المحكّم في <Link to={`/app/passport/${id}`} className="underline">صفحة السجل</Link> ثم أعد الإرسال.
        </Notice></div>
      )}

      <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
        {/* Step navigation */}
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <ol className="flex gap-2 overflow-x-auto lg:flex-col lg:gap-1">
            {STEPS.map((s, i) => {
              const done = s.fields.every((k) => values[k].trim().length >= SUBMISSION_FIELDS.find((f) => f.key === k)!.min) && (i > 0 || !!bookId)
              const hasErr = s.fields.some((k) => errors[k])
              return (
                <li key={s.title} className="shrink-0">
                  <button onClick={() => setStep(i)} aria-current={step === i ? 'step' : undefined}
                    className={cx('flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-start text-sm transition-colors',
                      step === i ? 'bg-white font-medium text-navy shadow-soft ring-1 ring-line' : 'text-muted hover:bg-white')}>
                    <span className={cx('num grid size-6 shrink-0 place-items-center rounded-full text-xs',
                      hasErr ? 'bg-danger-50 text-danger' : done ? 'bg-success text-white' : step === i ? 'bg-navy text-white' : 'bg-line text-muted')}>
                      {done && !hasErr ? <Check className="size-3.5" /> : i + 1}
                    </span>
                    {s.title}
                  </button>
                </li>
              )
            })}
          </ol>
          <div className="mt-6 hidden text-xs text-muted lg:block">
            <p><span className="num">{fmtNum(complete)}</span> من <span className="num">{fmtNum(total)}</span> أقسام مكتملة</p>
            <p className="mt-1" aria-live="polite">{saving ? 'جارٍ الحفظ…' : dirty ? 'تغييرات غير محفوظة' : savedAt ? `حُفظ ${fmtDateTime(savedAt)}` : ''}</p>
          </div>
        </aside>

        <Surface className="p-6 sm:p-8">
          <div className="mb-6 flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">{STEPS[step].title}</h2>
            <span aria-live="polite" className={cx('items-center gap-2 rounded-full px-3 py-1 text-xs',
              saving || dirty || savedAt ? 'inline-flex' : 'hidden',
              saving ? 'bg-navy-50 text-muted' : dirty ? 'bg-brand-50 text-brand-ink' : 'bg-mist text-muted')}>
              <span className={cx('size-1.5 rounded-full', saving ? 'animate-pulse bg-subtle' : dirty ? 'bg-brand' : 'bg-brand-ink')} aria-hidden />
              {saving ? 'جارٍ الحفظ…' : dirty ? 'تغييرات غير محفوظة' : savedAt ? `محفوظ · ${fmtDateTime(savedAt)}` : ''}
            </span>
          </div>
          <div className="space-y-6">
            {step === 0 && (
              <>
                <Field label="الكتاب" htmlFor="book" required hint="اختر الكتاب من المكتبة؛ تُعبّأ بيانات المؤلف والمجال تلقائياً.">
                  <Select id="book" value={bookId} disabled={!!recordId}
                    onChange={(e) => { setBookId(e.target.value); setDirty(true) }}>
                    <option value="">— اختر الكتاب —</option>
                    {(cats.data ?? []).map((c) => {
                      const list = availableBooks.filter((b) => b.category_id === c.id)
                      return list.length ? (
                        <optgroup key={c.id} label={c.name_ar}>
                          {list.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
                        </optgroup>
                      ) : null
                    })}
                  </Select>
                </Field>
                {book && (
                  <dl className="grid gap-4 rounded-md bg-paper px-4 py-3 text-sm sm:grid-cols-2">
                    <div><dt className="text-muted">المؤلف</dt><dd className="font-medium">{book.author}</dd></div>
                    <div><dt className="text-muted">المجال</dt><dd className="font-medium">{category?.name_ar}</dd></div>
                  </dl>
                )}
              </>
            )}
            {STEPS[step].fields.map((key) => {
              const f = SUBMISSION_FIELDS.find((x) => x.key === key)!
              const len = values[key].trim().length
              const guide = FIELD_GUIDE[key]
              return (
                <div key={key} className="space-y-2">
                <Field label={f.label} htmlFor={key} required hint={f.hint} error={errors[key]}
                  counter={<span className={cx('num text-xs', len >= f.min ? 'text-success' : 'text-subtle')}>
                    {len >= f.min ? <><Check className="me-1 inline size-3.5" aria-hidden />{fmtNum(len)}</> : `${fmtNum(len)} / ${fmtNum(f.min)}`}
                  </span>}>
                  <Textarea id={key} rows={f.rows} maxLength={f.max} value={values[key]} aria-invalid={!!errors[key]}
                    onChange={(e) => {
                      setValues((v) => ({ ...v, [key]: e.target.value }))
                      setDirty(true)
                      if (errors[key]) setErrors((x) => ({ ...x, [key]: undefined }))
                    }} />
                </Field>
                <div className="h-1 overflow-hidden rounded-full bg-line" aria-hidden>
                  <div className={cx('h-full rounded-full transition-[width] duration-300 ease-(--ease-out)', len >= f.min ? 'bg-brand' : 'bg-navy/40')}
                    style={{ width: `${Math.min(100, (len / f.min) * 100)}%` }} />
                </div>
                <details className="group rounded-md bg-mist px-4 py-2 text-sm">
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-muted hover:text-ink">
                    <Lightbulb className="size-4 text-brand-ink" aria-hidden /> أسئلة تساعدك على الكتابة
                  </summary>
                  <ul className="mt-2 space-y-1 text-ink/85">
                    {guide.prompts.map((p) => <li key={p}>• {p}</li>)}
                  </ul>
                  <p className="mt-2 text-muted">مثال للبداية: <span className="text-ink">{guide.example}</span></p>
                </details>
                </div>
              )
            })}
          </div>

          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
            <Button variant="ghost" onClick={() => save()} loading={saving} disabled={!bookId} icon={<Save className="size-4" />}>حفظ المسودة</Button>
            <div className="flex gap-2">
              {step > 0 && <Button variant="secondary" onClick={() => setStep(step - 1)}>السابق</Button>}
              {step < STEPS.length - 1 ? (
                <Button onClick={() => setStep(step + 1)} disabled={step === 0 && !bookId}>التالي</Button>
              ) : (
                <Button onClick={() => { if (bookId && validate()) setConfirm(true) }} icon={<Send className="size-4" />}>إرسال السجل</Button>
              )}
            </div>
          </div>
        </Surface>
      </div>

      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={submit} loading={submitting}
        title="إرسال السجل القرائي" confirmLabel="إرسال والانتقال للتقييم"
        body={<>بعد الإرسال لن يمكنك تعديل السجل، وستنتقل مباشرة إلى <strong className="text-ink">التقييم المعرفي الموقوت</strong>. تأكد من جاهزيتك قبل المتابعة.</>} />
    </>
  )
}
