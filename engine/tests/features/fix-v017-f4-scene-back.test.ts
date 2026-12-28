// v0.1.7 F4（測試 Q6）：任務視窗都離得開、開得起來。不變式 4812、4818、4829～4831：
// 任務點走到成人場景的確認框時可以「先不做」：場景當作沒開過（不結算、不花時間、不發 activity.end），那一步回到還沒做的樣子，選項可以重選；
// 擲過、打過才走到的記住那一次的結果，再做同一個不重擲，上一次沒成功的不能換別的選項；為這一場生的臨時對象清掉。只有還沒有任何行動時可以。
// 內建任務寫死設定的輿論戰，每一場的起始格都擺得下去。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it, vi } from 'vitest'
import type { Change, Effect, Report } from '../../src'
import { ActionBlocked, Game, clone, effectCtx } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { startDraft } from '../../src/features/opinion'
import { QUEST_ACTIVITY, actNode, leaveNode, questLog, talkQuest, windowOf, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { topicRows } from '../../src/features/quest/triggers'
import { sceneCancel, sceneCancelBlock, sceneRawOf, sceneSkip } from '../../src/features/scene'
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

/** 直接開一個任務點（跳過地點與條件：把內容的 at、requires 拿掉的一份正式包）。 */
function bare(quest: string, node: string, seed = 11): Game {
  const pack = structuredClone(FORMAL)
  const n = pack.content.quest!.find((q) => q.id === quest)!.nodes.find((x: Rec) => x.id === node)
  delete n.at
  delete n.requires
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: pack.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  go(g, 'b_hive_tower4')
  force(g, quest, [])
  return g
}
const nodeState = (g: Game, quest: string, node: string): unknown => readStore(g.state).active[quest]?.nodes[node]
const open = (g: Game, quest: string, node: string): Report[] => g.launch(QUEST_ACTIVITY, { quest, node })
const people = (g: Game): string[] => Object.keys(g.state.actors).sort()

it('不變式 4829：自帶場景的故事點（詩織「頂樓的房間」）：先不做就回到還沒開；再開一次照樣進得了，略過之後走到結局', () => {
  const g = bare('cp_shiori', '5')
  const before = { time: clone(g.state.time), money: clone(g.state.money), record: clone(g.state.actors[g.state.pc!]!.ext.sex_record ?? null) }
  open(g, 'cp_shiori', '5')
  expect(sceneRawOf(g.state)).toBeTruthy()
  expect(windowOf(g.state)).toMatchObject({ step: 'wait', launched: 'scene' })
  expect(() => leaveNode(g.k, g.state)).toThrow(ActionBlocked)
  expect(sceneCancelBlock(g.k, g.state)).toBeNull()
  const [r] = g.commit(sceneCancel(g.k, g.state))
  expect(r!.outcome.summary).toBe('你決定先不要，「頂樓的房間」這一步還沒做。')
  expect(sceneRawOf(g.state)).toBeNull()
  expect(windowOf(g.state)).toBeNull()
  expect(g.k.activity.active(g.state)).toEqual([])
  expect(nodeState(g, 'cp_shiori', '5')).toBe('open')
  expect({ time: g.state.time, money: g.state.money, record: g.state.actors[g.state.pc!]!.ext.sex_record ?? null }).toEqual(before)
  expect(readStore(g.state).active.cp_shiori!.held).toBeUndefined()
  expect(g.state.reports.some((x) => x.action === 'scene.start' && !x.retracted && !(x as unknown as Rec).folded)).toBe(false)
  // 沒有場景時不能先不做
  expect(() => sceneCancel(g.k, g.state)).toThrow(ActionBlocked)
  open(g, 'cp_shiori', '5')
  g.commit(sceneSkip(g.k, g.state))
  expect(readStore(g.state).done.cp_shiori?.ending).toBe('end_live')
})

it('不變式 4829：選項帶場景、不用擲骰：先不做回到選項，可以重選別的，也可以先放著；為這一場生的臨時對象清掉', () => {
  const g = bare('fc_nectar', '2')
  const who = people(g)
  open(g, 'fc_nectar', '2')
  g.commit(actNode(g.k, g.state, '接受流動體驗'))
  expect(people(g).length).toBe(who.length + 1)
  g.commit(sceneCancel(g.k, g.state))
  expect(people(g)).toEqual(who)
  expect(windowOf(g.state)).toEqual({ quest: 'fc_nectar', node: '2', step: 'open' })
  const v = windowView(g.k, g.state)!
  expect(v.options.length).toBeGreaterThan(0)
  expect(v.can_leave).toBe(true)
  expect(v.options.find((o) => o.label === '接受流動體驗')!.locked).toBeNull()
  g.commit(leaveNode(g.k, g.state))
  expect(windowOf(g.state)).toBeNull()
  expect(nodeState(g, 'fc_nectar', '2')).toBe('open')
})

it('不變式 4829：擲過才走到場景：先不做之後再選同一個不重擲、照上一次的結果；沒成功走到的，別的選項不能再選；讀檔後照樣', () => {
  // 找一顆「掙開束帶」失敗的種子
  let g: Game | null = null
  for (let seed = 1; seed < 40 && !g; seed++) {
    const t = bare('vl_ezekiel', 'vl_ezekiel_1', seed)
    open(t, 'vl_ezekiel', 'vl_ezekiel_1')
    t.commit(actNode(t.k, t.state, '抗拒，用力掙開束帶'))
    if (sceneRawOf(t.state)) g = t
  }
  expect(g, '沒有找到失敗的種子').toBeTruthy()
  g!.commit(sceneCancel(g!.k, g!.state))
  const active = readStore(JSON.parse(JSON.stringify(g!.state))).active.vl_ezekiel!
  expect(active.held).toEqual({ vl_ezekiel_1: { option: '抗拒，用力掙開束帶', branch: 'fail' } })
  const v = windowView(g!.k, g!.state)!
  const opt = (label: string) => v.options.find((o) => o.label === label)!
  expect(opt('抗拒，用力掙開束帶')).toMatchObject({ locked: null, action: null })
  expect(opt('抗拒，用力掙開束帶').check).toBeUndefined()
  expect(opt('抗拒，從束帶裡滑出手').locked).toBe('你已經選過「抗拒，用力掙開束帶」而且沒有成功，只能接著做那一個。')
  expect(() => actNode(g!.k, g!.state, '抗拒，從束帶裡滑出手')).toThrow(ActionBlocked)
  // 放著、再開，還是記得
  g!.commit(leaveNode(g!.k, g!.state))
  open(g!, 'vl_ezekiel', 'vl_ezekiel_1')
  const again = g!.commit(actNode(g!.k, g!.state, '抗拒，用力掙開束帶'))
  expect(again.flatMap((r) => r.timeline).some((b) => b.roll)).toBe(false)
  expect(sceneRawOf(g!.state)).toBeTruthy()
  g!.commit(sceneSkip(g!.k, g!.state))
  expect(readStore(g!.state).active.vl_ezekiel?.held).toBeUndefined()
})

it('不變式 4829：不是任務點開的場景沒有「先不做」：說得出原因，場景不動', () => {
  const g = formal()
  g.launch('scene', { solo: true, place: '住處' }, { by: 'ui', ref: 'solo_home' })
  expect(sceneCancelBlock(g.k, g.state)).toBe('這一場不能先不做：可以進入，或略過。')
  expect(() => sceneCancel(g.k, g.state)).toThrow(ActionBlocked)
  expect(sceneRawOf(g.state)).toBeTruthy()
})

it('不變式 4830：內建任務的輿論戰每一場都開得起來（以前詩織的起始格寫在不能開場的夜鶯直播，按了沒有反應）', () => {
  const g = formal()
  let n = 0
  for (const q of FORMAL.content.quest!) for (const node of q.nodes as Rec[]) for (const h of [node, ...((node.options ?? []) as Rec[])]) {
    if (!h.opinion?.setup) continue
    n++
    expect(() => startDraft(g.k, g.state, clone(h.opinion.setup), { by: 'quest' }), `${q.id} ${node.id}`).not.toThrow()
  }
  expect(n).toBeGreaterThan(10)
})

it('不變式 4831：隊上的人算在場：真白在隊上，到她的車廠（同一塊街區）就能談「雛」的開頭；在別的街區不行', () => {
  const g = formal()
  sys(g, [{ op: 'flag', key: 'story:cp_mashiro_flew', value: true }])
  fx(g, [{ kind: 'roster_add', who: 'npc_mashiro' } as unknown as Effect])
  sys(g, [{ op: 'meter', kind: 'affinity', key: 'npc_mashiro', delta: 60 } as Change])
  g.state.party = [g.state.pc!, 'npc_mashiro']
  const row = (): { block?: string } | undefined => topicRows(g.k, g.state, 'npc_mashiro').find((t) => t.id === 'quest:cp_mashiro_mech')
  g.commit(arrive(g.k, g.state, 'b_oldport_pier', 'F6'))
  clearEvents(g)
  expect(row()).toBeTruthy()
  expect(row()!.block).toBeUndefined()
  expect(() => talkQuest(g.k, g.state, 'cp_mashiro_mech')).not.toThrow()
  g.commit(arrive(g.k, g.state, 'b_hive_tower4'))
  clearEvents(g)
  expect(() => talkQuest(g.k, g.state, 'cp_mashiro_mech')).toThrow(ActionBlocked)
})

it('不變式 4818：布丁的「授權」：身上 200 付不起 450（以前照樣過、扣到 0），450 剛好夠；別的選項照樣能選', () => {
  const g = bare('nb_pudding', 'nb_pudding_1')
  g.state.money.cash = 200
  open(g, 'nb_pudding', 'nb_pudding_1')
  const locks = () => windowView(g.k, g.state)!.options.map((o) => o.locked)
  expect(locks()).toEqual(['現金不夠（要 450，現在 200）。', null, null])
  expect(() => actNode(g.k, g.state, '付授權費 C$450')).toThrow(ActionBlocked)
  expect(g.state.money.cash).toBe(200)
  g.state.money.cash = 450
  expect(locks()).toEqual([null, null, null])
  g.commit(actNode(g.k, g.state, '付授權費 C$450'))
  expect(g.state.money.cash).toBe(0)
})

it('不變式 4812：沒有列結局的線走完：日誌的結局只寫「已完成」，不露 id', () => {
  const g = formal()
  const s = readStore(g.state)
  s.done.ntr_club = { ending: 'done', day: 1, picks: {} }
  s.done.nb_pudding = { ending: 'won', day: 1, picks: {} }
  sys(g, [storeChange(s)])
  const title = (id: string) => questLog(g.k, g.state).flatMap((x) => x.quests).find((q) => q.id === id)!.ending!.title
  expect(title('ntr_club')).toBe('已完成')
  expect(title('nb_pudding')).not.toMatch(/^(won|已完成)$/)
})
