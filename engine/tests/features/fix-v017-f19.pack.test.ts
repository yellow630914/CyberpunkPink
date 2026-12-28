// v0.1.7 F19（測試 session 第三組的發現）。不變式 4879～4883。全部用正式內容包跑：
// 好感沒寫過就是起始值 10（條件、加減同一個數）；檢定摘要的「對象」只列確定的人、寫明不在場的開頭人物不在場；
// 備忘錄寫得出「做完某一點之後要等多久」；一定扣的錢各種結果不一樣時寫範圍；全套照護沒有重創不說少給；
// 勢力的短名是平常的叫法；世界書說的母帶和任務一致；待一個晚上時間會走。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Effect, Report } from '../../src'
import { Game, clone, effectCtx, meterOf } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { stagePays } from '../../src/features/director/pay'
import { QUEST_ACTIVITY, actNode, questLog } from '../../src/features/quest'
import { convertRequires } from '../../src/features/quest/convert'
import { questEntry, readStore, storeChange } from '../../src/features/quest/model'
import { compiledNode, findNode } from '../../src/features/quest/nodes'
import { questHere, targetIds } from '../../src/features/quest/run'
import { openerOf } from '../../src/features/quest/who'
import { arrive } from '../../src/features/world'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const favor = (g.k.content.get('origin', 'hive') as unknown as Rec).favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formal(seed = 11): Game {
  const g = newFormal()
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
const sys = (g: Game, changes: Change[], kind: 'system' | 'event' = 'system'): Report[] =>
  g.commit({ kind, action: `${kind}.test`, location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } })
const fx = (g: Game, effects: Effect[]): void => {
  const r = g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  sys(g, r.changes)
}
const go = (g: Game, block: string, at?: string): void => { g.commit(at ? arrive(g.k, g.state, block, at) : arrive(g.k, g.state, block)); clearEvents(g) }
/** 直接把一條線放進進行中，立好旗標。 */
function force(g: Game, quest: string, flags: string[], kind: 'system' | 'event' = 'system'): void {
  const store = readStore(g.state)
  store.active[quest] = { since: 0, via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  sys(g, [storeChange(store), ...flags.map((f): Change => ({ op: 'flag', key: `story:${f}`, value: true }))], kind)
}

/** 這條線的這幾點做完了（選擇點記選了哪個選項），下一份報告會照條件把點打開。 */
function walked(g: Game, quest: string, done: string[], picks: Record<string, string> = {}, flags: string[] = []): void {
  const store = readStore(g.state)
  store.active[quest] = { since: 0, via: 'test', nodes: Object.fromEntries(done.map((n) => [n, 'done'])), picks, clocks: {}, picked: {} } as never
  sys(g, [storeChange(store), ...flags.map((f): Change => ({ op: 'flag', key: `story:${f}`, value: true }))])
  sys(g, [{ op: 'time', minutes: 10 } as never])
}
const row = (g: Game, quest: string) => questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === quest)!
const label = (quest: string, node: string, part: string): string => (FORMAL.content.quest!.find((q) => q.id === quest)!.nodes as Rec[]).find((n) => n.id === node)!.options.map((o: Rec) => o.label as string).find((l: string) => l.includes(part))!

describe('不變式 4879：好感的起始值', () => {
  it('沒寫進存檔時當 10：min 10 成立、min 11 不成立；加 5 之後是 15', () => {
    const g = formal()
    expect(g.state.meters.favor?.kaleido).toBeUndefined()
    const holds = (min: number): boolean => {
      const r = convertRequires(g.k, { favor: { kaleido: { min } } })
      expect(r.problems).toEqual([])
      return r.conditions.every((c) => g.k.conditions.test(c, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }))
    }
    expect([meterOf(g.k, g.state, 'favor', 'kaleido'), holds(10), holds(11)]).toEqual([10, true, false])
    fx(g, [{ kind: 'favor', key: 'kaleido', amount: 5 } as Effect])
    expect(meterOf(g.k, g.state, 'favor', 'kaleido')).toBe(15)
  })
})

describe('不變式 4880：檢定的對象', () => {
  const at = (g: Game, q: string, node: string, option?: string) => {
    const c = compiledNode(g.k, findNode(questEntry(g.k, q)!, node)!)
    return targetIds(g.k, g.state, { entry: questEntry(g.k, q)!, c }, option === undefined ? null : c.options.find((o) => o.label === option)!)
  }
  it('字裡寫明人不在這裡的開頭人物不算在場：陸伯不去、瑪拉還在等你的消息、縫縫要你去刀巷；別的步驟照舊', () => {
    const g = formal()
    expect(at(g, 'fx_lu', '2')).not.toContain('npc_lubo')
    expect(at(g, 'fx_mara', '3a')).not.toContain('npc_mara')
    expect(at(g, 'pth_ripper', '2')).not.toContain('npc_fengfeng')
    expect(at(g, 'fx_lu', '1')).toContain('npc_lubo')
    expect(at(g, 'fx_mara', '4')).toContain('npc_mara')
    expect(at(g, 'pth_ripper', '1')).toContain('npc_fengfeng')
  })
  it('摘要的「對象」只列資料寫明的與選項寫出名字的：和橘靜談不寫成對象千早；人仍然在場', () => {
    let seen = 0
    for (let seed = 1; seed < 40 && seen < 2; seed++) {
      const g = formal(seed)
      force(g, 'fx_chihaya', ['fx_chihaya_escorted'])
      fx(g, [{ kind: 'affinity', key: 'npc_chihaya', amount: 60 } as Effect])
      go(g, 'b_sakuramachi_theater', 'F4')
      g.launch(QUEST_ACTIVITY, { quest: 'fx_chihaya', node: '4' })
      expect(questHere(g.k, g.state)).toContain('npc_chihaya')
      const s = actNode(g.k, g.state, label('fx_chihaya', '4', '談')).outcome.summary
      expect(s).not.toContain('對象')
      if (/沒成功/.test(s)) seen++
    }
    expect(seen).toBe(2)
  })
})

describe('不變式 4881：備忘錄：做完之後要等一陣子的下一步', () => {
  it('向陸伯借了錢：寫要等 8 週；不借、還沒收帳的不寫；三天後再見面的寫 3 天', () => {
    const g = formal()
    walked(g, 'fx_lu', ['1'], { 1: label('fx_lu', '1', '借，') }, ['fx_lu_loan'])
    expect(row(g, 'fx_lu').open).toEqual([])
    const next = row(g, 'fx_lu').next!
    expect(next.map((n) => n.node)).toEqual(['1b', '2'])
    expect(next[0]!.why).toMatch(/^做完「.+」之後要等 8 週$/)
    expect(next[1]!.why).toContain('之後要等 8 週')

    const h = formal()
    walked(h, 'fx_lu', ['1'], { 1: label('fx_lu', '1', '不借') })
    expect(JSON.stringify(row(h, 'fx_lu').next ?? [])).not.toContain('要等')

    const b = formal()
    walked(b, 'bq_viv', ['bq_viv_1'], {}, ['bq_viv_1'])
    expect(row(b, 'bq_viv').next!.map((n) => [n.node, /之後要等 3 天/.test(n.why)])).toEqual([['bq_viv_2', true]])
  })
  it('日子到了、旗標立了就不再寫要等', () => {
    const g = formal()
    walked(g, 'fx_lu', ['1'], { 1: label('fx_lu', '1', '借，') }, ['fx_lu_loan'])
    sys(g, [{ op: 'flag', key: 'fx_lu_repaid', value: true } as Change])
    sys(g, [{ op: 'time', minutes: 10 } as never])
    expect(JSON.stringify([row(g, 'fx_lu').open, row(g, 'fx_lu').next ?? []])).not.toContain('要等')
    expect(row(g, 'fx_lu').open.map((n) => n.node)).toContain('1b')
  })
})

describe('不變式 4882、4883：事件與效果的字', () => {
  const ev = (id: string): Rec => FORMAL.content.event!.find((e) => e.id === id)!
  it('一定扣的錢各種結果不一樣：給最少與最多；一樣的只給一個', () => {
    const pays = stagePays(ev('ev_st_sleep_robbed').options as never)
    expect(pays).toEqual([[], [{ wallet: 'cash', amount: 30, up_to: 80 }], []])
    expect(stagePays([{ outcomes: { any: [{ kind: 'cash', amount: -50 }] }, need: { kind: 'money', wallet: 'cash', min: 50 } }] as never)).toEqual([[{ wallet: 'cash', amount: 50 }]])
  })
  it('全套照護（沒寫部位）沒有重創可治：不說少給；指定部位的照舊說明', () => {
    const g = formal()
    const of = (e: Rec) => g.k.effects.resolve([e] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    const all = of({ kind: 'wound_heal' }), arm = of({ kind: 'wound_heal', part: 'limb' })
    expect([all.changes, all.clamps, all.errors]).toEqual([[], [], []])
    expect(JSON.stringify(arm.clamps)).toContain('身上沒有那種重創')
  })
  it('勢力的短名是平常的叫法', () => {
    const short = Object.fromEntries(FORMAL.content.faction!.map((f) => [f.id, f.short]))
    expect(short).toMatchObject({ kaleido: '萬華鏡', eden: '伊甸園', angel: '天使急救', netvigil: '貞網局', hizakura: '緋櫻' })
  })
  it('世界書的母帶和任務一致：鎖在舊棚，不在薇薇安手上', () => {
    const lore = (id: string): string => FORMAL.content.lore_entry!.find((e) => e.id === id)!.content
    for (const id of ['lore_npc_006', 'lore_secret_006', 'lore_secret_044']) expect(lore(id)).not.toMatch(/母帶(現在還)?在她|手上那[捲卷]母帶|把那捲母帶拿出來/)
    expect(lore('lore_secret_006')).toContain('舊棚')
  })
  it('待一個晚上、被帶去盤查：時間會走', () => {
    const node = (q: string, n: string): Rec => (FORMAL.content.quest!.find((x) => x.id === q)!.nodes as Rec[]).find((x) => x.id === n)!
    const hours = (o: Rec): number => (o.effects as Rec[]).filter((e) => e.kind === 'time').reduce((a, e) => a + (e.hours ?? 0), 0)
    expect(node('fx_lu', '3').options.map((o: Rec) => hours(o.success))).toEqual([8, 8])
    expect(hours(node('fx_kuga', '2a').success)).toBe(2)
  })
})

describe('不變式 4949：自己開始的夥伴線，字裡只寫「她」時也認得是誰', () => {
  it('奈奈「離開舊港」、其餘四條夥伴線的開頭人物都在這一步的對象裡', () => {
    const g = formal()
    const leave = questEntry(g.k, 'cp_nana')!
    expect(targetIds(g.k, g.state, { entry: leave, c: compiledNode(g.k, findNode(leave, '3c')!) }, null)).toEqual(['npc_nana'])
    for (const [quest, who] of [['cp_mugi', 'npc_xiaomai'], ['cp_cheng', 'npc_cheng'], ['cp_nana', 'npc_nana'], ['cp_akari', 'npc_akari'], ['cp_mashiro', 'npc_mashiro']] as const) expect(openerOf(questEntry(g.k, quest)!), quest).toBe(who)
  })
})
