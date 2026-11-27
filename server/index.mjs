import cors from 'cors'
import express from 'express'
import { db, getOrCreateUser, migrate, seed } from './db.mjs'
import { parseIcs } from './ics.mjs'

migrate()
seed()

const app = express()
const PORT = Number(process.env.PORT ?? 8787)

app.use(cors())
app.use(express.json({ limit: '2mb' }))

const CLIENT_ID = /^[A-Za-z0-9_-]{8,64}$/

/** 数据接口按浏览器匿名标识隔离；没有标识就拒绝，避免所有人落在同一个账户 */
function requireUser(req, res, next) {
  const clientId = req.get('x-client-id')
  if (typeof clientId !== 'string' || !CLIENT_ID.test(clientId)) {
    res.status(400).json({ error: '缺少有效的客户端标识' })
    return
  }
  try {
    req.userId = getOrCreateUser(clientId)
  } catch {
    res.status(500).json({ error: '客户端标识初始化失败' })
    return
  }
  next()
}

function toCourse(row) {
  return {
    id: String(row.id),
    name: row.name,
    teacher: row.teacher,
    location: row.location,
    dayOfWeek: row.day_of_week,
    start: row.start_minute,
    end: row.end_minute,
  }
}

function toTask(row) {
  return {
    id: row.id,
    title: row.title,
    source: row.source,
    dueAt: row.due_at,
    done: Boolean(row.done),
    createdAt: row.created_at,
  }
}

function toExam(row) {
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    time: row.time,
    location: row.location,
    seat: row.seat,
    pinned: Boolean(row.pinned),
  }
}

function toAssignment(row) {
  return {
    id: row.id,
    title: row.title,
    course: row.course,
    dueAt: row.due_at,
    source: row.source,
  }
}

function updateRow(table, id, fields, userId) {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined)
  if (entries.length === 0) return 0
  const sql = `UPDATE ${table} SET ${entries.map(([column]) => `${column} = ?`).join(', ')} WHERE id = ? AND user_id = ?`
  const info = db.prepare(sql).run(...entries.map(([, value]) => value), id, userId)
  return info.changes
}

app.get('/api/v1', (req, res) => {
  res.json({
    name: 'CampusHub API',
    version: '1.0.0',
    phase: 'Phase 1',
    endpoints: [
      'GET /health',
      'GET /weather?latitude&longitude',
      'GET|POST /courses',
      'PATCH|DELETE /courses/:id',
      'GET|POST /tasks',
      'PATCH|DELETE /tasks/:id',
      'GET|POST /exams',
      'PATCH|DELETE /exams/:id',
      'GET /assignments',
      'POST /schedule/import',
    ],
    limits: [
      '学习通账号抓取未实现：无开放接口，且不保存第三方账号凭据',
      '按浏览器本机匿名标识隔离数据，不含账号登录',
    ],
  })
})

app.get('/api/v1/health', (req, res) => {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM courses').get()
  res.json({
    ok: true,
    time: new Date().toISOString(),
    database: 'sqlite',
    courses: n,
  })
})

/* ---------- 天气：后端聚合 + 30 分钟缓存 ---------- */

const WEATHER_LABELS = {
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

const weatherCache = new Map()
const WEATHER_TTL = 30 * 60 * 1000

async function loadWeather(latitude, longitude) {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', String(latitude))
  url.searchParams.set('longitude', String(longitude))
  url.searchParams.set('hourly', 'temperature_2m,precipitation_probability,weather_code')
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
  )
  url.searchParams.set('timezone', 'Asia/Shanghai')
  url.searchParams.set('forecast_days', '7')

  const response = await fetch(url, { signal: AbortSignal.timeout(6000) })
  if (!response.ok) throw new Error(`upstream ${response.status}`)

  const data = await response.json()
  const times = data.hourly.time
  const shanghai = new Date(Date.now() + 8 * 3_600_000)
  const today = shanghai.toISOString().slice(0, 10)
  const currentHour = shanghai.getUTCHours()

  const hours = []
  times.forEach((time, index) => {
    if (!time.startsWith(today)) return
    hours.push({
      minute: Number(time.slice(11, 13)) * 60,
      temp: Math.round(data.hourly.temperature_2m[index]),
      rain: data.hourly.precipitation_probability?.[index] ?? 0,
    })
  })
  if (hours.length < 12) throw new Error('weather payload incomplete')

  const nowHour = hours.find((hour) => hour.minute === currentHour * 60) ?? hours[0]
  const code = data.hourly.weather_code?.[currentHour] ?? 3

  const daily = (data.daily?.time ?? []).slice(0, 7).map((date, index) => ({
    date,
    code: data.daily.weather_code?.[index] ?? 3,
    max: Math.round(data.daily.temperature_2m_max?.[index] ?? 21),
    min: Math.round(data.daily.temperature_2m_min?.[index] ?? 13),
    rain: data.daily.precipitation_probability_max?.[index] ?? 0,
  }))

  return {
    temp: nowHour.temp,
    code,
    label: WEATHER_LABELS[code] ?? '多云',
    rainProb: nowHour.rain,
    high: daily[0]?.max ?? nowHour.temp + 3,
    low: daily[0]?.min ?? nowHour.temp - 5,
    hours,
    daily,
    source: 'live',
  }
}

app.get('/api/v1/weather', async (req, res) => {
  const latitude = Number(req.query.latitude ?? 28.6833)
  const longitude = Number(req.query.longitude ?? 115.8583)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    res.status(400).json({ error: 'latitude/longitude 不合法' })
    return
  }

  const key = `${latitude.toFixed(3)},${longitude.toFixed(3)}`
  const hit = weatherCache.get(key)
  if (hit && Date.now() - hit.at < WEATHER_TTL) {
    res.json({ ...hit.data, cached: true })
    return
  }

  try {
    const data = await loadWeather(latitude, longitude)
    weatherCache.set(key, { at: Date.now(), data })
    res.json({ ...data, cached: false })
  } catch {
    if (hit) {
      res.json({ ...hit.data, cached: true, stale: true })
      return
    }
    res.status(502).json({ error: '天气服务暂不可用' })
  }
})

/* ---------- 课表 ---------- */

app.get('/api/v1/courses', requireUser, (req, res) => {
  const rows = db
    .prepare(
      'SELECT * FROM courses WHERE user_id = ? ORDER BY day_of_week, start_minute',
    )
    .all(req.userId)
  res.json(rows.map(toCourse))
})

app.post('/api/v1/courses', requireUser, (req, res) => {
  const { name, teacher = '', location = '', dayOfWeek, start, end } = req.body ?? {}
  if (typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'name 必填' })
    return
  }
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
    res.status(400).json({ error: 'dayOfWeek 需为 0-6' })
    return
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > 1440 || start >= end) {
    res.status(400).json({ error: 'start/end 不合法' })
    return
  }

  const info = db
    .prepare(
      'INSERT INTO courses (user_id, name, teacher, location, day_of_week, start_minute, end_minute) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run(req.userId, name.trim(), teacher, location, dayOfWeek, start, end)
  const row = db.prepare('SELECT * FROM courses WHERE id = ?').get(info.lastInsertRowid)
  res.status(201).json(toCourse(row))
})

app.patch('/api/v1/courses/:id', requireUser, (req, res) => {
  const body = req.body ?? {}
  const patch = {}
  if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name.trim()
  if (typeof body.teacher === 'string') patch.teacher = body.teacher
  if (typeof body.location === 'string') patch.location = body.location
  if (Number.isInteger(body.dayOfWeek)) patch.day_of_week = body.dayOfWeek
  if (Number.isInteger(body.start)) patch.start_minute = body.start
  if (Number.isInteger(body.end)) patch.end_minute = body.end

  const changes = updateRow('courses', req.params.id, patch, req.userId)
  if (changes === 0) {
    res.status(404).json({ error: '课程不存在' })
    return
  }
  const row = db.prepare('SELECT * FROM courses WHERE id = ?').get(req.params.id)
  res.json(toCourse(row))
})

app.delete('/api/v1/courses/:id', requireUser, (req, res) => {
  db.prepare('DELETE FROM courses WHERE id = ? AND user_id = ?').run(req.params.id, req.userId)
  res.json({ ok: true })
})

/* ---------- 任务 ---------- */

app.get('/api/v1/tasks', requireUser, (req, res) => {
  const source = typeof req.query.source === 'string' ? req.query.source : null
  const order = 'ORDER BY done ASC, due_at IS NULL, due_at ASC, created_at DESC'
  const rows = source
    ? db
        .prepare(`SELECT * FROM tasks WHERE user_id = ? AND source = ? ${order}`)
        .all(req.userId, source)
    : db.prepare(`SELECT * FROM tasks WHERE user_id = ? ${order}`).all(req.userId)
  res.json(rows.map(toTask))
})

app.post('/api/v1/tasks', requireUser, (req, res) => {
  const {
    id: rawId,
    title,
    source = '个人',
    dueAt = null,
    done = false,
    createdAt,
  } = req.body ?? {}
  if (typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'title 必填' })
    return
  }
  if (dueAt !== null && Number.isNaN(new Date(dueAt).getTime())) {
    res.status(400).json({ error: 'dueAt 需为 ISO 时间或 null' })
    return
  }

  const id =
    typeof rawId === 'string' && rawId.trim()
      ? rawId.trim()
      : `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  const created =
    typeof createdAt === 'string' && !Number.isNaN(new Date(createdAt).getTime())
      ? createdAt
      : new Date().toISOString()

  db.prepare(
    `INSERT INTO tasks (id, user_id, title, source, due_at, done, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       source = excluded.source,
       due_at = excluded.due_at,
       done = excluded.done`,
  ).run(id, req.userId, title.trim(), source, dueAt, done ? 1 : 0, created)
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
  res.status(201).json(toTask(row))
})

app.patch('/api/v1/tasks/:id', requireUser, (req, res) => {
  const body = req.body ?? {}
  const patch = {}
  if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim()
  if (typeof body.source === 'string') patch.source = body.source
  if (body.done !== undefined) patch.done = body.done ? 1 : 0
  if (body.dueAt !== undefined) {
    if (body.dueAt !== null && Number.isNaN(new Date(body.dueAt).getTime())) {
      res.status(400).json({ error: 'dueAt 需为 ISO 时间或 null' })
      return
    }
    patch.due_at = body.dueAt
  }

  const changes = updateRow('tasks', req.params.id, patch, req.userId)
  if (changes === 0) {
    res.status(404).json({ error: '任务不存在' })
    return
  }
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(req.params.id)
  res.json(toTask(row))
})

app.delete('/api/v1/tasks/:id', requireUser, (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(req.params.id, req.userId)
  res.json({ ok: true })
})

/* ---------- 考试 ---------- */

app.get('/api/v1/exams', requireUser, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM exams WHERE user_id = ? ORDER BY pinned DESC, date ASC')
    .all(req.userId)
  res.json(rows.map(toExam))
})

app.post('/api/v1/exams', requireUser, (req, res) => {
  const {
    id: rawId,
    title,
    date,
    time,
    location = '',
    seat = '',
    pinned = false,
  } = req.body ?? {}
  if (typeof title !== 'string' || !title.trim() || typeof date !== 'string' || typeof time !== 'string') {
    res.status(400).json({ error: 'title/date/time 必填' })
    return
  }

  const id =
    typeof rawId === 'string' && rawId.trim()
      ? rawId.trim()
      : `e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  if (pinned) db.prepare('UPDATE exams SET pinned = 0 WHERE user_id = ?').run(req.userId)
  db.prepare(
    `INSERT INTO exams (id, user_id, title, date, time, location, seat, pinned)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       date = excluded.date,
       time = excluded.time,
       location = excluded.location,
       seat = excluded.seat,
       pinned = excluded.pinned`,
  ).run(id, req.userId, title.trim(), date, time, location, seat, pinned ? 1 : 0)
  const row = db.prepare('SELECT * FROM exams WHERE id = ?').get(id)
  res.status(201).json(toExam(row))
})

app.patch('/api/v1/exams/:id', requireUser, (req, res) => {
  const body = req.body ?? {}
  const patch = {}
  if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim()
  if (typeof body.date === 'string') patch.date = body.date
  if (typeof body.time === 'string') patch.time = body.time
  if (typeof body.location === 'string') patch.location = body.location
  if (typeof body.seat === 'string') patch.seat = body.seat
  if (body.pinned !== undefined) {
    patch.pinned = body.pinned ? 1 : 0
    if (patch.pinned === 1) {
      db.prepare('UPDATE exams SET pinned = 0 WHERE user_id = ? AND id != ?').run(
        req.userId,
        req.params.id,
      )
    }
  }

  const changes = updateRow('exams', req.params.id, patch, req.userId)
  if (changes === 0) {
    res.status(404).json({ error: '考试不存在' })
    return
  }
  const row = db.prepare('SELECT * FROM exams WHERE id = ?').get(req.params.id)
  res.json(toExam(row))
})

app.delete('/api/v1/exams/:id', requireUser, (req, res) => {
  db.prepare('DELETE FROM exams WHERE id = ? AND user_id = ?').run(req.params.id, req.userId)
  res.json({ ok: true })
})

/* ---------- 作业（只读） ---------- */

app.get('/api/v1/assignments', requireUser, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM assignments WHERE user_id = ? ORDER BY due_at ASC')
    .all(req.userId)
  res.json(rows.map(toAssignment))
})

/* ---------- ICS 课表导入 ---------- */

app.post('/api/v1/schedule/import', requireUser, (req, res) => {
  const { ics, persist = false, replace = false } = req.body ?? {}
  if (typeof ics !== 'string' || !ics.includes('BEGIN:VCALENDAR')) {
    res.status(400).json({ error: '请提供有效的 ICS 文本' })
    return
  }

  const result = parseIcs(ics)
  let saved = 0

  if (persist && result.courses.length > 0) {
    const insert = db.prepare(
      'INSERT INTO courses (user_id, name, teacher, location, day_of_week, start_minute, end_minute) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    db.exec('BEGIN')
    try {
      if (replace) db.prepare('DELETE FROM courses WHERE user_id = ?').run(req.userId)
      for (const course of result.courses) {
        insert.run(
          req.userId,
          course.name,
          course.teacher,
          course.location,
          course.dayOfWeek,
          course.start,
          course.end,
        )
        saved += 1
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  res.json({
    events: result.events,
    imported: result.courses.length,
    skipped: result.skipped,
    saved,
    courses: result.courses,
  })
})

app.use((req, res) => {
  res.status(404).json({ error: '接口不存在' })
})

app.use((error, req, res, _next) => {
  if (error?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'JSON 格式错误' })
    return
  }
  console.error(error)
  res.status(500).json({ error: '服务内部错误' })
})

app.listen(PORT, () => {
  console.log(`CampusHub API → http://127.0.0.1:${PORT}/api/v1`)
})
