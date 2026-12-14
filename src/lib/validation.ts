import { z } from 'zod'

export const passwordSchema = z
  .string()
  .min(10, 'كلمة المرور يجب ألا تقل عن 10 أحرف')
  .max(72, 'كلمة المرور طويلة جداً')
  .regex(/[A-Za-z]/, 'يجب أن تحتوي على حرف لاتيني واحد على الأقل')
  .regex(/[0-9]/, 'يجب أن تحتوي على رقم واحد على الأقل')

export const emailSchema = z.string().trim().toLowerCase().email('أدخل بريداً إلكترونياً صحيحاً').max(254)

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'أدخل كلمة المرور'),
})

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(3, 'أدخل الاسم الكامل').max(120),
    institutional_number: z.string().trim().regex(/^[A-Za-z0-9-]{2,30}$/, 'رقم مؤسسي غير صالح (أحرف لاتينية وأرقام فقط)'),
    department: z.string().trim().min(2, 'أدخل القسم أو الجهة').max(120),
    email: emailSchema,
    password: passwordSchema,
    confirm: z.string(),
    accept: z.literal(true, { errorMap: () => ({ message: 'يجب الموافقة على الشروط وسياسة الخصوصية' }) }),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'كلمتا المرور غير متطابقتين' })

/** Minimum lengths mirror `submit_reading()` in the database — the server is the authority. */
export const SUBMISSION_FIELDS = [
  { key: 'book_description', label: 'وصف الكتاب', hint: 'عرّف بالكتاب بإيجاز: موضوعه ولمن كُتب.', min: 30, max: 3000, rows: 3 },
  { key: 'summary', label: 'ملخص الكتاب', hint: 'لخّص المحتوى بأسلوبك، مع الحفاظ على تسلسل الأفكار.', min: 150, max: 12000, rows: 9 },
  { key: 'main_ideas', label: 'الأفكار والمفاهيم الرئيسية', hint: 'اذكر أهم الأفكار التي يقوم عليها الكتاب.', min: 50, max: 8000, rows: 5 },
  { key: 'learnings', label: 'ما الذي تعلّمته', hint: 'ما المعرفة أو المهارة الجديدة التي اكتسبتها؟', min: 50, max: 8000, rows: 4 },
  { key: 'personal_analysis', label: 'التحليل الشخصي', hint: 'ناقش أفكار الكتاب: ما الذي تتفق أو تختلف معه، ولماذا؟', min: 50, max: 8000, rows: 5 },
  { key: 'practical_applications', label: 'التطبيقات العملية', hint: 'كيف يمكن تطبيق هذه المعرفة في دراستك أو عملك؟', min: 50, max: 8000, rows: 4 },
] as const

/** Writing aids shown under each field: guiding questions and a short sample opening. */
export const FIELD_GUIDE: Record<(typeof SUBMISSION_FIELDS)[number]['key'], { prompts: string[]; example: string }> = {
  book_description: {
    prompts: ['ما موضوع الكتاب في جملة واحدة؟', 'لمن كُتب هذا الكتاب؟', 'لماذا اخترته؟'],
    example: 'يتناول الكتاب … ويقدّمه بأسلوب … موجّهاً إلى …',
  },
  summary: {
    prompts: ['بماذا يبدأ الكتاب؟', 'كيف تتطور الفكرة عبر الفصول؟', 'بماذا يختم المؤلف؟'],
    example: 'يبدأ المؤلف بـ … ثم ينتقل في الفصول التالية إلى … ويختم بـ …',
  },
  main_ideas: {
    prompts: ['ما الأفكار الثلاث الأهم؟', 'ما المفهوم الذي يتكرر في الكتاب؟'],
    example: 'أولاً: … ثانياً: … ثالثاً: …',
  },
  learnings: {
    prompts: ['ما الذي لم تكن تعرفه قبل القراءة؟', 'أي فكرة غيّرت نظرتك لشيء ما؟'],
    example: 'تعلّمت أن … وكنت أظن سابقاً أن …',
  },
  personal_analysis: {
    prompts: ['ما الذي تتفق فيه مع المؤلف؟', 'ما الذي تختلف معه فيه، ولماذا؟', 'هل أقنعتك أدلّته؟'],
    example: 'أتفق مع المؤلف في … لكنني أرى أن … لأن …',
  },
  practical_applications: {
    prompts: ['أين ستطبّق ما تعلمته: في دراستك أم عملك أم حياتك؟', 'ما خطوة عملية واحدة ستبدأ بها؟'],
    example: 'سأطبّق … في … وأول خطوة سأقوم بها هي …',
  },
}

export type SubmissionFieldKey = (typeof SUBMISSION_FIELDS)[number]['key']

export const submissionSchema = z.object(
  Object.fromEntries(
    SUBMISSION_FIELDS.map((f) => [
      f.key,
      z.string().trim().min(f.min, `الحد الأدنى ${f.min} حرفاً`).max(f.max, `الحد الأعلى ${f.max} حرف`),
    ]),
  ) as Record<SubmissionFieldKey, z.ZodString>,
)
