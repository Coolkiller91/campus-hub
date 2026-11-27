import { fallbackWeather } from '../data/mock'
import type { Weather, WeatherHour } from '../types'
import { apiUrl, syncEnabled } from './api'

const NANCHANG = { latitude: 28.6833, longitude: 115.8583 }
const WEATHER_TIMEOUT = 10_000
const CACHE_KEY = 'campus.weather.v1'
const CACHE_TTL = 60 * 60 * 1000

interface WeatherCache {
  at: number
  data: Weather
}

/** 上次成功取到的真实天气；一小时内先拿来渲染，避免首屏闪成内置假数据 */
export function cachedWeather(): Weather | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const cache = JSON.parse(raw) as WeatherCache
    if (!cache?.data || !Array.isArray(cache.data.hours)) return null
    if (Date.now() - cache.at > CACHE_TTL) return null
    return cache.data
  } catch {
    return null
  }
}

function saveWeather(data: Weather) {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }))
  } catch {
    // 存储已满或隐私模式时忽略
  }
}

const WEATHER_LABELS: Record<number, string> = {
  0: '晴',
  1: '晴间多云',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '雾凇',
  51: '毛毛雨',
  53: '毛毛雨',
  55: '细密毛毛雨',
  56: '冻毛毛雨',
  57: '冻毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '米雪',
  80: '阵雨',
  81: '强阵雨',
  82: '暴雨',
  85: '阵雪',
  86: '强阵雪',
  95: '雷阵雨',
  96: '雷阵雨伴冰雹',
  99: '强雷暴',
}

function labelOf(code: number): string {
  return WEATHER_LABELS[code] ?? '多云'
}

/** 真实天气来自 Open-Meteo（免 key）；有后端时优先走后端缓存，否则直连，再失败用上次成功数据 */
export async function fetchWeather(): Promise<Weather> {
  // APK 与公共静态站都没有后端，直接连上游，避免发注定失败的请求
  if (syncEnabled) {
    try {
      const proxy = new URL(apiUrl('/weather'), window.location.origin)
      proxy.searchParams.set('latitude', String(NANCHANG.latitude))
      proxy.searchParams.set('longitude', String(NANCHANG.longitude))
      const response = await fetch(proxy.toString(), {
        signal: AbortSignal.timeout(WEATHER_TIMEOUT),
      })
      if (response.ok) {
        const data = (await response.json()) as Weather
        if (data?.source === 'live' && Array.isArray(data.hours)) {
          saveWeather(data)
          return data
        }
      }
    } catch {
      // 后端未启动时直接请求上游
    }
  }

  try {
    const url = new URL('https://api.open-meteo.com/v1/forecast')
    url.searchParams.set('latitude', String(NANCHANG.latitude))
    url.searchParams.set('longitude', String(NANCHANG.longitude))
    url.searchParams.set('hourly', 'temperature_2m,precipitation_probability,weather_code')
    url.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max')
    url.searchParams.set('timezone', 'Asia/Shanghai')
    url.searchParams.set('forecast_days', '7')

    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(WEATHER_TIMEOUT),
    })
    if (!response.ok) throw new Error(`weather ${response.status}`)

    const data = await response.json()
    const times: string[] = data.hourly.time
    const shanghai = new Date(Date.now() + 8 * 3_600_000)
    const today = shanghai.toISOString().slice(0, 10)
    const currentHour = shanghai.getUTCHours()

    const hours: WeatherHour[] = []
    times.forEach((time, index) => {
      if (!time.startsWith(today)) return
      hours.push({
        minute: Number(time.slice(11, 13)) * 60,
        temp: Math.round(data.hourly.temperature_2m[index]),
        rain: data.hourly.precipitation_probability?.[index] ?? 0,
      })
    })

    if (hours.length < 12) throw new Error('weather payload incomplete')

    const nowHour = hours.find((h) => h.minute === currentHour * 60) ?? hours[0]
    const code = data.hourly.weather_code?.[currentHour] ?? 3

    const daily = (data.daily?.time ?? []).slice(0, 7).map((date: string, index: number) => ({
      date,
      code: data.daily.weather_code?.[index] ?? 3,
      max: Math.round(data.daily.temperature_2m_max?.[index] ?? 21),
      min: Math.round(data.daily.temperature_2m_min?.[index] ?? 13),
      rain: data.daily.precipitation_probability_max?.[index] ?? 0,
    }))

    const live: Weather = {
      temp: nowHour.temp,
      code,
      label: labelOf(code),
      rainProb: nowHour.rain,
      high: daily[0]?.max ?? nowHour.temp + 3,
      low: daily[0]?.min ?? nowHour.temp - 5,
      hours,
      daily: daily.length > 0 ? daily : fallbackWeather.daily,
      source: 'live',
    }
    saveWeather(live)
    return live
  } catch {
    return cachedWeather() ?? fallbackWeather
  }
}
