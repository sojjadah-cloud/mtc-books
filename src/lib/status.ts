import type { SubmissionStatus, BookStatus, Decision } from './types'

export type Tone = 'neutral' | 'navy' | 'brand' | 'success' | 'warning' | 'danger'

export const SUBMISSION_STATUS: Record<SubmissionStatus, { label: string; tone: Tone }> = {
  draft: { label: 'مسودة', tone: 'neutral' },
  submitted: { label: 'بانتظار التقييم المعرفي', tone: 'brand' },
  awaiting_assignment: { label: 'في قائمة التحكيم', tone: 'warning' },
  under_evaluation: { label: 'قيد التحكيم', tone: 'navy' },
  approved: { label: 'معتمد', tone: 'success' },
  rejected: { label: 'غير معتمد', tone: 'danger' },
  revision_required: { label: 'مطلوب تعديل', tone: 'warning' },
}

/** Reader-facing book state (prompt §08). Derived from activity + submission. */
export type ReaderBookState =
  | 'not_started' | 'in_progress' | 'submitted' | 'under_evaluation'
  | 'approved' | 'rejected' | 'revision_required'

export const READER_BOOK_STATE: Record<ReaderBookState, { label: string; tone: Tone }> = {
  not_started: { label: 'لم يبدأ', tone: 'neutral' },
  in_progress: { label: 'قيد القراءة', tone: 'navy' },
  submitted: { label: 'تم الإرسال', tone: 'brand' },
  under_evaluation: { label: 'قيد التحكيم', tone: 'navy' },
  approved: { label: 'معتمد', tone: 'success' },
  rejected: { label: 'غير معتمد', tone: 'danger' },
  revision_required: { label: 'مطلوب تعديل', tone: 'warning' },
}

export function readerBookState(sub?: { status: SubmissionStatus } | null, started?: boolean): ReaderBookState {
  if (!sub) return started ? 'in_progress' : 'not_started'
  switch (sub.status) {
    case 'draft': return 'in_progress'
    case 'submitted':
    case 'awaiting_assignment': return 'submitted'
    case 'under_evaluation': return 'under_evaluation'
    default: return sub.status
  }
}

export const BOOK_STATUS: Record<BookStatus, { label: string; tone: Tone }> = {
  active: { label: 'متاح', tone: 'success' },
  inactive: { label: 'غير منشور', tone: 'neutral' },
  archived: { label: 'مؤرشف', tone: 'warning' },
}

export const DECISION: Record<Decision, { label: string; tone: Tone }> = {
  approved: { label: 'اعتماد', tone: 'success' },
  rejected: { label: 'عدم اعتماد', tone: 'danger' },
  revision_required: { label: 'طلب تعديل', tone: 'warning' },
}

export const ROLE_LABEL = {
  reader: 'قارئ',
  judge: 'محكّم',
  admin: 'مشرف',
  super_admin: 'مدير النظام',
} as const
