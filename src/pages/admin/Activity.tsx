import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ScrollText } from 'lucide-react'
import { EmptyState, ErrorState, PageHeader, Pagination, Select, Skeleton, Surface } from '@/components/ui'
import { DataTable } from '@/components/DataTable'
import { supabase, unwrap } from '@/lib/supabase'
import { errorMessage } from '@/lib/errors'
import { fmtDateTime } from '@/lib/format'

export const ACTION_LABEL: Record<string, string> = {
  'auth.registered': 'إنشاء حساب', 'auth.login': 'تسجيل دخول', 'auth.logout': 'تسجيل خروج',
  'account.provisioned': 'إنشاء حساب موظف', 'account.activated': 'تفعيل حساب', 'account.deactivated': 'إيقاف حساب',
  'role.granted': 'منح صلاحية', 'role.revoked': 'سحب صلاحية',
  'book.started': 'بدء قراءة', 'book.downloaded': 'تحميل كتاب',
  'submission.submitted': 'إرسال سجل', 'submission.assigned': 'إسناد سجل لمحكّم',
  'assessment.started': 'بدء تقييم', 'assessment.completed': 'إكمال تقييم', 'assessment.skipped': 'تجاوز التقييم',
  'evaluation.finalized': 'اعتماد تقييم',
  'books.insert': 'إضافة كتاب', 'books.update': 'تعديل كتاب', 'books.delete': 'حذف كتاب',
  'book_files.insert': 'رفع ملف كتاب', 'book_files.update': 'تحديث ملف كتاب', 'book_files.delete': 'حذف ملف كتاب',
  'reading_categories.insert': 'إضافة مجال', 'reading_categories.update': 'تعديل مجال', 'reading_categories.delete': 'حذف مجال',
  'assessment_questions.insert': 'إضافة سؤال', 'assessment_questions.update': 'تعديل سؤال', 'assessment_questions.delete': 'حذف سؤال',
  'system_settings.insert': 'إعداد جديد', 'system_settings.update': 'تعديل إعداد',
  'evaluation_criteria.update': 'تعديل معيار تحكيم', 'judges.update': 'تعديل محكّم',
}

const GROUPS: Record<string, string[] | null> = {
  all: null,
  auth: ['auth.registered', 'auth.login', 'auth.logout'],
  reading: ['book.started', 'book.downloaded', 'submission.submitted', 'assessment.started', 'assessment.completed', 'assessment.skipped'],
  evaluation: ['submission.assigned', 'evaluation.finalized'],
  admin: ['account.provisioned', 'account.activated', 'account.deactivated', 'role.granted', 'role.revoked'],
}
const PAGE = 50

interface Row { id: number; action: string; entity_type: string | null; entity_id: string | null; created_at: string; metadata: Record<string, unknown>; profiles: { full_name: string } | null }

export default function Activity() {
  const [group, setGroup] = useState('all')
  const [page, setPage] = useState(0)
  const q = useQuery({
    queryKey: ['audit', group, page],
    queryFn: async () => {
      let qb = supabase.from('audit_logs').select('id, action, entity_type, entity_id, created_at, metadata, profiles(full_name)', { count: 'exact' })
        .order('created_at', { ascending: false }).range(page * PAGE, page * PAGE + PAGE - 1)
      const g = GROUPS[group]
      if (g) qb = qb.in('action', g)
      else if (group === 'library') qb = qb.in('entity_type', ['books', 'book_files', 'reading_categories', 'assessment_questions'])
      const res = await qb
      return { rows: unwrap(res) as unknown as Row[], count: res.count ?? 0 }
    },
  })

  return (
    <>
      <PageHeader title="سجل النشاط" description="سجل تدقيق غير قابل للتعديل لكل الإجراءات المهمة في المنصة." />
      <div className="mb-4">
        <Select className="sm:w-56" value={group} onChange={(e) => { setGroup(e.target.value); setPage(0) }} aria-label="تصفية">
          <option value="all">كل الأحداث</option>
          <option value="auth">الدخول والتسجيل</option>
          <option value="reading">القراءة والتقييم</option>
          <option value="evaluation">التحكيم</option>
          <option value="library">المكتبة</option>
          <option value="admin">الحسابات والصلاحيات</option>
        </Select>
      </div>
      <Surface>
        {q.isLoading ? <div className="space-y-3 p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-9" />)}</div>
          : q.error ? <div className="p-4"><ErrorState error={errorMessage(q.error)} /></div> : (
            <>
              <DataTable rows={q.data!.rows} rowKey={(r) => String(r.id)}
                empty={<EmptyState icon={<ScrollText className="size-5" />} title="لا توجد أحداث" />}
                columns={[
                  { key: 'a', header: 'الحدث', primary: true, render: (r) => ACTION_LABEL[r.action] ?? r.action },
                  { key: 'u', header: 'المستخدم', render: (r) => r.profiles?.full_name ?? 'النظام' },
                  { key: 'd', header: 'التفاصيل', render: (r) => <span className="text-xs text-muted">{[r.metadata?.title, r.metadata?.reference, r.metadata?.role, r.metadata?.decision].filter(Boolean).join(' · ') || '—'}</span> },
                  { key: 't', header: 'الوقت', render: (r) => <span className="text-sm">{fmtDateTime(r.created_at)}</span> },
                ]} />
              <Pagination page={page} pageSize={PAGE} total={q.data!.count} onPage={setPage} />
            </>
          )}
      </Surface>
    </>
  )
}
