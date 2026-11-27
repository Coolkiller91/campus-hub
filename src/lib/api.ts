const BASE = (import.meta.env.VITE_API_BASE ?? '/api/v1').replace(/\/+$/, '')

/**
 * 浏览器端默认走同源代理 /api/v1；
 * 打包成原生 App 时设置 VITE_API_BASE 指向局域网或线上后端。
 */
export function apiUrl(path: string): string {
  return `${BASE}${path.startsWith('/') ? path : `/${path}`}`
}
