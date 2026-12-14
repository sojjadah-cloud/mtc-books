import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookCheck, Download, PenLine, BookOpenCheck } from 'lucide-react'
import { Badge, Button, ButtonLink, EmptyState, ErrorState, Notice, PageSkeleton } from '@/components/ui'
import { BookCover } from '@/components/BookCover'
import { useToast } from '@/components/ui/toast'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { useCategories, useMyActivity, useMySubmissions } from '@/lib/queries'
import { READER_BOOK_STATE, readerBookState } from '@/lib/status'
import { errorMessage } from '@/lib/errors'
import { fmtNum } from '@/lib/format'
import type { Book } from '@/lib/types'

export default function BookPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const cats = useCategories()
  const subs = useMySubmissions()
  const activity = useMyActivity(200)
  const [downloading, setDownloading] = useState(false)

  const book = useQuery({
    queryKey: ['book', id],
    queryFn: async () => unwrap(await supabase.from('books').select('*').eq('id', id!).maybeSingle()) as Book | null,
  })

  // Record a "viewed" event (rate-limited server-side).
  useEffect(() => {
    if (book.data?.id) rpc('record_book_event', { _book: book.data.id, _type: 'viewed' }).catch(() => {})
  }, [book.data?.id])

  const start = useMutation({
    mutationFn: () => rpc('record_book_event', { _book: id, _type: 'started' }),
    onSuccess: () => { toast.success('أُضيف الكتاب إلى قراءاتك الحالية.'); qc.invalidateQueries({ queryKey: ['my-activity'] }) },
    onError: (e) => toast.error(errorMessage(e)),
  })

  // Marks the book as read, then goes straight to documenting it.
  const finish = useMutation({
    mutationFn: () => rpc('record_book_event', { _book: id, _type: 'finished' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['my-activity'] }); navigate(`/app/passport/new?book=${id}`) },
    onError: (e) => toast.error(errorMessage(e)),
  })

  async function download() {
    setDownloading(true)
    try {
      const path = await rpc<string>('request_book_download', { _book: id })
      const { data, error } = await supabase.storage.from('books').createSignedUrl(path, 120, { download: true })
      if (error || !data) throw error ?? new Error('FILE_UNAVAILABLE')
      const a = document.createElement('a')
      a.href = data.signedUrl
      a.download = `${book.data?.title ?? 'book'}.pdf`
      a.rel = 'noopener'
      a.click()
      qc.invalidateQueries({ queryKey: ['my-activity'] })
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setDownloading(false)
    }
  }

  if (book.isLoading) return <PageSkeleton kind="detail" />
  if (book.error) return <ErrorState error={errorMessage(book.error)} onRetry={() => book.refetch()} />
  const b = book.data
  if (!b) return <EmptyState title="الكتاب غير متاح" body="قد يكون الكتاب أُزيل أو لم يُنشر بعد." action={<Link to="/app/library" className="text-navy hover:underline">العودة إلى المكتبة</Link>} />

  const cat = cats.data?.find((c) => c.id === b.category_id)
  const sub = subs.data?.find((s) => s.book_id === b.id)
  const started = (activity.data ?? []).some((a) => a.book_id === b.id && a.activity_type === 'started')
  const finished = (activity.data ?? []).some((a) => a.book_id === b.id && a.activity_type === 'finished')
  const downloads = (activity.data ?? []).filter((a) => a.book_id === b.id && a.activity_type === 'downloaded').length
  const state = readerBookState(sub, started)

  return (
    <article>
      <nav className="mb-6 text-sm text-muted" aria-label="مسار التنقل">
        <Link to="/app/library" className="hover:text-navy">المكتبة</Link>
        {cat && <> / <Link to={`/app/library/${cat.slug}`} className="hover:text-navy">{cat.name_ar}</Link></>}
      </nav>
      <div className="grid gap-10 md:grid-cols-[220px_1fr]">
        <div className="mx-auto w-44 md:w-full">
          <BookCover path={b.cover_path} title={b.title} className="shadow-soft" />
        </div>
        <div>
          <Badge tone={READER_BOOK_STATE[state].tone}>{READER_BOOK_STATE[state].label}</Badge>
          <h1 className="mt-3 text-2xl font-bold leading-tight">{b.title}</h1>
          <p className="mt-1 text-base text-muted">{b.author}</p>

          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-y border-line py-4 text-sm">
            <div><dt className="text-muted">المجال</dt><dd className="mt-0.5 font-medium">{cat?.name_ar ?? '—'}</dd></div>
            <div><dt className="text-muted">عدد الصفحات</dt><dd className="num mt-0.5 font-medium">{fmtNum(b.page_count)}</dd></div>
            <div><dt className="text-muted">مرات التحميل</dt><dd className="num mt-0.5 font-medium">{fmtNum(downloads)}</dd></div>
          </dl>

          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={download} loading={downloading} icon={<Download className="size-4" />}>تحميل الكتاب (PDF)</Button>
            {!sub && !started && (
              <Button variant="secondary" onClick={() => start.mutate()} loading={start.isPending} icon={<BookOpenCheck className="size-4" />}>بدأت القراءة</Button>
            )}
            {sub ? (
              <ButtonLink to={`/app/passport/${sub.id}`} variant="secondary">عرض السجل القرائي</ButtonLink>
            ) : finished ? (
              <ButtonLink to={`/app/passport/new?book=${b.id}`} variant="brand" icon={<PenLine className="size-4" />}>وثّق الكتاب الآن</ButtonLink>
            ) : (
              <Button variant="secondary" onClick={() => finish.mutate()} loading={finish.isPending} icon={<BookCheck className="size-4" />}>أنهيت القراءة</Button>
            )}
          </div>
          <p className="mt-3 text-xs text-muted">التحميل لا يُحتسب إنجازاً؛ يُعتمد الكتاب بعد توثيقه وتقييمه وتحكيمه.</p>

          {b.description && (
            <section className="mt-8">
              <h2 className="text-lg font-semibold">عن الكتاب</h2>
              <p className="mt-2 whitespace-pre-line text-base leading-8 text-ink/85">{b.description}</p>
            </section>
          )}
          {b.topics.length > 0 && (
            <section className="mt-8">
              <h2 className="text-lg font-semibold">الموضوعات الرئيسية</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {b.topics.map((t) => <li key={t} className="rounded-sm bg-navy-50 px-2.5 py-1 text-sm text-navy">{t}</li>)}
              </ul>
            </section>
          )}
          {!b.description && b.topics.length === 0 && (
            <div className="mt-8"><Notice tone="neutral">لم تُضف تفاصيل إضافية لهذا الكتاب بعد.</Notice></div>
          )}
        </div>
      </div>
    </article>
  )
}
