// L6 功能 scene：「有沒有人在看」（M5-live 第 9 項；dev/adr/0020 M4 對帳 D2、V58）。
// 單人場景開場時由發起的人給 audience（開場存進狀態的值不改）；開場之後才開播，場景不知道。所以讀的時候問：開場給的是 true，
// 或條件 live_on 有人註冊而且現在成立（直播進行中）。scene 不 import live，只問條件；沒裝直播的局條件不存在，就只看開場給的。
// 0kn-S5（N）：座位上有「鏡頭開著」的狀態（SceneState.camera）也算有人在看，同時算錄影開著（recordingNow）。
// 說話（「沒有人在聽。」）、要有人在看的技能、共鳴的 watched、場景結束結果的 audience、畫面的 audience 都問這一個。

import type { GameState, Kernel } from '../../core'

/** 場景裡讀得到座位與狀態的那一部分（SceneRaw 的子集；唯讀） */
export interface WatchScene { audience?: boolean; seats?: ReadonlyArray<{ out?: boolean; states?: ReadonlyArray<{ camera?: true }> }> }

/** 有沒有鏡頭開著：還在場（沒有失神退出）的座位上有帶 camera 的狀態。 */
export function cameraOn(s: WatchScene): boolean {
  return (s.seats ?? []).some((x) => x.out !== true && (x.states ?? []).some((st) => st.camera === true))
}

/** 錄影開著嗎（鏡頭開著的狀態算；直播不算錄影，另外有直播的紀錄）。 */
export const recordingNow = (s: WatchScene): boolean => cameraOn(s)

/** 這一場現在有沒有人在看。s 是場景的狀態（唯讀）。 */
export function watchedNow(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, s: WatchScene): boolean {
  if (s.audience === true || cameraOn(s)) return true
  return k.conditions.kinds().includes('live_on') && k.conditions.test({ kind: 'live_on' }, { state, stats: k.stats, timeRules: k.timeRules })
}
