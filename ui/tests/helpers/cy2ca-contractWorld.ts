// 0cy 2C-a：契約畫面測試的情境（正式世界；取代示意包的「主角是契約人／持約人」開局）。
// 開局是一般的正式開局（gapsWorld 的 startGame），再用引擎自己的函式把契約放進狀態：
// 契約人那一面用引擎的效果 contract_sign、order；持約人那一面用 holdPlan（名冊與認識也是引擎的 meetChanges、joinChanges）。
import { effectCtx } from '@engine/src'
import type { Change, Game } from '@engine/src'
import { holdPlan } from '@engine/src/features/contract'
import { meetChanges } from '@engine/src/features/npcs'
import { joinChanges } from '@engine/src/features/roster'
import { expect } from 'vitest'
import type { Eng } from './gapsWorld'
import { oracle } from './gapsWorld'

type Rec = Record<string, unknown>
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** 持約人那一面的對象：正式世界的露露（蜂巢東側餐館的老闆娘） */
export const HOLDER_NPC = 'npc_lulu'
/** 可以請教的人：四號塔的樓長何伯（技能由測試放進狀態當前提） */
export const TEACHER_NPC = 'npc_hebo'
/** 契約人那一面：差事的地點（刀巷）、工作的地點（開局站的四號塔）、持約人的據點（上城段） */
export const ERRAND_BLOCK = 'b_kabuki42_knife_alley'
export const WORK_BLOCK = 'b_hive_tower4'
export const EDEN_BLOCK = 'b_kabuki42_upper'

const commit = (e: Eng, changes: Change[]): void => {
  expect(e.commit({ summary: '擺情境', changes })).toBeNull()
}

/** 主角是契約人：欠了伊甸園一筆債（C$24,000），債務契約，佇列三條指令（差事要去刀巷、工作在四號塔、回報不指定地點）。 */
export function setBound(e: Eng): void {
  const g: Game = oracle(e)
  const pc = g.state.pc!
  const sim = clone(g.state)
  const out: Change[] = []
  const run = (effects: Rec[]): void => {
    const ctx = effectCtx(g.k, sim, { source: 'builtin', actor: pc })
    expect(g.k.effects.validate(effects as never, ctx)).toEqual([])
    const res = g.k.effects.resolve(effects as never, ctx)
    expect(res.errors).toEqual([])
    out.push(...res.changes)
    g.k.changes.applyAll(sim, res.changes)
  }
  run([{
    kind: 'contract_sign', type: 'debt', debt: 24000, orders: ['errand', 'work', 'serve', 'report'], report_weekday: 0,
    holder: { kind: 'eden', name: '伊甸園', faction: 'eden', place: { district: 'kabuki42', block: EDEN_BLOCK } },
    rules: [{ kind: 'curfew', value: '02:00' }, { kind: 'dress', value: '頸環不准拿下來' }],
  }])
  run([{ kind: 'order', order_kind: 'errand', place: { district: 'kabuki42', block: ERRAND_BLOCK }, hours: 24 }])
  run([{ kind: 'order', order_kind: 'work', place: { district: 'hive', block: WORK_BLOCK }, hours: 12 }])
  run([{ kind: 'order', order_kind: 'report', hours: 72 }])
  // 開局擺的情境不另外發「你簽了契約」的通知
  commit(e, out.map((c) => (c.op === 'ext' && c.key === 'contract' ? { ...c, value: { ...(c.value as Rec), notes: [] } } : c)) as Change[])
}

/** 主角是持約人：買下了持約對象的債（債務契約，剩 C$6,000）；她先認識、親密度 45、進名冊，再由 holdPlan 建契約。 */
export function setHolder(e: Eng, npc: string = HOLDER_NPC): void {
  const g: Game = oracle(e)
  const sim = clone(g.state)
  const out: Change[] = []
  const apply = (changes: Change[]): void => {
    out.push(...changes)
    g.k.changes.applyAll(sim, changes)
  }
  apply(meetChanges(g.k, sim, npc))
  apply([{ op: 'meter', kind: 'affinity', key: npc, set: 45 }])
  apply(joinChanges(g.k, sim, npc, { pay: 'share', fixed: true }))
  const plan = holdPlan(g.k, sim, sim.pc!, { npc, type: 'debt', debt: 6000, origin: '你在拍賣會上買下了她的債' })
  expect(plan).not.toBeNull()
  apply(plan!.changes.map((c) => (c.op === 'ext' && c.key === 'contract' ? { ...c, value: { ...(c.value as Rec), notes: [] } } : c)))
  commit(e, out)
}
