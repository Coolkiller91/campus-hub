import type { Exam } from './useTaskStore'

export function examAt(exam: Exam): number {
  return new Date(`${exam.date}T${exam.time}:00`).getTime()
}

export interface ExamCountdown {
  value: string
  unit: string
  past: boolean
}

export function examCountdown(exam: Exam): ExamCountdown {
  const diff = examAt(exam) - Date.now()
  if (!Number.isFinite(diff) || diff <= 0) return { value: '已', unit: '结束', past: true }
  if (diff < 86_400_000) {
    return { value: String(Math.max(1, Math.ceil(diff / 3_600_000))), unit: '小时', past: false }
  }
  return { value: String(Math.ceil(diff / 86_400_000)), unit: '天', past: false }
}

export function examMeta(exam: Exam): string {
  const parts = [`${exam.date} ${exam.time}`]
  if (exam.location) parts.push(exam.location)
  if (exam.seat) parts.push(`座位 ${exam.seat}`)
  return parts.join(' · ')
}

/** 首页只展示未来的考试：优先置顶，其次最近一场 */
export function pickExam(exams: Exam[]): Exam | null {
  const now = Date.now()
  const upcoming = exams
    .filter((exam) => examAt(exam) > now)
    .sort((a, b) => examAt(a) - examAt(b))
  return upcoming.find((exam) => exam.pinned) ?? upcoming[0] ?? null
}
