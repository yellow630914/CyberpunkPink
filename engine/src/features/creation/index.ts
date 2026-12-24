// L6 功能：建角。檢查建角草稿的每一步（基本資料、出身、屬性、基本功、特質，加上義體與裝備點數換成的錢），把合格的草稿變成放進主角的報告
// （CHARACTER 第 1、2、5.1、5.3、5.4、5.6 節；UI 第 14 節的年齡；DATA 第 1、8 節）。全部是純函式：不改傳進來的東西，也不自己提交。
// 第 6、8、9 步（橋與義體、技能、裝備）不 import 別的功能：經掛點 creation.step 問各功能（body.ts；M4-creation-body），這裡只管點數的上限與沒花完的換多少現金；
// 草稿沒給選的東西時，義體與裝備花了幾點由呼叫的人算好交進來（cyberSpent、gearSpent）。
// 第 5 步生命軌跡（lifepath.ts；M4-creation-lifepath）：內容種類 lifepath_entry，結果是效果清單、個人目標、性經歷記錄（creation 自己處理）與 NPC、傾向、橋參數（經掛點 creation.step 的 lifepath 交給 npcs、lewd）。
// 出身的記號（origin.ts；M7-small-15）：建角時 ext.origin 多記前公司 corp 與出身的中間人 fixer；條件 origin { id?, corp?, fixer? }、屬性代號 $pc.corp／$pc.fixer／$pc.fixer_npc 讀它。
// 檢查回傳 string | null：null 是沒問題，字串是擋住的原因（給玩家看的完整句子）。
// 開場白（0cw；dev/adr/0095）：掛點 narrate.opening 回出身的一句話與玩家寫的背景（creationOpening），進開場白的 <story>。

import type { Actor, AttrId, ClampNote, FactionEntry, Feature, GameState, Kernel, NpcEntry, OriginEntry, PerkEntry, Report, ReportDraft, SkillId, TimelineBeat } from '../../core'
import { ATTR_IDS, CONTENT_TAG_INTIMATE_BODY, ContentError, DEFAULT_ORGANS, GENDER_IDS, genderBodyProblem, isGender, MIN_AGE, SKILL_MAX, attrMod, clone, contentAllowed, contentTagName, endSentence, isRecord, joinSentences, perkGrantChanges, formatCtx } from '../../core'
import { abilitiesStepBlock, askStep, cyberStepBlock, dedupeExt, gearStepBlock, leftoverCash, pointsSpent } from './body'
import type { BodyStep, StartMoney } from './body'
import { CLUE_EFFECT, LIFEPATH_KIND, TENDENCY_TAG_KIND, askLifepath, entryProblems, lifepathBlock, lifepathEffects, lifepathRefs, lifepathSummary, originExtraProblems } from './lifepath'
import type { LifepathEntry, LifepathSummaryRow } from './lifepath'
import { bodyBlock, installBody, normalizeBody } from './lookBody'
import { PRIVATE_ACTION, normalizePrivate, privateBlock } from './lookPrivate'
import { creationLimits, rule } from './model'
import { installOrigin, originFixerProblems, originFixerWarnings, originMarks } from './origin'
import type { OriginWithFixer } from './origin'
import { SHEET_OWNER, creationPatch, creationSheet } from './sheet'
import { SUBJECT_FROM, answerSubject } from './subject'
export { SUBJECT_SEX, lookGenderOf } from './subject'
export type { LookGender } from './subject'
import type { CreationBlock, CreationDraft, CreationLook, CreationStep, LookBody } from './model'

export type { CreationBlock, CreationDraft, CreationLimits, CreationLook, CreationStep, LifepathTable, LookBody, LookBodyField, LookPrivate, LookPrivateGroup, LookPrivateLegacy } from './model'
export {
  BODY_FIELDS, BODY_FIELD_IDS, BODY_FIELD_LABELS, BODY_GRADED, BODY_PARTS, BODY_SHAPES, BODY_STEP_TEXT_MAX, BODY_TEXT_MAX,
  bodyBlock, bodyDefaults, bodyIndex, bodyOf, bodyOptions, bodyText, isBodyField, isGradedField, normalizeBody,
} from './lookBody'
export type { BodyField, BodyOption } from './lookBody'
export {
  PRIVATE_DETAILS, PRIVATE_GROUPS, PRIVATE_GROUP_KEYS, PRIVATE_TEXT_MAX,
  PRIVATE_ACTION, adultLookText, isLegacyPrivate, normalizePrivate, privateBlock, privateDraft, privateGroupsOf, privateOf, privateOptions, privateText, readPrivate,
} from './lookPrivate'
export type { PrivateGroupKey, PrivateGroupOption, PrivateGroupTable, PrivateOptions } from './lookPrivate'
export { DEFAULT_GEAR_KINDS, LIFEPATH_TABLES, creationLimits } from './model'
export { originMarks, pcOriginMarks } from './origin'
export type { OriginMarks, OriginWithFixer } from './origin'
export { BRIDGE_TWEAK_MAX, CLUE_EFFECT, CLUE_MAX, LIFEPATH_KIND, MAX_KINKS, NPC_ROLES, PARTNER_TABLES, ROLE_NAME, TABLE_NAME, clueText, kinkChoices, kinkRoll, lifepathBlock, lifepathPersonId, lifepathProblems, lifepathRoll, lifepathTables, partnerTimes, textOf } from './lifepath'
export type { LifepathClue, LifepathClueLine, LifepathEntry, LifepathNpc, LifepathOption, LifepathOutcome, LifepathResult, LifepathSummaryRow, LifepathTableView, LifepathTendency, NpcRole } from './lifepath'
export { DEFAULT_BEAST_LINE, DEFAULT_BEAST_LINES, DEFAULT_BRAND_LINES, GEAR_GROUPS, creationCatalog, creationLook, lookTexts, suggestedKit } from './catalog'
export type { CatalogAnswer, CatalogPayload, CatalogRow, CreationCatalog, DerivedLook, LookAnswer, LookPayload, LookTexts, SuggestedKit } from './catalog'
export { BODY_STEPS, abilitiesStepBlock, askStep, creationSummary, cyberStepBlock, gearStepBlock, leftoverCash, pointsOverBlock, pointsSpent } from './body'
export type { BodyStep, CapacitySplit, CreationSummary, OwnedItem, PointSummary, StartMoney, StepAnswer, StepPayload, StepResult } from './body'

type AttrMap = Partial<Record<AttrId, number>>

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const sum = (xs: number[]): number => xs.reduce((s, x) => s + x, 0)

// ---- 第 1 步：年齡 ----

/** 年齡是硬界線：只收整數，低於 18 擋下（UI 第 14 節）。 */
export function ageBlock(raw: string | number): string | null {
  const s = String(raw).trim()
  if (!/^\d+$/.test(s)) return '年齡要填整數。'
  if (Number(s) < MIN_AGE) return `所有角色都是成年人：年齡要 ${MIN_AGE} 以上。`
  if (Number(s) > 200) return '年齡填不到這麼大。'
  return null
}

// ---- 第 3 步：屬性 ----

export function attrTotals(pick: AttrMap, bonus: AttrMap): Record<AttrId, number> {
  return Object.fromEntries(ATTR_IDS.map((a) => [a, (pick[a] ?? 0) + (bonus[a] ?? 0)])) as Record<AttrId, number>
}

/** 自由點數：總共有幾點（基本的加上壓下去的）、花了幾點、剩幾點。 */
export function attrBudget(k: Kernel, bonus: AttrMap): { total: number; lowered: number; spent: number; left: number } {
  const lowered = sum(ATTR_IDS.map((a) => Math.max(0, -(bonus[a] ?? 0))))
  const spent = sum(ATTR_IDS.map((a) => Math.max(0, bonus[a] ?? 0)))
  const total = rule(k).attr_free + lowered
  return { total, lowered, spent, left: total - spent }
}

export function attrBlock(k: Kernel, pick: AttrMap, bonus: AttrMap): string | null {
  const r = rule(k)
  if (ATTR_IDS.some((a) => bonus[a] !== undefined && !isInt(bonus[a]))) return '屬性的增減要是整數。'
  const unset = ATTR_IDS.filter((a) => pick[a] === undefined)
  if (unset.length > 0) return `還有 ${unset.length} 項屬性沒有分配。`
  const pool = [...r.attr_array]
  for (const a of ATTR_IDS) {
    const i = pool.indexOf(pick[a]!)
    if (i < 0) return '每個數字只能用一次。'
    pool.splice(i, 1)
  }
  const b = attrBudget(k, bonus)
  if (b.spent > b.total) return `自由點數只有 ${b.total} 點。`
  if (b.left > 0) return `還有 ${b.left} 點自由點數沒有用。`
  const totals = attrTotals(pick, bonus)
  if (ATTR_IDS.some((a) => totals[a] > r.attr_max)) return `單項最高 ${r.attr_max}。`
  if (ATTR_IDS.some((a) => totals[a] < r.attr_min)) return `單項最低 ${r.attr_min}。`
  return null
}

/**
 * 按一下某一項屬性的 ＋ 或 − 會不會被擋：回傳擋住的原因，可以按就回傳 null。
 * 規則：先要分配數字；加了之後不能超過單項上限、減了之後不能低於單項下限；自由點數不夠時不能再加（把別的屬性往下壓可以換）。
 */
export function attrStepBlock(k: Kernel, pick: AttrMap, bonus: AttrMap, attr: AttrId, delta: 1 | -1): string | null {
  const r = rule(k)
  if (pick[attr] === undefined) return '先選這一項的數字。'
  const next: AttrMap = { ...bonus, [attr]: (bonus[attr] ?? 0) + delta }
  const total = attrTotals(pick, next)[attr]
  if (delta > 0 && total > r.attr_max) return `單項最高 ${r.attr_max}。`
  if (delta < 0 && total < r.attr_min) return `最低 ${r.attr_min}（調整值 ${attrMod(r.attr_min)}）。`
  if (attrBudget(k, next).left < 0) return '自由點數用完了：先把別的屬性往下壓，一點換一點。'
  return null
}

// ---- 第 4 步：基本功 ----

export function skillLeft(_k: Kernel, state: GameState, levels: Record<SkillId, number>): number {
  return state.rules.startSkillPoints - sum(Object.values(levels))
}

/** 第 4 步的「超出幾點」（M7-engine-followups-3 第 4 項；M7-plan EG）：給畫面的「超出 N」與 skillBlock 的句子用。 */
export interface SkillOverage {
  /** 分配了幾點、有幾點、剩幾點（超過是負的） */
  spent: number
  total: number
  left: number
  /** 點數超出幾點（沒超過是 0） */
  points: number
  /** 單項上限 */
  max: number
  /** 超過單項上限的每一項（照基本功的 id 排）：by 是超出幾級 */
  capped: Array<{ skill: SkillId; name: string; level: number; by: number }>
  /** 單項上限一共超出幾級（capped 的 by 加總；沒有是 0） */
  cappedBy: number
}

/** 第 4 步分配的點數超出多少、哪幾項超過單項上限、各超出幾級。等級不是整數的那一項不算（skillBlock 另外擋）。唯讀。 */
export function skillOverage(k: Kernel, state: GameState, levels: Record<SkillId, number>): SkillOverage {
  const total = state.rules.startSkillPoints
  const max = state.rules.startSkillMax
  const spent = sum(Object.values(levels).filter((v) => isInt(v) && v > 0))
  const capped = Object.entries(levels)
    .filter(([, v]) => isInt(v) && v > max)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([skill, level]) => ({ skill, name: (k.content.get<{ id: string; name?: string }>('skill', skill)?.name as string | undefined) ?? skill, level, by: level - max }))
  return { spent, total, left: total - spent, points: Math.max(0, spent - total), max, capped, cappedBy: sum(capped.map((c) => c.by)) }
}

export function skillBlock(k: Kernel, state: GameState, levels: Record<SkillId, number>): string | null {
  const entries = Object.entries(levels)
  if (entries.some(([, v]) => !isInt(v) || v < 0)) return '基本功的等級要是 0 以上的整數。'
  const unknown = entries.find(([id, v]) => v > 0 && !k.content.has('skill', id))
  if (unknown) return `沒有「${unknown[0]}」這項基本功。`
  const o = skillOverage(k, state, levels)
  // 超過多少照實說（M7-engine-followups-3 第 4 項）：單項上限調低之後，哪幾項、各超出幾級；點數調低之後，超出幾點
  if (o.capped.length > 0) return `建角時單項最高 ${o.max} 級：${o.capped.length} 項超過，共超出 ${o.cappedBy} 級（${o.capped.map((c) => `${c.name} ${c.level} 級，超出 ${c.by} 級`).join('；')}）。`
  if (o.points > 0) return `基本功的點數超過了 ${o.points} 點（分配了 ${o.spent} 點，只有 ${o.total} 點）。`
  return null
}

// ---- 第 7 步：特質與缺陷 ----

/** 特質點：left 是剩幾點（超過是負的），over 是超出幾點（沒超過是 0；畫面的「超出 N」；M7-engine-followups-4 第 5 項）。 */
export function perkSummary(k: Kernel, state: GameState, picked: string[]): { left: number; over: number; perks: number; flaws: number } {
  const found = picked.map((id) => k.content.get<PerkEntry>('perk', id)).filter((p): p is PerkEntry => p !== undefined)
  const perks = found.filter((p) => !p.flaw)
  const flaws = found.filter((p) => p.flaw)
  const left = state.rules.startPerkPoints + sum(flaws.map((p) => p.cost)) - sum(perks.map((p) => p.cost))
  return { left, over: Math.max(0, -left), perks: perks.length, flaws: flaws.length }
}

/**
 * 這個特質現在被內容篩選擋住的原因（一句）；沒擋是 null。特質的 tags 裡有哪個被玩家關掉就擋：照樣列在清單上，畫面灰掉並寫這句，選不了（使用者 2026-11-26：保留、disable）。
 * 查不到這個特質也是 null（那是別的原因）。
 */
export function perkFilterBlock(k: Kernel, state: GameState, id: string): string | null {
  const perk = k.content.get<PerkEntry>('perk', id)
  const off = (perk?.tags ?? []).filter((t) => !contentAllowed(state.rules, t))
  if (!perk || off.length === 0) return null
  const names = off.map((t) => contentTagName(t, k.content.get('tendency_tag', t)?.name as string | undefined)).map((n) => `「${n}」`).join('、')
  return `「${perk.name}」屬於${names}，被你的內容篩選關掉了，選不了。`
}

export function perkBlock(k: Kernel, state: GameState, picked: string[]): string | null {
  const r = rule(k)
  if (new Set(picked).size !== picked.length) return '同一個特質不能選兩次。'
  const missing = picked.find((id) => !k.content.has('perk', id))
  if (missing !== undefined) return `沒有「${missing}」這個特質。`
  if (picked.some((id) => k.content.get<PerkEntry>('perk', id)!.category === 'origin')) return '出身特質是出身送的，不能用點數買。'
  for (const id of picked) {
    const why = perkFilterBlock(k, state, id)
    if (why) return why
  }
  const s = perkSummary(k, state, picked)
  if (s.flaws > r.flaw_max) return `缺陷最多 ${r.flaw_max} 個。`
  if (s.perks > r.perk_max) return `特質最多 ${r.perk_max} 個。`
  if (s.left < 0) return `特質點超過了 ${-s.left} 點。`
  return null
}

// ---- 第 1 步：性別與外觀 ----

export function genderBlock(gender: string): string | null {
  if (gender === '') return '要選性別。'
  return (GENDER_IDS as readonly string[]).includes(gender) ? null : '沒有這個性別。'
}

/**
 * 外觀的格式：每個部位是一段字；private（私處）是 { vulva?, penis?, detail?, text? }（舊格式 { options, text } 也收；見 lookPrivate.ts），給了性別就連「這個性別有沒有那一組」一起查；
 * body（身體細節，M6-body）是十四個欄位與各自的補充（見 bodyBlock）。intimate 是 false（內容篩選關掉「身體的私密描寫」，私處整份不寫）時不查私處。
 */
export function lookBlock(look: CreationLook | undefined, gender?: string, intimate = true): string | null {
  if (look === undefined) return null
  if (!isRecord(look)) return '外觀的格式不對。'
  for (const [part, v] of Object.entries(look)) {
    if (part === 'private') {
      const why = intimate ? privateBlock(v, gender) : null
      if (why) return why
    } else if (part === 'body') {
      const why = bodyBlock(v)
      if (why) return why
    } else if (typeof v !== 'string') return '外觀的每一項都要是一段字。'
  }
  return null
}

/**
 * 性別與身體對不對得上（CHARACTER 1.3「建角的順序」；M7-ts-body）：胸、臉照「胸 × 性器官 × 臉」的表查，原因是核心的那一句。
 * 建角時玩家不能選器官（照性別），所以 organs 是這個性別的預設。外觀格式與性別已經過了才查；沒寫的胸與臉照性別的預設（一定對得上）。
 */
function bodyGenderBlock(draft: CreationDraft): string | null {
  if (!isGender(draft.gender)) return null
  const body = isRecord(draft.look) && isRecord(draft.look.body) ? draft.look.body : undefined
  return genderBodyProblem(draft.gender, body, DEFAULT_ORGANS[draft.gender])
}

// ---- 第 2 步：出身 ----

export interface NamedId { id: string; name: string }

/** 出身給畫面用的摘要：好感可以給哪幾個勢力（短名）、開場就在名冊上的人（名字）。沒有這個出身回傳 null。 */
export function originView(k: Kernel, originId: string): { favor: NamedId[]; favorValue: number; roster: NamedId[] } | null {
  const o = k.content.get<OriginEntry>('origin', originId)
  if (!o) return null
  return {
    favor: o.favor.choose_one.map((id) => ({ id, name: k.content.get<FactionEntry>('faction', id)?.short ?? id })),
    favorValue: o.favor.value,
    roster: o.roster.map((id) => ({ id, name: k.content.get<NpcEntry>('npc', id)?.name ?? id })),
  }
}

/** 出身要不要選勢力：回傳選定的勢力（id），或擋住的原因。只有一個可以選的自動用那一個。 */
function favorOf(k: Kernel, origin: OriginEntry, draft: CreationDraft): { favor: string } | { block: string } {
  const list = origin.favor.choose_one
  if (list.length === 1) return { favor: list[0]! }
  const chosen = draft.originChoice?.favor
  if (chosen === undefined || !list.includes(chosen)) return { block: `要選一個勢力：${list.map((id) => k.content.get<FactionEntry>('faction', id)?.short ?? id).join('、')}。` }
  return { favor: chosen }
}

// ---- 第 6、9 步：義體與裝備的點數，沒花完的換成現金 ----

/**
 * 起始的錢（CHARACTER 5.4 節）：每個出身一樣、不加減；一半放現金晶片、一半放帳戶（比例 creation_rule 的 start_cash_share，使用者 2026-12-11）。
 * 組成：存檔規則的起始的錢，加上沒花完的義體點數（每點 C$500）與裝備點數（每點 C$250）換的。花了幾點：草稿選的東西算出來的優先
 * （各功能經 creation.step 回答），沒有的話看草稿寫的 cyberSpent、gearSpent；兩邊都沒有的那一項不換。
 */
export function startMoney(k: Kernel, state: GameState, draft: Pick<CreationDraft, 'cyberSpent' | 'gearSpent'> & Partial<CreationDraft>): StartMoney {
  return leftoverCash(creationLimits(k, state), state, pointsSpent(k, state, draft as CreationDraft))
}

// ---- 整份 ----

/** 每一步最多回報一筆（那一步第一個碰到的問題）；沒有問題的步驟不出現。 */
export function creationBlocks(k: Kernel, state: GameState, draft: CreationDraft): CreationBlock[] {
  const out: CreationBlock[] = []
  const add = (step: CreationStep, reason: string | null | undefined): void => {
    if (reason) out.push({ step, reason })
  }
  add('basics',
    state.pc !== null ? '已經有主角了。'
      : draft.name.trim() === '' ? '要有名字。'
        : genderBlock(draft.gender) ?? ageBlock(draft.age) ?? lookBlock(draft.look, draft.gender, contentAllowed(state.rules, CONTENT_TAG_INTIMATE_BODY)) ?? bodyGenderBlock(draft))
  const origin = k.content.get<OriginEntry>('origin', draft.origin)
  add('origin', origin === undefined ? '沒有這個出身。' : (favorOf(k, origin, draft) as { block?: string }).block)
  add('attrs', attrBlock(k, draft.attrPick, draft.attrBonus))
  const skills = skillBlock(k, state, draft.skills)
  if (skills) {
    const o = skillOverage(k, state, draft.skills)
    const over = o.capped.length > 0 ? o.cappedBy : o.points
    out.push({ step: 'skills', reason: skills, ...(over > 0 ? { over } : {}) })
  }
  add('lifepath', lifepathBlock(k, state, draft)?.reason)
  const addBlock = (b: CreationBlock | null): void => {
    if (b) out.push(b)
  }
  addBlock(cyberStepBlock(k, state, draft))
  const perks = perkBlock(k, state, draft.perks)
  if (perks) {
    const over = perkSummary(k, state, draft.perks).over
    out.push({ step: 'perks', reason: perks, ...(over > 0 ? { over } : {}) })
  }
  addBlock(abilitiesStepBlock(k, state, draft))
  addBlock(gearStepBlock(k, state, draft))
  return out
}

/** 合格的草稿變成一份報告草稿；不合格就丟錯，訊息是第一個問題的原因。提交由呼叫的人做。 */
export function buildCreationReport(k: Kernel, state: GameState, draft: CreationDraft): ReportDraft {
  const blocks = creationBlocks(k, state, draft)
  if (blocks.length > 0) throw new Error(blocks[0]!.reason)
  const origin = k.content.get<OriginEntry>('origin', draft.origin)!
  const favor = (favorOf(k, origin, draft) as { favor: string }).favor

  const skills: Record<SkillId, number> = {}
  for (const [id, v] of Object.entries(draft.skills)) if (v > 0) skills[id] = v
  // 出身的 +1 可以超過建角的單項上限，但還是不能超過基本功本身的上限
  for (const [id, v] of Object.entries(origin.skill_bonus)) skills[id] = Math.min(SKILL_MAX, (skills[id] ?? 0) + v)

  const profile: Record<string, unknown> = {}
  if (draft.pronoun !== undefined) profile.pronoun = draft.pronoun
  const notes0: ClampNote[] = []
  // 身體細節 look.body（M6-body）：原樣收，補自由輸入的字數上限與男性胸的預設；不是私處，不受「身體的私密描寫」的篩選
  const bodyIn = normalizeBody(draft.look?.body as LookBody | undefined, draft.gender)
  notes0.push(...bodyIn.notes)
  if (draft.look !== undefined || bodyIn.body !== undefined) {
    // 私處 look.private（M6-private-fields）：舊格式讀成 { detail, text }；內容篩選關掉「身體的私密描寫」時不寫（DATA 第 8 節：不問、不寫），也不提醒
    const { private: intimate, body: _body, ...parts } = clone(draft.look ?? {})
    const privIn = contentAllowed(state.rules, CONTENT_TAG_INTIMATE_BODY) ? normalizePrivate(intimate) : { value: undefined, notes: [] }
    notes0.push(...privIn.notes)
    profile.look = { ...parts, ...(bodyIn.body !== undefined ? { body: bodyIn.body } : {}), ...(privIn.value !== undefined ? { private: privIn.value } : {}) } as CreationLook
  }
  if (draft.lookNote !== undefined) profile.lookNote = draft.lookNote
  if (draft.background !== undefined) profile.background = draft.background

  const actor: Actor = {
    id: 'pc', role: 'pc', name: draft.name.trim(), age: Number(String(draft.age).trim()), gender: draft.gender,
    attrs: attrTotals(draft.attrPick, draft.attrBonus),
    skills,
    perks: [origin.perk, ...draft.perks],
    hp: 1, load: 0, afterglow: 0, sink: 0, conditions: [],
    ext: {
      // corp（前公司）與 fixer（出身的中間人）是選填的記號：條件 origin 與屬性代號 $pc.corp、$pc.fixer 讀它們（origin.ts；dev/adr/0070）
      origin: { id: origin.id, favor, favorValue: origin.favor.value, status: origin.status, home: origin.home, roster: clone(origin.roster), ...originMarks(k, origin as OriginWithFixer, favor) },
      profile,
    },
  }
  // 第 6、8、9 步：各功能經 creation.step 回答（橋與義體、技能、裝備）。放進主角時就寫的 ext（沒有橋是 bridge: null）併進角色，
  // 其餘的變更接在放進主角的那一筆後面；沒有人回答（草稿沒給選的東西）時什麼都沒有
  const steps = (['cyber', 'abilities', 'gear'] as const).map((step: BodyStep) => askStep(k, state, draft, step))
  for (const r of steps) Object.assign(actor.ext, clone(r.ext))
  const stepChanges = dedupeExt(steps.flatMap((r) => clone(r.changes)))

  // 第 5 步：生命軌跡。問掛點的結果（傾向、橋參數、性經歷記錄、出身名冊）併進角色，NPC、關係、豔名與旗標接在後面
  const lp = askLifepath(k, state, draft, actor.ext, favor)
  Object.assign(actor.ext, lp.ext)
  if (lp.roster.length > 0) {
    const o = actor.ext.origin as { roster: string[] }
    for (const id of lp.roster) if (!o.roster.includes(id)) o.roster.push(id)
  }

  // 生命值從上限開始（有功能註冊了 max_hp 的話）：把角色放進一份複製的狀態算（選的義體也算進去）
  if (k.stats.hasStat('max_hp')) {
    const trial = clone(state)
    trial.actors.pc = clone(actor)
    for (const c of stepChanges) {
      const t = c as { op: string; id?: unknown; key?: unknown; value?: unknown }
      if (t.op === 'actor.ext' && t.id === 'pc' && typeof t.key === 'string') trial.actors.pc!.ext[t.key] = clone(t.value)
    }
    actor.hp = k.stats.stat(trial, 'pc', 'max_hp')
  }

  const changes: ReportDraft['changes'] = [{ op: 'actor.add', actor }, { op: 'pc', id: 'pc' }, ...stepChanges]
  // 起始的錢照比例分放現金晶片與帳戶；沒花完的義體與裝備點數換的算在裡面（CHARACTER 5.4 節）
  const money = startMoney(k, state, draft)
  if (money.cash > 0) changes.push({ op: 'cash', delta: money.cash })
  if (money.cred > 0) changes.push({ op: 'cred', delta: money.cred })
  // 出身的好感（origin.favor.value，出身頁「好感 25 的勢力」）：把選定的勢力的好感設成這個數（0ll-B-2；以前只記在 ext.origin，沒有寫進量表，開局全部勢力都是 10）
  if (k.meters.has('favor') && k.content.has('faction', favor)) changes.push({ op: 'meter', kind: 'favor', key: favor, set: origin.favor.value })
  changes.push(...lp.changes)
  // 生命軌跡的效果清單：用內建的來源落在主角身上，沒有功能認得的一筆整筆拿掉、寫進提醒
  const fx = lifepathEffects(k, state, draft, changes)
  changes.push(...fx.changes)
  // 特質取得時結算一次的效果（perk.grant；欠著人情；M7-perk-stats，dev/adr/0041 第六節）：出身特質與買的特質，照順序，在生命軌跡之後。
  // 用一份套好到目前為止所有變更的狀態算；沒有功能接得住、套不上去的寫進提醒
  const grantWork = clone(state)
  k.changes.applyAll(grantWork, changes)
  const gr = perkGrantChanges(k, grantWork, 'pc', actor.perks)
  changes.push(...gr.changes)
  const notes = [...notes0, ...lp.notes, ...fx.notes, ...gr.notes]
  // 生命軌跡的線索（0ad；dev/adr/0085）：效果的說明句接在摘要後面（日誌看得到，和事件的寫法一樣），也各寫一拍
  const timeline: TimelineBeat[] = fx.clues.map((c) => ({ layer: 'meat', actor: 'pc', text: c.text, tag: 'lifepath.clue', data: { table: c.table, entry: c.entry } }))
  return {
    kind: 'system', action: CREATION_ACTION, location: clone(state.location), actor: 'pc',
    party: [], timeline,
    changes,
    ...(notes.length > 0 ? { clamps: notes } : {}),
    outcome: { result: 'created', summary: joinSentences([`${actor.name}的故事從${origin.name}開始。`, ...fx.clues.map((c) => c.text)]) },
  }
}

/**
 * 第 5 步每一條選的條目提交時會變成什麼（總覽頁用）：條目的文字（照出身換好）與每一種結果的一句話。
 * 效果用一份放了主角的狀態算白話的一行；沒有功能接得住的結果寫明這一局不會生效。
 */
export function lifepathResults(k: Kernel, state: GameState, draft: CreationDraft): LifepathSummaryRow[] {
  const preview = clone(state)
  preview.actors.pc = {
    id: 'pc', role: 'pc', name: draft.name.trim() || '主角', age: 18, gender: draft.gender, attrs: attrTotals(draft.attrPick, draft.attrBonus), skills: {}, perks: [],
    hp: 1, load: 0, afterglow: 0, sink: 0, conditions: [], ext: {},
  }
  preview.pc = 'pc'
  return lifepathSummary(k, draft, preview)
}

/** 建角那一份報告的 action（buildCreationReport）。 */
export const CREATION_ACTION = 'creation.commit'

/**
 * 掛點 narrate.opening 的回答（開場白；0cw，dev/adr/0095）：開局合成的報告裡有建角那一份時，玩家在建角畫面讀過、寫過的字進 <story>——
 * 出身的一句話（「出身「名字」：line」）與玩家自己寫的背景（「你的背景：」接玩家的字，原樣，不篩選、不改寫、不補句號；最高準則）。
 * 看主角身上記的出身（ext.origin.id）與 ext.profile.background；沒有的那一行不給，兩行都沒有不回答。只讀。
 */
export function creationOpening(k: Pick<Kernel, 'content'>, state: GameState, reports: readonly Pick<Report, 'action'>[]): { story: string[] } | undefined {
  if (!reports.some((r) => r.action === CREATION_ACTION)) return undefined
  const pc = state.pc && Object.hasOwn(state.actors, state.pc) ? state.actors[state.pc] : undefined
  if (!pc) return undefined
  const story: string[] = []
  const id = isRecord(pc.ext.origin) ? pc.ext.origin.id : undefined
  const origin = typeof id === 'string' && k.content.hasKind('origin') ? k.content.get<OriginEntry>('origin', id) : undefined
  if (origin && typeof origin.line === 'string' && origin.line.trim() !== '') story.push(`出身「${origin.name}」：${endSentence(origin.line)}`)
  const background = isRecord(pc.ext.profile) ? pc.ext.profile.background : undefined
  if (typeof background === 'string' && background.trim() !== '') story.push(`你的背景：${background}`)
  return story.length > 0 ? { story } : undefined
}

export const creationFeature: Feature = {
  id: 'creation',
  install(k) {
    // 建角之後改私處：設定頁的編輯，不寫正文、不算一樓（M7-quiet-moves）
    k.chainRoutes.route({ action: PRIVATE_ACTION, chain: 'daily', owner: 'creation' })
    k.content.defineKind<LifepathEntry>({ kind: LIFEPATH_KIND, owner: 'creation', validate: entryProblems, refs: lifepathRefs })
    // 身體細節的條件 look_body 與效果 body_step（M6-body；creation 是 actor.ext.profile 的主人）
    installBody(k)
    // 出身記下的前公司與中間人：條件 origin、屬性代號 $pc.corp／$pc.fixer／$pc.fixer_npc（M7-small-15；origin.ts）
    installOrigin(k)
    // 主角的身體（M7-ts-body；核心掛點 body.of、body.patch）：只替主角回答，NPC 的不歸 creation；性別照表換由核心接 actor.gender
    k.hooks.on('body.of', SHEET_OWNER, ({ state, who }) => creationSheet(state, who))
    k.hooks.on('body.patch', SHEET_OWNER, (q) => creationPatch(q))
    // 生圖的人物資料（M7-image-subjects）：主角的名字、性別、年齡、look.body 與私處
    k.hooks.on('image.subject', SUBJECT_FROM, ({ state, subject }) => answerSubject(state, subject))
    // 開場白（0cw；核心掛點 narrate.opening）：建角畫面上的出身一句話與玩家寫的背景進 <story>
    k.hooks.on('narrate.opening', 'creation', ({ state, reports }) => creationOpening(k, state, reports))
  },
  // 資料檢查的警告：出身的 fixer 查不到那位中間人（不擋載入；origin.ts）
  warnings(k) {
    return originFixerWarnings(k)
  },
  ready(k) {
    // creation_rule 的 cyber_point_price、cyber_install_mult、gear_point_price、gear_grade_max、gear_kinds 的格式在核心的內容檢查（M4-core-gaps 第 9 項）
    const problems: string[] = [...originFixerProblems(k), ...originExtraProblems(k)]
    // 生命軌跡：結果引用的傾向標籤、勢力要查得到；已經有功能註冊的效果種類，格式要對（沒註冊的留到提交時寫進提醒）
    const fxCtx = formatCtx(k)
    for (const e of k.content.list<LifepathEntry>(LIFEPATH_KIND)) {
      const at = `${LIFEPATH_KIND}/${e.id}`
      const r = e.result
      if (k.content.hasKind(TENDENCY_TAG_KIND)) {
        for (const t of r.tendency ?? []) if (!k.content.has(TENDENCY_TAG_KIND, t.tag)) problems.push(`${at}：result.tendency 引用了不存在的傾向標籤 ${t.tag}`)
      }
      const f = r.npc?.faction_from
      if (f !== undefined && f !== 'origin' && !k.content.has('faction', f)) problems.push(`${at}：result.npc.faction_from 引用了不存在的勢力 ${f}`)
      for (const [i, fx] of (r.effects ?? []).entries()) {
        if (k.effects.has(fx.kind as string)) problems.push(...k.effects.validate([fx], fxCtx, `result.effects[${i}]`).map((m) => `${at}：${m}`))
      }
      // 線索（0ad）：變成的那一筆效果有人註冊時，每一句照它的格式驗（沒註冊的留到提交時寫進提醒）
      if (r.clue && k.effects.has(CLUE_EFFECT)) {
        const lines: Array<[string, string]> = [['result.clue.text', r.clue.text], ...Object.entries(r.clue.texts ?? {}).map(([o, t]): [string, string] => [`result.clue.texts.${o}`, t])]
        for (const [path, text] of lines) problems.push(...k.effects.validate([{ kind: CLUE_EFFECT, text }], fxCtx, path).map((m) => `${at}：${m}`))
      }
    }
    if (problems.length) throw new ContentError(problems)
  },
}
