/**
 * 56 個合成音（docs/art/AUDIO.md 第 2.6 節「聽起來」那一欄；後 19 個是 fx-1 加的成人場景、直播、轉場）。聽得出不同就好，每一個不超過 0.8 秒。
 * 一個音是幾段「音」的疊加：段有開始時間、長度、波形、頻率（可滑音）、音量；雜訊段可以過濾。
 * 只依賴 Web Audio 的型別，由 webBackend 呼叫。
 */
export interface Seg {
  /** 開始（秒） */
  at: number
  /** 長度（秒） */
  dur: number
  wave: OscillatorType | 'noise'
  /** 起始頻率（Hz）；noise 是濾波的中心頻率（沒寫不濾） */
  f: number
  /** 結尾頻率（滑音）；沒寫不滑 */
  f2?: number
  /** 音量 0～1 */
  v: number
  /** 雜訊的濾波種類 */
  filter?: BiquadFilterType
}

const n = (at: number, f: number, dur = 0.12, v = 0.5, wave: OscillatorType = 'sine'): Seg => ({ at, dur, wave, f, v })
const arp = (notes: number[], step: number, dur: number, v = 0.45, wave: OscillatorType = 'triangle'): Seg[] => notes.map((f, i) => n(i * step, f, dur, v, wave))
const noise = (at: number, dur: number, v: number, filter?: BiquadFilterType, f = 0, f2?: number): Seg => ({ at, dur, wave: 'noise', f, v, ...(filter ? { filter } : {}), ...(f2 !== undefined ? { f2 } : {}) })

export const SYNTH_PRESETS: Record<string, Seg[]> = {
  click: [n(0, 1800, 0.03, 0.35, 'square')],
  confirm: arp([660, 990], 0.08, 0.1),
  cancel: arp([660, 440], 0.08, 0.1),
  error: [n(0, 130, 0.35, 0.5, 'sawtooth')],
  open: [{ at: 0, dur: 0.18, wave: 'sine', f: 400, f2: 900, v: 0.35 }],
  notify: [n(0, 1320, 0.4, 0.4, 'sine'), n(0, 1980, 0.3, 0.12, 'sine')],
  success: [n(0, 523, 0.3, 0.3, 'triangle'), n(0, 659, 0.3, 0.3, 'triangle'), n(0, 784, 0.3, 0.3, 'triangle')],
  fail: [{ at: 0, dur: 0.25, wave: 'triangle', f: 330, f2: 200, v: 0.45 }],
  crit_success: arp([523, 659, 784, 1047, 1319], 0.06, 0.22, 0.4),
  fumble: [{ at: 0, dur: 0.5, wave: 'sawtooth', f: 400, f2: 110, v: 0.4 }, { at: 0, dur: 0.5, wave: 'sawtooth', f: 430, f2: 90, v: 0.3 }],
  coin: [n(0, 1568, 0.25, 0.35, 'square'), n(0.09, 2093, 0.4, 0.3, 'square')],
  pay: [noise(0, 0.05, 0.3, 'highpass', 3000), n(0.06, 880, 0.35, 0.35, 'triangle')],
  pickup: arp([700, 1050], 0.05, 0.1, 0.4),
  levelup: arp([440, 554, 659], 0.12, 0.3, 0.4),
  start: [n(0, 70, 0.3, 0.7, 'sine'), noise(0, 0.1, 0.4, 'lowpass', 600), { at: 0.15, dur: 0.4, wave: 'sawtooth', f: 200, f2: 800, v: 0.2 }],
  fanfare: arp([392, 494, 587, 784], 0.14, 0.25, 0.4, 'square'),
  defeat: [{ at: 0, dur: 0.7, wave: 'sawtooth', f: 160, f2: 55, v: 0.45 }],
  hit: [noise(0, 0.08, 0.55, 'lowpass', 1500), n(0, 90, 0.12, 0.7, 'sine')],
  crit: [noise(0, 0.12, 0.6, 'lowpass', 2500), n(0, 70, 0.2, 0.8, 'sine'), n(0, 2200, 0.1, 0.25, 'square')],
  graze: [noise(0, 0.1, 0.3, 'bandpass', 3500)],
  miss: [noise(0, 0.25, 0.3, 'bandpass', 600, 2400)],
  block: [noise(0, 0.1, 0.5, 'lowpass', 500), n(0, 110, 0.15, 0.6, 'sine')],
  break: [noise(0, 0.4, 0.55, 'highpass', 1800), n(0, 1400, 0.05, 0.2, 'square'), n(0.07, 900, 0.05, 0.2, 'square'), n(0.14, 1700, 0.05, 0.2, 'square')],
  shield: [{ at: 0, dur: 0.5, wave: 'sine', f: 150, f2: 300, v: 0.4 }, { at: 0, dur: 0.5, wave: 'sine', f: 153, f2: 303, v: 0.3 }],
  down: [{ at: 0, dur: 0.5, wave: 'sine', f: 180, f2: 40, v: 0.8 }, noise(0, 0.15, 0.3, 'lowpass', 400)],
  ally_down: [n(0, 220, 0.2, 0.4, 'square'), n(0.25, 196, 0.35, 0.4, 'square')],
  pulse: [{ at: 0, dur: 0.22, wave: 'sine', f: 90, f2: 50, v: 0.8 }],
  heal: [{ at: 0, dur: 0.45, wave: 'sine', f: 440, f2: 880, v: 0.3 }, n(0.1, 660, 0.35, 0.2, 'sine')],
  reload: [n(0, 300, 0.05, 0.4, 'square'), noise(0, 0.04, 0.3, 'highpass', 2000), n(0.16, 220, 0.07, 0.4, 'square'), noise(0.16, 0.05, 0.3, 'highpass', 1500)],
  whoosh: [noise(0, 0.35, 0.3, 'bandpass', 400, 1800)],
  status: [{ at: 0, dur: 0.5, wave: 'sine', f: 520, f2: 480, v: 0.3 }, { at: 0, dur: 0.5, wave: 'sine', f: 560, f2: 600, v: 0.25 }],
  skill: [n(0, 880, 0.3, 0.35, 'triangle'), n(0, 1760, 0.2, 0.15, 'sine')],
  summon: [{ at: 0, dur: 0.5, wave: 'sawtooth', f: 90, f2: 360, v: 0.3 }, n(0.12, 150, 0.06, 0.4, 'square'), n(0.24, 200, 0.06, 0.4, 'square'), n(0.36, 280, 0.08, 0.4, 'square')],
  beep: [n(0, 1000, 0.09, 0.35, 'square')],
  glitch: [noise(0, 0.05, 0.4), n(0.07, 2400, 0.03, 0.2, 'square'), noise(0.12, 0.06, 0.35, 'highpass', 4000), n(0.2, 600, 0.04, 0.2, 'square'), noise(0.26, 0.04, 0.4)],
  alarm: [n(0, 880, 0.14, 0.4, 'square'), n(0.16, 660, 0.14, 0.4, 'square'), n(0.32, 880, 0.14, 0.4, 'square'), n(0.48, 660, 0.14, 0.4, 'square')],
  chime: [n(0, 1047, 0.75, 0.3, 'sine'), n(0, 2093, 0.5, 0.1, 'sine'), n(0, 2637, 0.3, 0.06, 'sine')],
  // fx-1：成人場景、直播、轉場（fx-3 會重做；先聽得出不同）
  sway: [{ at: 0, dur: 0.3, wave: 'triangle', f: 220, f2: 330, v: 0.4 }, n(0.05, 110, 0.25, 0.3, 'sine')],
  yield: [{ at: 0, dur: 0.35, wave: 'sine', f: 660, f2: 440, v: 0.35 }, { at: 0.05, dur: 0.3, wave: 'sine', f: 990, f2: 660, v: 0.12 }],
  tease: [n(0, 784, 0.08, 0.35, 'triangle'), n(0.12, 988, 0.1, 0.35, 'triangle')],
  breath: [noise(0, 0.55, 0.22, 'lowpass', 900, 300)],
  shift: [noise(0, 0.3, 0.25, 'bandpass', 1200, 500), n(0.18, 180, 0.12, 0.3, 'sine')],
  heartbeat: [n(0, 70, 0.12, 0.7, 'sine'), n(0.18, 65, 0.12, 0.6, 'sine'), n(0.36, 1175, 0.3, 0.25, 'triangle')],
  whisper: [noise(0, 0.4, 0.15, 'highpass', 3500)],
  climax: [...arp([440, 554, 659, 880], 0.07, 0.12, 0.35), n(0.28, 1109, 0.5, 0.3, 'triangle')],
  flip: [{ at: 0, dur: 0.15, wave: 'sine', f: 500, f2: 900, v: 0.35 }, { at: 0.17, dur: 0.15, wave: 'sine', f: 900, f2: 500, v: 0.35 }],
  tip: [n(0, 2349, 0.2, 0.3, 'square')],
  jackpot: arp([1568, 1760, 2093, 2349, 2637], 0.06, 0.2, 0.28, 'square'),
  chatter: [n(0, 1200, 0.04, 0.2, 'square'), n(0.06, 1500, 0.04, 0.2, 'square'), n(0.11, 1100, 0.04, 0.2, 'square'), n(0.17, 1700, 0.04, 0.2, 'square'), n(0.22, 1300, 0.04, 0.2, 'square'), n(0.28, 1600, 0.04, 0.2, 'square')],
  goal: arp([784, 988, 1175], 0.1, 0.25, 0.4, 'triangle'),
  flame: [noise(0, 0.6, 0.4, 'lowpass', 300, 1200), { at: 0, dur: 0.6, wave: 'sawtooth', f: 80, f2: 60, v: 0.25 }],
  arrive: [n(0, 880, 0.15, 0.35, 'sine'), n(0.18, 1320, 0.3, 0.35, 'sine')],
  dive: [{ at: 0, dur: 0.6, wave: 'sine', f: 900, f2: 120, v: 0.4 }, noise(0.1, 0.5, 0.2, 'lowpass', 600, 200)],
  allure: [{ at: 0, dur: 0.7, wave: 'triangle', f: 330, f2: 495, v: 0.3 }, { at: 0.1, dur: 0.6, wave: 'sine', f: 660, f2: 990, v: 0.12 }],
  onair: [n(0, 1000, 0.08, 0.35, 'square'), n(0.12, 1000, 0.08, 0.35, 'square'), n(0.25, 220, 0.4, 0.3, 'sawtooth')],
  mission: [n(0, 392, 0.15, 0.4, 'sawtooth'), n(0.17, 523, 0.15, 0.4, 'sawtooth'), n(0.34, 784, 0.4, 0.4, 'sawtooth')],
}

/** 一個合成音的長度（毫秒） */
export function synthLength(preset: string): number {
  return Math.max(0, ...(SYNTH_PRESETS[preset] ?? []).map((s) => s.at + s.dur)) * 1000
}
