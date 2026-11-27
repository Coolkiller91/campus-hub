import type { Track } from '../lib/tracks'

interface Props {
  track: Track
  playing: boolean
  progress: number
  onToggle: () => void
  onNext: () => void
  onOpen: () => void
}

export default function MiniPlayer({ track, playing, progress, onToggle, onNext, onOpen }: Props) {
  const width = Math.min(100, Math.max(0, progress * 100))

  return (
    <div className="mini">
      <span className="mini-progress" style={{ width: `${width}%` }} />

      <button type="button" className="mini-open" onClick={onOpen}>
        <span className="mini-cover" aria-hidden="true">
          {track.title.slice(0, 1)}
        </span>
        <span className="mini-info">
          <span className="mini-title">{track.title}</span>
          <span className="mini-artist">{track.artist}</span>
        </span>
      </button>

      <button
        type="button"
        className="mini-btn"
        onClick={onToggle}
        aria-label={playing ? '暂停' : '播放'}
      >
        {playing ? (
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

      <button type="button" className="mini-btn" onClick={onNext} aria-label="下一首">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M17 6v12" />
          <path d="M6 6.8v10.4L14.4 12z" />
        </svg>
      </button>
    </div>
  )
}
