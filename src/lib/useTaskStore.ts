import { useEffect, useRef, useState } from 'react'
import { syncEnabled } from './api'
import { cloudEnabled, loadCloudSnapshot, saveCloudSnapshot } from './cloud'
import {
  fetchRemote,
  patchExam,
  patchTodo,
  pushExam,
  pushTodo,
  removeExamRemote,
  removeTodoRemote,
} from './sync'
import type { SyncStatus } from './sync'

export interface Exam {
  id: string
  title: string
  date: string
  time: string
  location: string
  seat: string
  pinned: boolean
}

export interface Todo {
  id: string
  title: string
  done: boolean
  createdAt: number
}

export type ExamInput = Omit<Exam, 'id'>

export type TaskStore = ReturnType<typeof useTaskStore>

const EXAM_KEY = 'campus.exams.v1'
const TODO_KEY = 'campus.todos.v1'
const DONE_KEY = 'campus.done.v1'

interface Snapshot {
  exams: Exam[]
  todos: Todo[]
  doneIds: string[]
}

/** owner 标记这份数据属于哪个账号（null 为访客），切换账号时避免串数据 */
interface StoreState extends Snapshot {
  owner: string | null
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 隐私模式或存储已满时忽略
  }
}

/** 登录后按 uid 分开存，换账号不会串数据 */
function storageKey(base: string, uid: string | null): string {
  return uid ? `${base}:${uid}` : base
}

function readSnapshot(uid: string | null): Snapshot {
  return {
    exams: read(storageKey(EXAM_KEY, uid), seedExams()),
    todos: read(storageKey(TODO_KEY, uid), [] as Todo[]),
    doneIds: read(storageKey(DONE_KEY, uid), [] as string[]),
  }
}

function writeSnapshot(uid: string | null, snapshot: Snapshot) {
  write(storageKey(EXAM_KEY, uid), snapshot.exams)
  write(storageKey(TODO_KEY, uid), snapshot.todos)
  write(storageKey(DONE_KEY, uid), snapshot.doneIds)
}

const pad = (value: number) => String(value).padStart(2, '0')

function dateAfter(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function seedExams(): Exam[] {
  return [
    {
      id: 'seed-1',
      title: '数据结构期末',
      date: dateAfter(18),
      time: '09:00',
      location: '教学楼 A301',
      seat: 'A-27',
      pinned: true,
    },
    {
      id: 'seed-2',
      title: '英语四级',
      date: dateAfter(32),
      time: '09:00',
      location: '教学楼 D108',
      seat: '待定',
      pinned: false,
    },
  ]
}

/**
 * 考试与待办：未登录时只存本机，登录后按账号存本机并整份同步到云端。
 * 云同步优先；没有云环境时才走本机 Express 后端（开发用）。
 */
export function useTaskStore(uid: string | null) {
  const [state, setState] = useState<StoreState>(() => ({ owner: null, ...readSnapshot(null) }))
  const [status, setStatus] = useState<SyncStatus>('local')
  // 云端合并完成前不回写，避免用本机数据盖掉云端
  const [syncedUid, setSyncedUid] = useState<string | null>(null)

  const latest = useRef(state)

  useEffect(() => {
    latest.current = state
  }, [state])

  // 登录 / 退出时切换成对应账号在本机的缓存
  useEffect(() => {
    if (state.owner === uid) return
    setState({ owner: uid, ...readSnapshot(uid) })
    setSyncedUid(null)
    setStatus('local')
  }, [uid, state.owner])

  // 本机缓存始终写在当前账号的键下
  useEffect(() => {
    if (state.owner !== uid) return
    writeSnapshot(uid, state)
  }, [uid, state])

  // 云模式：拉云端整份数据，与本机合并后回写
  useEffect(() => {
    if (!cloudEnabled || !uid || state.owner !== uid) return
    let cancelled = false
    setStatus('syncing')

    loadCloudSnapshot(uid)
      .then((remote) => {
        if (cancelled) return
        const local = latest.current
        if (local.owner !== uid) return
        const merged: Snapshot = {
          exams: mergeById(remote?.exams ?? [], local.exams),
          todos: mergeById(remote?.todos ?? [], local.todos),
          doneIds: [...new Set([...(remote?.doneIds ?? []), ...local.doneIds])],
        }
        setState({ owner: uid, ...merged })
        setSyncedUid(uid)
        setStatus('synced')
      })
      .catch(() => {
        if (!cancelled) setStatus('offline')
      })

    return () => {
      cancelled = true
    }
  }, [uid, state.owner])

  // 云模式：本地变更后防抖整份保存
  useEffect(() => {
    if (!cloudEnabled || !uid || state.owner !== uid || syncedUid !== uid) return
    const timer = window.setTimeout(() => {
      saveCloudSnapshot(uid, {
        exams: state.exams,
        todos: state.todos,
        doneIds: state.doneIds,
      }).then(
        () => setStatus('synced'),
        () => setStatus('offline'),
      )
    }, 600)
    return () => window.clearTimeout(timer)
  }, [uid, state, syncedUid])

  // 没有云环境时保留原来的本机后端同步
  useEffect(() => {
    if (cloudEnabled || !syncEnabled || state.owner !== uid) return
    let cancelled = false
    setStatus('syncing')

    fetchRemote()
      .then((remote) => {
        if (cancelled) return
        const local = latest.current
        if (local.owner !== uid) return
        const remoteExamIds = new Set(remote.exams.map((exam) => exam.id))
        const remoteTodoIds = new Set(remote.todos.map((todo) => todo.id))
        setState({
          owner: uid,
          exams: mergeById(remote.exams, local.exams),
          todos: mergeById(remote.todos, local.todos),
          doneIds: local.doneIds,
        })
        setStatus('synced')
        const localOnlyExams = local.exams.filter((exam) => !remoteExamIds.has(exam.id))
        const localOnlyTodos = local.todos.filter((todo) => !remoteTodoIds.has(todo.id))
        void Promise.all([...localOnlyExams.map(pushExam), ...localOnlyTodos.map(pushTodo)])
      })
      .catch(() => {
        if (!cancelled) setStatus('offline')
      })

    return () => {
      cancelled = true
    }
  }, [uid, state.owner])

  /** 只有走本机后端时才逐条上报；云模式由整份保存负责 */
  function track(task: () => Promise<unknown>) {
    if (cloudEnabled || !syncEnabled) return
    task().then(
      () => setStatus('synced'),
      () => setStatus('offline'),
    )
  }

  function addExam(input: ExamInput) {
    const exam: Exam = {
      ...input,
      id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    }
    setState((prev) => {
      const cleared = input.pinned
        ? prev.exams.map((item) => ({ ...item, pinned: false }))
        : prev.exams
      return { ...prev, exams: [...cleared, exam] }
    })
    track(() => pushExam(exam))
  }

  function updateExam(id: string, input: ExamInput) {
    setState((prev) => {
      const cleared = input.pinned
        ? prev.exams.map((item) => ({ ...item, pinned: false }))
        : prev.exams
      return {
        ...prev,
        exams: cleared.map((item) => (item.id === id ? { ...item, ...input } : item)),
      }
    })
    track(() => patchExam(id, input))
  }

  function removeExam(id: string) {
    setState((prev) => ({ ...prev, exams: prev.exams.filter((item) => item.id !== id) }))
    track(() => removeExamRemote(id))
  }

  function togglePin(id: string) {
    const target = state.exams.find((item) => item.id === id)
    if (!target) return
    const pinned = !target.pinned
    setState((prev) => ({
      ...prev,
      exams: prev.exams.map((item) => ({ ...item, pinned: item.id === id ? pinned : false })),
    }))
    track(() => patchExam(id, { pinned }))
  }

  function addTodo(title: string) {
    const text = title.trim()
    if (!text) return
    const todo: Todo = {
      id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: text,
      done: false,
      createdAt: Date.now(),
    }
    setState((prev) => ({ ...prev, todos: [todo, ...prev.todos] }))
    track(() => pushTodo(todo))
  }

  function toggleTodo(id: string) {
    const target = state.todos.find((item) => item.id === id)
    if (!target) return
    const done = !target.done
    setState((prev) => ({
      ...prev,
      todos: prev.todos.map((item) => (item.id === id ? { ...item, done } : item)),
    }))
    track(() => patchTodo(id, { done }))
  }

  function removeTodo(id: string) {
    setState((prev) => ({ ...prev, todos: prev.todos.filter((item) => item.id !== id) }))
    track(() => removeTodoRemote(id))
  }

  function toggleHomework(id: string) {
    setState((prev) => ({
      ...prev,
      doneIds: prev.doneIds.includes(id)
        ? prev.doneIds.filter((item) => item !== id)
        : [...prev.doneIds, id],
    }))
  }

  return {
    exams: state.exams,
    todos: state.todos,
    doneIds: state.doneIds,
    status,
    addExam,
    updateExam,
    removeExam,
    togglePin,
    addTodo,
    toggleTodo,
    removeTodo,
    toggleHomework,
  }
}

function mergeById<T extends { id: string }>(remote: T[], local: T[]): T[] {
  const map = new Map(remote.map((item) => [item.id, item]))
  for (const item of local) {
    if (!map.has(item.id)) map.set(item.id, item)
  }
  return [...map.values()]
}
