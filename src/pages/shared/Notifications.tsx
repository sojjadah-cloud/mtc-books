import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { Button, EmptyState, ErrorState, PageHeader, PageSkeleton, Surface, cx } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { supabase, unwrap } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { fmtRelative } from '@/lib/format'
import type { Notification } from '@/lib/types'

export default function Notifications() {
  const { session } = useAuth()
  const qc = useQueryClient()
  const toast = useToast()
  const list = useQuery({
    queryKey: ['notifications', 'list', session?.user.id],
    queryFn: async () => unwrap(await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100)) as Notification[],
  })
  const markAll = useMutation({
    mutationFn: async () => unwrap(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).select('id')),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (e) => toast.error(errorMessage(e)),
  })
  const markOne = (id: string) => {
    supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
      .then(() => qc.invalidateQueries({ queryKey: ['notifications'] }))
  }

  if (list.isLoading) return <PageSkeleton kind="list" />
  if (list.error) return <ErrorState error={errorMessage(list.error)} onRetry={() => list.refetch()} />
  const items = list.data ?? []
  const unread = items.filter((n) => !n.read_at).length

  return (
    <>
      <PageHeader title="الإشعارات"
        actions={unread > 0 ? <Button variant="secondary" size="sm" onClick={() => markAll.mutate()} loading={markAll.isPending}>تعليم الكل كمقروء</Button> : undefined} />
      {items.length === 0 ? (
        <Surface><EmptyState icon={<Bell className="size-5" />} title="لا توجد إشعارات" body="ستظهر هنا تحديثات سجلاتك ونتائج التقييم." /></Surface>
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {items.map((n) => {
            const body = (
              <div className="flex gap-3 px-4 py-4">
                <span className={cx('mt-2 size-2 shrink-0 rounded-full', n.read_at ? 'bg-transparent' : 'bg-brand')} aria-label={n.read_at ? undefined : 'غير مقروء'} />
                <div className="min-w-0 flex-1">
                  <p className={cx('text-sm', !n.read_at && 'font-semibold')}>{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-muted">{n.body}</p>}
                  <p className="mt-1 text-xs text-subtle">{fmtRelative(n.created_at)}</p>
                </div>
              </div>
            )
            return (
              <li key={n.id}>
                {n.link?.startsWith('/') ? (
                  <Link to={n.link} onClick={() => !n.read_at && markOne(n.id)} className="block hover:bg-paper">{body}</Link>
                ) : body}
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
