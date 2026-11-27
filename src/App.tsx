import { useEffect, useMemo, useState } from 'react'
import './App.css'
import AuthSheet from './components/AuthSheet'
import MiniPlayer from './components/MiniPlayer'
import { deadlines, fallbackWeather, holiday, parcels } from './data/mock'
import { pickExam } from './lib/exams'
import { buildFacts, clampNow } from './lib/facts'
import { useAuth } from './lib/useAuth'
import { useLocalPlayer } from './lib/useLocalPlayer'
import { cachedWeather, fetchWeather } from './lib/weather'
import { useSchedule } from './lib/useSchedule'
import { useTaskStore } from './lib/useTaskStore'
import Fun from './pages/Fun'
import Life from './pages/Life'
import Tasks from './pages/Tasks'
import Today from './pages/Today'
import type { Course, Weather } from './types'

type Tab = 'today' | 'life' | 'tasks' | 'fun'

const EMPTY: Course[] = []

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'today', label: '今日' },
  { id: 'life', label: '生活' },
  { id: 'tasks', label: '任务' },
  { id: 'fun', label: '娱乐' },
]

const dateFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: 'long',
  day: 'numeric',
  weekday: 'long',
})

function App() {
  const [tab, setTab] = useState<Tab>('today')
  const [weather, setWeather] = useState<Weather>(() => cachedWeather() ?? fallbackWeather)
  const [now, setNow] = useState(() => clampNow(new Date()))
  const [dateLabel] = useState(() => dateFormatter.format(new Date()))
  const [todayIndex] = useState(() => new Date().getDay())
  const { week, addCourse, removeCourse } = useSchedule()
  const player = useLocalPlayer()
  const auth = useAuth()
  const taskStore = useTaskStore(auth.account?.uid ?? null)
  const pinnedExam = pickExam(taskStore.exams)
  const [authOpen, setAuthOpen] = useState(false)

  useEffect(() => {
    let alive = true
    fetchWeather().then((next) => {
      if (alive) setWeather(next)
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(clampNow(new Date())), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const todayCourses = week[todayIndex] ?? EMPTY

  const facts = useMemo(
    () => buildFacts({ now, courses: todayCourses, deadlines, parcels, weather, holiday }),
    [now, todayCourses, weather],
  )

  const progress = player.duration > 0 ? player.currentTime / player.duration : 0

  return (
    <div className={`app${player.current ? ' with-player' : ''}`}>
      <header className="topbar">
        <span className="date">{dateLabel}</span>
        <span className="campus">南昌 · 前湖校区</span>
        <nav className="desk-nav" aria-label="主导航">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`desk-tab${tab === item.id ? ' active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        {auth.enabled && (
          <button
            type="button"
            className={`account-btn${auth.account ? ' on' : ''}`}
            onClick={() => setAuthOpen(true)}
            aria-label={auth.account ? `账号 ${auth.account.label}` : '登录'}
          >
            {auth.account ? auth.account.label.slice(0, 1).toUpperCase() : '登录'}
          </button>
        )}
      </header>

      {tab === 'today' && (
        <Today
          weather={weather}
          now={now}
          courses={todayCourses}
          facts={facts}
          exam={pinnedExam}
          onOpenTasks={() => setTab('tasks')}
        />
      )}

      {tab === 'life' && (
        <Life
          weather={weather}
          now={now}
          holidayDays={facts.holidayDays}
          week={week}
          addCourse={addCourse}
          removeCourse={removeCourse}
        />
      )}

      {tab === 'fun' && <Fun player={player} />}

      {tab === 'tasks' && (
        <Tasks store={taskStore} account={auth.account} onOpenAuth={() => setAuthOpen(true)} />
      )}

      {authOpen && <AuthSheet auth={auth} onClose={() => setAuthOpen(false)} />}

      <div className="bottom">
        {player.current && tab !== 'fun' && (
          <MiniPlayer
            track={player.current}
            playing={player.playing}
            progress={progress}
            onToggle={player.toggle}
            onNext={() => player.step(1)}
            onOpen={() => setTab('fun')}
          />
        )}

        <nav className="tabbar">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`tab${tab === item.id ? ' active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <NavIcon name={item.id} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      <audio
        ref={player.localRef}
        src={player.current?.source === 'local' ? player.current.url : undefined}
        preload="metadata"
        hidden
        {...player.audioProps}
      />
      <audio
        ref={player.remoteRef}
        src={player.current?.source === 'jamendo' ? player.current.url : undefined}
        preload="metadata"
        hidden
        {...player.audioProps}
      />
    </div>
  )
}

function NavIcon({ name }: { name: Tab }) {
  if (name === 'today') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="4.1" />
        <path d="M12 3.4v1.9M12 18.7v1.9M3.4 12h1.9M18.7 12h1.9M5.9 5.9l1.3 1.3M16.8 16.8l1.3 1.3M18.1 5.9l-1.3 1.3M7.2 16.8l-1.3 1.3" />
      </svg>
    )
  }
  if (name === 'life') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3.6" y="3.6" width="7.1" height="7.1" rx="2" />
        <rect x="13.3" y="3.6" width="7.1" height="7.1" rx="2" />
        <rect x="3.6" y="13.3" width="7.1" height="7.1" rx="2" />
        <rect x="13.3" y="13.3" width="7.1" height="7.1" rx="2" />
      </svg>
    )
  }
  if (name === 'tasks') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M10 6.5h9M10 12h9M10 17.5h9" />
        <path d="M4.2 6.4l1.1 1.1 2-2M4.2 11.9l1.1 1.1 2-2M4.2 17.4l1.1 1.1 2-2" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9.2 17.6V6.4l9.6-2v9.8" />
      <circle cx="6.7" cy="17.9" r="2.6" />
      <circle cx="16.2" cy="16.1" r="2.6" />
    </svg>
  )
}

export default App
