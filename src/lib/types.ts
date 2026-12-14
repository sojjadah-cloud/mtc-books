export type AppRole = 'reader' | 'judge' | 'admin' | 'super_admin'
export type BookStatus = 'active' | 'inactive' | 'archived'
export type SubmissionStatus =
  | 'draft' | 'submitted' | 'awaiting_assignment' | 'under_evaluation'
  | 'approved' | 'rejected' | 'revision_required'
export type QuestionType = 'mcq' | 'true_false' | 'short_answer'
export type Decision = 'approved' | 'rejected' | 'revision_required'

export interface Profile {
  id: string
  full_name: string
  institutional_number: string | null
  department: string | null
  email: string
  phone: string | null
  locale: 'ar' | 'en'
  is_active: boolean
  last_activity_at: string | null
  created_at: string
}

export interface Category {
  id: string
  slug: string
  name_ar: string
  name_en: string
  description_ar: string | null
  description_en: string | null
  capacity: number
  sort_order: number
  is_active: boolean
}

export interface Book {
  id: string
  category_id: string
  title: string
  author: string
  description: string | null
  topics: string[]
  page_count: number | null
  cover_path: string | null
  status: BookStatus
  created_at: string
}

export interface BookFile {
  id: string
  book_id: string
  storage_path: string
  file_name: string
  size_bytes: number
  is_current: boolean
  created_at: string
}

export interface Submission {
  id: string
  reference: string | null
  passport_id: string
  reader_id: string
  book_id: string
  book_description: string
  summary: string
  main_ideas: string
  learnings: string
  personal_analysis: string
  practical_applications: string
  status: SubmissionStatus
  revision_count: number
  submitted_at: string | null
  decided_at: string | null
  created_at: string
  updated_at: string
}

export interface Question {
  id: string
  book_id: string
  question_type: QuestionType
  prompt: string
  options: string[]
  correct_answer: string | null
  points: number
  is_active: boolean
}

export interface Criterion {
  id: string
  key: string
  label_ar: string
  label_en: string
  max_score: number
  sort_order: number
  is_active: boolean
}

export interface Notification {
  id: string
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}
