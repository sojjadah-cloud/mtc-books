import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import type { AppRole, Profile } from './types'

interface AuthState {
  loading: boolean
  session: Session | null
  profile: Profile | null
  roles: AppRole[]
  /** The portal this user lands on after login. */
  home: string
  hasRole: (...r: AppRole[]) => boolean
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function homeFor(roles: AppRole[]) {
  if (roles.includes('super_admin') || roles.includes('admin')) return '/admin'
  if (roles.includes('judge')) return '/judge'
  return '/app'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [roles, setRoles] = useState<AppRole[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (s: Session | null) => {
    setSession(s)
    if (!s) {
      setProfile(null)
      setRoles([])
      setLoading(false)
      return
    }
    const [p, r] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle(),
      supabase.from('user_roles').select('role').eq('user_id', s.user.id),
    ])
    const prof = (p.data as Profile | null) ?? null
    if (prof && !prof.is_active) {
      // Deactivated accounts are also blocked by RLS; end the session cleanly.
      await supabase.auth.signOut()
      setProfile(null)
      setRoles([])
      setSession(null)
      sessionStorage.setItem('btb:deactivated', '1')
    } else {
      setProfile(prof)
      setRoles(((r.data ?? []) as { role: AppRole }[]).map((x) => x.role))
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') qc.clear()
      if (event === 'TOKEN_REFRESHED') {
        setSession(s)
        return
      }
      // Defer to avoid running queries inside the auth callback.
      setTimeout(() => load(s), 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [load, qc])

  const value = useMemo<AuthState>(
    () => ({
      loading,
      session,
      profile,
      roles,
      home: homeFor(roles),
      hasRole: (...r) => r.some((x) => roles.includes(x)),
      refreshProfile: () => load(session),
      signOut: async () => {
        await supabase.rpc('log_session_event', { _event: 'logout' })
        await supabase.auth.signOut()
      },
    }),
    [loading, session, profile, roles, load],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
