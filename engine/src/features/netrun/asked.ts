// L6 功能 netrun：事件要這一趟做的事——拔線登出、往下一層（M6-data-seams 第 4 項；EVENTS_CITY 的 cm_net_trace30／60／90 與環礁的「拔線」「趁牠到之前過閘門」「冒充管理員」）。
//
// 兩個效果（ai: false，只有內建的來源收：事件資料、程式自己的結算）：
//   net_logout  { kind }   拔線登出。照拔線的規則（unplug.ts）：被擋（沉溺區這一層拔線失敗過、沒撐住 lock、拔線表寫 blocked）就不登出，結果寫原因；
//                          要檢定的照擲（失敗照付代價、這一趟還在）；不用檢定的直接登出。委託的內海段登出算撤退（回到進副本之前，和平常的登出一樣）。
//   net_descend { kind }   往下一層，不用站在閘門上（事件讓你過去了）；最後一層沒有下一層，結果寫「沒有下一層」。報告一樣是 netrun.descend。
// 只在網內的一趟進行中、不在戰鬥裡有效；不在的時候不做事（結果寫一句為什麼，不擋選項）。拔線另外管公開內海的潛入（掛點 netrun.logout_outside；0lz）。
//
// 效果本身只在這一趟記一筆 asked（NetRun.asked），真正的登出與下一層在那一份報告套用之後由 report.after（close.ts 的 afterReport）接著做：
//   登出要發 activity.end、往下一層要讓別的功能看到 netrun.descend 這一份報告（記第幾層、加追蹤度），都不能塞進事件收尾的那一份報告裡。
// 同一批兩個都寫：登出優先（往下一層那一筆不做）。

import type { Change, Effect, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone } from '../../core'
import { diving, draft } from './common'
import type { NetRun } from './model'
import { EXT, OWNER, readRun, runChange } from './model'
import { logout, unplugPlan } from './unplug'
import { descendFrom } from './uses'

export const LOGOUT_EFFECT = 'net_logout'
export const DESCEND_EFFECT = 'net_descend'

const noFields = (raw: Record<string, unknown>): string[] => Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked').map((f) => `${f}：沒有這個欄位（這個效果不帶欄位）`)

/**
 * 沒有一趟 netrun 時的拔線（在公開的內海走動；0lz）：問掛點 netrun.logout_outside，誰讓主角待在網內就由誰回答
 * （dive：回 { changes } 或 { block }）；沒有人回答是 undefined。
 */
const outsideOf = (k: Kernel, state: GameState): { changes?: Change[]; block?: string } | undefined =>
  k.hooks.run('netrun.logout_outside', { state }).map((h) => h.result as { changes?: Change[]; block?: string }).find((r) => !!r)

/** 這一趟現在收不收得了這個要求：收得了是 null，不行是原因（一句）。 */
export function askBlock(k: Kernel, state: GameState, what: 'logout' | 'descend'): string | null {
  const run = readRun(state)
  if (!run) {
    const out = what === 'logout' ? outsideOf(k, state) : undefined
    return out ? (out.block ?? null) : '現在不在網內的行程裡'
  }
  if (state.battle) return '正在戰鬥'
  if (what === 'logout') {
    const plan = unplugPlan(k, state, run)
    return plan.kind === 'blocked' ? plan.reason.replace(/。$/, '') : null
  }
  if (run.asked === 'logout') return '已經要拔線了'
  if (run.layer >= run.layers.length - 1) return '這已經是最後一層，沒有下一層'
  return null
}

/** 登記兩個效果（netrun 的 install 呼叫）。 */
export function registerAsked(k: Kernel): void {
  const define = (kind: string, what: 'logout' | 'descend', done: string, failed: string): void => {
    k.effects.register<Effect>({
      kind, owner: OWNER, ai: false,
      validate: noFields,
      toChanges(_e, ctx) {
        if (askBlock(k, ctx.state, what) !== null) return []
        const run = readRun(ctx.state)
        if (!run) return outsideOf(k, ctx.state)?.changes ?? []
        return [runChange({ ...clone(run), asked: what })]
      },
      describe(_e, ctx) {
        const why = askBlock(k, ctx.state, what)
        // 潛入中拔線只離開這座子網（外層的潛入還在），不寫「登出」
        const did = what === 'logout' && readRun(ctx.state) && diving(k, ctx.state) ? '拔線離開子網' : done
        return why === null ? did : `${failed}（${why}）`
      },
    })
  }
  define(LOGOUT_EFFECT, 'logout', '拔線登出', '沒有拔線')
  define(DESCEND_EFFECT, 'descend', '往下一層', '沒有往下一層')
}

/**
 * 掛點 report.after（close.ts 的 afterReport 先問它）：這一趟記著 asked，就接著做。做不成（被擋、最後一層、別的功能在報告之前擋下往下一層）
 * 回一份只拿掉 asked 的報告，結果寫原因。
 */
export function askedDraft(k: Kernel, state: GameState, run: NetRun): ReportDraft {
  const clean: NetRun = clone(run)
  delete clean.asked
  // 拿掉 asked 的那一份狀態（唯讀；拔線、往下一層的函式都從 state 讀這一趟，失敗的那一份報告寫回的就不帶 asked）
  const view: GameState = { ...state, ext: { ...state.ext, [EXT]: clean } }
  try {
    if (run.asked === 'logout') return logout(k, view)
    const d = descendFrom(k, view, clean, '趁著這個空檔往下走，')
    // 別的功能在報告之前擋下往下一層（例：永晝園這一層的帳沒結清）：先問一次（掛點是純函式），擋下就不下去
    k.hooks.run('report.before', { state: clone(view), draft: clone(d) })
    return d
  } catch (e) {
    if (!(e instanceof ActionBlocked)) throw e
    const what = run.asked === 'logout' ? '沒有拔線' : '沒有往下一層'
    return draft(state, clean, 'netrun.asked', 'blocked', `${what}：${e.message}`, [runChange(clean)])
  }
}
