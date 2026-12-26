// 戰敗的流程（COMBAT_SYSTEM 8.3～8.5 節；ENEMIES 第 6 節；AI_TASKS 3.14 節只看流程；UI 4.1 節；dev/work/M2-defeat.md）：
//
//   打輸或投降 → 選一件事件與版本（choose.ts）→ 等待中的戰敗（state.ext.defeat）
//     演不演：always 直接開事件視窗；skippable 先問；never 不演。別的功能經 defeat.options 多給了選項（被贖回）時，不論哪一檔都先問。
//     演：把選到的那一版組成內嵌的事件（先照存檔規則改寫效果；body.ts），用報告的 launch 開（origin.by 是 defeat），
//         事件做完（activity.end）記下選了什麼與算不算委託失敗。
//     不演：每一段走第一個選項、有檢定的照擲，改寫之後一次結算（接受的時候）。
//   事件做完或跳過之後才可以三選一；重來與回到階段照舊（事件造成的改變跟著快照回去）。
//   接受 ＝ 一份帶 snapshot.drop 的 defeat.accept，組這一份時發 activity.end（kind defeat），回傳的變更、launch、rewind 併進去。
//
// 報告：defeat.pending（戰敗的開頭；還有別的路選得了時只寫輸了，開頭留到 defeat.view 或 defeat.accept）、defeat.view（選了要看）、defeat.skip（選了不看）、defeat.accept、defeat.option。
// 沒有事件視窗可用（沒有人登記活動 event）時照 M1：只列出結果，一律是不演。
// 不從戰鬥來的入口（entry.ts；dev/work/M5-defeat-entry.md）：等待中的戰敗帶 entry 欄位，沒有開打前的快照（接受、選項不帶 snapshot.drop）；
// 事件怎麼開、演不演、接受怎麼結算都和戰鬥打輸同一套（openPending、settleSkipped 兩邊共用）。

import type { ActivityEndReturn, Change, Effect, GameState, Kernel, Launch, Origin, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, REPORT_SELF, attachActivityEnd, clone, deriveRng, effectCtx, endActivity, isRecord, modeOf, originOfBattle, resolveFiltered, sinkUpChanges } from '../../core'
import type { BattleState } from '../../core'
import { CLIFFHANGER_SLOT } from './ai'
import { inlineEvent, playSkipped, possibleTakes, rewriteEffects } from './body'
import type { Rewrite } from './body'
import { angelBillOf, locatedEventOf, locatedOf, originEventOf, pick, placeFaction, winnersOf } from './choose'
import type { DefeatEventEntry, DefeatOption, DefeatStage, PendingDefeat, PlayedResult } from './model'
import { DISCONNECT_EVENT, ENTRY_ACTIVITY, EVENT_ACTIVITY, EXT, KIND, OWNER, STAGE_KIND, commissionNote, defeatOf, moneyLimit, stageOf } from './model'

// ---- 掛點（兩邊不互相 import：型別用 declare module 補在核心的掛點表上） ----

declare module '../../core' {
  interface HookMap {
    /** 戰敗在等玩家選的時候問一次：別的功能回傳它要多給的選項（保釋：被贖回） */
    'defeat.options': [{ state: GameState; pending: PendingDefeat }, DefeatOption[] | void]
    /**
     * 這一筆效果是不是拿走身上的裝備或義體（COMBAT_SYSTEM 8.3 節：被拆、被改的事件）。存檔規則「戰敗時拿走義體與裝備」關著時，
     * 回答 true 的效果從事件裡拿掉，其餘照常。誰註冊了這種效果誰回答（義體與裝備的功能）；沒有人回答就都不是。
     */
    'defeat.gear': [{ effect: Effect }, boolean | void]
    /** 同行的人（跟著主角一起被處置，NPC_SYSTEM 10.0）：回傳角色的 id。名冊回答；沒有人回答就沒有同行的。 */
    'defeat.companions': [{ state: GameState; pending: PendingDefeat }, string[] | void]
  }
}

/** 三選一要等它做完的內層活動（defeatView 的 inner）。 */
const INNER_KINDS: readonly string[] = [EVENT_ACTIVITY, 'scene']
const DROP: Change = { op: 'snapshot.drop', kind: 'battle' }
/**
 * 只在「這一場戰敗」裡有用的旗標（戰敗事件自己第一段立、第二段讀：劫囚的空檔、供出雇主）。開場與收尾都清掉（0ma，C4-047）：
 * 以前只立不清，下一場戰敗劫囚直接可用、簽約的選項整場消失。
 */
export const TEMP_FLAGS = ['rescue_window', 'sold_out_client'] as const
export const clearTemp = (state: Pick<GameState, 'flags'>, changes: readonly Change[] = []): Change[] =>
  // 只清真的立著的（狀態裡有，或這一份報告裡才立的）：沒立過就不多寫變更
  TEMP_FLAGS.filter((key) => state.flags[key] !== undefined || changes.some((c) => c.op === 'flag' && c.key === key))
    .map((key) => ({ op: 'flag', key, value: null }) as Change)
/** 戰敗結算時一起做的收尾：清掉等待中的戰敗與那一場的暫時旗標，戰鬥來的再丟開打前的快照（入口沒有）。 */
const closing = (state: GameState, pending: PendingDefeat, changes: readonly Change[]): Change[] => [extChange(null), ...clearTemp(state, changes), ...(pending.entry ? [] : [DROP])]
export const extChange = (value: PendingDefeat | null): Change => ({ op: 'ext', key: EXT, value: value as unknown as Record<string, unknown> | null })

// ---- 存檔規則的改寫 ----

/** entry 給了而且是天使急救的事件：新增的帳單乘所在區的帳單倍率（區的 mods.angel_bill；0kq-AN）。倍率 0（沒有急救）時天使事件本來不會被選（choose.ts）；副本硬指定到的照原價。 */
export function rewriteOf(k: Pick<Kernel, 'hooks' | 'content' | 'timeRules'>, state: Pick<GameState, 'money' | 'rules' | 'rng' | 'districts' | 'time' | 'location'>, entry?: Pick<DefeatEventEntry, 'angel'>): Rewrite {
  const bill = entry?.angel === true ? angelBillOf(k, state) || 1 : 1
  return {
    money: moneyLimit(state),
    gear: state.rules.defeatTakeGear ? null : (effect) => k.hooks.run('defeat.gear', { effect }).some((r) => r.result === true),
    ...(bill !== 1 ? { bill } : {}),
  }
}

// ---- 不演版的結算 ----

interface Settled {
  changes: Change[]
  lines: string[]
  timeline: TimelineBeat[]
  /** 事件的選項帶的旗標（不演的那一條路） */
  flags: string[]
  notes: string[]
  errors: string[]
}

/** 不演版：每一段走第一個選項，改寫之後一次結算。roll 是 false 時只做預覽（有檢定的不擲）。 */
export function settleSkipped(k: Kernel, state: GameState, entry: DefeatEventEntry, version: string, battle: string, roll: boolean): Settled {
  const play = playSkipped(k, state, entry, version, { roll, purpose: `defeat/${battle}/skip` })
  if (typeof play === 'string') return { changes: [], lines: [], timeline: [], flags: [], notes: [], errors: [`戰敗事件 ${entry.id} 的內文解不開：${play}`] }
  const res = k.effects.resolve(rewriteEffects(play.effects, rewriteOf(k, state, entry)), effectCtx(k, state, { source: 'builtin' }))
  const changes = [...res.changes, ...(play.rolls > 0 ? [{ op: 'rng', advance: 1 } as Change] : [])]
  return { changes, lines: res.lines, timeline: play.timeline, flags: play.flags, notes: play.notes, errors: res.errors }
}

/** 旗標蓋掉算不算委託失敗：照順序，no_fail 是不算、fail 是算。 */
export function failsAfter(base: boolean, flags: readonly string[]): boolean {
  let fails = base
  for (const f of flags) {
    if (f === 'no_fail') fails = false
    else if (f === 'fail') fails = true
  }
  return fails
}

// ---- 內海的戰敗 ----

/**
 * 這一場輸掉之後，我方有人被扣線了沒有（內海；netcombat 在分出結果的那一刻標：單位的 ext.net.tethered，並記一拍 tag tether、data.tethered）。
 * 只有打輸算（投降不扣線，N12）；兩個來源都認：單位上的標記，與這一場的紀錄裡 data.tethered 為 true 的那一拍。
 */
function tetheredOf(state: GameState, battle: BattleState, outcome: string): boolean {
  if (outcome !== 'lose') return false
  const marked = Object.values(battle.units).some((u) => u.side === 'ally' && isRecord(u.ext.net) && u.ext.net.tethered === true)
  if (marked) return true
  const steps = new Set(battle.steps)
  return state.reports.some((r) => steps.has(r.id) && r.timeline.some((b) => b.tag === 'tether' && isRecord(b.data) && b.data.tethered === true))
}

// ---- 打輸的那一刻：選事件，記下等待中的戰敗 ----

/** 戰鬥結束的處理（k.battle.onEnd）：全隊倒下或投降時，選一件事件與版本，寫下等待中的戰敗。 */
export function onBattleEnd(k: Kernel, state: GameState, battle: BattleState, outcome: string): { changes: Change[] } | undefined {
  if (outcome !== 'lose' && outcome !== 'surrender') {
    // 戰敗的事件裡的 fight（劫囚之類）打贏或脫離了：那一場戰敗已經被取代（新的戰鬥開打時把它開打前的快照丟掉了），等待中的紀錄不留
    const old = defeatOf(state)
    return old && old.battle !== battle.id ? { changes: [extChange(null), ...clearTemp(state)] } : undefined
  }
  // 熔斷的場地（battle.field.safe：迷宮館的比賽、之後的場館）：倒下沒有真的後果，不走戰敗事件、不留等著三選一的戰敗，只把開打前的快照丟掉；
  // 這一趟怎麼收（醒在館方的回復室）是開戰的那個功能的事（使用者 2026-11-24；M3 審查應修 7）
  // 例外：開戰的人帶 origin.ext.defeat_play（簾後館的落幕）：熔斷只管不加沉溺、不扣線，戰敗事件照演、照留等著三選一的戰敗
  if (battle.field.safe === true && battle.origin.ext?.defeat_play !== true) return { changes: [{ op: 'snapshot.drop', kind: 'battle' }] }
  const roll = deriveRng(state.rng, `defeat/${battle.id}`).next()
  const w = winnersOf(k, battle)
  const net = modeOf(k.content, battle.mode)?.layer === 'net'
  const located = net && locatedOf(battle)
  const tethered = net && tetheredOf(state, battle, outcome)
  // 被定位：用目標勢力（場地的 origin.faction）的現實預設；沒寫就看贏的那一方
  const faction = located ? (placeFaction(k, battle) ?? w.faction) : w.faction
  const event = originEventOf(battle)
  const locatedEvent = located ? locatedEventOf(battle) : undefined
  // 斷線（M7-engine-followups-5 U11）：贏的人寫的全是斷線、副本沒有自訂事件、不是被定位：不選事件，接受時照斷線結算
  if (w.disconnect && event === undefined && !located) {
    const view = state.rules.defeatView
    const value: PendingDefeat = {
      event: DISCONNECT_EVENT, version: 'default', ...(faction !== undefined ? { faction } : {}), outcome, fails_commission: false,
      lines: disconnectLines(w.disconnect), choices: ['accept', 'retry', 'stage'], view, skipped: true, battle: battle.id, stage: 'played', tier: 'enemy',
      origin: originOfBattle(battle.origin.ext), disconnect: clone(w.disconnect), ...(net ? { net: true, tethered, located } : {}),
    }
    return { changes: [...clearTemp(state), extChange(value)] }
  }
  const r = pick(k, state, {
    roll, ...(faction !== undefined ? { faction } : {}), ...(event !== undefined ? { event } : {}), enemies: w.enemies, winners: w.foes ?? [],
    ...(net ? { net: true } : {}), ...(located ? { located: true } : {}), ...(locatedEvent !== undefined ? { locatedEvent } : {}),
  })
  // 沒有任何可用的戰敗事件：沒有後果可以接受，這一場就這樣定案——不留等待中的戰敗，開打前的快照也丟掉
  // （核心在打輸時把它留著等玩家三選一；留著而沒有人接受，之後什麼事都做不了）
  if (!r) return { changes: [{ op: 'snapshot.drop', kind: 'battle' }] }
  const s = settleSkipped(k, state, r.entry, r.version, battle.id, false)
  const view = state.rules.defeatView
  // 兩段的戰敗：選到的那一個寫了 then，接受之後再演
  const then = r.tier === 'enemy' && r.from !== undefined ? w.then?.[r.from] : undefined
  // 種類 stage（簾後館的落幕）：事件視窗不開，內文與效果走「不演」的結算；它的主線場景是接受之後由簾後館自己開的補演（可以喊停）
  const skipped = !k.activity.get(EVENT_ACTIVITY) || view === 'never' || r.entry.kind === STAGE_KIND
  const value: PendingDefeat = {
    event: r.entry.id, version: r.version, ...(faction !== undefined ? { faction } : {}), outcome,
    fails_commission: r.entry.fails_commission, lines: s.errors.length > 0 ? [] : [...s.lines, ...s.notes], choices: ['accept', 'retry', 'stage'],
    view, skipped, battle: battle.id, stage: skipped ? 'played' : 'ask', tier: r.tier, origin: originOfBattle(battle.origin.ext),
    ...(net ? { net: true, tethered, located } : {}), ...(then !== undefined ? { then } : {}), cash0: state.money.cash,
  }
  return { changes: [...clearTemp(state), extChange(value)] }
}

/** 斷線的那幾行（接受的話會怎樣）。 */
function disconnectLines(d: NonNullable<PendingDefeat['disconnect']>): string[] {
  const sink = Array.isArray(d.sink) ? `${d.sink[0]}～${d.sink[1]}` : d.sink !== undefined ? String(d.sink) : null
  return ['你被斷線，踢出了內海。', ...(sink ? [`沉溺暴漲（+${sink}）。`] : []), ...(d.deposit ? ['被強制斷線：租來的接入艙，押金不退（用自己的接入艙就沒有這一項）。'] : [])]
}

/** 斷線的沉溺：範圍照這一場的骰值（同一個狀態同一個數）。 */
function disconnectSink(state: GameState, pending: PendingDefeat): number {
  const s = pending.disconnect?.sink
  if (s === undefined) return 0
  if (!Array.isArray(s)) return s
  const r = deriveRng(state.rng, `defeat/${pending.battle}/sink`).next()
  return s[0] + Math.floor(r * (s[1] - s[0] + 1))
}

// ---- 開事件視窗 ----

interface Launched {
  launch: Launch
}

/** 組出要開的事件並先試一次（純函式、不改狀態）：開得成回傳 launch，開不成回傳原因（句子）。 */
function tryLaunch(k: Kernel, state: GameState, pending: PendingDefeat): Launched | { why: string } {
  const entry = k.content.get<DefeatEventEntry>(KIND, pending.event)
  if (!entry) return { why: `戰敗事件 ${pending.event} 不在內容裡` }
  // setup.name：戰敗事件不在事件的內容裡，素材的紀錄用它當標題（和掃橋、打工的升階同一個寫法）
  const origin: Origin = { by: OWNER, ref: pending.battle, ext: { event: pending.event, ...(entry.name ? { setup: { name: entry.name } } : {}) } }
  // ai_open: false：戰敗的開頭已經由散文槽 defeat_cliffhanger 寫了，戰敗事件的 event.open 不再宣告 event_open（M7-ai-wiring-a）
  const setup = { inline: inlineEvent(entry, pending.version, rewriteOf(k, state, entry)), version: pending.version, ai_open: false }
  try {
    k.activity.start(k, state, EVENT_ACTIVITY, clone(setup), clone(origin))
  } catch (e) {
    if (e instanceof ActionBlocked) return { why: e.reason }
    throw e
  }
  return { launch: { kind: EVENT_ACTIVITY, setup, origin } }
}

/** 戰敗事件開不起來時寫給玩家的一行（0ik③；原因是資料或內部的事，不露出來）：這一次只列出結果，後面的三選一照常。 */
export const NOT_PLAYABLE_LINE = '這一次戰敗事件演不起來，只列出結果；下面的選項照常可以選。'

const draft = (state: GameState, action: string, summary: string, result: string, changes: Change[], more: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'event', action, location: clone(state.location), party: [], timeline: [], changes, outcome: { result, summary }, ...more,
})

/** 投降的那一句：投降是全隊的事，隊上有別人就寫「你們」（長局 L10：按投降的是隊友，畫面寫「你投降了」）。 */
const surrenderText = (state: Pick<GameState, 'party' | 'pc'>): string => (state.party.some((id) => id !== state.pc) ? '你們投降了。' : '你投降了。')

/** 選到的那一版的開頭（資料寫的靜態字）。版本沒寫 text 的（只換登場角色）用 default 的開頭（ADR 0056 1.1）。 */
function openingOf(k: Pick<Kernel, 'content'>, pending: PendingDefeat): string {
  const entry = k.content.get<DefeatEventEntry>(KIND, pending.event)
  const v = entry?.versions[pending.version] ?? entry?.versions.default
  return v?.text ?? entry?.versions.default?.text ?? '你輸了。'
}

/**
 * 戰敗開頭的那一份報告草稿：defeat.pending（敘事加上接受的話會發生什麼）。
 * 還有別的路選得了（掛點 defeat.options：被贖回……）時只寫輸了，開頭與後果先不寫（held）：走那條路的話事件沒有發生過，不能留在紀錄與記憶裡。
 * always 而且沒有別的選項時帶 launch：事件視窗自己開起來；開不起來就改成只列出結果（不能讓這一步整個回滾）。
 * 回傳草稿與之後的等待中的戰敗（開起來是 playing、開不起來是 skipped；沒有改就是原本那一份）：戰鬥那一條等它改了才寫變更，入口一定要寫。
 */
export function openPending(k: Kernel, state: GameState, pending: PendingDefeat): { out: ReportDraft; next: PendingDefeat } {
  const options = optionsFor(k, state, pending)
  if (options.some((o) => o.blocks.length === 0)) {
    return { out: draft(state, 'defeat.pending', pending.outcome === 'surrender' ? surrenderText(state) : '你輸了。', 'defeat', []), next: { ...pending, held: true } }
  }
  // 投降的人沒有倒下：先寫「你投降了」，再接開頭（開頭本身不寫誰倒下；r53 甲 3）
  const opening = `${pending.outcome === 'surrender' ? surrenderText(state) : ''}${openingOf(k, pending)}`
  let lines = pending.lines
  // texts：前半段由 AI 寫（散文槽 defeat_cliffhanger；戰鬥打輸與入口兩條都走這裡）；結果那幾行（narration.results）永遠不動
  const out = draft(state, 'defeat.pending', opening, 'defeat', [], { narration: { results: lines }, texts: [{ slot: CLIFFHANGER_SLOT, ref: REPORT_SELF }] })
  let next = pending
  if (!pending.skipped && stageOf(pending) === 'ask' && pending.view === 'always' && options.length === 0) {
    const t = tryLaunch(k, state, pending)
    if ('launch' in t) {
      next = { ...pending, stage: 'playing' }
      out.launch = [t.launch]
    } else {
      // 技術原因（t.why）是給開發者看的，不寫進玩家看的結果行（0ik③）；玩家看到的只有「演不起來、只列結果」，結果照樣可以接受
      lines = [...lines, NOT_PLAYABLE_LINE]
      next = { ...pending, skipped: true, stage: 'played', lines }
      out.narration = { results: lines }
    }
  }
  return { out, next }
}

/**
 * 打輸的報告（battle.end）之後接著提交的報告：defeat.pending（敘事加上接受的話會發生什麼）。
 * always 而且沒有別的選項時，同一份帶 launch：事件視窗自己開起來；開不起來就改成只列出結果（不能讓這一步整個回滾）。
 */
export function afterBattleEnd(k: Kernel, state: GameState): ReportDraft | undefined {
  const pending = defeatOf(state)
  if (!pending) return undefined
  const { out, next } = openPending(k, state, pending)
  if (next !== pending) out.changes.push(extChange(next))
  return out
}

/** 選了要看戰敗事件（先問的時候）：事件視窗開起來。 */
export function watchDefeat(k: Kernel, state: GameState): ReportDraft {
  const pending = defeatOf(state)
  if (!pending) throw new Error('沒有等待中的戰敗。')
  if (pending.skipped) throw new ActionBlocked('這一次不演戰敗事件（存檔規則設成不看，或事件演不了），只列出結果。')
  if (stageOf(pending) !== 'ask') throw new ActionBlocked(stageOf(pending) === 'playing' ? '戰敗事件已經在演了。' : '戰敗事件已經看過了。')
  const t = tryLaunch(k, state, pending)
  // 開不起來不卡住玩家：改成只列出結果（和 openPending 一樣），三選一照常
  if (!('launch' in t)) {
    const lines = [...pending.lines, NOT_PLAYABLE_LINE]
    return draft(state, 'defeat.skip', '戰敗事件演不起來，直接看結果。', 'skip', [extChange({ ...pending, skipped: true, stage: 'played', lines })], { narration: { results: pending.held ? [NOT_PLAYABLE_LINE] : lines } })
  }
  const { held, ...rest } = pending
  // 開頭先前沒寫（held）的在這裡寫，AI 也在這一份寫開頭；result 用 defeat，和 defeat.pending 的那一份一樣認
  return draft(state, 'defeat.view', held ? openingOf(k, pending) : '你選擇看完戰敗事件。', held ? 'defeat' : 'view', [extChange({ ...rest, stage: 'playing' })], {
    launch: [t.launch], ...(held ? { texts: [{ slot: CLIFFHANGER_SLOT, ref: REPORT_SELF }] } : {}),
  })
}

/** 選了不看戰敗事件（存檔規則是「可以跳過」時）：照「不演」結算，等玩家三選一。 */
export function skipDefeat(_k: Kernel, state: GameState): ReportDraft {
  const pending = defeatOf(state)
  if (!pending) throw new Error('沒有等待中的戰敗。')
  if (pending.view !== 'skippable') throw new ActionBlocked(pending.view === 'always' ? '存檔規則設成一律要看戰敗事件。' : '存檔規則設成不看戰敗事件，這一次本來就只列出結果。')
  if (pending.skipped || stageOf(pending) !== 'ask') throw new ActionBlocked('現在不用決定要不要看戰敗事件。')
  return draft(state, 'defeat.skip', '你選擇不看戰敗事件，直接看結果。', 'skip', [extChange({ ...pending, skipped: true, stage: 'played' })], { narration: { results: pending.held ? [] : pending.lines } })
}

// ---- 戰敗事件 chain 到另一件戰敗事件（M7-small-5；dev/adr/0060 第三節） ----

/**
 * 掛點 director.chain_target 的回答：有等待中的戰敗、id 是戰敗事件時，把那一件組成內嵌的事件交給事件視窗（和戰敗開的第一件同一套改寫：扣錢上限、拿裝備的規則）。
 * 那一件用到被關掉的標籤時沿著它的 fallback 找；都開不了照原本那一件交回去（事件視窗照篩選寫原因、不開）。版本由事件視窗照前一件的版本挑。
 */
export function chainTargetAnswer(k: Kernel, state: GameState, id: string, version: string | undefined): { inline: Record<string, unknown> } | undefined {
  const pending = defeatOf(state)
  const entry = k.content.get<DefeatEventEntry>(KIND, id)
  if (!pending || !entry) return undefined
  const usable = resolveFiltered(state.rules, entry, (x) => k.content.get<DefeatEventEntry>(KIND, x)) ?? entry
  return { inline: inlineEvent(usable, version ?? pending.version, rewriteOf(k, state, usable)) }
}

// ---- 事件做完：記下選了什麼與算不算委託失敗 ----

/**
 * 事件視窗做完（掛點 activity.end，kind event）：origin.by 是 defeat 的是我們開的那一件；
 * origin.by 是 director、origin.ext.caller 是 defeat 的是它 chain 帶出來的第二件（事件視窗不會把第二件交回原本的人，所以這裡認它）。
 */
export function onEventEnd(state: GameState, origin: Origin, result: Record<string, unknown>): ActivityEndReturn | undefined {
  const mine = origin.by === OWNER
  const chained = origin.by === 'director' && origin.ext?.caller === OWNER
  if (!mine && !chained) return undefined
  const pending = defeatOf(state)
  const ref = mine ? origin.ref : origin.ext?.caller_ref
  if (!pending || ref !== pending.battle) return undefined
  const flags = Array.isArray(result.flags) ? result.flags.filter((f): f is string => typeof f === 'string') : []
  const option = typeof result.option === 'string' ? result.option : 'done'
  const played: PlayedResult = mine
    ? { option, flags, ...(typeof result.degree === 'string' ? { degree: result.degree } : {}) }
    : { option: pending.played?.option ?? option, flags: [...(pending.played?.flags ?? []), ...flags], ...(pending.played?.degree !== undefined ? { degree: pending.played.degree } : {}), chained: option }
  const next: PendingDefeat = { ...pending, stage: 'played', fails_commission: failsAfter(pending.fails_commission, flags), played }
  return { changes: [extChange(next)] }
}

// ---- 別的功能多給的選項 ----

/** 這一份等待中的戰敗現在多出來哪些選項（入口開頭還沒寫進狀態時也問得了）；事件已經真的演過了（它的效果已經發生）是空的。 */
function optionsFor(k: Pick<Kernel, 'hooks'>, state: GameState, pending: PendingDefeat): DefeatOption[] {
  if (pending.played && !pending.skipped) return []
  return k.hooks.run('defeat.options', { state, pending }).flatMap((r) => r.result)
}

/** 等待中的戰敗現在多出來哪些選項（接受、重來、回到這個階段開始時以外的）；沒有等待中的戰敗、或事件已經真的演過了（它的效果已經發生）是空的。 */
export function defeatOptions(k: Pick<Kernel, 'hooks'>, state: GameState): DefeatOption[] {
  const pending = defeatOf(state)
  return pending ? optionsFor(k, state, pending) : []
}

const dropDraft = (): ReportDraft => ({ changes: [DROP] }) as unknown as ReportDraft

/** 同行的人的名字（掛點 defeat.companions 回答）。 */
export function companionNames(k: Pick<Kernel, 'hooks'>, state: GameState, pending: PendingDefeat): string[] {
  const ids = [...new Set(k.hooks.run('defeat.companions', { state, pending }).flatMap((r) => r.result))]
  return ids.map((id) => state.actors[id]?.name ?? id)
}

/** 同行的人寫進結果的一行（他們跟著主角一起被處置）。 */
function companionLine(k: Pick<Kernel, 'hooks'>, state: GameState, pending: PendingDefeat): string[] {
  const names = companionNames(k, state, pending)
  return names.length > 0 ? [`同行的${names.join('、')}跟著你一起被處置。`] : []
}

/** 現在接受的話被什麼擋著（完整的句子）；可以接受是 null。 */
function acceptBlock(k: Kernel, state: GameState, pending: PendingDefeat): string | null {
  if (stageOf(pending) === 'ask' && !pending.skipped) return pending.view === 'skippable' ? '先決定要不要看戰敗事件。' : '戰敗事件要先看完，才能接受結果。'
  return k.activity.blockOf(state, 'commit:defeat.accept', dropDraft())
}

/** 選多出來的一個選項：套它的變更、跳過事件的內容，戰敗就這樣結算。選項不存在或現在選不了，丟錯（訊息是原因）。 */
export function chooseDefeatOption(k: Kernel, state: GameState, id: string): ReportDraft {
  const pending = defeatOf(state)
  if (!pending) throw new Error('沒有等待中的戰敗。')
  const option = defeatOptions(k, state).find((o) => o.id === id)
  if (!option) throw new Error(`戰敗現在沒有「${id}」這個選項。`)
  if (option.blocks.length) throw new Error(option.blocks.join(''))
  const block = k.activity.blockOf(state, 'commit:defeat.option', dropDraft())
  if (block) throw new ActionBlocked(block)
  const end = endActivity(k, {
    state, kind: 'defeat', id: pending.battle, origin: pending.origin ?? { by: 'core' }, outcome: 'accept',
    result: { battle: pending.battle, event: pending.event, kind: kindOf(k, pending), version: pending.version, fails_commission: pending.fails_commission, option: option.id, ...netResult(pending), ...entryResult(pending) },
  })
  const lines = [...option.lines, ...end.lines]
  // 紀錄頁只畫摘要與變更列，不畫 results：發起的人多做的事（贖回後治傷……）接在摘要後面（r56）
  const summary = pending.fails_commission ? option.summary : `${option.summary}${end.lines.join('')}`
  return attachActivityEnd(draft(state, 'defeat.option', summary, option.id, [...option.changes, ...end.changes, ...closing(state, pending, [...option.changes, ...end.changes])], { narration: { results: lines } }), end)
}

/** 內海的戰敗多交回去的三個欄位（現實的不帶，結果照舊）：發起的人（netrun）照這個收一趟。 */
const netResult = (p: PendingDefeat): Record<string, unknown> => (p.net ? { net: true, tethered: p.tethered === true, located: p.located === true } : {})

/** 入口來的戰敗多交回去的一個欄位（戰鬥來的不帶，結果照舊）。 */
export const entryResult = (p: PendingDefeat): Record<string, unknown> => (p.entry ? { entry: { reason: p.entry.reason, who: p.entry.who, ...(p.entry.where !== undefined ? { where: p.entry.where } : {}) } } : {})

const kindOf = (k: Pick<Kernel, 'content'>, pending: PendingDefeat): string => k.content.get<DefeatEventEntry>(KIND, pending.event)?.kind ?? 'generic'

// ---- 接受 ----

/**
 * 接受結果：一份帶 snapshot.drop 的 defeat.accept。事件演過了就沒有別的效果要結算（事件的每個選項當時已經套了）；
 * 不演（設定、選了不看、事件開不起來）就照「不演」結算：每一段走第一個選項、有檢定的照擲、效果改寫之後一次結算。
 * 組這一份時發 activity.end（kind defeat、outcome accept）：result 是 { battle, event, kind, fails_commission, option }，
 * origin 是那一場戰鬥的發起人（battle.origin.ext）；處理函式回傳的 changes、lines、launch、rewind 併進這一份。
 * 事件還沒做完、場景還在進行、還沒決定看不看時丟 ActionBlocked（原因寫成一句話）。
 */
export function acceptDefeat(k: Kernel, state: GameState): ReportDraft {
  const pending = defeatOf(state)
  if (!pending) throw new Error('沒有等待中的戰敗。')
  const block = acceptBlock(k, state, pending)
  if (block) throw new ActionBlocked(block)
  if (pending.disconnect) return acceptDisconnect(k, state, pending)
  // 事件不在這份內容裡了（存檔之後拿掉了世界包；v0.1.7 SD-3）：沒有效果可以結算，照樣接受得了，不然三選一剩下的路都走不掉時會卡住
  const entry = k.content.get<DefeatEventEntry>(KIND, pending.event)
  const played = pending.played && !pending.skipped ? pending.played : undefined
  let changes: Change[] = []
  let lines: string[] = []
  let timeline: TimelineBeat[] = []
  let flags: string[] = []
  if (!played && !entry) lines = [`這一次的戰敗事件「${pending.event}」在這份內容裡找不到了，沒有結果可以結算。`]
  else if (!played && entry) {
    const s = settleSkipped(k, state, entry, pending.version, pending.battle, true)
    if (s.errors.length) throw new Error(`戰敗事件 ${pending.event} 的效果有問題：${s.errors.join('；')}`)
    changes = s.changes
    lines = [...s.lines, ...s.notes]
    timeline = s.timeline
    flags = s.flags
  }
  const fails = played ? pending.fails_commission : failsAfter(pending.fails_commission, flags)
  const end = endActivity(k, {
    state, kind: 'defeat', id: pending.battle, origin: pending.origin ?? { by: 'core' }, outcome: 'accept',
    result: { battle: pending.battle, event: pending.event, kind: kindOf(k, pending), version: pending.version, fails_commission: fails, option: played ? played.option : 'skip', ...netResult(pending), ...entryResult(pending) },
  })
  const results = [...lines, ...companionLine(k, state, pending), ...end.lines]
  // 兩段的第二段：接受之後開戰敗入口演 then（origin 是戰敗自己：發起的人只收第一段）
  const thenLaunch: Launch[] = pending.then !== undefined ? [{
    kind: ENTRY_ACTIVITY, setup: { reason: 'defeat_then', event: pending.then, ...(pending.faction !== undefined ? { faction: pending.faction } : {}) },
    origin: { by: OWNER, ref: pending.battle, ext: { then_of: pending.event } },
  }] : []
  const out: ReportDraft = {
    kind: 'event', action: 'defeat.accept', location: clone(state.location), party: [], timeline,
    changes: [...changes, ...end.changes, ...closing(state, pending, [...changes, ...end.changes])],
    outcome: { result: 'accepted', summary: `${pending.held ? `${openingOf(k, pending)}\n` : ''}你接受了這個結果。${commissionNote(pending.origin, fails)}` },
    narration: { results },
    ...(thenLaunch.length ? { launch: thenLaunch } : {}),
  }
  return attachActivityEnd(out, end)
}

/** 接受斷線：沒有事件，沉溺照 sink 加；activity.end 的 result 帶 disconnect: true（deposit: true 有才帶），kind 是 disconnect。 */
function acceptDisconnect(k: Kernel, state: GameState, pending: PendingDefeat): ReportDraft {
  const sink = disconnectSink(state, pending)
  const changes = sink > 0 && state.pc ? sinkUpChanges(k, state, state.pc, sink) : []
  const end = endActivity(k, {
    state, kind: 'defeat', id: pending.battle, origin: pending.origin ?? { by: 'core' }, outcome: 'accept',
    result: {
      battle: pending.battle, event: DISCONNECT_EVENT, kind: DISCONNECT_EVENT, version: pending.version, fails_commission: false, option: 'skip',
      disconnect: true, ...(pending.disconnect?.deposit ? { deposit: true } : {}), ...(sink > 0 ? { sink } : {}), ...netResult(pending), ...entryResult(pending),
    },
  })
  const out: ReportDraft = {
    kind: 'event', action: 'defeat.accept', location: clone(state.location), party: [], timeline: [],
    changes: [...changes, ...end.changes, ...closing(state, pending, [...changes, ...end.changes])],
    outcome: { result: 'accepted', summary: '你被斷線了。' },
    narration: { results: [...pending.lines, ...end.lines] },
  }
  return attachActivityEnd(out, end)
}

// ---- 入口來的戰敗：重來與回到階段（沒有戰鬥的快照，回到發起的人指定的快照） ----

const hasSnapshot = (state: Pick<GameState, 'snapshots'>, kind: string): boolean => state.snapshots.some((x) => x.kind === kind)

/** 入口來的戰敗現在不能「重來這一場」的原因（完整的一句）；做得了是 null。 */
function entryRetryWhy(state: GameState, pending: PendingDefeat): string | null {
  const kind = pending.entry?.retry
  if (kind === undefined) return '這一次沒有可以重來的那一場。'
  return hasSnapshot(state, kind) ? null : '這一場開戰前沒有留快照，不能重來。'
}

/** 入口來的戰敗現在不能「回到這個階段開始時」的原因；沒有階段的快照就退而用「重來」的那一種（等於重來這一場）。 */
function entryStageWhy(state: GameState, pending: PendingDefeat): string | null {
  if (hasSnapshot(state, 'stage')) return null
  const kind = pending.entry?.retry
  return kind !== undefined && hasSnapshot(state, kind) ? null : '這個階段開始時沒有留快照，不能回去。'
}

function rewindReport(state: GameState, action: string, kind: string, summary: string, fresh: boolean): ReportDraft {
  return {
    kind: 'event', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', text: summary, tag: action, data: { kind } }], changes: [],
    outcome: { result: 'rewound', summary }, rewind: { kind, summary, ...(fresh ? { fresh: true } : {}) },
    narration: { results: [summary] },
  }
}

function entryPending(state: GameState): PendingDefeat {
  const pending = defeatOf(state)
  if (!pending) throw new Error('沒有等待中的戰敗。')
  if (!pending.entry) throw new ActionBlocked('這一場戰敗是戰鬥打輸的：重來與回到階段走 Game.retryBattle、Game.rewindToStage。')
  return pending
}

/**
 * 入口來的戰敗，選「重來這一場」：回到發起的人指定的快照（entry.retry；輿論面是 opinion），回去之後骰子換一批（fresh）。
 * 回去之後這一段還沒開，由發起的人或介面再開一次（輿論面：副本的 replay）。沒有那種快照丟 ActionBlocked。
 */
export function retryDefeat(_k: Kernel, state: GameState): ReportDraft {
  const pending = entryPending(state)
  const why = entryRetryWhy(state, pending)
  if (why) throw new ActionBlocked(why)
  return rewindReport(state, 'defeat.retry', pending.entry!.retry!, '你回到這一場開打之前。剛才那一切像一段太真的預演。', true)
}

/** 入口來的戰敗，選「回到這個階段開始時」：回到階段開始的快照；沒有就退而用重來的那一種（骰子換一批）。 */
export function stageDefeat(_k: Kernel, state: GameState): ReportDraft {
  const pending = entryPending(state)
  const why = entryStageWhy(state, pending)
  if (why) throw new ActionBlocked(why)
  const stage = hasSnapshot(state, 'stage')
  return rewindReport(state, 'defeat.stage', stage ? 'stage' : pending.entry!.retry!, '你回到這個階段開始的時候。', !stage)
}

// ---- 給畫面的檢視 ----

export interface DefeatChoice {
  /** 和哪一個選擇是同一件事（副本以外的「回到階段」等於 retry；畫面不重複放） */
  same_as?: 'retry'
  /** watch、skip、accept、retry、stage，或別的功能多給的選項的 id */
  id: string
  name: string
  can: boolean
  /** 現在選不了的原因（完整的句子）；選得了是 null */
  why: string | null
  /** 說明（選項才有） */
  desc?: string
}

export interface DefeatViewInfo {
  battle: string
  outcome: 'lose' | 'surrender'
  step: DefeatStage
  setting: 'always' | 'skippable' | 'never'
  /** 走不演版 */
  skipped: boolean
  event: { id: string; name: string; kind: string; version: string; adult: boolean; tier: string | null; angel: boolean }
  /** 不從戰鬥來的入口（沒有戰鬥）：誰、為什麼、在哪裡；戰鬥來的是 null。重來與回到階段走 retryDefeat／stageDefeat，不走 Game.retryBattle／rewindToStage */
  entry: { reason: string; who: string; where: string | null } | null
  /** 這一場是內海的戰鬥 */
  net: boolean
  /** 內海：被扣線（意識留在網內）；現實的戰鬥一定是 false */
  tethered: boolean
  /** 內海：是被定位而結束的 */
  located: boolean
  /** 事件視窗或場景之類進行中的活動（等它做完才能三選一）；沒有是 null */
  inner: { kind: string; id: string; label: string } | null
  choices: DefeatChoice[]
  /** 接受的話會怎樣 */
  accept: { fails_commission: boolean; money_max: number; gear_taken: boolean; lines: string[]; companions: string[] }
  played: PlayedResult | null
}

/**
 * 接受之後最多會被拿多少錢、會不會拿走裝備：規則上限（moneyLimit、defeatTakeGear）與這一次的事件版本「真的有寫會拿」取小的（0ik⑩）。
 * 事件沒有扣現金的結果就是 0；沒有拿裝備與義體的結果就是不會。看不準（事件接另一件、數字不是整數）才照規則上限寫。
 */
function takesOf(k: Kernel, state: GameState, pending: PendingDefeat, entry: DefeatEventEntry | undefined): { money_max: number; gear_taken: boolean } {
  if (pending.disconnect) return { money_max: 0, gear_taken: false }
  // 事件演過之後（選項已經立刻生效）接受不會再拿：不能還寫「最多拿」；演的途中已經被拿走的從上限扣掉（2026-12 0in）
  if (pending.cash0 !== undefined && stageOf(pending) === 'played' && !pending.skipped) return { money_max: 0, gear_taken: false }
  const base = pending.cash0 !== undefined ? moneyLimit({ money: { ...state.money, cash: pending.cash0 }, rules: state.rules }) : moneyLimit(state)
  const taken = pending.cash0 !== undefined ? Math.max(0, pending.cash0 - state.money.cash) : 0
  const limit = Math.max(0, base - taken)
  const rules = { money_max: limit, gear_taken: state.rules.defeatTakeGear }
  if (!entry) return rules
  const t = possibleTakes(entry, pending.version, (effect) => k.hooks.run('defeat.gear', { effect }).some((r) => r.result === true))
  if (!t) return rules
  return { money_max: Math.max(0, Math.min(limit, t.money - taken)), gear_taken: state.rules.defeatTakeGear && t.gear }
}

/** 現在在哪一步、哪一件事件與版本、能做的選擇與原因、接受的話會怎樣。沒有等待中的戰敗是 null。 */
export function defeatView(k: Kernel, state: GameState): DefeatViewInfo | null {
  const pending = defeatOf(state)
  if (!pending) return null
  const entry = k.content.get<DefeatEventEntry>(KIND, pending.event)
  const stage = stageOf(pending)
  // 等它做完才能三選一的活動：事件視窗與場景（外面包著的委託副本、直播之類不算：它們一直開著，不能讓 step 永遠是 playing）
  const inner = k.activity.active(state).find((a) => INNER_KINDS.includes(a.kind)) ?? null
  const innerBlock = inner ? k.activity.blockOf(state, 'commit:defeat.option', dropDraft()) : null
  const watchWhy = pending.skipped ? '這一次不演戰敗事件（存檔規則設成不看，或事件演不了），只列出結果。' : stage === 'playing' ? '戰敗事件已經在演了。' : stage === 'played' ? '戰敗事件已經看過了。' : null
  const skipWhy = pending.view === 'always' ? '存檔規則設成一律要看戰敗事件。' : pending.view === 'never' ? '存檔規則設成不看戰敗事件，這一次本來就只列出結果。' : stage !== 'ask' || pending.skipped ? '現在不用決定要不要看戰敗事件。' : null
  const acceptWhy = acceptBlock(k, state, pending)
  // 入口來的沒有戰鬥的快照：重來與回到階段看發起的人指定的快照（entryRetryWhy、entryStageWhy）；戰鬥來的永遠可以（Game.retryBattle、rewindToStage）
  const retryWhy = pending.entry ? entryRetryWhy(state, pending) : null
  const stageWhy = pending.entry ? entryStageWhy(state, pending) : null
  const choices: DefeatChoice[] = [
    { id: 'watch', name: '看戰敗事件', can: watchWhy === null, why: watchWhy },
    { id: 'skip', name: '不看，直接看結果', can: skipWhy === null, why: skipWhy },
    { id: 'accept', name: '接受結果', can: acceptWhy === null, why: acceptWhy },
    ...defeatOptions(k, state).map((o): DefeatChoice => {
      const why = o.blocks.length > 0 ? o.blocks.join('') : innerBlock
      return { id: o.id, name: o.name, can: why === null, why, desc: o.desc }
    }),
    { id: 'retry', name: pending.entry ? '重來這一場' : '重來這場戰鬥', can: retryWhy === null, why: retryWhy },
    { id: 'stage', name: '回到這個階段開始時', can: stageWhy === null, why: stageWhy },
  ]
  // 沒有階段的快照（副本以外的戰鬥）：「回到這個階段開始時」等於重來，標出來讓畫面只放一顆（0ls）
  const stageChoice = choices.find((c) => c.id === 'stage')
  if (stageChoice?.can && !hasSnapshot(state, 'stage')) stageChoice.same_as = 'retry'
  const played = pending.played && !pending.skipped
  return {
    battle: pending.battle, outcome: pending.outcome, step: inner && stage === 'played' ? 'playing' : stage, setting: pending.view, skipped: pending.skipped,
    event: { id: pending.event, name: entry?.name ?? (pending.disconnect ? '斷線' : pending.event), kind: entry?.kind ?? (pending.disconnect ? DISCONNECT_EVENT : 'generic'), version: pending.version, adult: entry?.adult === true, tier: pending.tier ?? null, angel: entry?.angel === true },
    entry: pending.entry ? { reason: pending.entry.reason, who: pending.entry.who, where: pending.entry.where ?? null } : null,
    net: pending.net === true, tethered: pending.tethered === true, located: pending.located === true,
    inner, choices,
    accept: {
      // 斷線（acceptDisconnect）不拿現金、不拿裝備：後果列照實寫「不會被拿」（0ih）
      fails_commission: pending.fails_commission, ...takesOf(k, state, pending, entry),
      lines: played ? [] : pending.lines, companions: companionNames(k, state, pending),
    },
    played: pending.played ?? null,
  }
}
