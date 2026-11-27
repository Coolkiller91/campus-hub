import { useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import WeatherGlyph from '../components/WeatherGlyph'
import { deadlines, holiday, parcels } from '../data/mock'
import { apiUrl } from '../lib/api'
import { formatDuration, formatTime } from '../lib/facts'
import type { Course, WeekSchedule, Weather } from '../types'

interface Props {
  weather: Weather
  now: number
  holidayDays: number
  week: WeekSchedule
  addCourse: (day: number, course: Course) => void
  removeCourse: (day: number, id: string) => void
}

const DAYS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 0, label: '周日' },
]

const WEEK_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function toMinute(value: string): number {
  const [hour, minute] = value.split(':').map(Number)
  return (hour || 0) * 60 + (minute || 0)
}

function forecastName(date: string, index: number): string {
  if (index === 0) return '今天'
  return WEEK_SHORT[new Date(`${date}T00:00:00`).getDay()]
}

interface IcsCourse {
  name: string
  teacher: string
  location: string
  dayOfWeek: number
  start: number
  end: number
}

interface IcsResult {
  events: number
  imported: number
  skipped: number
  courses: IcsCourse[]
}

export default function Life({ weather, now, holidayDays, week, addCourse, removeCourse }: Props) {
  const [todayIndex] = useState(() => new Date().getDay())
  const [day, setDay] = useState(todayIndex)
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [start, setStart] = useState('08:00')
  const [end, setEnd] = useState('09:40')
  const [error, setError] = useState('')

  const [icsOpen, setIcsOpen] = useState(false)
  const [icsText, setIcsText] = useState('')
  const [icsResult, setIcsResult] = useState<IcsResult | null>(null)
  const [icsBusy, setIcsBusy] = useState(false)
  const [icsError, setIcsError] = useState('')
  const icsFileRef = useRef<HTMLInputElement | null>(null)

  const courses = useMemo(
    () => [...(week[day] ?? [])].sort((a, b) => a.start - b.start),
    [week, day],
  )

  const sortedDeadlines = [...deadlines].sort(
    (a, b) => a.dayOffset * 1440 + a.due - (b.dayOffset * 1440 + b.due),
  )

  const startMinute = toMinute(start)
  const endMinute = toMinute(end)
  const valid = name.trim().length > 0 && startMinute < endMinute
  const dayLabel = DAYS.find((item) => item.value === day)?.label ?? '今天'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid) {
      setError('请填写课程名，并让结束时间晚于开始时间')
      return
    }
    addCourse(day, {
      id: `u-${Date.now()}`,
      name: name.trim(),
      location: location.trim() || '未填写',
      start: startMinute,
      end: endMinute,
    })
    setName('')
    setLocation('')
    setStart('08:00')
    setEnd('09:40')
    setError('')
    setOpen(false)
  }

  async function copyCode(code: string, id: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(id)
      window.setTimeout(() => {
        setCopied((current) => (current === id ? null : current))
      }, 1500)
    } catch {
      setCopied(null)
    }
  }

  async function parseIcsText(text: string) {
    if (!text.trim()) return
    setIcsBusy(true)
    setIcsError('')
    try {
      const response = await fetch(apiUrl('/schedule/import'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ics: text, persist: false }),
        signal: AbortSignal.timeout(6000),
      })
      if (!response.ok) throw new Error(`api ${response.status}`)
      const data = (await response.json()) as IcsResult
      setIcsResult(data)
      if (data.courses.length === 0) setIcsError('没有解析到课程，请检查文件内容')
    } catch {
      setIcsError('无法连接导入服务，请先启动后端（npm run server）')
    } finally {
      setIcsBusy(false)
    }
  }

  async function handleIcsFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const text = await file.text()
    setIcsText(text)
    setIcsResult(null)
    await parseIcsText(text)
  }

  function applyIcs() {
    if (!icsResult) return

    const existing = new Set<string>()
    for (const [key, list] of Object.entries(week)) {
      for (const course of list) {
        existing.add(`${key}|${course.name}|${course.start}|${course.end}|${course.location}`)
      }
    }

    const fresh = icsResult.courses.filter(
      (course) =>
        !existing.has(
          `${course.dayOfWeek}|${course.name}|${course.start}|${course.end}|${course.location}`,
        ),
    )
    if (fresh.length === 0) {
      setIcsError('这些课程已经在课表里了')
      return
    }

    fresh.forEach((course, index) => {
      addCourse(course.dayOfWeek, {
        id: `c-${Date.now()}-${index}`,
        name: course.name,
        location: course.location || '未填写',
        start: course.start,
        end: course.end,
      })
    })

    setDay(fresh[0].dayOfWeek)
    setIcsOpen(false)
    setIcsResult(null)
    setIcsText('')
    setIcsError('')
  }

  function closeIcs() {
    setIcsOpen(false)
    setIcsResult(null)
    setIcsText('')
    setIcsError('')
  }

  return (
    <div className="life">
      <div className="page-head">
        <h1>生活</h1>
        <p>课表、作业、快递和天气，都在这一页</p>
      </div>

      <section className="block">
        <div className="block-head">
          <h2>天气</h2>
          <span>{weather.source === 'live' ? '实时' : '离线演示'}</span>
        </div>
        <div className="weather-now">
          <WeatherGlyph code={weather.code} />
          <span className="weather-big">{weather.temp}°</span>
          <div className="weather-desc">
            <b>{weather.label}</b>
            <span>降水 {weather.rainProb}%</span>
          </div>
          <span className="weather-hl">
            {weather.low}° / {weather.high}°
          </span>
        </div>
        <div className="forecast">
          {weather.daily.map((item, index) => (
            <div className="forecast-day" key={item.date}>
              <span className="forecast-name">{forecastName(item.date, index)}</span>
              <WeatherGlyph code={item.code} />
              <span className="forecast-temp">{item.max}°</span>
              <span className="forecast-low">{item.min}°</span>
              <span className="forecast-rain">{item.rain}%</span>
            </div>
          ))}
        </div>
      </section>

      <section className="block">
        <div className="block-head">
          <h2>课表</h2>
          <div className="head-actions">
            <button type="button" className="text-btn" onClick={() => setIcsOpen(true)}>
              导入 ICS
            </button>
            <button type="button" className="text-btn" onClick={() => setOpen(true)}>
              + 添加课程
            </button>
          </div>
        </div>
        <div className="day-chips">
          {DAYS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`day-chip${day === item.value ? ' active' : ''}`}
              onClick={() => setDay(item.value)}
            >
              {item.label.replace('周', '')}
              {item.value === todayIndex && <span className="day-dot" />}
            </button>
          ))}
        </div>

        {courses.length === 0 ? (
          <p className="empty">{dayLabel}没有课，整天都是你的。</p>
        ) : (
          <div className="course-list">
            {courses.map((course) => (
              <div className="course-row" key={course.id}>
                <div className="course-time">
                  {formatTime(course.start)}
                  <span>{formatTime(course.end)}</span>
                </div>
                <div className="course-main">
                  <span className="course-name">{course.name}</span>
                  <span className="course-loc">{course.location}</span>
                </div>
                {course.id.startsWith('u-') && (
                  <button
                    type="button"
                    className="row-del"
                    onClick={() => removeCourse(day, course.id)}
                    aria-label={`删除${course.name}`}
                  >
                    删除
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>作业</h2>
          <span>{sortedDeadlines.length} 项待完成</span>
        </div>
        <div className="ddl-list">
          {sortedDeadlines.map((item) => {
            const left = item.dayOffset * 1440 + item.due - now
            const urgent = left <= 6 * 60 ? 'hot' : left <= 1440 ? 'soon' : 'later'
            return (
              <div className="ddl-row" key={item.id}>
                <span className={`ddl-dot ${urgent}`} />
                <div className="ddl-main">
                  <span className="ddl-title">{item.title}</span>
                  <span className="ddl-meta">
                    {item.source} · {item.dayOffset === 0 ? '今天' : '明天'} {formatTime(item.due)} 截止
                  </span>
                </div>
                <span className={`ddl-left ${urgent}`}>
                  {left > 0 ? formatDuration(left) : '已截止'}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <section className="block">
        <div className="block-head">
          <h2>快递</h2>
          <span>{parcels.length} 个待取</span>
        </div>
        <div className="parcel-list">
          {parcels.map((parcel) => {
            const left = parcel.closes - now
            return (
              <div className="parcel-card" key={parcel.id}>
                <div className="parcel-head">
                  <span className="parcel-station">{parcel.station}</span>
                  <span className={`parcel-left${left <= 0 ? ' over' : ''}`}>
                    {left > 0 ? `${formatDuration(left)} 后关门` : '已关门'}
                  </span>
                </div>
                <div className="parcel-code">
                  <span>{parcel.code}</span>
                  <button type="button" onClick={() => copyCode(parcel.code, parcel.id)}>
                    {copied === parcel.id ? '已复制' : '复制取件码'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="block">
        <div className="block-head">
          <h2>假期</h2>
          <span>校历</span>
        </div>
        <div className="holiday-card">
          <div className="holiday-num">
            {holidayDays > 0 ? holidayDays : 0}
            <span>天</span>
          </div>
          <div className="holiday-text">
            <b>{holidayDays > 0 ? `后放${holiday.name}` : `正在放${holiday.name}`}</b>
            <span>
              {holiday.start} 开始 · 共 {holiday.days} 天
            </span>
          </div>
        </div>
      </section>

      {open && (
        <div className="sheet-mask" onClick={() => setOpen(false)}>
          <form className="sheet" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
            <div className="sheet-head">
              <b>添加课程</b>
              <span>{dayLabel}</span>
            </div>
            <label className="field">
              <span>课程名</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="例如：操作系统"
                autoFocus
              />
            </label>
            <label className="field">
              <span>地点</span>
              <input
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                placeholder="例如：教学楼 A301"
              />
            </label>
            <div className="field-row">
              <label className="field">
                <span>开始</span>
                <input type="time" value={start} onChange={(event) => setStart(event.target.value)} />
              </label>
              <label className="field">
                <span>结束</span>
                <input type="time" value={end} onChange={(event) => setEnd(event.target.value)} />
              </label>
            </div>
            {error && <p className="field-error">{error}</p>}
            <div className="sheet-actions">
              <button type="button" className="ghost" onClick={() => setOpen(false)}>
                取消
              </button>
              <button type="submit" className="primary" disabled={!valid}>
                保存到课表
              </button>
            </div>
          </form>
        </div>
      )}

      {icsOpen && (
        <div className="sheet-mask" onClick={closeIcs}>
          <div className="sheet" onClick={(event) => event.stopPropagation()}>
            <div className="sheet-head">
              <b>导入 ICS 课表</b>
              <span>支持教务系统导出的 .ics</span>
            </div>

            <div className="ics-file">
              <button
                type="button"
                className="ghost"
                onClick={() => icsFileRef.current?.click()}
                disabled={icsBusy}
              >
                {icsBusy ? '解析中…' : '选择 .ics 文件'}
              </button>
              <input
                ref={icsFileRef}
                type="file"
                accept=".ics,text/calendar"
                hidden
                onChange={handleIcsFile}
              />
            </div>

            <label className="field">
              <span>或粘贴 ICS 内容</span>
              <textarea
                className="ics-textarea"
                value={icsText}
                onChange={(event) => {
                  setIcsText(event.target.value)
                  setIcsResult(null)
                  setIcsError('')
                }}
                placeholder="BEGIN:VCALENDAR ..."
              />
            </label>

            {icsError && <p className="field-error">{icsError}</p>}

            {icsResult && icsResult.courses.length > 0 && (
              <div className="ics-preview">
                <p className="ics-summary">
                  解析到 {icsResult.imported} 门课 · 跳过 {icsResult.skipped} 个事件
                </p>
                <div className="ics-list">
                  {icsResult.courses.map((course, index) => (
                    <div className="ics-item" key={`${course.name}-${index}`}>
                      <span className="ics-item-name">{course.name}</span>
                      <span className="ics-item-time">
                        周{WEEK_SHORT[course.dayOfWeek]} {formatTime(course.start)}–
                        {formatTime(course.end)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="sheet-actions">
              <button type="button" className="ghost" onClick={closeIcs}>
                取消
              </button>
              {icsResult && icsResult.courses.length > 0 ? (
                <button type="button" className="primary" onClick={applyIcs}>
                  导入 {icsResult.imported} 门课
                </button>
              ) : (
                <button
                  type="button"
                  className="primary"
                  onClick={() => void parseIcsText(icsText)}
                  disabled={!icsText.trim() || icsBusy}
                >
                  {icsBusy ? '解析中…' : '解析课表'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
