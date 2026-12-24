// L6 功能 wreck 的暗礁的通路（CYBERSPACE 8.4 節；最小版只有貼牆：3 段、每段 DC 16、船的等級 IV～V）。
//
// 活動 reef（order 55）：在潛入裡、站在網內帶 reef: true 的街區（資料）開始；進行中只能做過礁的事（放行清單 REEF_ALLOW）。
// 每一段：隊上挑一個人擲介面、潛行或意志（三選一）對 DC，另一個人協助 +協助的加值；成功就過去；失敗擲一次事件 d6（reef_rule.events 的六列，照固定亂數），
// 處理完照樣過去。處理是二選一（付錢或打一場、交一件東西或打一場）時停在視窗裡，選了才往下。打一場是 launch 戰鬥（內海、不能脫離）。
// 水道搬家：時間 +1 小時、水道圖作廢。三段走完：去程 → launch netrun（沉船帶：setup.region 照 wreck_rule.region、reach: 'wall'、ship: 'nameless'、追蹤度起點 40、層四）；
// 回程（back: true）：DC −2、身上有大件 +2，走完才算把大件帶出去。
// 最後一段的事件若是打一場：打贏之後才收尾（passage.fin）；打輸（戰敗被接受）整趟作廢。
//
// 報告（kind netrun）：reef.start（開始）、reef.leg（一段）、reef.event（碰上事件、處理）、reef.done（走完）。

import type { ActivityEndReturn, ActorId, Change, ContentEntry, GameState, Kernel, Launch, Origin, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, deriveRng, formatAmount, countItem, entryWho } from '../../core'
import { ATTR_NAME, REEF_ATTRS, passed, rollEvent, rollReef, beatOf } from './check'
import type { ReefAttr } from './check'
import type { Passage, ReefChoice, ReefEvent, ReefRules, Ship, WreckRules, WreckState } from './model'
import { ACTIONS, ACT_DIVE, ACT_NETRUN, ACT_REEF, BLOCK_KIND, ORIGIN_BY, chartValid, isInt, nowOf, partyIds, readWreck, reefRules, wreckChange, wreckRules } from './model'
import { draftOf, resolveEffects, rngStep } from './util'

/** 過礁進行中放行的 doing 前綴：這個功能自己的報告、戰鬥與戰鬥結束的結算、事件、戰敗的選擇、自由行動；開網內的一趟與開戰（過完了接著開）。 */
export const REEF_ALLOW: readonly string[] = [
  'commit:reef.', 'commit:wreck.', 'netrun.start', 'battle.', 'commit:battle.', 'chain:battle_end', 'battle.retry', 'event.start', 'commit:event.', 'commit:defeat.', 'scene.start', 'commit:scene.', 'chain:free_action',
]

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 這個人的名字串。 */
const names = (state: GameState, ids: readonly ActorId[]): string => ids.map((id) => entryWho(state, id)).join('、')

/** 身上有幾件這一趟撈到的大件（記著的 id 而且背包裡還有）。 */
export function carriedBig(state: GameState, w: WreckState = readWreck(state)): string[] {
  const left = new Map<string, number>()
  const out: string[] = []
  for (const id of w.big) {
    const have = (left.get(id) ?? countItem(state.inventory, id)) - 1
    if (have < 0) continue
    left.set(id, have)
    out.push(id)
  }
  return out
}

/** 現在這一段的 DC：基本的 DC，回程 −2（back_dc）。身上有大件不加 DC（大件不限制；使用者 2026-12-04 裁決，規則欄位 big_dc 已拿掉）。 */
export function legDc(k: Kernel, state: GameState, p: Passage, rules: ReefRules = reefRules(k)): number {
  const base = rules.reach.wall.dc
  if (!p.back) return base
  void state
  return base + rules.back_dc
}

/** 站的街區是暗礁的水道口嗎（街區的資料帶 reef: true）。 */
export function inReefBlock(k: Pick<Kernel, 'content'>, state: GameState): boolean {
  const block = state.location.block
  if (!block || !k.content.hasKind(BLOCK_KIND)) return false
  return k.content.get<ContentEntry & { reef?: unknown }>(BLOCK_KIND, block)?.reef === true
}

// ---- 開始 ----

/** 現在開不開得了過礁（去程；回程是這個功能自己開的）：回傳原因，能是 null。 */
export function reefStartBlock(k: Kernel, state: GameState, o: { back?: boolean } = {}): string | null {
  const active = k.activity.active(state)
  if (state.battle) return '正在戰鬥，先把這一場打完。'
  if (active.some((a) => a.kind === ACT_REEF)) return '你已經在過礁了。'
  if (active.some((a) => a.kind === ACT_NETRUN)) return '你已經在網內的一趟裡了。'
  if (!active.some((a) => a.kind === ACT_DIVE)) return '要在潛入中才能過礁：先從接入點潛進內海。'
  if (o.back) return null
  if (!inReefBlock(k, state)) return '要站在暗礁的水道口才能過礁。'
  if (!chartValid(state)) return '要一張有效的水道圖。'
  return null
}

/** 活動 reef 的 start：setup { back?: boolean, grade?: number }。回程只收這個功能自己開的（origin.by 是 wreck）。 */
export function startReef(k: Kernel, state: GameState, setup: unknown, origin: Origin): ReportDraft[] {
  const s = isRecord(setup) ? setup : {}
  const back = s.back === true
  if (back && origin.by !== ORIGIN_BY) throw new ActionBlocked('回程只能從沉船帶的錨點或入口走。')
  const block = reefStartBlock(k, state, { back })
  if (block) throw new ActionBlocked(block)
  const rules = reefRules(k)
  const reach = rules.reach.wall
  const w = readWreck(state)
  const id = `reef${nowOf(state)}${back ? 'b' : 'f'}`
  const [lo, hi] = reach.grade
  const grade = back && isInt(s.grade) ? s.grade : deriveRng(state.rng, `reef/${id}/grade`).int(lo, hi)
  w.passage = { id, back, legs: reach.legs, leg: 0, grade }
  const lines = back
    ? [`你們從沉船帶折回暗礁，要把撈到的東西帶回去：${reach.legs} 段水道，每一段 DC ${reach.dc + rules.back_dc}。`]
    : [`你們照著水道圖找到了貼牆的水道口：${reach.legs} 段水道，每一段 DC ${reach.dc}，水道的盡頭是 ${grade} 級的船。`]
  return [draftOf(state, ACTIONS.start, back ? 'start_back' : 'start', lines[0]!, [wreckChange(w), rngStep], { lines })]
}

// ---- 一段 ----

/** 現在擲不擲得了一段；能是 null。 */
export function legBlock(_k: Kernel, state: GameState): string | null {
  const p = readWreck(state).passage
  if (!p) return '現在沒有在過礁。'
  if (state.battle) return '正在戰鬥，先把這一場打完。'
  if (p.event) return '眼前有事要先處理。'
  if (p.fin) return '最後一段的事還沒了：先把戰鬥打完。'
  return null
}

export interface LegOpts {
  /** 擲的人 */
  actor: ActorId
  attr: ReefAttr
  /** 協助的人（另一個人；+assist） */
  assist?: ActorId
}

/** 一段的結局（內部）：要加的變更、句子、拍、接著要開的活動，以及這一段有沒有把整條路走完。 */
export interface Step {
  changes: Change[]
  lines: string[]
  beats: TimelineBeat[]
  launch: Launch[]
  event: boolean
  done: boolean
}

const newStep = (): Step => ({ changes: [], lines: [], beats: [], launch: [], event: false, done: false })

/** 這個事件現在能選的處理（做不到的先拿掉）。 */
function feasible(state: GameState, ev: ReefEvent, p: Passage, w: WreckState, options: readonly ReefChoice[]): ReefChoice[] {
  return options.filter((o) => {
    if (o === 'fight') return !!ev.fight
    if (o === 'pay') return !!ev.pay && (payCost(state, ev, p) === 0 || state.money.cash >= payCost(state, ev, p))
    return w.haul.some((id) => countItem(state.inventory, id) > 0)
  })
}

/** 付錢的費用：每一級多少現金；隊上有人沉溺到 free_sink 以上免費。 */
export function payCost(state: GameState, ev: ReefEvent, p: Pick<Passage, 'grade'>): number {
  if (!ev.pay) return 0
  const free = ev.pay.free_sink
  if (free !== undefined && partyIds(state).some((id) => (state.actors[id]?.sink ?? 0) >= free)) return 0
  return ev.pay.per_grade * p.grade
}

/** 處理選好了的辦法：付錢、交東西、打一場。回傳這一步的變更與句子（w 就地改）。 */
function applyChoice(k: Kernel, state: GameState, w: WreckState, p: Passage, ev: ReefEvent, choice: ReefChoice, item: string | undefined, step: Step): void {
  if (choice === 'pay') {
    const cost = payCost(state, ev, p)
    if (cost > 0) step.changes.push({ op: 'cash', delta: -cost })
    step.lines.push(cost > 0 ? `付了 ${formatAmount(cost)} 現金，水道放行了。` : '沉溺夠深的人不用付錢，水道放行了。')
  } else if (choice === 'give_item') {
    const id = item ?? w.haul.find((h) => countItem(state.inventory, h) > 0)
    if (!id || !w.haul.includes(id) || countItem(state.inventory, id) < 1) throw new ActionBlocked('要交的東西不在這一趟撈到的東西裡。')
    step.changes.push({ op: 'item', id, qty: -1 })
    w.haul.splice(w.haul.indexOf(id), 1)
    const bi = w.big.indexOf(id)
    if (bi >= 0) w.big.splice(bi, 1)
    step.lines.push(`交出了${String(k.content.get('item', id)?.name ?? id)}，水道放行了。`)
  } else {
    const fight = ev.fight!
    const grade = fight.grade ?? p.grade
    step.launch.push({
      kind: 'battle',
      setup: {
        mode: 'net', grade, allies: partyIds(state).map((id) => ({ from: 'actor', id })),
        foes: fight.foes.map((f) => ({ ...(f.grade === undefined ? { grade } : {}), ...JSON.parse(JSON.stringify(f)) as Record<string, unknown> })),
        origin: { escapable: false, place: `暗礁的水道・${ev.name}` },
      },
      origin: { by: ORIGIN_BY, ref: 'reef', ext: { reef: { passage: p.id } } },
    })
    step.lines.push(`${ev.name}：只有打一場了。`)
  }
}

/** 把這一段走完之後往下：還有下一段、或整條路走完（去程開沉船帶；回程把大件帶出去）。 */
function advance(k: Kernel, state: GameState, w: WreckState, p: Passage, step: Step): void {
  p.leg += 1
  if (p.leg < p.legs) {
    step.lines.push(`第 ${p.leg} 段過了，還有 ${p.legs - p.leg} 段。`)
    w.passage = p
    return
  }
  // 最後一段的事是打一場：打贏了才收尾
  if (step.launch.some((l) => l.kind === 'battle')) {
    p.fin = true
    w.passage = p
    return
  }
  finish(k, state, w, p, step)
}

/** 整條路走完。 */
export function finish(k: Kernel, state: GameState, w: WreckState, p: Passage, step: Step): void {
  delete w.passage
  step.done = true
  if (p.back) {
    w.big = []
    w.haul = []
    step.lines.push('走完回程，回到了暗礁，撈到的東西都帶出來了。')
    return
  }
  const rules = reefRules(k)
  const wr = wreckRules(k)
  const seed = deriveRng(state.rng, `wreck/${p.id}/seed`).int(1, 2_000_000_000)
  const ship: Ship = { seed, grade: p.grade, trace: rules.reach.wall.trace, pending: true, used: [] }
  w.ship = ship
  step.lines.push(`三段水道走完了。眼前是一艘 ${p.grade} 級的船：${wr.ship.name}。`)
  step.launch.push({ kind: ACT_NETRUN, setup: netrunSetup(wr, ship), origin: { by: ORIGIN_BY, ref: 'nameless' } })
}

/** 沉船帶的設定（交給活動 netrun 的 setup）：整筆區放在 setup.region、層的名字、每層的密度（人節點只放在最後一層：接縫）、起點的追蹤度、固定亂數。 */
export function netrunSetup(wr: WreckRules, ship: Pick<Ship, 'seed' | 'grade' | 'trace'>): Record<string, unknown> {
  const layers = wr.ship.layers
  const region: Record<string, unknown> = { ...JSON.parse(JSON.stringify(wr.region)) as Record<string, unknown> }
  if (region.archive_table === undefined) {
    // 殘骸 d6：第 6 列（船上特有的）重擲，所以只在前五列裡抽、各一份權重
    region.archive_table = wr.ship.debris.slice(0, 5).map((r) => ({ weight: 1, name: r.name, give: JSON.parse(JSON.stringify(r.give)) as unknown[] }))
  }
  return {
    region, grade: ship.grade, seed: ship.seed, trace: ship.trace, layers: [...layers],
    layer_counts: layers.map((_, i) => ({ person: i === layers.length - 1 ? [1, 1] : [0, 0] })),
    reach: 'wall', ship: 'nameless',
  }
}

/** 擲一段：成功過去；失敗擲事件，處理完照樣過去。不成立丟 ActionBlocked。 */
export function legDraft(k: Kernel, state: GameState, o: LegOpts): ReportDraft {
  const block = legBlock(k, state)
  if (block) throw new ActionBlocked(block)
  const w = readWreck(state)
  const p = w.passage!
  const party = partyIds(state)
  if (!party.includes(o.actor)) throw new ActionBlocked('擲的人要在隊伍裡。')
  if (!(REEF_ATTRS as readonly string[]).includes(o.attr)) throw new ActionBlocked('每一段只能擲介面、潛行或意志。')
  if (o.assist !== undefined && (!party.includes(o.assist) || o.assist === o.actor)) throw new ActionBlocked('協助的人要是隊伍裡的另一個人。')
  const rules = reefRules(k)
  const dc = legDc(k, state, p, rules)
  const situation = o.assist !== undefined ? [{ label: '協助', value: rules.assist, source: 'situation' as const }] : []
  const roll = rollReef(k, state, o.actor, o.attr, dc, `reef/${p.id}/${p.leg}/${o.actor}`, situation)
  const step = newStep()
  step.beats.push(beatOf(k, state, o.actor, `擲${ATTR_NAME[o.attr]}${o.assist !== undefined ? `（${entryWho(state, o.assist)}協助）` : ''}`, roll))
  const legNo = p.leg + 1
  if (passed(roll)) {
    step.lines.push(`第 ${legNo} 段：${entryWho(state, o.actor)}帶著隊伍穿過了水道。`)
    advance(k, state, w, p, step)
  } else {
    step.lines.push(`第 ${legNo} 段：沒有穿過去，水道裡出了事。`)
    runEvent(k, state, w, p, rules, step)
  }
  return legReport(state, w, p, step, [wreckChange(w), rngStep])
}

function legReport(state: GameState, w: WreckState, p: Passage, step: Step, changes: Change[]): ReportDraft {
  const action = step.done ? ACTIONS.done : step.event ? ACTIONS.event : ACTIONS.leg
  const summary = step.lines.join('')
  const result = step.done ? (p.back ? 'out' : 'in') : step.event ? (w.passage?.event ? 'choose' : 'event') : 'pass'
  return draftOf(state, action, result, summary, [...changes.filter((c) => !(c.op === 'ext' && c.key === 'wreck')), ...step.changes, wreckChange(w)], {
    lines: step.lines, timeline: step.beats, ...(step.launch.length ? { launch: step.launch } : {}),
  })
}

/** 失敗的那一段擲事件、處理。 */
function runEvent(k: Kernel, state: GameState, w: WreckState, p: Passage, rules: ReefRules, step: Step): void {
  const d = deriveRng(state.rng, `reef/${p.id}/${p.leg}/event`).int(1, 6)
  const ev = rules.events[d - 1]!
  step.event = true
  step.lines.push(`${ev.name}（${d}）：${ev.text ?? ''}`)
  const gradeDc = (wreckRules(k).region.dc as number[] | undefined)?.[p.grade - 1] ?? 16
  let res: { effects?: ReefEvent['effects']; choose?: ReefChoice[]; void_chart?: boolean } | null
  let failed: ActorId[] = []
  if (ev.check) {
    const dc = ev.check.dc === 'grade' ? gradeDc : ev.check.dc
    for (const id of partyIds(state)) {
      const roll = rollEvent(k, state, id, ev.check, dc, `reef/${p.id}/${p.leg}/event/${id}`)
      step.beats.push(beatOf(k, state, id, ev.name, roll))
      if (!passed(roll)) failed.push(id)
    }
    if (!failed.length) {
      step.lines.push('全隊都過了，事就這樣過去。')
      res = null
    } else {
      step.lines.push(`${names(state, failed)}沒有過。`)
      res = ev.fail ?? {}
    }
    if (ev.check.who !== 'each') failed = res ? [state.pc ?? failed[0]!] : []
  } else res = { ...(ev.effects ? { effects: ev.effects } : {}), ...(ev.choose ? { choose: ev.choose } : {}), ...(ev.void_chart ? { void_chart: true } : {}) }
  if (res) {
    const who = failed.length ? failed : [state.pc ?? partyIds(state)[0]!]
    for (const id of who) {
      if (!res.effects?.length) break
      const got = resolveEffects(k, state, res.effects as never, id, p.grade)
      step.changes.push(...got.changes)
      step.lines.push(...got.lines.map((l) => `${entryWho(state, id)}：${l}`))
    }
    if (res.void_chart) {
      delete w.chart
      step.lines.push('水道搬了家：這一張水道圖作廢了，要重新找水道。')
    }
  }
  const options = res?.choose?.length ? feasible(state, ev, p, w, res.choose) : []
  if (res?.choose?.length && options.length === 0 && ev.fight) options.push('fight')
  if (options.length >= 2) {
    // 停在視窗裡：選了才往下（效果與水道圖作廢已經算了，不重算）
    p.event = { row: d, options, ...(ev.check?.who === 'each' && failed.length ? { failed } : {}) }
    w.passage = p
    return
  }
  if (options.length === 1) applyChoice(k, state, w, p, ev, options[0]!, undefined, step)
  advance(k, state, w, p, step)
}

/** 現在處理得了眼前的事嗎；能是 null。 */
export function chooseBlock(k: Kernel, state: GameState, choice?: ReefChoice): string | null {
  const w = readWreck(state)
  const p = w.passage
  if (!p?.event) return '現在沒有等著選的事。'
  if (state.battle) return '正在戰鬥，先把這一場打完。'
  if (choice === undefined) return null
  if (!p.event.options.includes(choice)) return '這件事沒有這個處理的辦法。'
  const ev = reefRules(k).events[p.event.row - 1]!
  if (choice === 'pay' && payCost(state, ev, p) > state.money.cash) return `現金不夠：要 ${formatAmount(payCost(state, ev, p))}。`
  if (choice === 'give_item' && !w.haul.some((id) => countItem(state.inventory, id) > 0)) return '身上沒有這一趟撈到的東西可以交。'
  return null
}

/** 處理眼前的事（報告 reef.event）：choice 是 pay、give_item（item 沒寫就交撈到的第一件）、fight。處理完照樣過去。不成立丟 ActionBlocked。 */
export function chooseDraft(k: Kernel, state: GameState, o: { choice: ReefChoice; item?: string }): ReportDraft {
  const block = chooseBlock(k, state, o.choice)
  if (block) throw new ActionBlocked(block)
  const w = readWreck(state)
  const p = w.passage!
  const ev = reefRules(k).events[p.event!.row - 1]!
  delete p.event
  const step = newStep()
  step.event = true
  applyChoice(k, state, w, p, ev, o.choice, o.item, step)
  advance(k, state, w, p, step)
  return legReport(state, w, p, step, [wreckChange(w)])
}

// ---- 結束交回（掛點 activity.end） ----

/** 這個功能自己開的戰鬥（水道上的事）結束了：贏了而且是最後一段的事，收尾；戰敗被接受，整趟作廢（斷線、大件丟掉）。 */
export function onFightEnd(k: Kernel, state: GameState, kind: string, origin: Origin, outcome: string): ActivityEndReturn | undefined {
  if (origin.by !== ORIGIN_BY || origin.ref !== 'reef') return undefined
  const w = readWreck(state)
  const p = w.passage
  if (!p) return undefined
  if (kind === 'defeat') return abortPassage(w, p)
  if (kind !== 'battle' || !p.fin) return undefined
  // 最後一段的事打到一半拔線（全隊 jack_out）或逃走：沒有打贏就不收尾，這一趟中止。以前什麼都不做，passage.fin 一直掛著，
  // 過礁頁卡死（擲骰鈕寫「先把戰鬥打完」、開始過礁寫「已經在過礁了」，也登不出）；中止之後人還在潛入裡，可以重新開過礁或登出（0lc-C）
  if (outcome === 'jack_out' || outcome === 'fled') return leavePassage(w, p)
  if (outcome !== 'win') return undefined
  const step = newStep()
  finish(k, state, w, p, step)
  return { changes: [...step.changes, wreckChange(w)], lines: step.lines, ...(step.launch.length ? { launch: step.launch } : {}) }
}

/** 戰敗被接受：這一趟過礁作廢（身上的東西照舊帶著：大件不限制，使用者 2026-12-04 裁決）。 */
function abortPassage(w: WreckState, p: Passage): ActivityEndReturn {
  delete w.passage
  w.big = []
  w.haul = []
  return { changes: [wreckChange(w)], lines: [`倒在了水道裡：這一趟${p.back ? '回程' : '過礁'}作廢，被熔斷器送回現實。`] }
}

/** 戰鬥中拔線（或逃走）離開水道：這一趟過礁中止；人還在潛入裡，水道圖照舊有效，大件與撈到的東西照舊帶著。 */
function leavePassage(w: WreckState, p: Passage): ActivityEndReturn {
  delete w.passage
  return { changes: [wreckChange(w)], lines: [`從水道裡拔線退了出來：這一趟${p.back ? '回程' : '過礁'}中止，人還在潛入裡。`] }
}
