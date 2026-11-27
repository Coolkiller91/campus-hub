export interface IcsCourse {
  name: string
  teacher: string
  location: string
  dayOfWeek: number
  start: number
  end: number
}

export interface IcsParseResult {
  events: number
  courses: IcsCourse[]
  skipped: number
}

const DAY_INDEX: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }

function unfold(text: string): string {
  return text.replace(/\r?\n[ \t]/g, '')
}

function unescapeValue(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
}

function parseIcsDate(value: string | undefined): Date | null {
  if (!value) return null
  const match = value
    .trim()
    .match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4] ?? 0)
  const minute = Number(match[5] ?? 0)
  const second = Number(match[6] ?? 0)
  const utc = Boolean(match[7])

  const date = utc
    ? new Date(Date.UTC(year, month - 1, day, hour, minute, second))
    : new Date(year, month - 1, day, hour, minute, second)
  return Number.isNaN(date.getTime()) ? null : date
}

function weeklyDays(rrule: string | undefined, start: Date): number[] {
  if (!rrule) return [start.getDay()]

  const parts = new Map<string, string>()
  for (const chunk of rrule.split(';')) {
    const [key, value] = chunk.split('=')
    if (key && value) parts.set(key.toUpperCase(), value.toUpperCase())
  }

  if (parts.get('FREQ') !== 'WEEKLY') return [start.getDay()]

  const byday = parts.get('BYDAY')
  if (!byday) return [start.getDay()]

  const days = byday
    .split(',')
    .map((token) => DAY_INDEX[token.replace(/[^A-Z]/g, '').slice(-2)])
    .filter((day): day is number => day !== undefined)

  return days.length > 0 ? [...new Set(days)] : [start.getDay()]
}

function parseEvents(text: string): Array<Record<string, string>> {
  const events: Array<Record<string, string>> = []
  let current: Record<string, string> | null = null

  for (const line of unfold(text).split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed === 'BEGIN:VEVENT') {
      current = {}
      continue
    }
    if (trimmed === 'END:VEVENT') {
      if (current) events.push(current)
      current = null
      continue
    }
    if (!current) continue

    const colon = trimmed.indexOf(':')
    if (colon < 0) continue
    const key = trimmed.slice(0, colon).split(';')[0].toUpperCase()
    current[key] = trimmed.slice(colon + 1)
  }

  return events
}

/**
 * 解析 ICS 课程表：支持 FREQ=WEEKLY + BYDAY；非周重复按单次日程近似，
 * 同一门课重复出现时自动去重。纯前端实现，不依赖后端。
 */
export function parseIcs(text: string): IcsParseResult {
  const events = parseEvents(text)
  const courses: IcsCourse[] = []
  const seen = new Set<string>()
  let skipped = 0

  for (const event of events) {
    const name = unescapeValue(event.SUMMARY ?? '').trim()
    const start = parseIcsDate(event.DTSTART)
    if (!name || !start) {
      skipped += 1
      continue
    }

    const end = parseIcsDate(event.DTEND)
    const duration = end && end > start ? Math.max(15, Math.round((end.getTime() - start.getTime()) / 60000)) : 45
    const startMinute = start.getHours() * 60 + start.getMinutes()
    const location = unescapeValue(event.LOCATION ?? '').trim()

    for (const day of weeklyDays(event.RRULE, start)) {
      const endMinute = Math.min(24 * 60, startMinute + duration)
      const key = `${name}|${day}|${startMinute}|${endMinute}|${location}`
      if (seen.has(key)) continue
      seen.add(key)
      courses.push({
        name,
        teacher: '',
        location,
        dayOfWeek: day,
        start: startMinute,
        end: endMinute,
      })
    }
  }

  return { events: events.length, courses, skipped }
}
