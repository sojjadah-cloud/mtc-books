import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, UserPlus } from 'lucide-react'
import { Badge, Button, ConfirmDialog, ErrorState, Input, PageHeader, Skeleton, Surface } from '@/components/ui'
import { DataTable } from '@/components/DataTable'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { rpc } from '@/lib/supabase'
import { ROLE_LABEL } from '@/lib/status'
import { errorMessage } from '@/lib/errors'
import { fmtDate } from '@/lib/format'
import type { AppRole } from '@/lib/types'
import { CreateStaffDialog } from './Judges'

interface UserRow { id: string; full_name: string; email: string; is_active: boolean; roles: AppRole[]; created_at: string }
const ROLES: AppRole[] = ['reader', 'judge', 'admin', 'super_admin']

export default function Access() {
  const auth = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [pending, setPending] = useState<{ user: UserRow; role: AppRole; grant: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [creating, setCreating] = useState<'admin' | 'super_admin' | null>(null)
  useEffect(() => { const t = setTimeout(() => setDebounced(search), 300); return () => clearTimeout(t) }, [search])

  const q = useQuery({
    queryKey: ['access-users', debounced],
    enabled: auth.hasRole('super_admin'),
    queryFn: () => rpc<UserRow[]>('super_admin_users', { _search: debounced || null }),
  })

  if (!auth.hasRole('super_admin')) return <Navigate to="/admin" replace />

  async function apply() {
    if (!pending) return
    setBusy(true)
    try {
      await rpc('super_admin_set_role', { _user: pending.user.id, _role: pending.role, _grant: pending.grant })
      toast.success(pending.grant ? 'مُنحت الصلاحية.' : 'سُحبت الصلاحية.')
      qc.invalidateQueries({ queryKey: ['access-users'] })
    } catch (e) { toast.error(errorMessage(e)) } finally { setBusy(false); setPending(null) }
  }

  return (
    <>
      <PageHeader title="الصلاحيات" description="إدارة أدوار المستخدمين. لا يمكن لأي مستخدم تعديل صلاحياته بنفسه."
        actions={<>
          <Button variant="secondary" icon={<UserPlus className="size-4" />} onClick={() => setCreating('admin')}>إضافة مشرف</Button>
          <Button variant="ghost" onClick={() => setCreating('super_admin')}>إضافة مدير نظام</Button>
        </>} />
      <div className="relative mb-4 sm:max-w-sm">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
        <Input className="ps-9" placeholder="بحث بالاسم أو البريد" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="بحث" />
      </div>
      <Surface>
        {q.isLoading ? <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />)}</div>
          : q.error ? <div className="p-4"><ErrorState error={errorMessage(q.error)} /></div> : (
            <DataTable rows={q.data ?? []} rowKey={(u) => u.id}
              columns={[
                { key: 'n', header: 'المستخدم', primary: true, render: (u) => <>{u.full_name} {!u.is_active && <Badge>موقوف</Badge>}</> },
                { key: 'e', header: 'البريد', render: (u) => <span className="latin text-sm">{u.email}</span> },
                { key: 'r', header: 'الأدوار', render: (u) => (
                  <div className="flex flex-wrap gap-2">
                    {ROLES.map((r) => {
                      const has = u.roles.includes(r)
                      const self = u.id === auth.session?.user.id
                      return (
                        <button key={r} disabled={self} onClick={() => setPending({ user: u, role: r, grant: !has })}
                          title={self ? 'لا يمكنك تعديل صلاحياتك' : has ? 'سحب الصلاحية' : 'منح الصلاحية'}
                          className={`rounded-sm px-2 py-0.5 text-xs ring-1 ring-inset transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${has ? 'bg-navy text-white ring-navy' : 'text-muted ring-line hover:ring-navy/30'}`}>
                          {ROLE_LABEL[r]}
                        </button>
                      )
                    })}
                  </div>
                ) },
                { key: 'd', header: 'التسجيل', render: (u) => fmtDate(u.created_at), mobileHidden: true },
              ]} />
          )}
      </Surface>
      <ConfirmDialog open={!!pending} onClose={() => setPending(null)} onConfirm={apply} loading={busy} danger={pending ? !pending.grant : false}
        title={pending?.grant ? 'منح صلاحية' : 'سحب صلاحية'} confirmLabel={pending?.grant ? 'منح' : 'سحب'}
        body={pending && <>{pending.grant ? 'منح' : 'سحب'} دور «{ROLE_LABEL[pending.role]}» {pending.grant ? 'إلى' : 'من'} {pending.user.full_name}. يُسجَّل هذا الإجراء في سجل النشاط.</>} />
      {creating && <CreateStaffDialog role={creating} onClose={() => setCreating(null)} onCreated={() => qc.invalidateQueries({ queryKey: ['access-users'] })} />}
    </>
  )
}
