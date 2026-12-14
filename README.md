# ما بعد الكتاب · MTC Beyond the Book

An institutional reading, knowledge-documentation, timed-assessment and anonymous-evaluation platform for the Military Technological College (MTC), Sultanate of Oman.

| Layer | Choice |
|---|---|
| Frontend | React 19 · TypeScript · Vite · Tailwind CSS v4 · React Router · TanStack Query · React Hook Form + Zod · Lucide |
| Backend | Supabase: PostgreSQL, Auth, Storage, one Edge Function |
| Security | Row Level Security on every table · status changes only through `SECURITY DEFINER` SQL functions · server-enforced assessment timer · anonymous judging enforced in SQL |

## Quick start

```bash
npm install
cp .env.example .env      # add your Supabase URL + anon key
npm run dev               # http://localhost:5180
```

Without `.env` the sign-in pages render, and every backend action shows a "not connected" notice. Nothing is simulated.

Full setup: **[docs/SETUP.md](docs/SETUP.md)** · Security model: **[docs/SECURITY.md](docs/SECURITY.md)** · Content the college must supply: **[docs/CONTENT-PLACEHOLDERS.md](docs/CONTENT-PLACEHOLDERS.md)**

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Type-check and production build (`dist/`) |
| `npm test` | Unit tests (Vitest) |

## Structure

```
src/
  components/      UI primitives (ui/), DataTable, Logo, BookCover
  layouts/         PublicLayout, AppShell (role-based sidebar)
  lib/             supabase client, auth, queries, validation, status maps, formatting
  pages/
    public/        short intro (`/`), legal, 404
    auth/          login, register, forgot/reset password
    reader/        dashboard, library, category, book, passport, editor, record, assessment, profile
    judge/         assignments, anonymous review
    admin/         overview, submissions, readers, library, book, judges, reports, settings, activity, access
supabase/
  migrations/      01 schema · 02 RLS + server functions + storage · 03 initial configuration
  functions/       admin-create-user (service role, server-side only)
  tests/           security_checks.sql
```

## Portals

| Role | Path | Highlights |
|---|---|---|
| Reader | `/app` | library (6 categories × 6 slots), downloads, digital passport, autosaved drafts, timed assessment, results |
| Judge | `/judge` | assigned records by reference only, criteria scoring, decision, immutable evaluations |
| Admin | `/admin` | analytics, assignment queue, readers, library + PDF upload + question bank, judges, CSV reports, settings, audit log |
| Super admin | `/admin/access` | role management, staff accounts |
