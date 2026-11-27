import { useCallback, useState } from 'react'
import { weekTemplate } from '../data/mock'
import type { Course, WeekSchedule } from '../types'

const STORAGE_KEY = 'today.schedule.v1'

function persist(next: WeekSchedule) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // 隐私模式或配额不足时忽略，页面仍可正常使用
  }
}

function cloneTemplate(): WeekSchedule {
  return JSON.parse(JSON.stringify(weekTemplate)) as WeekSchedule
}

function load(): WeekSchedule {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as WeekSchedule
      if (parsed && typeof parsed === 'object') return parsed
    }
  } catch {
    // 数据损坏时退回内置课表
  }
  return cloneTemplate()
}

export function useSchedule() {
  const [week, setWeek] = useState<WeekSchedule>(load)

  const addCourse = useCallback((day: number, course: Course) => {
    setWeek((prev) => {
      const next = {
        ...prev,
        [day]: [...(prev[day] ?? []), course].sort((a, b) => a.start - b.start),
      }
      persist(next)
      return next
    })
  }, [])

  const removeCourse = useCallback((day: number, id: string) => {
    setWeek((prev) => {
      const next = { ...prev, [day]: (prev[day] ?? []).filter((course) => course.id !== id) }
      persist(next)
      return next
    })
  }, [])

  return { week, addCourse, removeCourse }
}
