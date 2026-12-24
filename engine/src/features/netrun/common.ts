// L6 功能 netrun 的共用小工具：報告草稿、這一趟用的區、探索回合（感載消退、倒數、問 netrun.round）。

import type { Change, GameState, Kernel, ReportDraft, ReportTrigger, TimelineBeat } from '../../core'
import { clone, modeOf } from '../../core'
import type { NetRegion, NetRun } from './model'
import { ACT_FACE, DEFAULT_REGIONS, NET_MODE, ROUTE_PREFIX, TRACED_ORIGINS } from './model'
import { netrunRules, regionOf } from './rules'
import { traceMod } from './tracemod'
import { layerLabel, partyOf, setupOf } from './start'

/**
 * 追蹤度加減的量照連動：這一段的 fx.trace_half 讓「上升」減半（進位；M3 審查應修 2）；再加上詞條的 fx.trace_rise（M7-engine-followups-5 GP10），最少 0。減少的不動。
 * 所有自己寫的追蹤度變更（下載、警報節點、探索中的管理行動）都要經過這裡；從效果進來的量由量表的 adjust 照同樣的算法，戰鬥裡的由 netcombat 的 addTrace 看 origin.ext.net.trace_half、trace_rise。
 */
export function traceDelta(run: NetRun, delta: number): number {
  return riseOf(setupOf(run).fx, delta)
}

/** 往上的量：先減半（進位）再加減 trace_rise，最少 0；往下的不動。 */
export function riseOf(fx: { trace_half?: boolean; trace_rise?: number }, delta: number): number {
  if (delta <= 0) return delta
  const half = fx.trace_half ? Math.ceil(delta / 2) : delta
  return fx.trace_rise ? Math.max(0, half + fx.trace_rise) : half
}

/**
 * 一次追蹤度的變動（所有自己寫的追蹤度上升走這裡）：先讓義體改這一次上升的量（回報後門：漲得快、駭入接頭：不漲；掛點 netrun.trace_mod），再照連動減半（traceDelta）。
 * 減少的不問義體。
 */
export function traceRise(k: Pick<Kernel, 'hooks'>, state: GameState, run: NetRun, delta: number): number {
  return traceDelta(run, delta > 0 ? traceMod(k, state, partyOf(state), run.faction, 'rise', delta) : delta)
}

/**
 * 進內海算一次登入（使用者 2026-11-26；EVENTS 4.5 節「蠱惑多常來」）：委託的內海面（face.net）、自己去的一趟（netrun）、簾後館的一趟都是從現實進內海，開始那一份 netrun.enter 帶觸發點 login
 * （和 dive.enter 一樣；where 是身體所在的區、街區與設施）。從潛入裡開的（潛入的活動還在進行）不再發：潛入的時候 dive.enter 已經發過。
 */
export function loginTriggers(k: Pick<Kernel, 'activity'>, state: GameState): ReportTrigger[] {
  if (k.activity.active(state).some((a) => a.kind === 'dive')) return []
  const { district, block, facility } = state.location
  return [{ point: 'login', where: { ...(district ? { district } : {}), ...(block ? { block } : {}), ...(facility ? { facility } : {}) } }]
}

/**
 * 網內的觸發點 where 補上這一趟的企業（M6-data-seams 第 2 項）：where 沒寫 faction、這一趟有企業（NetRun.faction）時加 faction。
 * 導演把 where 的字串值當代號（事件寫 $faction 換成這家企業；環礁與委託子網的「那家企業的敵對值」「那家的雜兵」靠它）。已經寫了的照舊。
 */
export function withFaction(run: Pick<NetRun, 'faction'>, where: Record<string, unknown>): Record<string, unknown> {
  return run.faction && where.faction === undefined ? { ...where, faction: run.faction } : where
}

/** 一份網內的報告草稿（kind netrun；location 帶子網的 id 與第幾層）。 */
export function draft(state: GameState, run: NetRun | null, action: string, result: string, summary: string, changes: Change[], extra: Partial<ReportDraft> = {}): ReportDraft {
  return {
    kind: 'netrun', action, location: { ...clone(state.location), ...(run ? { subnet: { id: run.fixed ?? run.region, layer: run.layer + 1 } } : {}) }, ...(state.pc ? { actor: state.pc } : {}),
    party: [], timeline: [], changes, outcome: { result, summary }, ...extra,
  }
}

/** 現在在潛入裡嗎（子網外面那一層，公開的內海）：只看活動的名字，不 import dive。 */
export const diving = (k: Pick<Kernel, 'activity'>, state: GameState): boolean => k.activity.active(state).some((a) => a.kind === 'dive')

/** 固定子網前面接的生成路線上的一層（圖的 id 以 route_ 開頭）。 */
export const isRouteSheet = (sheet: string | undefined): boolean => typeof sheet === 'string' && sheet.startsWith(ROUTE_PREFIX)

/** 現在站在固定子網前面那段生成的路線上（W111；壓力條與遮蔽、檔案庫的表照路線的區，後面固定的那幾張照 net_map 的區）。 */
export const onRoute = (run: Pick<NetRun, 'fixed' | 'layers' | 'layer'>): boolean => run.fixed !== undefined && isRouteSheet(run.layers[run.layer])

/**
 * 這一趟有沒有追蹤度（使用者 2026-12-03 裁決，M6-trace-scope）：委託的內海段（活動 face.net 或 origin.by 是 commission）、沉船帶（origin.by 是 wreck），
 * 或設定明寫 traced: true。這一趟的設定整份留在 run.setup、活動種類與發起方也都在 run 上，所以從 run 就算得出來（tracedRun），不另外存一個欄位
 * （委託的內海段的報告因此和改動前逐位元組相同）。
 */
export function tracedOf(kind: string, origin: { by: string }, setup: Record<string, unknown>): boolean {
  return kind === ACT_FACE || TRACED_ORIGINS.includes(origin.by) || setup.traced === true
}

/** 這一趟現在這一層用的區的原始規則（不看這一趟有沒有追蹤度）：整筆給的用它自己的，否則照 id 找；固定子網前面接的路線用路線的區。 */
function rawRegion(k: Pick<Kernel, 'content'>, run: NetRun): NetRegion {
  const routeRegion = onRoute(run) && typeof run.setup.route_region === 'string' ? run.setup.route_region : undefined
  const found = regionOf(k, routeRegion ?? (run.setup.region !== undefined && typeof run.setup.region === 'object' ? run.setup.region : run.region))
  return 'region' in found ? found.region : clone(DEFAULT_REGIONS.subnet!)
}

/**
 * 這一趟現在這一層用的區：開始時整筆給的（run.setup.region 是物件）用它自己的，否則照 id 找資料與內建的（找不到退回內建的 subnet）。
 * 固定子網前面接的路線上，用路線的區（setup.route_region；壓力條照它：深海是沉溺）。
 * 追蹤度只在有追蹤度的一趟有（tracedRun）：沒有的一趟，pressure: 'trace' 的區一律當成 pressure: 'none'（不開量表、不發門檻、不加巡邏、不定位、
 * 閘門 DC 不 +2、拔線表不看追蹤度）——所以追蹤度的判斷全部讀這一個函式的 pressure，不另外看 tracedRun。
 */
export function runRegion(k: Pick<Kernel, 'content'>, run: NetRun): NetRegion {
  const region = rawRegion(k, run)
  if (region.pressure !== 'trace' || tracedRun(run)) return region
  const { pursuit: _pursuit, unplug_trace: _unplug, ...rest } = region
  return { ...rest, pressure: 'none' }
}

/** 這一趟有沒有追蹤度（從 run 自己的活動種類、發起方與設定算）。 */
export const tracedRun = (run: Pick<NetRun, 'kind' | 'origin' | 'setup'>): boolean => tracedOf(run.kind, run.origin, run.setup)

/** 這一趟的區本來有追蹤度的壓力條、但這一趟沒有追蹤度（自己去挖的子網、非委託的固定子網）。 */
export const untracedRun = (k: Pick<Kernel, 'content'>, run: NetRun): boolean => !tracedRun(run) && rawRegion(k, run).pressure === 'trace'

/** 現在這一層的名字。 */
export function layerName(run: NetRun): string {
  return layerLabel(setupOf(run).layers[run.layer], run.layer)
}

export const beatOf = (actor: string | undefined, text: string, extra: Partial<TimelineBeat> = {}): TimelineBeat => ({ layer: 'net', ...(actor ? { actor } : {}), text, ...extra })

/**
 * 隊上每個人感載消退（CYBERSPACE 8.1 節「探索不算脫離戰鬥」；餘韻不動）。使用者 2026-11-24：內海裡基礎消退是 0，不再有「2 ＋ mod(意志)」；
 * 消退量 = 規則表的 decay（預設 0）＋ 這個戰場讀的那個衍生數值（內海 net_load_decay：甲板的散熱 deck_cooling、技能、構裝、藥、狀態都可以加；沒有人定義是 0）。戰鬥裡的消退是同一個數值（核心的 turn.ts）。
 * 預設只替感載還大於 0 的人產生變更；force 是不看現在的感載（一段路好幾格、或戰鬥結算之前讀到的是舊的感載時）。
 */
export function decayChanges(k: Kernel, state: GameState, force = false, run?: Pick<NetRun, 'setup' | 'layer'>): Change[] {
  // 這一層探索回合感載不消退（setup.layer_decay 是 false；永晝園的湯屋）
  if (run && setupOf(run as NetRun).layerDecay?.[run.layer] === false) return []
  const rules = netrunRules(k)
  const stat = modeOf(k.content, NET_MODE)?.decayStat ?? 'net_load_decay'
  const out: Change[] = []
  for (const id of partyOf(state)) {
    if (!force && state.actors[id]!.load <= 0) continue
    const extra = k.stats.hasStat(stat) ? Math.floor(k.stats.stat(state, id, stat)) : 0
    // 感載消退的百分比（衍生數值 decay_pct，藥功能定義；0km-W13）：−50 減半、−100 不消退；負的向下取整、正的向上取整
    const pct = k.stats.hasStat('decay_pct') ? k.stats.stat(state, id, 'decay_pct') : 0
    const base = Math.max(0, rules.decay + extra)
    const dec = pct === 0 ? base : Math.max(0, pct < 0 ? Math.floor((base * (100 + pct)) / 100) : Math.ceil((base * (100 + pct)) / 100))
    if (dec > 0) out.push({ op: 'actor.track', id, track: 'load', delta: -dec })
  }
  return out
}

/** 問一次 netrun.round（之後的區回答），變更接起來。run 帶這一回合算進去之後的回合數。 */
export function roundHook(k: Kernel, state: GameState, run: NetRun): Change[] {
  return k.hooks.run('netrun.round', { state, run: clone(run) }).flatMap((h) => (Array.isArray(h.result) ? clone(h.result) : []))
}
