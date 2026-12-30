// 系列設計師的接線（規格 dev/work/quest-designer-v2.md 第 3.7 節與第 9.2 節的對照表）：稿與大綱變成要放進世界包的系列、任務、事件、線索，和新的人物。
// AI 與玩家只寫代號、先後與內容；id、旗標、條件、保底、線索、金額門檻都在這裡算。純函式：同一份稿每次組出一樣的東西。不夾值、不掃字。
//
// 旗標：s:<系列>:<代號> 是「這件事件答過了」，後面再加 :good（成功，或沒有檢定）與 :bad（失敗）。

import type { ContentEntry } from '../../../core'
import { clone } from '../../../core'
import { isAdultDesign } from '../../../shell/ai/questDesigner'
import type { DesignerEffect, DesignerScene } from '../../../shell/ai/questDesigner'
import type { SeriesEventDraft, SeriesOption, SeriesPlanItem } from '../../../shell/ai/seriesDesigner'
import { SERIES_NEW_PERSON, optionCost } from '../../../shell/ai/seriesDesigner'
import { STREET_TRIGGERS } from '../../world/eventPlace'
import type { WorldView } from '../../world/types'
import { findEntry, takenIds, uniqueId, winnerOf } from '../../world/view'
import { assembleQuest, effectOf, someTimes } from '../assemble'
import type { QuestDesign } from '../types'
import { isReady, itemOf, itemsOf, linkOf, own, swapId } from './common'
import { newPersonOf, personEntry } from './person'
import type { SeriesDesign, SeriesIds, SeriesPackEntry } from './types'
import { SERIES_EVENT_WEIGHT, SERIES_PERSON_KEY, SERIES_SKIP_AFFINITY, SERIES_SKIP_EXTRA } from './types'

type Rec = Record<string, unknown>
type Side = 'good' | 'bad'

const QUEST_PREFIX = 'oth_', EVENT_PREFIX = 'ev_', LEAD_PREFIX = 'l_', PERSON_PREFIX = 'npc_'
const AFFINITY_MAX = 100
/** id 太長遊戲不收（核心的 isId 是 80 個字）：系列與每一筆各留一段，撞到時還要接編號。 */
const SERIES_ID_MAX = 40, ENTRY_ID_MAX = 72

/** 每一筆的 id。放過世界包的（design.ids）沿用；沒有的取新的，避開世界裡有的與這個系列用過的。回傳的只有還在大綱裡的那幾件。 */
function idsOf(view: WorldView, d: SeriesDesign, slug: string): SeriesIds {
  const old: SeriesIds = d.ids ?? { series: '', items: {}, leads: {} }
  const used = [...Object.values(old.items), ...Object.values(old.leads)]
  const taken = { quest: takenIds(view, 'quest'), event: takenIds(view, 'event'), lead: takenIds(view, 'lead') }
  for (const id of used) for (const set of Object.values(taken)) set.add(id)
  const give = (kind: keyof typeof taken, base: string): string => {
    const id = uniqueId(base.slice(0, ENTRY_ID_MAX), taken[kind])
    taken[kind].add(id)
    return id
  }
  const ids: SeriesIds = { series: old.series || uniqueId(slug.slice(0, SERIES_ID_MAX), takenIds(view, 'series')), items: {}, leads: {} }
  for (const x of itemsOf(d)) {
    const link = linkOf(d, x), ready = isReady(d, x)
    if (link !== undefined) { ids.items[x.key] = link; continue }
    const prefix = x.kind === 'quest' ? QUEST_PREFIX : EVENT_PREFIX
    // 同一個代號換過種類的（任務變成事件），舊的 id 不能沿用
    const before = own(old.items, x.key)
    if (before?.startsWith(prefix)) ids.items[x.key] = before
    else if (ready) ids.items[x.key] = give(x.kind, `${prefix}${ids.series}_${x.key}`)
    if (x.moment !== 'lead') continue
    const lead = own(old.leads, x.key)
    if (lead !== undefined) ids.leads[x.key] = lead
    else if (ready) ids.leads[x.key] = give('lead', `${LEAD_PREFIX}${ids.series}_${x.key}`)
  }
  const person = newPersonOf(d)
  // 稿裡的代號不能當真的 id：同一個世界包的第二個系列也用它
  if (person) ids.person = old.person ?? uniqueId(`${PERSON_PREFIX}${person.slug}`.slice(0, SERIES_ID_MAX), takenIds(view, 'npc').add(SERIES_NEW_PERSON))
  return ids
}

/**
 * 事件的範圍、觸發點與地點。設施的代號是 marker（facility 是設施的種類，寫成它永遠對不上）。
 * 街上：走進一般街區發 enter_block、走進橋接區發 enter_bridge，兩個都寫；內海的街區兩個都不發，大綱那一步就擋（plan.ts 的 streetInNet）。
 */
function momentOf(x: SeriesPlanItem): Rec {
  switch (x.moment) {
    case 'facility': return { scope: 'street', triggers: ['enter_facility'], where: { block: x.block, marker: x.facility } }
    case 'home': return { scope: 'home', triggers: ['home', 'rest'] }
    case 'lead': return { scope: 'street', triggers: ['lead'], where: { block: x.block } }
    default: return { scope: 'street', triggers: [...STREET_TRIGGERS], where: { block: x.block } }
  }
}

export function assembleSeries(view: WorldView, design: SeriesDesign): { ids: SeriesIds; entries: SeriesPackEntry[] } {
  const d = design, plan = d.plan
  if (!plan) return { ids: clone(d.ids) ?? { series: '', items: {}, leads: {} }, entries: [] }
  const ids = idsOf(view, d, plan.slug)
  const items = itemsOf(d).filter((x) => isReady(d, x))
  const readyKeys = new Set(items.map((x) => x.key))
  const idOf = (key: string): string => ids.items[key]!
  const adult = isAdultDesign(d.settings)

  const flagOf = (key: string, side?: Side): string => `s:${ids.series}:${key}${side ? `:${side}` : ''}`
  const flag = (key: string, side?: Side): Rec => ({ kind: 'flag', key: flagOf(key, side) })
  const affinity = (min: number): Rec => ({ kind: 'affinity', key: d.settings.person, min: Math.min(min, AFFINITY_MAX) })
  const anyOf = (...of: Rec[]): Rec => ({ kind: 'any', of })

  /** 接在 key 後面的那一條條件。 */
  const afterCond = (x: SeriesPlanItem, key: string): Rec => {
    if (itemOf(d, key)!.kind === 'quest') {
      const quest = (status: string): Rec => ({ kind: 'quest', quest: idOf(key), status })
      // 失敗的結局在遊戲裡記成 closed（features/quest/run.ts），不是 ending
      return x.on === 'good' ? quest('done') : x.on === 'bad' ? quest('closed') : anyOf(quest('done'), quest('closed'))
    }
    if (x.on !== 'any') return flag(key, x.on)
    // 前一件可能被玩家選「做別的」而沒答過：好感夠了也開得了。照線索遇到的由前一件揭開，沒有第二條路
    return x.moment === 'lead' ? flag(key) : anyOf(flag(key), affinity(x.affinity > 0 ? x.affinity + SERIES_SKIP_EXTRA : SERIES_SKIP_AFFINITY))
  }
  /** 先後與好感；前一件還沒寫好的先不看，免得永遠遇不到。 */
  const conditionsOf = (x: SeriesPlanItem): Rec[] =>
    [...x.after.filter((k) => readyKeys.has(k)).map((k) => afterCond(x, k)), ...(x.affinity > 0 ? [affinity(x.affinity)] : [])]
  /** 這一件有了這種結果時揭開的線索。 */
  const cluesOf = (key: string, side: Side): Rec[] =>
    items.filter((x) => x.moment === 'lead' && x.after.includes(key) && (x.on === 'any' || x.on === side)).map((x) => ({ kind: 'clue', lead: ids.leads[x.key] }))

  const questEntry = (x: SeriesPlanItem, q: QuestDesign): ContentEntry => {
    const outline = { ...q.outline!, slug: idOf(x.key).slice(QUEST_PREFIX.length) }
    const entry = assembleQuest({ settings: { ...q.settings, prefix: 'oth' }, outline, nodes: q.nodes!, rewards: q.rewards!, catalog: q.catalog }, new Set()) as ContentEntry & { start: Rec; endings: Rec[] }
    const need = conditionsOf(x)
    if (need.length > 0) entry.start = { ...entry.start, requires: { all: need } }
    entry.endings = entry.endings.map((e) => {
      const clues = cluesOf(x.key, e.failed === true ? 'bad' : 'good')
      const reward = e.reward as { effects?: Rec[] } | undefined
      return clues.length > 0 ? { ...e, reward: { ...reward, effects: [...(reward?.effects ?? []), ...clues] } } : e
    })
    return entry
  }

  const eventEntry = (x: SeriesPlanItem, draft: SeriesEventDraft): ContentEntry => {
    // 照線索遇到的不限時段
    const once = x.moment === 'lead'
    const cast: Rec[] = [...new Set(x.who)].map((npc, i) => ({ role: 'abcdefgh'[i], npc }))
    /** 場景的對象是哪一位；不在登場的人裡就補一位（沒有指名的，同一種性別算同一位）。 */
    const roleOf = (s: DesignerScene): unknown => {
      const who: Rec = s.partner !== '' ? { npc: s.partner } : { gen: s.partner_gender !== '' ? { gender: s.partner_gender } : {} }
      const same = cast.find((c) => JSON.stringify([c.npc, c.gen]) === JSON.stringify([who.npc, who.gen]))
      if (same) return same.role
      const role = 'abcdefgh'[cast.length]
      cast.push({ role, ...who })
      return role
    }
    const results = (side: Side, effects: readonly DesignerEffect[]): Rec[] => [
      ...effects.map(effectOf), { kind: 'flag', key: flagOf(x.key), value: true }, { kind: 'flag', key: flagOf(x.key, side), value: true }, ...cluesOf(x.key, side),
    ]
    const optionOf = (o: SeriesOption, i: number): Rec => {
      // 先不要：不立旗標、不揭線索。事件還開著，隔一天條件成立時再保證遇到（導演的 answerFlags；和「做別的」同一條路）
      if (o.later === true) return { id: `o${i + 1}`, text: o.text, outcomes: { any: [] } }
      const checked = o.check.skill !== '', cost = optionCost(o)
      return {
        id: `o${i + 1}`, text: o.text,
        ...(checked ? { check: [o.check.skill, o.check.dc] } : {}),
        ...(cost > 0 ? { need: { kind: 'money', wallet: 'cash', min: cost } } : {}),
        outcomes: checked ? { success: results('good', o.success), fail: results('bad', o.fail) } : { any: results('good', o.success) },
        ...(adult && o.scene && o.scene.when !== ''
          ? { adult_scene: { when: o.scene.when, gate: 'ai', nature: o.scene.nature, role: o.scene.role, goal: 'none', circles: [['$pc', `$${String(roleOf(o.scene))}`]] } } : {}),
      }
    }
    const options = draft.options.map(optionOf)
    return {
      id: idOf(x.key), name: x.title, ...momentOf(x), ...(!once && someTimes(x.time) ? { when: { time: [...x.time!] } } : {}),
      requires: { kind: 'all', of: [{ kind: 'not', of: flag(x.key) }, ...conditionsOf(x)] },
      guarantee_once: true, weight: SERIES_EVENT_WEIGHT,
      ...(cast.length > 0 ? { cast } : {}), text: draft.text, options, ...(adult ? { tags: [...d.settings.tags] } : {}),
    }
  }

  const leadEntry = (x: SeriesPlanItem, draft: SeriesEventDraft): ContentEntry => {
    const block = findEntry(view, 'block', x.block)
    const district = block ? (winnerOf(block).entry as Rec).district : undefined
    return { id: ids.leads[x.key]!, name: x.title, kind: 'event', hint: draft.hint, event: idOf(x.key), where: { ...(district !== undefined ? { district } : {}), block: x.block }, series: ids.series }
  }

  const entries: SeriesPackEntry[] = []
  const members: Array<{ type: string; id: string }> = []
  const put = (kind: 'quest' | 'event' | 'lead', key: string, entry: ContentEntry): void => {
    entries.push({ kind, key, entry })
    members.push({ type: kind, id: entry.id })
  }
  for (const x of items) {
    const link = linkOf(d, x)
    if (link !== undefined) { if (!members.some((m) => m.id === link)) members.push({ type: 'quest', id: link }) }
    else if (x.kind === 'quest') put('quest', x.key, questEntry(x, own(d.quests, x.key)!))
    else {
      const draft = own(d.events, x.key)!
      put('event', x.key, eventEntry(x, draft))
      if (x.moment === 'lead') put('lead', x.key, leadEntry(x, draft))
    }
  }
  if (members.length === 0) return { ids, entries: [] }
  const series: ContentEntry = {
    id: ids.series, name: plan.title, kind: 'life', // 生活系列：備忘錄會列出來的那一種
    journal: { title: plan.title, summary: plan.summary.trim() !== '' ? plan.summary : plan.title }, // 簡介不能是空的，沒寫就用標題
    sections: [{ title: plan.title, members: members.map((m) => m.id) }], members,
  }
  // 新的人物：不列進系列的內容（那是備忘錄），別筆裡稿的代號這時候才換成真的 id
  const person = newPersonOf(d), id = ids.person
  if (!person || id === undefined) return { ids, entries: [{ kind: 'series', key: null, entry: series }, ...entries] }
  return {
    ids,
    entries: [
      { kind: 'series', key: null, entry: series }, { kind: 'npc', key: SERIES_PERSON_KEY, entry: personEntry(view, person, id) },
      ...entries.map((e) => ({ ...e, entry: swapId(e.entry, SERIES_NEW_PERSON, id) })),
    ],
  }
}
