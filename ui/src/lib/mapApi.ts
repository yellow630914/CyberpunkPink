import { useEngine } from '../stores/engine'
import type { RegionView } from '@engine/src/features/world'
import type { NetworkView, RouteAnswer } from '@engine/src/features/transit'

/**
 * 區域地圖與城市地圖要的三個引擎查詢（0dt）。引擎在 features/world 的 regionView、features/transit 的 networkView 與 routeBetween（唯讀）；
 * store（stores/engine.ts）接上之前，這裡讀不到，畫面退回舊的清單（CityMap）與一句說明，不丟例外。
 * 要加在 store 的三個函式（照 world.graph 的樣子，`void state.value` 之後呼叫引擎）：
 *   world.region(district?)    → regionView(game.k, game.state, district)
 *   transit.network()          → networkView(game.k, game.state)
 *   transit.route(from, to)    → routeBetween(game.k, game.state, from, to)
 */
export interface MapApi {
  region: ((district?: string) => RegionView | null) | null
  network: (() => NetworkView) | null
  route: ((from: string, to: string) => RouteAnswer) | null
}

export function useMapApi(): MapApi {
  const e = useEngine() as unknown as { world: { region?: MapApi['region'] }; transit: { network?: MapApi['network']; route?: MapApi['route'] } }
  return { region: e.world.region ?? null, network: e.transit.network ?? null, route: e.transit.route ?? null }
}
