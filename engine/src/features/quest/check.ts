// L6 功能 quest：載入檢查（DATA 14.12；W21、W86）。
//   questProblems(k, entry, phase)  這一條線的「錯誤」：回傳欄位層級的訊息（不帶「quest/<id>：」，registry 與 ready 會加）。
//                                   phase 'load'（defineKind 的 validate，內容還沒都進來）只查寫法；'ready'（預設）連同引用別的內容的都查（計數器、npc、敵人、委託、地點、效果的種類……）。
//   questWarnings(k)                「警告」（Feature.warnings）：收，但列出來。沒有任何任務線時沒有警告。
// 照引擎慣例整批擋（W21）：ready 裡有任何一條錯誤就丟 ContentError；每一條錯誤都帶「quest/<線 id>：」前綴。
// 世界包的逐筆剔除在 M7-core-pack 做完了（shell/game.ts；DATA 15.3）：外殼讀這個前綴，把錯誤歸給那一條線、只剔除那一條（內建的包照舊整批擋下）。
// 所以這裡不另外做剔除，只要保證每一條 ready 的錯誤都有前綴（M7-world-gaps 的測試核對）。
//
// 先把一條線「編譯」一次（compileQuest）：轉好每一處的條件與結果，順便收集寫了哪些旗標、讀了哪些旗標與計數器、各任務點的走法；錯誤與警告都從編譯的結果算。

import type { Condition, Kernel } from '../../core'
import { ATTR_IDS, CONTENT_TAGS, GENDER_IDS, MIN_AGE, compareText, isGender, isRecord, isSafeInt, placeProblems } from '../../core'
import type { Outcome } from './convert'
import type { Variant } from './legend'
import { variantCoverageProblems } from './legend'
import { convertEffect, convertExtra, convertFeed, convertOutcome, convertRequires, convertTextIf, emptyOutcome, outcomeFlags, outcomePushes, conditionReads } from './convert'
import type { QuestEntry, StoryPrefix } from './model'
import { COUNTER_DELTA_MAX, LINES, STORY_FLAG_PREFIX, NODE_KINDS, START_KINDS, counterDef, counterDefs, endingsOf, isFlagName, prefixOf, questEntries, questRules } from './model'
import { SCENE_GEN_KEYS, SCENE_ROLES } from './roles'

/** 這一場的臨時對象的年齡上限（同事件 cast 的 gen，H5；npc_rule.age.max 的預設）。 */
const SCENE_AGE_MAX = 75

type Raw = Record<string, unknown>
export type Phase = 'load' | 'ready'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const isNodeId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9_]+$/.test(v)

/** 內容篩選的標籤：EVENTS 第 6 節的清單，加上流竄 AI 與傾向題材（ai:、rogue:、tendency: 開頭）。 */
const knownTag = (t: string): boolean => (CONTENT_TAGS as readonly string[]).includes(t) || /^(ai|rogue|tendency):.+/.test(t)

const NODE_KEYS = ['id', 'title', 'kind', 'at', 'requires', 'allies', 'dress', 'key', 'tags', 'adult_scene', 'cast', 'deadline', 'feed', 'later', 'text', 'text_if', 'design_note', 'wait_for', 'grade', 'success', 'fail', 'alt', 'extra', 'check', 'options', 'combat', 'netfight', 'opinion', 'commission', 'variants']
const OPTION_KEYS = ['label', 'requires', 'allies', 'tags', 'adult_scene', 'cast', 'text', 'text_if', 'check', 'combat', 'netfight', 'opinion', 'success', 'fail', 'alt', 'extra', 'goes']
const START_KEYS = ['kind', 'requires', 'notice', 'npc', 'where', 'block', 'facility', 'text', 'district', 'rogue', 'weight', 'when']
const ENTRY_KEYS = ['id', 'title', 'summary', 'line', 'tags', 'start', 'nodes', 'endings', 'exclusive', 'missable', 'repeatable']
const ACTION_BY_KIND: Record<string, string | undefined> = { check: 'check', combat: 'combat', netfight: 'netfight', opinion: 'opinion', commission: 'commission' }
const ACTION_KEYS = ['check', 'combat', 'netfight', 'opinion', 'commission', 'options', 'variants']
/** 任務點帶了成人場景、它的選項又帶（DATA 14.4、14.12；一條路徑上最多一個，M7-small-12）。訊息掛在那個選項的 adult_scene 上 */
export const SCENE_TWICE = '任務點已經帶了成人場景，選項不能再帶（一條路徑上最多一個成人場景）'

// ---- 編譯：轉好每一處，收集走法 ----

/** 結果加上它出現的條件：帶標籤的選項與 extra 在那個標籤關掉時略過。 */
export interface OutcomeRef { outcome: Outcome; tags: string[]; where: string }

export interface CompiledNode {
  id: string
  raw: Raw
  tags: string[]
  requires: Condition[]
  /** 這一點所有可能走出來的結果（節點自己的、各選項的、extra 的） */
  refs: OutcomeRef[]
  /** 寫了 variants 而且某個版本有 ending：這一點能走到結局 */
  variantEnds: boolean
  /** 選項各自的標籤（關掉的標籤用來略過選項） */
  optionTags: string[][]
}

export interface CompiledQuest {
  id: string
  entry: Raw
  prefix?: StoryPrefix
  startRequires: Condition[]
  nodes: CompiledNode[]
  endings: Array<{ id: string; reward: Outcome }>
  /** 這條線寫得出來的旗標（任務點的結果、結局的報酬、期限到了的結果） */
  writes: Set<string>
  /** 只在結局報酬裡寫的旗標（世界旗標，不算「沒有人讀」） */
  endingFlags: Set<string>
  /** 條件裡讀的旗標與計數器 */
  readFlags: Set<string>
  readCounters: Set<string>
  /** 計數器 id → 每一處結果推的量（任務點的 refs 與結局） */
  pushes: Map<string, number[]>
  /** 每個任務點對每個計數器最大的正與負推量（半個範圍的警告用） */
  nodePush: Map<string, { up: number; down: number }>
  tags: Set<string>
  problems: string[]
  /** 期限寫了 city_event 但這個核心沒有大事的內容種類（W30：警告，不是錯誤） */
  cityEventDeadline: boolean
}

interface Ctx {
  k: Kernel
  refs: boolean
  entry: Raw
  id: string
  p: string[]
  rules: ReturnType<typeof questRules>
  endingIds: Set<string>
  c: CompiledQuest
  /** 正在檢查的任務點 id（結果裡的 dress 預設到這個任務點結束用；不在任務點裡是 undefined） */
  node?: string
}

/** 一個結果：轉好、查 delta 與 complete；收集寫的旗標與推的計數器。 */
function takeOutcome(x: Ctx, raw: unknown, path: string, opts: { expire?: boolean; tags?: string[]; textIf?: boolean; retry?: boolean } = {}): Outcome {
  const r = convertOutcome(x.k, raw, { refs: x.refs, path, ...(opts.expire ? { expire: true } : {}), ...(x.node !== undefined ? { at: { quest: x.id, node: x.node } } : {}) })
  x.p.push(...r.problems)
  const o = r.outcome
  // text_if 只有任務點與選項的 success、fail、alt 會讀（0by）；extra、結局的報酬、期限的 on_expire 不收
  if (!opts.textIf && isRecord(raw) && raw.text_if !== undefined) x.p.push(`${path}.text_if：這裡不讀 text_if（只有任務點與選項的 success、fail、alt 讀）`)
  readTextIf(x, o.text_if)
  // retry：只有任務點與選項的 fail 讀。再試的那一次不算做完，所以不能走到結局，也不能給做幾次就累幾次的歷練點與計數器
  if (isRecord(raw) && raw.retry !== undefined && !opts.retry) x.p.push(`${path}.retry：這裡不讀 retry（只有任務點與選項的 fail 讀）`)
  if (o.retry) {
    if (o.complete !== null) x.p.push(`${path}.complete：寫了 retry 的失敗不算做完，不能走到結局`)
    if (o.xp > 0) x.p.push(`${path}.xp：寫了 retry 的失敗可以一直重做，不能給歷練點`)
    if (Object.keys(outcomePushes(o)).length > 0) x.p.push(`${path}.counters：寫了 retry 的失敗可以一直重做，不能推計數器`)
  }
  for (const f of outcomeFlags(o)) x.c.writes.add(f)
  // 效果寫的 counters（["counters", { wall: 1 }] 或 { kind: 'counters', values }）也算推了計數器
  for (const [id, d] of Object.entries(outcomePushes(o))) {
    if (Math.abs(d) > COUNTER_DELTA_MAX) x.p.push(`${path}.counters.${id}：每次的變動最多 ${COUNTER_DELTA_MAX}（拿到 ${d}；DATA 14.8）`)
    const list = x.c.pushes.get(id) ?? []
    list.push(d)
    x.c.pushes.set(id, list)
  }
  if (typeof o.complete === 'string' && !x.endingIds.has(o.complete)) x.p.push(`${path}.complete：指到不存在的結局 ${o.complete}（這條線的結局：${[...x.endingIds].join('、')}）`)
  if (o.complete === true && !(x.endingIds.size === 1 || x.endingIds.has('done'))) x.p.push(`${path}.complete：寫 true 的話線要只有一個結局或有結局 done；有好幾個結局時要寫結局的 id`)
  void opts
  return o
}

/** 條件分支的字（text_if）讀了哪些旗標與計數器（和 requires 一樣記起來，「沒有人讀」的警告才不會誤報）。 */
function readTextIf(x: Ctx, items: ReadonlyArray<{ requires: Condition[] }> | undefined): void {
  for (const t of items ?? []) {
    const reads = conditionReads(t.requires)
    for (const f of reads.flags) x.c.readFlags.add(f)
    for (const c of reads.counters) x.c.readCounters.add(c)
  }
}

/** 任務點或選項的 text_if：寫法（convertTextIf）與讀的旗標。 */
function takeTextIf(x: Ctx, raw: unknown, path: string): void {
  const r = convertTextIf(x.k, raw, { refs: x.refs, path })
  x.p.push(...r.problems)
  readTextIf(x, r.items)
}

function takeRequires(x: Ctx, raw: unknown, path: string): Condition[] {
  const r = convertRequires(x.k, raw, { refs: x.refs, path })
  x.p.push(...r.problems)
  const reads = conditionReads(r.conditions)
  for (const f of reads.flags) x.c.readFlags.add(f)
  for (const c of reads.counters) x.c.readCounters.add(c)
  return r.conditions
}

function tagList(x: Ctx, raw: unknown, path: string): string[] {
  if (raw === undefined) return []
  if (!isTextList(raw)) { x.p.push(`${path}：要是標籤的陣列`); return [] }
  for (const t of raw) if (!knownTag(t)) x.p.push(`${path}：不認得標籤 ${t}（內容篩選的標籤見 EVENTS 第 6 節；流竄 AI 與傾向題材寫 ai:<自稱>、rogue:<自稱>、tendency:<標籤>）`)
  return raw
}

function npcRef(x: Ctx, id: unknown, path: string): void {
  if (!isText(id)) return void x.p.push(`${path}：要是人的 id`)
  if (x.refs) {
    if (!x.k.content.hasKind('npc')) x.p.push(`${path}：還沒有人的內容種類（npc），查不到 ${id}`)
    else if (!x.k.content.has('npc', id)) x.p.push(`${path}：查不到人 ${id}`)
  }
}

/** start.rogue 的 id：流竄 AI（內容種類 rogue_ai；B072：不是 npc）。 */
function rogueRef(x: Ctx, id: unknown, path: string): void {
  if (!isText(id)) return void x.p.push(`${path}：要是流竄 AI 的 id`)
  if (x.refs) {
    if (!x.k.content.hasKind('rogue_ai')) x.p.push(`${path}：還沒有流竄 AI 的內容種類（rogue_ai），查不到 ${id}`)
    else if (!x.k.content.has('rogue_ai', id)) x.p.push(`${path}：查不到流竄 AI ${id}`)
  }
}

function allyList(x: Ctx, raw: unknown, path: string): void {
  if (raw === undefined) return
  if (!isTextList(raw) || raw.length === 0) return void x.p.push(`${path}：要是隊友的 id 陣列（至少一個）`)
  raw.forEach((id, i) => npcRef(x, id, `${path}[${i}]`))
}

const atProblems = (x: Ctx, raw: unknown, path: string): void => {
  if (raw === undefined) return
  if (!x.refs) {
    if (!isRecord(raw) || typeof raw.where !== 'string') x.p.push(`${path}：要是 { where, … }（DATA 14.4）`)
    return
  }
  for (const m of placeProblems(x.k.content, raw)) x.p.push(`${path}：${m}`)
}

// ---- 動作 ----

function foesProblems(x: Ctx, raw: unknown, path: string): void {
  if (!Array.isArray(raw) || raw.length === 0) return void x.p.push(`${path}：要是 [{ en, n?, grade? }]（至少一個敵人）`)
  raw.forEach((f, i) => {
    const at = `${path}[${i}]`
    if (!isRecord(f) || !isText(f.en)) return void x.p.push(`${at}：要是 { en: "<敵人的 id>", n?, grade? }`)
    if (f.n !== undefined && !(isSafeInt(f.n) && f.n >= 1)) x.p.push(`${at}.n：要是 1 以上的整數`)
    if (f.grade !== undefined && !(isSafeInt(f.grade) && f.grade >= 1 && f.grade <= 5)) x.p.push(`${at}.grade：要是 1～5 的整數`)
    if (!x.refs) return
    if (!x.k.content.hasKind('enemy')) return void x.p.push(`${at}.en：還沒有敵人的內容種類（enemy），查不到 ${f.en}`)
    const e = x.k.content.get('enemy', f.en)
    if (!e) x.p.push(`${at}.en：查不到敵人 ${f.en}`)
    // 替身規則：固定 NPC 在任務完成前不能被攻擊，要打就另寫一筆具名的替身敵人
    else if (e.npc !== undefined) x.p.push(`${at}.en：${f.en} 帶 npc 欄位（指向固定 NPC ${String(e.npc)}），不能當 foes；要另寫一筆替身敵人（DATA 14.4）`)
  })
}

/** escort 的欄位（0dn；dev/adr/0099）。 */
const ESCORT_KEYS = ['by', 'grade', 'firewall', 'constructs']
/** 主角的屬性代號（$pc.<屬性>；roles.ts）。 */
const PC_ATTR = /^\$pc\.[a-z][a-z0-9_]*$/

/**
 * netfight 的帶潛（0dn；CYBERSPACE 2.3 節「被帶潛」）：{ by, grade?, firewall?, constructs }。
 * by 是 NPC 的 id 或主角的屬性代號 $pc.<屬性>（代號在開戰時才換，換不到就不帶潛，載入不擋）；grade 1～5；firewall 0 以上的整數；
 * constructs 1～8 個構裝的 id（查得到、不是快駭類 hack、不是構裝體 body：借來的槽不裝這兩種）。件數上限 carry_slots 由 deck 在開戰時套。
 */
function escortProblems(x: Ctx, raw: unknown, path: string): void {
  if (!isRecord(raw)) return void x.p.push(`${path}：要是 { by, grade?, firewall?, constructs }`)
  for (const key of Object.keys(raw)) if (!ESCORT_KEYS.includes(key)) x.p.push(`${path}.${key}：不認得（escort 只有 ${ESCORT_KEYS.join('、')}）`)
  if (!isText(raw.by)) x.p.push(`${path}.by：要寫帶的人（NPC 的 id，或 $pc.<屬性> 例 $pc.fixer_npc）`)
  else if (raw.by.startsWith('$')) { if (!PC_ATTR.test(raw.by)) x.p.push(`${path}.by：代號只收 $pc.<屬性>（例 $pc.fixer_npc），不是 ${raw.by}`) }
  else if (x.refs && x.k.content.hasKind('npc') && !x.k.content.has('npc', raw.by)) x.p.push(`${path}.by：查不到 NPC ${raw.by}`)
  if (raw.grade !== undefined && !(isSafeInt(raw.grade) && raw.grade >= 1 && raw.grade <= 5)) x.p.push(`${path}.grade：要是 1～5 的整數`)
  if (raw.firewall !== undefined && !(isSafeInt(raw.firewall) && raw.firewall >= 0)) x.p.push(`${path}.firewall：要是 0 以上的整數`)
  if (!Array.isArray(raw.constructs) || raw.constructs.length < 1 || raw.constructs.length > 8 || !raw.constructs.every(isText)) {
    return void x.p.push(`${path}.constructs：要是 1～8 個構裝的 id`)
  }
  if (!x.refs) return
  raw.constructs.forEach((id, i) => {
    const at = `${path}.constructs[${i}]`
    if (!x.k.content.hasKind('construct')) return void x.p.push(`${at}：還沒有構裝的內容種類（construct），查不到 ${id}`)
    const e = x.k.content.get<{ id: string; class?: unknown }>('construct', id as string)
    if (!e) x.p.push(`${at}：查不到構裝 ${String(id)}`)
    else if (e.class === 'hack' || e.class === 'body') x.p.push(`${at}：${String(id)} 是${e.class === 'hack' ? '快駭類' : '構裝體'}，借來的位置不裝`)
  })
}

function fightProblems(x: Ctx, kind: 'combat' | 'netfight', raw: unknown, path: string): void {
  if (!isRecord(raw)) return void x.p.push(`${path}：要是 { foes, … }`)
  foesProblems(x, raw.foes, `${path}.foes`)
  const allowed = kind === 'combat' ? ['foes', 'defeat', 'map', 'grade'] : ['foes', 'defeat', 'region', 'grade', 'escort']
  if (kind === 'netfight' && raw.escort !== undefined) escortProblems(x, raw.escort, `${path}.escort`)
  for (const key of Object.keys(raw)) if (!allowed.includes(key)) x.p.push(`${path}.${key}：不認得（${kind} 只有 ${allowed.join('、')}）`)
  if (raw.defeat !== undefined && !isText(raw.defeat)) x.p.push(`${path}.defeat：要是戰敗事件的 id`)
  else if (raw.defeat !== undefined && x.refs && x.k.content.hasKind('defeat_event') && !x.k.content.has('defeat_event', raw.defeat as string)) x.p.push(`${path}.defeat：查不到戰敗事件 ${String(raw.defeat)}`)
  if (raw.map !== undefined) {
    if (!isText(raw.map)) x.p.push(`${path}.map：要是場地（special_map）的 id`)
    else if (x.refs && !x.k.content.has('special_map', raw.map)) x.p.push(`${path}.map：查不到場地 ${raw.map}`)
  }
  if (raw.region !== undefined && !isText(raw.region)) x.p.push(`${path}.region：要是固定區的 id`)
  if (raw.grade !== undefined && !(isSafeInt(raw.grade) && raw.grade >= 1 && raw.grade <= 5)) x.p.push(`${path}.grade：要是 1～5 的整數`)
}

function checkProblems(x: Ctx, raw: unknown, path: string): void {
  if (!isRecord(raw)) return void x.p.push(`${path}：要是 { attr, skill, dc, dc_if? }`)
  if (!(ATTR_IDS as readonly unknown[]).includes(raw.attr)) x.p.push(`${path}.attr：要是屬性的 id（${ATTR_IDS.join('、')}）`)
  if (!isText(raw.skill)) x.p.push(`${path}.skill：要是基本功的 id`)
  else if (x.refs && x.k.content.hasKind('skill') && !x.k.content.has('skill', raw.skill)) x.p.push(`${path}.skill：查不到基本功 ${raw.skill}`)
  if (!isSafeInt(raw.dc)) x.p.push(`${path}.dc：要是整數`)
  if (raw.dc_if !== undefined) {
    if (!Array.isArray(raw.dc_if)) x.p.push(`${path}.dc_if：要是 [{ requires, dc }]`)
    else raw.dc_if.forEach((d, i) => {
      if (!isRecord(d)) return void x.p.push(`${path}.dc_if[${i}]：要是 { requires, dc }`)
      takeRequires(x, d.requires, `${path}.dc_if[${i}].requires`)
      if (!isSafeInt(d.dc)) x.p.push(`${path}.dc_if[${i}].dc：要是整數`)
    })
  }
  if (raw.alt_on !== undefined) {
    const list = Array.isArray(raw.alt_on) ? raw.alt_on : [raw.alt_on]
    if (list.length === 0 || !list.every((d) => d === 'critical' || d === 'fumble')) x.p.push(`${path}.alt_on：要是 critical 或 fumble（或兩個的陣列）`)
  }
  for (const key of Object.keys(raw)) if (!['attr', 'skill', 'dc', 'dc_if', 'alt_on'].includes(key)) x.p.push(`${path}.${key}：不認得（check 只有 attr、skill、dc、dc_if、alt_on）`)
}

/** 委託的 series 是不是系列（0cs-3：series 內容的 id）。沒有系列這個種類（series 功能沒裝）時查不到什麼，不擋：委託的 series 欄照樣載得起來。 */
const seriesKnown = (k: Kernel, id: unknown): boolean => typeof id === 'string' && (!k.content.hasKind('series') || k.content.has('series', id))

function commissionProblems(x: Ctx, raw: unknown, path: string): void {
  if (!isText(raw)) return void x.p.push(`${path}：要是委託的 id`)
  if (!x.refs) return
  if (!x.k.content.hasKind('commission')) return void x.p.push(`${path}：還沒有委託副本的內容種類（commission），查不到 ${raw}`)
  const e = x.k.content.get('commission', raw)
  if (!e) x.p.push(`${path}：查不到委託 ${raw}`)
  else if (e.series !== x.id && !seriesKnown(x.k, e.series)) x.p.push(`${path}：委託 ${raw} 的 series 要是這條線的 id（${x.id}）或系列（series）的 id，拿到 ${JSON.stringify(e.series)}`)
}

/**
 * 傳奇終幕的 variants（DATA 14.9、14.12；M6-legend）。
 * 格式、預設版（只能一個、只能放最後）、ending 查得到結局：load 與 ready 都查；
 * commission 查得到、讀的計數器範圍內每個整數恰好落在一個版本（沒有預設版時不可漏、不可重疊，有預設版只擋重疊）：ready 才查（要看別的內容與計數器的範圍）。
 * 回傳這一點走不走得到結局（某個版本有 ending）。
 */
function variantsProblems(x: Ctx, raw: unknown, path: string): boolean {
  if (!Array.isArray(raw) || raw.length === 0) { x.p.push(`${path}：要是 [{ id, when?, commission, ending }]`); return false }
  const ids = new Set<string>()
  let ends = false
  const parsed: Variant[] = []
  let formatOk = true
  raw.forEach((v, i) => {
    const at = `${path}[${i}]`
    if (!isRecord(v)) { formatOk = false; return void x.p.push(`${at}：要是 { id, when?, commission, ending }`) }
    if (!isNodeId(v.id)) { formatOk = false; x.p.push(`${at}.id：要是小寫英文、數字、底線`) }
    else if (ids.has(v.id)) { formatOk = false; x.p.push(`${at}.id：${v.id} 在這一點重複`) }
    else ids.add(v.id)
    const when = v.when === undefined ? null : takeRequires(x, v.when, `${at}.when`)
    if (!isText(v.commission)) { formatOk = false; x.p.push(`${at}.commission：要是委託的 id`) }
    else if (x.refs) {
      if (!x.k.content.hasKind('commission')) x.p.push(`${at}.commission：還沒有委託副本的內容種類（commission），查不到 ${v.commission}`)
      else if (!x.k.content.has('commission', v.commission)) x.p.push(`${at}.commission：查不到委託 ${v.commission}`)
    }
    if (!isText(v.ending)) { formatOk = false; x.p.push(`${at}.ending：要是結局的 id（這個版本走完給哪個結局）`) }
    else {
      ends = true
      if (!x.endingIds.has(v.ending)) x.p.push(`${at}.ending：查不到結局 ${v.ending}（這條線的結局：${[...x.endingIds].join('、') || '沒有'}）`)
    }
    for (const key of Object.keys(v)) if (!['id', 'when', 'commission', 'ending'].includes(key)) x.p.push(`${at}.${key}：不認得（版本只有 id、when、commission、ending）`)
    parsed.push({ id: isText(v.id) ? v.id : '', when, commission: isText(v.commission) ? v.commission : '', ending: isText(v.ending) ? v.ending : null })
  })
  // 預設版：只能一個、只能放最後
  const defaults = parsed.map((v, i) => (v.when === null ? i : -1)).filter((i) => i >= 0)
  if (defaults.length > 1) x.p.push(`${path}：預設版（不寫 when 的那一個）只能有一個（拿到 ${defaults.length} 個）`)
  else if (defaults.length === 1 && defaults[0] !== parsed.length - 1) x.p.push(`${path}：預設版（不寫 when 的那一個）只能放最後一個（現在在第 ${defaults[0]! + 1} 個）`)
  if (x.refs && formatOk) for (const m of variantCoverageProblems(x.k, parsed)) x.p.push(`${path}：${m}`)
  return ends
}

/** 一個動作（check、combat、netfight、opinion、commission）的欄位。 */
function actionProblems(x: Ctx, kind: string, raw: unknown, path: string): void {
  switch (kind) {
    case 'check': return checkProblems(x, raw, path)
    case 'combat': case 'netfight': return fightProblems(x, kind, raw, path)
    case 'opinion':
      if (!isRecord(raw) || !isRecord(raw.setup)) x.p.push(`${path}：要是 { setup: {…} }（輿論戰的開場，格式由輿論戰自己驗）`)
      return
    case 'commission': return commissionProblems(x, raw, path)
  }
}

/** success、fail、alt、extra[] 四個欄位（任務點與選項共用）；回傳它們的結果。 */
function outcomeFields(x: Ctx, raw: Raw, path: string, tags: string[], refs: OutcomeRef[]): void {
  for (const key of ['success', 'fail', 'alt'] as const) {
    if (raw[key] === undefined) continue
    refs.push({ outcome: takeOutcome(x, raw[key], `${path}.${key}`, { textIf: true, retry: key === 'fail' }), tags, where: `${path}.${key}` })
  }
  if (raw.extra !== undefined) {
    if (!Array.isArray(raw.extra)) return void x.p.push(`${path}.extra：要是 [{ requires, …結果的欄位 }]`)
    raw.extra.forEach((e, i) => {
      const at = `${path}.extra[${i}]`
      const r = convertExtra(x.k, e, { refs: x.refs, path: at })
      x.p.push(...r.problems)
      const reads = conditionReads(r.extra.requires)
      for (const f of reads.flags) x.c.readFlags.add(f)
      for (const c of reads.counters) x.c.readCounters.add(c)
      // 把 extra 的結果也過一次 delta 與 complete 的檢查、收集旗標與計數器
      const { requires: _r, tags: extraTags, ...rest } = isRecord(e) ? e : ({} as Raw)
      void _r
      const extraTagList = Array.isArray(extraTags) ? extraTags.filter(isText) : []
      refs.push({ outcome: takeOutcome(x, rest, at), tags: [...tags, ...extraTagList], where: at })
    })
  }
}

function optionProblems(x: Ctx, raw: unknown, path: string, nodeTags: string[], seen: Set<string>, refs: OutcomeRef[], optionTags: string[][]): { adult: boolean } {
  if (!isRecord(raw)) { x.p.push(`${path}：要是 { label, … }`); optionTags.push([]); return { adult: false } }
  for (const key of Object.keys(raw)) if (!OPTION_KEYS.includes(key)) x.p.push(`${path}.${key}：不認得（選項只有 ${OPTION_KEYS.join('、')}）`)
  if (!isText(raw.label)) x.p.push(`${path}.label：要是選項的文字`)
  else if (seen.has(raw.label)) x.p.push(`${path}.label：「${raw.label}」在這一點重複（日誌與存檔用 label 記選了哪一個）`)
  else seen.add(raw.label)
  takeRequires(x, raw.requires, `${path}.requires`)
  allyList(x, raw.allies, `${path}.allies`)
  takeTextIf(x, raw.text_if, `${path}.text_if`)
  const tags = tagList(x, raw.tags, `${path}.tags`)
  optionTags.push(tags)
  const actions = (['check', 'combat', 'netfight', 'opinion'] as const).filter((a) => raw[a] !== undefined)
  if (actions.length > 1) x.p.push(`${path}：一個選項最多接一個動作（拿到 ${actions.join('、')}）`)
  for (const a of actions) actionProblems(x, a, raw[a], `${path}.${a}`)
  if (raw.goes !== undefined) {
    if (raw.goes !== 'alt') x.p.push(`${path}.goes：只能是 alt（這個選項直接走第三種結果）`)
    else if (raw.alt === undefined) x.p.push(`${path}.goes：寫了 alt 才導得過去`)
    else if (actions.length > 0) x.p.push(`${path}.goes：接了動作的選項由動作決定結果（檢定用 check.alt_on）`)
  }
  if (isRecord(raw.check) && raw.check.alt_on !== undefined && raw.alt === undefined) x.p.push(`${path}.check.alt_on：寫了 alt 才導得過去`)
  if (raw.adult_scene !== undefined && !isRecord(raw.adult_scene)) x.p.push(`${path}.adult_scene：要是成人場景的格式（when、gate、nature、role、goal、circles、start_position）`)
  const adult = raw.adult_scene !== undefined
  if (adult && tags.length === 0 && nodeTags.length === 0 && !(isTextList(x.entry.tags) && x.entry.tags.length > 0)) x.p.push(`${path}.adult_scene：帶成人場景的選項要有對應的標籤（選項、任務點或線的 tags）`)
  sceneCastProblems(x, raw, path)
  outcomeFields(x, raw, path, tags, refs)
  return { adult }
}

/** 成人場景的 circles、with 裡的代號（$ 開頭的字串；去重、保留順序）。 */
function sceneTokens(scene: Raw): string[] {
  const out: string[] = []
  const add = (v: unknown): void => { if (typeof v === 'string' && v.startsWith('$') && !out.includes(v)) out.push(v) }
  if (Array.isArray(scene.with)) scene.with.forEach(add)
  if (Array.isArray(scene.circles)) for (const c of scene.circles) if (Array.isArray(c)) c.forEach(add)
  return out
}

/**
 * 這一場的臨時對象（0is；dev/adr/0119；DATA 14.4）：任務點或選項的 cast 與同一處的 adult_scene 對得上。
 * circles、with 的代號只收 $pc 與 $a～$d；用了 $a～$d 的同一處要寫 cast 的那一位；cast 只給同一處的 adult_scene 用，
 * 每一位 { role: a～d（不重複、場景裡用得到）, gen?: { gender?, occupation?, wealth_min?, age? } }，只收生成的人（固定的 NPC 直接寫進 circles）。
 */
function sceneCastProblems(x: Ctx, raw: Raw, path: string): void {
  const scene = isRecord(raw.adult_scene) ? raw.adult_scene : null
  const tokens = scene ? sceneTokens(scene) : []
  const roleTokens = tokens.filter((t) => (SCENE_ROLES as readonly string[]).includes(t.slice(1)))
  for (const t of tokens) if (t !== '$pc' && !roleTokens.includes(t)) x.p.push(`${path}.adult_scene：${t} 不是對象的代號（只收 $pc 與這一場的臨時對象 ${SCENE_ROLES.map((r) => `$${r}`).join('、')}）`)
  if (raw.cast === undefined) {
    for (const t of roleTokens) x.p.push(`${path}.adult_scene：用了 ${t}，同一處要寫 cast（這一場的臨時對象怎麼生成）`)
    return
  }
  if (!scene) { x.p.push(`${path}.cast：同一處沒有 adult_scene（cast 是這一場成人場景的臨時對象）`); return }
  if (!Array.isArray(raw.cast) || raw.cast.length < 1 || raw.cast.length > SCENE_ROLES.length) { x.p.push(`${path}.cast：要是 1～${SCENE_ROLES.length} 位的陣列`); return }
  const seen = new Set<string>()
  raw.cast.forEach((c, i) => {
    const at = `${path}.cast[${i}]`
    if (!isRecord(c)) { x.p.push(`${at}：要是 { role, gen? }`); return }
    for (const key of Object.keys(c)) if (key !== 'role' && key !== 'gen') x.p.push(`${at}.${key}：不認得（這一場的臨時對象只有 role、gen；固定的 NPC 直接寫進 circles）`)
    if (typeof c.role !== 'string' || !(SCENE_ROLES as readonly string[]).includes(c.role)) x.p.push(`${at}.role：要是 ${SCENE_ROLES.join('、')}`)
    else if (seen.has(c.role)) x.p.push(`${at}.role：${c.role} 重複`)
    else {
      seen.add(c.role)
      if (!roleTokens.includes(`$${c.role}`)) x.p.push(`${at}.role：adult_scene 的 circles、with 裡沒有 $${c.role}`)
    }
    if (c.gen !== undefined) {
      if (!isRecord(c.gen)) x.p.push(`${at}.gen：要是 { ${SCENE_GEN_KEYS.join('?, ')}? }`)
      else sceneGenProblems(x, c.gen, `${at}.gen`)
    }
  })
  for (const t of roleTokens) if (!seen.has(t.slice(1))) x.p.push(`${path}.adult_scene：用了 ${t}，cast 沒有寫這一位`)
}

/** cast 的 gen（和事件 cast 的 gen 同一套寫法的子集）：性別一個或陣列；職業一段文字；財富至少 0～5；年齡 18～75 或 [最少, 最多]。 */
function sceneGenProblems(x: Ctx, gen: Raw, at: string): void {
  for (const key of Object.keys(gen)) if (!(SCENE_GEN_KEYS as readonly string[]).includes(key)) x.p.push(`${at}.${key}：不認得（只有 ${SCENE_GEN_KEYS.join('、')}）`)
  const g = gen.gender
  if (g !== undefined && !(isGender(g) || (Array.isArray(g) && g.length > 0 && g.every(isGender)))) x.p.push(`${at}.gender：要是性別（${GENDER_IDS.join('、')}）或它們的陣列`)
  if (gen.occupation !== undefined && !isText(gen.occupation)) x.p.push(`${at}.occupation：要是職業（一段文字）`)
  if (gen.wealth_min !== undefined && !(isSafeInt(gen.wealth_min) && gen.wealth_min >= 0 && gen.wealth_min <= 5)) x.p.push(`${at}.wealth_min：要是 0～5 的整數`)
  if (gen.age !== undefined) {
    const inAge = (n: unknown): n is number => isSafeInt(n) && n >= MIN_AGE && n <= SCENE_AGE_MAX
    const a = gen.age
    if (!(inAge(a) || (Array.isArray(a) && a.length === 2 && inAge(a[0]) && inAge(a[1]) && a[0] <= a[1]))) x.p.push(`${at}.age：要是 ${MIN_AGE}～${SCENE_AGE_MAX} 的整數，或 [最少, 最多]（所有登場角色都是成年人）`)
  }
}

function nodeProblems(x: Ctx, raw: unknown, i: number, seenIds: Set<string>, deadlines: string[]): CompiledNode | null {
  const path = `nodes[${i}]`
  if (!isRecord(raw)) { x.p.push(`${path}：要是任務點的物件`); return null }
  const id = typeof raw.id === 'string' ? raw.id : `#${i}`
  const refs: OutcomeRef[] = []
  const optionTags: string[][] = []
  for (const key of Object.keys(raw)) if (!NODE_KEYS.includes(key)) x.p.push(`${path}.${key}：不認得（任務點的欄位見 DATA 14.4）`)
  if (!isNodeId(raw.id)) x.p.push(`${path}.id：要是小寫英文、數字、底線`)
  else if (seenIds.has(raw.id)) x.p.push(`${path}.id：${raw.id} 在這條線裡重複`)
  else seenIds.add(raw.id)
  if (!isText(raw.title)) x.p.push(`${path}.title：要是日誌上的名字`)
  const kind = raw.kind
  if (!(NODE_KINDS as readonly unknown[]).includes(kind)) x.p.push(`${path}.kind：要是 ${NODE_KINDS.join('、')} 其中一種`)
  atProblems(x, raw.at, `${path}.at`)
  const requires = takeRequires(x, raw.requires, `${path}.requires`)
  allyList(x, raw.allies, `${path}.allies`)
  if (raw.dress !== undefined && !isRecord(raw.dress)) x.p.push(`${path}.dress：要是效果 dress 的格式（物件）`)
  else if (raw.dress !== undefined && x.refs) {
    const e = convertEffect({ kind: 'dress', ...(raw.dress as Raw) }, `${path}.dress`)
    if (e.effect && x.k.effects.has('dress')) x.p.push(...convertOutcome(x.k, { effects: [e.effect] }, { refs: true, path: `${path}.dress`, at: { quest: x.id, node: id } }).problems.map((m) => m.replace('.effects[0]', '')))
  }
  if (raw.key !== undefined && typeof raw.key !== 'boolean') x.p.push(`${path}.key：要是 true 或 false`)
  const tags = tagList(x, raw.tags, `${path}.tags`)
  if (raw.text !== undefined && !isText(raw.text)) x.p.push(`${path}.text：要是一句話`)
  takeTextIf(x, raw.text_if, `${path}.text_if`)
  if (raw.design_note !== undefined && typeof raw.design_note !== 'string') x.p.push(`${path}.design_note：要是文字（只給 AI 與編輯器看的設計說明）`)
  // wait_for（0jn）：這一點不是按一下就做完，而是等別處（例：打工遇到的事件）立起這幾個旗標才算做完；等的時候日誌與左欄寫 text
  if (raw.wait_for !== undefined) {
    const w = raw.wait_for
    if (!isRecord(w) || Object.keys(w).some((key) => key !== 'flags' && key !== 'text')) x.p.push(`${path}.wait_for：要是 { flags: [旗標名…], text: 等的時候寫的一句話 }`)
    else {
      if (!(Array.isArray(w.flags) && w.flags.length > 0 && w.flags.every(isFlagName))) x.p.push(`${path}.wait_for.flags：要是一個以上的旗標名（不寫 story:）`)
      if (!isText(w.text)) x.p.push(`${path}.wait_for.text：要是等的時候寫的一句話`)
    }
  }
  if (raw.grade !== undefined && !(isSafeInt(raw.grade) && raw.grade >= 1 && raw.grade <= 5)) x.p.push(`${path}.grade：要是 1～5 的整數`)
  for (const f of ['feed', 'later'] as const) x.p.push(...convertFeed(x.k, f, raw[f], { refs: x.refs, path: `${path}.${f}` }).problems)

  // 期限
  if (raw.deadline !== undefined) {
    deadlines.push(id)
    deadlineProblems(x, raw.deadline, `${path}.deadline`)
  }

  // 動作：種類對上的欄位要有，別種的欄位不該出現
  const want = typeof kind === 'string' ? ACTION_BY_KIND[kind] : undefined
  for (const key of ACTION_KEYS) {
    if (raw[key] === undefined || key === want) continue
    if (key === 'options' && kind === 'choice') continue
    if (key === 'variants' && kind === 'commission') continue
    x.p.push(`${path}.${key}：kind 是 ${String(kind)} 的任務點不用 ${key}`)
  }
  let variantEnds = false
  if (kind === 'choice') {
    if (!Array.isArray(raw.options) || raw.options.length < 2 || raw.options.length > 4) x.p.push(`${path}.options：要是 2～4 個選項`)
    else {
      const seen = new Set<string>()
      // 成人場景：一條路徑上最多一個（M7-small-12；dev/adr/0067）。選項互斥、只走選中的那一個，所以
      // 任務點沒帶時每個選項各帶一個照收（一個選項只有一個 adult_scene 鍵，本來就最多一個）；
      // 任務點自己帶了，選了哪一個都會開它，選項就不能再帶
      const nodeScene = raw.adult_scene !== undefined
      raw.options.forEach((o, j) => {
        const at = `${path}.options[${j}]`
        if (optionProblems(x, o, at, tags, seen, refs, optionTags).adult && nodeScene) x.p.push(`${at}.adult_scene：${SCENE_TWICE}`)
      })
    }
  } else if (kind === 'commission' && raw.variants !== undefined) {
    if (raw.commission !== undefined) x.p.push(`${path}：寫了 variants 就不寫 commission`)
    variantEnds = variantsProblems(x, raw.variants, `${path}.variants`)
  } else if (want) {
    if (raw[want] === undefined) x.p.push(`${path}.${want}：kind 是 ${String(kind)} 的任務點要寫 ${want}`)
    else actionProblems(x, want, raw[want], `${path}.${want}`)
  }
  if (raw.adult_scene !== undefined) {
    if (!isRecord(raw.adult_scene)) x.p.push(`${path}.adult_scene：要是成人場景的格式（when、gate、nature、role、goal、circles、start_position）`)
    else if (tags.length === 0 && !(isTextList(x.entry.tags) && x.entry.tags.length > 0) && !optionTags.some((t) => t.length > 0)) x.p.push(`${path}.adult_scene：帶成人場景的任務點要有對應的標籤（任務點或線的 tags）`)
  }
  sceneCastProblems(x, raw, path)
  outcomeFields(x, raw, path, [], refs)
  if (isRecord(raw.check) && raw.check.alt_on !== undefined && raw.alt === undefined) x.p.push(`${path}.check.alt_on：寫了 alt 才導得過去`)
  if ((kind === 'story' || kind === 'check' || kind === 'combat' || kind === 'netfight' || kind === 'opinion' || (kind === 'commission' && raw.variants === undefined)) && raw.success === undefined) x.p.push(`${path}.success：kind 是 ${String(kind)} 的任務點要寫 success`)
  for (const t of tags) x.c.tags.add(t)
  for (const ts of optionTags) for (const t of ts) x.c.tags.add(t)
  // 每個計數器在這一點最大的正推量與負推量
  const perNode = new Map<string, { up: number; down: number }>()
  for (const r of refs) for (const [cid, d] of Object.entries(outcomePushes(r.outcome))) {
    const cur = perNode.get(cid) ?? { up: 0, down: 0 }
    perNode.set(cid, { up: Math.max(cur.up, d), down: Math.min(cur.down, d) })
  }
  for (const [cid, v] of perNode) {
    const cur = x.c.nodePush.get(cid) ?? { up: 0, down: 0 }
    x.c.nodePush.set(cid, { up: cur.up + v.up, down: cur.down + v.down })
  }
  return { id, raw, tags, requires, refs, variantEnds, optionTags }
}

function deadlineProblems(x: Ctx, raw: unknown, path: string): void {
  if (!isRecord(raw)) return void x.p.push(`${path}：要是 { kind, … }`)
  if (raw.kind === 'city_event') {
    const ids = Array.isArray(raw.event) ? raw.event : [raw.event]
    if (!(ids.length > 0 && ids.every(isText))) x.p.push(`${path}.event：要是大事的 id 或它的陣列`)
    else if (x.k.content.hasKind('city_event')) { if (x.refs) for (const e of ids) if (!x.k.content.has('city_event', e as string)) x.p.push(`${path}.event：查不到城市大事 ${String(e)}`) }
    else x.c.cityEventDeadline = true
  } else if (raw.kind === 'days') {
    if (!isFlagName(raw.from)) x.p.push(`${path}.from：要是期限從哪個旗標立起算起（旗標名，不寫 story:）`)
    if (!(isSafeInt(raw.days) && raw.days > 0)) x.p.push(`${path}.days：要是大於 0 的整數`)
  } else x.p.push(`${path}.kind：要是 city_event 或 days`)
  if (raw.on_expire === undefined) x.p.push(`${path}.on_expire：要寫 "wait" 或一個結果（{ set_flags?, effects?, counters?, close? }）`)
  else if (raw.on_expire !== 'wait') takeOutcome(x, raw.on_expire, `${path}.on_expire`, { expire: true })
  for (const key of Object.keys(raw)) if (!['kind', 'event', 'from', 'days', 'on_expire'].includes(key)) x.p.push(`${path}.${key}：不認得（期限只有 kind、event、from、days、on_expire）`)
}

function startProblems(x: Ctx, raw: unknown): Condition[] {
  const path = 'start'
  if (!isRecord(raw)) { x.p.push('start：要是 { kind, … }（DATA 14.3）'); return [] }
  for (const key of Object.keys(raw)) if (!START_KEYS.includes(key)) x.p.push(`start.${key}：不認得（開頭的欄位見 DATA 14.3）`)
  const kind = raw.kind
  if (!(START_KINDS as readonly unknown[]).includes(kind)) x.p.push(`start.kind：要是 ${START_KINDS.join('、')} 其中一種（拿到 ${JSON.stringify(kind)}）`)
  const requires = takeRequires(x, raw.requires, 'start.requires')
  if (raw.notice !== undefined && !isText(raw.notice)) x.p.push('start.notice：要是一句話')
  switch (kind) {
    case 'npc':
      npcRef(x, raw.npc, 'start.npc')
      if (raw.where !== undefined) atProblems(x, raw.where, 'start.where')
      break
    case 'block':
      if (!isText(raw.block)) x.p.push('start.block：要是街區的 id')
      else atProblems(x, { where: 'block', block: raw.block, ...(raw.facility !== undefined ? { facility: raw.facility } : {}) }, 'start')
      break
    case 'board': {
      if (!isText(raw.text)) x.p.push('start.text：要是牆報上的一行字')
      else if ([...raw.text].length > x.rules.board_text_max) x.p.push(`start.text：最多 ${x.rules.board_text_max} 個字（拿到 ${[...raw.text].length}）`)
      if (!isText(raw.district) && !isText(raw.block)) x.p.push('start：board 要寫 district 或 block（貼在哪一區、哪一塊牆報板）')
      if (raw.district !== undefined && !isText(raw.district)) x.p.push('start.district：要是區的 id')
      else if (x.refs && isText(raw.district) && x.k.content.hasKind('district') && !x.k.content.has('district', raw.district)) x.p.push(`start.district：查不到區 ${raw.district}`)
      if (raw.block !== undefined) { if (!isText(raw.block)) x.p.push('start.block：要是街區的 id'); else atProblems(x, { where: 'block', block: raw.block }, 'start') }
      break
    }
    case 'rogue':
      rogueRef(x, raw.rogue, 'start.rogue')
      break
    case 'door':
      if (raw.text !== undefined && !isText(raw.text)) x.p.push('start.text：要是出門那一幕的字（一句話以上的文字）')
      // 找你的人（選填；0cn）：接下來時寫正文的對象
      if (raw.npc !== undefined) npcRef(x, raw.npc, 'start.npc')
      break
    case 'bond':
      if (raw.weight !== undefined && !(isSafeInt(raw.weight) && raw.weight >= 1)) x.p.push('start.weight：要是 1 以上的整數（沒寫是 4）')
      if (raw.where !== undefined && !isRecord(raw.where)) x.p.push('start.where：要是 { 鍵: 值 }（同事件的 where）')
      if (raw.when !== undefined && !isRecord(raw.when)) x.p.push('start.when：要是 { time?, weekday? }（同事件的 when）')
      break
  }
  void path
  return requires
}

/** 編譯一條線：轉好每一處、收集走法，順便得到錯誤（c.problems）。entry 可以是壞的（不丟錯）。 */
export function compileQuest(k: Kernel, entry: Raw, refs: boolean): CompiledQuest {
  const id = typeof entry.id === 'string' ? entry.id : ''
  const rules = questRules(k)
  const c: CompiledQuest = {
    id, entry, startRequires: [], nodes: [], endings: [], writes: new Set(), endingFlags: new Set(), readFlags: new Set(), readCounters: new Set(),
    pushes: new Map(), nodePush: new Map(), tags: new Set(), problems: [], cityEventDeadline: false,
  }
  const endingList = endingsOf(entry as QuestEntry)
  const endingIds = new Set<string>()
  const x: Ctx = { k, refs, entry, id, p: c.problems, rules, endingIds, c }
  const prefix = prefixOf(rules, id)
  if (prefix) c.prefix = prefix

  for (const key of Object.keys(entry)) if (!ENTRY_KEYS.includes(key)) x.p.push(`${key}：不認得的欄位（任務線的欄位見 DATA 14.2）`)
  // id 的前綴、line
  if (!prefix) x.p.push(`id：前綴要登記在 story_rule.prefixes（內建的有 ${rules.prefixes.map((q) => q.prefix).join('、')}），拿到 ${id}`)
  else {
    if (id === prefix.prefix) x.p.push('id：前綴後面還要有名字')
    if (prefix.flags_only) x.p.push(`id：前綴 ${prefix.prefix} 只記旗標、沒有任務線，不能當線的 id`)
    if (entry.line !== prefix.line) x.p.push(`line：前綴 ${prefix.prefix} 對的是 ${prefix.line}（拿到 ${JSON.stringify(entry.line)}）`)
  }
  if (entry.line !== undefined && !(LINES as readonly unknown[]).includes(entry.line)) x.p.push(`line：要是 ${LINES.join('、')} 其中一種`)
  for (const f of ['title', 'summary'] as const) if (entry[f] !== undefined && typeof entry[f] !== 'string') x.p.push(`${f}：要是字串`)
  const lineTags = tagList(x, entry.tags, 'tags')
  for (const t of lineTags) c.tags.add(t)
  if (entry.repeatable !== undefined && typeof entry.repeatable !== 'boolean') x.p.push('repeatable：要是 true 或 false')
  const legend = entry.line === 'legend'
  if (legend && entry.repeatable === true) x.p.push('repeatable：傳奇一律不能重複（結局只走一次）')

  // 結局（先收 id，結果裡的 complete 要對得上）
  const seenEnding = new Set<string>()
  if (entry.endings !== undefined && !Array.isArray(entry.endings)) x.p.push('endings：要是結局的陣列')
  // B077：格式檢查看原始的 endings（不是物件的那一筆要報錯）；沒寫（或空陣列）才用補上的預設 done
  const rawEndings: unknown[] = Array.isArray(entry.endings) && entry.endings.length > 0 ? entry.endings : endingList
  rawEndings.forEach((e, i) => {
    if (!isRecord(e)) return void x.p.push(`endings[${i}]：要是 { id, title, summary?, reward? }`)
    if (!isNodeId(e.id)) x.p.push(`endings[${i}].id：要是小寫英文、數字、底線`)
    else if (seenEnding.has(e.id)) x.p.push(`endings[${i}].id：${e.id} 重複`)
    else { seenEnding.add(e.id); endingIds.add(e.id) }
    if (e.title !== undefined && typeof e.title !== 'string') x.p.push(`endings[${i}].title：要是字串`)
    if (e.summary !== undefined && typeof e.summary !== 'string') x.p.push(`endings[${i}].summary：要是字串`)
    if (e.failed !== undefined && typeof e.failed !== 'boolean') x.p.push(`endings[${i}].failed：要是 true 或 false`)
    for (const key of Object.keys(e)) if (!['id', 'title', 'summary', 'reward', 'failed'].includes(key)) x.p.push(`endings[${i}].${key}：不認得（結局只有 id、title、summary、reward、failed）`)
  })

  c.startRequires = startProblems(x, entry.start)

  // 任務點
  if (!Array.isArray(entry.nodes) || entry.nodes.length === 0) x.p.push('nodes：要是任務點的陣列（至少一個）')
  else {
    const seen = new Set<string>()
    const deadlines: string[] = []
    entry.nodes.forEach((n, i) => {
      x.node = isRecord(n) && isNodeId(n.id) ? n.id : undefined
      const cn = nodeProblems(x, n, i, seen, deadlines)
      x.node = undefined
      if (cn) c.nodes.push(cn)
    })
    if (deadlines.length > 1) x.p.push(`nodes：一條線最多一個任務點帶 deadline（拿到 ${deadlines.join('、')}；DATA 14.5）`)
    if (legend && deadlines.length > 0) x.p.push('nodes：傳奇線不寫 deadline（結局只走一次，沒有可以錯過的點）')
  }

  // 結局的報酬（寫在最後：旗標的歸類要在任務點之後）
  const before = new Set(c.writes)
  rawEndings.forEach((e, i) => {
    if (!isRecord(e)) return
    const o = e.reward === undefined ? emptyOutcome() : takeOutcome(x, e.reward, `endings[${i}].reward`)
    if (e.reward !== undefined && isRecord(e.reward) && e.reward.complete !== undefined) x.p.push(`endings[${i}].reward.complete：結局的報酬不能再結束線`)
    c.endings.push({ id: typeof e.id === 'string' ? e.id : '', reward: o })
    for (const f of outcomeFlags(o)) if (!before.has(f)) c.endingFlags.add(f)
  })

  // exclusive、missable
  if (legend && (entry.exclusive !== undefined || entry.missable !== undefined)) x.p.push('exclusive、missable：傳奇線不寫（結局只走一次，沒有可以錯過的點）')
  if (entry.exclusive !== undefined) {
    if (!Array.isArray(entry.exclusive)) x.p.push('exclusive：要是 [[旗標, 旗標, …], …]')
    else entry.exclusive.forEach((g, i) => {
      const at = `exclusive[${i}]`
      if (!(Array.isArray(g) && g.length >= 2 && g.every(isFlagName))) return void x.p.push(`${at}：每一組要有 2 個以上的旗標名`)
      for (const f of g as string[]) if (!c.writes.has(f)) x.p.push(`${at}：旗標 ${f} 不是這條線自己寫得出來的`)
      // 旗標被互斥組讀過，不算「沒有人讀」
      for (const f of g as string[]) c.readFlags.add(f)
    })
  }
  if (entry.missable !== undefined) {
    if (!Array.isArray(entry.missable)) x.p.push('missable：要是 [{ flag, closed_by }]')
    else entry.missable.forEach((m, i) => {
      const at = `missable[${i}]`
      if (!isRecord(m)) return void x.p.push(`${at}：要是 { flag, closed_by } 或 { node, closed_by }`)
      if ((m.flag === undefined) === (m.node === undefined)) x.p.push(`${at}：flag 和 node 要寫一個`)
      else if (m.flag !== undefined) {
        if (!isFlagName(m.flag)) x.p.push(`${at}.flag：要是旗標名`)
        else if (!c.writes.has(m.flag)) x.p.push(`${at}.flag：旗標 ${m.flag} 不是這條線自己寫得出來的`)
        else c.readFlags.add(m.flag)
      } else if (!c.nodes.some((n) => n.id === m.node)) x.p.push(`${at}.node：這條線沒有任務點 ${String(m.node)}`)
      if (!(Array.isArray(m.closed_by) && m.closed_by.length > 0 && m.closed_by.every(isFlagName))) x.p.push(`${at}.closed_by：要是旗標名的陣列（至少一個）`)
      else for (const f of m.closed_by as string[]) c.readFlags.add(f)
    })
  }

  // 線走得完：至少有一個結果寫了 complete（或某個 variants 有 ending）
  if (c.nodes.length > 0 && !canComplete(c, new Set(), new Set()).done) x.p.push('nodes：沒有任何任務點的結果寫了 complete（線走不完）')
  // extra 的結果轉了兩次（convertExtra 與 takeOutcome），同一句只留一條
  c.problems.splice(0, c.problems.length, ...new Set(c.problems))
  return c
}

// ---- 走法：哪些任務點走得到、結局走不走得到 ----

/** 一串條件在「現在可以立起的旗標」下有沒有可能成立（旗標以外的條件一律當作可能）。 */
function possible(cond: unknown, available: ReadonlySet<string>, blocked: ReadonlySet<string>): boolean {
  if (!isRecord(cond)) return true
  if (cond.kind === 'all' && Array.isArray(cond.of)) return cond.of.every((c) => possible(c, available, blocked))
  if (cond.kind === 'any' && Array.isArray(cond.of)) return cond.of.some((c) => possible(c, available, blocked))
  if (cond.kind === 'flag' && typeof cond.key === 'string' && cond.key.startsWith('story:')) {
    const name = cond.key.slice(STORY_FLAG_PREFIX.length)
    return !blocked.has(name) || available.has(name)
  }
  return true
}

/**
 * 從頭走一遍：任務點的 requires 讀的旗標，要嘛不是「只有這條線自己寫」的（別條線、事件、世界旗標寫得出來，或根本沒有人寫：另有警告），要嘛是已經走得到的任務點寫出來的。
 * off：關掉的標籤——帶這些標籤的選項與 extra 略過（任務點自己照樣開著，DATA 14.4）。
 */
export function canComplete(c: CompiledQuest, off: ReadonlySet<string>, outside: ReadonlySet<string>): { done: boolean; reachable: Set<string> } {
  // 只有這條線自己寫、別的地方寫不出來的旗標：要等任務點寫出來才算有
  const blocked = new Set([...c.writes].filter((f) => !outside.has(f)))
  const available = new Set<string>()
  const reachable = new Set<string>()
  let done = false
  const live = (r: OutcomeRef): boolean => !r.tags.some((t) => off.has(t))
  for (let changed = true; changed; ) {
    changed = false
    for (const n of c.nodes) {
      if (reachable.has(n.id)) continue
      if (!n.requires.every((q) => possible(q, available, blocked))) continue
      reachable.add(n.id)
      changed = true
      for (const r of n.refs.filter(live)) {
        for (const f of outcomeFlags(r.outcome)) available.add(f)
        if (r.outcome.complete !== null) done = true
      }
      if (n.variantEnds) done = true
    }
  }
  return { done, reachable }
}

// ---- 索引：全部的線與事件寫了、讀了什麼 ----

export interface QuestIndex {
  compiled: Map<string, CompiledQuest>
  /** 旗標名 → 寫它的線（線的 id）與事件（event/<id>）、名冊規則的信任旗標（roster_rule/<id>） */
  writers: Map<string, Set<string>>
  readers: Map<string, Set<string>>
  /** 計數器 id → 推它的線與事件、讀它的線與事件 */
  pushers: Map<string, Set<string>>
  counterReaders: Map<string, Set<string>>
}

const add = (m: Map<string, Set<string>>, key: string, who: string): void => {
  const s = m.get(key) ?? new Set<string>()
  s.add(who)
  m.set(key, s)
}

/**
 * 事件、委託、戰敗事件這類別種內容的資料裡寫了哪些 story: 旗標與計數器（讀與寫）。從資料裡找形狀，不認得那一種內容的格式；
 * 唯一認得格式的是名冊規則的 trust.flags（引擎照它寫旗標，資料裡沒有 flag 效果的形狀；0iq-B）。
 */
function scanOther(k: Kernel, idx: QuestIndex): void {
  const walk = (v: unknown, who: string): void => {
    if (Array.isArray(v)) {
      if (v[0] === 'flag' && typeof v[1] === 'string' && v[1].startsWith('story:') && v[2] !== false && v[2] !== null) add(idx.writers, v[1].slice(STORY_FLAG_PREFIX.length), who)
      if (v[0] === 'counters' && isRecord(v[1])) for (const id of Object.keys(v[1])) add(idx.pushers, id, who)
      for (const x of v) walk(x, who)
      return
    }
    if (!isRecord(v)) return
    if (v.kind === 'flag' && typeof v.key === 'string' && v.key.startsWith('story:')) {
      if (v.value !== undefined) { if (v.value !== false && v.value !== null) add(idx.writers, v.key.slice(STORY_FLAG_PREFIX.length), who) }
      else add(idx.readers, v.key.slice(STORY_FLAG_PREFIX.length), who)
    }
    if (v.kind === 'counters' && isRecord(v.values)) for (const id of Object.keys(v.values)) add(idx.pushers, id, who)
    if (v.kind === 'counter' && typeof v.key === 'string' && v.key.startsWith('story:')) add(idx.counterReaders, v.key.slice(STORY_FLAG_PREFIX.length), who)
    for (const x of Object.values(v)) walk(x, who)
  }
  for (const kind of k.content.kindIds()) {
    if (kind === 'quest' || kind === 'story_rule' || kind === 'counter') continue
    if (!['event', 'commission', 'defeat_event', 'work_event'].includes(kind)) continue
    for (const e of k.content.list(kind)) walk(e, `${kind}/${e.id}`)
  }
  // 名冊規則的夥伴信任旗標（roster_rule.trust.flags 的值，不帶 story:；dev/work/0iq-b.md 2.3）：委託做完時 roster 立 story:<旗標>，算寫入來源
  if (k.content.hasKind('roster_rule')) {
    for (const e of k.content.list<{ id: string; trust?: unknown }>('roster_rule')) {
      const flags = isRecord(e.trust) ? e.trust.flags : undefined
      if (!isRecord(flags)) continue
      for (const f of Object.values(flags)) if (isFlagName(f)) add(idx.writers, f, `roster_rule/${e.id}`)
    }
  }
}

/** 全部的線（含 extra 這一條，覆寫同 id 的）加上事件的讀寫索引。 */
export function buildIndex(k: Kernel, extra?: Raw): QuestIndex {
  const idx: QuestIndex = { compiled: new Map(), writers: new Map(), readers: new Map(), pushers: new Map(), counterReaders: new Map() }
  const all: Raw[] = questEntries(k).filter((e) => !(extra && e.id === extra.id)) as unknown as Raw[]
  if (extra) all.push(extra)
  for (const e of all) {
    if (typeof e.id !== 'string') continue
    const c = compileQuest(k, e, false)
    idx.compiled.set(e.id, c)
    for (const f of c.writes) add(idx.writers, f, e.id)
    for (const f of c.readFlags) add(idx.readers, f, e.id)
    for (const cid of c.pushes.keys()) add(idx.pushers, cid, e.id)
    for (const cid of c.readCounters) add(idx.counterReaders, cid, e.id)
  }
  scanOther(k, idx)
  return idx
}

// ---- 錯誤 ----

/**
 * 這一條線的錯誤（DATA 14.12 的錯誤那幾列）。訊息是欄位層級的（nodes[1].requires.counters.wall：…），呼叫的人加「quest/<id>：」。
 * phase 'load'：只查寫法；'ready'：連同引用別的內容的一起查（含 missable.closed_by 的旗標有沒有人寫）。idx 沒給就現建。
 */
export function questProblems(k: Kernel, entry: Raw, phase: Phase = 'ready', idx?: QuestIndex): string[] {
  const c = compileQuest(k, entry, phase === 'ready')
  const p = [...c.problems]
  if (phase === 'ready' && isRecord(entry) && Array.isArray(entry.missable)) {
    const index = idx ?? buildIndex(k, entry)
    entry.missable.forEach((m, i) => {
      if (!isRecord(m) || !Array.isArray(m.closed_by)) return
      for (const f of m.closed_by) if (isFlagName(f) && !index.writers.has(f)) p.push(`missable[${i}].closed_by：旗標 ${f} 沒有任何地方寫得出來`)
    })
  }
  // 可重複的事件（有 repeat_days）不能帶 counters（DATA 14.8）：只查事件內容裡寫了 counters 的
  if (phase === 'ready') p.push(...repeatEventProblems(k))
  return p
}

/** 可以重複的事件（有 repeat_days）不能帶 counters；director 沒裝（沒有 event 內容種類）時略過。回傳的訊息自己帶 event/<id>。 */
export function repeatEventProblems(k: Kernel): string[] {
  if (!k.content.hasKind('event')) return []
  const p: string[] = []
  const has = (v: unknown): boolean => {
    if (Array.isArray(v)) return (v[0] === 'counters') || v.some(has)
    if (!isRecord(v)) return false
    return v.kind === 'counters' || Object.values(v).some(has)
  }
  for (const e of k.content.list('event')) {
    if (isSafeInt(e.repeat_days) && (e.repeat_days as number) > 0 && has({ ...e, repeat_days: undefined })) p.push(`event/${e.id}：可以重複的事件（有 repeat_days）不能帶 counters（DATA 14.8；一件事件發生很多次，會把計數器推到邊界）`)
  }
  return p
}

/** ready：每一條線的錯誤加上事件的檢查，有就整批擋（ContentError 由 index.ts 丟）。 */
export function allQuestProblems(k: Kernel): string[] {
  const idx = buildIndex(k)
  const out: string[] = []
  for (const e of questEntries(k)) {
    const phase: Phase = 'ready'
    const compiled = compileQuest(k, e as unknown as Raw, true)
    const p = [...compiled.problems]
    if (Array.isArray(e.missable)) {
      e.missable.forEach((m, i) => {
        if (!isRecord(m) || !Array.isArray(m.closed_by)) return
        for (const f of m.closed_by) if (isFlagName(f) && !idx.writers.has(f)) p.push(`missable[${i}].closed_by：旗標 ${f} 沒有任何地方寫得出來`)
      })
    }
    void phase
    out.push(...p.map((m) => `quest/${e.id}：${m}`))
  }
  out.push(...repeatEventProblems(k))
  return out
}

// ---- 警告 ----

/** 一個旗標的前綴屬於哪一條線的前綴（不是任何登記的前綴的，例 wall_crossed，不算）。 */
function flagPrefix(rules: ReturnType<typeof questRules>, flag: string): string | undefined {
  return prefixOf(rules, flag)?.prefix
}

/** Feature.warnings：DATA 14.12 的警告那幾列。沒有任何任務線時是空的。 */
export function questWarnings(k: Kernel): string[] {
  const entries = questEntries(k)
  if (entries.length === 0) return []
  const rules = questRules(k)
  const idx = buildIndex(k)
  const out: string[] = []
  for (const e of entries) {
    const c = idx.compiled.get(e.id)
    if (!c) continue
    const at = `任務線 ${e.id}：`
    if (!isText(e.title)) out.push(`${at}title 是空的（日誌上沒有名字）。`)
    if (!isText(e.summary)) out.push(`${at}summary 是空的（牆報與日誌上沒有說明）。`)
    const own = c.prefix?.prefix
    // 寫了別條線的前綴的旗標（W86）
    for (const f of [...c.writes].sort()) {
      const fp = flagPrefix(rules, f)
      // 傳奇的世界旗標（end_、lg_）誰的結局都可以寫（DATA 14.7「世界旗標」）
      if (prefixOf(rules, f)?.line === 'legend') continue
      if (fp !== undefined && own !== undefined && fp !== own) out.push(`${at}寫了別條線前綴（${fp}）的旗標 ${f}（線的旗標應該用自己的前綴 ${own}；DATA 14.7）。`)
    }
    // 讀了沒有人寫的旗標
    for (const f of [...c.readFlags].sort()) if (!idx.writers.has(f)) out.push(`${at}讀了沒有任何地方寫得出來的旗標 ${f}（這個條件永遠不會成立，除非是引擎或世界包另外寫的世界旗標）。`)
    // 寫了沒有人讀的旗標（結局的世界旗標除外）
    for (const f of [...c.writes].sort()) {
      if (c.endingFlags.has(f) || f.startsWith('end_')) continue
      if (!idx.readers.has(f)) out.push(`${at}寫了旗標 ${f}，但沒有任何條件讀它（可以刪掉，或漏寫了讀它的條件）。`)
    }
    // 走法：任務點開不了、標籤關掉之後走不完
    const outside = new Set([...idx.writers.entries()].filter(([, who]) => [...who].some((w) => w !== e.id)).map(([f]) => f))
    const base = canComplete(c, new Set(), outside)
    for (const n of c.nodes) if (!base.reachable.has(n.id)) out.push(`${at}任務點 ${n.id} 永遠開不了（它的條件讀的旗標只有這條線的後面幾個任務點才寫得出來，互相等待、沒有入口）。`)
    if (base.done) {
      for (const t of [...c.tags].sort()) {
        if (!canComplete(c, new Set([t]), outside).done) out.push(`${at}把標籤 ${t} 全關掉之後，結局走不到（帶那個標籤的選項與 extra 拿掉之後沒有路走完；DATA 14.12）。`)
      }
    }
    // 期限綁了城市大事、但沒有大事的內容種類（W30）
    if (c.cityEventDeadline) out.push(`${at}有任務點的期限綁在城市的大事上，但沒有人定義城市大事（city_event），這個任務點不會開（W30）。`)
    // 同一個計數器被這條線推超過範圍的一半
    for (const [cid, v] of [...c.nodePush.entries()].sort(([a], [b]) => compareText(a, b))) {
      const def = counterDef(k, cid)
      if (!def) continue
      const half = (def.max - def.min) / 2
      if (v.up > half || -v.down > half) out.push(`${at}計數器 ${cid} 被這條線一路推下去合計 ${v.up > half ? `+${v.up}` : v.down}，超過範圍（${def.min}～${def.max}）的一半（${half}）；一條線不該一個人決定結局。`)
    }
  }
  // 計數器：宣告了卻沒有人推（傳奇讀的計數器沒有來源）；推了卻沒有人讀
  for (const def of counterDefs(k)) {
    if (!idx.pushers.has(def.id)) out.push(`計數器 ${def.id}（${def.name}）被宣告了，但沒有任何任務線或事件推它（傳奇讀它也不會有來源）。`)
    else if (!idx.counterReaders.has(def.id)) out.push(`計數器 ${def.id}（${def.name}）有人推它，但沒有任何條件讀它（推了也不會改變任何事）。`)
  }
  return out
}
