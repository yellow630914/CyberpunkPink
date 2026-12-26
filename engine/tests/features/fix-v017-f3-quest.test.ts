// v0.1.7 F3 任務結算（dev/work/fix-v017-waves.md；使用者 2026-12-26 決定 5、9、13）。不變式 4811～4816：
//   1. 任務點 extra 裡成立的一筆寫了 complete 就走到結局（和載入檢查 canComplete 一致），獎勵只給一次；舊存檔全部做完卻還在進行中的線補成走完，不再給獎勵；沒有這種 extra 的不動。
//   2. 結局的字（reward.text，沒寫看 summary）接在 quest.end 那一拍、進摘要與寫正文的 <story>；當場走到結局的故事點 endingDraft 給得出同一份草稿。
//   3. 線的開頭沒有接著開視窗時，第一步的內容在 narration.next；這一步的對象只收真的在這一步裡的人，摘要、questCast、算關係同一份。
//   4. 任務點與結局寫的敵對值照寫的給，不乘區的倍率；事件照舊乘。
//   5. 🔞 也看下一步：選了之後新開的任務點全部只能走進成人場景、或事件的下一段（接的下一件）一定是，才標；同時開出別的步驟的不標；標籤關掉不標。
//   6. 任務點的視窗開著時，自由行動的 relate.cast 回這一步的對象（questHere）；關掉就沒有；人不在場照樣開得了。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Report } from '../../src'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { eventView } from '../../src/features/director'
import { END_TAG, NODE_TAG, QUEST_ACTIVITY, actNode, endingDraft, questCast, questEntry, questHere, questRelateCast, startPlan, storyFlag, targetIds, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { compiledNode } from '../../src/features/quest/nodes'
import { firstSteps } from '../../src/features/quest/triggers'
import { meterOf } from '../../src/core'
import { arrive } from '../../src/features/world'
import { relateCast, relateCastAnswers } from '../../src/shell/ai/freeAction'
import { narrateInputOf } from '../../src/shell/narrated'
import { makeActor } from '../../src/testkit'

vi.setConfig({ testTimeout: 180_000 })
type Rec = Record<string, any>
const PACK = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => PACK.content.quest!.find((q) => q.id === id)!

/** 測試自己的幾條線（中間人線，旗標前綴 fx_；沒有寫 at，站在街區上就做得了）。 */
const LINES: Rec[] = [
  {
    id: 'fx_f3', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'npc', npc: 'npc_monroe', text: '夢露有事找你。' },
    nodes: [
      { id: 'a', title: '第一步', kind: 'choice', text: '巷口有人等著你。', options: [
        { label: '走', success: { set_flags: ['fx_f3_a'], effects: [{ kind: 'hostility', key: 'eden', amount: 10 }] } },
        { label: '去她的店裡找夢露', success: { set_flags: ['fx_f3_a', 'fx_f3_m'], complete: 'bad' } },
        { label: '翻過圍牆', check: { attr: 'body', skill: 'athletics', dc: 99 }, success: { set_flags: ['fx_f3_a'] } },
        { label: '說服夢露', check: { attr: 'charm', skill: 'seduce', dc: 99 }, success: { set_flags: ['fx_f3_a'] } },
      ] },
      { id: 'b', title: '收尾', kind: 'story', requires: { flags: ['fx_f3_a'] }, text: '燈關了。', success: { complete: 'good' } },
    ],
    endings: [{ id: 'good', title: '好結局', reward: { text: '那盞燈以後一直替你留著', effects: [{ kind: 'hostility', key: 'eden', amount: 3 }] } }, { id: 'bad', title: '壞結局', summary: '沒有人再提起它' }],
  },
  {
    id: 'fx_f3x', title: '補充線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'auto' },
    nodes: [{ id: 'a', title: '只有一步', kind: 'choice', options: [{ label: '做', success: { set_flags: ['fx_f3x_y'] } }, { label: '不做', success: { set_flags: ['fx_f3x_n'] } }],
      extra: [{ requires: { flags: ['fx_f3x_y'] }, xp: 5, complete: true }, { requires: { flags: ['fx_f3x_n'] }, complete: 'other' }] }],
    endings: [{ id: 'done', title: '完成' }, { id: 'other', title: '另一個' }],
  },
  {
    id: 'fx_f3m', title: '兩個結局的線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'auto' },
    nodes: [{ id: 'a', title: '一步', kind: 'choice', options: [{ label: '甲', success: { complete: 'x' } }, { label: '乙', success: { complete: 'y' } }] }],
    endings: [{ id: 'x', title: '甲' }, { id: 'y', title: '乙' }],
  },
  {
    id: 'fx_f3s', title: '標記線', summary: '一條測試用的線。', line: 'fixer', tags: ['female_partner'], start: { kind: 'auto' },
    nodes: [
      { id: 'a', title: '選', kind: 'choice', options: [
        { label: '只有場景', success: { set_flags: ['fx_f3s_only'] } },
        { label: '還有別的', success: { set_flags: ['fx_f3s_only', 'fx_f3s_more'] } },
        { label: '普通', success: { set_flags: ['fx_f3s_more'] } },
      ] },
      { id: 'b', title: '夜裡', kind: 'choice', requires: { flags: ['fx_f3s_only'] }, options: [
        { label: '甲', adult_scene: { when: 'always', gate: 'ai', nature: 'mutual', role: 'guest', goal: 'none', circles: [['$pc', 'npc_monroe']] }, success: { complete: true } },
        { label: '乙', adult_scene: { when: 'always', gate: 'ai', nature: 'mutual', role: 'guest', goal: 'none', circles: [['$pc', 'npc_monroe']] }, success: { complete: true } },
      ] },
      { id: 'c', title: '白天', kind: 'story', requires: { flags: ['fx_f3s_more'] }, success: { complete: true } },
    ],
  },
]

const FEATURES = allFeatures()
function newGame(o: { off?: string[] } = {}): Game {
  const g = new Game({ features: FEATURES, content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: PACK.content }, { id: 'f3', content: { quest: LINES } }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 11 })
  g.state.actors.pc = makeActor({ id: 'pc', name: '測試', role: 'pc', gender: 'female' } as never)
  g.state.pc = 'pc'
  g.state.party = ['pc']
  if (o.off) g.state.rules = { ...g.state.rules, contentOff: o.off } as never
  g.commit(arrive(g.k, g.state, 'b_rustbelt_factory_town'))
  return g
}
const commit = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'test.set', location: { ...g.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試）' } })
/** 把線寫成進行中（可以指定已經做完的點與選了的選項）。 */
function begin(g: Game, id: string, nodes: Record<string, string> = {}, picks: Record<string, string> = {}): Report[] {
  const s = readStore(g.state)
  s.active[id] = { since: toMinutes(g.state.time), via: 'test', nodes, picks, clocks: {}, picked: {} } as never
  return commit(g, [storeChange(s) as Change])
}
const open = (g: Game, q: string, node: string): Report[] => g.launch(QUEST_ACTIVITY, { quest: q, node })
const act = (g: Game, o?: string): Report[] => g.commit(actNode(g.k, g.state, o))
const xpOf = (g: Game): number => ((g.state.actors.pc!.ext?.abilities as { xp?: number } | undefined)?.xp ?? 0)
const done = (g: Game, id: string): string | undefined => readStore(g.state).done[id]?.ending
const meter = (g: Game, kind: string, key: string): number => meterOf(g.k, g.state, kind, key)

describe('不變式 4811：1. extra 的 complete 結束線', () => {
  it('成立的那一筆寫 complete：照它走到結局（true 是 done），歷練只給一次', () => {
    const g = newGame()
    begin(g, 'fx_f3x')
    open(g, 'fx_f3x', 'a')
    const xp = xpOf(g)
    act(g, '做')
    expect(done(g, 'fx_f3x')).toBe('done')
    const got = xpOf(g) - xp
    expect(got).toBeGreaterThan(0)
    commit(g, [{ op: 'time', minutes: 60 } as Change])
    expect(xpOf(g) - xp).toBe(got)
    const h = newGame()
    begin(h, 'fx_f3x')
    open(h, 'fx_f3x', 'a')
    act(h, '不做')
    expect(done(h, 'fx_f3x')).toBe('other')
  })

  it('正式包：只靠 extra 走到結局的 20 條，引擎的舊存檔（全部做完還在進行中）下一份報告就補成走完，不給歷練與錢', () => {
    const own = (n: Rec): boolean => [n.success, n.fail, n.alt, ...(n.options ?? []).flatMap((o: Rec) => [o.success, o.fail, o.alt])].some((o) => JSON.stringify(o ?? null).includes('"complete"'))
    const last = PACK.content.quest!.filter((q) => (q.nodes as Rec[]).some((n) => !own(n) && (n.extra ?? []).some((e: Rec) => e.complete)))
    expect(last.map((q) => q.id)).toHaveLength(20)
    const g = newGame()
    for (const q of last) {
      const xp = xpOf(g)
      const money = { ...g.state.money }
      begin(g, q.id, Object.fromEntries((q.nodes as Rec[]).map((n) => [n.id, 'done'])))
      expect(readStore(g.state).active[q.id], q.id).toBeUndefined()
      expect(done(g, q.id), q.id).toBe('done')
      expect([xpOf(g), g.state.money], q.id).toEqual([xp, money])
    }
  })

  it('舊存檔補結局：沒有寫 complete 的 extra（檢定失敗沒寫結局那種）不動；還有點沒做完的不動', () => {
    const g = newGame()
    begin(g, 'fx_f3m', { a: 'done' }, { a: '甲' })
    expect(readStore(g.state).active.fx_f3m).toBeDefined()
    begin(g, 'fx_f3', { a: 'done' }, { a: '走' })
    expect(readStore(g.state).active.fx_f3).toBeDefined()
  })
})

describe('不變式 4812：2. 結局的字', () => {
  it('接在結局那一拍、進摘要與 <story>；endingDraft 和開起來的報告是同一份；提交後不重複給', () => {
    const g = newGame()
    begin(g, 'fx_f3', { a: 'done' })
    commit(g, [{ op: 'flag', key: storyFlag('fx_f3_a'), value: true } as Change])
    expect(endingDraft(g.k, g.state, 'fx_f3x', 'a')).toBeNull()   // 沒在進行
    const d = endingDraft(g.k, g.state, 'fx_f3', 'b')!
    const end = d.timeline.find((b) => b.tag === END_TAG)!
    expect(end.text).toBe('「測試線」走到了結局：好結局。那盞燈以後一直替你留著。')
    expect(d.outcome.summary).toContain('那盞燈以後一直替你留著')
    expect(d.narration?.story).toContain('結局「好結局」：那盞燈以後一直替你留著。')
    expect(narrateInputOf(g.k, g.state, d, 'report').story).toEqual(d.narration?.story)
    g.commit(d)
    expect(done(g, 'fx_f3')).toBe('good')
  })

  it('沒有 reward.text 看 summary；要選的點、開視窗的點 endingDraft 是 null', () => {
    const g = newGame()
    begin(g, 'fx_f3')
    expect(endingDraft(g.k, g.state, 'fx_f3', 'a')).toBeNull()
    open(g, 'fx_f3', 'a')
    const d = actNode(g.k, g.state, '去她的店裡找夢露')
    expect(d.timeline.find((b) => b.tag === END_TAG)!.text).toBe('「測試線」走到了結局：壞結局。沒有人再提起它。')
    expect(d.narration?.story).toContain('結局「壞結局」：沒有人再提起它。')
  })
})

describe('不變式 4813：3. 開頭帶第一步；這一步的對象', () => {
  it('四種沒有接著開視窗的開頭：第一步的標題與內容在 next', () => {
    const g = newGame()
    const e = questEntry(g.k, 'fx_f3')!
    const next = firstSteps(g.k, g.state, e, startPlan(g.k, g.state, 'fx_f3', 'npc')!.changes)
    expect(next).toEqual(['任務「測試線」的下一個任務點「第一步」：巷口有人等著你。'])
    // 正式包每一條線：開頭之後，現在就做得了的第一步都帶得出來
    const none = PACK.content.quest!.filter((q) => {
      const s = readStore(g.state)
      s.active[q.id] = { since: 0, via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
      return !(q.nodes as Rec[])[0]!.requires && firstSteps(g.k, g.state, questEntry(g.k, q.id)!, [storeChange(s) as Change]).length === 0
    }).map((q) => q.id)
    expect(none).toEqual([])
  })

  const ids = (g: Game, q: string, node: string, option?: string): string[] => {
    const c = compiledNode(g.k, quest(q).nodes.find((n: Rec) => n.id === node) as never)
    return targetIds(g.k, g.state, { entry: questEntry(g.k, q)!, c }, option === undefined ? null : c.options.find((o) => o.label === option)!)
  }

  it('不相干的開頭人物不列；字裡提到的列；主角的線（中間人、夥伴、親密）只寫「她」也算；流竄 AI 線寫「牠」算', () => {
    const g = newGame()
    expect(ids(g, 'fc_kunlun', '3a')).not.toContain('npc_shentang')     // 沈棠的線，這一步是蘇凝在演武場
    expect(ids(g, 'fc_rouge', '4a')).not.toContain('npc_lubo')          // 陸伯的線，這一步是收費站
    expect(ids(g, 'fx_kuga', '3b')).toContain('npc_kuga')               // 「久我把茶杯放下」
    const fd = quest('fd_monroe')
    expect((fd.nodes as Rec[]).some((n) => ids(g, 'fd_monroe', n.id).includes('npc_monroe'))).toBe(true)
  })

  it('摘要的對象、questCast、算關係是同一份：不相干的開頭人物不會被加減好感', () => {
    const g = newGame()
    for (const id of ['npc_monroe']) g.state.actors[id] = makeActor({ id, name: '夢露', role: 'npc', gender: 'female' } as never)
    begin(g, 'fx_f3')
    open(g, 'fx_f3', 'a')
    const plain = actNode(g.k, g.state, '走')
    const withHer = actNode(g.k, g.state, '去她的店裡找夢露')
    const cast = (d: typeof plain): string[] => relateCast(g.state, relateCastAnswers(g.k, { state: g.state, action: d.action ?? '', draft: d })).map((c) => c.id)
    expect([questCast(g.k, g.state, plain), cast(plain)]).toEqual([[], []])
    expect([questCast(g.k, g.state, withHer), cast(withHer)]).toEqual([['npc_monroe'], ['npc_monroe']])
    // 檢定失敗那一句寫的對象
    expect(actNode(g.k, g.state, '翻過圍牆').outcome.summary).not.toContain('對象')
    expect(actNode(g.k, g.state, '說服夢露').outcome.summary).toContain('（對象：夢露）')
  })
})

describe('不變式 4814：4. 敵對值照寫的給', () => {
  it('在冠冕區（×2）、舊港（企業 ×0）做的任務：寫 10 就是 10；同一個效果由事件給照舊乘', () => {
    for (const district of ['coronet', 'oldport']) {
      const g = newGame()
      g.state.location = { ...g.state.location, district } as never
      const ctx = { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never
      const ev = g.k.effects.resolve([{ kind: 'hostility', key: 'eden', amount: 10 } as never], ctx)
      const by = ev.changes.find((c) => c.op === 'meter') as Rec | undefined
      expect(by?.set ?? by?.delta ?? by?.amount ?? 0, district).not.toBe(10)
      begin(g, 'fx_f3')
      g.state.location = { ...g.state.location, district } as never
      open(g, 'fx_f3', 'a')
      const was = meter(g, 'hostility', 'eden')
      const d = actNode(g.k, g.state, '走')
      g.commit(d)
      expect(meter(g, 'hostility', 'eden') - was, district).toBe(10)
    }
  })
})

describe('不變式 4815：5. 🔞 看下一步', () => {
  const marks = (g: Game): Record<string, boolean> => Object.fromEntries(windowView(g.k, g.state)!.options.map((o) => [o.label, o.adult === true]))

  it('任務：新開的只有成人場景的才標；同時開出別的、普通的不標；選下去不擋', () => {
    const g = newGame()
    begin(g, 'fx_f3s')
    open(g, 'fx_f3s', 'a')
    expect(marks(g)).toEqual({ 只有場景: true, 還有別的: false, 普通: false })
    act(g, '只有場景')
    expect(readStore(g.state).active.fx_f3s!.nodes.a).toBe('done')
  })

  it('正式包：D18 的例子標起來，敬酒（同時開出別的步驟）不標', () => {
    const at = (q: string, node: string, flags: string[]): Record<string, boolean> => {
      const g = newGame()
      const n = quest(q).nodes.find((x: Rec) => x.id === node) as Rec
      for (const f of [...flags, ...(n.requires?.flags ?? [])]) g.state.flags[storyFlag(f)] = true
      begin(g, q)
      const s = readStore(g.state)
      s.window = { quest: q, node, step: 'open' } as never
      g.state.ext.quest = s as never
      return marks(g)
    }
    expect(at('cp_shiori', '4a', [])).toMatchObject({ 談條件: true })
    expect(Object.values(at('rg_curio', '3', [])).every(Boolean)).toBe(true)
    expect(at('rg_xian', '2', [])['向凌霄敬酒，在偏廳讓她失態']).toBe(false)
  })

  const event = (g: Game, inline: Rec): Record<string, boolean> => {
    g.launch('event', { inline })
    return Object.fromEntries(eventView(g.k, g.state)!.options.map((o) => [o.text, o.scene]))
  }
  const scene = { when: 'always', gate: 'ai', nature: 'mutual', role: 'guest', goal: 'none', circles: [['$pc', 'npc_monroe']] }

  it('事件：下一段看得到的全部帶場景才標；下一段有別的選項、這一段就結束的不標', () => {
    const body = (second: Rec[]): Rec => ({ id: 'ev_f3', name: '測試', text: '測試。', stages: [{ options: [{ id: 'o1', text: '接' }, { id: 'o2', text: '走', ends: true }] }, { options: second }] })
    expect(event(newGame(), body([{ id: 'x', text: '甲', adult_scene: scene, outcomes: { any: [] } }]))).toEqual({ 接: true, 走: false })
    expect(event(newGame(), body([{ id: 'x', text: '甲', adult_scene: scene, outcomes: { any: [] } }, { id: 'y', text: '乙', outcomes: { any: [] } }]))).toEqual({ 接: false, 走: false })
    // 蠱惑第一次的寫法：帶場景的那一個現在看不到，只剩沒有場景的
    expect(event(newGame(), body([{ id: 'x', text: '甲', need: { kind: 'flag', key: 'nope' }, show_locked: false, adult_scene: scene, outcomes: { any: [] } }, { id: 'y', text: '乙', outcomes: { any: [] } }]))).toEqual({ 接: false, 走: false })
  })

  it('事件：chain 接到的那一件第一段一定是成人場景（鏡廳的面具遊戲）', () => {
    const g = newGame()
    g.launch('event', { event: 'ev_ad_venue_mirrorhall' })
    const by = Object.fromEntries(eventView(g.k, g.state)!.options.map((o) => [o.id, o.scene]))
    expect(by).toMatchObject({ o1: false, o3: true })
  })
})

describe('不變式 4816：6. 任務點進行中：對象當成約在這裡', () => {
  it('視窗開著時自由行動的 relate.cast 回這一步的對象；沒有視窗、不是玩家的行動不回；人不在場照樣開得了', () => {
    const g = newGame()
    const ask = (input = true): string[] => questRelateCast(g.k, { state: g.state, ...(input ? { input: { kind: 'talk' } } : {}) })
    expect([questHere(g.k, g.state), ask()]).toEqual([[], []])
    begin(g, 'fx_f3s', {}, {})
    commit(g, [{ op: 'flag', key: storyFlag('fx_f3s_only'), value: true } as Change])
    open(g, 'fx_f3s', 'b')
    expect(questHere(g.k, g.state)).toEqual(['npc_monroe'])
    expect(ask()).toEqual(['npc_monroe'])
    expect(ask(false)).toEqual([])
    expect(relateCastAnswers(g.k, { state: g.state, action: 'talk', input: { kind: 'talk', text: '嗨' } as never })).toContain('npc_monroe')
  })

  it('戰鬥、輿論戰的結束報告接了任務點的結算：那一拍的對象也算；委託的、沒有任務拍的不算', () => {
    const g = newGame()
    const beat = { layer: 'meat', text: '做完了。', tag: NODE_TAG, data: { quest: 'fx_f3s', node: 'b', branch: 'success' } }
    const d = (action: string, tag = NODE_TAG): never => ({ kind: 'event', action, location: {}, party: [], timeline: [{ ...beat, tag }], changes: [], outcome: { result: 'ok', summary: '' } }) as never
    expect(questCast(g.k, g.state, d('battle.end'))).toEqual(['npc_monroe'])
    expect(questCast(g.k, g.state, d('commission.settle'))).toEqual([])
    expect(questCast(g.k, g.state, d('battle.end', 'battle.end'))).toEqual([])
  })
})

