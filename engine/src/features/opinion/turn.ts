// 玩家的動作與回合的流程：佔領（opinion.capture）、結束回合（opinion.turn：對手的回合與下一回合的城市事件、抽牌都在這一份）、
// 輪流先手（使用者 2026-12-26；v0.1.8 G1）：單數回合你先手、雙數回合對手先手。所以結束單數回合時，對手接連做這一回合的後手與下一回合的先手；結束雙數回合時對手已經動過，直接換回合。
// 回應收買（opinion.bribe）、認輸（opinion.concede）、結算（opinion.end；發 activity.end）。
// 一方的格子被清空、或最後一回合雙方都動完，戰役標成結束（turn: 'ended'，result 算好），要玩家按「結算」（opinion.end）才交回活動；
// 認輸與收下收買是玩家自己的決定，直接結算。

import type { ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, attachActivityEnd, endActivity, foldBeats, foldKey } from '../../core'
import { applicableDefMods, cellsOwnedBy, planCapture } from './board'
import { LOST_CHOICE_TEXT, warBlock } from './cards'
import { consequences } from './after'
import { acceptedChanges } from './bribe'
import { beginTurn, reservables } from './fx'
import { checkOnce, foePlanOf, foeTurn } from './foe'
import type { FoePlan } from './foe'
import { LINE_SLOT } from './ai'
import type { Cell, Outcome } from './model'
import { ACTIVITY, FACE_ACTIVITY, BRIBE_ACTION, CAPTURE_ACTION, CELLS, CELL_NAME, CONCEDE_ACTION, END_ACTION, TURN_ACTION, firstIn, isCell, opinionRules, readWar } from './model'
import { modsOf } from './mods'
import { Run, credOf, resultPlain, resultText } from './run'

// ---- 佔領 ----

export interface CaptureInput {
  cell: string
}

export function captureBlockOf(k: Kernel, state: GameState, input: CaptureInput): string | null {
  const war = readWar(state)
  const b = warBlock(war)
  if (b) return b
  const w = war!
  if (!isCell(input.cell)) return `「${input.cell}」不是格子的 id（${CELLS.join('、')}）。`
  const r = planCapture(w, input.cell, opinionRules(k), { cred: credOf(k, state) })
  return 'why' in r ? r.why : k.activity.blockOf(state, `commit:${CAPTURE_ACTION}`)
}

export function captureDraft(k: Kernel, state: GameState, input: CaptureInput): ReportDraft {
  const block = captureBlockOf(k, state, input)
  if (block) throw new ActionBlocked(block)
  const run = new Run(k, state, readWar(state), `capture/${input.cell}`)
  const w = run.w
  const cell = input.cell as Cell
  const was = w.cells[cell].owner
  const r = planCapture(w, cell, run.rules, run.env)
  if ('why' in r) throw new ActionBlocked(r.why)
  const def = r.plan.def
  // 用掉的次數與加減：下一次的 def_mod 拿掉、這一次佔的是原本那一次還是多佔的、每場第一次佔沒人的格子、某一格只算一次的加減
  const spent = applicableDefMods(w, cell).filter((i) => w.defmods[i]!.scope === 'next')
  w.defmods = w.defmods.filter((_, i) => !spent.includes(i))
  if (r.plan.slot !== 'base') w.xcap.splice(r.plan.slot, 1)
  if (was === null && modsOf(w, 'def_first_empty', run.env).length > 0) w.moves_used['war:first_empty'] = (w.moves_used['war:first_empty'] ?? 0) + 1
  if (modsOf(w, 'def_cell', run.env).some((m) => m.cell === cell && m.once === true)) w.moves_used[`war:def_cell:${cell}`] = (w.moves_used[`war:def_cell:${cell}`] ?? 0) + 1
  w.voice.you -= def
  w.cells[cell] = { owner: 'you' }
  w.captured++
  // 對手的 when 看的計數（M7-engine-followups-5 AC5 (a)）：這一回合佔了幾格、其中從它手上搶的幾格
  w.moves_used['turn:you_captured'] = (w.moves_used['turn:you_captured'] ?? 0) + 1
  if (was === 'foe') w.moves_used['turn:you_took'] = (w.moves_used['turn:you_took'] ?? 0) + 1
  run.note(`你${was === 'foe' ? '從對手手上搶下' : '佔領'}「${CELL_NAME[cell]}」（花聲量 ${def}，${w.topic.scores[cell] + (w.bonus[cell] ?? 0)} 分；聲量剩 ${w.voice.you}）。`, {
    tag: 'opinion.capture', data: { cell, def, from: was, voice: w.voice.you }, plain: was === 'foe' ? '你從對手手上搶下了一格。' : '你佔下了一格。',
  })
  let result = 'captured'
  if (cellsOwnedBy(w, 'foe').length === 0) {
    run.finish('wipe')
    result = 'ended'
  }
  return run.draft(CAPTURE_ACTION, result, run.beats.map((b) => b.text).join(''))
}

// ---- 結束回合 ----

export interface EndTurnInput {
  /** 預留給反應的編輯點（reservables 列出的 key）：有 cost 的反應從這回合沒用完的編輯點扣 */
  reserve?: string[]
  /**
   * 對手這一回合的計畫（M5-ai-media；判讀 pr_move 預先問來的 { actions, capture }）：沒給（AI 關著）就是性格表。
   * 計畫只是建議：每一步仍由程式驗花費、次數與條件，不合的那一步改照性格表（foe.ts 的 FoePlan）；形狀不對的欄位當沒有。
   */
  foe_plan?: { actions?: string[]; capture?: string[] }
}

export function endTurnBlock(k: Kernel, state: GameState, input: EndTurnInput = {}): string | null {
  const war = readWar(state)
  const b = warBlock(war)
  if (b) return b
  if (input.reserve !== undefined && input.reserve.length > 0) {
    const run = new Run(k, state, war, 'turn')
    const left = reservables(run)
    const seen = new Set<string>()
    for (const key of input.reserve) {
      const r = left.find((x) => x.key === key)
      if (!r) return `沒有這個可以預留的反應「${key}」。`
      if (seen.has(key)) return `「${r.name}」只能預留一次。`
      seen.add(key)
    }
    // 一個一個扣：兩個反應不能共用同一點編輯點
    const seats = run.w.desk.map((s) => ({ ...s }))
    for (const key of input.reserve) {
      const r = left.find((x) => x.key === key)!
      if (r.reason && !r.can) return r.reason
      const seat = seats.find((s) => s.actor === r.seat && s.ep >= r.cost) ?? seats.find((s) => s.ep >= r.cost)
      if (!seat) return `編輯點不夠：「${r.name}」要預留 ${r.cost} 點，剩下的不夠了。`
      seat.ep -= r.cost
    }
  }
  return k.activity.blockOf(state, `commit:${TURN_ACTION}`)
}

/**
 * 這一回合過的時間（分鐘；使用者 2026-12-16：每回合 120 分鐘，六回合半天；原本照一個時段 4 小時定 240，使用者改 120）：規則表 opinion_rule.round_minutes。
 * 委託副本進行中回 0：副本的時間照階段算（COMMISSIONS 6.2 節）；直播的時段裡也回 0：時間照開播時選的時數算（和成人場景同一個做法，scene 的 sceneMinutes）。
 */
export function roundMinutes(run: Run): number {
  if (run.k.activity.active(run.state).some((a) => a.kind === 'commission' || a.kind === 'live')) return 0
  return run.rules.round_minutes
}

/** 對手的回合一開始停下來等你回應的：開價收買、找上門（回 null 是沒有停） */
type Stop = 'bribe_offer' | 'visit' | null

/**
 * 輪到對手：先看每場一次的（條件成立就停下來等回應，回應完由 foeActs 接著做），沒有就做完整個回合往下走。
 */
function foePhase(run: Run, plan: FoePlan | null): Stop {
  const { k, w } = run
  const once = checkOnce(run)
  if (once && once.rule.do === 'bribe') {
    w.pending = 'bribe'
    w.offer = once.price!
    w.foe_state.bribes++
    run.note(`對手開價收買：C$${w.offer.toLocaleString('en-US')}，條件是你撤稿。收下，戰役就算你敗；回絕，照常打下去。`, {
      tag: 'opinion.foe.bribe', data: { price: w.offer, times: w.foe_state.bribes }, plain: '對手開出了價碼，要你收手。',
    })
    return 'bribe_offer'
  }
  if (once && once.rule.do === 'visit') {
    w.pending = 'visit'
    w.foe_state.visited = true
    run.note(`對手找上門了：${foeName(k, w.foe.faction)}往編輯台去。`, { tag: 'opinion.foe.visit', data: { squad: once.rule.squad ?? null }, plain: '對手的人找上門來了。' })
    return 'visit'
  }
  return foeActs(run, plan)
}

/**
 * 對手把這一回合做完，往下走到輪到你、停下來等回應、或分出勝負：
 * 它先手的回合做完就輪到你；它後手的回合做完，這一回合結束，下一回合換它先手就接著動（同一份計畫）。
 */
export function foeActs(run: Run, plan: FoePlan | null = null): Stop {
  foeTurn(run, plan)
  if (run.w.turn === 'ended') {
    passTime(run)
    return null
  }
  return firstIn(run.w) === 'foe' ? null : nextRound(run, plan)
}

/** 雙方都動過了：這一回合結束。最後一回合就結算，不然開下一回合；對手先手的接著動。 */
function nextRound(run: Run, plan: FoePlan | null): Stop {
  const w = run.w
  passTime(run)
  if (w.round >= w.rounds) {
    run.finish('rounds')
    return null
  }
  w.round++
  beginTurn(run)
  return w.first === 'foe' ? foePhase(run, plan) : null
}

/** 這一回合過的時間（一回合一次，在它結束的時候算；中途分出勝負也算打過這一回合）。 */
function passTime(run: Run): void {
  const w = run.w
  const minutes = roundMinutes(run)
  if (minutes > 0) {
    const slot = run.slotName()   // 時間推進之前的這一刻（這一回合開始的時段）
    run.changes.push({ op: 'time', minutes })
    run.note(`第 ${w.round} 回合${slot ? `・${slot}` : ''}結束，過了 ${minutes} 分鐘。`, { tag: 'opinion.time', data: { round: w.round, minutes }, plain: `${minutes} 分鐘過去了。` })
  }
}

/** 對手這一份報告裡動過的話，請 AI 寫它的一句說法（文字槽 pr_line；寫進 foe_state.line，AI 關著就沒有這一句）。 */
const lineOf = (run: Run): Pick<ReportDraft, 'texts'> => (run.foeActed === null ? {} : { texts: [{ slot: LINE_SLOT, ref: `${run.w.id}#${run.foeActed}` }] })

export function endTurnDraft(k: Kernel, state: GameState, input: EndTurnInput = {}): ReportDraft {
  const block = endTurnBlock(k, state, input)
  if (block) throw new ActionBlocked(block)
  const run = new Run(k, state, readWar(state), 'turn')
  const w = run.w
  run.note(`你結束了第 ${w.round} 回合。`, { tag: 'opinion.end_turn', data: { round: w.round } })
  // 預留編輯點給有 cost 的反應（從這回合沒用完的編輯點扣；預留了沒發動就白白浪費）
  for (const key of input.reserve ?? []) {
    const r = reservables(run).find((x) => x.key === key)!
    const seat = w.desk.find((s) => s.actor === r.seat && s.ep >= r.cost) ?? w.desk.find((s) => s.ep >= r.cost)!
    seat.ep -= r.cost
    w.reserved.push({ key, seat: seat.actor, cost: r.cost })
    run.note(`你替「${r.name}」預留了 ${r.cost} 點編輯點。`, { tag: 'opinion.reserve', data: { key, cost: r.cost, seat: seat.actor }, plain: `你替「${r.name}」留了一手。` })
  }
  const plan = foePlanOf(input.foe_plan)
  // 對手這一回合動過了（它先手）：直接換下一回合；還沒動就輪到它
  const stop = w.foe_done ? nextRound(run, plan) : foePhase(run, plan)
  return { ...run.draft(TURN_ACTION, stop ?? (w.turn === 'ended' ? 'ended' : 'turn'), run.beats.map((b) => b.text).join('')), ...lineOf(run) }
}

/** 找上門的是誰：對手勢力的人（squad 是資料的代號，沒有名字，只留在 data 裡）。 */
function foeName(k: Pick<Kernel, 'content'>, faction: string | undefined): string {
  const f = faction !== undefined && k.content.hasKind('faction') ? k.content.get<ContentEntry & { name?: string; short?: string }>('faction', faction) : undefined
  const name = f?.short ?? f?.name
  return name ? `${name}的人` : '一隊人'
}

// ---- 收買的回應 ----

export interface BribeInput {
  accept: boolean
}

export function bribeBlock(k: Kernel, state: GameState): string | null {
  const w = readWar(state)
  if (!w) return '現在沒有輿論戰。'
  if (w.pending !== 'bribe') return '現在沒有人開價收買。'
  return k.activity.blockOf(state, `commit:${BRIBE_ACTION}`)
}

export function bribeDraft(k: Kernel, state: GameState, input: BribeInput): ReportDraft {
  const block = bribeBlock(k, state)
  if (block) throw new ActionBlocked(block)
  const run = new Run(k, state, readWar(state), 'bribe')
  const w = run.w
  const price = w.offer ?? 0
  if (input.accept) {
    // 錢進帳、公信力掉、委託副本裡委託人的好感也掉（V36）；委託副本多記一筆帳，回到快照之後這幾筆還在（bribe.ts）
    const got = acceptedChanges(run, price)
    run.changes.push(...got.changes)
    run.note(`你收下了 C$${price.toLocaleString('en-US')}${got.line ? `（${got.line}）` : ''}。`, {
      tag: 'opinion.bribe', data: { accept: true, price, cred: got.cred, favor: got.favor }, plain: '你收下了對手的錢。',
    })
    run.finish('bribe', price)
    return closeDraft(run, BRIBE_ACTION)
  }
  delete w.pending
  delete w.offer
  // 拒絕過幾次（對手的 when 的 bribe_refused；M7-engine-followups-5 AC5 (a)）
  w.foe_state.refused = (w.foe_state.refused ?? 0) + 1
  run.note(`你回絕了 C$${price.toLocaleString('en-US')}。`, { tag: 'opinion.bribe', data: { accept: false, price }, plain: '你回絕了對手的價碼。' })
  const stop = foeActs(run)
  return { ...run.draft(BRIBE_ACTION, stop ?? (w.turn === 'ended' ? 'ended' : 'declined'), run.beats.map((b) => b.text).join('')), ...lineOf(run) }
}

// ---- 認輸、結算 ----

export function concedeBlock(k: Kernel, state: GameState): string | null {
  const w = readWar(state)
  if (!w) return '現在沒有輿論戰。'
  if (w.pending === 'lost') return LOST_CHOICE_TEXT
  if (w.turn === 'ended') return '這場輿論戰已經分出勝負了，先結算。'
  return k.activity.blockOf(state, `commit:${CONCEDE_ACTION}`)
}

export function concedeDraft(k: Kernel, state: GameState): ReportDraft {
  const block = concedeBlock(k, state)
  if (block) throw new ActionBlocked(block)
  const run = new Run(k, state, readWar(state), 'concede')
  run.note('你認輸了。', { tag: 'opinion.concede', plain: '你認輸了。' })
  run.finish('concede')
  // 委託副本決定性的一場：認輸也算沒贏，先不交回，等玩家三選一（V37）
  if (run.w.pending === 'lost') return run.draft(CONCEDE_ACTION, 'lost_choice', run.beats.map((b) => b.text).join(''))
  return closeDraft(run, CONCEDE_ACTION)
}

export function settleBlock(k: Kernel, state: GameState): string | null {
  const w = readWar(state)
  if (!w) return '現在沒有輿論戰。'
  if (w.pending === 'lost') return LOST_CHOICE_TEXT
  if (w.turn !== 'ended') return '這場輿論戰還沒分出勝負。'
  return k.activity.blockOf(state, `commit:${END_ACTION}`)
}

export function settleDraft(k: Kernel, state: GameState): ReportDraft {
  const block = settleBlock(k, state)
  if (block) throw new ActionBlocked(block)
  const run = new Run(k, state, readWar(state), 'end')
  return closeDraft(run, END_ACTION)
}

/**
 * 結算：發 activity.end（kind opinion；face 模式是 face.opinion），後果由聽的人加；戰役清掉。
 * o.outcome：交回的結果蓋掉棋盤上的（委託副本決定性的一場平手或敗、玩家選了「接受結果」：交回 lost；棋盤上的結果記在 result.board）。
 */
export function closeDraft(run: Run, action: string, o: { outcome?: Outcome } = {}): ReportDraft {
  const w = run.w
  const board = w.result!.outcome
  const outcome = o.outcome ?? board
  // 交回的結果和棋盤上的不同（接受平手或敗）：後果照交回的那一級算，棋盤上的記在 result.board
  if (outcome !== board) w.result = { ...w.result!, outcome }
  const r = w.result!
  const cells = Object.fromEntries(CELLS.map((c) => [c, w.cells[c].owner]))
  const payload = {
    topic: w.topic.id, kind: w.topic.kind, side: w.topic.side, you: r.you, foe: r.foe, cells, rounds: w.round, grade: w.grade, faction: w.foe.faction ?? null,
    by: r.by, mode: w.mode, foe_id: w.foe.id, strength: w.foe.strength, target_held: r.target_held, ...(r.bribed !== undefined ? { bribed: r.bribed } : {}),
    ...(r.captured ? { captured: true } : {}), ...(r.outsourced ? { outsourced: { ...r.outsourced } } : {}), ...(outcome !== board ? { board } : {}),
    // 委託副本的輿論面：副本照這幾欄對到那一個階段（M5-commission-opinion）
    ...(w.face ? { decisive: w.face.decisive, stage: w.face.stage, commission: w.face.commission } : {}),
    brought: w.brought.map((b) => b.ref), desk: w.desk.map((s) => s.actor),
  }
  const end = endActivity(run.k, { state: run.state, kind: w.mode === 'face' ? FACE_ACTIVITY : ACTIVITY, id: w.id, origin: w.origin, outcome, result: payload })
  run.changes.push(...end.changes)
  for (const line of end.lines) run.note(line.replace(/。?$/, '。'), { plain: line })
  // 結算的後果：目標勢力的聲望與敵對值、訂閱與公信力、佔著的格子的加成、議題的 on_end、戰役外的效果（一次交給 k.effects）
  const after = consequences(run, end.changes)
  run.changes.push(...after.changes)
  if (after.lines.length > 0 || after.effects.length > 0) {
    run.note(`後果：${after.lines.map((l) => l.replace(/。+$/, '')).join('；')}。`, { tag: 'opinion.after', data: { effects: after.effects, ...(after.skipped.length > 0 ? { skipped: after.skipped } : {}) }, plain: '這場輿論戰的餘波傳開了。' })
  }
  let tail = ''
  if (action === END_ACTION) {
    // 分出勝負的那一刻已經寫過同一句結果（收進這份報告前面的那幾步，標記是 fold）：不再寫第二次（0jd）；只留給敘事的白話
    const text = resultText(r, w)
    if (foldBeats(run.state, foldKey('opinion', w.id)).some((b) => b.text === text)) { run.plain.push(resultPlain(r)); tail = text } // 摘要的最後仍是結果那一句
    else run.note(text, { tag: 'opinion.end', data: { outcome }, plain: resultPlain(r) })
  }
  // 摘要：沒有收進前面的結果句時就是每一拍接起來；收進了的（tail）摘要不再接「後果：…」那一拍（結算卡的「後果」清單已經寫了；0ji），只留其他的拍與結果句
  const summary = tail ? run.beats.filter((b) => !b.text.startsWith('後果：')).map((b) => b.text).join('') + tail : run.beats.map((b) => b.text).join('')
  const d = run.draft(action, outcome, summary, { war: null })
  return attachActivityEnd(d, end)
}
