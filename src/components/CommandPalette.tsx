import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BookOpen, CornerDownLeft, FileText, Search, UserRound } from 'lucide-react'
import { cx } from './ui'
import { rpc, supabase, unwrap } from '@/lib/supabase'

export interface PageLink { to: string; label: string; icon: ComponentType<{ className?: string }> }
interface Result { key: string; group: string; label: string; hint?: string; to: string; icon: ComponentType<{ className?: string }> }

/** Ctrl/⌘+K quick search: pages for everyone; books, readers and record references for staff. */
export function CommandPalette({ open, onClose, pages, staff }: {
  open: boolean; onClose: () => void; pages: PageLink[]; staff: boolean
}) {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const term = q.trim()

  useEffect(() => { if (open) { setQ(''); setActive(0); requestAnimationFrame(() => input.current?.focus()) } }, [open])

  const remote = useQuery({
    queryKey: ['palette', term, staff],
    enabled: open && term.length >= 2,
    staleTime: 30_000,
    queryFn: async () => {
      const like = `%${term}%`
      const [books, readers, subs] = await Promise.all([
        supabase.from('books').select('id, title, author').ilike('title', like).limit(5),
        staff ? rpc<{ id: string; full_name: string; institutional_number: string | null }[]>('admin_readers', { _search: term, _limit: 5, _offset: 0 }) : Promise.resolve([]),
        staff ? supabase.from('reading_submissions').select('id, reference').ilike('reference', like).limit(5) : Promise.resolve({ data: [], error: null }),
      ])
      return {
        books: (unwrap(books) ?? []) as { id: string; title: string; author: string }[],
        readers,
        subs: ((unwrap(subs as never) ?? []) as { id: string; reference: string | null }[]),
      }
    },
  })

  const results = useMemo<Result[]>(() => {
    const t = term.toLowerCase()
    const out: Result[] = pages.filter((p) => !t || p.label.toLowerCase().includes(t))
      .map((p) => ({ key: 'p' + p.to, group: 'الصفحات', label: p.label, to: p.to, icon: p.icon }))
    for (const b of remote.data?.books ?? []) out.push({ key: 'b' + b.id, group: 'الكتب', label: b.title, hint: b.author, to: staff ? `/admin/books/${b.id}` : `/app/books/${b.id}`, icon: BookOpen })
    for (const r of remote.data?.readers ?? []) out.push({ key: 'r' + r.id, group: 'القرّاء', label: r.full_name, hint: r.institutional_number ?? undefined, to: `/admin/readers/${r.id}`, icon: UserRound })
    for (const s of remote.data?.subs ?? []) out.push({ key: 's' + s.id, group: 'السجلات', label: s.reference ?? '', to: `/admin/submissions?ref=${s.reference}`, icon: FileText })
    return out
  }, [term, pages, remote.data, staff])

  useEffect(() => { setActive(0) }, [term])

  if (!open) return null
  const go = (r: Result | undefined) => { if (r) { nav(r.to); onClose() } }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="بحث سريع">
      <div className="absolute inset-0 animate-fade-in bg-navy-deep/45" onClick={onClose} aria-hidden />
      <div className="relative w-full max-w-lg animate-pop-in overflow-hidden rounded-xl bg-white shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 text-subtle" aria-hidden />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={staff ? 'ابحث عن صفحة أو كتاب أو قارئ أو مرجع…' : 'ابحث عن صفحة أو كتاب…'}
            className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-subtle" aria-label="بحث"
            role="combobox" aria-expanded aria-controls="palette-list" aria-activedescendant={results[active]?.key}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
              else if (e.key === 'Enter') go(results[active])
              else if (e.key === 'Escape') onClose()
            }} />
          <kbd className="latin rounded border border-line px-1.5 text-xs text-subtle">Esc</kbd>
        </div>
        <ul id="palette-list" role="listbox" className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-muted">{remote.isFetching ? 'جارٍ البحث…' : 'لا توجد نتائج'}</li>
          )}
          {results.map((r, i) => (
            <li key={r.key} id={r.key} role="option" aria-selected={i === active}>
              {(i === 0 || results[i - 1].group !== r.group) && <p className="px-3 pb-1 pt-2 text-xs text-subtle">{r.group}</p>}
              <button onMouseMove={() => setActive(i)} onClick={() => go(r)}
                className={cx('flex w-full items-center gap-3 rounded-md px-3 py-2 text-start text-sm', i === active ? 'bg-brand-50 text-ink' : 'text-muted')}>
                <r.icon className={cx('size-4 shrink-0', i === active && 'text-brand-ink')} />
                <span className="min-w-0 flex-1 truncate">{r.label}</span>
                {r.hint && <span className="truncate text-xs text-subtle">{r.hint}</span>}
                {i === active && <CornerDownLeft className="size-3.5 text-subtle" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
