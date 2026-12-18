// L6 功能 live 的亮點（MEDIA 1.2 節；dev/adr/0020 第三節、V22、V23；dev/work/M5-live.md 要做的 4、5）。
// 掛鉤 report.before 看每一份草稿：對出事件、照模板加熱度（max_from 夾每一種的上限）、記進 counts 與 highlights，變更接在那一份後面（所以回退、重來時熱度跟著走）；
// 模板有 risk.hostility_mult 時，同一份草稿裡加在勢力敵對值上的正數補一筆多出來的部分（進位）。
//
// 事件從報告的 action 與每一拍的標籤對出來（封閉清單 EVENTS）：
//   戰鬥（battle.start、battle.step 的每一拍；結束那一份 battle.end 是把每一步重述一次，不算，不然每件事算兩次）：
//     crit（tag crit，攻擊的人是我方）、overload_foe（tag overload，被打的是敵方）、foe_down（tag down 或 subdue，退出的是敵方）、ally_down（同上，退出的是我方）、
//     battle_won／battle_lost（tag battle.end，data.outcome 是 win／lose 或 surrender）
//   副本：commission.milestone → stage_done；commission.branch → branch
//   成人場景：scene.act → scene_act（玩家按「等著」的那一步不算；被視窗換掉的行動照換了之後的算一次，不多算）；scene.end → scene_end
//   一趟網內的行程（迷宮館、簾後館、一般的子網；M5-live-houses）：netrun.descend → layer_done；裡面的戰鬥照戰鬥的算
//   M7-engine-followups-4 第 1 項（import-plan L5；報告裡已經有資料、不用新掛點的六種）：
//     lethal_down（戰鬥：tag down 而且 how 是 down——血量歸零被打倒，不是昏過去、被制伏——退出的是敵方）
//     fake_card_played（輿論戰：opinion.play 那一拍的 data.fake）、opinion_cell_lost（opinion.foe.capture 而且 from 是 you、沒被擋）
//     opinion_result（opinion.result 那一拍，value 是 outcome：major、minor、draw、lost）
//     alert_reach、trace_reach（任何一份草稿裡警戒、追蹤度的量表變更，照順序套出來的值超過這一場到過的最高值時記一次，value 是新的最高值）
//     輿論戰的只看 action 是 opinion.* 的草稿（別的報告重述那幾拍不算）
//   M7-engine-G BL1（dev/adr/0052 第一節；副本模板的直播目標）：
//     戰鬥：ally_overload（tag overload，被打的是我方）；decisive_clear（tag battle.end 打贏、而且這一場是決定性的那一步，value 是回合數）；
//       每一個戰鬥事件帶 decisive（開戰的人在 origin.ext 寫 decisive: true：委託副本最後一個階段的現實面與內海面）
//     副本的里程碑那一拍（commission.milestone 的 data：last、gained、fought、goal、alert）：stage_done 帶 decisive（last）；
//       stage_without_link（不是最後一個階段、這一段沒拿到連動）、link_held（這一段拿到的每一個連動，key 是 id）、
//       decisive_without_combat（最後一個階段是現實面、沒有打贏過一場）、item_secured（這一段的目標是 take，value 是那時的警戒）
//     輿論戰結果那一拍（opinion.result 的 data：decisive、wind、cells_you、cells_foe、fakes）：opinion_result 帶 decisive；
//       opinion_cells_cleared（對手一格都沒有、你沒輸）、opinion_win_with_fake（贏了而且這一場打過假料）、
//       opinion_cell_held_end（結束時你佔著的每一格，key 是格子）、opinion_wind_end（value 是結束時的風向）
//     場景結束那一拍（scene.end 的 data：fit 或獨角戲的 pace、rating）：host_result（value 是契合或節奏、key 是評價那一級的 id）
//   高優先第 2 項（PLAN 3.1；2026-12-16；只讀退出戰鬥那一拍的 how、rank、side 與戰鬥的單位，不加掛點）：
//     「目標」是這一場位階最高的敵人（精英以上；開戰時就留在場外的不算；同位階好幾個時每一個都算）。
//     target_out（目標退出戰鬥：key 是 how——down、burnout、subdued、surrendered、fled、removed、jacked_out、pinned；value 是那時的回合）；
//     target_down_before_others（這一場第一個被打倒的敵人就是目標；打倒是 down、burnout、subdued、surrendered、pinned，逃走、拔線、被帶走不算）。
//     這一份之前已經被打倒的敵人看現在的 state.battle；兩種都帶 decisive（委託副本只數決定性那一場的寫 stage: decisive）。
// 成人時段直播接單人場景進行中（Session.scene 是 on；V66）：場景裡的行動照成人模板（st_adult）加熱度，同樣最多 adult_cap。
// 單位在哪一邊先查 state.battle，查不到（這一步才進場的）用單位 id 的開頭（a 是我方、f 是敵方）。
// 數不出來的：「有人只剩一口氣」（MEDIA 1.2 的戰鬥亮點）——現在沒有這種標籤。

import type { Change, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { isRecord, isSafeInt, nextMeterValue } from '../../core'
import type { LiveEvent, LiveRules, Session, TemplateEntry } from './model'
import { heatOfBeat } from './battlefx'
import { PEAK_EVENTS, PEAK_METER, RESULT_VALUES, isText, liveRules, liveSession, templateById, templateFor } from './model'

/** 一個事件，帶數值或結果的另外帶 value；帶鍵的帶 key；決定性那一步裡的帶 decisive（M7-engine-G）。 */
export interface EventHit { event: LiveEvent; value?: number | string; key?: string; decisive?: true }

type DraftLike = Pick<ReportDraft, 'action' | 'timeline'> & Partial<Pick<ReportDraft, 'changes'>>

type UnitLike = { side?: unknown; rank?: unknown; out?: unknown }
type BattleLike = { round?: unknown; origin?: { ext?: unknown }; units?: Record<string, UnitLike> }

/** 這一份戰鬥草稿裡的戰鬥（草稿的 battle 變更帶的那一份，沒有就是現在的 state.battle）。 */
const battleOf = (state: GameState, changes: readonly Change[] | undefined): BattleLike | undefined => {
  for (let i = (changes?.length ?? 0) - 1; i >= 0; i--) {
    const c = changes![i]!
    if (c.op === 'battle' && isRecord(c.state)) return c.state as BattleLike
  }
  return state.battle ?? undefined
}

/** 位階的高低（核心的 UNIT_RANKS 的順序） */
const RANK_ORDER: readonly unknown[] = ['minion', 'elite', 'boss']
/** 算「打倒」的退出方式（target_down_before_others 用；逃走、拔線、被帶走不算） */
const DOWNED: readonly unknown[] = ['down', 'burnout', 'subdued', 'surrendered', 'pinned']
/** 退出戰鬥那一拍的標籤（核心的 leave：data 帶 target、how、rank、side） */
const LEAVE_TAGS: readonly string[] = ['down', 'subdue', 'surrender', 'flee', 'jack_out', 'pin']

/** 這一場的「目標」：位階最高的敵人的位階（精英以上才算；開戰時就留在場外的不算）。沒有就是 undefined。 */
function targetRank(units: Record<string, UnitLike> | undefined): number | undefined {
  let top = -1
  for (const u of Object.values(units ?? {})) if (u.side === 'foe' && u.out !== 'absent') top = Math.max(top, RANK_ORDER.indexOf(u.rank))
  return top >= 1 ? top : undefined
}

const sideOf = (state: GameState, id: unknown): 'ally' | 'foe' | undefined => {
  if (!isText(id)) return undefined
  const u = state.battle?.units[id]
  if (u) return u.side
  return id.startsWith('a') ? 'ally' : id.startsWith('f') ? 'foe' : undefined
}

function battleEvents(state: GameState, beats: readonly TimelineBeat[], changes?: readonly Change[]): EventHit[] {
  const out: EventHit[] = []
  const battle = battleOf(state, changes)
  const ext = isRecord(battle?.origin?.ext) ? battle!.origin!.ext : {}
  const decisive = ext.decisive === true
  const push = (event: LiveEvent, more: Partial<EventHit> = {}): void => { out.push({ event, ...more, ...(decisive ? { decisive: true as const } : {}) }) }
  // 目標（高優先第 2 項）：位階照這一份之後的戰鬥算；這一份之前已經被打倒的敵人看現在的 state.battle
  const top = targetRank(battle?.units ?? state.battle?.units)
  let downedBefore = Object.values(state.battle?.units ?? {}).filter((u) => u.side === 'foe' && DOWNED.includes(u.out)).length
  for (const b of beats) {
    const d = isRecord(b.data) ? b.data : {}
    switch (b.tag) {
      case 'crit': if (sideOf(state, d.attacker) === 'ally') push('crit'); break
      case 'overload': {
        const side = sideOf(state, d.target)
        if (side === 'foe') push('overload_foe')
        else if (side === 'ally') push('ally_overload')
        break
      }
      case 'down': case 'subdue': {
        const side = d.side === 'foe' || d.side === 'ally' ? d.side : sideOf(state, d.target)
        if (side === 'foe') push('foe_down')
        else if (side === 'ally') push('ally_down')
        if (side === 'foe' && b.tag === 'down' && d.how === 'down') push('lethal_down')
        break
      }
      case 'battle.end':
        if (d.outcome === 'win') {
          push('battle_won')
          if (decisive && isSafeInt(battle?.round)) push('decisive_clear', { value: battle!.round as number })
        } else if (d.outcome === 'lose' || d.outcome === 'surrender') push('battle_lost')
        break
      default: break
    }
    // 目標退出戰鬥（target_out，key 是怎麼退出的、value 是回合）；第一個被打倒的敵人就是目標時另記 target_down_before_others
    if (LEAVE_TAGS.includes(b.tag ?? '') && isText(d.how) && (d.side === 'foe' || d.side === 'ally' ? d.side : sideOf(state, d.target)) === 'foe') {
      const isTarget = top !== undefined && RANK_ORDER.indexOf(d.rank) === top
      if (isTarget) push('target_out', { key: d.how, ...(isSafeInt(battle?.round) ? { value: battle!.round as number } : {}) })
      if (DOWNED.includes(d.how)) {
        if (isTarget && downedBefore === 0) push('target_down_before_others')
        downedBefore += 1
      }
    }
  }
  return out
}

/** 副本的里程碑（commission.milestone 那一拍的 data；沒有那一拍的只有 stage_done）。 */
function milestoneEvents(beats: readonly TimelineBeat[]): EventHit[] {
  const b = [...beats].reverse().find((x) => x.tag === 'commission.milestone')
  const d = b && isRecord(b.data) ? b.data : {}
  const last = d.last === true
  const out: EventHit[] = [{ event: 'stage_done', ...(last ? { decisive: true as const } : {}) }]
  const gained = Array.isArray(d.gained) ? d.gained.filter(isText) : undefined
  if (d.last === false && gained && gained.length === 0) out.push({ event: 'stage_without_link' })
  for (const id of gained ?? []) out.push({ event: 'link_held', key: id, ...(last ? { decisive: true as const } : {}) })
  if (last && d.face === 'meat' && d.fought === false) out.push({ event: 'decisive_without_combat', decisive: true })
  if (d.goal === 'take' && isSafeInt(d.alert)) out.push({ event: 'item_secured', value: d.alert, ...(last ? { decisive: true as const } : {}) })
  return out
}

/** 場景結束那一拍：host_result（value 是契合，獨角戲是節奏；key 是評價那一級）。 */
function sceneEndEvents(beats: readonly TimelineBeat[]): EventHit[] {
  const out: EventHit[] = [{ event: 'scene_end' }]
  const b = [...beats].reverse().find((x) => x.tag === 'scene.end')
  const d = b && isRecord(b.data) ? b.data : {}
  const value = isSafeInt(d.fit) ? d.fit : isSafeInt(d.pace) ? d.pace : undefined
  if (value !== undefined) out.push({ event: 'host_result', value, ...(isText(d.rating) ? { key: d.rating } : {}) })
  return out
}

/** 輿論戰的幾拍（只看 action 是 opinion.* 的草稿）。opinion_result 帶結果，由 eventHits 補 value。 */
function opinionEvents(beats: readonly TimelineBeat[]): EventHit[] {
  const out: EventHit[] = []
  for (const b of beats) {
    const d = isRecord(b.data) ? b.data : {}
    if (b.tag === 'opinion.play' && d.fake === true) out.push({ event: 'fake_card_played' })
    else if (b.tag === 'opinion.foe.capture' && d.from === 'you' && d.blocked !== true) out.push({ event: 'opinion_cell_lost' })
    else if (b.tag === 'opinion.result' && RESULT_VALUES.opinion_result!.includes(d.outcome as string)) out.push(...resultEvents(d))
  }
  return out
}

/** 輿論戰結果那一拍：opinion_result 與 M7-engine-G 的四種（data 沒有那些欄位的不算，舊的拍子照舊）。 */
function resultEvents(d: Record<string, unknown>): EventHit[] {
  const dec = d.decisive === true ? { decisive: true as const } : {}
  const outcome = d.outcome as string
  const won = outcome === 'major' || outcome === 'minor'
  const out: EventHit[] = [{ event: 'opinion_result', value: outcome, ...dec }]
  if (isSafeInt(d.cells_foe) && d.cells_foe === 0 && outcome !== 'lost') out.push({ event: 'opinion_cells_cleared', ...dec })
  if (won && isSafeInt(d.fakes) && d.fakes > 0) out.push({ event: 'opinion_win_with_fake', ...dec })
  if (Array.isArray(d.cells_you)) for (const cell of d.cells_you.filter(isText)) out.push({ event: 'opinion_cell_held_end', key: cell, ...dec })
  if (isSafeInt(d.wind)) out.push({ event: 'opinion_wind_end', value: d.wind, ...dec })
  return out
}

/** 這一份草稿的事件連同 value、key、decisive（不含帶數值的新高，那要看量表，見 peakHits）。純函式。 */
export function plainHits(state: GameState, draft: DraftLike): EventHit[] {
  const action = draft.action ?? ''
  if (action.startsWith('opinion.')) return opinionEvents(draft.timeline)
  if (action.startsWith('battle.')) return action === 'battle.end' || action === 'battle.abort' ? [] : battleEvents(state, draft.timeline, draft.changes)
  if (action === 'netrun.descend') return [{ event: 'layer_done' }]
  if (action === 'commission.milestone') return milestoneEvents(draft.timeline)
  if (action === 'commission.branch') return [{ event: 'branch' }]
  if (action === 'scene.act') return draft.timeline.some((b) => b.tag === 'end_turn') ? [] : [{ event: 'scene_act' }]
  if (action === 'scene.end') return sceneEndEvents(draft.timeline)
  return []
}

/** 這一份草稿有哪些事件（照出現的順序；不含帶數值的，那要看量表，見 eventHits）。純函式。 */
export function eventsOf(state: GameState, draft: DraftLike): LiveEvent[] {
  return plainHits(state, draft).map((h) => h.event)
}

/**
 * 帶數值的事件（警戒、追蹤度升到新高）：草稿裡這兩種量表的變更照順序套出來（範圍與下限照量表；nextMeterValue），
 * 這一場第一次碰到、或比到過的最高值高就記一次，value 是新的最高值。有好幾個鍵（好幾張地圖）的取最高的。沒有定義這種量表（那個功能沒裝）的不算。
 */
export function peakHits(k: Pick<Kernel, 'meters'>, state: GameState, changes: readonly Change[], peak: Session['peak'] | undefined): EventHit[] {
  const out: EventHit[] = []
  for (const event of PEAK_EVENTS) {
    const def = k.meters.get(PEAK_METER[event]!)
    if (!def) continue
    const now: Record<string, number> = {}
    let top: number | undefined
    for (const c of changes) {
      if (c.op !== 'meter' || c.kind !== def.kind || typeof c.key !== 'string') continue
      const key = c.key
      const scratch = { ...state, meters: { ...state.meters, [def.kind]: { ...state.meters[def.kind], ...now } } } as GameState
      const after = nextMeterValue(k.meters, scratch, def, key, { ...(typeof c.delta === 'number' ? { delta: c.delta } : {}), ...(typeof c.set === 'number' ? { set: c.set } : {}) })
      now[key] = after
      top = top === undefined ? after : Math.max(top, after)
    }
    const before = peak?.[event]
    if (top !== undefined && (before === undefined || top > before)) out.push({ event, value: top })
  }
  return out
}

/** 這一份草稿的事件連同 value（給 report.before；eventsOf 加上輿論戰的結果與帶數值的）。 */
export function eventHits(k: Pick<Kernel, 'meters'>, state: GameState, draft: Pick<ReportDraft, 'action' | 'timeline' | 'changes'>, peak?: Session['peak']): EventHit[] {
  return [...plainHits(state, draft), ...peakHits(k, state, draft.changes, peak)]
}

/** 這種事件在這個模板的上限（沒寫的不設；成人直播的 scene_act 沒寫用規則的 adult_cap）。 */
export function capOf(tpl: TemplateEntry, rules: LiveRules, event: string): number {
  const own = tpl.max_from && Object.hasOwn(tpl.max_from, event) ? tpl.max_from[event]! : undefined
  return own ?? (tpl.scope === 'adult' && event === 'scene_act' ? rules.adult_cap : Infinity)
}

/** 敵對值 ×N：同一份草稿裡加在勢力敵對值上的正數，補一筆多出來的（總共進位成 ceil(原本 × N)）。 */
export function hostilityExtra(changes: readonly Change[], mult: number): Change[] {
  const out: Change[] = []
  for (const c of changes) {
    if (c.op !== 'meter' || c.kind !== 'hostility' || typeof c.delta !== 'number' || !Number.isFinite(c.delta) || c.delta <= 0 || typeof c.key !== 'string') continue
    const extra = Math.ceil(c.delta * mult - 1e-9) - c.delta
    if (extra > 0) out.push({ op: 'meter', kind: 'hostility', key: c.key, delta: extra })
  }
  return out
}

/** 這一份戰鬥草稿裡 live.heat 效果留的熱度合計（battle.end、battle.abort 是重述，不算；這一份已經收播的也不算）。 */
export function heatBeatsOf(draft: Pick<ReportDraft, 'action' | 'timeline' | 'changes'>): number {
  const action = draft.action ?? ''
  if (!action.startsWith('battle.') || action === 'battle.end' || action === 'battle.abort') return 0
  if (draft.changes.some((c) => c.op === 'live.close' || c.op === 'live.open')) return 0
  return draft.timeline.reduce((sum, b) => sum + heatOfBeat(b), 0)
}

/** 掛鉤 report.before。 */
export function onReportBefore(k: Kernel, state: GameState, draft: ReportDraft): Change[] | undefined {
  // 回到快照的那一份是補結算的（rewind.ts），不是一場直播裡的事
  if (draft.action === 'rewind') return undefined
  const ses = liveSession(state)
  if (!ses) return undefined
  const out: Change[] = []
  // 戰鬥效果 live.heat 留的拍子（battlefx.ts）：直播開著就收，不看模板；時段直播也收（夾在這一場的上限）。結束那一份 battle.end 是重述，不算
  const direct = heatBeatsOf(draft)
  if (direct !== 0) out.push({ op: 'live.heat', delta: direct })
  // 活動直播照自己的模板；成人時段直播接場景、場景進行中時，場景裡的行動照成人的模板
  const sceneOn = ses.mode === 'slot' && ses.scene === 'on'
  if (ses.mode !== 'activity' && !sceneOn) return out.length > 0 ? out : undefined
  const tpl = sceneOn ? templateFor(k, 'adult') : templateById(k, ses.template)
  if (!tpl) return out.length > 0 ? out : undefined
  // 這一份已經把直播收掉了（宿主結束）：事件不再算，不然變更接在收播後面會沒有這一場可以加
  if (!draft.changes.some((c) => c.op === 'live.close' || c.op === 'live.open')) {
    const events = eventHits(k, state, draft, ses.peak)
    if (events.length > 0) {
      const rules = liveRules(k)
      const heatOf = new Map(tpl.highlights.map((h) => [h.event, h.heat]))
      const added: Record<string, number> = {}
      const report = `r${state.seq.report + 1}`
      let heat = 0
      const list = events.map(({ event, value, key, decisive }) => {
        const room = capOf(tpl, rules, event) - (ses.from[event] ?? 0) - (added[event] ?? 0)
        const give = Math.max(0, Math.min(heatOf.get(event) ?? 0, room))
        added[event] = (added[event] ?? 0) + give
        heat += give
        return { event, heat: give, report, ...(value !== undefined ? { value } : {}), ...(key !== undefined ? { key } : {}), ...(decisive ? { decisive } : {}) }
      })
      out.push({ op: 'live.add', events: list, heat, tips: heat * rules.heat_tips })
    }
  }
  const mult = tpl.risk?.hostility_mult
  if (mult !== undefined && mult > 1 && k.meters.has('hostility')) out.push(...hostilityExtra(draft.changes, mult))
  return out.length > 0 ? out : undefined
}
