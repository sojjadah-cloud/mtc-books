import { Link } from 'react-router-dom'
import { BooksArt } from '@/components/Art'
import { ArrowLeft, BookMarked, Check, Library, PenLine } from 'lucide-react'
import { Badge, ButtonLink, cx, ErrorState, PageHeader, PageSkeleton, Progress, Section, Stat, Surface } from '@/components/ui'
import { useAuth } from '@/lib/auth'
import { PENDING, useBooks, useCategories, useMyActivity, useMySubmissions } from '@/lib/queries'
import { SUBMISSION_STATUS } from '@/lib/status'
import { fmtNum, fmtRelative, pct } from '@/lib/format'
import { errorMessage } from '@/lib/errors'

const ACTIVITY_LABEL = { viewed: 'استعراض الكتاب', started: 'بدء القراءة', finished: 'إنهاء القراءة', downloaded: 'تحميل الكتاب' }

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'صباح الخير' : 'مساء الخير'
}

export default function ReaderDashboard() {
  const { profile } = useAuth()
  const subs = useMySubmissions()
  const books = useBooks()
  const cats = useCategories()
  const activity = useMyActivity(20)

  if (subs.isLoading || books.isLoading || cats.isLoading) return <PageSkeleton kind="banner" />
  if (subs.error || books.error || cats.error) {
    return <ErrorState error={errorMessage(subs.error ?? books.error ?? cats.error)} onRetry={() => { subs.refetch(); books.refetch(); cats.refetch() }} />
  }

  const s = subs.data ?? []
  const allBooks = books.data ?? []
  const approved = s.filter((x) => x.status === 'approved')
  const pending = s.filter((x) => PENDING.includes(x.status))
  const drafts = s.filter((x) => x.status === 'draft')
  const revision = s.filter((x) => x.status === 'revision_required')
  const submitted = s.filter((x) => x.status !== 'draft')
  const startedIds = new Set((activity.data ?? []).filter((a) => a.activity_type === 'started').map((a) => a.book_id))
  const inProgress = new Set([...drafts.map((d) => d.book_id), ...[...startedIds].filter((id) => !s.some((x) => x.book_id === id))]).size
  const overall = pct(approved.length, allBooks.length)

  // Books marked as read (or started over a week ago) that still have no record.
  const undocumented = (activity.data ?? []).find((a) => !s.some((x) => x.book_id === a.book_id)
    && (a.activity_type === 'finished' || (a.activity_type === 'started' && Date.now() - new Date(a.created_at).getTime() > 7 * 86_400_000)))

  // One clear recommended next step.
  const awaitingAssessment = s.find((x) => x.status === 'submitted')
  const next = revision[0]
    ? { title: 'سجل يحتاج إلى تعديل', body: `«${revision[0].books?.title}» أُعيد إليك مع ملاحظات المحكّم.`, to: `/app/passport/${revision[0].id}`, cta: 'مراجعة الملاحظات' }
    : awaitingAssessment
      ? { title: 'أكمل التقييم المعرفي', body: `سجلّ «${awaitingAssessment.books?.title}» بانتظار إكمال التقييم الموقوت.`, to: `/app/assessment/${awaitingAssessment.id}`, cta: 'بدء التقييم' }
      : drafts[0]
        ? { title: 'أكمل مسودتك', body: `لديك مسودة لكتاب «${drafts[0].books?.title}».`, to: `/app/passport/${drafts[0].id}/edit`, cta: 'متابعة الكتابة' }
        : undocumented
          ? { title: undocumented.activity_type === 'finished' ? 'وثّق الكتاب الذي أنهيته' : 'هل أنهيت قراءتك؟',
              body: undocumented.activity_type === 'finished' ? `أنهيت «${undocumented.books?.title}» ولم توثّقه بعد.` : `بدأت «${undocumented.books?.title}» قبل أكثر من أسبوع.`,
              to: undocumented.activity_type === 'finished' ? `/app/passport/new?book=${undocumented.book_id}` : `/app/books/${undocumented.book_id}`,
              cta: undocumented.activity_type === 'finished' ? 'بدء التوثيق' : 'فتح الكتاب' }
        : allBooks.length
          ? { title: 'اختر كتابك التالي', body: 'تصفّح المجالات الستة واختر كتاباً لتبدأ به.', to: '/app/library', cta: 'فتح المكتبة' }
          : null

  // Recent activity: reading events + submission updates, newest first.
  const recent = [
    ...(activity.data ?? []).map((a) => ({ key: a.id, title: a.books?.title ?? '—', label: ACTIVITY_LABEL[a.activity_type], at: a.created_at, status: null as null | keyof typeof SUBMISSION_STATUS })),
    ...s.map((x) => ({ key: x.id, title: x.books?.title ?? '—', label: 'سجل قرائي', at: x.updated_at, status: x.status })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6)

  return (
    <>
      <PageHeader art={<BooksArt className="h-28" />} title={`${greeting()}، ${profile?.full_name.split(' ')[0] ?? ''}`}
        description="هذه خلاصة رحلتك المعرفية حتى الآن."
        actions={<>
          <ButtonLink to="/app/library" variant="secondary" icon={<Library className="size-4" />}>المكتبة</ButtonLink>
          <ButtonLink to="/app/passport/new" icon={<PenLine className="size-4" />}>سجل قرائي جديد</ButtonLink>
        </>} />

      {approved.length === 0 ? (
        <FirstSteps steps={[
          { title: 'اختر كتاباً وحمّله', body: 'تصفّح المجالات الستة واختر كتاباً يناسبك.', done: (activity.data ?? []).some((a) => a.activity_type === 'downloaded') || s.length > 0, to: '/app/library', cta: 'فتح المكتبة' },
          { title: 'وثّق قراءتك', body: 'اكتب ملخصك وأفكارك وتحليلك في جواز القراءة.', done: s.length > 0, to: '/app/passport/new', cta: 'بدء التوثيق' },
          { title: 'أرسل وأكمل التقييم', body: 'تقييم معرفي قصير موقوت عن الكتاب.', done: s.some((x) => !['draft', 'submitted'].includes(x.status)),
            to: awaitingAssessment ? `/app/assessment/${awaitingAssessment.id}` : drafts[0] ? `/app/passport/${drafts[0].id}/edit` : '/app/passport', cta: awaitingAssessment ? 'بدء التقييم' : 'متابعة السجل' },
          { title: 'احصل على أول اعتماد', body: 'يُحكَّم سجلّك دون كشف هويتك، وتُصدر لك شهادة.', done: false,
            to: revision[0] ? `/app/passport/${revision[0].id}` : '/app/passport', cta: revision[0] ? 'مراجعة الملاحظات' : 'متابعة الحالة' },
        ]} />
      ) : next && (
        <Surface className="mb-10 flex flex-col gap-4 bg-brand-50/60 ring-1 ring-inset ring-brand/25 border-transparent p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-brand-ink">الخطوة التالية المقترحة</p>
            <p className="mt-1 text-base font-semibold">{next.title}</p>
            <p className="mt-0.5 text-sm text-muted">{next.body}</p>
          </div>
          <ButtonLink to={next.to} className="shrink-0">{next.cta} <ArrowLeft className="size-4" aria-hidden /></ButtonLink>
        </Surface>
      )}

      <Surface className="mb-10 p-6">
        <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          <Stat label="كتب معتمدة" value={fmtNum(approved.length)} />
          <Stat label="قيد القراءة" value={fmtNum(inProgress)} />
          <Stat label="بانتظار التقييم والتحكيم" value={fmtNum(pending.length)} />
          <Stat label="سجلات مرسلة" value={fmtNum(submitted.length)} hint={revision.length ? `${fmtNum(revision.length)} تحتاج تعديلاً` : undefined} />
        </dl>
        <div className="mt-6 border-t border-line pt-5">
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span className="font-medium">التقدّم العام في المكتبة</span>
            <span className="num text-muted">{fmtNum(approved.length)} / {fmtNum(allBooks.length)} · {overall}%</span>
          </div>
          <Progress value={overall} label="التقدّم العام" tone="brand" />
        </div>
      </Surface>

      <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr]">
        <Section title="التقدّم حسب المجال">
          <ul className="space-y-4">
            {(cats.data ?? []).filter((c) => c.is_active).map((c) => {
              const inCat = allBooks.filter((b) => b.category_id === c.id).length
              const done = approved.filter((a) => a.books?.category_id === c.id).length
              return (
                <li key={c.id}>
                  <Link to={`/app/library/${c.slug}`} className="group block">
                    <div className="mb-2 flex items-baseline justify-between text-sm">
                      <span className="group-hover:text-navy">{c.name_ar}</span>
                      <span className="num text-xs text-muted">{fmtNum(done)} / {fmtNum(inCat)}</span>
                    </div>
                    <Progress value={pct(done, inCat)} label={c.name_ar} />
                  </Link>
                </li>
              )
            })}
          </ul>
        </Section>

        <Section title="آخر النشاطات" action={<Link to="/app/passport" className="text-sm text-muted hover:text-navy">جواز القراءة</Link>}>
          {recent.length === 0 ? (
            <Surface className="px-5 py-10 text-center text-sm text-muted">
              <BookMarked className="mx-auto mb-3 size-5 text-subtle" />
              لا يوجد نشاط بعد. ابدأ بفتح المكتبة واختيار كتاب.
            </Surface>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line bg-white">
              {recent.map((r) => (
                <li key={r.key + r.at} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{r.title}</p>
                    <p className="text-xs text-muted">{r.label} · {fmtRelative(r.at)}</p>
                  </div>
                  {r.status && <Badge tone={SUBMISSION_STATUS[r.status].tone}>{SUBMISSION_STATUS[r.status].label}</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  )
}

/** First-run checklist: shown until the reader's first approved book, then replaced by the single next step. */
function FirstSteps({ steps }: { steps: { title: string; body: string; done: boolean; to: string; cta: string }[] }) {
  const current = steps.findIndex((x) => !x.done)
  const doneCount = steps.filter((x) => x.done).length
  return (
    <Surface className="mb-10 p-6">
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold">خطواتك الأولى</h2>
          <p className="text-sm text-muted">أربع خطوات توصلك إلى أول كتاب معتمد في جوازك.</p>
        </div>
        <span className="num shrink-0 text-sm text-muted">{fmtNum(doneCount)} / {fmtNum(steps.length)}</span>
      </div>
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((st, i) => {
          const isCurrent = i === current
          return (
            <li key={st.title} aria-current={isCurrent ? 'step' : undefined}
              className={cx('flex flex-col rounded-lg p-4 ring-1 ring-inset',
                isCurrent ? 'bg-brand-50 ring-brand/40' : st.done ? 'bg-mist ring-line' : 'bg-white ring-line')}>
              <span className={cx('grid size-8 place-items-center rounded-full text-sm font-bold',
                st.done ? 'bg-brand text-white' : isCurrent ? 'bg-navy text-white' : 'bg-navy-50 text-muted')}>
                {st.done ? <Check className="size-4" aria-label="مكتملة" /> : <span className="num">{i + 1}</span>}
              </span>
              <p className={cx('mt-4 text-base font-bold', st.done && 'text-muted line-through decoration-brand/60')}>{st.title}</p>
              <p className="mt-1 flex-1 text-sm text-muted">{st.body}</p>
              {isCurrent && (
                <ButtonLink to={st.to} size="sm" className="mt-4 self-start">{st.cta} <ArrowLeft className="size-4" aria-hidden /></ButtonLink>
              )}
            </li>
          )
        })}
      </ol>
    </Surface>
  )
}
