import { parseLrc } from './lyrics'
import type { LyricLine } from './lyrics'

export interface Track {
  id: string
  title: string
  artist: string
  url: string
  cover?: string
  source?: 'local' | 'jamendo'
  lyrics?: LyricLine[]
}

export interface Playlist {
  id: string
  name: string
  tracks: Track[]
}

const AUDIO_PATTERN = /\.(mp3|m4a|aac|flac|wav|ogg|opus|webm)$/i

export function isAudioFile(file: File): boolean {
  return file.type.startsWith('audio/') || AUDIO_PATTERN.test(file.name)
}

function parseName(fileName: string): { title: string; artist: string } {
  const base = fileName.replace(/\.[^.]+$/, '')
  const parts = base.split(/\s+-\s+/)
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() }
  }
  const withoutIndex = base.replace(/^\d{1,2}[\s._-]+/, '')
  return { artist: '未知艺术家', title: withoutIndex || base }
}

/** 按文件夹分组：第一层目录是歌单名；同名 .lrc 会作为歌词一起导入 */
export async function buildPlaylists(files: File[]): Promise<Playlist[]> {
  const groups = new Map<string, Track[]>()
  const lyricMap = new Map<string, string>()

  await Promise.all(
    files
      .filter((file) => /\.lrc$/i.test(file.name))
      .map(async (file) => {
        const relative =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name
        const key = relative.replace(/\.[^.]+$/, '').toLowerCase()
        lyricMap.set(key, await file.text())
      }),
  )

  for (const file of files.filter(isAudioFile)) {
    const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? ''
    const segments = relative.split('/').filter(Boolean)
    const folder = segments.length > 1 ? segments[0] : '导入的音乐'
    const { title, artist } = parseName(file.name)
    const lyricKey = (relative || file.name).replace(/\.[^.]+$/, '').toLowerCase()
    const source = lyricMap.get(lyricKey)
    const lyrics = source ? parseLrc(source) : []

    const track: Track = {
      id: `${folder}::${file.name}::${file.size}`,
      title,
      artist,
      url: URL.createObjectURL(file),
      source: 'local',
      lyrics: lyrics.length > 0 ? lyrics : undefined,
    }

    const list = groups.get(folder)
    if (list) {
      list.push(track)
    } else {
      groups.set(folder, [track])
    }
  }

  return [...groups.entries()].map(([name, tracks]) => ({
    id: name,
    name,
    tracks: [...tracks].sort((a, b) => a.title.localeCompare(b.title, 'zh-CN')),
  }))
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00'
  const total = Math.floor(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
