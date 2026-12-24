// L6 功能：探索的遭遇卡與它的動作（SITES 12.5 節「什麼時候開戰」；dev/adr/0111 第四、五節）。
//
// 被看到或走到守衛旁邊時（walk.ts）只寫 ext.contact 並停下，任何情況都不直接開戰；這裡是卡片的樣子（contactView，純讀）與五個選擇（contactAct）、
// 點守衛那一格主動找他打（askGuard）、原地等一拍（waitTurn）。三個動作都回報告草稿，由外殼或 store 提交；開戰放在草稿的 launch。

import type { BattleSetup, Change, GameState, GridCtx, GridKernel, ReportDraft, TimelineBeat, UnitRef } from '../../core'
import { ActionBlocked, clone, gridHere, isHomeMapKind, isNetMapKind, isRideMapKind, meterOf, pickSpot } from '../../core'
import type { Contact, Ext, Group } from './ext'
import { CONTACT_PENDING, contactOf, dcBase, extChange, extOf, groupsOf, isRec, strList } from './ext'
import type { Unit } from './guards'
import { factionShown, groupName, unitsOn } from './guards'
import { rollBeat, rollFor } from './uses'
import type { ChoiceId } from './words'
import { cardLine, cardTitle, choiceIds, choiceLabel, firstOf, foundText, zoneName } from './words'
import { REINFORCE_AT, SPOTTED_ALERT, alertKey, ctxAt, evaluate, manhattan, newWalk } from './walk'
import { alertTail, clampGain, crossLine, withEntry } from './alert'
import type { Walk } from './walk'

export interface ContactFoe { name: string; grade: number | null; count: number }
export interface ContactChoice { id: ChoiceId; label: string; block: string | null }
export interface ContactView {
  how: Contact['how']
  title: string
  group: string
  name: string
  why: string | null
  faction: string | null
  /** 同兵種同等級合併 */
  foes: ContactFoe[]
  /** 觸發的成員（G 的 id）與他所在區塊的名字 */
  by: string
  zone: string | null
  /** 怎麼發現的一句 */
  found: string
  /** 誰先手 */
  first: 'foe' | 'ally'
  /** 增援會多幾個（警戒 ≥ 60 而且還沒加過；沒有是 0） */
  reinforce: number
  choices: ContactChoice[]
}

const RANK_NAME: Record<string, string> = { minion: '嘍囉', elite: '小隊長', boss: '頭目' }

/** 一個敵人的名字與等級（給卡片看；資料沒寫的退而求其次，不丟錯）。 */
function foeOf(ref: UnitRef): { name: string; grade: number | null } {
  const unit = isRec(ref.unit) ? ref.unit : {}
  const rank = typeof ref.rank === 'string' ? ref.rank : typeof unit.rank === 'string' ? unit.rank : undefined
  const name = typeof unit.name === 'string' && unit.name ? unit.name : typeof ref.name === 'string' && ref.name ? ref.name : rank ? (RANK_NAME[rank] ?? rank) : '敵人'
  const g = typeof ref.grade === 'number' ? ref.grade : typeof unit.grade === 'number' ? unit.grade : null
  return { name, grade: g !== null && Number.isFinite(g) ? g : null }
}

/**
 * 卡上的敵人：enemy_pick 的人（委託的守衛）預先照開戰時一樣的挑法問出真正的兵種名字（0hf：卡上寫「嘍囉」，打的是「屋頂的信差」）；
 * 挑法由 stable 的種子決定、不看亂數游標，所以和之後開戰的是同一個。問不到（沒有來源、挑不到）退回位階的說法。
 */
function realName(k: GridKernel, state: GameState, ref: UnitRef): string | undefined {
  if (ref.from !== 'enemy_pick' || ref.stable !== true) return undefined
  try {
    const source = (k as unknown as { battle?: { getUnitSource(kind: string): ((r: Record<string, unknown>, c: Record<string, unknown>) => { name?: unknown }) | undefined } }).battle?.getUnitSource('enemy_pick')
    if (!source) return undefined
    const grade = typeof ref.grade === 'number' ? ref.grade : 1
    const init = source(ref as unknown as Record<string, unknown>, { k, state, side: 'foe', mode: 'lethal', grade, allyCount: Math.max(1, state.party.length + 1) })
    return typeof init.name === 'string' && init.name ? init.name : undefined
  } catch {
    return undefined
  }
}

export function foeSummary(foes: readonly UnitRef[], resolve?: (ref: UnitRef) => string | undefined): ContactFoe[] {
  const out: ContactFoe[] = []
  for (const f of foes) {
    const base = foeOf(f)
    const name = resolve?.(f) ?? base.name
    const grade = base.grade
    const hit = out.find((x) => x.name === name && x.grade === grade)
    if (hit) hit.count += 1
    else out.push({ name, grade, count: 1 })
  }
  return out
}

/** 增援：警戒 ≥ 60、還沒加過、ext.reinforce 有人時，會多幾個。 */
function reinforceOf(k: GridKernel, state: GameState, map: string, ext: Ext): UnitRef[] {
  const list = Array.isArray(ext.reinforce) ? (ext.reinforce.filter(isRec) as unknown as UnitRef[]) : []
  return list.length && ext.reinforced !== true && meterOf(k, state, 'alert', map) >= REINFORCE_AT ? list : []
}

const explorable = (here: GridCtx): boolean => !(isNetMapKind(here.map.kind) || isHomeMapKind(here.map.kind) || isRideMapKind(here.map.kind))

interface Found { here: NonNullable<ReturnType<typeof gridHere>>; ext: Ext; contact: Contact; group: Group | undefined; unit: Unit | undefined }

/** 現在待選的遭遇卡與它的組、成員（找不到的是 undefined）。沒有待選的卡是 null。 */
function pending(k: GridKernel, state: GameState): Found | null {
  const here = gridHere(k, state)
  if (!here || !explorable(here)) return null
  const ext = extOf(state, here.at.map)
  const contact = contactOf(ext)
  if (!contact) return null
  const group = groupsOf(ext).find((g) => g.id === contact.group)
  const unit = group ? unitsOn(state, here.at.map, here.sheet, here.at.sheet, ext).find((u) => u.group.id === contact.group && u.marker.id === contact.by) : undefined
  return { here, ext, contact, group, unit }
}

/** 待選的遭遇卡；沒有是 null（純讀）。 */
export function contactView(k: GridKernel, state: GameState): ContactView | null {
  const f = pending(k, state)
  if (!f || !f.group) return null
  const { here, ext, contact, group, unit } = f
  const name = groupName(group, unit?.marker)
  const zone = zoneName(here.sheet, here.sheet.zoneAt(contact.at[0], contact.at[1]))
  const asked = contact.asked === true
  return {
    how: contact.how,
    title: cardTitle(contact.how),
    group: group.id,
    name,
    why: group.why ?? null,
    faction: factionShown(group),
    foes: foeSummary(group.foes, (ref) => realName(k, state, ref)),
    by: contact.by,
    zone,
    found: foundText(contact.how, asked, name, zone),
    first: firstOf(contact.how),
    reinforce: reinforceOf(k, state, here.at.map, ext).length,
    choices: choiceIds(contact.how, asked).map((id) => ({
      id, label: choiceLabel(id, contact.how),
      block: id === 'back' && !contact.back ? '沒有可以退的路。' : null,
    })),
  }
}

const withoutContact = (ext: Ext): Ext => {
  const next = { ...clone(ext) }
  delete next.contact
  return next
}

const draftOf = (state: GameState, action: string, changes: Change[], result: string, summary: string, timeline: TimelineBeat[] = [], launch?: ReportDraft['launch']): ReportDraft => ({
  kind: 'action', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline, changes,
  outcome: { result, summary }, ...(launch?.length ? { launch } : {}),
})

type Edge = 'ally' | 'foe' | undefined

/**
 * 開這一組的一場戰鬥（foes 全部；遭遇點照觸發的那個成員所在區塊的）。seen 帶 pre.spotted（ext.edge 照舊）；near、ask、direct 是我方先機；slip 沒過是對方先手。
 * 回傳要提交的 launch 與用掉增援之後的 ext（這一步已經去掉遭遇卡）。
 */
function battleLaunch(k: GridKernel, state: GameState, f: Found, group: Group, unit: Unit, ext: Ext, edge: Edge, spotted: boolean): { launch: NonNullable<ReportDraft['launch']>; ext: Ext } {
  const { here, contact } = f
  const spot = pickSpot(here.map.sheets, here.sheet, contact.at, typeof ext.spot === 'string' ? ext.spot : undefined)
  const foes: UnitRef[] = clone(group.foes)
  let next = ext
  const extra = reinforceOf(k, state, here.at.map, ext)
  if (extra.length) {
    foes.push(...clone(extra))
    next = { ...ext, reinforced: true }
  }
  const given = isRec(ext.origin) ? clone(ext.origin) : {}
  const by = typeof given.by === 'string' && given.by ? given.by : 'explore'
  const pre = spotted ? { ...(isRec(given.pre) ? given.pre : {}), spotted: true } : undefined
  const foeName = group.name?.trim() ? group.name : undefined
  const setup: BattleSetup = {
    mode: 'meat',
    allies: state.party.map((id) => ({ from: 'actor', id })),
    foes,
    cover: clone(spot?.cover ?? 'medium'),
    field: Object.fromEntries((spot?.field ?? []).map((x) => [x, true])),
    ...(edge ? { edge } : {}),
    origin: {
      escapable: true,
      place: unit.marker.name,
      ...(group.faction !== undefined ? { faction: group.faction } : {}),
      // 發起的人給的先放，這個功能的鍵（onEnd 清守衛要用）蓋在上面
      ext: {
        ...given, map: here.at.map, sheet: here.at.sheet, guard: unit.marker.id, group: group.id, members: group.members.map((m) => m.post),
        ...(spot ? { spot: spot.id } : {}), at: [contact.at[0], contact.at[1]], ...(unit.patrol ? { patrol: true } : {}),
        ...(pre ? { pre } : {}),
        ...(foeName ? { foe: { name: foeName, ...(group.why ? { why: group.why } : {}) } } : {}),
      },
    },
  }
  return { launch: [{ kind: 'battle', setup, origin: { by } }], ext: next }
}

/** 全隊潛行：隊上每個人（主角加隊伍、去重）各擲一次，對 DC 基準，都過才過（和內海的 teamStealth 同一條規則；dev/adr/0111 第三節）。 */
function teamSlip(k: GridKernel, state: GameState, map: string, group: string, dc: number): { ok: boolean; beats: TimelineBeat[] } {
  const ids = [...new Set([...(state.pc ? [state.pc] : []), ...state.party])].filter((id) => !!state.actors[id])
  let ok = true
  const beats: TimelineBeat[] = []
  for (const id of ids) {
    const r = rollFor(k, state, ['stealth'], dc, `explore/slip/${map}/${group}/${id}`, ['explore', 'sneak', 'infiltrate'], id)
    if (r.roll.degree !== 'critical' && r.roll.degree !== 'success') ok = false
    beats.push(rollBeat(r, `${state.actors[id]?.name ?? id}潛行`, { group, dc }, k))
  }
  return { ok, beats }
}

/** 選一個動作：遭遇卡的五個選擇之一（choice 要是 contactView().choices 裡的 id）。不成立丟 ActionBlocked。 */
export function contactAct(k: GridKernel, state: GameState, choice: string): ReportDraft {
  const f = pending(k, state)
  if (!f) throw new ActionBlocked('沒有要選的遭遇卡。')
  const { here, ext, contact, group, unit } = f
  const map = here.at.map
  const id = choice as ChoiceId
  const allowed = choiceIds(contact.how, contact.asked === true)
  if (!allowed.includes(id)) throw new ActionBlocked(`這張遭遇卡沒有「${choice}」可以選。`)
  const clean = withoutContact(ext)
  // 守衛已經不在了（存檔對不上）：卡片作廢，人不動
  if (!group || !unit) return draftOf(state, 'grid.contact', [extChange(map, clean)], 'cleared', '那一組守衛已經不在了，遭遇卡作廢。')
  const name = groupName(group, unit.marker)

  switch (id) {
    case 'engage': {
      const edge: Edge = contact.how === 'seen' ? (ext.edge === 'ally' || ext.edge === 'foe' ? ext.edge : undefined) : 'ally'
      const b = battleLaunch(k, state, f, group, unit, clean, edge, contact.how === 'seen')
      return draftOf(state, 'grid.contact', [extChange(map, b.ext)], 'engaged', contact.how === 'seen' ? `${name}發現了你，開戰。` : `你先對${name}動手，開戰。`, [], b.launch)
    }
    case 'slip': {
      const dc = dcBase(ext)
      const t = teamSlip(k, state, map, group.id, dc)
      const rng: Change = { op: 'rng', advance: 1 }
      if (t.ok) {
        const slipped = [...strList(clean.slipped).filter((x) => x !== group.id), group.id]
        return draftOf(state, 'grid.contact', [rng, extChange(map, { ...clean, slipped })], 'slipped', `全隊潛行，從${name}旁邊溜過去了。`, t.beats)
      }
      const b = battleLaunch(k, state, f, group, unit, clean, 'foe', false)
      return draftOf(state, 'grid.contact', [rng, extChange(map, b.ext)], 'engaged', `潛行沒過，${name}先動手了。`, t.beats, b.launch)
    }
    case 'pass': {
      const waved = [...strList(clean.waved).filter((x) => x !== contact.by), contact.by]
      // 他看到你的那一筆（警戒 +5、紀錄一行）等到這裡確定繞過去才算（0ll-D；walk.ts 的 stealth 段）
      if (contact.seen === true && !strList(clean.seen_by).includes(contact.by)) {
        const now = meterOf(k, state, 'alert', map)
        const gain = clampGain(now, SPOTTED_ALERT)
        const text = `${name}${clean.cover === 'talk' ? '擺擺手讓你過去' : '看了你一眼，你低頭走過去'}${alertTail(gain)}`
        const seenExt = withEntry({ ...clean, waved, seen_by: [...strList(clean.seen_by), contact.by] }, { why: 'seen', n: gain, text })
        return draftOf(state, 'grid.contact', [...(gain ? [{ op: 'meter', ...alertKey(map), delta: gain } as Change] : []), extChange(map, seenExt)], 'passed', `你對${name}擺擺手，繞過去${alertTail(gain)}。${crossLine(now, now + gain)}`)
      }
      return draftOf(state, 'grid.contact', [extChange(map, { ...clean, waved })], 'passed', `你對${name}擺擺手，繞過去。`)
    }
    case 'cancel':
      return draftOf(state, 'grid.contact', [extChange(map, clean)], 'cancelled', '你算了，沒有動手。')
    case 'back': {
      const back = contact.back
      if (!back) throw new ActionBlocked('沒有可以退的路。')
      // 退開那一步照一般走路結算（監視器、巡邏都算）；退開之後又碰上的照一般規則再跳卡
      const ctx = ctxAt(here, back)
      const w: Walk = newWalk(k, ctx, [here.at.x, here.at.y])
      w.ext = clean
      const effect = evaluate(k, ctx, w, 'back')
      const text = w.camText ? `${w.camText}。` : ''
      return draftOf(
        state, 'grid.contact',
        [...(effect?.changes ?? [extChange(map, clean)]), { op: 'map.at', to: { map, sheet: here.at.sheet, x: back[0], y: back[1] } }],
        'backed', `你從${name}旁邊退開了。${effect?.line ?? ''}${text}`,
      )
    }
  }
}

/** 主動找守衛打（點守衛那一格）：他在你上下左右相鄰、沒有待選的卡時，寫一張「要先動手嗎」（先動手、算了）。member 是守衛的 G 的 id。 */
export function askGuard(k: GridKernel, state: GameState, member: string): ReportDraft {
  const here = gridHere(k, state)
  if (!here || !explorable(here)) throw new ActionBlocked('現在不在格子地圖上。')
  const ext = extOf(state, here.at.map)
  if (contactOf(ext)) throw new ActionBlocked(CONTACT_PENDING)
  const unit = unitsOn(state, here.at.map, here.sheet, here.at.sheet, ext).find((u) => u.marker.id === member && !u.gone)
  if (!unit) throw new ActionBlocked('這裡沒有這個守衛。')
  const name = groupName(unit.group, unit.marker)
  if (manhattan(unit.at, [here.at.x, here.at.y]) !== 1) throw new ActionBlocked(`要站在${name}旁邊（上下左右）才能找他。`)
  const contact: Contact = { group: unit.group.id, by: unit.marker.id, how: 'ask', at: [unit.at[0], unit.at[1]], asked: true }
  const zone = zoneName(here.sheet, here.sheet.zoneAt(unit.at[0], unit.at[1]))
  return draftOf(state, 'grid.ask', [extChange(here.at.map, { ...clone(ext), contact })], 'contact', cardLine('ask', true, name, zone))
}

/** 原地等一拍：巡邏的人走一格；沒有移動所以不算監視器的警戒，之後照樣看有沒有被看到、有沒有人走到你旁邊。有待選的遭遇卡時不行。 */
export function waitTurn(k: GridKernel, state: GameState): ReportDraft {
  const here = gridHere(k, state)
  if (!here || !explorable(here)) throw new ActionBlocked('現在不在格子地圖上。')
  if (contactOf(extOf(state, here.at.map))) throw new ActionBlocked(CONTACT_PENDING)
  const effect = evaluate(k, { ...here, step: 1, last: true }, newWalk(k, here, null), 'wait')
  return draftOf(state, 'grid.wait', effect?.changes ?? [], effect?.stop ? 'contact' : 'waited', `你在原地等了一拍。${effect?.line ?? ''}`)
}
