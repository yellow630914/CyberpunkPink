import { onBeforeUnmount, ref, type Ref } from 'vue'
import { mediaOf, type Breakpoint } from './breakpoints'

/** 跟著畫面大小變的斷點（元件裡用；沒有 matchMedia 的環境是 false） */
export function useMedia(name: Breakpoint): Ref<boolean> {
  const mq = mediaOf(name)
  const on = ref(!!mq?.matches)
  const sync = (): void => { on.value = !!mq?.matches }
  mq?.addEventListener('change', sync)
  onBeforeUnmount(() => mq?.removeEventListener('change', sync))
  return on
}
