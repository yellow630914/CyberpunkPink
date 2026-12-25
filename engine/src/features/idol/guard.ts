// L6 功能 idol 的親衛隊（MEDIA 9.3；dev/adr/0020 V42；dev/work/M5-idol.md「要做的」1、2）。
// 人氣 20、40、60、80 是 1～4 級；每週可以動用的次數 = 級數（週一歸零；公演爆的那一集另外多幾次）。
// 動用兩種：打聽（ask）與帶話排隊（errand）。扣一次；打聽另外給一則線索或這一區的傳聞（有人註冊對應的效果才給，沒有就只有一句話）；帶話讓那一區第一個勢力好感 +errand.favor。給了什麼都寫進結果與摘要。
// 每次動用擲一顆 d20 看有沒有做過頭：擲出 far.hit 以下（人氣 far.unseen_pop 以上而且這一週沒露面是 far.hit_unseen 以下）就中了——
// went_too_far +1、報告帶觸發點 guard_trouble（where：誰的親衛隊、在哪一區）、那一區第一個勢力的敵對值 +far.hostility（效果 hostility，照區的倍率；沒有人註冊就略過）。
// 骰面：deriveRng(state.rng, 'idol.guard/<誰>').int(1, 20)，報告帶 { op: 'rng', advance: 1 }。
// 戰役裡用技能（聲援、動員……）不扣這裡的次數（V42）；扣的是打聽、帶話、出征、不花點的水軍（opinion.ts）。親衛隊不進現實戰鬥的公式。
// 讀別的功能的東西只經由量表（hostility）、k.effects、k.content（district.factions）。

import type { Change, Effect, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, clone, deriveRng, effectCtx, entryWho } from '../../core'
import { GUARD_ACTION, TROUBLE_TRIGGER, guardRow, guardTier, idolRules, popularityOf, readIdol, shownThisWeek, usesLeft, usesMax } from './model'

export const GUARD_WHATS = ['ask', 'errand'] as const
export type GuardWhat = (typeof GUARD_WHATS)[number]
export const GUARD_WHAT_NAME: Record<GuardWhat, string> = { ask: '打聽', errand: '帶話' }

export interface GuardInput {
  /** 誰的親衛隊（預設主角） */
  who?: string
  what: GuardWhat
}

const isWhat = (v: unknown): v is GuardWhat => (GUARD_WHATS as readonly unknown[]).includes(v)

/** 這個人的親衛隊現在動用不了的原因（不看活動；一條一個條件，動得了是空的）。事件的效果 guard_use 也用它。 */
export function guardLimits(k: Kernel, state: GameState, who: string | undefined): string[] {
  const id = who ?? state.pc
  if (!id || !Object.hasOwn(state.actors, id)) return ['找不到這個人。']
  const rules = idolRules(k)
  const tier = guardTier(k, state, id)
  if (tier < 1) return [`${entryWho(state, id)}的人氣還不到 ${rules.tiers[0]}，還沒有親衛隊替${id === state.pc ? '你' : '他'}跑腿。`]
  if (usesLeft(k, state, id) < 1) return [`${entryWho(state, id)}這一週能動用親衛隊的次數（${usesMax(k, state, id)} 次）用完了，週一才恢復。`]
  return []
}

/** 這個人現在不能動用親衛隊的原因（一條一個條件；可以動用是空的）。 */
export function guardBlocks(k: Kernel, state: GameState, who: string | undefined, what: unknown): string[] {
  const out: string[] = []
  if (!isWhat(what)) out.push('親衛隊只做兩件事：打聽、帶話。')
  out.push(...guardLimits(k, state, who))
  const act = k.activity.blockOf(state, `commit:${GUARD_ACTION}`)
  if (act) out.push(act)
  return out
}

/** 動用的第一條擋下原因（成立是 null）。 */
export const guardBlock = (k: Kernel, state: GameState, who: string | undefined, what: unknown): string | null => guardBlocks(k, state, who, what)[0] ?? null

/** 現在這一區的第一個勢力（那一區的資料 factions 的第一個；查不到是 null）。 */
export function districtFaction(k: Pick<Kernel, 'content'>, state: GameState): string | null {
  const d = state.location.district
  if (!d || !k.content.hasKind('district')) return null
  const f = (k.content.get('district', d) as { factions?: unknown } | undefined)?.factions
  return Array.isArray(f) ? f.find((x): x is string => typeof x === 'string' && x.length > 0) ?? null : null
}

export interface GuardPlan {
  /** 動用的變更（動用一次、做過頭、亂數）加上打聽與敵對值的結果 */
  changes: Change[]
  far: boolean
  /** d20 的骰面與這一次中的門檻 */
  die: number
  threshold: number
  district: string | null
  faction: string | null
  /** 打聽給的效果（有人註冊才有）：定案的一行白話 */
  ask_lines: string[]
  /** 帶話給的好感：定案的一行白話（那一區沒有勢力、沒有人註冊 favor、規則寫 0 時是空的） */
  favor_lines: string[]
  hostility_lines: string[]
}

const validEffect = (k: Kernel, state: GameState, fx: Effect): boolean => k.effects.has(fx.kind) && k.effects.validate([fx], effectCtx(k, state, { source: 'builtin' })).length === 0

/** 動用一次的結果（不檢查擋不擋，呼叫的人先問 guardBlocks）：純函式，同一個狀態同一個結果。 */
export function planGuard(k: Kernel, state: GameState, who: string, what: GuardWhat): GuardPlan {
  const rules = idolRules(k)
  const unseen = popularityOf(k, state, who) >= rules.far.unseen_pop && !shownThisWeek(readIdol(state), who)
  const threshold = unseen ? rules.far.hit_unseen : rules.far.hit
  const die = deriveRng(state.rng, `${GUARD_ACTION}/${who}`).int(1, 20)
  const far = die <= threshold
  const district = state.location.district ?? null
  const faction = districtFaction(k, state)
  const changes: Change[] = [{ op: 'idol.guard', who, used: 1, ...(far ? { far: 1 } : {}) }, { op: 'rng', advance: 1 }]
  const askLines: string[] = []
  const favorLines: string[] = []
  const hostLines: string[] = []
  const ctx = effectCtx(k, state, { source: 'builtin', actor: who })
  // 打聽：照 ask.effects 的順序，第一個有人註冊而且格式合格的給一次
  if (what === 'ask') {
    for (const kind of rules.ask.effects) {
      const fx: Effect = { kind, from: GUARD_ACTION, ...(district ? { district } : {}) }
      if (!validEffect(k, state, fx)) continue
      const res = k.effects.resolve([fx], ctx)
      if (res.errors.length > 0) continue
      changes.push(...res.changes)
      askLines.push(...res.lines)
      break
    }
  }
  const give = (fx: Effect, into: string[]): void => {
    if (!validEffect(k, state, fx)) return
    const res = k.effects.resolve([fx], ctx)
    if (res.errors.length > 0) return
    changes.push(...res.changes)
    into.push(...res.lines)
  }
  // 帶話：那一區第一個勢力好感 +errand.favor
  if (what === 'errand' && faction && rules.errand.favor > 0) give({ kind: 'favor', key: faction, amount: rules.errand.favor }, favorLines)
  // 做過頭：那一區第一個勢力敵對值 +far.hostility
  if (far && faction && rules.far.hostility > 0) give({ kind: 'hostility', key: faction, amount: rules.far.hostility }, hostLines)
  return { changes, far, die, threshold, district, faction, ask_lines: askLines, favor_lines: favorLines, hostility_lines: hostLines }
}

/**
 * 動用一次親衛隊（打聽或帶話）：回報告草稿；擋下時丟 ActionBlocked（原因是給玩家看的完整句子）。
 * 報告 kind action、action idol.guard；做過頭時帶觸發點 guard_trouble。
 */
export function useGuard(k: Kernel, state: GameState, input: GuardInput): ReportDraft {
  const block = guardBlock(k, state, input.who, input.what)
  if (block) throw new ActionBlocked(block)
  const who = input.who ?? state.pc!
  const name = entryWho(state, who)
  const plan = planGuard(k, state, who, input.what)
  const left = usesLeft(k, state, who) - 1
  const lines: string[] = [input.what === 'ask' ? `${name}讓親衛隊去街上打聽了一圈。` : `${name}請親衛隊幫忙帶話、排隊跑腿。`]
  const got = [...plan.ask_lines, ...plan.favor_lines].map((l) => (/[。！？]$/.test(l) ? l : `${l}。`)).join('')
  if (plan.ask_lines.length > 0) lines.push(`他們帶回來一則消息。${got}`)
  else if (plan.favor_lines.length > 0) lines.push(`話帶到了。${got}`)
  else if (input.what === 'errand' && !plan.faction) lines.push('這一帶沒有哪一家要打招呼，話就帶到這裡。')
  else if (input.what === 'ask') lines.push('他們帶回來的多半是些閒話，沒有什麼能抓的。')
  if (plan.far) lines.push('不過他們做過頭了，場面有點難看，惹出了一點麻煩。')
  const beat: TimelineBeat = {
    layer: 'meat', actor: who, text: lines[0]!, tag: GUARD_ACTION,
    data: { who, what: input.what, far: plan.far, die: plan.die, threshold: plan.threshold, left, district: plan.district, faction: plan.faction, went_too_far: guardRow(readIdol(state), who).went_too_far + (plan.far ? 1 : 0), effect_lines: [...plan.ask_lines, ...plan.favor_lines, ...plan.hostility_lines] },
  }
  const summary = `${GUARD_WHAT_NAME[input.what]}：${plan.far ? '做過頭了' : '辦妥了'}。${got}這一週還能動用 ${left} 次。`
  return {
    kind: 'action', action: GUARD_ACTION, location: clone(state.location), actor: who, party: [], timeline: [beat], changes: plan.changes,
    outcome: { result: plan.far ? 'far' : 'ok', summary }, narration: { results: lines.slice(1) },
    ...(plan.far ? { triggers: [{ point: TROUBLE_TRIGGER, where: { who, ...(plan.district ? { district: plan.district } : {}), ...(plan.faction ? { faction: plan.faction } : {}) } }] } : {}),
  }
}
