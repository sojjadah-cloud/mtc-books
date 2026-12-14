const dateFmt = new Intl.DateTimeFormat('ar-OM', { year: 'numeric', month: 'long', day: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('ar-OM', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
})
const numFmt = new Intl.NumberFormat('ar-OM')
const rel = new Intl.RelativeTimeFormat('ar', { numeric: 'auto' })

export const fmtDate = (v?: string | null) => (v ? dateFmt.format(new Date(v)) : '—')
export const fmtDateTime = (v?: string | null) => (v ? dateTimeFmt.format(new Date(v)) : '—')
export const fmtNum = (v?: number | null) => (v == null ? '—' : numFmt.format(v))

export function fmtRelative(v?: string | null) {
  if (!v) return '—'
  const diff = (new Date(v).getTime() - Date.now()) / 1000
  const abs = Math.abs(diff)
  if (abs < 60) return 'الآن'
  if (abs < 3600) return rel.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rel.format(Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 30) return rel.format(Math.round(diff / 86400), 'day')
  return fmtDate(v)
}

export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)

export function fmtBytes(b: number) {
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} ك.ب`
  return `${(b / 1024 / 1024).toFixed(1)} م.ب`
}
