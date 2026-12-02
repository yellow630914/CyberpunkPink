// L6 功能 media 的視角（MEDIA 2.2 節；dev/work/M5-media-cam.md，取代 M5-media-pov 的六種）：每一則紀錄與每一段素材都帶一個視角——這一段是從哪個鏡頭看出去的。
//   self_pov  主角的 POV（主角的錄影義體；帶 who）。拍的人自己不在畫面裡
//   follow    跟拍（隊友的錄影義體拍著主角）
//   worn      隨身鏡頭（戴在身上的攝影臂，拍佩戴者；帶 who＝佩戴者）
//   fixed     固定機位（拆下來夾在定點的攝影臂）
//   drone     空拍（無人機，感測器帶內建錄影）
//   cctv      監視器（既有的監控畫面，或自己藏的針孔；取得既有畫面的入口由事件給）
//   other_pov 別人的 POV（駭進別人的義眼拿到的；帶 who；取得它的入口由事件給）
// 舊存檔與舊資料的 `camera`（六種時代的攝影機）讀成 `fixed`（readPov）。
// 這個檔只有格式與純函式（顯示的文字、畫面裡有沒有你、看點與可信的視角修正、多機位）；不碰登錄表與狀態。

import type { GameState } from '../../core'
import { isRecord } from '../../core'
import type { MediaRules, MediaType } from './model'

export const POV_KINDS = ['self_pov', 'follow', 'worn', 'fixed', 'drone', 'cctv', 'other_pov'] as const
export type PovKind = (typeof POV_KINDS)[number]

export interface Pov {
  kind: PovKind
  /** self_pov、other_pov：那一個人（角色 id 或名字）；worn：戴著的人 */
  who?: string
}

export const isPovKind = (v: unknown): v is PovKind => (POV_KINDS as readonly unknown[]).includes(v)

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

const WHO_KINDS: readonly PovKind[] = ['self_pov', 'other_pov', 'worn']

/** 把不知道形狀的東西讀成視角（不是視角回 null）。舊的 camera 讀成 fixed。 */
export function readPov(v: unknown): Pov | null {
  if (!isRecord(v)) return null
  const kind = v.kind === 'camera' ? 'fixed' : v.kind
  if (!isPovKind(kind)) return null
  return { kind, ...(isText(v.who) && WHO_KINDS.includes(kind) ? { who: v.who } : {}) }
}

/**
 * 舊存檔沒有視角的紀錄與素材（和不指定視角的入口：事件給的素材、偽造的）：當成「主角的 POV」，不帶那個人（不知道是誰）。
 * 視角的看點加成只給帶著 who 的 POV（povParts），所以舊資料的數字不變。
 */
export const legacyPov = (): Pov => ({ kind: 'self_pov' })

/** 兩個視角是不是同一種視角（多機位用：種類與那個人都一樣才算同一個）。 */
export const povKey = (p: Pov): string => `${p.kind}:${p.who ?? ''}`

/** 給玩家看的一句話（「主角的 POV」「跟拍」「空拍」……）；也進 AI 的素材描述。 */
export function povText(state: Pick<GameState, 'actors'>, p: Pov): string {
  const name = isText(p.who) ? state.actors[p.who]?.name ?? p.who : null
  switch (p.kind) {
    case 'self_pov': return '主角的 POV'
    case 'follow': return '跟拍'
    case 'worn': return name ? `${name}的隨身鏡頭` : '隨身鏡頭'
    case 'fixed': return '固定機位'
    case 'drone': return '空拍'
    case 'cctv': return '監視器'
    case 'other_pov': return `${name ?? '別人'}的 POV（駭來的）`
  }
}

/**
 * 畫面裡有沒有你（MEDIA 2.2 節的「主角入鏡」欄）：主角的 POV 否；跟拍、空拍是；
 * 隨身鏡頭只有戴的是主角（pc）時才算，戴在隊友身上拍那位隊友，主角就算也在畫面裡也不算；
 * 固定機位（錄得到就表示主角在那個地點）是；監視器與別人的 POV 看那一件事的資料（hint.self），沒寫就是沒有。
 */
export function povSelf(p: Pov, hintSelf?: boolean, pc?: string): boolean {
  if (p.kind === 'self_pov') return false
  if (p.kind === 'worn') return isText(pc) && p.who === pc
  if (p.kind === 'cctv' || p.kind === 'other_pov') return hintSelf === true
  return hintSelf !== false
}

export interface PovSource { type: MediaType; pov: Pov; event?: string }
export interface PovPart { label: string; value: number }

/**
 * 視角給看點與可信的修正（MEDIA 2.2、第 3 節）：一支片（或一段素材）只要有一段來源符合就加，不重複加；
 *   看點：主角的 POV 且親密或戰鬥類 +pov_draw、空拍且戰鬥類 +drone_draw、監視器 cctv_draw（負的）、多機位（兩段以上同一件事、視角不同）+multi_draw
 *   可信：監視器 +cctv_trust、別人的 POV 的罪證類 +other_trust
 * 數字在規則表 media_rule.pov。
 */
export function povParts(rules: MediaRules, sources: PovSource[]): { draw: PovPart[]; trust: PovPart[] } {
  const r = rules.pov
  const draw: PovPart[] = []
  const trust: PovPart[] = []
  if (sources.some((s) => s.pov.kind === 'self_pov' && isText(s.pov.who) && (s.type === 'intimate' || s.type === 'battle')) && r.pov_draw !== 0) draw.push({ label: '主角的 POV', value: r.pov_draw })
  if (sources.some((s) => s.pov.kind === 'drone' && s.type === 'battle') && r.drone_draw !== 0) draw.push({ label: '空拍', value: r.drone_draw })
  if (sources.some((s) => s.pov.kind === 'cctv') && r.cctv_draw !== 0) draw.push({ label: '監視器', value: r.cctv_draw })
  if (multiAngle(sources) && r.multi_draw !== 0) draw.push({ label: '多機位', value: r.multi_draw })
  if (sources.some((s) => s.pov.kind === 'cctv') && r.cctv_trust !== 0) trust.push({ label: '監視器', value: r.cctv_trust })
  if (sources.some((s) => s.pov.kind === 'other_pov' && s.type === 'crime') && r.other_trust !== 0) trust.push({ label: '別人的 POV', value: r.other_trust })
  return { draw, trust }
}

/** 多機位：兩段以上來自同一件事（event 相同）、視角不同。不同的事拼在一起不算，同一件事只有一個視角也不算。 */
export function multiAngle(sources: PovSource[]): boolean {
  const byEvent = new Map<string, Set<string>>()
  for (const s of sources) {
    if (!isText(s.event)) continue
    const set = byEvent.get(s.event) ?? new Set<string>()
    set.add(povKey(s.pov))
    byEvent.set(s.event, set)
  }
  for (const set of byEvent.values()) if (set.size >= 2) return true
  return false
}
