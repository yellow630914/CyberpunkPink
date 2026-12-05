// L6 功能 condition：給畫面與 AI 讀的（M7-engine-B）。
//   conditionView(k, state, actor)：身上每一個狀態（名字、效果欄原文、剩多久、到期的寫法、現在的被動效果、「下一次」用過沒）
//   注入配方的資料種類 conditions（身上的狀態）：主角與這一次涉及的人，一個狀態一行「名字（剩多久）」，不寫數字

import type { ActorId, GameState, Kernel, PassiveEffect } from '../../core'
import { formatDuration } from '../../core'
import type { Duration } from './model'
import { OWNER, displayName, durationText, effectsOf, endKindOf, liveEntries, nowOf } from './model'

export interface ConditionViewRow {
  /** 身上的 id（列的 id；習慣是 habit:<傾向>） */
  id: string
  /** 狀態表那一列的 id */
  row: string
  name: string
  /** 表的效果欄原文 */
  text: string
  /** 到期的總分鐘（只有事件拿掉的沒有） */
  until?: number
  /** 還剩幾分鐘（沒有 until 的沒有） */
  left?: number
  /** 這一次的時間怎麼寫（「4 小時」「到下次長休」） */
  ends: string
  /** 一直生效的被動效果 */
  effects: PassiveEffect[]
  /** 還沒用掉的「下一次」 */
  once: PassiveEffect[]
  /** 「下一次」已經用掉了 */
  used: boolean
  battle_status?: string
  /** 只對這個人的檢定（M7-DD7，GNS-1；角色 id）：effects 與 once 只剩檢定的那幾筆，各自帶 check.vs */
  vs?: string
  /** 近似的說明（表上寫不出來的那一半） */
  approx?: string
  tags: string[]
}

export function conditionView(k: Kernel, state: GameState, actor: ActorId): ConditionViewRow[] {
  const now = nowOf(state)
  return liveEntries(k, state, actor).map((e) => {
    const { effects: all, once: allOnce } = effectsOf(e)
    // 只對某個人（vs）：和被動效果同一個收法（conditionPassives）
    const vs = e.meta?.vs
    const narrow = (list: PassiveEffect[]): PassiveEffect[] => (vs === undefined ? list : list.flatMap((x) => ('check' in x ? [{ ...x, check: { ...x.check, vs } } as PassiveEffect] : [])))
    const effects = narrow(all)
    const once = narrow(allOnce)
    const dur: Duration = e.meta?.dur ?? e.row.duration
    return {
      id: e.id, row: e.row.id, name: displayName(k, e), text: e.row.text,
      ...(e.until !== undefined ? { until: e.until, left: Math.max(0, e.until - now) } : {}),
      ends: durationText(dur), effects, once, used: e.meta?.used === true,
      ...(e.row.battle_status ? { battle_status: e.row.battle_status } : {}),
      ...(vs !== undefined ? { vs } : {}),
      ...(e.row.approx ? { approx: e.row.approx } : {}),
      tags: [...(e.row.tags ?? [])],
    }
  })
}

/** 一行：「名字（還有 3 小時）」「名字（到下次長休）」。 */
function line(k: Kernel, state: GameState, actor: ActorId): string[] {
  const now = nowOf(state)
  return liveEntries(k, state, actor).map((e) => {
    const end = endKindOf(e)
    const left = e.until !== undefined ? `還有 ${formatDuration(e.until - now)}` : ''
    const ev = end && end !== 'removed' ? durationText({ until: end }) : ''
    return `${displayName(k, e)}（${[left, ev].filter(Boolean).join('，或') || '還在'}）`
  })
}

export function installPromptData(k: Kernel): void {
  k.prompts.data.define({
    id: 'conditions', owner: OWNER, name: '身上的狀態',
    rows: (state, q) => {
      const who = [...new Set([state.pc, ...q.who].filter((x): x is string => !!x && !!state.actors[x]))]
      return who.flatMap((id) => {
        const list = line(k, state, id)
        return list.length > 0 ? [`${id === state.pc ? '主角' : (state.actors[id]?.name ?? id)}：${list.join('、')}`] : []
      })
    },
  })
}
