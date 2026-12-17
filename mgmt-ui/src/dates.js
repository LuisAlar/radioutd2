export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function formatHour (hour) {
  const suffix = hour < 12 || hour === 24 ? 'am' : 'pm'
  return `${hour % 12 === 0 ? 12 : hour % 12}${suffix}`
}

export function formatScheduleSlot (show) {
  if (show == null || typeof show.day !== 'number') return ''
  return `${DAY_NAMES[show.day]}s ${formatHour(show.startHour)}–${formatHour(show.endHour)}`
}

// Returns today's YYYY-MM-DD in America/Chicago so weeks match the station schedule
export function getCentralTodayIso () {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const byType = Object.fromEntries(parts.map(p => [p.type, p.value]))
  return `${byType.year}-${byType.month}-${byType.day}`
}

function isoToUtcDate (iso) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function utcDateToIso (date) {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// Computes the Monday–Sunday week containing `isoDate` (default: today in Central time)
export function getMondaySundayWeek (isoDate = getCentralTodayIso()) {
  const date = isoToUtcDate(isoDate)
  // getUTCDay(): 0 = Sun, 1 = Mon, ..., 6 = Sat -> offset from Monday is (day + 6) % 7
  const offsetFromMonday = (date.getUTCDay() + 6) % 7
  const monday = new Date(date)
  monday.setUTCDate(date.getUTCDate() - offsetFromMonday)
  const sunday = new Date(monday)
  sunday.setUTCDate(monday.getUTCDate() + 6)
  return {
    from: utcDateToIso(monday),
    to: utcDateToIso(sunday),
  }
}

export function shiftWeek (week, deltaWeeks) {
  const monday = isoToUtcDate(week.from)
  monday.setUTCDate(monday.getUTCDate() + deltaWeeks * 7)
  return getMondaySundayWeek(utcDateToIso(monday))
}

export function formatWeekLabel (week) {
  const start = isoToUtcDate(week.from)
  const end = isoToUtcDate(week.to)
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear()
  const startFmt = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(start)
  const endFmt = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(end)
  return `${startFmt} – ${endFmt}`
}
