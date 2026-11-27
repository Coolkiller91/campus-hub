import { useEffect, useMemo, useRef, useState } from 'react'
import type { SyntheticEvent } from 'react'
import { buildPlaylists, isAudioFile } from './tracks'
import type { Playlist, Track } from './tracks'

export type PlayerSource = 'local' | 'jamendo'
export type LocalPlayer = ReturnType<typeof useLocalPlayer>

/**
 * 双音源播放器。
 * 本地文件走 Web Audio（可以出真实频谱）；Jamendo 音频 CDN 不支持跨域，
 * 一旦挂到 Web Audio 上会被静音，所以在线音频使用独立 <audio> 直接播放。
 */
export function useLocalPlayer() {
  const localRef = useRef<HTMLAudioElement | null>(null)
  const remoteRef = useRef<HTMLAudioElement | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const urlsRef = useRef<string[]>([])
  const autoPlayRef = useRef(false)

  const [localPlaylists, setLocalPlaylists] = useState<Playlist[]>([])
  const [remotePlaylists, setRemotePlaylists] = useState<Playlist[]>([])
  const [source, setSourceState] = useState<PlayerSource>('local')
  const [activePlaylistId, setActivePlaylistId] = useState('all')
  const [current, setCurrent] = useState<Track | null>(null)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(0.8)
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)
  const [error, setError] = useState('')

  const playlists = source === 'local' ? localPlaylists : remotePlaylists

  const queue = useMemo(() => {
    if (activePlaylistId === 'all') return playlists.flatMap((playlist) => playlist.tracks)
    const playlist = playlists.find((item) => item.id === activePlaylistId)
    return playlist ? playlist.tracks : []
  }, [playlists, activePlaylistId])

  function elementFor(track: Track | null): HTMLAudioElement | null {
    if (!track) return null
    return track.source === 'jamendo' ? remoteRef.current : localRef.current
  }

  useEffect(() => {
    if (localRef.current) localRef.current.volume = volume
    if (remoteRef.current) remoteRef.current.volume = volume
  }, [volume])

  useEffect(() => {
    const audio = elementFor(current)
    if (!audio || !current || !autoPlayRef.current) return
    autoPlayRef.current = false
    if (current.source !== 'jamendo') void ctxRef.current?.resume()
    void audio.play().catch(() => setPlaying(false))
  }, [current])

  useEffect(() => {
    const urls = urlsRef.current
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
      if (ctxRef.current) void ctxRef.current.close()
    }
  }, [])

  function ensureAnalyser(audio: HTMLAudioElement) {
    if (ctxRef.current) return
    const ctx = new AudioContext()
    const node = ctx.createAnalyser()
    node.fftSize = 512
    node.smoothingTimeConstant = 0.82
    ctx.createMediaElementSource(audio).connect(node)
    node.connect(ctx.destination)
    ctxRef.current = ctx
    setAnalyser(node)
  }

  function play(track: Track) {
    const audio = elementFor(track)
    if (!audio) return

    const other = track.source === 'jamendo' ? localRef.current : remoteRef.current
    other?.pause()

    if (track.source !== 'jamendo') ensureAnalyser(audio)

    if (current?.id === track.id) {
      audio.currentTime = 0
      if (track.source !== 'jamendo') void ctxRef.current?.resume()
      void audio.play()
      return
    }

    setError('')
    autoPlayRef.current = true
    setCurrent(track)
    setCurrentTime(0)
    setDuration(0)
  }

  function step(delta: number) {
    if (queue.length === 0) return
    const index = current ? queue.findIndex((track) => track.id === current.id) : -1
    const base = index === -1 ? (delta > 0 ? -1 : 0) : index
    const nextIndex = (base + delta + queue.length) % queue.length
    play(queue[nextIndex])
  }

  function toggle() {
    const audio = elementFor(current)
    if (!audio || !current) return

    if (audio.paused) {
      if (current.source !== 'jamendo') {
        ensureAnalyser(audio)
        void ctxRef.current?.resume()
      }
      void audio.play().catch(() => setPlaying(false))
    } else {
      audio.pause()
    }
  }

  function seek(seconds: number) {
    const audio = elementFor(current)
    if (!audio) return
    audio.currentTime = seconds
    setCurrentTime(seconds)
  }

  function setSource(next: PlayerSource) {
    if (next === source) return
    setSourceState(next)
    const list = next === 'local' ? localPlaylists : remotePlaylists
    setActivePlaylistId(list[0]?.id ?? 'all')
  }

  function loadRemote(next: Playlist[]) {
    setRemotePlaylists(next)
    setSourceState('jamendo')
    setActivePlaylistId(next[0]?.id ?? 'all')
    setError('')
  }

  async function importFiles(input: FileList | File[]) {
    const files = Array.from(input).filter(
      (file) => isAudioFile(file) || /\.lrc$/i.test(file.name),
    )
    if (!files.some(isAudioFile)) return

    urlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    const next = await buildPlaylists(files)
    urlsRef.current = next.flatMap((playlist) => playlist.tracks.map((track) => track.url))
    setLocalPlaylists(next)
    setSourceState('local')
    setActivePlaylistId(next[0]?.id ?? 'all')
    const first = next[0]?.tracks[0]
    if (first) play(first)
  }

  const handlePlay = (event: SyntheticEvent<HTMLAudioElement>) => {
    if (event.currentTarget !== elementFor(current)) return
    setPlaying(true)
    setError('')
  }

  const handlePause = (event: SyntheticEvent<HTMLAudioElement>) => {
    if (event.currentTarget !== elementFor(current)) return
    setPlaying(false)
  }

  const handleEnded = (event: SyntheticEvent<HTMLAudioElement>) => {
    if (event.currentTarget !== elementFor(current)) return
    step(1)
  }

  const handleTimeUpdate = (event: SyntheticEvent<HTMLAudioElement>) => {
    if (event.currentTarget !== elementFor(current)) return
    setCurrentTime(event.currentTarget.currentTime)
  }

  const handleMetadata = (event: SyntheticEvent<HTMLAudioElement>) => {
    if (event.currentTarget !== elementFor(current)) return
    const value = event.currentTarget.duration
    setDuration(Number.isFinite(value) ? value : 0)
    setError('')
  }

  const handleError = (event: SyntheticEvent<HTMLAudioElement>) => {
    if (event.currentTarget !== elementFor(current)) return
    setError('音频加载失败，可能是网络问题或音源限制了访问')
  }

  const audioProps = {
    onPlay: handlePlay,
    onPause: handlePause,
    onEnded: handleEnded,
    onTimeUpdate: handleTimeUpdate,
    onLoadedMetadata: handleMetadata,
    onError: handleError,
  }

  return {
    localRef,
    remoteRef,
    audioProps,
    source,
    playlists,
    activePlaylistId,
    setActivePlaylistId,
    current,
    playing,
    currentTime,
    duration,
    volume,
    analyser,
    error,
    queue,
    setVolume,
    setSource,
    loadRemote,
    play,
    step,
    toggle,
    seek,
    importFiles,
  }
}
