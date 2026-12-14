// Supabase Edge Function: create staff accounts (judges, admins).
// The service-role key lives ONLY here, as an Edge Function secret.
//
// Rules
//   admin       → may create judges
//   super_admin → may create judges, admins and super admins
// The role is written to app_metadata.provisioned_role, which only the service
// role can set; the `handle_new_user` trigger reads it to assign the role.

import { createClient } from 'npm:@supabase/supabase-js@2'

const ALLOWED_ORIGIN = Deno.env.get('ALLOWED_ORIGIN') ?? '*'
const cors = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  // Identify the caller with their own JWT (RLS applies).
  const caller = createClient(url, anon, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  })
  const { data: userData } = await caller.auth.getUser()
  if (!userData.user) return json({ error: 'UNAUTHENTICATED' }, 401)

  const { data: roles, error: rolesErr } = await caller.rpc('my_roles')
  if (rolesErr) return json({ error: 'ROLE_CHECK_FAILED' }, 500)
  const isSuper = (roles as string[]).includes('super_admin')
  const isAdmin = isSuper || (roles as string[]).includes('admin')

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'INVALID_BODY' }, 400)
  }

  const email = String(body.email ?? '').trim().toLowerCase()
  const fullName = String(body.full_name ?? '').trim()
  const role = String(body.role ?? '')
  const specialization = String(body.specialization ?? '').trim().slice(0, 120)

  if (!EMAIL.test(email) || email.length > 254) return json({ error: 'INVALID_EMAIL' }, 400)
  if (fullName.length < 2 || fullName.length > 120) return json({ error: 'INVALID_NAME' }, 400)
  if (!['judge', 'admin', 'super_admin'].includes(role)) return json({ error: 'INVALID_ROLE' }, 400)
  if (!isAdmin || (role !== 'judge' && !isSuper)) return json({ error: 'FORBIDDEN' }, 403)

  const admin = createClient(url, service, { auth: { persistSession: false } })

  // app_metadata is set at creation, so the `handle_new_user` trigger assigns the
  // provisioned role (and the judge record) atomically with the account.
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: fullName, specialization },
    app_metadata: { provisioned_role: role },
  })
  if (error || !data.user) return json({ error: 'CREATE_FAILED', detail: error?.message }, 400)

  // The new user chooses their own password through the emailed link.
  await admin.auth.resetPasswordForEmail(email, {
    redirectTo: `${Deno.env.get('SITE_URL') ?? ''}/reset-password`,
  })

  await admin.from('audit_logs').insert({
    actor_id: userData.user.id,
    action: 'account.provisioned',
    entity_type: 'profile',
    entity_id: data.user.id,
    metadata: { role },
  })

  return json({ id: data.user.id })
})
