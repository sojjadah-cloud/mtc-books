# Content the college must supply

The platform does not invent official information. These items are placeholders and must be supplied or approved by MTC before launch:

| Item | Where | Current state |
|---|---|---|
| Official MTC logo / crest | `src/components/Logo.tsx`, `public/favicon.svg` | Neutral book monogram in MTC charcoal and gold |
| Brand typeface | `src/index.css`, `index.html` | Calibri (system font on Windows/Office); falls back to Noto Sans Arabic on phones and macOS. Thmanyah can replace it if the font files and licence are provided |
| Privacy policy and terms (final wording) | `src/pages/public/Legal.tsx` | Draft text, clearly labelled as draft |
| Data-retention period | Privacy policy | Says the authority will define it |
| Approved reading list (36 books) | Admin → Library | Empty, with empty states |
| Assessment questions per book | Admin → book page | Empty |
| Judge accounts | Admin → Judges | None |
| Competition rules, dates, prizes | Not modelled | Add once approved |
| Category descriptions | Seeded generic one-liners | Editable in Admin → Library |

## Assumptions made

- One reading record per reader per book. A revision reuses the same record and keeps its reference.
- Default 1 assessment attempt. After a revision, the reader re-takes the assessment only if attempts remain; otherwise the last score stands.
- Short-answer questions are not auto-graded. Judges see them and reflect them in the "Knowledge assessment" criterion.
- A book with no active questions skips the assessment and goes straight to the judging queue.
- English UI is not implemented yet (Arabic only). Profiles store a `locale` and category names exist in English for a future switch.

## Demo mode

When no `.env` with Supabase keys exists, the app runs in **demo mode** (`src/lib/demo/`):
one-click sign-in as reader, judge or admin, with fictional sample data kept only in the
browser tab's sessionStorage. A banner marks every portal page as a demo. Demo mode is not
secure and is switched off automatically once `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set.

## Reading certificate wording

`src/pages/reader/Certificate.tsx` issues a printable certificate for each approved record.
Its wording ("شهادة إتمام قراءة … تشهد المنصة بأن …") is a draft and uses the placeholder mark,
not the official crest. The college should approve the text, add the official logo and decide
whether an official signature is required before the certificate is used formally.

## Draft guidance texts (need college review)

- **Judge score bands** (`src/pages/judge/Review.tsx`, `BANDS`): ممتاز 90% · جيد 75% · مقبول 60% · ضعيف 40%,
  each with a one-line descriptor. Generic draft guidance only; the college may replace the wording or percentages.
- **Writing aids** (`src/lib/validation.ts`, `FIELD_GUIDE`): guiding questions and sample openings per field.
- **Category medals**: earned when the first book in a category is approved.

## New migration

`supabase/migrations/20261211000004_ux_additions.sql` adds the `finished` reading event and
`submission_versions` (a snapshot of each sent version, used to show judges what changed in a revised record).
It holds no identity columns and has no RLS policies: judges read it only through `judge_get_submission()`.
