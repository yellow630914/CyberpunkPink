// L6 功能 commission 的流程：進去、選面、選分支、玩這一段（現實面）、里程碑、喘口氣、撤退、做完。
// 每個入口都是純函式：讀狀態、回傳報告草稿；不成立丟 ActionBlocked（原因是給玩家看的完整句子，一條一個條件）。
// 規格：COMMISSIONS 2.3、第 3、5 節、6.2 節；SITES 12.5 節；SERIES 第 6 節；dev/adr/0016 第一、二、五、六節與 G2、G9、G12；dev/work/M2-commission-run.md。
//
// 一段副本的狀態整份放在 state.ext.commission（model.ts 的 Run）：進去時存 entry 快照、每個階段選面時存 stage 快照（只留最新一份）。
// 現實面的一段：照分支的入口開一份地圖實例，把守備（遭遇的位階變成 enemy_pick）、增援、DC、警戒寫在實例的 ext 上，探索的功能照那份 ext 運作；
// 這個功能不知道探索與敵人的內部：只靠 ext 的慣用鍵、量表 alert 與單位來源 enemy_pick 的 UnitRef。

import type { Change, GameState, Kernel, Launch, MarkerDef, Origin, ReportDraft, UnitRef } from '../../core'
import {
  ActionBlocked, DEGREE_NAME, attachActivityEnd, clone, endActivity, formatAmount, gridHere, isRecord, mapDef, meterOf, openMap, pointKey, restDone, rollCheck, Sheet,
} from '../../core'
import { netTeam, settleAux } from './assist'
import { RETREAT_REWIND, resultOf, retreatEnd, settleDone } from './close'
import type { BranchDef, BranchKind, CommissionEntry, Face, FaceDef, GoalDef, Rank, Run, RunPick, RouteEntry } from './model'
import {
  ACTIVITY, FAILED_EXT, FACE_ACTIVITY, FACE_NAME, KIND, OPINION_LINKS, branchName, checkDc, clamp, commissionMapProblems, commissionProblems, commissionRules, dcBaseOf, effectsFor, encounterAfter, encounterPoints, faceOf, gradeOf,
  isLast, netFx, scaleEncounter, normalSetup, opinionFaceRules, opinionSetupRequired, readRun, runChange, stageName, stagesOf,
} from './model'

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
  /** 隔離區的原因（沒拿到 locked_by 的連動；這時 block 也是這一句）；不是隔離區或已經打開就沒有這個欄位 */
  locked?: string
}

/** 隔離區的原因：這個階段的內海面寫了 locked_by，而這件委託還沒拿到那個連動。 */
export const AIRGAP_TEXT = '隔離區還沒有打開：要先在現實面插上資料埠。'
function lockOf(run: Run, face: Face): string | null {
  const lock = face === 'net' ? run.def.stages[run.stage - 1]?.faces.net?.locked_by : undefined
  return typeof lock === 'string' && !run.links.some((l) => l.id === lock) ? AIRGAP_TEXT : null
}

/** probing 是進副本時的檢查（每個階段都要有選得了的面）：隔離區不算擋（格式檢查保證更早的階段會給它的連動）。state 給了才查人（選面與畫面）。 */
function faceBlock(k: Kernel, run: Run, face: Face, probing = false, state?: GameState): string | null {
  if (!run.def.stages[run.stage - 1]?.faces[face]) return '這個階段沒有開這一面。'
  if (isLast(run) && face !== run.def.main) return '決定性的一步只能在主面完成。'
  const locked = lockOf(run, face)
  if (locked && !probing) return locked
  if (face !== 'meat' && !k.activity.get(FACE_ACTIVITY[face])) return '這一面還沒有開放。'
  if (face === 'net' && state && !probing && netTeam(k, state).length === 0) return '隊上沒有人有橋與甲板，進不了內海：先備齊再來，或選別的面。'
  return null
}

/** 現在這個階段的三個面各自能不能選（沒有開的面也列出來）。 */
export function faceViews(k: Kernel, run: Run, probing = false, state?: GameState): FaceView[] {
  return (['meat', 'net', 'opinion'] as const).map((face) => ({
    face, name: FACE_NAME[face], open: !!run.def.stages[run.stage - 1]?.faces[face], block: faceBlock(k, run, face, probing, state), chosen: run.face === face,
    ...(run.def.stages[run.stage - 1]?.faces[face] && lockOf(run, face) ? { locked: AIRGAP_TEXT } : {}),
  }))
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
}

const scoutedBranch = (run: Run, b: BranchDef): boolean => {
  const s = run.setup.scouted?.branches ?? []
  const key = b.need && 'scouted' in b.need ? b.need.scouted : undefined
  return s.includes(b.id) || (key !== undefined && s.includes(key))
}

/** 沒踩到的 scouted 分支不列（連名字都不給看）。 */
const listed = (run: Run, b: BranchDef): boolean => b.kind !== 'scouted' || scoutedBranch(run, b)

/** 直播中沒辦法悄悄進去（M5-commission-opinion）：條件 live_on 有人註冊而且成立時，潛行的分支選不了。 */
export const LIVE_STEALTH_TEXT = '正在直播，沒辦法悄悄進去。'
const liveOn = (k: Kernel, state: GameState): boolean => k.conditions.kinds().includes('live_on') && k.conditions.test({ kind: 'live_on' }, { state, stats: k.stats, timeRules: k.timeRules })

function branchBlock(k: Kernel, state: GameState, run: Run, b: BranchDef): string | null {
  if (b.kind === 'stealth' && liveOn(k, state)) return LIVE_STEALTH_TEXT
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

/** 這一面的分支（強攻一定在；沒踩到的 scouted 不列），每條帶選不了的原因。 */
export function branchViews(k: Kernel, state: GameState, run: Run): BranchView[] {
  const face = faceOf(run)
  if (!face) return []
  return face.branches.filter((b) => listed(run, b)).map((b) => ({
    id: b.id, kind: b.kind, name: branchName(b), block: branchBlock(k, state, run, b),
    ...(b.need ? { need: clone(b.need) } : {}),
    ...(b.kind === 'linked' ? { mark: 'link' as const } : b.kind === 'scouted' ? { mark: 'scouted' as const } : {}),
  }))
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
  const startAlert = Math.min(100, s.alert_start + (leak ? commissionRules(k).leak_alert : 0))
  const run: Run = {
    def, origin: clone(origin), setup: s.setup, stage: 1, step: 'face', links: [], route: [], alert: startAlert, peak: startAlert, trace: s.trace_start, net_peak: s.trace_start,
    breathed: false, started: clone(state.time),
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
  return [draft(state, 'commission.enter', 'entered', `你進了「${def.name ?? def.id}」，共 ${stagesOf(run)} 個階段。`, [
    { op: 'snapshot.take', kind: 'entry', label: '進入副本前', owner: def.id },
    // 上一趟失敗留下的記號到這裡就沒有用了（回退之後它由 rewind.keep 帶過去，不是從快照來的）
    ...(state.ext[FAILED_EXT] !== undefined ? [{ op: 'ext', key: FAILED_EXT, value: null } as Change] : []),
    runChange(run),
  ], { timeline: [beat] })]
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
    triggers: [{ point: 'stage', where: stageWhere(run, face) }],
  })
}

/**
 * 導演篩事件用的 where：委託的類型、這一面、目標勢力、第幾階段與是不是最後一個（M7-engine-C，AUD-E9）、詞條（EVENTS 4.4 節）、
 * 委託的區（district）與這一段這一面的地圖（map：special_map 的 id；那一面沒寫地圖就不帶；M7-engine-H BN1）。
 * stage 與 pressure 兩個觸發點、內海與輿論面的 setup.where 共用。
 */
export const stageWhere = (run: Run, face: Face): Record<string, unknown> => {
  const map = run.def.stages[run.stage - 1]?.faces[face]?.map
  return {
    kind: run.def.kind, face, faction: run.def.target_faction, stage: run.stage, last: isLast(run), ...(run.def.modifiers ? { tags: clone(run.def.modifiers) } : {}),
    ...(typeof run.def.district === 'string' ? { district: run.def.district } : {}), ...(typeof map === 'string' ? { map } : {}),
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
 * 警戒漲到門檻（EVENTS 3.1 節：壓力條跨過 60）：這個階段第一次到，就接一份 commission.pressure，帶 pressure 觸發點，導演多擲一次（15%）；
 * 同一階段發過就不再發（run.pressured）；開地圖時就已經在門檻以上的不算「跨過」（chooseBranch 開地圖時就記成發過）。
 * 只看現實面、地圖還開著的時候；戰鬥中不發（戰鬥的每一步不跑回合流程，導演看不到它），打完那一份報告再發。
 */
export function pressureDraft(k: Kernel, state: GameState, run: Run): ReportDraft | undefined {
  if (run.pressured || run.step !== 'play' || run.face !== 'meat' || !run.map || !state.maps.instances[run.map] || !k.meters.get('alert')) return undefined
  if (meterOf(k, state, 'alert', run.map) < commissionRules(k).pressure_at) return undefined
  const text = '警戒升高了，附近的氣氛不對勁。'
  return draft(state, 'commission.pressure', 'pressure', text, [runChange({ ...run, pressured: true })], {
    triggers: [{ point: 'pressure', where: stageWhere(run, 'meat') }],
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
  layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), tag: 'commission.roll', roll: r.roll, data: { skill: r.skill, dc: r.roll.dc },
  text: `${text}（${k.stats.skillName(r.skill)}）：${DEGREE_NAME[r.roll.degree]}（骰 ${r.roll.natural}，合計 ${r.roll.total}，對 DC ${r.roll.dc}）`,
})

/**
 * 這一面的那個位階的敵人（勢力是目標勢力、等級是副本的等級；seed 用委託、階段與第幾個）。
 * attached 是這一場遭遇的附屬單位（面的 attached 欄位，詞條「獵犬」那類）：只寫在第一個敵人的 UnitRef 上（enemy_pick 會照 UnitRef.attached 蓋掉兵種自己的）。
 */
const foeRef = (def: CommissionEntry, n: number, grade: number, rank: Rank, i: number | string, attached?: unknown[], faction = def.target_faction): UnitRef => ({
  from: 'enemy_pick', faction, grade, rank, seed: `${def.id}/${n}/${i}`,
  ...(attached && attached.length > 0 ? { attached: attached.map((a) => ({ ...(a as object) })) } : {}),
})

/** 出戰人數：主角加召集進這一趟的夥伴（state.party；沒有主角的世界照 party 算），至少 1。委託遭遇照它縮減（dev/adr/0075）。 */
export function squadOf(state: Pick<GameState, 'pc' | 'party' | 'actors'>): number {
  const ids = new Set([...(state.pc ? [state.pc] : []), ...state.party].filter((id) => !!state.actors[id]))
  return Math.max(1, ids.size)
}

interface MapPlan {
  changes: Change[]
  map: string
  start_alert: number
  frozen: boolean
  /** 給玩家看的一句話：連動怎麼幫上忙 */
  notes: string[]
}

function firstGuard(sheet: Sheet): MarkerDef | undefined {
  return (sheet.def.cells ?? []).find((c) => c.mark === 'G')
}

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

/**
 * 開這一段的地圖（現實面）：照連動的效果算遭遇與入口、寫好實例的 ext、把警戒放到新的實例上。
 * alertFrom 是這一段開始前的警戒；失敗的潛行再加 stealth_fail_alert。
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
  const base = encounterAfter((face.encounter ?? []) as Rank[], fx)
  // 目標勢力對你的敵對值到了「找麻煩」：有守備的階段多幾個雜兵（遭遇預算 +N 點；沒有守備的階段不加）
  const ranks: Rank[] = base.length > 0 ? [...base, ...Array.from({ length: run.setup.encounter_plus ?? 0 }, (): Rank => 'minion')] : base
  const { map, sheet: sheetId } = sheetIdOf(k, face)
  const sheet = new Sheet(map.sheets.find((s) => s.id === sheetId)!)
  const post = face.post !== undefined ? sheet.marker(face.post) : firstGuard(sheet)
  // 事件的 commission_mod 多出來的人接在主遭遇後面（各自的勢力；沒有遭遇的階段也放在那個保全崗）
  const wanted: Array<{ rank: Rank; faction?: string }> = [...ranks.map((rank) => ({ rank })), ...(post ? fx.plus : [])]
  // 執行時縮減（ENEMIES 第 13 節、dev/adr/0075）：預算是對四人的面算的，出戰人數不足四人時每少一人 −1.5 點；模板不改，這裡照人數砍尾巴
  const squad = squadOf(state)
  const scaled = scaleEncounter(wanted, encounterPoints((face.encounter ?? []) as Rank[]), squad)
  const foes = scaled.foes
  const guards: Record<string, { foes: UnitRef[]; faction: string }> = post && foes.length > 0 ? { [post.id]: { foes: foes.map((f, i) => foeRef(def, n, grade, f.rank, i + 1, i === 0 ? face.attached as unknown[] | undefined : undefined, f.faction ?? def.target_faction)), faction: def.target_faction } } : {}
  // 詞條多一場遭遇（M7-engine-followups-5 GP10）：放在第二個保全崗（不是放這一段遭遇的那一個）；版面沒有第二個 G 就不放；同樣照人數縮減
  const second = fx.extra ? (sheet.def.cells ?? []).filter((c) => c.mark === 'G' && c.id !== post?.id)[0] : undefined
  let extraCut = 0
  if (fx.extra && second) {
    const faction = fx.extra.faction ?? def.target_faction
    const extra = scaleEncounter(fx.extra.ranks.map((rank) => ({ rank })), encounterPoints(fx.extra.ranks), squad)
    extraCut = fx.extra.ranks.length - extra.foes.length
    guards[second.id] = { foes: extra.foes.map((f, i) => foeRef(def, n, grade, f.rank, `x${i + 1}`, undefined, faction)), faction }
  }
  // 增援：詞條可以換勢力、改人數（0 是這一段沒有增援）
  const reinforceN = fx.reinforce?.count ?? rules.reinforce_count
  const reinforceFaction = fx.reinforce?.faction ?? def.target_faction
  const scoutedGuards = (run.setup.scouted?.guards ?? []).includes(n)
  const stealth = run.route.at(-1)?.stealth === true
  // 內海那邊接管了控制節點：連動寫明的控制區（或這張地圖全部的）進 ext.controlled，探索本來就認
  const controlled = controlledZones(map, fx.controls)
  const ext: Record<string, unknown> = {
    commission: def.id, stage: n, grade: baseGrade, dc_base: dcBaseOf(rules, baseGrade), guards,
    ...(controlled.length > 0 ? { controlled } : {}),
    reinforce: Array.from({ length: reinforceN }, (_, i) => foeRef(def, n, grade, 'minion', `r${i + 1}`, undefined, reinforceFaction)),
    // 守備沒有踩到：敵人多一次先攻的機會（G7）；踩到了就沒有
    ...(scoutedGuards ? {} : { edge: 'foe' }),
    ...(stealth ? { stealth: true } : {}),
    origin: {
      by: 'commission', commission: def.id, stage: n, face: 'meat',
      // 決定性的一步（最後一個階段）的戰鬥：直播目標的 stage: 'decisive' 與 decisive_clear 看它（M7-engine-G BL1）
      ...(isLast(run) ? { decisive: true } : {}),
      // 這件委託到現在拿到的連動 id（橋權：mech 看資料裡 mech_stand_down 的連動有沒有拿到；M6-mech-counter，W12）
      links: run.links.map((l) => l.id),
      ...(def.defeat_event !== undefined ? { defeat_event: def.defeat_event } : {}),
      ...(typeof def.employer === 'string' ? { employer: def.employer } : isText((run.setup.terms as { employer?: unknown } | undefined)?.employer) ? { employer: (run.setup.terms as { employer: string }).employer } : {}),
    },
  }
  // 直接站到遭遇點：入口換成保全崗那一格
  const direct = fx.skip && post !== undefined
  const opened = openMap(k, state, String(face.map), { owner: def.id, sheet: sheetId, at: direct ? post.id : (b.entry as string), ext })
  const changes: Change[] = [...opened.changes]
  if (k.meters.get('alert')) changes.push({ op: 'meter', kind: 'alert', key: opened.id, set: start })
  const notes: string[] = []
  const linkFrom = fx.from.filter((id) => !id.startsWith('mod:'))
  if (linkFrom.length > 0) notes.push(`連動生效：${linkFrom.map((id) => def.links[id]?.name ?? id).join('、')}。`)
  if (ranks.length < (face.encounter?.length ?? 0)) notes.push(`守備只剩 ${ranks.length} 個。`)
  if (ranks.length > base.length) notes.push('對方認得你，守備多了人。')
  if (fx.extra && second) notes.push(`${second.name ?? second.id}多了一組人。`)
  // 照人數縮減的要讓玩家看得出來（守備與詞條多的那一組各說一次）
  if (foes.length < wanted.length) notes.push(`隊伍只有 ${squad} 人，守備照人數縮減：${wanted.length} 個減成 ${foes.length} 個（預算 ${Math.max(0, scaled.budget)} 點）。`)
  if (extraCut > 0) notes.push(`隊伍只有 ${squad} 人，${second?.name ?? second?.id}那一組也照人數縮減了 ${extraCut} 個。`)
  if (controlled.length > 0) notes.push('內海那邊接管了控制節點，那幾區的監視器與門鎖聽你的。')
  if (direct) notes.push('不必探索，直接到了遭遇的地方。')
  if (fx.plus.length > 0) notes.push(post ? `之前的事讓守備多了 ${fx.plus.length} 個人。` : '之前的事該讓守備多幾個人，但這張地圖沒有保全崗，沒有算。')
  if (hard) notes.push('警戒滿了，這一段的敵人高了一級。')
  else if (fx.harder) notes.push('之前的事讓這一段變難了：敵人高了一級。')
  return { changes, map: opened.id, start_alert: start, frozen: fx.frozen, notes }
}

/**
 * 別的面的玩法（活動 face.net、face.opinion）的開法：setup 帶這一段的條件，origin 是這件委託。
 * 內海面多給（dev/adr/0018 第九節）：fx（連動對這一段的效果，副本算好了給）、trace（整趟到目前為止的追蹤度）、decisive、where、defeat_event、employer；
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
        fx: netFx(effectsFor(run, run.stage)), trace: run.trace, decisive: isLast(run), where: stageWhere(run, 'net'),
        // 預備（net_trace_start）整趟只在第一個內海階段加一次：前面已經走過內海階段的，告訴 netrun 不要再加（M3 審查應修 1）
        ...(run.route.some((r) => r.face === 'net') ? { prep_done: true } : {}),
        // 進網內的人：有橋、有甲板的；沒有的留在現實當輔助（M3 審查應修 5）。沒有甲板功能的世界不給（整隊）
        ...(team ? { party: team } : {}),
        ...(run.def.defeat_event !== undefined ? { defeat_event: run.def.defeat_event } : {}),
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
    const skills = b.need && 'basic' in b.need ? [b.need.basic] : DEFAULT_SKILLS[b.kind]!
    const base = dcBaseOf(rules, gradeOf(run.def.grade)!)
    const checks = effectsFor(run, n).checks
    const r = rollFor(k, state, skills, (skill) => checkDc(base, checks, skill, run.face!), `commission/${run.def.id}/${n}/branch`, ['commission', 'infiltrate', b.kind])
    changes.push({ op: 'rng', advance: 1 })
    roll = passedRoll(r) ? 'pass' : 'fail'
    timeline.push(rollBeat(k, state, r, b.kind === 'stealth' ? '潛進去' : '交涉'))
  }
  if (b.need && 'cash' in b.need && b.need.cash > 0) {
    changes.push({ op: 'cash', delta: -b.need.cash })
    lines.push(`付了 ${formatAmount(b.need.cash)} 現金。`)
  }
  const entry: RouteEntry = { stage: n, face: run.face, branch: b.id, kind: b.kind, ...(roll ? { roll } : {}), ...(roll === 'pass' ? { stealth: true } : {}) }
  const next: Run = { ...run, step: 'play', branch: b.id, route: [...run.route, entry], won: false, checked: false, done: false }
  delete next.scene
  delete next.no_gives
  delete next.pick
  const pick = run.face === 'opinion' ? pickOf(input) : undefined
  if (pick) next.pick = pick
  const how = roll === 'pass' ? '成功了，這一段是悄悄進去的。' : roll === 'fail' ? `沒有成功，警戒 +${rules.stealth_fail_alert}，只好照強攻走。` : ''
  const launch: Launch[] = []
  if (run.face === 'meat') {
    const plan = planMeat(k, state, { ...run, route: next.route }, b, roll === 'fail' ? rules.stealth_fail_alert : 0)
    changes.push(...plan.changes)
    next.map = plan.map
    next.start_alert = plan.start_alert
    next.frozen = plan.frozen
    if (plan.start_alert >= rules.pressure_at) next.pressured = true
    lines.push(...plan.notes)
  } else {
    // 別的面：把它的玩法開起來，等它的 activity.end（M3、M5）
    launch.push(faceLaunch({ ...run, ...(pick ? { pick } : {}) }, b, roll === 'pass', run.face === 'net' && k.stats.hasStat('deck_grade') ? netTeam(k, state) : undefined, opinionFaceRules(k).op_bribe_favor, commissionRules(k).hard_grade_up))
    delete next.map
  }
  changes.push(runChange(next))
  const out = draft(state, 'commission.branch', roll ?? 'chosen', `第 ${n} 階段・${FACE_NAME[run.face]}面：走「${branchName(b)}」。${how}`, changes, {
    timeline, narration: { results: lines },
    ...(launch.length ? { launch } : {}),
  })
  return out
}

// ---- 目標 ----

export interface GoalView {
  kind: GoalKind2
  /** 給玩家看的一句話 */
  text: string
  done: boolean
}
type GoalKind2 = GoalDef['kind'] | 'face'

function markerFor(k: Kernel, run: Run, id: string): { sheet: string; marker: MarkerDef } | undefined {
  const face = faceOf(run, run.stage, 'meat')
  if (!face || !isText(face.map)) return undefined
  const map = mapDef(k, face.map)
  const first = face.sheet ?? map.sheets[0]!.id
  for (const sh of [map.sheets.find((s) => s.id === first), ...map.sheets.filter((s) => s.id !== first)]) {
    const m = sh?.cells?.find((c) => c.id === id)
    if (sh && m) return { sheet: sh.id, marker: m }
  }
  return undefined
}

/** 遭遇放的保全崗（G 標記）：寫了 post 用寫的，沒寫是版面上第一個 G。 */
function postOf(k: Kernel, run: Run): { sheet: string; marker: MarkerDef } | undefined {
  const face = faceOf(run, run.stage, 'meat')
  if (!face || !isText(face.map)) return undefined
  if (face.post !== undefined) return markerFor(k, run, face.post)
  const map = mapDef(k, face.map)
  const sh = map.sheets.find((x) => x.id === (face.sheet ?? map.sheets[0]!.id))
  const m = sh?.cells?.find((c) => c.mark === 'G')
  return sh && m ? { sheet: sh.id, marker: m } : undefined
}

const usedAt = (state: GameState, map: string, sheet: string, m: MarkerDef): boolean => !!state.maps.instances[map]?.sheets[sheet]?.cells[pointKey(m.at[0], m.at[1])]?.used
const standingAt = (state: GameState, map: string, sheet: string, m: MarkerDef): boolean => {
  const at = state.maps.at
  return !!at && at.map === map && at.sheet === sheet && at.x === m.at[0] && at.y === m.at[1]
}

/** 這一段的目標現在做到哪：現實面看標記與位置，別的面看它的玩法交回的結果。 */
export function goalView(k: Kernel, state: GameState, run: Run): GoalView {
  if (run.face !== 'meat') return { kind: 'face', text: `完成${run.face ? FACE_NAME[run.face] : ''}面這一段。`, done: run.done === true }
  const face = faceOf(run)
  const goal: GoalDef = face?.goal ?? { kind: 'fight' }
  const map = run.map
  const live = !!map && !!state.maps.instances[map]
  switch (goal.kind) {
    case 'fight': {
      // 潛行過了的一段不開打：走到遭遇的地方（保全崗那一格）就算過了這一場
      const post = run.route.at(-1)?.stealth === true && live ? postOf(k, run) : undefined
      const bypass = !!post && standingAt(state, map!, post.sheet, post.marker)
      return { kind: 'fight', text: '打贏這一段的遭遇（潛行的話，走到遭遇的地方就算過了）。', done: run.won === true || bypass }
    }
    case 'reach': {
      const m = markerFor(k, run, goal.at)
      return { kind: 'reach', text: `走到${m?.marker.name ?? goal.at}。`, done: live && !!m && standingAt(state, map!, m.sheet, m.marker) }
    }
    case 'take': {
      const m = markerFor(k, run, goal.at)
      const here = live ? gridHere(k, state) : null
      const onExit = !!here && here.at.map === map && here.sheet.markerAt(here.at.x, here.at.y)?.mark === 'X'
      const got = live && !!m && usedAt(state, map!, m.sheet, m.marker)
      return { kind: 'take', text: got ? '東西拿到了，帶著它走到撤離點。' : `拿到${m?.marker.name ?? goal.at}的東西，再走到撤離點。`, done: got && onExit }
    }
    case 'check':
      return { kind: 'check', text: `在${markerFor(k, run, goal.at)?.marker.name ?? goal.at}動手（要擲一次）。`, done: run.checked === true }
    case 'scene':
      return { kind: 'scene', text: run.scene === 'failed' ? '場景沒有達到目的，可以再來一次。' : '進行一場有目的的場景。', done: run.scene === 'done' }
  }
}

/** 一段做完了嗎（里程碑的條件）。 */
export const achieved = (k: Kernel, state: GameState, run: Run): boolean => run.step === 'play' && goalView(k, state, run).done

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
  const minorOnly = run.face === 'opinion' && run.def.links[face?.gives ?? '']?.major_only === true && run.opinion?.find((o) => o.stage === n)?.outcome === 'minor'
  if (face?.gives && run.no_gives) lines.push(minorOnly ? `這場輿論戰只是小勝，連動「${run.def.links[face.gives]?.name ?? face.gives}」要大勝才拿得到。` : run.face === 'opinion' ? `這場輿論戰沒有贏，連動「${run.def.links[face.gives]?.name ?? face.gives}」沒有拿到。` : `內海那一段沒有接管任何控制節點，連動「${run.def.links[face.gives]?.name ?? face.gives}」沒有拿到。`)
  else if (face?.gives && !links.some((l) => l.id === face.gives)) {
    links.push({ id: face.gives, from: n, face: run.face! })
    lines.push(`拿到連動「${run.def.links[face.gives]?.name ?? face.gives}」。`)
  }
  const last = isLast(run)
  const next: Run = { ...run, stage: n + 1, step: last ? 'done' : 'face', links, alert, peak: Math.max(run.peak, alert), breathed: false }
  for (const key of ['face', 'branch', 'map', 'start_alert', 'frozen', 'won', 'checked', 'scene', 'done', 'pressured', 'no_gives', 'pick'] as const) delete next[key]
  changes.push(runChange(next))
  // 里程碑那一拍（資料慣例，0020 第十三節）：媒體記這一個階段的那一則、副本直播算亮點；record 是這個階段的資料寫的紀錄類型與涉及的人
  // M7-engine-G BL1（直播目標用；dev/adr/0052 第一節）：last 是不是決定性的一步、gained 這一段拿到的連動、fought 這一段（現實面）有沒有打贏過一場、
  // goal 這一段目標的寫法、alert 這一段收尾時的警戒。gained 不含輿論戰結果的三個保留鍵（op_major……；opinion_result 已經數了）與麻煩類（trouble）的連動
  const beat: ReportDraft['timeline'][number] = {
    layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), tag: 'commission.milestone', text: `${stageName(run.def, n)}完成。`,
    data: {
      id: run.def.id, stage: n, face: run.face, faction: run.def.target_faction, grade: gradeOf(run.def.grade),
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
  if (run.face !== 'meat' || !goal || goal.kind !== 'check') return '這一段的目標不是動手的檢定。'
  if (run.checked) return '這一次動手已經成功了。'
  const m = markerFor(k, run, goal.at)
  if (!run.map || !state.maps.instances[run.map] || !m || !standingAt(state, run.map, m.sheet, m.marker)) return `要先走到${m?.marker.name ?? goal.at}才能動手。`
  return null
}

/** 目標是 check：站在標記上擲 basic 對 DC 基準；過了就達成，沒過警戒 +check_fail_alert 可以再試。 */
export function checkGoal(k: Kernel, state: GameState): ReportDraft {
  const block = checkBlock(k, state)
  if (block !== null) throw new ActionBlocked(block)
  const run = needRun(state)
  const goal = faceOf(run)!.goal as Extract<GoalDef, { kind: 'check' }>
  const m = markerFor(k, run, goal.at)!
  const rules = commissionRules(k)
  const checks = effectsFor(run, run.stage).checks
  const r = rollFor(k, state, [goal.basic], checkDc(dcBaseOf(rules, gradeOf(run.def.grade)!), checks, goal.basic, run.face ?? 'meat'), `commission/${run.def.id}/${run.stage}/check`, ['commission', 'check'])
  const ok = passedRoll(r)
  const changes: Change[] = [{ op: 'rng', advance: 1 }]
  if (ok) {
    changes.push({ op: 'map.sheet', map: run.map, sheet: m.sheet, cells: { [pointKey(m.marker.at[0], m.marker.at[1])]: { used: true } } })
    changes.push(runChange({ ...run, checked: true }))
  } else if (rules.check_fail_alert > 0 && k.meters.get('alert')) changes.push({ op: 'meter', kind: 'alert', key: run.map, delta: rules.check_fail_alert })
  const summary = ok ? `在${m.marker.name}動手成功了。` : `在${m.marker.name}動手沒有成功${rules.check_fail_alert > 0 ? `，警戒 +${rules.check_fail_alert}` : ''}，可以再試。`
  return draft(state, 'commission.check', ok ? 'done' : 'failed', summary, changes, { timeline: [rollBeat(k, state, r, `在${m.marker.name}動手`)] })
}

/**
 * 這件委託的目標（def.target；M7-engine-followups-5 X4）：已經在就不用做什麼；不在就問 director.cast（role target、spec { gen: { faction, id, district } }），
 * npcs 照給的 id 生一個人。沒有人回答回傳 why。
 */
export function targetCast(k: Kernel, state: GameState, def: Pick<CommissionEntry, 'id' | 'target_faction' | 'target' | 'district'>, id: string): { changes: Change[] } | { why: string } {
  if (state.actors[id]) return { changes: [] }
  const faction = def.target?.faction ?? def.target_faction
  const gen = { id, ...(faction ? { faction } : {}), ...(isText(def.district) ? { district: def.district } : {}) }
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
  if (run.step !== 'play') throw new ActionBlocked(STEP_TEXT[run.step])
  const goal = faceOf(run)?.goal
  if (run.face !== 'meat' || !goal || goal.kind !== 'scene') throw new ActionBlocked('這一段的目標不是場景。')
  if (run.scene === 'done') throw new ActionBlocked('這一場已經達成目的了。')
  if (!k.activity.get('scene')) throw new ActionBlocked('這一段的場景還沒有開放。')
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
 * 再來一次：這一段的地圖已經離開了（走到撤離點、卻還沒做完目標），或別的面的玩法結束了卻沒有達成。
 * 現實面：回到這一條路的入口重開一份地圖（警戒照離開時的；打過的保全崗不記得）；別的面：把那個玩法再開一次。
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
  return draft(state, 'commission.replay', 'replay', `你回到這一段的入口，再試一次（警戒 ${left}）。`, [...plan.changes, runChange({ ...run, map: plan.map, start_alert: plan.start_alert, won: false })], { narration: { results: plan.notes } })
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
  const settled = settleDone(k, state, run)
  const end = endActivity(k, { state, kind: ACTIVITY, id: run.def.id, origin: run.origin, outcome: 'done', result: resultOf(run, settled.result) })
  const mine = state.snapshots.filter((s) => s.owner === run.def.id && (s.kind === 'entry' || s.kind === 'stage' || s.kind === 'opinion'))
  const changes: Change[] = [{ op: 'ext', key: 'commission', value: null }, ...mine.map((s) => ({ op: 'snapshot.drop', id: s.id }) as Change), ...settled.changes, ...end.changes]
  // 0ft：每一階段做完都把那張副本地圖關了（人不在任何格子地圖上）；做完時把人放回進去之前站的那一格，不然回到街上沒有格子、出口與任務都動不了
  const back = backCell(state, run)
  if (back) changes.push({ op: 'map.at', to: back })
  return attachActivityEnd(draft(state, 'commission.finish', 'done', `「${run.def.name ?? run.def.id}」做完了。`, changes, { narration: { results: [...settled.lines, ...end.lines] } }), end)
}
