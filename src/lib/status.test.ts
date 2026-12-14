import { describe, expect, it } from 'vitest'
import { readerBookState } from './status'
import { submissionSchema } from './validation'

describe('readerBookState', () => {
  it('download alone is never a completed book', () => {
    expect(readerBookState(null, false)).toBe('not_started')
    expect(readerBookState(null, true)).toBe('in_progress')
  })
  it('maps submission statuses to reader-facing states', () => {
    expect(readerBookState({ status: 'draft' })).toBe('in_progress')
    expect(readerBookState({ status: 'awaiting_assignment' })).toBe('submitted')
    expect(readerBookState({ status: 'under_evaluation' })).toBe('under_evaluation')
    expect(readerBookState({ status: 'approved' })).toBe('approved')
  })
})

describe('submissionSchema', () => {
  it('rejects short content (mirrors server minimums)', () => {
    const r = submissionSchema.safeParse({ book_description: 'قصير', summary: '', main_ideas: '', learnings: '', personal_analysis: '', practical_applications: '' })
    expect(r.success).toBe(false)
  })
  it('accepts complete content', () => {
    const long = (n: number) => 'أ'.repeat(n)
    const r = submissionSchema.safeParse({ book_description: long(30), summary: long(150), main_ideas: long(50), learnings: long(50), personal_analysis: long(50), practical_applications: long(50) })
    expect(r.success).toBe(true)
  })
})
