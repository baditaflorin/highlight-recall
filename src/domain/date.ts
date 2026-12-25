export function nowIso() {
  return new Date().toISOString()
}

export function startOfToday(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addDays(date: Date, days: number) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

// Whole calendar days: 0 is any hour of today. Rounded because a day has 23 or
// 25 hours when the clocks change.
export function daysUntil(iso: string, from = new Date()) {
  const due = startOfToday(new Date(iso))
  return Math.round((due.getTime() - startOfToday(from).getTime()) / 86_400_000)
}

export function relativeDueLabel(iso: string, from = new Date()) {
  const days = daysUntil(iso, from)
  if (days < 0) return `Due ${-days} day${days === -1 ? '' : 's'} ago`
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `Due in ${days} days`
}
