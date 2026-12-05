// L6 功能 npcs：生成的人的名字、綽號與叫法（NPC_SYSTEM 4.2、13.1～13.7；dev/work/NPC-GEN-1.md；dev/adr/0053）。純函式。
//
// 取名（drawName）：
//   1. 勢力先於區：這個人的勢力在某些池的 factions 裡時，以 names.faction_chance（80%）用那幾個池（平均），否則照這一區 npc_gen.names 的權重。
//      都沒有就回 null（呼叫的人用「街坊 N」這類代稱）。
//   2. 照性別從那個池的女名（given_f）、男名（given_m）、中性名（given）抽：比例是 names.gender[性別]（女 80／中 20、男 80／中 20、男娘 40／40／20、TS 與扶他照女性）；
//      池裡沒有的那一份不算，剩下的照比例；只有 given 的池（舊的寫法）不分性別，也不多擲一次（舊的存檔與測試抽到的名字不變）。
//   3. 姓：family_first 姓在前直接相連，given_first 名在前加「·」。
//   重複的（已經用掉的、保留名）重抽 name_tries 次，用完才加編號。
// 綽號（drawNick，13.7）：行者與幫派的人有 nick.chance（50%）的機率；街頭用語與職業詞合起來抽，職業詞和職業對得上（nick.match）的權重 ×match_mult。
// 叫法（13.2、13.4）：沒有綽號時，舊港與蜂巢（npc_gen.call_ah）的街坊用「阿」加名字的最後一個字；星旗與孤星連（池的 call_family）只叫姓。存在 nick。

import type { Rng } from '../../core'
import type { NameBucket, NameRules } from './genRules'
import type { GenEntry, NpcKind, PoolEntry } from './model'
import { POOL_KIND } from './model'

type Cx = { content: { list<T>(kind: string): T[]; has(kind: string, id: string): boolean; require<T>(kind: string, id: string): T; get(kind: string, id: string): Record<string, unknown> | undefined } }

/** 抽到的名字與它的來處（叫法要知道是哪個池、名是哪一段）。 */
export interface DrawnName {
  name: string
  pool?: PoolEntry
  given?: string
  family?: string
}

const BUCKET_FIELD: Record<NameBucket, 'given_f' | 'given_m' | 'given'> = { f: 'given_f', m: 'given_m', n: 'given' }

/** 這個池照性別可以抽的幾份與權重（池裡沒有的那一份不算；只有一份時不擲）。 */
export function bucketsOf(rules: Pick<NameRules, 'gender'>, pool: PoolEntry, gender: string): Array<[string[], number]> {
  const want = rules.gender[gender] ?? { n: 1 }
  const present = (['f', 'm', 'n'] as const).map((b): [NameBucket, string[]] => [b, pool[BUCKET_FIELD[b]] ?? []]).filter(([, list]) => list.length > 0)
  const weighted = present.map(([b, list]): [string[], number] => [list, want[b] ?? 0]).filter(([, w]) => w > 0)
  if (weighted.length > 0) return weighted
  // 這個性別想要的那幾份池裡都沒有：中性名優先，再來是池裡有的任何一份（人一定取得到名字）
  const neutral = present.find(([b]) => b === 'n')
  return neutral ? [[neutral[1], 1]] : present.map(([, list]): [string[], number] => [list, 1])
}

/** 照性別抽一個名（不含姓）。 */
export function pickGiven(rng: Rng, rules: Pick<NameRules, 'gender'>, pool: PoolEntry, gender: string): string {
  const buckets = bucketsOf(rules, pool, gender)
  const list = buckets.length === 1 ? buckets[0]![0] : rng.weighted(buckets, (b) => b[1])[0]
  return rng.pick(list)
}

/** 這個人可以用的池與權重：勢力先於區。 */
function poolChoices(k: Cx, rules: Pick<NameRules, 'faction_chance'>, rng: Rng, entry: GenEntry | undefined, faction: string | undefined): Array<[string, number]> {
  if (faction !== undefined) {
    const own = k.content.list<PoolEntry>(POOL_KIND).filter((p) => (p.factions ?? []).includes(faction)).map((p): [string, number] => [p.id, 1])
    if (own.length > 0 && rng.chance(rules.faction_chance)) return own
  }
  return (entry?.names ?? []).map((n) => (Array.isArray(n) ? n : ([n, 1] as [string, number]))).filter(([id]) => k.content.has(POOL_KIND, id))
}

/**
 * 取一個名字（全名）。`taken` 是已經用掉的名字（同一份名單與固定 NPC）；`reserved` 的全名或名（不含姓）也不抽。
 * 抽不到池（沒有名單規則、勢力也沒有池）回 null。
 */
export function drawName(k: Cx, rules: NameRules & { tries: number }, rng: Rng, entry: GenEntry | undefined, gender: string, faction: string | undefined, taken: Set<string>): DrawnName | null {
  const reserved = new Set(rules.reserved)
  const make = (): DrawnName | null => {
    const pools = poolChoices(k, rules, rng, entry, faction)
    if (pools.length === 0) return null
    const [id] = pools.length === 1 ? pools[0]! : rng.weighted(pools, (p) => p[1])
    const pool = k.content.require<PoolEntry>(POOL_KIND, id)
    const given = pickGiven(rng, rules, pool, gender)
    if (!pool.family) return { name: given, pool, given }
    const family = rng.pick(pool.family)
    return { name: pool.order === 'given_first' ? `${given}·${family}` : `${family}${given}`, pool, given, family }
  }
  const bad = (d: DrawnName): boolean => taken.has(d.name) || reserved.has(d.name) || (d.given !== undefined && reserved.has(d.given))
  let last: DrawnName | null = null
  for (let i = 0; i < rules.tries; i++) {
    const d = make()
    if (!d) return null
    if (!bad(d)) return d
    last = d
  }
  // 池用完了才加編號
  const base = last!
  let n = 2
  while (taken.has(`${base.name}${n}`)) n++
  return { ...base, name: `${base.name}${n}` }
}

/** 這個人算不算「行者與幫派的人」（13.7）：身分類在 nick.kinds，或勢力的類在 nick.classes 而且不在 except。 */
export function nickEligible(k: Cx, rules: Pick<NameRules, 'nick'>, kind: NpcKind, faction: string | undefined): boolean {
  if (rules.nick.kinds.includes(kind)) return true
  if (faction === undefined || rules.nick.except.includes(faction)) return false
  const cls = k.content.get('faction', faction)?.class
  return typeof cls === 'string' && rules.nick.classes.includes(cls)
}

/** 抽一個綽號（詞庫是空的回 undefined，不擲）：街頭用語與職業詞一起抽，職業詞和職業對得上的權重 ×match_mult。 */
export function drawNick(rng: Rng, rules: Pick<NameRules, 'nick'>, occupation: string | undefined, avoid: ReadonlySet<string>): string | undefined {
  const n = rules.nick
  const words = [...n.street.map((w): [string, number] => [w, 1]), ...n.job.map((w): [string, number] => [w, (occupation !== undefined && (n.match[w] ?? []).some((x) => occupation.includes(x))) ? n.match_mult : 1])]
    .filter(([w]) => !avoid.has(w))
  if (words.length === 0) return undefined
  return rng.weighted(words, (x) => x[1])[0]
}

/**
 * 綽號或叫法（存在 Npc.nick）：綽號先（行者與幫派的人 nick.chance）；沒有綽號時，阿＋名（npc_gen.call_ah，只有街坊、只有 call_ah 的池）、只叫姓（池的 call_family）。
 * 每一步只在條件成立時擲（不成立的人不消耗亂數）。
 */
export function drawCall(k: Cx, rules: NameRules, rng: Rng, o: { kind: NpcKind; faction: string | undefined; occupation: string | undefined; entry: GenEntry | undefined; drawn: DrawnName | null }): string | undefined {
  const reserved = new Set(rules.reserved)
  const hasWords = rules.nick.street.length + rules.nick.job.length > 0
  if (hasWords && nickEligible(k, rules, o.kind, o.faction) && rng.chance(rules.nick.chance)) {
    const nick = drawNick(rng, rules, o.occupation, reserved)
    if (nick !== undefined) return nick
  }
  const d = o.drawn
  if (!d?.pool || d.given === undefined) return undefined
  const ah = o.entry?.call_ah
  if (o.kind === 'citizen' && d.pool.call_ah === true && ah !== undefined && ah > 0 && rng.chance(ah)) {
    const call = `阿${[...d.given].at(-1)!}`
    if (!reserved.has(call)) return call
  }
  const cf = d.pool.call_family
  if (cf && d.family !== undefined && o.faction !== undefined && cf.factions.includes(o.faction) && rng.chance(cf.chance)) return d.family
  return undefined
}
