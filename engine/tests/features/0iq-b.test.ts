// 0iq-B（dev/work/0iq-b.md）的驗收測試：夥伴的信任旗標 cp_<夥伴>_trust（NPC_SYSTEM 10.3「2 信任：親密度 20＋一起完成過一件委託」）。
// 工單做完（2026-12-16）從 engine/tests/pending/ 搬來；engine/tests/data/0iq-flag-writers.test.ts 白名單裡的 13 個 cp_*_trust 一起拿掉了。
// 不變式（待編號）寫在 dev/work/0iq-b.md 第 3 節；「0iq-B 補充」那一組是做的時候補的。
//
// 規格（工單第 2 節）：
//   roster_rule.trust = { affinity: 20, flags: { <npc id>: <旗標名，不帶 story:> } }
//   activity.end（kind commission、outcome done）：結束時在隊伍（state.party）裡、或是這一趟同行（名冊的 tagalong；0iw-A 起）的、主角以外的人，
//   trust.flags 有他、親密度 ≥ trust.affinity、旗標還沒立 → 立 story:<旗標>，結果一行「<名字>……」。
//   其餘（失敗、戰鬥、不在隊上也不是同行、親密度不夠、已經立過）什麼都不做。
//   0iw-A（dev/work/0iw-a.md 第 1 節；使用者 2026-12-16）：原本「同行不立」改成「列在 trust.flags 的同行者會立、沒列的不立」，下面「0iw-A 同行也算」一組。
//   任務檢查（buildIndex）把 trust.flags 算成寫入來源（寫的人記 roster_rule/<id>）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src/core'
import { ContentError, clone, endActivity } from '../../src/core'
import type { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { readRun } from '../../src/features/commission'
import { buildIndex } from '../../src/features/quest/check'
import { muster, readRoster } from '../../src/features/roster'
import { ruleProblems } from '../../src/features/roster/model'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ROSTER_RULES = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/rules/roster_rules.json', import.meta.url)), 'utf8')) as Rec[]

/** 12 位夥伴的 npc id 與旗標（QUESTS「夥伴線」各線的開頭；ntr_ray 讀 cp_nana_trust、ntr_kuga 讀 cp_mashiro_trust）。久我玲不在內：她的 cp_rei_trust 由小任務 cp_rei_trust_run 立（工單 0ix；tests/features/0ix.test.ts）。 */
const EXPECT: Record<string, string> = {
  npc_xiaomai: 'cp_mugi_trust', npc_jo: 'cp_jo_trust', npc_zero: 'cp_zero_trust', npc_cheng: 'cp_cheng_trust', npc_penny: 'cp_penny_trust',
  npc_nana: 'cp_nana_trust', npc_amber: 'cp_amber_trust', npc_akari: 'cp_akari_trust', npc_mashiro: 'cp_mashiro_trust', npc_ray: 'cp_ray_trust',
  npc_yuzu: 'cp_yuzu_trust', npc_shiori: 'cp_shiori_trust',
}

const CONTENT = (rules: Rec[] = ROSTER_RULES) => [
  { id: 'rules', content: { ...RULES_PACK.content, roster_rule: rules } },
  { id: 'base', content: FORMAL.content },
] as never
const newGame = (rules?: Rec[]): Game => makeGame({ features: allFeatures(), content: CONTENT(rules) }).game

/** 把一位夥伴放進隊伍（測試的起點；照 M6-quest-run 的 joe），親密度用提交的 meter 變更。 */
function withMate(g: Game, npc: string, affinity: number, name = '夥伴'): void {
  const pc = g.state.actors[g.state.pc!]!
  g.state.actors[npc] = { ...clone(pc), id: npc, name, role: 'companion' } as never
  g.state.party.push(npc)
  if (affinity !== 0) g.commit({ kind: 'action', action: 'test.0iq-b', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: npc, delta: affinity } as Change], outcome: { result: 'ok', summary: '測試' } } as never)
}
const end = (g: Game, kind = 'commission', outcome = 'done') =>
  endActivity(g.k, { state: g.state, kind, id: 'c_test', origin: { by: 'test' }, outcome, result: {} })
const trustChanges = (changes: Change[]): string[] =>
  changes.filter((c) => (c as Rec).op === 'flag' && String((c as Rec).key).endsWith('_trust')).map((c) => `${(c as Rec).key}=${String((c as Rec).value)}`)

describe('0iq-B 資料：roster_rule.trust', () => {
  it('預設規則有 trust：親密度 20；12 位夥伴對到各自的旗標（久我玲不在內，0ix），npc 都在內容裡', () => {
    const def = ROSTER_RULES.find((r) => r.id === 'default')!
    expect(def.trust).toEqual({ affinity: 20, flags: EXPECT })
    const npcs = new Set(FORMAL.content.npc!.map((n) => n.id))
    for (const id of Object.keys(EXPECT)) expect(npcs.has(id), id).toBe(true)
  })

  it('任務線讀的 cp_*_trust 是 trust.flags 的那 12 個加上小任務立的 cp_rei_trust（0ix）；任務檢查把那 12 個算成有人寫（roster_rule/default）', () => {
    const g = newGame()
    const idx = buildIndex(g.k)
    const read = [...idx.readers.keys()].filter((f) => /^cp_[a-z]+_trust$/.test(f)).sort()
    expect(read).toEqual([...Object.values(EXPECT), 'cp_rei_trust'].sort())
    for (const f of Object.values(EXPECT)) expect([...(idx.writers.get(f) ?? [])], f).toContain('roster_rule/default')
    expect([...(idx.writers.get('cp_rei_trust') ?? [])].some((w) => w.startsWith('roster_rule/')), '久我玲的旗標不由規則寫').toBe(false)
  })
})

describe('0iq-B 行為：一起做完委託、親密度夠就立信任旗標', () => {
  let g: Game
  beforeAll(() => { g = newGame() })

  it('隊上的小麥親密度 25，委託做完 → story:cp_mugi_trust，結果有一行寫到她', () => {
    const game = newGame()
    withMate(game, 'npc_xiaomai', 25, '小麥')
    const r = end(game)
    expect(trustChanges(r.changes)).toEqual(['story:cp_mugi_trust=true'])
    expect(r.lines.some((l) => l.includes('小麥'))).toBe(true)
  })

  it('親密度剛好 20 也算；19 不算', () => {
    const a = newGame()
    withMate(a, 'npc_jo', 20, '喬')
    expect(trustChanges(end(a).changes)).toEqual(['story:cp_jo_trust=true'])
    const b = newGame()
    withMate(b, 'npc_jo', 19, '喬')
    expect(trustChanges(end(b).changes)).toEqual([])
  })

  it('不在隊上（只有親密度）、委託失敗、別種活動（戰鬥）都不立', () => {
    const notIn = newGame()
    notIn.commit({ kind: 'action', action: 'test.0iq-b', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: 'npc_zero', delta: 50 } as Change], outcome: { result: 'ok', summary: '測試' } } as never)
    expect(trustChanges(end(notIn).changes)).toEqual([])
    const failed = newGame()
    withMate(failed, 'npc_zero', 50, '零')
    expect(trustChanges(end(failed, 'commission', 'failed').changes)).toEqual([])
    expect(trustChanges(end(failed, 'battle', 'win').changes)).toEqual([])
  })

  it('已經立過不再寫；兩位同時在隊上各立各的；不在 trust.flags 裡的人不管', () => {
    const game = newGame()
    withMate(game, 'npc_penny', 30, '小佩')
    withMate(game, 'npc_amber', 30, '琥珀')
    withMate(game, 'npc_lian', 90, '阿蓮')
    expect(trustChanges(end(game).changes).sort()).toEqual(['story:cp_amber_trust=true', 'story:cp_penny_trust=true'])
    game.state.flags['story:cp_penny_trust'] = true
    expect(trustChanges(end(game).changes)).toEqual(['story:cp_amber_trust=true'])
  })

  it('主角自己不算（pc 不在 trust.flags 裡也不會出錯）', () => {
    expect(trustChanges(end(g).changes)).toEqual([])
  })
})

describe('0iq-B 載入檢查', () => {
  const withTrust = (trust: unknown): Rec[] => ROSTER_RULES.map((r) => (r.id === 'default' ? { ...r, trust } : r))

  it('旗標寫了 story:、名字不合法、親密度不是 0～100 的整數、npc 不存在：載入擋下（ContentError）', () => {
    expect(() => newGame(withTrust({ affinity: 20, flags: { npc_xiaomai: 'story:cp_mugi_trust' } }))).toThrow(ContentError)
    expect(() => newGame(withTrust({ affinity: 20, flags: { npc_xiaomai: 'Bad Name' } }))).toThrow(ContentError)
    expect(() => newGame(withTrust({ affinity: 120, flags: { npc_xiaomai: 'cp_mugi_trust' } }))).toThrow(ContentError)
    expect(() => newGame(withTrust({ affinity: 20, flags: { npc_nobody: 'cp_mugi_trust' } }))).toThrow(ContentError)
  })

  it('沒寫 trust 照舊（世界包可以不用這個規則）', () => {
    const rules = ROSTER_RULES.map((r) => { const { trust: _t, ...rest } = r; return rest })
    const game = newGame(rules)
    withMate(game, 'npc_xiaomai', 50, '小麥')
    expect(trustChanges(end(game).changes)).toEqual([])
  })
})

// ---- 做的時候補的（不變式「待編號」的另外幾條；dev/work/0iq-b.md 第 3 節） ----

describe('0iq-B 補充', () => {
  const withTrust = (trust: unknown): Rec[] => ROSTER_RULES.map((r) => (r.id === 'default' ? { ...r, trust } : r))
  const affinity = (game: Game, npc: string, delta: number): void => {
    game.commit({ kind: 'action', action: 'test.0iq-b', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: npc, delta } as Change], outcome: { result: 'ok', summary: '測試' } } as never)
  }

  it('實際做完一件委託（commission.finish）：狀態立起小麥的 story:cp_mugi_trust、做完那一份報告的結果有她那一行；同隊親密度 19 的零不立', () => {
    const game = newGame()
    withMate(game, 'npc_xiaomai', 25, '小麥')
    withMate(game, 'npc_zero', 19, '零')
    game.launch('commission', { def: 'cp_nana_c_door' }, { by: 'test' })
    const run = readRun(game.state)!
    expect(run.def.id).toBe('cp_nana_c_door')
    // 最後一段做完（step done）的下一份報告副本自己接著結算（同 0ia 的 finishRun）
    const reports = game.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'commission', value: { ...run, stage: run.def.stages.length + 1, step: 'done' } }], outcome: { result: 'ok', summary: '測試' } } as never)
    const fin = reports.find((r) => r.action === 'commission.finish')
    expect(fin, '做完的那一份報告').toBeTruthy()
    expect(readRun(game.state)).toBeNull()
    expect(game.state.flags['story:cp_mugi_trust']).toBe(true)
    expect(game.state.flags['story:cp_zero_trust']).toBeUndefined()
    expect(((fin!.narration?.results ?? []) as string[]).filter((l) => l.includes('信任'))).toEqual(['小麥開始信任你，說出了自己想要的東西。'])
  })

  it('不回溯：做完委託時親密度 10，之後升到 30 也不會自己立；下一次一起做完委託才立', () => {
    const game = newGame()
    withMate(game, 'npc_cheng', 10, '澄')
    expect(trustChanges(end(game).changes)).toEqual([])
    affinity(game, 'npc_cheng', 20)
    expect(game.state.flags['story:cp_cheng_trust']).toBeUndefined()
    expect(trustChanges(end(game).changes)).toEqual(['story:cp_cheng_trust=true'])
  })

  it('撤退（retreat）不立', () => {
    const game = newGame()
    withMate(game, 'npc_xiaomai', 50, '小麥')
    expect(trustChanges(end(game, 'commission', 'retreat').changes)).toEqual([])
  })

  // 0iw-A（使用者 2026-12-16）：同行（名冊的 tagalong、不在 state.party）也算，只限 trust.flags 有列的人；親密度門檻相同、不回溯
  it('同行：列在 trust.flags 的同行者會立（柚 cp_yuzu_trust；久我玲 0ix 起不在 trust.flags），沒列的同行者不立；同行的人不用在名冊上', () => {
    const t = newGame()
    withMate(t, 'npc_yuzu', 25, '柚')
    withMate(t, 'npc_lian', 90, '阿蓮')
    t.state.party = t.state.party.filter((id) => id !== 'npc_yuzu' && id !== 'npc_lian')
    t.state.ext.roster = { members: {}, tagalong: ['npc_yuzu', 'npc_lian'], candidates: [], thinking: [] }
    const r = end(t)
    expect(trustChanges(r.changes)).toEqual(['story:cp_yuzu_trust=true'])
    expect(r.lines.filter((l) => l.includes('信任'))).toEqual(['柚開始信任你，說出了自己想要的東西。'])
  })

  it('載入錯誤指到那一筆（roster_rule/default.trust.flags.<npc>：），世界包的逐筆剔除找得到；trust 多寫鍵、少寫 flags 也擋；寫對的 ruleProblems 是空的', () => {
    let err: unknown
    try { newGame(withTrust({ affinity: 20, flags: { npc_nobody: 'cp_x_trust' } })) } catch (e) { err = e }
    expect(err).toBeInstanceOf(ContentError)
    expect((err as ContentError).problems).toContain('roster_rule/default.trust.flags.npc_nobody：npc 內容裡沒有 npc_nobody 這個人')
    expect(() => newGame(withTrust({ affinity: 20, flags: {}, extra: 1 }))).toThrow(ContentError)
    expect(() => newGame(withTrust({ affinity: 20 }))).toThrow(ContentError)
    expect(() => newGame(withTrust('cp_mugi_trust'))).toThrow(ContentError)
    expect(ruleProblems({ id: 'default', trust: { affinity: 0, flags: {} } })).toEqual([])
    expect(ruleProblems({ id: 'default', trust: ROSTER_RULES[0]!.trust })).toEqual([])
  })
})

describe('0iw-A 同行也算（dev/work/0iw-a.md 第 1 節）', () => {
  const along = (game: Game, ids: string[]): void => {
    game.state.party = game.state.party.filter((id) => !ids.includes(id))
    game.state.ext.roster = { members: {}, tagalong: ids, candidates: [], thinking: [] }
  }

  it('同行的人親密度門檻相同：剛好 20 立、19 不立', () => {
    const a = newGame()
    withMate(a, 'npc_yuzu', 20, '柚')
    along(a, ['npc_yuzu'])
    expect(trustChanges(end(a).changes)).toEqual(['story:cp_yuzu_trust=true'])
    const b = newGame()
    withMate(b, 'npc_yuzu', 19, '柚')
    along(b, ['npc_yuzu'])
    expect(trustChanges(end(b).changes)).toEqual([])
  })

  it('同行的人：委託失敗、撤退、別種活動不立；已經立過不再寫；不回溯', () => {
    const g = newGame()
    withMate(g, 'npc_yuzu', 10, '柚')
    along(g, ['npc_yuzu'])
    expect(trustChanges(end(g).changes)).toEqual([])
    g.commit({ kind: 'action', action: 'test.0iw-a', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: 'npc_yuzu', delta: 30 } as Change], outcome: { result: 'ok', summary: '測試' } } as never)
    expect(g.state.flags['story:cp_yuzu_trust'], '親密度後來才到，不會自己立').toBeUndefined()
    expect(trustChanges(end(g, 'commission', 'failed').changes)).toEqual([])
    expect(trustChanges(end(g, 'commission', 'retreat').changes)).toEqual([])
    expect(trustChanges(end(g, 'battle', 'win').changes)).toEqual([])
    expect(trustChanges(end(g).changes)).toEqual(['story:cp_yuzu_trust=true'])
    g.state.flags['story:cp_yuzu_trust'] = true
    expect(trustChanges(end(g).changes)).toEqual([])
  })

  it('隊上與同行各立各的，隊上的排前面；同一人同時在隊上與同行只立一次；同行名單裡的主角與已經不在的角色略過', () => {
    const g = newGame()
    withMate(g, 'npc_xiaomai', 30, '小麥')
    withMate(g, 'npc_yuzu', 30, '柚')
    g.state.party = g.state.party.filter((id) => id !== 'npc_yuzu')
    g.state.ext.roster = { members: {}, tagalong: [g.state.pc!, 'npc_yuzu', 'npc_xiaomai', 'npc_ghost'], candidates: [], thinking: [] }
    const r = end(g)
    expect(trustChanges(r.changes)).toEqual(['story:cp_mugi_trust=true', 'story:cp_yuzu_trust=true'])
    expect(r.lines.filter((l) => l.includes('信任'))).toEqual(['小麥開始信任你，說出了自己想要的東西。', '柚開始信任你，說出了自己想要的東西。'])
  })

  it('實際走召集與做完委託：柚排同行（不在名冊上也排得進；久我玲改走小任務，見 0ix.test.ts），做完一件委託立 story:cp_yuzu_trust、報告的結果有她那一行', () => {
    const game = newGame()
    withMate(game, 'npc_yuzu', 25, '柚')
    game.state.party = game.state.party.filter((id) => id !== 'npc_yuzu')
    game.commit(muster(game.k, game.state, { party: [], tagalong: ['npc_yuzu'] }))
    expect(readRoster(game.state).tagalong).toEqual(['npc_yuzu'])
    expect(game.state.party).not.toContain('npc_yuzu')
    game.launch('commission', { def: 'cp_nana_c_door' }, { by: 'test' })
    const run = readRun(game.state)!
    const reports = game.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'commission', value: { ...run, stage: run.def.stages.length + 1, step: 'done' } }], outcome: { result: 'ok', summary: '測試' } } as never)
    const fin = reports.find((r) => r.action === 'commission.finish')
    expect(fin, '做完的那一份報告').toBeTruthy()
    expect(game.state.flags['story:cp_yuzu_trust']).toBe(true)
    expect(((fin!.narration?.results ?? []) as string[]).filter((l) => l.includes('信任'))).toEqual(['柚開始信任你，說出了自己想要的東西。'])
  })
})
