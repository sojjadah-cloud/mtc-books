/**
 * Original line illustrations and patterns for the platform — brand, mist, white and grey only.
 * Purely decorative: every graphic is aria-hidden.
 */
import { useId } from 'react'
import { cx } from './ui'

const BLUE = '#1D4ED8'
const BLUE_SOFT = '#BFDBFE'
const GREY = '#0B2545'
const GREY_SOFT = '#94A3B8'
const MIST = '#F4F7FB'
const MIST_DEEP = '#E6EDF6'

/** Eight-point star lattice — a quiet geometric pattern used behind headers and covers. */
export function Pattern({ className, color = BLUE, opacity = 0.16, size = 56 }: {
  className?: string; color?: string; opacity?: number; size?: number
}) {
  const id = useId().replace(/:/g, '')
  const h = size / 2
  const q = size / 4
  return (
    <svg className={cx('pointer-events-none absolute inset-0 size-full', className)} aria-hidden>
      <defs>
        <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
          <g fill="none" stroke={color} strokeWidth="1" opacity={opacity}>
            <rect x={q} y={q} width={h} height={h} />
            <rect x={q} y={q} width={h} height={h} transform={`rotate(45 ${h} ${h})`} />
            <circle cx={h} cy={h} r={q / 2.2} />
            <path d={`M0 0 L${q} ${q} M${size} 0 L${size - q} ${q} M0 ${size} L${q} ${size - q} M${size} ${size} L${size - q} ${size - q}`} />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

/** Hero: an open book with pages lifting into a reading path and a passport seal. */
export function HeroArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 420 340" className={className} aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
      {/* soft ground */}
      <ellipse cx="210" cy="300" rx="170" ry="22" fill={MIST_DEEP} />
      {/* arch */}
      <path d="M70 300V170a140 140 0 0 1 280 0v130" stroke={BLUE_SOFT} strokeWidth="2" />
      <path d="M95 300V175a115 115 0 0 1 230 0v125" stroke={BLUE_SOFT} strokeWidth="1" strokeDasharray="2 6" />
      {/* book */}
      <path d="M110 262c34-14 68-14 100 4 32-18 66-18 100-4v-92c-34-14-68-14-100 4-32-18-66-18-100-4z" fill="#fff" stroke={GREY} strokeWidth="2.5" />
      <path d="M210 174v92" stroke={GREY} strokeWidth="2.5" />
      <path d="M128 192c22-7 44-6 64 2M128 210c22-7 44-6 64 2M128 228c22-7 44-6 64 2" stroke={GREY_SOFT} strokeWidth="2" />
      <path d="M228 194c20-8 42-9 64-2M228 212c20-8 42-9 64-2" stroke={GREY_SOFT} strokeWidth="2" />
      {/* lifting pages */}
      <path d="M214 168c14-40 46-62 86-66" stroke={BLUE} strokeWidth="2" strokeDasharray="1 7" />
      <path d="M300 92l22-6-6 22-8-8z" fill={BLUE} stroke={BLUE} strokeWidth="1.5" />
      <path d="M240 128c18-6 30-2 40 8-14 6-28 4-40-8z" fill={MIST} stroke={BLUE} strokeWidth="1.8" />
      <path d="M184 120c-12-8-26-8-38 0 12 10 26 10 38 0z" fill={MIST} stroke={BLUE} strokeWidth="1.8" />
      {/* seal */}
      <g transform="translate(318 222)">
        <circle r="30" fill={BLUE} />
        <circle r="24" stroke="#fff" strokeWidth="1.5" strokeDasharray="3 3" />
        <path d="M-10 0l7 7 13-14" stroke="#fff" strokeWidth="3" />
      </g>
      {/* stars */}
      <path d="M120 96l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill={BLUE} />
      <path d="M340 140l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill={BLUE_SOFT} />
      <circle cx="160" cy="70" r="3" fill={BLUE_SOFT} />
    </svg>
  )
}

/** Small header ornament: stacked books with a bookmark. */
export function BooksArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden fill="none" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="80" cy="108" rx="64" ry="8" fill={MIST_DEEP} />
      <rect x="28" y="80" width="104" height="22" rx="3" fill="#fff" stroke={GREY} strokeWidth="2" />
      <path d="M40 88h56" stroke={GREY_SOFT} strokeWidth="2" />
      <rect x="36" y="58" width="92" height="22" rx="3" fill={BLUE_SOFT} stroke={GREY} strokeWidth="2" />
      <path d="M48 66h40" stroke={GREY} strokeWidth="1.5" opacity=".5" />
      <rect x="44" y="36" width="80" height="22" rx="3" fill="#fff" stroke={GREY} strokeWidth="2" />
      <path d="M104 36v30l6-5 6 5V36" fill={BLUE} stroke={BLUE} strokeWidth="1.5" />
      <path d="M128 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill={BLUE} />
    </svg>
  )
}

/** Passport seal used on the reading passport card. */
export function SealArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden fill="none">
      <circle cx="60" cy="60" r="54" stroke={BLUE} strokeWidth="2" />
      <circle cx="60" cy="60" r="46" stroke={BLUE} strokeWidth="1" strokeDasharray="2 4" />
      <path d="M38 46c8-3 15-2 22 2 7-4 14-5 22-2v30c-8-3-15-2-22 2-7-4-14-5-22-2z" stroke={BLUE} strokeWidth="2" strokeLinejoin="round" />
      <path d="M60 48v30" stroke={BLUE} strokeWidth="2" />
      {Array.from({ length: 12 }).map((_, i) => {
        const a = (i / 12) * Math.PI * 2
        return <circle key={i} cx={60 + Math.cos(a) * 54} cy={60 + Math.sin(a) * 54} r="2" fill={BLUE} />
      })}
    </svg>
  )
}

/** Empty-state drawing: an open, blank book. */
export function EmptyArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 100" className={className} aria-hidden fill="none" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="70" cy="90" rx="52" ry="7" fill={MIST_DEEP} />
      <path d="M22 78c16-7 32-7 48 2 16-9 32-9 48-2V30c-16-7-32-7-48 2-16-9-32-9-48-2z" fill="#fff" stroke={GREY_SOFT} strokeWidth="2" />
      <path d="M70 32v48" stroke={GREY_SOFT} strokeWidth="2" />
      <path d="M100 14l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill={BLUE} />
      <circle cx="40" cy="16" r="2.5" fill={BLUE_SOFT} />
    </svg>
  )
}

/** Generated cover for books without an uploaded image: varies by title, stays in palette. */
const COVERS = [
  { bg: GREY, ink: '#fff', line: BLUE },
  { bg: MIST_DEEP, ink: GREY, line: BLUE },
  { bg: BLUE_SOFT, ink: '#0F172A', line: '#fff' },
  { bg: '#fff', ink: GREY, line: BLUE },
]
export function coverStyle(title: string) {
  let h = 0
  for (const c of title) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COVERS[h % COVERS.length]
}

/** Category medal: brand when earned, quiet grey outline when not. */
export function Medal({ earned, className }: { earned: boolean; className?: string }) {
  const c = earned ? BLUE : '#CBD5E1'
  return (
    <svg viewBox="0 0 48 56" className={className} aria-hidden fill="none" strokeLinejoin="round">
      <path d="M14 2h8l4 14-8 4zM34 2h-8l-4 14 8 4z" fill={earned ? BLUE_SOFT : MIST_DEEP} stroke={c} strokeWidth="1.5" />
      <circle cx="24" cy="34" r="18" fill={earned ? BLUE : '#fff'} stroke={c} strokeWidth="2" />
      <circle cx="24" cy="34" r="13" stroke={earned ? '#fff' : c} strokeWidth="1.2" strokeDasharray="2 3" />
      <path d="M24 26l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill={earned ? '#fff' : c} />
    </svg>
  )
}
