// 0cs-5 整張的驗收，讀正式包（engine/packs/base/pack.json；重建之前用環境變數 CPP_0CS_PACK 指到暫存包）。
// 工單：dev/work/0cs-5-arena-fields.md「整張的驗收」1～3（第 3 項等 0ct，it.todo）。
// 不變式 3662：正式包的每一張 arena_field 引用的設施種類都在、都有 arena 欄位、mode 對得上擂台的 mode。
// 5C 之後搬進主套件：現在的正式包要重建（tools/import/build_all.py）才有 6 張場地與帶 arena 欄位的 arena 設施種類。

import { describe, expect, it } from 'vitest'
import { arrive } from '../../src/features/world'
import { arenaToday, enterBlock, enterDraft } from '../../src/features/arena'
import { closeEvents, listOf, packGame, pass } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

describe('0cs-5 整張：正式包', () => {
  it('1. 歌舞伎 42 番 b_kabuki42_mid_south 的感官擂台：有報名的用途、今天有對手、能報名、開得起戰鬥；場地是正式包現實的那兩張之一', () => {
    const g = packGame(1)
    pass(g, 12 * 60) // 第 1 天 20:00（擂台開在 prime、late）
    const block = listOf('block').find((b) => b.id === 'b_kabuki42_mid_south')!
    const cell = Object.entries(block.facilities as Record<string, Rec>).find(([, f]) => f.type === 'arena')![0]
    g.commit(arrive(g.k, g.state, 'b_kabuki42_mid_south', cell))
    closeEvents(g) // 到站時可能抽到街頭事件（種子 1 是 ev_st_42_eden_chase），先走完才看得到擂台的用途
    const use = g.gridView()!.here.uses.find((u) => u.id === 'arena.enter')
    expect(use).toBeDefined()
    expect(use!.block ?? null).toBeNull()
    const today = arenaToday(g.k, g.state)
    expect(today.length).toBeGreaterThan(0)
    const pick = { foe: today[0]!.foe, stake: 0, grade: today[0]!.grade }
    expect(enterBlock(g.k, g.state, pick)).toBeNull()
    g.commit(enterDraft(g.k, g.state, pick))
    const b = g.battle!
    expect(b).toBeTruthy()
    expect(b.field.safe).toBe(true)
    const meat = listOf('arena_field').filter((f) => f.mode === 'meat').map((f) => f.id)
    expect(meat).toHaveLength(2)
    expect(meat).toContain((b.origin.ext!.arena as Rec).field)
  })

  it('2. 正式包有 6 張 arena_field（網內 4、現實 2）；facilities 引用的設施種類都在、有 arena 欄位、mode 對得上', () => {
    const fields = listOf('arena_field')
    expect(fields).toHaveLength(6)
    expect(fields.filter((f) => f.mode === 'net')).toHaveLength(4)
    expect(fields.filter((f) => f.mode === 'meat')).toHaveLength(2)
    const types = new Map(listOf('facility_type').map((t) => [t.id as string, t]))
    for (const f of fields) {
      expect(f.id).toMatch(/^field_/)
      for (const t of (f.facilities ?? []) as string[]) {
        const ft = types.get(t)
        expect(ft, `${f.id} 的 facilities ${t}`).toBeDefined()
        expect(ft!.arena, `${t} 沒有 arena 欄位`).toBeDefined()
        expect(ft!.arena.mode ?? 'meat').toBe(f.mode)
      }
    }
    // 現實的感官擂台（順帶看到的那一項）：正式包的設施種類 arena 有 arena 欄位
    expect(types.get('arena')!.arena).toBeDefined()
  })

  it.todo('3.（等 0ct）潛入、走到樂園島場館街的競技場：報名扣 50；開的是網內戰、KO 制；贏了名次往上；週一給獎金；nt_isle_arena_bet 進得了候選')
})
