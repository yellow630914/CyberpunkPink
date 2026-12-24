// L6 功能 world：封橋（DOWNTIME 6.2 節封鎖、戒嚴；DISTRICTS 1.2 節橋接區；dev/adr/0025 第五節；dev/work/M7-district-move.md；不變式 1509）。
//
// 區域狀態的 bridges 欄位：{ close: 封幾座 | 'all', open?: 照開的橋, dc?, fee?: [最少, 最多] | null }；fee 是 null ＝不收錢、不能付錢過、只能硬闖（戒嚴，使用者 2026-12-04）。
// 一座橋「屬於」它自己的 district，也算在每一個有出口通往它的街區的 district 裡（鏽帶的院子通往閘門，閘門就算鏽帶的橋）。
// 封哪幾座：限定街區的狀態（s.blocks 有寫）＝封那幾座；close 是 'all' ＝全封扣掉 open；close 是數字＝照 hash32('district_bridge', 狀態的 key, 橋) 由小到大取前幾座。
// 走上封住的橋的出口：人停在出口上（world.go 被擋、另列 world.pay 付錢過、world.force 硬闖）。付錢與硬闖的價與 DC 沒寫用預設值。

import type { ActiveDistrictState, AttrId, ContentEntry, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ATTR_IDS, ActionBlocked, clone, compareText, districtBridgeMods, formatAmount, hash32, rollCheck } from '../../core'
import { arrive } from './arrive'
import type { BlockEntry } from './model'
import { BLOCK_KIND, blockEntry, exitsOf } from './model'

/** 付錢過、硬闖的預設 DC（DOWNTIME 6.2 節封鎖那一列）。 */
export const DEFAULT_BRIDGE_DC = 16
/** 付錢過的預設價錢範圍（含兩端）。 */
export const DEFAULT_BRIDGE_FEE: readonly [number, number] = [50, 200]

export const PAY_USE = 'world.pay'
export const FORCE_USE = 'world.force'
export const PAY_ACTION = 'world.pay'
export const FORCE_ACTION = 'world.force'

type Kx = Pick<Kernel, 'content' | 'timeRules'>

const blocksOf = (k: Pick<Kernel, 'content'>): BlockEntry[] => k.content.list<BlockEntry>(BLOCK_KIND)

/** 這一區的橋：kind 是 bridge 的街區裡，屬於這一區的、或這一區（kind 不是 bridge）的街區有出口通往它的；照 id 排序、不重複。 */
export function bridgesOf(k: Pick<Kernel, 'content'>, district: string): string[] {
  const all = blocksOf(k)
  const out = new Set<string>()
  for (const b of all) if (b.kind === 'bridge' && b.district === district) out.add(b.id)
  for (const b of all) {
    if (b.kind === 'bridge' || b.district !== district) continue
    for (const x of Object.values(exitsOf(b))) if (blockEntry(k, x.to)?.kind === 'bridge') out.add(x.to)
  }
  return [...out].sort(compareText)
}

/** 這座橋算在哪幾區：橋自己的 district，加上有出口通往它的街區的 district；照 id 排序、不重複。 */
function districtsOfBridge(k: Pick<Kernel, 'content'>, bridge: string): string[] {
  const set = new Set<string>()
  const own = blockEntry(k, bridge)
  if (own) set.add(own.district)
  for (const b of blocksOf(k)) if (Object.values(exitsOf(b)).some((x) => x.to === bridge)) set.add(b.district)
  return [...set].sort(compareText)
}

/** 這一筆狀態在這一區封住哪幾座橋。 */
function closedBy(k: Pick<Kernel, 'content'>, s: ActiveDistrictState, b: { close: number | 'all'; open?: string[] }, district: string): string[] {
  const mine = bridgesOf(k, district)
  if (s.blocks) return mine.filter((x) => s.blocks!.includes(x))
  if (b.close === 'all') return mine.filter((x) => !(b.open ?? []).includes(x))
  return mine
    .map((x) => ({ id: x, h: hash32('district_bridge', s.key, x) >>> 0 }))
    .sort((p, q) => p.h - q.h || compareText(p.id, q.id))
    .slice(0, Math.max(0, b.close))
    .map((x) => x.id)
}

/** 這座橋現在是哪一個狀態封住的（第一個封住它的）；沒封是 null。 */
export function bridgeClosed(k: Kx, state: GameState, bridge: string): ActiveDistrictState | null {
  for (const district of districtsOfBridge(k, bridge)) {
    for (const { state: s, bridges: b } of districtBridgeMods(k, state, district)) {
      if (closedBy(k, s, b, district).includes(bridge)) return s
    }
  }
  return null
}

/** 付錢過的價與硬闖的 DC：照狀態的 bridges.dc、fee（沒寫用預設）；價錢由狀態的 key 雜湊決定，同一筆狀態固定。fee 寫 null ＝不能付錢過（戒嚴），價錢是 null。 */
export function bridgeToll(s: ActiveDistrictState): { dc: number; fee: number | null } {
  const b = s.def.bridges
  const dc = b?.dc ?? DEFAULT_BRIDGE_DC
  if (b?.fee === null) return { dc, fee: null }
  const [lo, hi] = b?.fee ?? DEFAULT_BRIDGE_FEE
  return { dc, fee: lo + ((hash32('district_bridge_fee', s.key) >>> 0) % (hi - lo + 1)) }
}

const nameOf = (k: Pick<Kernel, 'content'>, id: string): string => blockEntry(k, id)?.name ?? id

/** 這個出口現在封著嗎：通往的街區是橋、而且被狀態封住。 */
export function exitClosed(k: Kx, state: GameState, to: string): { state: ActiveDistrictState; reason: string; dc: number; fee: number | null } | null {
  const target = blockEntry(k, to)
  if (target?.kind !== 'bridge') return null
  const s = bridgeClosed(k, state, to)
  if (!s) return null
  return { state: s, reason: `${s.name}：${nameOf(k, to)}封住了。`, ...bridgeToll(s) }
}

/** 站在出口上、這個出口封住時的資料；沒有這個出口或沒封回傳說明。 */
function closedExit(k: Kernel, state: GameState, marker: string): { exit: { to: string; arrive: string }; closed: NonNullable<ReturnType<typeof exitClosed>> } {
  const block = blockEntry(k, state.location.block)
  const exit = block ? exitsOf(block)[marker] : undefined
  if (!exit) throw new ActionBlocked(`這裡沒有 ${marker} 這個出口。`)
  const closed = exitClosed(k, state, exit.to)
  if (!closed) throw new ActionBlocked('這個出口沒有封住。')
  return { exit, closed }
}

/**
 * 付錢過（報告 world.pay，再接 world.arrive）：扣封鎖的過路費（帳戶或現金），到橋上。
 * 擋下：現在的街區沒有這個出口、出口沒封、這座橋不收錢（fee 是 null，戒嚴）、錢不夠。
 */
export function payBridge(k: Kernel, state: GameState, marker: string, pay: 'cred' | 'cash'): ReportDraft[] {
  const { exit, closed } = closedExit(k, state, marker)
  const fee = closed.fee
  if (fee === null) throw new ActionBlocked(`${closed.state.name}：這座橋不收錢，只能硬闖。`)
  const have = state.money[pay]
  if (have < fee) throw new ActionBlocked(`${pay === 'cred' ? '帳戶' : '現金晶片'}不夠：要 ${formatAmount(fee)}，你有 ${formatAmount(have)}。`)
  const text = `你付了 ${formatAmount(fee)}（${pay === 'cred' ? '帳戶' : '現金'}），${closed.state.name}的關卡放你過去。`
  const beat: TimelineBeat = { layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: PAY_ACTION, data: { bridge: exit.to, state: closed.state.id, fee, pay } }
  const d: ReportDraft = {
    kind: 'action', action: PAY_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [beat],
    changes: [{ op: pay, delta: -fee }], outcome: { result: 'paid', summary: text },
  }
  return [d, arrive(k, state, exit.to, exit.arrive)]
}

/**
 * 硬闖（報告 world.force，過了才接 world.arrive）：威嚇或交涉對封鎖的 DC，花 10 分鐘、骰子游標前進一格。
 * 擋下：沒有這個出口、出口沒封、技能不是威嚇或交涉。
 */
export function forceBridge(k: Kernel, state: GameState, marker: string, skill: 'intimidate' | 'negotiate'): ReportDraft[] {
  const { exit, closed } = closedExit(k, state, marker)
  if (skill !== 'intimidate' && skill !== 'negotiate') throw new ActionBlocked('硬闖只能用威嚇或交涉。')
  if (!state.pc) throw new ActionBlocked('還沒有主角。')
  const entry = k.content.hasKind('skill') && k.content.has('skill', skill) ? k.content.get<ContentEntry & { attr?: unknown }>('skill', skill) : undefined
  const attr: AttrId = typeof entry?.attr === 'string' && (ATTR_IDS as readonly string[]).includes(entry.attr) ? (entry.attr as AttrId) : 'charm'
  const s = closed.state
  const roll = rollCheck(k.stats, state, {
    actor: state.pc, attr, skill, dc: closed.dc, purpose: `district_bridge/${s.key}/${exit.to}`, tags: ['bridge', 'force'],
  })
  const passed = roll.degree === 'success' || roll.degree === 'critical'
  const skillName = k.stats.skillName(skill)
  const text = passed ? `你${skillName}過了${s.name}的關卡。` : `${s.name}的關卡不讓你過。`
  const beat: TimelineBeat = {
    layer: 'meat', actor: state.pc, text, roll, tag: FORCE_ACTION,
    data: { bridge: exit.to, state: s.id, dc: closed.dc, skill, natural: roll.natural, total: roll.total, degree: roll.degree },
  }
  const d: ReportDraft = {
    kind: 'action', action: FORCE_ACTION, location: clone(state.location), actor: state.pc, party: [], timeline: [beat],
    changes: [{ op: 'time', minutes: 10 }, { op: 'rng', advance: 1 }], outcome: { result: passed ? 'passed' : 'failed', summary: text },
  }
  return passed ? [d, arrive(k, state, exit.to, exit.arrive)] : [d]
}
