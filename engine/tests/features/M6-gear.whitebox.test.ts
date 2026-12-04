// 白箱測試（M6 收尾・丙）：features/gear 的 M6 新增與大改——穿著條件 wearing（wearing.ts）、快取格放得進什麼（quick.ts）、內海戰鬥帶哪幾格（battle.ts 的 quickFor 與戰後結算）。
// 規格：EVENTS 2.2.1（wearing）；EQUIPMENT 第 2 節表、4.1 節（快取格）、第 5 節（看得到的規則）；dev/work/M6-dress.md；dev/work/M6-data-seams.md 第 5 項（雜訊包帶進內海）；P47（義體成品放快取格）。
// 補的是覆蓋率報告上沒走到的分支：義體成品的四個條件、格式檢查的每一條錯誤、看不到的格寫 empty、條件的說明句、戰後兩個人的快取格指到背包裡同一件。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, GameState } from '../../src'
import { clone } from '../../src'
import { equip, quickBlock, quickFor, quickTaken, wearingCondition } from '../../src/features/gear'
import { wearingProblems } from '../../src/features/gear/wearing'
import { makeActor, makeGame, makeNetBattleGame } from '../../src/testkit'
import { characterFeature } from '../../src/features/character'
import { gearFeature } from '../../src/features/gear'

type Rec = Record<string, any>

// ===================================================================================================================
// quick.ts：快取格放得進什麼
// ===================================================================================================================

describe('quickBlock（EQUIPMENT 第 2 節表、4.1 節；P47 義體成品）', () => {
  const BP: Record<string, Rec> = {
    bp_arm: { id: 'bp_arm', kind: 'cyberware', slot: 'arm', size: 2 },
    bp_big: { id: 'bp_big', kind: 'cyberware', slot: 'arm', size: 3 },
    bp_nosize: { id: 'bp_nosize', kind: 'cyberware', slot: 'eye' },
    bp_bridge: { id: 'bp_bridge', kind: 'cyberware', slot: 'bridge', size: 1 },
    bp_deck: { id: 'bp_deck', kind: 'cyberware', slot: 'arm', size: 1, deck: { ram: 4 } },
    bp_noslot: { id: 'bp_noslot', kind: 'cyberware', size: 1 },
    bp_coat: { id: 'bp_coat', kind: 'armor', slot: 'outer', size: 1 },
  }
  const ITEM: Record<string, Rec> = {
    it_pill: { id: 'it_pill', category: 'consumable' },
    it_stim: { id: 'it_stim', category: 'misc', tags: ['drug'] },
    it_ring: { id: 'it_ring', category: 'accessory' },
  }
  const k = { content: { get: (kind: string, id: string) => (kind === 'item' ? ITEM[id] : kind === 'blueprint' ? BP[id] : undefined) } } as never
  const NO = /不能放進快取格/

  it('義體成品：是義體、有格、不是橋、不是甲板、大小 2 以下（沒寫大小當 0）才放得進', () => {
    expect(quickBlock(k, 'bp_arm')).toBeNull()
    expect(quickBlock(k, 'bp_nosize')).toBeNull()
    for (const id of ['bp_big', 'bp_bridge', 'bp_deck', 'bp_noslot', 'bp_coat', 'bp_nothing']) expect(quickBlock(k, id), id).toMatch(NO)
  })

  it('目錄上的物品：大類在清單裡，或帶 drug 標籤的（大類不在清單也收）；其餘擋', () => {
    expect(quickBlock(k, 'it_pill')).toBeNull()
    expect(quickBlock(k, 'it_stim')).toBeNull()
    expect(quickBlock(k, 'it_ring')).toMatch(NO)
  })
})

// ===================================================================================================================
// battle.ts：內海戰鬥帶哪幾格、戰後扣背包
// ===================================================================================================================

const item = (id: string, more: Rec): Rec => ({ id, name: id, desc: `${id}。`, category: 'consumable', grade: 1, size: 0, legal: 'free', ...more })
const ITEMS: ContentPack = {
  id: 'gear_wb_items',
  content: {
    item: [
      item('it_wb_noise', { use: { ap: 1, target: 'self', modes: ['net'], effects: [{ op: 'net.trace', amount: -10 }] } }),
      item('it_wb_meat', { use: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 1 }] } }),
      item('it_wb_plain', {}),
    ],
  } as never,
}

/** 只跑 gear 的戰後結算（別的功能的 onEnd 要完整的戰鬥；這裡只看快取格）。 */
type NG = ReturnType<typeof makeNetBattleGame>['game']
function gearEnd(g: NG, battle: Rec): Array<{ changes?: Change[]; lines?: string[] }> {
  const ends = (g.k.battle as unknown as { ends: Array<{ owner: string; fn: (ctx: unknown) => { changes?: Change[]; lines?: string[] } | undefined }> }).ends
  return ends.filter((e) => e.owner === 'gear').map((e) => e.fn({ k: g.k, state: g.state, battle, outcome: 'win' })).filter((x): x is { changes?: Change[]; lines?: string[] } => !!x)
}

describe('quickFor 與戰後結算（M6-data-seams 第 5 項；EQUIPMENT 4.1 節：戰鬥中只能用快取格裡的道具）', () => {
  it('quickFor：查不到的物品、沒有 use 的物品在內海不帶；回傳的是複本', () => {
    const { game: g } = makeNetBattleGame({ noBattle: true, content: [ITEMS] as never })
    const quick = [{ item: 'it_wb_noise', qty: 1 }, { item: 'it_wb_ghost', qty: 1 }, { item: 'it_wb_plain', qty: 1 }]
    expect(quickFor(g.k, quick, 'net')).toEqual([{ item: 'it_wb_noise', qty: 1 }])
    const meat = quickFor(g.k, quick, 'meat')
    meat[0]!.qty = 9
    expect(quick[0]!.qty).toBe(1)
  })

  it('戰後：快取格裡的那一件背包已經沒有了（戰鬥前被拿走）——開打時就帶不到（B078：預留不是持有），沒有用掉的，什麼都不扣也不改快取格', () => {
    const { game: g } = makeNetBattleGame({ noBattle: true, content: [ITEMS] as never })
    g.commit({ kind: 'system', action: 'gear.test', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '測試' }, changes: [
      { op: 'actor.ext', id: 'pc', key: 'gear', value: { quick: [{ item: 'it_wb_noise', qty: 2 }] } },
    ] as Change[] })
    const battle = { mode: 'net', units: { u1: { side: 'ally', actor: 'pc', quick: [] } } }
    const extras = gearEnd(g, battle)
    const changes = extras.flatMap((x) => x.changes ?? [])
    expect(quickTaken(g.k, g.state, 'pc', 'net')).toEqual([])
    expect(changes).toEqual([])
    expect(extras.flatMap((x) => x.lines ?? [])).toEqual([])
  })

  // B078：兩個人的快取格都放了背包裡同一件（背包只有 1 包），戰鬥裡兩個人各用掉一包 → 戰後兩筆各 −1，第二筆背包不夠，整份結束報告提交不了。
  const sharedSetup = () => {
    const { game: g } = makeNetBattleGame({ noBattle: true, content: [ITEMS] as never })
    g.commit({ kind: 'system', action: 'gear.test', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '測試' }, changes: [
      { op: 'item', id: 'it_wb_noise', qty: 1 },
      { op: 'actor.ext', id: 'pc', key: 'gear', value: { quick: [{ item: 'it_wb_noise', qty: 1 }] } },
      { op: 'actor.ext', id: 'a_tw_n1', key: 'gear', value: { quick: [{ item: 'it_wb_noise', qty: 1 }] } },
    ] as Change[] })
    return g
  }

  it('B078 的前提：兩個人的快取格各放背包裡同一包（gear.quick 只看自己的那一份，兩筆都過）', () => {
    const { game: g } = makeNetBattleGame({ noBattle: true, content: [ITEMS] as never })
    g.commit({ kind: 'system', action: 'gear.test', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '測試' }, changes: [{ op: 'item', id: 'it_wb_noise', qty: 1 }] as Change[] })
    const def = g.k.changes.get('gear.quick')!
    const st = clone(g.state)
    for (const id of ['pc', 'a_tw_n1']) {
      expect(def.validate(st, { op: 'gear.quick', id, items: [{ item: 'it_wb_noise', qty: 1 }] } as never), id).toEqual([])
      def.apply(st, { op: 'gear.quick', id, items: [{ item: 'it_wb_noise', qty: 1 }] } as never)
    }
    // 放的時候都過（預留）；開打時照隊伍順序分配（B078）：主角先拿走那一包，後面的人這一場帶不到
    for (const id of ['pc', 'a_tw_n1']) expect(quickFor(g.k, (st.actors[id]!.ext.gear as Rec).quick, 'net')).toEqual([{ item: 'it_wb_noise', qty: 1 }])
    expect(quickTaken(g.k, st, 'pc', 'net')).toEqual([{ item: 'it_wb_noise', qty: 1 }])
    expect(quickTaken(g.k, st, 'a_tw_n1', 'net')).toEqual([])
  })

  it('B078：兩個人預留了同一包（背包只有 1 包）：戰後結算的變更要套得上去（只有帶進去的主角用，扣一次）', () => {
    const g = sharedSetup()
    const battle = { mode: 'net', units: { u1: { side: 'ally', actor: 'pc', quick: [] }, u2: { side: 'ally', actor: 'a_tw_n1', quick: [] } } }
    const changes = gearEnd(g, battle).flatMap((x) => x.changes ?? [])
    expect(() => g.k.changes.applyAll(clone(g.state), changes)).not.toThrow()
  })

  it('B078 修好之後：兩個人預留同一包，開打時只有主角帶著，戰後只扣一次；後面的人沒帶進去就沒有「用掉」', () => {
    const g = sharedSetup()
    const battle = { mode: 'net', units: { u1: { side: 'ally', actor: 'pc', quick: [] }, u2: { side: 'ally', actor: 'a_tw_n1', quick: [] } } }
    const changes = gearEnd(g, battle).flatMap((x) => x.changes ?? [])
    expect(changes.filter((c) => c.op === 'item')).toEqual([{ op: 'item', id: 'it_wb_noise', qty: -1 }])
    expect(() => g.k.changes.applyAll(clone(g.state), changes)).not.toThrow()
  })
})

// ===================================================================================================================
// wearing.ts：條件 wearing 的格式、判斷、說明句
// ===================================================================================================================

describe('wearingProblems（EVENTS 2.2.1：wearing 的子句）每一條錯誤', () => {
  const cases: Array<[string, unknown, RegExp]> = [
    ['空的子句陣列', [], /子句的陣列不能是空的/],
    ['陣列裡有不是物件的', [{ item: 'a' }, 3], /\[1\]要是子句/],
    ['不是物件也不是陣列', 'x', /要是子句（物件）或子句的陣列/],
    ['all 是空的', { all: [] }, /all 要是子句的陣列（至少一個）/],
    ['any 不是陣列', { any: { item: 'a' } }, /any 要是子句的陣列/],
    ['all 和別的鍵同一層', { all: [{ item: 'a' }], max: 1 }, /all 不能和別的鍵寫在同一層/],
    ['巢狀錯誤帶路徑', { any: [{ all: [{ slot: 'wing' }] }] }, /^any\[0\]all\[0\]slot 的 wing 不是格位 id/],
    ['沒有的鍵', { item: 'a', colour: 'red' }, /沒有 colour 這個鍵/],
    ['item 是空字串', { item: '' }, /item 要是物品 id/],
    ['tag 是數字', { tag: 3 }, /tag 要是物品標籤/],
    ['tag 是有空字串的陣列', { tag: ['a', ''] }, /tag 要是物品標籤/],
    ['style 物件沒有 tag', { style: { value_min: 2 } }, /style 寫成 \{ tag, value_min \} 時要有 tag/],
    ['style.value_min 不是數字', { style: { tag: 'sak', value_min: '2' } }, /style\.value_min 要是數字/],
    ['style 是數字', { style: 3 }, /style 要是風格標籤/],
    ['slot 是空陣列', { slot: [] }, /slot 要是格位 id/],
    ['empty 寫 false', { empty: false, slot: 'upper' }, /empty 只能寫 true/],
    ['empty 沒寫 slot', { empty: true }, /empty 要寫 slot/],
    ['empty 和 item 一起', { empty: true, slot: 'upper', item: 'a' }, /empty 不能和 item、style、tag 一起寫/],
    ['min 是負的', { item: 'a', min: -1 }, /min 要是 0 以上的整數/],
    ['max 是小數', { item: 'a', max: 1.5 }, /max 要是 0 以上的整數/],
    ['min 大於 max', { item: 'a', min: 3, max: 1 }, /min 不能大於 max/],
    ['layer 不認得', { item: 'a', layer: 'inner' }, /layer 只能是 visible 或 worn/],
    ['actor 是空字串', { item: 'a', actor: '' }, /actor 要是角色的 id/],
  ]
  for (const [name, raw, want] of cases) {
    it(`${name}`, () => {
      const p = wearingProblems(raw)
      expect(p.some((m) => want.test(m)), JSON.stringify(p)).toBe(true)
    })
  }

  it('寫對的不報錯：all、any 巢狀、style 物件、empty 加 slot 陣列、min ≤ max', () => {
    expect(wearingProblems({ kind: 'wearing', any: [{ all: [{ item: ['a', 'b'] }, { style: { tag: 'sak', value_min: 1 } }] }, { empty: true, slot: ['upper', 'lower'] }] })).toEqual([])
    expect(wearingProblems({ tag: 'uniform', min: 1, max: 2, layer: 'worn', actor: '$pc' })).toEqual([])
  })

  it('wearingCondition：子句陣列 → all；已經是條件的原樣；物件補 kind；其他當成空的 all', () => {
    const c = { kind: 'wearing', item: 'a' }
    expect(wearingCondition(c)).toBe(c)
    expect(wearingCondition({ item: 'a' })).toEqual({ kind: 'wearing', item: 'a' })
    expect(wearingCondition([{ item: 'a' }])).toEqual({ kind: 'wearing', all: [{ item: 'a' }] })
    expect(wearingCondition(null)).toEqual({ kind: 'wearing', all: [] })
  })
})

// ---- 判斷與說明句用的小世界（照 M6-dress.test.ts 的假資料） ----

const bp = (id: string, name: string, covers: string[], more: Rec = {}): Rec => ({
  id, kind: 'armor', name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], armor: 0, covers, weight_class: 'light', ...more,
})
const DRESS: ContentPack = {
  id: 'gear_wb_dress',
  content: {
    blueprint: [bp('bp_shirt', '白襯衫', ['upper']), bp('bp_skirt', '百褶裙', ['lower']), bp('bp_pant', '內褲', ['underwear_bottom']), bp('bp_coat', '長風衣', ['outer'], { long: true })],
    item: [{ id: 'it_charm', name: '護身符', desc: '藏在衣服底下的。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:any'], under_coat: true }],
  } as never,
}
const made = (uid: string, blueprint: string) => ({ id: blueprint, qty: 1, data: { uid, parts: {} } })

function dressed(pieces: string[]) {
  const t = makeGame({
    features: [characterFeature, gearFeature], content: [DRESS], actors: [makeActor({ id: 'c1', name: '同伴', role: 'companion' })],
    patch: { inventory: [made('u_shirt', 'bp_shirt'), made('u_skirt', 'bp_skirt'), made('u_pant', 'bp_pant'), made('u_coat', 'bp_coat'), { id: 'it_charm', qty: 1 }] as never },
  })
  for (const uid of pieces) t.game.commit(equip(t.game.k, t.game.state, 'pc', uid))
  return t.game
}
const holds = (g: ReturnType<typeof dressed>, c: Rec, actor?: string): boolean => g.k.conditions.test({ kind: 'wearing', ...c } as never, { state: g.state, actor, stats: g.k.stats, timeRules: g.k.timeRules } as never)
/** 不成立時畫面給的原因（ConditionRegistry.explain → wearing 的 describe）；成立是 null。 */
const says = (g: ReturnType<typeof dressed>, c: Rec, actor?: string): string | null => g.k.conditions.explain({ kind: 'wearing', ...c } as never, { state: g.state, actor, stats: g.k.stats, timeRules: g.k.timeRules } as never)

describe('條件 wearing 的判斷（EQUIPMENT 第 5 節：看得到的規則）', () => {
  it('empty 的格看不到（內褲那一格被裙子蓋住）：visible 層不成立，worn 層照判斷', () => {
    const g = dressed(['u_skirt'])
    expect(holds(g, { empty: true, slot: 'underwear_bottom' })).toBe(false)
    expect(holds(g, { empty: true, slot: 'underwear_bottom', layer: 'worn' })).toBe(true)
    // 沒穿下身：內褲那一格看得到、空著
    const bare = dressed(['u_shirt'])
    expect(holds(bare, { empty: true, slot: 'underwear_bottom' })).toBe(true)
  })

  it('內褲露在外面（下身空著）才算看得到；穿了裙子之後 visible 層找不到它', () => {
    const g = dressed(['u_pant'])
    expect(holds(g, { item: 'bp_pant' })).toBe(true)
    g.commit(equip(g.k, g.state, 'pc', 'u_skirt'))
    expect(holds(g, { item: 'bp_pant' })).toBe(false)
    expect(holds(g, { item: 'bp_pant', layer: 'worn' })).toBe(true)
  })

  it('actor 寫成不在 state.actors 的人：不成立（判斷不了）', () => {
    const g = dressed(['u_shirt'])
    expect(holds(g, { item: 'bp_shirt', actor: 'npc_nobody' })).toBe(false)
  })

  it('max: 0 沒寫 min：「不能穿」——穿了就不成立、沒穿成立', () => {
    const g = dressed(['u_shirt'])
    expect(holds(g, { slot: 'upper', max: 0 })).toBe(false)
    expect(holds(g, { slot: 'lower', max: 0 })).toBe(true)
  })
})

describe('條件 wearing 的說明句', () => {
  it('any、max 0、min、style 物件、tag、找不到名字的 id（都是不成立時的原因）', () => {
    const g = dressed(['u_shirt'])
    expect(says(g, { any: [{ item: 'bp_skirt' }, { empty: true, slot: 'upper' }] })).toMatch(/^要穿著百褶裙的衣物，或者.*要空著（任一）$/)
    expect(says(g, { max: 0, slot: 'upper' })).toMatch(/不能穿衣物$/)
    expect(says(g, { max: 0 })).toBe('身上不能穿衣物')
    expect(says(g, { min: 2, style: { tag: 'sak', value_min: 1 } })).toBe('要穿著2 件以上sak風格的衣物')
    expect(says(g, { tag: 'uniform' })).toBe('要穿著uniform類的衣物')
    expect(says(g, { item: ['it_charm', 'zz_unknown'] })).toBe('要穿著護身符或zz_unknown的衣物')
    expect(says(g, { item: 'bp_shirt' })).toBeNull()
  })

  it('actor 寫成別人的 id、那個人不在：「這個條件現在還判斷不了」', () => {
    const g = dressed([])
    expect(says(g, { item: 'bp_shirt', actor: 'npc_nobody' })).toBe('這個條件現在還判斷不了')
  })

  it('B079：actor 寫 $pc（判斷時當主角）不成立時，原因要和不寫 actor 的一樣（「要穿著白襯衫的衣物」），不能是「這個條件現在還判斷不了」', () => {
    const g = dressed(['u_skirt'])
    expect(holds(g, { item: 'bp_shirt', actor: '$pc' })).toBe(false)
    expect(says(g, { item: 'bp_shirt', actor: '$pc' })).toBe(says(g, { item: 'bp_shirt' }))
  })

  it('B079 修好之後：$pc 判斷照主角（穿了成立、沒穿不成立），不成立時的原因和不寫 actor 的一樣；寫別人（不在名單）才是「判斷不了」', () => {
    const g = dressed(['u_skirt'])
    expect(holds(g, { item: 'bp_skirt', actor: '$pc' })).toBe(true)
    expect(holds(g, { item: 'bp_shirt', actor: '$pc' })).toBe(false)
    expect(says(g, { item: 'bp_shirt' })).toBe('要穿著白襯衫的衣物')
    expect(says(g, { item: 'bp_shirt', actor: '$pc' })).toBe('要穿著白襯衫的衣物')
    expect(says(g, { item: 'bp_shirt', actor: 'npc_nobody' })).toBe('這個條件現在還判斷不了')
  })
})

// 只是確保沒有用到的匯入不會讓型別檢查抱怨
void (null as unknown as GameState)
