export interface LyricLine {
  time: number
  text: string
}

const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g

/** 解析标准 LRC：支持一行多时间戳、offset 与元信息标签 */
export function parseLrc(source: string): LyricLine[] {
  const lines: LyricLine[] = []
  let offset = 0

  const offsetMatch = source.match(/\[offset:\s*(-?\d+)\s*\]/i)
  if (offsetMatch) offset = Number(offsetMatch[1]) / 1000

  for (const raw of source.split(/\r?\n/)) {
    TIME_TAG.lastIndex = 0
    const times: number[] = []
    let match: RegExpExecArray | null = TIME_TAG.exec(raw)

    while (match) {
      const minutes = Number(match[1])
      const seconds = Number(match[2])
      const fraction = match[3] ? Number(`0.${match[3]}`) : 0
      times.push(minutes * 60 + seconds + fraction)
      match = TIME_TAG.exec(raw)
    }

    if (times.length === 0) continue

    const text = raw.replace(TIME_TAG, '').trim()
    if (!text) continue

    for (const value of times) {
      lines.push({ time: Math.max(0, value - offset), text })
    }
  }

  lines.sort((a, b) => a.time - b.time)
  return lines
}
