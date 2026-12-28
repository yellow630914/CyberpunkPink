// L6 功能 commission 給畫面的一份快照：階段軌、每個面開不開與原因、每條分支與原因、拿到的連動、警戒、能不能喘口氣與撤退（UI 7.4 節）。
// 純函式、唯讀。

import type { GameState, Kernel } from '../../core'
import { isRecord, meterOf, roundMeterAmount } from '../../core'
import { heldParts } from './alert'
import type { AuxChance } from './assist'
import type { CloseForecast } from './close'
import { forecast } from './close'
import { auxChance, auxPeople, openFaces, peopleAt, resting } from './assist'
import type { GoalView } from './goal'
import { goalView } from './goal'
import type { AlertLogEntry, AlertPart, AuxResult, Face, LinkEffect, OpinionRecord, RouteEntry, Run, StageLogEntry, Step } from './model'
import { FACES, FACE_NAME, branchName, commissionRules, effectsFor, gradeOf, netRules, readAlertLog, readRun, stageName, stagesOf } from './model'
import type { PreviewView } from './preview'
import { previewOf } from './preview'
import type { BranchView, FaceView } from './run'
import { branchViews, breatheBlock, faceViews, hiddenBranches } from './run'

/** 警戒到這麼多增援加進下一場遭遇（COMMISSIONS 2.3 節；畫面的刻度）。 */
export const REINFORCE_MARK = 60
/** 追蹤度條的刻度（CYBERSPACE 8.3 節：30 巡邏與 DC 加、60 增援與警戒、90 開始倒數被定位） */
export const TRACE_MARKS: readonly number[] = [30, 60, 90]

export interface TrackNode {
  index: number
  name: string
  state: 'done' | 'current' | 'ahead'
  /** 揭開了嗎：做完的、現在的、最後一個（主面）、踩點揭開的；其餘畫面寫「？」 */
  known: boolean
  decisive: boolean
  /** 揭開時：這個階段可選的面 */
  faces?: Face[]
  /** 做完或進行中的階段：選了什麼 */
  chose?: { face: Face; branch?: string; /** 那條路的名字（分支寫的，沒寫照種類；v0.1.7 重驗：以前畫面自己記，讀檔後就不見） */ name?: string; /** 選路時擲了（潛行、交涉）：過了沒有；fail 是照強攻走（長局第二輪 B12） */ roll?: 'pass' | 'fail' }
}

export interface LinkRow {
  id: string
  name: string
  type: string
  /** 在第幾階段、哪一面拿到的 */
  from: number
  face: Face
  /** 對第幾階段生效 */
  stage: number
  effect: LinkEffect
  /** 用掉了：生效的那個階段已經開始，後面也沒有還會算它的輿論戰（opinion_stages 是空的） */
  used: boolean
  /** 開場表（from_links）有這條連動、還沒開打的輿論戰在第幾階段：沒有指定階段的一列，後面每一場都算（長局第二輪 L12 ⑨） */
  opinion_stages: number[]
  /** 還在前面等著用這條連動開出來的路的階段（分支寫了 need.link 的、還沒走到或正在選路的階段；效果用掉了路還在，畫面要分開講；0i8） */
  route_stages: number[]
  /** 大勝才給（M7-engine-followups-5 HE1；連動寫了 major_only 才帶） */
  major_only?: true
}

/** 輔助面的一面（UI 7.4 節的「輔助結算」、召集的畫面）：誰在那裡、這個階段擲了什麼、成功率。 */
export interface AuxFaceView {
  face: Face
  name: string
  /** 在那裡的人（派了、而且是真的角色；借來的有標記） */
  people: Array<{ id: string; name: string; borrowed: boolean }>
  /** 出事之後撤到第幾階段為止；沒有撤過是 null */
  restUntil: number | null
  /** 這個階段在休息（不擲） */
  resting: boolean
  /** 這個階段如果玩家沒選這一面，會擲（這一面開著、有人、沒在休息） */
  rolls: boolean
  /** 這一面的壓力：現實是警戒、內海是整趟的追蹤度（Run.trace）、輿論沒有壓力條是 null */
  pressure: number | null
  /** 派這些人擲一次的算式與機率；沒有人時沒有 */
  chance?: AuxChance
  /** 這個階段已經擲過的結果 */
  result?: AuxResult
}

/** 這一段的走法（狀態列：「強攻：被看到就開打」「潛行：被看到只加警戒」「交涉：他們當你是收帳的」）。 */
export type CoverKind = 'assault' | 'stealth' | 'talk'

/** 警戒的明細（抬頭的警戒條點開）：start 是這一段開始時的每一個來源，stage 是這一段走路時的每一筆變化。 */
export interface AlertPartsView {
  start: AlertPart[]
  stage: AlertLogEntry[]
}

export interface CommissionView {
  id: string
  /** 這件委託唯一的名字（接案時 AI 的標題驗過就寫回；沒有是生成的「類型・地點」） */
  name: string
  /** 地點名（def.place；沒有就沒有這個鍵） */
  place?: string
  kind: string
  main: Face
  scale: string
  grade: number
  target_faction: string
  district: string
  conditions: string[]
  stages: number
  /** 現在第幾階段（1 起算）；全部做完的那一刻是階段數 + 1 */
  stage: number
  stageName: string
  /** 這一段的介紹：AI 寫的一句說明（接案時 stage_lines）有就用它，沒有用階段的名字 */
  brief: string
  step: Step
  /** 這一段開始以來城裡過了多久不在這裡算；每個階段 120 分鐘 */
  stageMinutes: number
  track: TrackNode[]
  /** 現在這個階段的三個面（沒有開的也列出來） */
  faces: FaceView[]
  /** 玩家選好的那一面的分支（沒選面時是空的） */
  branches: BranchView[]
  /** 這一面還沒揭開的路有幾條（踩點才看得到；只給條數，不給名字；選了面之後才有，沒有就是 0；0hi） */
  hidden: number
  /** 做完的每個階段的警戒與追蹤度變化（照階段順序；0hi） */
  stage_log: StageLogEntry[]
  /** 這一段的目標與做到哪（開始玩這一段之後才有） */
  goal?: GoalView
  links: LinkRow[]
  /** 三個面各自的輔助狀況（沒有派人的面也列出來） */
  aux: AuxFaceView[]
  route: RouteEntry[]
  /** 每一場輿論戰的結果（階段、major／minor／draw／lost、你與對手的分數；交回之後才有） */
  opinion: OpinionRecord[]
  alert: { value: number; reinforce: number; hard: number; peak: number; parts: AlertPartsView }
  /** 選路時的地圖預覽：選了現實面之後才有；還沒選面、這一段選的不是現實面是 null */
  preview: PreviewView | null
  /** 這一段的走法；還沒選路是 null */
  cover: CoverKind | null
  /** 整趟的追蹤度（內海）：到目前為止的值（內海的階段做完才收回來）、畫面的刻度、到過的最高值 */
  trace: { value: number; marks: number[]; peak: number }
  breathe: { can: boolean; reason: string | null }
  retreat: { can: boolean; reason: string | null }
  /** 現在做完的話：預估的評價（與每一項加減）、現在的路線會留下的敵對值、歷練點（M2-commission-close） */
  close: CloseForecast
}

function auxViews(k: Kernel, state: GameState, run: NonNullable<ReturnType<typeof readRun>>, alertNow: number): AuxFaceView[] {
  const open = openFaces(run, run.stage)
  const all = auxPeople(run.setup.aux)
  return FACES.map((face): AuxFaceView => {
    const people = peopleAt(state, run, face)
    const sit = resting(run, face, run.stage)
    const chance = auxChance(k, state, run.def, face, people, all.borrowed)
    const result = run.aux?.log.find((r) => r.stage === run.stage && r.face === face)
    return {
      face, name: FACE_NAME[face],
      people: people.map((id) => ({ id, name: state.actors[id]?.name ?? id, borrowed: all.borrowed.includes(id) })),
      restUntil: run.aux?.rest[face] ?? null, resting: sit,
      rolls: open.includes(face) && run.face !== face && people.length > 0 && !sit && run.step === 'face',
      pressure: face === 'meat' ? alertNow : face === 'net' ? run.trace : null,
      ...(chance ? { chance } : {}), ...(result ? { result } : {}),
    }
  })
}

const START_OTHER = '進來時的警戒'

/**
 * 整趟的追蹤度「現在」的值（0if 項 1）：內海的階段進行中，追蹤度在那一趟網的量表上走（Run.trace 是這一段開始前的值，做完才收回來），
 * 抬頭、預估都要讀量表的當下值，和子網頁右欄對得起來。主角站的那張地圖（核心的 state.maps.at）就是網的那一張（不是這件委託的現實地圖 run.map），
 * 量表照地圖實例記；這一段沒開網、站的不是網上、量表不在就用 Run.trace。這一段中途的最高值要等做完才從 netrun 的結果收進 net_peak，這裡只看現在的值。
 */
function traceNow(k: Kernel, state: GameState, run: Run): { value: number; peak: number } {
  const base = { value: run.trace, peak: Math.max(run.net_peak, run.trace) }
  if (run.step !== 'play' || run.face !== 'net' || !k.meters.has('trace')) return base
  const at = state.maps.at?.map
  if (at === undefined || at === run.map || !state.maps.instances[at]) return base
  const value = Math.round(meterOf(k, state, 'trace', at))
  return { value, peak: Math.max(base.peak, value) }
}

/** 警戒的明細：起始的每一筆（舊存檔沒有就補一筆 other）與這張地圖上走路時的每一筆（舊存檔對不上的差額補一筆 other，不存）。 */
function alertPartsOf(state: GameState, run: Run, alertNow: number): AlertPartsView {
  const live = run.step === 'play' && run.face === 'meat' && !!run.map && !!state.maps.instances[run.map]
  const ext = live ? state.maps.instances[run.map!]!.ext : undefined
  const stage = readAlertLog(isRecord(ext) ? ext.alert_log : undefined)
  if (run.alert_parts) return { start: run.alert_parts.map((p) => ({ ...p })), stage }
  // 地圖還沒開（選面、選路之前）：警戒是前面留下來的與開始之前事件加減的（0h4）；只要警戒不是 0 就列細目（0i8：階段之間的明細合計不可以是 0）
  if (!live) return { start: run.alert !== 0 ? heldParts(run) : [], stage }
  const was = run.start_alert ?? run.alert
  const gap = alertNow - was - stage.reduce((t, e) => t + e.n, 0)
  return { start: [{ why: 'other', n: was, text: START_OTHER }], stage: gap !== 0 ? [...stage, { why: 'other', n: gap, text: '之前的紀錄沒有細目' }] : stage }
}

/** 現在這件副本的樣子；沒有在副本裡回傳 null。 */
export function commissionView(k: Kernel, state: GameState): CommissionView | null {
  const run = readRun(state)
  if (!run) return null
  const rules = commissionRules(k)
  const total = stagesOf(run)
  const done = run.step === 'done'
  const stage = run.stage
  const track: TrackNode[] = run.def.stages.map((s, i): TrackNode => {
    const n = i + 1
    const st = n < stage || done ? 'done' : n === stage ? 'current' : 'ahead'
    const scouted = (run.setup.scouted?.stages ?? []).includes(n)
    const known = st !== 'ahead' || n === total || scouted
    const route = run.route.find((r) => r.stage === n)
    const branch = route && s.faces[route.face]?.branches.find((b) => b.id === route.branch)
    return {
      index: n, name: stageName(run.def, n), state: st, known, decisive: n === total,
      ...(known ? { faces: Object.keys(s.faces) as Face[] } : {}),
      ...(route ? { chose: { face: route.face, branch: route.branch, ...(branch ? { name: branchName(branch) } : {}), ...(route.roll ? { roll: route.roll } : {}) } } : n === stage && run.face ? { chose: { face: run.face } } : {}),
    }
  })
  const alertNow = run.step === 'play' && run.face === 'meat' && run.map && state.maps.instances[run.map] ? meterOf(k, state, 'alert', run.map) : run.alert
  const live = traceNow(k, state, run)
  const links: LinkRow[] = run.links.map((l) => {
    const def = run.def.links[l.id]
    const target = def?.effect?.stage ?? (l.aux ? l.from : l.from + 1)
    const route_stages = done ? [] : run.def.stages.flatMap((st, i) => i + 1 >= stage && Object.values(st.faces).some((f) => f?.branches.some((b) => b.need && 'link' in b.need && b.need.link === l.id)) ? [i + 1] : [])
    // 開場表的列：寫了 stage 的只在那一場算，沒寫的後面每一場都算（run.ts 的 opinionOf）。這一段已經選好輿論的路就是開打了
    const rows = (run.def.opinion_setup?.from_links ?? []).filter((r) => r.link === l.id)
    const ahead = (n: number): boolean => !done && n >= l.from + (l.aux ? 0 : 1) && (n > stage || (n === stage && (run.step === 'face' || (run.step === 'branch' && run.face === 'opinion'))))
    const opinion_stages = rows.length === 0 ? [] : run.def.stages.flatMap((st, i) => (st.faces.opinion && ahead(i + 1) && rows.some((r) => r.stage === undefined || r.stage === i + 1) ? [i + 1] : []))
    return { id: l.id, name: def?.name ?? l.id, type: def?.type ?? 'open', from: l.from, face: l.face, stage: target, effect: def?.effect ? { ...def.effect } : {}, used: opinion_stages.length === 0 && (target < stage || (target === stage && run.step !== 'face' && !done)), opinion_stages, route_stages, ...(def?.major_only ? { major_only: true as const } : {}) }
  })
  const breatheWhy = breatheBlock(state, run) ?? k.activity.blockOf(state, 'commit:commission.breathe')
  const retreatWhy = k.activity.blockOf(state, 'commit:commission.retreat')
  const play = run.step === 'play'
  const routed = run.route.find((r) => r.stage === stage)
  const line = run.def.stages[stage - 1]?.line
  return {
    id: run.def.id, name: run.def.name ?? run.def.id, ...(typeof run.def.place === 'string' && run.def.place.trim() ? { place: run.def.place } : {}), kind: run.def.kind, main: run.def.main, scale: run.def.scale, grade: gradeOf(run.def.grade) ?? 1,
    target_faction: run.def.target_faction, district: run.def.district, conditions: run.def.conditions ? [...run.def.conditions] : [],
    stages: total, stage, stageName: done ? '全部做完了' : stageName(run.def, stage),
    brief: done ? '全部做完了' : typeof line === 'string' && line.trim() ? line : stageName(run.def, stage), step: run.step, stageMinutes: rules.stage_minutes,
    track,
    faces: done ? [] : faceViews(k, run, false, state),
    branches: run.step === 'branch' || play ? branchViews(k, state, run) : [],
    hidden: run.face && (run.step === 'branch' || play) ? hiddenBranches(run) : 0,
    stage_log: (run.stage_log ?? []).map((e) => ({ ...e })),
    ...(play ? { goal: goalView(k, state, run) } : {}),
    links, aux: done ? [] : k.passives.reuseAll(state, () => auxViews(k, state, run, alertNow)), // 每一面都問隊上每個人的加值；走路時每一步都畫
    route: run.route.map((r) => ({ ...r })), opinion: (run.opinion ?? []).map((o) => ({ ...o })),
    alert: { value: alertNow, reinforce: REINFORCE_MARK, hard: rules.hard_alert, peak: Math.max(run.peak, alertNow), parts: alertPartsOf(state, run, alertNow) },
    preview: done ? null : previewOf(k, state, run),
    cover: routed && !done ? (routed.stealth ? (routed.kind === 'talk' ? 'talk' : 'stealth') : 'assault') : null,
    trace: { value: live.value, marks: [...TRACE_MARKS], peak: live.peak },
    breathe: { can: breatheWhy === null, reason: breatheWhy },
    retreat: { can: retreatWhy === null, reason: retreatWhy },
    close: scaledForecast(k, state, forecast(state, live.value !== run.trace ? { ...run, trace: live.value, net_peak: Math.max(run.net_peak, live.peak) } : run, rules, alertNow, Math.max(run.peak, alertNow), netRules(k))),
  }
}

/** 預估的敵對值寫實際會加的數（v0.1.7 重驗 F25）：做完時敵對值的量表照區與區域狀態乘倍率（FACTIONS 6.2 節），預估以前寫的是乘之前的，和結算對不上。沒有這個量表照原樣。 */
function scaledForecast(k: Kernel, state: GameState, f: CloseForecast): CloseForecast {
  const def = k.meters.get('hostility')
  if (!def?.adjust) return f
  const real = (faction: string | null, n: number): number => (faction === null || n <= 0 ? n : roundMeterAmount(def, def.adjust!(state, faction, n)))
  const { faction, net, watchers } = f.fallout
  return { ...f, fallout: {
    ...f.fallout, delta: real(faction, f.fallout.delta),
    ...(net ? { net: { ...net, delta: real(faction, net.delta), located: real(faction, net.located) } } : {}),
    ...(watchers ? { watchers: watchers.map((w) => ({ ...w, delta: real(w.faction, w.delta) })) } : {}),
  } }
}

/** 現在這個階段有哪些連動會生效（畫面的「這一段會有什麼不一樣」）；不在副本裡是空的。 */
export function stageEffects(state: GameState): ReturnType<typeof effectsFor> | null {
  const run = readRun(state)
  return run ? effectsFor(run, run.stage) : null
}
