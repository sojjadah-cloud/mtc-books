import { describe, expect, it } from 'vitest'
import { diffWords } from './diff'

describe('diffWords', () => {
  it('marks added and removed words', () => {
    const parts = diffWords('الكتاب جيد جداً', 'الكتاب ممتاز جداً')
    expect(parts.filter((p) => p.kind === 'removed').map((p) => p.text.trim())).toContain('جيد')
    expect(parts.filter((p) => p.kind === 'added').map((p) => p.text.trim())).toContain('ممتاز')
  })
  it('returns a single same part for identical text', () => {
    expect(diffWords('نص واحد', 'نص واحد')).toEqual([{ text: 'نص واحد', kind: 'same' }])
  })
})
