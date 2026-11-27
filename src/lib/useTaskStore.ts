import { useEffect, useState } from 'react'
import { syncEnabled } from './api'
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

/** 考试与待办保存在本机 localStorage，刷新不丢；学习通作业的完成状态单独存 */
export function useTaskStore() {
  const [exams, setExams] = useState<Exam[]>(() => read(EXAM_KEY, seedExams()))
  const [todos, setTodos] = useState<Todo[]>(() => read(TODO_KEY, [] as Todo[]))
  const [doneIds, setDoneIds] = useState<string[]>(() => read(DONE_KEY, [] as string[]))
  const [status, setStatus] = useState<SyncStatus>('local')
  // 首次渲染的本地快照，供启动同步判断哪些条目需要回推
  const [bootSnapshot] = useState(() => ({ exams, todos }))

  useEffect(() => write(EXAM_KEY, exams), [exams])
  useEffect(() => write(TODO_KEY, todos), [todos])
  useEffect(() => write(DONE_KEY, doneIds), [doneIds])

  // 启动时先渲染本地缓存，再拉取远端；本地独有的条目回推后端
  useEffect(() => {
    // 纯本地模式：状态停留在初始的 local，不发请求
    if (!syncEnabled) return

    let cancelled = false

    async function boot() {
      setStatus('syncing')
      try {
        const remote = await fetchRemote()
        if (cancelled) return

        const remoteExamIds = new Set(remote.exams.map((exam) => exam.id))
        const remoteTodoIds = new Set(remote.todos.map((todo) => todo.id))
        const localOnlyExams = bootSnapshot.exams.filter((exam) => !remoteExamIds.has(exam.id))
        const localOnlyTodos = bootSnapshot.todos.filter((todo) => !remoteTodoIds.has(todo.id))

        setExams((current) => mergeById(remote.exams, current))
        setTodos((current) => mergeById(remote.todos, current))

        await Promise.all([
          ...localOnlyExams.map((exam) => pushExam(exam)),
          ...localOnlyTodos.map((todo) => pushTodo(todo)),
        ])
        if (!cancelled) setStatus('synced')
      } catch {
        if (!cancelled) setStatus('offline')
      }
    }

    void boot()
    return () => {
      cancelled = true
    }
  }, [bootSnapshot])

  /** 纯本地模式下不发起任何请求，状态保持在 local */
  function track(task: () => Promise<unknown>) {
    if (!syncEnabled) return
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
    setExams((list) => {
      const cleared = input.pinned ? list.map((item) => ({ ...item, pinned: false })) : list
      return [...cleared, exam]
    })
    track(() => pushExam(exam))
  }

  function updateExam(id: string, input: ExamInput) {
    setExams((list) => {
      const cleared = input.pinned ? list.map((item) => ({ ...item, pinned: false })) : list
      return cleared.map((item) => (item.id === id ? { ...item, ...input } : item))
    })
    track(() => patchExam(id, input))
  }

  function removeExam(id: string) {
    setExams((list) => list.filter((item) => item.id !== id))
    track(() => removeExamRemote(id))
  }

  function togglePin(id: string) {
    const target = exams.find((item) => item.id === id)
    if (!target) return
    const pinned = !target.pinned
    setExams((list) =>
      list.map((item) => ({ ...item, pinned: item.id === id ? pinned : false })),
    )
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
    setTodos((list) => [todo, ...list])
    track(() => pushTodo(todo))
  }

  function toggleTodo(id: string) {
    const target = todos.find((item) => item.id === id)
    if (!target) return
    const done = !target.done
    setTodos((list) => list.map((item) => (item.id === id ? { ...item, done } : item)))
    track(() => patchTodo(id, { done }))
  }

  function removeTodo(id: string) {
    setTodos((list) => list.filter((item) => item.id !== id))
    track(() => removeTodoRemote(id))
  }

  function toggleHomework(id: string) {
    setDoneIds((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]))
  }

  return {
    exams,
    todos,
    doneIds,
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
