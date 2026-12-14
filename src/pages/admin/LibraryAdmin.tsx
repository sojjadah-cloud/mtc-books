import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil } from 'lucide-react'
import { Badge, Button, Dialog, ErrorState, Field, Input, PageHeader, PageSkeleton, Section, Select, Surface, Textarea } from '@/components/ui'
import { BookCover } from '@/components/BookCover'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth'
import { supabase, unwrap } from '@/lib/supabase'
import { useBooks, useCategories } from '@/lib/queries'
import { BOOK_STATUS } from '@/lib/status'
import { errorMessage } from '@/lib/errors'
import { fmtNum } from '@/lib/format'
import type { Category } from '@/lib/types'

export default function LibraryAdmin() {
  const cats = useCategories()
  const books = useBooks()
  const [editCat, setEditCat] = useState<Category | 'new' | null>(null)
  const [addBookTo, setAddBookTo] = useState<string | null>(null)

  if (cats.isLoading || books.isLoading) return <PageSkeleton kind="grid" />
  if (cats.error || books.error) return <ErrorState error={errorMessage(cats.error ?? books.error)} />

  return (
    <>
      <PageHeader title="المكتبة والأسئلة" description="إدارة المجالات والكتب وملفاتها وبنوك الأسئلة."
        actions={<>
          <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setEditCat('new')}>مجال جديد</Button>
          <Button icon={<Plus className="size-4" />} onClick={() => setAddBookTo(cats.data?.[0]?.id ?? '')}>إضافة كتاب</Button>
        </>} />

      <div className="space-y-10">
        {(cats.data ?? []).map((c) => {
          const list = (books.data ?? []).filter((b) => b.category_id === c.id)
          const active = list.filter((b) => b.status === 'active').length
          return (
            <Section key={c.id} title={c.name_ar}
              action={<div className="flex items-center gap-3 text-sm text-muted">
                {!c.is_active && <Badge>مخفي</Badge>}
                <span className="num">{fmtNum(active)} منشور / {fmtNum(c.capacity)}</span>
                <button onClick={() => setEditCat(c)} className="rounded p-1 hover:bg-white hover:text-navy" aria-label={`تعديل ${c.name_ar}`}><Pencil className="size-4" /></button>
              </div>}>
              <Surface>
                {list.length === 0 ? (
                  <div className="flex items-center justify-between gap-3 px-5 py-5 text-sm text-muted">
                    لا توجد كتب في هذا المجال.
                    <Button size="sm" variant="secondary" onClick={() => setAddBookTo(c.id)}>إضافة كتاب</Button>
                  </div>
                ) : (
                  <ul className="divide-y divide-line">
                    {list.map((b) => (
                      <li key={b.id}>
                        <Link to={`/admin/books/${b.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-paper">
                          <BookCover path={b.cover_path} title={b.title} className="w-10 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{b.title}</p>
                            <p className="truncate text-xs text-muted">{b.author}</p>
                          </div>
                          <Badge tone={BOOK_STATUS[b.status].tone}>{BOOK_STATUS[b.status].label}</Badge>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Surface>
            </Section>
          )
        })}
      </div>

      {editCat && <CategoryDialog cat={editCat === 'new' ? null : editCat} nextOrder={(cats.data?.length ?? 0) + 1} onClose={() => setEditCat(null)} />}
      {addBookTo !== null && <NewBookDialog categories={cats.data ?? []} defaultCategory={addBookTo} onClose={() => setAddBookTo(null)} />}
    </>
  )
}

function CategoryDialog({ cat, nextOrder, onClose }: { cat: Category | null; nextOrder: number; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [v, setV] = useState({
    name_ar: cat?.name_ar ?? '', name_en: cat?.name_en ?? '', slug: cat?.slug ?? '',
    description_ar: cat?.description_ar ?? '', capacity: String(cat?.capacity ?? 6), is_active: cat?.is_active ?? true,
  })
  const [saving, setSaving] = useState(false)
  const valid = v.name_ar.trim().length > 1 && v.name_en.trim().length > 1 && /^[a-z0-9-]{2,60}$/.test(v.slug)

  async function save() {
    setSaving(true)
    const row = { ...v, capacity: Number(v.capacity) || 6, description_ar: v.description_ar || null }
    try {
      if (cat) unwrap(await supabase.from('reading_categories').update(row).eq('id', cat.id).select('id').single())
      else unwrap(await supabase.from('reading_categories').insert({ ...row, sort_order: nextOrder }).select('id').single())
      qc.invalidateQueries({ queryKey: ['categories'] })
      toast.success('تم حفظ المجال.')
      onClose()
    } catch (e) { toast.error(errorMessage(e)) } finally { setSaving(false) }
  }

  return (
    <Dialog open onClose={onClose} title={cat ? 'تعديل المجال' : 'مجال جديد'}
      footer={<><Button variant="secondary" onClick={onClose}>إلغاء</Button><Button onClick={save} loading={saving} disabled={!valid}>حفظ</Button></>}>
      <div className="space-y-4">
        <Field label="الاسم بالعربية" htmlFor="cna" required><Input id="cna" value={v.name_ar} onChange={(e) => setV({ ...v, name_ar: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="الاسم بالإنجليزية" htmlFor="cne" required><Input id="cne" dir="ltr" value={v.name_en} onChange={(e) => setV({ ...v, name_en: e.target.value })} /></Field>
          <Field label="المعرّف في الرابط" htmlFor="cs" required hint="أحرف لاتينية صغيرة وشرطات"><Input id="cs" dir="ltr" value={v.slug} onChange={(e) => setV({ ...v, slug: e.target.value.toLowerCase() })} /></Field>
        </div>
        <Field label="الوصف" htmlFor="cd"><Textarea id="cd" rows={3} value={v.description_ar} onChange={(e) => setV({ ...v, description_ar: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="السعة (عدد الكتب)" htmlFor="cc"><Input id="cc" type="number" min={1} max={200} dir="ltr" value={v.capacity} onChange={(e) => setV({ ...v, capacity: e.target.value })} /></Field>
          <label className="flex items-center gap-2 self-end pb-2.5 text-sm">
            <input type="checkbox" className="size-4 accent-navy" checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} /> ظاهر للقرّاء
          </label>
        </div>
      </div>
    </Dialog>
  )
}

function NewBookDialog({ categories, defaultCategory, onClose }: { categories: Category[]; defaultCategory: string; onClose: () => void }) {
  const nav = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { session } = useAuth()
  const [v, setV] = useState({ title: '', author: '', category_id: defaultCategory })
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    try {
      const b = unwrap(await supabase.from('books').insert({ ...v, status: 'inactive', created_by: session!.user.id }).select('id').single()) as { id: string }
      qc.invalidateQueries({ queryKey: ['books'] })
      toast.success('أُنشئ الكتاب. أكمل بياناته وارفع ملفه ثم انشره.')
      nav(`/admin/books/${b.id}`)
    } catch (e) { toast.error(errorMessage(e)) } finally { setSaving(false) }
  }

  return (
    <Dialog open onClose={onClose} title="إضافة كتاب"
      footer={<><Button variant="secondary" onClick={onClose}>إلغاء</Button><Button onClick={save} loading={saving} disabled={!v.title.trim() || !v.author.trim() || !v.category_id}>متابعة</Button></>}>
      <div className="space-y-4">
        <Field label="عنوان الكتاب" htmlFor="bt" required><Input id="bt" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
        <Field label="المؤلف" htmlFor="ba" required><Input id="ba" value={v.author} onChange={(e) => setV({ ...v, author: e.target.value })} /></Field>
        <Field label="المجال" htmlFor="bc" required>
          <Select id="bc" value={v.category_id} onChange={(e) => setV({ ...v, category_id: e.target.value })}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name_ar}</option>)}
          </Select>
        </Field>
        <p className="text-xs text-muted">يُنشأ الكتاب غير منشور؛ لن يراه القرّاء حتى تنشره.</p>
      </div>
    </Dialog>
  )
}
