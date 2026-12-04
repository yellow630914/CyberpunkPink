/**
 * 舊設施的 id → 它的設施種類（world.ts 的 typeOf 用它）。獨立一個沒有 import 的小檔，免得 world.ts 與 parts.ts、auction.ts 互相引用。
 * 天井市場的零件攤是同人社團的委託台（unreg_desk，parts.ts）；玻璃岸俱樂部街的「拍賣行『白槌』」是 auction（auction.ts）。
 */
export const PARTS_FACILITY_TYPE: Record<string, string> = { parts: 'fac_unreg_desk' }
export const AUCTION_FACILITY_TYPE: Record<string, string> = { auction: 'fac_auction' }

/** 機甲整備的設施（M6-ui-garage）：修車廠與真白的車廠是 shop（送修）、舊港的整備坑是 yard（領走殘骸）。設施種類的欄位 mech_service（W17） */
export const MECH_FACILITY_TYPE: Record<string, string> = { repair: 'fac_mech_shop', mashiro: 'fac_mech_shop', mechyard: 'fac_mech_yard' }

/** 牆報板（M6-ui-quest）：設施種類 fac_board 有 board: true（引擎 onBoard 讀它）；天井市場的「牆報板」指到這裡 */
export const BOARD_FACILITY_TYPE: Record<string, string> = { board: 'fac_board' }

/** 感官擂台（M7-deferred-entry）：倉庫區的「黑拳的報名處」（舊資料 id fight）是 arena；設施種類 fac_arena 的欄位 arena 在 world.ts（引擎 features/arena 讀它） */
export const ARENA_FACILITY_TYPE: Record<string, string> = { fight: 'fac_arena' }
