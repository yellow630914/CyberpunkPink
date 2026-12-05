import type { RideUse } from '@engine/src/features/transit'
import type { DialogName } from '../stores/ui'

/**
 * 車上能做的事（UI 3.14 節）的畫面端入口對照：引擎的 rideUses 給一列一件（id、名字、做不到的原因、說明），
 * 這裡只決定「按下去開哪裡」。能不能做、花多久、說明的字都是引擎給的；不認得的 id 不顯示。
 */
export type RideEntry =
  | { type: 'step'; step: 'wait' | 'advance' | 'alight' }
  | { type: 'dest' }
  | { type: 'action'; kind: string }
  | { type: 'window' }
  | { type: 'dialog'; dialog: DialogName }

const DRAFTS: Record<string, RideEntry> = {
  'transit.wait': { type: 'step', step: 'wait' },
  'transit.advance': { type: 'step', step: 'advance' },
  'transit.alight': { type: 'step', step: 'alight' },
  'transit.dest': { type: 'dest' },
  'gear.sort': { type: 'dialog', dialog: 'bag' },
  'media.tapes': { type: 'dialog', dialog: 'cut' },
  'live.start': { type: 'dialog', dialog: 'live' },
  'director.window': { type: 'window' },
}

export function rideEntry(u: Pick<RideUse, 'id' | 'how' | 'kind'>): RideEntry | null {
  if (u.how === 'action') return u.kind ? { type: 'action', kind: u.kind } : null
  return DRAFTS[u.id] ?? null
}
