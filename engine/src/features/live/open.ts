// L6 功能 live 的開播（MEDIA 1.2 節；dev/adr/0020 第三節、V21～V24；dev/work/M5-live.md 要做的 1～3）。
//   livePreview  現在能不能開、每一條擋住的原因、哪個宿主、哪個模板、抽到的目標、起始熱度、同意與偷播、風險的句子（純函式：不改狀態）
//   goLive       開播：回傳報告草稿 live.go（kind broadcast）；不成立丟 ActionBlocked（原因一條一句，接在一起）
// 宿主的資訊只從 k.activity.active、state.battle、報告的 action 與那一拍的 data 拿（不讀副本、場景的 state.ext）。
// 目標用固定亂數抽：（存檔種子、宿主的種類與 id）導出的一顆，不看游標，所以預覽與開播抽到的一樣、同一場永遠同一組。

import type { ContentEntry, GameState, Kernel, Report, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, areaGrade, clone, deriveRng, districtMods, isRecord, meterOf, willingOnCamera } from '../../core'
import type { CameraChoice } from './camera'
import { cameraPlan } from './camera'
import type { GoalRow, HostKind, House, LiveRules, Session, TemplateEntry } from './model'
import {
  GOAL_EXTRA_STAT, GOAL_KIND, GO_ACTION, HOST_NAME, SCOPE_OF_HOST, fameLevel, isText, liveRules, liveSession, notFaction, partyMax, readGoal, readHouse, readLive, templateById, templateFor,
} from './model'

/** 宿主：進行中的戰鬥、成人場景、委託副本或一趟網內的行程（同時有副本與戰鬥時是副本，V22；一趟網內的行程裡的戰鬥與場景自己是宿主，除非直播已經開著、算同一場）。 */
export interface HostInfo {
  kind: HostKind
  id: string
  label: string
}

/** 照 V22 的順序找宿主：副本、戰鬥、成人場景。 */
export function hostOf(k: Pick<Kernel, 'activity'>, state: GameState): HostInfo | null {
  const act = k.activity.active(state)
  // 館的一趟（迷宮館、簾後館）：裡面的戰鬥與場景算同一場，宿主一律是這一趟網內的行程（館的直播只能在剛進場時開，之後不能改掛在某一場戰鬥上）
  const net = act.find((x) => x.kind === 'netrun')
  if (net && houseOfEnter(state)) return { kind: 'netrun', id: net.id, label: net.label }
  for (const kind of ['commission', 'battle', 'scene', 'netrun'] as const) {
    const a = act.find((x) => x.kind === kind)
    if (a) return { kind, id: a.id, label: a.label }
  }
  return null
}

const lastReport = (state: GameState, pred: (r: Report) => boolean): Report | undefined => {
  for (let i = state.reports.length - 1; i >= 0; i--) if (pred(state.reports[i]!)) return state.reports[i]
  return undefined
}

const beatOf = (r: Report | undefined, tag: string): TimelineBeat | undefined => r?.timeline.find((b) => b.tag === tag)

/** 副本進場那一份報告的那一拍（commission.enter：id、grade、faction、stream_goals；副本還沒有帶就是空的）。 */
export function commissionEnter(state: GameState): { id?: string; grade?: number; faction?: string; stream_goals: string[] } {
  const d = beatOf(lastReport(state, (r) => r.action === 'commission.enter'), 'commission.enter')?.data
  const data = isRecord(d) ? d : {}
  return {
    ...(isText(data.id) ? { id: data.id } : {}), ...(typeof data.grade === 'number' && Number.isSafeInteger(data.grade) && data.grade >= 1 ? { grade: data.grade } : {}),
    ...(isText(data.faction) && data.faction !== 'none' ? { faction: data.faction } : {}),
    stream_goals: Array.isArray(data.stream_goals) ? data.stream_goals.filter(isText) : [],
  }
}

/** 館的資料慣例（M5-live-houses）：館自己在進場那一份報告放一拍 tag 'live.house'（data.house）。 */
export const HOUSE_BEAT = 'live.house'

/**
 * 這一趟網內的行程的館：最近一份 netrun.enter 的前一份報告（館的進場報告：maze.enter、curtain.enter）有 live.house 那一拍就讀它，沒有就是一般的子網。
 * 只看緊接在前面的那一份：舊的一趟留下的拍子不會誤算在後來自己去挖的子網上。
 */
export function houseOfEnter(state: GameState): House | undefined {
  for (let i = state.reports.length - 1; i >= 0; i--) {
    if (state.reports[i]!.action !== 'netrun.enter') continue
    const prev = state.reports[i - 1]
    const d = prev?.timeline.find((b) => b.tag === HOUSE_BEAT)?.data
    return isRecord(d) ? readHouse(d.house) : undefined
  }
  return undefined
}

/** 場景開場那一拍（scene.start：對象、單人、層）。 */
export function sceneStart(state: GameState): { solo: boolean; people: string[]; net: boolean } {
  const b = beatOf(lastReport(state, (r) => r.action === 'scene.start'), 'scene.start')
  const d = isRecord(b?.data) ? b!.data! : {}
  const people = Array.isArray(d.people) ? d.people.filter(isText) : isText(d.with) ? [d.with] : []
  return { solo: d.solo === true, people: [...new Set(people)], net: b?.layer === 'net' }
}

// ---- 不准錄的地方（V6 的 no_rec 欄位；和 media 讀的是同一份資料，不 import media） ----

const flagged = (k: Pick<Kernel, 'content'>, kind: string, id: unknown): boolean => isText(id) && k.content.hasKind(kind) && k.content.get(kind, id)?.no_rec === true

export function noRecHere(k: Pick<Kernel, 'content'>, state: GameState, people: string[]): boolean {
  const loc = state.location
  if (flagged(k, 'facility_type', loc.facility) || flagged(k, 'block', loc.block) || flagged(k, 'district', loc.district)) return true
  const at = state.maps?.at
  const inst = at ? state.maps.instances[at.map] : undefined
  if (inst && flagged(k, 'special_map', inst.def)) return true
  return people.some((p) => flagged(k, 'npc', p))
}

/** 牆外沒有訊號出去（永晝園；W77）：人站的那張地圖實例的 ext.no_live 是 true（資料慣例，開那張地圖的功能寫；live 不 import 它）。 */
export const noSignalHere = (state: GameState): boolean => {
  const at = state.maps?.at
  return !!at && state.maps.instances[at.map]?.ext?.no_live === true
}

// ---- 能不能開 ----

/** 宿主還沒做第一步嗎（V21）：不是的話回傳原因。 */
function firstStepBlock(state: GameState, host: HostInfo): string | null {
  if (host.kind === 'battle') {
    const b = state.battle
    // steps 裡有開打那一步；再多一步就是有人行動過了
    return !b || b.result || b.round > 1 || b.steps.length > 1 ? '這場戰鬥已經有人動手了：直播要在第一輪、還沒有人行動之前開播。' : null
  }
  if (host.kind === 'netrun') {
    // 一趟網內的行程：最近一份 netrun. 開頭的報告是進場那一份（進場帶出來的 login 事件、簾後館自己的 curtain.stage 都不是 netrun. 開頭，不影響；V21）
    return lastReport(state, (r) => (r.action ?? '').startsWith('netrun.'))?.action === 'netrun.enter' ? null : '這一趟已經往下走了：直播要在剛進場、還沒有走第一步之前開播。'
  }
  const last = lastReport(state, (r) => (r.action ?? '').startsWith('commission.') || (r.action ?? '').startsWith('scene.'))
  if (host.kind === 'commission') return last?.action === 'commission.enter' ? null : '副本已經往下走了：直播要在剛進副本、還沒有選面之前開播。'
  return last?.action === 'scene.start' ? null : '這一場已經做過行動了：直播要在場景剛開始、還沒有做任何行動之前開播。'
}

/** 條件 channel_open 有人註冊才問（館方的機位不進頻道的直播不問：內場直播沒有頻道也開得了）。 */
export function channelBlock(k: Kernel, state: GameState): string | null {
  if (!k.conditions.kinds().includes('channel_open')) return null
  return k.conditions.test({ kind: 'channel_open' }, { state, stats: k.stats, timeRules: k.timeRules }) ? null : '還沒有開頻道，不能直播。'
}

// ---- 目標 ----

/** 這一場的等級（打賞 = 目標的 tip_per_grade × 等級）：副本照進場那一拍寫的、戰鬥照戰場的、場景照所在的區。 */
function gradeOf(k: Kernel, state: GameState, host: HostInfo): number {
  if (host.kind === 'commission') return commissionEnter(state).grade ?? areaGrade(k, state)
  if (host.kind === 'battle' && state.battle) return state.battle.grade
  return areaGrade(k, state)
}

const rowOf = (g: NonNullable<ReturnType<typeof readGoal>>, rules: LiveRules, grade: number): GoalRow => ({
  id: g.id, text: g.text, heat: g.heat ?? rules.goal_heat, tip: (g.tip_per_grade ?? 0) * grade, done: false, check: { ...g.check },
})

export interface DrawnGoals {
  /** 抽到的（含多抽的那幾個） */
  goals: GoalRow[]
  /** 玩家要挑掉幾個（live_goal_extra 讓抽到的比平常多） */
  drop: number
}

/**
 * 抽目標（模板寫 pick）：從 stream_goal 裡 scope 對得上的抽 [最少, 最多] 個，live_goal_extra 大於 0 時多抽那麼多個，玩家在開播時挑掉同樣多個；
 * 模板寫 host（副本）：用進場那一拍 stream_goals 列的 id（查不到的略過）。寫了 channel（頻道的定位）的目標先不抽：頻道還沒有定位欄位。
 */
function drawGoals(k: Kernel, state: GameState, host: HostInfo, tpl: TemplateEntry, rules: LiveRules, grade: number): DrawnGoals {
  const lookup = (id: string): ReturnType<typeof readGoal> => (k.content.hasKind(GOAL_KIND) && k.content.has(GOAL_KIND, id) ? readGoal(k.content.get(GOAL_KIND, id) as ContentEntry) : null)
  if (tpl.goals === 'host') {
    const rows = commissionEnter(state).stream_goals.flatMap((id) => { const g = lookup(id); return g ? [rowOf(g, rules, grade)] : [] })
    return { goals: rows.filter((r, i) => rows.findIndex((x) => x.id === r.id) === i), drop: 0 }
  }
  const pool = (k.content.hasKind(GOAL_KIND) ? k.content.list(GOAL_KIND) : [])
    .map(readGoal).filter((g): g is NonNullable<typeof g> => g !== null && g.scope.includes(tpl.scope) && g.channel === undefined)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const rng = deriveRng({ seed: state.rng.seed, cursor: 0 }, `live.goals/${host.kind}/${host.id}`)
  const [lo, hi] = tpl.goals.pick
  const want = Math.min(rng.int(lo, hi), pool.length)
  const extra = partyMax(k, state, GOAL_EXTRA_STAT)
  const total = Math.min(pool.length, want + extra)
  const bag = [...pool]
  for (let i = bag.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[bag[i], bag[j]] = [bag[j]!, bag[i]!]
  }
  return { goals: bag.slice(0, total).map((g) => rowOf(g, rules, grade)), drop: total - want }
}

// ---- 同意與起始熱度 ----

export interface ConsentRow { id: string; name: string; ok: boolean }

/** 成人直播的對象有沒有同意（V24）：親密度到 consent 以上，或資料標 stream_ok；單人場景沒有這個問題。 */
function consentOf(k: Kernel, state: GameState, rules: LiveRules, host: HostInfo): ConsentRow[] {
  if (host.kind !== 'scene') return []
  const { solo, people } = sceneStart(state)
  if (solo) return []
  return people.map((id) => {
    const okByData = willingOnCamera(k, state, id)
    const okByTrust = k.meters.has('affinity') && meterOf(k, state, 'affinity', id) >= rules.consent
    const name = state.actors[id]?.name ?? (k.content.hasKind('npc') && isText(k.content.get('npc', id)?.name) ? (k.content.get('npc', id)!.name as string) : id)
    return { id, name, ok: okByData || okByTrust }
  })
}

/** 偷播的對象（第一位沒同意的）：事件照這幾個代號把他帶出來（0lz）。 */
function secretPerson(state: GameState, consent: readonly ConsentRow[]): Record<string, string> {
  const who = consent.find((c) => !c.ok)
  if (!who) return {}
  const gender = state.actors[who.id]?.gender
  return { a: who.id, a_name: who.name, ...(gender !== undefined ? { a_gender: gender } : {}) }
}

/** 起始熱度：成人模板是主角各區豔名最高那一區的級數，曝露度有人定義時每 exposure_step 級再 +1（內海的場景讀 skin_exposure）。 */
function startHeat(k: Kernel, state: GameState, rules: LiveRules, tpl: TemplateEntry, host: HostInfo): number {
  if (tpl.start_heat !== 'fame_tier') return 0
  let heat = fameLevel(k, state, rules)
  const stat = host.kind === 'scene' && sceneStart(state).net ? 'skin_exposure' : 'exposure'
  if (state.pc && k.stats.hasStat(stat)) heat += Math.floor(Math.max(0, k.stats.stat(state, state.pc, stat)) / rules.exposure_step)
  return heat
}

/** 這種直播的代價，一條一句。 */
export function riskLines(tpl: TemplateEntry, secret: boolean): string[] {
  const out: string[] = []
  const mult = tpl.risk?.hostility_mult
  if (mult !== undefined && mult > 1) out.push(`敵人也在看：直播期間，勢力的敵對值增加變成原來的 ${mult} 倍。`)
  if (tpl.blocks?.includes('stealth_branch')) out.push('直播中不能走潛行的路線。')
  if (secret) out.push('對象沒有同意：這是偷播，被發現的後果很重。')
  return out
}

// ---- 預覽與開播 ----

export interface LivePreview {
  ok: boolean
  /** 擋住的原因，一條一個條件（ok 的時候是空的） */
  blocks: string[]
  host: HostInfo | null
  template: { id: string; name: string; scope: string } | null
  /** 抽到的目標（含多抽的；drop 大於 0 時玩家要挑掉那麼多個） */
  goals: Array<{ id: string; text: string; heat: number; tip: number }>
  drop: number
  start_heat: number
  grade: number
  /** 成人直播的對象與各自有沒有同意；secret 是有人沒同意（偷播） */
  consent: ConsentRow[]
  secret: boolean
  risk: string[]
  /** 館的參數（迷宮館、簾後館的一趟；一般的直播是 null）：觀看數的倍率、直播自己那一筆打賞的倍率、進不進頻道、館方抽打賞的比例 */
  house: { id: string; viewers_mult: number; tips_mult: number; to_channel: boolean; cut: number } | null
  /** 主角所在的地方的區域狀態的觀眾倍率（live_audience 合起來；沒有是 1）：開播時定在這一場、之後不改 */
  district_mult: number
  /** 隊上現在有的鏡頭（義體、攝影臂、無人機；沒裝 media 是空的）與選用的那一個（開播時選；沒選用預設）：視角就是這場直播的視角 */
  cameras: CameraChoice[]
  camera: CameraChoice | null
  /** 只用主角自己的錄影義體開播：第一人稱直播（成人場景的熱度 +1、一般內容收播的訂閱 ×0.8；起始熱度已經含了這一點） */
  first_person: boolean
}

export interface GoInput {
  /** 玩家挑掉的目標 id（live_goal_extra 讓抽到的比平常多時，要剛好挑掉 drop 個） */
  drop?: string[]
  /** 選用哪個鏡頭（掛點 media.cameras 回的 id）；沒給就用預設：有第三人稱的用第一個第三人稱的，否則第一個 */
  camera?: string
}

interface Plan {
  preview: LivePreview
  tpl: TemplateEntry | null
  rows: GoalRow[]
  rules: LiveRules
  house: House | undefined
}

function plan(k: Kernel, state: GameState, camera?: string): Plan {
  const rules = liveRules(k)
  const blocks: string[] = []
  const host = hostOf(k, state)
  const house = host?.kind === 'netrun' ? houseOfEnter(state) : undefined
  if (!state.pc) blocks.push('還沒有主角，不能直播。')
  if (liveSession(state)) blocks.push('已經在直播了：先收播。')
  const ch = house?.to_channel === false ? null : channelBlock(k, state)
  if (ch) blocks.push(ch)
  const cam = cameraPlan(k, state, camera)
  blocks.push(...cam.blocks)
  let tpl: TemplateEntry | null = null
  let drawn: DrawnGoals = { goals: [], drop: 0 }
  let consent: ConsentRow[] = []
  let grade = 1
  let heat = 0
  if (!host) blocks.push('現在沒有可以掛直播的活動：要在戰鬥、成人場景或委託副本裡。')
  else {
    const step = firstStepBlock(state, host)
    if (step) blocks.push(step)
    // 館的一趟用館自己的模板（st_<館的 id>；沒有就照戰鬥的）
    tpl = (house ? templateById(k, `st_${house.id}`) : null) ?? templateFor(k, SCOPE_OF_HOST[host.kind])
    if (!tpl) blocks.push(`沒有${HOST_NAME[host.kind]}直播的模板。`)
    consent = consentOf(k, state, rules, host)
    if (noRecHere(k, state, consent.map((c) => c.id))) blocks.push('這裡不准錄影，開不了直播。')
    if (noSignalHere(state)) blocks.push('牆外沒有訊號出去。')
    grade = gradeOf(k, state, host)
    if (tpl) {
      drawn = drawGoals(k, state, host, tpl, rules, grade)
      heat = startHeat(k, state, rules, tpl, host)
      // 第一人稱直播：宿主是成人場景時熱度 +1（MEDIA 第 6 節；使用者 2026-11-27）
      if (cam.first_person && host.kind === 'scene') heat += rules.first_person.adult_heat
    }
  }
  // 別的活動擋不擋（例：事件視窗開著）：開播的報告要過每一個進行中的活動的放行
  if (host) {
    const other = k.activity.blockOf(state, GO_ACTION_DOING)
    if (other) blocks.push(other)
  }
  const secret = consent.some((c) => !c.ok)
  const preview: LivePreview = {
    ok: blocks.length === 0, blocks, host, template: tpl ? { id: tpl.id, name: tpl.name, scope: tpl.scope } : null,
    goals: drawn.goals.map((g) => ({ id: g.id, text: g.text, heat: g.heat, tip: g.tip })), drop: drawn.drop, start_heat: heat, grade, consent, secret,
    risk: tpl ? riskLines(tpl, secret) : [],
    house: house ? { id: house.id, viewers_mult: house.viewers_mult, tips_mult: house.tips_mult, to_channel: house.to_channel, cut: house.cut } : null, district_mult: Number(districtMods(k, state).live_audience.toFixed(6)), cameras: cam.list, camera: cam.chosen, first_person: cam.first_person,
  }
  return { preview, tpl, rows: drawn.goals, rules, house }
}

const GO_ACTION_DOING = `commit:${GO_ACTION}`

/** 現在能不能開播、為什麼、會抽到哪些目標（純函式）。 */
export const livePreview = (k: Kernel, state: GameState, camera?: string): LivePreview => plan(k, state, camera).preview

/**
 * 開播：宿主還沒做第一步時，把這一場直播掛上去。回傳報告草稿（live.go，kind broadcast）。
 * 不成立（沒有宿主、宿主做過第一步、沒開頻道、有別的直播、不准錄……）丟 ActionBlocked；live_goal_extra 讓抽到的比平常多時，input.drop 要剛好挑掉那麼多個。
 */
export function goLive(k: Kernel, state: GameState, input: GoInput = {}): ReportDraft {
  const { preview, tpl, rows, rules, house } = plan(k, state, input.camera)
  if (!preview.ok || !tpl || !preview.host || !state.pc) throw new ActionBlocked(preview.blocks.join('') || '現在開不了直播。')
  const dropped = input.drop ?? []
  if (dropped.length !== preview.drop || new Set(dropped).size !== dropped.length) throw new ActionBlocked(preview.drop > 0 ? `這一場抽到的目標多了 ${preview.drop} 個：要挑掉剛好 ${preview.drop} 個才能開播。` : '這一場沒有要挑掉的目標。')
  if (dropped.some((id) => !rows.some((r) => r.id === id))) throw new ActionBlocked('挑掉的目標不在這一場抽到的清單裡。')
  const goals = rows.filter((r) => !dropped.includes(r.id))
  const host = preview.host
  const faction = host.kind === 'commission' ? commissionEnter(state).faction : host.kind === 'battle' && isText(state.battle?.origin.faction) && !notFaction(k, state.battle!.origin.faction) ? state.battle!.origin.faction : undefined
  const session: Session = {
    id: `lv${readLive(state).seq + 1}`, mode: 'activity', template: tpl.id, host: { kind: host.kind, id: host.id }, by: state.pc, where: clone(state.location),
    heat: preview.start_heat, goals, highlights: [], counts: {}, from: {}, tips: preview.start_heat * rules.heat_tips,
    ...(preview.secret ? { secret: true as const } : {}), ...(house ? { house } : {}), ...(preview.district_mult !== 1 ? { district_mult: preview.district_mult } : {}), ...(faction ? { faction } : {}), grade: preview.grade, ...(preview.camera ? { camera: { ...preview.camera } } : {}),
  }
  const net = host.kind === 'netrun' || (host.kind === 'scene' && sceneStart(state).net)
  const text = `你開了${tpl.name}${host.kind === 'scene' || host.kind === 'netrun' ? '' : `（${HOST_NAME[host.kind]}）`}：${goals.length > 0 ? `這一場有 ${goals.length} 個直播目標。` : '這一場沒有直播目標。'}${preview.secret ? '對象不知道你在播。' : ''}`
  return {
    kind: 'broadcast', action: GO_ACTION, location: clone(state.location), actor: state.pc, party: [],
    timeline: [{
      layer: net ? 'net' : 'meat', actor: state.pc, text, tag: 'live.go',
      data: { id: session.id, mode: 'activity', template: tpl.id, host: { kind: host.kind, id: host.id }, goals: goals.map((g) => g.id), start_heat: preview.start_heat, ...(preview.secret ? { secret: true } : {}), ...(house ? { house: house.id } : {}),
        ...(preview.camera ? { camera: preview.camera.id, pov: preview.camera.pov, first_person: preview.first_person } : {}),
      },
    }],
    changes: [{ op: 'live.open', session }],
    outcome: { result: 'go', summary: text },
    narration: { results: [`你開了${house?.to_channel === false ? '館方機位的直播（不進頻道）' : '直播'}。${preview.secret ? '對象沒有同意，這是偷播。' : ''}`] },
    ...(preview.secret ? { triggers: [{ point: 'live_secret', where: { host: { kind: host.kind, id: host.id }, template: tpl.id, ...secretPerson(state, preview.consent) } }] } : {}),
    // 目標的說法請 AI 重寫（文字槽 stream_goal；AI 關著就是原本的字）
    ...(goals.length > 0 ? { texts: [{ slot: 'stream_goal', ref: session.id }] } : {}),
  }
}
