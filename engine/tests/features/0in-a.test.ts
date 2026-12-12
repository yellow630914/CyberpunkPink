// 0in A 半（batch9 返工的引擎與資料）：正式包上的驗收。
// ①群落與無燈海居民的門要列一個灰掉的「敲門」寫原因；②入港廣場往商店街不被接駁船攔走；⑤阿蓮休息時接案頁擋下並寫營業時間；
// 戰鬥僵持提示；網內節點打完就不再列開戰；戰敗已拿走的錢不再寫「最多拿」；牆報；計程車表同一站只列一次；
// 暖流（沒有部位的道具）算碰到彼此；交涉過了的代勞不硬開打；成人道具的貿易類別；重量四捨五入。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, clone } from '../../src'
import { gridView } from '../../src/core'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { arrive } from '../../src/features/world'
import { diveChange } from '../../src/features/dive'
import { board, fixersHere } from '../../src/features/fixer'
import { combatFeature } from '../../src/features/combat'
import { STALL_HINT_AT, STALL_TAG } from '../../src/features/combat/stall'
import { transitView } from '../../src/features/transit'
import { stockFacts } from '../../src/features/gear'
import { tradeCategoryOf, categoryName } from '../../src/features/trade'
import { arena, duel, foe, one } from '../helpers/battle'

vi.setConfig({ testTimeout: 280_000 })
type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game, over: Partial<CreationDraft> = {}): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}), ...over,
  } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(seed: number, over: Partial<CreationDraft> = {}): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g, over)) })
  clearEvents(g)
  return g
}


function diveInto(g: Game, block: string, from: string, exit: string): void {
  g.k.changes.applyAll(g.state, [diveChange({ since: 0, body: { location: clone(g.state.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'own' })])
  g.state.location = { ...g.state.location, district: 'inner_sea', block: from } as never
  g.commit(arrive(g.k, g.state, block, exit))
  clearEvents(g)
}

describe('0in ②：入港廣場往商店街不被接駁船攔走', () => {
  it('從接駁船口（E9）走去往商店街（E2）：路上踩過的接駁船口不上船，到了商店街', () => {
    const g = formalGame(5)
    diveInto(g, 'b_avenue_port', 'b_avenue_shops', 'E9')
    const r = g.gridMove([12, 3])
    expect(r.status).not.toBe('blocked')
    expect(g.state.location.block).toBe('b_avenue_shops')
    expect(gridView(g.k, g.state)).not.toBeNull()
  })
})

describe('0in ⑤：阿蓮休息時接案頁擋下並寫營業時間', () => {
  const at = (g: Game, hour: number): void => {
    g.state.time = { ...g.state.time, hour, minute: 0 }
    g.state.location = { ...g.state.location, district: 'hive', block: 'b_hive_atrium', facility: 'F1' } as never
  }
  it('15:00～19:00（下午）關門：fixersHere 與 board 都不開，原因寫「現在沒有開」與營業時間', () => {
    const g = formalGame(7)
    at(g, 16)
    const here = fixersHere(g.k, g.state).find((f) => f.id === 'fx_alian')!
    expect(here.open).toBe(false)
    expect(here.reason).toMatch(/阿蓮雜貨現在沒有開。營業時間：19:00～15:00/)
    const b = board(g.k, g.state, 'fx_alian')
    expect(b.open).toBe(false)
    expect(b.offers).toEqual([])
    expect(b.reason).toBe(here.reason)
  })
  it('上午開著：原因不是營業時間', () => {
    const g = formalGame(7)
    at(g, 10)
    expect(board(g.k, g.state, 'fx_alian').reason ?? '').not.toMatch(/營業時間/)
  })
})

describe('0in：打不下去的戰鬥提示', () => {
  it(`連著 ${STALL_HINT_AT} 輪戰場沒有任何變化，戰鬥紀錄寫一行提示（不替玩家結束戰鬥）；有變化就重算`, () => {
    const x = arena(duel([one({ weapon: 'pistol' })], [foe('elite')]), [combatFeature])
    const run = x.run([])
    const say = (round: number): void => { x.k.battle.emit('round.start', { run, round }) }
    const stalls = (): number => run.beats.filter((b) => b.tag === STALL_TAG).length
    // 開打時（setupBattle）已經記過第 1 輪的戰場；之後每一輪看到一樣的就累計一輪
    for (let i = 2; i < 2 + STALL_HINT_AT - 1; i++) say(i)
    expect(stalls()).toBe(0)
    say(2 + STALL_HINT_AT - 1)
    expect(stalls()).toBe(1)
    expect(run.beats.find((b) => b.tag === STALL_TAG)!.text).toMatch(/沒有任何進展.*投降.*拔線.*脫離/)
    x.foe(1).hp!.now -= 1
    say(20)
    say(21)
    expect(stalls()).toBe(1)
  })
})

describe('0in ③⑥：牆報、計程車表、貿易類別、重量', () => {
  const blocks = (id: string): Rec => (Array.isArray(FORMAL.content.block) ? FORMAL.content.block.find((b) => b.id === id)! : (FORMAL.content.block as any)[id])
  it('暗礁的牆報與入港廣場的牆報廣場都是 notice_board（站上去才列得出看牆報）', () => {
    expect(blocks('b_reef_whalefall').facilities.F5).toMatchObject({ name: '暗礁的牆報', type: 'notice_board' })
    expect(blocks('b_avenue_port').facilities.F1).toMatchObject({ name: '牆報廣場', type: 'notice_board' })
  })
  it('計程車表：同一塊街區的同名車站（冠冕中央的兩個月台）只列一次', () => {
    const g = formalGame(3)
    const d = transitView(g.k, g.state).taxi.destinations
    const seen = new Set<string>()
    for (const x of d) {
      const key = `${x.block}|${x.name}`
      expect(seen.has(key), key).toBe(false)
      seen.add(key)
    }
    const crown = d.filter((x) => x.name === '冠冕中央')
    expect(crown).toHaveLength(1)
    expect(crown[0]!.kinds.length).toBeGreaterThan(0)
  })
  it('成人道具有自己的貿易類別（價差那一行不再寫「日用」）', () => {
    const g = formalGame(3)
    const oil = g.k.content.get<any>('item', 'it_toy_massage_oil')!
    expect(categoryName(g.k, tradeCategoryOf(g.k, oil))).toBe('成人道具')
  })
  it('蜜月・半糖的原廠成品重量沒有浮點誤差', () => {
    const g = formalGame(3)
    const w = stockFacts(g.k, g.state, 'cyb_honeymoon_halfsugar').product!.weight
    expect(Math.round(w * 100) / 100).toBe(w)
    expect(String(w).length).toBeLessThanOrEqual(6)
  })
})
