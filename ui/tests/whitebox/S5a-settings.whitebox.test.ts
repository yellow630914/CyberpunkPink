// 白箱 S5a（dev/work/long-run-2026-12-23.md 第二節）：設定、聲音、特效、對話框、舊系統的 store——設定檔缺欄位或壞掉、存不了、換過的聲音檔讀不出來
// （UI 第 15 節；PROMPTS 2.14 節；docs/art/AUDIO.md 第 4 節；0d2 對話框規則）。找到的錯寫在 dev/reports/whitebox/S5a.md；it.fails 的名字帶報告裡的編號。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { setSaveStorage } from '../../src/lib/saveStore'
import { useSettings } from '../../src/stores/settings'
import { useUi } from '../../src/stores/ui'
import { useAudio } from '../../src/stores/audio'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { aiSettingsFromUi, rulesFromUi } from '../../src/lib/engineView'
import settingsSrc from '../../src/stores/settings.ts?raw'
import { DRAFT, fakeLocal, tick } from './S5a-helper'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: { currentRoute: { value: { path: '/' } } } }))

const KEY = /const KEY = '([^']+)'/.exec(settingsSrc)![1]!, AI_KEY = /const AI_KEY = '([^']+)'/.exec(settingsSrc)![1]!
let ls: ReturnType<typeof fakeLocal>
beforeEach(() => {
  ls = fakeLocal(); vi.stubGlobal('localStorage', ls)
  vi.stubGlobal('document', { documentElement: { dataset: {} }, addEventListener: () => {} })
  setSaveStorage(); setActivePinia(createPinia())
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })
/** 用瀏覽器裡的這一份設定重新整理 */
const reload = (ui?: unknown, ai?: unknown) => {
  if (ui !== undefined) ls.map.set(KEY, typeof ui === 'string' ? ui : JSON.stringify(ui))
  if (ai !== undefined) ls.map.set(AI_KEY, typeof ai === 'string' ? ai : JSON.stringify(ai))
  setActivePinia(createPinia())
  return useSettings()
}

describe('S5a 設定：缺欄位、舊版、壞掉的設定檔（UI 第 15 節；PROMPTS 2.14 節；不變式 4449）', () => {
  it('只有幾欄的舊設定：缺的用預設；舊的難度名字換成新的；不認得的列舉值回到預設', () => {
    for (const [old, now] of [['輕鬆', '簡單'], ['殘酷', '傳奇']]) expect(reload({ difficulty: old }).s.difficulty).toBe(now)
    const st = reload({ uiLanguage: 'fr', language: 'fr', logOrder: '亂寫', logKeep: 'x', logTier: 99, logPage: -5, logMore: 1e9, 不認得的: 1 })
    const d = st.defaults
    expect(st.s).toMatchObject({ uiLanguage: 'zh-Hant', language: 'zh-Hant', logOrder: d.logOrder, neon: d.neon, fontSize: d.fontSize })
    for (const k of ['logPage', 'logMore'] as const) { expect(st.s[k]).toBeGreaterThanOrEqual(10); expect(st.s[k]).toBeLessThanOrEqual(200) }
    expect(st.isDefault('neon')).toBe(true)
    expect(reload({ uiLanguage: 'zh-Hans', language: 'zh-Hans' }).s).toMatchObject({ uiLanguage: 'zh-Hans', language: 'zh-Hans' })
  })

  it('整份壞掉（不是 JSON、null、陣列、字）：用預設，不丟例外；AI 那一份壞掉時用介面那一份的值', () => {
    for (const bad of ['{"a":', 'null', '[]', '"x"', '5']) {
      const st = reload(bad, bad)
      expect(st.s.neon).toBe(st.defaults.neon)
      expect(st.s.hookLimits).toEqual(st.defaults.hookLimits)
    }
    ls.map.clear()
    expect(reload({ useAi: true, narrate: false }, '{"ai":').s).toMatchObject({ useAi: true, narrate: false })
  })

  it('localStorage 被擋或滿了：照預設開、改了這一次有效，不丟例外', async () => {
    ls.broken = true
    const st = reload()
    st.s.neon = '關'; await nextTick()
    expect(document.documentElement.dataset.neon).toBe('關')
    ls.broken = false; ls.full = true
    st.s.fontSize = 'large'; await nextTick()
    expect(document.documentElement.dataset.fontSize).toBe('large')
    ls.full = false
    st.s.proseFont = '宋體'; await nextTick()
    expect(document.documentElement.dataset.proseFont).toBe('serif')
    expect(reload().s).toMatchObject({ neon: '關', fontSize: 'large', proseFont: '宋體' })
  })

  it('全部恢復預設：每一欄回到預設，改了不會動到預設的那一份', async () => {
    const st = reload({ neon: '關', hookLimits: { event: 9, hook: 9, other: 9 } })
    st.reset(); st.s.hookLimits.event = 7; await nextTick()
    expect(st.defaults.hookLimits.event).toBe(3)
    st.reset()
    expect(JSON.stringify(st.s)).toBe(JSON.stringify(st.defaults))
  })

  it.fails('S5a-22：AI 那一份只有其中一個上限（舊版、匯入的），其餘的上限要是預設，加減不會變成 NaN', () => {
    const st = reload(undefined, { lim_hook: 2 })
    expect(st.s.hookLimits).toEqual({ ...st.defaults.hookLimits, hook: 2 })
  })
  it.fails('S5a-22：介面那一份的巢狀欄位缺鍵：缺的鍵要補預設，畫面才有那一列', () => {
    const st = reload({ aiRecord: { sexRecord: false }, hooks: { agent_hook: false } })
    expect(Object.keys(st.s.aiRecord).sort()).toEqual(Object.keys(st.defaults.aiRecord).sort())
    expect(Object.keys(st.s.hooks).sort()).toEqual(Object.keys(st.defaults.hooks).sort())
  })
  it.fails('S5a-22：巢狀欄位是 null 或自訂難度缺一組：照樣開得起來、開得了新局', () => {
    const st = reload({ hookLimits: null, customDiff: null, difficulty: '自訂' })
    expect(() => aiSettingsFromUi(st.s)).not.toThrow()
    expect(st.s.customDiff).toEqual(st.defaults.customDiff)
    const st2 = reload({ customDiff: { dc: 2 }, difficulty: '自訂' })
    expect(rulesFromUi(st2.s)).toMatchObject({ enemyCoef: { boss: expect.objectContaining({}) } })
    expect(Object.keys((rulesFromUi(st2.s) as { enemyCoef: { boss: object } }).enemyCoef.boss).length).toBeGreaterThan(0)
  })
})

describe('S5a 聲音：玩家換的檔讀不出來、存不了（docs/art/AUDIO.md 第 4 節）', () => {
  const f = (name: string) => ({ name, type: 'audio/ogg', data: new Blob([name]) })
  async function open() {
    vi.stubGlobal('URL', Object.assign(Object.create(URL), { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
    const a = useAudio()
    await a.setOverride('sfx_hit', f('打.ogg')); await a.setOverride('ui_click', f('按.ogg')); await a.setOverride('ui_open', f('開.ogg'))
    return a
  }
  it('前提：三槽都換了、列得出來；還原一槽、全部還原', async () => {
    const a = await open()
    expect(a.overrideRows.map((r) => r.slot)).toEqual(['sfx_hit', 'ui_click', 'ui_open'])
    await a.setOverrideUrl('ui_click', ' https://example.test/a.ogg ')
    await a.removeOverride('sfx_hit')
    expect(a.overrideRows).toHaveLength(2)
    await a.removeAllOverrides()
    expect(a.overrideRows).toHaveLength(0)
  })
  it.fails('S5a-23：重新載入時有一槽的檔讀不出來：別的槽照樣要列出來、照樣用', async () => {
    const a = await open()
    const get = a.overrides.get
    a.overrides.get = async (s) => { if (s === 'ui_click') throw new Error('NotReadableError'); return get(s) }
    await a.setOverride('ui_open', f('新的.ogg')) // 換一槽會整份重讀
    expect(a.overrideRows.find((r) => r.slot === 'ui_open')!.name).toBe('新的.ogg')
  })
  it.fails('S5a-23：全部還原做到一半失敗：清單要和瀏覽器裡剩下的一致', async () => {
    const a = await open()
    const rm = a.overrides.remove
    a.overrides.remove = async (s) => { if (s === 'ui_click') throw new Error('x'); return rm(s) }
    await a.removeAllOverrides().catch(() => undefined)
    expect(a.overrideRows.map((r) => r.slot)).toEqual((await a.overrides.list()).map((r) => r.slot))
  })
  it('試聽：沒有這一槽、靜音中各說原因；音樂試聽按停止就結束；清單與紀錄清得掉', async () => {
    const a = useAudio()
    expect(await a.preview('沒有')).toMatch(/沒有這一槽/)
    a.setSettings({ volumes: { ...a.settings.volumes }, muted: true })
    expect(await a.preview('ui_click')).toMatch(/靜音/)
    a.setSettings({ volumes: { ...a.settings.volumes }, muted: false })
    const bgm = a.manifest().slots.find((s) => s.channel === 'bgm')!.id
    expect(await a.preview(bgm)).toBeNull()
    expect(a.previewing).toBe(bgm)
    a.stopPreview(); a.stopPreview()
    expect(a.previewing).toBeNull()
    for (const c of ['sfx', 'ui', 'master', 'bgm', 'amb'] as const) a.sample(c)
    a.setMuteInBackground(false)
    await a.check(); a.clearWarnings(); a.clearLog()
    expect(a.warnings).toEqual([])
    await a.ui('ui_click')
  })
})

describe('S5a 對話框與提示（UI 規則 2；0be、0bk、0jz）', () => {
  it('最多疊兩層，第三個取代最上面；Esc 一層一層關；換頁時指南留著；關掉不在的 id 沒事', () => {
    const ui = useUi()
    ui.open('bag'); ui.open('shop'); ui.open('talk')
    expect(ui.stack.map((d) => d.name)).toEqual(['bag', 'talk'])
    ui.close(999)
    expect(ui.stack).toHaveLength(2)
    ui.close(ui.stack[0]!.id)
    expect(ui.top!.name).toBe('talk')
    ui.close(); ui.close()
    expect(ui.top).toBeNull()
    ui.menuOpen = true
    ui.open('bag'); ui.open('guide'); ui.closeAll(true)
    expect(ui.stack.map((d) => d.name)).toEqual(['guide'])
    expect(ui.menuOpen).toBe(false)
    ui.closeAll()
    expect(ui.stack).toHaveLength(0)
    ui.openRoot('settings')
    expect(ui.stack).toHaveLength(1)
  })
  it('hold 住的不會被做完一步、等 AI 自動關；放開就會；指南不擋底下的', () => {
    const ui = useUi()
    ui.open('work'); ui.open('guide')
    const id = ui.stack[0]!.id
    ui.hold(id, true)
    expect(ui.closeOnWait(null)).toEqual([])
    expect(ui.closeOnLog([{ action: 'work.shift' }])).toEqual([])
    ui.hold(id, false)
    expect(ui.closeOnWait(null)).toEqual([id])
    expect(ui.stack.map((d) => d.name)).toEqual(['guide'])
  })
  it('提示 2.6 秒後自己消失；蓋全畫面的視窗掛上、拿掉各算一次', () => {
    vi.useFakeTimers()
    const ui = useUi()
    ui.toast('一', 'warn'); ui.toast('二')
    vi.advanceTimersByTime(2700)
    expect(ui.toasts).toEqual([])
    const off = ui.addLayer({ locked: false, close: () => {} })
    expect(ui.layers).toHaveLength(1)
    off(); off()
    expect(ui.layers).toHaveLength(0)
    ui.setMover(null)
    expect(ui.mover).toBeNull()
  })
})

describe('S5a 舊系統的 store（stores/game.ts）：錢與時間交給引擎（不變式第 6 條）', () => {
  it('錢不夠：說一聲、不改；改成一樣的不記帳；時間不往回走；讀回只有部分欄位的舊資料不丟例外', async () => {
    const e = useEngine(), g = useGame(), ui = useUi()
    e.newGame({ seed: 7, draft: DRAFT as never, packs: [] })
    const cash = g.money.cash, n = e.state.reports.length
    g.money.cash = cash
    expect(e.state.reports.length).toBe(n)
    g.money.cash = -1
    expect(g.money.cash).toBe(cash)
    expect(ui.toasts.some((t) => t.text.includes('錢不夠'))).toBe(true)
    g.money.cash = cash + 5; g.money.fav = 9
    expect([g.money.cash, g.money.fav]).toEqual([cash + 5, 9])
    const t = g.minutes
    g.advance(0); g.advance(-5)
    expect(g.minutes).toBe(t)
    g.advance(30)
    expect(g.minutes).toBe(t + 30)
    g.hydrate({}); g.hydrate({ money: { fav: 3 } } as never); g.hydrate({ party: [], learned: ['a'], basics: { stealth: 2 }, hostility: { 野良: 1 }, character: { name: '新' } } as never)
    expect(g.money.fav).toBe(3)
    expect(g.learned).toEqual(['a'])
    g.addLog({ prose: ['一句話'], quotes: ['「引言」'], net: ['網內'], changes: [{ text: '現金 +1' }] } as never)
    expect(e.log[0]!.prose.join()).toContain('一句話')
    await tick()
  })
  it('回退到快照：錢與時間回到那一刻、紀錄留著、多一則說明；同一種快照只留最新的；找不到的不動', () => {
    const e = useEngine(), g = useGame()
    e.newGame({ seed: 7, draft: DRAFT as never, packs: [] })
    g.takeSnapshot('戰鬥', '第一場')
    const s = g.takeSnapshot('戰鬥', '第二場')
    expect(g.snapshots).toHaveLength(1)
    const cash = g.money.cash, t = g.minutes, n = e.state.reports.length
    g.money.cash = cash + 100; g.advance(60)
    g.rollback('沒有')
    expect(g.money.cash).toBe(cash + 100)
    g.rollback(s.id)
    expect([g.money.cash, g.minutes]).toEqual([cash, t])
    expect(e.state.reports.length).toBeGreaterThan(n)
  })
})
