import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const DB_PATH = process.env.DB_PATH ?? join(here, 'data.db')

mkdirSync(dirname(DB_PATH), { recursive: true })

export const db = new DatabaseSync(DB_PATH)
db.exec('PRAGMA journal_mode = WAL')
db.exec('PRAGMA foreign_keys = ON')

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL DEFAULT 1,
  name TEXT NOT NULL,
  teacher TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  day_of_week INTEGER NOT NULL,
  start_minute INTEGER NOT NULL,
  end_minute INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  course TEXT NOT NULL DEFAULT '',
  due_at TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '学习通'
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '个人',
  due_at TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exams (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  seat TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_courses_user_day ON courses (user_id, day_of_week, start_minute);
CREATE INDEX IF NOT EXISTS idx_tasks_user_done ON tasks (user_id, done, due_at);
CREATE INDEX IF NOT EXISTS idx_exams_user_date ON exams (user_id, date);
`

export function migrate() {
  db.exec(SCHEMA)
  // 老库没有 client_key：补一列匿名标识，并保证不同浏览器不会共用同一份数据
  const columns = db.prepare('PRAGMA table_info(users)').all()
  if (!columns.some((column) => column.name === 'client_key')) {
    db.exec('ALTER TABLE users ADD COLUMN client_key TEXT')
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_client_key ON users (client_key)')
}

/** 按浏览器匿名标识取用户，首次访问时自动建一条；同一标识复用同一份数据 */
export function getOrCreateUser(clientKey) {
  const found = db.prepare('SELECT id FROM users WHERE client_key = ?').get(clientKey)
  if (found) return found.id

  db.prepare('INSERT OR IGNORE INTO users (client_key, name, created_at) VALUES (?, ?, ?)').run(
    clientKey,
    '本机用户',
    new Date().toISOString(),
  )
  const row = db.prepare('SELECT id FROM users WHERE client_key = ?').get(clientKey)
  return row.id
}

function isoAt(dayOffset, minute) {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  date.setDate(date.getDate() + dayOffset)
  date.setMinutes(minute)
  return date.toISOString()
}

/** 首次启动写入与前端一致的演示数据，方便直接联调 */
export function seed() {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM users').get()
  if (n > 0) return

  const now = new Date().toISOString()
  db.exec('BEGIN')
  try {
    db.prepare('INSERT INTO users (id, name, created_at) VALUES (1, ?, ?)').run('张同学', now)

    const course = db.prepare(
      'INSERT INTO courses (user_id, name, teacher, location, day_of_week, start_minute, end_minute) VALUES (1, ?, ?, ?, ?, ?, ?)',
    )
    course.run('高等数学', '王老师', '教学楼 A301', 1, 8 * 60, 9 * 60 + 40)
    course.run('大学英语', '李老师', '外语楼 B204', 1, 10 * 60, 11 * 60 + 40)
    course.run('数据结构', '陈老师', '计算机楼 C402', 3, 14 * 60, 15 * 60 + 40)
    course.run('大学物理', '赵老师', '理科楼 D108', 5, 8 * 60, 9 * 60 + 40)

    const assignment = db.prepare(
      'INSERT INTO assignments (id, user_id, title, course, due_at, source) VALUES (?, 1, ?, ?, ?, ?)',
    )
    assignment.run('a1', '数据结构实验三报告', '数据结构', isoAt(0, 23 * 60 + 59), '学习通')
    assignment.run('a2', '高数习题 5.1', '高等数学', isoAt(1, 12 * 60), '学习通')
    assignment.run('a3', '大学物理章节测验', '大学物理', isoAt(1, 20 * 60), '学习通')

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
