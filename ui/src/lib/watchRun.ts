import { watch } from 'vue'

/** 現在的副本（引擎的 commissionView 的 id）、讀過幾次檔（store 的 loadSeq）、日誌裡最新一份做完或失敗的報告（latestSettle 的 id） */
export interface RunNow { id: string | null; load: number; settle: string | null }

/**
 * 副本開始與「真的結算了」（App.vue 與委託頁共用）。
 * 副本從有變成沒有，不一定是做完：撤退、回退「出發」、讀進另一份存檔都會。日誌最新的那份結算報告這時是更早的一件，照它換頁就會停在舊的結算上。
 * 所以記著這一趟開始時的那一份：結束時多了一份新的才算結算；讀檔換了一局，永遠不算。
 */
export function watchRun(now: () => RunNow, on: { start?: (id: string) => void; settled: (was: string) => void }) {
  let before = now().settle
  return watch(() => { const n = now(); return [n.id, n.load] as const }, ([id, load], [was, wasLoad]) => {
    const settle = now().settle
    const fresh = load === wasLoad && settle !== null && settle !== before
    if (id !== null || load !== wasLoad) before = settle
    if (id !== null && was === null) on.start?.(id)
    else if (id === null && was !== null && fresh) on.settled(was)
  })
}
