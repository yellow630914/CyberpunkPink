// L6 功能：暫時狀態（EVENTS 2.4 節的 condition 與 habit:<傾向> 兩行、2.4.1 節的狀態一覽；dev/work/M7-engine-B.md；dev/adr/0038）。
// 照藥物（features/drugs）的做法：狀態表是規則資料，身上的是 actor.conditions，數字走被動效果。
//
// 接上核心的地方：
//   內容  condition_def（規則包、可蓋；engine/data/rules/condition_defs.json：2.4.1 的 66 個名字加 habit，共 67 列；格式見 model.ts）
//   效果  condition { id, hours?, days?, until?, skills?, amount?, effects?, once?, end? }（effect.ts）
//   條件  has_condition { id, who? }
//   被動  來源 condition（核心 PASSIVE_SOURCES）：還沒到期的每一筆的 effects 與還沒用掉的 once
//   掛鉤  time.passed（時間到）、rest.done（休息、長休）、report.before（下一次檢定用掉、休息拿掉的補一行）、activity.end（成人場景結束）
//   戰鬥  battle.start（掛 battle_status）、onEnd（拿掉「這一場戰鬥」的）
//   注入配方  conditions（身上的狀態）
// 讀的：k.content（condition_def、battle_status、tendency_tag 的名字）、k.effects（on_gain、on_end）、actor.conditions、actor.ext.condition。不讀別的功能的 ext。
// 報告：condition.end（kind downtime；時間到、酒意換宿醉）。得到與拿掉的白話是效果的 describe。
// 對外：conditionView、conditionDefs、resolveRef（名字或 id 查列）。
// 讀 habit:<傾向> 的地方在核心（core/state/liveConditions.ts 的 habitTags）：lewd 的 tendency_tag、lure、導演的事件權重各自問，不 import 這個功能。
// 沒做（近似寫在每一列的 approx）：蜜的 scene_gate、被下藥的不能離開場景、鎖著的衝動事件、試用品到期的怪癖、拔橋的重裝帳單、濕透的換衣服就乾、
//       知道近路的「離開這一區」、排好的一週的行程、線的離區檢定。

import type { ContentEntry, Feature, Kernel, PassiveEffect } from '../../core'
import { ContentError, blankState, isRecord, passiveProblems, statusRuleOf } from '../../core'
import { registerEffects } from './effect'
import type { ConditionDef } from './model'
import { KIND, OWNER, conditionDefs, ifKnown, rowOfId, rowProblems } from './model'
import { conditionPassives, installBattle, reportBefore, restDone, sceneEnded, timePassed } from './time'
import { installPromptData } from './view'

export { conditionView } from './view'
export type { ConditionViewRow } from './view'
export type { CondEffect } from './effect'
export {
  CAP_AMOUNT as CONDITION_CAP_AMOUNT, CAP_HOURS as CONDITION_CAP_HOURS, END_ACTION as CONDITION_END_ACTION, END_KINDS as CONDITION_END_KINDS, EXT as CONDITION_EXT,
  HABIT_ROW as CONDITION_HABIT_ROW, KIND as CONDITION_KIND, ONCE_SUFFIX as CONDITION_ONCE_SUFFIX, UNTIL_KINDS as CONDITION_UNTIL_KINDS, conditionDefs, displayName as conditionName,
  endsAt as conditionEndsAt, liveEntries as conditionEntries, resolveRef as resolveCondition,
} from './model'
export type { CondMeta, ConditionDef, Duration as ConditionDuration, EndKind as ConditionEndKind, UntilKind as ConditionUntilKind } from './model'

/** 載入之後的檢查：被動效果（來源 condition）、on_gain／on_end 的效果、戰鬥狀態、again、名字不重複。 */
export function conditionReadyProblems(k: Kernel): string[] {
  const p: string[] = []
  const fxCtx = { state: blankState(0), actor: 'pc', grade: 1, source: 'builtin', clampAsked: true, content: k.content } as unknown as Parameters<Kernel['effects']['validate']>[1]
  const names = new Map<string, string>()
  for (const r of conditionDefs(k)) {
    const at = (m: string) => `${KIND}/${r.id}：${m}`
    // 拿掉了別的功能時（測試世界逐一拿掉功能）：if 用到沒人登記的條件、效果沒人登記的那幾筆不查（執行時也不生效、不跑）
    for (const f of ['effects', 'once'] as const) {
      if (r[f] === undefined) continue
      const list = r[f]!.map((e) => (isRecord(e) && !ifKnown(k, e.if) ? (({ if: _if, ...rest }) => (void _if, rest))(e as PassiveEffect & { if?: unknown }) : e))
      p.push(...passiveProblems(k, list, f, 'condition').map(at))
    }
    for (const f of ['on_gain', 'on_end'] as const) {
      if (r[f] === undefined) continue
      const list = r[f]!.filter((e) => isRecord(e) && typeof e.kind === 'string' && k.effects.has(e.kind))
      if (list.length > 0) p.push(...k.effects.validate(list, fxCtx, f).map(at))
    }
    if (r.battle_status && !statusRuleOf(k.content, r.battle_status)) p.push(at(`battle_status：查不到 ${r.battle_status} 這個戰鬥狀態`))
    if (r.again && !rowOfId(k, r.again)) p.push(at(`again：查不到 ${r.again} 這一列（或那一列帶參數）`))
    const dup = names.get(r.name)
    if (dup) p.push(at(`name「${r.name}」和 ${dup} 重複`))
    else names.set(r.name, r.id)
  }
  return p
}

export const conditionFeature: Feature = {
  id: OWNER,
  install(kernel) {
    const k = kernel as Kernel
    k.content.defineKind<ContentEntry & ConditionDef>({ kind: KIND, owner: OWNER, overridable: true, validate: rowProblems })
    registerEffects(k)
    k.passives.register(OWNER, 'condition', (state, actor) => conditionPassives(k, state, actor), '狀態')
    k.hooks.on('time.passed', OWNER, ({ state }) => {
      const out = timePassed(k, state)
      return out.length > 0 ? out : undefined
    })
    k.hooks.on('rest.done', OWNER, ({ state, kind }) => restDone(k, state, kind))
    k.hooks.on('report.before', OWNER, ({ state, draft }) => reportBefore(k, state, draft))
    k.hooks.on('activity.end', OWNER, ({ state, kind, result }) => (kind === 'scene' ? sceneEnded(k, state, result) : undefined))
    installBattle(k)
    installPromptData(k)
  },
  ready(kernel) {
    const p = conditionReadyProblems(kernel as Kernel)
    if (p.length > 0) throw new ContentError(p)
  },
}
