/**
 * 難度（BALANCE 7.2、7.3 節）的畫面：只留名字與編輯用的形狀，數字一律是引擎的常數（DIFFICULTY_ENEMY_COEF、DIFFICULTY_DC_OFFSET、
 * DIFFICULTY_PR_OFFSET 與三個自訂的範圍）。難度怎麼乘進敵人、DC、公關點是引擎的規則，介面不留規則函式也不留第二份數字。
 * 自訂：先從一個預設的難度複製全部的數字，再逐格改；改完存進引擎的存檔規則（enemyCoef、dcOffset、prOffset；rulesFromUi）。
 * 設定裡的難度名稱照 BALANCE 第 7 節：故事、簡單、普通、困難、傳奇，另加自訂（第四版起；原本第二版叫「輕鬆」「殘酷」）。
 */
import { CUSTOM_COEF_RANGE, CUSTOM_DC_OFFSET_RANGE, CUSTOM_PR_OFFSET_RANGE, DIFFICULTY_DC_OFFSET, DIFFICULTY_ENEMY_COEF, DIFFICULTY_PR_OFFSET } from '@engine/src'
import type { SaveRules } from '@engine/src'

export interface Coef { hp: number; dmg: number; load: number }
/** 編輯用的表：首領一組、雜兵與精英三段（I～II、III、IV～V）、公關點偏移、DC 偏移（引擎的 enemyCoef 是 { boss, minions: [低, 中, 高] }） */
export interface DiffTable { boss: Coef; low12: Coef; low3: Coef; low45: Coef; pr: number; dc: number }
export type PresetName = '故事' | '簡單' | '普通' | '困難' | '傳奇'
const ENGINE_ID: Record<PresetName, keyof typeof DIFFICULTY_ENEMY_COEF> = { 故事: 'story', 簡單: 'easy', 普通: 'normal', 困難: 'hard', 傳奇: 'legend' }
const tableOf = (name: PresetName): DiffTable => {
  const id = ENGINE_ID[name]
  const t = DIFFICULTY_ENEMY_COEF[id]
  return { boss: { ...t.boss }, low12: { ...t.minions[0] }, low3: { ...t.minions[1] }, low45: { ...t.minions[2] }, pr: DIFFICULTY_PR_OFFSET[id], dc: DIFFICULTY_DC_OFFSET[id] }
}
/** 預設表：從引擎的常數讀出來（不是第二份數字） */
export const DIFF_PRESETS: Record<PresetName, DiffTable> = { 故事: tableOf('故事'), 簡單: tableOf('簡單'), 普通: tableOf('普通'), 困難: tableOf('困難'), 傳奇: tableOf('傳奇') }
export const DIFF_GROUPS: Array<{ k: 'boss' | 'low12' | 'low3' | 'low45'; name: string }> = [
  { k: 'boss', name: '首領' },
  { k: 'low12', name: '雜兵與精英・I～II 級' },
  { k: 'low3', name: '雜兵與精英・III 級' },
  { k: 'low45', name: '雜兵與精英・IV～V 級' },
]
export const COEF_RANGE = { lo: CUSTOM_COEF_RANGE[0], hi: CUSTOM_COEF_RANGE[1], step: 0.01 }
export const PR_RANGE = { lo: CUSTOM_PR_OFFSET_RANGE[0], hi: CUSTOM_PR_OFFSET_RANGE[1] }
export const DC_RANGE = { lo: CUSTOM_DC_OFFSET_RANGE[0], hi: CUSTOM_DC_OFFSET_RANGE[1] }
export const copyPreset = (p: PresetName): DiffTable => structuredClone(DIFF_PRESETS[p])
export function clampCoef(v: number) { return Math.round(Math.max(COEF_RANGE.lo, Math.min(COEF_RANGE.hi, v)) * 100) / 100 }
export function clampInt(v: number, r: { lo: number; hi: number }) { return Math.max(r.lo, Math.min(r.hi, Math.round(v))) }
/** 引擎的存檔規則 → 編輯用的表（這一局現在用的係數） */
export const diffTableOf = (r: Pick<SaveRules, 'enemyCoef' | 'prOffset' | 'dcOffset'>): DiffTable => ({
  boss: { ...r.enemyCoef.boss }, low12: { ...r.enemyCoef.minions[0] }, low3: { ...r.enemyCoef.minions[1] }, low45: { ...r.enemyCoef.minions[2] }, pr: r.prOffset, dc: r.dcOffset,
})
/** 編輯用的表 → 引擎存檔規則的 enemyCoef 形狀（只換形狀；夾值是引擎的 sanitizeRules） */
export const enemyCoefOf = (t: DiffTable) => ({ boss: { ...t.boss }, minions: [{ ...t.low12 }, { ...t.low3 }, { ...t.low45 }] })
