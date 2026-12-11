// 不變式 3197（dev/work/0ct-followup.md 第三節）。
// 0ct 後續 2：潛入中能做什麼（CYBERSPACE 2.1、2.3 節「能做什麼」；dev/work/0ct-followup.md 第 2 節）。
// 逐條對 DIVE_ALLOW／DIVE_NET_ONLY：走動、進區、戰鬥、逛、買、玩（迷宮、事件、場景）、改化身與染色、接牆報上的貼文。
// 這一批新放行的只有接牆報貼文（commit:quest.start，只在腳下是網內時；能不能接由 quest 自己擋：要站在牆報板前）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game, clone } from '../../src'
import type { GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { DIVE_ALLOW, DIVE_NET_ONLY, diveChange, inNet } from '../../src/features/dive'
import { acceptPost, onBoard } from '../../src/features/quest'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
})

/** 潛入中、腳下是這一塊街區的狀態（身體躺在現實的潛艙店）。 */
function diving(block: string): GameState {
  const st = clone(g.state)
  const b = list('block').find((x) => x.id === block)!
  g.k.changes.applyAll(st, [diveChange({ since: 0, body: { location: clone(st.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'own' })])
  st.location = { ...st.location, district: b.district, block } as GameState['location']
  return st
}
const doing = (st: GameState, d: string): string | null => g.k.activity.blockOf(st, d)

describe('潛入中能做什麼', () => {
  it('2.1 潛入：在內海裡走動、進任何區、戰鬥——腳下是網內的街區都放行', () => {
    const st = diving('b_avenue_shops')
    expect(inNet(g.k, st)).toBe(true)
    for (const d of ['grid.move', 'commit:grid.use', 'commit:world.move', 'commit:world.travel', 'netrun.start', 'commit:netrun.use', 'battle.start', 'commit:battle.act']) {
      expect(doing(st, d), d).toBeNull()
    }
  })

  it('2.3 訪客：逛、買、玩——買（trade）、搭話（npc）、迷宮與事件、場景、改化身、染色都放行', () => {
    const st = diving('b_avenue_shops')
    for (const d of ['commit:trade.checkout', 'commit:npc.talk', 'commit:maze.enter', 'event.start', 'commit:event.choose', 'scene.start', 'commit:deck.avatar', 'commit:deck.skin', 'commit:gear.dye']) {
      expect(doing(st, d), d).toBeNull()
    }
  })

  it('接牆報上的貼文（commit:quest.start）：腳下是網內放行；腳下是現實的街仍擋（先登出）', () => {
    expect(DIVE_NET_ONLY).toContain('commit:quest.start')
    expect(DIVE_ALLOW).not.toContain('commit:quest.start')
    expect(doing(diving('b_avenue_port'), 'commit:quest.start')).toBeNull()
    // 大街・入港廣場的牆報廣場（F1，notice_board）：資料包的 notice_board 還沒有 board: true（牆報板要資料寫），這裡用同一包加上那一個欄位
    const gb = new Game({
      features: allFeatures(),
      content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: { ...C, facility_type: list('facility_type').map((t) => (t.id === 'notice_board' ? { ...t, board: true } : t)) } }] as never,
      strict: true, ai: { ai: 0 },
    } as never)
    const board = clone(gb.state)
    gb.k.changes.applyAll(board, [diveChange({ since: 0, body: { location: clone(board.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'own' })])
    board.location = { ...board.location, district: 'inner_sea', block: 'b_avenue_port', facility: 'F1' } as GameState['location']
    expect(onBoard(gb.k, board)).toBe(true)
    let why = ''
    try { acceptPost(gb.k, board, 'no_such_quest') } catch (e) { why = String((e as Error).message) }
    expect(why).not.toBe('')
    expect(why).not.toMatch(/先登出/)
    const real = list('district').find((d) => d.net !== true)!.blocks[0] as string
    const st = diving(real)
    expect(inNet(g.k, st)).toBe(false)
    expect(doing(st, 'commit:quest.start')).toMatch(/先登出/)
    expect(doing(st, 'commit:trade.checkout')).toMatch(/先登出/)
  })

  it('只放行「接」：任務線其他的動作（推進、結算）、休息、睡覺、現實的設施仍擋', () => {
    const st = diving('b_avenue_port')
    for (const d of ['commit:quest.settle', 'commit:quest.advance', 'commit:rest.sleep', 'commit:home.stash', 'commit:medical.aid']) {
      expect(doing(st, d), d).toMatch(/先登出/)
    }
  })

  it('沒有潛入的時候不擋', () => {
    expect(doing(clone(g.state), 'commit:quest.start')).toBeNull()
  })
})
