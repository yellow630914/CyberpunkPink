/**
 * 清單裡選的那一樣（v0.1.4 P3）：第一次有東西時帶第一樣，之後只認那一樣。
 * 它不在清單上了（用完、拆掉、派走、解約）就是沒選，不自動換成別樣：接著按同一顆鈕會用到、拆到、派到別的。
 * 換篩選這種「重新看一份清單」由畫面呼叫 reset() 再帶第一樣。只管選到哪一樣，能不能做都問引擎。
 */
import { computed, ref, watch } from 'vue'
import type { ComputedRef, Ref } from 'vue'

export interface Picked<T> {
  /** 選的那一樣的鍵；空字串是還沒選過（清單一直是空的） */
  id: Ref<string>
  /** 選的那一樣；不在清單上了是 null */
  item: ComputedRef<T | null>
  /** 重新帶第一樣 */
  reset: () => void
}

/** find：鍵對不到時另有對法的（背包同一疊分成自己的與夥伴身上的兩格）；initial 不在清單上就帶第一樣 */
export function usePick<T>(list: () => readonly T[], keyOf: (x: T) => string, initial?: string | null, find: (l: readonly T[], id: string) => T | undefined = (l, id) => l.find((x) => keyOf(x) === id)): Picked<T> {
  const first = (): string => { const x = list()[0]; return x === undefined ? '' : keyOf(x) }
  const id = ref(initial && find(list(), initial) !== undefined ? initial : first())
  const item = computed<T | null>(() => (id.value === '' ? null : find(list(), id.value) ?? null))
  watch(first, (k) => { if (id.value === '') id.value = k })
  return { id, item, reset: () => { id.value = first() } }
}
