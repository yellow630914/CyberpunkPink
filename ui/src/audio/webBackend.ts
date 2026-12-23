import type { AudioChannel } from '@engine/src'
import type { AudioBackend, AudioClip, AudioLoopSpec } from './player'
import { SYNTH_PRESETS } from './synth'

/**
 * AudioBackend 的 Web Audio 實作：四個頻道各一個 GainNode 接到總的 GainNode。
 * 音量（素材 × 頻道 × 總）是播放層算好的，這裡每一個聲音一個 GainNode 直接接到頻道的節點，頻道與總的節點固定是 1。
 * 這個檔碰瀏覽器 API，所以不在無頭測試裡；邏輯都在 player.ts。
 */
interface WebClip extends AudioClip { readonly buffer: AudioBuffer }

const CHANNELS: readonly AudioChannel[] = ['bgm', 'sfx', 'ui', 'amb']
const RAMP_MIN = 0.001
/** 抓音檔時伺服器這麼久沒有回應就放棄（換下一個網址）；開始回應之後不限時間，慢的網路照樣下載完 */
const CONNECT_TIMEOUT_MS = 30_000

export function webBackend(): AudioBackend {
  let ctx: AudioContext | null = null
  let channels: Record<AudioChannel, GainNode> | null = null
  const ensure = (): { ctx: AudioContext; channels: Record<AudioChannel, GainNode> } => {
    if (!ctx || !channels) {
      const Ctor: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ctx = new Ctor()
      const master = ctx.createGain()
      master.connect(ctx.destination)
      channels = {} as Record<AudioChannel, GainNode>
      for (const c of CHANNELS) { const g = ctx.createGain(); g.connect(master); channels[c] = g }
    }
    return { ctx, channels }
  }

  type WebVoice = { node: GainNode; level: number; done: boolean; stop(fadeMs: number): void }
  const voiceOf = (c: AudioContext, gainNode: GainNode, stopAll: () => void, gain: number): WebVoice => {
    const v: WebVoice = {
      node: gainNode,
      level: gain,
      done: false,
      stop(fadeMs: number): void {
        if (v.done) return
        v.done = true
        const t = c.currentTime
        gainNode.gain.cancelScheduledValues(t)
        gainNode.gain.setValueAtTime(gainNode.gain.value, t)
        if (fadeMs > 0) {
          gainNode.gain.linearRampToValueAtTime(0, t + fadeMs / 1000)
          window.setTimeout(stopAll, fadeMs + 50)
        } else stopAll()
      },
    }
    return v
  }
  const finish = (v: { done: boolean }, src: AudioScheduledSourceNode, gainNode: GainNode): void => {
    src.addEventListener('ended', () => { v.done = true; try { gainNode.disconnect() } catch { /* 已經斷了 */ } })
  }

  return {
    async unlock() {
      const { ctx: c } = ensure()
      if (c.state !== 'running') await c.resume()
    },
    running() { return ctx?.state === 'running' },
    async load(url) {
      const { ctx: c } = ensure()
      const ac = new AbortController()
      const timer = setTimeout(() => ac.abort(), CONNECT_TIMEOUT_MS)
      let res: Response
      try { res = await fetch(url, { signal: ac.signal }) } finally { clearTimeout(timer) }
      if (!res.ok) throw new Error(`讀不到（${res.status}）`)
      const buffer = await c.decodeAudioData(await res.arrayBuffer())
      return { buffer, bytes: buffer.length * buffer.numberOfChannels * 4 } satisfies WebClip
    },
    play(clip, o: { channel: AudioChannel; gain: number; loop: AudioLoopSpec; fadeInMs: number }) {
      const { ctx: c, channels: ch } = ensure()
      const src = c.createBufferSource()
      src.buffer = (clip as WebClip).buffer
      if (o.loop) {
        src.loop = true
        if (typeof o.loop === 'object') { src.loopStart = o.loop.start; if (o.loop.end !== undefined) src.loopEnd = o.loop.end }
      }
      const g = c.createGain()
      src.connect(g); g.connect(ch[o.channel])
      const t = c.currentTime
      if (o.fadeInMs > 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.gain, t + o.fadeInMs / 1000) } else g.gain.setValueAtTime(o.gain, t)
      src.start()
      const v = voiceOf(c, g, () => { try { src.stop() } catch { /* 已經停了 */ } }, o.gain)
      finish(v, src, g)
      return v
    },
    synth(preset, o) {
      const { ctx: c, channels: ch } = ensure()
      const segs = SYNTH_PRESETS[preset] ?? SYNTH_PRESETS.beep!
      const g = c.createGain()
      g.gain.value = o.gain
      g.connect(ch[o.channel])
      const t0 = c.currentTime
      const nodes: AudioScheduledSourceNode[] = []
      let end = 0
      for (const s of segs) {
        const env = c.createGain()
        const a = t0 + s.at
        env.gain.setValueAtTime(RAMP_MIN, a)
        env.gain.linearRampToValueAtTime(Math.max(RAMP_MIN, s.v), a + Math.min(0.005, s.dur / 4))
        env.gain.exponentialRampToValueAtTime(RAMP_MIN, a + s.dur)
        let src: AudioScheduledSourceNode
        if (s.wave === 'noise') {
          const len = Math.max(1, Math.floor(c.sampleRate * s.dur))
          const buf = c.createBuffer(1, len, c.sampleRate)
          const d = buf.getChannelData(0)
          // 雜訊用固定種子的 xorshift（ui/src 不用內建亂數；雜訊聽起來一樣，每次都相同也無妨）
          let x = 0x9e3779b9 ^ len
          for (let i = 0; i < len; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; d[i] = ((x >>> 0) / 0xffffffff) * 2 - 1 }
          const bs = c.createBufferSource(); bs.buffer = buf
          if (s.filter) {
            const f = c.createBiquadFilter(); f.type = s.filter; f.frequency.setValueAtTime(s.f, a)
            if (s.f2 !== undefined) f.frequency.exponentialRampToValueAtTime(s.f2, a + s.dur)
            bs.connect(f); f.connect(env)
          } else bs.connect(env)
          src = bs
        } else {
          const osc = c.createOscillator(); osc.type = s.wave
          osc.frequency.setValueAtTime(s.f, a)
          if (s.f2 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, s.f2), a + s.dur)
          osc.connect(env)
          src = osc
        }
        env.connect(g)
        src.start(a); src.stop(a + s.dur + 0.02)
        nodes.push(src)
        end = Math.max(end, s.at + s.dur + 0.02)
      }
      const v = voiceOf(c, g, () => { for (const n of nodes) { try { n.stop() } catch { /* 已經停了 */ } } }, o.gain)
      window.setTimeout(() => { v.done = true; try { g.disconnect() } catch { /* */ } }, end * 1000 + 30)
      return v
    },
    setGain(voice, gain) {
      const v = voice as WebVoice
      if (!ctx) return
      v.level = gain
      const t = ctx.currentTime
      v.node.gain.cancelScheduledValues(t)
      v.node.gain.setValueAtTime(v.node.gain.value, t)
      v.node.gain.linearRampToValueAtTime(gain, t + 0.05)
    },
    suspend() { void ctx?.suspend() },
    resume() { void ctx?.resume() },
    release() { /* 解碼的音由垃圾回收；播放層已經把它從快取拿掉 */ },
  }
}
