import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { deadlines } from '../data/mock'
import { cloudEnabled } from '../lib/cloud'
import type { CloudAccount } from '../lib/cloud'
import { examAt, examCountdown, examMeta } from '../lib/exams'
import { formatDuration, formatTime } from '../lib/facts'
import type { SyncStatus } from '../lib/sync'
import type { Exam, TaskStore } from '../lib/useTaskStore'

type Filter = 'all' | 'xuexitong' | 'personal'

interface TaskItem {
  id: string
  title: string
  source: '学习通' | '个人'
  due: number | null
  done: boolean
}

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'xuexitong', label: '学习通' },
  { id: 'personal', label: '个人' },
]

const SYNC_LABEL: Record<SyncStatus, string> = {
  local: '本地',
  syncing: '同步中',
  synced: '已同步',
  offline: '未连接',
}

const pad = (value: number) => String(value).padStart(2, '0')

function dateAfter(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function dueText(due: number): string {
  const date = new Date(due)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const target = new Date(due)
  target.setHours(0, 0, 0, 0)
  const days = Math.round((target.getTime() - start.getTime()) / 86_400_000)
  const day = days === 0 ? '今天' : days === 1 ? '明天' : `${date.getMonth() + 1}/${date.getDate()}`
  return `${day} ${formatTime(date.getHours() * 60 + date.getMinutes())}`
}

export default function Tasks({
  store,
  account,
  onOpenAuth,
}: {
  store: TaskStore
  account: CloudAccount | null
  onOpenAuth: () => void
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(dateAfter(1))
  const [time, setTime] = useState('09:00')
  const [location, setLocation] = useState('')
  const [seat, setSeat] = useState('')
  const [pinned, setPinned] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const [todayStart] = useState(() => {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    return date.getTime()
  })

  const items = useMemo<TaskItem[]>(() => {
    const homework: TaskItem[] = deadlines.map((item) => ({
      id: `hw-${item.id}`,
      title: item.title,
      source: '学习通',
      due: todayStart + item.dayOffset * 86_400_000 + item.due * 60_000,
      done: store.doneIds.includes(`hw-${item.id}`),
    }))
    const personal: TaskItem[] = store.todos.map((item) => ({
      id: item.id,
      title: item.title,
      source: '个人',
      due: null,
      done: item.done,
    }))

    return [...homework, ...personal].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1
      if (a.due !== null && b.due !== null) return a.due - b.due
      if (a.due !== null) return -1
      if (b.due !== null) return 1
      return a.title.localeCompare(b.title, 'zh-CN')
    })
  }, [todayStart, store.doneIds, store.todos])

  const visible = items.filter((item) => {
    if (filter === 'all') return true
    return filter === 'xuexitong' ? item.source === '学习通' : item.source === '个人'
  })
  const pending = visible.filter((item) => !item.done).length

  const sortedExams = useMemo(
    () =>
      [...store.exams].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        return examAt(a) - examAt(b)
      }),
    [store.exams],
  )

  const upcoming = [...store.exams]
    .filter((exam) => examAt(exam) > nowMs)
    .sort((a, b) => examAt(a) - examAt(b))
  const hero = store.exams.find((exam) => exam.pinned) ?? upcoming[0] ?? null
  const heroLeft = hero ? examCountdown(hero) : null

  const validExam = title.trim().length > 0 && Boolean(date) && Boolean(time)

  function submitTodo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    store.addTodo(text)
    setText('')
  }

  function openAdd() {
    setEditingId(null)
    setTitle('')
    setDate(dateAfter(1))
    setTime('09:00')
    setLocation('')
    setSeat('')
    setPinned(false)
    setOpen(true)
  }

  function openEdit(exam: Exam) {
    setEditingId(exam.id)
    setTitle(exam.title)
    setDate(exam.date)
    setTime(exam.time)
    setLocation(exam.location)
    setSeat(exam.seat)
    setPinned(exam.pinned)
    setOpen(true)
  }

  function submitExam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!validExam) return
    const input = {
      title: title.trim(),
      date,
      time,
      location: location.trim(),
      seat: seat.trim(),
      pinned,
    }
    if (editingId) {
      store.updateExam(editingId, input)
    } else {
      store.addExam(input)
    }
    setOpen(false)
  }

  return (
    <div className="tasks">
      <div className="page-head">
        <h1>任务</h1>
        <p>
          考试倒计时和待办，集中在这里。
          <span className={`sync-badge ${store.status}`}>{SYNC_LABEL[store.status]}</span>
          {account ? (
            <span className="sync-account">{account.label}</span>
          ) : (
            cloudEnabled && (
              <button type="button" className="sync-login" onClick={onOpenAuth}>
                登录同步
              </button>
            )
          )}
        </p>
      </div>

      <section className="block">
        <div className="block-head">
          <h2>考试</h2>
          <button type="button" className="text-btn" onClick={openAdd}>
            + 添加考试
          </button>
        </div>

        {hero && heroLeft ? (
          <div className={`exam-hero${heroLeft.past ? ' past' : ''}`}>
            <div className="exam-hero-top">
              <div>
                <div className="exam-big">
                  {heroLeft.value}
                  <span>{heroLeft.unit}</span>
                </div>
                <div className="exam-hero-name">{hero.title}</div>
              </div>
              <button type="button" className="text-btn" onClick={() => store.togglePin(hero.id)}>
                {hero.pinned ? '取消置顶' : '置顶'}
              </button>
            </div>
            <p className="exam-hero-meta">{examMeta(hero)}</p>
          </div>
        ) : (
          <p className="empty">还没有考试安排，添加一场就能开始倒计时。</p>
        )}

        {sortedExams.length > 0 && (
          <div className="exam-list">
            {sortedExams.map((exam) => {
              const left = examCountdown(exam)
              return (
                <div className={`exam-row${left.past ? ' past' : ''}`} key={exam.id}>
                  <button type="button" className="exam-row-main" onClick={() => openEdit(exam)}>
                    <span className="exam-title">{exam.title}</span>
                    <span className="exam-sub">{examMeta(exam)}</span>
                  </button>
                  <span className="exam-count">
                    {left.value} {left.unit}
                  </span>
                  <button
                    type="button"
                    className="text-btn"
                    onClick={() => store.togglePin(exam.id)}
                  >
                    {exam.pinned ? '取消置顶' : '置顶'}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>待办</h2>
          <span>{pending} 项未完成</span>
        </div>

        <div className="task-filters">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`filter-chip${filter === item.id ? ' active' : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form className="task-add" onSubmit={submitTodo}>
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="添加个人待办…"
            aria-label="添加个人待办"
          />
          <button type="submit" disabled={!text.trim()}>
            添加
          </button>
        </form>

        {visible.length === 0 ? (
          <p className="empty">
            {filter === 'personal' ? '还没有个人待办，上面输入一条就行。' : '这个筛选下没有待办。'}
          </p>
        ) : (
          <div className="task-list">
            {visible.map((item) => {
              const left = item.due === null ? null : item.due - nowMs
              const hot = left !== null && left > 0 && left <= 6 * 3_600_000
              return (
                <div className={`task-row${item.done ? ' done' : ''}`} key={item.id}>
                  <button
                    type="button"
                    className={`task-check${item.done ? ' done' : ''}`}
                    onClick={() =>
                      item.source === '个人'
                        ? store.toggleTodo(item.id)
                        : store.toggleHomework(item.id)
                    }
                    aria-label={item.done ? '标记为未完成' : '标记为完成'}
                  >
                    {item.done && (
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M6 12.5 10 16.5 18 7.5" />
                      </svg>
                    )}
                  </button>
                  <div className="task-main">
                    <span className={`task-title${item.done ? ' done' : ''}`}>{item.title}</span>
                    <span className="task-meta">
                      {item.source}
                      {item.due !== null && ` · ${dueText(item.due)} 截止`}
                    </span>
                  </div>
                  {left !== null && !item.done && (
                    <span className={`task-due${hot ? ' hot' : ''}`}>
                      {left > 0 ? formatDuration(Math.ceil(left / 60_000)) : '已截止'}
                    </span>
                  )}
                  {item.source === '个人' && (
                    <button
                      type="button"
                      className="task-del"
                      onClick={() => store.removeTodo(item.id)}
                      aria-label={`删除${item.title}`}
                    >
                      删除
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {open && (
        <div className="sheet-mask" onClick={() => setOpen(false)}>
          <form className="sheet" onClick={(event) => event.stopPropagation()} onSubmit={submitExam}>
            <div className="sheet-head">
              <b>{editingId ? '编辑考试' : '添加考试'}</b>
              <span>{editingId ? '修改后保存' : '写清楚考场和座位'}</span>
            </div>
            <label className="field">
              <span>考试名称</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="例如：数据结构期末"
                autoFocus
              />
            </label>
            <div className="field-row">
              <label className="field">
                <span>日期</span>
                <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              </label>
              <label className="field">
                <span>时间</span>
                <input type="time" value={time} onChange={(event) => setTime(event.target.value)} />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span>地点</span>
                <input
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="教学楼 A301"
                />
              </label>
              <label className="field">
                <span>座位</span>
                <input
                  value={seat}
                  onChange={(event) => setSeat(event.target.value)}
                  placeholder="A-27"
                />
              </label>
            </div>
            <label className="pin-field">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(event) => setPinned(event.target.checked)}
              />
              <span>置顶为首页倒计时</span>
            </label>
            {editingId && (
              <button
                type="button"
                className="sheet-danger"
                onClick={() => {
                  store.removeExam(editingId)
                  setOpen(false)
                }}
              >
                删除这场考试
              </button>
            )}
            <div className="sheet-actions">
              <button type="button" className="ghost" onClick={() => setOpen(false)}>
                取消
              </button>
              <button type="submit" className="primary" disabled={!validExam}>
                保存
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
