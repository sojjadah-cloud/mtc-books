-- ============================================================
-- MTC Beyond the Book — UX additions
--  * 'finished' reading event (reader marks a book as read)
--  * submission_versions: snapshot of each sent version, so judges can
--    see what changed in a revised record. Holds no identity columns and
--    is readable only through judge_get_submission() (no RLS policies).
-- ============================================================

alter type public.activity_type add value if not exists 'finished';

create table public.submission_versions (
  id                     uuid primary key default gen_random_uuid(),
  submission_id          uuid not null references public.reading_submissions(id) on delete cascade,
  version_no             int  not null,
  book_description       text not null,
  summary                text not null,
  main_ideas             text not null,
  learnings              text not null,
  personal_analysis      text not null,
  practical_applications text not null,
  submitted_at           timestamptz not null default now(),
  unique (submission_id, version_no)
);
alter table public.submission_versions enable row level security;
revoke all on public.submission_versions from anon, authenticated;

-- Snapshot every time a record is sent (first submission and each resubmission).
create or replace function public.snapshot_submission()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into submission_versions (submission_id, version_no, book_description, summary, main_ideas,
                                   learnings, personal_analysis, practical_applications, submitted_at)
  values (new.id, coalesce((select max(version_no) from submission_versions where submission_id = new.id), 0) + 1,
          new.book_description, new.summary, new.main_ideas, new.learnings, new.personal_analysis,
          new.practical_applications, coalesce(new.submitted_at, now()));
  return new;
end $$;
revoke execute on function public.snapshot_submission() from public, anon, authenticated;

create trigger submission_snapshot
after update of status on public.reading_submissions
for each row when (new.status = 'submitted' and old.status is distinct from 'submitted')
execute function public.snapshot_submission();

-- 'finished', like 'started', is recorded once per reader and book.
create or replace function public.record_book_event(_book uuid, _type public.activity_type)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not auth_ok() or _type = 'downloaded' then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from books where id = _book and status = 'active') then
    raise exception 'BOOK_UNAVAILABLE';
  end if;
  if exists (
    select 1 from reader_book_activity
    where reader_id = auth.uid() and book_id = _book and activity_type = _type
      and (_type::text in ('started', 'finished') or created_at > now() - interval '10 minutes')
  ) then return; end if;
  insert into reader_book_activity (reader_id, book_id, activity_type) values (auth.uid(), _book, _type);
  if _type::text in ('started', 'finished') then
    perform write_audit('book.' || _type::text, 'book', _book::text, '{}');
  end if;
  perform touch_activity();
end $$;

-- Adds previous_version to the anonymous judge view.
create or replace function public.judge_get_submission(_assignment uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  ja judge_assignments;
  s reading_submissions;
  _a assessments;
  _prev submission_versions;
begin
  if not has_role('judge') then raise exception 'NOT_ALLOWED'; end if;
  select * into ja from judge_assignments
  where id = _assignment and judge_id = auth.uid() and status in ('assigned', 'completed');
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into s from reading_submissions where id = ja.submission_id;
  -- The version sent before the current one (null for first submissions).
  select * into _prev from submission_versions
  where submission_id = s.id order by version_no desc offset 1 limit 1;
  select * into _a from assessments
  where submission_id = s.id and status <> 'in_progress' order by attempt_no desc limit 1;

  return jsonb_build_object(
    'assignment_id', ja.id,
    'assignment_status', ja.status,
    'due_at', ja.due_at,
    'reference', s.reference,
    'submitted_at', s.submitted_at,
    'revision_count', s.revision_count,
    'book', (select jsonb_build_object('title', b.title, 'author', b.author, 'page_count', b.page_count,
                                       'category', c.name_ar)
             from books b join reading_categories c on c.id = b.category_id where b.id = s.book_id),
    'book_description', s.book_description,
    'summary', s.summary,
    'main_ideas', s.main_ideas,
    'learnings', s.learnings,
    'personal_analysis', s.personal_analysis,
    'practical_applications', s.practical_applications,
    'assessment', case when _a.id is null then null else jsonb_build_object(
      'score', _a.score, 'max_score', _a.max_score, 'auto_submitted', _a.auto_submitted,
      'short_answers', (
        select coalesce(jsonb_agg(jsonb_build_object('prompt', q.prompt, 'answer', aa.answer)), '[]'::jsonb)
        from assessment_answers aa join assessment_questions q on q.id = aa.question_id
        where aa.assessment_id = _a.id and q.question_type = 'short_answer'
      )) end,
    'previous_feedback', (
      select coalesce(jsonb_agg(jsonb_build_object('decision', e.decision, 'notes_to_reader', e.notes_to_reader,
                                                   'finalized_at', e.finalized_at) order by e.finalized_at), '[]'::jsonb)
      from evaluations e where e.submission_id = s.id and e.assignment_id <> ja.id
    ),
    'previous_version', case when _prev.id is null then null else jsonb_build_object(
      'submitted_at', _prev.submitted_at, 'book_description', _prev.book_description, 'summary', _prev.summary,
      'main_ideas', _prev.main_ideas, 'learnings', _prev.learnings, 'personal_analysis', _prev.personal_analysis,
      'practical_applications', _prev.practical_applications) end,
    'criteria', (
      select coalesce(jsonb_agg(jsonb_build_object('key', key, 'label_ar', label_ar, 'max_score', max_score)
                                order by sort_order), '[]'::jsonb)
      from evaluation_criteria where is_active
    ),
    'evaluation', (
      select to_jsonb(e) - 'judge_id' - 'submission_id' from evaluations e where e.assignment_id = ja.id
    )
  );
end $$;
