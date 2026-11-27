import { Capacitor } from '@capacitor/core'

/** 原生壳（APK）内默认纯本地运行，不依赖任何后端地址 */
export const isNativeApp = Capacitor.isNativePlatform()

/** 原生壳（APK）和公共纯静态站都不连后端，数据只留在本机 */
export const syncEnabled = !isNativeApp && import.meta.env.VITE_LOCAL_ONLY !== '1'

const BASE = (import.meta.env.VITE_API_BASE ?? '/api/v1').replace(/\/+$/, '')

/**
 * 网页端默认走同源代理 /api/v1（开发时由 vite 代理，部署时可反代）。
 */
export function apiUrl(path: string): string {
  return `${BASE}${path.startsWith('/') ? path : `/${path}`}`
}
