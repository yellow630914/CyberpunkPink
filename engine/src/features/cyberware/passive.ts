// L6 功能 cyberware 的被動效果與場景的身體（dev/adr/0019 第二、三節）。
// 義體是「身上有某樣東西時一直生效的一串加減」：登記成被動效果的來源 cyber 與 quirk（k.passives.register），不自己往 k.stats 或 k.battle 掛 provider。
//   cyber   每一件都給 { stat: 'sink_floor', amount: sink }（休養中、不生效的也給：成本照算）；
//           好了而且沒有 off 的再給設計圖的 effects、每個零件的 effects、板材 stats.armor 的合計（一筆 { stat: 'armor' }）。
//   quirk   身上這些義體帶著的怪癖（併發症、殘響……）的 effects，一樣只在好了、沒有 off 時給。
//   特性    好了而且沒有 off 的義體，成品的特性（productOf().traits：設計圖的 traits 加零件的 traits）對得上 TRAIT_STATS 的字，
//           給那個衍生數值＝這件義體的等級；同一個人好幾件都有時只給最高的那一件（一筆，不相加）。內建錄影 recording → rec_grade（0ej；dev/adr/0109）。
//   數值鍵  好了而且沒有 off 的義體，成品 stats 與 affinity 裡核心那張表認得的鍵（check_body、skill_*、tolerance、load_max……）照核心的 partStatEffects
//           換成被動效果（0em；dev/adr/0114）；橋那一件的親和是容量（bridge.ts），不換成檢定。檢定與先攻帶 best：好幾件只算最高的一件（核心夾）。
// 掛點 scene.body（features/scene 宣告）：只在現實（meat）回答，內海用的是化身。回答每一件生效的義體的 scene_parts。

import type { ActorId, GameState, Kernel, PassiveEffect, ProductInfo } from '../../core'
import { BASE_SCENE_PARTS, isRecord, partOf, partStatEffects, productOf } from '../../core'
import type { CyberPiece } from './model'
import { deckContentOf, pieceBlueprint } from './deck'
import { recallPassives } from './recall'
import { cyberLive, cyberRules, isActive, isBridge, nowOf } from './model'

const effectsOf = (raw: unknown, label: string): PassiveEffect[] =>
  Array.isArray(raw) ? raw.filter((e): e is PassiveEffect => isRecord(e)).map((e) => ({ label, ...e }) as PassiveEffect) : []

/** 內建錄影的特性（ITEMS 2.13 節「內建錄影」→ traits 的 recording；零件或設計圖上的都算）。 */
export const RECORDING_TRAIT = 'recording'

/**
 * 成品的特性 → 衍生數值（0ej；dev/adr/0109）：身上一件好了、沒有 off 的義體，成品的特性有這個字，這個人的那個衍生數值就是**這件義體的等級**
 * （productOf().grade＝設計圖的等級）；好幾件都有時取最高的一件，不相加。衍生數值是別的功能定義的，這裡只寫名字（和內容的 effects 寫 { stat } 一樣）；
 * 沒有人定義（例：沒裝 media）時照給，沒有人讀。
 *   recording（內建錄影）→ rec_grade（錄影等級，features/media 定義；MEDIA 2.2 節：錄影義體的品質上限看義體的等級）
 */
export const TRAIT_STATS: Readonly<Record<string, string>> = { [RECORDING_TRAIT]: 'rec_grade' }

/** 一件成品的特性給的衍生數值：TRAIT_STATS 對得上的每個字一筆 { stat, amount: 成品的等級 }（畫面列這一件的效果、被動效果取最高都用它）。 */
export function traitEffects(info: Pick<ProductInfo, 'traits' | 'grade'>, label?: string): Array<{ stat: string; amount: number; label?: string }> {
  const out: Array<{ stat: string; amount: number; label?: string }> = []
  const grade = Math.max(0, Math.floor(info.grade))
  if (grade <= 0) return out
  for (const [trait, stat] of Object.entries(TRAIT_STATS)) {
    if (info.traits.includes(trait) && !out.some((e) => e.stat === stat)) out.push({ stat, amount: grade, ...(label !== undefined ? { label } : {}) })
  }
  return out
}

/** 身上這個人現在給的（來源 cyber）：沉溺的下限與生效的義體的效果。 */
export function cyberPassives(k: Pick<Kernel, 'content'>, state: GameState, actor: ActorId): PassiveEffect[] {
  const pieces = cyberLive(state, actor)
  if (pieces.length === 0) return []
  const now = nowOf(state)
  const setBonus = cyberRules(k).set_bonus
  // 橋沒有按時回去重刻（設計圖 bridge.recall）：那一類容量往下扣（M4-followups-2 第 3 項）
  const out: PassiveEffect[] = [...recallPassives(k, state, actor)]
  // 特性給的衍生數值：每個數值只留等級最高的那一件（迴圈完才放進 out）
  const best = new Map<string, { stat: string; amount: number; label?: string }>()
  for (const piece of pieces) {
    const bp = pieceBlueprint(k, piece)
    const name = bp?.name ?? (piece.kind_of === 'deck' ? deckContentOf(k, piece.bp)?.name : undefined) ?? piece.bp
    if (piece.sink > 0) out.push({ stat: 'sink_floor', amount: piece.sink, label: name })
    if (!isActive(piece, now) || !bp) continue
    out.push(...effectsOf(bp.effects, name))
    const info = productOf(k.content, piece.bp, piece)
    if (!info) continue
    for (const { part } of info.parts) out.push(...effectsOf(part.effects, part.name))
    const armor = info.stats.armor
    if (typeof armor === 'number' && Number.isFinite(armor) && armor !== 0) out.push({ stat: 'armor', amount: armor, label: name })
    // 零件的數值鍵（0em）：核心的對照表；橋的親和是容量，不換
    out.push(...partStatEffects(info, { label: name, affinity: !isBridge(piece) }))
    for (const e of traitEffects(info, name)) {
      const had = best.get(e.stat)
      if (!had || e.amount > had.amount) best.set(e.stat, e)
    }
    // 原廠全套（設計圖與所有零件同一個牌子，而且真的裝著零件）的套裝加成（CRAFTING 第 6 節）：混搭沒有
    if (info.brands.length === 1 && info.parts.length > 0) out.push(...effectsOf(setBonus[info.brands[0]!], `${name}（全套）`))
  }
  out.push(...best.values())
  return out
}

/** 身上這些義體帶著的怪癖的 effects（來源 quirk）：好了、沒有 off 的那幾件。 */
export function quirkPassives(k: Pick<Kernel, 'content'>, state: GameState, actor: ActorId): PassiveEffect[] {
  const pieces = cyberLive(state, actor)
  if (pieces.length === 0) return []
  const now = nowOf(state)
  const out: PassiveEffect[] = []
  for (const piece of pieces) {
    if (!isActive(piece, now)) continue
    const info = productOf(k.content, piece.bp, piece)
    if (!info) continue
    for (const q of info.quirks) out.push(...effectsOf(q.effects, q.name))
  }
  return out
}

/** 這個人好了的義體（生效的）。 */
export const activePieces = (state: GameState, actor: ActorId): CyberPiece[] => {
  const now = nowOf(state)
  return cyberLive(state, actor).filter((p) => isActive(p, now))
}

/** 場景問身體的回答：每一件生效的義體的 scene_parts。沒有就是 undefined。 */
export interface SceneBodyAnswer {
  parts?: string[]
  sensitivity?: Record<string, number>
  /** 部位的標籤（NS-FOLLOW-1、GNS-4）：義體加的部位、碰到的部位都帶 cyber（被動「開震動」的「義體部位」看它） */
  tags?: Record<string, string[]>
}

export function sceneBody(k: Pick<Kernel, 'content'>, state: GameState, actor: ActorId, layer: string): SceneBodyAnswer | undefined {
  if (layer !== 'meat') return undefined
  const found: Array<{ adds: string[]; sensitivity: Record<string, number> }> = []
  const cyber = new Set<string>()
  for (const piece of activePieces(state, actor)) {
    const sp = pieceBlueprint(k, piece)?.scene_parts
    if (!isRecord(sp)) continue
    const adds = Array.isArray(sp.adds) ? sp.adds.filter((x): x is string => typeof x === 'string' && x.length > 0) : []
    const sens: Record<string, number> = {}
    if (isRecord(sp.sensitivity)) for (const [part, n] of Object.entries(sp.sensitivity)) if (typeof n === 'number' && Number.isFinite(n) && n !== 0) sens[part] = n
    if (adds.length > 0 || Object.keys(sens).length > 0) found.push({ adds, sensitivity: sens })
    // 義體部位：加的部位、敏感度寫了的那個部位（換掉的部位）；'all' 是全身的修正，不指哪一個部位
    for (const part of [...adds, ...Object.keys(sens)]) if (part !== 'all') cyber.add(part)
  }
  if (found.length === 0) return undefined
  const parts = [...new Set(found.flatMap((f) => f.adds))]
  const everyPart = [...new Set<string>([...BASE_SCENE_PARTS, ...parts])]
  const sensitivity: Record<string, number> = {}
  for (const f of found) {
    for (const [part, n] of Object.entries(f.sensitivity)) {
      for (const target of part === 'all' ? everyPart : [part]) sensitivity[target] = (sensitivity[target] ?? 0) + n
    }
  }
  const out: SceneBodyAnswer = {}
  if (parts.length > 0) out.parts = parts
  const nonZero = Object.fromEntries(Object.entries(sensitivity).filter(([, n]) => n !== 0))
  if (Object.keys(nonZero).length > 0) out.sensitivity = nonZero
  if (cyber.size > 0) out.tags = Object.fromEntries([...cyber].map((part) => [part, ['cyber']]))
  return out.parts || out.sensitivity || out.tags ? out : undefined
}

/** 這個人身上義體的怪癖（含設計圖上寫死的以外，成品與內嵌零件帶的）：用在畫面。partOf 先查過，零件查不到的略過。 */
export const quirkIdsOf = (k: Pick<Kernel, 'content'>, piece: CyberPiece): string[] => {
  const ids = new Set<string>(piece.quirks ?? [])
  for (const refs of Object.values(piece.parts)) {
    for (const ref of Array.isArray(refs) ? refs : [refs]) {
      const q = partOf(k.content, ref)?.quirk
      if (typeof q === 'string') ids.add(q)
    }
  }
  return [...ids]
}
