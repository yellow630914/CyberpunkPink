// 輿論戰的「一句說明」（M6 收尾修正批庚 2；dev/adr/0022）：被動與反應「要什麼」「做什麼」的句子，由效果與修正自己的欄位組出來，不寫死數字。
// 給 opinionView 的 reserve（預留的反應）與 passives（被動）用：need = 要什麼才發動，out = 發動了會怎樣。句子不帶句號（和 cardText 一樣）。純函式、唯讀。

import type { GameState, Kernel } from '../../core'
import { effectCtx } from '../../core'
import type { OpEffect, OpMod, OpPassive, OpReact } from './hooks'
import { limitsOf } from './hooks'
import { ACTION_KIND, CELL_NAME, DEFAULT_PR_ACTIONS, isCell } from './model'

const sign = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`
const num = (v: unknown): number => (typeof v === 'number' ? v : 0)
const cellNames = (v: unknown): string => (Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string').map((c) => (isCell(c) ? `「${CELL_NAME[c]}」` : `「${c}」`)).join('、') : '')
const scopeText = (s: unknown): string => (s === 'next' ? '下一次' : s === 'turn' ? '這回合' : '到這場結束')

/** 對手的步驟與觸發點的名字（反應「什麼時候發動」的前半句）。 */
export const TRIGGER_TEXT: Record<string, string> = {
  'foe.release': '對手發稿時', 'foe.deny': '對手否認時', 'foe.counter': '對手反爆料時', 'foe.mute': '對手降流時', 'foe.lawyer': '對手寄律師函時', 'foe.takedown': '對手下架你的牌時',
  'foe.takedown_done': '你的牌被下架之後', 'foe.capture': '對手搶格子時', 'foe.capture_last': '對手要搶走你最後一格時', 'cell.lost': '你的格子被搶走時', 'turn.start': '每回合開始時',
}

/** 一筆戰役外的效果（k.effects 的格式）的說明句；格式不成立或沒人處理的退回通用的一句。'$actor' 之類的替身字在這裡不換，只是不給 resolve 出錯。 */
function outText(k: Kernel, state: GameState, e: Record<string, unknown>): string {
  const kind = typeof e.kind === 'string' ? e.kind : '?'
  try {
    const ctx = effectCtx(k, state, { source: 'builtin' })
    if (!k.effects.has(kind) || k.effects.validate([e as never], ctx).length > 0) return '戰役外還有一筆後果，結算時才算'
    const res = k.effects.resolve([e as never], ctx)
    return res.errors.length === 0 && res.lines[0] ? `結算時：${res.lines[0]}` : '戰役外還有一筆後果，結算時才算'
  } catch {
    return '戰役外還有一筆後果，結算時才算'
  }
}

/** 一筆戰役效果（OP_EFFECTS）做什麼；沒有東西可以給玩家看的（mark）是 null。 */
export function opEffectText(k: Kernel, state: GameState, e: OpEffect): string | null {
  switch (e.kind) {
    case 'voice': return `你的聲量 ${sign(num(e.amount))}`
    case 'foe_voice': return `對手的聲量 ${sign(num(e.amount))}`
    case 'wind': return `風向 ${sign(num(e.amount))}`
    case 'draw': return `抽 ${num(e.n)} 張牌${num(e.then_discard) > 0 ? `，再棄 ${num(e.then_discard)} 張` : ''}`
    case 'guard': {
      const spec = e.cells
      const what = spec === 'pick' ? '你選的一格' : spec === 'all' ? '你所有的格子' : Array.isArray(spec) ? cellNames(spec) : `你的 ${num(spec)} 格`
      const rounds = num(e.rounds)
      return `替${what}設防${rounds > 1 ? `（${rounds} 回合）` : ''}`
    }
    case 'capture_extra': return `這回合多佔 ${num(e.n)} 格${e.def !== undefined ? `（防守 ${sign(num(e.def))}）` : ''}${e.any === true ? '，不必相鄰' : ''}`
    case 'def_mod': return `你佔格子的防守 ${sign(num(e.amount))}（${scopeText(e.scope)}）`
    case 'card_mod': return `${scopeText(e.scope)}的${e.card === 'fuel' ? '料' : '說法'}牌${e.mult !== undefined ? `數字 ×${num(e.mult)}` : `數字 ${sign(num(e.amount))}`}`
    case 'ep': return `編輯點 ${sign(num(e.amount))}${e.scope === 'war' ? '（到這場結束）' : ''}`
    case 'foe_pr': return `對手下一回合的公關點 ${sign(num(e.amount))}`
    case 'take': return e.cells === 'pick' ? '直接佔下你選的一格（不必相鄰、不花聲量）' : `直接佔下${cellNames(e.cells)}（不必相鄰、不花聲量）`
    case 'free_adjacency': return e.scope === 'turn' ? '這回合佔領不必相鄰' : '到這場結束，佔領不必相鄰'
    case 'negate': return '讓那一步無效'
    case 'reverse': return '那一次的風向反過來往你這邊推'
    case 'retake': return '把被搶的那一格搶回來'
    case 'link_voice': return `把前面階段拿到的連動再用一次，聲量 ${sign(num(e.amount))}`
    case 'roll': {
      const how = e.skill === 'd20' ? '擲 d20' : '擲檢定'
      const pass = effectsText(k, state, (e.pass as OpEffect[] | undefined) ?? [])
      const fail = effectsText(k, state, (e.fail as OpEffect[] | undefined) ?? [])
      return `${how}對 ${num(e.dc)}${pass ? `，成功：${pass}` : ''}${fail ? `，失敗：${fail}` : ''}`
    }
    case 'bust_shield': return `假身分的保護多 ${num(e.n)} 次`
    case 'stance': return '換姿態'
    case 'out': return isRecordLike(e.effect) ? outText(k, state, e.effect) : '戰役外還有一筆後果，結算時才算'
    default: return null
  }
}

const isRecordLike = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** 一串效果的句子，用「，」接起來（沒有可說的是空字串）。 */
export function effectsText(k: Kernel, state: GameState, list: readonly OpEffect[]): string {
  return list.map((e) => opEffectText(k, state, e)).filter((s): s is string => s !== null).join('，')
}

/** 對手的行動的名字（pr_action 的 name）；查不到是空的。 */
const actionName = (k: Kernel, id: string): string =>
  (k.content.hasKind(ACTION_KIND) ? k.content.get<{ id: string; name?: string }>(ACTION_KIND, id)?.name : undefined) ?? DEFAULT_PR_ACTIONS.find((a) => a.id === id)?.name ?? ''
/** 戰役外的一種損失（效果的種類）給玩家看的名字：量表的名字、效果的名字；本來就不是代號的照寫，查不到是空的。 */
const lossName = (k: Kernel, kind: string): string => k.meters.get(kind)?.name ?? k.effects.aiGuides().find((g) => g.kind === kind)?.name ?? (/^[\w.]+$/.test(kind) ? '' : kind)

/** 一筆被動修正（OP_MODS）做什麼。有 when 的加一句「條件成立時」。 */
export function modText(k: Kernel, m: OpMod): string {
  const n = num(m.amount)
  const what = (name: (k: Kernel, id: string) => string): string => [...new Set(([] as unknown[]).concat(m.what ?? []).map((x) => name(k, String(x))).filter((x) => x !== ''))].join('、')
  const body = ((): string => {
    switch (m.kind) {
      case 'ep': return `編輯點 ${sign(n)}`
      case 'ep_cap': return `編輯點的上限 ${sign(n)}`
      case 'open_hand': return `開場手牌 ${sign(n)}`
      case 'open_voice': return `開場聲量 ${sign(n)}`
      case 'open_wind': return `開場風向 ${sign(n)}`
      case 'fuel_first': return `每回合打出的第一張料牌聲量 ${sign(n)}`
      case 'fuel_first2': return `每回合打出的前兩張料牌聲量各 ${sign(n)}`
      case 'line_first': return `每回合打出的第一張說法牌風向 ${sign(n)}`
      case 'wind_first': return `每回合第一次推風向 ${sign(n)}`
      case 'cred_line_at': return `公信力 ${n} 以上，說法牌就算有加成`
      case 'def_own': return `你每一格的防守 ${sign(n)}`
      case 'def_first_empty': return `第一次佔沒人的格子，防守 ${sign(n)}`
      case 'def_cell': return `${isCell(m.cell) ? `「${CELL_NAME[m.cell]}」` : '指定的那一格'}防守 ${sign(n)}${m.once === true ? '（只算第一次）' : ''}`
      case 'draw_extra': return `每回合多抽 ${n} 張牌`
      case 'foe_release': return `對手發稿的聲量 ${sign(n)}`
      case 'shield': return `抵銷對手的${what(actionName) || '行動'} ${m.n ?? 1} 次`
      case 'forged_ok': return '假料可以帶進牌庫'
      case 'free_army': return '這一場第一張水軍不花編輯點'
      case 'def_after_guard': return `設防的下一回合，防守 ${sign(n)}`
      case 'out_half': return `${what(lossName) || '戰役外'}的損失減半`
      case 'bust_narrow': return `假牌被拆穿的門檻 ${sign(-n)}`
      default: return String(m.kind)
    }
  })()
  return m.when !== undefined ? `${body}（條件成立時）` : body
}

/** 一個反應「什麼時候、做什麼」：「對手發稿時：讓那一步無效」。有次數限制再補一句。 */
export function reactText(k: Kernel, state: GameState, r: OpReact): string {
  const on = ([] as string[]).concat(r.on).map((t) => TRIGGER_TEXT[t] ?? t).join('、')
  const doing = [effectsText(k, state, r.effects), ...(r.out ?? []).map((o) => outText(k, state, o))].filter((s) => s !== '').join('，')
  const lim = limitsOf(r.limit).map((l) => `${l.per === 'war' ? '每場' : '每回合'}最多 ${l.n} 次`).join('、')
  return `${on}：${doing || '派上用場'}${lim ? `（${lim}）` : ''}`
}

/**
 * 一個反應要什麼才發動：預留編輯點（cost）與花錢花人情的條件（need）。條件現在已經成立的不再列（條件沒有「成立時也能問說明」的介面，只有擋住時才有句子）；
 * 條件擋住但那種條件沒寫說明的，退回通用的一句。什麼都不要是 null。
 */
export function reactNeed(k: Kernel, state: GameState, r: OpReact, actor: string | undefined): string | null {
  const parts: string[] = []
  if (r.cost !== undefined) parts.push(`預留 ${r.cost} 點編輯點`)
  if (r.need !== undefined) {
    const who = actor ?? state.pc ?? undefined
    const ctx = { state, ...(who !== undefined ? { actor: who } : {}), stats: k.stats, timeRules: k.timeRules }
    try {
      if (!k.conditions.test(r.need as never, ctx)) parts.push(k.conditions.explain(r.need as never, ctx) ?? '要付出的代價現在付不起')
    } catch {
      parts.push('要付出的代價現在付不起')
    }
  }
  return parts.length > 0 ? parts.join('，') : null
}

/** 一個被動的兩句：need（它的反應要什麼，沒有是 null）與 out（修正與反應做什麼，用「；」接起來）。 */
export function passiveText(k: Kernel, state: GameState, p: OpPassive): { need: string | null; out: string } {
  const needs = [...new Set((p.reacts ?? []).map((r) => reactNeed(k, state, r, p.actor)).filter((s): s is string => s !== null))]
  const outs = [...(p.mods ?? []).map((m) => modText(k, m)), ...(p.reacts ?? []).map((r) => reactText(k, state, r))]
  return { need: needs.length > 0 ? needs.join('；') : null, out: outs.length > 0 ? outs.join('；') : '沒有可以顯示的效果' }
}
