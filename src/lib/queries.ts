import { useQuery } from '@tanstack/react-query'
import { supabase, unwrap } from './supabase'
import { useAuth } from './auth'
import type { Book, Category, Submission, SubmissionStatus } from './types'

export const coverUrl = (path: string | null) =>
  path ? supabase.storage.from('covers').getPublicUrl(path).data.publicUrl : null

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () =>
      unwrap(await supabase.from('reading_categories').select('*').order('sort_order')) as Category[],
  })
}

/** Books visible to the current user (RLS: active only for readers). */
export function useBooks(categoryId?: string) {
  return useQuery({
    queryKey: ['books', categoryId ?? 'all'],
    queryFn: async () => {
      let q = supabase.from('books').select('*').order('created_at')
      if (categoryId) q = q.eq('category_id', categoryId)
      return unwrap(await q) as Book[]
    },
  })
}

export interface MySubmission extends Pick<Submission, 'id' | 'reference' | 'book_id' | 'status' | 'submitted_at' | 'updated_at' | 'decided_at' | 'revision_count' | 'created_at'> {
  books: { title: string; author: string; category_id: string } | null
}

export function useMySubmissions() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['my-submissions', session?.user.id],
    enabled: !!session,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('reading_submissions')
          .select('id, reference, book_id, status, submitted_at, updated_at, decided_at, revision_count, created_at, books(title, author, category_id)')
          .eq('reader_id', session!.user.id)
          .order('updated_at', { ascending: false }),
      ) as unknown as MySubmission[],
  })
}

export interface ActivityRow { id: string; book_id: string; activity_type: 'viewed' | 'started' | 'finished' | 'downloaded'; created_at: string; books: { title: string } | null }

export function useMyActivity(limit = 50) {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['my-activity', session?.user.id, limit],
    enabled: !!session,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('reader_book_activity')
          .select('id, book_id, activity_type, created_at, books(title)')
          .eq('reader_id', session!.user.id)
          .order('created_at', { ascending: false })
          .limit(limit),
      ) as unknown as ActivityRow[],
  })
}

export function usePassport() {
  const { session } = useAuth()
  return useQuery({
    queryKey: ['passport', session?.user.id],
    enabled: !!session,
    queryFn: async () =>
      unwrap(await supabase.from('reading_passports').select('*').eq('reader_id', session!.user.id).maybeSingle()) as
        { id: string; passport_no: string; created_at: string } | null,
  })
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const rows = unwrap(await supabase.from('system_settings').select('key, value')) as { key: string; value: unknown }[]
      return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, unknown>
    },
  })
}

export const PENDING: SubmissionStatus[] = ['submitted', 'awaiting_assignment', 'under_evaluation']
