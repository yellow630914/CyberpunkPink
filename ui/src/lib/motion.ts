/** 「減少動態」的 JS 判斷：遊戲設定（:root[data-reduce-motion="true"]）或系統 prefers-reduced-motion 任一為真。 */
export function reducedMotion(): boolean {
  if (typeof document !== 'undefined' && document.documentElement?.dataset?.reduceMotion === 'true') return true
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
}
