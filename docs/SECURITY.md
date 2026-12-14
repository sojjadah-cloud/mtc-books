# Security and privacy model

## Principles

1. **The database is the security boundary.** Every table has RLS enabled. The frontend hides what a role cannot use, but no permission depends on the frontend.
2. **State transitions live on the server.** Readers can write only their own draft content columns, through column-level `GRANT`s. Submitting, starting and finishing assessments, assigning, evaluating, changing roles and deactivating accounts happen only inside `SECURITY DEFINER` functions that check `auth.uid()` and the caller's role.
3. **No secrets in the browser.** The frontend uses only the public anon key. The service role key exists only as an Edge Function secret.

## Anonymous judging

- Judges have **no RLS policy** on `profiles`, `reading_submissions`, `assessments` or `assessment_answers`. A direct query returns nothing.
- Judges read records only through `judge_list_assignments()` and `judge_get_submission(assignment_id)`. These functions select content fields only and **never select** name, institutional number, email, phone or `reader_id`.
- A judge can open only assignments where `judge_id = auth.uid()`.
- Evaluations are **append-only**: a trigger rejects every `UPDATE`/`DELETE` on `evaluations`, including by admins. Each evaluation stores a snapshot of the criteria used.
- Readers see the decision, scores (if enabled) and notes to the reader, never the judge's identity or private notes.

## Timed assessment

- `start_assessment()` stores `started_at` and `deadline_at` from the **server clock** and picks random questions from the book's bank.
- `save_assessment_answer()` rejects writes after `deadline_at` + 10 s grace.
- Correct answers are never sent to readers during an attempt: readers have no access to `assessment_questions`. After completion they are shown only if the admin enables it.
- Expired attempts are finalized automatically on the next read.
- One open attempt per submission (unique partial index). Total attempts are limited by `max_attempts`.

## Accounts and roles

- Self-registration always creates a **reader**. The role comes from the trigger, not from user input.
- Staff roles are assigned through `app_metadata.provisioned_role`, which only the service role can set (Edge Function), or by a super admin via `super_admin_set_role()`.
- Nobody can change their own role or deactivate themselves.
- Deactivated accounts fail `auth_ok()` / `has_role()`, so RLS blocks them even with a valid token.

## Files

- Book PDFs sit in the **private** `books` bucket: PDF only, 50 MB maximum. Readers get a 2-minute signed URL after `request_book_download()` logs the download (30 per hour per user). The storage policy re-checks that the book is active.
- The admin UI checks the `%PDF-` signature before upload.
- Covers sit in the public `covers` bucket: JPEG/PNG/WebP, 5 MB maximum. Only staff can write.

## Audit

`audit_logs` records registration, login/logout, downloads, submissions, assessment start/finish, assignment, evaluation, account and role changes, and every insert, update or delete on books, files, categories, questions, settings, criteria and judges. Only staff can read it, and nobody can write to it directly. Passwords, tokens and record content are never logged.

## Other protections

- SQL injection: PostgREST and parameterized function arguments only; no dynamic SQL.
- XSS: React escaping; no `dangerouslySetInnerHTML`.
- CSV exports neutralize spreadsheet formula injection.
- Login redirects accept only same-origin paths.
- Password reset responses do not reveal whether an account exists.
