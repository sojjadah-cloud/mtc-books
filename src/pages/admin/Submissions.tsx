import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Inbox, Search } from 'lucide-react'
import {
  Badge, Button, Dialog, EmptyState, ErrorState, Field, Input, Notice, PageHeader, Pagination, Select, Skeleton, Surface,
} from '@/components/ui'
import { DataTable } from '@/components/DataTable'
import { useToast } from '@/components/ui/toast'
import { rpc, supabase, unwrap } from '@/lib/supabase'
import { SUBMISSION_STATUS } from '@/lib/status'
import { errorMessage } from '@/lib/errors'
import { fmtDate, fmtNum } from '@/lib/format'
import type { SubmissionStatus } from '@/lib/types'
import type { JudgeLoad } from './Judges'

interface Row {
  id: string; reference: string | null; status: SubmissionStatus; submitted_at: string | null; revision_count: number
  profiles: { full_name: string; institutional_number: string | null } | null
  books: { title: string } | null
  judge_assignments: { status: string; due_at: string | null; judges: { display_code: string } | null }[]
}

const PAGE = 20
const FILTERS: (SubmissionStatus | 'all')[] = ['all', 'awaiting_assignment', 'under_evaluation', 'submitted', 'revision_required', 'approved', 'rejected']

export default function AdminSubmissions() {
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? 'all') as SubmissionStatus | 'all'
  const [search, setSearch] = useState(() => params.get('ref') ?? '')
  const [page, setPage] = useState(0)
  const [assigning, setAssigning] = useState<Row[] | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const q = useQuery({
    queryKey: ['admin-submissions', status, search, page],
    queryFn: async () => {
      let qb = supabase.from('reading_submissions')
        .select('id, reference, status, submitted_at, revision_count, profiles(full_name, institutional_number), books(title), judge_assignments(status, due_at, judges(display_code))', { count: 'exact' })
        .neq('status', 'draft')
        .order('submitted_at', { ascending: true, nullsFirst: false })
        .range(page * PAGE, page * PAGE + PAGE - 1)
      if (status !== 'all') qb = qb.eq('status', status)
      if (search.trim()) qb = qb.ilike('reference', `%${search.trim()}%`)
      const res = await qb
      return { rows: unwrap(res) as unknown as Row[], count: res.count ?? 0 }
    },
  })

  return (
    <>
      <PageHeader title="السجلات والتحكيم" description="تابع السجلات المرسلة وأسندها إلى المحكّمين." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="flex gap-1 overflow-x-auto rounded-md bg-white p-1 ring-1 ring-line">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => { setParams(f === 'all' ? {} : { status: f }); setPage(0) }}
              className={`shrink-0 rounded px-3 py-2 text-sm transition-colors ${status === f ? 'bg-navy text-white' : 'text-muted hover:text-ink'}`}>
              {f === 'all' ? 'الكل' : SUBMISSION_STATUS[f].label}
            </button>
          ))}
        </div>
        <div className="relative sm:ms-auto sm:w-64">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input placeholder="بحث بالمرجع" className="ps-9" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} aria-label="بحث بالمرجع" />
        </div>
      </div>

      {selected.size > 0 && (
        <div className="sticky top-14 z-20 mb-4 flex animate-slide-up items-center justify-between gap-3 rounded-lg bg-navy px-4 py-3 text-sm text-white shadow-pop lg:top-4">
          <span>تم تحديد <span className="num font-bold">{fmtNum(selected.size)}</span> سجل</span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" className="text-white hover:bg-white/10" onClick={() => setSelected(new Set())}>إلغاء التحديد</Button>
            <Button size="sm" variant="brand" onClick={() => setAssigning((q.data?.rows ?? []).filter((r) => selected.has(r.id)))}>إسناد المحدد</Button>
          </div>
        </div>
      )}

      <Surface>
        {q.isLoading ? <div className="space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>
          : q.error ? <div className="p-4"><ErrorState error={errorMessage(q.error)} onRetry={() => q.refetch()} /></div>
          : (
            <>
              <DataTable rows={q.data!.rows} rowKey={(r) => r.id}
                empty={<EmptyState icon={<Inbox className="size-5" />} title="لا توجد سجلات" body="لا توجد سجلات مطابقة لهذا التصنيف." />}
                columns={[
                  { key: 'sel', header: '', className: 'w-10', render: (r) => ['awaiting_assignment', 'under_evaluation'].includes(r.status) ? (
                    <input type="checkbox" className="size-4 accent-navy" checked={selected.has(r.id)} onClick={(e) => e.stopPropagation()}
                      onChange={() => toggle(r.id)} aria-label={`تحديد السجل ${r.reference ?? ''}`} />
                  ) : null },
                  { key: 'ref', header: 'المرجع', primary: true, render: (r) => <span className="latin">{r.reference}</span> },
                  { key: 'reader', header: 'القارئ', render: (r) => r.profiles?.full_name ?? '—' },
                  { key: 'book', header: 'الكتاب', render: (r) => <span className="line-clamp-1">{r.books?.title}</span> },
                  { key: 'status', header: 'الحالة', render: (r) => <Badge tone={SUBMISSION_STATUS[r.status].tone}>{SUBMISSION_STATUS[r.status].label}</Badge> },
                  { key: 'date', header: 'الإرسال', render: (r) => fmtDate(r.submitted_at) },
                  { key: 'judge', header: 'المحكّم', render: (r) => {
                    const a = r.judge_assignments.find((x) => x.status === 'assigned') ?? r.judge_assignments.find((x) => x.status === 'completed')
                    return a ? <span className="latin text-sm">{a.judges?.display_code}</span> : <span className="text-subtle">—</span>
                  } },
                  { key: 'act', header: '', className: 'text-end', render: (r) =>
                    ['awaiting_assignment', 'under_evaluation'].includes(r.status) ? (
                      <Button size="sm" variant={r.status === 'awaiting_assignment' ? 'primary' : 'secondary'} onClick={(e) => { e.stopPropagation(); setAssigning([r]) }}>
                        {r.status === 'awaiting_assignment' ? 'إسناد' : 'إعادة إسناد'}
                      </Button>
                    ) : null },
                ]} />
              <Pagination page={page} pageSize={PAGE} total={q.data!.count} onPage={setPage} />
            </>
          )}
      </Surface>

      {assigning && <AssignDialog rows={assigning} onClose={(done) => { setAssigning(null); if (done) setSelected(new Set()) }} />}
    </>
  )
}

function AssignDialog({ rows, onClose }: { rows: Row[]; onClose: (done?: boolean) => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const judges = useQuery({ queryKey: ['judge-workload'], queryFn: () => rpc<JudgeLoad[]>('admin_judge_workload') })
  const [judge, setJudge] = useState('')
  const [due, setDue] = useState('')
  const [saving, setSaving] = useState(false)
  const active = (judges.data ?? []).filter((j) => j.is_active).sort((a, b) => Number(a.open_count) - Number(b.open_count))

  async function save() {
    setSaving(true)
    try {
      let ok = 0
      for (const row of rows) {
        await rpc('assign_submission', { _submission: row.id, _judge: judge, _due: due ? new Date(due + 'T23:59:00').toISOString() : null })
        ok++
      }
      toast.success(ok > 1 ? `تم إسناد ${fmtNum(ok)} سجلات.` : 'تم إسناد السجل.')
      qc.invalidateQueries({ queryKey: ['admin-submissions'] })
      qc.invalidateQueries({ queryKey: ['judge-workload'] })
      qc.invalidateQueries({ queryKey: ['admin-overview'] })
      onClose(true)
    } catch (e) {
      toast.error(errorMessage(e))
      qc.invalidateQueries({ queryKey: ['admin-submissions'] })
    } finally {
      setSaving(false)
    }
  }
  const chosen = active.find((j) => j.user_id === judge)
  const over = chosen ? Number(chosen.open_count) + rows.length > chosen.max_load : false

  return (
    <Dialog open onClose={() => onClose()} title={rows.length > 1 ? `إسناد ${fmtNum(rows.length)} سجلات` : `إسناد السجل ${rows[0].reference ?? ''}`}
      footer={<><Button variant="secondary" onClick={() => onClose()}>إلغاء</Button><Button onClick={save} loading={saving} disabled={!judge}>إسناد</Button></>}>
      <div className="space-y-4">
        <p className="text-sm text-muted">سيُعرض السجل على المحكّم دون أي بيانات تكشف هوية القارئ.</p>
        {judges.isLoading ? <Skeleton className="h-10" /> : active.length === 0 ? (
          <Notice tone="warning">لا يوجد محكّمون نشطون. أضف محكّماً من صفحة المحكّمين.</Notice>
        ) : (
          <Field label="المحكّم" htmlFor="judge" hint="مرتّبون حسب عدد السجلات المفتوحة لديهم.">
            <Select id="judge" value={judge} onChange={(e) => setJudge(e.target.value)}>
              <option value="">— اختر —</option>
              {active.map((j) => (
                <option key={j.user_id} value={j.user_id} disabled={Number(j.open_count) >= j.max_load}>
                  {j.full_name} ({j.display_code}) — {fmtNum(Number(j.open_count))}/{fmtNum(j.max_load)} مفتوحة
                </option>
              ))}
            </Select>
          </Field>
        )}
        {over && <Notice tone="warning">سيتجاوز المحكّم الحد الأقصى لعدد السجلات المفتوحة ({fmtNum(chosen!.max_load)}).</Notice>}
        <Field label="موعد التقييم" htmlFor="due" hint="اتركه فارغاً لاستخدام المدة الافتراضية من الإعدادات.">
          <Input id="due" type="date" dir="ltr" value={due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDue(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  )
}
