// L4 規則核心：生成一位留下來的人（M7-small-6；dev/adr/0061；DOWNTIME 4.1a「生成的雇主」）。
//
// 掛點 npc.spawn（core/state/hooks.ts）：功能要一位固定留著的生成 NPC 時問，管人的功能（npcs）回答。功能之間不 import，所以「生一個人」走這個掛點。
// 第一個用的人是打工（work）：job 寫 employer_role 的，第一次需要雇主時生一位，記在那份工作的狀態上，之後每次都回到他。
// 之後要「固定的一位生成人」的（店的店長、房東、債主……）照同一條路問，不必各自生人。
//
//   spawnNpc(k, state, { id, gen, seed, by })  回答（變更接在發問的報告上）；沒有人回答是 null
//   spawnGenProblems(gen, at)                  gen 的格式（發問的功能在內容載入時驗自己資料裡的 gen）
//
// gen 的寫法同事件 cast 的 gen（EVENTS 2.1；DATA 第 4 節），但**不分版本**：這個人只生一次、之後一直是他，所以 gender 只收一個性別或陣列，
// 不收 { default, masc, yuri }。被內容篩選關掉的性別照舊不生（npcs 的生成規則），全被關掉時當沒指定。

import type { ActorId, Change, GameState } from '../types'
import { GENDER_IDS, NPC_KIND_IDS } from '../types'
import type { HookBus, NpcSpawnAnswer, NpcSpawnQuery } from '../state/hooks'
import { MIN_AGE } from '../util/age'
import { clone, readGuard } from '../util/clone'
import { isRecord, isSafeInt } from '../util/sanitize'

/** 生成的人的 id 的格式（同內容的 id：小寫英文、數字與 _ . : -，最多 80 字）。 */
export const SPAWN_ID_PATTERN = /^[a-z0-9][a-z0-9_.:-]{0,79}$/
/** gen 認得的鍵。 */
export const SPAWN_GEN_KEYS = ['kind', 'faction', 'gender', 'occupation', 'wealth_min', 'age', 'name', 'district'] as const
/** 年齡的範圍（H5：最少 18；上限照 npc_rule.age.max 的預設，同事件 cast 的 gen）。 */
export const SPAWN_AGE: readonly [number, number] = [MIN_AGE, 75]
/** 財富的級數（NPC_SYSTEM 第 4 節：0～5）。 */
export const SPAWN_WEALTH_MAX = 5

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isGenderId = (v: unknown): boolean => typeof v === 'string' && (GENDER_IDS as readonly string[]).includes(v)

/** gen 的格式（不分版本的那一種）。at 是錯誤訊息的開頭（例：employer_role.gen）。 */
export function spawnGenProblems(gen: unknown, at: string): string[] {
  if (!isRecord(gen)) return [`${at} 要是 { ${SPAWN_GEN_KEYS.map((k) => `${k}?`).join(', ')} }`]
  const p: string[] = []
  for (const key of Object.keys(gen)) if (!(SPAWN_GEN_KEYS as readonly string[]).includes(key)) p.push(`${at}.${key}：沒有這個鍵（可以寫：${SPAWN_GEN_KEYS.join('、')}）`)
  if (gen.kind !== undefined && !(NPC_KIND_IDS as readonly unknown[]).includes(gen.kind)) p.push(`${at}.kind 要是 ${NPC_KIND_IDS.join('、')}（街坊、行者、職員）`)
  for (const key of ['faction', 'occupation', 'name', 'district'] as const) {
    if (gen[key] !== undefined && !isText(gen[key])) p.push(`${at}.${key} 要是不空的文字`)
  }
  const g = gen.gender
  if (g !== undefined) {
    if (isRecord(g)) p.push(`${at}.gender：這個人只生一次、不分版本，寫一個性別或性別的陣列（${GENDER_IDS.join('、')}），不寫 { default, masc, yuri }`)
    else if (!(isGenderId(g) || (Array.isArray(g) && g.length > 0 && g.every(isGenderId)))) p.push(`${at}.gender 要是性別（${GENDER_IDS.join('、')}）或它們的陣列`)
  }
  if (gen.wealth_min !== undefined && !(isSafeInt(gen.wealth_min) && gen.wealth_min >= 0 && gen.wealth_min <= SPAWN_WEALTH_MAX)) p.push(`${at}.wealth_min 要是 0～${SPAWN_WEALTH_MAX} 的整數`)
  const a = gen.age
  if (a !== undefined) {
    const inAge = (n: unknown): n is number => isSafeInt(n) && n >= SPAWN_AGE[0] && n <= SPAWN_AGE[1]
    const ok = inAge(a) || (Array.isArray(a) && a.length === 2 && inAge(a[0]) && inAge(a[1]) && a[0] <= a[1])
    if (!ok) p.push(`${at}.age 要是 ${SPAWN_AGE[0]}～${SPAWN_AGE[1]} 的整數，或 [最少, 最多]（所有人物都是成年人）`)
  }
  return p
}

/**
 * 問掛點 npc.spawn：照 gen 生一位留下來的人。回傳第一個回答（answer.actor 一定等於 q.id，changes 一定有那個 id 的 actor.add），沒有人回答是 null。
 * q.id 不合格式、已經是角色時直接回 null（不問）。回答的形狀不對丟錯，點名是誰（那是回答的功能的錯）。處理函式只讀（嚴格模式照樣檢查，同 itemBlock）。
 */
export function spawnNpc(k: { hooks: HookBus; strict?: boolean }, state: GameState, q: Omit<NpcSpawnQuery, 'state'>): NpcSpawnAnswer | null {
  if (!SPAWN_ID_PATTERN.test(q.id) || Object.hasOwn(state.actors, q.id)) return null
  const changed = k.strict ? readGuard(state) : null
  const answers = k.hooks.run('npc.spawn', { ...clone(q), state })
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`npc.spawn 的掛鉤直接改了狀態：${paths.join('、')}`)
  for (const { owner, result } of answers) {
    const r = result as Partial<NpcSpawnAnswer>
    const adds = (cs: unknown): cs is Change[] => Array.isArray(cs) && cs.some((c) => isRecord(c) && c.op === 'actor.add' && isRecord(c.actor) && c.actor.id === q.id)
    if (r.actor !== q.id || !adds(r.changes)) throw new Error(`npc.spawn（${owner}）回的格式不對：actor 要是 ${q.id}，changes 要有把他放進 state.actors 的 actor.add`)
    return { actor: q.id as ActorId, changes: clone(r.changes) }
  }
  return null
}
