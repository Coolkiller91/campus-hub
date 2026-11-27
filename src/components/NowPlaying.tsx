import { useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { formatClock } from '../lib/tracks'
import type { LyricLine } from '../lib/lyrics'
import type { LocalPlayer } from '../lib/useLocalPlayer'

const NO_LYRICS: LyricLine[] = []

interface Props {
  player: LocalPlayer
  onClose: () => void
}

export default function NowPlaying({ player, onClose }: Props) {
  const track = player.current
  const lyrics = track?.lyrics ?? NO_LYRICS
  const listRef = useRef<HTMLDivElement | null>(null)
  const activeRef = useRef<HTMLButtonElement | null>(null)

  const activeIndex = useMemo(() => {
    let index = -1
    for (let i = 0; i < lyrics.length; i += 1) {
      if (lyrics[i].time <= player.currentTime + 0.2) index = i
      else break
    }
    return index
  }, [lyrics, player.currentTime])

  useEffect(() => {
    const container = listRef.current
    const line = activeRef.current
    if (!container || !line) return
    container.scrollTo({
      top: line.offsetTop - container.clientHeight / 2 + line.offsetHeight / 2,
      behavior: 'smooth',
    })
  }, [activeIndex])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])

  const hue = useMemo(
    () => hashHue(`${track?.title ?? ''}${track?.artist ?? ''}`),
    [track?.title, track?.artist],
  )

  if (!track) return null

  return createPortal(
    <div className="now-playing">
      {track.cover ? (
        <div className="np-bg" style={{ backgroundImage: `url("${track.cover}")` }} />
      ) : (
        <div
          className="np-bg"
          style={{
            background: `radial-gradient(70% 60% at 50% 18%, hsl(${hue} 35% 20%), #070a0e 72%)`,
          }}
        />
      )}
      <div className="np-scrim" />

      <div className="np-content">
        <div className="np-head">
          <button type="button" className="np-icon" onClick={onClose} aria-label="收起">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 9.5 12 15.5 18 9.5" />
            </svg>
          </button>
          <span className="np-label">
            {player.source === 'jamendo' ? '在线 · CC 授权' : '本地播放'}
          </span>
          <span className="np-spacer" aria-hidden="true" />
        </div>

        <div className="np-hero">
          {track.cover ? (
            <img className="np-cover" src={track.cover} alt="" />
          ) : (
            <span className="np-cover np-cover-fallback" aria-hidden="true">
              {track.title.slice(0, 1)}
            </span>
          )}
          <h1 className="np-title">{track.title}</h1>
          <p className="np-artist">{track.artist}</p>
        </div>

        {lyrics.length > 0 ? (
          <div className="np-lyrics" ref={listRef}>
            {lyrics.map((line, index) => (
              <button
                key={`${line.time}-${index}`}
                ref={index === activeIndex ? activeRef : null}
                type="button"
                className={`np-line${index === activeIndex ? ' active' : ''}`}
                onClick={() => player.seek(line.time)}
              >
                {line.text}
              </button>
            ))}
          </div>
        ) : (
          <div className="np-empty">
            <p>还没有歌词</p>
            <p>把同名 .lrc 文件放进音乐文件夹，再重新导入即可。</p>
          </div>
        )}

        <div className="np-controls">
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
            <button
              type="button"
              className="skip"
              onClick={() => player.step(-1)}
              aria-label="上一首"
            >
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
            <button
              type="button"
              className="skip"
              onClick={() => player.step(1)}
              aria-label="下一首"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M17 6v12" />
                <path d="M6 6.8v10.4L14.4 12z" fill="currentColor" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function hashHue(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) % 360
  }
  return hash
}
