// L6 功能 deep：報告的地名（掛點 report.where；0im ②；dev/adr/0116）。純函式，不改狀態。
//
// 一趟潛水進行中時，state.location 還是走進網內之前的接入點（內海・鯨落・蚌殼市的老攤），日誌每一則照它寫就說成人還在老攤。
// 這裡回答深海的地名，寫法和畫面的狀態列一樣（ui/src/lib/netPlace.ts）：
//   在海域裡（網內的一趟）  ['深海', '海域名・這一層']（例 ['深海', '鏡潮・海域的中心']）
//   海域走完、等著三選一    ['深海', '海域名']
// 海域名是內容的 deep_sea.name（查不到用 id），原樣照抄。人走進群落時群落另外回答（rank 40，蓋過這裡）。
// 開一趟的那一份（deep.sea：從渡口或牆進來）開始時還沒有 run，出發的渡口或牆在上一份已經收掉了：照這一份草稿寫進的那一趟回答（第一個海域的外圍），
// 不然日誌在「渡口」與「深海」中間會冒出一則走進網內之前的接入點。

import type { GameState, Kernel, ReportDraft, ReportWhereAnswer } from '../../core'
import type { DeepRun } from './model'
import { ACTIONS, EXT, LAYER_NAMES, readDeep, seaById } from './model'
import { layerOf } from './trip'

/** 掛點 report.where 的順序：深海（暗礁 20、沉船帶 25 之內，群落 40 之外）。 */
export const WHERE_RANK = 30
/** 地名的第一格 */
export const WHERE_AREA = '深海'

/** 開一趟的報告（deep.sea）寫進的那一趟：草稿最後一筆 deep 的 ext 變更；不是這種報告、沒有那筆變更是 undefined。只讀自己的草稿格式。 */
function openingRun(draft: ReportDraft | undefined): DeepRun | undefined {
  if (draft?.action !== ACTIONS.sea || !Array.isArray(draft.changes)) return undefined
  const c = [...draft.changes].reverse().find((x) => x?.op === 'ext' && (x as { key?: unknown }).key === EXT) as { value?: unknown } | undefined
  return c ? readDeep({ ext: { [EXT]: c.value } } as Pick<GameState, 'ext'>).run : undefined
}

export function reportWhere(k: Kernel, state: GameState, draft?: ReportDraft): ReportWhereAnswer | undefined {
  const run = readDeep(state).run ?? openingRun(draft)
  if (!run) return undefined
  const sea = seaById(k, run.sea)?.name ?? run.sea
  if (run.pending) return { rank: WHERE_RANK, label: [WHERE_AREA, sea] }
  const layer = LAYER_NAMES[layerOf(state, run) - 1]
  return { rank: WHERE_RANK, label: [WHERE_AREA, layer ? `${sea}・${layer}` : sea] }
}
