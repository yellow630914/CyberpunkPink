// 測試基礎建設：欄位表的一致性（dev/work/M7-core-schema.md 第 5 項；dev/test-harness.md 第 11 節；dev/adr/0024 文末「實作補記：M7-core-schema」）。
// 欄位表只給世界編輯器用，validate 照舊是唯一的真相；這裡把兩邊綁在一起。每一張欄位表跑：
//   (b) 欄位表本身合格（fieldTableProblems：meta-schema 與語意檢查，含 examples 照欄位表合格、第一筆最小、第二筆寫到每一個欄位）；
//       kind 和檔名一樣、這個種類存在、x-cpp.ref 指的種類都存在。
//   (c) examples 的每一筆都通過那個種類的 validate。
//   (d) 「完整的」那一筆（examples[1]），每次拿掉一個 required 的欄位，validate 都要擋下。
//   (e) 「完整的」那一筆，每一個 enum 的欄位換成清單外的值，validate 都要擋下。
//   (g) 「完整的」那一筆，additionalProperties: false 的物件多一個鍵，validate 也要擋下（工單沒寫、多做的：欄位表不比 validate 嚴）。
//   (f) engine/data 裡那個種類的每一筆，都通過 checkEntry（欄位表不能比真的資料還嚴）。
// (d)、(e)、(g) 略過寫了 x-cpp.lenient 的欄位與它底下的每一格（lenient 寫 validate 為什麼沒擋）。
// (a)（每一個種類都有欄位表，還沒有的列在 PENDING）在 pendingProblems。

import type { Kernel } from '../core'
import { isRecord } from '../core'
import type { FieldTable, Primitive } from '../studio'
import { checkEntry, eachNode, fieldTableProblems, pathText, resolveNode, walkEntry, withValue } from '../studio'

export type ConsistencyStep = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g'

export interface ConsistencyProblem {
  kind: string
  step: ConsistencyStep
  /** 欄位的位置（欄位表裡的、或那一筆裡的）；整張是空字串 */
  path: string
  msg: string
}

/** 一條問題寫成一句：`vehicle（d）cargo：…`。 */
export const consistencyText = (p: ConsistencyProblem): string => `${p.kind}（${p.step}）${p.path ? ` ${p.path}` : ''}：${p.msg}`

/** 清單外的值：字串的清單換成一個不在清單裡的字，數字換成比最大的再大一的，布林換成另一個。 */
export function outOfList(list: readonly Primitive[]): Primitive {
  if (list.every((v) => typeof v === 'number')) return Math.max(...(list as number[])) + 1
  if (list.every((v) => typeof v === 'boolean')) return !list.includes(true)
  let s = 'zz_not_listed'
  while (list.includes(s)) s += '_x'
  return s
}

const UNKNOWN_KEY = 'zz_unknown_key'

/**
 * 一張欄位表的一致性問題；空的就是通過。name 是檔名（engine/data/schemas/<name>.json，不含 .json）；data 是 engine/data 裡那個種類的每一筆。
 * (b) 有問題就不往下跑（欄位表本身壞了，後面的比對沒有意義）。
 */
export function schemaConsistency(k: Pick<Kernel, 'content'>, name: string, table: unknown, data: readonly unknown[] = []): ConsistencyProblem[] {
  const out: ConsistencyProblem[] = []
  const push = (step: ConsistencyStep, path: string, msg: string): void => void out.push({ kind: name, step, path, msg })

  // (b)
  for (const p of fieldTableProblems(table, name)) push('b', p.path, p.msg)
  if (!k.content.hasKind(name)) push('b', 'kind', `引擎沒有內容種類 ${name}（檔名寫錯，或那個功能沒裝）。`)
  if (out.length > 0) return out
  const t = table as FieldTable
  const kinds = new Set(k.content.kindIds())
  eachNode(t, (n, path) => {
    const ref = n['x-cpp']?.ref
    for (const r of ref === undefined ? [] : Array.isArray(ref) ? ref : [ref]) if (!kinds.has(r)) push('b', path, `x-cpp.ref 指的種類 ${r} 不存在。`)
  })

  // (c)
  t.examples.forEach((ex, i) => {
    for (const m of k.content.validate(name, [ex])) push('c', `examples[${i}]`, `validate 不收：${m}`)
  })

  // (d)、(e)、(g)：完整的那一筆
  const full = t.examples[1]!
  const blocked = (entry: unknown): boolean => k.content.validate(name, [entry]).length > 0
  walkEntry(t, t, full, (s) => {
    if (s.lenient) return
    const n = s.node
    const at = pathText(s.at)
    if (isRecord(s.value)) {
      for (const key of n.required ?? []) {
        if (s.value[key] === undefined) continue
        const prop = n.properties?.[key]
        if (prop && resolveNode(t, prop).meta.lenient !== undefined) continue
        if (!blocked(withValue(full, [...s.at, key], undefined))) {
          push('d', pathText([...s.at, key]), '拿掉這個必填的欄位，validate 沒有擋（要擋；或在欄位表這一格寫 x-cpp.lenient，說明 validate 為什麼沒擋）。')
        }
      }
      if (n.additionalProperties === false && !(UNKNOWN_KEY in s.value) && !blocked(withValue(full, [...s.at, UNKNOWN_KEY], 1))) {
        push('g', at, `欄位表寫 additionalProperties: false，但多一個鍵（${UNKNOWN_KEY}）validate 沒有擋（拿掉 additionalProperties: false，或寫 x-cpp.lenient）。`)
      }
    }
    if (n.enum !== undefined && n.enum.some((v) => v === s.value)) {
      const bad = outOfList(n.enum)
      if (!blocked(withValue(full, s.at, bad))) push('e', at, `換成清單外的值（${String(bad)}），validate 沒有擋（要擋；或在欄位表這一格寫 x-cpp.lenient）。`)
    }
  })

  // (f)
  data.forEach((entry, i) => {
    const id = isRecord(entry) && typeof entry.id === 'string' ? entry.id : `#${i}`
    for (const p of checkEntry(t, entry)) push('f', `${id}${p.path ? `.${p.path}` : ''}`, `engine/data 的這一筆過不了欄位表：${p.msg}（欄位表比真的資料還嚴）`)
  })
  return out
}

/**
 * (a) PENDING 清單的問題：每一個種類都有欄位表或在清單裡；清單裡的都還沒有欄位表、都是真的種類；清單只能減（是 PENDING_BASELINE 的子集）；
 * 每一張欄位表都是真的種類。kinds 是 createKernel(allFeatures()) 的全部種類。
 */
export function pendingProblems(kinds: readonly string[], tables: readonly string[], pending: readonly string[], baseline: readonly string[] = PENDING_BASELINE): string[] {
  const p: string[] = []
  const all = new Set(kinds), has = new Set(tables), wait = new Set(pending), base = new Set(baseline)
  for (const kind of kinds) if (!has.has(kind) && !wait.has(kind)) p.push(`${kind}：還沒有欄位表（engine/data/schemas/${kind}.json），也不在 PENDING 清單裡（新的種類要和欄位表一起來）。`)
  for (const kind of pending) {
    if (has.has(kind)) p.push(`${kind}：已經有欄位表了，從 PENDING 清單拿掉。`)
    if (!all.has(kind)) p.push(`${kind}：引擎沒有這個種類，從 PENDING 清單拿掉。`)
    if (!base.has(kind)) p.push(`${kind}：PENDING 清單只能減，不能加（不在 M7-core-schema 定的原始清單裡）。`)
  }
  if (wait.size !== pending.length) p.push('PENDING 清單有重複的種類。')
  for (const t of tables) if (!all.has(t)) p.push(`欄位表 ${t}：引擎沒有這個種類。`)
  return p
}

/**
 * M7-core-schema 做完時還沒有欄位表的種類（PENDING 的原始清單；這一份在 coreDirs，cpp-data 改不到，所以 PENDING 只能減）。
 * 三張示範（vehicle、item、quest）不在裡面。新的種類要和它的欄位表一起來；真的要先列進待辦，找 cpp-architect 加在這裡並寫理由。
 */
export const PENDING_BASELINE: readonly string[] = [
  'ability', 'ability_rule', 'action_kind', 'affinity_template', 'area', 'area_rule', 'arena_rule', 'attribute', 'auction_bidder', 'auction_house',
  'auction_lot', 'auction_rule', 'away_job', 'away_rule', 'battle_mode', 'battle_status', 'bill_rule', 'block', 'blueprint', 'channel_rule',
  'city_card', 'colony_rule', 'commission', 'commission_link', 'commission_modifier', 'commission_rule', 'commission_type', 'construct',
  'contract_rule', 'counter', 'craft_rule', 'creation_rule', 'curtain_night', 'curtain_rule', 'curtain_table', 'cyber_rule', 'damage_type', 'deck',
  'deck_rule', 'deep_rule', 'deep_sea', 'defeat_event', 'district', 'drug_rule', 'effect_cap', 'encounter', 'enemy', 'enemy_trait', 'event',
  'event_rule', 'event_scope', 'evergleam_rule', 'evergleam_zone', 'facility_type', 'faction', 'favor_rule', 'fixer', 'fixer_rule', 'footage_angle',
  'gear_rule', 'home_mod', 'home_rule', 'idol_rule', 'job', 'later_rule', 'lewd_rule', 'lifepath_entry', 'live_rule', 'lure_rule', 'malware',
  'malware_rule', 'mark_rule', 'maze_rule', 'maze_table', 'mech_frame', 'mech_rule', 'mech_weapon', 'media_rule', 'medical_rule', 'name_pool',
  'net_affix', 'net_enemy_rule', 'net_facility', 'net_map', 'net_region', 'net_site', 'netcombat_rule', 'netrun_rule', 'night_resonance',
  'night_rule', 'night_skill', 'npc', 'npc_gen', 'npc_interact_rule', 'npc_life', 'npc_life_rule', 'npc_rule', 'opinion_card', 'opinion_rule',
  'origin', 'part', 'path', 'perk', 'position', 'pr_action', 'pr_opponent', 'quickhack', 'quirk', 'reef_rule', 'rel_tag', 'residence', 'rest_rule',
  'rogue_ai', 'roster_rule', 'scene_rule', 'security_rule', 'shop', 'shop_kind', 'shop_type', 'show', 'sink_rule', 'site', 'skill', 'skin',
  'social_rule', 'solo_pose', 'special_map', 'staff_job', 'story_rule', 'stream_goal', 'stream_template', 'sync_rule', 'tendency_tag', 'topic',
  'topic_kind', 'trade_rule', 'transit_line', 'transit_rule', 'tuning', 'tuning_rule', 'unreg_preset', 'unreg_rule', 'vehicle_mod', 'vehicle_rule',
  'vehicle_shop', 'weapon_class', 'work_rule', 'wreck_rule',
]
