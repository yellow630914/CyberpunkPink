// 白箱：home 註冊的條件（has_home、at_home、home_use、home_has_item、home_level、home_locked）與效果 home_take 的格式檢查、說明句與各條件組合。
// 規格：DOWNTIME 7.1（用途由房間裡的家具推出來）、7.7（在家組裝：箱子算背包的延伸）；dev/work/M5-plan.md 共同規定第 15 條（新註冊的條件都寫 describe）；
//   M5-home-furnish、M5-home-links 工單（條件的格式與 home_take 的縮成有的）。
// 做法：HOME_SETUPS.furnished（二級的家、六件家具）；對每個條件問 validate（好的壞的）、test（站在哪裡、有沒有東西）、explain（說明句）。

import { describe, expect, it } from 'vitest'
import type { Condition, GameState } from '../../src'
import { enterDraft, exitDraft, readHome, stashPutDraft, stashView } from '../../src/features/home'
import { HOME_ITEMS, HOME_RESIDENCE, HOME_SETUPS, applyEffects, giveItem, standAt, walkTo } from '../../src/testkit'
import type { Game } from '../../src/shell/game'

const ctx = (g: Game) => ({ state: g.state as GameState, stats: g.k.stats, timeRules: g.k.timeRules })
const test = (g: Game, c: Condition): boolean => g.k.conditions.test(c, ctx(g))
const explain = (g: Game, c: Condition): string | null => g.k.conditions.explain(c, ctx(g))
const valid = (g: Game, c: Record<string, unknown>): string[] => g.k.conditions.validate(c)

/** 在家裡面、置物箱裡放了 3 個 it_tw_lic 的一局 */
function stocked(): { g: Game; box: string } {
  const { game: g } = HOME_SETUPS.furnished({ noLodger: true })
  g.commit(enterDraft(g.k, g.state))
  const box = readHome(g.state).bases[HOME_RESIDENCE]!.furniture.find((f) => f.item === HOME_ITEMS.box)!
  giveItem(g, 'it_tw_lic', 3)
  walkTo(g, [box.x, box.y - 1])
  g.commit(stashPutDraft(g.k, g.state, { box: box.uid, item: 'it_tw_lic', qty: 3 }))
  return { g, box: box.uid }
}

describe('白箱 M5 home 的條件：格式（validate）', () => {
  it('每一種條件的壞欄位各擋下、說出是哪一欄；好的放行', () => {
    const { game: g } = HOME_SETUPS.furnished({ noLodger: true })
    const cases: Array<[Record<string, unknown>, RegExp | null]> = [
      [{ kind: 'has_home' }, null],
      [{ kind: 'at_home' }, null], [{ kind: 'at_home', level_min: 2, use: 'workshop', base: 'main' }, null],
      [{ kind: 'at_home', level_min: 4 }, /level_min/], [{ kind: 'at_home', level_min: -1 }, /level_min/], [{ kind: 'at_home', level_min: 1.5 }, /level_min/],
      [{ kind: 'at_home', use: 3 }, /use/], [{ kind: 'at_home', base: 3 }, /base/],
      [{ kind: 'home_use', use: 'workshop' }, null], [{ kind: 'home_use', use: 'workshop', base: 'here' }, null],
      [{ kind: 'home_use' }, /use/], [{ kind: 'home_use', use: 'x', base: 7 }, /base/],
      [{ kind: 'home_has_item', item: 'it_tw_lic' }, null], [{ kind: 'home_has_item', item: 'it_tw_lic', qty: 2, base: 'main' }, null],
      [{ kind: 'home_has_item' }, /item/], [{ kind: 'home_has_item', item: 'x', qty: 0 }, /qty/], [{ kind: 'home_has_item', item: 'x', qty: 1.5 }, /qty/], [{ kind: 'home_has_item', item: 'x', base: [] }, /base/],
      [{ kind: 'home_level' }, null], [{ kind: 'home_level', min: 1, max: 3 }, null],
      [{ kind: 'home_level', min: 4 }, /min/], [{ kind: 'home_level', max: -1 }, /max/],
      [{ kind: 'home_locked' }, null],
    ]
    for (const [c, re] of cases) {
      const p = valid(g, c)
      if (re === null) expect(p, JSON.stringify(c)).toEqual([])
      else expect(p.some((m) => re.test(m)), `${JSON.stringify(c)} → ${p.join('｜')}`).toBe(true)
    }
  })
})

describe('白箱 M5 home 的條件：成立與說明句（DOWNTIME 7.1、7.7）', () => {
  it('has_home 與 home_level：有家、等級的上下限（含邊界）；沒有家時全部不成立', () => {
    const { game: g } = HOME_SETUPS.furnished({ noLodger: true })
    expect(test(g, { kind: 'has_home' })).toBe(true)
    expect(test(g, { kind: 'home_level' })).toBe(true)
    expect(test(g, { kind: 'home_level', min: 2 })).toBe(true)
    expect(test(g, { kind: 'home_level', min: 3 })).toBe(false)
    expect(test(g, { kind: 'home_level', max: 2 })).toBe(true)
    expect(test(g, { kind: 'home_level', max: 1 })).toBe(false)
    expect(test(g, { kind: 'home_level', min: 1, max: 2 })).toBe(true)
    expect(explain(g, { kind: 'home_level', min: 3 })).toBe('家要在 3 級以上')
    expect(explain(g, { kind: 'home_level', max: 1 })).toBe('家要在 1 級以下')
    expect(explain(g, { kind: 'home_level', min: 3, max: 3 })).toBe('家要在 3～3 級')
    // 沒有家
    const none = HOME_SETUPS.furnished({ noLodger: true }).game
    none.state.ext.home = {}
    expect(test(none, { kind: 'has_home' })).toBe(false)
    expect(test(none, { kind: 'home_level' })).toBe(false)
    expect(test(none, { kind: 'home_use', use: 'workshop' })).toBe(false)
    expect(test(none, { kind: 'home_has_item', item: 'it_tw_lic' })).toBe(false)
    expect(explain(none, { kind: 'home_level' })).toBe('要有自己的家')
  })

  it('at_home：站在家門口（街上）成立、站在別處不成立；level_min、use、base（main、別的 id）各自的組合', () => {
    const { game: g } = HOME_SETUPS.furnished({ noLodger: true })
    // furnished 的人站在家門口（街上）
    expect(test(g, { kind: 'at_home' })).toBe(true)
    expect(test(g, { kind: 'at_home', base: 'main' })).toBe(true)
    expect(test(g, { kind: 'at_home', base: HOME_RESIDENCE })).toBe(true)
    expect(test(g, { kind: 'at_home', base: 'r_other' })).toBe(false)
    expect(test(g, { kind: 'at_home', level_min: 2 })).toBe(true)
    expect(test(g, { kind: 'at_home', level_min: 3 })).toBe(false)
    expect(test(g, { kind: 'at_home', use: 'workshop' })).toBe(true)
    expect(test(g, { kind: 'at_home', use: 'garage' })).toBe(false)
    expect(test(g, { kind: 'at_home', level_min: 2, use: 'workshop' })).toBe(true)
    expect(explain(g, { kind: 'at_home', base: 'main', level_min: 3 })).toBe('要在自己的家（3 級以上）')
    expect(explain(g, { kind: 'at_home', use: 'garage' })).toContain('而且有一間房是')
    expect(explain(g, { kind: 'at_home', level_min: 3 })).toBe('要在自己的住處（3 級以上）')
    standAt(g, 'tw_tower', 'F1')
    expect(test(g, { kind: 'at_home' })).toBe(false)
    expect(explain(g, { kind: 'at_home' })).toBe('要在自己的住處')
  })

  it('home_use：不問人在不在；預設是家、here 是人所在的那一處（不在任何一處時退回家）', () => {
    const { game: g } = HOME_SETUPS.furnished({ noLodger: true })
    expect(test(g, { kind: 'home_use', use: 'workshop' })).toBe(true)
    expect(test(g, { kind: 'home_use', use: 'garage' })).toBe(false)
    expect(test(g, { kind: 'home_use', use: 'workshop', base: HOME_RESIDENCE })).toBe(true)
    expect(test(g, { kind: 'home_use', use: 'workshop', base: 'here' })).toBe(true)
    standAt(g, 'tw_tower', 'F1')
    expect(test(g, { kind: 'home_use', use: 'workshop' })).toBe(true) // 遠端也問得了
    // 'here' 站在別處時退回家（condBase 的註解：沒有就是家）
    expect(test(g, { kind: 'home_use', use: 'workshop', base: 'here' })).toBe(true)
    expect(test(g, { kind: 'home_use', use: 'garage', base: 'here' })).toBe(false)
    expect(explain(g, { kind: 'home_use', use: 'garage' })).toContain('家要有一間房是')
    expect(explain(g, { kind: 'home_use', use: 'garage', base: 'here' })).toContain('這個住處要有一間房是')
  })

  it('home_has_item：預設是人所在的那一處（不在家時退回家）；數量到門檻成立；暗格與別的箱子合計；說明句有數量', () => {
    const { g } = stocked()
    expect(test(g, { kind: 'home_has_item', item: 'it_tw_lic' })).toBe(true)
    expect(test(g, { kind: 'home_has_item', item: 'it_tw_lic', qty: 3 })).toBe(true)
    expect(test(g, { kind: 'home_has_item', item: 'it_tw_lic', qty: 4 })).toBe(false)
    expect(test(g, { kind: 'home_has_item', item: 'it_tw_cloud' })).toBe(false)
    expect(test(g, { kind: 'home_has_item', item: 'it_tw_lic', base: 'main' })).toBe(true)
    expect(test(g, { kind: 'home_has_item', item: 'it_tw_lic', base: 'nope' })).toBe(false)
    expect(explain(g, { kind: 'home_has_item', item: 'it_tw_lic', qty: 4 })).toBe('箱子裡要有it_tw_lic ×4')
    expect(explain(g, { kind: 'home_has_item', item: 'it_tw_cloud' })).toBe('箱子裡要有it_tw_cloud')
    // 出門之後預設的「這一處」是家（沒有站在任何一處上時退回家）
    walkTo(g, 'E1')
    g.commit(exitDraft(g.k, g.state))
    standAt(g, 'tw_tower', 'F1')
    expect(test(g, { kind: 'home_has_item', item: 'it_tw_lic' })).toBe(true)
    expect(test(g, { kind: 'home_has_item', item: 'it_tw_lic', base: 'here' })).toBe(true) // 'here' 站在別處時退回家
  })

  it('home_locked：人所在的那一處門鎖被換掉了才成立；at_home 照樣成立', () => {
    const { game: g } = HOME_SETUPS.furnished({ noLodger: true })
    expect(test(g, { kind: 'home_locked' })).toBe(false)
    ;(g.state.ext.home as { bases: Record<string, { locked: boolean }> }).bases[HOME_RESIDENCE]!.locked = true
    expect(test(g, { kind: 'home_locked' })).toBe(true)
    expect(test(g, { kind: 'at_home' })).toBe(true)
    expect(explain(g, { kind: 'home_locked' })).toBeNull() // 成立就沒有原因
    ;(g.state.ext.home as { bases: Record<string, { locked: boolean }> }).bases[HOME_RESIDENCE]!.locked = false
    expect(explain(g, { kind: 'home_locked' })).toBe('住處的門鎖要是開著的')
  })
})

describe('白箱 M5 home_take：從箱子拿走（M5-home-links；縮成有的）', () => {
  const take = (g: Game, fx: Record<string, unknown>) => applyEffects(g, [{ kind: 'home_take', ...fx }])
  const lic = (g: Game): number => stashView(g.k, g.state)!.boxes.reduce((n, b) => n + b.stacks.filter((s) => s.item === 'it_tw_lic').reduce((m, s) => m + s.qty, 0), 0)

  it('格式：不認得的欄位、沒有 item 與 uid、qty 不是 1 以上的整數、uid 不是字串各擋下', () => {
    const { g } = stocked()
    for (const [fx, re] of [[{ item: 'it_tw_lic', qty: 1, nope: 1 }, /nope/], [{ qty: 1 }, /item/], [{ item: 'it_tw_lic' }, /qty/], [{ item: 'it_tw_lic', qty: 0 }, /qty/], [{ item: 'it_tw_lic', qty: 1.5 }, /qty/], [{ uid: 3, qty: 1 }, /uid/]] as Array<[Record<string, unknown>, RegExp]>) {
      const r = take(g, fx)
      expect(r.errors.some((m) => re.test(m)), `${JSON.stringify(fx)} → ${r.errors.join('｜')}`).toBe(true)
    }
    expect(lic(g)).toBe(3)
  })

  it('拿得夠：照數量扣；拿不夠：縮成有的並說明；一個都沒有：這一筆沒有算（不是錯）；扣光之後箱子的格子清掉', () => {
    const { g } = stocked()
    expect(take(g, { item: 'it_tw_lic', qty: 2 }).errors).toEqual([])
    expect(lic(g)).toBe(1)
    const r = applyEffects(g, [{ kind: 'home_take', item: 'it_tw_lic', qty: 5 }])
    expect(r.errors).toEqual([])
    expect(lic(g)).toBe(0)
    expect(Object.values(readHome(g.state).bases[HOME_RESIDENCE]!.stash).flat().filter((s) => s.id === 'it_tw_lic')).toEqual([])
    // 一個都沒有了
    const again = take(g, { item: 'it_tw_lic', qty: 1 })
    expect(again.errors).toEqual([])
    expect(lic(g)).toBe(0)
  })

  it('沒有家時拿東西：不丟錯、沒有任何變更', () => {
    const { game: g } = HOME_SETUPS.furnished({ noLodger: true })
    g.state.ext.home = {}
    const before = JSON.stringify(g.state.ext.home)
    expect(take(g, { item: 'it_tw_lic', qty: 1 }).errors).toEqual([])
    expect(JSON.stringify(g.state.ext.home)).toBe(before)
  })
})
