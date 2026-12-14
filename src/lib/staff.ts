import { supabase } from './supabase'
import { AppError } from './supabase'

/** Creates a judge/admin account through the `admin-create-user` Edge Function (service role stays server-side). */
export async function createStaffAccount(input: { email: string; full_name: string; role: 'judge' | 'admin' | 'super_admin'; specialization?: string }) {
  const { data, error } = await supabase.functions.invoke('admin-create-user', { body: input })
  if (error) {
    let code = 'CREATE_FAILED'
    try { code = (await (error as { context?: Response }).context?.json())?.error ?? code } catch { /* keep default */ }
    throw new AppError(code)
  }
  return data as { id: string }
}

export const STAFF_ERRORS: Record<string, string> = {
  FORBIDDEN: 'لا تملك صلاحية إنشاء هذا النوع من الحسابات.',
  INVALID_EMAIL: 'البريد الإلكتروني غير صالح.',
  INVALID_NAME: 'الاسم غير صالح.',
  CREATE_FAILED: 'تعذّر إنشاء الحساب. قد يكون البريد مسجلاً مسبقاً، أو أن دالة الخادم غير منشورة.',
}
