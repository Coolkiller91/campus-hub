import { useEffect, useState } from 'react'
import {
  cloudEnabled,
  loginWithPassword,
  logoutCloud,
  registerWithEmail,
  restoreAccount,
  sendEmailCode,
} from './cloud'
import type { CloudAccount } from './cloud'

/** 账号状态：浏览器端接 CloudBase，APK 内全部关闭 */
export function useAuth() {
  const [account, setAccount] = useState<CloudAccount | null>(null)

  useEffect(() => {
    if (!cloudEnabled) return
    let alive = true
    restoreAccount().then((next) => {
      if (alive) setAccount(next)
    })
    return () => {
      alive = false
    }
  }, [])

  async function signIn(username: string, password: string) {
    const next = await loginWithPassword(username, password)
    setAccount(next)
    return next
  }

  async function signUp(input: {
    email: string
    username: string
    password: string
    code: string
    verificationId: string
  }) {
    const next = await registerWithEmail(input)
    setAccount(next)
    return next
  }

  async function signOut() {
    await logoutCloud()
    setAccount(null)
  }

  return {
    enabled: cloudEnabled,
    account,
    sendCode: sendEmailCode,
    signIn,
    signUp,
    signOut,
  }
}
