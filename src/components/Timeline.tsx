import { DAY_END, DAY_START, PX_PER_MIN, formatTime } from '../lib/facts'
import type { Course, Deadline, Parcel } from '../types'

interface Props {
  now: number
  courses: Course[]
  deadlines: Deadline[]
  parcels: Parcel[]
  rain?: { start: number; end: number }
}

const HOURS = Array.from({ length: 17 }, (_, index) => DAY_START / 60 + index)

function topOf(minute: number): number {
  return (minute - DAY_START) * PX_PER_MIN
}

export default function Timeline({ now, courses, deadlines, parcels, rain }: Props) {
  const height = (DAY_END - DAY_START) * PX_PER_MIN
  const todayDeadlines = deadlines.filter((d) => d.dayOffset === 0)

  return (
    <div className="timeline" style={{ height }}>
      {HOURS.map((hour) => (
        <div key={`grid-${hour}`} className="tl-grid" style={{ top: topOf(hour * 60) }} />
      ))}

      <div className="tl-rail" />

      {HOURS.filter((hour) => hour % 2 === 1).map((hour) => (
        <span key={`label-${hour}`} className="tl-hour" style={{ top: topOf(hour * 60) }}>
          {String(hour).padStart(2, '0')}:00
        </span>
      ))}

      {rain && (
        <div
          className="tl-rain"
          style={{ top: topOf(rain.start), height: (rain.end - rain.start) * PX_PER_MIN }}
        >
          <span>降雨 {formatTime(rain.start)}–{formatTime(rain.end)}</span>
        </div>
      )}

      {courses.map((course) => {
        const state = course.end <= now ? 'past' : course.start <= now ? 'current' : 'future'
        return (
          <div
            key={course.id}
            className={`tl-course ${state}`}
            style={{ top: topOf(course.start), height: (course.end - course.start) * PX_PER_MIN }}
          >
            <div className="tl-course-name">{course.name}</div>
            <div className="tl-course-meta">
              {formatTime(course.start)}–{formatTime(course.end)} · {course.location}
            </div>
          </div>
        )
      })}

      {parcels.map((parcel) => {
        const top = topOf(parcel.closes)
        const flip = top > height - 70
        return (
          <div key={parcel.id} className="tl-marker parcel" style={{ top }}>
            <span className="tl-dot" />
            <div className={`tl-chip${flip ? ' flip' : ''}`}>
              <span className="tl-chip-title">{parcel.station}</span>
              <span className="tl-chip-meta">{parcel.code} · {formatTime(parcel.closes)} 关</span>
            </div>
          </div>
        )
      })}

      {todayDeadlines.map((deadline) => {
        const top = topOf(deadline.due)
        const flip = top > height - 70
        return (
          <div key={deadline.id} className="tl-marker deadline" style={{ top }}>
            <span className="tl-dot" />
            <div className={`tl-chip${flip ? ' flip' : ''}`}>
              <span className="tl-chip-title">{deadline.title}</span>
              <span className="tl-chip-meta">{formatTime(deadline.due)} 截止 · {deadline.source}</span>
            </div>
          </div>
        )
      })}

      <div className="tl-now" style={{ top: topOf(now) }}>
        <span className="tl-now-time">{formatTime(now)}</span>
        <span className="tl-now-line" />
        <span className="tl-now-dot" />
      </div>
    </div>
  )
}
