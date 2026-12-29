// 後門這一類的預備（prep.net.trace_start，scope 是 commission）什麼時候算用掉（v0.1.9 H1）。
// 接在手上的委託：預備時就說了是哪一件，綁在那一件上。任務線自己開的委託不在手上的清單裡，預備時沒有綁：
// 委託的第一段潛入（netrun.enter；後面的內海階段帶 prep_done，不再加）把進了網內的人還沒綁的那幾筆帶進去（stats.ts 的 traceStartOf），
// 同一份報告綁到這一件上；委託做完時綁在它上面的清掉。所以同一個後門不會給兩段用。撤退與失敗會回到進去之前，後門也跟著回來。

import type { ActorId, Change, GameState, Kernel, ReportDraft } from '../../core'
import { isRecord } from '../../core'
import { abilitiesOf } from './learn'
import { abilityEntry } from './outside'
import { OWNER } from './types'
import type { PreparedEntry } from './types'

type DoorKernel = Pick<Kernel, 'content'>

/** 這一筆預備是不是改委託那一趟追蹤度起始值的。 */
export const isDoor = (k: DoorKernel, p: PreparedEntry): boolean => p.scope === 'commission' && abilityEntry(k as Kernel, p.id)?.prep?.net?.trace_start !== undefined

/** 這幾個人的預備逐筆換過（換成 null 是拿掉），有變的人各一筆變更。 */
function rewrite(state: GameState, who: readonly ActorId[], f: (p: PreparedEntry) => PreparedEntry | null): Change[] {
  return who.flatMap((id): Change[] => {
    if (!state.actors[id]) return []
    const mine = abilitiesOf(state, id)
    const old = mine.prepared ?? []
    const prepared = old.flatMap((p) => f(p) ?? [])
    return prepared.length === old.length && prepared.every((p, i) => p === old[i]) ? [] : [{ op: 'actor.ext', id, key: 'abilities', value: { ...mine, prepared } }]
  })
}

/** 委託的第一段潛入開了：進網內的人還沒綁的後門綁在這一件上。 */
function bindDoors(k: Kernel, state: GameState, draft: ReportDraft): Change[] {
  const commission = k.activity.active(state).find((a) => a.kind === 'commission')?.id
  if (draft.action !== 'netrun.enter' || commission === undefined) return []
  // 這一趟的設定（features/netrun 的共用格式 ext.netrun.setup）：party 是進網內的人（沒寫是整隊），prep_done 是前面的內海階段已經加過
  const run = draft.changes.find((c) => c.op === 'ext' && c.key === 'netrun')?.value
  const setup = isRecord(run) && isRecord(run.setup) ? run.setup : {}
  if (setup.prep_done === true) return []
  const team = [...new Set([...(state.pc ? [state.pc] : []), ...state.party])]
  const inside = Array.isArray(setup.party) ? team.filter((id) => (setup.party as unknown[]).includes(id)) : team
  return rewrite(state, inside, (p) => (p.key === undefined && isDoor(k, p) ? { ...p, key: commission } : p))
}

export function registerDoor(k: Kernel): void {
  k.hooks.on('report.before', OWNER, ({ state, draft }) => {
    const changes = bindDoors(k, state, draft)
    return changes.length > 0 ? changes : undefined
  })
  // 做完的那一件用過的後門清掉：同一件委託再開一次（事件重複發的）不會又從 −15 起算
  k.hooks.on('activity.end', OWNER, ({ state, kind, id, outcome }) => {
    if (kind !== 'commission' || outcome !== 'done') return
    const changes = rewrite(state, Object.keys(state.actors), (p) => (p.key === id && isDoor(k, p) ? null : p))
    return changes.length > 0 ? { changes } : undefined
  })
}
