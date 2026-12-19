import { computed } from 'vue'
import { useEngine } from '../stores/engine'
import { liveParagraphs } from './engineView'

/**
 * 一份報告「現在該給玩家看的正文」（0kz）：寫作中（或停掉、沒寫成但已經寫到的字）讀引擎的即時正文；
 * 寫完之後引擎把即時正文收掉、正文存進報告的 narration，這時讀存好的那一份（store 的 textOf；被收回的報告沒有）。
 * 這樣窗子裡的字從寫作中到寫完是同一份、不會在寫完那一刻消失換回結算句。
 * 只是讀引擎給的字與段落，不判斷任何規則；字是模型的原文，畫的地方要帶 data-no-convert。
 */
export function useReportText(reportId: () => string | null | undefined) {
  const e = useEngine()
  const live = computed(() => { const id = reportId(); return id ? e.liveOf(id) : null })
  const saved = computed(() => { const id = reportId(); return id ? e.textOf(id) : null })
  /** 即時正文已經有字就用它（重寫時新的一份還沒字，先留著舊的）；否則是存好的；都沒有是空字串 */
  const text = computed(() => (live.value && live.value.text !== '' ? live.value.text : (saved.value ?? '')))
  const has = computed(() => text.value.trim() !== '')
  const paras = computed(() => (has.value ? liveParagraphs(text.value) : []))
  return { live, saved, text, has, paras }
}
