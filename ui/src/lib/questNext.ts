import type { QuestLogEntry, QuestLogGroup, QuestMarker } from '@engine/src/features/quest'

/**
 * 任務的「下一步」（0h9；使用者 2026-12-11）。純函式，不問引擎：資料由呼叫的畫面交進來，位置與路是引擎的（whereNowView）。
 *
 * 1. nextStepMarkers：這塊街區沒有任務標記時，右欄「任務」整個隱藏、玩家回到街上就看不到下一步。把日誌裡進行中的任務、開著的任務點
 *    （沒寫在哪的也列，點了說還沒有固定的地方；v0.1.6 S4）轉成和地圖標記同一個形狀（QuestMarker，回報點），讓右欄用同一份清單元件列出來；位置、名字、提示都是引擎給的。
 */

/** 沒有街區標記時列「下一步」最多幾列。 */
export const NEXT_STEPS_MAX = 4

const NOWHERE: QuestMarker['where'] = { kind: 'area', id: '', name: '' }

/** 日誌裡一個開著的任務點，轉成和地圖標記同一個形狀（回報點）；沒寫在哪的 where 是空的（名字空字串，點了說「還沒有固定的地方」）。 */
export function markerOfOpen(q: Pick<QuestLogEntry, 'id' | 'title'>, n: Pick<QuestLogEntry['open'][number], 'node' | 'title'> & { where?: QuestMarker['where'] | null | undefined;  waiting?: string | undefined; deadline?: QuestLogEntry['open'][number]['deadline'] }): QuestMarker {
  return {
    quest: q.id, node: n.node, role: 'report', where: n.where ?? NOWHERE, status: n.deadline?.urgent ? 'urgent' : 'active', priority: 'quest',
    title: `${q.title}：${n.title}${n.waiting ? `（還缺：${n.waiting}）` : ''}`,
  }
}

/**
 * 進行中的任務的下一步（開著的任務點），最多 max 列；shown 是這一塊街區標記已經列了的「任務/點」，不再重複列。
 * 先每條線各一步（照日誌的順序），還有位子才補各線的第二步、第三步（v0.1.7 C8c：以前照順序填滿，第一條線就佔掉四列）。
 */
export function nextStepMarkers(groups: readonly QuestLogGroup[], max: number = NEXT_STEPS_MAX, shown: ReadonlySet<string> = new Set()): QuestMarker[] {
  const lines = groups.flatMap((g) => g.quests).filter((q) => q.status === 'active').map((q) => {
    // 還沒開、還缺條件的下一步（引擎的 next；沒寫在哪的也列，例：「骨架」只差信譽；0ih：「隔間」要在自己的住處，右欄要有「回家」可以點）
    const steps = q.open.length > 0 ? q.open : (q.next ?? []).map((n) => ({ node: n.node, title: n.title, where: n.where, waiting: n.why }))
    // 這一塊街區的標記已經列了同一個任務點（0hi）：不重複；其餘的還是列，走到有標記的街區「下一步」不會消失
    return steps.filter((n) => !shown.has(`${q.id}/${n.node}`)).map((n) => markerOfOpen(q, n))
  })
  const out: QuestMarker[] = []
  for (let i = 0; out.length < max && lines.some((l) => l.length > i); i++) {
    for (const l of lines) if (l[i] && out.length < max) out.push(l[i]!)
  }
  return out
}
