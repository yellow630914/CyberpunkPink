/**
 * 到了就看得到選單、按 E 才做（UI.md 1.1 節，第四版）：走到設施、出口、車站、節點、地點裡的東西上，
 * 「這裡」立刻列出能做的事，但什麼都不自動執行。E 執行這一格的預設選項：是出口（換地圖）就換地圖，
 * 不是就做標成預設的那一個（沒有標就是第一個）。預設選項在選單裡是黃框、帶 E 的鍵帽；點任何一個選項照樣能做。
 */
import { ref } from 'vue'

export interface HereOption {
  id: string
  name: string
  run: () => void
  /** 做不到的原因（灰掉；E 按下去說原因） */
  reason?: string | null
  /** 換地圖的出口：E 一定先做它 */
  exit?: boolean
  /** 這一格的預設選項（E 做它） */
  auto?: boolean
  /** 次要的說明（價錢、回合數） */
  sub?: string
  /**
   * 會花錢、冒風險或不可逆的選項（租房、付錢過橋）：寫了這一句，按 E 或點它都不會直接做，先在選單下面問一次，按「確定」才做（0bc）。
   * 不寫就照舊（開畫面的選項不需要，畫面裡本來就有確認）。
   */
  confirm?: string
}

/** 正在問「確定嗎」的那一個選項（整個畫面只會有一個；HereOptions 畫出確認列，Esc 或換地方就取消） */
export const askingHere = ref<HereOption | null>(null)

/** 執行一個選項：要確認的先問，其餘直接做。做不到的原因由呼叫的人先處理。 */
export function runHere(o: HereOption): void {
  if (o.confirm) { askingHere.value = o; return }
  askingHere.value = null
  o.run()
}

/** 這一格的預設選項：出口優先，再來是標成預設的，都沒有就是第一個。 */
export function defaultOption(opts: HereOption[]): HereOption | null {
  return opts.find(o => o.exit) ?? opts.find(o => o.auto) ?? opts[0] ?? null
}

/** 按 E：做預設選項。回傳要提示的話（沒有選項、或預設的那一個做不到），做了就回傳 null。 */
export function pressE(opts: HereOption[]): string | null {
  const d = defaultOption(opts)
  if (!d) return '腳下沒有可以互動的東西。'
  if (d.reason) return d.reason
  runHere(d)
  return null
}
