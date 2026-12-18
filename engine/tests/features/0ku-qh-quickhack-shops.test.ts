// 0ku-QH：快駭程式上架（使用者 2026-12-18）。0ku-1 第 8 項：學了主控、現實戰鬥卻沒有快駭，因為沒有任何商店賣快駭程式。
//   ① 商店資料：shop.fixed_quickhacks（內容種類 quickhack；標價與合法性照程式最低那一級；只買不收）；欄位檢查與 refs
//   ② 正式包（engine/packs/base/pack.json）：19 支程式每一支至少一家店賣、正規的店不賣違禁、黑市只放信譽看得到的等級
//   ③ 走一遍：貨架 → 買 → 背包 → 裝進構裝槽 → 現實戰鬥不再是灰色的「快駭」，各支程式自己的行動出現
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { BattleStatusEntry, ContentPack, GameState, Kernel } from '../../src'
import { Game, countItem, readyFeatures } from '../../src'
import { RULES_PACK } from '../../data'
import { abilitiesFeature } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { deckExtOf } from '../../src/features/deck'
import { installBlock, installDraft } from '../../src/features/deck'
import { hackFeature } from '../../src/features/hack'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { buyBlock, checkout, sellBlock, shopBlock, shopProblems, shopView, stockOf } from '../../src/features/trade'
import statuses from '../../data/rules/battle_statuses.json'
import type { Arena } from '../helpers/battle'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = process.env.CPP_0KUQH_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])
const QH = new Map(list('quickhack').map((e) => [e.id as string, e]))
const shop = (id: string): Rec => list('shop').find((s) => s.id === id)!
const lowest = (e: Rec, field: 'price' | 'legal'): number | string => {
  const v = e[field]
  return Array.isArray(v) ? v[(e.grades as number[]).indexOf(Math.min(...(e.grades as number[])))] : v
}

const DECK_SHOP = 's_sakuramachi_denki_f2' // 二手甲板行（電器行）
const FAN = 's_sakuramachi_denki_f7' // 同人誌與同人程式店（同人攤）
const BLACK = ['s_oldport_night_market_f1', 's_under_drain_hall_f1', 's_under_bookstreet_f2']
const PUBLIC = ['s_sakuramachi_denki_f1', DECK_SHOP] // 正規店

describe('0ku-QH：商店資料（正式包）', () => {
  const sellers = list('shop').filter((s) => Array.isArray(s.fixed_quickhacks))
  it('19 支快駭程式每一支至少一家店賣；賣的都在包裡、有定價', () => {
    const sold = new Set(sellers.flatMap((s) => s.fixed_quickhacks as string[]))
    expect(QH.size).toBe(19)
    for (const id of QH.keys()) expect(sold.has(id), `${id} 沒有店賣`).toBe(true)
    for (const id of sold) {
      expect(QH.has(id), id).toBe(true)
      expect(typeof lowest(QH.get(id)!, 'price'), id).toBe('number')
    }
  })
  it('上架的店：二手甲板行、織女原廠店、兩間同人攤、三間黑市；每一家店都過 shop 的欄位檢查', () => {
    expect(sellers.map((s) => s.id).sort()).toEqual([...PUBLIC, FAN, 's_oldport_night_market_f7', ...BLACK].sort())
    for (const s of sellers) expect(shopProblems(s), s.id).toEqual([])
  })
  it('正規的店（電器行、原廠直營）只賣自由與登記的程式；違禁的在同人攤與黑市', () => {
    for (const id of PUBLIC) for (const q of shop(id).fixed_quickhacks as string[]) expect(['free', 'register'], `${id}／${q}`).toContain(lowest(QH.get(q)!, 'legal'))
    for (const id of [FAN, ...BLACK]) expect((shop(id).fixed_quickhacks as string[]).some((q) => lowest(QH.get(q)!, 'legal') === 'banned'), id).toBe(true)
  })
  it('黑市放的程式最低級都在 III 級以內（街頭信譽「熟面孔」看得到）；標價是最低級的價', () => {
    for (const id of BLACK) for (const q of shop(id).fixed_quickhacks as string[]) expect(Math.min(...(QH.get(q)!.grades as number[])), `${id}／${q}`).toBeLessThanOrEqual(3)
  })
  it('II 級起才有的與控制類比 I 級的便宜貨貴：控制類四支都在黑市（交易台）、價 770 以上', () => {
    const ctl = ['cs_forget', 'cs_lure', 'cs_disarm', 'cs_push_gear']
    expect(shop('s_under_drain_hall_f1').fixed_quickhacks).toEqual(ctl)
    for (const q of ctl) expect(lowest(QH.get(q)!, 'price') as number).toBeGreaterThanOrEqual(770)
  })
})

describe('0ku-QH：fixed_quickhacks 欄位', () => {
  const base = { type: 'electronics_row', name: 'x', district: 'sakuramachi' }
  it('shopProblems：要是 id 陣列', () => {
    expect(shopProblems({ ...base, fixed_quickhacks: ['cs_mark'] })).toEqual([])
    expect(shopProblems({ ...base, fixed_quickhacks: 'cs_mark' }).join()).toContain('fixed_quickhacks')
    expect(shopProblems({ ...base, fixed_quickhacks: [1] }).join()).toContain('fixed_quickhacks')
  })
  it('refs：指到沒有的快駭程式載入時就報錯', () => {
    const mk = (patch: Rec): (() => unknown) => () =>
      new Game({
        features: allFeatures(),
        content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: { ...C, shop: [...list('shop'), { id: 's_x', type: 'electronics_row', name: 'x', district: 'sakuramachi', ...patch }] } }] as never,
        strict: true, ai: { ai: 0 },
      } as never)
    expect(mk({ fixed_quickhacks: ['cs_nope'] })).toThrow(/cs_nope/)
    expect(mk({ fixed_quickhacks: ['cs_mark'] })).not.toThrow()
  })
})

describe('0ku-QH：買得到、裝得上', () => {
  let g: Game
  beforeAll(() => {
    g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never }).game
  })
  const at = (shopId: string, money: Partial<GameState['money']> = { cred: 1_000_000, cash: 1_000_000 }): GameState => {
    const s = shop(shopId)
    const b = list('block').find((x) => x.id === s.block)!
    return { ...g.state, location: { ...g.state.location, district: b.district, block: b.id, facility: s.facility }, time: { ...g.state.time, hour: 12, minute: 0 }, money: { cred: 0, cash: 0, ...money } } as GameState
  }
  const commit = (st: GameState, shopId: string, item: string, pay: 'cred' | 'cash'): void => {
    g.state.location = st.location
    g.state.money = { ...st.money }
    g.state.time = st.time
    g.commit(checkout(g.k, g.state, shopId, { buy: [{ item, qty: 1 }], pay }))
  }

  it('二手甲板行的貨架：快駭程式、類別 quickhack、貿易類別電子、標價是最低級的價（含店與區的倍率）、不缺貨', () => {
    const st = at(DECK_SHOP)
    const rows = stockOf(g.k, st, DECK_SHOP).filter((r) => (shop(DECK_SHOP).fixed_quickhacks as string[]).includes(r.item))
    expect(rows.map((r) => r.item).sort()).toEqual([...(shop(DECK_SHOP).fixed_quickhacks as string[])].sort())
    expect(rows.every((r) => r.left > 0)).toBe(true)
    const view = shopView(g.k, st, DECK_SHOP)
    const mark = view.shelf.find((r) => r.item === 'cs_mark')!
    expect(mark.category).toBe('quickhack')
    expect(mark.tradeCategory).toBe('electronics')
    expect(mark.name).toBe(QH.get('cs_mark')!.name)
    expect(mark.price).toBeGreaterThanOrEqual(100)
    expect(mark.price).toBeLessThan(400)
    // 白噪最低級是 II：照 II 級的價（720 起），比 I 級的標記貴
    expect(view.shelf.find((r) => r.item === 'cs_white_noise')!.price).toBeGreaterThan(mark.price * 4)
  })

  it('買：背包多一疊程式、帳戶少錢；店不收回去（只買不收）', () => {
    const st = at(DECK_SHOP)
    expect(buyBlock(g.k, st, DECK_SHOP, 'cs_mark', 1, 'cred')).toBeNull()
    const before = st.money.cred
    commit(st, DECK_SHOP, 'cs_mark', 'cred')
    expect(countItem(g.state.inventory, 'cs_mark')).toBe(1)
    expect(g.state.money.cred).toBeLessThan(before)
    expect(sellBlock(g.k, g.state, DECK_SHOP, 'cs_mark', 1)).not.toBeNull()
  })

  it('登記類的程式（迴圈攝影機）要用帳戶買、現金不行；違禁的在同人攤用現金買、不掃橋', () => {
    const st = at(DECK_SHOP)
    expect(QH.get('cs_loop_camera')!.legal[0]).toBe('register')
    expect(buyBlock(g.k, st, DECK_SHOP, 'cs_loop_camera', 1, 'cash')).toContain('帳戶')
    expect(buyBlock(g.k, st, DECK_SHOP, 'cs_loop_camera', 1, 'cred')).toBeNull()
    const fan = at(FAN)
    expect(buyBlock(g.k, fan, FAN, 'cs_joint_jam', 1, 'cash')).toBeNull()
    commit(fan, FAN, 'cs_joint_jam', 'cash')
    expect(countItem(g.state.inventory, 'cs_joint_jam')).toBe(1)
  })

  it('黑市：沒有街頭信譽進不去；請人帶過（passes）之後買得到違禁程式', () => {
    const shopId = 's_under_drain_hall_f1'
    const st = at(shopId)
    expect(shopBlock(g.k, st, shopId)).toContain('街頭信譽')
    const pass = { ...at(shopId), ext: { ...g.state.ext, trade: { passes: { [shopId]: g.state.time.day } } } } as GameState
    expect(shopBlock(g.k, pass, shopId)).toBeNull()
    expect(buyBlock(g.k, pass, shopId, 'cs_forget', 1, 'cash')).toBeNull()
    const r = checkout(g.k, pass, shopId, { buy: [{ item: 'cs_forget', qty: 1 }], pay: 'cash' })
    g.state.location = pass.location
    g.state.money = { ...pass.money }
    g.state.time = pass.time
    g.commit(r)
    expect(countItem(g.state.inventory, 'cs_forget')).toBe(1)
    // 控制類最低是 II 級、價 840：黑市 ×1.3 之後比標價貴
    expect(1_000_000 - g.state.money.cash).toBeGreaterThan(840)
  })

  it('買到的程式裝得進甲板的構裝槽（installBlock／installDraft），槽裡出現它', () => {
    const pc = g.state.pc!
    // 租來的甲板（不經過義體）：2 個構裝槽
    g.state.actors[pc]!.ext.deck = { rental: { deck: 'dk_pod_rental' } }
    if (countItem(g.state.inventory, 'cs_mark') < 1) commit(at(DECK_SHOP), DECK_SHOP, 'cs_mark', 'cred')
    expect(countItem(g.state.inventory, 'cs_mark')).toBeGreaterThanOrEqual(1)
    expect(installBlock(g.k, g.state, pc, 'cs_mark')).toBeNull()
    g.commit(installDraft(g.k, g.state, pc, 'cs_mark'))
    expect(deckExtOf(g.state, pc).slots).toContain('cs_mark')
  })
})

describe('0ku-QH：裝上之後現實戰鬥不再是灰色的「快駭」', () => {
  const quiet = { ap: { now: 0, max: 0, regen: 0 } }
  const BOUGHT = ['cs_mark', 'cs_resonance']
  const PACK: ContentPack = {
    id: 'qh_combat',
    content: {
      skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '快駭的介面。' }],
      battle_status: statuses as BattleStatusEntry[],
      quickhack: BOUGHT.map((id) => ({ ...QH.get(id)!, brand: undefined })) as never,
    },
  }
  const world = (slots: string[]): Arena => arena(duel([one({
    tags: ['quickhack'], attrs: { body: 10, reflex: 15, tech: 10, intellect: 14, resolve: 12, charm: 10 }, skills: { interface: 3, firearms: 2, composure: 1 },
    ap: { now: 30, max: 30, regen: 3 }, pools: { ram: { now: 60, max: 60, regen: 2 } },
    ext: { deck: { grade: 1, firewall: 12, slots }, abilities: { equipped: [], tiers: { netrunner: 1 } } }, weapon: 'smg',
  } as never)], [foe('minion', quiet as never)]), [combatFeature, hackFeature, abilitiesFeature], (k: Kernel) => {
    k.content.loadPack(PACK)
    readyFeatures(k)
  })
  it('構裝槽是空的：只有灰色的 hack.none；裝了商店賣的程式：灰鈕消失、程式自己的行動出現且能用', () => {
    const empty = world([])
    expect(empty.k.battle.getAction('hack.none')!.has!(empty.run(), empty.ally(1))).toBe(true)
    const armed = world(BOUGHT)
    expect(armed.k.battle.getAction('hack.none')!.has!(armed.run(), armed.ally(1))).toBe(false)
    for (const id of BOUGHT) {
      const def = armed.k.battle.getAction(`hack.${id}`)!
      expect(def.has!(armed.run(), armed.ally(1)), id).toBe(true)
      expect(def.blocks!(armed.run(), armed.ally(1)), id).toEqual([])
    }
  })
})
