import { Link } from 'react-router-dom'
import { BooksArt } from '@/components/Art'
import { ErrorState, PageHeader, PageSkeleton, Progress } from '@/components/ui'
import { useBooks, useCategories, useMySubmissions } from '@/lib/queries'
import { fmtNum, pct } from '@/lib/format'
import { errorMessage } from '@/lib/errors'

export default function Library() {
  const cats = useCategories()
  const books = useBooks()
  const subs = useMySubmissions()

  if (cats.isLoading || books.isLoading) return <PageSkeleton kind="banner" />
  if (cats.error || books.error) return <ErrorState error={errorMessage(cats.error ?? books.error)} onRetry={() => { cats.refetch(); books.refetch() }} />

  const approvedBooks = new Set((subs.data ?? []).filter((s) => s.status === 'approved').map((s) => s.book_id))

  return (
    <>
      <PageHeader art={<BooksArt className="h-28" />} title="المكتبة الرقمية" description="ستة مجالات معرفية. اختر مجالاً لاستعراض كتبه." />
      <ol className="grid border-t border-line md:grid-cols-2">
        {(cats.data ?? []).filter((c) => c.is_active).map((c, i) => {
          const list = (books.data ?? []).filter((b) => b.category_id === c.id)
          const done = list.filter((b) => approvedBooks.has(b.id)).length
          return (
            <li key={c.id} className="border-b border-line md:odd:border-e md:odd:pe-8 md:even:ps-8">
              <Link to={`/app/library/${c.slug}`} className="group block py-7 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="num text-xs font-medium text-brand-ink">{String(i + 1).padStart(2, '0')}</span>
                    <h2 className="mt-1 text-lg font-semibold group-hover:text-navy">{c.name_ar}</h2>
                    <p className="latin text-xs text-subtle">{c.name_en}</p>
                  </div>
                  <span className="num shrink-0 text-sm text-muted">{fmtNum(list.length)} / {fmtNum(c.capacity)} كتب</span>
                </div>
                {c.description_ar && <p className="mt-3 text-sm leading-7 text-muted">{c.description_ar}</p>}
                <div className="mt-4 flex items-center gap-3">
                  <Progress value={pct(done, list.length)} label={`تقدّمك في ${c.name_ar}`} />
                  <span className="num w-14 shrink-0 text-end text-xs text-muted">{pct(done, list.length)}%</span>
                </div>
              </Link>
            </li>
          )
        })}
      </ol>
    </>
  )
}
