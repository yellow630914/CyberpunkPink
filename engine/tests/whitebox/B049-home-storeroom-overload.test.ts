// B049（cpp-tester-whitebox，M5 白箱）：倉庫的容量加成跟著另一個箱子被收走，裝滿的箱子變成超載（15／12）。
// 重現：tests/whitebox/fixtures/B049-home-storeroom-overload.json；報告：dev/bugs/B049-home-storeroom-overload.md。
// 使用者 2026-12-03 裁決（DOWNTIME 7.7「容量變小不擋玩家」、7.13 寄放處）：不擋、不丟、不退回，多出來的（從最後放進去的種類起）自動進寄放處。
// M5 收尾修正批（丙組）：原本的 it.fails 換成新行為的 it；完整的寄放處測試在 tests/features/M5-home-depot.test.ts。

import { describe, expect, it } from 'vitest'
import { ActionBlocked } from '../../src'
import { enterDraft, pickUpDraft, placeDraft, readHome, setRoomUseDraft, stashPutDraft, stashView } from '../../src/features/home'
import { HOME_ITEMS, HOME_RESIDENCE, HOME_SETUPS, giveItem, walkTo } from '../../src/testkit'

function setup(fill: boolean) {
  const { game: g } = HOME_SETUPS.furnished({ noLodger: true, bare: true })
  const kinds = g.k.content.list('item').map((i) => i.id).filter((id) => !Object.values(HOME_ITEMS).includes(id as never)).slice(0, 40)
  for (const id of kinds) giveItem(g, id, 1)
  giveItem(g, HOME_ITEMS.box, 2)
  g.commit(enterDraft(g.k, g.state))
  g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.box, x: 1, y: 1, rot: 0 }))
  g.commit(placeDraft(g.k, g.state, { item: HOME_ITEMS.box, x: 3, y: 1, rot: 0 }))
  const [box, other] = readHome(g.state).bases[HOME_RESIDENCE]!.furniture
  g.commit(setRoomUseDraft(g.k, g.state, 'a', 'storeroom'))
  walkTo(g, [box!.x, box!.y + 1])
  const row = () => stashView(g.k, g.state)!.boxes.find((x) => x.id === box!.uid)!
  const n = fill ? kinds.length : 3
  for (const id of kinds.slice(0, n)) { try { g.commit(stashPutDraft(g.k, g.state, { box: box!.uid, item: id, qty: 1 })) } catch (e) { if (!(e instanceof ActionBlocked)) throw e } }
  return { g, box: box!, other: other!, row }
}

describe('B049：倉庫加成消失時的箱子容量', () => {
  it('裝滿倉庫加成的箱子之後收走另一個箱子：不擋，第一個箱子沒有超載（used <= capacity），多出來的進寄放處', () => {
    const { g, other, row } = setup(true)
    expect(row().used).toBe(row().capacity)
    expect(row().capacity).toBeGreaterThan(12)
    const all = row().stacks.map((s) => s.item)
    g.commit(pickUpDraft(g.k, g.state, other.uid))
    expect(row().used).toBeLessThanOrEqual(row().capacity)
    expect(row().capacity).toBe(12)
    // 從最後放進去的種類起拿出來，一種都沒有丟
    const depot = readHome(g.state).depot.stacks.map((s) => s.id)
    expect(depot.length).toBeGreaterThan(0)
    expect([...row().stacks.map((s) => s.item), ...depot].sort()).toEqual([...all].sort())
    expect(depot).toEqual(all.slice(12))
  })

  it('對照：只裝了 3 種時收走另一個箱子沒事（容量掉回 12 還裝得下），寄放處是空的', () => {
    const { g, other, row } = setup(false)
    g.commit(pickUpDraft(g.k, g.state, other.uid))
    expect(row().used).toBeLessThanOrEqual(row().capacity)
    expect(row().capacity).toBe(12)
    expect(readHome(g.state).depot.stacks).toEqual([])
  })
})
