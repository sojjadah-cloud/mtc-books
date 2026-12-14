/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * DEMO BACKEND — an in-memory stand-in for Supabase, active ONLY when no project is configured.
 * It mirrors the server rules closely enough to walk through every page, but it is not secure
 * and stores nothing beyond this browser tab (sessionStorage). Real deployments never load it.
 */
import { DEMO_USERS, seed, type DB, type Row } from './data'

const KEY = 'btb:demo-db'
const SESSION_KEY = 'btb:demo-session'
type Res<T = any> = { data: T; error: { message: string; code?: string } | null; count?: number | null }

let db: DB = load()
function load(): DB {
  try { const raw = sessionStorage.getItem(KEY); if (raw) return JSON.parse(raw) } catch { /* fresh */ }
  return seed()
}
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(db)) } catch { /* quota */ } }
export function resetDemo() { db = seed(); save() }

const now = () => new Date().toISOString()
const newId = () => crypto.randomUUID()
const ok = <T,>(data: T, count?: number): Res<T> => ({ data, error: null, count })
const fail = (message: string, code?: string): Res<null> => ({ data: null, error: { message, code } })

/* ---------------- auth ---------------- */
let currentUser: string | null = sessionStorage.getItem(SESSION_KEY)
const listeners = new Set<(event: string, session: any) => void>()
const session = () => {
  if (!currentUser) return null
  const p = db.profiles.find((x) => x.id === currentUser)
  return { access_token: 'demo', user: { id: currentUser, email: p?.email } }
}
const emit = (event: string) => listeners.forEach((l) => l(event, session()))
const roles = (u = currentUser) => db.user_roles.filter((r) => r.user_id === u).map((r) => r.role as string)
const has = (...r: string[]) => roles().some((x) => r.includes(x))
const isStaff = () => has('admin', 'super_admin')
const setting = (k: string) => db.system_settings.find((s) => s.key === k)?.value

export function demoSignIn(role: keyof typeof DEMO_USERS) {
  currentUser = DEMO_USERS[role]
  sessionStorage.setItem(SESSION_KEY, currentUser)
  audit('auth.login', 'profile', currentUser)
  emit('SIGNED_IN')
}

function audit(action: string, entity_type: string | null, entity_id: string | null, metadata: Row = {}) {
  const id = Math.max(0, ...db.audit_logs.map((a) => a.id)) + 1
  db.audit_logs.unshift({ id, actor_id: currentUser, action, entity_type, entity_id, metadata, created_at: now() })
}
function notify(user_id: string, title: string, body: string, link: string) {
  db.notifications.unshift({ id: newId(), user_id, title, body, link, read_at: null, created_at: now() })
}

/* ---------------- relations for embedded selects ---------------- */
type Rel = { table: string; local: string; foreign: string; many?: boolean }
const REL: Record<string, Record<string, Rel>> = {
  reading_submissions: {
    books: { table: 'books', local: 'book_id', foreign: 'id' },
    profiles: { table: 'profiles', local: 'reader_id', foreign: 'id' },
    judge_assignments: { table: 'judge_assignments', local: 'id', foreign: 'submission_id', many: true },
    evaluations: { table: 'evaluations', local: 'id', foreign: 'submission_id', many: true },
    assessments: { table: 'assessments', local: 'id', foreign: 'submission_id', many: true },
  },
  books: { reading_categories: { table: 'reading_categories', local: 'category_id', foreign: 'id' } },
  reader_book_activity: { books: { table: 'books', local: 'book_id', foreign: 'id' } },
  assessments: { reading_submissions: { table: 'reading_submissions', local: 'submission_id', foreign: 'id' } },
  judge_assignments: { judges: { table: 'judges', local: 'judge_id', foreign: 'user_id' } },
  audit_logs: { profiles: { table: 'profiles', local: 'actor_id', foreign: 'id' } },
}

/** Parses "a, b, rel(x, rel2(y))" into the list of embedded relations with their own sub-selects. */
function parseEmbeds(sel: string): { name: string; sub: string }[] {
  const out: { name: string; sub: string }[] = []
  let depth = 0, start = 0
  const parts: string[] = []
  for (let i = 0; i < sel.length; i++) {
    if (sel[i] === '(') depth++
    else if (sel[i] === ')') depth--
    else if (sel[i] === ',' && depth === 0) { parts.push(sel.slice(start, i)); start = i + 1 }
  }
  parts.push(sel.slice(start))
  for (const p of parts.map((x) => x.trim())) {
    const m = p.match(/^([a-z_]+)\((.*)\)$/s)
    if (m) out.push({ name: m[1], sub: m[2] })
  }
  return out
}
function embed(table: string, row: Row, sel: string): Row {
  const r = { ...row }
  for (const e of parseEmbeds(sel)) {
    const rel = REL[table]?.[e.name]
    if (!rel) continue
    const matches = (db[rel.table] ?? []).filter((x) => x[rel.foreign] === row[rel.local]).map((x) => embed(rel.table, x, e.sub))
    r[e.name] = rel.many ? matches : matches[0] ?? null
  }
  return r
}

/** Minimal stand-in for row-level security in the demo. */
function visible(table: string, rows: Row[]): Row[] {
  if (isStaff()) return rows
  switch (table) {
    case 'books': return rows.filter((b) => b.status === 'active')
    case 'notifications': return rows.filter((x) => x.user_id === currentUser)
    case 'reading_submissions': case 'assessments': case 'reader_book_activity': return rows.filter((x) => x.reader_id === currentUser)
    case 'profiles': return rows.filter((x) => x.id === currentUser)
    case 'assessment_questions': case 'audit_logs': case 'assessment_answers': case 'book_files': return []
    default: return rows
  }
}

/* ---------------- query builder ---------------- */
class Query implements PromiseLike<Res> {
  private filters: ((r: Row) => boolean)[] = []
  private orders: [string, boolean][] = []
  private rangeFrom = 0
  private rangeTo = Infinity
  private sel = '*'
  private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
  private payload: any
  private mode: 'many' | 'single' | 'maybe' = 'many'
  private wantCount = false
  private head = false
  private returning = false
  constructor(private table: string) {}

  select(sel = '*', opts?: { count?: string; head?: boolean }) {
    if (this.op === 'select') { this.sel = sel; this.wantCount = !!opts?.count; this.head = !!opts?.head } else this.returning = true
    return this
  }
  insert(v: any) { this.op = 'insert'; this.payload = v; return this }
  update(v: any) { this.op = 'update'; this.payload = v; return this }
  upsert(v: any) { this.op = 'upsert'; this.payload = v; return this }
  delete() { this.op = 'delete'; return this }
  eq(c: string, v: any) { this.filters.push((r) => r[c] === v); return this }
  neq(c: string, v: any) { this.filters.push((r) => r[c] !== v); return this }
  in(c: string, v: any[]) { this.filters.push((r) => v.includes(r[c])); return this }
  is(c: string, v: any) { this.filters.push((r) => (r[c] ?? null) === v); return this }
  ilike(c: string, p: string) { const re = new RegExp(p.replace(/%/g, '.*'), 'i'); this.filters.push((r) => re.test(r[c] ?? '')); return this }
  order(c: string, o?: { ascending?: boolean }) { this.orders.push([c, o?.ascending ?? true]); return this }
  range(a: number, b: number) { this.rangeFrom = a; this.rangeTo = b; return this }
  limit(n: number) { this.rangeTo = this.rangeFrom + n - 1; return this }
  single() { this.mode = 'single'; return this }
  maybeSingle() { this.mode = 'maybe'; return this }

  then<A, B>(res?: ((v: Res) => A | PromiseLike<A>) | null, rej?: ((e: any) => B | PromiseLike<B>) | null) {
    return new Promise<Res>((r) => setTimeout(() => r(this.run()), 120)).then(res, rej)
  }

  private match(rows: Row[]) { return rows.filter((r) => this.filters.every((f) => f(r))) }
  private shape(rows: Row[]): Res {
    if (this.mode === 'single') return rows.length === 1 ? ok(rows[0]) : fail('JSON object requested, multiple (or no) rows returned', 'PGRST116')
    if (this.mode === 'maybe') return ok(rows[0] ?? null)
    return ok(rows)
  }

  private run(): Res {
    const all = db[this.table]
    if (!all) return fail('relation does not exist')
    if (!currentUser && !['reading_categories', 'system_settings'].includes(this.table)) return ok(this.mode === 'many' ? [] : null)

    if (this.op === 'select') {
      let rows = this.match(visible(this.table, all))
      for (const [c, asc] of [...this.orders].reverse()) {
        rows = [...rows].sort((a, b) => ((a[c] ?? '') > (b[c] ?? '') ? 1 : (a[c] ?? '') < (b[c] ?? '') ? -1 : 0) * (asc ? 1 : -1))
      }
      const count = rows.length
      if (this.head) return ok(null, count)
      rows = rows.slice(this.rangeFrom, this.rangeTo + 1).map((r) => embed(this.table, r, this.sel))
      return { ...this.shape(rows), count: this.wantCount ? count : null }
    }

    if (this.op === 'insert' || this.op === 'upsert') {
      const items = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((v: Row) => ({ ...v }))
      const out: Row[] = []
      for (const v of items) {
        if (this.op === 'upsert') {
          const pk = this.table === 'system_settings' ? 'key' : 'id'
          const ex = all.find((r) => r[pk] === v[pk])
          if (ex) { Object.assign(ex, v); out.push(ex); continue }
        }
        if (this.table === 'reading_submissions') {
          if (all.some((r) => r.reader_id === v.reader_id && r.book_id === v.book_id)) return fail('duplicate key', '23505')
          Object.assign(v, { status: 'draft', reference: null, revision_count: 0, submitted_at: null, decided_at: null })
        }
        const row: Row = { id: newId(), created_at: now(), updated_at: now(), ...v }
        if (this.table === 'books') audit('books.insert', 'books', row.id, { title: row.title })
        all.push(row)
        out.push(row)
      }
      save()
      return this.returning ? this.shape(out) : ok(null)
    }

    const targets = this.match(visible(this.table, all))
    if (this.op === 'update') {
      if (this.table === 'reading_submissions' && targets.some((t) => !isStaff() && !['draft', 'revision_required'].includes(t.status))) return fail('NOT_ALLOWED')
      for (const t of targets) Object.assign(t, this.payload, 'updated_at' in t ? { updated_at: now() } : {})
      if (['books', 'reading_categories', 'assessment_questions', 'system_settings', 'evaluation_criteria'].includes(this.table) && targets.length)
        audit(`${this.table}.update`, this.table, targets[0].id ?? targets[0].key, { title: targets[0].title })
      save()
      return this.returning ? this.shape(targets) : ok(null)
    }
    // delete
    db[this.table] = all.filter((r) => !targets.includes(r))
    save()
    return this.returning ? ok(targets) : ok(null)
  }
}

/* ---------------- server functions ---------------- */
const pick = (t: string, id: string): Row => db[t].find((r) => r.id === id)!
const bookOf = (s: Row) => db.books.find((b) => b.id === s.book_id)!
const catOf = (b: Row) => db.reading_categories.find((c) => c.id === b.category_id)!

function finalize(a: Row, auto: boolean) {
  if (a.status !== 'in_progress') return
  let score = 0, max = 0
  for (const qid of a.question_ids) {
    const q = pick('assessment_questions', qid)
    if (!q || q.question_type === 'short_answer') continue
    max += q.points
    const ans = db.assessment_answers.find((x) => x.assessment_id === a.id && x.question_id === qid)
    if (ans) { ans.is_correct = ans.answer === q.correct_answer; ans.points_awarded = ans.is_correct ? q.points : 0; score += ans.points_awarded }
  }
  Object.assign(a, { status: auto ? 'expired' : 'completed', submitted_at: auto ? a.deadline_at : now(), auto_submitted: auto, score, max_score: max })
  const s = pick('reading_submissions', a.submission_id)
  if (s?.status === 'submitted') s.status = 'awaiting_assignment'
  audit('assessment.completed', 'assessment', a.id)
  notify(a.reader_id, 'اكتمل التقييم المعرفي', 'تم استلام إجاباتك ووضع سجلّك في قائمة التحكيم.', `/app/passport/${a.submission_id}`)
}
const expired = (a: Row) => Date.now() > new Date(a.deadline_at).getTime() + 10_000

function getAssessment(id: string) {
  const a = db.assessments.find((x) => x.id === id && x.reader_id === currentUser)
  if (!a) throw new Error('NOT_FOUND')
  if (a.status === 'in_progress' && expired(a)) finalize(a, true)
  const showScore = !!setting('show_score_to_reader'), showAns = !!setting('show_answers_to_reader')
  const done = a.status !== 'in_progress'
  return {
    ...a, server_now: now(), book_title: bookOf(pick('reading_submissions', a.submission_id)).title,
    score: done && showScore ? a.score : null, max_score: done && showScore ? a.max_score : null,
    questions: a.question_ids.map((qid: string) => {
      const q = pick('assessment_questions', qid)
      const ans = db.assessment_answers.find((x) => x.assessment_id === a.id && x.question_id === qid)
      return { id: q.id, type: q.question_type, prompt: q.prompt, options: q.options, points: q.points, answer: ans?.answer ?? null,
        is_correct: done && showAns ? ans?.is_correct ?? null : null, correct_answer: done && showAns ? q.correct_answer : null }
    }),
  }
}

const RPC: Record<string, (a: any) => any> = {
  my_roles: () => roles(),
  log_session_event: ({ _event }) => { audit(`auth.${_event}`, 'profile', currentUser) },
  record_book_event: ({ _book, _type }) => {
    const exists = db.reader_book_activity.some((x) => x.reader_id === currentUser && x.book_id === _book && x.activity_type === _type
      && (_type === 'started' || _type === 'finished' || Date.now() - new Date(x.created_at).getTime() < 600_000))
    if (!exists) db.reader_book_activity.unshift({ id: newId(), reader_id: currentUser, book_id: _book, activity_type: _type, created_at: now() })
  },
  request_book_download: ({ _book }) => {
    const f = db.book_files.find((x) => x.book_id === _book && x.is_current)
    if (!f) throw new Error('FILE_UNAVAILABLE')
    db.reader_book_activity.unshift({ id: newId(), reader_id: currentUser, book_id: _book, activity_type: 'downloaded', created_at: now() })
    audit('book.downloaded', 'book', _book)
    return f.storage_path
  },
  submit_reading: ({ _submission }) => {
    const s = db.reading_submissions.find((x) => x.id === _submission && x.reader_id === currentUser)
    if (!s) throw new Error('NOT_FOUND')
    if (!['draft', 'revision_required'].includes(s.status)) throw new Error('INVALID_STATUS')
    const min: Row = { book_description: 30, summary: 150, main_ideas: 50, learnings: 50, personal_analysis: 50, practical_applications: 50 }
    if (Object.keys(min).some((k) => (s[k] ?? '').trim().length < min[k])) throw new Error('INCOMPLETE_SUBMISSION')
    if (s.status === 'revision_required') s.revision_count++
    s.reference ??= `BTB-2026-${String(100 + db.reading_submissions.filter((x) => x.reference).length).padStart(6, '0')}`
    Object.assign(s, { status: 'submitted', submitted_at: now(), decided_at: null })
    db.submission_versions ??= []
    const vn = db.submission_versions.filter((v) => v.submission_id === s.id).length + 1
    db.submission_versions.push({ id: newId(), submission_id: s.id, version_no: vn, submitted_at: now(),
      ...Object.fromEntries(Object.keys(min).map((k) => [k, s[k]])) })
    audit('submission.submitted', 'submission', s.id, { reference: s.reference })
    return { reference: s.reference }
  },
  start_assessment: ({ _submission }) => {
    const s = db.reading_submissions.find((x) => x.id === _submission && x.reader_id === currentUser)
    if (!s) throw new Error('NOT_FOUND')
    const open = db.assessments.find((a) => a.submission_id === s.id && a.status === 'in_progress')
    if (open) { if (expired(open)) { finalize(open, true); return { assessment_id: open.id, finished: true } } return { assessment_id: open.id } }
    if (s.status !== 'submitted') throw new Error('INVALID_STATUS')
    const attempts = db.assessments.filter((a) => a.submission_id === s.id).length
    if (attempts >= Number(setting('max_attempts') ?? 1)) { s.status = 'awaiting_assignment'; return { skipped: true, reason: 'attempts_exhausted' } }
    const qs = db.assessment_questions.filter((q) => q.book_id === s.book_id && q.is_active).sort(() => Math.random() - 0.5).slice(0, Number(setting('questions_per_assessment') ?? 5))
    if (!qs.length) { s.status = 'awaiting_assignment'; return { skipped: true, reason: 'no_questions' } }
    const a = { id: newId(), submission_id: s.id, reader_id: currentUser, attempt_no: attempts + 1, question_ids: qs.map((q) => q.id),
      started_at: now(), deadline_at: new Date(Date.now() + Number(setting('assessment_duration_minutes') ?? 10) * 60_000).toISOString(),
      submitted_at: null, auto_submitted: false, score: null, max_score: null, status: 'in_progress' }
    db.assessments.push(a)
    audit('assessment.started', 'assessment', a.id)
    return { assessment_id: a.id }
  },
  get_assessment: ({ _assessment }) => getAssessment(_assessment),
  save_assessment_answer: ({ _assessment, _question, _answer }) => {
    const a = db.assessments.find((x) => x.id === _assessment && x.reader_id === currentUser)
    if (!a) throw new Error('NOT_FOUND')
    if (a.status !== 'in_progress' || expired(a)) throw new Error('ASSESSMENT_CLOSED')
    const ex = db.assessment_answers.find((x) => x.assessment_id === a.id && x.question_id === _question)
    if (ex) Object.assign(ex, { answer: _answer, answered_at: now() })
    else db.assessment_answers.push({ id: newId(), assessment_id: a.id, question_id: _question, answer: _answer, is_correct: null, points_awarded: null, answered_at: now() })
  },
  finish_assessment: ({ _assessment }) => {
    const a = db.assessments.find((x) => x.id === _assessment && x.reader_id === currentUser)
    if (!a) throw new Error('NOT_FOUND')
    if (a.status === 'in_progress') finalize(a, expired(a))
    return getAssessment(_assessment)
  },
  reader_submission_results: ({ _submission }) => {
    if (!db.reading_submissions.some((x) => x.id === _submission && x.reader_id === currentUser)) throw new Error('NOT_FOUND')
    const show = !!setting('show_score_to_reader')
    return {
      assessments: db.assessments.filter((a) => a.submission_id === _submission).map((a) => ({ ...a, score: show ? a.score : null, max_score: show ? a.max_score : null })),
      evaluations: db.evaluations.filter((e) => e.submission_id === _submission).sort((a, b) => b.finalized_at.localeCompare(a.finalized_at))
        .map((e) => ({ decision: e.decision, total_score: show ? e.total_score : null, max_total: show ? e.max_total : null, scores: show ? e.scores : null, notes_to_reader: e.notes_to_reader, finalized_at: e.finalized_at })),
    }
  },

  judge_list_assignments: () => {
    if (!has('judge')) throw new Error('NOT_ALLOWED')
    return db.judge_assignments.filter((a) => a.judge_id === currentUser && a.status !== 'reassigned').map((a) => {
      const s = pick('reading_submissions', a.submission_id), b = bookOf(s), e = db.evaluations.find((x) => x.assignment_id === a.id)
      return { assignment_id: a.id, reference: s.reference, book_title: b.title, category_name: catOf(b).name_ar, status: a.status, assigned_at: a.assigned_at,
        due_at: a.due_at, revision_count: s.revision_count, decision: e?.decision ?? null, total_score: e?.total_score ?? null, max_total: e?.max_total ?? null, finalized_at: e?.finalized_at ?? null }
    }).sort((x, y) => Number(y.status === 'assigned') - Number(x.status === 'assigned'))
  },
  judge_get_submission: ({ _assignment }) => {
    const a = db.judge_assignments.find((x) => x.id === _assignment && x.judge_id === currentUser && x.status !== 'reassigned')
    if (!a || !has('judge')) throw new Error('NOT_FOUND')
    const s = pick('reading_submissions', a.submission_id), b = bookOf(s)
    const last = db.assessments.filter((x) => x.submission_id === s.id && x.status !== 'in_progress').sort((x, y) => y.attempt_no - x.attempt_no)[0]
    const e = db.evaluations.find((x) => x.assignment_id === a.id)
    // Anonymous by construction: no identity field is copied.
    return {
      assignment_id: a.id, assignment_status: a.status, due_at: a.due_at, reference: s.reference, submitted_at: s.submitted_at, revision_count: s.revision_count,
      book: { title: b.title, author: b.author, page_count: b.page_count, category: catOf(b).name_ar },
      book_description: s.book_description, summary: s.summary, main_ideas: s.main_ideas, learnings: s.learnings,
      personal_analysis: s.personal_analysis, practical_applications: s.practical_applications,
      assessment: last ? { score: last.score, max_score: last.max_score, auto_submitted: last.auto_submitted,
        short_answers: db.assessment_answers.filter((x) => x.assessment_id === last.id).map((x) => ({ q: pick('assessment_questions', x.question_id), x }))
          .filter(({ q }) => q?.question_type === 'short_answer').map(({ q, x }) => ({ prompt: q.prompt, answer: x.answer })) } : null,
      previous_version: (() => {
        const vs = (db.submission_versions ?? []).filter((v) => v.submission_id === s.id).sort((x, y) => y.version_no - x.version_no)
        return vs[1] ? { ...vs[1], id: undefined, submission_id: undefined, version_no: undefined } : null
      })(),
      previous_feedback: db.evaluations.filter((x) => x.submission_id === s.id && x.assignment_id !== a.id).map((x) => ({ decision: x.decision, notes_to_reader: x.notes_to_reader, finalized_at: x.finalized_at })),
      criteria: db.evaluation_criteria.filter((c) => c.is_active).sort((x, y) => x.sort_order - y.sort_order).map(({ key, label_ar, max_score }) => ({ key, label_ar, max_score })),
      evaluation: e ? { ...e, judge_id: undefined, submission_id: undefined } : null,
    }
  },
  judge_submit_evaluation: ({ _assignment, _scores, _decision, _notes_to_reader, _private_notes }) => {
    const a = db.judge_assignments.find((x) => x.id === _assignment && x.judge_id === currentUser && x.status === 'assigned')
    if (!a) throw new Error('NOT_FOUND')
    if (_decision !== 'approved' && (_notes_to_reader ?? '').trim().length < 10) throw new Error('NOTES_REQUIRED')
    const crit = db.evaluation_criteria.filter((c) => c.is_active)
    const scores = crit.map((c) => {
      const v = Number(_scores[c.key]); if (isNaN(v) || v < 0 || v > c.max_score) throw new Error('INVALID_SCORE')
      return { criterion_key: c.key, label_ar: c.label_ar, max_score: c.max_score, score: v }
    })
    const total = scores.reduce((x, y) => x + y.score, 0), max = crit.reduce((x, c) => x + c.max_score, 0)
    db.evaluations.push({ id: newId(), assignment_id: a.id, submission_id: a.submission_id, judge_id: currentUser, scores, total_score: total, max_total: max,
      decision: _decision, notes_to_reader: _notes_to_reader || null, private_notes: _private_notes || null, finalized_at: now() })
    a.status = 'completed'
    const s = pick('reading_submissions', a.submission_id)
    Object.assign(s, { status: _decision, decided_at: now() })
    audit('evaluation.finalized', 'submission', s.id, { decision: _decision, total })
    notify(s.reader_id, _decision === 'approved' ? 'تم اعتماد سجلّك القرائي' : _decision === 'rejected' ? 'صدر قرار التحكيم على سجلّك القرائي' : 'مطلوب تعديل على سجلّك القرائي',
      'اطّلع على نتيجة التحكيم والملاحظات.', `/app/passport/${s.id}`)
    return { total, max_total: max }
  },

  assign_submission: ({ _submission, _judge, _due }) => {
    if (!isStaff()) throw new Error('NOT_ALLOWED')
    const s = pick('reading_submissions', _submission)
    if (!s || !['awaiting_assignment', 'under_evaluation'].includes(s.status)) throw new Error('INVALID_STATUS')
    db.judge_assignments.filter((a) => a.submission_id === s.id && a.status === 'assigned').forEach((a) => { a.status = 'reassigned' })
    const id = newId()
    db.judge_assignments.push({ id, submission_id: s.id, judge_id: _judge, assigned_by: currentUser, assigned_at: now(),
      due_at: _due ?? new Date(Date.now() + Number(setting('evaluation_due_days') ?? 7) * 86_400_000).toISOString(), status: 'assigned' })
    s.status = 'under_evaluation'
    audit('submission.assigned', 'submission', s.id)
    notify(_judge, 'سجلّ جديد بانتظار التحكيم', 'أُسند إليك سجلّ قرائي جديد.', `/judge/review/${id}`)
    return id
  },
  admin_overview: () => {
    if (!isStaff()) throw new Error('NOT_ALLOWED')
    const S = db.reading_submissions, c = (st: string) => S.filter((s) => s.status === st).length
    const readerIds = db.user_roles.filter((r) => r.role === 'reader').map((r) => r.user_id)
    return {
      readers_total: readerIds.length,
      readers_active_30d: db.profiles.filter((p) => readerIds.includes(p.id) && p.last_activity_at && Date.now() - new Date(p.last_activity_at).getTime() < 30 * 86_400_000).length,
      books_active: db.books.filter((b) => b.status === 'active').length,
      downloads_total: db.reader_book_activity.filter((a) => a.activity_type === 'downloaded').length,
      submissions_total: S.filter((s) => s.status !== 'draft').length, drafts: c('draft'), approved: c('approved'), rejected: c('rejected'),
      revision_required: c('revision_required'), awaiting_assignment: c('awaiting_assignment'), under_evaluation: c('under_evaluation'), in_assessment: c('submitted'),
      assignments_completed: db.judge_assignments.filter((a) => a.status === 'completed').length,
      assignments_open: db.judge_assignments.filter((a) => a.status === 'assigned').length,
      assignments_overdue: db.judge_assignments.filter((a) => a.status === 'assigned' && a.due_at && new Date(a.due_at) < new Date()).length,
      categories: db.reading_categories.map((cat) => {
        const ids = db.books.filter((b) => b.category_id === cat.id).map((b) => b.id)
        return { id: cat.id, name_ar: cat.name_ar, capacity: cat.capacity, books: db.books.filter((b) => b.category_id === cat.id && b.status === 'active').length,
          submissions: S.filter((s) => ids.includes(s.book_id) && s.status !== 'draft').length, approved: S.filter((s) => ids.includes(s.book_id) && s.status === 'approved').length }
      }),
    }
  },
  admin_readers: ({ _search, _active, _limit = 25, _offset = 0 }) => {
    if (!isStaff()) throw new Error('NOT_ALLOWED')
    const ids = db.user_roles.filter((r) => r.role === 'reader').map((r) => r.user_id)
    const q = (_search ?? '').toLowerCase()
    const rows = db.profiles.filter((p) => ids.includes(p.id) && (_active == null || p.is_active === _active)
      && (!q || [p.full_name, p.institutional_number, p.department].some((v) => (v ?? '').toLowerCase().includes(q))))
    return rows.slice(_offset, _offset + _limit).map((p) => {
      const mine = db.reading_submissions.filter((s) => s.reader_id === p.id)
      return { ...p, approved: mine.filter((s) => s.status === 'approved').length,
        pending: mine.filter((s) => ['submitted', 'awaiting_assignment', 'under_evaluation'].includes(s.status)).length,
        submitted: mine.filter((s) => s.status !== 'draft').length,
        downloads: db.reader_book_activity.filter((a) => a.reader_id === p.id && a.activity_type === 'downloaded').length, total_count: rows.length }
    })
  },
  admin_judge_workload: () => {
    if (!isStaff()) throw new Error('NOT_ALLOWED')
    return db.judges.map((j) => {
      const p = db.profiles.find((x) => x.id === j.user_id)!, A = db.judge_assignments.filter((a) => a.judge_id === j.user_id)
      const done = A.filter((a) => a.status === 'completed')
      const hours = done.map((a) => { const e = db.evaluations.find((x) => x.assignment_id === a.id); return e ? (new Date(e.finalized_at).getTime() - new Date(a.assigned_at).getTime()) / 3_600_000 : null }).filter((x): x is number => x != null)
      return { user_id: j.user_id, display_code: j.display_code, full_name: p.full_name, email: p.email, specialization: j.specialization, is_active: j.is_active && p.is_active,
        max_load: j.max_load, open_count: A.filter((a) => a.status === 'assigned').length, completed_count: done.length,
        overdue_count: A.filter((a) => a.status === 'assigned' && a.due_at && new Date(a.due_at) < new Date()).length,
        avg_hours_to_complete: hours.length ? Math.round((hours.reduce((x, y) => x + y, 0) / hours.length) * 10) / 10 : null }
    })
  },
  admin_set_user_active: ({ _user, _active }) => {
    if (!isStaff()) throw new Error('NOT_ALLOWED')
    if (_user === currentUser) throw new Error('CANNOT_CHANGE_SELF')
    pick('profiles', _user).is_active = _active
    audit(_active ? 'account.activated' : 'account.deactivated', 'profile', _user)
  },
  super_admin_users: ({ _search }) => {
    if (!has('super_admin')) throw new Error('NOT_ALLOWED')
    const q = (_search ?? '').toLowerCase()
    return db.profiles.filter((p) => !q || p.full_name.toLowerCase().includes(q) || p.email.includes(q))
      .map((p) => ({ id: p.id, full_name: p.full_name, email: p.email, is_active: p.is_active, roles: roles(p.id), created_at: p.created_at }))
  },
  super_admin_set_role: ({ _user, _role, _grant }) => {
    if (!has('super_admin')) throw new Error('NOT_ALLOWED')
    if (_user === currentUser) throw new Error('CANNOT_CHANGE_SELF')
    if (_grant) {
      if (!roles(_user).includes(_role)) db.user_roles.push({ user_id: _user, role: _role, created_at: now() })
      if (_role === 'judge' && !db.judges.some((j) => j.user_id === _user)) db.judges.push({ user_id: _user, display_code: 'J-' + _user.slice(-6).toUpperCase(), specialization: null, max_load: 10, is_active: true, created_at: now() })
    } else db.user_roles = db.user_roles.filter((r) => !(r.user_id === _user && r.role === _role))
    audit(_grant ? 'role.granted' : 'role.revoked', 'profile', _user, { role: _role })
  },
}

/* ---------------- client facade ---------------- */
export const demoClient = {
  from: (table: string) => new Query(table),
  rpc: async (fn: string, args: Record<string, unknown> = {}): Promise<Res> => {
    await new Promise((r) => setTimeout(r, 150))
    const f = RPC[fn]
    if (!f) return fail(`function ${fn} not available in demo`)
    try { const data = f(args) ?? null; save(); return ok(data) } catch (e) { return fail((e as Error).message) }
  },
  auth: {
    getSession: async () => ({ data: { session: session() }, error: null }),
    onAuthStateChange: (cb: (event: string, session: any) => void) => {
      listeners.add(cb)
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }
    },
    signInWithPassword: async () => ({ data: { user: null, session: null }, error: { message: 'DEMO_USE_BUTTONS' } }),
    signUp: async () => ({ data: { user: null, session: null }, error: { message: 'DEMO_USE_BUTTONS' } }),
    signOut: async () => { currentUser = null; sessionStorage.removeItem(SESSION_KEY); emit('SIGNED_OUT'); return { error: null } },
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    updateUser: async () => ({ data: {}, error: null }),
  },
  storage: {
    from: (bucket: string) => ({
      getPublicUrl: (path: string) => ({ data: { publicUrl: covers.get(path) ?? '' } }),
      createSignedUrl: async () => ({ data: { signedUrl: demoPdfUrl() }, error: null }),
      upload: async (path: string, file: File) => { if (bucket === 'covers') covers.set(path, URL.createObjectURL(file)); return { data: { path }, error: null } },
      remove: async () => ({ data: [], error: null }),
    }),
  },
  functions: {
    invoke: async (_name: string, { body }: { body: Row }) => {
      if (!isStaff()) return { data: null, error: { message: 'FORBIDDEN' } }
      const id = newId()
      db.profiles.push({ id, full_name: body.full_name, institutional_number: null, department: null, email: body.email, phone: null, locale: 'ar', is_active: true, last_activity_at: null, created_at: now(), updated_at: now() })
      db.user_roles.push({ user_id: id, role: body.role, created_at: now() })
      if (body.role === 'judge') db.judges.push({ user_id: id, display_code: 'J-' + id.slice(0, 6).toUpperCase(), specialization: body.specialization || null, max_load: 10, is_active: true, created_at: now() })
      audit('account.provisioned', 'profile', id, { role: body.role })
      save()
      return { data: { id }, error: null }
    },
  },
}

const covers = new Map<string, string>()
let pdfUrl: string | null = null
function demoPdfUrl() {
  if (pdfUrl) return pdfUrl
  const pdf = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 60>>stream\nBT /F1 18 Tf 40 100 Td (Demo file - MTC Beyond the Book) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'
  pdfUrl = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }))
  return pdfUrl
}
