import type { Report } from '@engine/src'

/**
 * 成人場景裡夜課技能的拍子（M7-night-skills、NS-FOLLOW-1）：只把引擎寫在報告 timeline 裡的幾種拍子挑出來、分類給畫面用。
 * 字是引擎寫好的（beat.text），這裡沒有規則、不看 data 裡的數字；分類只決定標籤與篩選。
 */
export type NightKind = 'passive' | 'reaction' | 'active' | 'item' | 'stance' | 'switch' | 'position'

/** 拍子的 tag → 哪一類 */
export const NIGHT_TAG_KIND: Readonly<Record<string, NightKind>> = {
  'night.passive': 'passive',
  'night.reaction': 'reaction',
  'night.take_switch': 'reaction',
  'night.active': 'active',
  'night.item': 'item',
  'night.stance': 'stance',
  'night.react_switch': 'switch',
  'position.per_round': 'position',
}

export const NIGHT_KIND_NAME: Readonly<Record<NightKind, string>> = {
  passive: '被動', reaction: '反應', active: '主動', item: '道具', stance: '姿態', switch: '開關', position: '體位',
}

export interface NightBeat { id: string; kind: NightKind; text: string }

/**
 * 這一場（最近一份 scene.start 之後）的夜課拍子，舊的在前；最多留 max 筆（預設 24）。
 * reports 是 state.reports（照時間順序）。
 */
export function nightBeatsOf(reports: readonly Report[], max = 24): NightBeat[] {
  let from = 0
  for (let i = reports.length - 1; i >= 0; i--) {
    if (reports[i]!.action === 'scene.start') { from = i; break }
  }
  const out: NightBeat[] = []
  for (const r of reports.slice(from)) {
    r.timeline.forEach((b, i) => {
      const kind = b.tag ? NIGHT_TAG_KIND[b.tag] : undefined
      if (kind && b.text) out.push({ id: `${r.id}.${i}`, kind, text: b.text })
    })
  }
  return out.slice(-max)
}
