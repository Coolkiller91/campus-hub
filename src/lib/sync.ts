import type { Exam, Todo } from './useTaskStore'
import { apiUrl } from './api'
import { clientId } from './clientId'

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline'

interface RemoteTask {
  id: string
  title: string
  source: string
  dueAt: string | null
  done: boolean
  createdAt: string
}

export interface RemoteSnapshot {
  todos: Todo[]
  exams: Exam[]
}

const TIMEOUT = 3500

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Client-Id': clientId(),
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(TIMEOUT),
  })
  if (!response.ok) throw new Error(`api ${response.status}`)
  return (await response.json()) as T
}

/** 只同步个人待办；学习通作业来自演示数据，不进后端 */
export async function fetchRemote(): Promise<RemoteSnapshot> {
  const [tasks, exams] = await Promise.all([
    request<RemoteTask[]>(`/tasks?source=${encodeURIComponent('个人')}`),
    request<Exam[]>('/exams'),
  ])

  return {
    todos: tasks.map((task) => ({
      id: task.id,
      title: task.title,
      done: task.done,
      createdAt: new Date(task.createdAt).getTime() || Date.now(),
    })),
    exams,
  }
}

export function pushTodo(todo: Todo) {
  return request('/tasks', {
    method: 'POST',
    body: JSON.stringify({
      id: todo.id,
      title: todo.title,
      source: '个人',
      dueAt: null,
      done: todo.done,
      createdAt: new Date(todo.createdAt).toISOString(),
    }),
  })
}

export function patchTodo(id: string, patch: { title?: string; done?: boolean }) {
  return request(`/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export function removeTodoRemote(id: string) {
  return request(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function pushExam(exam: Exam) {
  return request('/exams', {
    method: 'POST',
    body: JSON.stringify(exam),
  })
}

export function patchExam(id: string, patch: Partial<Exam>) {
  return request(`/exams/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
}

export function removeExamRemote(id: string) {
  return request(`/exams/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
