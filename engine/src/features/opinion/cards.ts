// 牌（OPINION 4.3）：目錄加這一場才有的牌、牌面的數字（料照戰役等級加、說法照公信力加減）、一張牌能不能出、出牌。
// 出一張牌是一份報告 opinion.play（kind broadcast）；一張牌由一個人付編輯點，不能合付（V40）。

import type { GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked } from '../../core'
import { cellsOwnedBy, guarded } from './board'
import type { Cell, OpinionRules, Seat, War, WarCard } from './model'
import { CELL_NAME, CELLS, PLAY_ACTION, cardCatalog, foeLeft, foeRound, isCell, opinionRules as opinionRulesOf, readWar } from './model'
import type { Env } from './mods'
import { DEFAULT_ENV, modHas, modSum, modsOf } from './mods'
import { Run, bothVoiceText, credOf, voiceText, windText } from './run'

export type ResolvedCard = WarCard

export function cardOf(k: Pick<Kernel, 'content'>, war: War, id: string): ResolvedCard | null {
  const c = war.custom?.[id]
  if (c) return c
  const e = cardCatalog(k).find((x) => x.id === id)
  return e ?? null
}

/** 料牌的聲量：牌面加上戰役等級的加成（III、IV +1，V +2）。 */
export function fuelVoice(rules: OpinionRules, war: War, c: ResolvedCard): number {
  const v = c.voice ?? 0
  return v > 0 ? v + (rules.grade_fuel[war.grade - 1] ?? 0) : v
}

/**
 * 說法牌的風向：牌面加上公信力的加減（60 以上 +1、低於 30 −1，最少 0）；對手的招牌「你的公信力低於 N 時你的說法減半」再減半（進位）。
 * 牌面是負的（把風向推向對手）不看公信力。
 */
export function lineWind(rules: OpinionRules, war: War, c: ResolvedCard, cred: number): number {
  const base = c.wind ?? 0
  if (base <= 0) return base
  // cred_line_at：說法 +1 的公信力門檻改成 n（取最低的那個）
  const at = Math.min(rules.line_cred.high, ...modsOf(war, 'cred_line_at', { cred }).map((m) => m.amount ?? rules.line_cred.high))
  let n = Math.max(0, base + (cred >= at ? 1 : cred < rules.line_cred.low ? -1 : 0))
  const weak = war.foe.signature?.effect.weak_line
  if (weak && cred < weak.cred_below) n = Math.ceil(n / 2)
  return n
}

/** 一張 card_mod 對牌面數字的加減：mult 加倍（多出來的有 cap 上限）、amount 直接加。 */
function modded(n: number, m: { amount?: number; mult?: number; cap?: number }): number {
  let gain = (m.mult !== undefined ? n * m.mult - n : 0) + (m.amount ?? 0)
  if (m.cap !== undefined) gain = Math.min(gain, m.cap)
  return n + gain
}

export interface Face {
  /** 牌面實際的數字（料是聲量、說法是風向） */
  n: number
  /** 這一次用掉的 card_mod（war.cardmods 的第幾筆；scope 是 next 的打出去就拿掉） */
  mods: number[]
}

/**
 * 一張料或說法現在打出去的牌面：照戰役等級與公信力的底，加上每回合第一張（兩張）料與第一張說法的修正、效果 card_mod 留下的加減。
 * 手段牌沒有數字（回 null）。純函式，不改戰役。
 */
export function faceOf(rules: OpinionRules, war: War, c: ResolvedCard, env: Env = DEFAULT_ENV): Face | null {
  if (c.kind === 'means') return null
  let n = c.kind === 'fuel' ? fuelVoice(rules, war, c) : lineWind(rules, war, c, env.cred)
  if (c.kind === 'fuel' && (c.voice ?? 0) > 0) {
    const played = war.moves_used['turn:fuel_n'] ?? 0
    if (played === 0) n += modSum(war, 'fuel_first', env)
    if (played < 2) n += modSum(war, 'fuel_first2', env)
  }
  if (c.kind === 'line' && n > 0 && (war.moves_used['turn:line_n'] ?? 0) === 0) n += modSum(war, 'line_first', env)
  const used: number[] = []
  war.cardmods.forEach((m, i) => {
    if (m.card !== c.kind) return
    // 整場的加減（scope: war）寫了 first：只管每回合打出的第一張料或說法
    if (m.scope === 'war' && m.first === true && (war.moves_used[c.kind === 'fuel' ? 'turn:fuel_n' : 'turn:line_n'] ?? 0) > 0) return
    n = modded(n, m)
    used.push(i)
  })
  return { n: Math.max(0, n), mods: used }
}

/** 這張牌現在要花幾點：水軍在有 free_army 的時候，每場第一張不花點。 */
export function costOf(war: War, c: ResolvedCard, env: Env = DEFAULT_ENV): number {
  if (c.kind === 'means' && c.means === 'army' && modHas(war, 'free_army', env) && (war.moves_used['war:free_army'] ?? 0) === 0) return 0
  return c.cost
}

/** 一句話說這張牌做什麼（給畫面）。 */
export function cardText(k: Kernel, state: GameState, war: War, c: ResolvedCard): string {
  const rules = opinionRulesOf(k)
  const sign = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`
  const env = { cred: credOf(k, state) }
  const narrow = modSum(war, 'bust_narrow', env)
  const fakeRisk = Math.max(0, rules.fake.risk - narrow)
  if (c.kind === 'fuel') return `聲量 ${sign(faceOf(rules, war, c, env)!.n)}${c.inside ? '（不能被下架）' : ''}${c.fake ? `。擲 d20，${fakeRisk} 以下被拆穿` : ''}`
  if (c.kind === 'line') return `風向 ${sign(faceOf(rules, war, c, env)!.n)}${c.fake ? `。擲 d20，${fakeRisk} 以下被拆穿` : ''}`
  switch (c.means) {
    case 'guard': return '你的一格，對手下一次動的時候不能被搶'
    case 'mute': return `對手聲量 −${rules.mute}`
    case 'army': return `聲量 +${rules.army.voice}。擲 d20，${Math.max(0, rules.army.risk - narrow)} 以下被拆穿：風向 −${rules.army.wind}`
    default: return `雙方聲量各 −${rules.shift}`
  }
}

// ---- 能不能出 ----

/** 委託副本決定性的一場沒贏：等玩家三選一（重來、回到階段開始、接受結果）。 */
export const LOST_CHOICE_TEXT = '這一場沒有贏下來：先決定重來這一場、回到這個階段開始，還是接受結果。'

/** 戰役現在能不能動作：沒有戰役、已經分出勝負、等著回應。 */
export function warBlock(war: War | null): string | null {
  if (!war) return '現在沒有輿論戰。'
  if (war.pending === 'lost') return LOST_CHOICE_TEXT
  if (war.turn === 'ended') return '這場輿論戰已經分出勝負了，先結算。'
  if (war.pending === 'bribe') return `對手開了價（C$${(war.offer ?? 0).toLocaleString('en-US')}），先決定收不收。`
  if (war.pending === 'visit') return '對手的人找上門了，先看你留守的人擋不擋得住。'
  if (war.pending !== undefined) return '還有事情等你回應。'
  return null
}

export interface PlayInput {
  /** 手牌的第幾張（從 0 起） */
  index: number
  /** 設防要選的格子（自己的一格） */
  cell?: string
  /** 誰付編輯點（兩個人坐編輯台時；沒寫就找第一個付得起的） */
  actor?: string
}

/** 這張牌誰付得起。 */
export function payer(war: War, cost: number, actor?: string): Seat | null {
  if (actor !== undefined) {
    const s = war.desk.find((x) => x.actor === actor)
    return s && s.ep >= cost ? s : null
  }
  return war.desk.find((x) => x.ep >= cost) ?? null
}

/** 設防選得了的格子：自己的、還沒設防的；對手不會再動的時候沒有。 */
export function guardable(war: War): Cell[] {
  return !foeLeft(war) ? [] : cellsOwnedBy(war, 'you').filter((c) => !guarded(war, c))
}

/** 一張手牌現在能不能出（不看要選的格子）：回傳原因，可以回 null。 */
export function cardBlock(k: Kernel, war: War, index: number, actor?: string, env: Env = DEFAULT_ENV): string | null {
  const id = war.hand[index]
  if (id === undefined) return '手上沒有這張牌。'
  const c = cardOf(k, war, id)
  if (!c) return `牌「${id}」不在牌庫的目錄裡，出不了。`
  if (actor !== undefined && !war.desk.some((s) => s.actor === actor)) return '這個人沒有坐在編輯台。'
  const cost = costOf(war, c, env)
  if (!payer(war, cost, actor)) {
    const have = actor === undefined ? Math.max(0, ...war.desk.map((s) => s.ep)) : (war.desk.find((s) => s.actor === actor)?.ep ?? 0)
    return `編輯點不夠：「${c.name}」要 ${cost} 點，${actor === undefined && war.desk.length > 1 ? '每個人' : '你'}最多只有 ${have} 點（一張牌由一個人付）。`
  }
  if (c.kind === 'means' && c.means === 'guard' && guardable(war).length === 0) return foeLeft(war) ? '沒有可以設防的格子。' : '最後一回合對手已經動過了，不用再設防。'
  return null
}

export function playBlock(k: Kernel, state: GameState, input: PlayInput): string | null {
  const war = readWar(state)
  const b = warBlock(war)
  if (b) return b
  const w = war!
  const hand = cardBlock(k, w, input.index, input.actor, { cred: credOf(k, state) })
  if (hand) return hand
  const c = cardOf(k, w, w.hand[input.index]!)!
  if (c.kind === 'means' && c.means === 'guard') {
    if (input.cell === undefined) return '要選一格來設防。'
    if (!isCell(input.cell)) return `「${input.cell}」不是格子的 id（${CELLS.join('、')}）。`
    if (!guardable(w).includes(input.cell)) return `「${CELL_NAME[input.cell]}」不是你的格子，或已經設了防。`
  }
  return k.activity.blockOf(state, `commit:${PLAY_ACTION}`)
}

// ---- 出牌 ----

export function playDraft(k: Kernel, state: GameState, input: PlayInput): ReportDraft {
  const block = playBlock(k, state, input)
  if (block) throw new ActionBlocked(block)
  const run = new Run(k, state, readWar(state), `play/${input.index}`)
  const w = run.w
  const rules = run.rules
  const id = w.hand[input.index]!
  const c = cardOf(k, w, id)!
  const cost = costOf(w, c, run.env)
  const free = cost < c.cost
  const seat = payer(w, cost, input.actor)!
  seat.ep -= cost
  w.hand.splice(input.index, 1)
  w.discard.push(id)
  const who = seat.actor || undefined
  const head = `你打出「${c.name}」`
  // fake：打出的是假料（直播目標 goal_no_fake 數它；M7-engine-followups-4）
  const data: Record<string, unknown> = { card: id, cost, seat: seat.actor, ...(c.fake ? { fake: true } : {}) }
  // 這一場打過幾張假料（結果那一拍的 fakes；直播目標 opinion_win_with_fake 看它，M7-engine-G BL1）
  if (c.fake) w.moves_used['war:fake'] = (w.moves_used['war:fake'] ?? 0) + 1
  let busted = false
  /** 這張牌實際加的聲量或推的風向（假料被拆穿時收回的就是這個數） */
  let pushed = 0
  /** 說法把風向往對手那邊推（道歉） */
  let away = false
  const face = faceOf(rules, w, c, run.env)
  if (face) {
    // 用掉的 card_mod 拿掉（next 與 turn 都只管這一回合；打出去的這一張算進「這回合第幾張」）
    const spent = new Set(face.mods)
    w.cardmods = w.cardmods.filter((m, i) => !(spent.has(i) && m.scope === 'next'))
    const key = c.kind === 'fuel' ? 'turn:fuel_n' : 'turn:line_n'
    w.moves_used[key] = (w.moves_used[key] ?? 0) + 1
  }

  if (c.kind === 'fuel') {
    const n = face!.n
    const got = run.addVoice('you', n)
    pushed = got
    run.note(`${head}：${voiceText(n, got)}（你現在 ${w.voice.you}）。`, { tag: 'opinion.play', data: { ...data, voice: got }, plain: `你打出「${c.name}」，聲勢起來了。`, ...(who ? { actor: who } : {}) })
  } else if (c.kind === 'line') {
    const base = face!.n
    const { want, got } = run.pushWind(base)
    pushed = got
    away = want < 0
    run.note(`${head}：${windText(want, got)}（風向現在 ${w.wind >= 0 ? '+' : ''}${w.wind}）。`, { tag: 'opinion.play', data: { ...data, wind: got }, plain: `你打出「${c.name}」，風向偏了過來。`, ...(who ? { actor: who } : {}) })
  } else if (c.means === 'guard') {
    const cell = input.cell as Cell
    w.cells[cell].guard = foeRound(w)
    run.note(`${head}：替「${CELL_NAME[cell]}」設防，對手${w.foe_done ? '下一回合' : '這一回合'}搶不了。`, { tag: 'opinion.play', data: { ...data, cell }, plain: `你替一格設了防。`, ...(who ? { actor: who } : {}) })
  } else if (c.means === 'mute') {
    const got = run.addVoice('foe', -rules.mute)
    run.note(`${head}：對手的${voiceText(-rules.mute, got)}（對手現在 ${w.voice.foe}）。`, { tag: 'opinion.play', data: { ...data, foe_voice: got }, plain: `你壓住了對手的流量。`, ...(who ? { actor: who } : {}) })
  } else if (c.means === 'shift') {
    const you = run.addVoice('you', -rules.shift)
    const foe = run.addVoice('foe', -rules.shift)
    run.note(`${head}：${bothVoiceText(-rules.shift, you, foe)}（你 ${w.voice.you}、對手 ${w.voice.foe}）。`, { tag: 'opinion.play', data: { ...data, you_voice: you, foe_voice: foe }, plain: `你把大家的目光引到別處。`, ...(who ? { actor: who } : {}) })
  } else {
    // 水軍：聲量 +3，擲一次 d20，5 以下被拆穿（風向 −1、公信力 −3）；被動 free_army：每場第一張不花點，拆穿的門檻改成 n
    const got = run.addVoice('you', rules.army.voice)
    // 被拆穿的範圍：bust_narrow（入骨）縮小，最少 0
    const narrow = modSum(w, 'bust_narrow', run.env)
    const risk = Math.max(0, (free ? (modsOf(w, 'free_army', run.env)[0]?.amount ?? rules.army.risk) : rules.army.risk) - narrow)
    if (free) w.moves_used['war:free_army'] = (w.moves_used['war:free_army'] ?? 0) + 1
    const roll = run.rng.int(1, 20)
    run.note(`${head}${free ? '（這一場第一張水軍，不花點）' : ''}：${voiceText(rules.army.voice, got)}。擲 d20：${roll}。`, { tag: 'opinion.play', data: { ...data, voice: got, roll, risk, ...(free ? { free: true } : {}) }, plain: `你放出了水軍。`, ...(who ? { actor: who } : {}) })
    if (roll <= risk) {
      busted = true
      bust(run, `水軍被拆穿了`, rules.army.wind, rules.army.cred)
    }
  }

  // 假料：牌面照打，擲 d20，被拆穿這張牌無效（聲量收回、說法的風向收回）、風向與公信力反噬
  if (c.fake && c.kind !== 'means') {
    const roll = run.rng.int(1, 20)
    run.note(`假料的真假：擲 d20：${roll}。`, { tag: 'opinion.roll', data: { card: id, roll, risk: rules.fake.risk } })
    if (roll <= Math.max(0, rules.fake.risk - modSum(w, 'bust_narrow', run.env))) {
      busted = true
      if (c.kind === 'fuel') run.addVoice('you', -pushed)
      else run.addWind(-pushed)
      bust(run, `「${c.name}」被拆穿了：這張牌無效`, rules.fake.wind, rules.fake.cred)
    }
  }

  // 對手的 when 看的計數（M7-engine-followups-5 AC5 (a)）：這一回合出了幾張哪一種（turn: 每回合清掉）、整場的假料與水軍（war:）
  countPlay(w, c, away)

  const summary = run.beats.map((b) => b.text).join('')
  return run.draft(PLAY_ACTION, busted ? 'busted' : 'played', summary)
}

/** 出一張牌記進 when 的計數：you_line（往它那邊推的另記 you_apology）、you_fuel、you_fake、you_army、you_mute、you_shift；假料與水軍也記整場的。 */
function countPlay(w: War, c: { kind: string; means?: string; fake?: boolean }, away: boolean): void {
  const bump = (key: string) => { w.moves_used[key] = (w.moves_used[key] ?? 0) + 1 }
  if (c.kind === 'line') {
    bump('turn:you_line')
    if (away) bump('turn:you_apology')
  }
  if (c.kind === 'fuel') bump('turn:you_fuel')
  if (c.fake) { bump('turn:you_fake'); bump('war:you_fake') }
  if (c.kind === 'means' && c.means === 'army') { bump('turn:you_army'); bump('war:you_army') }
  if (c.kind === 'means' && c.means === 'mute') bump('turn:you_mute')
  if (c.kind === 'means' && c.means === 'shift') bump('turn:you_shift')
}

/** 被拆穿的反噬：風向往對手那邊、公信力（有人定義這個量表才扣）。 */
function bust(run: Run, what: string, wind: number, cred: number): void {
  // 假身分的保護（效果 bust_shield）：掉的是那個假身分，不扣公信力，風向也不反推
  if (run.w.bust_shield > 0) {
    run.w.bust_shield--
    run.w.moves_used['war:bust_spent'] = (run.w.moves_used['war:bust_spent'] ?? 0) + 1
    run.note(`${what}，但掉的是那個假身分：不扣公信力，風向也沒有反推（假身分的保護還剩 ${run.w.bust_shield} 次）。`, { tag: 'opinion.bust', data: { shielded: true, left: run.w.bust_shield }, plain: `${what}，掉的是假身分，沒有留下痕跡。` })
    return
  }
  const got = run.addWind(-wind)
  const has = run.k.meters.has('credibility')
  if (has) {
    run.changes.push({ op: 'meter', kind: 'credibility', key: '_', delta: -cred })
    run.cred = Math.max(0, run.cred - cred)
  }
  run.note(`${what}：${windText(-wind, got)}${has ? `、公信力 −${cred}` : ''}。`, { tag: 'opinion.bust', data: { wind: got, ...(has ? { cred: -cred } : {}) }, plain: `${what}，風向跟著轉了。` })
}
