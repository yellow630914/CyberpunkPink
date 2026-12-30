// 驗收測試：dev/work/M7-netrun-ext.md 的第一、二節（cpp-feature）。不變式 1730～1735。
//   一、帶潛：有甲板的人把自己甲板上的構裝借給沒有甲板的隊友（deck.lend），被帶的人用借來的槽（deckOf 回 source: 'borrowed'）
//   二、戰鬥外對裝置快駭：探索地圖上有「主控」的人駭開上鎖的門（unlock 的 'hack'）、迴圈一支監視器（explore.loop）
// 第三節（控制節點連到要地）使用者 2026-12-05 決定不做，已從工單刪掉。
// 規格：NETRUNNING 第 2、3 節；CYBERSPACE 第 2 節的表（被帶潛）；ITEMS 11.9 節「怎麼存、怎麼裝」；SITES 12.5 節；dev/adr/0028 第七節。內容一律用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, ReportDraft, SpecialMapEntry } from '../../src'
import { meterOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import { deckFeature, deckOf } from '../../src/features/deck'
import { lendBlock, lendDraft } from '../../src/features/deck'
import { exploreFeature, loopCamera, loopBlock, unlock } from '../../src/features/explore'
import { TEST_COMBAT, TEST_NET_COMBAT, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 一、帶潛
// ===================================================================================================================

const deck = (id: string, o: Rec = {}) => ({ id, name: id, desc: `${id}。`, grade: 2, slots: 4, firewall: 12, legal: 'free', ...o })
const weapon = (id: string, o: Rec = {}) => ({ id, class: 'weapon', name: id, grade: 1, legal: 'register', type: 'neural', ram: 1, ...o })
const guard = (id: string, g: number) => ({ id, class: 'defense', name: id, grade: 1, legal: 'free', guard: g })
const DECK_PACK: ContentPack = {
  id: 'm7_carry',
  content: {
    skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }, { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' }],
    weapon_class: [{ id: 'melee', name: '近戰', dice: 3, type: 'physical', range: [1, 1], cover_mult: 0, pierce: 0, traits: ['melee'], attr: 'body', skill: 'brawl' }],
    deck: [deck('dk_ii', { ram: { max: 2, regen: 1 } })],
    construct: [
      weapon('cs_blade', { name: '光刃', archetype: 'melee' }),
      guard('cs_guard_2', 2),
      guard('cs_guard_4', 4),
      { id: 'cs_admin', class: 'hack', name: '破城槌', grade: 1, legal: 'banned', admin: { crack: 2 } },
    ],
  },
} as unknown as ContentPack
const BAG = [{ id: 'dk_ii', qty: 1, data: { uid: 'D1' } }, { id: 'cs_blade', qty: 1 }, { id: 'cs_guard_2', qty: 1 }, { id: 'cs_guard_4', qty: 1 }, { id: 'cs_admin', qty: 1 }]

function carryGame(withDeck = false) {
  const mate = makeActor({ id: 'm1', name: '小葵', role: 'companion', ...(withDeck ? { ext: { deck: { uid: 'D1', slots: [] } } } : {}) } as never)
  return makeGame({
    features: [characterFeature, deckFeature, TEST_COMBAT, TEST_NET_COMBAT], content: [DECK_PACK], actors: [mate],
    pc: { attrs: { intellect: 12 }, skills: { interface: 2 }, ext: { deck: { uid: 'D1', slots: ['cs_blade', 'cs_guard_2', 'cs_guard_4', 'cs_admin'] } } } as never,
    patch: { inventory: structuredClone(BAG) as never },
  }).game
}
type CG = ReturnType<typeof carryGame>
const ids = (g: CG, actor: string): string[] => deckOf(g.k, g.state, actor).equipped.map((p) => p.id)

describe('一、帶潛：deck.lend 與借來的槽（不變式 1730～1732）', () => {
  it('沒有甲板的隊友本來沒有甲板；借了之後 deckOf 回 borrowed：甲板的等級與防火牆照帶他的人的、槽數＝借的槽數、裝的就是借的那幾件、不能帶腳本（不變式 1730）', () => {
    const g = carryGame()
    expect(deckOf(g.k, g.state, 'm1').has).toBe(false)
    expect(lendBlock(g.k, g.state, 'pc', 'm1', ['cs_blade', 'cs_guard_2'])).toBeNull()
    const d = lendDraft(g.k, g.state, 'pc', 'm1', ['cs_blade', 'cs_guard_2'])
    expect(d).toMatchObject({ kind: 'action', action: 'deck.lend' })
    g.commit(d)
    const m = deckOf(g.k, g.state, 'm1')
    expect(m).toMatchObject({ has: true, source: 'borrowed', deck: 'dk_ii', grade: 2, firewall: 12, capacity: 2, scriptLimit: 0 })
    expect((m as unknown as Rec).from).toBe('pc')
    expect(ids(g, 'm1')).toEqual(['cs_blade', 'cs_guard_2'])
  })

  it('帶的人：借出去的那幾件不算在自己身上、能用的槽少借出去的數目；借 [] 收回來（不變式 1731）', () => {
    const g = carryGame()
    const before = deckOf(g.k, g.state, 'pc')
    g.commit(lendDraft(g.k, g.state, 'pc', 'm1', ['cs_blade', 'cs_guard_2']))
    const after = deckOf(g.k, g.state, 'pc')
    expect(after.capacity).toBe(before.capacity - 2)
    expect(ids(g, 'pc')).not.toContain('cs_blade')
    expect(ids(g, 'pc')).not.toContain('cs_guard_2')
    g.commit(lendDraft(g.k, g.state, 'pc', 'm1', []))
    expect(deckOf(g.k, g.state, 'm1').has).toBe(false)
    expect(deckOf(g.k, g.state, 'pc').capacity).toBe(before.capacity)
  })

  it('擋下的原因：快駭程式不能借、超過上限（規則表 carry_slots，預設 2）、沒裝在甲板上的、自己有甲板的、不在隊伍裡的（不變式 1732）', () => {
    const g = carryGame()
    expect(lendBlock(g.k, g.state, 'pc', 'm1', ['cs_admin'])).toBe('借來的槽不能裝快駭程式。')
    expect(lendBlock(g.k, g.state, 'pc', 'm1', ['cs_blade', 'cs_guard_2', 'cs_guard_4'])).toBe('最多借 2 槽。')
    expect(lendBlock(g.k, g.state, 'pc', 'm1', ['cs_nothing'])).toBe('那一件沒有裝在你的甲板上。')
    expect(lendBlock(g.k, g.state, 'pc', 'nobody', ['cs_blade'])).toBe('nobody 不在隊伍裡。')
    const own = carryGame(true)
    expect(lendBlock(own.k, own.state, 'pc', 'm1', ['cs_blade'])).toBe('小葵自己有甲板，不用帶。')
  })
})

// ===================================================================================================================
// 二、戰鬥外對裝置快駭
// ===================================================================================================================

const OFFICE = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#.OS#', '#.2.%G1.#', '#DC.#o.o#', '######+##', '#T&$#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' },
    { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門（茶水間旁的防火門）' },
    { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '牆上的保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '主管室的辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '茶水間後面的檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '主管室的終端下方的網路孔' },
    { id: 'C1', at: [2, 3], mark: 'C', name: '主管室的控制面板' },
    { id: '$1', at: [3, 5], mark: '$', name: '檔案間的小保險箱' },
    { id: '&1', at: [2, 5], mark: '&', name: '檔案間（人質放在這裡）' },
    { id: 'C2', at: [5, 7], mark: 'C', name: '接待區的控制面板' },
    { id: 'K1', at: [7, 7], mark: 'K', name: '接待區的員工外套掛架' },
    { id: 'G1', at: [5, 2], mark: 'G', name: '主管室門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '接待櫃檯' },
    { id: 'X1', at: [1, 7], mark: 'X', name: '後門' },
    { id: 'S1', at: [7, 1], mark: 'S', name: '開放座位的監視器' }, { id: 'S2', at: [7, 5], mark: 'S', name: '接待區的監視器' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
  controls: [
    { id: 'C1', at: [2, 3], zones: ['c', 'd'], node: 'cn_back_half', devices: ['light', 'safe_lock'] },
    { id: 'C2', at: [5, 7], zones: ['a', 'b'], node: 'cn_front_half', devices: ['door', 'camera'] },
  ],
  patrols: [{ guard: 'G2', route: ['a', 'b', 'a', 'd'] }],
}
const MAP = { id: 'map_office_small', kind: 'office_small', size: [9, 9], sheets: [OFFICE] } as unknown as SpecialMapEntry
const MAP_PACK: ContentPack = { id: 'm7_hack_map', content: { special_map: [MAP] } }
/** 主控的樹階（abilities 的衍生數值 master_tier）的替身：旗標 t.master 開著是 2。 */
const MASTER: Feature = {
  id: 'm7_master',
  install(k) { k.stats.defineStat({ id: 'master_tier', owner: 'm7_master', name: '主控', base: (s) => (s.flags['t.master'] ? 2 : 0), min: 0, max: 5 }) },
}
const STRONG = { attrs: { intellect: 20 }, skills: { interface: 5 } }

function mapGame(o: { master?: boolean; seed?: number; dc?: number } = {}) {
  const t = makeGame({ seed: o.seed ?? 3, features: [exploreFeature, MASTER, TEST_COMBAT], content: [MAP_PACK], pc: STRONG as never })
  t.game.enterMap('map_office_small', { at: 'E3', ext: { dc_base: o.dc ?? 5 } })
  if (o.master !== false) commit(t.game, [{ op: 'flag', key: 't.master', value: true }])
  return t.game
}
type MG = ReturnType<typeof mapGame>
const commit = (g: MG, changes: Change[]) => g.commit({ kind: 'system', action: 'test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const stand = (g: MG, x: number, y: number) => commit(g, [{ op: 'map.at', to: { map: 'm1', sheet: 'office', x, y } }])
const alertOf = (g: MG) => meterOf(g.k, g.state, 'alert', 'm1')
const cellsOf = (g: MG) => g.state.maps.instances.m1!.sheets.office?.cells ?? {}
const extOf = (g: MG) => (g.state.maps.instances.m1!.ext ?? {}) as Rec
const result = (f: () => ReportDraft): string | null => { try { return f().outcome.result } catch { return null } }
function seedWhere(o: { dc: number }, want: string, f: (g: MG) => ReportDraft, at: [number, number]): number {
  for (let seed = 1; seed <= 300; seed++) {
    const g = mapGame({ ...o, seed })
    stand(g, at[0], at[1])
    if (result(() => f(g)) === want) return seed
  }
  throw new Error('找不到合適的種子')
}

describe('二、戰鬥外對裝置快駭（不變式 1733～1735）', () => {
  it('駭開上鎖的門：要有主控（隊上 master_tier ≥ 1），智識＋介面對 DC 基準；成功門開、不加警戒；失敗警戒 +5（不變式 1733）', () => {
    const none = mapGame({ master: false })
    stand(none, 5, 6)
    expect(() => unlock(none.k, none.state, [4, 6], 'hack' as never)).toThrow('沒有人會快駭（要有「主控」）。')

    // 破解器認 crack、特質「記得住密碼」認 unlock：駭開門的檢定兩個都帶（v0.1.9-hotfix I2）
    const tagged = mapGame({ dc: 5 })
    stand(tagged, 5, 6)
    const seen: string[][] = []
    tagged.k.stats.addCheckModifier('test', (_s, _a, ctx) => { seen.push([...ctx.tags]); return [] })
    unlock(tagged.k, tagged.state, [4, 6], 'hack' as never)
    expect(seen.some((t) => t.includes('crack') && t.includes('unlock'))).toBe(true)

    const win = seedWhere({ dc: 5 }, 'unlocked', (g) => unlock(g.k, g.state, [4, 6], 'hack' as never), [5, 6])
    const ok = mapGame({ dc: 5, seed: win })
    stand(ok, 5, 6)
    const draft = unlock(ok.k, ok.state, [4, 6], 'hack' as never)
    expect(draft.action).toBe('grid.unlock')
    expect(draft.timeline.find((b) => b.roll)!.roll).toMatchObject({ dc: 5, skill: 'interface', attr: 'intellect' })
    // 0ih：擲骰那一拍帶基本功名（核心的骰值把 0 級的加值濾掉，日誌才不會缺「擲骰：介面」）
    const rollBeat = draft.timeline.find((b) => b.roll)!
    expect(rollBeat.data).toMatchObject({ skill: 'interface' })
    expect(typeof (rollBeat.data as { skill_name?: unknown }).skill_name).toBe('string')
    ok.commit(draft)
    expect(alertOf(ok)).toBe(0)
    expect(cellsOf(ok)['4,6']).toEqual({ kind: 'door' })

    const lose = seedWhere({ dc: 60 }, 'failed', (g) => unlock(g.k, g.state, [4, 6], 'hack' as never), [5, 6])
    const bad = mapGame({ dc: 60, seed: lose })
    stand(bad, 5, 6)
    bad.commit(unlock(bad.k, bad.state, [4, 6], 'hack' as never))
    expect(alertOf(bad)).toBe(5)
    expect(cellsOf(bad)['4,6']).toBeUndefined()
  })

  it('0ik 多格走路：路上被擋下、停下來的那一步，監視器那一句也寫進這份報告', () => {
    const bad: string[] = []
    for (let x = 0; x < 9; x++) for (let y = 5; y < 9; y++) {
      const g = mapGame()
      stand(g, 7, 7)
      let r
      try { r = g.gridMove([x, y]) } catch { continue }
      if (r.status !== 'applied') continue
      const at = g.state.maps.at!
      const sum = g.state.reports.at(-1)?.outcome.summary ?? ''
      const zoneA = at.y >= 5 && at.x >= 5 && at.x <= 7 && at.y <= 7
      const steps = Number(/走了 (\d+) 格/.exec(sum)?.[1] ?? 0)
      if (zoneA && steps >= 2 && !sum.includes('監視器底下')) bad.push(`${x},${y}→${at.x},${at.y}：${sum}`)
    }
    expect(bad).toEqual([])
  })

  it('迴圈監視器：站在那支監視器的區裡；成功之後那一區走路不再加警戒（ext.looped 記 "<圖>:<區>"）；失敗警戒 +2（不變式 1734）', () => {
    const g0 = mapGame()
    stand(g0, 6, 7)
    expect(loopBlock(g0.k, g0.state, 'S1')).toBe('要站在「開放座位的監視器」拍得到的那一區。')
    expect(loopBlock(g0.k, g0.state, 'S2')).toBeNull()
    expect(loopBlock(g0.k, g0.state, 'S9')).toBe('這裡沒有這支監視器。')

    const win = seedWhere({ dc: 5 }, 'looped', (g) => loopCamera(g.k, g.state, 'S2'), [6, 7])
    const ok = mapGame({ dc: 5, seed: win })
    stand(ok, 6, 7)
    const draft = loopCamera(ok.k, ok.state, 'S2')
    expect(draft.action).toBe('explore.loop')
    ok.commit(draft)
    expect(extOf(ok).looped).toEqual(['office:a'])
    // 走進那一區：迴圈過的不再拍到你；同一個種子沒有迴圈的照樣拍到
    const seen = (g: MG): boolean => {
      expect(g.gridMove('west').status).toBe('applied')
      return JSON.stringify(g.state.reports[g.state.reports.length - 1]).includes('的監視器底下走了')
    }
    expect(seen(ok)).toBe(false)
    const plain = mapGame({ dc: 5, seed: win })
    stand(plain, 6, 7)
    expect(seen(plain)).toBe(true)
    expect(loopBlock(ok.k, ok.state, 'S2')).toBe('這支監視器已經迴圈了。')

    const lose = seedWhere({ dc: 60 }, 'failed', (g) => loopCamera(g.k, g.state, 'S2'), [6, 7])
    const bad = mapGame({ dc: 60, seed: lose })
    stand(bad, 6, 7)
    bad.commit(loopCamera(bad.k, bad.state, 'S2'))
    expect(alertOf(bad)).toBe(2)
    expect(extOf(bad).looped).toBeUndefined()
  })

  it('沒有主控的局：迴圈的原因；這一格能做的事不列（不變式 1735）', () => {
    const g = mapGame({ master: false })
    stand(g, 6, 7)
    expect(loopBlock(g.k, g.state, 'S2')).toBe('沒有人會快駭（要有「主控」）。')
  })
})
