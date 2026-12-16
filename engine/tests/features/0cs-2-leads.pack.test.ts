// 0cs-2 線索「整張的驗收」（讀正式包；工單 dev/work/0cs-2-leads.md）。不變式 3666～3667：做完、過期的不再進池；沒寫 random 的不佔格。

import { describe, expect, it, vi } from 'vitest'
import type { Change, Effect, Report } from '../../src'
import { weekNumberOf } from '../../src'
import type { Game } from '../../src/shell/game'
import { buyLeadDraft, leadBoard, leadLog, leadMarkers, poolOf, readLeadDraft, readLeads } from '../../src/features/leads'
import { openEventOf } from '../../src/features/director'
import { arrive, enterFacility } from '../../src/features/world'
import type { Rec } from '../helpers/0cs-pack'
import { applyEffects, byId, closeEvents, commitChanges, listOf, pass, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const DISTRICTS = ['hive', 'oldport', 'kabuki42', 'sakuramachi', 'rustbelt', 'under', 'glass_shore', 'crown']
const LEADS = () => byId('lead')
const week = (g: Game): number => weekNumberOf(g.state.time)
const known = (g: Game): string[] => Object.keys(readLeads(g.state).known)

/** 一週一週過（最多 n 週），直到 pred 成立；回傳成立時的值。 */
function untilWeek<T>(g: Game, n: number, pred: () => T | null | undefined | false): T {
  for (let i = 0; i <= n; i++) {
    const v = pred()
    if (v) return v
    const w = week(g)
    while (week(g) === w) pass(g, 1440)
  }
  throw new Error(`${n} 週裡都不成立`)
}

/** 走到這一格（路上被街頭事件打斷就把事件走完再走；最多 10 次）。回傳最後那一步的報告。 */
function walkToCell(g: Game, cell: [number, number]): Report[] {
  for (let i = 0; i < 10; i++) {
    closeEvents(g)
    const r = g.gridMove(cell)
    const at = g.state.maps.at
    if (at && at.x === cell[0] && at.y === cell[1]) return r.reports
  }
  throw new Error(`走不到 ${cell.join(',')}`)
}

const goBlock = (g: Game, block: string, marker?: string): void => {
  closeEvents(g)
  g.commit(arrive(g.k, g.state, block, marker))
}

describe('0cs-2 整張：正式包的線索', () => {
  it('1. 48 條以上的隨機線索、每區至少 6 條；event 種類指到的事件都在、觸發點有 lead、範圍也有 lead', () => {
    const random = listOf('lead').filter((l) => l.random === true)
    expect(random.length).toBeGreaterThanOrEqual(48)
    for (const d of DISTRICTS) expect(random.filter((l) => (l.where as Rec | undefined)?.district === d).length, d).toBeGreaterThanOrEqual(6)
    const g = packGame(1)
    const events = byId('event')
    const bad: string[] = []
    for (const l of listOf('lead').filter((x) => x.kind === 'event')) {
      const e = events.get(l.event as string)
      if (!e) { bad.push(`${l.id}：查不到事件 ${String(l.event)}`); continue }
      if (!(e.triggers as string[]).includes('lead')) bad.push(`${l.id}：${e.id} 的 triggers 沒有 lead`)
      const scope = g.k.content.get('event_scope', e.scope as string) as { triggers?: Record<string, number> } | undefined
      if (scope?.triggers?.lead === undefined) bad.push(`${l.id}：範圍 ${String(e.scope)} 沒有觸發點 lead`)
    }
    expect(bad).toEqual([])
  })
})

describe('0cs-2 整張：在實際遊戲裡', () => {
  it('2. 歌舞伎 42 番：這一週的池有線索；讀牆報得知一條 event 種類的；leadMarkers 有它；走到那一格，它指的事件真的開起來', () => {
    const g = packGame(3)
    const pick = untilWeek(g, 12, () => leadBoard(g.k, g.state, { district: 'kabuki42' }).find((b) => LEADS().get(b.id)?.kind === 'event'))
    expect(poolOf(g.k, g.state, 'kabuki42').some((c) => c.lead !== null)).toBe(true)
    g.commit(readLeadDraft(g.k, g.state, pick.id))
    expect(known(g)).toContain(pick.id)
    const cell = poolOf(g.k, g.state, 'kabuki42').find((c) => c.lead === pick.id)!
    expect(leadMarkers(g.k, g.state, cell.place!.block).map((m) => m.lead)).toContain(pick.id)
    goBlock(g, cell.place!.block)
    walkToCell(g, cell.place!.cell)
    expect(openEventOf(g.state)?.event).toBe(LEADS().get(pick.id)!.event)
    expect(readLeads(g.state).done[pick.id]).toBeDefined()
  })

  it('3a. 走進賣情報的設施（functions 有 info：中間人的店、酒吧……）的室內，站在門口 E1 也買得到一條', () => {
    const g = packGame(4)
    // 中間人的店沒有營業時段限制；室內站的是出口標記 E1（不是街上的 F 標記），usesOf 要看人在哪一間設施，不是腳下的標記
    const types = new Set(listOf('facility_type').filter((t) => t.id === 'fixer_shop' && ((t.functions ?? []) as string[]).includes('info')).map((t) => t.id as string))
    const spot = listOf('block').flatMap((b) => Object.entries((b.facilities ?? {}) as Record<string, Rec>).filter(([, f]) => types.has(f.type as string)).map(([marker]) => ({ block: b.id as string, district: b.district as string, marker })))
      .find((s) => s.district === 'oldport') ?? null
    expect(spot).not.toBeNull()
    goBlock(g, spot!.block, spot!.marker)
    closeEvents(g)
    g.commit(enterFacility(g.k, g.state, spot!.marker))
    expect(g.state.location.facility).toBe(spot!.marker)
    expect(g.gridView()!.here.marker?.id).toBe('E1')
    commitChanges(g, [{ op: 'cred', delta: 1000 } as Change])
    const use = untilWeek(g, 12, () => g.gridView()!.here.uses.find((u) => u.id === 'lead.buy' && u.block === null))
    expect(use).toBeDefined()
    const n = known(g).length
    g.commit(buyLeadDraft(g.k, g.state))
    expect(known(g).length).toBe(n + 1)
  })

  it('3b. 自由行動打聽成功得知一條（AI 關著，照程式的判定；最多試 10 天）', async () => {
    const g = packGame(5)
    goBlock(g, (listOf('block').find((b) => b.district === 'kabuki42' && b.kind !== 'bridge') as Rec).id as string)
    let got = false
    for (let d = 0; d < 10 && !got; d++) {
      closeEvents(g)
      await g.act({ kind: 'rumor', text: '打聽一下最近的消息' })
      closeEvents(g)
      got = Object.values(readLeads(g.state).known).some((x) => x.from === 'ask')
      if (!got) pass(g, 1440)
    }
    expect(got).toBe(true)
  })

  it('4. 店面與外出的工作用的 clue 真的揭了線索（不是落空）：資料裡有、效果走得通', () => {
    // 正式包：bar 的每週效果、stakeout 的結果帶 clue
    const shop = byId('shop_kind').get('bar')
    expect(JSON.stringify(shop ?? {})).toContain('"clue"')
    // 實際的週結與外出由 2A 的白箱補（features/home、features/away 不在這張的改動範圍）；這裡驗效果本身照 from 揭得到
    const g = packGame(6)
    goBlock(g, (listOf('block').find((b) => b.district === 'kabuki42' && b.kind !== 'bridge') as Rec).id as string)
    applyEffects(g, [{ kind: 'clue', from: 'shop' } as Effect])
    applyEffects(g, [{ kind: 'clue', from: 'away' } as Effect])
    expect(Object.values(readLeads(g.state).known).map((x) => x.from).sort()).toEqual(['away', 'shop'])
  })

  it('5. 建角選 lp_hive_tower_nine：開局那條線索已知、在 leadLog 裡', () => {
    const entry = byId('lifepath_entry').get('lp_hive_tower_nine')!
    const lead = (entry.result as Rec).clue.lead as string
    expect(LEADS().get(lead)).toBeDefined()
    const g = packGame(7, { lifepath: { incident: 'lp_hive_tower_nine' } as never })
    expect(readLeads(g.state).known[lead]).toBeDefined()
    expect(leadLog(g.k, g.state).known.map((r) => r.id)).toContain(lead)
  })

  it('6. 過週一：沒做的隨機線索過期（gone），新的一批出現', () => {
    const g = packGame(8)
    const board = untilWeek(g, 12, () => leadBoard(g.k, g.state, { district: 'kabuki42' })[0])
    g.commit(readLeadDraft(g.k, g.state, board.id))
    const before = poolOf(g.k, g.state, 'kabuki42').map((c) => c.lead)
    const w = week(g)
    while (week(g) === w) pass(g, 1440)
    expect(readLeads(g.state).gone[board.id]).toBeDefined()
    expect(poolOf(g.k, g.state, 'kabuki42').map((c) => c.lead)).not.toEqual(before)
  })
})
