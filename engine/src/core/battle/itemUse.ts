// L5 戰鬥：道具在這個戰場的用法（item.use 的分層；0km-W12 G11、0km-FU2；dev/adr/0128）。現實、內海共用。
//
//   itemUseFor(content, entry, mode)  這件道具在這個戰場用的那一份（ItemUseDef）；這個戰場用不了是 undefined。
//     - use.meat、use.net 是那一層自己的用法（例：腳本的現實一半），寫了 effects 就整份蓋過 use 本身；
//     - 沒有這一層的分法，用 use 本身，照 use.modes 看包不包含這個戰場（沒寫 modes 是每個戰場都用）；
//     - use 本身沒有 ap（只寫了 { meat, net }）而這一層沒寫：這個戰場用不了。
//   戰場的層照 battle_mode 的 layer（modeOf）。
//
// 讀道具用法的功能（combat 的使用道具、netcombat 的腳本、gear 帶進戰鬥的快取格、cyberware 的藥泵）一律經這裡，不直接讀 use.ap、use.effects。
// 原本是 features/combat/items.ts 的 useOf，搬到核心讓功能之間共用（功能之間不互相 import）。

import type { ContentRegistry } from '../content/registry'
import type { ItemEntry, ItemUseDef } from '../content/kinds'
import { isRecord } from '../util/sanitize'
import { modeOf } from './rules'

/** 這件道具在這個戰場（battle_mode 的 id）的用法；用不了是 undefined。 */
export function itemUseFor(content: ContentRegistry, entry: Pick<ItemEntry, 'use'> | undefined, modeId: string): ItemUseDef | undefined {
  const raw = entry?.use as (Partial<ItemUseDef> & Record<string, unknown>) | undefined
  if (!isRecord(raw)) return undefined
  const layer = modeOf(content, modeId)?.layer
  const alt = layer ? raw[layer] : undefined
  if (isRecord(alt) && Array.isArray(alt.effects)) return alt as unknown as ItemUseDef
  if (typeof raw.ap !== 'number' || !Array.isArray(raw.effects)) return undefined
  if (raw.modes && !raw.modes.includes(modeId)) return undefined
  return raw as unknown as ItemUseDef
}

/** 這件道具的用法是不是只有分層（use 本身沒有 ap、target、effects）。讀 use 本身的舊程式碰到它要改經 itemUseFor。 */
export function itemUseLayered(entry: Pick<ItemEntry, 'use'> | undefined): boolean {
  const raw = entry?.use as Record<string, unknown> | undefined
  return isRecord(raw) && raw.ap === undefined && raw.target === undefined && raw.effects === undefined && (raw.meat !== undefined || raw.net !== undefined)
}
