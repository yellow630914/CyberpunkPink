import type { Report } from '@engine/src'
import { OPEN_ACTION } from '@engine/src/features/quest'

/**
 * 任務結果小窗要讀的「劇情」（0ll-C）：沒有選項的任務點（story）一按就開完、當場結算，任務點自己的那段字
 * 在報告的「開視窗」那一拍（quest.open），結算那一拍（quest.node）若資料沒寫結果字，只有程式組的「名稱：做完了。」。
 * 以前結果小窗只畫結算那一拍，劇情和拿到的東西只出現在日誌；有選項的任務點（練團室）的結果字是選項的 text，所以看起來有劇情。
 * 這裡把「開視窗那一拍的字」排在前面，讓兩條路徑的結果小窗都有劇情；拿到的東西（報告的變更）由小窗另外用 logEntry.changes 畫（和事件結果同一份）。
 * 只讀報告，不改任何規則。
 */
export function questStoryLines(report: Report | undefined | null): string[] {
  if (!report) return []
  return report.timeline.filter((b) => b.tag === OPEN_ACTION && typeof b.text === 'string' && b.text.trim() !== '').map((b) => b.text)
}

/** 程式組的「名稱：做完了。」：已經有劇情在上面時不重複畫（資料沒寫結果字的那一句） */
export const isPlainDone = (t: string): boolean => /：做完了。?$/.test(t.trim())
