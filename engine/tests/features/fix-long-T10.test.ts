// 長局修正 T10（dev/work/fix-long.md）：引擎的提醒與結果行不露代號；用掉人情的那一行不會寫成還沒用掉的那個人。
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Game, ReportDraft } from '../../src'
import { createKernel, effectCtx, perkGrantChanges } from '../../src'
import { endChanges, favorLines } from '../../src/features/abilities/end'
import { favorsFeature } from '../../src/features/favors'
import { mechFeature } from '../../src/features/mech'
import { npcsFeature } from '../../src/features/npcs'
import { perksFeature } from '../../src/features/perks'
import { rosterFeature } from '../../src/features/roster'
import { makeGame, makeState } from '../../src/testkit'

type Rec = Record<string, any>
const NPCS = ['甲', '乙'].map((name, i) => ({ id: `npc_${i}`, name, kind: 'citizen', age: 30, gender: 'female', wealth: 2, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }] }))
const favorGame = (): Game => makeGame({ features: [favorsFeature], content: [{ id: 't10', content: { npc: NPCS } } as unknown as ContentPack] }).game
const draft = (changes: Rec[]): ReportDraft => ({ kind: 'event', action: 'test.give', location: {}, party: [], timeline: [], changes: changes as Change[], outcome: { result: 'ok', summary: '測試' } })
const owe = (g: Game, ...who: string[]): void => { g.commit(draft(who.map((w) => ({ op: 'favor.add', dir: 'owed_to_pc', who: w, size: 'small' })))) }
const resolve = (g: Game, effects: Rec[], source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve(effects as never, effectCtx(g.k, g.state, { source }))

describe('用掉人情的那一行', () => {
  /** 紀錄列是提交之後才問說明的 */
  const after = (g: Game, changes: readonly Change[]): string[] => { g.commit(draft([...changes])); return g.k.changes.describe(g.state, changes) }

  it('同大小還有別人的一筆：沒寫對象的不指名，寫了對象的寫那個人；只有一筆時也有這一行', () => {
    const g = favorGame()
    owe(g, 'npc_0', 'npc_1')
    expect(after(g, [{ op: 'favor.spend', dir: 'owed_to_pc', size: 'small' } as Change])).toEqual(['人情：用掉別人欠你的一個小人情'])
    owe(g, 'npc_0')
    expect(after(g, [{ op: 'favor.spend', dir: 'owed_to_pc', who: 'npc_1', size: 'small' } as Change])).toEqual(['人情：用掉乙欠你的一個小人情'])
    expect(after(g, [{ op: 'favor.spend', dir: 'owed_to_pc', size: 'small' } as Change])).toHaveLength(1)
    expect(g.k.changes.describe(g.state, [{ op: 'favor.spend', who: 'tmp_9_a', size: 'small' } as Change])).toEqual(['人情：用掉對方欠你的一個小人情'])
  })

  it('效果 favor_spend 的變更帶著名字：用掉之後還是寫對人，連續幾筆各寫各的', () => {
    const g = favorGame()
    owe(g, 'npc_0', 'npc_1', 'npc_0')
    const res = resolve(g, [{ kind: 'favor_spend', size: 'small' }, { kind: 'favor_spend', size: 'small' }])
    expect(after(g, res.changes)).toEqual(['人情：用掉甲欠你的一個小人情', '人情：用掉乙欠你的一個小人情'])
  })

  it('戰鬥用掉的：結算的行與紀錄的行都寫得出是誰', () => {
    const g = favorGame()
    owe(g, 'npc_0', 'npc_1')
    const unit = { actor: g.state.pc, uses: {}, ext: {}, side: 'party', pools: { favor_small: { now: 1, max: 2, regen: 0 } } }
    const spent = endChanges(g.state, { id: 'b1', origin: {}, mode: 'meat', units: { a1: unit } } as never, g.k as never)
    expect(spent).toHaveLength(1)
    expect(favorLines(g.k as never, g.state, spent)).toEqual(['人情：用掉甲欠你的一個小人情'])
    expect(after(g, spent)).toEqual(['人情：用掉甲欠你的一個小人情'])
  })
})

describe('提醒不露代號', () => {
  const g = makeGame({ features: [npcsFeature, rosterFeature, mechFeature], content: [{ id: 't10', content: { npc: NPCS } } as unknown as ContentPack] }).game

  it('AI 寫了查不到的人：記憶、認識、名冊候選的提醒都不寫 id', () => {
    const res = resolve(g, [{ kind: 'memory', text: '一起喝了酒', who: ['npc_ghost'] }, { kind: 'meet', npc: 'npc_ghost' }, { kind: 'roster_add', who: 'npc_ghost' }], 'ai')
    expect(res.errors).toEqual([])
    expect(res.changes).toEqual([])
    expect(res.clamps).toHaveLength(3)
    for (const c of res.clamps) expect(c.notice).not.toMatch(/[A-Za-z_]/)
  })

  it('內建的：近況、狀況、放人、門檻、描述、機甲', () => {
    const res = resolve(g, [
      { kind: 'npc_news', npc: 'npc_ghost', text: '搬走了' }, { kind: 'npc_state', npc: 'npc_ghost', name: '忙', hours: 3 }, { kind: 'npc_release', npc: 'npc_ghost' },
      { kind: 'gate_clear', npc: 'npc_ghost' }, { kind: 'npc_desc', npc: 'npc_ghost', field: 'outfit', op: 'append', text: '一句話。' },
    ])
    expect(res.errors).toEqual([])
    expect(res.clamps).toHaveLength(5)
    for (const c of res.clamps) expect(c.notice).not.toMatch(/[A-Za-z_]/)
    expect(g.k.effects.render({ kind: 'mech_grant', frame: 'f', pilot: 'npc_ghost' } as never, effectCtx(g.k, g.state, { source: 'builtin' }))!.line).not.toContain('npc_')
  })

  it('還不是角色的候選人：結果行與紀錄的行寫內容裡的名字', () => {
    expect(g.state.actors.npc_0).toBeUndefined()
    const res = resolve(g, [{ kind: 'roster_add', who: 'npc_0' }])
    expect(res.lines).toEqual(['名冊候選：甲'])
    expect(g.k.changes.describe(g.state, res.changes)).toEqual(['名冊候選：甲'])
  })

  it('特質帶的效果沒有算：只寫特質的名字，種類與錯誤留在 from、limit', () => {
    const k = createKernel([perksFeature])
    k.content.load('perk', [
      { id: 'x_a', name: '甲特質', desc: '一句話。', category: 'body', flaw: false, cost: 1, grant: [{ kind: 'nope' }] }, { id: 'x_b', name: '乙特質', desc: '一句話。', category: 'body', flaw: false, cost: 1, grant: [{ kind: 'perk', id: 'no_such' }] },
    ] as never)
    const notes = perkGrantChanges(k, makeState(), 'pc', ['x_a', 'x_b']).notes
    expect(notes.map((n) => n.from)).toEqual(['nope', 'perk'])
    expect(String(notes[1]!.limit)).toContain('no_such')
    for (const n of notes) expect(n.notice).not.toMatch(/[A-Za-z_]/)
  })
})
