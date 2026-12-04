// L6 功能 home：家裡的人站在格子上（dev/adr/0023 P12；dev/work/M6-people.md 丑 8；DOWNTIME 7.8～7.10 節）。
// 回答核心的 k.grid.peopleOn：人在家的地圖上（kind home、而且是自己開的實例、那一處是自己的家）時，回這個家這個時段在家的每一位：
// 住戶（留宿、同居、契約人：resident）、家務（staff）、訪客（visitor）。格子由 people.ts 的 personSpot 推導（白天在他那一間挑一格、晚上在床那一格），不存檔。
// uses 這一批不放：住戶管理留在側欄，具名的人的互動選單由 npcs 接。

import type { Kernel, Presence } from '../../core'
import { isHomeMapKind } from '../../core'
import { nowOf, OWNER, readHome, staffJob } from './model'
import type { Base } from './model'
import { personSpot, residentsOf, staffPersonId } from './people'

/** 住戶的種類對到畫面的 role。 */
const ROLE_OF = { lodger: 'resident', cohabit: 'resident', contract: 'resident' } as const

/** 這一處這個時段在家、而且站在 sheet 這一張圖上的人。 */
export function homePresence(k: Kernel, state: Parameters<typeof residentsOf>[1], base: Base, sheet: string): Presence[] {
  const nameOfNpc = (id: string): string => state.actors[id]?.name ?? id
  const out: Presence[] = []
  const put = (id: string, name: string, role: string): void => {
    const spot = personSpot(k, state, base, id)
    if (spot && spot.sheet === sheet) out.push({ id, name, at: spot.at, role })
  }
  for (const p of residentsOf(k, state, base)) if (p.fits) put(p.npc, nameOfNpc(p.npc), ROLE_OF[p.kind])
  for (const s of base.staff) {
    if (s.npc !== undefined) put(s.npc, nameOfNpc(s.npc), 'staff')
    else put(staffPersonId(s.id), staffJob(k, s.job)?.name ?? s.job, 'staff')
  }
  const now = nowOf(state)
  for (const v of base.visitors) if (v.until > now) put(v.npc, nameOfNpc(v.npc), 'visitor')
  return out
}

export function installHomePresence(k: Kernel): void {
  k.grid.peopleOn(OWNER, (ctx): Presence[] => {
    if (!isHomeMapKind(ctx.map.kind)) return []
    const info = (ctx.instance.ext as { home?: { base?: unknown } } | undefined)?.home
    const base = typeof info?.base === 'string' ? readHome(ctx.state).bases[info.base] : undefined
    if (!base || !base.home || ctx.instance.owner !== base.id) return []
    return homePresence(ctx.k as Kernel, ctx.state, base, ctx.at.sheet)
  })
}
