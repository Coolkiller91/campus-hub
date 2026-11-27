import { isNativeApp } from './api'
import type { Exam, Todo } from './useTaskStore'

const ENV = (import.meta.env.VITE_TCB_ENV as string | undefined)?.trim()

/** 云登录与同步只在浏览器端开启；APK 内保持纯本地 */
export const cloudEnabled = !isNativeApp && Boolean(ENV)

/** 每位用户一条文档，文档 id 直接用 uid，靠 `_openid` 权限隔离 */
const COLLECTION = 'campus_store'

export interface CloudAccount {
  uid: string
  label: string
  email: string
}

export interface CloudSnapshot {
  exams: Exam[]
  todos: Todo[]
  doneIds: string[]
}

interface CloudUserInfo {
  uid?: string
  username?: string
  email?: string
}

interface CloudAuth {
  getLoginState(): Promise<{ user?: CloudUserInfo } | null>
  signIn(params: { username: string; password: string }): Promise<unknown>
  signUp(params: {
    email: string
    verification_code: string
    verification_token: string
    username: string
    password: string
  }): Promise<unknown>
  signOut(): Promise<unknown>
  getVerification(params: { email: string }): Promise<{
    verification_id?: string
    is_user?: boolean
  }>
  verify(params: {
    verification_id: string
    verification_code: string
  }): Promise<{ verification_token?: string }>
}

interface CloudDocument {
  exams?: Exam[]
  todos?: Todo[]
  doneIds?: string[]
}

interface CloudCollection {
  doc(id: string): {
    get(): Promise<unknown>
    set(params: { data: Record<string, unknown> }): Promise<unknown>
  }
}

interface CloudApp {
  auth(options?: { persistence: 'local' | 'session' | 'none' }): unknown
  database(): unknown
}

interface CloudSdk {
  init(config: { env: string }): CloudApp
}

let appPromise: Promise<CloudApp> | null = null
let authPromise: Promise<CloudAuth> | null = null

function cloudApp(): Promise<CloudApp> {
  if (!appPromise) {
    appPromise = import('@cloudbase/js-sdk').then((mod) => {
      const module = mod as unknown as { default?: CloudSdk }
      const sdk = module.default ?? (module as unknown as CloudSdk)
      return sdk.init({ env: ENV as string })
    })
  }
  return appPromise
}

function cloudAuth(): Promise<CloudAuth> {
  if (!authPromise) {
    authPromise = cloudApp().then(
      (app) => app.auth({ persistence: 'local' }) as unknown as CloudAuth,
    )
  }
  return authPromise
}

/** 云开发把错误放在 error_description 里，个别场景是 message/msg */
const ERROR_TEXT: Record<string, string> = {
  invalid_username_or_password: '用户名或密码不正确',
  user_not_found: '账号不存在，请先注册',
  invalid_password: '密码不正确',
}

export function messageOf(error: unknown): string {
  if (typeof error === 'string') return ERROR_TEXT[error] ?? error
  if (!error || typeof error !== 'object') return '操作失败，请稍后再试'
  const record = error as Record<string, unknown>
  for (const key of ['error_description', 'message', 'msg', 'error']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return ERROR_TEXT[value] ?? value
  }
  return '操作失败，请稍后再试'
}

function toAccount(state: { user?: CloudUserInfo } | null): CloudAccount | null {
  const user = state?.user
  if (!user?.uid) return null
  const email = user.email ?? ''
  return { uid: user.uid, label: user.username || email || user.uid, email }
}

/** 刷新页面后恢复登录态 */
export async function restoreAccount(): Promise<CloudAccount | null> {
  if (!cloudEnabled) return null
  try {
    const auth = await cloudAuth()
    return toAccount(await auth.getLoginState())
  } catch {
    return null
  }
}

export async function sendEmailCode(email: string) {
  const auth = await cloudAuth()
  const result = await auth.getVerification({ email })
  if (!result.verification_id) throw new Error('验证码发送失败，请稍后再试')
  return { verificationId: result.verification_id, isUser: Boolean(result.is_user) }
}

export async function verifyEmailCode(verificationId: string, code: string) {
  const auth = await cloudAuth()
  const result = await auth.verify({ verification_id: verificationId, verification_code: code })
  if (!result.verification_token) throw new Error('验证码校验失败')
  return result.verification_token
}

export async function loginWithPassword(username: string, password: string) {
  const auth = await cloudAuth()
  await auth.signIn({ username, password })
  const account = toAccount(await auth.getLoginState())
  if (!account) throw new Error('登录状态获取失败，请重试')
  return account
}

export async function registerWithEmail(input: {
  email: string
  username: string
  password: string
  code: string
  verificationId: string
}) {
  const auth = await cloudAuth()
  const token = await verifyEmailCode(input.verificationId, input.code)
  const result = await auth.signUp({
    email: input.email,
    verification_code: input.code,
    verification_token: token,
    username: input.username,
    password: input.password,
  })
  // signUp 失败时不会抛错，而是把错误放在返回值里
  const error = (result as { error?: unknown } | null)?.error
  if (error) throw error
  return loginWithPassword(input.username, input.password)
}

export async function logoutCloud() {
  const auth = await cloudAuth()
  await auth.signOut()
}

function firstDoc(response: unknown): CloudDocument | null {
  const data = (response as { data?: unknown } | null)?.data
  if (Array.isArray(data)) return (data[0] as CloudDocument) ?? null
  if (data && typeof data === 'object') return data as CloudDocument
  return null
}

function isMissingDoc(error: unknown): boolean {
  const code = `${(error as { code?: unknown })?.code ?? ''}`.toLowerCase()
  const message = `${(error as { message?: unknown })?.message ?? ''}`.toLowerCase()
  return (
    code.includes('document_not_exist') ||
    message.includes('not exist') ||
    message.includes('不存在')
  )
}

/** 读取该账号的整份数据；没有文档时返回 null */
export async function loadCloudSnapshot(uid: string): Promise<CloudSnapshot | null> {
  const app = await cloudApp()
  const db = app.database() as { collection(name: string): CloudCollection }
  let response: unknown
  try {
    response = await db.collection(COLLECTION).doc(uid).get()
  } catch (error) {
    if (isMissingDoc(error)) return null
    throw error
  }
  const doc = firstDoc(response)
  if (!doc) return null
  return {
    exams: Array.isArray(doc.exams) ? doc.exams : [],
    todos: Array.isArray(doc.todos) ? doc.todos : [],
    doneIds: Array.isArray(doc.doneIds) ? doc.doneIds : [],
  }
}

export async function saveCloudSnapshot(uid: string, snapshot: CloudSnapshot) {
  const app = await cloudApp()
  const db = app.database() as { collection(name: string): CloudCollection }
  await db.collection(COLLECTION).doc(uid).set({
    data: {
      exams: snapshot.exams,
      todos: snapshot.todos,
      doneIds: snapshot.doneIds,
      updatedAt: Date.now(),
    },
  })
}
