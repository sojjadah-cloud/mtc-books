import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Plus, Trash2, Upload } from 'lucide-react'
import {
  Badge, Button, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, Input, Notice, PageHeader, PageSkeleton, Section, Select, Surface, Textarea,
} from '@/components/ui'
import { BookCover } from '@/components/BookCover'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { supabase, unwrap } from '@/lib/supabase'
import { useCategories } from '@/lib/queries'
import { BOOK_STATUS } from '@/lib/status'
import { errorMessage } from '@/lib/errors'
import { fmtBytes, fmtDate, fmtNum } from '@/lib/format'
import type { Book, BookFile, BookStatus, Question, QuestionType } from '@/lib/types'

const MAX_PDF = 50 * 1024 * 1024
const MAX_COVER = 5 * 1024 * 1024
const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** Checks the real file signature, not only the extension. */
async function isPdf(f: File) {
  const head = new Uint8Array(await f.slice(0, 5).arrayBuffer())
  return String.fromCharCode(...head) === '%PDF-'
}

export default function BookAdmin() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { session } = useAuth()
  const cats = useCategories()

  const q = useQuery({
    queryKey: ['admin-book', id],
    queryFn: async () => {
      const [b, f, qs, subs] = await Promise.all([
        supabase.from('books').select('*').eq('id', id!).maybeSingle(),
        supabase.from('book_files').select('*').eq('book_id', id!).order('created_at', { ascending: false }),
        supabase.from('assessment_questions').select('*').eq('book_id', id!).order('created_at'),
        supabase.from('reading_submissions').select('id', { count: 'exact', head: true }).eq('book_id', id!),
      ])
      return { book: unwrap(b) as Book | null, files: unwrap(f) as BookFile[], questions: unwrap(qs) as Question[], submissions: subs.count ?? 0 }
    },
  })

  const [form, setForm] = useState({ title: '', author: '', category_id: '', description: '', topics: '', page_count: '' })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<'pdf' | 'cover' | null>(null)
  const [editQ, setEditQ] = useState<Question | 'new' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    const b = q.data?.book
    if (b) setForm({ title: b.title, author: b.author, category_id: b.category_id, description: b.description ?? '', topics: b.topics.join('، '), page_count: b.page_count ? String(b.page_count) : '' })
  }, [q.data?.book])

  const refresh = () => { qc.invalidateQueries({ queryKey: ['admin-book', id] }); qc.invalidateQueries({ queryKey: ['books'] }) }

  async function saveMeta() {
    setSaving(true)
    try {
      unwrap(await supabase.from('books').update({
        title: form.title.trim(), author: form.author.trim(), category_id: form.category_id,
        description: form.description.trim() || null,
        topics: form.topics.split(/[،,\n]/).map((t) => t.trim()).filter(Boolean).slice(0, 20),
        page_count: form.page_count ? Number(form.page_count) : null,
      }).eq('id', id!).select('id').single())
      refresh()
      toast.success('حُفظت بيانات الكتاب.')
    } catch (e) { toast.error(errorMessage(e)) } finally { setSaving(false) }
  }

  async function setStatus(status: BookStatus) {
    if (status === 'active' && !q.data?.files.some((f) => f.is_current)) {
      toast.error('ارفع ملف PDF قبل نشر الكتاب.')
      return
    }
    try {
      unwrap(await supabase.from('books').update({ status }).eq('id', id!).select('id').single())
      refresh()
      toast.success(`تم تغيير الحالة إلى «${BOOK_STATUS[status].label}».`)
    } catch (e) { toast.error(errorMessage(e)) }
  }

  async function uploadPdf(file: File) {
    if (file.size > MAX_PDF) return toast.error('الحد الأقصى لحجم الملف 50 م.ب.')
    if (file.type !== 'application/pdf' || !(await isPdf(file))) return toast.error('الملف ليس PDF صالحاً.')
    setUploading('pdf')
    const path = `${id}/${crypto.randomUUID()}.pdf`
    try {
      const up = await supabase.storage.from('books').upload(path, file, { contentType: 'application/pdf', upsert: false })
      if (up.error) throw up.error
      unwrap(await supabase.from('book_files').update({ is_current: false }).eq('book_id', id!).eq('is_current', true).select('id'))
      unwrap(await supabase.from('book_files').insert({
        book_id: id, storage_path: path, file_name: file.name.slice(0, 200), size_bytes: file.size, mime_type: 'application/pdf', uploaded_by: session!.user.id,
      }).select('id').single())
      refresh()
      toast.success('رُفع ملف الكتاب.')
    } catch (e) {
      await supabase.storage.from('books').remove([path])
      toast.error(errorMessage(e))
    } finally { setUploading(null) }
  }

  async function uploadCover(file: File) {
    if (!COVER_TYPES.includes(file.type)) return toast.error('صيغ الغلاف المسموحة: JPG وPNG وWebP.')
    if (file.size > MAX_COVER) return toast.error('الحد الأقصى لحجم الغلاف 5 م.ب.')
    setUploading('cover')
    const ext = file.type.split('/')[1]
    const path = `${id}/${crypto.randomUUID()}.${ext}`
    try {
      const up = await supabase.storage.from('covers').upload(path, file, { contentType: file.type })
      if (up.error) throw up.error
      const old = q.data?.book?.cover_path
      unwrap(await supabase.from('books').update({ cover_path: path }).eq('id', id!).select('id').single())
      if (old) await supabase.storage.from('covers').remove([old])
      refresh()
      toast.success('حُدّث الغلاف.')
    } catch (e) { toast.error(errorMessage(e)) } finally { setUploading(null) }
  }

  async function deleteBook() {
    try {
      const paths = (q.data?.files ?? []).map((f) => f.storage_path)
      unwrap(await supabase.from('books').delete().eq('id', id!).select('id'))
      if (paths.length) await supabase.storage.from('books').remove(paths)
      if (q.data?.book?.cover_path) await supabase.storage.from('covers').remove([q.data.book.cover_path])
      qc.invalidateQueries({ queryKey: ['books'] })
      toast.success('حُذف الكتاب.')
      nav('/admin/library')
    } catch (e) { toast.error(errorMessage(e)) }
  }

  async function toggleQuestion(qq: Question) {
    try {
      unwrap(await supabase.from('assessment_questions').update({ is_active: !qq.is_active }).eq('id', qq.id).select('id').single())
      refresh()
    } catch (e) { toast.error(errorMessage(e)) }
  }

  if (q.isLoading || cats.isLoading) return <PageSkeleton />
  if (q.error) return <ErrorState error={errorMessage(q.error)} />
  const d = q.data!
  if (!d.book) return <EmptyState title="الكتاب غير موجود" action={<Link to="/admin/library" className="text-navy hover:underline">العودة</Link>} />
  const b = d.book
  const current = d.files.find((f) => f.is_current)
  const activeQs = d.questions.filter((x) => x.is_active).length

  return (
    <>
      <PageHeader eyebrow={<Link to="/admin/library" className="hover:text-navy">المكتبة</Link>} title={b.title}
        actions={<>
          <Badge tone={BOOK_STATUS[b.status].tone}>{BOOK_STATUS[b.status].label}</Badge>
          {b.status !== 'active' && <Button size="sm" onClick={() => setStatus('active')}>نشر</Button>}
          {b.status === 'active' && <Button size="sm" variant="secondary" onClick={() => setStatus('inactive')}>إلغاء النشر</Button>}
          {b.status !== 'archived' && <Button size="sm" variant="ghost" onClick={() => setStatus('archived')}>أرشفة</Button>}
        </>} />

      {b.status === 'active' && activeQs === 0 && (
        <div className="mb-6"><Notice tone="warning">لا توجد أسئلة تقييم نشطة لهذا الكتاب؛ ستُحال سجلاته إلى التحكيم دون تقييم معرفي.</Notice></div>
      )}

      <div className="grid gap-10 lg:grid-cols-[1fr_280px]">
        <div className="space-y-10">
          <Section title="بيانات الكتاب">
            <Surface className="space-y-4 p-6">
              <Field label="العنوان" htmlFor="t" required><Input id="t" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="المؤلف" htmlFor="a" required><Input id="a" value={form.author} onChange={(e) => setForm({ ...form, author: e.target.value })} /></Field>
                <Field label="المجال" htmlFor="c">
                  <Select id="c" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
                    {(cats.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name_ar}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="الوصف" htmlFor="d"><Textarea id="d" rows={5} maxLength={4000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
              <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
                <Field label="الموضوعات الرئيسية" htmlFor="tp" hint="افصل بينها بفاصلة."><Input id="tp" value={form.topics} onChange={(e) => setForm({ ...form, topics: e.target.value })} /></Field>
                <Field label="عدد الصفحات" htmlFor="pc"><Input id="pc" type="number" min={1} dir="ltr" value={form.page_count} onChange={(e) => setForm({ ...form, page_count: e.target.value })} /></Field>
              </div>
              <div className="flex justify-end border-t border-line pt-4">
                <Button onClick={saveMeta} loading={saving} disabled={!form.title.trim() || !form.author.trim()}>حفظ البيانات</Button>
              </div>
            </Surface>
          </Section>

          <Section title={`بنك الأسئلة (${fmtNum(activeQs)} نشط)`}
            action={<Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEditQ('new')}>سؤال جديد</Button>}>
            <Surface>
              {d.questions.length === 0 ? (
                <p className="px-5 py-6 text-center text-sm text-muted">لم تُضف أسئلة بعد. يُختار من البنك عشوائياً عدد الأسئلة المحدد في الإعدادات.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {d.questions.map((x) => (
                    <li key={x.id} className="flex items-start justify-between gap-3 px-4 py-3">
                      <button onClick={() => setEditQ(x)} className="min-w-0 text-start">
                        <p className={`text-sm ${x.is_active ? '' : 'text-subtle line-through'}`}>{x.prompt}</p>
                        <p className="text-xs text-muted">{x.question_type === 'mcq' ? 'اختيار من متعدد' : x.question_type === 'true_false' ? 'صح / خطأ' : 'إجابة قصيرة'} · <span className="num">{x.points}</span> درجة</p>
                      </button>
                      <Button size="sm" variant="ghost" onClick={() => toggleQuestion(x)}>{x.is_active ? 'تعطيل' : 'تفعيل'}</Button>
                    </li>
                  ))}
                </ul>
              )}
            </Surface>
          </Section>
        </div>

        <aside className="space-y-10">
          <Section title="الغلاف">
            <div className="w-40"><BookCover path={b.cover_path} title={b.title} className="shadow-soft" /></div>
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-navy hover:underline">
              <Upload className="size-4" />{uploading === 'cover' ? 'جارٍ الرفع…' : 'رفع غلاف'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={!!uploading}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadCover(f); e.target.value = '' }} />
            </label>
          </Section>

          <Section title="ملف الكتاب">
            <Surface className="p-6 text-sm">
              {current ? (
                <div className="flex items-start gap-3">
                  <FileText className="mt-0.5 size-5 shrink-0 text-navy" />
                  <div className="min-w-0"><p className="truncate font-medium">{current.file_name}</p><p className="text-muted">{fmtBytes(current.size_bytes)} · {fmtDate(current.created_at)}</p></div>
                </div>
              ) : <p className="text-muted">لم يُرفع ملف بعد.</p>}
              <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-line py-3 font-medium text-navy hover:border-navy/40">
                <Upload className="size-4" />{uploading === 'pdf' ? 'جارٍ الرفع…' : current ? 'استبدال الملف' : 'رفع PDF'}
                <input type="file" accept="application/pdf" className="sr-only" disabled={!!uploading}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadPdf(f); e.target.value = '' }} />
              </label>
              <p className="mt-2 text-xs text-muted">PDF فقط، حتى 50 م.ب. يُخزَّن في مستودع خاص ولا يُحمَّل إلا عبر رابط مؤقت للمستخدمين المسجلين.</p>
            </Surface>
          </Section>

          <Section title="منطقة الخطر">
            <p className="text-sm text-muted">{d.submissions > 0 ? `للكتاب ${fmtNum(d.submissions)} سجلات قرائية؛ لا يمكن حذفه. استخدم الأرشفة بدلاً من ذلك.` : 'حذف الكتاب يزيل ملفاته وأسئلته نهائياً.'}</p>
            <Button size="sm" variant="ghost" className="mt-2 text-danger" icon={<Trash2 className="size-4" />} disabled={d.submissions > 0} onClick={() => setConfirmDelete(true)}>حذف الكتاب</Button>
          </Section>
        </aside>
      </div>

      {editQ && <QuestionDialog bookId={b.id} question={editQ === 'new' ? null : editQ} onClose={() => setEditQ(null)} onSaved={refresh} />}
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={deleteBook} danger
        title="حذف الكتاب نهائياً" confirmLabel="حذف نهائياً" body={<>سيُحذف «{b.title}» وملفه وغلافه وأسئلته. لا يمكن التراجع.</>} />
    </>
  )
}

function QuestionDialog({ bookId, question, onClose, onSaved }: { bookId: string; question: Question | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const { session } = useAuth()
  const [type, setType] = useState<QuestionType>(question?.question_type ?? 'mcq')
  const [prompt, setPrompt] = useState(question?.prompt ?? '')
  const [options, setOptions] = useState<string[]>(question?.options?.length ? question.options : ['', '', '', ''])
  const [correct, setCorrect] = useState(question?.correct_answer ?? (type === 'true_false' ? 'true' : '0'))
  const [points, setPoints] = useState(String(question?.points ?? 1))
  const [saving, setSaving] = useState(false)

  const opts = options.map((o) => o.trim()).filter(Boolean)
  const valid = prompt.trim().length >= 3 && (type !== 'mcq' || (opts.length >= 2 && Number(correct) < opts.length && options[Number(correct)]?.trim()))

  async function save() {
    setSaving(true)
    // Remap the correct index after dropping empty options.
    const idx = type === 'mcq' ? String(opts.indexOf(options[Number(correct)].trim())) : null
    const row = {
      book_id: bookId, question_type: type, prompt: prompt.trim(),
      options: type === 'mcq' ? opts : [],
      correct_answer: type === 'mcq' ? idx : type === 'true_false' ? correct : null,
      points: Math.min(20, Math.max(1, Number(points) || 1)),
    }
    try {
      if (question) unwrap(await supabase.from('assessment_questions').update(row).eq('id', question.id).select('id').single())
      else unwrap(await supabase.from('assessment_questions').insert({ ...row, created_by: session!.user.id }).select('id').single())
      onSaved()
      toast.success('حُفظ السؤال.')
      onClose()
    } catch (e) { toast.error(errorMessage(e)) } finally { setSaving(false) }
  }

  return (
    <Dialog open onClose={onClose} title={question ? 'تعديل السؤال' : 'سؤال جديد'} size="lg"
      footer={<><Button variant="secondary" onClick={onClose}>إلغاء</Button><Button onClick={save} loading={saving} disabled={!valid}>حفظ السؤال</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <Field label="نوع السؤال" htmlFor="qt">
            <Select id="qt" value={type} onChange={(e) => { const t = e.target.value as QuestionType; setType(t); setCorrect(t === 'true_false' ? 'true' : '0') }}>
              <option value="mcq">اختيار من متعدد</option>
              <option value="true_false">صح / خطأ</option>
              <option value="short_answer">إجابة قصيرة (يقدّرها المحكّم)</option>
            </Select>
          </Field>
          <Field label="الدرجة" htmlFor="qp"><Input id="qp" type="number" min={1} max={20} dir="ltr" value={points} onChange={(e) => setPoints(e.target.value)} /></Field>
        </div>
        <Field label="نص السؤال" htmlFor="qq" required><Textarea id="qq" rows={3} maxLength={1000} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></Field>
        {type === 'mcq' && (
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">الخيارات — حدّد الإجابة الصحيحة</legend>
            {options.map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <input type="radio" name="correct" className="size-4 accent-navy" checked={correct === String(i)} onChange={() => setCorrect(String(i))} aria-label={`الخيار ${i + 1} صحيح`} />
                <Input value={o} placeholder={`الخيار ${i + 1}`} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} />
              </div>
            ))}
            {options.length < 6 && <button type="button" className="text-sm text-navy hover:underline" onClick={() => setOptions([...options, ''])}>+ خيار آخر</button>}
          </fieldset>
        )}
        {type === 'true_false' && (
          <Field label="الإجابة الصحيحة" htmlFor="tf">
            <Select id="tf" value={correct} onChange={(e) => setCorrect(e.target.value)}><option value="true">صحيح</option><option value="false">خطأ</option></Select>
          </Field>
        )}
      </div>
    </Dialog>
  )
}
