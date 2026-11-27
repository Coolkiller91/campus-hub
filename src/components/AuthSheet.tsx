import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { messageOf } from '../lib/cloud'
import type { useAuth } from '../lib/useAuth'

type Mode = 'login' | 'register'

interface Props {
  auth: ReturnType<typeof useAuth>
  onClose: () => void
}

export default function AuthSheet({ auth, onClose }: Props) {
  const [mode, setMode] = useState<Mode>('login')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [username, setUsername] = useState('')
  const [verificationId, setVerificationId] = useState('')
  const [countdown, setCountdown] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tip, setTip] = useState('')

  useEffect(() => {
    if (countdown <= 0) return
    const timer = window.setTimeout(() => setCountdown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [countdown])

  function switchMode(next: Mode) {
    setMode(next)
    setError('')
    setTip('')
  }

  async function sendCode() {
    const target = email.trim()
    if (!target) {
      setError('先填邮箱')
      return
    }
    setBusy(true)
    setError('')
    setTip('')
    try {
      const result = await auth.sendCode(target)
      setVerificationId(result.verificationId)
      setCountdown(60)
      setTip(result.isUser ? '该邮箱已注册，可直接去登录' : '验证码已发送，去邮箱查看')
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!account.trim() || !password) return
    setBusy(true)
    setError('')
    try {
      await auth.signIn(account.trim(), password)
      onClose()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function submitRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!verificationId) {
      setError('先点「发送验证码」')
      return
    }
    if (username.trim().length < 3) {
      setError('用户名至少 3 个字符')
      return
    }
    if (password.length < 6) {
      setError('密码至少 6 位')
      return
    }
    setBusy(true)
    setError('')
    try {
      await auth.signUp({
        email: email.trim(),
        username: username.trim(),
        password,
        code: code.trim(),
        verificationId,
      })
      onClose()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  async function handleSignOut() {
    setBusy(true)
    setError('')
    try {
      await auth.signOut()
      onClose()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-mask" onClick={onClose}>
      <div className="auth-sheet" onClick={(event) => event.stopPropagation()}>
        {auth.account ? (
          <>
            <div className="sheet-head">
              <b>账号</b>
              <span>云同步已开启</span>
            </div>
            <div className="auth-account">
              <span className="auth-avatar">{auth.account.label.slice(0, 1).toUpperCase()}</span>
              <div>
                <b>{auth.account.label}</b>
                <p>{auth.account.email || '已登录'}</p>
              </div>
            </div>
            <p className="auth-note">
              考试和待办会跟着账号同步到其他设备；退出后回到本机的访客数据。
            </p>
            {error && <p className="field-error">{error}</p>}
            <div className="sheet-actions">
              <button type="button" className="ghost" onClick={onClose}>
                关闭
              </button>
              <button type="button" className="primary" disabled={busy} onClick={handleSignOut}>
                退出登录
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="sheet-head">
              <b>{mode === 'login' ? '登录' : '注册'}</b>
              <span>数据跟着账号走</span>
            </div>

            <div className="auth-tabs">
              <button
                type="button"
                className={mode === 'login' ? 'active' : ''}
                onClick={() => switchMode('login')}
              >
                账号登录
              </button>
              <button
                type="button"
                className={mode === 'register' ? 'active' : ''}
                onClick={() => switchMode('register')}
              >
                邮箱注册
              </button>
            </div>

            {mode === 'login' ? (
              <form onSubmit={submitLogin}>
                <label className="field">
                  <span>用户名或邮箱</span>
                  <input
                    value={account}
                    onChange={(event) => setAccount(event.target.value)}
                    placeholder="用户名 / 邮箱"
                    autoCapitalize="none"
                    autoComplete="username"
                  />
                </label>
                <label className="field">
                  <span>密码</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="登录密码"
                    autoComplete="current-password"
                  />
                </label>
                {error && <p className="field-error">{error}</p>}
                <div className="sheet-actions">
                  <button type="button" className="ghost" onClick={onClose}>
                    取消
                  </button>
                  <button
                    type="submit"
                    className="primary"
                    disabled={busy || !account.trim() || !password}
                  >
                    {busy ? '登录中…' : '登录'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={submitRegister}>
                <label className="field">
                  <span>邮箱</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    autoCapitalize="none"
                    autoComplete="email"
                  />
                </label>
                <label className="field">
                  <span>邮箱验证码</span>
                  <div className="code-row">
                    <input
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      placeholder="6 位验证码"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                    <button type="button" disabled={busy || countdown > 0} onClick={sendCode}>
                      {countdown > 0 ? `${countdown}s` : '发送验证码'}
                    </button>
                  </div>
                </label>
                <label className="field">
                  <span>用户名</span>
                  <input
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    placeholder="登录用的用户名，至少 3 个字符"
                    autoCapitalize="none"
                    autoComplete="username"
                  />
                </label>
                <label className="field">
                  <span>密码</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="至少 6 位"
                    autoComplete="new-password"
                  />
                </label>
                {tip && <p className="auth-tip">{tip}</p>}
                {error && <p className="field-error">{error}</p>}
                <div className="sheet-actions">
                  <button type="button" className="ghost" onClick={onClose}>
                    取消
                  </button>
                  <button
                    type="submit"
                    className="primary"
                    disabled={
                      busy || !email.trim() || !code.trim() || !username.trim() || !password
                    }
                  >
                    {busy ? '处理中…' : '注册并登录'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  )
}
