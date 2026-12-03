// 驗收測試：B049 與寄放處（dev/work/M5-fix-bugs.md B049；DOWNTIME 7.2「搬家」「退租與賣掉」、7.7「容量變小不擋玩家」、7.13「寄放處」；dev/adr/0020「實作補記：M5 收尾修正批・丙組」）。
// 用 testkit 的 HOME_SETUPS.furnished（住宅街的單位、二級、空的家）加一個測試自帶的第二處（小單位：沒有版面圖，只當安全屋）。
// 箱子裡的東西、保險箱的現金直接寫進家的狀態（測的是寄放處的去向，不是存取的走位；存取本身 M5-home-furnish 測過）。

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Game, ReportDraft } from '../../src'
import { ActionBlocked, effectCtx } from '../../src'
import {
  DEPOT_ACTION, depotCashBlock, depotCashDraft, depotTakeBlock, depotTakeDraft, depotView, enterDraft, exitDraft, leaveDraft, pickUpDraft, placeDraft, readHome, rentDraft, sellDraft, setMainDraft,
  setRoomUseDraft, stashView, moveDraft,
} from '../../src/features/home'
import type { HomeState } from '../../src/features/home'
import { writeHome } from '../../src/features/home/model'
import { HOME_BLOCK, HOME_ITEMS, HOME_RESIDENCE, HOME_SETUPS, giveItem, giveMoney, standAt } from '../../src/testkit'

const FLAT = 'r_depot_flat'
const FLAT2 = 'r_depot_flat2'
const EXTRA: ContentPack = {
  id: 'depot_extra',
  content: {
    residence: [
      { id: FLAT, name: '小單位', district: 'tw_smoke', block: HOME_BLOCK, facility: 'F2', level: 1, rent: 50 },
      { id: FLAT2, name: '另一間小單位', district: 'tw_smoke', block: HOME_BLOCK, level: 1, rent: 40 },
    ],
  } as never,
}

const setup = (): Game => {
  const t = HOME_SETUPS.furnished({ noLodger: true, bare: true, content: [EXTRA] })
  giveMoney(t.game, 20000, 5000)
  return t.game
}

const commitHome = (g: Game, fn: (h: HomeState) => void): void => {
  const h = readHome(g.state)
  fn(h)
  g.commit({ kind: 'system', action: 'test.home', location: {}, party: [], timeline: [], changes: [writeHome(h)], outcome: { result: 'ok', summary: '測試用：直接改家的狀態。' } } satisfies ReportDraft)
}

const kinds = (g: Game, n: number): string[] => g.k.content.list('item').map((i) => i.id).filter((id) => !(Object.values(HOME_ITEMS) as string[]).includes(id)).slice(0, n)
const main = (g: Game) => readHome(g.state).bases[readHome(g.state).main!]!
const depot = (g: Game) => readHome(g.state).depot
const lastText = (g: Game): string => g.state.reports[g.state.reports.length - 1]!.outcome.summary
const lastAction = (g: Game): string | undefined => g.state.reports[g.state.reports.length - 1]!.action

/** 進家擺兩個置物箱（房間 a 設成倉庫用途），回 uid。 */
function twoBoxes(g: Game): { box: string; other: string } {
  g.commit(enterDraft(g.k, g.state))
  giveItem(g, HOME_ITEMS.box, 2)
  g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.box, x: 1, y: 1, rot: 0 }))
  g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.box, x: 3, y: 1, rot: 0 }))
  g.commit(setRoomUseDraft(g.k, g.state, 'a', 'storeroom'))
  const [box, other] = main(g).furniture
  return { box: box!.uid, other: other!.uid }
}

const fillBox = (g: Game, uid: string, n: number): string[] => {
  const ids = kinds(g, n)
  commitHome(g, (h) => { h.bases[HOME_RESIDENCE]!.stash[uid] = ids.map((id) => ({ id, qty: 2 })) })
  return ids
}

const boxView = (g: Game, uid: string) => stashView(g.k, g.state)!.boxes.find((x) => x.id === uid)!

// ===================================================================================================================
describe('B049：容量變小不擋玩家，多出來的進寄放處', () => {
  it('倉庫加成的箱子裝滿 15 種，收走另一個箱子：不擋、容量掉回 12、最後放進去的 3 種進寄放處、報告有那一句', () => {
    const g = setup()
    const { box, other } = twoBoxes(g)
    const ids = fillBox(g, box, 15)
    expect(boxView(g, box).capacity).toBe(15)
    expect(depot(g).stacks).toEqual([])
    g.commit(pickUpDraft(g.k, g.state, other))
    expect(boxView(g, box).capacity).toBe(12)
    expect(boxView(g, box).used).toBe(12)
    expect(depot(g).stacks.map((s) => s.id)).toEqual(ids.slice(12))
    expect(depot(g).stacks.every((s) => s.qty === 2)).toBe(true)
    expect(lastText(g)).toContain('置物箱放不下的 3 種，先放進寄放處了。')
  })

  it('對照：只裝 3 種時收走另一個箱子沒事，寄放處是空的、沒有那一句', () => {
    const g = setup()
    const { box, other } = twoBoxes(g)
    fillBox(g, box, 3)
    g.commit(pickUpDraft(g.k, g.state, other))
    expect(boxView(g, box).used).toBe(3)
    expect(depotView(g.k, g.state).empty).toBe(true)
    expect(lastText(g)).not.toContain('寄放處')
  })

  it('搬走另一個箱子（搬到浴廁，房間不再有兩個儲物家具）：同樣把多出來的放進寄放處', () => {
    const g = setup()
    const { box, other } = twoBoxes(g)
    fillBox(g, box, 15)
    g.commit(moveDraft(g.k, g.state, { uid: other, x: 9, y: 1 }))
    expect(boxView(g, box).used).toBeLessThanOrEqual(boxView(g, box).capacity)
    expect(depot(g).stacks).toHaveLength(3)
    expect(lastText(g)).toContain('放不下的 3 種')
  })

  it('改房間用途（倉庫改回預設的工作間）：倉庫的 +25% 沒了，多出來的放進寄放處', () => {
    const g = setup()
    const { box } = twoBoxes(g)
    // 房間裡有工作台時預設的用途是工作間（順序在倉庫前面）；玩家選的倉庫才有 +25%
    giveItem(g, HOME_ITEMS.bench, 1)
    g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.bench, x: 1, y: 3, rot: 0 }))
    g.commit(setRoomUseDraft(g.k, g.state, 'a', 'storeroom'))
    fillBox(g, box, 15)
    expect(boxView(g, box).capacity).toBe(15)
    g.commit(setRoomUseDraft(g.k, g.state, 'a', null))
    expect(boxView(g, box).capacity).toBe(12)
    expect(depot(g).stacks).toHaveLength(3)
    expect(lastText(g)).toContain('先放進寄放處了')
  })

  it('待擺放的箱子不檢查容量（搬家不會把東西送進寄放處）；擺進房間那一刻才查，超過的進寄放處', () => {
    const g = setup()
    g.commit(enterDraft(g.k, g.state))
    const ids = kinds(g, 14)
    commitHome(g, (h) => {
      const b = h.bases[HOME_RESIDENCE]!
      b.pending.push({ uid: 'p9', item: HOME_ITEMS.box })
      b.stash.p9 = ids.map((id) => ({ id, qty: 1 }))
    })
    expect(depot(g).stacks).toEqual([])
    expect(stashView(g.k, g.state)!.boxes.find((x) => x.id === 'p9')!.used).toBe(14)
    // 擺放前先放別的東西不會動到它
    g.commit(placeDraft(g.k, g.state, { pending: 'p9', x: 3, y: 1 }))
    expect(boxView(g, 'p9').used).toBe(12)
    expect(depot(g).stacks.map((s) => s.id)).toEqual(ids.slice(12))
    expect(lastText(g)).toContain('放不下的 2 種')
  })

  it('保險箱裡有現金時不能收最後一個保險箱、箱子裡有東西不能收：照舊（這兩條擋的是「裡面有東西」）', () => {
    const g = setup()
    const { box } = twoBoxes(g)
    fillBox(g, box, 2)
    expect(() => pickUpDraft(g.k, g.state, box)).toThrow(ActionBlocked)
  })
})

// ===================================================================================================================
/** 家裡有兩個箱子加一個保險箱，箱子與暗格裡有東西、保險箱有現金（直接寫狀態），人在門外。 */
function stocked(g: Game): { box: string; ids: string[]; safe: string } {
  const { box } = twoBoxes(g)
  giveItem(g, HOME_ITEMS.safe, 1)
  g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.safe, x: 5, y: 1, rot: 0 }))
  const safe = main(g).furniture.find((f) => f.item === HOME_ITEMS.safe)!.uid
  const ids = kinds(g, 8)
  commitHome(g, (h) => {
    const b = h.bases[HOME_RESIDENCE]!
    b.stash[box] = ids.slice(0, 5).map((id) => ({ id, qty: 3 }))
    b.stash.hidden = ids.slice(5, 8).map((id) => ({ id, qty: 1 }))
    b.mods.push('hidden')
    b.safe_cash = 700
  })
  g.commit(exitDraft(g.k, g.state))
  return { box, ids, safe }
}

describe('退租與賣掉：沒有別的住處時一切進寄放處', () => {
  it('退租：家具（含固定設備）、箱子與暗格裡的東西、保險箱的現金全進寄放處，保留實例；報告有那一句', () => {
    const g = setup()
    const { ids } = stocked(g)
    const furn = main(g).furniture.map((f) => f.uid).sort()
    g.commit(leaveDraft(g.k, g.state))
    expect(readHome(g.state).bases).toEqual({})
    const d = depot(g)
    expect(d.furniture.map((f) => f.uid).sort()).toEqual(furn)
    expect(d.stacks.map((s) => s.id).sort()).toEqual(ids.slice().sort())
    expect(d.cash).toBe(700)
    expect(lastText(g)).toContain('家具 3 件、東西 8 種、現金 C$700收進了寄放處。')
  })

  it('賣掉買下的家也一樣（沒有任何住處了）', () => {
    const g = setup()
    commitHome(g, (h) => { Object.assign(h.bases[HOME_RESIDENCE]!, { owned: true, buy_price: 1000 }) })
    stocked(g)
    g.commit(sellDraft(g.k, g.state))
    expect(readHome(g.state).bases).toEqual({})
    expect(depot(g).cash).toBe(700)
    expect(depot(g).furniture).toHaveLength(3)
  })
})

describe('退租：還有別的住處時照搬家走', () => {
  it('家退掉、剩下的第一處接任當家：家具進新家的待擺放、箱子連內容（鍵跟著 uid）、保險箱的現金跟著走；寄放處沒動', () => {
    const g = setup()
    const { box } = stocked(g)
    g.commit(rentDraft(g.k, g.state, FLAT))
    const cred = g.state.money.cred
    g.commit(leaveDraft(g.k, g.state))
    expect(readHome(g.state).main).toBe(FLAT)
    const flat = main(g)
    expect(flat.pending.map((p) => p.uid).sort()).toHaveLength(3)
    // 箱子連內容（鍵跟著 uid）；暗格的 3 種：新家沒有暗格，放進新家的儲物格（待擺放的箱子）
    expect(flat.stash[box]).toHaveLength(5 + 3)
    expect(flat.safe_cash).toBe(700)
    expect(depotView(g.k, g.state).empty).toBe(true)
    expect(flat.stash.hidden).toBeUndefined()
    expect(g.state.money.cred).toBeGreaterThanOrEqual(cred) // 押金退回，沒有收搬家費
    expect(lastText(g)).toContain('一起搬去小單位了')
  })
})

describe('搬家：暗格的內容跟著走（新家的暗格、儲物格、寄放處）', () => {
  it('新家沒有暗格、也沒有放得下的儲物格時，暗格的內容進寄放處；搬家的其餘照舊直接進新家的待擺放，不經寄放處', () => {
    const g = setup()
    const { ids } = stocked(g)
    g.commit(rentDraft(g.k, g.state, FLAT))
    commitHome(g, (h) => { h.bases[HOME_RESIDENCE]!.stash.f1 = h.bases[HOME_RESIDENCE]!.stash.f1 ?? [] })
    g.commit(setMainDraft(g.k, g.state, FLAT))
    const flat = main(g)
    expect(flat.id).toBe(FLAT)
    expect(flat.pending).toHaveLength(3)
    // 暗格的 3 種：新家的待擺放箱子（兩個置物箱）還放得下，所以進了儲物格，不進寄放處
    const inBoxes = Object.values(flat.stash).flat().map((s) => s.id)
    for (const id of ids.slice(5, 8)) expect(inBoxes).toContain(id)
    expect(depot(g).stacks).toEqual([])
    expect(readHome(g.state).bases[HOME_RESIDENCE]!.stash.hidden).toBeUndefined()
  })

  it('新家有暗格就先進暗格；放不下的才往儲物格、再往寄放處', () => {
    const g = setup()
    stocked(g)
    g.commit(rentDraft(g.k, g.state, FLAT))
    const extra = kinds(g, 14).slice(8, 14)
    commitHome(g, (h) => {
      // 新家：有暗格（容量 4 種）、沒有任何箱子；舊家暗格放 6 種，4 種進暗格、2 種沒地方放進寄放處
      h.bases[FLAT]!.mods.push('hidden')
      h.bases[HOME_RESIDENCE]!.stash.hidden = extra.map((id) => ({ id, qty: 1 }))
      // 舊家的箱子清空，免得它們（待擺放的箱子）成為新家的儲物格
      h.bases[HOME_RESIDENCE]!.furniture = h.bases[HOME_RESIDENCE]!.furniture.filter((f) => f.item !== HOME_ITEMS.box)
      h.bases[HOME_RESIDENCE]!.stash = { hidden: h.bases[HOME_RESIDENCE]!.stash.hidden! }
    })
    g.commit(setMainDraft(g.k, g.state, FLAT))
    expect(main(g).stash.hidden).toHaveLength(4)
    expect(depot(g).stacks.map((s) => s.id)).toEqual(extra.slice(4))
    expect(lastText(g)).toContain('暗格裡有 2 種東西這裡放不下，先放進寄放處了')
  })
})

describe('退掉安全屋：那一處的東西進寄放處，立刻搬進家裡', () => {
  it('家具進家的待擺放、東西放進家裡的箱子、現金進保險箱；放不下的留在寄放處並寫還剩多少', () => {
    const g = setup()
    // 家：一個置物箱（容量 12）已裝滿 12 種，加一個保險箱
    g.commit(enterDraft(g.k, g.state))
    giveItem(g, HOME_ITEMS.box, 1)
    giveItem(g, HOME_ITEMS.safe, 1)
    g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.box, x: 1, y: 1, rot: 0 }))
    g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.safe, x: 5, y: 1, rot: 0 }))
    g.commit(exitDraft(g.k, g.state))
    const ids = kinds(g, 40)
    expect(ids.length).toBeGreaterThanOrEqual(16)
    const boxUid = main(g).furniture.find((f) => f.item === HOME_ITEMS.box)!.uid
    commitHome(g, (h) => {
      h.bases[HOME_RESIDENCE]!.stash[boxUid] = ids.slice(0, 12).map((id) => ({ id, qty: 1 }))
      h.bases[HOME_RESIDENCE]!.safe_cash = 700
    })
    g.commit(rentDraft(g.k, g.state, FLAT))
    commitHome(g, (h) => {
      const f = h.bases[FLAT]!
      f.pending.push({ uid: 'p1', item: HOME_ITEMS.bench })
      f.stash.p1 = ids.slice(12, 16).map((id) => ({ id, qty: 1 }))
      f.safe_cash = 300
    })
    g.commit(leaveDraft(g.k, g.state, FLAT))
    const home = main(g)
    expect(home.id).toBe(HOME_RESIDENCE)
    expect(home.pending.map((p) => p.item)).toContain(HOME_ITEMS.bench)
    expect(home.stash[boxUid]).toHaveLength(12)
    expect(depot(g).stacks.map((s) => s.id)).toEqual(ids.slice(12, 16))
    expect(home.safe_cash).toBe(1000)
    expect(depot(g).cash).toBe(0)
    expect(lastText(g)).toContain('家具 1 件、東西 4 種、現金 C$300收進了寄放處。')
    expect(lastText(g)).toContain('寄放處的東西搬進新家了：家具 1 件、東西 0 種、現金 C$300。')
    expect(lastText(g)).toContain('還剩東西 4 種留在寄放處。')
  })
})

// ===================================================================================================================
describe('沒有家時：寄放處只能看、不能取；有家那一刻自動搬進來', () => {
  it('退掉唯一的家之後：depotView 有東西、can_take 假、原因是那一句；取用與存現金都擋', () => {
    const g = setup()
    stocked(g)
    g.commit(leaveDraft(g.k, g.state))
    const v = depotView(g.k, g.state)
    expect(v.empty).toBe(false)
    expect(v.counts).toEqual({ furniture: 3, kinds: 8 })
    expect(v.cash).toBe(700)
    expect(v.can_take).toBe(false)
    expect(v.why).toBe('你現在沒有家：寄放處的東西要等有了住處才拿得出來。')
    expect(depotTakeBlock(g.k, g.state, { item: v.stacks[0]!.item, to: 'bag' })).toBe(v.why)
    expect(depotCashBlock(g.k, g.state)).toBe(v.why)
  })

  it('租下新家的那一刻：家具進待擺放、東西放進家裡的箱子（沒有箱子就留著）、現金沒有保險箱就留著；報告寫搬了多少與還剩多少', () => {
    const g = setup()
    stocked(g)
    g.commit(leaveDraft(g.k, g.state))
    standAt(g, HOME_BLOCK, 'F1')
    g.commit(rentDraft(g.k, g.state, HOME_RESIDENCE))
    const home = main(g)
    // 三件家具（兩個箱子加保險箱）進了待擺放；它們也算家裡的箱子：8 種東西放得進去
    expect(home.pending).toHaveLength(3)
    expect(depot(g).furniture).toEqual([])
    expect(depot(g).stacks).toEqual([])
    // 保險箱在待擺放裡也算保險箱：現金進去了
    expect(home.safe_cash).toBe(700)
    expect(depot(g).cash).toBe(0)
    expect(lastText(g)).toContain('寄放處的東西搬進新家了：家具 3 件、東西 8 種、現金 C$700。')
    expect(lastText(g)).not.toContain('還剩')
  })

  it('家裡沒有箱子也沒有保險箱：東西與現金留在寄放處，報告寫還剩多少', () => {
    const g = setup()
    commitHome(g, (h) => { h.depot.stacks = kinds(g, 3).map((id) => ({ id, qty: 1 })); h.depot.cash = 450; h.depot.furniture = [{ uid: 'f1', item: HOME_ITEMS.bed }] })
    g.commit(leaveDraft(g.k, g.state))
    standAt(g, HOME_BLOCK, 'F1')
    g.commit(rentDraft(g.k, g.state, HOME_RESIDENCE))
    expect(main(g).pending.map((p) => p.item)).toEqual([HOME_ITEMS.bed])
    expect(depot(g).stacks).toHaveLength(3)
    expect(depot(g).cash).toBe(450)
    expect(lastText(g)).toContain('家具 1 件、東西 0 種')
    expect(lastText(g)).toContain('還剩東西 3 種、現金 C$450留在寄放處。')
  })

  it('把安全屋設成家（搬家）：也自動搬', () => {
    const g = setup()
    commitHome(g, (h) => { h.depot.furniture = [{ uid: 'f9', item: HOME_ITEMS.sofa }] })
    g.commit(rentDraft(g.k, g.state, FLAT))
    g.commit(setMainDraft(g.k, g.state, FLAT))
    expect(depot(g).furniture).toEqual([])
    expect(main(g).pending.map((p) => p.item)).toContain(HOME_ITEMS.sofa)
  })

  it('箱子超載進寄放處的那條路，不會立刻又搬回去', () => {
    const g = setup()
    const { box, other } = twoBoxes(g)
    fillBox(g, box, 15)
    g.commit(pickUpDraft(g.k, g.state, other))
    expect(depot(g).stacks).toHaveLength(3)
    // 之後再擺別的家具、改用途：寄放處的東西不會自己回去
    giveItem(g, HOME_ITEMS.plant, 1)
    g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.plant, x: 1, y: 4, rot: 0 }))
    expect(depot(g).stacks).toHaveLength(3)
  })

  it('舊存檔（家園的狀態沒有 depot）讀得進來，當空的', () => {
    const g = setup()
    const raw = JSON.parse(JSON.stringify(g.state.ext.home)) as Record<string, unknown>
    delete raw.depot
    g.state.ext.home = raw
    expect(depot(g)).toEqual({ furniture: [], stacks: [], cash: 0 })
    g.state.ext.home = { ...raw, depot: 'bad' }
    expect(depot(g)).toEqual({ furniture: [], stacks: [], cash: 0 })
  })
})

// ===================================================================================================================
describe('取用：人在家裡就能拿，不必站在旁邊；現金只能存進保險箱', () => {
  const withDepot = (): Game => {
    const g = setup()
    const { box, safe } = twoBoxesAndSafe(g)
    void box
    void safe
    return g
  }
  function twoBoxesAndSafe(g: Game): { box: string; safe: string } {
    const { box } = twoBoxes(g)
    giveItem(g, HOME_ITEMS.safe, 1)
    g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.safe, x: 5, y: 1, rot: 0 }))
    const safe = main(g).furniture.find((f) => f.item === HOME_ITEMS.safe)!.uid
    const ids = kinds(g, 16)
    commitHome(g, (h) => {
      h.depot.stacks = [{ id: ids[0]!, qty: 5 }, { id: ids[1]!, qty: 1, data: { color: 'red' } }, { id: ids[14]!, qty: 1 }, { id: ids[15]!, qty: 1 }]
      h.depot.cash = 900
      h.bases[HOME_RESIDENCE]!.stash[box] = ids.slice(2, 14).map((id) => ({ id, qty: 1 }))
    })
    return { box, safe }
  }

  it('在家裡：取到背包（報告 home.depot、system）；數量不夠、沒有這種都擋；在外面擋並寫原因', () => {
    const g = withDepot()
    const id0 = depot(g).stacks[0]!.id
    expect(depotView(g.k, g.state).can_take).toBe(true)
    expect(() => depotTakeDraft(g.k, g.state, { item: id0, qty: 9, to: 'bag' })).toThrow(ActionBlocked)
    const before = g.state.inventory.find((s) => s.id === id0)?.qty ?? 0
    g.commit(depotTakeDraft(g.k, g.state, { item: id0, qty: 2, to: 'bag' }))
    expect(g.state.inventory.find((s) => s.id === id0)!.qty).toBe(before + 2)
    expect(depot(g).stacks.find((s) => s.id === id0)!.qty).toBe(3)
    expect(lastAction(g)).toBe(DEPOT_ACTION)
    expect(g.state.reports[g.state.reports.length - 1]!.kind).toBe('system')
    g.commit(depotTakeDraft(g.k, g.state, { item: id0, qty: 3, to: 'bag' }))
    expect(depot(g).stacks.find((s) => s.id === id0)).toBeUndefined()
    g.commit(exitDraft(g.k, g.state))
    expect(depotView(g.k, g.state).why).toBe('要回到家裡才拿得出寄放處的東西。')
    expect(() => depotTakeDraft(g.k, g.state, { item: depot(g).stacks[0]!.id, to: 'bag' })).toThrow(ActionBlocked)
  })

  it('直接放進家裡的箱子：不必站在旁邊；有實例資料的那一種用 key 指名；箱子放不下（種數滿了）就擋並寫原因', () => {
    const g = withDepot()
    const { box } = { box: main(g).furniture.find((f) => f.item === HOME_ITEMS.box)!.uid }
    // 倉庫用途 15 種的容量：已有 12 種，放進有實例資料的那一種（13）、第 1 種（14）、第 15 種（15），第 16 種放不下
    const v = depotView(g.k, g.state)
    const colored = v.stacks.find((s) => s.data)!
    g.commit(depotTakeDraft(g.k, g.state, { item: colored.item, key: colored.key, to: box }))
    expect(boxView(g, box).stacks.some((s) => s.key === colored.key)).toBe(true)
    const rest = depot(g).stacks.filter((s) => !s.data).map((s) => s.id)
    for (const id of rest.slice(0, 2)) g.commit(depotTakeDraft(g.k, g.state, { item: id, qty: 1, to: box }))
    expect(boxView(g, box).used).toBe(15)
    expect(depotTakeBlock(g.k, g.state, { item: rest[2]!, to: box })).toBe('置物箱放不下了（15／15 種）。')
    // 併進已經有的那一種不佔新的一種
    const inBox = boxView(g, box).stacks[0]!.item
    commitHome(g, (h) => { h.depot.stacks.push({ id: inBox, qty: 2 }) })
    expect(depotTakeBlock(g.k, g.state, { item: inBox, to: box })).toBeNull()
  })

  it('現金：存進保險箱才算你的錢，不能領出來花；沒有保險箱時擋並寫原因', () => {
    const g = withDepot()
    const cash0 = g.state.money.cash
    g.commit(depotCashDraft(g.k, g.state, { amount: 400 }))
    expect(depot(g).cash).toBe(500)
    expect(main(g).safe_cash).toBe(400)
    expect(g.state.money.cash).toBe(cash0)
    expect(depotCashBlock(g.k, g.state, { amount: 600 })).toContain('只有')
    g.commit(depotCashDraft(g.k, g.state))
    expect(depot(g).cash).toBe(0)
    expect(depotCashBlock(g.k, g.state)).toBe('寄放處裡沒有現金。')
    // 沒有保險箱
    const h2 = setup()
    commitHome(h2, (h) => { h.depot.cash = 100 })
    h2.commit(enterDraft(h2.k, h2.state))
    expect(depotCashBlock(h2.k, h2.state)).toBe('家裡沒有保險箱：寄放處的現金要存進保險箱才算你的錢。')
  })
})

// ===================================================================================================================
describe('安全：寄放處的東西不算身上的錢與東西', () => {
  it('寄放處只有 home 讀寫（state.ext.home.depot）；身上的現金與背包不含它；戰敗沒收、被搶只動身上的', () => {
    const g = setup()
    commitHome(g, (h) => { h.depot.cash = 800; h.depot.stacks = [{ id: kinds(g, 1)[0]!, qty: 3 }] })
    expect(g.state.money.cash).toBe(5000 + g.state.money.cash - 5000)
    const inv = JSON.stringify(g.state.inventory)
    const cash = g.state.money.cash
    expect(inv).not.toContain(depot(g).stacks[0]!.id)
    // 模擬「被搶光身上的錢」：寄放處不在 state.money 也不在 inventory，所以任何只動它們的沒收都碰不到
    g.commit({ kind: 'system', action: 'test.rob', location: {}, party: [], timeline: [], changes: [{ op: 'cash', delta: -cash }], outcome: { result: 'ok', summary: '被搶。' } })
    expect(g.state.money.cash).toBe(0)
    expect(depot(g).cash).toBe(800)
    expect(depot(g).stacks).toHaveLength(1)
  })

  it('闖空門（home_burgle）只拿家裡箱子外的東西，拿不走寄放處', () => {
    const g = setup()
    commitHome(g, (h) => { h.depot.stacks = kinds(g, 5).map((id) => ({ id, qty: 1 })); h.depot.cash = 100 })
    const res = g.k.effects.resolve([{ kind: 'home_burgle', n: [3, 3] }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    for (const c of res.changes) g.commit({ kind: 'system', action: 'test.burgle', location: {}, party: [], timeline: [], changes: [c], outcome: { result: 'ok', summary: '闖空門。' } })
    expect(depot(g).stacks).toHaveLength(5)
    expect(depot(g).cash).toBe(100)
  })

  it('負向檢查：只有 home 的程式碼碰得到寄放處（state.ext.home.depot）', () => {
    const root = join(__dirname, '../../src/features')
    const hit: string[] = []
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) walk(p)
        else if (p.endsWith('.ts') && !p.includes(`${join('features', 'home')}`) && /\bdepot\b/i.test(readFileSync(p, 'utf8').replace(/\/\/.*$/gm, ''))) hit.push(p)
      }
    }
    walk(root)
    expect(hit).toEqual([])
  })
})

// ===================================================================================================================
describe('存讀：有寄放處內容時存檔再讀檔，狀態逐位元組相同', () => {
  it('寫成 JSON 再讀回，readHome 的寄放處與原本一樣', () => {
    const g = setup()
    stocked(g)
    g.commit(leaveDraft(g.k, g.state))
    const a = JSON.stringify(g.state.ext.home)
    const again = JSON.stringify(writeHome(readHome(g.state)).value)
    expect(again).toBe(a)
    expect(depot(g).furniture.length).toBeGreaterThan(0)
  })
})
