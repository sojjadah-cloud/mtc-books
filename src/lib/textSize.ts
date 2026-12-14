/** Reader-chosen text size (a display preference only, kept in localStorage). Everything is rem-based, so the whole UI scales. */
export const TEXT_SIZES = [
  { key: 'sm', label: 'صغير', scale: '93.75%' },
  { key: 'md', label: 'عادي', scale: '100%' },
  { key: 'lg', label: 'كبير', scale: '112.5%' },
  { key: 'xl', label: 'أكبر', scale: '125%' },
] as const
export type TextSize = (typeof TEXT_SIZES)[number]['key']

export function getTextSize(): TextSize {
  const v = localStorage.getItem('btb:text-size')
  return (TEXT_SIZES.some((s) => s.key === v) ? v : 'md') as TextSize
}
export function applyTextSize(size: TextSize = getTextSize()) {
  document.documentElement.style.fontSize = TEXT_SIZES.find((s) => s.key === size)!.scale
  localStorage.setItem('btb:text-size', size)
}
