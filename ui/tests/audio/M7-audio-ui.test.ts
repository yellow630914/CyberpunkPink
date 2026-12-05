// 驗收測試：dev/work/M7-audio-ui.md（M7-plan 第 48 張；cpp-ui）。設定的「聲音」分頁、聲音素材頁、狀態列的靜音鍵、製作名單、聲音紀錄、切到背景時靜音的勾選。
// 沒有 DOM：畫面用伺服器端渲染看結構、用無頭掛載呼叫處理函式；播放層用假後端。真的聽見聲音要在瀏覽器裡試（使用者）。
// 跑法：在 ui/ 跑 npx vitest run tests/audio
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { audioManifest, createKernel } from '@engine/src'
import type { AudioManifest } from '@engine/src'
import { createAudioPlayer, type AudioBackend, type AudioSettings } from '../../src/audio/player'
import { AUDIO_BG_KEY, loadMuteInBackground, saveMuteInBackground } from '../../src/audio/settings'
import { isUrlRow, memoryOverrides, readUrlBlob, urlFile, type StoredSound } from '../../src/audio/overrides'
import { CHANNEL_NAME, clockText, filterSlots, isWebUrl, latestWarnings, sizeText, sourceOf } from '../../src/audio/view'
import { useAudio } from '../../src/stores/audio'
import { useUi } from '../../src/stores/ui'
import { mountHeadless } from '../helpers/headlessMount'
import SoundTab from '../../src/components/audio/SoundTab.vue'
import SoundVolumes from '../../src/components/audio/SoundVolumes.vue'
import SoundAssets from '../../src/components/audio/SoundAssets.vue'
import SoundLog from '../../src/components/audio/SoundLog.vue'
import SoundCredits from '../../src/components/audio/SoundCredits.vue'
import settingsSrc from '../../src/dialogs/SettingsDialog.vue?raw'
import statusSrc from '../../src/components/StatusBar.vue?raw'

// store 一載入就會讀路由（建在瀏覽器的網址上）：測試裡換成一個固定在 '/' 的假路由
vi.mock('../../src/router', () => ({ router: { currentRoute: { value: { path: '/' } } } }))

// ---- 播放層：背景靜音的開關 ----

function fake() {
  const log: string[] = []
  const voice = { stop() { /* */ }, done: false }
  const backend: AudioBackend = {
    unlock: async () => { log.push('unlock') }, load: async (u) => ({ bytes: 1, u } as never), play: () => { log.push('play'); return voice }, synth: () => { log.push('synth'); return voice },
    setGain: () => undefined, suspend: () => { log.push('suspend') }, resume: () => { log.push('resume') }, release: () => undefined,
  }
  return { log, backend }
}
const SETTINGS: AudioSettings = { volumes: { master: 1, bgm: 1, sfx: 1, ui: 1, amb: 1 }, muted: false }
function playerOf(o: { muteInBackground?: boolean } = {}) {
  const k = createKernel()
  k.content.load('audio_asset', [{ id: 'sfx_hit', src: 'synth:hit' }])
  const f = fake()
  const player = createAudioPlayer({ backend: f.backend, manifest: audioManifest(k), resolve: (_s, a) => a?.src ?? [], settings: SETTINGS, now: () => 0, ...o })
  return { ...f, player }
}
const hit = { slot: 'sfx_hit', channel: 'sfx' as const, gain: 1, report: 'r', beat: 0, why: '測試' }

describe('切到背景時靜音是設定（AF 選 b）', () => {
  it('預設開：沒給選項時背景會 suspend、提示丟掉', async () => {
    const t = playerOf()
    await t.player.unlock()
    t.player.setVisible(false)
    expect(t.log).toContain('suspend')
    await t.player.cues([hit])
    expect(t.log).not.toContain('synth')
  })
  it('關掉之後背景照樣出聲、不 suspend；回到前景也不多 resume', async () => {
    const t = playerOf()
    await t.player.unlock()
    t.player.setMuteInBackground(false)
    t.player.setVisible(false)
    expect(t.log).not.toContain('suspend')
    await t.player.cues([hit])
    expect(t.log).toContain('synth')
    t.player.setVisible(true)
    expect(t.log).not.toContain('resume')
  })
  it('人已經在背景時切換：開 → 立刻 suspend，關 → 立刻 resume；在前景切換不動後端', async () => {
    const t = playerOf({ muteInBackground: false })
    await t.player.unlock()
    t.player.setMuteInBackground(true)
    expect(t.log).not.toContain('suspend')
    t.player.setMuteInBackground(false)
    t.player.setVisible(false)
    t.player.setMuteInBackground(true)
    expect(t.log.filter((x) => x === 'suspend')).toHaveLength(1)
    t.player.setMuteInBackground(false)
    expect(t.log.filter((x) => x === 'resume')).toHaveLength(1)
  })
})

describe('背景靜音的存取（不改 AudioSettings 的形狀）', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) } } }
  it('沒存過預設開；存關再讀是關；壞掉的值當開；讀不到與寫不進去都不丟錯', () => {
    const s = mem()
    expect(loadMuteInBackground(s)).toBe(true)
    saveMuteInBackground(s, false)
    expect(s.getItem(AUDIO_BG_KEY)).toBe('off')
    expect(loadMuteInBackground(s)).toBe(false)
    saveMuteInBackground(s, true)
    expect(loadMuteInBackground(s)).toBe(true)
    s.setItem(AUDIO_BG_KEY, '亂寫')
    expect(loadMuteInBackground(s)).toBe(true)
    const bad = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') }, removeItem: () => undefined }
    expect(loadMuteInBackground(bad)).toBe(true)
    expect(() => saveMuteInBackground(bad, false)).not.toThrow()
  })
})

// ---- 網址列、整理 ----

describe('換成網址：存成一列，原樣讀回，不檢查', () => {
  it('任何字串都收；列的型別標成網址；讀回的是修剪過的文字；佔的位元組很小', async () => {
    const o = memoryOverrides()
    await o.put('sfx_hit', urlFile(' ../weird path/x.ogg '))
    const [row] = await o.list()
    expect(row).toMatchObject({ slot: 'sfx_hit', name: '../weird path/x.ogg' })
    expect(isUrlRow(row!)).toBe(true)
    expect(await readUrlBlob((await o.get('sfx_hit'))!)).toBe('../weird path/x.ogg')
    await o.put('sfx_miss', { name: 'a.exe', type: 'application/x-msdownload', data: new Blob(['MZ']) })
    expect(isUrlRow((await o.list()).find((r) => r.slot === 'sfx_miss')!)).toBe(false)
  })
})

describe('view.ts：篩選與字樣', () => {
  const m: AudioManifest = (() => { const k = createKernel(); k.content.load('audio_asset', [{ id: 'sfx_hit', src: 'synth:hit', name: '命中' }, { id: 'bgm_day', src: 'bgm/day.ogg' }]); return audioManifest(k) })()
  const row = (slot: string, name: string, bytes = 10, type = 'audio/ogg'): StoredSound => ({ slot, name, type, bytes, savedAt: '' })
  it('頻道、搜尋（id、說明、名字）、只看換過的', () => {
    const own = new Map([['sfx_hit', row('sfx_hit', 'a.ogg')]])
    const f = (o: Partial<Parameters<typeof filterSlots>[1]>) => filterSlots(m.slots, { channel: 'all', query: '', changedOnly: false, ...o }, own).map((s) => s.id)
    expect(f({})).toHaveLength(m.slots.length)
    expect(f({ channel: 'ui' }).every((id) => id.startsWith('ui_'))).toBe(true)
    expect(f({ query: '命中' })).toEqual(['sfx_hit'])
    expect(f({ query: 'BGM_DAY' })).toEqual(['bgm_day'])
    expect(f({ changedOnly: true })).toEqual(['sfx_hit'])
    expect(f({ changedOnly: true, channel: 'bgm' })).toEqual([])
  })
  it('來源：換過的檔（含大小）、網址、合成音、世界包的檔、空', () => {
    const slot = (id: string) => m.slots.find((s) => s.id === id)!
    expect(sourceOf(slot('sfx_hit'), undefined)).toEqual({ kind: 'synth', text: '內建的合成音' })
    expect(sourceOf(slot('bgm_day'), undefined)).toEqual({ kind: 'pack', text: 'bgm/day.ogg' })
    expect(sourceOf(slot('bgm_night'), undefined).kind).toBe('empty')
    expect(sourceOf(slot('sfx_hit'), row('sfx_hit', 'a.ogg', 2048)).kind).toBe('file')
    expect(sourceOf(slot('sfx_hit'), row('sfx_hit', 'https://x.test/a.ogg', 5, 'text/uri-list'))).toEqual({ kind: 'url', text: 'https://x.test/a.ogg' })
  })
  it('字樣與警告、連結', () => {
    expect(sizeText(0)).toBe('0 KB')
    expect(sizeText(1500)).toBe('2 KB')
    expect(sizeText(3 * 1024 * 1024)).toBe('3.0 MB')
    expect(latestWarnings([{ slot: 'a', msg: '1', at: 1 }, { slot: 'b', msg: '2', at: 2 }, { slot: 'a', msg: '3', at: 3 }])).toEqual([{ slot: 'b', msg: '2', at: 2 }, { slot: 'a', msg: '3', at: 3 }])
    expect(clockText(new Date(2026, 0, 1, 3, 4, 5).getTime())).toBe('03:04:05')
    expect(isWebUrl('https://a.test')).toBe(true)
    expect(isWebUrl('javascript:alert(1)')).toBe(false)
    expect(Object.keys(CHANNEL_NAME).sort()).toEqual(['amb', 'bgm', 'sfx', 'ui'])
  })
})

// ---- store 與畫面 ----

const html = (comp: object): Promise<string> => renderToString(createSSRApp(comp).use(createPinia()))
let pinia: ReturnType<typeof createPinia>
beforeEach(() => { pinia = createPinia(); setActivePinia(pinia) })
const htmlWith = (comp: object) => renderToString(createSSRApp(comp).use(pinia))

describe('設定的「聲音」分頁', () => {
  it('SettingsDialog 只多一個分頁與一個元件', () => {
    expect(settingsSrc).toContain("{ id: 'sound', label: '聲音' }")
    expect(settingsSrc).toMatch(/<SoundTab v-else-if="tab === 'sound'"/)
    expect(settingsSrc).not.toContain('useAudio')
  })
  it('四個子頁：音量、聲音素材、聲音紀錄、製作名單；預設在音量', async () => {
    const h = await htmlWith(SoundTab)
    for (const t of ['音量', '聲音素材', '聲音紀錄', '製作名單']) expect(h).toContain(t)
    expect(h).toContain('data-snd-volumes')
  })
  it('音量：五條滑桿照 store 的值與引擎的預設；全部靜音與背景靜音（預設開）的開關', async () => {
    const a = useAudio()
    const h = await htmlWith(SoundVolumes)
    for (const k of ['master', 'bgm', 'sfx', 'ui', 'amb']) expect(h).toContain(`data-snd-vol-input="${k}"`)
    expect(h).toContain('>80%<')
    expect(h).toMatch(/data-snd-bg-switch[^>]*>/)
    expect(a.muteInBackground).toBe(true)
    expect(h).toMatch(/aria-checked="true"[^>]*aria-label="切到背景時靜音"/)
    expect(h).toMatch(/aria-checked="false"[^>]*aria-label="全部靜音"/)
  })
  it('滑桿與開關寫進 store（夾在 0 到 1）、恢復預設回到引擎的預設；靜音不動音量', () => {
    const a = useAudio()
    const m = mountHeadless(SoundVolumes, {}, [pinia])
    const s = m.setup()
    s.setVol('bgm', { target: { value: '30' } })
    expect(a.settings.volumes.bgm).toBeCloseTo(0.3)
    s.setVol('sfx', { target: { value: '999' } })
    expect(a.settings.volumes.sfx).toBe(1)
    s.setVol('ui', { target: { value: 'abc' } })
    expect(a.settings.volumes.ui).toBeCloseTo(0.5)
    s.toggleMute()
    expect(a.settings.muted).toBe(true)
    expect(a.settings.volumes.bgm).toBeCloseTo(0.3)
    s.resetVolumes()
    expect(a.settings.volumes).toEqual(a.manifest().rule.defaults)
    expect(a.settings.muted).toBe(true)
    a.setMuteInBackground(false)
    expect(a.muteInBackground).toBe(false)
    m.unmount()
  })
})

describe('狀態列的靜音鍵', () => {
  it('在鈴鐺之前、切換 settings.muted、標出現在的狀態', () => {
    expect(statusSrc).toContain('data-mute-btn')
    expect(statusSrc).toContain('audio.settings.muted')
    expect(statusSrc.indexOf('data-mute-btn')).toBeLessThan(statusSrc.indexOf('待處理（N）'))
    expect(statusSrc).toContain(':aria-pressed="audio.settings.muted"')
  })
})

describe('聲音素材頁', () => {
  it('每一槽一列，有試聽、換成檔案、換成網址、還原；用量與上限讀引擎的規則；沒有找不到的檔時說沒有', async () => {
    const a = useAudio()
    const h = await htmlWith(SoundAssets)
    const n = a.manifest().slots.length
    expect(h.match(/data-snd-slot="/g)).toHaveLength(n)
    expect(h).toContain('data-snd-play="ui_click"')
    expect(h).toContain('data-snd-file-btn="ui_click"')
    expect(h).toContain('data-snd-url-btn="ui_click"')
    expect(h).toContain('data-snd-restore="ui_click"')
    expect(h).toContain(`${a.manifest().rule.override_cap_mb} MB`)
    expect(h).toContain('data-snd-missing-none')
  })
  it('試聽：靜音時回原因；介面音與音效放一次提示（歸合成音）；音樂槽沒有素材時放不出來也不丟錯', async () => {
    const a = useAudio()
    expect(await a.preview('ui_click')).toBeNull()
    expect(await a.preview('沒有這一槽')).toMatch(/沒有這一槽/)
    a.setSettings({ volumes: { ...a.settings.volumes }, muted: true })
    expect(await a.preview('ui_click')).toMatch(/靜音/)
    a.setSettings({ volumes: { ...a.settings.volumes }, muted: false })
    expect(await a.preview('bgm_day')).toBeNull()
    expect(a.previewing).toBe('bgm_day')
    a.stopPreview()
    expect(a.previewing).toBeNull()
  })
  it('換檔：任何檔名與型別都收；超過合計上限擋下並給原因；網址存成一列；還原一槽與全部', async () => {
    const a = useAudio()
    const ui = useUi()
    const m = mountHeadless(SoundAssets, {}, [pinia])
    const s = m.setup()
    const fileEvent = (f: File) => ({ target: { files: [f], value: 'x' } })
    s.pickSlot = 'sfx_hit'
    await s.onFile(fileEvent(new File(['abc'], '怪.exe', { type: 'application/octet-stream' })))
    expect(a.overrideRows.map((r) => [r.slot, r.name, r.type, r.bytes])).toEqual([['sfx_hit', '怪.exe', 'application/octet-stream', 3]])
    const big = new File(['x'], 'big.wav')
    Object.defineProperty(big, 'size', { value: (a.manifest().rule.override_cap_mb + 1) * 1024 * 1024 })
    s.pickSlot = 'sfx_miss'
    await s.onFile(fileEvent(big))
    expect(a.overrideRows.map((r) => r.slot)).toEqual(['sfx_hit'])
    expect(ui.toasts.at(-1)?.text).toMatch(/上限/)
    expect(ui.toasts.at(-1)?.kind).toBe('warn')
    await a.setOverrideUrl('ui_click', 'https://example.test/a.ogg')
    expect(a.overrideRows.map((r) => r.slot).sort()).toEqual(['sfx_hit', 'ui_click'])
    s.urlSlot = 'sfx_miss'
    s.urlText = '   '
    await s.applyUrl()
    expect(ui.toasts.at(-1)?.text).toMatch(/空/)
    s.urlText = 'data:audio/wav;base64,AAAA'
    await s.applyUrl()
    expect(a.overrideRows.find((r) => r.slot === 'sfx_miss')?.name).toBe('data:audio/wav;base64,AAAA')
    await s.restore('sfx_hit')
    expect(a.overrideRows.map((r) => r.slot).sort()).toEqual(['sfx_miss', 'ui_click'])
    await s.restoreAll()
    expect(a.overrideRows).toEqual([])
    m.unmount()
  })
  it('找不到的檔：警告列出來，每一槽最近一則；清除之後沒有', async () => {
    const a = useAudio()
    a.warnings.push({ slot: 'sfx_hit', msg: '讀不到 /audio/x.ogg', at: 1 })
    const h = await htmlWith(SoundAssets)
    expect(h).toContain('data-snd-missing')
    expect(h).toContain('讀不到 /audio/x.ogg')
    a.clearWarnings()
    expect(await htmlWith(SoundAssets)).toContain('data-snd-missing-none')
  })
})

describe('聲音紀錄與製作名單', () => {
  it('紀錄：新的在上、列出槽、槽的說明與原因；清除；空的有一句話', async () => {
    const a = useAudio()
    expect(await htmlWith(SoundLog)).toContain('data-snd-log-none')
    a.log.push({ slot: 'sfx_hit', why: '拍子 hit', at: 1000 }, { slot: 'ui_click', why: '骰 fail', at: 2000 })
    const h = await htmlWith(SoundLog)
    expect(h.indexOf('ui_click')).toBeLessThan(h.indexOf('拍子 hit'))
    expect(h).toContain('骰 fail')
    expect(h.match(/data-snd-log-row/g)).toHaveLength(2)
    a.clearLog()
    expect(a.log).toEqual([])
  })
  it('製作名單：內建的全是合成音所以是空的，說為什麼', async () => {
    expect(await htmlWith(SoundCredits)).toContain('data-snd-credits-none')
  })
  it('製作名單：有授權的素材併成一列，http(s) 才做成連結', async () => {
    const a = useAudio()
    const m = a.manifest()
    const fake = { ...m, credits: [{ license: 'CC BY 4.0', author: '某人', url: 'https://a.test/x', slots: ['bgm_day'] }, { license: 'CC0', url: 'javascript:alert(1)', slots: ['sfx_hit'] }] }
    ;(a as unknown as { manifest: () => AudioManifest }).manifest = () => fake
    const h = await htmlWith(SoundCredits)
    expect(h.match(/data-snd-credit>/g)).toHaveLength(2)
    expect(h).toContain('CC BY 4.0')
    expect(h).toContain('href="https://a.test/x"')
    expect(h).not.toContain('href="javascript')
  })
})
