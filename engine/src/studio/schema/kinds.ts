// studio：效果與條件的種類清單（M7-engine-followups 第 5 項；給之後的子編輯器：效果的列表元件、條件的樹狀元件）。
//
// 種類以 kernel 的登錄表為準（功能註冊了才有，拿掉功能就沒有）：事件的效果 k.effects、戰鬥的效果 k.battle、條件 k.conditions。
// 條件的 all、any、not 是結構，不在登錄表裡，另列 CONDITION_GROUPS（子編輯器自己畫成樹）。
// 每一種的參數欄位寫不進程式（validate 是手寫的函式，讀不出欄位）：寫成參數表（ParamTable；格式同欄位表的一格物件，engine/schemas/README.md「參數表」），
// 由呼叫端傳進來（之後的資料 engine/data/schemas/params/）。沒有參數表的種類 params 與 fields 是 null：子編輯器只給 JSON，存的時候照樣由 validate 檢查。
// 純函式：只讀登錄表，不改 kernel。

import type { Kernel } from '../../core'
import { blankField } from './blank'
import type { SchemaRoot } from './check'
import type { FormField } from './form'
import { fieldsOfNode } from './form'
import { layoutOf } from './layout'
import type { FieldLayout, FieldNode, ParamOf, ParamTable } from './types'
import { PARAM_DISCRIMINATOR } from './types'

/** 條件的結構：all、any 帶 of（條件的陣列），not 帶 of（一個條件）。 */
export const CONDITION_GROUPS = ['all', 'any', 'not'] as const

/** 參數表的索引鍵：`<of>:<kind>`（例：`effect:cash`、`battle:drone.act`、`condition:has_item`）。 */
export const paramKey = (of: ParamOf, kind: string): string => `${of}:${kind}`

/** 參數表的集合，鍵是 paramKey。 */
export type ParamTables = Readonly<Record<string, ParamTable>>

/** 清單上的一種。 */
export interface KindInfo {
  of: ParamOf
  /** 效果與條件的 kind、戰鬥效果的 op */
  kind: string
  /** 註冊它的功能（核心自己的是 core） */
  owner: string
  /** 只有 effect：AI 與玩家要的結果能不能用（EffectDef.ai；false 是只有內建的內容與程式自己的結算能用） */
  ai?: boolean
  /** 中文名（參數表的 label；沒有參數表是 kind 本身） */
  label: string
  help?: string
  /** 參數表；沒有是 null（子編輯器只給 JSON） */
  params: ParamTable | null
  /** 參數的表單（照參數表；沒有參數表是 null）。路徑從參數算起（`amount`、`values`） */
  fields: FormField[] | null
  /** 有 fields 就有：哪些常用、其餘怎麼分組（splitFields 用；v0.1.9 E2a） */
  layout: FieldLayout | null
  /** 常用的種類在選單裡的順序（1 起）；沒有這一欄是少用的，收在後面 */
  common?: number
  /** 新增一筆時的起手值：分辨的鍵（kind 或 op）加上參數表的必填與有 default 的參數（blankField 的規則）；沒有參數表只有分辨的鍵 */
  blank: Record<string, unknown>
}

export interface KindCatalog {
  /** 事件、任務、委託的效果（cpp:effects 的 event） */
  effects: KindInfo[]
  /** 戰鬥的效果（cpp:effects 的 battle） */
  battle: KindInfo[]
  /** 條件（cpp:requires 的 condition；all、any、not 見 CONDITION_GROUPS） */
  conditions: KindInfo[]
  /** 事件與戰敗事件的選項結果能寫的（outcomeKinds） */
  outcomes: KindInfo[]
}

/** kindCatalog 讀的登錄表（Game.k、或 studio 自己建的 kernel 都行）。 */
export interface KindSource {
  effects: Pick<Kernel['effects'], 'list'>
  conditions: Pick<Kernel['conditions'], 'list'>
  battle: Pick<Kernel['battle'], 'effectIds' | 'getEffect'>
}

function infoOf(of: ParamOf, kind: string, owner: string, params: ParamTables, ai?: boolean): KindInfo {
  const table = params[paramKey(of, kind)]
  const usable = table !== undefined && table.of === of && table.kind === kind ? table : null
  const disc = PARAM_DISCRIMINATOR[of]
  let fields: FormField[] | null = null
  let layout: FieldLayout | null = null
  let blank: Record<string, unknown> = { [disc]: kind }
  if (usable) {
    const root = usable as unknown as SchemaRoot
    const node: FieldNode = {
      type: 'object', properties: usable.properties, required: usable.required,
      ...(usable.additionalProperties !== undefined ? { additionalProperties: usable.additionalProperties } : {}),
    }
    fields = fieldsOfNode(root, node)
    layout = layoutOf(node, usable.layout)
    const b = blankField(root, node)
    blank = { [disc]: kind, ...(b !== null && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {}) }
  }
  return {
    of, kind, owner, ...(ai !== undefined ? { ai } : {}), label: usable?.label ?? kind, ...(usable?.help !== undefined ? { help: usable.help } : {}),
    ...(usable?.common !== undefined ? { common: usable.common } : {}), params: usable, fields, layout, blank,
  }
}

/** 事件的效果（照註冊的順序）。params 是參數表（鍵 paramKey('effect', kind)）。 */
export function effectKinds(k: Pick<KindSource, 'effects'>, params: ParamTables = {}): KindInfo[] {
  return k.effects.list().map((d) => infoOf('effect', d.kind, d.owner, params, d.ai))
}

/** 戰鬥的效果（照註冊的順序）。 */
export function battleEffectKinds(k: Pick<KindSource, 'battle'>, params: ParamTables = {}): KindInfo[] {
  return k.battle.effectIds().map((op) => infoOf('battle', op, k.battle.getEffect(op)?.owner ?? 'core', params))
}

/** 條件（照註冊的順序；all、any、not 不在裡面）。 */
export function conditionKinds(k: Pick<KindSource, 'conditions'>, params: ParamTables = {}): KindInfo[] {
  return k.conditions.list().map((d) => infoOf('condition', d.kind, d.owner, params))
}

/** 常用的在前（照 common），其餘照原本的順序。 */
export const commonFirst = (list: readonly KindInfo[]): KindInfo[] =>
  [...list].sort((a, b) => (a.common ?? Number.MAX_SAFE_INTEGER) - (b.common ?? Number.MAX_SAFE_INTEGER))

/**
 * 事件與戰敗事件的選項結果（critical、success、fail、fumble、any）能寫的種類：事件的效果，加上只有這裡能寫的指示
 * （開戰、接下一件事件、開活動；事件的執行器自己管，不在登錄表，種類照 of 是 outcome 的參數表）。常用的在前。
 */
export function outcomeKinds(k: Pick<KindSource, 'effects'>, params: ParamTables = {}): KindInfo[] {
  const own = Object.values(params).filter((t) => t.of === 'outcome').map((t) => infoOf('outcome', t.kind, 'director', params))
  return commonFirst([...effectKinds(k, params), ...own])
}

/** 三張登錄表的種類一次列出。 */
export function kindCatalog(k: KindSource, params: ParamTables = {}): KindCatalog {
  return { effects: effectKinds(k, params), battle: battleEffectKinds(k, params), conditions: conditionKinds(k, params), outcomes: outcomeKinds(k, params) }
}

/** 把一串參數表排成索引（鍵 paramKey）；同一個鍵寫了兩次，後面的蓋前面的。 */
export function paramIndex(list: readonly ParamTable[]): ParamTables {
  const out: Record<string, ParamTable> = {}
  for (const t of list) out[paramKey(t.of, t.kind)] = t
  return out
}
