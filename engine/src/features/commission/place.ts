// L6 委託：副本裡主角實際在哪裡（待修 0hm；給 AI 的請求用）。
// 現實面的副本在一張地圖上走（二樓的辦公室、倉庫……），主角的位置（state.location）卻還停在進副本前的街區與店（例：蜂巢・天井市場・阿蓮雜貨）：
// 請求只有街區與店的那一行，正文就把辦公室寫成天井市場、把月台市的事寫在阿蓮雜貨門口（0hf、0gc、batch2-commission 問題 10）。
// 這裡回答「副本現在在哪一張圖的哪一張」，外殼把它放進注入資料的 here。純讀。

import type { GameState, Kernel } from '../../core'
import { isRecord, mapDef } from '../../core'
import { faceOf, readRun, stageName } from './model'

export interface RunPlace {
  /** 委託的名字 */
  commission: string
  /** 第幾階段與階段名 */
  stage: number
  stageName: string
  /** 現在的圖的名字（地圖的 sheet 名；沒有就用地圖的名字） */
  place: string
}

/**
 * 主角正在一件委託的現實面副本裡（選好面、進了這一段的地圖之前與之後都算）：回答那張圖的名字；不在副本裡、這一段選的不是現實面、這一段沒有地圖、查不到地圖是 undefined。
 * 內海面與輿論面沒有「在哪一張圖」，不回答。
 */
export function runPlaceOf(k: Kernel, state: GameState): RunPlace | undefined {
  const run = readRun(state)
  if (!run || (run.step !== 'branch' && run.step !== 'play') || run.face !== 'meat') return undefined
  const face = faceOf(run)
  if (!face || typeof face.map !== 'string') return undefined
  try {
    const map = mapDef(k, face.map)
    const sheet = map.sheets.find((s) => s.id === (face.sheet ?? map.sheets[0]?.id)) ?? map.sheets[0]
    const sheetName = isRecord(sheet) && typeof sheet.name === 'string' ? sheet.name.trim() : ''
    const place = sheetName !== '' ? sheetName : typeof map.name === 'string' ? map.name.trim() : ''
    if (place === '') return undefined
    return { commission: run.def.name ?? run.def.id, stage: run.stage, stageName: stageName(run.def, run.stage), place }
  } catch {
    return undefined
  }
}
