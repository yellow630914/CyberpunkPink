// L6 功能 npcs：事件要求「戀人」「同行的人」時，把本人帶成 $a（0lz；dev/work/fix-2026-12-23.md 第 4 題；回答導演宣告的掛點 director.bind）。
// 資料的寫法是 requires 要 lover／in_party、cast 寫 gen（「某個人」），沒有這一步的話登場的是臨時生出來的陌生人，好感也記在陌生人身上。
//
// 什麼時候綁：requires 一定要有那個人（最外層，或 all 底下；any 要每一支都指得出人；not 底下不算），而且 cast 的 a（含每一版）是沒有其他要求的 gen
// （只寫性別或什麼都沒寫；指定職業、勢力、名字的是在描述另一個人，不綁）。戀人優先於同行的人。純函式。

import type { GameState, Kernel } from '../../core'
import { Rng, castForVersion, genderFor, hash32, isRecord, meterOf } from '../../core'
import { AFFINITY, npcOf, readNpcs } from './model'
import { isLover } from './rel'

const VERSIONS = ['default', 'masc', 'yuri'] as const

interface Need { lover: boolean; party: string[] }
const NONE: Need = { lover: false, party: [] }
const some = (n: Need): boolean => n.lover || n.party.length > 0
const join = (list: Need[]): Need => ({ lover: list.some((n) => n.lover), party: list.flatMap((n) => n.party) })

/** requires 一定要有哪個人。contract 要契約人的那一支在 any 裡算指得出人（持約人由 contract 回答，蓋掉這裡的）。 */
function needOf(requires: unknown, inAny = false): Need {
  if (Array.isArray(requires)) return join(requires.map((c) => needOf(c)))
  if (!isRecord(requires)) return NONE
  if (requires.kind === 'lover') return { lover: true, party: [] }
  if (requires.kind === 'in_party' && typeof requires.who === 'string') return { lover: false, party: [requires.who] }
  if (requires.kind === 'all') return needOf(requires.of)
  if (requires.kind === 'any' && Array.isArray(requires.of) && !inAny) {
    const parts = requires.of.map((c) => (isRecord(c) && c.kind === 'contract' && c.side === 'bound' ? null : needOf(c, true)))
    if (parts.every((p) => p === null || some(p))) return join(parts.filter((p): p is Need => p !== null))
  }
  return NONE
}

/** 事件的 cast 裡 role a（含每一版）接受的性別；null 是不限；undefined 是「這個 a 不能綁本人」。 */
function openRole(event: { cast?: unknown; versions?: unknown }): readonly string[] | null | undefined {
  let found = false
  let any = false
  const genders = new Set<string>()
  for (const v of VERSIONS) {
    if (v !== 'default' && !(isRecord(event.versions) && event.versions[v] !== undefined)) continue
    const spec = castForVersion(event as Parameters<typeof castForVersion>[0], v).find((c) => (c as { role?: unknown }).role === 'a') as Record<string, unknown> | undefined
    if (!spec) continue
    if (Object.keys(spec).some((key) => !['role', 'carry', 'gen'].includes(key))) return undefined
    const gen = isRecord(spec.gen) ? spec.gen : {}
    if (Object.keys(gen).some((key) => key !== 'gender')) return undefined
    found = true
    const list = gen.gender === undefined ? null : genderFor(gen.gender, v)
    if (list) for (const g of list) genders.add(g)
    else any = true
  }
  return !found ? undefined : any ? null : [...genders]
}

/** 掛點 director.bind 的回答：{ a: 人的 id }（底子；觸發點與管那個範圍的功能寫的蓋掉它）；沒有是 undefined。 */
export function bindPerson(k: Kernel, state: GameState, event: { id: string; requires?: unknown; cast?: unknown; versions?: unknown }): { a: string } | undefined {
  const need = needOf(event.requires)
  if (!some(need)) return undefined
  const genders = openRole(event)
  if (genders === undefined) return undefined
  const fits = (id: string): boolean => {
    const n = npcOf(k, state, id)
    const g = state.actors[id]?.gender ?? n?.gender
    return id !== state.pc && (!!n || !!state.actors[id]) && (genders === null || (g !== undefined && genders.includes(g)))
  }
  const rng = new Rng(hash32(state.rng.seed, 'npcs/bind', event.id, state.time.day))
  if (need.lover) {
    const ids = [...new Set([...Object.keys(readNpcs(state).rel), ...Object.keys(state.actors)])].sort().filter((id) => fits(id) && isLover(k, state, id))
    const here = ids.filter((id) => state.party.includes(id))
    if (ids.length > 0) return { a: rng.pick(here.length > 0 ? here : ids) }
  }
  const party = state.party.filter((id) => need.party.includes(id) && fits(id))
  if (party.length === 0) return undefined
  // 好幾位同行時挑親密度最高的那一位（requires 多半同時要親密度）
  const liked = (id: string): number => (k.meters.has(AFFINITY) ? meterOf(k, state, AFFINITY, id) : 0)
  return { a: [...party].sort((x, y) => liked(y) - liked(x))[0]! }
}

