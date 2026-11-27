import JSZip from 'jszip'

export interface Chapter {
  title: string
  text: string
}

export interface Book {
  id: string
  title: string
  author: string
  format: 'txt' | 'epub'
  chapters: Chapter[]
  createdAt: number
}

export interface ReadingProgress {
  chapter: number
  ratio: number
}

const DB_NAME = 'campus-books'
const STORE = 'books'
const PROGRESS_PREFIX = 'campus.reading.'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('无法打开书架数据库'))
  })
}

export async function listBooks(): Promise<Book[]> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).getAll()
    request.onsuccess = () => resolve(request.result as Book[])
    request.onerror = () => reject(request.error ?? new Error('读取书架失败'))
  })
}

export async function saveBook(book: Book): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).put(book)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('保存书籍失败'))
  })
}

export async function deleteBook(id: string): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('删除书籍失败'))
  })
}

export function loadProgress(id: string): ReadingProgress | null {
  try {
    const raw = window.localStorage.getItem(PROGRESS_PREFIX + id)
    if (!raw) return null
    const parsed = JSON.parse(raw) as ReadingProgress
    if (typeof parsed.chapter !== 'number' || typeof parsed.ratio !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

export function saveProgress(id: string, progress: ReadingProgress) {
  try {
    window.localStorage.setItem(PROGRESS_PREFIX + id, JSON.stringify(progress))
  } catch {
    // 存储已满时忽略
  }
}

export async function parseBook(file: File): Promise<Book> {
  const isEpub = /\.epub$/i.test(file.name)
  const isTxt = /\.txt$/i.test(file.name)
  if (!isEpub && !isTxt) throw new Error('只支持 .txt 和 .epub 文件')

  let title = file.name.replace(/\.[^.]+$/, '')
  let author = '未知作者'
  let chapters: Chapter[]

  if (isEpub) {
    const result = await parseEpub(file)
    title = result.title
    author = result.author
    chapters = result.chapters
  } else {
    chapters = splitTxt(await decodeFile(file))
  }

  if (chapters.length === 0) throw new Error('没有解析到可读文本')

  return {
    id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    author,
    format: isEpub ? 'epub' : 'txt',
    chapters,
    createdAt: Date.now(),
  }
}

async function decodeFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    try {
      return new TextDecoder('gbk').decode(buffer)
    } catch {
      return new TextDecoder().decode(buffer)
    }
  }
}

const HEADING =
  /^[ \t]*(第[零一二三四五六七八九十百千两0-9]{1,6}[章节卷回篇][^\n]{0,30}|Chapter\s+\d+[^\n]{0,30})[ \t]*$/gm

/** TXT：按“第 N 章/节”切分；没有章节标记时按 8000 字左右分节 */
function splitTxt(source: string): Chapter[] {
  const text = source.replace(/\r\n/g, '\n').trim()
  if (!text) return []

  const matches = Array.from(text.matchAll(HEADING))
  if (matches.length >= 2) {
    const chapters: Chapter[] = []
    for (let i = 0; i < matches.length; i += 1) {
      const start = matches[i].index ?? 0
      const end = i + 1 < matches.length ? matches[i + 1].index ?? text.length : text.length
      const title = (matches[i][1] ?? '').trim()
      const body = text.slice(start, end).trim()
      if (body) chapters.push({ title, text: body })
    }
    return chapters
  }

  const size = 8000
  const chapters: Chapter[] = []
  for (let start = 0; start < text.length; start += size) {
    let end = Math.min(text.length, start + size)
    if (end < text.length) {
      const cut = text.lastIndexOf('\n', end)
      if (cut > start + size * 0.6) end = cut
    }
    const body = text.slice(start, end).trim()
    if (body) chapters.push({ title: `第 ${chapters.length + 1} 节`, text: body })
  }
  return chapters
}

interface EpubResult {
  title: string
  author: string
  chapters: Chapter[]
}

function parseXml(source: string): Document {
  return new DOMParser().parseFromString(source, 'application/xml')
}

function allElements(doc: Document): Element[] {
  return Array.from(doc.getElementsByTagName('*'))
}

function textOf(element: Element | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

function resolvePath(base: string, href: string): string {
  let clean = href.split('#')[0]
  try {
    clean = decodeURIComponent(clean)
  } catch {
    // 保留原样
  }
  const stack: string[] = []
  for (const part of `${base}${clean}`.split('/')) {
    if (!part || part === '.') continue
    if (part === '..') stack.pop()
    else stack.push(part)
  }
  return stack.join('/')
}

async function parseEpub(file: File): Promise<EpubResult> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const container = zip.file('META-INF/container.xml')
  if (!container) throw new Error('不是有效的 EPUB（缺少 container.xml）')

  const containerDoc = parseXml(await container.async('text'))
  const rootPath = allElements(containerDoc)
    .find((element) => element.localName === 'rootfile')
    ?.getAttribute('full-path')
  if (!rootPath) throw new Error('不是有效的 EPUB（找不到 OPF）')

  const opfFile = zip.file(rootPath)
  if (!opfFile) throw new Error('不是有效的 EPUB（OPF 缺失）')
  const opf = parseXml(await opfFile.async('text'))
  const elements = allElements(opf)

  const title =
    textOf(elements.find((element) => element.localName === 'title')) ||
    file.name.replace(/\.epub$/i, '')
  const author = textOf(elements.find((element) => element.localName === 'creator')) || '未知作者'

  const manifest = new Map<string, string>()
  for (const element of elements) {
    if (element.localName !== 'item') continue
    const id = element.getAttribute('id')
    const href = element.getAttribute('href')
    const type = element.getAttribute('media-type') ?? ''
    if (id && href && /xhtml|html/.test(type)) manifest.set(id, href)
  }

  const basePath = rootPath.includes('/') ? rootPath.slice(0, rootPath.lastIndexOf('/') + 1) : ''
  const chapters: Chapter[] = []

  for (const element of elements) {
    if (element.localName !== 'itemref') continue
    const href = manifest.get(element.getAttribute('idref') ?? '')
    if (!href) continue

    const entry = zip.file(resolvePath(basePath, href))
    if (!entry) continue

    const doc = new DOMParser().parseFromString(await entry.async('text'), 'text/html')
    doc.querySelectorAll('script, style, svg').forEach((node) => node.remove())

    const heading = doc
      .querySelector('h1, h2, h3')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim()

    const blocks = Array.from(doc.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6'))
      .map((node) => (node.textContent ?? '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)

    const text =
      blocks.length > 0
        ? blocks.join('\n')
        : (doc.body?.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (!text) continue

    chapters.push({ title: heading || `第 ${chapters.length + 1} 节`, text })
  }

  if (chapters.length === 0) throw new Error('这本书没有可读文本（可能是纯图片版）')
  return { title, author, chapters }
}
