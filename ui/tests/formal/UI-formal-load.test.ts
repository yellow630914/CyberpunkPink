// 驗收測試：dev/work/UI-formal-load.md（cpp-ui）。介面改載正式基本世界（engine/packs/base/pack.json）：
// 世界可以選（預設正式世界）、載入報告 0 錯、示意世界仍可用且互不干擾、存檔記著世界；用正式世界開一局：建角、穿建議組合、進商店、走一件事件。
// 測試的建置參數預設把世界設成示意（vite.config 的 VITE_WORLD_DEFAULT=demo；舊的畫面測試都在示意世界上寫的），預設值本身用 worldDefaultOf 驗。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { writeFileSync } from 'node:fs'
import { FORMAL_BASE, FORMAL_CONTENT } from '../../src/data/formal'
import { demoPack } from '../../src/data/demo'
import { worldDefault, worldDefaultOf } from '../../src/lib/worldDefault'
import { unpackBundle } from '../../src/lib/engineSave'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { useSaves } from '../../src/stores/saves'
import type { CreationDraft } from '@engine/src/features/creation'

vi.mock('../../src/data/formal', async (orig) => (await import('../helpers/formalPatched')).patchedFormal(await orig<typeof import('../../src/data/formal')>()))
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const LOG = '/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/formal-run.json'
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
} as unknown as CreationDraft
type Rec = Record<string, any>
const formalDraft = (e: ReturnType<typeof useEngine>): CreationDraft => {
  const sg = e.creation.suggested(DRAFT)
  return { ...DRAFT, ...(sg.bridge !== undefined ? { bridge: sg.bridge } : {}), cyber: sg.cyber, gear: sg.gear } as CreationDraft
}

describe('開新局預設的世界', () => {
  it('沒設建置參數就是正式世界；介面示意版（VITE_DEMO_DEFAULT）與 VITE_WORLD_DEFAULT=demo 是示意世界', () => {
    expect(worldDefaultOf(undefined, undefined)).toBe('formal')
    expect(worldDefaultOf(undefined, 'off')).toBe('formal')
    expect(worldDefaultOf(undefined, 'on')).toBe('demo')
    expect(worldDefaultOf('demo', undefined)).toBe('demo')
    expect(worldDefaultOf('formal', 'on')).toBe('formal')
  })
  it('測試的建置設定是示意世界（舊的畫面測試寫在示意世界上）', () => {
    expect(worldDefault()).toBe('demo')
    vi.stubEnv('VITE_WORLD_DEFAULT', 'formal')
    expect(worldDefault()).toBe('formal')
    vi.unstubAllEnvs()
  })
})

describe('正式世界的載入', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('選正式世界：引擎換成規則包加正式基本世界，載入報告 0 錯、沒有被剔除的、沒有示意包', () => {
    const e = useEngine()
    expect(e.worldKind).toBe('demo')
    e.pickWorld('formal')
    expect(e.worldKind).toBe('formal')
    expect(e.report.packs.map(p => [p.id, p.status])).toEqual([['rules', 'ok'], ['base', 'ok']])
    for (const p of e.report.packs) { expect(p.excluded).toEqual([]); expect(p.problems).toEqual([]) }
    const total = Object.values(FORMAL_BASE.content as Rec).reduce((n, l) => n + l.length, 0)
    expect(e.report.packs[1]!.applied).toBe(total)
    expect(e.report.packs.some(p => p.id === 'demo_world')).toBe(false)
    // 試載入（開新局「世界」頁的報告）兩個世界都 0 錯
    expect(e.previewPacks([], 'formal').error).toBeUndefined()
    expect(e.previewPacks([], 'demo').error).toBeUndefined()
  })
  it('選了又換回來：沒有開局就離開，原本那一局（這裡是示意世界）換回來', () => {
    const e = useEngine()
    e.pickWorld('formal')
    e.releaseWorld()
    expect(e.worldKind).toBe('demo')
    expect(e.report.packs.some(p => p.id === 'demo_world')).toBe(true)
    e.pickWorld('formal'); e.pickWorld('demo')
    expect(e.worldKind).toBe('demo')
  })
  it('示意世界不變：還是核心包加示意包，載入 0 錯；示意模式的捷徑只在這個世界上', () => {
    const e = useEngine()
    e.pickWorld('formal')
    const blocks = e.newGame({ seed: 3, run: 'd', draft: DRAFT, world: 'demo', start: 'normal', demo: { on: true } })
    expect(blocks).toEqual([])
    expect(e.worldKind).toBe('demo')
    expect(e.demoMode).toBe(true)
    expect(e.report.packs.some(p => p.id === 'demo_world')).toBe(true)
  })
  it('示範包與正式包同 id 的筆是兩個世界各自的版本：兩個世界從不疊在一起（引擎會擋同 id）；各自載入都 0 錯', () => {
    const d = demoPack().content as Rec
    const f = FORMAL_BASE.content as Rec
    const same = Object.entries(d).flatMap(([k, l]) => (l as Rec[]).filter(x => (f[k] ?? []).some((y: Rec) => y.id === x.id)).map(x => `${k}/${x.id}`))
    expect(same.length).toBeGreaterThan(0) // 已知：和正式世界同 id 的示意筆（街區、NPC、名字池……）；見工單「問題」
    expect(FORMAL_CONTENT.some(p => p.id === 'demo_world')).toBe(false)
  })
})

describe('用正式世界開一局：建角、建議組合、商店、事件', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('建角成功；出身的白給與建議組合都來自正式 origin；站在起始住處的街區；沒有示意名冊', async () => {
    const e = useEngine()
    e.pickWorld('formal')
    const draft = formalDraft(e)
    expect(e.creation.suggested(DRAFT).has).toBe(true)
    expect(e.newGame({ seed: 7, run: 'r', draft, world: 'formal', demo: { on: false } })).toEqual([])
    expect(e.worldKind).toBe('formal')
    expect(e.demoMode).toBe(false)
    const st = e.state as Rec
    expect(st.location).toMatchObject({ district: 'hive', block: 'b_hive_tower4' })
    const have = (id: string): number => (st.inventory as Rec[]).filter(x => x.id === id).reduce((n, x) => n + x.qty, 0)
    const origin = (FORMAL_BASE.content as Rec).origin.find((o: Rec) => o.id === 'hive')
    for (const k of origin.kit_free) expect(have(k.id)).toBeGreaterThanOrEqual(k.qty ?? 1)
    for (const g of origin.suggested.gear) if (!/^cyb_/.test(g.id)) expect(have(g.id)).toBeGreaterThanOrEqual(g.qty ?? 1)
    // 示意名冊沒有進來：只有出身的名冊
    expect(Object.keys(st.actors)).not.toContain('npc_nana')
    expect(e.report.packs.map(p => p.status)).toEqual(['ok', 'ok'])
    const log: Rec = { kit: have('wear_peachshop_uniform_top'), loc: st.location }

    // 穿上：出身白給的衣物（kit_free 的服裝物品；M7-small-16 起引擎的 equip 收寫了 covers 的服裝，格子裡記物品 id），
    // 再穿建議組合裡組好的護甲、武器（背包裡帶 uid）；能不能穿、原因都是引擎的
    const clothes = origin.kit_free.filter((k: Rec) => /^wear_/.test(k.id)).map((k: Rec) => k.id as string)
    log.clothingBlock = clothes.map((id: string) => [id, e.gear.equipBlock(id)])
    for (const id of clothes) {
      expect(e.gear.equipBlock(id), id).toBeNull()
      expect(e.gear.equip(id), id).toBeNull()
    }
    const uidOf = (id: string): string => (st.inventory as Rec[]).find(x => x.id === id)!.data.uid as string
    const wear = [uidOf('arm_body_armor_1'), uidOf('wpn_generic_pistol_frame_v1')]
    for (const what of wear) {
      expect(e.gear.equipBlock(what), what).toBeNull()
      expect(e.gear.equip(what), what).toBeNull()
    }
    const worn = e.gear.of()
    log.worn = worn
    expect(worn.worn).toMatchObject({ upper: 'wear_peachshop_uniform_top', lower: 'wear_alley_cargo_pants', shoes: 'wear_steel_toe_work_boots' })
    expect(Object.keys(worn.worn).length).toBeGreaterThan(0)

    // 到商店：走到天井市場，市場攤販（收現金）的貨架有東西，買一件
    expect((await e.world.arrive('b_hive_atrium')).status).toBe('applied')
    const SHOP = 's_hive_atrium_f3'
    expect(e.trade.has(SHOP)).toBe(true)
    const shop = e.trade.view(SHOP)!
    expect(shop.shelf.length).toBeGreaterThan(0)
    const row = shop.shelf.find(r => r.pay.cash === null && r.left > 0)!
    expect(row).toBeTruthy()
    const cart = { buy: [{ item: row.item, qty: 1 }], pay: 'cash' as const }
    const plan = e.trade.plan(SHOP, cart)
    log.plan = plan
    const cash0 = e.money.cash
    const paid = await e.trade.checkout(SHOP, cart)
    log.checkout = { status: paid.status, row: row.item, price: row.price, cash: [cash0, e.money.cash] }
    expect(paid.status).toBe('applied')
    expect(e.money.cash).toBeLessThan(cash0)
    expect(((e.state as Rec).inventory as Rec[]).some(x => x.id === row.item)).toBe(true)

    // 走一件事件：在蜂巢的街區之間走來走去（每到一塊街區引擎發 enter_block 觸發點，事件由引擎的導演照條件與權重抽），直到有一件事件開了視窗
    const walk = ['b_hive_tower4', 'b_hive_east', 'b_hive_west', 'b_hive_rooftop', 'b_hive_atrium']
    let steps = 0
    while (e.event.view() === null && steps < 120) {
      // 冷卻是遊戲內的時間：每走五塊街區讓時間過三小時（引擎的 time 變更）
      if (steps % 5 === 4) e.commit({ summary: '時間過去', action: 'test.wait', changes: [{ op: 'time', minutes: 180 }] } as never)
      await e.world.arrive(walk[steps % walk.length]!)
      steps++
    }
    log.steps = steps
    expect(e.event.view()).not.toBeNull()
    const view = e.event.view()
    expect(view).not.toBeNull()
    log.event = { id: (view as Rec).event ?? (view as Rec).id, text: String(view!.text).slice(0, 60), options: view!.options.map(o => o.text) }
    const done = await e.event.choose(view!.options[0]!.id)
    log.choose = done.status
    expect(done.status).toBe('applied')
    log.after = { open: e.event.view() === null, reports: (e.state as Rec).reports.length }
    writeFileSync(LOG, JSON.stringify(log, null, 1))
  })

  it('存檔記著世界：正式世界的局存了讀回來還是正式世界；讀示意世界的存檔會換回示意世界；讀失敗原本那一局不動', () => {
    const e = useEngine()
    const g = useGame()
    const saves = useSaves()
    e.pickWorld('formal')
    e.newGame({ seed: 9, run: 'r', draft: formalDraft(e), world: 'formal', demo: { on: false } })
    const formalSave = saves.pack('手動')
    expect(unpackBundle(formalSave.raw)).toMatchObject({ ok: true, bundle: { meta: { world: 'formal' } } })
    e.newGame({ seed: 10, run: 'd', draft: DRAFT, world: 'demo', demo: { on: false } })
    expect(e.worldKind).toBe('demo')
    const demoSave = saves.pack('手動')
    expect(unpackBundle(demoSave.raw)).toMatchObject({ ok: true, bundle: { meta: { world: 'demo' } } })
    expect(saves.loadRaw(formalSave.raw)).toBeNull()
    expect(e.worldKind).toBe('formal')
    expect((e.state as Rec).location).toMatchObject({ block: 'b_hive_tower4' })
    expect(saves.loadRaw(demoSave.raw)).toBeNull()
    expect(e.worldKind).toBe('demo')
    // 舊存檔沒有 world 欄：當示意世界
    const old = JSON.parse(demoSave.raw); delete old.meta.world
    expect(saves.loadRaw(formalSave.raw)).toBeNull()
    expect(saves.loadRaw(JSON.stringify(old))).toBeNull()
    expect(e.worldKind).toBe('demo')
    // 壞的存檔：回傳原因，目前的世界與局不動
    const before = e.worldKind
    const bad = JSON.parse(formalSave.raw); bad.engine = '{}'
    expect(saves.loadRaw(JSON.stringify(bad))).not.toBeNull()
    expect(e.worldKind).toBe(before)
    expect(g.character.name).toBeTruthy()
  })
})
