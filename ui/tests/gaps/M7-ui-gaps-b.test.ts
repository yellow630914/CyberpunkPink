// 驗收測試：dev/work/M7-ui-gaps.md 的「B12b」：B 組剩下的項目（設施的服務問引擎、讀檔每一樓的重試與回退、偽造授權、藥泵裝藥）。
// 引擎用真的；畫面的「按按鈕」就是呼叫 store 的動作；元件只編排，規則一律在引擎。介面不審核任何字。

import { describe, expect, it, vi } from 'vitest'
import { startGame, where, render, text, has } from '../helpers/gapsWorld'
import { forgeRows } from '../../src/lib/bodyView'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import saveSrc from '../../src/dialogs/SaveDialog.vue?raw'
import clinicSrc from '../../src/dialogs/ClinicDialog.vue?raw'
import pumpSrc from '../../src/components/body/PumpPanel.vue?raw'
import bodyTabSrc from '../../src/dialogs/character/BodyTab.vue?raw'
import PumpPanel from '../../src/components/body/PumpPanel.vue'
import SaveDialog from '../../src/dialogs/SaveDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
type Rec = Record<string, any>

async function stand(e: ReturnType<typeof startGame>['e'], facility: string): Promise<void> {
  const w = where(facility)
  expect((await e.world.arrive(w.block, w.marker)).status).toBe('applied')
}
/** 直接把義體與東西放進主角身上（不經手術；只為了擺出情境） */
function give(e: ReturnType<typeof startGame>['e'], pieces: Rec[], items: Array<[string, number]> = []): void {
  const pc = e.state.pc!
  const raw = (e.state.actors[pc]!.ext as Rec).cyber as { pieces?: Rec[] } | undefined
  const changes: Rec[] = [{ op: 'actor.ext', id: pc, key: 'cyber', value: { ...(raw ?? {}), pieces: [...(raw?.pieces ?? []), ...pieces] } }, ...items.map(([id, qty]) => ({ op: 'item', id, qty }))]
  expect(e.commit({ summary: '擺情境', changes: changes as never })).toBeNull()
}
const PUMP = { uid: 'tpump', bp: 'cyb_drug_pump_200', kind_of: 'blueprint', slot: 'torso', parts: { actuator: 'part_standard_actuator_200', software: 'part_balanced_alloc_200' }, state: 'new', sink: 0, at: 0 }
const SUB_EYE = { uid: 'tsub', bp: 'cyb_standard_eye_100', kind_of: 'blueprint', slot: 'eye', parts: { sensor: 'part_standard_sensor_array_100', chip: 'part_standard_chip_100', software: 'part_balanced_alloc_100' }, state: 'new', sink: 3, at: 0, lock: { kind: 'subscription', owed: 100, weekly: 50 } }

describe('主畫面「這裡」：設施的服務問引擎', () => {
  it('站在診所：引擎回 clinic（開不開得了是引擎的 clinicGate）；站在住處沒有診所', async () => {
    const { e } = startGame()
    await stand(e, 'clinic')
    const clinic = e.placeServices.list().find((s) => s.id === 'clinic')
    expect(clinic).toBeTruthy()
    expect(clinic!.block).toBe(e.body.clinicGate())
    await stand(e, 'landmark')
    expect(e.placeServices.list().some((s) => s.id === 'clinic')).toBe(false)
  })
  it('服飾店有染色（站在服飾店，引擎回 dye）；沒有站在店裡就沒有', async () => {
    const { e } = startGame()
    expect(e.placeServices.list().map((s) => s.id)).not.toContain('dye')
    await stand(e, 'apparel_shop')
    expect(e.placeServices.list().map((s) => s.id)).toContain('dye')
  })
  it('MainScreen 不再靠示意資料的 clinic／garage／dye 服務；改用 e.placeServices', () => {
    const c = code(mainSrc)
    expect(c).toMatch(/e\.placeServices\.list\(\)/)
    expect(c).not.toMatch(/ENGINE_SERVICES|f\?\.services|g\.facility/) // 0cy：舊示意設施資料的服務清單整個刪了
    expect(c).not.toMatch(/s\.action === 'clinic'/)
  })
})

describe('讀檔與存檔：紀錄的回退（每一樓的重試與回退）', () => {
  it('新局沒有可回退的樓；做一件事之後多一樓，名字是那一步；回退之後狀態回去', async () => {
    const { e } = startGame()
    expect(e.undoLabels()).toEqual([])
    expect(e.undoWhy).toBeTruthy()
    const before = e.log.length
    await e.act({ kind: 'free', text: '第一件事' })
    await e.act({ kind: 'free', text: '第二件事' })
    expect(e.undoLabels().length).toBe(2)
    expect(e.log.length).toBeGreaterThan(before)
    expect(e.undoTo(2)).toBe(true)
    expect(e.undoLabels()).toEqual([])
    expect(e.log.length).toBe(before)
  })
  it('一次回退的步數超過有的：什麼都不動', async () => {
    const { e } = startGame()
    await e.act({ kind: 'free', text: '一件事' })
    expect(e.undoTo(9)).toBe(false)
    expect(e.undoLabels().length).toBe(1)
  })
  it('讀檔之後留不住：回退列是空的，畫面寫引擎的原因', async () => {
    const { e, pinia } = startGame()
    await e.act({ kind: 'free', text: '一件事' })
    const raw = e.save()
    expect(e.load(raw)).toBeNull()
    const html = await render(pinia, SaveDialog, { tab: 'log' })
    expect(has(html, 'data-undo-empty')).toBe(true)
    expect(text(html)).toContain(e.undoWhy!)
  })
  it('有步數：每一列一顆回退，最新一列多一顆重試；重試的原因是引擎的 stepActions', async () => {
    const { e, pinia } = startGame()
    await e.act({ kind: 'free', text: '一件事' })
    await e.act({ kind: 'free', text: '另一件事' })
    const html = await render(pinia, SaveDialog, { tab: 'log' })
    expect((html.match(/data-undo-row/g) ?? []).length).toBe(2)
    expect((html.match(/data-act="retry"/g) ?? []).length).toBe(1)
    expect((html.match(/data-act="undo"/g) ?? []).length).toBe(2)
  })
  it('原始碼：回退與重試都走 store（undoTo、retryStep、stepActions），沒有自己的規則', () => {
    const c = code(saveSrc)
    expect(c).toMatch(/eng\.undoLabels\(\)/)
    expect(c).toMatch(/eng\.undoTo\(/)
    expect(c).toMatch(/eng\.retryStep\(/)
    expect(c).toMatch(/eng\.stepActions\(/)
    expect(c).not.toMatch(/這個參考實作沒有存每一樓/)
  })
})

describe('偽造授權（診所的授權鎖）', () => {
  it('forgeQuote：中間人是一筆價錢、夥伴是對 DC 的檢定；沒有鎖的一件是 null', async () => {
    const { e } = startGame()
    give(e, [SUB_EYE])
    const broker = e.body.forgeQuote({ uid: 'tsub', via: 'broker' })!
    expect(broker.via).toBe('broker')
    expect(broker.dc).toBeNull()
    expect(broker.fee).toBeGreaterThan(0)
    const mate = e.partyRows().find((m) => m.me) ?? e.partyRows()[0]!
    const own = e.body.forgeQuote({ uid: 'tsub', via: 'partner', by: mate.id })!
    expect(own.dc).toBeGreaterThan(0)
    expect(own.chance).not.toBeNull()
    expect(e.body.forgeQuote({ uid: 'nope', via: 'broker' })).toBeNull()
  })
  it('請中間人辦：引擎收下、付了價錢，鎖拿掉（locks 不再列這一件）；要擲的夥伴辦法由引擎擲', async () => {
    const { e } = startGame()
    give(e, [SUB_EYE])
    expect(e.body.locks().map((l) => l.uid)).toContain('tsub')
    const fee = e.body.forgeQuote({ uid: 'tsub', via: 'broker' })!.fee
    const total = e.money.cash + e.money.cred
    expect(e.body.forgeBlock({ uid: 'tsub', via: 'broker' })).toBeNull()
    expect(e.body.forge({ uid: 'tsub', via: 'broker' })).toBeNull()
    expect(e.body.locks().map((l) => l.uid)).not.toContain('tsub')
    expect(e.money.cash + e.money.cred).toBe(total - fee) // 付了款（先帳戶、不夠再現金）
    expect(fee).toBeGreaterThan(0)
  })
  it('請夥伴辦選了不在隊上的人：原因是引擎的句子', async () => {
    const { e } = startGame()
    give(e, [SUB_EYE])
    expect(e.body.forgeBlock({ uid: 'tsub', via: 'partner', by: 'nobody' })).toMatch(/夥伴/)
  })
  it('forgeRows：兩種請法各自的列（沒有自己的算式）', () => {
    const name = (id: string) => `勢力${id}`
    const p = forgeRows({ via: 'partner', dc: 14, bonus: 3, chance: 0.4, fee: 0, pay: null, minutes: 60, faction: 'f1' }, name)
    expect(p.map((r) => r.label)).toEqual(['偽造', '花的時間', '失敗的代價'])
    expect(p[0]!.value).toContain('DC 14')
    expect(p[2]!.value).toContain('勢力f1')
    const b = forgeRows({ via: 'broker', dc: null, bonus: null, chance: null, fee: 300, pay: 'cred', minutes: 60 }, name)
    expect(b.map((r) => r.label)).toEqual(['中間人的價錢', '花的時間'])
  })
  it('ClinicDialog 的鎖那一塊有偽造：選請誰、報價卡、按鈕都走 store 的 forge*', () => {
    const c = code(clinicSrc)
    expect(c).toMatch(/eng\.body\.forgeQuote\(/)
    expect(c).toMatch(/eng\.body\.forgeBlock\(/)
    expect(c).toMatch(/eng\.body\.forge\(/)
    expect(c).toMatch(/data-forge/)
  })
})

describe('藥泵裝藥（戰鬥外）', () => {
  it('身上沒有藥泵：pumps 是空的、面板不畫', async () => {
    const { e, pinia } = startGame()
    expect(e.body.pumps()).toEqual([])
    expect(has(await render(pinia, PumpPanel), 'data-pump-panel')).toBe(false)
  })
  it('有藥泵與藥：pumps 給容量、pumpItems 列背包裡放得下的藥；裝進去、換量、取出都走引擎', async () => {
    const { e } = startGame()
    const had = e.body.pumpItems().find((i) => i.item === 'drug_black_coffee')?.qty ?? 0
    give(e, [PUMP], [['drug_black_coffee', 5]])
    const pump = e.body.pumps()[0]!
    expect(pump.loaded).toBeNull()
    expect(pump.capacity).toBeGreaterThan(0)
    const item = e.body.pumpItems().find((i) => i.item === 'drug_black_coffee')!
    expect(item.block).toBeNull()
    expect(item.qty).toBe(had + 5)
    expect(e.body.pumpBlock({ uid: 'tpump', item: 'drug_black_coffee' })).toBeNull()
    expect(e.body.pumpLoad({ uid: 'tpump', item: 'drug_black_coffee' })).toBeNull()
    const loaded = e.body.pumps()[0]!.loaded!
    expect(loaded.item).toBe('drug_black_coffee')
    expect(loaded.qty).toBe(pump.capacity)
    expect(e.body.pumpItems().find((i) => i.item === 'drug_black_coffee')!.qty).toBe(had + 5 - pump.capacity)
    expect(e.body.pumpLoad({ uid: 'tpump', item: null })).toBeNull()
    expect(e.body.pumps()[0]!.loaded).toBeNull()
    expect(e.body.pumpItems().find((i) => i.item === 'drug_black_coffee')!.qty).toBe(had + 5)
  })
  it('裝不下／不是藥：原因是引擎的句子', async () => {
    const { e } = startGame()
    give(e, [PUMP], [['drug_black_coffee', 1]])
    expect(e.body.pumpBlock({ uid: 'tpump', item: 'drug_black_coffee', qty: 9 })).toMatch(/最多放|不夠/)
    expect(e.body.pumpBlock({ uid: 'tpump', item: null })).toMatch(/空的/)
    expect(e.body.pumpBlock({ uid: 'nope', item: 'drug_black_coffee' })).toMatch(/沒有這一件義體/)
  })
  it('PumpPanel 掛載有藥泵就畫（容量、預裝的藥），BodyTab 放了它；原始碼沒有自己的容量與數量規則', async () => {
    const { e, pinia } = startGame()
    give(e, [PUMP], [['drug_black_coffee', 2]])
    const html = await render(pinia, PumpPanel)
    expect(has(html, 'data-pump-panel')).toBe(true)
    expect(text(html)).toContain('藥泵-200')
    expect(code(bodyTabSrc)).toMatch(/<PumpPanel/)
    const c = code(pumpSrc)
    expect(c).toMatch(/eng\.body\.pumpLoad\(/)
    expect(c).toMatch(/eng\.body\.pumpBlock\(/)
    expect(c).not.toMatch(/capacity\s*[-+*/]/)
  })
})
