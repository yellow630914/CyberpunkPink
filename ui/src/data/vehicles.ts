/**
 * M7 載具工單前的暫留（裁決 12）：載具還沒有搬進引擎，目錄、買賣價與修理報價（carRepairQuote）都在介面；M7 開引擎工單之後整份搬走。
 * 載具（ITEMS 第 14 節、CRAFTING 第 15 節）。載具在修車廠買。機甲的整備已經搬進引擎（features/mech），這裡只剩載具的目錄。
 * 價格照 14.3 節的公式：載具價 = 載具基準 × 牌子係數；二手 ×0.65。
 */
export interface VehicleDef {
  id: string; name: string; brand: string; kind: '機車' | '汽車' | '浮空車'; grade: 1 | 2 | 3; seats: string; cargo: number; cover: number; call: number
  leg: string; chase: string; trait: string; price: number; used?: number; upkeep: number; flying?: boolean
}
export const VEHICLES: VehicleDef[] = [
  { id: 'veh_street', name: '街車', brand: '無牌', kind: '機車', grade: 1, seats: '2', cargo: 2, cover: 30, call: 1, leg: '8 分鐘', chase: '+0', trait: '蜂巢與舊港滿街都是。好停，鑽得進巷子；被偷的機率也最高。', price: 3040, used: 1980, upkeep: 40 },
  { id: 'veh_yozakura', name: '夜櫻 II', brand: '緋櫻', kind: '機車', grade: 2, seats: '2', cargo: 2, cover: 35, call: 1, leg: '5 分鐘', chase: '+2', trait: '四缸的重機。授權鎖：沒解鎖的車只發得動登記的車主。騎著它進櫻町，表演與威嚇 +1。', price: 11250, upkeep: 40 },
  { id: 'veh_roar', name: '咆哮 II', brand: '無宿改', kind: '機車', grade: 2, seats: '2', cargo: 1, cover: 40, call: 1, leg: '5 分鐘', chase: '+3', trait: '叫進場的那一回合可以撞敵方第 1 格的人；沒有義臂的人追逐的加值只有 +1。', price: 7500, upkeep: 40 },
  { id: 'veh_sedan', name: '二手轎車', brand: '無牌', kind: '汽車', grade: 1, seats: '4', cargo: 8, cover: 45, call: 2, leg: '10 分鐘', chase: '+0', trait: '什麼都普通，就是編隊的那一台。後車廂關起來，臨檢要開箱才看得到。', price: 12000, used: 7800, upkeep: 100 },
  { id: 'veh_mule', name: '騾子 II', brand: '星旗', kind: '汽車', grade: 2, seats: '2＋車斗 4', cargo: 16, cover: 60, call: 2, leg: '10 分鐘', chase: '+0', trait: '軍用皮卡，車斗載得下一具摺起來的機甲；沒有電子零件，駭不了。', price: 27000, upkeep: 100 },
  { id: 'veh_rover', name: '改裝車 II', brand: '無牌（野薔薇改）', kind: '汽車', grade: 2, seats: '4', cargo: 10, cover: 55, call: 2, leg: '9 分鐘', chase: '+1（鏽帶與荒地 +3）', trait: '暗格：載貨裡有 4 是暗格，臨檢與掃描找不到。開得出城。通常沒有登記。', price: 24000, upkeep: 100 },
  { id: 'veh_cloud', name: '雲梭 II', brand: '織女', kind: '浮空車', grade: 2, seats: '4', cargo: 6, cover: 40, call: 2, leg: '4 分鐘（任意兩個降落點）', chase: '+3（空中）', trait: '會飛：從一個降落點直接飛到另一個；不進舊港與鏽帶深處，下不了地下層。起降都記在航管上。', price: 108000, upkeep: 300, flying: true },
]
export const vehicleById = (id: string) => VEHICLES.find(v => v.id === id)


/** 載具被打爛（15.6 節）：拖車 200；修理費目錄價的 15%，修車廠一天；自己修半價、兩天，機械 DC 10 ＋ 級 × 2 */
export function carRepairQuote(v: { price: number; grade: number }, self: boolean) {
  return { tow: 200, money: Math.round(v.price * 0.15 * (self ? 0.5 : 1)), days: self ? 2 : 1, dc: 10 + v.grade * 2 }
}
