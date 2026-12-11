// 不變式 3201、3202（dev/work/0ii-board.md 第三節）。
// 不變式（待編號；dev/work/0ii-board.md 第三節）。
// 0ii：正式包的牆報板寫了 board: true（tools/import/facility.py 讀 SITES 16.4「牆報板與牆報亭」），quest 的「看牆報」（W32）在現實與網內都列得出來。
// 用正式包（engine/packs/base/pack.json）加規則包跑，不補欄位。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { MarkerDef } from '../../src'
import type { GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { BOARD_USE, boardPosts, boardsHere, isBoardType, onBoard } from '../../src/features/quest'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
})

const at = (district: string, block: string, facility: string): GameState => ({ ...g.state, location: { ...g.state.location, district, block, facility } }) as GameState
const marker = (id: string): MarkerDef => ({ id, at: [0, 0], mark: 'F', name: '牆報板' })
const usesAt = (st: GameState, id: string) => g.k.grid.listUses({ k: g.k, state: st, map: { kind: 'block' }, at: { x: 0, y: 0 }, step: 0, last: true } as never, marker(id))

describe('0ii：正式包的牆報板', () => {
  it('設施種類 notice_board 是牆報板（board: true），別的種類不是', () => {
    expect(isBoardType(g.k, 'notice_board')).toBe(true)
    const boards = (C.facility_type as Rec[]).filter((t) => t.board === true).map((t) => t.id)
    expect(boards).toEqual(['notice_board'])
    expect(isBoardType(g.k, 'fixer_shop')).toBe(false)
    expect(isBoardType(g.k, 'landmark')).toBe(false)
  })

  it('現實的牆報板（天井市場、中城段・北）：站上去列「看牆報」，站在別的設施不列', () => {
    for (const [d, b] of [['hive', 'b_hive_atrium'], ['kabuki42', 'b_kabuki42_mid_north']] as const) {
      const st = at(d, b, 'F7')
      expect(boardsHere(g.k, st), b).toContain('F7')
      expect(onBoard(g.k, st), b).toBe(true)
      const row = usesAt(st, 'F7').find((u) => u.id === BOARD_USE)
      expect(row, b).toBeDefined()
      expect(row!.name).toBe('看牆報')
      const other = (C.block as Rec[]).find((x) => x.id === b)!.facilities
      const notBoard = Object.keys(other).find((k) => other[k].type !== 'notice_board')!
      expect(usesAt(at(d, b, notBoard), notBoard).filter((u) => u.id === BOARD_USE), `${b} ${notBoard}`).toEqual([])
    }
  })

  it('網內的牆報廣場（大街・入港廣場 F1）一樣列得出「看牆報」', () => {
    const st = at('inner_sea', 'b_avenue_port', 'F1')
    expect(onBoard(g.k, st)).toBe(true)
    expect(usesAt(st, 'F1').some((u) => u.id === BOARD_USE)).toBe(true)
    // 這一塊沒有牆報貼文時，項目灰掉並說原因；不是消失
    expect(boardPosts(g.k, st, { district: 'inner_sea', block: 'b_avenue_port' })).toEqual([])
    expect(usesAt(st, 'F1').find((u) => u.id === BOARD_USE)!.block).toBe('牆報板上現在沒有新的貼文。')
  })
})
