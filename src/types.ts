export type Minute = number

export interface Course {
  id: string
  name: string
  location: string
  start: Minute
  end: Minute
}

export interface Deadline {
  id: string
  title: string
  source: string
  due: Minute
  /** 0 表示今天，1 表示明天 */
  dayOffset: number
}

export interface Parcel {
  id: string
  station: string
  code: string
  closes: Minute
}

export interface WeatherHour {
  minute: Minute
  temp: number
  rain: number
}

export interface DailyWeather {
  date: string
  code: number
  max: number
  min: number
  rain: number
}

export interface Weather {
  temp: number
  code: number
  label: string
  rainProb: number
  high: number
  low: number
  hours: WeatherHour[]
  daily: DailyWeather[]
  source: 'live' | 'fallback'
}

/** 键为 0-6，对应周日到周六 */
export type WeekSchedule = Record<number, Course[]>
