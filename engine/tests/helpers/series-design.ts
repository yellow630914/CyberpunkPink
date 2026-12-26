// SD-6 的驗收測試共用的（不是測試檔；dev/work/quest-designer-v2.md 的 SD-6）：正式世界裡的一份系列稿（何伯：一條任務、五件事件），
// 手寫、不經 AI；和把組好的包疊上正式世界開一局、走過去、選一個選項的小工具。

import { ActionBlocked, Game, buildView } from '../../src'
import type { ContentEntry, DesignerNode, DesignerOutline, DesignerSettings, Report, SeriesEventDraft, SeriesPerson, SeriesPlan, SeriesPlanItem, SeriesSettings, WorldContext, WorldView } from '../../src'
import { SERIES_NEW_PERSON } from '../../src/shell/ai/seriesDesigner'
import { RULES_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { allFeatures } from '../../src/features'
import { buildCreationReport } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { actNode, openNode } from '../../src/features/quest/run'
import { rewardSlots, startDesign } from '../../src/studio/designer'
import type { QuestDesign } from '../../src/studio/designer'
import type { SeriesDesign, SeriesDesigner, SeriesPackEntry } from '../../src/studio/designer/series'
import * as series from '../../src/studio/designer/series'
import { makePack } from '../../src/testkit'
import { closeEvents, commitChanges, draftFor, packContent, pass, type Rec } from './0cs-pack'

/** SD-6 要做的函式：還沒做時一條一條失敗（不是整個檔案跑不起來）。做完之後可以換成直接 import。 */
export const sd6 = new Proxy({} as SeriesDesigner, {
  get(_t, name) {
    const fn = (series as Rec)[String(name)]
    if (typeof fn !== 'function') throw new Error(`還沒做：${String(name)}（SD-6；src/studio/designer/series/index.ts）`)
    return fn
  },
})

/** SD-8 起的測試用的同一組（名字分開只是讓紅的那一刻看得出是哪一張單）。 */
export const sd8 = sd6

export const PACK = 'mine'
export const HEBO = 'npc_hebo'
const ATRIUM = 'b_hive_atrium', TOWER = 'b_hive_tower4'
export const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T

let ctx: WorldContext | null = null
/** 正式世界＋規則包＋一個空的玩家的包。 */
export const worldCtx = (): WorldContext => (ctx ??= { tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, { id: 'base', content: packContent() }], packs: [makePack('player', {}, { id: PACK })] } as unknown as WorldContext)
let view: WorldView | null = null
export const worldView = (): WorldView => (view ??= buildView(worldCtx()))

// ---- 稿 ----

export const SETTINGS: SeriesSettings = { request: '替何伯做一個小系列：他在等一封不會來的信。', districts: ['hive'], person: HEBO, quests: 1, events: 5, tags: [] }
export const ADULT: SeriesSettings = { ...SETTINGS, tags: ['female_partner'] }
export const planItem = (key: string, kind: 'quest' | 'event', o: Partial<SeriesPlanItem> = {}): SeriesPlanItem =>
  ({ key, kind, title: `第${key}件`, gist: `${key} 發生的事。`, moment: kind === 'event' ? 'street' : '', block: kind === 'event' ? ATRIUM : '', facility: '', after: [], on: 'any', affinity: 0, who: [], ...o })
/** 遇見 → 任務（好感 20）→ 成功：在家裡；失敗：街上；成功之後照線索找過去；遇見談不成之後在四號塔的店裡。 */
export const PLAN: SeriesPlan = {
  title: '樓長的信', summary: '何伯在等一封信。', slug: 'hebo_letter',
  items: [
    planItem('meet', 'event', { title: '樓梯間的信箱', who: [HEBO] }),
    planItem('find', 'quest', { title: '寄信的人', after: ['meet'], affinity: 20, who: [HEBO] }),
    planItem('thanks', 'event', { title: '門縫裡的回信', moment: 'home', block: '', after: ['find'], on: 'good' }),
    planItem('regret', 'event', { title: '空的信箱', after: ['find'], on: 'bad' }),
    planItem('old', 'event', { title: '舊郵局', moment: 'lead', after: ['find'], on: 'good' }),
    planItem('shop', 'event', { title: '麵攤的閒話', moment: 'facility', block: ATRIUM, facility: 'F6', after: ['meet'], on: 'bad', who: [HEBO, 'npc_lian'] }),
  ],
}
const NO = { skill: '', dc: 0 }
const cash = (amount: number) => ({ kind: 'cash' as const, who: '', amount, item: '', qty: 0 })
const like = (amount: number) => ({ kind: 'affinity' as const, who: HEBO, amount, item: '', qty: 0 })
export const eventDraft = (key: string, o: Partial<SeriesEventDraft> = {}): SeriesEventDraft => ({
  key, text: `${key} 的正文。`, hint: '',
  options: [
    { text: '試著交涉', check: { skill: 'negotiate', dc: 13 }, success: [like(5)], fail: [] },
    { text: '算了', check: NO, success: [], fail: [] },
  ],
  ...o,
})
export const EVENTS: Record<string, SeriesEventDraft> = {
  meet: eventDraft('meet', {
    options: [
      { text: '幫他撬開信箱', check: { skill: 'negotiate', dc: 13 }, success: [like(5), cash(-30)], fail: [cash(-50)] },
      { text: '替他付修理費', check: NO, success: [cash(-80), like(3)], fail: [] },
      { text: '聽他說完', check: NO, success: [like(1)], fail: [] },
    ],
  }),
  thanks: eventDraft('thanks'), regret: eventDraft('regret'), old: eventDraft('old', { hint: '有人在天井看過那個寄信的人。' }), shop: eventDraft('shop'),
}
const NO_FIGHT = { foes: [], defeat: '' }, NO_CHECK = { attr: '', skill: '', dc: 0 }
const OUTLINE: DesignerOutline = {
  title: '寄信的人', summary: '找出每個月寄信的人。', slug: 'letter_sender', start: { kind: 'auto', npc: '', block: '', facility: '', district: '', text: '何伯把信交給你。' },
  beats: [{ key: 'ask', title: '舊信封', kind: 'choice', at: { where: 'block', id: ATRIUM, facility: '', floor: 0 }, who: [HEBO], after: [], gist: '決定要不要說出來' }],
  endings: [{ key: 'done', title: '找到了', summary: '他答應再寫一封。', failed: false }, { key: 'lost', title: '沒找到', summary: '信箱空著。', failed: true }],
}
const NODES: DesignerNode[] = [{
  key: 'ask', text: '信封上的郵戳是舊郵局的。', check: NO_CHECK, fight: NO_FIGHT, success: '', fail: '', ends: '', fail_ends: '',
  options: [
    { label: '說出來', text: '', check: NO_CHECK, fight: NO_FIGHT, success: '何伯點頭。', fail: '', ends: 'done', fail_ends: '' },
    { label: '不說', text: '', check: NO_CHECK, fight: NO_FIGHT, success: '何伯沒有再問。', fail: '', ends: 'lost', fail_ends: '' },
  ],
}]
export const questSettings = (s: SeriesSettings = SETTINGS): DesignerSettings => ({ request: s.request, prefix: 'oth', districts: s.districts, people: s.person ? [s.person] : [], tags: s.tags })
/** 寫好的一條任務（三個階段都是 done）。 */
export function questDesign(o: { outline?: Partial<DesignerOutline>; settings?: SeriesSettings } = {}): QuestDesign {
  const d = startDesign(worldView(), questSettings(o.settings))
  const outline = { ...json(OUTLINE), ...o.outline }, nodes = json(NODES)
  const slots = rewardSlots(outline, nodes)
  return { ...d, outline, nodes, slots, rewards: slots.map((s) => ({ slot: s.slot, xp: 5, effects: [] })), status: { outline: 'done', nodes: 'done', rewards: 'done' }, outcome: 'done' }
}
/** 全部寫好的一個系列。 */
export function written(o: { settings?: SeriesSettings; plan?: SeriesPlan } = {}): SeriesDesign {
  const d = sd6.startSeries(worldView(), o.settings ?? SETTINGS)
  return { ...d, plan: json(o.plan ?? PLAN), quests: { find: questDesign({ settings: o.settings }) }, events: json(EVENTS), outcome: 'done' }
}

/** 新的人物（SD-8）：槍手兼改造師，中午在麵攤、深夜在四號塔。 */
export const AHSU: SeriesPerson = {
  slug: 'ahsu', name: '阿絮', gender: 'female', age: 27, occupation: '修槍的', note: '在麵攤後面修槍的人', home: TOWER, paths: ['gunner', 'medic'],
  haunts: [{ block: ATRIUM, facility: 'F6', time: ['noon', 'afternoon'] }, { block: TOWER, facility: '', time: ['late'] }], kit: ['wpn_m2_issue_pistol', 'wear_alley_hoodie'],
  appearance: '個子高，左手少一節手指。', outfit: '洗白的工作服。', personality: '話少，問一句答一句。', background: '以前替幫派修槍。', work: '修槍、換零件。', wants: '找回被拿走的那把槍。',
  fears: '', leanings: '慢熟。', hook: '她請人去打聽那把槍的下落。', lines: ['槍留著，人走。'], knows: [{ npc: HEBO, rel: '付房租給他' }],
}
export const NEW: SeriesSettings = { ...SETTINGS, request: '替一個修槍的人做一個小系列。', person: SERIES_NEW_PERSON }
/** 同一份系列，主要的人是新的人物：何伯的地方都換成她。 */
export function withPerson(): SeriesDesign {
  const d = json(written()), swap = <T,>(v: T): T => JSON.parse(JSON.stringify(v).replaceAll(`"${HEBO}"`, `"${SERIES_NEW_PERSON}"`)) as T
  return sd8.recutSeries(worldView(), { ...d, settings: { ...NEW }, person: json(AHSU), plan: swap(d.plan), quests: swap(d.quests), events: swap(d.events) }, NEW)
}

// ---- 組好的包拿去玩 ----

export const contentOf = (entries: readonly SeriesPackEntry[]): Record<string, ContentEntry[]> => {
  const out: Record<string, ContentEntry[]> = {}
  for (const e of entries) (out[e.kind] ??= []).push(json(e.entry))
  return out
}
/** 規則包＋正式包＋組好的系列開一局（嚴格載入：有一筆載不進去就丟錯），開場的事件走完，停在這個種子。 */
export function playSeries(entries: readonly SeriesPackEntry[], seed = 7): Game {
  const g = new Game({ features: allFeatures(), content: [RULES_PACK, { id: 'base', content: packContent() }, { id: PACK, content: contentOf(entries) }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  closeEvents(g)
  return g
}

const PLACES = {
  street: { point: 'enter_block', where: { district: 'hive', block: ATRIUM } },
  noodle: { point: 'enter_facility', where: { district: 'hive', block: ATRIUM, facility: 'diner', marker: 'F6' } },
  grocery: { point: 'enter_facility', where: { district: 'hive', block: ATRIUM, facility: 'fixer_shop', marker: 'F1' } },
  tower: { point: 'enter_block', where: { district: 'hive', block: TOWER } },
  home: { point: 'home', where: { district: 'hive', block: TOWER } },
} as const
/** 走到一個地方（報告帶那個觸發點，和走路、進店、回家發的一樣）；回傳開起來的事件的 id，沒有是 null。 */
export function visit(g: Game, place: keyof typeof PLACES | { lead: string }): string | null {
  const t = typeof place === 'string' ? PLACES[place] : { point: 'lead', where: { lead: place.lead, district: 'hive', block: ATRIUM } }
  g.commit({ kind: 'action', action: 'test.step', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 5 }], triggers: [{ point: t.point, where: { ...t.where } }], outcome: { result: 'ok', summary: '走過去。' } } as never)
  return eventView(g.k, g.state)?.event ?? null
}
/** 走到那裡 n 次（每次過一天），把遇到的事件關掉（第一個選得了的選項）；回傳遇到的事件的 id。 */
export function wander(g: Game, place: keyof typeof PLACES, n: number): string[] {
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    commitChanges(g, [{ op: 'time', minutes: 1440 }] as never)
    closeEvents(g)
    const id = visit(g, place)
    if (id) out.push(id)
    closeEvents(g)
  }
  return out
}
export const pick = (g: Game, option: string): Report[] => g.commit(chooseOption(g.k, g.state, option))
/** 直接設好感、立旗標，再過一天（條件成立就開始的任務在每天早上 8 點檢查一次）。 */
export const affinity = (g: Game, set: number): void => { commitChanges(g, [{ op: 'meter', kind: 'affinity', key: HEBO, set }] as never); pass(g, 1440) }
export const flag = (g: Game, key: string): void => { commitChanges(g, [{ op: 'flag', key, value: true }] as never); pass(g, 1440) }
export const broke = (g: Game): void => { if (g.state.money.cash > 0) commitChanges(g, [{ op: 'cash', delta: -g.state.money.cash }] as never) }
/** 把那條任務的唯一一點走完：option 是選項的字。 */
export function finish(g: Game, quest: string, option: string): void {
  commitChanges(g, [{ op: 'map.at', to: null }, { op: 'location', to: { district: 'hive', block: ATRIUM } }] as never) // 走出家門、站到那個街區
  try { g.commit(openNode(g.k, g.state, quest, '1')) } catch (e) { if (e instanceof ActionBlocked) throw new Error(`任務點開不了：${e.message}`); throw e }
  g.commit(actNode(g.k, g.state, option))
  closeEvents(g)
}
