// 預設美術（0kl）：使用者放進 repo 的預設立繪、地點背景與首頁圖，在這裡登記。
// 只有查表，沒有規則：哪個人有預設立繪、哪個地點用哪張背景、首頁從哪一組挑，都是這張表寫死的。
// 檔案放在 ui/public/art/（npc、bg、cover），路徑一律從 import.meta.env.BASE_URL 開頭；
// 清單是靜態的（不是執行時去探），沒有預設圖的人不會發出請求、不會 404。
// 玩家自己生的圖永遠優先：元件先看引擎圖庫有沒有圖，沒有才走這裡（components/image/PortraitFrame、PortraitAvatar）。
// 對照規則寫在 docs/art/ART_STYLE.md「預設美術的對照」一節。

const base = (): string => import.meta.env.BASE_URL

// ---- 預設立繪 ----

/** 有預設立繪的 NPC（pack 的 npc id；檔案 art/npc/<id>.webp）。這張表沒列到的人照舊顯示剪影。 */
export const NPC_ART: readonly string[] = [
  'npc_absolve', 'npc_abstain', 'npc_akari', 'npc_akatobi', 'npc_amber', 'npc_arashi', 'npc_atelier',
  'npc_avatar', 'npc_axie', 'npc_ayame', 'npc_baiwei', 'npc_camilla', 'npc_carmen', 'npc_che', 'npc_cheng',
  'npc_chihaya', 'npc_chitose', 'npc_cling', 'npc_comply', 'npc_contour', 'npc_curio', 'npc_dandelion',
  'npc_debbie_reed', 'npc_dolly', 'npc_dose', 'npc_echo', 'npc_elena_moretti', 'npc_eliza_varga',
  'npc_encore', 'npc_endless', 'npc_eunah', 'npc_ezekiel_hall', 'npc_fanworks', 'npc_fengfeng', 'npc_fluid',
  'npc_frost', 'npc_greta', 'npc_hale', 'npc_haruka', 'npc_hearthside', 'npc_hebo', 'npc_hikari',
  'npc_homemaker', 'npc_hongxiao', 'npc_jess', 'npc_jiugu', 'npc_jo', 'npc_jonah', 'npc_k',
  'npc_kate_walker', 'npc_kitsune', 'npc_kuga', 'npc_kuga_rei', 'npc_lenora', 'npc_lens', 'npc_lian',
  'npc_lounge', 'npc_lubo', 'npc_lulu', 'npc_maggie', 'npc_mara', 'npc_masatsugu', 'npc_mashiro',
  'npc_mentor', 'npc_min', 'npc_mio', 'npc_monroe', 'npc_morph', 'npc_murmur', 'npc_nagi', 'npc_nana',
  'npc_nora_sin', 'npc_nova', 'npc_oath', 'npc_odette', 'npc_outlaw', 'npc_paladin', 'npc_peachy_7',
  'npc_penny', 'npc_persona', 'npc_pudding', 'npc_purify', 'npc_rabbit', 'npc_ray', 'npc_reach', 'npc_rin',
  'npc_rival', 'npc_roam', 'npc_rosa', 'npc_runa', 'npc_saku', 'npc_sanmao', 'npc_saya', 'npc_selene_wu',
  'npc_sentinel', 'npc_servo', 'npc_shen_ke', 'npc_shen_tang', 'npc_shiori', 'npc_shizuka', 'npc_signet',
  'npc_sovereign', 'npc_spotlight', 'npc_sumire', 'npc_suzuran', 'npc_tether', 'npc_theo_mensah',
  'npc_threshold', 'npc_touka', 'npc_treat', 'npc_triage', 'npc_unison', 'npc_unit', 'npc_veteran',
  'npc_vivian_cole', 'npc_wildcard', 'npc_xiaomai', 'npc_yoi', 'npc_yuzu', 'npc_zenith', 'npc_zero',
]
const NPC_SET: ReadonlySet<string> = new Set(NPC_ART)

/** 這個 NPC 的預設立繪網址；沒有預設圖是 null（呼叫的元件照舊畫剪影） */
export function npcArtUrl(id: string | null | undefined): string | null {
  return id && NPC_SET.has(id) ? `${base()}art/npc/${id}.webp` : null
}

/**
 * 立繪主體要顯示哪一張：玩家自己生的圖（playerUrl）一律優先；沒有才輪到 NPC 的預設圖；主角（kind 不是 npc）沒有預設圖。
 * 回 null 表示都沒有（畫剪影或名字第一個字）。
 */
export function portraitSrc(subject: { kind: string; id: string }, playerUrl: string | null | undefined): string | null {
  if (playerUrl) return playerUrl
  return subject.kind === 'npc' ? npcArtUrl(subject.id) : null
}

// ---- 地點背景 ----

/** 背景圖的名字（檔案 art/bg/bg_<名字>.webp）。33 張，每張在下面的表至少用一次（測試守著）。 */
export const BG_NAMES: readonly string[] = [
  'banchi_street', 'city_panorama', 'colony_backstage', 'colony_mon', 'colony_specimen', 'colony_yuya', 'crown_towers',
  'glassshore_cliff', 'hive_atrium', 'hive_exterior', 'lightless_sea', 'net_atoll', 'net_avenue', 'net_harbor', 'net_isle',
  'net_reef', 'net_wall', 'net_wreck', 'oldport_containers', 'rustbelt_refinery', 'sakura_alley', 'sakura_avenue',
  'shop_eliza_books', 'shop_haitang_1f', 'shop_haitang_3f', 'shop_hanmu', 'shop_kuga_bench', 'shop_lian', 'shop_mara_truck',
  'shop_vivian_villa', 'shop_white_gloves', 'under_platform', 'wall_ferry',
]

export const bgUrl = (name: string): string => `${base()}art/bg/bg_${name}.webp`

/** 區的預設背景（街區沒有專屬圖時用） */
export const DISTRICT_BG: Readonly<Record<string, string>> = {
  hive: 'hive_exterior', // 蜂巢：外牆的廣告塔
  kabuki42: 'banchi_street', // 四十二番街：霓虹窄街（banchi＝番地）
  sakuramachi: 'sakura_avenue', // 櫻町：緋櫻劇場前的大路
  crown: 'crown_towers', // 冠冕區：玻璃帷幕的緋櫻塔
  oldport: 'oldport_containers', // 舊港：貨櫃疊起來的碼頭
  glass_shore: 'glassshore_cliff', // 玻璃岸：懸崖上的別墅與燈塔
  rustbelt: 'rustbelt_refinery', // 鏽帶：黑泉的精煉廠
  under: 'under_platform', // 地下層：停用的月台
  inner_sea: 'net_harbor', // 內海：登入艙（沒有專屬街區時）
}

/** 街區的專屬背景（蓋過區的預設） */
export const BLOCK_BG: Readonly<Record<string, string>> = {
  b_hive_atrium: 'hive_atrium', // 天井市場：阿蓮雜貨與桃子屋的天井
  b_sakuramachi_senbon: 'sakura_alley', // 千本通：和菓子老店、古書店、紅燈籠
  b_sakuramachi_dorms: 'sakura_alley', // 社宅群：同一條老街的巷子
  b_sakuramachi_shrine_hill: 'sakura_alley', // 神社坡：老街的延伸
  b_avenue_port: 'net_avenue', // 內海大街入口
  b_avenue_shops: 'net_avenue', // 商店街：SKIN 的櫥窗
  b_avenue_channel: 'net_avenue', // 頻道街：同一條大街
  b_isle_pier: 'net_isle', // 樂園島：迷宮館碼頭
  b_isle_stage: 'net_isle', // 舞台區：網內巨蛋
  b_isle_venues: 'net_isle', // 場館街
  b_reef_whalefall: 'net_reef', // 暗礁：鯨落的老攤
  b_reef_doujin: 'net_reef', // 暗礁：同人伺服器
  b_atoll_hizakura: 'net_atoll', // 企業環礁（九家企業的前台共用一張鳥瞰）
  b_atoll_starbelle: 'net_atoll',
  b_atoll_nectar: 'net_atoll',
  b_atoll_kaleido: 'net_atoll',
  b_atoll_nightingale: 'net_atoll',
  b_atoll_eden: 'net_atoll',
  b_atoll_kunlun: 'net_atoll',
  b_atoll_blackspring: 'net_atoll',
  b_atoll_netvigil: 'net_atoll',
}

/** 橋（街區 kind 是 bridge）、和查不到時用的全景 */
export const BRIDGE_BG = 'city_panorama'

/**
 * 中間人的店（設施的 npc；人在店裡的小地圖時用）：資料裡八家店各有一張。
 * 阿蓮雜貨、半夢（hanmu）、白手套、久我的長椅、海棠樓（1F）、製作人的別墅、瑪拉的卡車、探員的書店。
 */
export const SHOP_BG: Readonly<Record<string, string>> = {
  npc_lian: 'shop_lian', // 阿蓮雜貨（蜂巢）
  npc_monroe: 'shop_hanmu', // 半夢（四十二番街的人偶館，地圖 map_fac_p_hanmu）
  npc_chihaya: 'shop_white_gloves', // 白手套（櫻町，女僕公會）
  npc_kuga: 'shop_kuga_bench', // 久我的長椅（冠冕區空中花園）
  npc_lubo: 'shop_haitang_1f', // 海棠樓（舊港）：1F 茶座，2F 包廂也用它
  npc_vivian_cole: 'shop_vivian_villa', // 製作人的別墅（玻璃岸）
  npc_mara: 'shop_mara_truck', // 瑪拉的卡車（鏽帶薔薇驛）
  npc_eliza_varga: 'shop_eliza_books', // 探員的書店（地下層書店街）
}
/** 海棠樓有三層：3F 帳房有自己的圖（店的小地圖的 sheet id） */
export const SHEET_BG: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  npc_lubo: { f3: 'shop_haitang_3f' }, // 3F 帳房：算盤與帳本
}

/** 要地（site）的專屬背景；沒列的用所在區的預設 */
export const SITE_BG: Readonly<Record<string, string>> = {
  st_refinery: 'rustbelt_refinery', // 黑泉的精煉廠（正好是這一張）
  st_wreck: 'net_wreck', // 水下殘骸：沉船
}
/** 任務區域（area）的專屬背景；沒列的用所在區的預設 */
export const AREA_BG: Readonly<Record<string, string>> = {
  ar_container_maze: 'oldport_containers', // 貨櫃迷宮：貨櫃疊
}

/** 現實世界的地點：區、街區、街區種類、站的店（設施的 npc 與店的小地圖 sheet） */
export interface PlaceInput {
  district?: string | null
  block?: string | null
  blockKind?: string | null
  /** 人在店的小地圖裡時，那間設施的 npc；沒有或不在店裡是 null */
  shopNpc?: string | null
  /** 店的小地圖現在是哪一張（f1、f3…） */
  sheet?: string | null
}

/** 主畫面現在要鋪哪一張背景（名字）；什麼都對不上也有全景墊底，所以不會是 null */
export function placeBg(p: PlaceInput): string {
  if (p.shopNpc) {
    const sheet = p.sheet ? SHEET_BG[p.shopNpc]?.[p.sheet] : undefined
    const shop = sheet ?? SHOP_BG[p.shopNpc]
    if (shop) return shop
  }
  if (p.block && BLOCK_BG[p.block]) return BLOCK_BG[p.block]!
  if (p.blockKind === 'bridge') return BRIDGE_BG
  return (p.district ? DISTRICT_BG[p.district] : undefined) ?? BRIDGE_BG
}

/** 地點畫面（要地、任務區域）的背景 */
export function siteBg(i: { kind: 'site' | 'area'; id: string; district?: string | null }): string {
  const own = i.kind === 'site' ? SITE_BG[i.id] : AREA_BG[i.id]
  return own ?? (i.district ? DISTRICT_BG[i.district] : undefined) ?? BRIDGE_BG
}

// ---- 內海與牆外 ----

/** 子網的種類（netrunView 的 region.id）對背景 */
export const NET_REGION_BG: Readonly<Record<string, string>> = {
  atoll: 'net_atoll', // 企業環礁的員工區
  deep: 'lightless_sea', // 深海（海域與無燈海）
  maze: 'net_isle', // 迷宮館在樂園島上
  reef: 'net_reef', // 暗礁
  subnet: 'net_harbor', // 一般子網：登入艙
  wreck: 'net_wreck', // 沉船帶
}
/** 群落與渡口（colonyView 的 site＝net_site id）對背景 */
export const COLONY_BG: Readonly<Record<string, string>> = {
  ns_colony_relation: 'colony_mon', // 門町：山坡上一戶一戶的門
  ns_colony_sense: 'colony_yuya', // 湯屋街：燈籠與湯屋
  ns_colony_body: 'colony_specimen', // 標本館：義體與標本櫃
  ns_colony_look: 'colony_backstage', // 後台：化妝鏡與戲服
  ns_colony_abyss: 'lightless_sea', // 無燈海
  ns_wall_ferry: 'wall_ferry', // 渡口：牆邊的沙灘與棧橋
}
/** 牆外的頁（過礁、海域走完的三選一）：reef、deep；其餘（群落沒查到）用牆 */
export const OUTSIDE_BG: Readonly<Record<string, string>> = {
  reef: 'net_reef', // 過礁：暗礁
  deep: 'lightless_sea', // 海域：深海
}
export const WALL_BG = 'net_wall' // 牆外查不到時：粉紅色的牆與地平線

export const netBg = (regionId: string | null | undefined): string => (regionId ? NET_REGION_BG[regionId] : undefined) ?? 'net_harbor'
export const outsideBg = (where: string | null | undefined, colonySite: string | null | undefined): string =>
  (colonySite ? COLONY_BG[colonySite] : undefined) ?? (where ? OUTSIDE_BG[where] : undefined) ?? WALL_BG

// ---- 首頁 ----

/** 橫的螢幕（寬 >= 高）：街景加三張橫的主視覺（都是不帶標誌的版本，首頁自己有標題字） */
export const COVER_LANDSCAPE: readonly string[] = ['cover_title_main', 'cover_pc_maimai.clean', 'cover_pc_shiori.clean', 'cover_pc_yuzu.clean']
/** 直的螢幕（寬 < 高）：三張直的海報（不帶標誌） */
export const COVER_PORTRAIT: readonly string[] = ['cover_mb_akari.clean', 'cover_mb_jo.clean', 'cover_mb_mashiro.clean']

export const coverUrl = (name: string): string => `${base()}art/cover/${name}.webp`
/** 首頁的標題圖（霓虹貓臉＋Cyberpunk Pink＋緋夜城＋2069 · 自由市；原檔在 docs/art/title/） */
export const titleLogoUrl = (): string => `${base()}art/title/logo_horizontal.webp`

/** 首頁挑一張：寬 < 高是直的那一組，否則橫的；rnd 是 [0,1) 的亂數（測試可以傳固定的） */
export function pickCover(w: number, h: number, rnd: () => number = Math.random): string {
  const pool = w < h ? COVER_PORTRAIT : COVER_LANDSCAPE
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))]!
}
