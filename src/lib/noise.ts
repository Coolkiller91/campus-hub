export type NoiseId = 'rain' | 'fan' | 'waves'

interface NoisePreset {
  id: NoiseId
  name: string
  hint: string
  filter: BiquadFilterType
  freq: number
  q: number
  level: number
  lfoRate: number
  lfoDepth: number
}

export const NOISES: NoisePreset[] = [
  {
    id: 'rain',
    name: '雨声',
    hint: '高频细密',
    filter: 'highpass',
    freq: 900,
    q: 0.7,
    level: 0.15,
    lfoRate: 0.12,
    lfoDepth: 120,
  },
  {
    id: 'fan',
    name: '风扇',
    hint: '低频平稳',
    filter: 'lowpass',
    freq: 420,
    q: 0.4,
    level: 0.2,
    lfoRate: 0.08,
    lfoDepth: 40,
  },
  {
    id: 'waves',
    name: '海浪',
    hint: '缓慢起伏',
    filter: 'lowpass',
    freq: 700,
    q: 0.5,
    level: 0.17,
    lfoRate: 0.07,
    lfoDepth: 420,
  },
]

/** 专注白噪音：粉红噪声 + 滤波 + 慢速 LFO，可独立于音乐播放 */
class NoiseEngine {
  active: NoiseId | null = null

  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private filter: BiquadFilterNode | null = null
  private lfo: OscillatorNode | null = null
  private lfoGain: GainNode | null = null

  async toggle(id: NoiseId): Promise<NoiseId | null> {
    if (this.active === id) {
      this.stop()
      return null
    }
    this.build()
    const ctx = this.ctx
    const master = this.master
    const filter = this.filter
    const lfo = this.lfo
    const lfoGain = this.lfoGain
    if (!ctx || !master || !filter || !lfo || !lfoGain) return null

    await ctx.resume()
    const preset = NOISES.find((item) => item.id === id) ?? NOISES[0]
    const now = ctx.currentTime

    filter.type = preset.filter
    filter.frequency.setTargetAtTime(preset.freq, now, 0.3)
    filter.Q.setTargetAtTime(preset.q, now, 0.3)
    lfo.frequency.setTargetAtTime(preset.lfoRate, now, 0.3)
    lfoGain.gain.setTargetAtTime(preset.lfoDepth, now, 0.3)

    master.gain.cancelScheduledValues(now)
    master.gain.setTargetAtTime(preset.level, now, 0.25)

    this.active = id
    return id
  }

  stop() {
    this.active = null
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const now = ctx.currentTime
    master.gain.cancelScheduledValues(now)
    master.gain.setTargetAtTime(0.0001, now, 0.2)
    window.setTimeout(() => {
      if (!this.active && ctx.state === 'running') void ctx.suspend()
    }, 600)
  }

  private build() {
    if (this.ctx) return
    const ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = 0.0001
    master.connect(ctx.destination)

    const filter = ctx.createBiquadFilter()
    filter.type = 'highpass'
    filter.frequency.value = 900
    filter.connect(master)

    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.1
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 0
    lfo.connect(lfoGain)
    lfoGain.connect(filter.frequency)
    lfo.start()

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const channel = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < channel.length; i += 1) {
      const white = Math.random() * 2 - 1
      last = (last + 0.02 * white) / 1.02
      channel[i] = last * 3.2
    }

    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.connect(filter)
    source.start()

    this.ctx = ctx
    this.master = master
    this.filter = filter
    this.lfo = lfo
    this.lfoGain = lfoGain
  }
}

export const noise = new NoiseEngine()
