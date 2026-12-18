import { textHas } from '../i18n/script'
import type { AudioChannel, AudioSlotView } from '@engine/src'
import type { StoredSound } from './overrides'
import { isUrlRow } from './overrides'

/**
 * 聲音素材頁的整理（M7-audio-ui）：只排版與篩選，沒有規則。
 * 合計上限夠不夠是 overrides.overrideFits、哪一槽放什麼是引擎的清單。
 */

export const CHANNEL_NAME: Record<AudioChannel, string> = { ui: '介面', sfx: '音效', bgm: '音樂', amb: '環境音' }
export const CHANNELS: readonly AudioChannel[] = ['ui', 'sfx', 'bgm', 'amb']

/** 位元組的字樣：小於 1 MB 用 KB */
export function sizeText(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(0, Math.ceil(bytes / 1024))} KB`
}

export type SourceKind = 'file' | 'url' | 'pack' | 'synth' | 'empty'
export interface SourceView { kind: SourceKind; text: string }

/** 這一槽目前用什麼：換過的（檔或網址）> 素材的 src（合成音、世界包）> 空 */
export function sourceOf(slot: AudioSlotView, own: StoredSound | undefined): SourceView {
  if (own) return isUrlRow(own) ? { kind: 'url', text: own.name } : { kind: 'file', text: `${own.name}（${sizeText(own.bytes)}）` }
  const src = slot.asset?.src ?? []
  if (src.length === 0) return { kind: 'empty', text: '沒有聲音' }
  if (src.every((x) => x.startsWith('synth:'))) return { kind: 'synth', text: '內建的合成音' }
  return { kind: 'pack', text: src.join('、') }
}

export interface SlotFilter { channel: AudioChannel | 'all'; query: string; changedOnly: boolean }

/** 篩選：頻道、搜尋（槽的 id、說明、素材的名字）、只看換過的 */
export function filterSlots(slots: readonly AudioSlotView[], f: SlotFilter, own: ReadonlyMap<string, StoredSound>): AudioSlotView[] {
  const q = f.query.trim().toLowerCase()
  return slots.filter((s) => {
    if (f.channel !== 'all' && s.channel !== f.channel) return false
    if (f.changedOnly && !own.has(s.id)) return false
    if (q === '') return true
    return [s.id, s.label, s.asset?.name ?? ''].some((t) => textHas(t.toLowerCase(), q))
  })
}

/** 每一槽最近一則警告（找不到的檔） */
export function latestWarnings(list: ReadonlyArray<{ slot: string; msg: string; at: number }>): Array<{ slot: string; msg: string; at: number }> {
  const m = new Map<string, { slot: string; msg: string; at: number }>()
  for (const w of list) m.set(w.slot, w)
  return [...m.values()].sort((x, y) => x.at - y.at)
}

/** 紀錄的時間（時:分:秒） */
export function clockText(ms: number): string {
  const d = new Date(ms)
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** 只有 http(s) 的才做成可點的連結 */
export const isWebUrl = (u: string): boolean => /^https?:\/\//i.test(u)
