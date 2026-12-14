import { Link, useParams } from 'react-router-dom'
import { BookOpen } from 'lucide-react'
import { Badge, EmptyState, ErrorState, PageHeader, PageSkeleton } from '@/components/ui'
import { BookCover } from '@/components/BookCover'
import { useBooks, useCategories, useMyActivity, useMySubmissions } from '@/lib/queries'
import { READER_BOOK_STATE, readerBookState } from '@/lib/status'
import { fmtNum } from '@/lib/format'
import { errorMessage } from '@/lib/errors'

export default function CategoryPage() {
  const { slug } = useParams()
  const cats = useCategories()
  const cat = cats.data?.find((c) => c.slug === slug)
  const books = useBooks(cat?.id)
  const subs = useMySubmissions()
  const activity = useMyActivity(200)

  if (cats.isLoading || (cat && books.isLoading)) return <PageSkeleton kind="grid" />
  if (cats.error || books.error) return <ErrorState error={errorMessage(cats.error ?? books.error)} />
  if (!cat) return <EmptyState title="المجال غير موجود" action={<Link to="/app/library" className="text-navy hover:underline">العودة إلى المكتبة</Link>} />

  const list = books.data ?? []
  const started = new Set((activity.data ?? []).filter((a) => a.activity_type === 'started').map((a) => a.book_id))
  const emptySlots = Math.max(0, cat.capacity - list.length)

  return (
    <>
      <PageHeader eyebrow={<Link to="/app/library" className="hover:text-navy">المكتبة</Link>} title={cat.name_ar}
        description={cat.description_ar ?? undefined} />

      {list.length === 0 ? (
        <EmptyState icon={<BookOpen className="size-5" />} title="لم تُضف كتب لهذا المجال بعد"
          body="ستظهر الكتب المعتمدة هنا فور رفعها من قِبل إدارة المنصة." />
      ) : (
        <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-6">
          {list.map((b) => {
            const state = readerBookState(subs.data?.find((s) => s.book_id === b.id), started.has(b.id))
            return (
              <li key={b.id}>
                <Link to={`/app/books/${b.id}`} className="group block">
                  <BookCover path={b.cover_path} title={b.title} className="shadow-soft transition-transform duration-200 group-hover:-translate-y-0.5" />
                  <h2 className="mt-3 line-clamp-2 text-sm font-semibold leading-6 group-hover:text-navy">{b.title}</h2>
                  <p className="truncate text-xs text-muted">{b.author}</p>
                  <div className="mt-2"><Badge tone={READER_BOOK_STATE[state].tone}>{READER_BOOK_STATE[state].label}</Badge></div>
                </Link>
              </li>
            )
          })}
          {Array.from({ length: emptySlots }).map((_, i) => (
            <li key={'slot' + i} aria-label="موضع كتاب لم يُضف بعد">
              <div className="grid aspect-[2/3] place-items-center rounded-md border border-dashed border-line text-xs text-subtle">
                قريباً
              </div>
            </li>
          ))}
        </ul>
      )}
      {list.length > 0 && <p className="mt-8 text-sm text-muted">
        <span className="num">{fmtNum(list.length)}</span> من <span className="num">{fmtNum(cat.capacity)}</span> كتب متاحة في هذا المجال.
      </p>}
    </>
  )
}
