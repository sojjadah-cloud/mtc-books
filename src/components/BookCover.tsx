import { coverUrl } from '@/lib/queries'
import { cx } from './ui'
import { coverStyle, Pattern } from './Art'

/** Book cover, or a quiet typographic cover when no image is uploaded. */
export function BookCover({ path, title, className }: { path: string | null; title: string; className?: string }) {
  const url = coverUrl(path)
  return (
    <div className={cx('relative aspect-[2/3] overflow-hidden rounded-md ring-1 ring-inset ring-black/5', className)}
      style={url ? undefined : { background: coverStyle(title).bg }}>
      {url ? (
        <img src={url} alt={`غلاف كتاب ${title}`} loading="lazy" decoding="async" className="size-full object-cover" />
      ) : (
        <>
          <Pattern color={coverStyle(title).line} opacity={0.22} size={44} />
          <div className="relative flex size-full flex-col justify-end p-3">
            <span className="mb-2 h-0.5 w-6" style={{ background: coverStyle(title).line }} aria-hidden />
            <span className="line-clamp-4 text-xs font-bold leading-5" style={{ color: coverStyle(title).ink }}>{title}</span>
          </div>
        </>
      )}
    </div>
  )
}
