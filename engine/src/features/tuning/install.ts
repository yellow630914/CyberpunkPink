// L6 功能 tuning 的裝與拆（LEWD_SYSTEM 第 4 節；dev/adr/0019 P48；dev/work/M4-tuning.md 第 1、2、7 點）。
//   裝  要有橋、站在 tuning.install 的設施、有空槽、沒裝過同一個、調校沒被內容篩選關掉；付錢、花時間。requires 不成立照樣裝得上（裝不穩：正的那幾筆不算）。
//   拆  付錢、花時間；上鎖的拆不了（寫出鑰匙在誰手上）；過了 until 的鎖自己失效；焊死的拆不了（寫出能換成什麼）。
//   指定的人（M7-tuning-engine E5；LEWD_SYSTEM 第 4 節第 5 條）：調校寫了 target 的，裝的時候 opts.target 要指定一個人（targetProblem）；記在那一槽，牆內版換不了人（要換就拆了重裝）。
//   換成一般版（M7-tuning-engine，DOC-NL-2 DOC2-2；dev/adr/0059 第四節）：焊死而且寫了 to 的，在調校診所付錢、花時間，主角擲義體學對 DC（焊死時寫的，沒寫 22）；
//      過了就在同一槽換成 to（鎖、焊死、對象一起拿掉；to 要指定人時沿用原本的對象），沒過錢與時間照花、什麼都沒換。報告 tuning.swap。
// 每一個動作：xxxProblems（全部原因，一條一句）、xxxBlock（第一條）、xxxQuote（報價）、xxxDraft（不成立丟 ActionBlocked）。
// 價錢還沒有乘區的倍率（和 features/medical 一樣）。

import type { ActorId, Change, CheckRoll, Condition, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, DEGREE_NAME, clone, contentAllowed, formatAmount, isRecord, rollCheck, sinkFloorLift } from '../../core'
import type { TargetKind, TuningEntry, TuningExt, TuningFuse, TuningLock } from './model'
import { AT_FACILITY, EXT, FACILITY_TYPE_KIND, INSTALL_ACTION, NO_BRIDGE_TEXT, REMOVE_ACTION, SWAP_ACTION, SWAP_ATTR, SWAP_DC, SWAP_SKILL, entryOf, hasBridge, keeperName, nameOfActor, readExt, requiresText, stableOf, tuningRules, writeExt } from './model'

export type Pool = 'cred' | 'cash'
export const POOL_NAME: Record<Pool, string> = { cred: '帳戶', cash: '現金' }

/** 付一筆錢用哪一種：指定的就用指定的（不夠回 null）；沒指定先帳戶、不夠再現金。 */
export function payPool(money: GameState['money'], cost: number, want?: Pool): Pool | null {
  if (cost <= 0) return want ?? 'cred'
  return (want ? [want] : (['cred', 'cash'] as Pool[])).find((p) => money[p] >= cost) ?? null
}

export interface TuningFacility {
  type: string
  name: string
  install: boolean
  quiet_room: boolean
}

type FacilityTypeEntry = ContentEntry & { name?: unknown; tuning?: unknown }

/** 腳下的設施做不做調校（用條件 at_facility 問；沒有人註冊就沒有）。 */
export function tuningHere(k: Kernel, state: GameState): TuningFacility | null {
  if (!k.conditions.kinds().includes(AT_FACILITY) || !k.content.hasKind(FACILITY_TYPE_KIND)) return null
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  for (const t of k.content.list<FacilityTypeEntry>(FACILITY_TYPE_KIND)) {
    const f = t.tuning
    if (!isRecord(f)) continue
    if (!k.conditions.test({ kind: AT_FACILITY, types: [t.id] }, ctx)) continue
    return { type: t.id, name: typeof t.name === 'string' && t.name ? t.name : t.id, install: f.install === true, quiet_room: f.quiet_room === true }
  }
  return null
}

/** 戰鬥中與別的活動擋住時的原因；行是 null。 */
export function activityBlock(k: Kernel, state: GameState, action: string): string | null {
  if (state.battle) return '戰鬥中不能這樣處理。'
  return k.activity.blockOf(state, `commit:${action}`)
}

/** 鑰匙在誰手上的一句話。 */
export function keyText(k: Pick<Kernel, 'content'>, state: GameState, lock: TuningLock): string {
  return `這個調校的鑰匙在${keeperName(k, state, lock.by)}手上。`
}

/** 焊死的那一句：拆不下來，寫了 to 的說能換成什麼。 */
export function fuseText(k: Kernel, name: string, fuse: TuningFuse): string {
  const to = fuse.to !== undefined ? entryOf(k, fuse.to)?.name ?? fuse.to : null
  return to !== null ? `「${name}」焊死在橋上，拆不下來；只能在調校診所換成「${to}」。` : `「${name}」焊死在橋上，拆不下來。`
}

/**
 * 指定的人合不合格（LEWD_SYSTEM 第 4 節第 5、9 條）：要是存檔裡的角色、不是自己；ally（隊友）還要在隊上或名冊上（條件 in_roster，有人註冊才問）。
 * 合格是 null，不合格是給玩家看的一句。
 */
export function targetProblem(k: Kernel, state: GameState, actor: ActorId, kind: TargetKind, who: string): string | null {
  if (!state.actors[who]) return '指定的人要是你認識的人。'
  if (who === actor) return '指定的人不能是自己。'
  if (kind === 'ally') {
    const onRoster = k.conditions.kinds().includes('in_roster') && k.conditions.test({ kind: 'in_roster', who } as Condition, { state, stats: k.stats, timeRules: k.timeRules })
    if (!state.party.includes(who) && !onRoster) return `${nameOfActor(state, who)}不是你的隊友（要在隊上或名冊上）。`
  }
  return null
}

/**
 * 能指定的人（給畫面的選人清單；M7-tuning-engine E5）：存檔裡的角色照 targetProblem 篩過，隊上的人在前、其餘照 id。
 * 主角自己、不合格的不列。畫面只列這份，不自己判斷。
 */
export function targetChoices(k: Kernel, state: GameState, actor: ActorId, kind: TargetKind): Array<{ id: ActorId; name: string; party: boolean }> {
  return Object.keys(state.actors)
    .filter((id) => targetProblem(k, state, actor, kind, id) === null)
    .map((id) => ({ id, name: nameOfActor(state, id), party: state.party.includes(id) }))
    .sort((a, b) => Number(b.party) - Number(a.party) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** 這個題材被內容篩選關掉了嗎（調校自己的 tags）。 */
export const filteredOut = (state: GameState, entry: TuningEntry): boolean => (entry.tags ?? []).some((t) => !contentAllowed(state.rules, t))

export interface InstallOpts {
  /** 誰裝；不寫是主角 */
  actor?: ActorId
  /** 裝哪一個調校 */
  id: string
  /** 錢從哪裡付；不寫先帳戶、不夠再現金 */
  pay?: Pool
  /** 指定的人（調校寫了 target 的要給；M7-tuning-engine E5） */
  target?: ActorId
}

export type RemoveOpts = Omit<InstallOpts, 'target'>
export type SwapOpts = Omit<InstallOpts, 'target'>

export interface TuningQuote {
  actor: ActorId
  id: string
  name: string
  facility: string
  price: number
  minutes: number
  /** 錢從哪裡付；不用付是 null */
  pay: Pool | null
  /** 裝的時候：requires 成立嗎（不成立照樣裝得上，只是裝不穩） */
  stable: boolean
  /** 裝不穩的原因（成立或沒寫 requires 是空字串） */
  unstable_why: string
  /** 裝在第幾個槽（0 起算；拆是現在的槽） */
  slot: number
  /** 指定的人（裝的時候；調校沒寫 target 是 undefined） */
  target?: ActorId
}

/** 換成一般版的報價（tuning.swap）：照 TuningQuote，另帶換成什麼、誰擲、難度與過關的機率。 */
export interface SwapQuote extends TuningQuote {
  to: string
  to_name: string
  roller: ActorId
  dc: number
  /** 過關的機率（0～1；自然骰 1～20 各算一次） */
  chance: number
}

interface Plan {
  problems: string[]
  quote: TuningQuote | null
}

const slotsOf = (k: Kernel): number => tuningRules(k).slots

function common(k: Kernel, state: GameState, actor: ActorId | undefined, action: string): { who: ActorId | null; problems: string[] } {
  const who = actor ?? state.pc
  if (!who || !state.actors[who]) return { who: null, problems: ['找不到這個角色。'] }
  const problems: string[] = []
  const act = activityBlock(k, state, action)
  if (act) problems.push(act)
  if (!state.party.includes(who)) problems.push('要調校的人不在隊上。')
  if (!hasBridge(k, state, who)) problems.push(NO_BRIDGE_TEXT)
  return { who, problems }
}

/** 要指定人的調校、可以指定的人一個都沒有時的那一句（tuningList 的 block；M7-small-5，dev/work/UI-TUNING-1.md Q1）。 */
export const NO_TARGET_TEXT = '沒有可以指定的人。'

/**
 * anyTarget：不看指定的是誰（tuningList 的 block 用）：要指定人的調校不要求 o.target，改成「可以指定的人至少一個」，一個都沒有是 NO_TARGET_TEXT。
 */
function planInstall(k: Kernel, state: GameState, o: InstallOpts, anyTarget = false): Plan {
  const c = common(k, state, o.actor, INSTALL_ACTION)
  if (c.who === null) return { problems: c.problems, quote: null }
  const who = c.who
  const problems = c.problems
  const rules = tuningRules(k)
  const entry = entryOf(k, o.id)
  if (!entry) return { problems: [...problems, `找不到這個調校：${o.id}。`], quote: null }
  const here = tuningHere(k, state)
  if (!here || !here.install) problems.push('這裡不是調校診所，裝不了調校。')
  if (filteredOut(state, entry)) problems.push(`「${entry.name}」這個題材被你的內容篩選關掉了。`)
  const ext = readExt(state, who, rules.slots)
  const has = ext.slots.includes(o.id)
  if (has) problems.push(`${entry.name}已經裝著了。`)
  const slot = ext.slots.indexOf(null)
  if (slot < 0 && !has) problems.push(`${nameOfActor(state, who)}的 ${rules.slots} 個調校槽都滿了，先拆一個。`)
  const price = entry.price ?? rules.install.price
  const pay = payPool(state.money, price, o.pay)
  if (price > 0 && pay === null) problems.push(`錢不夠：裝${entry.name}要 ${formatAmount(price)}，${o.pay ? POOL_NAME[o.pay] : '帳戶與現金'}付不起。`)
  // 指定的人：調校寫了 target 才收、才要
  if (entry.target && anyTarget) {
    if (targetChoices(k, state, who, entry.target).length === 0) problems.push(NO_TARGET_TEXT)
  } else if (entry.target) {
    if (o.target === undefined) problems.push(`「${entry.name}」要指定一個人。`)
    else {
      const why = targetProblem(k, state, who, entry.target, o.target)
      if (why) problems.push(why)
    }
  } else if (o.target !== undefined) problems.push(`「${entry.name}」不用指定人。`)
  const stable = stableOf(k, state, who, entry)
  return {
    problems,
    quote: {
      actor: who, id: o.id, name: entry.name, facility: here?.name ?? '', price, minutes: rules.install.minutes, pay: price > 0 ? pay : null, stable, unstable_why: stable ? '' : requiresText(k, entry), slot,
      ...(entry.target && o.target !== undefined ? { target: o.target } : {}),
    },
  }
}

function planRemove(k: Kernel, state: GameState, o: RemoveOpts): Plan {
  const c = common(k, state, o.actor, REMOVE_ACTION)
  if (c.who === null) return { problems: c.problems, quote: null }
  const who = c.who
  const problems = c.problems
  const rules = tuningRules(k)
  const entry = entryOf(k, o.id)
  const label = entry?.name ?? o.id
  const here = tuningHere(k, state)
  if (!here || !here.install) problems.push('這裡不是調校診所，拆不了調校。')
  const ext = readExt(state, who, rules.slots)
  const slot = ext.slots.indexOf(o.id)
  if (slot < 0) problems.push(`${label}沒有裝在身上。`)
  const lock = ext.locked[o.id]
  if (slot >= 0 && lock) problems.push(keyText(k, state, lock))
  const fuse = ext.fused[o.id]
  if (slot >= 0 && fuse) problems.push(fuseText(k, label, fuse))
  const price = rules.remove.price
  const pay = payPool(state.money, price, o.pay)
  if (price > 0 && pay === null) problems.push(`錢不夠：拆${label}要 ${formatAmount(price)}，${o.pay ? POOL_NAME[o.pay] : '帳戶與現金'}付不起。`)
  return {
    problems,
    quote: { actor: who, id: o.id, name: label, facility: here?.name ?? '', price, minutes: rules.remove.minutes, pay: price > 0 ? pay : null, stable: true, unstable_why: '', slot },
  }
}

/** 裝得了嗎：全部的原因（一條一句）；行是空陣列。 */
export const installProblems = (k: Kernel, state: GameState, o: InstallOpts): string[] => planInstall(k, state, o).problems
/** 裝得了嗎：第一條原因；行是 null。 */
export const installBlock = (k: Kernel, state: GameState, o: InstallOpts): string | null => planInstall(k, state, o).problems[0] ?? null
/**
 * 不看指定的是誰時裝不裝得了（M7-small-5；dev/work/UI-TUNING-1.md Q1）：和 installBlock 一樣，只是要指定人的調校不問 target，
 * 改問「可以指定的人有沒有」（一個都沒有是 NO_TARGET_TEXT）。裝得了是 null。tuningList 每一列的 block 就是它。
 */
export const installBlockAnyTarget = (k: Kernel, state: GameState, o: Omit<InstallOpts, 'target'>): string | null => planInstall(k, state, o, true).problems[0] ?? null
/** 這一次裝的報價；人不存在或查不到調校是 null。 */
export const installQuote = (k: Kernel, state: GameState, o: InstallOpts): TuningQuote | null => planInstall(k, state, o).quote

function planSwap(k: Kernel, state: GameState, o: SwapOpts): { problems: string[]; quote: SwapQuote | null } {
  const c = common(k, state, o.actor, SWAP_ACTION)
  if (c.who === null) return { problems: c.problems, quote: null }
  const who = c.who
  const problems = c.problems
  const rules = tuningRules(k)
  const entry = entryOf(k, o.id)
  const label = entry?.name ?? o.id
  const here = tuningHere(k, state)
  if (!here || !here.install) problems.push('這裡不是調校診所，換不了調校。')
  const ext = readExt(state, who, rules.slots)
  const slot = ext.slots.indexOf(o.id)
  const fuse = ext.fused[o.id]
  if (slot < 0) problems.push(`${label}沒有裝在身上。`)
  else if (!fuse) problems.push(`「${label}」沒有焊死，照一般的拆裝就好。`)
  else if (fuse.to === undefined) problems.push(fuseText(k, label, fuse))
  const to = fuse?.to !== undefined ? entryOf(k, fuse.to) : undefined
  if (fuse?.to !== undefined && !to) problems.push(`找不到可以換成的調校：${fuse.to}。`)
  if (to && fuse?.to !== undefined && ext.slots.includes(fuse.to)) problems.push(`${to.name}已經裝著了。`)
  if (to && filteredOut(state, to)) problems.push(`「${to.name}」這個題材被你的內容篩選關掉了。`)
  const roller = state.pc && state.actors[state.pc] ? state.pc : who
  const price = rules.swap.price
  const pay = payPool(state.money, price, o.pay)
  if (price > 0 && pay === null) problems.push(`錢不夠：換${label}要 ${formatAmount(price)}，${o.pay ? POOL_NAME[o.pay] : '帳戶與現金'}付不起。`)
  const dc = fuse?.dc ?? SWAP_DC
  const parts = state.actors[roller] ? checkPartsOf(k, state, roller) : []
  const quote: SwapQuote = {
    actor: who, id: o.id, name: label, facility: here?.name ?? '', price, minutes: rules.swap.minutes, pay: price > 0 ? pay : null, stable: true, unstable_why: '', slot,
    to: fuse?.to ?? '', to_name: to?.name ?? fuse?.to ?? '', roller, dc, chance: passChance(parts.reduce((a, p) => a + p, 0), dc),
    ...(ext.targets[o.id] !== undefined ? { target: ext.targets[o.id] } : {}),
  }
  return { problems, quote }
}

/** 換的檢定加值（義體學，主角擲；不擲骰）。 */
function checkPartsOf(k: Kernel, state: GameState, roller: ActorId): number[] {
  return rollCheck(k.stats, state, { actor: roller, attr: SWAP_ATTR, skill: SWAP_SKILL, dc: 0, purpose: 'tuning.swap.preview', tags: ['tuning'] }).parts.map((p) => p.value)
}

/** 自然骰 1～20 各一次，成功或大成功（自然 20 一定過、自然 1 照總和算；同核心 computeDegree）的比例。 */
function passChance(bonus: number, dc: number): number {
  let ok = 0
  for (let n = 1; n <= 20; n++) if (n === 20 || n + bonus >= dc) ok++
  return ok / 20
}

export const removeProblems = (k: Kernel, state: GameState, o: RemoveOpts): string[] => planRemove(k, state, o).problems
export const removeBlock = (k: Kernel, state: GameState, o: RemoveOpts): string | null => planRemove(k, state, o).problems[0] ?? null
export const removeQuote = (k: Kernel, state: GameState, o: RemoveOpts): TuningQuote | null => planRemove(k, state, o).quote

/** 換成一般版：全部的原因、第一條、報價（M7-tuning-engine；DOC2-2）。 */
export const swapProblems = (k: Kernel, state: GameState, o: SwapOpts): string[] => planSwap(k, state, o).problems
export const swapBlock = (k: Kernel, state: GameState, o: SwapOpts): string | null => planSwap(k, state, o).problems[0] ?? null
export const swapQuote = (k: Kernel, state: GameState, o: SwapOpts): SwapQuote | null => planSwap(k, state, o).quote

/** 寫 actor.ext.tuning 的變更。 */
export const extChange = (actor: ActorId, ext: TuningExt): Change => ({ op: 'actor.ext', id: actor, key: EXT, value: writeExt(ext) }) as Change

/** 報告草稿的共用骨架：第一句是主句，其餘是補充。 */
export function tuningReport(state: GameState, action: string, actor: ActorId, changes: Change[], lines: string[], result: string, data: Record<string, unknown>): ReportDraft {
  return {
    kind: 'action', action, location: clone(state.location), actor, party: [],
    timeline: lines.map((text, i) => ({ layer: 'meat' as const, actor, text, tag: i === 0 ? action : 'tuning.note', ...(i === 0 ? { data } : {}) })),
    changes, outcome: { result, summary: lines.join('') }, narration: { results: lines },
  }
}

/**
 * 裝上（或換上）調校之後沉溺的下限可能變高（反面寫了 { stat: 'sink_floor', amount }：原型的「裝著時沉溺的下限 +2」；M7-small-5，dev/adr/0060 第四節）：
 * 把 changes 套在一份複製的狀態上算新的下限，沉溺不到就補一筆抬上去（和裝義體一樣，不算「上升」）。回傳要接在後面的變更與一句話（沒有是 null）。
 */
export function floorLiftAfter(k: Kernel, state: GameState, actor: ActorId, changes: Change[]): { changes: Change[]; line: string | null } {
  const sim = clone(state)
  k.changes.applyAll(sim, changes)
  const lift = sinkFloorLift(k, sim, actor)
  return { changes: lift, line: lift.length > 0 ? `${nameOfActor(state, actor)}的沉溺被它往下拉，到了新的底線。` : null }
}

/**
 * 裝一個調校。不成立丟 ActionBlocked。
 * 寫進狀態：付錢、調校放進第一個空槽、時間加 minutes。報告 tuning.install（outcome.result 是 stable 或 unstable）。
 */
export function installDraft(k: Kernel, state: GameState, o: InstallOpts): ReportDraft {
  const p = planInstall(k, state, o)
  if (p.problems.length > 0 || !p.quote) throw new ActionBlocked(p.problems[0] ?? '現在裝不了調校。')
  const q = p.quote
  const ext = readExt(state, q.actor, slotsOf(k))
  ext.slots[q.slot] = q.id
  if (q.target !== undefined) ext.targets[q.id] = q.target
  const changes: Change[] = []
  if (q.pay && q.price > 0) changes.push({ op: q.pay, delta: -q.price })
  changes.push(extChange(q.actor, ext), { op: 'time', minutes: q.minutes })
  const lines = [`${nameOfActor(state, q.actor)}在${q.facility}把「${q.name}」裝進了橋的調校槽${q.target !== undefined ? `，指定的人是${nameOfActor(state, q.target)}` : ''}。`]
  if (!q.stable) lines.push(`不過橋還沒有準備好（要${q.unstable_why}），這個調校裝得不穩，好的那一面現在發揮不出來。`)
  const floor = floorLiftAfter(k, state, q.actor, changes)
  changes.push(...floor.changes)
  if (floor.line) lines.push(floor.line)
  return tuningReport(state, INSTALL_ACTION, q.actor, changes, lines, q.stable ? 'stable' : 'unstable', { id: q.id, slot: q.slot, price: q.price, minutes: q.minutes, stable: q.stable, ...(q.target !== undefined ? { target: q.target } : {}) })
}

/** 拆一個調校。不成立丟 ActionBlocked。報告 tuning.remove。 */
export function removeDraft(k: Kernel, state: GameState, o: RemoveOpts): ReportDraft {
  const p = planRemove(k, state, o)
  if (p.problems.length > 0 || !p.quote) throw new ActionBlocked(p.problems[0] ?? '現在拆不了調校。')
  const q = p.quote
  const ext = readExt(state, q.actor, slotsOf(k))
  ext.slots[q.slot] = null
  delete ext.locked[q.id]
  delete ext.targets[q.id]
  const changes: Change[] = []
  if (q.pay && q.price > 0) changes.push({ op: q.pay, delta: -q.price })
  changes.push(extChange(q.actor, ext), { op: 'time', minutes: q.minutes })
  const lines = [`${nameOfActor(state, q.actor)}在${q.facility}把「${q.name}」從橋上拆了下來。`]
  return tuningReport(state, REMOVE_ACTION, q.actor, changes, lines, 'removed', { id: q.id, slot: q.slot, price: q.price, minutes: q.minutes })
}

/**
 * 把焊死的調校換成一般版（M7-tuning-engine，DOC-NL-2 DOC2-2）。不成立丟 ActionBlocked。
 * 付錢、花時間、主角擲義體學（骰子的用途 tuning.swap/<actor>/<id>，亂數往前一格）：過了在同一槽換成 to（鎖、焊死拿掉；to 要指定人而且原本有對象的沿用），
 * 沒過什麼都沒換。報告 tuning.swap（outcome.result 是 swapped 或 failed；timeline 第一拍帶這一次的檢定）。
 */
export function swapDraft(k: Kernel, state: GameState, o: SwapOpts): ReportDraft {
  const p = planSwap(k, state, o)
  if (p.problems.length > 0 || !p.quote) throw new ActionBlocked(p.problems[0] ?? '現在換不了調校。')
  const q = p.quote
  const roll: CheckRoll = rollCheck(k.stats, state, { actor: q.roller, attr: SWAP_ATTR, skill: SWAP_SKILL, dc: q.dc, purpose: `${SWAP_ACTION}/${q.actor}/${q.id}`, tags: ['tuning'] })
  const ok = roll.degree === 'success' || roll.degree === 'critical'
  const changes: Change[] = [{ op: 'rng', advance: 1 } as Change]
  if (q.pay && q.price > 0) changes.push({ op: q.pay, delta: -q.price })
  const lines: string[] = []
  const who = nameOfActor(state, q.actor)
  if (ok) {
    const ext = readExt(state, q.actor, slotsOf(k))
    const target = ext.targets[q.id]
    ext.slots[q.slot] = q.to
    delete ext.locked[q.id]
    delete ext.fused[q.id]
    delete ext.targets[q.id]
    if (target !== undefined && entryOf(k, q.to)?.target) ext.targets[q.to] = target
    changes.push(extChange(q.actor, ext))
    lines.push(`${nameOfActor(state, q.roller)}在${q.facility}把${who}橋上焊死的「${q.name}」解開，換成了「${q.to_name}」。`)
    const floor = floorLiftAfter(k, state, q.actor, changes)
    changes.push(...floor.changes)
    if (floor.line) lines.push(floor.line)
  } else {
    lines.push(`${nameOfActor(state, q.roller)}在${q.facility}試著把${who}橋上焊死的「${q.name}」解開，沒有成功，它還焊在那裡。`)
  }
  changes.push({ op: 'time', minutes: q.minutes })
  const draft = tuningReport(state, SWAP_ACTION, q.actor, changes, lines, ok ? 'swapped' : 'failed', { id: q.id, to: q.to, slot: q.slot, price: q.price, minutes: q.minutes, dc: q.dc, ok })
  draft.timeline.push({ layer: 'meat', actor: q.roller, text: `${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'tuning.roll', data: { degree: roll.degree } })
  return draft
}
