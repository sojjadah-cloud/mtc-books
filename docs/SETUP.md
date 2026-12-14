# Setup and deployment

## 1. Create the Supabase project

1. Create a project at supabase.com (choose a region close to Oman, for example Middle East or Europe).
2. **Project Settings → API**: copy the *Project URL* and the *anon public* key.

## 2. Apply the database

Option A: Supabase CLI (recommended)

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push            # applies supabase/migrations in order
```

Option B: SQL editor. Run the three files in `supabase/migrations/` **in order**.

Migrations create:
- `01_schema`: 18 tables, enums, indexes, constraints.
- `02_security_and_rpc`: helpers, the new-user trigger, audit triggers, all RLS policies, server functions, storage buckets (`books` private, `covers` public) and storage policies.
- `03_seed_configuration`: the six reading categories, the five scoring criteria (25/25/20/20/10) and default settings. **No books or demo users are created.**

## 3. Deploy the Edge Function (staff accounts)

```bash
npx supabase functions deploy admin-create-user
npx supabase secrets set SITE_URL=https://your-domain ALLOWED_ORIGIN=https://your-domain
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided to functions automatically. **The service role key must never appear in `.env` or the frontend.**

## 4. Configure Auth

**Authentication → URL Configuration**
- Site URL: `https://your-domain`
- Redirect URLs: `https://your-domain/login`, `https://your-domain/reset-password`, and `http://localhost:5180/*` for development.

**Authentication → Providers → Email**: keep *Confirm email* on for production. Set the minimum password length to 10.

**Authentication → Rate limits**: keep the defaults or tighten them.

For production email delivery, configure custom SMTP.

## 5. Create the first super administrator

1. Register normally through `/register` (this creates a reader).
2. In the SQL editor:

```sql
insert into user_roles (user_id, role)
select id, 'super_admin' from profiles where email = 'you@example.com';
```

3. Sign out and back in. You now have `/admin` and `/admin/access`. Create further admins and judges from the UI (this uses the Edge Function).

## 6. Frontend environment

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

## 7. Deploy the frontend (Vercel or similar)

- Build command `npm run build`, output `dist`.
- Add the two `VITE_` variables.
- SPA fallback: all routes → `index.html` (already configured in `vercel.json`).

## 8. First content

Admin → **المكتبة والأسئلة**: for each book, add it, fill its metadata, upload the PDF (and optional cover), add 3–5+ questions, then **نشر**.
Admin → **الإعدادات**: confirm assessment duration, questions per assessment, attempts, and score visibility.

## 9. Verify security

Create two readers, one judge and one admin, put their UUIDs into `supabase/tests/security_checks.sql`, and run it in the SQL editor. Every block must print `OK`.

## Backups

- Enable Point-in-Time Recovery (Pro plan) or schedule daily `pg_dump` exports.
- Storage (book PDFs) is not included in database backups: keep the original approved files archived separately.
- Test restoring to a separate project each term.

## Optional hardening

- Abandoned assessments are closed automatically the next time anyone reads or starts them. To close them on a schedule as well, enable `pg_cron` and schedule a job that calls `finalize_assessment(id, true)` for `in_progress` rows past `deadline_at`.
- Set `ALLOWED_ORIGIN` to your exact domain.
