import { Link } from 'react-router-dom'
import { Medal, Pattern, SealArt } from '@/components/Art'
import { BookMarked, PenLine } from 'lucide-react'
import { Badge, ButtonLink, EmptyState, ErrorState, PageHeader, PageSkeleton, Progress, Section, Stat, Surface } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { PENDING, useBooks, useCategories, useMySubmissions, usePassport } from '@/lib/queries'
import { SUBMISSION_STATUS } from '@/lib/status'
import { fmtDate, fmtNum, pct } from '@/lib/format'
import { errorMessage } from '@/lib/errors'

export default function Passport() {
  const { profile } = useAuth()
  const passport = usePassport()
  const subs = useMySubmissions()
  const cats = useCategories()
  const books = useBooks()

  if (passport.isLoading || subs.isLoading || cats.isLoading) return <PageSkeleton kind="list" />
  if (passport.error || subs.error) return <ErrorState error={errorMessage(passport.error ?? subs.error)} />

  const s = subs.data ?? []
  const approved = s.filter((x) => x.status === 'approved')

  return (
    <>
      <PageHeader title="جواز القراءة" description="سجلّك المعرفي الموثّق لكل كتاب قرأته."
        actions={<ButtonLink to="/app/passport/new" icon={<PenLine className="size-4" />}>سجل قرائي جديد</ButtonLink>} />

      {/* Passport identity strip */}
      <div className="relative mb-10 overflow-hidden rounded-xl bg-navy text-white">
        <Pattern color="#93C5FD" opacity={0.1} />
        <SealArt className="pointer-events-none absolute left-1/2 top-1/2 size-40 -translate-x-1/2 -translate-y-1/2 opacity-20" />
        <div className="relative flex flex-col gap-6 p-6 sm:flex-row sm:items-end sm:justify-between sm:p-8">
          <div>
            <p className="text-xs text-brand-soft">جواز القراءة الرقمي</p>
            <p className="mt-2 text-xl font-semibold">{profile?.full_name}</p>
            <p className="mt-1 text-sm text-white/60">
              رقم الجواز <span className="latin text-white/85">{passport.data?.passport_no ?? '—'}</span> · منذ {fmtDate(passport.data?.created_at)}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-6 text-center sm:text-start">
            {[
              ['معتمد', approved.length],
              ['قيد المراجعة', s.filter((x) => PENDING.includes(x.status)).length],
              ['مسودات', s.filter((x) => x.status === 'draft').length],
            ].map(([l, v]) => (
              <div key={l as string}>
                <dd className="num text-2xl font-semibold leading-none">{fmtNum(v as number)}</dd>
                <dt className="mt-2 text-xs text-white/60">{l}</dt>
              </div>
            ))}
          </dl>
        </div>
        <div className="h-px bg-brand/60" aria-hidden />
      </div>

      <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
        <Section title="السجلات">
          {s.length === 0 ? (
            <Surface>
              <EmptyState icon={<BookMarked className="size-5" />} title="لم تُضف أي سجل بعد"
                body="بعد إنهاء قراءة كتاب من المكتبة، وثّق فهمك له هنا ليُقيَّم ويُعتمد."
                action={<ButtonLink to="/app/passport/new">إضافة أول سجل</ButtonLink>} />
            </Surface>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-white">
              {s.map((x) => (
                <li key={x.id}>
                  <Link to={x.status === 'draft' ? `/app/passport/${x.id}/edit` : `/app/passport/${x.id}`}
                    className="flex flex-col gap-2 px-4 py-4 transition-colors hover:bg-paper sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-base font-medium">{x.books?.title}</p>
                      <p className="text-xs text-muted">
                        {x.reference ? <span className="latin">{x.reference}</span> : 'لم يُرسل بعد'}
                        {' · '}{x.submitted_at ? `أُرسل ${fmtDate(x.submitted_at)}` : `آخر تعديل ${fmtDate(x.updated_at)}`}
                      </p>
                    </div>
                    <Badge tone={SUBMISSION_STATUS[x.status].tone}>{SUBMISSION_STATUS[x.status].label}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <div className="space-y-10">
        <Section title="الأوسمة">
          <Surface className="p-6">
            <ul className="grid grid-cols-3 gap-4">
              {(cats.data ?? []).filter((c) => c.is_active).map((c) => {
                const earned = approved.some((x) => x.books?.category_id === c.id)
                return (
                  <li key={c.id} className="flex flex-col items-center text-center" title={earned ? `وسام ${c.name_ar}` : 'يُمنح عند اعتماد أول كتاب في هذا المجال'}>
                    <Medal earned={earned} className={earned ? 'h-14 w-12' : 'h-14 w-12 opacity-80'} />
                    <span className={earned ? 'mt-2 text-xs font-bold text-ink' : 'mt-2 text-xs text-subtle'}>{c.name_ar}</span>
                    <span className="sr-only">{earned ? 'مُنح' : 'لم يُمنح بعد'}</span>
                  </li>
                )
              })}
            </ul>
            <p className="mt-6 border-t border-line pt-4 text-xs text-muted">يُمنح وسام المجال عند اعتماد أول كتاب فيه.</p>
          </Surface>
        </Section>
        <Section title="الإنجاز حسب المجال">
          <Surface className="space-y-4 p-6">
            {(cats.data ?? []).filter((c) => c.is_active).map((c) => {
              const total = (books.data ?? []).filter((b) => b.category_id === c.id).length
              const done = approved.filter((a) => a.books?.category_id === c.id).length
              return (
                <div key={c.id}>
                  <div className="mb-2 flex justify-between text-sm">
                    <span>{c.name_ar}</span>
                    <span className="num text-muted">{fmtNum(done)}/{fmtNum(total)}</span>
                  </div>
                  <Progress value={pct(done, total)} label={c.name_ar} tone="brand" />
                </div>
              )
            })}
            <div className="border-t border-line pt-4">
              <dl><Stat label="إجمالي الكتب المعتمدة" value={fmtNum(approved.length)} /></dl>
            </div>
          </Surface>
        </Section>
        </div>
      </div>
    </>
  )
}
