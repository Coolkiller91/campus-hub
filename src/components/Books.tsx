import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { deleteBook, listBooks, loadProgress, parseBook, saveBook } from '../lib/books'
import type { Book } from '../lib/books'
import Reader from './Reader'

const ACCEPT = '.txt,.epub,text/plain,application/epub+zip'

export default function Books() {
  const [books, setBooks] = useState<Book[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [active, setActive] = useState<Book | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    void refresh()
  }, [])

  async function refresh() {
    try {
      const list = await listBooks()
      setBooks(list.sort((a, b) => b.createdAt - a.createdAt))
    } catch {
      setError('读取书架失败，浏览器可能禁用了本地存储')
    }
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return

    setBusy(true)
    setError('')
    try {
      for (const file of files) {
        const book = await parseBook(file)
        await saveBook(book)
      }
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入失败，请检查文件格式')
    } finally {
      setBusy(false)
    }
  }

  async function remove(book: Book) {
    if (!window.confirm(`从书架删除《${book.title}》？`)) return
    try {
      await deleteBook(book.id)
      setBooks((list) => list.filter((item) => item.id !== book.id))
    } catch {
      setError('删除失败')
    }
  }

  return (
    <div className="books">
      <div className="block-head">
        <h2>书架</h2>
        <button
          type="button"
          className="text-btn"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          {busy ? '解析中…' : '+ 导入书籍'}
        </button>
      </div>

      {books.length === 0 ? (
        <button
          type="button"
          className="book-import"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          <span className="book-import-title">{busy ? '正在解析…' : '导入 EPUB 或 TXT'}</span>
          <span className="book-import-hint">支持 .epub / .txt，文件只保存在本机</span>
        </button>
      ) : (
        <div className="book-list">
          {books.map((book) => {
            const progress = loadProgress(book.id)
            const percent = progress
              ? Math.round(((progress.chapter + progress.ratio) / book.chapters.length) * 100)
              : 0
            return (
              <div className="book-row" key={book.id}>
                <button type="button" className="book-main" onClick={() => setActive(book)}>
                  <span className="book-cover" aria-hidden="true">
                    {book.title.slice(0, 1)}
                  </span>
                  <span className="book-info">
                    <span className="book-title">{book.title}</span>
                    <span className="book-author">{book.author}</span>
                    <span className="book-meta">
                      {book.format.toUpperCase()} · {book.chapters.length} 章 · 已读 {percent}%
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="book-del"
                  onClick={() => void remove(book)}
                  aria-label={`删除${book.title}`}
                >
                  删除
                </button>
              </div>
            )
          })}
        </div>
      )}

      {error && <p className="field-error">{error}</p>}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={handleFiles}
      />

      {active && (
        <Reader
          book={active}
          onClose={() => {
            setActive(null)
            void refresh()
          }}
        />
      )}
    </div>
  )
}
