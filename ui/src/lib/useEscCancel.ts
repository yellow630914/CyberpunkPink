import { computed, onScopeDispose, watch } from 'vue'
import { useUi } from '../stores/ui'

/**
 * 視窗裡的「確定要做嗎」開著時，Esc（與手機的返回鍵）等於按「取消」，不是關掉整個視窗：確認開著的時候掛成一層（ui.addLayer）。
 * 只在確認所在的那個視窗是最上面時掛著：從那裡又疊開別的視窗時，Esc 先關上面那個。
 */
export function useEscCancel(asking: () => boolean, cancel: () => void): void {
  const ui = useUi()
  let at: number | undefined
  let drop: (() => void) | null = null
  const topId = computed(() => ui.top?.id)
  const off = (): void => { drop?.(); drop = null }
  watch([asking, topId], ([on, top], old) => {
    if (on && !old[0]) at = top
    if (on && top === at) drop ??= ui.addLayer({ locked: false, close: cancel })
    else off()
  }, { immediate: true, flush: 'sync' })
  onScopeDispose(off)
}
