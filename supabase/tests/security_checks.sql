-- =====================================================================
-- Security checks — run in the Supabase SQL editor AFTER creating test users:
--   reader_a, reader_b (readers), judge_1 (judge), admin_1 (admin).
-- Replace the UUIDs below. Each block impersonates a user via request.jwt.claims
-- and must produce the commented expectation. Everything runs in a rolled-back transaction.
-- =====================================================================
begin;

-- ---- Reader A cannot see Reader B's records ----
set local role authenticated;
set local request.jwt.claims = '{"sub":"READER_A_UUID","role":"authenticated"}';
select count(*) as other_readers_submissions  -- expect 0
from reading_submissions where reader_id <> 'READER_A_UUID';
select count(*) as other_profiles              -- expect 0
from profiles where id <> 'READER_A_UUID';
select count(*) as questions_visible           -- expect 0 (answers never exposed)
from assessment_questions;

-- ---- Reader cannot change own role or status ----
-- Pattern: a write must either raise an error or affect zero rows.
do $$ declare n int := 0; blocked boolean := false; begin
  begin insert into user_roles (user_id, role) values ('READER_A_UUID', 'admin'); get diagnostics n = row_count;
  exception when others then blocked := true; end;
  if not blocked and n > 0 then raise exception 'FAIL: reader inserted a role'; end if;
  raise notice 'OK: role insert blocked';
end $$;
do $$ declare n int := 0; blocked boolean := false; begin
  begin update reading_submissions set status = 'approved' where reader_id = 'READER_A_UUID'; get diagnostics n = row_count;
  exception when others then blocked := true; end;
  if not blocked and n > 0 then raise exception 'FAIL: reader changed status'; end if;
  raise notice 'OK: status update blocked';
end $$;
do $$ declare n int := 0; blocked boolean := false; begin
  begin update profiles set is_active = true where id = 'READER_A_UUID'; get diagnostics n = row_count;
  exception when others then blocked := true; end;
  if not blocked and n > 0 then raise exception 'FAIL: reader changed is_active'; end if;
  raise notice 'OK: is_active update blocked';
end $$;

-- ---- Judge sees no identity ----
set local request.jwt.claims = '{"sub":"JUDGE_1_UUID","role":"authenticated"}';
select count(*) as profiles_visible     -- expect 1 (own row only)
from profiles;
select count(*) as submissions_visible  -- expect 0 (only via judge_get_submission)
from reading_submissions;
select jsonb_object_keys(judge_get_submission('ASSIGNED_ASSIGNMENT_UUID')) as returned_keys;
-- expect: no full_name / email / institutional_number / phone / reader_id keys
do $$ declare blocked boolean := false; begin
  begin perform judge_get_submission('UNASSIGNED_ASSIGNMENT_UUID'); exception when others then blocked := true; end;
  if not blocked then raise exception 'FAIL: judge opened unassigned submission'; end if;
  raise notice 'OK: unassigned blocked';
end $$;

-- ---- Readers cannot call admin functions ----
set local request.jwt.claims = '{"sub":"READER_A_UUID","role":"authenticated"}';
do $$ declare blocked boolean := false; begin
  begin perform admin_overview(); exception when others then blocked := true; end;
  if not blocked then raise exception 'FAIL: reader called admin_overview'; end if;
  raise notice 'OK: admin function blocked';
end $$;

-- ---- Finalized evaluations are immutable (even for admins) ----
set local request.jwt.claims = '{"sub":"ADMIN_1_UUID","role":"authenticated"}';
do $$ declare n int := 0; blocked boolean := false; begin
  begin update evaluations set total_score = 100; get diagnostics n = row_count;
  exception when others then blocked := true; end;
  if not blocked and n > 0 then raise exception 'FAIL: evaluation altered'; end if;
  raise notice 'OK: evaluations immutable';
end $$;

rollback;
