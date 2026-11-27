import Timeline from '../components/Timeline'
import WeatherGlyph from '../components/WeatherGlyph'
import { deadlines, holiday, parcels } from '../data/mock'
import { examCountdown, examMeta } from '../lib/exams'
import type { Facts } from '../lib/facts'
import { formatDuration, formatTime } from '../lib/facts'
import type { Exam } from '../lib/useTaskStore'
import type { Course, Weather } from '../types'

interface Props {
  weather: Weather
  now: number
  courses: Course[]
  facts: Facts
  exam: Exam | null
  onOpenTasks: () => void
}

export default function Today({ weather, now, courses, facts, exam, onOpenTasks }: Props) {
  const [headline, ...rest] = facts.sentences
  const left = exam ? examCountdown(exam) : null

  return (
    <div className="today">
      <div className="today-hero">
        <div className="today-pin">
          <section className="hero">
            <div className="eyebrow">
              <span className="live-dot" />
              今日 · {formatTime(now)} 重算
            </div>

            <h1 className="headline">{headline}</h1>
            {rest.length > 0 && <p className="subline">{rest.join('')}</p>}

            <div className="weatherline">
              <WeatherGlyph code={weather.code} />
              <span className="weather-temp">{weather.temp}°</span>
              <span>{weather.label}</span>
              <span className="sep">·</span>
              <span>降水 {weather.rainProb}%</span>
              <span className="sep">·</span>
              <span className="weather-range">
                {weather.low}° / {weather.high}°
              </span>
            </div>

            <div className="metrics">
              <div className="metric">
                <span className="metric-label">最近截止</span>
                <span className="metric-value warn">
                  {facts.deadlineMinutesLeft === null
                    ? '—'
                    : formatDuration(facts.deadlineMinutesLeft)}
                </span>
              </div>
              <div className="metric">
                <span className="metric-label">驿站关门</span>
                <span className="metric-value">
                  {facts.parcelMinutesLeft > 0 ? formatDuration(facts.parcelMinutesLeft) : '已关门'}
                </span>
              </div>
              <div className="metric">
                <span className="metric-label">距{holiday.name}</span>
                <span className="metric-value">
                  {facts.holidayDays > 0 ? `${facts.holidayDays} 天` : '已放假'}
                </span>
              </div>
            </div>
          </section>

          {exam && left && (
            <button type="button" className="exam-strip" onClick={onOpenTasks}>
              <span className="exam-strip-days">
                <b>{left.value}</b>
                <span>{left.unit}</span>
              </span>
              <span className="exam-strip-main">
                <span className="exam-strip-label">{exam.pinned ? '置顶考试' : '最近考试'}</span>
                <span className="exam-strip-name">{exam.title}</span>
                <span className="exam-strip-meta">{examMeta(exam)}</span>
              </span>
              <span className="exam-strip-go" aria-hidden="true">
                →
              </span>
            </button>
          )}
        </div>
      </div>

      <section className="schedule">
        <div className="section-head">
          <h2>今天</h2>
          <span>7:00 — 24:00</span>
        </div>
        <Timeline now={now} courses={courses} deadlines={deadlines} parcels={parcels} rain={facts.rain} />
        <p className="source-note">
          天气来自 Open-Meteo{weather.source === 'live' ? '（实时）' : '（离线演示数据）'} · 课程与作业为演示数据
        </p>
      </section>
    </div>
  )
}
