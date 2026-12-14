-- =====================================================================
-- MTC BEYOND THE BOOK — 01 · Schema
-- All timestamps are timestamptz (stored UTC). All ids are UUID unless noted.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Enums ----------
create type public.app_role as enum ('reader', 'judge', 'admin', 'super_admin');
create type public.book_status as enum ('active', 'inactive', 'archived');
create type public.submission_status as enum (
  'draft',               -- reader is still writing
  'submitted',           -- submitted, assessment not yet completed
  'awaiting_assignment', -- assessment done, in evaluation queue
  'under_evaluation',    -- assigned to a judge
  'approved',
  'rejected',
  'revision_required'
);
create type public.activity_type as enum ('viewed', 'started', 'downloaded');
create type public.question_type as enum ('mcq', 'true_false', 'short_answer');
create type public.assessment_status as enum ('in_progress', 'completed', 'expired');
create type public.assignment_status as enum ('assigned', 'completed', 'reassigned');
create type public.evaluation_decision as enum ('approved', 'rejected', 'revision_required');

-- ---------- Shared trigger: updated_at ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------- Identity (the ONLY tables holding personal data) ----------
create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  full_name            text not null check (char_length(full_name) between 2 and 120),
  institutional_number text unique check (institutional_number ~ '^[A-Za-z0-9\-]{2,30}$'),
  department           text check (char_length(department) <= 120),
  email                text not null,
  phone                text check (phone ~ '^[0-9+\- ]{6,20}$'),
  locale               text not null default 'ar' check (locale in ('ar', 'en')),
  is_active            boolean not null default true,
  last_activity_at     timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index profiles_last_activity_idx on public.profiles (last_activity_at desc);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

create table public.user_roles (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       public.app_role not null,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
create index user_roles_role_idx on public.user_roles (role);

-- Judges: an anonymous display code is what other staff see in evaluation contexts.
create table public.judges (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  display_code   text not null unique,
  specialization text,
  max_load       int not null default 10 check (max_load between 1 and 200),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- ---------- Library ----------
create table public.reading_categories (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9\-]{2,60}$'),
  name_ar        text not null,
  name_en        text not null,
  description_ar text,
  description_en text,
  capacity       int not null default 6 check (capacity between 1 and 200),
  sort_order     int not null default 0,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create trigger categories_touch before update on public.reading_categories
  for each row execute function public.touch_updated_at();

create table public.books (
  id          uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.reading_categories (id) on delete restrict,
  title       text not null check (char_length(title) between 1 and 250),
  author      text not null check (char_length(author) between 1 and 200),
  description text check (char_length(description) <= 4000),
  topics      text[] not null default '{}',
  page_count  int check (page_count between 1 and 20000),
  cover_path  text,                  -- object path in the public `covers` bucket
  status      public.book_status not null default 'inactive',
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index books_category_idx on public.books (category_id, status);
create trigger books_touch before update on public.books
  for each row execute function public.touch_updated_at();

create table public.book_files (
  id           uuid primary key default gen_random_uuid(),
  book_id      uuid not null references public.books (id) on delete cascade,
  storage_path text not null unique,  -- object path in the PRIVATE `books` bucket
  file_name    text not null,
  size_bytes   bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  mime_type    text not null check (mime_type = 'application/pdf'),
  is_current   boolean not null default true,
  uploaded_by  uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
create unique index book_files_one_current on public.book_files (book_id) where is_current;

-- Download / view / "started" events. A download is NEVER a completed book.
create table public.reader_book_activity (
  id            uuid primary key default gen_random_uuid(),
  reader_id     uuid not null references public.profiles (id) on delete cascade,
  book_id       uuid not null references public.books (id) on delete cascade,
  activity_type public.activity_type not null,
  created_at    timestamptz not null default now()
);
create index rba_reader_idx on public.reader_book_activity (reader_id, created_at desc);
create index rba_book_idx on public.reader_book_activity (book_id, activity_type);

-- ---------- Passport & submissions ----------
create table public.reading_passports (
  id          uuid primary key default gen_random_uuid(),
  reader_id   uuid not null unique references public.profiles (id) on delete cascade,
  passport_no text not null unique,
  created_at  timestamptz not null default now()
);

create sequence public.submission_ref_seq;

create table public.reading_submissions (
  id                     uuid primary key default gen_random_uuid(),
  reference              text unique,           -- e.g. BTB-2026-000042, set on first submit
  passport_id            uuid not null references public.reading_passports (id) on delete cascade,
  reader_id              uuid not null references public.profiles (id) on delete cascade,
  book_id                uuid not null references public.books (id) on delete restrict,
  book_description       text not null default '' check (char_length(book_description) <= 3000),
  summary                text not null default '' check (char_length(summary) <= 12000),
  main_ideas             text not null default '' check (char_length(main_ideas) <= 8000),
  learnings              text not null default '' check (char_length(learnings) <= 8000),
  personal_analysis      text not null default '' check (char_length(personal_analysis) <= 8000),
  practical_applications text not null default '' check (char_length(practical_applications) <= 8000),
  status                 public.submission_status not null default 'draft',
  revision_count         int not null default 0,
  submitted_at           timestamptz,
  decided_at             timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (reader_id, book_id)   -- one record per reader per book (revisions reuse it)
);
create index submissions_status_idx on public.reading_submissions (status, submitted_at);
create index submissions_reader_idx on public.reading_submissions (reader_id, updated_at desc);
create trigger submissions_touch before update on public.reading_submissions
  for each row execute function public.touch_updated_at();

-- ---------- Assessment ----------
create table public.assessment_questions (
  id             uuid primary key default gen_random_uuid(),
  book_id        uuid not null references public.books (id) on delete cascade,
  question_type  public.question_type not null,
  prompt         text not null check (char_length(prompt) between 3 and 1000),
  options        jsonb not null default '[]'::jsonb,   -- mcq: ["A","B",...]
  correct_answer text,           -- mcq: option index as text; true_false: 'true'|'false'; short: null
  points         int not null default 1 check (points between 1 and 20),
  is_active      boolean not null default true,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint question_shape check (
    (question_type = 'mcq' and jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6
       and correct_answer ~ '^[0-5]$' and correct_answer::int < jsonb_array_length(options))
    or (question_type = 'true_false' and correct_answer in ('true', 'false'))
    or (question_type = 'short_answer')
  )
);
create index questions_book_idx on public.assessment_questions (book_id) where is_active;
create trigger questions_touch before update on public.assessment_questions
  for each row execute function public.touch_updated_at();

create table public.assessments (
  id             uuid primary key default gen_random_uuid(),
  submission_id  uuid not null references public.reading_submissions (id) on delete cascade,
  reader_id      uuid not null references public.profiles (id) on delete cascade,
  attempt_no     int not null,
  question_ids   uuid[] not null,
  started_at     timestamptz not null default now(),
  deadline_at    timestamptz not null,
  submitted_at   timestamptz,
  auto_submitted boolean not null default false,
  score          numeric(6, 2),
  max_score      numeric(6, 2),
  status         public.assessment_status not null default 'in_progress',
  unique (submission_id, attempt_no)
);
create unique index assessments_one_open on public.assessments (submission_id) where status = 'in_progress';
create index assessments_reader_idx on public.assessments (reader_id, started_at desc);

create table public.assessment_answers (
  id             uuid primary key default gen_random_uuid(),
  assessment_id  uuid not null references public.assessments (id) on delete cascade,
  question_id    uuid not null references public.assessment_questions (id) on delete cascade,
  answer         text check (char_length(answer) <= 2000),
  is_correct     boolean,
  points_awarded numeric(6, 2),
  answered_at    timestamptz not null default now(),
  unique (assessment_id, question_id)
);

-- ---------- Judging ----------
create table public.evaluation_criteria (
  id         uuid primary key default gen_random_uuid(),
  key        text not null unique,
  label_ar   text not null,
  label_en   text not null,
  max_score  int not null check (max_score between 1 and 100),
  sort_order int not null default 0,
  is_active  boolean not null default true
);

create table public.judge_assignments (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.reading_submissions (id) on delete cascade,
  judge_id      uuid not null references public.judges (user_id) on delete restrict,
  assigned_by   uuid references public.profiles (id) on delete set null,
  assigned_at   timestamptz not null default now(),
  due_at        timestamptz,
  status        public.assignment_status not null default 'assigned'
);
create unique index assignments_one_active on public.judge_assignments (submission_id) where status = 'assigned';
create index assignments_judge_idx on public.judge_assignments (judge_id, status);

-- Evaluations are append-only (see trigger in 02).
create table public.evaluations (
  id              uuid primary key default gen_random_uuid(),
  assignment_id   uuid not null unique references public.judge_assignments (id) on delete restrict,
  submission_id   uuid not null references public.reading_submissions (id) on delete restrict,
  judge_id        uuid not null references public.judges (user_id) on delete restrict,
  scores          jsonb not null,        -- [{criterion_key, label_ar, max_score, score}]
  total_score     numeric(6, 2) not null,
  max_total       numeric(6, 2) not null,
  decision        public.evaluation_decision not null,
  notes_to_reader text check (char_length(notes_to_reader) <= 4000),
  private_notes   text check (char_length(private_notes) <= 4000),
  finalized_at    timestamptz not null default now()
);
create index evaluations_submission_idx on public.evaluations (submission_id, finalized_at desc);

-- ---------- Notifications, audit, settings ----------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  title      text not null,
  body       text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  entity_type text,
  entity_id   text,
  metadata    jsonb not null default '{}'::jsonb,  -- never credentials or tokens
  created_at  timestamptz not null default now()
);
create index audit_created_idx on public.audit_logs (created_at desc);
create index audit_actor_idx on public.audit_logs (actor_id, created_at desc);
create index audit_action_idx on public.audit_logs (action, created_at desc);

create table public.system_settings (
  key        text primary key,
  value      jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
