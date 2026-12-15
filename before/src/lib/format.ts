const dateFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/** "2026-12-20" -> "Sun, 20 Dec 2026" in the visitor's own locale. */
export function formatDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return dateFormat.format(new Date(year, month - 1, day))
}

/** "14:30" -> "2:30 PM" or "14:30", depending on the visitor's locale. */
export function formatTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number)
  return timeFormat.format(new Date(2000, 0, 1, hours, minutes))
}

/** Today's date in the visitor's own time zone, as YYYY-MM-DD. */
export function todayLocal(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
