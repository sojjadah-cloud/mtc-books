import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { demoClient } from './demo/client'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** True only when real project credentials are present. Nothing is simulated when false. */
export const isConfigured = Boolean(url && anonKey && !url.includes('YOUR-PROJECT'))

/** Demo mode: no project configured → an in-memory sample backend, clearly labelled in the UI. */
export const isDemo = !isConfigured

export const supabase: SupabaseClient = isConfigured
  ? createClient(url!, anonKey!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : (demoClient as unknown as SupabaseClient)

/** Throws a normalized error when a Supabase call fails, so callers never treat a failure as success. */
export function unwrap<T>(res: { data: T; error: { message: string; code?: string } | null }): T {
  if (res.error) throw new AppError(res.error.message, res.error.code)
  return res.data
}

export class AppError extends Error {
  code?: string
  constructor(message: string, code?: string) {
    super(message)
    this.code = code
  }
}

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const res = await supabase.rpc(fn, args)
  return unwrap(res as { data: T; error: { message: string; code?: string } | null })
}
