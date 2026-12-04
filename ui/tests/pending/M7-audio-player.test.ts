// 驗收測試：dev/work/M7-audio-player.md（M7-plan 第 47 張，聲音線第三張；cpp-ui）。播放層：照引擎的 Game.audio（提示、候選的槽、清單）出聲。
// 規格：docs/art/AUDIO.md 第 3、4 節；dev/work/M7-audio-core.md 第 3 節；DECISIONS「M7 第四批裁決」Q41～Q43；UI 15.1。
// 播放層不碰瀏覽器 API：後端（AudioBackend）注入，這裡用假的後端（只記下呼叫）與假的時鐘。WebAudio 的後端、合成音的音色不在這裡測。
// 工單做完之前照預期失敗（ui/src/audio/ 還沒有）。跑法：在 ui/ 跑 npx vitest run --config vitest.pending.config.ts tests/pending/M7-audio-player.test.ts
import { describe, expect, it } from 'vitest'
import type { AudioCue, AudioManifest, MusicPick } from '@engine/src'
import { audioManifest, createKernel } from '@engine/src'
import type { AudioBackend, AudioClip, AudioSettings, AudioVoice } from '../../src/audio/player'
import { createAudioPlayer } from '../../src/audio/player'
import { audioUrls } from '../../src/audio/urls'
import { AUDIO_SETTINGS_KEY, loadAudioSettings, saveAudioSettings } from '../../src/audio/settings'
import { memoryOverrides, overrideFits } from '../../src/audio/overrides'

// ---- 假的後端 ----

interface FakeVoice extends AudioVoice {
  id: number
  kind: 'clip' | 'synth'
  url?: string
  preset?: string
  channel: string
  gain: number
  loop?: unknown
  fadeInMs?: number
  stoppedWith: number | null
}
interface FakeClip extends AudioClip { url: string }

function fakeBackend(o: { fail?: (url: string) => boolean; mb?: number } = {}) {
  const log: string[] = []
  const voices: FakeVoice[] = []
  let n = 0
  const voice = (v: Omit<FakeVoice, 'id' | 'stoppedWith' | 'stop' | 'done'>): FakeVoice => {
    const out = {
      ...v, id: ++n, stoppedWith: null as number | null,
      stop(fadeMs: number) { out.stoppedWith = fadeMs; log.push(`stop ${out.id} ${fadeMs}`) },
      get done() { return out.stoppedWith !== null },
    }
    voices.push(out)
    return out
  }
  const backend: AudioBackend = {
    unlock: async () => { log.push('unlock') },
    load: async (url) => {
      log.push(`load ${url}`)
      if (o.fail?.(url)) throw new Error(`讀不到 ${url}`)
      return { url, bytes: (o.mb ?? 1) * 1024 * 1024 } as FakeClip
    },
    play: (clip, p) => voice({ kind: 'clip', url: (clip as FakeClip).url, channel: p.channel, gain: p.gain, loop: p.loop, fadeInMs: p.fadeInMs }),
    synth: (preset, p) => voice({ kind: 'synth', preset, channel: p.channel, gain: p.gain }),
    setGain: (v, gain) => { (v as FakeVoice).gain = gain; log.push(`gain ${(v as FakeVoice).id} ${gain}`) },
    suspend: () => { log.push('suspend') },
    resume: () => { log.push('resume') },
    release: (clip) => { log.push(`release ${(clip as FakeClip).url}`) },
  }
  const live = () => voices.filter((v) => !v.done)
  return { backend, log, voices, live }
}

// ---- 清單：用引擎的 audioManifest 組（測試自帶素材） ----

function manifestWith(assets: Array<Record<string, unknown>>, rule: Record<string, unknown> = {}): AudioManifest {
  const k = createKernel()
  k.content.load('audio_asset', assets)
  if (Object.keys(rule).length) k.content.load('audio_rule', [{ id: 'default', ...rule }])
  return audioManifest(k)
}
const ASSETS = [
  { id: 'ui_click', src: 'synth:click' },
  { id: 'sfx_hit', src: 'synth:hit' },
  { id: 'sfx_crit', src: 'sfx/crit.ogg', gain: 0.5 },
  { id: 'sfx_miss', src: 'synth:miss' },
  { id: 'sfx_heal', src: 'synth:heal' },
  { id: 'bgm_day', src: 'bgm/day.ogg' },
  { id: 'bgm_battle', src: ['bgm/battle.ogg', 'bgm/battle.mp3'], fade_ms: 500, gain: 0.8 },
  { id: 'bgm_title', src: 'synth:chime' },
]

const SETTINGS: AudioSettings = { volumes: { master: 1, bgm: 0.5, sfx: 0.5, ui: 1, amb: 1 }, muted: false }

function setup(o: { assets?: Array<Record<string, unknown>>; rule?: Record<string, unknown>; overrides?: Map<string, string>; fail?: (url: string) => boolean; mb?: number } = {}) {
  const fake = fakeBackend({ ...(o.fail ? { fail: o.fail } : {}), ...(o.mb ? { mb: o.mb } : {}) })
  const warns: string[] = []
  let now = 1000
  const manifest = manifestWith(o.assets ?? ASSETS, o.rule)
  const player = createAudioPlayer({
    backend: fake.backend,
    manifest,
    resolve: (slot, asset) => audioUrls(slot, asset, o.overrides ?? new Map(), '/audio/'),
    settings: structuredClone(SETTINGS),
    now: () => now,
    onWarn: (slot, msg) => { warns.push(`${slot}：${msg}`) },
  })
  return { ...fake, player, warns, manifest, tick: (ms: number) => { now += ms } }
}

const cue = (slot: string, o: Partial<AudioCue> = {}): AudioCue => ({ slot, channel: slot.startsWith('ui_') ? 'ui' : 'sfx', gain: 1, report: 'r1', beat: 0, why: '測試', ...o })
const pick = (bgm: string[], amb: string[] = [], fade_ms = 1500): MusicPick => ({ bgm, amb, fade_ms })

// ---- 測試 ----

describe('網址（audioUrls）', () => {
  it('玩家換過的放最前面；synth:、http(s)、blob: 原樣；相對路徑接上音檔目錄（../ 也照接，不檢查）；沒有素材也沒換過是空的', () => {
    const m = manifestWith(ASSETS)
    const asset = (id: string) => m.slots.find((s) => s.id === id)!.asset
    expect(audioUrls('sfx_hit', asset('sfx_hit'), new Map(), '/audio/')).toEqual(['synth:hit'])
    expect(audioUrls('sfx_hit', asset('sfx_hit'), new Map([['sfx_hit', 'blob:abc']]), '/audio/')).toEqual(['blob:abc', 'synth:hit'])
    expect(audioUrls('bgm_battle', asset('bgm_battle'), new Map(), '/base/audio/')).toEqual(['/base/audio/bgm/battle.ogg', '/base/audio/bgm/battle.mp3'])
    expect(audioUrls('bgm_day', { ...asset('bgm_day')!, src: ['https://example.org/a.ogg', '../x.ogg'] }, new Map(), '/audio/')).toEqual(['https://example.org/a.ogg', '/audio/../x.ogg'])
    expect(audioUrls('bgm_night', null, new Map(), '/audio/')).toEqual([])
    expect(audioUrls('bgm_night', null, new Map([['bgm_night', 'blob:n']]), '/audio/')).toEqual(['blob:n'])
  })
})

describe('第一次互動才出聲（Q43）', () => {
  it('解鎖之前：提示丟掉（不排隊）、音樂記著；解鎖之後放最近一次的音樂', async () => {
    const t = setup()
    await t.player.cues([cue('sfx_hit')])
    await t.player.music(pick(['bgm_day']))
    expect(t.voices).toEqual([])
    await t.player.unlock()
    expect(t.log[0]).toBe('unlock')
    expect(t.voices.filter((v) => v.kind === 'synth')).toEqual([])
    expect(t.player.playing().bgm).toBe('bgm_day')
    expect(t.live().map((v) => v.url)).toEqual(['/audio/bgm/day.ogg'])
  })
})

describe('音效與介面音', () => {
  it('合成音走 synth、檔走 load＋play；音量是素材 × 頻道 × 總；音效不循環', async () => {
    const t = setup()
    await t.player.unlock()
    await t.player.cues([cue('sfx_hit'), cue('sfx_crit', { gain: 0.5 })])
    await t.player.ui('ui_click')
    const [hit, crit, click] = t.voices
    expect(hit).toMatchObject({ kind: 'synth', preset: 'hit', channel: 'sfx', gain: 0.5 })
    expect(crit).toMatchObject({ kind: 'clip', url: '/audio/sfx/crit.ogg', channel: 'sfx', gain: 0.25, loop: false })
    expect(click).toMatchObject({ kind: 'synth', preset: 'click', channel: 'ui', gain: 1 })
  })

  it('冷卻：同一槽在冷卻內不再響；過了再響', async () => {
    const t = setup()
    await t.player.unlock()
    await t.player.cues([cue('sfx_hit', { cooldown_ms: 100 }), cue('sfx_hit', { cooldown_ms: 100, beat: 1 })])
    expect(t.voices).toHaveLength(1)
    t.tick(50)
    await t.player.cues([cue('sfx_hit', { cooldown_ms: 100 })])
    expect(t.voices).toHaveLength(1)
    t.tick(60)
    await t.player.cues([cue('sfx_hit', { cooldown_ms: 100 })])
    expect(t.voices).toHaveLength(2)
  })

  it('同時最多 max_voices 個音效（清單的 rule）：多的停掉最舊的', async () => {
    const t = setup({ rule: { max_voices: 2 } })
    await t.player.unlock()
    await t.player.cues([cue('sfx_hit'), cue('sfx_miss'), cue('sfx_heal')])
    expect(t.voices).toHaveLength(3)
    expect(t.voices[0]!.stoppedWith).toBe(0)
    expect(t.player.playing().voices).toBe(2)
  })

  it('空槽安靜、不警告；玩家換的檔讀不到退回素材的合成音並警告', async () => {
    const t = setup({ overrides: new Map([['sfx_hit', 'blob:broken']]), fail: (u) => u === 'blob:broken' })
    await t.player.unlock()
    await t.player.cues([cue('sfx_graze')])
    expect(t.voices).toEqual([])
    expect(t.warns).toEqual([])
    await t.player.cues([cue('sfx_hit')])
    expect(t.voices.map((v) => v.preset)).toEqual(['hit'])
    expect(t.warns.join()).toMatch(/sfx_hit/)
  })

  it('靜音、切到背景：不出聲（丟掉，不排隊）；背景時 suspend、回來 resume', async () => {
    const t = setup()
    await t.player.unlock()
    t.player.setSettings({ ...SETTINGS, muted: true })
    await t.player.cues([cue('sfx_hit')])
    expect(t.voices).toEqual([])
    t.player.setSettings(SETTINGS)
    t.player.setVisible(false)
    expect(t.log).toContain('suspend')
    await t.player.cues([cue('sfx_hit')])
    expect(t.voices).toEqual([])
    t.player.setVisible(true)
    expect(t.log).toContain('resume')
    await t.player.cues([cue('sfx_hit')])
    expect(t.voices).toHaveLength(1)
  })
})

describe('音樂與環境音', () => {
  it('候選的槽挑第一個有東西的；循環；淡入用 pick.fade_ms；同一槽不重來；全部空的是安靜', async () => {
    const t = setup()
    await t.player.unlock()
    await t.player.music(pick(['bgm_d_neon', 'bgm_day'], ['amb_city']))
    expect(t.player.playing()).toMatchObject({ bgm: 'bgm_day', amb: null })
    const day = t.live()[0]!
    expect(day).toMatchObject({ url: '/audio/bgm/day.ogg', channel: 'bgm', loop: true, fadeInMs: 1500, gain: 0.5 })
    await t.player.music(pick(['bgm_d_neon', 'bgm_day'], ['amb_city']))
    expect(t.voices).toHaveLength(1)
    await t.player.music(pick(['bgm_night'], [], 800))
    expect(day.stoppedWith).toBe(800)
    expect(t.player.playing().bgm).toBeNull()
    expect(t.warns).toEqual([])
  })

  it('換槽：舊的淡出、新的淡入，用新那一槽素材的 fade_ms；多種格式讀不到第一個就試下一個', async () => {
    const t = setup({ fail: (u) => u.endsWith('battle.ogg') })
    await t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    const day = t.live()[0]!
    await t.player.music(pick(['bgm_boss', 'bgm_battle']))
    expect(day.stoppedWith).toBe(500)
    expect(t.live()).toHaveLength(1)
    expect(t.live()[0]).toMatchObject({ url: '/audio/bgm/battle.mp3', fadeInMs: 500, gain: 0.4 })
    expect(t.player.playing().bgm).toBe('bgm_battle')
  })

  it('音樂與環境音不放合成音：跳過並警告，往下一個候選找', async () => {
    const t = setup()
    await t.player.unlock()
    await t.player.music(pick(['bgm_title', 'bgm_day']))
    expect(t.voices.filter((v) => v.kind === 'synth')).toEqual([])
    expect(t.player.playing().bgm).toBe('bgm_day')
    expect(t.warns.join()).toMatch(/bgm_title/)
  })

  it('音量拉桿即時生效（setGain）；靜音時正在放的音樂降到 0', async () => {
    const t = setup()
    await t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    const day = t.live()[0]!
    t.player.setSettings({ ...SETTINGS, volumes: { ...SETTINGS.volumes, bgm: 0.2, master: 0.5 } })
    expect(day.gain).toBeCloseTo(0.1)
    t.player.setSettings({ ...SETTINGS, muted: true })
    expect(day.gain).toBe(0)
  })

  it('setManifest：正在放的那一槽素材換了就重挑；沒換不動', async () => {
    const t = setup()
    await t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    const day = t.live()[0]!
    t.player.setManifest(manifestWith(ASSETS))
    await t.player.music(pick(['bgm_day']))
    expect(day.done).toBe(false)
    t.player.setManifest(manifestWith([...ASSETS.filter((a) => a.id !== 'bgm_day'), { id: 'bgm_day', src: 'bgm/day2.ogg' }]))
    await t.player.music(pick(['bgm_day']))
    expect(day.done).toBe(true)
    expect(t.live()[0]!.url).toBe('/audio/bgm/day2.ogg')
  })
})

describe('預載與快取', () => {
  it('preload(群組)：讀進群組裡每一槽第一個讀得到的檔，不出聲；合成音不必讀', async () => {
    const t = setup()
    await t.player.preload('battle')
    const loads = t.log.filter((l) => l.startsWith('load ')).sort()
    expect(loads).toEqual(['load /audio/bgm/battle.ogg', 'load /audio/sfx/crit.ogg'])
    expect(t.voices).toEqual([])
  })

  it('解碼的快取不超過 decode_cache_mb：丟最久沒用的；正在放的不丟', async () => {
    const assets = [
      { id: 'bgm_day', src: 'a.ogg' }, { id: 'bgm_battle', src: 'b.ogg' }, { id: 'bgm_boss', src: 'c.ogg' }, { id: 'bgm_night', src: 'd.ogg' },
    ]
    const t = setup({ assets, rule: { decode_cache_mb: 8 }, mb: 3 })
    await t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    await t.player.preload('battle')
    await t.player.preload('city')
    // 照記錄重算快取裡留著的：讀進來的加、丟掉的減
    const held = new Set<string>()
    for (const l of t.log) {
      if (l.startsWith('load ')) held.add(l.slice(5))
      if (l.startsWith('release ')) held.delete(l.slice(8))
    }
    expect(t.log.some((l) => l.startsWith('release '))).toBe(true)
    expect(t.log).not.toContain('release /audio/a.ogg')
    expect(held.has('/audio/a.ogg')).toBe(true)
    expect(held.size * 3).toBeLessThanOrEqual(8)
  })
})

describe('設定與玩家換的檔', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), map: m } }

  it('音量的設定：沒存過照清單的預設（Q43）；存過的逐鍵合併；壞掉的照預設；存在 localStorage、不進存檔', () => {
    const rule = manifestWith(ASSETS).rule
    const s = mem()
    expect(loadAudioSettings(s, rule)).toEqual({ volumes: { master: 0.8, bgm: 0.6, sfx: 0.8, ui: 0.5, amb: 0.6 }, muted: false })
    saveAudioSettings(s, { volumes: { ...rule.defaults, bgm: 0.1 }, muted: true })
    expect(s.map.has(AUDIO_SETTINGS_KEY)).toBe(true)
    expect(loadAudioSettings(s, rule)).toEqual({ volumes: { ...rule.defaults, bgm: 0.1 }, muted: true })
    s.setItem(AUDIO_SETTINGS_KEY, '{bad json')
    expect(loadAudioSettings(s, rule).volumes).toEqual(rule.defaults)
    s.setItem(AUDIO_SETTINGS_KEY, JSON.stringify({ volumes: { bgm: 5, sfx: 'x' } }))
    expect(loadAudioSettings(s, rule).volumes).toEqual({ ...rule.defaults, bgm: 1 })
    const throwing = { getItem: () => { throw new Error('擋掉了') }, setItem: () => { throw new Error('擋掉了') }, removeItem: () => undefined }
    expect(loadAudioSettings(throwing, rule).volumes).toEqual(rule.defaults)
    expect(() => saveAudioSettings(throwing, { volumes: rule.defaults, muted: false })).not.toThrow()
  })

  it('玩家換的檔：任何檔名與型別都收（不檢查內容）；合計不超過 override_cap_mb（同一槽換掉時舊的不算）', async () => {
    const store = memoryOverrides()
    await store.put('sfx_hit', { name: 'weird.xyz', type: 'application/octet-stream', data: new Blob([new Uint8Array(10)]) })
    expect((await store.list()).map((r) => [r.slot, r.name, r.bytes])).toEqual([['sfx_hit', 'weird.xyz', 10]])
    const MB = 1024 * 1024
    const rows = [{ slot: 'bgm_day', bytes: 150 * MB }, { slot: 'bgm_night', bytes: 40 * MB }]
    expect(overrideFits(rows, 'bgm_battle', 10 * MB, 200)).toBeNull()
    expect(overrideFits(rows, 'bgm_battle', 11 * MB, 200)).toMatch(/200/)
    expect(overrideFits(rows, 'bgm_day', 160 * MB, 200)).toBeNull()
    await store.remove('sfx_hit')
    expect(await store.list()).toEqual([])
  })
})

describe('接上畫面', () => {
  const SRC = import.meta.glob('../../src/stores/audio.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  it('stores/audio.ts：新提交的報告（feed）送進 Game.audio.cues、狀態變了問 Game.audio.music、第一次互動解鎖、切到背景靜音', () => {
    const src = Object.values(SRC)[0] ?? ''
    for (const s of ['audio.cues(', 'audio.music(', 'audio.manifest(', 'feed', "'pointerdown'", "'keydown'", "'visibilitychange'", 'createAudioPlayer']) expect(src, s).toContain(s)
  })
})
