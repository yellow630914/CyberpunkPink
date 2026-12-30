// L6 功能 commission 的流程：進去、選面、選分支、玩這一段（現實面）、里程碑、喘口氣、撤退、做完。
// 每個入口都是純函式：讀狀態、回傳報告草稿；不成立丟 ActionBlocked（原因是給玩家看的完整句子，一條一個條件）。
// 規格：COMMISSIONS 2.3、第 3、5 節、6.2 節；SITES 12.5 節；SERIES 第 6 節；dev/adr/0016 第一、二、五、六節與 G2、G9、G12；dev/work/M2-commission-run.md。
//
// 一段副本的狀態整份放在 state.ext.commission（model.ts 的 Run）：進去時存 entry 快照、每個階段選面時存 stage 快照（只留最新一份）。
// 現實面的一段：照分支的入口開一份地圖實例，把守備（遭遇的位階變成 enemy_pick）、增援、DC、警戒寫在實例的 ext 上，探索的功能照那份 ext 運作；
// 這個功能不知道探索與敵人的內部：只靠 ext 的慣用鍵、量表 alert 與單位來源 enemy_pick 的 UnitRef。

import type { Change, GameState, Kernel, Launch, Origin, ReportDraft } from '../../core'
import {
  ActionBlocked, DEGREE_NAME, attachActivityEnd, checkParts, clone, computeDegree, endActivity, entryWho, formatAmount, isRecord, mapDef, meterOf, openMap, pointKey, restDone, rollCheck, Sheet, toMinutes, typeShortCode,
} from '../../core'
import { replayParts, startParts, stageParts } from './alert'
import type { NetWhy } from './assist'
import { netTeam, netWhy, settleAux, stayBehind } from './assist'
import { RETREAT_REWIND, resultOf, retreatEnd, settleDone } from './close'
import { doorsOn, rememberDoors, reopenDoors } from './doors'
import { lastPosOf, rememberCleared, resumePlace } from './resume'
import type { GoalAt } from './goal'
import { advanceOf } from './pay'
import { achieved, goalAt, goalText, goalView, markerFor, skipStand, standingAt, starOf, targetFate } from './goal'
import { foeRef, guardFaction, planGuards, squadOf } from './guards'
import type { AlertPart, BranchDef, BranchKind, CommissionEntry, Face, FaceDef, GoalDef, Run, RunPick, RouteEntry, SceneAlt } from './model'
import {
  ACTIVITY, EXT, FAILED_EXT, FACE_ACTIVITY, FACE_NAME, KIND, OPINION_LINKS, branchName, checkDc, clamp, commissionMapProblems, commissionProblems, commissionRules, dcBaseOf, effectsFor, faceOf, gradeOf,
  isLast, netFx, normalSetup, opinionFaceRules, opinionSetupRequired, readRun, runChange, stageName, stagesOf,
} from './model'

export { achieved, goalAt, goalText, goalView, squadOf }
export type { GoalAt }
export type { GoalView } from './goal'

declare module '../../core' {
  interface HookMap {
    /**
     * 剛進一張地圖：問有沒有事要先處理（入口那一格就被保全看到）。回答的人回傳一份要接著提交的報告草稿（可以帶 launch 開戰）。
     * 副本的功能在每一段開了地圖、那份報告套用之後問一次；探索回答它（探索的 arrive）。沒有人回答就當沒事。
     */
    'map.arrive': [{ state: GameState; map: string }, ReportDraft | void]
  }
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

function draft(state: GameState, action: string, result: string, summary: string, changes: Change[], extra: Partial<ReportDraft> = {}): ReportDraft {
  return {
    kind: 'gig', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [], changes,
    outcome: { result, summary }, ...extra,
  }
}

const NO_RUN = '現在沒有在委託的副本裡。'

export function needRun(state: GameState): Run {
  const run = readRun(state)
  if (!run) throw new ActionBlocked(NO_RUN)
  return run
}

const STEP_TEXT: Record<Run['step'], string> = {
  face: '現在要先選這個階段玩哪一面。',
  branch: '這個階段的面選好了，現在要選分支。',
  play: '這一段已經開始了，先把它玩完。',
  done: '副本已經做完了。',
}

// ---- 面 ----

export interface FaceView {
  face: Face
  name: string
  /** 這個階段有沒有開這一面 */
  open: boolean
  /** 選不了的原因（完整的句子）；選得了是 null */
  block: string | null
  /** 玩家選了這一面 */
  chosen: boolean
  /** 選得了、可是隊上有人幫不上忙（內海：誰留在現實與原因、誰沒有武器構裝）；沒有就沒有這個欄位 */
  notes?: string[]
  /** 隔離區的原因（沒拿到 locked_by 的連動；這時 block 也是這一句）；不是隔離區或已經打開就沒有這個欄位 */
  locked?: string
}

/** 隔離區的原因：這個階段的內海面寫了 locked_by，而這件委託還沒拿到那個連動。 */
export const AIRGAP_TEXT = '隔離區還沒有打開：要先在現實面插上資料埠。'
function lockOf(run: Run, face: Face): string | null {
  const lock = face === 'net' ? run.def.stages[run.stage - 1]?.faces.net?.locked_by : undefined
  return typeof lock === 'string' && !run.links.some((l) => l.id === lock) ? AIRGAP_TEXT : null
}

/** 一個人進不了內海的原因（短句，接在名字後面）。 */
const netWhyText = (w: NetWhy): string => {
  switch (w.kind) {
    case 'bridge': return '沒有橋'
    case 'none': return '沒有甲板'
    case 'recovering': return `甲板還在休養（約 ${Math.max(1, Math.ceil((w.left ?? 0) / 60))} 小時）`
    case 'wound': return '頭部的重創讓腦裡的甲板失效了'
    case 'lock': return '腦裡的甲板被授權鎖住了'
    case 'timed': return `腦裡的甲板被暫時鎖住了（約 ${Math.max(1, Math.ceil((w.left ?? 0) / 60))} 小時後解開）`
    case 'broken': return '腦裡的甲板壞了，要先修'
    case 'off': return '腦裡的甲板現在沒有生效'
    case 'bag': return '甲板只放在背包裡，要裝進腦裡'
    case 'rental': return '租的甲板已經被收回了'
  }
}

/** 甲板、武器構裝在哪裡買得到（任務線宣告的掛點 quest.net_tip，和任務的內海戰同一句；只認名字與格式）；沒有人回答是空字串。 */
function netTip(k: Kernel, state: GameState, what: 'deck' | 'weapon'): string {
  const out = (k.hooks.run.bind(k.hooks) as unknown as (name: string, payload: unknown) => Array<{ result: unknown }>)('quest.net_tip', { state, what })
  return out.map((h) => h.result).find((r): r is string => typeof r === 'string') ?? ''
}

/** 隊上沒有人進得了內海時的原因：照每個人實際的原因說（還在休養、被鎖、壞了、重創、只有背包甲板、租的收回），都是「沒有橋」「沒有甲板」才用總括的那一句（0ke-C）。 */
function netBlockText(k: Kernel, state: GameState): string {
  const rows = state.party.flatMap((id) => {
    const a = state.actors[id]
    const why = a ? netWhy(k, state, id) : null
    return a && why ? [{ who: id === state.pc ? '你' : a.name, why }] : []
  })
  const specific = rows.filter((r) => r.why.kind !== 'bridge' && r.why.kind !== 'none')
  if (specific.length === 0) {
    // 缺哪一樣照實寫（v0.1.7 重驗 F25）：有橋的人只差甲板時，不說成連橋都沒有
    const bridged = rows.filter((r) => r.why.kind === 'none')
    const lack = bridged.length === 0 ? '隊上沒有人有橋與甲板' : `隊上沒有人有甲板（${bridged.map((r) => r.who).join('、')}有橋）`
    return `${lack}，進不了內海：先備齊再來，或選別的面。${bridged.length === 0 ? '' : netTip(k, state, 'deck')}`
  }
  // 甲板剛裝上還在休養：那一副算沒有（deck_grade 是 0），可是人是有的；照實說還要等多久，不要說成「沒有」（0kd-B）
  if (specific.every((r) => r.why.kind === 'recovering')) {
    const left = Math.min(...specific.map((r) => r.why.left ?? 0))
    return `隊上有人的甲板還在休養（還要約 ${Math.max(1, Math.ceil(left / 60))} 小時才用得了），現在進不了內海：等休養好再來，或選別的面。`
  }
  return `隊上沒有人進得了內海（${specific.map((r) => `${r.who}：${netWhyText(r.why)}`).join('；')}）：處理好再來，或選別的面。`
}

/** 這個人在內海有東西可用嗎：手上有武器構裝或腳本（內容沒有甲板這一種的世界不查）。 */
const armedInNet = (k: Kernel, state: GameState, id: string): boolean => {
  if (!k.content.hasKind('deck')) return true
  const lo = k.battle.loadoutOf(state, id, 'net')
  return lo.weapons.length > 0 || lo.quick.length > 0
}

/** 選得了內海面、可是有人幫不上忙：誰留在現實、為什麼；進得去的人裡誰沒有武器構裝（v0.1.7 A-1b、A-2c）。 */
function netNotes(k: Kernel, state: GameState): string[] {
  const who = (id: string): string => (id === state.pc ? '你' : state.actors[id]!.name)
  const stay = stayBehind(k, state).map((id) => { const why = netWhy(k, state, id); return why ? `${who(id)}（${netWhyText(why)}）` : who(id) })
  const bare = netTeam(k, state).filter((id) => !armedInNet(k, state, id)).map((id) => `${who(id)}（沒有武器構裝）`)
  return [...(stay.length > 0 ? [`留在現實：${stay.join('、')}`] : []), ...(bare.length > 0 ? [`進去打不了：${bare.join('、')}`] : [])]
}

/** 要進內海的人裡有人剛在網內倒下（net_burn 還沒過）：和 netrun 開始那一趟的擋法同一句，選面與選路時就說，按鈕才灰得掉。 */
function burnBlock(k: Kernel, state: GameState): string | null {
  const now = toMinutes(state.time)
  const burned = netTeam(k, state).filter((id) => state.actors[id]!.conditions.some((c) => c.id === 'net_burn' && (c.until === undefined || c.until > now)))
  return burned.length ? `${burned.map((id) => entryWho(state, id)).join('、')}剛在網內倒下，還在燒傷中，一個小時內不能再潛入。` : null
}

/** probing 是進副本時的檢查（每個階段都要有選得了的面）：隔離區不算擋（格式檢查保證更早的階段會給它的連動）。state 給了才查人（選面與畫面）。 */
function faceBlock(k: Kernel, run: Run, face: Face, probing = false, state?: GameState): string | null {
  if (!run.def.stages[run.stage - 1]?.faces[face]) return '這個階段沒有開這一面。'
  if (isLast(run) && face !== run.def.main) return '決定性的一步只能在主面完成。'
  const locked = lockOf(run, face)
  if (locked && !probing) return locked
  if (face !== 'meat' && !k.activity.get(FACE_ACTIVITY[face])) return '這一面還沒有開放。'
  if (face === 'net' && state && !probing) {
    const team = netTeam(k, state)
    if (team.length === 0) return netBlockText(k, state)
    // 有甲板、可是手上沒有武器構裝也沒有腳本（0ik⑨）：進去之後攻擊、打牆、監視全是灰的，只能乾等被定位。選面時就說，不讓人白走一趟
    // （內容沒有甲板這一種的世界：沒有人能給甲板的裝備，不查）
    if (!team.some((id) => armedInNet(k, state, id))) return `隊上的甲板都沒有裝武器構裝與腳本，進了內海什麼都打不了：先到甲板頁裝一把武器構裝，或選別的面。${netTip(k, state, 'weapon')}`
    return burnBlock(k, state)
  }
  return null
}

/** 現在這個階段的三個面各自能不能選（沒有開的面也列出來）。 */
export function faceViews(k: Kernel, run: Run, probing = false, state?: GameState): FaceView[] {
  return (['meat', 'net', 'opinion'] as const).map((face) => {
    const block = faceBlock(k, run, face, probing, state)
    const notes = face === 'net' && block === null && state && !probing ? netNotes(k, state) : []
    return {
      face, name: FACE_NAME[face], open: !!run.def.stages[run.stage - 1]?.faces[face], block, chosen: run.face === face,
      ...(run.def.stages[run.stage - 1]?.faces[face] && lockOf(run, face) ? { locked: AIRGAP_TEXT } : {}),
      ...(notes.length > 0 ? { notes } : {}),
    }
  })
}

// ---- 分支 ----

export interface BranchView {
  id: string
  kind: BranchKind
  name: string
  /** 選不了的原因；選得了是 null */
  block: string | null
  need?: BranchDef['need']
  /** 連動開出來的路、踩點開出來的路（畫面加小標） */
  mark?: 'link' | 'scouted'
  /**
   * 出發那一下要擲的（潛行與交涉；強攻與連動、踩點開出來的路不擲就沒有這個欄位；0hi）：skills 是會擲的基本功（幾種都行時取合計最高的），
   * dc 是第一種的 DC（詞條的 checks 已經算進去；每種的 DC 不同時 dcs 逐種列），chance 是過關（成功或大成功）的機率 0～1，和 chooseBranch 真的擲的是同一套算法。
   */
  roll?: { skills: string[]; dc: number; dcs: number[]; chance: number }
  /** 沒過關時警戒加多少（潛行與交涉擲失敗：stealth_fail_alert，照強攻走）；不擲的路是 0（走進地圖之後的警戒另算） */
  alert_cost: number
  /** 擲骰的路：沒過關會怎樣的一句（給畫面直接寫）；不擲的路沒有 */
  fail_text?: string
}

const scoutedBranch = (run: Run, b: BranchDef): boolean => {
  const s = run.setup.scouted?.branches ?? []
  const key = b.need && 'scouted' in b.need ? b.need.scouted : undefined
  return s.includes(b.id) || (key !== undefined && s.includes(key))
}

/** 沒踩到的 scouted 分支不列（連名字都不給看）。 */
export const listed = (run: Run, b: BranchDef): boolean => b.kind !== 'scouted' || scoutedBranch(run, b)

/** 直播中沒辦法悄悄進去（M5-commission-opinion）：條件 live_on 有人註冊而且成立時，潛行的分支選不了。 */
export const LIVE_STEALTH_TEXT = '正在直播，沒辦法悄悄進去。'
const liveOn = (k: Kernel, state: GameState): boolean => k.conditions.kinds().includes('live_on') && k.conditions.test({ kind: 'live_on' }, { state, stats: k.stats, timeRules: k.timeRules })

function branchBlock(k: Kernel, state: GameState, run: Run, b: BranchDef): string | null {
  if (b.kind === 'stealth' && liveOn(k, state)) return LIVE_STEALTH_TEXT
  const burned = run.face === 'net' ? burnBlock(k, state) : null
  if (burned) return burned
  const need = b.need
  if (!need) return null
  if ('basic' in need) {
    const have = state.pc ? (state.actors[state.pc]?.skills[need.basic] ?? 0) : 0
    return have >= need.level ? null : `${k.stats.skillName(need.basic)}要 ${need.level} 級才走得了這條路（你現在 ${have} 級）。`
  }
  if ('link' in need) {
    const l = run.def.links[need.link]
    return run.links.some((x) => x.id === need.link) ? null : `還沒拿到連動「${l?.name ?? need.link}」。`
  }
  if ('cash' in need) return state.money.cash >= need.cash ? null : `要付 ${formatAmount(need.cash)} 現金，你現在只有 ${formatAmount(state.money.cash)}。`
  return null
}

/** 潛行與交涉要擲哪幾種基本功（分支寫了 basic 條件就是那一種，沒寫用預設）。不擲的路是 null。 */
function rollSkills(b: BranchDef): string[] | null {
  if (b.kind !== 'stealth' && b.kind !== 'talk') return null
  return b.need && 'basic' in b.need ? [b.need.basic] : DEFAULT_SKILLS[b.kind]!
}

/** 這一條路出發時擲的每一種基本功的 DC（詞條的 checks 算進去）。 */
function rollDcs(k: Kernel, run: Run, skills: string[]): number[] {
  const base = dcBaseOf(commissionRules(k), gradeOf(run.def.grade)!)
  const checks = effectsFor(run, run.stage).checks
  return skills.map((skill) => checkDc(base, checks, skill, run.face!))
}

/**
 * 出發那一下過關的機率（0hi）：和 rollFor 同一套——每一種基本功各算加值與 DC，同一顆骰子（1～20 各 1/20）取「合計 − DC」最大的那一種，
 * 再照 computeDegree 看是不是成功或大成功。沒有主角回 0。
 */
function rollChance(k: Kernel, state: GameState, skills: string[], dcs: number[], tags: string[]): number {
  const actor = state.pc
  if (!actor || !state.actors[actor]) return 0
  const rows = skills.map((skill, i) => {
    const attr = ((k.content.get('skill', skill)?.attr as string | undefined) ?? SKILL_ATTR[skill] ?? 'charm') as never
    return { bonus: checkParts(k.stats, state, actor, { attr, skill, tags }).reduce((s, p) => s + p.value, 0), dc: dcs[i]! }
  })
  let ok = 0
  for (let natural = 1; natural <= 20; natural++) {
    let best = rows[0]!
    for (const r of rows) if (natural + r.bonus - r.dc > natural + best.bonus - best.dc) best = r
    const degree = computeDegree(natural, natural + best.bonus, best.dc)
    if (degree === 'critical' || degree === 'success') ok++
  }
  return ok / 20
}

/** 這一面的分支（強攻一定在；沒踩到的 scouted 不列），每條帶選不了的原因、要擲什麼與成功率、沒過關的警戒代價。 */
export function branchViews(k: Kernel, state: GameState, run: Run): BranchView[] {
  const face = faceOf(run)
  if (!face) return []
  const fail = commissionRules(k).stealth_fail_alert
  return face.branches.filter((b) => listed(run, b)).map((b) => {
    const skills = rollSkills(b)
    const dcs = skills ? rollDcs(k, run, skills) : []
    return {
      id: b.id, kind: b.kind, name: branchName(b), block: branchBlock(k, state, run, b),
      ...(b.need ? { need: clone(b.need) } : {}),
      ...(b.kind === 'linked' ? { mark: 'link' as const } : b.kind === 'scouted' ? { mark: 'scouted' as const } : {}),
      ...(skills ? { roll: { skills: [...skills], dc: dcs[0]!, dcs, chance: rollChance(k, state, skills, dcs, ['commission', 'infiltrate', b.kind]) } } : {}),
      alert_cost: skills ? fail : 0,
      ...(skills ? { fail_text: `沒成功警戒 +${fail}，照強攻走。` } : {}),
    }
  })
}

/** 這一面還沒揭開的路有幾條（沒踩到點的 scouted 不列在 branchViews 裡，只給條數，不給名字；畫面寫「還有 N 條路要踩點才看得到」）。 */
export function hiddenBranches(run: Run): number {
  const face = faceOf(run)
  return face ? face.branches.filter((b) => !listed(run, b)).length : 0
}

// ---- 進去 ----

function resolveDef(k: Kernel, raw: unknown): CommissionEntry {
  if (isText(raw)) {
    const e = k.content.get<CommissionEntry>(KIND, raw)
    if (!e) throw new ActionBlocked(`沒有 ${raw} 這件委託的副本。`)
    return clone(e)
  }
  const e = raw as Record<string, unknown>
  if (!isText(e.id)) throw new ActionBlocked('整筆副本的資料要有 id。')
  const own = commissionProblems(e, opinionSetupRequired(k))
  const problems = [...own, ...(own.length === 0 ? commissionMapProblems(k, e as unknown as CommissionEntry) : [])]
  if (problems.length > 0) throw new ActionBlocked(`這件副本的資料有問題：${problems.slice(0, 3).join('；')}。`)
  return clone(e) as unknown as CommissionEntry
}

/** 開副本（活動 commission 的 start）：回傳進去的那一份報告。 */
export function enterDraft(k: Kernel, state: GameState, setup: unknown, origin: Origin): ReportDraft[] {
  const s = normalSetup(setup)
  if (typeof s === 'string') throw new ActionBlocked(s)
  if (readRun(state)) throw new ActionBlocked('已經在一件委託的副本裡了，要先做完或撤退。')
  if (!state.pc) throw new ActionBlocked('還沒有主角，進不了副本。')
  const def = resolveDef(k, s.def)
  // 竊聽花（惡意韌體）：你做的事對方都知道，警戒起始值上升（條件 malware_leak 有人註冊、成立才加）
  const leak = k.conditions.kinds().includes('malware_leak') && k.conditions.test({ kind: 'malware_leak' }, { state, stats: k.stats, timeRules: k.timeRules })
  const leakAlert = leak ? commissionRules(k).leak_alert : 0
  const startAlert = Math.min(100, s.alert_start + leakAlert)
  const run: Run = {
    def, origin: clone(origin), setup: s.setup, stage: 1, step: 'face', links: [], route: [], alert: startAlert, peak: startAlert, trace: s.trace_start, net_peak: s.trace_start,
    // 起始警戒由哪幾筆組成（第 1 段開地圖時當 alert_parts 的底；0ew-3）
    alert_from: startParts(def, { alert_start: s.alert_start, ...(s.setup.alert_parts ? { alert_parts: s.setup.alert_parts } : {}) }, leakAlert, startAlert),
    breathed: false, started: clone(state.time), open: { alert: startAlert, trace: s.trace_start },
    ...(state.maps.at ? { back: clone(state.maps.at) } : {}),
  }
  // 每個階段都要有選得了的面：一個可選的面都沒有的階段，這件副本進去了也做不完
  for (let n = 1; n <= stagesOf(run); n++) {
    const probe = { ...run, stage: n }
    if (!faceViews(k, probe, true).some((f) => f.block === null)) {
      const names = (Object.keys(def.stages[n - 1]!.faces) as Face[]).map((f) => FACE_NAME[f]).join('、')
      throw new ActionBlocked(`${stageName(def, n)}沒有選得了的面（這個階段只開了${names}，那一面還沒有開放），這件副本現在進不去。`)
    }
  }
  const needsPick = def.stages.some((st) => st.faces.meat && (st.faces.meat.encounter?.length ?? 0) > 0)
  if (needsPick && !k.battle.getUnitSource('enemy_pick')) throw new ActionBlocked('這件副本的遭遇要照勢力挑敵人，但還沒有「enemy_pick」這種單位來源（敵人的功能沒有裝）。')
  // 進副本那一拍（資料慣例，0020 第十三節）：副本直播讀目標、等級與勢力
  const beat: ReportDraft['timeline'][number] = {
    layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), tag: 'commission.enter', text: `進了「${def.name ?? def.id}」。`,
    data: { id: def.id, grade: gradeOf(def.grade), faction: def.target_faction, stream_goals: [...(def.stream_goals ?? [])] },
  }
  // 任務線開的委託（沒有中間人）：接下就付預付（0ia）；快照在預付之前拍，撤退回到進去之前時預付跟著回去
  const advance = advanceOf(run, commissionRules(k))
  return [draft(state, 'commission.enter', 'entered', `你進了「${def.name ?? def.id}」，共 ${stagesOf(run)} 個階段。`, [
    { op: 'snapshot.take', kind: 'entry', label: '進入副本前', owner: def.id },
    // 上一趟失敗留下的記號到這裡就沒有用了（回退之後它由 rewind.keep 帶過去，不是從快照來的）
    ...(state.ext[FAILED_EXT] !== undefined ? [{ op: 'ext', key: FAILED_EXT, value: null } as Change] : []),
    runChange(run),
    ...advance.changes,
  ], { timeline: [beat], ...(advance.lines.length > 0 ? { narration: { results: advance.lines } } : {}) })]
}

// ---- 選面 ----

export function chooseFace(k: Kernel, state: GameState, face: Face): ReportDraft {
  const run = needRun(state)
  if (run.step !== 'face') throw new ActionBlocked(STEP_TEXT[run.step])
  const view = faceViews(k, run, false, state).find((f) => f.face === face)
  if (!view) throw new ActionBlocked('沒有這一面。')
  if (view.block) throw new ActionBlocked(view.block)
  const n = run.stage
  // 輔助面先結算（COMMISSIONS 6.2 節：先結算輔助面，再進玩家選的那一面，所以拿到的連動這個階段就生效）
  const aux = settleAux(k, state, { ...run, step: 'branch', face })
  const next: Run = aux ? aux.run : { ...run, step: 'branch', face }
  const lines = aux?.lines ?? []
  return draft(state, 'commission.face', 'face', `第 ${n} 階段：你選了${FACE_NAME[face]}面。`, [
    // 階段開始時存一份（只留最新的一份）：第一筆變更，存的是還沒選面的狀態（戰敗的「回到這個階段開始時」回到這裡）
    { op: 'snapshot.take', kind: 'stage', label: `${stageName(run.def, n)}開始時`, owner: run.def.id, replace: true },
    ...(aux?.changes ?? []),
    runChange(next),
  ], {
    ...(aux && aux.timeline.length > 0 ? { timeline: aux.timeline } : {}),
    ...(lines.length > 0 ? { narration: { results: lines } } : {}),
    // 0ip-M：stage 觸發點不在這裡放（選完面、還沒選路時跳出事件，玩家不知道是哪裡的事）；改到 chooseBranch：按「出發」、這一段開起來之後才觸發
  })
}

/**
 * 導演篩事件用的 where：委託的類型、這一面、目標勢力、第幾階段與是不是最後一個（M7-engine-C，AUD-E9）、詞條（EVENTS 4.4 節）、
 * 委託的區（district）與這一段這一面的地圖（map：special_map 的 id；那一面沒寫地圖就不帶；M7-engine-H BN1）。
 * stage 與 pressure 兩個觸發點、內海與輿論面的 setup.where 共用。
 * kind 是全 id 與短碼兩個都給（v0.1.8 G2）：內建的事件寫短碼（rescue），玩家與匯入的世界包寫全 id（ct_type_rescue）也對得上；沒有前綴的類型就一個字串。
 * sheet 是現實面現在站的圖頁（r53 甲 5：辦公大樓的大廳和辦公室樓層是同一張地圖，事件寫的地方要對得上人在的那一頁）；沒給就不帶。
 */
export const stageWhere = (run: Run, face: Face, sheet?: string): Record<string, unknown> => {
  const map = run.def.stages[run.stage - 1]?.faces[face]?.map
  const code = typeShortCode(run.def.kind)
  return {
    kind: code === run.def.kind ? code : [run.def.kind, code], face, faction: run.def.target_faction, stage: run.stage, last: isLast(run), ...(run.def.modifiers ? { tags: clone(run.def.modifiers) } : {}),
    ...(typeof run.def.district === 'string' ? { district: run.def.district } : {}), ...(typeof map === 'string' ? { map } : {}), ...(sheet !== undefined ? { sheet } : {}),
  }
}

/**
 * 詞條的 alert_rise（M7-engine-followups-5 GP10）：這一段現實面的地圖上，報告裡每一筆往上加的警戒照它加減（最少 0；往下的不動）。
 * 警戒的變更是 { op: meter } 直接寫的，不經過量表的 adjust，所以由 report.before 補一筆差額。
 */
export function alertRiseChanges(state: GameState, changes: readonly Change[]): Change[] | undefined {
  const run = readRun(state)
  if (!run || run.step !== 'play' || run.face !== 'meat' || !run.map || !run.def.mod_fx) return undefined
  const rise = effectsFor(run, run.stage).alertRise
  if (rise === 0) return undefined
  let adj = 0
  for (const c of changes) {
    if (c.op !== 'meter' || c.kind !== 'alert' || c.key !== run.map || typeof c.delta !== 'number' || c.delta <= 0) continue
    adj += Math.max(0, c.delta + rise) - c.delta
  }
  return adj !== 0 ? [{ op: 'meter', kind: 'alert', key: run.map, delta: adj }] : undefined
}

/**
 * 這一段的地圖還沒開時事件等加減的警戒（0h4）：事件的 alert 效果沒寫 key，解成「主角所在的那張地圖」，進段前人站在街區（或店、家）的地圖上，
 * 那一筆就記在那張實例的量表裡，地圖開起來時警戒從 run.alert 起算，那一筆就不見了（進段日誌寫「警戒 設為 0」把它抹掉）。
 * 這裡在 report.before 把這種加減併進 run.alert 與 run.alert_pre（一筆一份報告，text 用那份報告的摘要），並把那張實例的量表設回原來的值（不留孤兒）；
 * 開地圖時 stageParts 把 alert_pre 算進起始警戒與起始明細。這一段的地圖開著時照舊記在那張地圖（explore 的對帳管明細）；只看 delta（set 是內建的開地圖與收圖）。
 */
export function preMapAlertChanges(k: Kernel, state: GameState, draft: Pick<ReportDraft, 'changes' | 'outcome'>): Change[] | undefined {
  const run = readRun(state)
  if (!run || run.step === 'done' || (run.map && state.maps.instances[run.map])) return undefined
  let delta = 0
  const keys: string[] = []
  for (const c of draft.changes) {
    if (c.op !== 'meter' || c.kind !== 'alert' || typeof c.key !== 'string' || typeof c.delta !== 'number' || !state.maps.instances[c.key]) continue
    delta += c.delta
    if (!keys.includes(c.key)) keys.push(c.key)
  }
  if (keys.length === 0) return undefined
  // 同一份報告自己改了 run（極少）就以它的為底
  let base = run
  for (const c of draft.changes) if (c.op === 'ext' && c.key === EXT && isRecord(c.value)) base = c.value as unknown as Run
  const alert = clamp(base.alert + delta, 0, 100)
  const n = alert - base.alert
  const summary = draft.outcome?.summary
  const next: Run = { ...base, alert, peak: Math.max(base.peak, alert) }
  if (n !== 0) next.alert_pre = [...(base.alert_pre ?? []), { why: 'other', n, text: typeof summary === 'string' && summary !== '' ? summary : '開始之前發生的事讓警戒有了變化' }]
  return [...keys.map((key): Change => ({ op: 'meter', kind: 'alert', key, set: meterOf(k, state, 'alert', key) })), runChange(next)]
}

/**
 * 警戒漲到門檻（EVENTS 3.1 節：壓力條跨過 60）：這個階段第一次到，就接一份 commission.pressure，帶 pressure 觸發點，導演多擲一次（15%）；
 * 同一階段發過就不再發（run.pressured）；開地圖時就已經在門檻以上的不算「跨過」（chooseBranch 開地圖時就記成發過）。
 * 只看現實面、地圖還開著的時候；戰鬥中不發（戰鬥的每一步不跑回合流程，導演看不到它），打完那一份報告再發。
 */
export function pressureDraft(k: Kernel, state: GameState, run: Run): ReportDraft | undefined {
  if (run.pressured || run.step !== 'play' || run.face !== 'meat' || !run.map || !state.maps.instances[run.map] || !k.meters.get('alert')) return undefined
  if (meterOf(k, state, 'alert', run.map) < commissionRules(k).pressure_at) return undefined
  const text = '警戒升高了，附近的氣氛不對勁。'
  const at = state.maps.at
  return draft(state, 'commission.pressure', 'pressure', text, [runChange({ ...run, pressured: true })], {
    triggers: [{ point: 'pressure', where: stageWhere(run, 'meat', at?.map === run.map ? at.sheet : undefined) }],
  })
}

// ---- 選分支 ----

const SKILL_ATTR: Record<string, string> = { stealth: 'reflex', perform: 'charm', negotiate: 'charm', seduce: 'charm', mechanics: 'tech', interface: 'intellect', athletics: 'body' }
const DEFAULT_SKILLS: Partial<Record<BranchKind, string[]>> = { stealth: ['stealth', 'perform'], talk: ['negotiate', 'seduce'] }

interface Rolled { roll: ReturnType<typeof rollCheck>; skill: string }

/** 擲一次檢定（主角）：幾種基本功都行時取合計最高的。骰面從存檔的亂數導出，報告裡的 rng 變更讓下一次換一顆。 */
function rollFor(k: Kernel, state: GameState, skills: string[], dc: number | ((skill: string) => number), purpose: string, tags: string[]): Rolled {
  const actor = state.pc
  if (!actor || !state.actors[actor]) throw new ActionBlocked('還沒有主角。')
  let best: Rolled | undefined
  for (const skill of skills) {
    const attr = ((k.content.get('skill', skill)?.attr as string | undefined) ?? SKILL_ATTR[skill] ?? 'charm') as never
    // 詞條的 checks 照基本功改 DC（M7-engine-followups-5 GP10）：DC 不一樣時比「合計 − DC」
    const roll = rollCheck(k.stats, state, { actor, attr, skill, dc: typeof dc === 'number' ? dc : dc(skill), purpose, tags })
    if (!best || roll.total - roll.dc > best.roll.total - best.roll.dc) best = { roll, skill }
  }
  return best!
}

const passedRoll = (r: Rolled): boolean => r.roll.degree === 'critical' || r.roll.degree === 'success'

const rollBeat = (k: Kernel, state: GameState, r: Rolled, text: string): ReportDraft['timeline'][number] => ({
  layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), tag: 'commission.roll', roll: r.roll, // skill_name：基本功是 0 級時核心的骰值不留那一項（值是 0 的加值被濾掉），日誌的「擲骰：○○」會退回屬性名（機械寫成技術）；名字隨拍帶著（0i8）
  data: { skill: r.skill, skill_name: k.stats.skillName(r.skill), dc: r.roll.dc },
  text: `${text}（${k.stats.skillName(r.skill)}）：${DEGREE_NAME[r.roll.degree]}（骰 ${r.roll.natural}，合計 ${r.roll.total}，對 DC ${r.roll.dc}）`,
})

interface MapPlan {
  changes: Change[]
  map: string
  /** 人站的那一張圖頁（接著上一段走、代勞時不一定是這一面寫的 sheet） */
  sheet: string
  start_alert: number
  /** 這一段開始時的警戒由哪幾筆組成（加總等於 start_alert） */
  alert_parts: AlertPart[]
  frozen: boolean
  /** 這一段的目標一句話（進這一段那份報告的摘要第一句） */
  goal_text: string
  /** 給玩家看的一句話：連動怎麼幫上忙 */
  notes: string[]
  /**
   * 開圖時的現場（notes 的一部分，0lc-A）：接著走、門還開著、守衛換崗或沒有新的守備、連動生效、直接到了遭遇的地方。
   * 這幾句說明「人站在哪、前面有什麼」，也接進進場那份報告的摘要（日誌只顯示摘要，不顯示 results）。
   */
  scene: string[]
}

/** 進場那一份的 narration.next（0lc-A）：這一段的目標，標明是進場之後才做、還沒發生的事（寫正文的 <report>.next）。 */
const goalAhead = (goalText: string): string => `這一段的目標（進場之後在地圖上自己去做，還沒發生）：${goalText}`

function sheetIdOf(k: Kernel, face: FaceDef): { map: ReturnType<typeof mapDef>; sheet: string } {
  const map = mapDef(k, String(face.map))
  return { map, sheet: face.sheet ?? map.sheets[0]!.id }
}

/** 連動 controls 的效果：true 是這張地圖每一張圖的全部控制區，清單原樣；寫成 "<圖的 id>:<區塊>"（探索認的寫法）。 */
function controlledZones(map: ReturnType<typeof mapDef>, want: true | string[] | null): string[] {
  if (want === null) return []
  const all = want === true ? map.sheets.flatMap((sh) => (sh.controls ?? []).flatMap((c) => c.zones.map((z) => `${sh.id}:${z}`))) : want
  return [...new Set(all)]
}

/** 接管的區是哪個連動（ext.controlled_by；畫面滑過門時寫連動的名字）：同一區好幾個連動都管時，先拿到的算。 */
function controlledBy(map: ReturnType<typeof mapDef>, run: Run, n: number): Record<string, string> {
  const out: Record<string, string> = {}
  for (const l of run.links) {
    const def = run.def.links[l.id]
    const want = def?.effect?.controls
    if (!def || want === undefined || (def.effect?.stage ?? (l.aux ? l.from : l.from + 1)) !== n) continue
    for (const z of controlledZones(map, want)) if (!(z in out)) out[z] = def.name
  }
  return out
}

/** 這件戰敗事件只在內海演（內容的 net: true） */
const netOnlyDefeat = (k: Kernel, id: unknown): boolean => typeof id === 'string' && k.content.get<{ id: string; net?: boolean }>('defeat_event', id)?.net === true

/**
 * 開這一段的地圖（現實面）：照連動的效果算遭遇與入口、寫好實例的 ext、把警戒放到新的實例上。
 * alertFrom 是這一段開始前的警戒；失敗的潛行再加 stealth_fail_alert。
 * 守衛照 SITES 12.5 節分站（guards.ts）：ext.guards.main（這一段的主遭遇）與 ext.guards.extra（詞條多的那一組），各有名字、交代與每個成員站哪個 G。
 * 同一張地圖接著走（0la-A；resume.ts）：上一段也是現實面、用同一張地圖時，人站在上一段做完的那一格（不是這條路的入口）；
 * 前面的段打倒的崗位不放人（guards.ts 的 pickPost）。resume（從撤離點離開再進）時照舊從入口開始。代勞（直接到遭遇的地方，沒有守衛時到 ★ 旁邊；goal.ts 的 skipStand）優先。
 * 「門還開著」只說人出發的那一張圖頁上的門（0lf-A；別層撬開的門照舊寫回實例，只是不寫進日誌）。
 */
function planMeat(k: Kernel, state: GameState, run: Run, b: BranchDef, extraAlert: number, resume?: number): MapPlan {
  const rules = commissionRules(k)
  const def = run.def
  const n = run.stage
  const face = faceOf(run, n, 'meat')!
  const fx = effectsFor(run, n)
  const baseGrade = gradeOf(def.grade)!
  // resume：離開了地圖又回來，警戒照離開時的（連動的加減與失敗的加成不再算第二次）
  const start = resume !== undefined ? clamp(resume, 0, 100) : clamp(run.alert + fx.alertDelta + extraAlert, 0, 100)
  // 警戒到 100：最後一個階段的遭遇升一級（G9；最高 V）
  const hard = isLast(run) && start >= rules.hard_alert
  // 事件的 commission_mod harder（M7-engine-I GH-11）：和警戒滿格同一個效果，兩個都有只升一次
  const grade = hard || fx.harder ? Math.min(5, baseGrade + rules.hard_grade_up) : baseGrade
  const { map, sheet: sheetId } = sheetIdOf(k, face)
  const sheet = new Sheet(map.sheets.find((s) => s.id === sheetId)!)
  const plan = planGuards(k, state, run, face, sheet, grade)
  const { guards, post, second } = plan
  // 增援：詞條可以換勢力、改人數（0 是這一段沒有增援）；跟著這一段碰到的那一場，這一段一場都沒有就不另外生
  const reinforceN = Object.keys(guards).length > 0 ? (fx.reinforce?.count ?? rules.reinforce_count) : 0
  const reinforceFaction = guardFaction(k, state, fx.reinforce?.faction ?? def.target_faction, grade, 'minion')
  const scoutedGuards = (run.setup.scouted?.guards ?? []).includes(n)
  const stealth = run.route.at(-1)?.stealth === true
  // 內海那邊接管了控制節點：連動寫明的控制區（或這張地圖全部的）進 ext.controlled，探索本來就認；是哪個連動接管的另寫 controlled_by
  const controlled = controlledZones(map, fx.controls)
  const by = controlledBy(map, run, n)
  // 代勞（連動 skip_explore）：出發就站在崗位上、右、下、左第一個站得上去的格子，探索進圖那一步跳「要先動手嗎」；
  // 這一段沒有守衛（最後一段是動手的檢定、崗位前面的段都清掉了）就站在 ★ 旁邊（goal.ts 的 skipStand；0lf-A）
  const skip = fx.skip ? skipStand(k, run, sheet, plan) : undefined
  const direct = skip?.to === 'guard'
  const ext: Record<string, unknown> = {
    commission: def.id, stage: n, grade: baseGrade, dc_base: dcBaseOf(rules, baseGrade), guards,
    // 前面的階段拿到的憑證（0i8）：這一段的地圖也認
    ...((run.keys?.length ?? 0) > 0 ? { keys: [...run.keys!] } : {}),
    ...(controlled.length > 0 ? { controlled } : {}),
    ...(Object.keys(by).length > 0 ? { controlled_by: by } : {}),
    reinforce: Array.from({ length: reinforceN }, (_, i) => foeRef(def, n, grade, 'minion', `r${i + 1}`, undefined, reinforceFaction)),
    // 守備沒有踩到：敵人佔先機（G7；先攻擲兩顆取高）；踩到了就沒有
    ...(scoutedGuards ? {} : { edge: 'foe' }),
    ...(stealth ? { stealth: true, ...(run.route.at(-1)?.kind === 'talk' ? { cover: 'talk' } : {}) } : {}),
    ...(direct && Object.keys(guards).length > 0 ? { direct: true } : {}),
    // 這一段要拿的東西（0la-A）：探索只在這個標記的 T 上列「拿取」；目標不是 take 的段不寫，T 上不列（不再誤導成每個目標點都能拿）
    ...(face.goal?.kind === 'take' ? { take: face.goal.at } : {}),
    origin: {
      by: 'commission', commission: def.id, stage: n, face: 'meat',
      // 決定性的一步（最後一個階段）的戰鬥：直播目標的 stage: 'decisive' 與 decisive_clear 看它（M7-engine-G BL1）
      ...(isLast(run) ? { decisive: true } : {}),
      // 這件委託到現在拿到的連動 id（橋權：mech 看資料裡 mech_stand_down 的連動有沒有拿到；M6-mech-counter，W12）
      links: run.links.map((l) => l.id),
      // 內海專用的戰敗事件（net: true：被釘在節點上那幾件）不帶進現實面（v0.1.7 D14）：讓戰敗系統照對手的勢力選
      ...(def.defeat_event !== undefined && !netOnlyDefeat(k, def.defeat_event) ? { defeat_event: def.defeat_event } : {}),
      ...(typeof def.employer === 'string' ? { employer: def.employer } : isText((run.setup.terms as { employer?: unknown } | undefined)?.employer) ? { employer: (run.setup.terms as { employer: string }).employer } : {}),
    },
  }
  // 接著上一段走（0la-A）：同一張地圖、上一段走現實面；從撤離點離開再進（resume）的、代勞直接到遭遇（或 ★）那裡的不接
  // 指定的人只剩人腳下那一格的崗位可站（v0.1.8 G2；pickPost）時也不接：從入口走進來
  const back = resume === undefined && !skip ? resumePlace(k, run, face, map) : undefined
  const cont = back && Object.keys(guards).length > 0 && post && back.sheet === sheetId && back.at[0] === post.at[0] && back.at[1] === post.at[1] ? undefined : back
  const startSheet = skip?.sheet ?? cont?.sheet ?? sheetId
  const opened = openMap(k, state, String(face.map), { owner: def.id, sheet: startSheet, at: skip?.at ?? cont?.at ?? (b.entry as string), ext })
  const changes: Change[] = [...opened.changes]
  // 前面的段在同一張地圖上開過的門（0iw-B；doors.ts）：新的實例一開始就是開的（整張地圖每一張圖頁都寫回）
  const doors = reopenDoors(k, run, String(face.map), opened.id)
  changes.push(...doors.changes)
  // 日誌只說人出發的那一張圖頁上的門（0lf-A）：換到同一張地圖的別層（例：貨櫃場 堆場 → 碼頭），上一層撬開的門不在眼前，不寫「門還開著」
  const doorsHere = doorsOn(doors.changes, startSheet)
  if (k.meters.get('alert')) changes.push({ op: 'meter', kind: 'alert', key: opened.id, set: start })
  const notes: string[] = []
  // 開圖時的現場（0lc-A）：這幾句也接進摘要，日誌看得到人為什麼站在這裡、前面還有什麼
  const scene: string[] = []
  const place = (line: string): void => { notes.push(line); scene.push(line) }
  if (cont) place('接著上一段做完的地方走，不必從入口重新進來。')
  if (doorsHere > 0) place(doorsHere === 1 ? '前面的階段打開的那扇門還開著。' : `前面的階段打開的 ${doorsHere} 扇門還開著。`)
  // 前面的段打倒的守衛不再出現（0la-A）：這一段的人換到別的崗位，或沒有空的崗位、這一段不放
  const gone = plan.taken === 'gone'
  if (plan.taken === 'moved' && post) place(`前面的階段打倒的守衛不會再出現；這一段的守備在${post.name}。`)
  if (gone) place('這裡的守衛前面的階段已經打倒了，這一段沒有新的守備。')
  const linkFrom = fx.from.filter((id) => !id.startsWith('mod:'))
  if (linkFrom.length > 0) place(`連動生效：${linkFrom.map((id) => def.links[id]?.name ?? id).join('、')}。`)
  if (!gone && plan.ranks.length < (plan.noMain ? 0 : (face.encounter?.length ?? 0))) notes.push(`守備只剩 ${plan.ranks.length} 個。`)
  if (!gone && plan.ranks.length > plan.base.length) notes.push('對方認得你，守備多了人。')
  if (fx.extra && second) notes.push(`${second.name ?? second.id}多了一組人。`)
  // 照人數縮減的要讓玩家看得出來（守備與詞條多的那一組各說一次）
  if (!gone && plan.placed < plan.wanted) notes.push(`隊伍只有 ${plan.squad} 人，守備照人數縮減：${plan.wanted} 個減成 ${plan.placed} 個（預算 ${Math.max(0, plan.budget)} 點）。`)
  if (plan.extraCut > 0) notes.push(`隊伍只有 ${plan.squad} 人，${second?.name ?? second?.id}那一組也照人數縮減了 ${plan.extraCut} 個。`)
  if (controlled.length > 0) notes.push('內海那邊接管了控制節點，那幾區的監視器與門鎖聽你的。')
  if (skip) place(skip.to === 'guard' ? '不必探索，直接到了遭遇的地方。' : '不必探索，直接到了目標的地方。')
  if (fx.plus.length > 0) notes.push(post ? `之前的事讓守備多了 ${fx.plus.length} 個人。` : gone ? '之前的事該讓守備多幾個人，但這裡的崗位前面的階段都清掉了，沒有算。' : '之前的事該讓守備多幾個人，但這張地圖沒有保全崗，沒有算。')
  if (hard) notes.push('警戒滿了，這一段的敵人高了一級。')
  else if (fx.harder) notes.push('之前的事讓這一段變難了：敵人高了一級。')
  // 這一段的目標（進這一段那份報告的摘要第一句；和開圖之後 goalView().text 是同一句）
  const goal = face.goal
  const star = starOf(k, run, { taken: false })
  const fight = goal === undefined || goal.kind === 'fight'
  const at = opened.changes.flatMap((c) => (c.op === 'map.at' && c.to ? [c.to as { sheet: string; x: number; y: number }] : [])).at(0)
  const far = star && at && at.sheet === star.sheet ? Math.abs(at.x - star.at[0]) + Math.abs(at.y - star.at[1]) : Number.POSITIVE_INFINITY
  const goal_text = goalText(k, run, { star, hasGuards: fight && Object.keys(guards).length > 0, taken: false, here: far <= (fight ? 1 : 0) })
  const alert_parts = resume !== undefined ? replayParts(run.alert_parts, run.start_alert ?? run.alert, start) : stageParts(k, run, n, extraAlert, start)
  return { changes, map: opened.id, sheet: startSheet, start_alert: start, alert_parts, frozen: fx.frozen, goal_text, notes, scene }
}

/**
 * 別的面的玩法（活動 face.net、face.opinion）的開法：setup 帶這一段的條件，origin 是這件委託。
 * 內海面多給（dev/adr/0018 第九節；defeat_event 這一面自己寫的優先，null 是不帶，沒寫才用委託的，dev/adr/0113）：fx（連動對這一段的效果，副本算好了給）、trace（整趟到目前為止的追蹤度）、decisive、where、employer；
 * 面的資料（layer、encounter、lace、facility、objective、controls）原樣帶過去。
 */
/**
 * 輿論面的 setup.opinion：副本的 opinion_setup 蓋上這一面的 rounds、opponent（對手的欄位一個一個蓋）。
 * 一樣東西都沒有（副本沒寫 opinion_setup，這一面也沒寫 rounds、opponent）整步不成立；資料檢查先擋，這裡是保險。
 */
function opinionOf(run: Run, face: FaceDef): Record<string, unknown> {
  const base = run.def.opinion_setup
  if (!base && face.rounds === undefined && face.opponent === undefined) throw new ActionBlocked('這件委託沒有寫輿論戰的設定。')
  const out: Record<string, unknown> = base ? clone(base) as unknown as Record<string, unknown> : {}
  // from_links 寫了 stage 的列（事件效果 commission_link 給的；M7-engine-C）只在那個階段算：別的階段的拿掉，這一段的刪掉 stage 再交給 opinion
  if (base?.from_links) {
    const rows = base.from_links.filter((l) => l.stage === undefined || l.stage === run.stage).map(({ stage: _s, ...row }) => clone(row))
    if (rows.length > 0) out.from_links = rows
    else delete out.from_links
  }
  // 詞條的 opinion（mod_fx；GQ6 (a)）：這一段生效的列
  const mods = effectsFor(run, run.stage).opinion
  if (mods.length > 0) out.mods = mods
  if (face.rounds !== undefined) out.rounds = face.rounds
  if (face.opponent !== undefined) {
    const mine = typeof face.opponent === 'string' ? { id: face.opponent } : face.opponent
    const was = typeof out.opponent === 'string' ? { id: out.opponent } : isRecord(out.opponent) ? out.opponent : {}
    out.opponent = { ...was, ...clone(mine) }
  }
  return out
}

/** 這一段對內海面有效果的連動的名字（事件給的 mod: 不算；只列效果碰到內海的）：內海進場那一句寫「連動生效」用（0ll-D） */
function linkNames(run: Run): string[] {
  const n = run.stage
  const out: string[] = []
  for (const l of run.links) {
    const def = run.def.links[l.id]
    const ef = def?.effect
    if (!def || !ef || (ef.stage ?? (l.aux ? l.from : l.from + 1)) !== n) continue
    if (ef.encounter_half || ef.foes_minus || ef.skip_explore || ef.trace_start || ef.trace_half || ef.lace_down || ef.gate_open || ef.near_core) out.push(def.name ?? l.id)
  }
  return out
}

function faceLaunch(run: Run, b: BranchDef, stealth: boolean, team?: string[], bribeFavor?: number, gradeUp = 0): Launch {
  const face = faceOf(run)!
  // 事件的 commission_mod harder（M7-engine-I GH-11）：別的面的等級也升（最高 V）
  const baseGrade = gradeOf(run.def.grade)
  const grade = baseGrade !== undefined && effectsFor(run, run.stage).harder ? Math.min(5, baseGrade + gradeUp) : baseGrade
  const { branches: _b, gives: _g, goal: _goal, locked_by: _l, ...rest } = face
  const net = run.face === 'net'
  const opinion = run.face === 'opinion'
  // 輿論面的 rounds、opponent 已經併進 opinion，record 是給里程碑那一拍的：都不再當面的資料原樣帶過去
  if (opinion) { delete rest.rounds; delete rest.opponent }
  delete rest.record
  const terms = run.setup.terms as { employer?: unknown } | undefined
  const employer = typeof run.def.employer === 'string' ? run.def.employer : isText(terms?.employer) ? terms.employer : undefined
  return {
    kind: FACE_ACTIVITY[run.face as Exclude<Face, 'meat'>],
    setup: {
      commission: run.def.id, stage: run.stage, face: run.face, branch: b.id, branch_kind: b.kind, stealth, grade, faction: run.def.target_faction,
      links: run.links.map((l) => l.id), alert: run.alert, ...clone(rest),
      ...(net ? {
        fx: netFx(effectsFor(run, run.stage), linkNames(run)), trace: run.trace, decisive: isLast(run), where: stageWhere(run, 'net'),
        // 預備（net_trace_start）整趟只在第一個內海階段加一次：前面已經走過內海階段的，告訴 netrun 不要再加（M3 審查應修 1）
        ...(run.route.some((r) => r.face === 'net') ? { prep_done: true } : {}),
        // 進網內的人：有橋、有甲板的；沒有的留在現實當輔助（M3 審查應修 5）。沒有甲板功能的世界不給（整隊）
        ...(team ? { party: team } : {}),
        // 戰敗事件（使用者 2026-12-11、dev/adr/0113）：這一面自己寫了 defeat_event（上面的 rest 已帶；字串用那一件、null 是不帶）就照它；沒寫才用委託共用的那一件
        ...(run.def.defeat_event !== undefined && !Object.prototype.hasOwnProperty.call(rest, 'defeat_event') ? { defeat_event: run.def.defeat_event } : {}),
        ...(employer !== undefined ? { employer } : {}),
      } : {}),
      // 輿論面（dev/adr/0020 第六節）：副本的 opinion_setup 蓋上這一面的設定、前面階段走過的路、是不是決定性的一步、導演篩事件用的 where、委託人、分支的開場加減、編輯台與帶的料
      ...(opinion ? {
        opinion: opinionOf(run, face), route: clone(run.route.filter((r) => r.stage < run.stage)), decisive: isLast(run), where: stageWhere(run, 'opinion'),
        ...(employer !== undefined ? { employer } : {}),
        // 收買被接受時委託人好感掉多少：讀 commission 的規則 op_bribe_favor（opinion 不另寫死）
        ...(bribeFavor !== undefined ? { bribe_favor: bribeFavor } : {}),
        ...(b.open ? { open: clone(b.open) } : {}),
        ...(run.pick?.desk ? { desk: clone(run.pick.desk) } : {}), ...(run.pick?.bring ? { bring: [...run.pick.bring] } : {}), ...(run.pick?.outsource !== undefined ? { outsource: run.pick.outsource } : {}),
      } : {}),
    },
    // 輿論面被帶走時先開戰敗事件（M5-defeat-entry）：副本自訂的戰敗事件放在 origin.ext（和戰鬥同一個慣例），戰敗的入口讀得到
    origin: { by: 'commission', ref: run.def.id, ext: { commission: run.def.id, stage: run.stage, face: run.face, ...(opinion && run.def.defeat_event !== undefined ? { defeat_event: run.def.defeat_event } : {}) } },
  }
}

/** 選輿論面時帶的編輯台與料（原樣放進 setup，介面在選分支之前先問好）：格式不對整步不成立。 */
function pickOf(input: BranchInput): RunPick | undefined {
  const out: RunPick = {}
  if (input.desk !== undefined) {
    if (!Array.isArray(input.desk)) throw new ActionBlocked('坐編輯台的人要是名單（desk 是陣列）。')
    out.desk = clone(input.desk)
  }
  if (input.bring !== undefined) {
    if (!Array.isArray(input.bring) || input.bring.some((x) => !isText(x))) throw new ActionBlocked('帶進牌庫的料要是素材 id 的名單（bring 是字串的陣列）。')
    out.bring = [...input.bring]
  }
  if (input.outsource !== undefined) {
    if (!isText(input.outsource)) throw new ActionBlocked('外包要寫是名冊上的誰（outsource 是角色的 id）。')
    out.outsource = input.outsource
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/** 選分支時選填的輸入：選了輿論面時 desk（坐編輯台的人）、bring（帶進牌庫的料）、outsource（外包給誰）原樣放進 face.opinion 的 setup。 */
export interface BranchInput {
  desk?: unknown[]
  bring?: string[]
  outsource?: string
}

export function chooseBranch(k: Kernel, state: GameState, branchId: string, input: BranchInput = {}): ReportDraft {
  const run = needRun(state)
  if (run.step !== 'branch' || !run.face) throw new ActionBlocked(STEP_TEXT[run.step])
  const face = faceOf(run)!
  const b = face.branches.find((x) => x.id === branchId && listed(run, x))
  if (!b) throw new ActionBlocked('這一面沒有這條路。')
  const block = branchBlock(k, state, run, b)
  if (block) throw new ActionBlocked(block)

  const rules = commissionRules(k)
  const n = run.stage
  const changes: Change[] = []
  const timeline: ReportDraft['timeline'] = []
  const lines: string[] = []
  let roll: RouteEntry['roll']
  // 潛行與交涉：選了擲一次（DC 基準 = 10 ＋ 等級 × 2；帶 infiltrate 標籤）。過了這一段是潛行的，沒過警戒 +10、照強攻走
  if (b.kind === 'stealth' || b.kind === 'talk') {
    const skills = rollSkills(b)!
    const dcs = rollDcs(k, run, skills)
    const r = rollFor(k, state, skills, (skill) => dcs[skills.indexOf(skill)]!, `commission/${run.def.id}/${n}/branch`, ['commission', 'infiltrate', b.kind])
    changes.push({ op: 'rng', advance: 1 })
    roll = passedRoll(r) ? 'pass' : 'fail'
    timeline.push(rollBeat(k, state, r, b.kind === 'stealth' ? '潛進去' : '交涉'))
  }
  if (b.need && 'cash' in b.need && b.need.cash > 0) {
    changes.push({ op: 'cash', delta: -b.need.cash })
    lines.push(`付了 ${formatAmount(b.need.cash)} 現金。`)
  }
  const entry: RouteEntry = { stage: n, face: run.face, branch: b.id, kind: b.kind, ...(roll ? { roll } : {}), ...(roll === 'pass' ? { stealth: true } : {}), ...(run.face === 'meat' ? { fought: false } : {}) }
  const next: Run = { ...run, step: 'play', branch: b.id, route: [...run.route, entry], won: false, checked: false, done: false }
  delete next.scene
  delete next.no_gives
  delete next.pick
  const pick = run.face === 'opinion' ? pickOf(input) : undefined
  if (pick) next.pick = pick
  const how = roll === 'pass' ? '成功了，這一段是悄悄進去的。' : roll === 'fail' ? `沒有成功，警戒 +${rules.stealth_fail_alert}，只好照強攻走。` : ''
  const launch: Launch[] = []
  let goalLine = ''
  let sceneLine = ''
  let sheet: string | undefined
  const after: string[] = []
  if (run.face === 'meat') {
    const plan = planMeat(k, state, { ...run, route: next.route }, b, roll === 'fail' ? rules.stealth_fail_alert : 0)
    changes.push(...plan.changes)
    next.map = plan.map
    sheet = plan.sheet
    next.start_alert = plan.start_alert
    next.alert_parts = plan.alert_parts
    delete next.alert_pre // 開地圖之前加減的已經算進起始警戒與起始明細（0h4）
    next.frozen = plan.frozen
    if (plan.start_alert >= rules.pressure_at) next.pressured = true
    lines.push(...plan.notes)
    // 目標標明是「這一段的目標」（0lc-A）：摘要是系統記下的結果，沒有標籤的祈使句會被當成已經做完的事；
    // 同一句也放 narration.next（這一步之後才會發生、還沒發生的事），進場那份正文只寫到進場為止
    if (plan.goal_text) {
      goalLine = `這一段的目標：${plan.goal_text}`
      after.push(goalAhead(plan.goal_text))
    }
    sceneLine = plan.scene.join('')
  } else {
    // 別的面：把它的玩法開起來，等它的 activity.end（M3、M5）
    launch.push(faceLaunch({ ...run, ...(pick ? { pick } : {}) }, b, roll === 'pass', run.face === 'net' && k.stats.hasStat('deck_grade') ? netTeam(k, state) : undefined, opinionFaceRules(k).op_bribe_favor, commissionRules(k).hard_grade_up))
    delete next.map
  }
  changes.push(runChange(next))
  // 現實面：摘要第一句寫這一段的目標（日誌的第一則和 ★ 對得起來；SITES 12.5 節「每一段的目標」），最後接開圖時的現場（0lc-A）
  const out = draft(state, 'commission.branch', roll ?? 'chosen', `${goalLine}第 ${n} 階段・${FACE_NAME[run.face]}面：走「${branchName(b)}」。${how}${sceneLine}`, changes, {
    timeline, narration: { results: lines, ...(after.length > 0 ? { next: after } : {}) },
    ...(launch.length ? { launch } : {}),
    // 0ip-M：這一段的 stage 觸發點在選好路、這一段開起來之後才放（以前在選面那一份；玩家還在選路，就跳出沒交代地點與人物的事件）
    triggers: [{ point: 'stage', where: stageWhere(run, run.face!, sheet) }],
  })
  return out
}

// ---- 里程碑 ----

/** 這一段做完：時間 +2 小時（G2）、給連動、把這張地圖的警戒收回狀態、關地圖、進下一個階段（最後一個是 done，接著 finish）。 */
export function milestone(k: Kernel, state: GameState): ReportDraft {
  const run = needRun(state)
  if (run.step !== 'play') throw new ActionBlocked(STEP_TEXT[run.step])
  if (!achieved(k, state, run)) throw new ActionBlocked('這一段的目標還沒有達成。')
  const rules = commissionRules(k)
  const n = run.stage
  const face = faceOf(run)
  const changes: Change[] = []
  const lines: string[] = []
  if (rules.stage_minutes > 0) changes.push({ op: 'time', minutes: rules.stage_minutes })
  // 輿論戰開打前的快照（face.opinion 存的，重來這一場用）：這一場已經交回，留著只是佔地方
  for (const sn of state.snapshots) if (sn.kind === 'opinion' && sn.owner === run.def.id) changes.push({ op: 'snapshot.drop', id: sn.id })

  // 警戒：收回這張地圖的；連動「警戒不漲」是回到這一段開始的樣子
  let alert = run.alert
  if (run.face === 'meat' && run.map) {
    alert = clamp(run.frozen ? (run.start_alert ?? run.alert) : meterOf(k, state, 'alert', run.map), 0, 100)
    if (state.maps.at?.map === run.map) changes.push({ op: 'map.at', to: null })
    if (state.maps.instances[run.map]) changes.push({ op: 'map.close', id: run.map })
  }
  const links = [...run.links]
  // 這一段拿到的憑證（地圖 ext.keys）帶到下一段（0i8）；地圖在關掉之前讀
  const inst = run.face === 'meat' && run.map ? state.maps.instances[run.map] : undefined
  const keys = [...new Set([...(run.keys ?? []), ...(isRecord(inst?.ext) && Array.isArray(inst.ext.keys) ? inst.ext.keys.filter((x): x is string => typeof x === 'string') : [])])]
  // 這一段在地圖上開過的門記下來（0iw-B；doors.ts）：後面的段再開同一張地圖時還開著；地圖在關掉之前讀
  const doors = rememberDoors(k, state, run)
  // 這一段打倒的守衛與做完時人站的格子（0la-A；resume.ts）：下一段用同一張地圖時接著走、打倒的不再出現；地圖在關掉之前讀
  const cleared = rememberCleared(k, state, run)
  const lastPos = lastPosOf(k, state, run)
  const minorOnly = run.face === 'opinion' && run.def.links[face?.gives ?? '']?.major_only === true && run.opinion?.find((o) => o.stage === n)?.outcome === 'minor'
  if (face?.gives && run.no_gives) lines.push(minorOnly ? `這場輿論戰只是小勝，連動「${run.def.links[face.gives]?.name ?? face.gives}」要大勝才拿得到。` : run.face === 'opinion' ? `這場輿論戰沒有贏，連動「${run.def.links[face.gives]?.name ?? face.gives}」沒有拿到。` : `內海那一段沒有接管任何控制節點，連動「${run.def.links[face.gives]?.name ?? face.gives}」沒有拿到。`)
  else if (face?.gives && !links.some((l) => l.id === face.gives)) {
    links.push({ id: face.gives, from: n, face: run.face! })
    lines.push(`拿到連動「${run.def.links[face.gives]?.name ?? face.gives}」。`)
  }
  const last = isLast(run)
  // 暗殺：目標最後怎麼了（v0.1.7 決定 15）
  const fate = last ? targetFate(run) : undefined
  if (fate !== undefined) lines.unshift(fate)
  // 這一段的帳（0hi）：開始時與做完時的警戒、整趟追蹤度
  const opened = run.open ?? { alert: run.start_alert ?? run.alert, trace: run.trace }
  const logged = [...(run.stage_log ?? []), { stage: n, face: run.face!, ...(run.branch ? { branch: run.branch } : {}), alert_from: opened.alert, alert_to: alert, trace_from: opened.trace, trace_to: run.trace }]
  const next: Run = {
    ...run, ...(keys.length > 0 ? { keys } : {}), ...(doors ? { doors } : {}), ...(cleared ? { cleared } : {}),
    stage: n + 1, step: last ? 'done' : 'face', links, alert, peak: Math.max(run.peak, alert), breathed: false, open: { alert, trace: run.trace }, stage_log: logged,
  }
  for (const key of ['face', 'branch', 'map', 'start_alert', 'frozen', 'won', 'checked', 'scene', 'done', 'pressured', 'no_gives', 'pick', 'alert_parts', 'alert_pre', 'last_pos'] as const) delete next[key]
  if (lastPos) next.last_pos = lastPos
  changes.push(runChange(next))
  // 里程碑那一拍（資料慣例，0020 第十三節）：媒體記這一個階段的那一則、副本直播算亮點；record 是這個階段的資料寫的紀錄類型與涉及的人
  // M7-engine-G BL1（直播目標用；dev/adr/0052 第一節）：last 是不是決定性的一步、gained 這一段拿到的連動、fought 這一段（現實面）有沒有打贏過一場、
  // goal 這一段目標的寫法、alert 這一段收尾時的警戒。gained 不含輿論戰結果的三個保留鍵（op_major……；opinion_result 已經數了）與麻煩類（trouble）的連動
  const beat: ReportDraft['timeline'][number] = {
    layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), tag: 'commission.milestone', text: `${stageName(run.def, n)}完成。`,
    data: {
      id: run.def.id, stage: n, face: run.face, faction: run.def.target_faction, grade: gradeOf(run.def.grade),
      // 0ih：委託的名字（接下來的實例 id 像 cm_fx_alian__2__2，不是內容 id，媒體查不到名字會把代號寫進紀錄標題）
      ...(typeof run.def.name === 'string' && run.def.name !== '' ? { name: run.def.name } : {}),
      ...(isRecord(face?.record) ? { record: clone(face.record) } : {}),
      last, gained: links.filter((l) => l.from === n && !(OPINION_LINKS as readonly string[]).includes(l.id) && run.def.links[l.id]?.type !== 'trouble').map((l) => l.id), fought: run.won === true,
      ...(face?.goal ? { goal: face.goal.kind } : {}), alert,
    },
  }
  return draft(state, 'commission.milestone', last ? 'decisive' : 'milestone', `${stageName(run.def, n)}完成，城裡過了 ${rules.stage_minutes / 60} 小時。${last ? '決定性的一步做到了。' : ''}`, changes, { narration: { results: lines }, timeline: [beat] })
}

// ---- 一次動手的檢定、場景、再來一次 ----

/**
 * 現在能不能「動手」（目標是 check 的那一下；0eh）：不能是原因句，能是 null。不擲骰、不改狀態；checkGoal 擲骰之前照它擋。
 * 只看這件委託自己的條件（在 play、目標是 check、還沒成功、站在標記上）；活動的白名單（戰鬥中等）照舊由 blockOf('commit:commission.check') 問。
 */
export function checkBlock(k: Kernel, state: GameState): string | null {
  const run = readRun(state)
  if (!run) return NO_RUN
  if (run.step !== 'play') return STEP_TEXT[run.step]
  const goal = faceOf(run)?.goal
  const alt = goal?.kind === 'scene' ? goal.alt : undefined
  if (run.face !== 'meat' || !goal || (goal.kind !== 'check' && !alt)) return '這一段的目標不是動手的檢定。'
  if (run.checked || (alt && run.scene === 'done')) return '這一次動手已經成功了。'
  // 遭遇卡還沒選（探索的 ext.contact 有值）：地圖暫停，先決定要不要動手（dev/adr/0111 第四節）
  if (contactPending(state, run)) return CONTACT_TEXT
  if (alt) {
    // 和「★ 進行場景」站同一格（sceneBlock 同一條）：★ 算不出來（版面沒有 T）時不擋
    if (!run.map || !state.maps.instances[run.map]) return '要先走到目標的地方才能動手。'
    const star = goalAt(k, state, run)
    if (star && !standingAt(state, run.map, star.sheet, star.at)) return `要先走到${star.marker ? markerFor(k, run, star.marker)?.marker.name ?? star.marker : '目標的地方'}才能動手。`
    return null
  }
  const at = (goal as Extract<GoalDef, { kind: 'check' }>).at
  const m = markerFor(k, run, at)
  if (!run.map || !state.maps.instances[run.map] || !m || !standingAt(state, run.map, m.sheet, m.marker.at)) return `要先走到${m?.marker.name ?? at}才能動手。`
  return null
}

/** 遭遇卡待選時，地圖上的動作都擋，原因同一句（探索那邊的走路、等一拍也是這一句）。 */
export const CONTACT_TEXT = '先決定要不要動手。'

/** 這張地圖上有沒有還沒選的遭遇卡：commission 直接讀實例的 ext（不 import 探索）；壞掉的值當沒有。 */
export function contactPending(state: GameState, run: Run): boolean {
  const ext = run.map ? state.maps.instances[run.map]?.ext : undefined
  return isRecord(ext) && isRecord(ext.contact)
}

/**
 * 警戒滿了（到 hard_alert）的最後一段：動手的檢定變難一級（DC 照等級 + hard_grade_up 算；SITES 12.5 節「100：最後一段變難一級」）。
 * 0hf：以前只在進段那一刻看警戒，段內走到、加到 100 沒有任何後果，檢定失敗又每次 +5，可以無限重試。檢定的段沒有遭遇可以變強，所以變的是難度。
 */
export function checkAtFull(k: Kernel, state: GameState, run: Run): boolean {
  if (!isLast(run) || !run.map || !state.maps.instances[run.map] || !k.meters.get('alert')) return false
  return meterOf(k, state, 'alert', run.map) >= commissionRules(k).hard_alert
}

/** 目標是 check：站在標記上擲 basic 對 DC 基準；過了就達成，沒過警戒 +check_fail_alert 可以再試（警戒滿了的最後一段更難，見 checkAtFull）。 */
export function checkGoal(k: Kernel, state: GameState): ReportDraft {
  const block = checkBlock(k, state)
  if (block !== null) throw new ActionBlocked(block)
  const run = needRun(state)
  const def = faceOf(run)!.goal as Extract<GoalDef, { kind: 'check' | 'scene' }>
  if (def.kind === 'scene') return altGoal(k, state, run, def.alt!)
  const goal = def
  const m = markerFor(k, run, goal.at)!
  const rules = commissionRules(k)
  const checks = effectsFor(run, run.stage).checks
  const full = checkAtFull(k, state, run)
  const grade = full ? Math.min(5, gradeOf(run.def.grade)! + rules.hard_grade_up) : gradeOf(run.def.grade)!
  const r = rollFor(k, state, [goal.basic], checkDc(dcBaseOf(rules, grade), checks, goal.basic, run.face ?? 'meat'), `commission/${run.def.id}/${run.stage}/check`, ['commission', 'check'])
  const ok = passedRoll(r)
  const changes: Change[] = [{ op: 'rng', advance: 1 }]
  if (ok) {
    changes.push({ op: 'map.sheet', map: run.map, sheet: m.sheet, cells: { [pointKey(m.marker.at[0], m.marker.at[1])]: { used: true } } })
    changes.push(runChange({ ...run, checked: true }))
  } else if (rules.check_fail_alert > 0 && k.meters.get('alert')) changes.push({ op: 'meter', kind: 'alert', key: run.map, delta: rules.check_fail_alert })
  const tail = full ? '警戒已經滿了，這一次比平常難' : ''
  const summary = ok ? `在${m.marker.name}動手成功了。${full ? `（${tail}。）` : ''}` : `在${m.marker.name}動手沒有成功${rules.check_fail_alert > 0 ? `，警戒 +${rules.check_fail_alert}` : ''}，可以再試${full ? `（${tail}，再試也還是更難）` : ''}。`
  return draft(state, 'commission.check', ok ? 'done' : 'failed', summary, changes, { timeline: [rollBeat(k, state, r, `在${m.marker.name}動手`)] })
}

/**
 * 目標是場景、這一段寫了 alt（不走成人場景的那一條；v0.1.7 決定 7）：站在 ★ 上擲 alt.basic 對寫定的 alt.dc（情報的檢定加減照算；
 * 警戒滿了照動手的檢定一樣難一級）。過了＝場景達成目的（run.scene: done，之後的結算同一條路）；沒過警戒 +check_fail_alert，可以再試，也可以改走場景。
 */
function altGoal(k: Kernel, state: GameState, run: Run, alt: SceneAlt): ReportDraft {
  const rules = commissionRules(k)
  const full = checkAtFull(k, state, run)
  const grade = gradeOf(run.def.grade)!
  const harder = full ? dcBaseOf(rules, Math.min(5, grade + rules.hard_grade_up)) - dcBaseOf(rules, grade) : 0
  const r = rollFor(k, state, [alt.basic], checkDc(alt.dc + harder, effectsFor(run, run.stage).checks, alt.basic, run.face ?? 'meat'), `commission/${run.def.id}/${run.stage}/alt`, ['commission', 'check'])
  const ok = passedRoll(r)
  const changes: Change[] = [{ op: 'rng', advance: 1 }]
  if (ok) changes.push(runChange({ ...run, scene: 'done' }))
  else if (rules.check_fail_alert > 0 && k.meters.get('alert')) changes.push({ op: 'meter', kind: 'alert', key: run.map!, delta: rules.check_fail_alert })
  const what = alt.name ?? '動手'
  const summary = ok ? `${what}成功了，目的達成。` : `${what}沒有成功${rules.check_fail_alert > 0 ? `，警戒 +${rules.check_fail_alert}` : ''}，可以再試${full ? '（警戒已經滿了，這一次比平常難，再試也還是更難）' : ''}。`
  return draft(state, 'commission.check', ok ? 'done' : 'failed', summary, changes, { timeline: [rollBeat(k, state, r, what)] })
}

/**
 * 這件委託的目標（def.target；M7-engine-followups-5 X4）：已經在就不用做什麼；不在就問 director.cast（role target、spec { gen: { faction, id, district } }），
 * npcs 照給的 id 生一個人。沒有人回答回傳 why。
 */
export function targetCast(k: Kernel, state: GameState, def: Pick<CommissionEntry, 'id' | 'target_faction' | 'target' | 'district'>, id: string): { changes: Change[] } | { why: string } {
  if (state.actors[id]) return { changes: [] }
  const faction = def.target?.faction ?? def.target_faction
  // hold：進行中這個人不被事件／場景結束的清掃清掉（再來一次要是同一個人）；做完時 finish 拿掉記號（值是委託 id）
  const gen = { id, hold: def.id, ...(faction ? { faction } : {}), ...(isText(def.district) ? { district: def.district } : {}) }
  for (const { result } of k.hooks.run('director.cast', { state, event: `commission:${def.id}`, role: 'target', spec: { gen } })) {
    const r = result as { actor?: unknown; changes?: Change[] } | undefined
    if (r && r.actor === id) return { changes: clone(r.changes ?? []) }
  }
  return { why: '這一段場景的對象還沒有人：沒有功能幫這件委託生出目標。' }
}

/** commission_mod 給這一段場景的開場（M7-engine-I GH-11）：沒有就是 {}。 */
function sceneMods(run: Run): { fit_plus?: number; goal_start?: number } {
  const fx = effectsFor(run, run.stage)
  const fit = clamp(fx.fitStart, -50, 50)
  const goal = clamp(fx.goalStart, 0, 100)
  return { ...(fit !== 0 ? { fit_plus: fit } : {}), ...(goal > 0 ? { goal_start: goal } : {}) }
}

/** 目標是 scene：開那場成人場景（活動 scene）；沒有人登記它就做不了。做完從 activity.end 拿到目的有沒有達成。 */
export function playScene(k: Kernel, state: GameState): ReportDraft {
  const run = needRun(state)
  const block = sceneBlock(k, state)
  if (block) throw new ActionBlocked(block)
  const goal = faceOf(run)!.goal as Extract<GoalDef, { kind: 'scene' }>
  // 對象是這件委託的目標、還不在：先請人生出來（M7-engine-followups-5 X4）
  const cast = run.def.target && goal.with === run.def.target.id ? targetCast(k, state, run.def, goal.with) : { changes: [] }
  if ('why' in cast) throw new ActionBlocked(cast.why)
  return draft(state, 'commission.scene', 'launch', '你要進行這一段的場景。', cast.changes, {
    launch: [{
      // 事件的 commission_mod（M7-engine-I GH-11）：開場契合加減（夾在 −50～50）、目的進度起始（夾在 0～100）
      kind: 'scene', setup: { with: [goal.with], nature: goal.nature ?? 'work', goal: goal.goal, ...sceneMods(run) },
      origin: { by: 'commission', ref: run.def.id, ext: { commission: run.def.id, stage: run.stage, face: 'meat' } },
    }],
  })
}

/**
 * 「★ 進行場景」現在能不能按（0kd-B）：能按是 null，不能按是原因句（和 playScene 同一組條件；介面用它把按鈕灰掉並寫出原因，不讓按了沒反應）。
 * 不看活動的白名單（戰鬥中等；那由 blockOf('commit:commission.scene') 問）。
 */
export function sceneBlock(k: Kernel, state: GameState): string | null {
  const run = readRun(state)
  if (!run) return NO_RUN
  if (run.step !== 'play') return STEP_TEXT[run.step]
  const goal = faceOf(run)?.goal
  if (run.face !== 'meat' || !goal || goal.kind !== 'scene') return '這一段的目標不是場景。'
  if (run.scene === 'done') return '這一場已經達成目的了。'
  if (!k.activity.get('scene')) return '這一段的場景還沒有開放。'
  if (contactPending(state, run)) return CONTACT_TEXT
  // 走到 ★ 才開場景（SITES 12.5 節「每一段的目標」，暫定）：★ 算不出來（版面沒有 T）時不擋
  const star = goalAt(k, state, run)
  if (star && !standingAt(state, run.map!, star.sheet, star.at)) {
    const name = star.marker ? markerFor(k, run, star.marker)?.marker.name ?? star.marker : undefined
    return `要先走到${name ?? '目標的地方'}。`
  }
  return null
}

/**
 * 再來一次：這一段的地圖已經離開了（走到撤離點、卻還沒做完目標），或別的面的玩法結束了卻沒有達成。
 * 現實面：回到這一條路的入口重開一份地圖（警戒照離開時的；這一段裡打過的保全崗不記得，前面的段打倒的照樣不放人（0la-A），人從入口進、不接著上一段的位置）；
 * 別的面：把那個玩法再開一次。
 */
export function replay(k: Kernel, state: GameState): ReportDraft {
  const run = needRun(state)
  if (run.step !== 'play' || !run.branch || !run.face) throw new ActionBlocked(STEP_TEXT[run.step])
  const b = faceOf(run)!.branches.find((x) => x.id === run.branch)
  if (!b) throw new ActionBlocked('找不到這一段選的那條路。')
  if (run.face !== 'meat') {
    if (run.done) throw new ActionBlocked('這一面已經做完了。')
    return draft(state, 'commission.replay', 'launch', `再來一次：${FACE_NAME[run.face]}面。`, [], { launch: [faceLaunch(run, b, run.route.at(-1)?.stealth === true, run.face === 'net' && k.stats.hasStat('deck_grade') ? netTeam(k, state) : undefined, opinionFaceRules(k).op_bribe_favor, commissionRules(k).hard_grade_up)] })
  }
  if (run.map && state.maps.instances[run.map]) throw new ActionBlocked('這一段的地圖還開著，不用再進去。')
  const left = run.map ? meterOf(k, state, 'alert', run.map) : (run.start_alert ?? run.alert)
  const plan = planMeat(k, state, run, b, 0, left)
  // 和選路那一份一樣（0lc-A）：開圖時的現場接進摘要，目標放 narration.next（還沒發生）
  const after = plan.goal_text ? [goalAhead(plan.goal_text)] : []
  return draft(state, 'commission.replay', 'replay', `你回到這一段的入口，再試一次（警戒 ${left}）。${plan.scene.join('')}`, [...plan.changes, runChange({ ...run, map: plan.map, start_alert: plan.start_alert, alert_parts: plan.alert_parts, won: false })], { narration: { results: plan.notes, ...(after.length > 0 ? { next: after } : {}) } })
}

// ---- 喘口氣 ----

export function breatheBlock(state: GameState, run: Run): string | null {
  if (state.battle) return '戰鬥中不能喘口氣。'
  if (run.step !== 'face' || run.stage < 2) return '要做完一個階段之後、下一個階段開始之前，才能喘一口氣。'
  if (run.breathed) return '這兩個階段之間已經喘過一口氣了。'
  return null
}

/** 階段之間喘一口氣（每兩個階段之間一次，不花時間）：發 rest.done（stage），「每次休息回滿」的東西聽它。 */
export function breathe(k: Kernel, state: GameState): ReportDraft {
  const run = needRun(state)
  const block = breatheBlock(state, run)
  if (block) throw new ActionBlocked(block)
  const changes = [...restDone(k, state, 'stage'), runChange({ ...run, breathed: true })]
  return draft(state, 'commission.breathe', 'breathed', '你在兩個階段之間喘了一口氣，彈匣補滿，感載與餘韻帶著走。', changes)
}

// ---- 撤退與做完 ----

/** 撤退：回到進去之前（時間、錢、背包、警戒、旗標、階段進度全部回去；紀錄留著並標成被收回），委託的活動結束。戰鬥中不能撤退。 */
export function retreat(k: Kernel, state: GameState): ReportDraft {
  const run = needRun(state)
  if (state.battle) throw new ActionBlocked('戰鬥中不能撤退，先把這一場打完。')
  const end = retreatEnd(k, state, run)
  return attachActivityEnd(draft(state, 'commission.retreat', 'retreat', '你撤退了。', end.changes, {
    narration: { results: end.lines },
    rewind: { ...RETREAT_REWIND },
  }), end)
}

/**
 * 做完時人要放回的那一格（0ft）：進去時站的格子（Run.back），而且現在不在任何格子地圖上、那份實例還在（街區的實例整局留著；店的實例離開時會關）。
 * 現在人在別的地圖上（別的功能放的）就不動；實例不見了回 null，交給讀檔修復（world）去找。
 */
export function backCell(state: GameState, run: Run): { map: string; sheet: string; x: number; y: number } | null {
  const back = run.back
  if (!back || state.maps.at !== null || !state.maps.instances[back.map]) return null
  return clone(back)
}

/** 最後一個階段做完之後：發 activity.end（outcome: done），清掉狀態與入口、階段的快照。 */
export function finish(k: Kernel, state: GameState): ReportDraft {
  const run = needRun(state)
  if (run.step !== 'done') throw new ActionBlocked(run.step === 'play' ? '最後一個階段還沒有做完。' : STEP_TEXT[run.step])
  // 評價、路線留下的後果（敵對值）、歷練點（close.ts）：變更接在清掉狀態的後面，結果（rating、xp、terms……）交給 activity.end
  // 發起的人（任務點）交回的變更拿到之後才算自己的那一份：同一個勢力的敵對值只算一份、取大的（v0.1.8 G2）
  const end = endActivity(k, { state, kind: ACTIVITY, id: run.def.id, origin: run.origin, outcome: 'done', result: resultOf(run, settleDone(k, state, run).result) })
  const settled = settleDone(k, state, run, end.changes)
  const mine = state.snapshots.filter((s) => s.owner === run.def.id && (s.kind === 'entry' || s.kind === 'stage' || s.kind === 'opinion'))
  const changes: Change[] = [{ op: 'ext', key: 'commission', value: null }, ...mine.map((s) => ({ op: 'snapshot.drop', id: s.id }) as Change), ...settled.changes, ...end.changes]
  // 0ft：每一階段做完都把那張副本地圖關了（人不在任何格子地圖上）；做完時把人放回進去之前站的那一格，不然回到街上沒有格子、出口與任務都動不了
  const back = backCell(state, run)
  if (back) changes.push({ op: 'map.at', to: back })
  // 目標的暫留記號拿掉（npcs 的 event_hold；只認欄位名）：之後的清掃才照一般臨時角色處理
  const target = run.def.target ? state.actors[run.def.target.id] : undefined
  if (target && target.ext['event_hold'] !== undefined) changes.push({ op: 'actor.ext', id: target.id, key: 'event_hold', value: null })
  return attachActivityEnd(draft(state, 'commission.finish', 'done', `「${run.def.name ?? run.def.id}」做完了。`, changes, { narration: { results: [...settled.lines, ...end.lines] } }), end)
}
