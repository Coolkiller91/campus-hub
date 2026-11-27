import type { Deadline, Parcel, Weather, WeekSchedule } from '../types'

/** 演示数据：后续由教务 / 学习通适配器替换，接口不可用时回退到这里 */

export const weekTemplate: WeekSchedule = {
  1: [
    { id: 'mon-1', name: '高等数学', location: '教学楼 A301', start: 8 * 60, end: 9 * 60 + 40 },
    { id: 'mon-2', name: '大学物理', location: '教学楼 B205', start: 10 * 60 + 10, end: 11 * 60 + 50 },
    { id: 'mon-3', name: '数据结构', location: '实验楼 C402', start: 14 * 60, end: 15 * 60 + 40 },
    { id: 'mon-4', name: '大学英语', location: '教学楼 D108', start: 19 * 60, end: 20 * 60 + 40 },
  ],
  2: [
    { id: 'tue-1', name: '线性代数', location: '教学楼 A204', start: 8 * 60, end: 9 * 60 + 40 },
    { id: 'tue-2', name: '体育（羽毛球）', location: '体育馆', start: 10 * 60 + 10, end: 11 * 60 + 50 },
    { id: 'tue-3', name: '程序设计实验', location: '实验楼 C305', start: 14 * 60, end: 16 * 60 + 30 },
  ],
  3: [
    { id: 'wed-1', name: '大学物理', location: '教学楼 B205', start: 8 * 60, end: 9 * 60 + 40 },
    { id: 'wed-2', name: '高等数学', location: '教学楼 A301', start: 10 * 60 + 10, end: 11 * 60 + 50 },
    { id: 'wed-3', name: '形势与政策', location: '教学楼 E102', start: 14 * 60, end: 15 * 60 + 40 },
  ],
  4: [
    { id: 'thu-1', name: '数据结构', location: '实验楼 C402', start: 8 * 60, end: 9 * 60 + 40 },
    { id: 'thu-2', name: '大学英语', location: '教学楼 D108', start: 10 * 60 + 10, end: 11 * 60 + 50 },
    { id: 'thu-3', name: '马克思主义基本原理', location: '教学楼 E201', start: 14 * 60, end: 15 * 60 + 40 },
  ],
  5: [
    { id: 'fri-1', name: '概率论与数理统计', location: '教学楼 A108', start: 8 * 60, end: 9 * 60 + 40 },
    { id: 'fri-2', name: '大学物理实验', location: '实验楼 B110', start: 14 * 60, end: 16 * 60 + 30 },
  ],
  6: [],
  0: [],
}

export const deadlines: Deadline[] = [
  { id: 'd1', title: '数据结构实验三报告', source: '学习通', due: 23 * 60 + 59, dayOffset: 0 },
  { id: 'd2', title: '高数习题 5.1', source: '学习通', due: 12 * 60, dayOffset: 1 },
  { id: 'd3', title: '大学物理章节测验', source: '学习通', due: 18 * 60, dayOffset: 1 },
]

export const parcels: Parcel[] = [
  { id: 'p1', station: '菜鸟驿站（东门）', code: '8-2-3021', closes: 21 * 60 + 30 },
  { id: 'p2', station: '京东派（西门）', code: 'JD-4421', closes: 20 * 60 },
]

/** 校历内置，每年更新一次，不做爬取 */
export const holiday = { name: '寒假', start: '2027-01-18', days: 42 }

const pad = (value: number) => String(value).padStart(2, '0')
const dayKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const fallbackDaily = Array.from({ length: 7 }, (_, index) => {
  const date = new Date()
  date.setDate(date.getDate() + index)
  return {
    date: dayKey(date),
    code: index === 0 ? 3 : index < 3 ? 61 : 2,
    max: 21 - (index % 3),
    min: 13 - (index % 2),
    rain: index === 0 ? 30 : index < 3 ? 60 : 20,
  }
})

export const fallbackWeather: Weather = {
  temp: 18,
  code: 3,
  label: '多云',
  rainProb: 30,
  high: 21,
  low: 13,
  source: 'fallback',
  hours: Array.from({ length: 24 }, (_, hour) => ({
    minute: hour * 60,
    temp: hour < 6 ? 13 : hour < 12 ? 16 + Math.round(hour / 3) : 21 - Math.round((hour - 12) / 3),
    rain: hour >= 18 && hour <= 20 ? 70 : 20,
  })),
  daily: fallbackDaily,
}
