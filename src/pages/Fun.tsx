import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import Books from '../components/Books'
import NowPlaying from '../components/NowPlaying'
import { fetchPlaylists, loadClientId, saveClientId } from '../lib/jamendo'
import { NOISES, noise } from '../lib/noise'
import type { NoiseId } from '../lib/noise'
import { formatClock } from '../lib/tracks'
import type { LocalPlayer } from '../lib/useLocalPlayer'

const ACCEPT = 'audio/*,.mp3,.m4a,.flac,.wav,.ogg,.aac'

export default function Fun({ player }: { player: LocalPlayer }) {
  const folderRef = useRef<HTMLInputElement | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const [clientId, setClientId] = useState(loadClientId)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [jamError, setJamError] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [noiseId, setNoiseId] = useState<NoiseId | null>(() => noise.active)
  const [section, setSection] = useState<'music' | 'books'>('music')

  useEffect(() => {
    folderRef.current?.setAttribute('webkitdirectory', '')
    folderRef.current?.setAttribute('directory', '')
  }, [])

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files
    if (files && files.length > 0) void player.importFiles(files)
    event.target.value = ''
  }

  async function toggleNoise(id: NoiseId) {
    const next = await noise.toggle(id)
    setNoiseId(next)
  }

  async function loadOnline(search = '') {
    const id = clientId.trim()
    if (!id) {
      setJamError('请先填写 Jamendo client_id')
      return
    }
    setLoading(true)
    setJamError('')
    try {
      const list = await fetchPlaylists(id, search)
      if (list.length === 0) {
        setJamError('没有找到可播放的歌单，换个关键词再试')
        return
      }
      saveClientId(id)
      player.loadRemote(list)
    } catch {
      setJamError('请求失败：检查 client_id、网络，或接口的跨域设置')
    } finally {
      setLoading(false)
    }
  }

  const hasLocal = player.source === 'local' && player.playlists.length > 0
  const isOnline = player.source === 'jamendo'
  const showPlayer = player.current !== null

  return (
    <div className="fun">
      <div className="page-head">
        <h1>娱乐</h1>
        <p>
          {section === 'music'
            ? '本地文件或开放曲库，都在这一页。'
            : '导入 EPUB 或 TXT，接着上次的进度读。'}
        </p>
      </div>

      <div className="source-tabs">
        <button
          type="button"
          className={`source-tab${section === 'music' ? ' active' : ''}`}
          onClick={() => setSection('music')}
        >
          音乐
        </button>
        <button
          type="button"
          className={`source-tab${section === 'books' ? ' active' : ''}`}
          onClick={() => setSection('books')}
        >
          书籍
        </button>
      </div>

      {section === 'books' && <Books />}

      {section === 'music' && (
        <>
          <div className="source-tabs sub">
            <button
              type="button"
              className={`source-tab${player.source === 'local' ? ' active' : ''}`}
          onClick={() => player.setSource('local')}
        >
          本地音乐
        </button>
        <button
          type="button"
          className={`source-tab${isOnline ? ' active' : ''}`}
          onClick={() => player.setSource('jamendo')}
        >
          在线曲库
        </button>
      </div>

      {showPlayer && <PlayerCard player={player} onExpand={() => setExpanded(true)} />}

      {player.source === 'local' && !hasLocal && (
        <section className="import-zone">
          <span className="import-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M9.2 17.6V6.4l9.6-2v9.8" />
              <circle cx="6.7" cy="17.9" r="2.6" />
              <circle cx="16.2" cy="16.1" r="2.6" />
            </svg>
          </span>
          <b>还没有歌单</b>
          <p>选一个音乐文件夹，文件夹名会变成歌单名。</p>
          <div className="import-actions">
            <button type="button" className="primary" onClick={() => folderRef.current?.click()}>
              选择音乐文件夹
            </button>
            <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>
              选择歌曲文件
            </button>
          </div>
          <span className="import-hint">支持 mp3 / m4a / flac / wav · 不会上传到任何服务器</span>
        </section>
      )}

      {hasLocal && (
        <section className="block">
          <div className="block-head">
            <h2>歌单</h2>
            <div className="head-actions">
              <span>{player.queue.length} 首</span>
              <button type="button" className="text-btn" onClick={() => folderRef.current?.click()}>
                重新导入
              </button>
            </div>
          </div>
          <PlaylistBar player={player} />
          <TrackList player={player} />
        </section>
      )}

      {isOnline && (
        <>
          <section className="jam-panel">
            <div className="jam-field">
              <input
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                placeholder="Jamendo client_id"
                spellCheck={false}
                aria-label="Jamendo client_id"
              />
              <button type="button" onClick={() => void loadOnline(query)} disabled={loading}>
                {loading ? '加载中' : '加载歌单'}
              </button>
            </div>
            <div className="jam-field">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索歌单，例如 jazz / piano"
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void loadOnline(query)
                }}
                aria-label="搜索歌单"
              />
              <button
                type="button"
                className="jam-ghost"
                onClick={() => void loadOnline(query)}
                disabled={loading}
              >
                搜索
              </button>
            </div>
            {jamError && <p className="field-error">{jamError}</p>}
            <p className="jam-hint">
              client_id 在{' '}
              <a href="https://devportal.jamendo.com/" target="_blank" rel="noreferrer">
                devportal.jamendo.com
              </a>{' '}
              免费申请，曲库为 CC 授权音乐。加载后会替换当前在线歌单。
            </p>
          </section>

          {player.playlists.length > 0 && (
            <section className="block">
              <div className="block-head">
                <h2>歌单</h2>
                <span>{player.queue.length} 首</span>
              </div>
              <PlaylistBar player={player} />
              <TrackList player={player} />
            </section>
          )}
        </>
      )}

      <section className="block">
        <div className="block-head">
          <h2>专注白噪音</h2>
          <span>可与音乐同时播放</span>
        </div>
        <div className="noise-grid">
          {NOISES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`noise-card${noiseId === item.id ? ' active' : ''}`}
              onClick={() => void toggleNoise(item.id)}
            >
              <span className="noise-name">{item.name}</span>
              <span className="noise-hint">{item.hint}</span>
              <span className="noise-state">{noiseId === item.id ? '停止' : '播放'}</span>
            </button>
          ))}
        </div>
          </section>
        </>
      )}

      <input ref={folderRef} type="file" accept={ACCEPT} multiple hidden onChange={handleFiles} />
      <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={handleFiles} />

      <p className="source-note">
        {section === 'music'
          ? '本地文件不会离开这台设备；在线曲库通过 Jamendo 官方接口获取 CC 授权音乐。'
          : '书籍与阅读进度只保存在本机浏览器。'}
      </p>

      {expanded && <NowPlaying player={player} onClose={() => setExpanded(false)} />}
    </div>
  )
}

function PlayerCard({ player, onExpand }: { player: LocalPlayer; onExpand: () => void }) {
  const track = player.current
  if (!track) return null

  return (
    <section className="player">
      <div className="player-head">
        <span className="auto-chip">
          {player.source === 'jamendo' ? 'Jamendo · CC 授权' : '本地文件'}
        </span>
        <span className="player-state">{player.playing ? '正在播放' : '已暂停'}</span>
      </div>

      <div className="track-hero">
        <button type="button" className="cover-btn" onClick={onExpand} aria-label="打开全屏歌词">
          {track.cover ? (
            <img className="cover" src={track.cover} alt="" loading="lazy" />
          ) : (
            <span className="cover cover-fallback" aria-hidden="true">
              {track.title.slice(0, 1)}
            </span>
          )}
        </button>
        <div className="track-hero-text">
          <div className="player-title">
            <h2>{track.title}</h2>
            {player.playing && <span className="playing-dot" aria-label="播放中" />}
          </div>
          <p className="player-tagline">{track.artist}</p>
        </div>
      </div>

      {track.source === 'local' && <Visualizer analyser={player.analyser} playing={player.playing} />}

      {player.error && <p className="field-error">{player.error}</p>}

      <div className="progress-row">
        <span>{formatClock(player.currentTime)}</span>
        <input
          type="range"
          min="0"
          max={player.duration || 0}
          step="0.1"
          value={Math.min(player.currentTime, player.duration || 0)}
          onChange={(event) => player.seek(Number(event.target.value))}
          disabled={player.duration <= 0}
          aria-label="播放进度"
        />
        <span>{formatClock(player.duration)}</span>
      </div>

      <div className="player-controls">
        <button type="button" className="skip" onClick={() => player.step(-1)} aria-label="上一首">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 6v12" />
            <path d="M18 6.8v10.4L9.6 12z" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          className="play-btn"
          onClick={player.toggle}
          aria-label={player.playing ? '暂停' : '播放'}
        >
          {player.playing ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="8" y="7" width="2.8" height="10" rx="1" />
              <rect x="13.2" y="7" width="2.8" height="10" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 6.8v10.4l8.6-5.2z" />
            </svg>
          )}
        </button>
        <button type="button" className="skip" onClick={() => player.step(1)} aria-label="下一首">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M17 6v12" />
            <path d="M6 6.8v10.4L14.4 12z" fill="currentColor" />
          </svg>
        </button>

        <label className="volume">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9.6h3.2L11.4 6v12L7.2 14.4H4z" />
            <path d="M15 9.4a3.8 3.8 0 0 1 0 5.2" />
          </svg>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(player.volume * 100)}
            onChange={(event) => player.setVolume(Number(event.target.value) / 100)}
            aria-label="音量"
          />
        </label>
      </div>
    </section>
  )
}

function PlaylistBar({ player }: { player: LocalPlayer }) {
  return (
    <div className="playlist-chips">
      <button
        type="button"
        className={`playlist-chip${player.activePlaylistId === 'all' ? ' active' : ''}`}
        onClick={() => player.setActivePlaylistId('all')}
      >
        全部
      </button>
      {player.playlists.map((playlist) => (
        <button
          key={playlist.id}
          type="button"
          className={`playlist-chip${player.activePlaylistId === playlist.id ? ' active' : ''}`}
          onClick={() => player.setActivePlaylistId(playlist.id)}
        >
          {playlist.name}
        </button>
      ))}
    </div>
  )
}

function TrackList({ player }: { player: LocalPlayer }) {
  if (player.queue.length === 0) {
    return <p className="empty">这个歌单里没有可播放的歌曲。</p>
  }

  return (
    <div className="track-list">
      {player.queue.map((track, index) => {
        const active = player.current?.id === track.id
        return (
          <button
            key={track.id}
            type="button"
            className={`track-row${active ? ' active' : ''}`}
            onClick={() => player.play(track)}
          >
            <span className="track-index">
              {active && player.playing ? (
                <span className="track-eq" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                index + 1
              )}
            </span>
            <span className="track-main">
              <span className="track-title">{track.title}</span>
              <span className="track-artist">{track.artist}</span>
            </span>
            {track.lyrics && <span className="track-lyric">词</span>}
            {active && <span className="track-dur">{formatClock(player.duration)}</span>}
          </button>
        )
      })}
    </div>
  )
}

function Visualizer({ analyser, playing }: { analyser: AnalyserNode | null; playing: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const data = analyser ? new Uint8Array(analyser.frequencyBinCount) : null
    const usable = data ? Math.floor(data.length * 0.5) : 0
    const bars = 32
    const gap = 3
    let raf = 0

    const draw = () => {
      raf = window.requestAnimationFrame(draw)
      const { width, height } = canvas
      context.clearRect(0, 0, width, height)

      if (analyser && data && playing) {
        analyser.getByteFrequencyData(data)
      }

      const barWidth = (width - gap * (bars - 1)) / bars
      for (let index = 0; index < bars; index += 1) {
        let value = 0
        if (analyser && data && playing) {
          const bin = Math.floor(2 + (usable - 2) * (index / bars) ** 1.7)
          const raw = Math.max(0, data[bin] - 24) / 200
          value = Math.min(1, raw ** 0.7)
        }
        const barHeight = Math.max(2, value * height * 0.92)
        context.fillStyle = playing
          ? `rgba(111, 227, 196, ${0.26 + value * 0.62})`
          : 'rgba(255, 255, 255, 0.08)'
        context.fillRect(
          index * (barWidth + gap),
          (height - barHeight) / 2,
          barWidth,
          barHeight,
        )
      }
    }

    draw()
    return () => window.cancelAnimationFrame(raf)
  }, [analyser, playing])

  return <canvas ref={canvasRef} width={640} height={96} className="viz" aria-hidden="true" />
}
