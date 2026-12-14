import { useState } from 'react'
import { fmtNum } from '@/lib/format'

export interface WeekPoint { label: string; sent: number; approved: number }

/* Grey = everything sent, brand = approved. Validated pair (CVD ΔE 16.8, contrast ≥ 3:1);
   grey is deliberately achromatic (four-colour brand), so a legend and a table always accompany it. */
const SENT = '#94a3b8'
const APPROVED = '#1d4ed8'

/** Grouped weekly bars with hover tooltip, legend and a screen-reader table. */
export function WeeklyChart({ data }: { data: WeekPoint[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = 200, padT = 12, padB = 28, padX = 8
  const max = Math.max(1, ...data.map((d) => Math.max(d.sent, d.approved)))
  const ticks = niceTicks(max)
  const top = ticks[ticks.length - 1]
  const slot = (W - padX * 2) / data.length
  const barW = Math.min(18, (slot - 16) / 2)
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / top)
  // RTL: newest week on the left end, oldest at the right (reading direction).
  const xOf = (i: number) => W - padX - slot * (i + 0.5)

  return (
    <figure className="relative">
      <div className="mb-3 flex items-center gap-5 text-xs text-muted" aria-hidden>
        <span className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: SENT }} />سجلات مرسلة</span>
        <span className="flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ background: APPROVED }} />سجلات معتمدة</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="السجلات المرسلة والمعتمدة أسبوعياً خلال آخر ثمانية أسابيع">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padX} x2={W - padX} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={t === 0 ? 1.5 : 1} />
            <text x={W - padX} y={y(t) - 4} textAnchor="end" fontSize="10" fill="#8a96a8" className="num">{fmtNum(t)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = xOf(i)
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={cx - slot / 2} y={padT} width={slot} height={H - padT - padB} fill={hover === i ? '#f4f7fb' : 'transparent'} />
              <Bar x={cx + 1} w={barW} y0={y(0)} y1={y(d.sent)} fill={SENT} />
              <Bar x={cx - 1 - barW} w={barW} y0={y(0)} y1={y(d.approved)} fill={APPROVED} />
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill="#475569">{d.label}</text>
            </g>
          )
        })}
      </svg>
      {hover != null && (
        <div className="pointer-events-none absolute top-8 rounded-md bg-white px-3 py-2 text-xs shadow-pop"
          style={{ left: `${(xOf(hover) / W) * 100}%`, transform: 'translateX(-50%)' }}>
          <p className="font-bold text-ink">أسبوع {data[hover].label}</p>
          <p className="text-muted">مرسلة <span className="num text-ink">{fmtNum(data[hover].sent)}</span></p>
          <p className="text-muted">معتمدة <span className="num text-ink">{fmtNum(data[hover].approved)}</span></p>
        </div>
      )}
      <table className="sr-only">
        <caption>السجلات أسبوعياً</caption>
        <thead><tr><th>الأسبوع</th><th>مرسلة</th><th>معتمدة</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.label}><td>{d.label}</td><td>{d.sent}</td><td>{d.approved}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

function Bar({ x, w, y0, y1, fill }: { x: number; w: number; y0: number; y1: number; fill: string }) {
  const h = y0 - y1
  if (h <= 0) return null
  const r = Math.min(4, h, w / 2)
  // Rounded data-end, square at the baseline.
  return <path d={`M${x} ${y0}V${y1 + r}Q${x} ${y1} ${x + r} ${y1}H${x + w - r}Q${x + w} ${y1} ${x + w} ${y1 + r}V${y0}Z`} fill={fill} />
}

function niceTicks(max: number) {
  const step = max <= 4 ? 1 : max <= 10 ? 2 : Math.ceil(max / 4 / 5) * 5
  const out: number[] = []
  for (let v = 0; v <= max + step - 1 && out.length < 6; v += step) out.push(v)
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + step)
  return out
}
