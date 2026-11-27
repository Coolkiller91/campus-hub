import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadProgress, saveProgress } from '../lib/books'
import type { Book, ReadingProgress } from '../lib/books'

const THEMES = ['paper', 'eye', 'night'] as const
type Theme = (typeof THEMES)[number]

const THEME_LABEL: Record<Theme, string> = {
  paper: '纸张',
  eye: '护眼',
  night: '夜间',
}

const THEME_KEY = 'campus.reader.theme'
const FONT_KEY = 'campus.reader.font'
const MIN_FONT = 14
const MAX_FONT = 24

function loadTheme(): Theme {
  try {
    const raw = window.localStorage.getItem(THEME_KEY)
    return THEMES.includes(raw as Theme) ? (raw as Theme) : 'paper'
  } catch {
    return 'paper'
  }
}

function loadFont(): number {
  try {
    const value = Number(window.localStorage.getItem(FONT_KEY))
    return value >= MIN_FONT && value <= MAX_FONT ? value : 18
  } catch {
    return 18
  }
}

interface Props {
  book: Book
  onClose: () => void
}

export default function Reader({ book, onClose }: Props) {
  const [initial] = useState(() => loadProgress(book.id))
  const restoreRef = useRef(true)
  const [chapterIndex, setChapterIndex] = useState(() =>
    initial ? Math.min(initial.chapter, book.chapters.length - 1) : 0,
  )
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [fontSize, setFontSize] = useState(loadFont)
  const [percent, setPercent] = useState(
    () => ((chapterIndex + (initial?.ratio ?? 0)) / book.chapters.length) * 100,
  )
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const lastRef = useRef<ReadingProgress>({
    chapter: chapterIndex,
    ratio: initial?.ratio ?? 0,
  })
  const stampRef = useRef(0)

  const chapter = book.chapters[chapterIndex]

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return
    if (restoreRef.current) {
      if (initial && initial.chapter === chapterIndex) {
        element.scrollTop = initial.ratio * (element.scrollHeight - element.clientHeight)
      }
      restoreRef.current = false
      return
    }
    element.scrollTop = 0
  }, [chapterIndex, initial])

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_KEY, theme)
    } catch {
      // 忽略
    }
  }, [theme])

  useEffect(() => {
    try {
      window.localStorage.setItem(FONT_KEY, String(fontSize))
    } catch {
      // 忽略
    }
  }, [fontSize])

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
      saveProgress(book.id, lastRef.current)
    }
  }, [book.id, onClose])

  function go(index: number) {
    const next = Math.max(0, Math.min(index, book.chapters.length - 1))
    if (next === chapterIndex) return
    setChapterIndex(next)
    lastRef.current = { chapter: next, ratio: 0 }
    saveProgress(book.id, lastRef.current)
    setPercent((next / book.chapters.length) * 100)
  }

  function onScroll() {
    const element = scrollRef.current
    if (!element) return
    const max = element.scrollHeight - element.clientHeight
    const ratio = max > 0 ? Math.min(1, Math.max(0, element.scrollTop / max)) : 0
    setPercent(((chapterIndex + ratio) / book.chapters.length) * 100)
    lastRef.current = { chapter: chapterIndex, ratio }
    const now = Date.now()
    if (now - stampRef.current > 400) {
      stampRef.current = now
      saveProgress(book.id, lastRef.current)
    }
  }

  return createPortal(
    <div className={`reader ${theme}`}>
      <header className="reader-head">
        <button type="button" className="reader-icon" onClick={onClose} aria-label="关闭阅读器">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14.5 6 8.5 12l6 6" />
          </svg>
        </button>
        <span className="reader-book">{book.title}</span>
        <div className="reader-tools">
          <button
            type="button"
            className="reader-tool"
            onClick={() => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length])}
          >
            {THEME_LABEL[theme]}
          </button>
          <button
            type="button"
            className="reader-tool"
            onClick={() => setFontSize((value) => Math.max(MIN_FONT, value - 1))}
            disabled={fontSize <= MIN_FONT}
            aria-label="减小字号"
          >
            A−
          </button>
          <button
            type="button"
            className="reader-tool"
            onClick={() => setFontSize((value) => Math.min(MAX_FONT, value + 1))}
            disabled={fontSize >= MAX_FONT}
            aria-label="增大字号"
          >
            A+
          </button>
        </div>
      </header>

      <div className="reader-scroll" ref={scrollRef} onScroll={onScroll}>
        <article className="reader-page" style={{ fontSize: `${fontSize}px` }}>
          <h2 className="reader-chapter">{chapter.title}</h2>
          {chapter.text
            .split(/\n+/)
            .filter(Boolean)
            .map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          <p className="reader-end">本章完</p>
        </article>
      </div>

      <footer className="reader-foot">
        <button type="button" onClick={() => go(chapterIndex - 1)} disabled={chapterIndex === 0}>
          上一章
        </button>
        <span>
          {Math.round(percent)}% · {chapterIndex + 1}/{book.chapters.length}
        </span>
        <button
          type="button"
          onClick={() => go(chapterIndex + 1)}
          disabled={chapterIndex === book.chapters.length - 1}
        >
          下一章
        </button>
      </footer>
    </div>,
    document.body,
  )
}
