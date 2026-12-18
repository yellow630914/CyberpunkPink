// 驗收測試：dev/work/0km-FU2-net.md（cpp-feature）。內海的戰鬥讀道具用法改經核心的 itemUseFor，腳本也能只寫分層的 use。
// 規格：dev/adr/0128 第一節；docs/systems/DATA.md 7.9 節「道具在戰鬥中的用法」。
// 做完之後：features/netcombat/actions.ts 的 scriptsOf 讀 itemUseFor（腳本與快取格裡的消耗品都用這個戰場的那一份）；
//   features/gear/battle.ts 的 quickFor 在內海帶「用得了而且明寫給這個戰場」的（use.net 那一層有寫，或 use.modes 含這個戰場）；
//   features/deck 暫時擋只寫分層腳本的檢查拿掉了。不變式 3957–3959（dev/invariants.md）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleTarget, BattleUnit, Kernel } from '../../src'
import type { ItemEntry } from '../../src'
import { itemUseFor, performAction, readyFeatures } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { quickFor } from '../../src/features/gear'
import { laceUnit, netAvatar } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { arena, netDuel } from '../helpers/battle'

type Rec = Record<string, unknown>

const item = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'consumable', grade: 1, size: 0, legal: 'free', ...more })
const ITEMS = [
  // 只寫分層的腳本：內海對一個敵人掛標記（1 點），現實對自己補血（2 點）
  item('it_fu2_script', '分層腳本', { tags: ['script'], use: { net: { ap: 1, target: 'foe', effects: [{ op: 'status', status: 'marked' }] }, meat: { ap: 2, target: 'self', effects: [{ op: 'heal', amount: 2 }] } } }),
  // 一般的消耗品：use 本身是現實那一半（modes: meat），內海那一半寫在 use.net
  item('it_fu2_patch', '兩用貼片', { use: { ap: 1, target: 'self', modes: ['meat'], effects: [{ op: 'heal', amount: 1 }], net: { ap: 1, target: 'foe', effects: [{ op: 'status', status: 'marked' }] } } }),
  // 只寫分層、兩邊都有
  item('it_fu2_dual', '雙層貼片', { use: { meat: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 1 }] }, net: { ap: 1, target: 'foe', effects: [{ op: 'status', status: 'marked' }] } } }),
  // 只寫現實那一層；沒寫 modes 的一般道具（內海照舊不帶）
  item('it_fu2_meat', '現實貼片', { use: { meat: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 1 }] } } }),
  item('it_fu2_plain', '止痛貼', { use: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 1 }] } }),
]

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, unknown> }

/** 規則包、正式包（規則表指到包裡的勢力、敵人），再疊上這份測試的道具；行動由全部的功能裝（和 0el-consumable-use 一樣）。 */
function load(k: Kernel): void {
  k.content.loadPack({ id: 'rules', content: RULES_PACK.content } as never)
  k.content.loadPack({ id: 'formal', content: FORMAL.content } as never)
  k.content.loadPack({ id: 'fu2_net_items', content: { item: ITEMS } } as never)
  readyFeatures(k)
}
const AP = { now: 9, max: 9, regen: 3 }
const net = (quick: Array<{ item: string; qty: number }>): Arena => arena(netDuel([netAvatar(0, 1, { ap: AP, quick })], [laceUnit(), laceUnit()]), allFeatures(), load)
const pickItems = (a: Arena, u: BattleUnit) => (a.k.battle.getAction('net_script')!.picks!(a.run(), u).find((p) => p.key === 'item')?.options ?? []).map((o) => o.value)

describe('0km-FU2-net：內海的戰鬥讀 itemUseFor', () => {
  it('只寫分層的腳本載得進來（deck 的暫時檢查拿掉了）', () => {
    expect(() => net([])).not.toThrow()
  })

  it('只寫分層的腳本：內海的「腳本」列得出來、目標照 use.net（對一個敵人）、用了照 use.net 花 1 點掛標記', () => {
    const a = net([{ item: 'it_fu2_script', qty: 1 }])
    const u = a.ally(1)
    expect(pickItems(a, u)).toContain('it_fu2_script')
    const def = a.k.battle.getAction('net_script')!
    const opts = def.targets!(a.run(), u)
    const foeOpt = opts.find((t) => 'unit' in t.target && t.target.unit === a.foe(1).id)
    expect(foeOpt?.blocks ?? ['沒有這個目標']).toEqual([])
    const before = u.ap.now
    const target: BattleTarget = { unit: a.foe(1).id }
    performAction(a.run([...Array(60).fill(10)]), u, def, target, { action: 'net_script', target, pick: { item: 'it_fu2_script' } })
    expect(a.foe(1).statuses.map((s) => s.id)).toContain('marked')
    expect(before - u.ap.now).toBe(1)
    expect(u.quick.find((q) => q.item === 'it_fu2_script')?.qty ?? 0).toBe(0)
  })

  it('挑選的提示 hint.target 是內海那一份的目標', () => {
    const a = net([{ item: 'it_fu2_script', qty: 1 }])
    const u = a.ally(1)
    const opt = (a.k.battle.getAction('net_script')!.picks!(a.run(), u).find((p) => p.key === 'item')?.options ?? []).find((o) => o.value === 'it_fu2_script')
    expect(opt?.hint).toMatchObject({ target: 'foe' })
  })

  it('gear 的 quickFor：內海帶有 use.net 那一層的（或 use 本身 modes 含 net 的）；只寫現實那一層的、沒寫 modes 的一般道具照舊不帶', () => {
    const a = net([])
    const quick = ['it_fu2_patch', 'it_fu2_dual', 'it_fu2_meat', 'it_fu2_plain'].map((id) => ({ item: id, qty: 1 }))
    expect(quickFor(a.k, quick, 'net').map((q) => q.item)).toEqual(['it_fu2_patch', 'it_fu2_dual'])
    // 現實照舊整份帶
    expect(quickFor(a.k, quick, 'meat').map((q) => q.item)).toEqual(['it_fu2_patch', 'it_fu2_dual', 'it_fu2_meat', 'it_fu2_plain'])
  })

  it('一般消耗品帶進內海之後，內海的「腳本」照 use.net 用', () => {
    const a = net([{ item: 'it_fu2_patch', qty: 1 }])
    const u = a.ally(1)
    expect(pickItems(a, u)).toContain('it_fu2_patch')
    const def = a.k.battle.getAction('net_script')!
    const target: BattleTarget = { unit: a.foe(1).id }
    performAction(a.run([...Array(60).fill(10)]), u, def, target, { action: 'net_script', target, pick: { item: 'it_fu2_patch' } })
    expect(a.foe(1).statuses.map((s) => s.id)).toContain('marked')
  })

  it('正式包的干擾彈寫成 { meat, net }：內海的「腳本」用 net 那一半（net.jam），現實用 meat 那一半（要有 quickhack）；快取格不從 gear 帶（甲板帶）', () => {
    const a = net([{ item: 'it_script_jammer_1', qty: 1 }])
    const e = a.k.content.get<ItemEntry>('item', 'it_script_jammer_1')!
    expect(Object.keys(e.use as object).sort()).toEqual(['meat', 'net'])
    expect(itemUseFor(a.k.content, e, 'net')?.effects.map((x) => x.op)).toEqual(['check', 'net.jam'])
    expect(itemUseFor(a.k.content, e, 'meat')).toMatchObject({ tag_required: 'quickhack', target: 'foe' })
    expect(pickItems(a, a.ally(1))).toContain('it_script_jammer_1')
    expect(quickFor(a.k, [{ item: 'it_script_jammer_1', qty: 1 }], 'net')).toEqual([])
  })
})
