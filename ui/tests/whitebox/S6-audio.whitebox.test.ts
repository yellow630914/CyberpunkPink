// 白箱 S6：聲音的播放層與瀏覽器後端（ui/src/audio/；規格 docs/art/AUDIO.md 第 4 節）。
// 玩家會遇到的：音檔缺少、解不開、瀏覽器擋自動播放、切到背景再回來、存玩家換的檔時打不開或空間滿。假的 Web Audio，沒有真的聲音。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AudioManifest, MusicPick } from '@engine/src'
import { audioManifest, createKernel } from '@engine/src'
import { createAudioPlayer } from '../../src/audio/player'
import type { AudioPlayer, AudioSettings } from '../../src/audio/player'
import { webBackend } from '../../src/audio/webBackend'
import { SYNTH_PRESETS, synthLength } from '../../src/audio/synth'
import { audioUrls } from '../../src/audio/urls'
import { defaultOverrides, idbOverrides, memoryOverrides, readUrlBlob, urlFile } from '../../src/audio/overrides'
import { clockText, isWebUrl, sizeText, sourceOf } from '../../src/audio/view'
import { loadAudioSettings, saveAudioSettings } from '../../src/audio/settings'
import { FakeAudioContext, fakeIdb, resetAudio } from './S6-audio-fakes'
import type { FakeNode } from './S6-audio-fakes'
import { stateOf } from './S6-helper'

const manifestOf = (assets: Array<Record<string, unknown>>, rule: Record<string, unknown> = {}): AudioManifest => {
  const k = createKernel()
  k.content.load('audio_asset', assets)
  if (Object.keys(rule).length) k.content.load('audio_rule', [{ id: 'default', ...rule }])
  return audioManifest(k)
}
const LOUD: AudioSettings = { volumes: { master: 1, bgm: 1, sfx: 1, ui: 1, amb: 1 }, muted: false }
const pick = (bgm: string[], amb: string[] = [], fade_ms = 1000): MusicPick => ({ bgm, amb, fade_ms })
const cue = (slot: string) => ({ slot, channel: 'sfx' as const, gain: 1, report: 'r', beat: 0, why: '測試' })

/** 網址 → 怎麼回：位元組數、404、斷線 */
let files: Record<string, number | '404' | 'down'> = {}
let fetched: string[] = []
beforeEach(() => {
  resetAudio()
  files = {}
  fetched = []
  vi.useFakeTimers()
  vi.stubGlobal('window', { AudioContext: FakeAudioContext, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms) })
  vi.stubGlobal('fetch', async (url: string) => {
    fetched.push(url)
    const r = files[url]
    if (r === 'down') throw new TypeError('Failed to fetch')
    if (typeof r !== 'number') return new Response('not found', { status: 404 })
    return new Response(new Uint8Array(r), { status: 200 })
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

function setup(assets: Array<Record<string, unknown>>, o: { rule?: Record<string, unknown>; settings?: AudioSettings; muteInBackground?: boolean } = {}) {
  const warns: string[] = []
  const player: AudioPlayer = createAudioPlayer({
    backend: webBackend(), manifest: manifestOf(assets, o.rule), resolve: (s, a) => audioUrls(s, a, new Map(), '/audio/'), settings: structuredClone(o.settings ?? LOUD),
    now: () => 0, onWarn: (slot, msg) => { warns.push(`${slot}：${msg}`) }, ...(o.muteInBackground === undefined ? {} : { muteInBackground: o.muteInBackground }),
  })
  return { player, warns, ctx: () => FakeAudioContext.made[0]! }
}
/** 一個聲音的音量節點：來源接到的那一個 */
const gainOf = (src: FakeNode): FakeNode => src.out[0]!

describe('AUDIO 4：音檔缺少、解不開就試下一個，全部讀不到就安靜並記一筆', () => {
  it('第一個網址 404、第二個放得出來：放第二個，警告寫 404 與網址', async () => {
    files['/audio/b.mp3'] = 100
    const t = setup([{ id: 'sfx_hit', src: ['a.ogg', 'b.mp3'] }])
    await t.player.unlock()
    await t.player.cues([cue('sfx_hit')])
    expect(fetched).toEqual(['/audio/a.ogg', '/audio/b.mp3'])
    expect(t.warns).toEqual(['sfx_hit：/audio/a.ogg：讀不到（404）'])
    expect(t.ctx().of('source')).toHaveLength(1)
    expect(t.player.playing().voices).toBe(1)
  })
  it('檔不是聲音（解不開）、連線斷掉：都不丟錯，各記一筆，其他的音效照放', async () => {
    files = { '/audio/x.txt': 10, '/audio/y.ogg': 'down' }
    const t = setup([{ id: 'sfx_hit', src: 'x.txt' }, { id: 'sfx_crit', src: 'y.ogg' }, { id: 'sfx_miss', src: 'synth:miss' }])
    await t.player.unlock()
    FakeAudioContext.decodeFails = true
    await t.player.cues([cue('sfx_hit'), cue('sfx_crit'), cue('sfx_miss')])
    expect(t.warns).toHaveLength(2)
    expect(t.warns[0]).toContain('Unable to decode audio data')
    expect(t.warns[1]).toContain('Failed to fetch')
    expect(t.player.playing().voices).toBe(1)
  })
  it('音樂的第一槽讀不到：放下一槽；原本在放的淡出', async () => {
    files = { '/audio/day.ogg': 100, '/audio/city.ogg': 100 }
    const t = setup([{ id: 'bgm_day', src: 'day.ogg' }, { id: 'bgm_night', src: 'gone.ogg' }, { id: 'bgm_title', src: 'city.ogg' }])
    await t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    await t.player.music(pick(['bgm_night', 'bgm_title']))
    expect(t.player.playing().bgm).toBe('bgm_title')
    const first = t.ctx().of('source')[0]!
    expect(gainOf(first).gain.events.at(-1)).toEqual(['ramp', 0, 1])
    vi.advanceTimersByTime(1100)
    expect(first.stopped).toHaveLength(1)
  })
  it('全部讀不到：淡出到安靜，不丟錯', async () => {
    files = { '/audio/day.ogg': 100 }
    const t = setup([{ id: 'bgm_day', src: 'day.ogg' }, { id: 'bgm_night', src: 'gone.ogg' }])
    await t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    await t.player.music(pick(['bgm_night']))
    expect(t.player.playing().bgm).toBeNull()
    expect(t.warns).toHaveLength(1)
  })
  it('預載：合成音不必載、讀不到的試下一個並記一筆；載過的放的時候不再讀', async () => {
    files = { '/audio/b.ogg': 100 }
    const t = setup([{ id: 'ui_click', src: 'synth:click' }, { id: 'ui_open', src: ['a.ogg', 'b.ogg'] }])
    await t.player.unlock()
    await t.player.preload('ui')
    expect(fetched).toEqual(['/audio/a.ogg', '/audio/b.ogg'])
    expect(t.warns).toHaveLength(1)
    await t.player.ui('ui_open')
    expect(fetched).toEqual(['/audio/a.ogg', '/audio/b.ogg', '/audio/a.ogg'])
  })
  it('玩家換的網址寫了不認得的合成音名字：放嗶一聲，不丟錯', async () => {
    const b = webBackend()
    b.synth('沒有這個', { channel: 'sfx', gain: 1 })
    expect(FakeAudioContext.made[0]!.of('osc')).toHaveLength(SYNTH_PRESETS.beep!.length)
  })
})

describe('AUDIO 4：第一次互動才出聲；瀏覽器擋著時', () => {
  it('解鎖時才建 AudioContext，已經在跑就不再 resume；四個頻道各一個音量節點接到總的', async () => {
    const t = setup([{ id: 'sfx_hit', src: 'synth:hit' }])
    expect(FakeAudioContext.made).toHaveLength(0)
    await t.player.unlock()
    await t.player.unlock()
    expect(FakeAudioContext.made).toHaveLength(1)
    expect(t.ctx().log).toEqual(['resume'])
    expect(t.ctx().of('gain')).toHaveLength(5)
  })
  it('瀏覽器不准（resume 一直等）：什麼都不放、不丟錯；之後准了再解鎖一次，音樂接著放', async () => {
    files = { '/audio/day.ogg': 100 }
    const t = setup([{ id: 'bgm_day', src: 'day.ogg' }, { id: 'sfx_hit', src: 'synth:hit' }])
    FakeAudioContext.allowed = false
    const first = t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    await t.player.cues([cue('sfx_hit')])
    expect(await stateOf(first)).toBe('pending')
    expect(t.player.playing()).toEqual({ bgm: null, amb: null, voices: 0 })
    FakeAudioContext.allowed = true
    await t.player.unlock()
    expect(t.player.playing().bgm).toBe('bgm_day')
  })
  it('舊的 Safari 只有 webkitAudioContext：照樣建得起來', async () => {
    vi.stubGlobal('window', { webkitAudioContext: FakeAudioContext, setTimeout })
    const t = setup([])
    await t.player.unlock()
    expect(FakeAudioContext.made).toHaveLength(1)
  })
})

describe('AUDIO 4：切到背景靜音，回來接著放', () => {
  it('背景：suspend、音效丟掉；回來：resume，音樂還是同一段、不重來', async () => {
    files = { '/audio/day.ogg': 100 }
    const t = setup([{ id: 'bgm_day', src: 'day.ogg' }, { id: 'sfx_hit', src: 'synth:hit' }])
    await t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    t.player.setVisible(false)
    expect(t.ctx().state).toBe('suspended')
    await t.player.cues([cue('sfx_hit')])
    await t.player.ui('ui_click')
    expect(t.ctx().of('osc')).toHaveLength(0)
    t.player.setVisible(true)
    expect(t.ctx().state).toBe('running')
    await t.player.music(pick(['bgm_day']))
    expect(t.ctx().of('source')).toHaveLength(1)
  })
  it('還沒解鎖就切走再回來：不丟錯，也不會先建 AudioContext', () => {
    const t = setup([])
    t.player.setVisible(false)
    t.player.setVisible(true)
    expect(FakeAudioContext.made).toHaveLength(0)
  })
  it('在背景時換了音樂：回來時放的是新的那一段', async () => {
    files = { '/audio/day.ogg': 100, '/audio/war.ogg': 100 }
    const t = setup([{ id: 'bgm_day', src: 'day.ogg' }, { id: 'bgm_battle', src: 'war.ogg' }])
    await t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    t.player.setVisible(false)
    await t.player.music(pick(['bgm_battle']))
    vi.advanceTimersByTime(1100)
    t.player.setVisible(true)
    expect(t.player.playing().bgm).toBe('bgm_battle')
    expect(t.ctx().of('source')[0]!.stopped).toHaveLength(1)
  })
})

describe('AUDIO 4.1：Web Audio 的後端', () => {
  it('音樂循環、淡入；有循環點照循環點；只有開頭的不設結尾', async () => {
    files = { '/audio/a.ogg': 100, '/audio/b.ogg': 100, '/audio/c.ogg': 100 }
    const t = setup([{ id: 'bgm_day', src: 'a.ogg' }, { id: 'bgm_night', src: 'b.ogg', loop: { start: 2, end: 9 } }, { id: 'amb_city', src: 'c.ogg', loop: { start: 1 } }])
    await t.player.unlock()
    await t.player.music(pick(['bgm_day'], ['amb_city']))
    await t.player.music(pick(['bgm_night'], ['amb_city']))
    const [day, city, night] = t.ctx().of('source')
    expect(day).toMatchObject({ loop: true, loopStart: 0, loopEnd: 0 })
    expect(gainOf(day!).gain.events.slice(0, 2)).toEqual([['set', 0, 0], ['ramp', 1, 1]])
    expect(city).toMatchObject({ loop: true, loopStart: 1, loopEnd: 0 })
    expect(night).toMatchObject({ loop: true, loopStart: 2, loopEnd: 9 })
  })
  it('音效放完自己收掉，不再算在同時的數量裡；合成音照長度收掉', async () => {
    files = { '/audio/hit.ogg': 100 }
    const t = setup([{ id: 'sfx_hit', src: 'hit.ogg' }, { id: 'sfx_miss', src: 'synth:miss' }])
    await t.player.unlock()
    await t.player.cues([cue('sfx_hit'), cue('sfx_miss')])
    expect(t.player.playing().voices).toBe(2)
    t.ctx().of('source').find((s) => (s.buffer as { length: number }).length === 100)!.end()
    expect(t.player.playing().voices).toBe(1)
    vi.advanceTimersByTime(synthLength('miss') + 100)
    expect(t.player.playing().voices).toBe(0)
  })
  it('同時的音效超過上限：最舊的立刻停（不淡出）', async () => {
    files = { '/audio/hit.ogg': 100 }
    const t = setup([{ id: 'sfx_hit', src: 'hit.ogg' }, { id: 'sfx_miss', src: 'synth:miss' }], { rule: { max_voices: 1 } })
    await t.player.unlock()
    await t.player.cues([cue('sfx_miss'), cue('sfx_hit')])
    expect(t.player.playing().voices).toBe(1)
    expect(t.ctx().of('source')[0]!.stopped.length).toBeGreaterThan(0)
  })
  it('56 個合成音每一個都排得出來（頻率滑音不會滑到 0 而丟錯），長度不超過 0.8 秒', async () => {
    const b = webBackend()
    await b.unlock()
    for (const name of Object.keys(SYNTH_PRESETS)) {
      expect(() => b.synth(name, { channel: 'sfx', gain: 1 }), name).not.toThrow()
      expect(synthLength(name), name).toBeLessThanOrEqual(800)
    }
    expect(Object.keys(SYNTH_PRESETS)).toHaveLength(56)
    expect(synthLength('沒有這個')).toBe(0)
  })
  it('拉音量：正在放的音樂 0.05 秒內滑到新的音量；全部靜音是 0；還沒解鎖時拉不丟錯', async () => {
    files = { '/audio/a.ogg': 100 }
    const t = setup([{ id: 'bgm_day', src: 'a.ogg', gain: 0.5 }])
    t.player.setSettings({ ...LOUD, muted: true })
    await t.player.unlock()
    t.player.setSettings(LOUD)
    await t.player.music(pick(['bgm_day']))
    const g = gainOf(t.ctx().of('source')[0]!)
    t.player.setSettings({ volumes: { ...LOUD.volumes, bgm: 0.4 }, muted: false })
    expect(g.gain.events.at(-1)).toEqual(['ramp', 0.2, 0.05])
    t.player.setSettings({ ...LOUD, muted: true })
    expect(g.gain.events.at(-1)).toEqual(['ramp', 0, 0.05])
    const b = webBackend()
    expect(() => b.setGain({ stop: () => undefined, done: true }, 1)).not.toThrow()
    b.release({ bytes: 1 })
  })
  it('快取滿了：丟最久沒用的，正在放的不丟', async () => {
    const MB = 1024 * 1024
    files = { '/audio/a.ogg': MB / 2, '/audio/b.ogg': MB / 2, '/audio/c.ogg': MB / 2 }
    const t = setup([{ id: 'bgm_day', src: 'a.ogg' }, { id: 'sfx_hit', src: 'b.ogg' }, { id: 'sfx_crit', src: 'c.ogg' }], { rule: { decode_cache_mb: 8 } })
    await t.player.unlock()
    await t.player.music(pick(['bgm_day']))
    await t.player.cues([cue('sfx_hit')])
    for (const s of t.ctx().of('source').slice(1)) s.end()
    await t.player.cues([cue('sfx_crit')])
    fetched = []
    await t.player.cues([cue('sfx_crit'), cue('sfx_hit')])
    expect(fetched).toEqual(['/audio/b.ogg'])
  })
})

describe('AUDIO 4（Q42）：玩家換的檔存在 IndexedDB', () => {
  const file = (name: string, text = 'abc') => ({ name, type: 'audio/ogg', data: new Blob([text]) })
  it('存、列（不帶內容、照槽排）、讀、刪；只開一次資料庫', async () => {
    const idb = fakeIdb()
    const o = idbOverrides(idb.factory)
    expect(o.kind).toBe('indexeddb')
    await o.put('sfx_hit', file('b.ogg'))
    await o.put('bgm_day', file('a.ogg', '12345'))
    const rows = await o.list()
    expect(rows.map((r) => [r.slot, r.name, r.bytes])).toEqual([['bgm_day', 'a.ogg', 5], ['sfx_hit', 'b.ogg', 3]])
    expect(rows.some((r) => 'data' in r)).toBe(false)
    expect(await (await o.get('sfx_hit'))!.text()).toBe('abc')
    await o.remove('sfx_hit')
    expect(await o.get('sfx_hit')).toBeNull()
    expect(idb.state.opens).toBe(1)
  })
  it('打不開、被別的分頁擋住：丟錯給畫面；下一次會重新打開', async () => {
    const idb = fakeIdb()
    const o = idbOverrides(idb.factory)
    idb.state.openFails = 1
    await expect(o.list()).rejects.toThrow('Internal error')
    idb.state.blocked = 1
    await expect(o.list()).rejects.toThrow('被擋住')
    expect(await o.list()).toEqual([])
  })
  it('沒有 IndexedDB、或一碰就丟錯的瀏覽器：退回記憶體，不丟錯', () => {
    vi.stubGlobal('indexedDB', undefined)
    expect(defaultOverrides().kind).toBe('memory')
    vi.stubGlobal('indexedDB', fakeIdb().factory)
    expect(defaultOverrides().kind).toBe('indexeddb')
  })
  it('記憶體版：沒換過的槽是 null；刪掉就沒有', async () => {
    const o = memoryOverrides()
    expect(await o.get('x')).toBeNull()
    await o.put('b', file('1')); await o.put('a', file('2'))
    expect((await o.list()).map((r) => r.slot)).toEqual(['a', 'b'])
    await o.remove('a')
    expect((await o.list()).map((r) => r.slot)).toEqual(['b'])
  })
  it('讀網址列：沒有 Blob.text 的舊瀏覽器走 FileReader；讀壞丟錯', async () => {
    const old = { type: 'text/uri-list' } as Blob
    let mode: 'ok' | 'bad' = 'ok'
    vi.stubGlobal('FileReader', class { result = ' https://a.b/x.ogg '; error = new Error('讀壞了'); onload = () => undefined; onerror = () => undefined; readAsText() { queueMicrotask(() => { if (mode === 'ok') this.onload(); else this.onerror() }) } })
    expect(await readUrlBlob(old)).toBe('https://a.b/x.ogg')
    mode = 'bad'
    await expect(readUrlBlob(old)).rejects.toThrow('讀壞了')
    expect(await readUrlBlob(urlFile(' x ').data)).toBe('x')
  })
})

describe('AUDIO 4：音量的存取與素材頁的字樣', () => {
  const rule = manifestOf([]).rule
  const store = (v: string | null) => ({ getItem: () => v, setItem: () => { throw new Error('QuotaExceededError') }, removeItem: () => undefined })
  it('存的東西壞掉、是別的形狀、數字超出範圍：各照預設或夾住；寫不進去不丟錯', () => {
    expect(loadAudioSettings(store('{壞'), rule)).toEqual({ volumes: rule.defaults, muted: false })
    expect(loadAudioSettings(store('"字"'), rule).volumes).toEqual(rule.defaults)
    expect(loadAudioSettings(store('{"volumes":{"master":9,"bgm":-1,"sfx":"大聲"},"muted":1}'), rule)).toEqual({ volumes: { ...rule.defaults, master: 1, bgm: 0 }, muted: false })
    expect(() => saveAudioSettings(store(null), LOUD)).not.toThrow()
  })
  it('一槽目前用什麼：沒有素材寫「沒有聲音」、合成音與世界包分開；大小與時間的字樣；只有 http 的當連結', () => {
    const view = (src: string[] | null) => ({ id: 'x', label: 'x', channel: 'sfx', asset: src ? { id: 'x', src } : null }) as never
    expect(sourceOf(view(null), undefined).kind).toBe('empty')
    expect(sourceOf(view(['synth:hit']), undefined).kind).toBe('synth')
    expect(sourceOf(view(['synth:hit', 'a.ogg']), undefined)).toEqual({ kind: 'pack', text: 'synth:hit、a.ogg' })
    expect([sizeText(0), sizeText(1), sizeText(3 * 1024 * 1024)]).toEqual(['0 KB', '1 KB', '3.0 MB'])
    expect(clockText(new Date(2026, 0, 1, 3, 4, 5).getTime())).toBe('03:04:05')
    expect([isWebUrl('HTTPS://a.b'), isWebUrl('javascript:1')]).toEqual([true, false])
  })
})
