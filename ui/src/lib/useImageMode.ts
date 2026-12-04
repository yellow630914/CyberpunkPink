import { ref } from 'vue'

/**
 * 一般模式與進階模式（PROMPTS 10.6）：整個畫面共用一個開關，記在瀏覽器（每個玩家自己的習慣；存不了就只在這一次）。
 * 模式只決定畫哪些按鈕與排的時候要不要先等確認；能不能畫、夾什麼值都是引擎的。
 */
const KEY = 'cpp.image.advanced'
function read(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1' } catch { return false }
}
const advanced = ref(read())

export function useImageMode(): { advanced: typeof advanced; set(v: boolean): void } {
  return {
    advanced,
    set(v: boolean): void {
      advanced.value = v
      try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* 存不了就只在這一次 */ }
    },
  }
}
