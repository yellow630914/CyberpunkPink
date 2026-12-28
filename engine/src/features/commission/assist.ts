// L6 功能 commission 的輔助面結算（COMMISSIONS 2.3 節的表、6.2～6.4 節；UI 7.4 節「輔助結算」；dev/work/M2-commission-aux.md）。
//
// 每個階段選好面的那一刻（commission.face 那一份報告），這個階段可選、玩家沒選、有人派去而且沒在休息的面各擲一次：
//   1d20 ＋ 那一面在場的人裡最高的相關基本功 ＋ 分量修正 ＋（人數 − 1）　對　10 ＋ 副本的等級 × 2
//   超過 5 以上（或自然 20）：拿到連動、壓力不漲；成功：拿到連動；失敗：壓力 +10（輿論面沒有壓力條，不加）；自然 1：出事（照失敗算，另外那個人受傷、那一面撤一個階段）。
// 派去的人來自 setup.aux（怎麼請到人是 fixer 的事）；分量修正讀角色的 ext.paths（DATA 第 8 節）與內容 path 的 domains；借來的人（setup.aux.borrowed）沒有分量修正。
// 純函式：回傳要併進選面那份報告的變更、時間軸的一拍與新的 Run；不碰登錄表、不 import 別的功能。

import type { Change, CheckRoll, ContentEntry, GameState, Kernel, TimelineBeat } from '../../core'
import { MINUTES_PER_DAY, clone, deriveRng, isRecord, makeCheck, toMinutes } from '../../core'
import type { AuxOutcome, AuxResult, AuxState, CommissionEntry, CommissionRules, Face, Run } from './model'
import { FACES, FACE_NAME, TRACE_MIN, clamp, commissionRules, dcBaseOf, gradeOf } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** setup.aux 讀出來的樣子（壞掉的欄位當沒有；人數上限與重複在進副本時就擋了，這裡不再查）。 */
export interface AuxPeople {
  meat: string[]
  net: string[]
  opinion: string[]
  borrowed: string[]
}

export function auxPeople(raw: unknown): AuxPeople {
  const list = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter(isText))] : [])
  const r = isRecord(raw) ? raw : {}
  return { meat: list(r.meat), net: list(r.net), opinion: list(r.opinion), borrowed: list(r.borrowed) }
}

/**
 * 進得了內海的人（M3 審查應修 5；使用者 2026-11-24）：隊上有橋、有甲板的人。沒有橋或沒有甲板的人自動留在現實當輔助（settleAux 把他們算進現實面），不拉進網內。
 * 橋：共用的資料慣例 actor.ext.bridge（物件）。甲板：衍生數值 deck_grade 大於 0；沒有人定義它（甲板的功能沒裝）就不看甲板、也不看橋（這個世界沒有內海的玩法，沿用 M2 的整隊）。
 */
export function netTeam(k: Kernel, state: GameState): string[] {
  const party = state.party.filter((id) => !!state.actors[id])
  if (!k.stats.hasStat('deck_grade')) return party
  return party.filter((id) => hasBridgeOf(state, id) && k.stats.stat(state, id, 'deck_grade') > 0)
}

/**
 * 有沒有橋：和義體功能的 hasBridge 同一個讀法（不 import；只認格式）——ext.bridge 明寫 null、而且 ext.cyber.pieces 裡沒有橋那一件才是沒有橋，
 * 沒寫（undefined）當有。
 */
export function hasBridgeOf(state: Pick<GameState, 'actors'>, id: string): boolean {
  const a = state.actors[id]
  if (!a) return false
  if (a.ext.bridge !== null) return true
  const cyber = a.ext.cyber
  return isRecord(cyber) && Array.isArray(cyber.pieces) && cyber.pieces.some((p) => isRecord(p) && p.slot === 'bridge')
}

/** 進不了內海的原因（一個人）：bridge 沒有橋、recovering 甲板還在休養（left 是還要幾分鐘）、timed 腦裡的甲板被有期限的鎖鎖住（臨檢掃到違禁、合約逾期；left 是還要幾分鐘）、wound／lock／broken 腦裡的甲板失效、bag 只有背包裡的甲板、rental 租的被收回了、none 沒有甲板。 */
export interface NetWhy {
  kind: 'bridge' | 'recovering' | 'wound' | 'lock' | 'timed' | 'broken' | 'off' | 'bag' | 'rental' | 'none'
  left?: number
}

/**
 * 這個人為什麼進不了內海（進得了是 null）。照 deck.source 的算法倒著問（只認格式，不 import deck 與 cyberware）：
 * 腦部（slot brain）的甲板那一件——被鎖、壞了、重創讓它失效、還在休養（ready_at）；沒有這一件才看租的被收回與背包裡的那一副。
 */
export function netWhy(k: Kernel, state: GameState, id: string): NetWhy | null {
  const a = state.actors[id]
  if (!a) return null
  if (!hasBridgeOf(state, id)) return { kind: 'bridge' }
  if (k.stats.hasStat('deck_grade') && k.stats.stat(state, id, 'deck_grade') > 0) return null
  const now = toMinutes(state.time)
  const cyber = a.ext.cyber
  const pieces = (isRecord(cyber) && Array.isArray(cyber.pieces) ? cyber.pieces : []).filter(isRecord)
  const isDeck = (p: Record<string, unknown>): boolean => p.slot === 'brain' && (p.kind_of === 'deck' || (typeof p.bp === 'string' && isRecord(k.content.get<ContentEntry & { deck?: unknown }>('blueprint', p.bp)?.deck)))
  const decks = pieces.filter(isDeck)
  const hurtHead = a.conditions.some((c) => c.id === 'wound_head' && (c.until === undefined || c.until > now))
  // 重的頭部重創讓第一件眼或腦的義體失效：有眼睛的先算眼睛，沒有才是腦
  const headHit = hurtHead && !pieces.some((p) => p.slot === 'eye')
  for (const p of decks) {
    const off = isRecord(p.off) ? p.off : undefined
    const live = off && (typeof off.until !== 'number' || off.until > now)
    // 有期限的鎖（臨檢掃到違禁的義體、合約逾期）不是授權鎖：授權鎖沒有期限，要解鎖才開（0kx-B）
    if (live && off.why === 'lock' && typeof off.until === 'number') return { kind: 'timed', left: off.until - now }
    if (live) return { kind: off.why === 'lock' ? 'lock' : off.why === 'broken' ? 'broken' : 'off' }
    if (headHit) return { kind: 'wound' }
    if (typeof p.ready_at === 'number' && p.ready_at > now) return { kind: 'recovering', left: p.ready_at - now }
  }
  // 只有「剛裝上」的記號（角色身上的 recovering）、沒有逐件的時間：照那個
  const until = a.conditions.find((c) => c.id === 'recovering')?.until
  if (typeof until === 'number' && until > now) return { kind: 'recovering', left: until - now }
  if (decks.length > 0) return { kind: 'off' }
  const deck = isRecord(a.ext.deck) ? a.ext.deck : {}
  if (isRecord(deck.rental) && typeof deck.rental.deck === 'string' && !k.content.has('deck', deck.rental.deck)) return { kind: 'rental' }
  if (typeof deck.uid === 'string' && state.inventory.some((s) => s.data?.uid === deck.uid && k.content.has('deck', s.id))) return { kind: 'bag' }
  return { kind: 'none' }
}

/** 選內海面時留在現實的人（隊上、不在 netTeam 裡的）。 */
export const stayBehind = (k: Kernel, state: GameState): string[] => {
  const team = new Set(netTeam(k, state))
  return state.party.filter((id) => !!state.actors[id] && !team.has(id))
}

// ---- 一個面的算式 ----

type Level = keyof CommissionRules['aux_bonus']

const LEVEL_OF: Record<string, Level> = { strong: 'strong', strong_support: 'strong', mid: 'mid', weak: 'weak', none: 'none' }

/** 這個人最強的一條路數在這個戰場的分量修正（沒有路數、路數查不到、格式不對都是 0）。 */
export function pathBonus(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors'>, id: string, face: Face, rules: Pick<CommissionRules, 'aux_bonus'>): number {
  const raw = Object.hasOwn(state.actors, id) ? state.actors[id]!.ext.paths : undefined
  if (!Array.isArray(raw)) return 0
  let best = 0
  for (const row of raw) {
    if (!isRecord(row) || !isText(row.path)) continue
    const domains = k.content.get<ContentEntry & { domains?: unknown }>('path', row.path)?.domains
    const level = isRecord(domains) && typeof domains[face] === 'string' ? LEVEL_OF[domains[face] as string] : undefined
    if (level !== undefined) best = Math.max(best, rules.aux_bonus[level])
  }
  return best
}

interface Candidate {
  id: string
  skill: string
  level: number
  path: number
}

/** 這個人在這一面最高的相關基本功（同分取先列的）。 */
function bestSkill(state: Pick<GameState, 'actors'>, id: string, skills: string[]): { skill: string; level: number } {
  const a = state.actors[id]!
  let best = { skill: skills[0] ?? '', level: 0 }
  for (const s of skills) {
    const level = a.skills[s] ?? 0
    if (level > best.level) best = { skill: s, level }
  }
  return best
}

export interface AuxSum {
  face: Face
  /** 在場的人（state.actors 裡真的有的，照派的順序） */
  people: string[]
  roller: string
  skill: string
  /** pc：隊上最高的衍生數值 aux_roll（人面的 +1、掮客共鳴 5 的 +2；M7-skill-keys K5），是 0 時不寫 */
  bonus: { skill: number; path: number; crowd: number; pc?: number; total: number }
  dc: number
}

/** 輔助面擲骰的加值（隊上的人的衍生數值，commission 定義、基礎 0；技能、共鳴與裝備加 provider）。 */
export const AUX_ROLL = 'aux_roll'

/** 隊上（主角與現在隊伍裡的人）最高的 aux_roll，不加總（使用者 2026-12-28；G13）；數值沒定義或沒有人是 0。派去輔助面的人不在隊伍裡，不算。 */
function crewAuxBonus(k: Pick<Kernel, 'stats'>, state: GameState): number {
  if (!k.stats.hasStat(AUX_ROLL)) return 0
  const crew = new Set([...(state.pc ? [state.pc] : []), ...state.party])
  return [...crew].reduce((best, id) => (Object.hasOwn(state.actors, id) ? Math.max(best, k.stats.stat(state, id, AUX_ROLL)) : best), 0)
}

/**
 * 一個面的算式：在場的人裡最高的相關基本功（同級取分量修正高的、再取先列的）就是擲骰的人，分量修正也看他；借來的人沒有分量修正；人數 − 1 加進去。
 * 沒有人在場（沒派、或派的人不在 state.actors）回傳 null。
 */
export function auxSum(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, def: CommissionEntry, face: Face, ids: string[], borrowed: string[] = [], rules?: CommissionRules): AuxSum | null {
  const r = rules ?? commissionRules(k)
  const people = [...new Set(ids)].filter((id) => Object.hasOwn(state.actors, id))
  if (people.length === 0) return null
  const skills = r.aux_skills[face]
  let best: Candidate | undefined
  for (const id of people) {
    const { skill, level } = bestSkill(state, id, skills)
    const path = borrowed.includes(id) ? 0 : pathBonus(k, state, id, face, r)
    if (!best || level > best.level || (level === best.level && path > best.path)) best = { id, skill, level, path }
  }
  const crowd = people.length - 1
  const pc = crewAuxBonus(k, state)
  return {
    face, people, roller: best!.id, skill: best!.skill,
    bonus: { skill: best!.level, path: best!.path, crowd, ...(pc ? { pc } : {}), total: best!.level + best!.path + crowd + pc },
    dc: dcBaseOf(r, gradeOf(def.grade) ?? 1),
  }
}

/** 一顆骰面的結果：自然 1 出事（照失敗算）；大成功（超過 5 以上，或自然 20）與成功拿到連動；其餘失敗。 */
export function classify(roll: Pick<CheckRoll, 'natural' | 'degree'>): AuxOutcome {
  if (roll.natural === 1) return 'mishap'
  if (roll.degree === 'critical') return 'great'
  return roll.degree === 'success' ? 'success' : 'fail'
}

function checkOf(k: Pick<Kernel, 'stats'>, sum: AuxSum, natural: number): CheckRoll {
  return makeCheck({
    natural, dc: sum.dc, skill: sum.skill,
    parts: [
      { label: k.stats.skillName(sum.skill), value: sum.bonus.skill, source: 'skill' },
      { label: '路數', value: sum.bonus.path, source: 'path' },
      { label: '人手', value: sum.bonus.crowd, source: 'situation' },
      ...(sum.bonus.pc ? [{ label: '調度', value: sum.bonus.pc, source: 'perk' }] : []),
    ],
  })
}

// ---- 成功率（召集的畫面先算） ----

export interface AuxChance extends AuxSum {
  /** 二十個骰面各落在哪一種（加起來是 20） */
  faces: Record<AuxOutcome, number>
  /** 拿到連動的機率（百分比，大成功加成功） */
  chance: number
  /** 出事的機率（自然 1，百分比） */
  mishap: number
}

/**
 * 派這些人去這一面，擲一次拿到連動的機會有多大。還沒進副本也能問（召集的畫面）：def 只用到等級，actors 是要派的人，borrowed 是其中向中間人借的。
 * 沒有人在場回傳 null。
 */
export function auxChance(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, def: CommissionEntry, face: Face, actors: string[], borrowed: string[] = []): AuxChance | null {
  const sum = auxSum(k, state, def, face, actors, borrowed)
  if (!sum) return null
  const faces: Record<AuxOutcome, number> = { great: 0, success: 0, fail: 0, mishap: 0 }
  for (let natural = 1; natural <= 20; natural++) faces[classify(checkOf(k, sum, natural))]++
  return { ...sum, faces, chance: (faces.great + faces.success) * 5, mishap: faces.mishap * 5 }
}

// ---- 這個階段的狀況 ----

/** 這一面這個階段在休息嗎（出事之後撤的階段）。 */
export const resting = (run: Pick<Run, 'aux'>, face: Face, stage: number): boolean => stage <= (run.aux?.rest[face] ?? 0)

/** 這個階段可選的面（照現實、內海、輿論的順序）。 */
export const openFaces = (run: Pick<Run, 'def'>, stage: number): Face[] => FACES.filter((f) => !!run.def.stages[stage - 1]?.faces[f])

/** 這個階段、這一面現在在場的人（派了、而且是真的角色）。 */
export const peopleAt = (state: Pick<GameState, 'actors'>, run: Pick<Run, 'setup'>, face: Face): string[] => auxPeople(run.setup.aux)[face].filter((id) => Object.hasOwn(state.actors, id))

// ---- 結算 ----

export interface AuxSettlement {
  /** 套上結算之後的 Run（連動、警戒、壓力、休息、紀錄） */
  run: Run
  /** 要接在 stage 快照後面、runChange 前面的變更：亂數往前、出事的人受傷 */
  changes: Change[]
  /** 每一個擲了的面一拍（標籤 aux，帶擲骰的明細） */
  timeline: TimelineBeat[]
  /** 給玩家看的句子（擲了的、還在休息的各一句） */
  lines: string[]
  results: AuxResult[]
}

const nameOf = (state: Pick<GameState, 'actors'>, id: string): string => state.actors[id]?.name ?? id

/** 受傷到什麼時候：已經有更久的（或沒有期限的）就不動。 */
function injure(state: GameState, id: string, days: number): Change[] {
  const until = toMinutes(state.time) + days * MINUTES_PER_DAY
  const had = state.actors[id]?.conditions.find((c) => c.id === 'injured')
  if (had && (had.until === undefined || had.until >= until)) return []
  return [{ op: 'actor.condition', id, condition: 'injured', until }]
}

/**
 * 結算這個階段的輔助面：run 是玩家剛選好面的樣子（run.face 是玩家選的那一面，run.stage 是這個階段）。
 * 沒有任何一面要擲（只有一個面可選、沒派人、都在休息）回傳 null，報告什麼都不多。
 */
export function settleAux(k: Kernel, state: GameState, run: Run): AuxSettlement | null {
  const n = run.stage
  const rules = commissionRules(k)
  const people = auxPeople(run.setup.aux)
  // 選的是內海面：隊上沒有橋或沒有甲板的人留在現實當輔助，和派去現實的人一起擲現實面（M3 審查應修 5）
  if (run.face === 'net') people.meat = [...new Set([...people.meat, ...stayBehind(k, state)])]
  const aux: AuxState = run.aux ? clone(run.aux) : { pressure: {}, rest: {}, log: [] }
  const next: Run = { ...run, links: [...run.links] }
  const changes: Change[] = []
  const timeline: TimelineBeat[] = []
  const lines: string[] = []
  const results: AuxResult[] = []
  let rolls = 0

  for (const face of openFaces(run, n)) {
    if (face === run.face) continue
    const sum = auxSum(k, state, run.def, face, people[face], people.borrowed, rules)
    if (!sum) continue
    if (resting(run, face, n)) {
      lines.push(`${FACE_NAME[face]}面的人上一次出了事，這個階段還在休息，不擲。`)
      continue
    }
    rolls++
    const natural = deriveRng(state.rng, `commission/${run.def.id}/${n}/aux/${face}`).int(1, 20)
    const roll = checkOf(k, sum, natural)
    const outcome = classify(roll)
    const result: AuxResult = { stage: n, face, people: sum.people, roller: sum.roller, skill: sum.skill, bonus: { skill: sum.bonus.skill, path: sum.bonus.path, crowd: sum.bonus.crowd }, roll, outcome }
    const notes: string[] = []

    if (outcome === 'great' || outcome === 'success') {
      const gives = run.def.stages[n - 1]?.faces[face]?.gives
      if (gives === undefined) notes.push('這一面這個階段沒有連動可拿。')
      else if (next.links.some((l) => l.id === gives)) notes.push(`連動「${run.def.links[gives]?.name ?? gives}」已經有了。`)
      else {
        next.links.push({ id: gives, from: n, face, aux: true })
        result.link = gives
        notes.push(`拿到連動「${run.def.links[gives]?.name ?? gives}」。`)
      }
      if (outcome === 'great') notes.push('贏得漂亮，壓力沒有漲。')
    } else {
      // 失敗與出事：壓力 +10（輿論面沒有壓力條）
      if (face !== 'opinion' && rules.aux_pressure > 0) {
        if (face === 'meat') {
          const before = next.alert
          next.alert = clamp(before + rules.aux_pressure, 0, 100)
          next.peak = Math.max(next.peak, next.alert)
          result.pressure = next.alert - before
        } else {
          // 內海的壓力就是整趟的追蹤度（M3-commission-net）；aux.pressure 照寫一份只給舊的讀法
          const before = next.trace
          next.trace = clamp(before + rules.aux_pressure, TRACE_MIN, 100)
          next.net_peak = Math.max(next.net_peak, next.trace)
          aux.pressure[face] = next.trace
          result.pressure = next.trace - before
        }
        notes.push(face === 'meat' ? `警戒 +${result.pressure}。` : `壓力 +${result.pressure}。`)
      } else notes.push('沒拿到連動。')
    }
    if (outcome === 'mishap') {
      const who = sum.roller
      changes.push(...injure(state, who, rules.aux_injured_days))
      result.injured = who
      if (rules.aux_rest > 0) {
        result.rest_until = n + rules.aux_rest
        aux.rest[face] = n + rules.aux_rest
      }
      notes.push(`出事了：${nameOf(state, who)}受傷（${rules.aux_injured_days} 天）${rules.aux_rest > 0 ? `，這一面撤一個階段，第 ${n + rules.aux_rest} 階段不擲` : ''}。`)
    }

    const parts = `骰 ${roll.natural} ＋ ${k.stats.skillName(sum.skill)} ${sum.bonus.skill} ＋ 路數 ${sum.bonus.path} ＋ 人手 ${sum.bonus.crowd} ＝ ${roll.total}，對 ${roll.dc}`
    const text = `輔助・${FACE_NAME[face]}面（${sum.people.map((id) => nameOf(state, id)).join('、')}）：${parts}。${notes.join('')}`
    timeline.push({
      layer: face === 'net' ? 'net' : 'meat', actor: sum.roller, tag: 'aux', roll, text,
      data: { face, stage: n, outcome, people: sum.people, roller: sum.roller, skill: sum.skill, bonus: { ...sum.bonus }, dc: sum.dc, ...(result.link ? { link: result.link } : {}), ...(result.pressure ? { pressure: result.pressure } : {}), ...(result.injured ? { injured: result.injured, rest_until: result.rest_until ?? null } : {}) },
    })
    lines.push(text)
    results.push(result)
  }

  if (rolls === 0 && lines.length === 0) return null
  if (rolls > 0) changes.unshift({ op: 'rng', advance: rolls })
  aux.log = [...aux.log, ...results]
  if (rolls > 0 || run.aux) next.aux = aux
  return { run: next, changes, timeline, lines, results }
}
