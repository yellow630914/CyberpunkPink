import type { ContentEntry } from '@engine/src'

/**
 * 示意世界包的直播部分（M5-ui-live；dev/work/M5-ui-live.md 第 9 項）：五條直播目標（引擎的 stream_goal 格式；原本在假資料裡的那五條的意思）。
 * 三個模板（戰鬥、副本、成人）用引擎的預設（DEFAULT_TEMPLATES），這裡不寫；熱度、換算、打賞都是引擎的規則表預設。數字是示意的，不放進 engine/data。
 * 副本直播的目標寫在副本自己的資料裡（進場那一拍的 stream_goals）；成人場景沒有示意目標：模板抽不到就是沒有目標。
 */
type Rec = Record<string, unknown>

export const DEMO_STREAM_GOALS = ['sg_crit2', 'sg_over2', 'sg_nodown', 'sg_down3', 'sg_first_blood'] as const

const stream_goal: Rec[] = [
  { id: 'sg_crit2', text: '打出兩次要害。', scope: ['combat'], check: { event: 'crit', count_min: 2 }, heat: 3, tip_per_grade: 100 },
  { id: 'sg_over2', text: '讓敵人過載兩次。', scope: ['combat'], check: { event: 'overload_foe', count_min: 2 }, heat: 3, tip_per_grade: 100 },
  { id: 'sg_nodown', text: '不讓任何一個隊友倒下（打完才算）。', scope: ['combat', 'commission'], check: { event: 'ally_down', count_max: 0 }, heat: 3, tip_per_grade: 150 },
  { id: 'sg_down3', text: '打倒或制伏三個敵人。', scope: ['combat'], check: { event: 'foe_down', count_min: 3 }, heat: 3, tip_per_grade: 120 },
  { id: 'sg_first_blood', text: '打倒或制伏至少一個敵人。', scope: ['combat'], check: { event: 'foe_down', count_min: 1 }, heat: 3, tip_per_grade: 80 },
]

export function liveContent(): Record<string, ContentEntry[]> {
  return { stream_goal } as unknown as Record<string, ContentEntry[]>
}
