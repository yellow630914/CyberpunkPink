// 0cs-3 系列「整張的驗收」與 3E（studio）的驗收（讀正式包；工單 dev/work/0cs-3-series.md）。
// 不變式 3684：同 0cs-3-series.test.ts——系列不改變任何成員能不能出現；被內容篩選關掉的系列或成員不發出。

import { describe, expect, it, vi } from 'vitest'
import type { Change, Effect, WorldPack } from '../../src'
import { checkWorld, effectCtx, exportSeries, seriesFlags } from '../../src'
import { FIELD_TABLES } from '../../data/schemas'
import { RULES_PACK } from '../../data'
import type { Game } from '../../src/shell/game'
import { allFeatures } from '../../src/features'
import { readSeries, seriesDefs, seriesLog } from '../../src/features/series'
import { accept, board } from '../../src/features/fixer'
import { eligibleEvents, scopeOf } from '../../src/features/director'
import { lifepathPersonId } from '../../src/features/creation'
import { roundTrip } from '../../src/testkit'
import type { Rec } from '../helpers/0cs-pack'
import { byId, commitChanges, holds, listOf, pass, packContent, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const SERIES = () => byId('series')
const ofKind = (kind: string): Rec[] => listOf('series').filter((s) => s.kind === kind)
const member = (series: string, id: string): Rec => ((SERIES().get(series)!.members as Rec[]).find((m) => m.id === id))!

/** 用內建的身分套效果（完整的 effectCtx：好感、親密度等要用到 content）。 */
function applyEffects(g: Game, effects: Effect[]): void {
  const r = g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
  if (r.errors.length) throw new Error(`效果套不上：${r.errors.join('；')}`)
  commitChanges(g, r.changes, 'test.effects')
}

/** 把一個條件用效果弄成立（好感、親密度、旗標；整張的驗收不直接改狀態）。 */
function satisfy(g: Game, cond: Rec | undefined): void {
  if (!cond) return
  if (cond.kind === 'all') { for (const c of cond.of as Rec[]) satisfy(g, c); return }
  if (cond.kind === 'any') { satisfy(g, (cond.of as Rec[])[0]); return }
  if (cond.kind === 'flag') { commitChanges(g, [{ op: 'flag', key: cond.key as string, value: true } as Change]); return }
  if (cond.kind === 'favor' || cond.kind === 'affinity') { applyEffects(g, [{ kind: cond.kind, key: cond.key, amount: (cond.min as number) ?? 20 } as Effect]); return }
  throw new Error(`satisfy：不會弄成立 ${JSON.stringify(cond)}`)
}

/** 這件事件在它寫的地方走進來時進不進得了候選。 */
function eligible(g: Game, eventId: string): boolean {
  const e = byId('event').get(eventId)!
  const where = (e.where ?? {}) as Rec
  const pick = (v: unknown) => (Array.isArray(v) ? v[0] : v)
  const at: Rec = {}
  for (const [k, v] of Object.entries(where)) at[k] = pick(v)
  const point = (e.triggers as string[])[0]!
  return eligibleEvents(g.k, g.state, scopeOf(g.k, e.scope as string)!, point, { where: at }).some((x) => x.id === eventId)
}

describe('0cs-3 整張：正式包的系列', () => {
  it('1. 8 個委託系列、2 個生活系列；26 件 c_* 委託、9 件 e_* 事件、8 條 l_* 線索都在、series 都對；每條任務線都是一個系列', () => {
    expect(ofKind('commission_series')).toHaveLength(8)
    expect(ofKind('life')).toHaveLength(2)
    const ids = new Set(listOf('series').map((s) => s.id as string))
    const check = (kind: string, prefix: string, n: number) => {
      const list = listOf(kind).filter((e) => (e.id as string).startsWith(prefix) && e.series !== undefined)
      expect(list.length, `${kind} ${prefix}*`).toBe(n)
      for (const e of list) expect(ids.has(e.series as string), `${kind}/${e.id}.series`).toBe(true)
    }
    check('commission', 'c_', 26)
    check('lead', 'l_', 8)
    const evMembers = ofKind('commission_series').flatMap((s) => (s.members as Rec[]).filter((m) => m.type === 'event').map((m) => m.id as string))
    expect(evMembers.filter((id) => id.startsWith('e_'))).toHaveLength(9)
    for (const id of evMembers) expect(byId('event').has(id), id).toBe(true)
    const g = packGame(1)
    const defs = new Set(seriesDefs(g.k).map((s) => s.id))
    for (const q of listOf('quest')) expect(defs.has(q.id as string), `任務線 ${q.id}`).toBe(true)
  })
})

describe('0cs-3 整張：在實際遊戲裡', () => {
  it('2. 阿蓮的帳本（iou）：條件成立後板子上有 c_collect、接得下；做完的旗標立了之後 e_hallway 進得了候選；l_drone_nest 條件成立後得知', () => {
    const g = packGame(2)
    const m = member('iou', 'c_collect')
    const fixer = (m.issuer as Rec).fixer as string
    const offerId = 'series:iou:c_collect'
    expect(board(g.k, g.state, fixer).offers.map((o) => o.id)).not.toContain(offerId)
    satisfy(g, m.requires as Rec | undefined)
    expect(board(g.k, g.state, fixer).offers.map((o) => o.id)).toContain(offerId)
    commitChanges(g, [{ op: 'cash', delta: 5000 } as Change])
    g.commit(accept(g.k, g.state, { id: offerId, fixer }, { pay: 'cash' }))
    expect(Object.values(seriesLog(g.k, g.state)).flat().some((s) => s.id === 'iou')).toBe(true)
    // 委託本身的打法由 3A 的驗收用假世界跑完（真的打一場）；這裡驗正式包的接線：做完寫的旗標讓下一件事件開得起來
    expect(JSON.stringify(m.on_done ?? [])).toContain('s:iou:collect_done')
    commitChanges(g, [{ op: 'flag', key: 's:iou:collect_done', value: true } as Change])
    pass(g, 12 * 60) // e_hallway 只在夜晚（prime、late）
    expect(eligible(g, 'e_hallway')).toBe(true)
    const lead = member('iou', 'l_drone_nest')
    satisfy(g, (byId('lead').get(lead.id as string)!.requires as Rec | undefined))
    applyEffects(g, [{ kind: 'clue', lead: 'l_drone_nest' } as Effect])
    expect(holds(g, { kind: 'lead', id: 'l_drone_nest', status: 'known' })).toBe(true)
  })

  it('3. 建角選 lp_family_near：開局綁了那位家人；家人那組的第一件事件出現時 $a 是他', () => {
    const entry = byId('lifepath_entry').get('lp_family_near')!
    const series = (entry.result as Rec).series as string
    expect(SERIES().get(series)?.kind).toBe('life')
    const g = packGame(3, { lifepath: { family: 'lp_family_near' } as never })
    const who = lifepathPersonId('family')
    expect(readSeries(g.state).bound[series]).toBe(who)
    const first = (SERIES().get(series)!.members as Rec[]).find((x) => x.type === 'event')!
    const ev = byId('event').get(first.id as string)!
    const answers = g.k.hooks.run('director.bind' as never, { state: g.state, scope: ev.scope, point: (ev.triggers as string[])[0], event: ev } as never) as Array<{ owner: string; result: unknown }>
    expect(answers).toContainEqual(expect.objectContaining({ owner: 'series', result: expect.objectContaining({ a: who }) }))
  })

  it('4. 關掉一個系列的標籤：那組的事件不進候選、委託不在板子上', () => {
    const s = SERIES().get('iou')!
    const tag = ((s.tags ?? []) as string[])[0]
    expect(tag, 'iou 要有 tags（轉換器抄到每個成員）').toBeDefined()
    const g = packGame(4, { rules: { contentOff: [tag] } })
    const m = member('iou', 'c_collect')
    satisfy(g, m.requires as Rec | undefined)
    expect(board(g.k, g.state, (m.issuer as Rec).fixer as string).offers.map((o) => o.id)).not.toContain('series:iou:c_collect')
    commitChanges(g, [{ op: 'flag', key: 's:iou:collect_done', value: true } as Change])
    pass(g, 12 * 60)
    expect(eligible(g, 'e_hallway')).toBe(false)
  })

  it('5. 存檔、讀檔，seriesLog 一樣', () => {
    const g = packGame(5)
    const m = member('iou', 'c_collect')
    satisfy(g, m.requires as Rec | undefined)
    commitChanges(g, [{ op: 'cash', delta: 5000 } as Change])
    g.commit(accept(g.k, g.state, { id: 'series:iou:c_collect', fixer: (m.issuer as Rec).fixer as string }, { pay: 'cash' }))
    const log = seriesLog(g.k, g.state)
    roundTrip(g, '接了系列的委託')
    expect(seriesLog(g.k, g.state)).toEqual(log)
  })
})

// 3E（studio）：小的手寫 fixture 的版本已經在 engine/tests/studio/0cs-3-series-studio.test.ts（3E 交回時通過）。
// 下面這一組讀正式包：等 3C 進包（8 個委託系列與 iou 的成員都在正式包裡）、重建之後才會過；到時候可以搬到那一份的後面。
describe('0cs-3 3E：編輯器與檢查工具（studio；讀正式包，等 3C 進包）', () => {
  const ctx = () => ({ tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, { id: 'base', content: packContent() }] as never, packs: [] as WorldPack[] })

  it('iou 系列列出 s:iou:* 的讀寫；沒有孤兒旗標（讀了沒人寫、寫了沒人讀）；沒有引用不存在的成員', () => {
    const r = seriesFlags(ctx(), 'iou')!
    expect(r.flags.length).toBeGreaterThan(0)
    for (const f of r.flags) expect(f.name.startsWith('s:iou:'), f.name).toBe(true)
    expect(r.orphans).toEqual({ readNoWriter: [], writtenNoReader: [] })
    expect(r.missing).toEqual([])
  })

  it('匯出一個系列（系列本身＋成員的內容）成一個世界包；疊在規則包與基本世界上檢查 0 個錯誤', () => {
    const pack = exportSeries(ctx(), 'iou')!
    expect(pack.content.series?.map((s) => s.id)).toEqual(['iou'])
    expect((pack.content.commission ?? []).map((c) => c.id)).toContain('c_collect')
    const c = checkWorld({ ...ctx(), packs: [pack] })
    expect(c.problems.filter((p) => p.pack === pack.id && p.level === 'error')).toEqual([])
  })
})
