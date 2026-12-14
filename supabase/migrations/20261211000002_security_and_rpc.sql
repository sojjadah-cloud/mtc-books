-- =====================================================================
-- MTC BEYOND THE BOOK — 02 · Helpers, triggers, RLS, server functions
--
-- Security model
--  * Every table has RLS enabled. Clients get only what a policy allows.
--  * Status transitions (submit, assessment, assignment, evaluation) happen
--    ONLY inside SECURITY DEFINER functions below, which check the caller.
--  * Judges have NO policy on profiles / reading_submissions / assessments.
--    They read anonymous data exclusively via judge_* functions, which never
--    select identity columns.
--  * Internal helpers are revoked from anon/authenticated.
-- =====================================================================

-- ---------- Role helpers ----------
create or replace function public.auth_ok()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and is_active);
$$;

create or replace function public.has_role(_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_roles ur join profiles p on p.id = ur.user_id
    where ur.user_id = auth.uid() and ur.role = _role and p.is_active
  );
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('admin') or public.has_role('super_admin');
$$;

create or replace function public.my_roles()
returns public.app_role[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(role order by role), '{}') from user_roles where user_id = auth.uid();
$$;

create or replace function public.setting_int(_key text, _default int)
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::int from system_settings where key = _key), _default);
$$;

create or replace function public.setting_bool(_key text, _default boolean)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::boolean from system_settings where key = _key), _default);
$$;

-- ---------- Internal: audit + notify (not callable by clients) ----------
create or replace function public.write_audit(_action text, _entity_type text, _entity_id text, _metadata jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), _action, _entity_type, _entity_id, coalesce(_metadata, '{}'));
$$;

create or replace function public.notify_user(_user uuid, _title text, _body text, _link text)
returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, title, body, link) values (_user, _title, _body, _link);
$$;

create or replace function public.touch_activity()
returns void language sql security definer set search_path = public as $$
  update profiles set last_activity_at = now() where id = auth.uid();
$$;

-- (execute privileges are set at the end of this file)

-- ---------- New user provisioning ----------
create sequence public.passport_seq;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _meta jsonb := coalesce(new.raw_user_meta_data, '{}');
  -- app_metadata is writable only with the service role (Edge Function), never by the user.
  _provisioned text := new.raw_app_meta_data ->> 'provisioned_role';
  _role public.app_role := 'reader';
begin
  if _provisioned is not null then
    if _provisioned not in ('judge', 'admin', 'super_admin') then
      raise exception 'invalid provisioned role';
    end if;
    _role := _provisioned::public.app_role;
  elsif not public.setting_bool('registration_open', true) then
    raise exception 'REGISTRATION_CLOSED';
  end if;

  insert into profiles (id, full_name, institutional_number, department, email)
  values (
    new.id,
    coalesce(nullif(trim(_meta ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    nullif(trim(_meta ->> 'institutional_number'), ''),
    nullif(trim(_meta ->> 'department'), ''),
    new.email
  );
  insert into user_roles (user_id, role) values (new.id, _role);

  if _role = 'reader' then
    insert into reading_passports (reader_id, passport_no)
    values (new.id, 'MTC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('passport_seq')::text, 5, '0'));
  elsif _role = 'judge' then
    insert into judges (user_id, display_code, specialization)
    values (new.id, 'J-' || upper(substr(replace(new.id::text, '-', ''), 1, 6)), nullif(_meta ->> 'specialization', ''));
  end if;

  insert into audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (new.id, 'auth.registered', 'profile', new.id::text, jsonb_build_object('role', _role));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Generic audit trigger for staff-managed tables ----------
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  _row jsonb := to_jsonb(coalesce(new, old));
begin
  insert into audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    coalesce(_row ->> 'id', _row ->> 'key', _row ->> 'user_id'),
    jsonb_strip_nulls(jsonb_build_object('title', _row ->> 'title', 'status', _row ->> 'status', 'key', _row ->> 'key'))
  );
  return coalesce(new, old);
end $$;

create trigger audit_books after insert or update or delete on public.books
  for each row execute function public.audit_row_change();
create trigger audit_book_files after insert or update or delete on public.book_files
  for each row execute function public.audit_row_change();
create trigger audit_categories after insert or update or delete on public.reading_categories
  for each row execute function public.audit_row_change();
create trigger audit_questions after insert or update or delete on public.assessment_questions
  for each row execute function public.audit_row_change();
create trigger audit_settings after insert or update or delete on public.system_settings
  for each row execute function public.audit_row_change();
create trigger audit_criteria after insert or update or delete on public.evaluation_criteria
  for each row execute function public.audit_row_change();
create trigger audit_judges after update or delete on public.judges
  for each row execute function public.audit_row_change();

-- Evaluations can never be altered or deleted after finalization.
create or replace function public.block_evaluation_change()
returns trigger language plpgsql as $$
begin
  raise exception 'EVALUATION_IMMUTABLE';
end $$;
create trigger evaluations_immutable before update or delete on public.evaluations
  for each row execute function public.block_evaluation_change();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles             enable row level security;
alter table public.user_roles           enable row level security;
alter table public.judges               enable row level security;
alter table public.reading_categories   enable row level security;
alter table public.books                enable row level security;
alter table public.book_files           enable row level security;
alter table public.reader_book_activity enable row level security;
alter table public.reading_passports    enable row level security;
alter table public.reading_submissions  enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessments          enable row level security;
alter table public.assessment_answers   enable row level security;
alter table public.evaluation_criteria  enable row level security;
alter table public.judge_assignments    enable row level security;
alter table public.evaluations          enable row level security;
alter table public.notifications        enable row level security;
alter table public.audit_logs           enable row level security;
alter table public.system_settings      enable row level security;

-- profiles: own row or staff. Users may update only the columns granted below.
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from anon, authenticated;
grant update (full_name, department, phone, locale) on public.profiles to authenticated;

-- user_roles: read own; super admin reads all. Writes only via super_admin_set_role().
create policy roles_select on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_staff());

-- judges: own row or staff; staff may edit load / status.
create policy judges_select on public.judges for select to authenticated
  using (user_id = auth.uid() or public.is_staff());
create policy judges_update on public.judges for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- categories: public preview of active ones; staff manage.
create policy categories_select on public.reading_categories for select to anon, authenticated
  using (is_active or public.is_staff());
create policy categories_write on public.reading_categories for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- books: signed-in users see active books; staff see and manage all.
create policy books_select on public.books for select to authenticated
  using ((status = 'active' and public.auth_ok()) or public.is_staff());
create policy books_write on public.books for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- book_files: staff only (readers get a path through request_book_download()).
create policy book_files_staff on public.book_files for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- activity: own or staff; inserts via record_book_event()/request_book_download().
create policy activity_select on public.reader_book_activity for select to authenticated
  using (reader_id = auth.uid() or public.is_staff());

create policy passports_select on public.reading_passports for select to authenticated
  using (reader_id = auth.uid() or public.is_staff());

-- submissions: readers create / edit their own drafts; status changes via functions.
create policy submissions_select on public.reading_submissions for select to authenticated
  using (reader_id = auth.uid() or public.is_staff());
create policy submissions_insert on public.reading_submissions for insert to authenticated
  with check (
    reader_id = auth.uid() and public.auth_ok() and public.has_role('reader')
    and passport_id = (select id from reading_passports where reader_id = auth.uid())
    and exists (select 1 from books b where b.id = book_id and b.status = 'active')
  );
create policy submissions_update_own on public.reading_submissions for update to authenticated
  using (reader_id = auth.uid() and status in ('draft', 'revision_required') and public.auth_ok())
  with check (reader_id = auth.uid() and status in ('draft', 'revision_required'));
create policy submissions_delete_draft on public.reading_submissions for delete to authenticated
  using (reader_id = auth.uid() and status = 'draft');
revoke insert, update on public.reading_submissions from anon, authenticated;
grant insert (passport_id, reader_id, book_id, book_description, summary, main_ideas, learnings, personal_analysis, practical_applications)
  on public.reading_submissions to authenticated;
grant update (book_description, summary, main_ideas, learnings, personal_analysis, practical_applications)
  on public.reading_submissions to authenticated;

-- questions (with answers): staff only.
create policy questions_staff on public.assessment_questions for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy assessments_select on public.assessments for select to authenticated
  using (reader_id = auth.uid() or public.is_staff());
create policy answers_staff on public.assessment_answers for select to authenticated
  using (public.is_staff());

create policy criteria_select on public.evaluation_criteria for select to authenticated using (true);
create policy criteria_write on public.evaluation_criteria for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy assignments_select on public.judge_assignments for select to authenticated
  using (judge_id = auth.uid() or public.is_staff());

create policy evaluations_select on public.evaluations for select to authenticated
  using (judge_id = auth.uid() or public.is_staff());

create policy notifications_own on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid());
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy audit_staff on public.audit_logs for select to authenticated using (public.is_staff());

create policy settings_select on public.system_settings for select to anon, authenticated using (true);
create policy settings_write on public.system_settings for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- =====================================================================
-- Reader functions
-- =====================================================================

create or replace function public.log_session_event(_event text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or _event not in ('login', 'logout') then
    raise exception 'NOT_ALLOWED';
  end if;
  perform write_audit('auth.' || _event, 'profile', auth.uid()::text, '{}');
  perform touch_activity();
end $$;

create or replace function public.record_book_event(_book uuid, _type public.activity_type)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not auth_ok() or _type = 'downloaded' then raise exception 'NOT_ALLOWED'; end if;
  if not exists (select 1 from books where id = _book and status = 'active') then
    raise exception 'BOOK_UNAVAILABLE';
  end if;
  -- one event of a kind per book per reader per 10 minutes ('started' only once ever)
  if exists (
    select 1 from reader_book_activity
    where reader_id = auth.uid() and book_id = _book and activity_type = _type
      and (_type = 'started' or created_at > now() - interval '10 minutes')
  ) then return; end if;
  insert into reader_book_activity (reader_id, book_id, activity_type) values (auth.uid(), _book, _type);
  if _type = 'started' then
    perform write_audit('book.started', 'book', _book::text, '{}');
  end if;
  perform touch_activity();
end $$;

-- Logs the download and returns the private object path; the client then
-- requests a short-lived signed URL (storage RLS re-checks access).
create or replace function public.request_book_download(_book uuid)
returns text language plpgsql security definer set search_path = public as $$
declare _path text;
begin
  if not auth_ok() then raise exception 'NOT_ALLOWED'; end if;
  if (select count(*) from reader_book_activity
      where reader_id = auth.uid() and activity_type = 'downloaded'
        and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'RATE_LIMITED';
  end if;
  select f.storage_path into _path
  from book_files f join books b on b.id = f.book_id
  where f.book_id = _book and f.is_current and (b.status = 'active' or is_staff());
  if _path is null then raise exception 'FILE_UNAVAILABLE'; end if;
  insert into reader_book_activity (reader_id, book_id, activity_type) values (auth.uid(), _book, 'downloaded');
  perform write_audit('book.downloaded', 'book', _book::text, '{}');
  perform touch_activity();
  return _path;
end $$;

create or replace function public.submit_reading(_submission uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s reading_submissions;
  _ref text;
begin
  select * into s from reading_submissions where id = _submission and reader_id = auth.uid() for update;
  if not found or not auth_ok() then raise exception 'NOT_FOUND'; end if;
  if s.status not in ('draft', 'revision_required') then raise exception 'INVALID_STATUS'; end if;
  if char_length(trim(s.book_description)) < 30 or char_length(trim(s.summary)) < 150
     or char_length(trim(s.main_ideas)) < 50 or char_length(trim(s.learnings)) < 50
     or char_length(trim(s.personal_analysis)) < 50 or char_length(trim(s.practical_applications)) < 50 then
    raise exception 'INCOMPLETE_SUBMISSION';
  end if;

  _ref := coalesce(s.reference, 'BTB-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('submission_ref_seq')::text, 6, '0'));
  update reading_submissions set
    reference = _ref,
    status = 'submitted',
    submitted_at = now(),
    decided_at = null,
    revision_count = case when s.status = 'revision_required' then s.revision_count + 1 else s.revision_count end
  where id = s.id;

  perform write_audit('submission.submitted', 'submission', s.id::text, jsonb_build_object('reference', _ref));
  perform touch_activity();
  return jsonb_build_object('reference', _ref);
end $$;

-- Internal: grade and close an assessment, then queue the submission.
create or replace function public.finalize_assessment(_assessment uuid, _auto boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  a assessments;
  _score numeric := 0;
  _max numeric := 0;
begin
  select * into a from assessments where id = _assessment for update;
  if a.status <> 'in_progress' then return; end if;

  -- grade auto-gradable answers
  update assessment_answers aa set
    is_correct = (aa.answer = q.correct_answer),
    points_awarded = case when aa.answer = q.correct_answer then q.points else 0 end
  from assessment_questions q
  where aa.assessment_id = a.id and q.id = aa.question_id and q.question_type in ('mcq', 'true_false');

  select coalesce(sum(q.points), 0) into _max
  from assessment_questions q where q.id = any (a.question_ids) and q.question_type in ('mcq', 'true_false');
  select coalesce(sum(points_awarded), 0) into _score from assessment_answers where assessment_id = a.id;

  update assessments set
    status = case when _auto then 'expired'::assessment_status else 'completed'::assessment_status end,
    submitted_at = least(now(), a.deadline_at),
    auto_submitted = _auto,
    score = _score,
    max_score = _max
  where id = a.id;

  update reading_submissions set status = 'awaiting_assignment'
  where id = a.submission_id and status = 'submitted';

  insert into audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (a.reader_id, 'assessment.completed', 'assessment', a.id::text, jsonb_build_object('auto', _auto));
  perform notify_user(a.reader_id, 'اكتمل التقييم المعرفي',
    'تم استلام إجاباتك ووضع سجلّك في قائمة التحكيم.', '/app/passport/' || a.submission_id);
end $$;

create or replace function public.start_assessment(_submission uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s reading_submissions;
  _open assessments;
  _attempts int;
  _qids uuid[];
  _id uuid;
  _grace interval := interval '10 seconds';
begin
  select * into s from reading_submissions where id = _submission and reader_id = auth.uid() for update;
  if not found or not auth_ok() then raise exception 'NOT_FOUND'; end if;

  select * into _open from assessments where submission_id = s.id and status = 'in_progress';
  if found then
    if now() > _open.deadline_at + _grace then
      perform finalize_assessment(_open.id, true);
      return jsonb_build_object('assessment_id', _open.id, 'finished', true);
    end if;
    return jsonb_build_object('assessment_id', _open.id);
  end if;

  if s.status <> 'submitted' then raise exception 'INVALID_STATUS'; end if;

  select count(*) into _attempts from assessments where submission_id = s.id;
  if _attempts >= setting_int('max_attempts', 1) then
    update reading_submissions set status = 'awaiting_assignment' where id = s.id;
    perform write_audit('assessment.skipped', 'submission', s.id::text, '{"reason":"attempts_exhausted"}');
    return jsonb_build_object('skipped', true, 'reason', 'attempts_exhausted');
  end if;

  select array_agg(id) into _qids from (
    select id from assessment_questions
    where book_id = s.book_id and is_active
    order by random() limit setting_int('questions_per_assessment', 5)
  ) q;

  if _qids is null then
    update reading_submissions set status = 'awaiting_assignment' where id = s.id;
    perform write_audit('assessment.skipped', 'submission', s.id::text, '{"reason":"no_questions"}');
    return jsonb_build_object('skipped', true, 'reason', 'no_questions');
  end if;

  insert into assessments (submission_id, reader_id, attempt_no, question_ids, deadline_at)
  values (s.id, auth.uid(), _attempts + 1, _qids,
          now() + make_interval(mins => setting_int('assessment_duration_minutes', 10)))
  returning id into _id;

  perform write_audit('assessment.started', 'assessment', _id::text, '{}');
  perform touch_activity();
  return jsonb_build_object('assessment_id', _id);
end $$;

create or replace function public.get_assessment(_assessment uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a assessments;
  _show_score boolean := setting_bool('show_score_to_reader', true);
  _show_answers boolean := setting_bool('show_answers_to_reader', false);
begin
  select * into a from assessments where id = _assessment and reader_id = auth.uid();
  if not found then raise exception 'NOT_FOUND'; end if;

  if a.status = 'in_progress' and now() > a.deadline_at + interval '10 seconds' then
    perform finalize_assessment(a.id, true);
    select * into a from assessments where id = _assessment;
  end if;

  return jsonb_build_object(
    'id', a.id,
    'submission_id', a.submission_id,
    'status', a.status,
    'attempt_no', a.attempt_no,
    'started_at', a.started_at,
    'deadline_at', a.deadline_at,
    'submitted_at', a.submitted_at,
    'auto_submitted', a.auto_submitted,
    'server_now', now(),
    'book_title', (select b.title from reading_submissions s join books b on b.id = s.book_id where s.id = a.submission_id),
    'score', case when a.status <> 'in_progress' and _show_score then a.score end,
    'max_score', case when a.status <> 'in_progress' and _show_score then a.max_score end,
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id, 'type', q.question_type, 'prompt', q.prompt, 'options', q.options, 'points', q.points,
        'answer', aa.answer,
        'is_correct', case when a.status <> 'in_progress' and _show_answers then aa.is_correct end,
        'correct_answer', case when a.status <> 'in_progress' and _show_answers then q.correct_answer end
      ) order by ord), '[]'::jsonb)
      from unnest(a.question_ids) with ordinality as u(qid, ord)
      join assessment_questions q on q.id = u.qid
      left join assessment_answers aa on aa.assessment_id = a.id and aa.question_id = q.id
    )
  );
end $$;

create or replace function public.save_assessment_answer(_assessment uuid, _question uuid, _answer text)
returns void language plpgsql security definer set search_path = public as $$
declare a assessments;
begin
  select * into a from assessments where id = _assessment and reader_id = auth.uid();
  if not found then raise exception 'NOT_FOUND'; end if;
  -- The server clock is the only clock that matters.
  if a.status <> 'in_progress' or now() > a.deadline_at + interval '10 seconds' then
    raise exception 'ASSESSMENT_CLOSED';
  end if;
  if not (_question = any (a.question_ids)) then raise exception 'INVALID_QUESTION'; end if;
  insert into assessment_answers (assessment_id, question_id, answer)
  values (a.id, _question, left(_answer, 2000))
  on conflict (assessment_id, question_id) do update set answer = excluded.answer, answered_at = now();
end $$;

create or replace function public.finish_assessment(_assessment uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a assessments;
begin
  select * into a from assessments where id = _assessment and reader_id = auth.uid();
  if not found then raise exception 'NOT_FOUND'; end if;
  if a.status = 'in_progress' then
    perform finalize_assessment(a.id, now() > a.deadline_at + interval '10 seconds');
  end if;
  return public.get_assessment(_assessment);
end $$;

-- Reader view of results: never includes judge identity or private notes.
create or replace function public.reader_submission_results(_submission uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  _show_score boolean := setting_bool('show_score_to_reader', true);
begin
  if not exists (select 1 from reading_submissions where id = _submission and reader_id = auth.uid()) then
    raise exception 'NOT_FOUND';
  end if;
  return jsonb_build_object(
    'assessments', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'attempt_no', attempt_no, 'status', status, 'started_at', started_at,
        'submitted_at', submitted_at, 'auto_submitted', auto_submitted,
        'score', case when _show_score then score end,
        'max_score', case when _show_score then max_score end
      ) order by attempt_no), '[]'::jsonb)
      from assessments where submission_id = _submission
    ),
    'evaluations', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'decision', decision,
        'total_score', case when _show_score then total_score end,
        'max_total', case when _show_score then max_total end,
        'scores', case when _show_score then scores end,
        'notes_to_reader', notes_to_reader,
        'finalized_at', finalized_at
      ) order by finalized_at desc), '[]'::jsonb)
      from evaluations where submission_id = _submission
    )
  );
end $$;

-- =====================================================================
-- Judge functions — anonymous by construction (no identity columns selected)
-- =====================================================================

create or replace function public.judge_list_assignments()
returns table (
  assignment_id uuid, reference text, book_title text, category_name text,
  status public.assignment_status, assigned_at timestamptz, due_at timestamptz,
  revision_count int, decision public.evaluation_decision, total_score numeric,
  max_total numeric, finalized_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('judge') then raise exception 'NOT_ALLOWED'; end if;
  return query
    select ja.id, s.reference, b.title, c.name_ar, ja.status, ja.assigned_at, ja.due_at,
           s.revision_count, e.decision, e.total_score, e.max_total, e.finalized_at
    from judge_assignments ja
    join reading_submissions s on s.id = ja.submission_id
    join books b on b.id = s.book_id
    join reading_categories c on c.id = b.category_id
    left join evaluations e on e.assignment_id = ja.id
    where ja.judge_id = auth.uid() and ja.status in ('assigned', 'completed')
    order by (ja.status = 'assigned') desc, ja.due_at nulls last, ja.assigned_at desc;
end $$;

create or replace function public.judge_get_submission(_assignment uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  ja judge_assignments;
  s reading_submissions;
  _a assessments;
begin
  if not has_role('judge') then raise exception 'NOT_ALLOWED'; end if;
  select * into ja from judge_assignments
  where id = _assignment and judge_id = auth.uid() and status in ('assigned', 'completed');
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into s from reading_submissions where id = ja.submission_id;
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

create or replace function public.judge_submit_evaluation(
  _assignment uuid, _scores jsonb, _decision public.evaluation_decision,
  _notes_to_reader text, _private_notes text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  ja judge_assignments;
  c record;
  _snapshot jsonb := '[]'::jsonb;
  _total numeric := 0;
  _max numeric := 0;
  _val numeric;
  _reader uuid;
begin
  if not has_role('judge') then raise exception 'NOT_ALLOWED'; end if;
  select * into ja from judge_assignments
  where id = _assignment and judge_id = auth.uid() and status = 'assigned' for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  if _decision in ('rejected', 'revision_required') and coalesce(char_length(trim(_notes_to_reader)), 0) < 10 then
    raise exception 'NOTES_REQUIRED';
  end if;

  for c in select * from evaluation_criteria where is_active order by sort_order loop
    begin
      _val := (_scores ->> c.key)::numeric;
    exception when others then
      raise exception 'INVALID_SCORE';
    end;
    if _val is null or _val < 0 or _val > c.max_score then raise exception 'INVALID_SCORE'; end if;
    _total := _total + _val;
    _max := _max + c.max_score;
    _snapshot := _snapshot || jsonb_build_object('criterion_key', c.key, 'label_ar', c.label_ar,
                                                 'max_score', c.max_score, 'score', _val);
  end loop;

  insert into evaluations (assignment_id, submission_id, judge_id, scores, total_score, max_total,
                           decision, notes_to_reader, private_notes)
  values (ja.id, ja.submission_id, auth.uid(), _snapshot, _total, _max, _decision,
          nullif(trim(_notes_to_reader), ''), nullif(trim(_private_notes), ''));

  update judge_assignments set status = 'completed' where id = ja.id;
  update reading_submissions set status = _decision::text::submission_status, decided_at = now()
  where id = ja.submission_id returning reader_id into _reader;

  perform write_audit('evaluation.finalized', 'submission', ja.submission_id::text,
                      jsonb_build_object('assignment_id', ja.id, 'decision', _decision, 'total', _total));
  perform notify_user(_reader,
    case _decision when 'approved' then 'تم اعتماد سجلّك القرائي'
                   when 'rejected' then 'صدر قرار التحكيم على سجلّك القرائي'
                   else 'مطلوب تعديل على سجلّك القرائي' end,
    'اطّلع على نتيجة التحكيم والملاحظات.', '/app/passport/' || ja.submission_id);
  return jsonb_build_object('total', _total, 'max_total', _max);
end $$;

-- =====================================================================
-- Administration functions
-- =====================================================================

create or replace function public.assign_submission(_submission uuid, _judge uuid, _due timestamptz default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  _status submission_status;
  _id uuid;
begin
  if not is_staff() then raise exception 'NOT_ALLOWED'; end if;
  select status into _status from reading_submissions where id = _submission for update;
  if _status is null or _status not in ('awaiting_assignment', 'under_evaluation') then
    raise exception 'INVALID_STATUS';
  end if;
  if not exists (select 1 from judges j join profiles p on p.id = j.user_id
                 where j.user_id = _judge and j.is_active and p.is_active) then
    raise exception 'JUDGE_UNAVAILABLE';
  end if;

  update judge_assignments set status = 'reassigned' where submission_id = _submission and status = 'assigned';
  insert into judge_assignments (submission_id, judge_id, assigned_by, due_at)
  values (_submission, _judge, auth.uid(),
          coalesce(_due, now() + make_interval(days => setting_int('evaluation_due_days', 7))))
  returning id into _id;
  update reading_submissions set status = 'under_evaluation' where id = _submission;

  perform write_audit('submission.assigned', 'submission', _submission::text, jsonb_build_object('judge_id', _judge));
  perform notify_user(_judge, 'سجلّ جديد بانتظار التحكيم', 'أُسند إليك سجلّ قرائي جديد.', '/judge/review/' || _id);
  return _id;
end $$;

create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'NOT_ALLOWED'; end if;
  return jsonb_build_object(
    'readers_total', (select count(*) from user_roles where role = 'reader'),
    'readers_active_30d', (select count(*) from profiles p join user_roles r on r.user_id = p.id and r.role = 'reader'
                           where p.last_activity_at > now() - interval '30 days'),
    'books_active', (select count(*) from books where status = 'active'),
    'downloads_total', (select count(*) from reader_book_activity where activity_type = 'downloaded'),
    'submissions_total', (select count(*) from reading_submissions where status <> 'draft'),
    'drafts', (select count(*) from reading_submissions where status = 'draft'),
    'approved', (select count(*) from reading_submissions where status = 'approved'),
    'rejected', (select count(*) from reading_submissions where status = 'rejected'),
    'revision_required', (select count(*) from reading_submissions where status = 'revision_required'),
    'awaiting_assignment', (select count(*) from reading_submissions where status = 'awaiting_assignment'),
    'under_evaluation', (select count(*) from reading_submissions where status = 'under_evaluation'),
    'in_assessment', (select count(*) from reading_submissions where status = 'submitted'),
    'assignments_completed', (select count(*) from judge_assignments where status = 'completed'),
    'assignments_open', (select count(*) from judge_assignments where status = 'assigned'),
    'assignments_overdue', (select count(*) from judge_assignments where status = 'assigned' and due_at < now()),
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'name_ar', c.name_ar, 'capacity', c.capacity,
        'books', (select count(*) from books b where b.category_id = c.id and b.status = 'active'),
        'submissions', (select count(*) from reading_submissions s join books b on b.id = s.book_id
                        where b.category_id = c.id and s.status <> 'draft'),
        'approved', (select count(*) from reading_submissions s join books b on b.id = s.book_id
                     where b.category_id = c.id and s.status = 'approved')
      ) order by c.sort_order), '[]'::jsonb)
      from reading_categories c
    )
  );
end $$;

create or replace function public.admin_readers(
  _search text default null, _active boolean default null, _limit int default 25, _offset int default 0
) returns table (
  id uuid, full_name text, institutional_number text, department text, email text,
  created_at timestamptz, last_activity_at timestamptz, is_active boolean,
  approved bigint, pending bigint, submitted bigint, downloads bigint, total_count bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'NOT_ALLOWED'; end if;
  return query
    with base as (
      select p.* from profiles p
      join user_roles r on r.user_id = p.id and r.role = 'reader'
      where (_active is null or p.is_active = _active)
        and (_search is null or _search = '' or p.full_name ilike '%' || _search || '%'
             or p.institutional_number ilike '%' || _search || '%' or p.department ilike '%' || _search || '%')
    )
    select b.id, b.full_name, b.institutional_number, b.department, b.email, b.created_at, b.last_activity_at,
           b.is_active,
           (select count(*) from reading_submissions s where s.reader_id = b.id and s.status = 'approved'),
           (select count(*) from reading_submissions s where s.reader_id = b.id
              and s.status in ('submitted', 'awaiting_assignment', 'under_evaluation')),
           (select count(*) from reading_submissions s where s.reader_id = b.id and s.status <> 'draft'),
           (select count(*) from reader_book_activity a where a.reader_id = b.id and a.activity_type = 'downloaded'),
           count(*) over ()
    from base b
    order by b.last_activity_at desc nulls last, b.created_at desc
    limit least(greatest(_limit, 1), 100) offset greatest(_offset, 0);
end $$;

create or replace function public.admin_judge_workload()
returns table (
  user_id uuid, display_code text, full_name text, email text, specialization text,
  is_active boolean, max_load int, open_count bigint, completed_count bigint, overdue_count bigint,
  avg_hours_to_complete numeric
) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'NOT_ALLOWED'; end if;
  return query
    select j.user_id, j.display_code, p.full_name, p.email, j.specialization, j.is_active and p.is_active, j.max_load,
      (select count(*) from judge_assignments a where a.judge_id = j.user_id and a.status = 'assigned'),
      (select count(*) from judge_assignments a where a.judge_id = j.user_id and a.status = 'completed'),
      (select count(*) from judge_assignments a where a.judge_id = j.user_id and a.status = 'assigned' and a.due_at < now()),
      (select round(avg(extract(epoch from e.finalized_at - a.assigned_at) / 3600)::numeric, 1)
         from judge_assignments a join evaluations e on e.assignment_id = a.id where a.judge_id = j.user_id)
    from judges j join profiles p on p.id = j.user_id
    order by p.full_name;
end $$;

create or replace function public.admin_set_user_active(_user uuid, _active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception 'NOT_ALLOWED'; end if;
  if _user = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if not has_role('super_admin') and exists (
    select 1 from user_roles where user_id = _user and role in ('admin', 'super_admin')
  ) then raise exception 'NOT_ALLOWED'; end if;
  update profiles set is_active = _active where id = _user;
  perform write_audit(case when _active then 'account.activated' else 'account.deactivated' end,
                      'profile', _user::text, '{}');
end $$;

create or replace function public.super_admin_set_role(_user uuid, _role public.app_role, _grant boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not has_role('super_admin') then raise exception 'NOT_ALLOWED'; end if;
  if _user = auth.uid() then raise exception 'CANNOT_CHANGE_SELF'; end if;
  if _grant then
    insert into user_roles (user_id, role, granted_by) values (_user, _role, auth.uid()) on conflict do nothing;
    if _role = 'judge' then
      insert into judges (user_id, display_code)
      values (_user, 'J-' || upper(substr(replace(_user::text, '-', ''), 1, 6))) on conflict do nothing;
    elsif _role = 'reader' then
      insert into reading_passports (reader_id, passport_no)
      values (_user, 'MTC-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('passport_seq')::text, 5, '0'))
      on conflict do nothing;
    end if;
  else
    delete from user_roles where user_id = _user and role = _role;
    if _role = 'judge' then update judges set is_active = false where user_id = _user; end if;
  end if;
  perform write_audit(case when _grant then 'role.granted' else 'role.revoked' end, 'profile', _user::text,
                      jsonb_build_object('role', _role));
end $$;

-- Lists all accounts with roles (super admin only) for the access-control screen.
create or replace function public.super_admin_users(_search text default null)
returns table (id uuid, full_name text, email text, is_active boolean, roles public.app_role[], created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_role('super_admin') then raise exception 'NOT_ALLOWED'; end if;
  return query
    select p.id, p.full_name, p.email, p.is_active,
           coalesce((select array_agg(r.role order by r.role) from user_roles r where r.user_id = p.id), '{}'),
           p.created_at
    from profiles p
    where _search is null or _search = '' or p.full_name ilike '%' || _search || '%' or p.email ilike '%' || _search || '%'
    order by p.created_at desc limit 200;
end $$;

-- ---------- Execute privileges ----------
-- Nothing is callable without a session, except the helpers RLS policies need.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
-- Internal helpers: only reachable from inside SECURITY DEFINER functions.
revoke execute on function public.write_audit(text, text, text, jsonb) from authenticated;
revoke execute on function public.notify_user(uuid, text, text, text) from authenticated;
revoke execute on function public.touch_activity() from authenticated;
revoke execute on function public.finalize_assessment(uuid, boolean) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.audit_row_change() from authenticated;
grant execute on function public.auth_ok(), public.has_role(public.app_role), public.is_staff() to anon;

-- =====================================================================
-- Storage
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('books', 'books', false, 52428800, array['application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 52428800, allowed_mime_types = array['application/pdf'];

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('covers', 'covers', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

create policy books_files_read on storage.objects for select to authenticated
  using (
    bucket_id = 'books' and (
      public.is_staff() or (
        public.auth_ok() and exists (
          select 1 from public.book_files f join public.books b on b.id = f.book_id
          where f.storage_path = storage.objects.name and f.is_current and b.status = 'active'
        )
      )
    )
  );
create policy books_files_write on storage.objects for insert to authenticated
  with check (bucket_id = 'books' and public.is_staff());
create policy books_files_update on storage.objects for update to authenticated
  using (bucket_id = 'books' and public.is_staff());
create policy books_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'books' and public.is_staff());

create policy covers_write on storage.objects for insert to authenticated
  with check (bucket_id = 'covers' and public.is_staff());
create policy covers_update on storage.objects for update to authenticated
  using (bucket_id = 'covers' and public.is_staff());
create policy covers_delete on storage.objects for delete to authenticated
  using (bucket_id = 'covers' and public.is_staff());
