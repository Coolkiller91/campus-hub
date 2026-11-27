import type { Course, Deadline, Parcel, Weather } from '../types'

export const DAY_START = 7 * 60
export const DAY_END = 24 * 60
/** 时间轴 1 分钟对应的像素，用于把分钟映射成坐标 */
export const PX_PER_MIN = 0.9
/** 跑一趟驿站并返回，按 35 分钟估算 */
const ERRAND_MINUTES = 35

export function formatTime(minute: number): string {
  const wrapped = ((minute % 1440) + 1440) % 1440
  const h = Math.floor(wrapped / 60)
  const m = Math.floor(wrapped % 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatDuration(minute: number): string {
  const total = Math.max(0, Math.round(minute))
  if (total < 60) return `${total} 分钟`
  const h = Math.floor(total / 60)
  const m = total % 60
  return m === 0 ? `${h} 小时` : `${h} 小时 ${m} 分`
}

/** 凌晨和深夜演示时，把时间夹到时间轴可见范围内，避免首页空白 */
export function clampNow(date: Date): number {
  const minute = date.getHours() * 60 + date.getMinutes()
  if (minute < DAY_START + 30) return DAY_START + 30
  if (minute > DAY_END - 20) return DAY_END - 20
  return minute
}

export interface FreeWindow {
  start: number
  end: number
}

/** 从现在到午夜的空闲窗口，已经扣掉课程 */
export function freeWindows(courses: Course[], from: number): FreeWindow[] {
  const sorted = [...courses].sort((a, b) => a.start - b.start)
  const windows: FreeWindow[] = []
  let cursor = from
  for (const course of sorted) {
    if (course.end <= from) continue
    if (course.start > cursor) windows.push({ start: cursor, end: course.start })
    cursor = Math.max(cursor, course.end)
  }
  if (cursor < DAY_END) windows.push({ start: cursor, end: DAY_END })
  return windows
}

export interface Facts {
  now: number
  sentences: string[]
  deadline?: Deadline
  parcel?: Parcel
  parcelMinutesLeft: number
  deadlineMinutesLeft: number | null
  holidayDays: number
  rain?: FreeWindow
}

interface BuildFactsInput {
  now: number
  courses: Course[]
  deadlines: Deadline[]
  parcels: Parcel[]
  weather: Weather
  holiday: { name: string; start: string }
}

export function buildFacts(input: BuildFactsInput): Facts {
  const { now, courses, deadlines, parcels, weather, holiday } = input
  const windows = freeWindows(courses, now)

  const currentCourse = courses.find((c) => c.start <= now && now < c.end)
  const nextCourse = [...courses].sort((a, b) => a.start - b.start).find((c) => c.start > now)

  const nextDeadline =
    [...deadlines]
      .filter((d) => d.dayOffset * 1440 + d.due > now)
      .sort((a, b) => a.dayOffset * 1440 + a.due - (b.dayOffset * 1440 + b.due))[0] ?? undefined

  const parcel = [...parcels].filter((p) => p.closes > now).sort((a, b) => a.closes - b.closes)[0]
  const parcelMinutesLeft = parcel ? parcel.closes - now : 0

  const parcelFeasible = parcel
    ? windows.some((w) => {
        const start = Math.max(w.start, now)
        const end = Math.min(w.end, parcel.closes)
        return end - start >= ERRAND_MINUTES
      })
    : false

  const rain = findRain(weather, now)

  const sentences: string[] = []

  if (parcel) {
    const window = windows.find((w) => {
      const start = Math.max(w.start, now)
      const end = Math.min(w.end, parcel.closes)
      return end - start >= ERRAND_MINUTES
    })
    if (parcelFeasible && window) {
      const depart = Math.max(window.start, now)
      const lead = depart > now + 5 ? '下课后' : '现在'
      sentences.push(
        `${lead}去${parcel.station}取快递来得及，${formatTime(parcel.closes)} 关门前还有 ${formatDuration(parcel.closes - depart)}。`,
      )
    } else {
      sentences.push(`${parcel.station} ${formatTime(parcel.closes)} 关门，今天赶不上了，明天先去取。`)
    }
  } else if (currentCourse) {
    sentences.push(`你正在上${currentCourse.name}，${formatTime(currentCourse.end)} 下课。`)
  } else if (nextCourse) {
    sentences.push(`${formatTime(nextCourse.start)} 在${nextCourse.location}有${nextCourse.name}。`)
  }

  if (nextDeadline) {
    if (nextDeadline.dayOffset === 0) {
      sentences.push(`回来正好写 ${formatTime(nextDeadline.due)} 截止的${nextDeadline.title}。`)
    } else {
      sentences.push(`明天 ${formatTime(nextDeadline.due)} 前要交${nextDeadline.title}。`)
    }
  }

  if (rain) {
    if (rain.start <= now) {
      sentences.push('外面正在下雨，出门记得带伞。')
    } else {
      sentences.push(`${formatTime(rain.start)} 起有雨，出门带伞。`)
    }
  }

  if (sentences.length === 0) {
    sentences.push('今天没有硬性安排，留点时间给自己。')
  }

  const holidayDays = Math.ceil((new Date(`${holiday.start}T00:00:00`).getTime() - Date.now()) / 86_400_000)

  return {
    now,
    sentences: sentences.slice(0, 3),
    deadline: nextDeadline,
    parcel,
    parcelMinutesLeft,
    deadlineMinutesLeft: nextDeadline ? nextDeadline.dayOffset * 1440 + nextDeadline.due - now : null,
    holidayDays,
    rain,
  }
}

function findRain(weather: Weather, now: number): FreeWindow | undefined {
  const future = weather.hours.filter((h) => h.minute + 60 > now).sort((a, b) => a.minute - b.minute)
  const startIndex = future.findIndex((h) => h.rain >= 50)
  if (startIndex === -1) return undefined

  const first = future[startIndex]
  let end = first.minute + 60
  for (let i = startIndex + 1; i < future.length; i += 1) {
    if (future[i].rain < 40) break
    end = future[i].minute + 60
  }

  return { start: Math.max(first.minute, now), end: Math.min(end, DAY_END) }
}
