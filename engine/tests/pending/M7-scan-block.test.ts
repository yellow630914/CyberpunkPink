// 驗收測試：dev/work/M7-scan-block.md（cpp-feature）。掃描認得 ITEMS 第 9 節的防掃描寫法：數字 stats.scan_block 與特性 scan_immune。
// 規格：EQUIPMENT 6.3 節（帶防掃描特性的零件掃不到；生體件本身掃不到；一件東西只要有一個掃得到的零件就整件掃得到）；ITEMS 第 9 節的屬性對照（防掃描 → scan_block、掃不到 → scan_immune）；
// dev/adr/0065 第三節（核心的 partUnscannable）。
// 現況：features/gear/numbers.ts 的 scanFinds 與 features/cyberware/lock.ts 的 scanAnswer 只認 traits 的 scan_proof；總包裡帶防掃描的零件寫的是 stats.scan_block（10 件），引擎照樣掃得到。
// 做完搬到 engine/tests/features/M7-scan-block.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, ItemStack } from '../../src'
import { createKernel } from '../../src'
import { scanAnswer } from '../../src/features/cyberware'
import { gearFeature, scanFinds } from '../../src/features/gear'
import { makeGame, makeState } from '../../src/testkit'

type Rec = Record<string, unknown>

const part = (id: string, type: string, more: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'b', grade: 1, price: 0, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...more })
const PARTS = [
  part('pt_block_frame', 'frame', { stats: { scan_block: 1 } }),
  part('pt_immune_blade', 'blade', { traits: ['scan_immune'] }),
  part('pt_proof_blade', 'blade', { traits: ['scan_proof'] }),
  part('pt_steel_frame', 'frame'),
  part('pt_zero_frame', 'frame', { stats: { scan_block: 0 } }),
]

// ---- gear：攜帶格的武器 ----

const weaponBp = (id: string, more: Rec = {}): Rec => ({ id, kind: 'weapon', name: id, desc: `${id}。`, brand: 'b', grade: 1, legal: 'free', price: 0, size: 2, weight: 1, require: [], optional: [], class: 'claw', carry: 'melee', ...more })
const GEAR_PACK: ContentPack = {
  id: 'scan_block_gear',
  content: {
    skill: [{ id: 'brawl', name: 'brawl', attr: 'body', desc: 'brawl。' }],
    weapon_class: [{ id: 'claw', name: '爪', dice: 3, type: 'physical', range: [1, 1], cover_mult: 0, pierce: 1, traits: ['melee'], attr: 'body', skill: 'brawl' }],
    blueprint: [weaponBp('bp_claw')],
    part: PARTS,
  } as never,
}

function carrying(parts: Rec) {
  const k = createKernel([gearFeature])
  k.content.loadPack(GEAR_PACK)
  const state = makeState()
  state.inventory = [{ id: 'bp_claw', qty: 1, data: { uid: 'c1', parts } } as ItemStack]
  state.actors.pc!.ext.gear = { worn: {}, acc: {}, carry: { melee: 'c1' }, quick: [], coat: 'closed' }
  return { k, state }
}

describe('M7-scan-block：攜帶的武器（gear 的 scanFinds）', () => {
  it('每個零件都帶防掃描（scan_block 大於 0、scan_immune、scan_proof）：任何強度都掃不到', () => {
    const { k, state } = carrying({ blade: 'pt_immune_blade', frame: 'pt_block_frame' })
    expect(scanFinds(k, state, 'pc', 3)).toEqual([])
    const b = carrying({ blade: 'pt_proof_blade', frame: 'pt_block_frame' })
    expect(scanFinds(b.k, b.state, 'pc', 3)).toEqual([])
  })

  it('對照：有一個零件沒帶（或 scan_block 是 0）就整件掃得到', () => {
    const a = carrying({ blade: 'pt_immune_blade', frame: 'pt_steel_frame' })
    expect(scanFinds(a.k, a.state, 'pc', 3)).toEqual(['c1'])
    const b = carrying({ blade: 'pt_immune_blade', frame: 'pt_zero_frame' })
    expect(scanFinds(b.k, b.state, 'pc', 3)).toEqual(['c1'])
  })
})

// ---- cyberware：裝在身上的義體（掃橋的 scan.person 回答） ----

const cyberBp = (id: string): Rec => ({
  id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'b', grade: 1, legal: 'register', price: 900, slot: 'arm', invasiveness: 'invasive', sink_cost: 3,
  require: [{ type: 'frame' }, { type: 'blade' }], optional: [],
})
const CYBER_PACK: ContentPack = { id: 'scan_block_cyber', content: { part: PARTS, blueprint: [cyberBp('bp_arm_scan')] } as never }
const piece = (uid: string, slot: string, parts: Rec): Rec => ({ uid, bp: 'bp_arm_scan', kind_of: 'blueprint', slot, parts, sink: 3, at: 0 })

describe('M7-scan-block：身上的義體（cyberware 的 scanAnswer）', () => {
  it('每個零件都帶防掃描的那一件不列；有一個沒帶的照列', () => {
    const g = makeGame({ content: [CYBER_PACK] }).game
    g.state.actors.pc!.ext.cyber = {
      pieces: [
        piece('x1', 'arm_l', { frame: 'pt_block_frame', blade: 'pt_immune_blade' }),
        piece('x2', 'arm_r', { frame: 'pt_steel_frame', blade: 'pt_immune_blade' }),
      ],
    }
    const answer = scanAnswer(g.k, g.state, 'pc')
    expect(answer?.cyber?.items.map((i) => i.uid)).toEqual(['x2'])
  })
})
