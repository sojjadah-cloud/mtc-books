import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Printer } from 'lucide-react'
import { Button, EmptyState, ErrorState, PageSkeleton } from '@/components/ui'
import { Pattern, SealArt } from '@/components/Art'
import { Mark } from '@/components/Logo'
import { useAuth } from '@/lib/auth'
import { usePassport } from '@/lib/queries'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { fmtDate, fmtNum } from '@/lib/format'
import type { Submission } from '@/lib/types'

type Sub = Submission & { books: { title: string; author: string; reading_categories: { name_ar: string } | null } | null }
interface Results { evaluations: { decision: string; total_score: number | null; max_total: number | null; finalized_at: string }[] }

/**
 * Printable reading certificate for an approved record.
 * Wording is a draft for the college to approve (docs/CONTENT-PLACEHOLDERS.md).
 */
export default function Certificate() {
  const { id } = useParams()
  const { profile } = useAuth()
  const passport = usePassport()
  const sub = useQuery({
    queryKey: ['submission', id],
    queryFn: async () => unwrap(await supabase.from('reading_submissions')
      .select('*, books(title, author, reading_categories(name_ar))').eq('id', id!).maybeSingle()) as Sub | null,
  })
  const results = useQuery({
    queryKey: ['submission-results', id],
    enabled: sub.data?.status === 'approved',
    queryFn: () => rpc<Results>('reader_submission_results', { _submission: id }),
  })

  if (sub.isLoading || results.isLoading) return <PageSkeleton />
  if (sub.error) return <ErrorState error={errorMessage(sub.error)} onRetry={() => sub.refetch()} />
  const s = sub.data
  if (!s || s.status !== 'approved') {
    return <EmptyState title="الشهادة غير متاحة" body="تُصدر الشهادة بعد اعتماد السجل القرائي."
      action={<Link to="/app/passport" className="text-navy hover:underline">العودة إلى الجواز</Link>} />
  }
  const ev = results.data?.evaluations.find((e) => e.decision === 'approved')

  return (
    <>
      <div className="no-print mb-6 flex items-center justify-between gap-4">
        <Link to={`/app/passport/${s.id}`} className="inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
          <ArrowRight className="size-4" aria-hidden /> العودة إلى السجل
        </Link>
        <Button onClick={() => window.print()} icon={<Printer className="size-4" />}>طباعة / حفظ PDF</Button>
      </div>

      <article className="certificate relative mx-auto aspect-[1.414/1] w-full max-w-4xl overflow-hidden rounded-xl bg-white shadow-soft ring-1 ring-line print:rounded-none print:shadow-none print:ring-0"
        aria-label="شهادة إتمام قراءة">
        <Pattern opacity={0.12} />
        {/* double brand frame */}
        <div className="absolute inset-3 rounded-lg border-2 border-brand sm:inset-5" aria-hidden />
        <div className="absolute inset-5 rounded-md border border-brand/50 sm:inset-7" aria-hidden />

        <div className="relative flex h-full flex-col items-center justify-between px-8 py-8 text-center sm:px-16 sm:py-14">
          <div className="flex flex-col items-center">
            <Mark className="size-10 sm:size-12" />
            <p className="mt-2 text-xs text-muted sm:text-sm">الكلية العسكرية التقنية · منصة ما بعد الكتاب</p>
          </div>

          <div className="flex flex-col items-center">
            <h1 className="text-xl font-bold text-navy sm:text-3xl">شهادة إتمام قراءة</h1>
            <span className="mt-3 block h-0.5 w-16 bg-brand" aria-hidden />
            <p className="mt-4 text-sm text-muted sm:text-base">تشهد المنصة بأن</p>
            <p className="mt-1 text-xl font-bold text-ink sm:text-2xl">{profile?.full_name}</p>
            <p className="mt-3 max-w-xl text-sm leading-7 text-muted sm:text-base sm:leading-8">
              قد أتمّ قراءة كتاب <span className="font-bold text-ink">«{s.books?.title}»</span> للمؤلف {s.books?.author}
              {s.books?.reading_categories?.name_ar && <> في مجال {s.books.reading_categories.name_ar}</>}،
              ووثّق فهمه له، واجتاز التقييم والتحكيم، واعتُمد سجلّه في جواز القراءة.
            </p>
          </div>

          <div className="grid w-full grid-cols-3 items-end gap-4 text-xs sm:text-sm">
            <div className="text-start">
              <p className="text-muted">تاريخ الاعتماد</p>
              <p className="font-bold text-ink">{fmtDate(s.decided_at ?? ev?.finalized_at)}</p>
            </div>
            <div className="flex justify-center">
              <SealArt className="size-16 sm:size-24" />
            </div>
            <div className="text-end">
              {ev?.total_score != null && (
                <p className="mb-1"><span className="text-muted">الدرجة </span><span className="num font-bold text-ink">{fmtNum(ev.total_score)} / {fmtNum(ev.max_total ?? 100)}</span></p>
              )}
              <p className="text-muted">المرجع <span className="latin text-ink">{s.reference}</span></p>
              <p className="text-muted">الجواز <span className="latin text-ink">{passport.data?.passport_no ?? '—'}</span></p>
            </div>
          </div>
        </div>
      </article>
    </>
  )
}
