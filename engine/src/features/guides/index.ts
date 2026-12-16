// L6 功能：指南（UI 3.6 節；GUIDES；dev/work/0cs-4-guides.md）。第一次碰到一個系統時收進備忘錄的說明卡，內容在資料裡、引擎自己觸發。
//
// 接上核心的地方：
//   內容  guide（owner guides，可蓋：世界包可以改內建那一張的文字）：id（g_ 開頭）、category（九類）、title、summary、trigger、pages（1～4 頁 { image, text }）、tags、order；
//         載入時查格式（含 trigger.when 的條件），model.ts 的 guideProblems
//   掛鉤  report.after：剛提交的那一份報告（guide.mark 自己的不看，防遞迴）對每一張還沒收過、沒被內容篩選關掉的指南比 trigger（ui 除外），
//         符合的收成一份 system 草稿 guide.mark（核心 GUIDE_ACTION，變更 { op: 'guide', id, mark: 'got' }；和外殼 Game.markGuide 寫的同一個形狀：不算回合、不進回退步數、不推進亂數）
//   外殼  Game.markGuideUi(key)：照 trigger.ui 找到那幾張記 got（介面打開某個畫面時呼叫；引擎不判斷畫面）
// trigger 的鍵（至少一種，寫好幾種是「任一」）：action（報告的 action 等於它或以它開頭）、check（報告裡有擲骰）、change（報告裡有這個變更；
//   字串是 op，或 { op, 欄位: 值 }、值寫 null 是沒有這個欄位）、slot（報告前後的時段不同）、beat（報告的時間線有這個 tag 的拍子，或 { tag, data 欄位: 值 }；戰鬥的過載、開打也在裡面）、
//   when（核心條件，每份報告之後檢查）、ui（介面的鍵）。
// 內容篩選：指南的 tags 有被玩家關掉的，不觸發、guidesView 不列（和稱呼範例同一套）。
// 紀錄的格式不動（core/state/guides.ts：收過、看過；回退與撤退都保留）。
// 對外：guidesView、guideOf。

import type { Feature, Kernel, ReportDraft } from '../../core'
import { GUIDE_ACTION, guideLog, guideWouldChange, clone } from '../../core'
import type { GuideEntry } from './model'
import { KIND, OWNER, guideProblems, triggered } from './model'

export { guidesView, guideOf, GUIDE_CATEGORIES, KIND as GUIDE_KIND, OWNER as GUIDES_OWNER } from './model'
export type { GuideCategory, GuideEntry, GuidePage, GuideTrigger, GuideView, ChangeMatch, BeatMatch } from './model'

/**
 * 一次提交（同一份複製的狀態）裡已經交出去收的指南：同一輪好幾份報告都符合同一張時，只收一次
 * （後面的報告看到的狀態還沒套上先前交出去的那一份 guide.mark）。複製的狀態一次提交一份，用完就沒人引用。
 */
const issued = new WeakMap<object, Set<string>>()

export const guidesFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel

    k.content.defineKind<GuideEntry>({ kind: KIND, owner: OWNER, overridable: true, validate: guideProblems(k) })

    k.hooks.on('report.after', OWNER, ({ state, report }): ReportDraft[] | void => {
      if (report.action === GUIDE_ACTION || !k.content.hasKind(KIND)) return
      const log = guideLog(state)
      const sent = issued.get(state) ?? new Set<string>()
      const ids = triggered(k, state, report).filter((id) => !sent.has(id) && guideWouldChange(log, id, 'got'))
      if (ids.length === 0) return
      for (const id of ids) sent.add(id)
      issued.set(state, sent)
      return [{
        kind: 'system', action: GUIDE_ACTION, location: clone(state.location), party: [], timeline: [],
        changes: ids.map((id) => ({ op: 'guide', id, mark: 'got' })),
        outcome: { result: 'marked', summary: '指南記下了。' },
      }]
    })
  },
}
