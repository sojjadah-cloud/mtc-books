/**
 * DEMO DATA — used only when no Supabase project is configured.
 * Every name, book and record here is fictional sample content for previewing the UI.
 * It is never sent anywhere and never mixed with real data.
 */
export type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
export type DB = Record<string, Row[]>

export const DEMO_USERS = {
  reader: '00000000-0000-4000-8000-000000000001',
  judge: '00000000-0000-4000-8000-000000000002',
  admin: '00000000-0000-4000-8000-000000000003',
}

const day = 86_400_000
const ago = (d: number, h = 0) => new Date(Date.now() - d * day - h * 3_600_000).toISOString()
const ahead = (d: number) => new Date(Date.now() + d * day).toISOString()
let n = 0
const uid = () => `00000000-0000-4000-9000-${String(++n).padStart(12, '0')}`

export function seed(): DB {
  n = 0
  const categories = [
    ['literature-culture', 'الأدب والثقافة', 'Literature & Culture', 'أعمال أدبية وفكرية توسّع أفق القارئ وتعمّق صلته باللغة والثقافة.'],
    ['science-technology', 'العلوم والتكنولوجيا', 'Science & Technology', 'كتب تشرح المفاهيم العلمية والتقنية وأثرها في المستقبل.'],
    ['leadership-strategy', 'القيادة والاستراتيجية', 'Leadership & Strategy', 'مبادئ القيادة واتخاذ القرار والتفكير الاستراتيجي.'],
    ['personal-development', 'تطوير الذات', 'Personal Development', 'مهارات التعلّم والانضباط وبناء العادات والتفكير الناقد.'],
    ['omani-history-identity', 'التاريخ والهوية العُمانية', 'Omani History & Identity', 'تاريخ سلطنة عُمان وتراثها وهويتها الوطنية.'],
    ['economics-entrepreneurship', 'الاقتصاد وريادة الأعمال', 'Economics & Entrepreneurship', 'أساسيات الاقتصاد والابتكار وريادة الأعمال.'],
  ].map(([slug, name_ar, name_en, description_ar], i) => ({
    id: uid(), slug, name_ar, name_en, description_ar, description_en: null, capacity: 6, sort_order: i + 1, is_active: true,
    created_at: ago(60), updated_at: ago(60),
  }))

  const titles: [number, string, string][] = [
    [0, 'أصوات من الصحراء', 'مؤلف تجريبي'], [0, 'ظلال المدن القديمة', 'مؤلفة تجريبية'], [0, 'رسائل البحر', 'مؤلف تجريبي'],
    [1, 'مدخل إلى الذكاء الاصطناعي', 'مؤلف تجريبي'], [1, 'هندسة الأنظمة ببساطة', 'مؤلفة تجريبية'], [1, 'الطاقة والمستقبل', 'مؤلف تجريبي'],
    [2, 'فن القيادة الميدانية', 'مؤلف تجريبي'], [2, 'التفكير الاستراتيجي', 'مؤلفة تجريبية'], [2, 'صناعة القرار تحت الضغط', 'مؤلف تجريبي'],
    [3, 'عادات المتعلّم الفعّال', 'مؤلفة تجريبية'], [3, 'إدارة الوقت والانضباط', 'مؤلف تجريبي'],
    [4, 'صفحات من تاريخ عُمان البحري', 'مؤلف تجريبي'], [4, 'الحصون والقلاع العُمانية', 'مؤلفة تجريبية'],
    [5, 'أساسيات الاقتصاد', 'مؤلف تجريبي'], [5, 'من الفكرة إلى المشروع', 'مؤلفة تجريبية'],
  ]
  const books = titles.map(([c, title, author], i) => ({
    id: uid(), category_id: categories[c].id, title, author,
    description: 'هذا وصف نموذجي لكتاب تجريبي يُستخدم لعرض شكل صفحة الكتاب. في التشغيل الفعلي تُضاف الكتب المعتمدة وبياناتها من قِبل إدارة المنصة.',
    topics: ['موضوع أول', 'موضوع ثانٍ', 'موضوع ثالث'], page_count: 140 + i * 17, cover_path: null,
    status: i === 14 ? 'inactive' : 'active', created_by: DEMO_USERS.admin, created_at: ago(50), updated_at: ago(50),
  }))
  const book_files = books.filter((b) => b.status === 'active').map((b) => ({
    id: uid(), book_id: b.id, storage_path: `${b.id}/demo.pdf`, file_name: `${b.title}.pdf`, size_bytes: 2_400_000,
    mime_type: 'application/pdf', is_current: true, uploaded_by: DEMO_USERS.admin, created_at: ago(50),
  }))

  const assessment_questions = books.slice(0, 9).flatMap((b) => [
    { question_type: 'mcq', prompt: `ما الفكرة المحورية في كتاب «${b.title}»؟`, options: ['الفكرة الأولى', 'الفكرة الثانية (الصحيحة)', 'الفكرة الثالثة', 'الفكرة الرابعة'], correct_answer: '1', points: 2 },
    { question_type: 'true_false', prompt: 'يرى المؤلف أن التطبيق العملي أهم من الحفظ.', options: [], correct_answer: 'true', points: 1 },
    { question_type: 'mcq', prompt: 'أيّ الفصول يتناول الأمثلة التطبيقية؟', options: ['الفصل الأول', 'الفصل الثاني', 'الفصل الأخير (الصحيح)'], correct_answer: '2', points: 2 },
    { question_type: 'true_false', prompt: 'الكتاب موجّه للمتخصصين فقط.', options: [], correct_answer: 'false', points: 1 },
    { question_type: 'short_answer', prompt: 'اذكر فكرة واحدة من الكتاب يمكنك تطبيقها في دراستك.', options: [], correct_answer: null, points: 2 },
  ].map((q) => ({ id: uid(), book_id: b.id, ...q, is_active: true, created_by: DEMO_USERS.admin, created_at: ago(45), updated_at: ago(45) })))

  const people: [string, string, string, string][] = [
    [DEMO_USERS.reader, 'سالم بن خالد الحارثي', 'MTC-2291', 'الهندسة البحرية'],
    [uid(), 'مريم بنت سعيد البلوشية', 'MTC-2304', 'هندسة الأنظمة'],
    [uid(), 'فهد بن علي الكندي', 'MTC-2187', 'الهندسة الجوية'],
    [uid(), 'عائشة بنت ناصر الرواحية', 'MTC-2412', 'الهندسة المدنية'],
    [uid(), 'يوسف بن حمد المعمري', 'MTC-2256', 'هندسة الأنظمة'],
    [uid(), 'ليلى بنت محمد الشكيلية', 'MTC-2333', 'الهندسة البحرية'],
  ]
  const profiles = [
    ...people.map(([id, full_name, inst, dept], i) => ({
      id, full_name, institutional_number: inst, department: dept, email: `reader${i + 1}@demo.mtc`, phone: null, locale: 'ar',
      is_active: i !== 5, last_activity_at: ago(i, 2), created_at: ago(40 - i), updated_at: ago(1),
    })),
    { id: DEMO_USERS.judge, full_name: 'د. محكّم تجريبي', institutional_number: null, department: 'لجنة التحكيم', email: 'judge@demo.mtc', phone: null, locale: 'ar', is_active: true, last_activity_at: ago(0, 5), created_at: ago(50), updated_at: ago(50) },
    { id: uid(), full_name: 'أ. محكّمة تجريبية', institutional_number: null, department: 'لجنة التحكيم', email: 'judge2@demo.mtc', phone: null, locale: 'ar', is_active: true, last_activity_at: ago(2), created_at: ago(50), updated_at: ago(50) },
    { id: DEMO_USERS.admin, full_name: 'مشرف المنصة (تجريبي)', institutional_number: null, department: 'مركز مصادر التعلم', email: 'admin@demo.mtc', phone: null, locale: 'ar', is_active: true, last_activity_at: ago(0), created_at: ago(60), updated_at: ago(60) },
  ]
  const judge2 = profiles[profiles.length - 2].id
  const user_roles = [
    ...people.map(([id]) => ({ user_id: id, role: 'reader', created_at: ago(40) })),
    { user_id: DEMO_USERS.judge, role: 'judge', created_at: ago(50) },
    { user_id: judge2, role: 'judge', created_at: ago(50) },
    { user_id: DEMO_USERS.admin, role: 'admin', created_at: ago(60) },
    { user_id: DEMO_USERS.admin, role: 'super_admin', created_at: ago(60) },
  ]
  const judges = [
    { user_id: DEMO_USERS.judge, display_code: 'J-4A71C2', specialization: 'الأدب والعلوم الإنسانية', max_load: 10, is_active: true, created_at: ago(50) },
    { user_id: judge2, display_code: 'J-9F03B8', specialization: 'العلوم والتقنية', max_load: 8, is_active: true, created_at: ago(50) },
  ]
  const reading_passports = people.map(([id], i) => ({ id: uid(), reader_id: id, passport_no: `MTC-2026-${String(i + 1).padStart(5, '0')}`, created_at: ago(40 - i) }))

  const text = {
    book_description: 'كتاب يتناول موضوعه بأسلوب واضح، موجّه للطلبة والمهتمين، ويجمع بين الأفكار النظرية والأمثلة الواقعية.',
    summary: 'يبدأ الكتاب بتمهيد يعرض المشكلة الأساسية ثم ينتقل عبر فصوله إلى بناء الفكرة خطوة بخطوة. في الفصول الأولى يشرح المؤلف المفاهيم الأساسية بلغة مبسطة، ثم يعرض في الفصول الوسطى أمثلة وحالات واقعية توضح كيف تُطبَّق هذه المفاهيم. ويختم الكتاب بخلاصة تربط بين الأفكار وتقترح طرقاً عملية للاستفادة منها في الحياة اليومية والعمل.',
    main_ideas: 'أولاً: أهمية الفهم العميق قبل التطبيق. ثانياً: التعلم المستمر بوصفه عادة يومية. ثالثاً: ربط المعرفة بالواقع العملي.',
    learnings: 'تعلمت أن تنظيم الأفكار قبل الكتابة يختصر الوقت، وأن مراجعة ما أقرأه بانتظام يرسّخ الفهم ويقلل النسيان.',
    personal_analysis: 'أتفق مع المؤلف في أغلب أفكاره، لكنني أرى أن بعض الأمثلة تحتاج إلى تحديث لتناسب الواقع الحالي، خاصة في المجال التقني.',
    practical_applications: 'سأطبّق أسلوب التلخيص المنظم في مذاكرة المقررات، وسأخصص وقتاً أسبوعياً لمراجعة ما تعلمته ومناقشته مع زملائي.',
  }
  const pR = reading_passports[0].id
  const mk = (reader: string, passport: string, book: Row, status: string, ref: number | null, extra: Row = {}) => ({
    id: uid(), reference: ref ? `BTB-2026-${String(ref).padStart(6, '0')}` : null, passport_id: passport, reader_id: reader, book_id: book.id,
    ...text, status, revision_count: 0, submitted_at: ref ? ago(20 - ref) : null, decided_at: null, created_at: ago(25), updated_at: ago(ref ? 20 - ref : 1), ...extra,
  })
  const reading_submissions = [
    mk(DEMO_USERS.reader, pR, books[6], 'approved', 1, { decided_at: ago(12) }),
    mk(DEMO_USERS.reader, pR, books[3], 'under_evaluation', 4),
    mk(DEMO_USERS.reader, pR, books[0], 'revision_required', 2, { decided_at: ago(6) }),
    mk(DEMO_USERS.reader, pR, books[9], 'draft', null, { summary: 'بدأت كتابة الملخص…', main_ideas: '', learnings: '', personal_analysis: '', practical_applications: '' }),
    mk(people[1][0], reading_passports[1].id, books[3], 'approved', 3, { decided_at: ago(9) }),
    mk(people[1][0], reading_passports[1].id, books[7], 'awaiting_assignment', 7),
    mk(people[2][0], reading_passports[2].id, books[1], 'under_evaluation', 5),
    mk(people[2][0], reading_passports[2].id, books[11], 'awaiting_assignment', 8),
    mk(people[3][0], reading_passports[3].id, books[4], 'rejected', 6, { decided_at: ago(4) }),
    mk(people[4][0], reading_passports[4].id, books[6], 'submitted', 9),
  ]
  const S = reading_submissions
  // S[1] is a revised record: keep its first version so the judge can compare.
  S[1].revision_count = 1
  const firstDraft = { ...text, summary: 'يتحدث الكتاب عن الذكاء الاصطناعي ويشرح بعض المفاهيم. في البداية يعرّف المؤلف المجال، ثم يذكر أمثلة، ثم يختم بخلاصة عامة عن المستقبل وأهمية التعلم المستمر في هذا المجال الذي يتغير بسرعة كبيرة كل عام.', personal_analysis: 'الكتاب جيد وأنصح به، وأفكاره واضحة ومفيدة للطلبة في التخصصات التقنية.' }
  const submission_versions = [
    { id: uid(), submission_id: S[1].id, version_no: 1, submitted_at: ago(14), ...firstDraft },
    { id: uid(), submission_id: S[1].id, version_no: 2, submitted_at: ago(5), ...text },
  ]

  const assessments = [S[0], S[1], S[2], S[4], S[5], S[6], S[7], S[8]].map((s, i) => ({
    id: uid(), submission_id: s.id, reader_id: s.reader_id, attempt_no: 1, question_ids: [],
    started_at: ago(19 - i), deadline_at: ago(19 - i), submitted_at: ago(19 - i), auto_submitted: i === 3,
    score: [6, 5, 4, 6, 3, 5, 6, 2][i], max_score: 6, status: i === 3 ? 'expired' : 'completed',
  }))

  const ja = (s: Row, judge: string, status: string, assigned: number, due: string) =>
    ({ id: uid(), submission_id: s.id, judge_id: judge, assigned_by: DEMO_USERS.admin, assigned_at: ago(assigned), due_at: due, status })
  const judge_assignments = [
    ja(S[0], DEMO_USERS.judge, 'completed', 16, ago(9)),
    ja(S[1], DEMO_USERS.judge, 'assigned', 3, ahead(4)),
    ja(S[2], DEMO_USERS.judge, 'completed', 10, ago(3)),
    ja(S[4], judge2, 'completed', 14, ago(7)),
    ja(S[6], DEMO_USERS.judge, 'assigned', 9, ago(2)),
    ja(S[8], judge2, 'completed', 8, ago(1)),
  ]
  const crit = [['understanding', 'فهم الكتاب', 25], ['summary', 'جودة التلخيص', 25], ['analysis', 'التفكير الناقد والتحليل', 20], ['application', 'التطبيق العملي', 20], ['knowledge', 'التقييم المعرفي', 10]] as const
  const evaluation_criteria = crit.map(([key, label_ar, max_score], i) => ({ id: uid(), key, label_ar, label_en: key, max_score, sort_order: i + 1, is_active: true }))
  const ev = (a: Row, scores: number[], decision: string, notes: string | null, at: number) => ({
    id: uid(), assignment_id: a.id, submission_id: a.submission_id, judge_id: a.judge_id,
    scores: crit.map(([k, l, m], i) => ({ criterion_key: k, label_ar: l, max_score: m, score: scores[i] })),
    total_score: scores.reduce((x, y) => x + y, 0), max_total: 100, decision, notes_to_reader: notes, private_notes: null, finalized_at: ago(at),
  })
  const evaluations = [
    ev(judge_assignments[0], [22, 21, 17, 18, 10], 'approved', 'عمل متميز وتحليل واضح. أحسنت.', 12),
    ev(judge_assignments[2], [15, 12, 10, 9, 7], 'revision_required', 'الملخص يحتاج إلى مزيد من التفصيل في الفصول الوسطى، ووضّح أمثلة التطبيق العملي.', 6),
    ev(judge_assignments[3], [21, 20, 16, 17, 10], 'approved', 'توثيق جيد ومنظم.', 9),
    ev(judge_assignments[5], [9, 8, 6, 5, 3], 'rejected', 'المحتوى لا يعكس قراءة فعلية للكتاب، والملخص عام جداً.', 4),
  ]

  const act = (reader: string, book: Row, type: string, d: number) => ({ id: uid(), reader_id: reader, book_id: book.id, activity_type: type, created_at: ago(d) })
  const reader_book_activity = [
    act(DEMO_USERS.reader, books[6], 'downloaded', 30), act(DEMO_USERS.reader, books[6], 'started', 30),
    act(DEMO_USERS.reader, books[3], 'downloaded', 22), act(DEMO_USERS.reader, books[0], 'downloaded', 21),
    act(DEMO_USERS.reader, books[9], 'downloaded', 3), act(DEMO_USERS.reader, books[9], 'started', 3),
    act(DEMO_USERS.reader, books[12], 'downloaded', 1), act(DEMO_USERS.reader, books[12], 'started', 1),
    act(people[1][0], books[3], 'downloaded', 20), act(people[1][0], books[7], 'downloaded', 12),
    act(people[2][0], books[1], 'downloaded', 15), act(people[3][0], books[4], 'downloaded', 14),
  ]

  const notifications = [
    { id: uid(), user_id: DEMO_USERS.reader, title: 'مطلوب تعديل على سجلّك القرائي', body: 'اطّلع على نتيجة التحكيم والملاحظات.', link: `/app/passport/${S[2].id}`, read_at: null, created_at: ago(6) },
    { id: uid(), user_id: DEMO_USERS.reader, title: 'تم اعتماد سجلّك القرائي', body: 'اطّلع على نتيجة التحكيم والملاحظات.', link: `/app/passport/${S[0].id}`, read_at: ago(11), created_at: ago(12) },
    { id: uid(), user_id: DEMO_USERS.judge, title: 'سجلّ جديد بانتظار التحكيم', body: 'أُسند إليك سجلّ قرائي جديد.', link: `/judge/review/${judge_assignments[1].id}`, read_at: null, created_at: ago(3) },
  ]

  const audit_logs = [
    ['auth.login', DEMO_USERS.reader, 0.1], ['book.started', DEMO_USERS.reader, 1], ['book.downloaded', DEMO_USERS.reader, 1],
    ['evaluation.finalized', DEMO_USERS.judge, 4], ['submission.assigned', DEMO_USERS.admin, 3], ['assessment.completed', people[1][0], 7],
    ['submission.submitted', people[1][0], 7], ['books.update', DEMO_USERS.admin, 8], ['auth.registered', people[4][0], 36],
  ].map(([action, actor, d], i) => ({ id: 100 - i, actor_id: actor, action, entity_type: null, entity_id: null, metadata: {}, created_at: ago(d as number) }))

  const system_settings = [
    ['registration_open', true], ['assessment_duration_minutes', 10], ['questions_per_assessment', 5], ['max_attempts', 1],
    ['show_score_to_reader', true], ['show_answers_to_reader', true], ['evaluation_due_days', 7],
  ].map(([key, value]) => ({ key, value, updated_by: null, updated_at: ago(30) }))

  return {
    reading_categories: categories, books, book_files, assessment_questions, profiles, user_roles, judges, reading_passports,
    reading_submissions, assessments, assessment_answers: [], judge_assignments, evaluation_criteria, evaluations,
    submission_versions,
    reader_book_activity, notifications, audit_logs, system_settings,
  }
}
