/**
 * 設施的圖示（0du）：跟著設施種類（facility_type 的 id）走，一種一張（icons-sprite.svg 的 ic-fac_*）；
 * 個別設施在街區資料寫的 `icon` 蓋過種類的圖示（block.facilities[標記].icon）。
 * 這是顯示對照，不是規則：種類換圖只改這張表；匯入的世界包有自己新增的種類時沒有圖示（不畫，不報錯）。
 * 區域地圖（RegionMap）與街區格子地圖共用。
 */
export const FACILITY_ICON: Readonly<Record<string, string>> = {
  convenience_store: 'ic-fac_conv', market_stall: 'ic-fac_market', pharmacy: 'ic-fac_pharmacy', gun_shop: 'ic-fac_gunshop', cyber_shop: 'ic-fac_cybershop',
  electronics_row: 'ic-fac_electro', apparel_shop: 'ic-fac_clothes', maker_direct: 'ic-fac_flagship', fan_stall: 'ic-fac_doujin', black_market: 'ic-fac_blackmarket',
  bone_yard: 'ic-fac_scrapyard', cold_storage: 'ic-fac_coldstore', tape_street: 'ic-fac_tapes', gacha_hall: 'ic-fac_gacha', furniture_store: 'ic-fac_furniture',
  platform_market: 'ic-fac_barter', adult_shop: 'ic-fac_doll', skin_shop: 'ic-fac_clothes', pawn_shop: 'ic-fac_pawn',
  gas_garage: 'ic-fac_gas', used_car_lot: 'ic-fac_usedcar', vehicle_mod_shop: 'ic-fac_modshop', mech_yard: 'ic-fac_garage', construct_store: 'ic-fac_construct', clam_stall: 'ic-fac_clam',
  clinic: 'ic-fac_clinic', tuning_clinic: 'ic-fac_clinic', sanatorium: 'ic-fac_clinic', aid_clinic: 'ic-fac_clinic', clinic_unlicensed: 'ic-fac_clinic', clinic_black: 'ic-fac_clinic', mission: 'ic-fac_shrine',
  pod_shop: 'ic-fac_netcafe', hotel: 'ic-fac_hotel', bathhouse: 'ic-fac_bath', diner: 'ic-fac_food', club_bar: 'ic-fac_bar', doll_house: 'ic-fac_doll', maid_cafe: 'ic-fac_maid',
  studio: 'ic-fac_studio', theater: 'ic-fac_theater', basement: 'ic-fac_theater', livehouse: 'ic-fac_theater', casino: 'ic-fac_casino', arena: 'ic-fac_arena',
  fixer_shop: 'ic-fac_fixer', notice_board: 'ic-fac_board', police_station: 'ic-fac_police', training_site: 'ic-fac_training',
  transit_stop: 'ic-fac_stop', cash_exchange: 'ic-fac_exchange', shrine: 'ic-fac_shrine', landmark: 'ic-fac_landmark', workplace: 'ic-fac_work',
}

/** 線種的車站圖示（交通站點在街區資料沒寫 icon 時，區域地圖與線別卡用線種挑） */
export const LINE_KIND_ICON: Readonly<Record<string, string>> = { metro: 'ic-fac_metro', light_rail: 'ic-fac_metro', bus: 'ic-fac_bus', ferry: 'ic-fac_ferry' }

/** 一間設施的圖示：自己寫的 icon 優先，沒有看種類，種類沒有圖示是 undefined。 */
export function facilityIcon(type: string | undefined, override?: string): string | undefined {
  return override && override !== '' ? override : type ? FACILITY_ICON[type] : undefined
}
