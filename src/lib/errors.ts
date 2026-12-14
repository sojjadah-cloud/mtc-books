/** Maps server error codes (raised in SQL functions) to clear Arabic messages. */
const MESSAGES: Record<string, string> = {
  NOT_ALLOWED: 'لا تملك صلاحية تنفيذ هذا الإجراء.',
  NOT_FOUND: 'العنصر المطلوب غير موجود أو لا يمكنك الوصول إليه.',
  INVALID_STATUS: 'لا يمكن تنفيذ هذا الإجراء في الحالة الحالية للسجل.',
  INCOMPLETE_SUBMISSION: 'بعض أقسام السجل لم تستوفِ الحد الأدنى المطلوب. راجع الحقول المطلوبة.',
  ASSESSMENT_CLOSED: 'انتهى وقت التقييم، ولم يعد بالإمكان تعديل الإجابات.',
  INVALID_QUESTION: 'السؤال غير مرتبط بهذا التقييم.',
  BOOK_UNAVAILABLE: 'هذا الكتاب غير متاح حالياً.',
  FILE_UNAVAILABLE: 'لا يتوفر ملف لهذا الكتاب حالياً.',
  RATE_LIMITED: 'تجاوزت الحد المسموح من الطلبات. حاول مجدداً بعد قليل.',
  NOTES_REQUIRED: 'يجب كتابة ملاحظات واضحة للقارئ عند الرفض أو طلب التعديل.',
  INVALID_SCORE: 'تحقق من الدرجات: كل معيار يجب أن يكون بين صفر والحد الأعلى.',
  JUDGE_UNAVAILABLE: 'المحكّم غير متاح أو حسابه موقوف.',
  CANNOT_CHANGE_SELF: 'لا يمكنك تعديل صلاحيات أو حالة حسابك بنفسك.',
  EVALUATION_IMMUTABLE: 'لا يمكن تعديل تقييم معتمد.',
  REGISTRATION_CLOSED: 'التسجيل مغلق حالياً.',
  DEMO_USE_BUTTONS: 'هذا عرض تجريبي: استخدم أزرار الدخول التجريبي.',
  '23505': 'هذا السجل موجود مسبقاً.',
  '42501': 'لا تملك صلاحية تنفيذ هذا الإجراء.',
}

export function errorMessage(err: unknown): string {
  if (!err) return 'حدث خطأ غير متوقع.'
  const e = err as { message?: string; code?: string }
  const msg = e.message ?? ''
  for (const key of Object.keys(MESSAGES)) {
    if (msg.includes(key) || e.code === key) return MESSAGES[key]
  }
  if (/Invalid login credentials/i.test(msg)) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
  if (/Email not confirmed/i.test(msg)) return 'يرجى تأكيد بريدك الإلكتروني أولاً من الرسالة المرسلة إليك.'
  if (/User already registered/i.test(msg)) return 'هذا البريد مسجّل مسبقاً.'
  if (/Database error saving new user/i.test(msg)) return 'تعذّر إنشاء الحساب. قد يكون الرقم المؤسسي مسجلاً مسبقاً أو التسجيل مغلقاً.'
  if (/Password should be/i.test(msg)) return 'كلمة المرور لا تستوفي متطلبات الأمان.'
  if (/rate limit/i.test(msg)) return 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.'
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'تعذّر الاتصال بالخادم. تحقق من اتصالك بالشبكة.'
  if (/JWT|session/i.test(msg)) return 'انتهت الجلسة. يرجى تسجيل الدخول مجدداً.'
  return 'تعذّر إتمام العملية. حاول مرة أخرى.'
}
