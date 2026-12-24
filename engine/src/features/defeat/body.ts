// 戰敗事件的內文：組成交給事件視窗的內嵌事件、照存檔規則改寫效果、「不演」時走的路。純函式。
//
// 為什麼這裡有一份解 inherit 與找結果的程式：事件視窗在 features/director，功能之間不能互相 import（dev/project.md）；
// 「不演」要在沒有視窗的情況下走完每一段，所以照 EVENTS 與 DATA 第 5 節的寫法在這裡走一遍（只收戰敗事件用得到的部分）。
// 事件視窗怎麼演、怎麼擲，以 features/director/body.ts 為準；兩邊的寫法對不上時以那邊為準。
//
// 版本物件（M7-defeat-versions；ADR 0056 第一節）：default 以外的版本 text、整份段落都可以不寫（照 default）；cast 照 role 蓋，原樣交給事件視窗；
// 段落可以 inherit 之後 swap → patch → more（語意同 director/body.ts 的 resolveStage、patchOptions，這裡是照寫的一份，兩邊不一致時以那邊為準）。
// 版本的 requires 戰敗不看（GI-7；格式檢查擋掉），inlineEvent 對別人寫的資料照樣原樣帶過去。
//
// 改寫（開之前先照存檔規則）：
// - 扣現金的效果（kind cash、amount 是負的）合計不超過上限（moneyLimit）；超過的從後面往回減，減到 0 的拿掉（COMBAT_SYSTEM 8.3 節）。
//   事件視窗一次只結算一個選項的那一組，所以每一組各自套上限；「不演」是所有段合在一起套一次。
// - 戰敗時拿走義體與裝備（defeatTakeGear）關著時，拿走身上裝備與義體的效果拿掉（由 defeat.gear 掛點回答哪些是）。
// - 天使急救的事件（angel: true）新增的帳單乘所在區的帳單倍率（rw.bill；0kq-AN）。

import type { Condition, Degree, Effect, GameState, Kernel, RollPart, TimelineBeat } from '../../core'
import { ATTR_IDS, DC_TIERS, DEGREE_NAME, blankState, clone, dcFor, rollCheck } from '../../core'
import type { DefeatEventEntry, DefeatVersion, Raw } from './model'
import { isRec } from './model'

// ---- 版本的形狀：舊的寫法轉成事件的格式 ----

/**
 * 這個版本寫成事件的格式：text 加 stages。舊的寫法（effects）是只有一段、一個選項。
 * 三種都沒寫（default 以外只換 cast 的版本）：不補「接受這個結果」，不帶 stages，事件視窗照 default 的；text 沒寫也不帶。
 */
export function normalVersion(v: DefeatVersion): { text?: string; stages?: Raw[] } {
  const text = typeof v.text === 'string' ? { text: v.text } : {}
  if (Array.isArray(v.stages)) return { ...text, stages: v.stages }
  if (Array.isArray(v.options)) return { ...text, stages: [{ options: v.options }] }
  if (Array.isArray(v.effects)) return { ...text, stages: [{ options: [{ id: 'o1', text: '接受這個結果。', outcomes: { any: v.effects } }] }] }
  return text
}

// ---- 效果的改寫 ----

export interface Rewrite {
  /** 扣現金最多扣多少 */
  money: number
  /** 這一筆效果是不是拿走身上的裝備或義體（defeatTakeGear 關著時拿掉） */
  gear: ((e: Effect) => boolean) | null
  /** 新增的帳單（kind bill、amount 是正的）× 多少（天使急救的事件乘所在區的 mods.angel_bill；0kq-AN）；沒給或 1 是不動 */
  bill?: number
}

/** 事件結果裡的指示（不是效果）：開一場戰鬥、接另一件事、開一種登記過的活動（start；M5-opinion-face）。rewriteEffects 本來就只把 gear 回答 true 的拿掉，start 不受影響，不用改。 */
const isDirective = (kind: unknown): boolean => kind === 'fight' || kind === 'chain' || kind === 'start'

const isLoss = (e: Effect | null): e is Effect & { amount: number } => !!e && e.kind === 'cash' && typeof e.amount === 'number' && e.amount < 0

/** 一組效果照規定改寫：先拿掉要拿掉的裝備，再把扣現金的合計壓在上限以內（從後面往回減）。不改傳進來的。 */
export function rewriteEffects(effects: Effect[], rw: Rewrite): Effect[] {
  // 指示（fight、chain）不是效果：原樣留著，不問 gear
  const kept = rw.gear ? effects.filter((e) => e.kind === 'fight' || e.kind === 'chain' || !rw.gear!(e)) : effects
  const out: Array<Effect | null> = kept.map((e) => (rw.bill !== undefined && rw.bill !== 1 && e.kind === 'bill' && typeof e.amount === 'number' && e.amount > 0 ? { ...e, amount: Math.max(1, Math.round(e.amount * rw.bill)) } : { ...e }))
  let excess = -out.reduce((sum, e) => sum + (isLoss(e) ? e.amount : 0), 0) - Math.max(0, rw.money)
  for (let i = out.length - 1; i >= 0 && excess > 0; i--) {
    const e = out[i]!
    if (!isLoss(e)) continue
    const cut = Math.min(-e.amount, excess)
    excess -= cut
    out[i] = -e.amount - cut === 0 ? null : { ...e, amount: e.amount + cut }
  }
  return out.filter((e): e is Effect => e !== null)
}

const OUTCOME_KEYS = ['critical', 'success', 'fail', 'fumble', 'any'] as const

/** 一組結果（critical、success……各一格）每一格都改寫一次；不是效果陣列的鍵原樣複製。 */
function rewriteOutcomes(table: unknown, rw: Rewrite): unknown {
  if (!isRec(table)) return clone(table)
  const outcomes: Raw = {}
  for (const key of Object.keys(table)) {
    const list = table[key]
    outcomes[key] = (OUTCOME_KEYS as readonly string[]).includes(key) && Array.isArray(list) ? rewriteEffects(list as Effect[], rw) : clone(list)
  }
  return outcomes
}

/** 一個選項（含 more 的選項）：outcomes 改寫。 */
function rewriteOption(o: Raw, rw: Rewrite): Raw {
  return isRec(o.outcomes) ? { ...clone(o), outcomes: rewriteOutcomes(o.outcomes, rw) } : clone(o)
}

/** patch 的一筆（ADR 0056 1.2）：outcomes 與 add 各自改寫（add 是接在繼承來的那一格後面，這裡只能各格各自套上限）。 */
function rewritePatch(patch: Raw, rw: Rewrite): Raw {
  const out: Raw = {}
  for (const [id, one] of Object.entries(patch)) {
    if (!isRec(one)) { out[id] = clone(one); continue }
    out[id] = {
      ...clone(one),
      ...(one.outcomes !== undefined ? { outcomes: rewriteOutcomes(one.outcomes, rw) } : {}),
      ...(one.add !== undefined ? { add: rewriteOutcomes(one.add, rw) } : {}),
    }
  }
  return out
}

/** 一整份 stages 裡每一個選項的每一組結果都改寫一次，包括 patch 的 outcomes、add 與 more 的選項（段的順序與 inherit 的指向不變）。回傳新的，不改傳進來的。 */
function rewriteStages(stages: Raw[], rw: Rewrite): Raw[] {
  return stages.map((s) => ({
    ...clone(s),
    ...(Array.isArray(s.options) ? { options: (s.options as Raw[]).map((o) => rewriteOption(o, rw)) } : {}),
    ...(isRec(s.patch) ? { patch: rewritePatch(s.patch, rw) } : {}),
    ...(Array.isArray(s.more) ? { more: (s.more as Raw[]).map((o) => rewriteOption(o, rw)) } : {}),
  }))
}

/** 組成交給事件視窗的內嵌事件（每個版本都轉成 text 加 stages、效果照規定改寫）。 */
export function inlineEvent(entry: DefeatEventEntry, version: string, rw: Rewrite): Raw {
  const versions: Raw = {}
  for (const [vid, v] of Object.entries(entry.versions)) {
    const n = normalVersion(v as DefeatVersion)
    // 沒寫的不帶（text、stages 事件視窗照 default）；cast、requires 原樣帶過去（cast 照 role 蓋、requires 戰敗不看，都由事件視窗那邊處理）
    versions[vid] = {
      ...(n.text !== undefined ? { text: n.text } : {}),
      ...(n.stages ? { stages: rewriteStages(n.stages, rw) } : {}),
      ...(Array.isArray(v.cast) ? { cast: clone(v.cast) } : {}),
      ...(v.requires !== undefined ? { requires: clone(v.requires) } : {}),
    }
  }
  // 事件視窗要有 default：沒寫的用抽到的那一版頂著（版本的選擇由 setup.version 指定）
  if (versions.default === undefined) versions.default = clone(versions[version] ?? Object.values(versions)[0])
  return {
    id: entry.id, name: entry.name, versions,
    ...(entry.tags && entry.tags.length > 0 ? { tags: [...entry.tags] } : {}),
    ...(entry.adult === true ? { adult: true } : {}),
    ...(entry.cast && entry.cast.length > 0 ? { cast: clone(entry.cast) } : {}),
  }
}

// ---- 「不演」：每一段走第一個選項，有檢定的照擲 ----

const INHERIT_RE = /^(?:([a-z]+)\.)?stages\.(\d+)$/
const MAX_INHERIT = 8

interface FlatOption {
  id: string
  text: string
  need?: unknown
  check?: unknown
  outcomes?: Raw
  ends?: boolean
  /** 只有擲到這幾種結果時才在這一段結束（critical、success、fail、fumble；0ma）；事件視窗認同一個欄位（director/run.ts） */
  ends_on?: unknown
  flags?: unknown
}
/** 這個選項在這一次（擲出的成功程度；沒有檢定是 null）有沒有結束事件。 */
export const endsAt = (op: { ends?: boolean; ends_on?: unknown }, degree: Degree | null): boolean =>
  op.ends === true || (degree !== null && Array.isArray(op.ends_on) && op.ends_on.includes(degree))
interface FlatStage {
  text?: string
  options: FlatOption[]
}

function options(list: unknown): FlatOption[] {
  return (Array.isArray(list) ? list : []).filter(isRec).map((o, i) => ({ ...(o as unknown as FlatOption), id: typeof o.id === 'string' ? o.id : `o${i + 1}` }))
}

/** 各版本的分段（還沒解 inherit）：default 以外沒寫段落的版本用 default 的（ADR 0056 1.1；只換 cast 的版本）。 */
function rawStages(entry: DefeatEventEntry): Record<string, Raw[]> {
  const own: Record<string, Raw[] | undefined> = {}
  for (const [vid, v] of Object.entries(entry.versions)) own[vid] = normalVersion(v as DefeatVersion).stages
  const out: Record<string, Raw[]> = {}
  for (const vid of Object.keys(own)) out[vid] = own[vid] ?? own.default ?? []
  return out
}

const MAX_OPTIONS = 4
const DEGREES: readonly Degree[] = ['critical', 'success', 'fail', 'fumble']
const ROLE_TOKEN = /[$]([a-z][a-z0-9_]*)/g

/**
 * 角色代號對調（stage.swap；ADR 0052 第四節）：字串與物件的鍵裡每一個 $鍵（含旗標名結尾的 _$鍵）換成 $新的鍵，一次換完（{ a: b, b: a } 是對調）；選項的 id 不換。
 * 照寫的一份；director/body.ts 的 swapRoles 有更細的規則（整個字串是代號時），兩邊不一致時以那邊為準。
 */
function swapRoles<T>(value: T, swap: Readonly<Record<string, string>>): T {
  const swapText = (t: string): string => t.replace(ROLE_TOKEN, (m, r: string) => (Object.hasOwn(swap, r) ? '$' + swap[r]! : m))
  const walk = (v: unknown, key?: string): unknown => {
    if (typeof v === 'string') return key === 'id' ? v : swapText(v)
    if (Array.isArray(v)) return v.map((x) => walk(x))
    if (isRec(v)) return Object.fromEntries(Object.entries(v).map(([k2, x]) => [swapText(k2), walk(x, k2)]))
    return v
  }
  return walk(value) as T
}

/** 照 patch 改繼承來的選項、接上 more（ADR 0056 1.2；同 director/body.ts 的 patchOptions）；指到沒有的選項、id 撞到、不剩或超過上限回傳原因。 */
function patchOptions(base: FlatOption[], patch: Raw, more: Raw[]): FlatOption[] | string {
  for (const id of Object.keys(patch)) if (!base.some((o) => o.id === id)) return `patch 的 ${id} 不是繼承來的選項（有：${base.map((o) => o.id).join('、')}）`
  const out: FlatOption[] = []
  for (const o of base) {
    const pt = patch[o.id]
    if (!isRec(pt)) { out.push(o); continue }
    if (pt.remove === true) continue
    const { add, outcomes, adult_scene: _scene, remove: _remove, ...fields } = pt
    const next: FlatOption = { ...o, ...(fields as Partial<FlatOption>) }
    if (outcomes !== undefined || add !== undefined) {
      const table: Raw = { ...(o.outcomes ?? {}), ...(isRec(outcomes) ? outcomes : {}) }
      if (isRec(add)) for (const [key, list] of Object.entries(add)) table[key] = [...(Array.isArray(table[key]) ? (table[key] as unknown[]) : []), ...(Array.isArray(list) ? list : [])]
      next.outcomes = table
    }
    out.push(next)
  }
  const extra = more.map((o, i) => ({ ...(o as unknown as FlatOption), id: typeof o.id === 'string' ? o.id : `m${i + 1}` }))
  for (const o of extra) if (out.some((x) => x.id === o.id)) return `more 的選項 id ${o.id} 和繼承來的撞到了`
  const all = [...out, ...extra]
  if (all.length === 0) return '改完之後一個選項都不剩'
  if (all.length > MAX_OPTIONS) return `改完之後有 ${all.length} 個選項，最多 ${MAX_OPTIONS} 個`
  return all
}

function resolveStage(versions: Record<string, Raw[]>, version: string, index: number, depth: number, seen: string[]): FlatStage | string {
  const stage = versions[version]?.[index]
  if (!stage) return `沒有 ${version}.stages.${index} 這一段`
  const key = `${version}.${index}`
  const text = typeof stage.text === 'string' ? stage.text : undefined
  if (typeof stage.inherit !== 'string') return { ...(text !== undefined ? { text } : {}), options: options(stage.options) }
  if (depth >= MAX_INHERIT || seen.includes(key)) return `inherit 繞回了自己（${[...seen, key].join(' → ')}）`
  const m = INHERIT_RE.exec(stage.inherit)
  if (!m) return `inherit「${stage.inherit}」要寫成「版本.stages.第幾段」`
  const from = m[1] ?? version
  if (!versions[from]) return `inherit「${stage.inherit}」指的版本 ${from} 不存在`
  const base = resolveStage(versions, from, Number(m[2]), depth + 1, [...seen, key])
  if (typeof base === 'string') return base
  // 順序：swap（只換繼承來的）→ patch → more
  const swap = isRec(stage.swap) ? (stage.swap as Record<string, string>) : undefined
  let own = stage.options ? options(stage.options) : base.options.map((o) => (swap ? swapRoles({ ...o }, swap) : { ...o }))
  if (!stage.options && (stage.patch !== undefined || stage.more !== undefined)) {
    const patched = patchOptions(own, isRec(stage.patch) ? stage.patch : {}, Array.isArray(stage.more) ? stage.more.filter(isRec) : [])
    if (typeof patched === 'string') return `${key}：${patched}`
    own = patched
  }
  const t = text ?? (swap && base.text !== undefined ? swapRoles(base.text, swap) : base.text)
  return { ...(t !== undefined ? { text: t } : {}), options: own }
}

/** 解開一個版本（沒有這個版本就走 default）：一段一段、inherit 展開之後。解不開回傳原因（字串）。 */
export function flatStages(entry: DefeatEventEntry, version: string): FlatStage[] | string {
  const versions = rawStages(entry)
  const use = versions[version] ? version : versions.default ? 'default' : Object.keys(versions)[0]
  if (!use) return `${entry.id} 沒有任何版本`
  const out: FlatStage[] = []
  for (let i = 0; i < versions[use]!.length; i++) {
    const s = resolveStage(versions, use, i, 0, [])
    if (typeof s === 'string') return s
    out.push(s)
  }
  return out
}

/**
 * 這個版本最多會拿走多少現金、會不會拿走身上的裝備與義體（0ik⑩：戰敗頁不能寫「會被拿」而事件根本沒有拿）。
 * 每一段取「最壞的那個選項的最壞的那一種結果」，各段加起來；扣現金的數字不是整數、或事件接了另一件事（chain）時看不準，回傳 null（呼叫的人照規則上限寫）。
 * 現金扣的是哪一類（kind cash、amount 負的）與改寫用的一樣；isGear 是 defeat.gear 掛點的回答。
 */
export function possibleTakes(entry: DefeatEventEntry, version: string, isGear: (e: Effect) => boolean): { money: number; gear: boolean } | null {
  const stages = flatStages(entry, version)
  if (typeof stages === 'string') return null
  let money = 0
  let gear = false
  for (const stage of stages) {
    let worst = 0
    for (const option of stage.options) {
      const table = isRec(option.outcomes) ? (option.outcomes as Record<string, unknown>) : {}
      for (const list of Object.values(table)) {
        if (!Array.isArray(list)) continue
        let loss = 0
        for (const raw of list) {
          if (!isRec(raw)) continue
          const e = raw as unknown as Effect
          if (e.kind === 'chain') return null
          if (e.kind === 'cash' && typeof e.amount === 'number' && e.amount < 0) loss += -e.amount
          else if (e.kind === 'cash' && e.amount !== undefined && typeof e.amount !== 'number') return null
          if (e.kind !== 'fight' && isGear(e)) gear = true
        }
        worst = Math.max(worst, loss)
      }
    }
    money += worst
  }
  return { money, gear }
}

const isTier = (v: unknown): v is keyof typeof DC_TIERS => typeof v === 'string' && Object.prototype.hasOwnProperty.call(DC_TIERS, v)

/** [基本功, 屬性?, 難度] 整理成物件；格式不對回傳 null。 */
function checkOf(raw: unknown): { skill: string; attr?: string; dc: number | keyof typeof DC_TIERS } | null {
  if (!Array.isArray(raw) || (raw.length !== 2 && raw.length !== 3)) return null
  const dc = raw[raw.length - 1]
  if (!isTier(dc) && !(typeof dc === 'number' && Number.isFinite(dc))) return null
  if (typeof raw[0] !== 'string') return null
  if (raw.length === 3) return typeof raw[1] === 'string' ? { skill: raw[0], attr: raw[1], dc } : null
  return { skill: raw[0], dc }
}

function outcomeList(o: FlatOption, degree: Degree | null): Raw[] {
  const table = (o.outcomes ?? {}) as Record<string, Raw[] | undefined>
  const order = degree === null ? ['any'] : degree === 'critical' ? ['critical', 'success', 'any'] : degree === 'fumble' ? ['fumble', 'fail', 'any'] : [degree, 'any']
  for (const key of order) if (table[key] !== undefined) return table[key]!
  return []
}

const hasToken = (v: unknown): boolean => (typeof v === 'string' ? v.startsWith('$') : Array.isArray(v) ? v.some(hasToken) : isRec(v) ? Object.values(v).some(hasToken) : false)

function substitutePc<T>(value: T, pc: string): T {
  if (typeof value === 'string') return (value === '$pc' ? pc : value) as T
  if (Array.isArray(value)) return value.map((v) => substitutePc(v, pc)) as unknown as T
  if (isRec(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, substitutePc(v, pc)])) as T
  return value
}

export interface SkipPlay {
  /** 每一段走到的效果，照順序合在一起（還沒改寫、還沒結算） */
  effects: Effect[]
  /** 擲過的檢定（時間軸用） */
  timeline: TimelineBeat[]
  /** 這一步擲了幾次（亂數的游標要往前） */
  rolls: number
  /** 沒辦法照走的地方（白話），列在結果裡 */
  notes: string[]
  /** 走過的選項 id，照段的順序 */
  path: string[]
  /** 這一版的選項帶的旗標（照順序） */
  flags: string[]
}

export interface SkipOpts {
  /** 擲骰：false 是預覽（有檢定的那一段不擲，只留一句提醒） */
  roll: boolean
  /** 骰面的用途（同一個狀態、同一個用途一定同一顆；每一段另外加上段數） */
  purpose: string
}

/**
 * 不演：每一段走第一個選得了的選項（need 不成立的跳過），有檢定的照擲（主角擲、DC 照階梯加存檔規則的偏移），
 * 選項寫了 ends 就在那一段停。指示（fight、chain）與成人場景略過；還要登場角色才定得下來的效果（$a、$b）略過並寫在 notes。
 */
export function playSkipped(k: Kernel, state: GameState, entry: DefeatEventEntry, version: string, o: SkipOpts): SkipPlay | string {
  const stages = flatStages(entry, version)
  if (typeof stages === 'string') return stages
  const out: SkipPlay = { effects: [], timeline: [], rolls: 0, notes: [], path: [], flags: [] }
  const pc = state.pc
  const tags = ['event', ...(entry.tags ?? [])]
  for (let i = 0; i < stages.length; i++) {
    const chosen = stages[i]!.options.find((op) => needOk(k, state, op.need))
    if (!chosen) continue
    out.path.push(chosen.id)
    if (Array.isArray(chosen.flags)) out.flags.push(...chosen.flags.filter((f): f is string => typeof f === 'string'))
    let degree: Degree | null = null
    const spec = chosen.check !== undefined ? checkOf(chosen.check) : null
    if (spec) {
      if (!o.roll) {
        out.notes.push(`第 ${i + 1} 段「${chosen.text}」要擲一次檢定，結果看骰面。`)
        if (chosen.ends === true) break
        continue
      }
      if (pc && state.actors[pc]) {
        const skill = k.content.get('skill', spec.skill)
        const attrRaw = spec.attr ?? (typeof skill?.attr === 'string' ? skill.attr : undefined)
        const attr = ((ATTR_IDS as readonly string[]).includes(attrRaw ?? '') ? attrRaw : 'intellect') as (typeof ATTR_IDS)[number]
        const situation: RollPart[] = []
        const roll = rollCheck(k.stats, state, { actor: pc, attr, skill: spec.skill, dc: dcFor(spec.dc, state.rules), purpose: `${o.purpose}/${i}`, situation, tags })
        degree = roll.degree
        out.rolls += 1
        out.timeline.push({ layer: 'meat', actor: pc, text: `${chosen.text.trim().replace(/。+$/, '')}（${DEGREE_NAME[roll.degree]}：骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'defeat.roll', data: { event: entry.id, option: chosen.id, stage: i } })
      }
    }
    const list = outcomeList(chosen, degree).filter((e) => !isDirective(e.kind))
    for (const item of list) {
      const e = pc ? substitutePc(item, pc) : item
      if (hasToken(e)) out.notes.push(`第 ${i + 1} 段有一筆要等登場角色才定得下來的結果，沒有算進去。`)
      else out.effects.push(e as Effect)
    }
    if (endsAt(chosen, degree)) break
  }
  return out
}

function needOk(k: Kernel, state: GameState, need: unknown): boolean {
  if (need === undefined) return true
  const list = (Array.isArray(need) ? need : [need]) as Condition[]
  return list.every((c) => k.conditions.test(c, { state, stats: k.stats, timeRules: k.timeRules }))
}

// ---- 載入之後的檢查：每一筆效果的種類有人註冊、格式對 ----

/** 效果驗格式的情境（載入時沒有真的狀態；戰敗事件的資料是內建的來源，days 之類只有內建能用的欄位照收）。 */
function fakeCtx(k: Pick<Kernel, 'content'>): Parameters<Kernel['effects']['validate']>[1] {
  // 有些效果（義體、契約）的格式檢查要看對象在不在：放一個只有空殼的主角
  const state = blankState(0)
  state.pc = 'pc'
  state.actors.pc = { id: 'pc', name: 'pc', role: 'pc', hp: 1, load: 0, afterglow: 0, sink: 0, attrs: {}, skills: {}, perks: [], conditions: [], ext: {} } as unknown as GameState['actors'][string]
  return { state, actor: 'pc', grade: 1, source: 'builtin', clampAsked: true, content: k.content } as unknown as Parameters<Kernel['effects']['validate']>[1]
}

/**
 * 一件戰敗事件裡每一筆效果的問題（種類沒有人註冊、格式不對），訊息帶事件的 id 與位置：對應的功能沒裝（義體、調校、惡意韌體、契約……）時，
 * 用到它們的事件在載入之後（ready）就被擋下，不等到玩家輸了才發現。指示（fight、chain、start）不是效果；含 $a、$b 的只查種類。
 */
export function effectProblems(k: Pick<Kernel, 'content' | 'effects'>, entry: DefeatEventEntry): string[] {
  const out: string[] = []
  /** 一組結果（critical、success……各一格）裡每一筆效果。 */
  const checkTable = (table: unknown, where: string): void => {
    if (!isRec(table)) return
    for (const [key, list] of Object.entries(table)) {
      if (!Array.isArray(list)) continue
      list.forEach((item, ei) => {
        if (!isRec(item) || typeof item.kind !== 'string' || isDirective(item.kind)) return
        const at = `defeat_event/${entry.id}：${where}.${key}[${ei}]`
        if (hasToken(item)) {
          if (!k.effects.has(item.kind)) out.push(`${at}.kind：${JSON.stringify(item.kind)} 不在封閉清單裡（沒有裝提供這個效果的功能）`)
          return
        }
        out.push(...k.effects.validate([item], fakeCtx(k), at).map((m) => m.replace(`${at}[0]`, at)))
      })
    }
  }
  for (const [vid, v] of Object.entries(entry.versions)) {
    // 沒寫段落的版本（只換 cast）沒有結果可查，照 default
    const n = normalVersion(v as DefeatVersion)
    ;(n.stages ?? []).forEach((stage, si) => {
      const base = `versions.${vid}.stages[${si}]`
      for (const [listKey, opts] of [['options', stage.options], ['more', stage.more]] as const) {
        if (!Array.isArray(opts)) continue
        ;(opts as Raw[]).forEach((o, oi) => { if (isRec(o)) checkTable(o.outcomes, `${base}.${listKey}[${oi}].outcomes`) })
      }
      // patch：改的 outcomes 與另加的 add 也是結果
      if (isRec(stage.patch)) {
        for (const [id, pt] of Object.entries(stage.patch)) {
          if (!isRec(pt)) continue
          checkTable(pt.outcomes, `${base}.patch.${id}.outcomes`)
          checkTable(pt.add, `${base}.patch.${id}.add`)
        }
      }
    })
  }
  return out
}

/**
 * 載入之後查：每一個有自己段落的版本都跑一次和事件視窗開窗時同樣的展開（flatStages：inherit、swap、patch、more），
 * 展開不了（inherit 繞回、patch 指到沒有的選項、id 撞到、改完一個不剩、超過 MAX_OPTIONS）或展開後有一段超過上限，就在載入時擋下，
 * 不等玩家抽到那個版本才卡死（FIX-reach；例：df_pow_lonestar 的 yuri 版 inherit 之後 more 多一個變 5 個）。
 * 只換 cast 的版本（沒寫段落）照 default，由 default 自己查一次。
 */
export function optionProblems(entry: DefeatEventEntry): string[] {
  const out: string[] = []
  for (const [vid, v] of Object.entries(entry.versions)) {
    if (!isRec(v) || normalVersion(v as DefeatVersion).stages === undefined) continue
    const flat = flatStages(entry, vid)
    if (typeof flat === 'string') {
      out.push(`defeat_event/${entry.id}：versions.${vid}：${flat}`)
      continue
    }
    flat.forEach((s, i) => {
      if (s.options.length > MAX_OPTIONS) out.push(`defeat_event/${entry.id}：versions.${vid}.stages[${i}]：展開之後有 ${s.options.length} 個選項，最多 ${MAX_OPTIONS} 個`)
      for (const o of s.options) {
        if (o.ends_on !== undefined && !(Array.isArray(o.ends_on) && o.ends_on.length > 0 && o.ends_on.every((d) => (DEGREES as readonly string[]).includes(d as string)))) out.push(`defeat_event/${entry.id}：versions.${vid}.stages[${i}].${o.id}.ends_on 要是 ${DEGREES.join('、')} 的陣列（至少一個）`)
      }
    })
  }
  return out
}

// ---- chain 指到的對象（M7-small-5；dev/adr/0060 第三節） ----

/** 一件戰敗事件裡每一個 chain 指的 id（每個版本、每一段的 options、more、patch 的 outcomes 與 add）。 */
export function chainRefs(entry: DefeatEventEntry): string[] {
  const out = new Set<string>()
  const fromTable = (table: unknown): void => {
    if (!isRec(table)) return
    for (const list of Object.values(table)) {
      if (!Array.isArray(list)) continue
      for (const item of list) if (isRec(item) && item.kind === 'chain' && typeof item.event === 'string') out.add(item.event)
    }
  }
  for (const v of Object.values(entry.versions)) {
    for (const stage of normalVersion(v as DefeatVersion).stages ?? []) {
      for (const opts of [stage.options, stage.more]) if (Array.isArray(opts)) for (const o of opts as Raw[]) if (isRec(o)) fromTable(o.outcomes)
      if (isRec(stage.patch)) for (const pt of Object.values(stage.patch)) if (isRec(pt)) { fromTable(pt.outcomes); fromTable(pt.add) }
    }
  }
  return [...out]
}

/**
 * 戰敗事件的 chain 對象（載入之後查）：要是一般的事件（event）或另一件戰敗事件（defeat_event）；指到戰敗事件時，那一件自己不能再 chain（只連一層）。
 * 一般事件的「自己不能再 chain」由事件視窗開的那一刻查（director 的 eventBodyProblems）。
 */
export function chainProblems(k: Pick<Kernel, 'content'>, entry: DefeatEventEntry): string[] {
  const out: string[] = []
  for (const id of chainRefs(entry)) {
    if (k.content.has('event', id)) continue
    const target = k.content.get<DefeatEventEntry>('defeat_event', id)
    if (!target) out.push(`defeat_event/${entry.id}：chain 指到的 ${id} 查不到（要是事件 event 或戰敗事件 defeat_event 的 id）`)
    else if (chainRefs(target).length > 0) out.push(`defeat_event/${entry.id}：chain 指到的戰敗事件 ${id} 自己也有 chain：只能連一層`)
  }
  return out
}
