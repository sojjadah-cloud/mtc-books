import { Link } from 'react-router-dom'
import { SealArt } from '@/components/Art'
import { useQuery } from '@tanstack/react-query'
import { Inbox, ShieldCheck } from 'lucide-react'
import { Badge, EmptyState, ErrorState, PageHeader, PageSkeleton, Stat, Surface, cx } from '@/components/ui'
import { rpc } from '@/lib/supabase'
import { DECISION } from '@/lib/status'
import { errorMessage } from '@/lib/errors'
import { fmtDate, fmtNum } from '@/lib/format'
import type { Decision } from '@/lib/types'

export interface AssignmentRow {
  assignment_id: string; reference: string; book_title: string; category_name: string
  status: 'assigned' | 'completed'; assigned_at: string; due_at: string | null; revision_count: number
  decision: Decision | null; total_score: number | null; max_total: number | null; finalized_at: string | null
}

export default function Assignments({ mode }: { mode: 'open' | 'history' }) {
  const q = useQuery({ queryKey: ['judge-assignments'], queryFn: () => rpc<AssignmentRow[]>('judge_list_assignments') })

  if (q.isLoading) return <PageSkeleton kind="list" />
  if (q.error) return <ErrorState error={errorMessage(q.error)} onRetry={() => q.refetch()} />

  const all = q.data ?? []
  const open = all.filter((a) => a.status === 'assigned')
  const done = all.filter((a) => a.status === 'completed')
  const overdue = open.filter((a) => a.due_at && new Date(a.due_at) < new Date())
  const list = mode === 'open' ? open : done

  return (
    <>
      <PageHeader art={<SealArt className="size-24" />} title={mode === 'open' ? 'السجلات المسندة إليك' : 'التقييمات السابقة'}
        description="تُعرض السجلات بمرجعها فقط؛ هوية القارئ محجوبة بالكامل." />

      {mode === 'open' && (
        <Surface className="mb-10 p-6">
          <dl className="grid grid-cols-3 gap-6">
            <Stat label="بانتظار التقييم" value={fmtNum(open.length)} />
            <Stat label="متأخرة عن الموعد" value={<span className={overdue.length ? 'text-danger' : ''}>{fmtNum(overdue.length)}</span>} />
            <Stat label="مكتملة" value={fmtNum(done.length)} />
          </dl>
        </Surface>
      )}

      {list.length === 0 ? (
        <Surface>
          <EmptyState icon={mode === 'open' ? <Inbox className="size-5" /> : <ShieldCheck className="size-5" />}
            title={mode === 'open' ? 'لا توجد سجلات بانتظارك' : 'لم تُكمل أي تقييم بعد'}
            body={mode === 'open' ? 'ستصلك إشعارات عند إسناد سجلات جديدة إليك.' : undefined} />
        </Surface>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {list.map((a) => {
            const late = a.status === 'assigned' && a.due_at && new Date(a.due_at) < new Date()
            return (
              <li key={a.assignment_id}>
                <Link to={`/judge/review/${a.assignment_id}`} className="flex flex-col gap-2 px-4 py-4 hover:bg-paper sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="latin text-xs text-muted">{a.reference}</p>
                    <p className="truncate text-base font-medium">{a.book_title}</p>
                    <p className="text-xs text-muted">{a.category_name}{a.revision_count > 0 && ` · نسخة معدّلة (${a.revision_count})`}</p>
                  </div>
                  {a.status === 'assigned' ? (
                    <span className={cx('text-sm', late ? 'font-medium text-danger' : 'text-muted')}>
                      {a.due_at ? `${late ? 'متأخر — ' : ''}الموعد ${fmtDate(a.due_at)}` : `أُسند ${fmtDate(a.assigned_at)}`}
                    </span>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="num text-sm">{fmtNum(Number(a.total_score))} / {fmtNum(Number(a.max_total))}</span>
                      {a.decision && <Badge tone={DECISION[a.decision].tone}>{DECISION[a.decision].label}</Badge>}
                    </div>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
