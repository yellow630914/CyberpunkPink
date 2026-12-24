import type { AwayJobView, AwayRow, LastRow, Outcome } from '@engine/src/features/away'
import { OUTCOME_NAME as ENGINE_OUTCOME_NAME, TROUBLE_NAME } from '@engine/src/features/away'
import { fromMinutes } from '@engine/src'
import { moneyKind, timeText } from './lifeView'
import { pctOf } from './format'

/**
 * 派工的畫面要的整理（M5-ui-away-shop）：引擎的 awayView 給什麼就顯示什麼；這裡只有名字與一句話的排版。
 * 成功率、錢、能不能派、擋下的原因、骰面與結果都是引擎的（features/away），沒有任何算式。
 */

export const OUTCOME_NAME: Record<Outcome, string> = ENGINE_OUTCOME_NAME
export const TROUBLE_TEXT: Record<string, string> = TROUBLE_NAME

/** 「週一回來」的完整時間（總分鐘 → 第幾天幾點） */
export const backText = (returnsAt: number): string => timeText(fromMinutes(returnsAt))

/** 名冊卡狀況那一格：派出去的人寫「在派工（週一回來）」 */
export const awayStatusText = (row: Pick<AwayRow, 'out'>): string | null => (row.out ? '在派工（週一回來）' : null)

/** 契約人那一列沒有出場費：寫「照契約分帳（他拿幾成）」；自由的人寫出場費要另外顯示。he 是這個人的他／她（沒給是「對方」） */
export function termsText(row: Pick<AwayRow, 'terms'>, he = '對方'): string | null {
  if (!row.terms) return null
  const share = row.terms.fee_share
  return share === null ? `照契約（${row.terms.label}）` : `照契約分帳（${he}拿 ${Math.round(share * 100)}%）`
}


/** 一個等級那一列：「2 級・成功率 55%・預估 1,200」 */
export interface JobRowText { grade: number; label: string; chance: number; great: number; mishap: number; dc: number; pay: number; mineFull: number }
export function jobRowTexts(job: Pick<AwayJobView, 'graded' | 'rows'>): JobRowText[] {
  return job.rows.map((r) => ({ grade: r.grade, label: job.graded ? `${r.grade} 級` : '', chance: r.chance, great: r.great, mishap: r.mishap, dc: r.dc, pay: r.pay, mineFull: r.mine_full }))
}

/** 這個人派得了的事（沒有擋下的）有幾件；灰掉的不算 */
export const openJobs = (row: Pick<AwayRow, 'jobs'>): number => row.jobs.filter((j) => j.block === null).length

/** 上一週的結果一列：做什麼、擲了多少對多少、結果、帶回什麼、出了什麼事 */
export function lastText(r: LastRow): { head: string; roll: string; outcome: string; brought: string | null; trouble: string | null } {
  return {
    head: `${r.name}去${r.job_name}`,
    roll: `擲 ${r.roll}（合計 ${r.total}）對 DC ${r.dc}`,
    outcome: OUTCOME_NAME[r.outcome],
    brought: r.brought ?? null,
    trouble: r.trouble ? (TROUBLE_TEXT[r.trouble] ?? r.trouble) : null,
  }
}

/** 派工的錢用哪一種圖示：照引擎派工規則的 pool */
export const awayMoneyKind = (pool: 'cred' | 'cash'): 'acc' | 'cash' => moneyKind(pool)

export { pctOf }
