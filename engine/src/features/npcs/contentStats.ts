// L6 功能 npcs：固定人物的屬性與基本功照內容寫（NPCS 第 15 節），舊存檔補上（fix-v017 F1；CORE_RULES 6.3 節）。
//
// 以前內容沒有寫，變成角色的固定人物六項屬性都是 10、基本功是空的。內容有寫的人變成角色時立記號 actor.ext.content_stats（buildActor）；
// 讀檔（save.loaded）時沒有記號的補一次，立記號，之後讀檔不再動。跳過：主角、內容沒有寫的人、玩家的世界包寫的人；戰鬥中不補，下次讀檔再補。
//
// 合併（玩家已經花的不弄丟）：
//   屬性    內容的值＋存檔裡比 10 多的（換義體加的），最高 ATTR_TOP（內容本來就更高的照內容）；有一項低於 10 的不是從預設長出來的，屬性整組不動。
//   基本功  取高的那一個；玩家用歷練點升過、內容本來就給的那幾級，歷練點退回他身上。高過內容的照留。
//   生命    現在的生命加上體格多出來的 × 2（上限本來就讀體格），受的傷不變；倒下的（0）不動，其餘最少 1。

import type { Actor, AttrId, Change, GameState, Kernel } from '../../core'
import { ATTR_IDS, clone, isRecord, isSafeInt } from '../../core'
import type { NpcEntry } from './model'
import { NPC_KIND, readNpcs } from './model'

/** 記號：這個人的屬性與基本功已經照內容寫過。 */
export const STATS_MARK = 'content_stats'
const OLD_ATTR = 10
const ATTR_TOP = 18
/** 內容 ability_rule 沒寫時，升一級基本功每級要的歷練點（features/abilities 的預設）。 */
const XP_PER_LEVEL = 10

/** 這個人的內容寫了屬性或基本功。 */
export function hasContentStats(k: Pick<Kernel, 'content'>, id: string): boolean {
  const e = k.content.hasKind(NPC_KIND) ? k.content.get<NpcEntry>(NPC_KIND, id) : undefined
  return !!e && (isRecord(e.attrs) || isRecord(e.skills))
}

function xpPerLevel(k: Pick<Kernel, 'content'>): number {
  const n = k.content.hasKind('ability_rule') ? k.content.get<{ id: string; skill_xp_per_level?: unknown }>('ability_rule', 'default')?.skill_xp_per_level : undefined
  return isSafeInt(n) && n >= 1 ? n : XP_PER_LEVEL
}

function attrChanges(state: GameState, a: Actor, want: Record<string, unknown>): Change[] {
  if (ATTR_IDS.some((x) => a.attrs[x] < OLD_ATTR)) return []
  const next = { ...a.attrs }
  for (const x of ATTR_IDS) {
    const base = isSafeInt(want[x]) ? want[x] : OLD_ATTR
    next[x] = Math.max(base, Math.min(ATTR_TOP, base + a.attrs[x] - OLD_ATTR))
  }
  const out: Change[] = ATTR_IDS.filter((x) => next[x] !== a.attrs[x]).map((attr: AttrId) => ({ op: 'npcs.life.attr', npc: a.id, attr, delta: next[attr] - a.attrs[attr] }))
  // 人物資料上的變動（換義體時整組記下）跟著改，不然讀的人看到兩套
  if (readNpcs(state).over[a.id]?.attrs) out.push({ op: 'npcs.patch', npc: a.id, patch: { attrs: next } })
  const hp = a.hp > 0 ? Math.max(1, a.hp + 2 * (next.body - a.attrs.body)) - a.hp : 0
  if (hp !== 0) out.push({ op: 'actor.track', id: a.id, track: 'hp', delta: hp })
  return out
}

function skillChanges(k: Pick<Kernel, 'content'>, a: Actor, want: Record<string, unknown>): Change[] {
  const out: Change[] = []
  let back = 0
  const reached: string[] = []
  for (const [skill, v] of Object.entries(want)) {
    if (!isSafeInt(v) || v <= 0) continue
    const now = a.skills[skill] ?? 0
    const same = Math.min(now, v)
    back += (same * (same + 1) / 2) * xpPerLevel(k)
    if (v > now) { out.push({ op: 'actor.skill', id: a.id, skill, delta: v - now }); reached.push(skill) }
  }
  const mine = a.ext.abilities
  if (!isRecord(mine)) return out
  // 上到一半、要升的那一級已經有了的課拿掉
  const lessons = isRecord(mine.lessons) ? Object.fromEntries(Object.entries(mine.lessons).filter(([s, x]) => !(reached.includes(s) && isRecord(x) && typeof x.level === 'number' && x.level <= (want[s] as number)))) : undefined
  const fewer = lessons !== undefined && Object.keys(lessons).length < Object.keys(mine.lessons as object).length
  if (back === 0 && !fewer) return out
  const { lessons: _old, ...rest } = clone(mine) as Record<string, unknown>
  out.push({ op: 'actor.ext', id: a.id, key: 'abilities', value: { ...rest, xp: (typeof mine.xp === 'number' ? mine.xp : 0) + back, ...(lessons && Object.keys(lessons).length > 0 ? { lessons } : {}) } })
  return out
}

/** 舊存檔的補值（掛 save.loaded）。 */
export function repairContentStats(k: Pick<Kernel, 'content'>, state: GameState): Change[] | undefined {
  if (state.battle || !k.content.hasKind(NPC_KIND)) return undefined
  const mine = new Set((state.packs ?? []).map((p) => p.id))
  const out: Change[] = []
  for (const a of Object.values(state.actors)) {
    if (a.id === state.pc || a.ext[STATS_MARK] === true || !hasContentStats(k, a.id)) continue
    const from = k.content.originOf(NPC_KIND, a.id)
    if (from !== undefined && mine.has(from)) continue
    const e = k.content.get<NpcEntry>(NPC_KIND, a.id)!
    if (isRecord(e.attrs)) out.push(...attrChanges(state, a, e.attrs))
    if (isRecord(e.skills)) out.push(...skillChanges(k, a, e.skills))
    out.push({ op: 'actor.ext', id: a.id, key: STATS_MARK, value: true })
  }
  return out.length > 0 ? out : undefined
}
