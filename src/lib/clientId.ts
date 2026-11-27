const KEY = 'campus.client.v1'
const PATTERN = /^[A-Za-z0-9_-]{8,64}$/

function createId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID().replace(/-/g, '')
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

let cached: string | null = null

/**
 * 每个浏览器一份匿名标识，只用来隔离数据，不含账号或个人信息。
 * 换浏览器、清缓存或换设备会得到新的标识，数据各自独立。
 */
export function clientId(): string {
  if (cached) return cached

  try {
    const saved = window.localStorage.getItem(KEY)
    if (saved && PATTERN.test(saved)) {
      cached = saved
      return cached
    }
    const next = createId()
    window.localStorage.setItem(KEY, next)
    cached = next
  } catch {
    cached = createId()
  }

  return cached
}
