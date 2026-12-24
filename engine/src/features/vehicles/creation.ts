// L6 功能 vehicles 的建角（fix-decisions D2；CHARACTER 2.3 節「開局的車」；DATA 第 2 節）。
//
// 出身的選填欄位 start_vehicle（載具 id）：掛點 creation.step（features/creation 宣告；這裡只認名字與格式，不 import）的 gear 那一步回答，
// 提交時主角就有這一台，總覽列在「身上已經有的」。沒寫的出身不送。

import type { Change, GameState, Kernel, OriginEntry } from '../../core'
import { VEHICLE_KIND, vehicleEntry } from './model'

interface Payload { state: GameState; draft: { origin?: string }; step: string }
interface Answer { took: number[]; changes: Change[]; owned: Array<{ id: string; name: string; category: string; qty: number; from: 'kit' }> }
type OriginWithCar = OriginEntry & { start_vehicle?: unknown }

export function answerCreation(k: Pick<Kernel, 'content'>, p: Payload): Answer | undefined {
  if (p.step !== 'gear' || p.draft.origin === undefined || !k.content.hasKind(VEHICLE_KIND)) return undefined
  const id = k.content.get<OriginWithCar>('origin', p.draft.origin)?.start_vehicle
  const v = typeof id === 'string' ? vehicleEntry(k, id) : undefined
  if (!v) return undefined
  return {
    took: [], changes: [{ op: 'vehicle.add', id: v.id, since: p.state.time.day }],
    owned: [{ id: v.id, name: v.name, category: 'vehicle', qty: 1, from: 'kit' }],
  }
}

/** 內容檢查（ready）：start_vehicle 要是查得到的載具。 */
export function originVehicleProblems(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind('origin')) return []
  return k.content.list<OriginWithCar>('origin')
    .filter((o) => o.start_vehicle !== undefined && !(typeof o.start_vehicle === 'string' && k.content.has(VEHICLE_KIND, o.start_vehicle)))
    .map((o) => `origin/${o.id}：start_vehicle 要是載具的 id，查不到 ${String(o.start_vehicle)}`)
}
