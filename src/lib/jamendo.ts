import type { Playlist, Track } from './tracks'

const BASE = 'https://api.jamendo.com/v3.0'
const STORAGE_KEY = 'today.jamendo.clientId'

interface JamHeaders {
  status?: string
  error_message?: string
}

interface JamResponse<T> {
  headers?: JamHeaders
  results?: T[]
}

interface RawPlaylist {
  id: string
  name: string
}

interface RawTrack {
  id: string | number
  name: string
  artist_name: string
  audio: string
  image?: string
  duration?: number
  tracks?: RawTrack[]
}

export function loadClientId(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveClientId(value: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, value.trim())
  } catch {
    // 隐私模式下忽略
  }
}

async function get<T>(path: string, params: Record<string, string>): Promise<T[]> {
  const url = new URL(BASE + path)
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value))

  const response = await fetch(url.toString())
  if (!response.ok) throw new Error(`jamendo ${response.status}`)

  const data = (await response.json()) as JamResponse<T>
  if (data.headers?.status !== 'success') {
    throw new Error(data.headers?.error_message || 'jamendo request failed')
  }
  return data.results ?? []
}

function toTrack(raw: RawTrack): Track {
  return {
    id: `jam-${raw.id}`,
    title: raw.name,
    artist: raw.artist_name,
    url: raw.audio,
    cover: raw.image,
    source: 'jamendo',
  }
}

/** 拉取公开歌单；search 为空时取最新的一批 */
export async function fetchPlaylists(clientId: string, search = ''): Promise<Playlist[]> {
  const params: Record<string, string> = {
    client_id: clientId,
    format: 'json',
    limit: '6',
    order: 'creationdate_desc',
  }
  const keyword = search.trim()
  if (keyword) params.namesearch = keyword

  const rawPlaylists = await get<RawPlaylist>('/playlists/', params)

  const playlists = await Promise.all(
    rawPlaylists.map(async (item) => {
      try {
        const results = await get<RawTrack>('/playlists/tracks/', {
          client_id: clientId,
          format: 'json',
          id: String(item.id),
          limit: '50',
          audioformat: 'mp32',
        })
        const first = results[0]
        const list = first && Array.isArray(first.tracks) ? first.tracks : results
        const tracks = list.filter((track) => Boolean(track.audio)).map(toTrack)
        return { id: `jam-${item.id}`, name: item.name, tracks }
      } catch {
        return { id: `jam-${item.id}`, name: item.name, tracks: [] as Track[] }
      }
    }),
  )

  return playlists.filter((playlist) => playlist.tracks.length > 0)
}
