import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, Users } from 'lucide-react'
import { Badge, EmptyState, ErrorState, Input, PageHeader, Pagination, Progress, Select, Skeleton, Surface } from '@/components/ui'
import { DataTable } from '@/components/DataTable'
import { rpc, supabase } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { fmtDate, fmtNum, fmtRelative, pct } from '@/lib/format'

export interface ReaderRow {
  id: string; full_name: string; institutional_number: string | null; department: string | null; email: string
  created_at: string; last_activity_at: string | null; is_active: boolean
  approved: number; pending: number; submitted: number; downloads: number; total_count: number
}
const PAGE = 25

export default function Readers() {
  const nav = useNavigate()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [active, setActive] = useState<'all' | 'true' | 'false'>('all')
  const [page, setPage] = useState(0)
  useEffect(() => { const t = setTimeout(() => { setDebounced(search); setPage(0) }, 300); return () => clearTimeout(t) }, [search])

  const books = useQuery({
    queryKey: ['active-book-count'],
    queryFn: async () => (await supabase.from('books').select('id', { count: 'exact', head: true }).eq('status', 'active')).count ?? 0,
  })
  const q = useQuery({
    queryKey: ['admin-readers', debounced, active, page],
    queryFn: () => rpc<ReaderRow[]>('admin_readers', {
      _search: debounced || null, _active: active === 'all' ? null : active === 'true', _limit: PAGE, _offset: page * PAGE,
    }),
  })
  const total = q.data?.[0]?.total_count ?? 0

  return (
    <>
      <PageHeader title="القرّاء" description="حسابات القرّاء ومستوى مشاركتهم." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
          <Input className="ps-9" placeholder="بحث بالاسم أو الرقم المؤسسي أو القسم" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="بحث" />
        </div>
        <Select className="sm:w-44" value={active} onChange={(e) => { setActive(e.target.value as typeof active); setPage(0) }} aria-label="حالة الحساب">
          <option value="all">كل الحسابات</option>
          <option value="true">نشطة</option>
          <option value="false">موقوفة</option>
        </Select>
        <p className="num self-center text-sm text-muted sm:ms-auto">{fmtNum(Number(total))} قارئ</p>
      </div>
      <Surface>
        {q.isLoading ? <div className="space-y-3 p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10" />)}</div>
          : q.error ? <div className="p-4"><ErrorState error={errorMessage(q.error)} onRetry={() => q.refetch()} /></div>
          : (
            <>
              <DataTable rows={q.data ?? []} rowKey={(r) => r.id} onRowClick={(r) => nav(`/admin/readers/${r.id}`)}
                empty={<EmptyState icon={<Users className="size-5" />} title="لا يوجد قرّاء مطابقون" />}
                columns={[
                  { key: 'name', header: 'القارئ', primary: true, render: (r) => r.full_name },
                  { key: 'num', header: 'الرقم المؤسسي', render: (r) => <span className="latin">{r.institutional_number ?? '—'}</span> },
                  { key: 'dept', header: 'القسم', render: (r) => r.department ?? '—', mobileHidden: true },
                  { key: 'reg', header: 'التسجيل', render: (r) => fmtDate(r.created_at), mobileHidden: true },
                  { key: 'last', header: 'آخر نشاط', render: (r) => fmtRelative(r.last_activity_at) },
                  { key: 'done', header: 'معتمدة', render: (r) => <span className="num">{fmtNum(Number(r.approved))}</span> },
                  { key: 'pend', header: 'قيد المعالجة', render: (r) => <span className="num">{fmtNum(Number(r.pending))}</span> },
                  { key: 'prog', header: 'التقدّم', render: (r) => (
                    <div className="flex w-28 items-center gap-2"><Progress value={pct(Number(r.approved), books.data ?? 0)} /><span className="num text-xs text-muted">{pct(Number(r.approved), books.data ?? 0)}%</span></div>
                  ) },
                  { key: 'st', header: 'الحساب', render: (r) => <Badge tone={r.is_active ? 'success' : 'neutral'}>{r.is_active ? 'نشط' : 'موقوف'}</Badge> },
                ]} />
              <Pagination page={page} pageSize={PAGE} total={Number(total)} onPage={setPage} />
            </>
          )}
      </Surface>
    </>
  )
}
