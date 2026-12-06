# 探針紀錄：正式世界開局的兩個阻斷 B1、B2（工單 PROBE-formal-block）

腳本：`engine/tests/probe/formal-block.probe.test.ts`；重新產生：`PROBE_OUT=<檔案> npx vitest run tests/probe/formal-block.probe.test.ts`。
情境：正式世界（`engine/packs/base/pack.json` 疊在規則包上）、嚴格模式、AI 關閉、種子 20261121；建角照 `tests/long/formal-full-game.test.ts` 的草稿。

## 摘要（人寫的；下面的表與逐步紀錄是腳本輸出）

- **B1**：七個出身開局 `transit.visited` 都是空的、都不站在站上，所以計程車與地鐵都被擋——這是規格寫的（DISTRICTS 1.2.1「去過的站才能搭」「要走到車站才能上車」），不是缺陷。**用走的出得去：六個出身（hive、corp、nomad、pleasure、oldport、sakura）沿街區的 `exits` 走 1～3 個街區就到站（6～48 分鐘），上車、下車之後 visited 有兩站，計程車叫得回來。**整局冒煙斷在這一步是因為 `formal-full-game.test.ts` 的 `moveAway` 只試計程車、先要求 visited 非空，沒有走路。真正出不去的只有 **under**：地下層 12 個街區自成一個連通分量，沒有任何出口通到地面（地面入口在資料裡只是不能走的 `landmark` 設施，LAYOUTS 說「由事件與 `from` 接起來」，包裡沒有接）。
- **B2**：八位中間人 × 每種可生成類型，`generateTrace` 每一次重抽的原因都是「沒有 fits 含 ct_type_X 的地圖可以放下這一件」（`gen.ts:924`）。根本原因：包裡 `special_map.fits` 全是短碼（`steal_data`、`rescue`……），而 `commission_type.id` 是 `ct_type_steal_data`……，`gen.ts:920` 用全字比對，19 種類型 0 種對得上；`enemy_pick`、規模、信譽、地點都沒有輪到。把 `fits` 在記憶體裡補上 `ct_type_` 前綴再跑（下面「B2 假設的修法」）：26 組 25 組成功，七個出身的看板都是 3 件可接。剩下一組（`ct_type_smear`）沒有任何地圖的 `fits` 列它。
- 對照示意世界：`testkit/world.ts` 的類型 id 是 `t_tw_hit`、地圖 `fits` 寫 `t_tw_hit`（全 id），所以示意世界看板有件；示意世界的新角色也不靠計程車，`tw_tower` 本身就有「塔下站」（`cityFlow` 用走的、`rideTo`）。

## B1：新角色出不了住處的街區

- 正式包的站：21 個（21 個 key），在 17 個街區；5 條線；規則表 `transit_rule` 在正式包：沒有（用核心包的預設：anywhere false）。

| 出身 | 開局街區 | 開局位置 | visited | 這個街區有站 | 站在站上 | taxiBlock（到最近的別區的站） | boardBlock（紅線） |
|---|---|---|---|---|---|---|---|
| hive | b_hive_tower4 | {"district":"hive","block":"b_hive_tower4","facility":"F1"} | [] | 無 | 否 | 你還沒去過冠冕中央站，浮空計程車只載你去去過的站。 | 你不在地鐵紅線的車站上，要走到車站才能上車。 |
| corp | b_hive_tower4 | {"district":"hive","block":"b_hive_tower4","facility":"F1"} | [] | 無 | 否 | 你還沒去過冠冕中央站，浮空計程車只載你去去過的站。 | 你不在地鐵紅線的車站上，要走到車站才能上車。 |
| nomad | b_oldport_container_city | {"district":"oldport","block":"b_oldport_container_city","facility":"F1"} | [] | 無 | 否 | 你還沒去過冠冕中央站，浮空計程車只載你去去過的站。 | 你不在地鐵紅線的車站上，要走到車站才能上車。 |
| pleasure | b_kabuki42_lower | {"district":"kabuki42","block":"b_kabuki42_lower","facility":"F9"} | [] | 有 | 否 | 你還沒去過冠冕中央站，浮空計程車只載你去去過的站。 | 你不在地鐵紅線的車站上，要走到車站才能上車。 |
| oldport | b_oldport_container_city | {"district":"oldport","block":"b_oldport_container_city","facility":"F1"} | [] | 無 | 否 | 你還沒去過冠冕中央站，浮空計程車只載你去去過的站。 | 你不在地鐵紅線的車站上，要走到車站才能上車。 |
| sakura | b_sakuramachi_senbon | {"district":"sakuramachi","block":"b_sakuramachi_senbon","facility":"F9"} | [] | 有 | 否 | 你還沒去過冠冕中央站，浮空計程車只載你去去過的站。 | 你不在地鐵紅線的車站上，要走到車站才能上車。 |
| under | b_under_platform_market | {"district":"under","block":"b_under_platform_market","facility":"F2"} | [] | 無 | 否 | 你還沒去過冠冕中央站，浮空計程車只載你去去過的站。 | 你不在地鐵紅線的車站上，要走到車站才能上車。 |

### hive（b_hive_tower4）走路出門

- 沿 exits 最近的站：1 個街區之後（b_hive_tower4→E1）
- b_hive_tower4 走出口 E1：2 份報告（grid.move、world.arrive）；現在在 b_hive_atrium
- 走了 2 份報告，到 b_hive_atrium；時間 {"day":1,"hour":8,"minute":0} → {"day":1,"hour":8,"minute":6}
- 在站上：b_hive_atrium:F9；位置 {"district":"hive","block":"b_hive_atrium","facility":"F9"}
- 搭車流程：上車 → 等車 → 坐一站 → 坐一站 → 坐一站 → 坐一站（之後處理了 1 件事件） → 下車
- 搭 tl_metro_red 到 b_crown_plaza:F10（b_crown_plaza）；visited = ["b_hive_atrium:F9","b_crown_plaza:F10"]
- 下車後叫計程車回 b_hive_atrium:F9：可以

### corp（b_hive_tower4）走路出門

- 沿 exits 最近的站：1 個街區之後（b_hive_tower4→E1）
- b_hive_tower4 走出口 E1：2 份報告（grid.move、world.arrive）；現在在 b_hive_atrium
- 走了 2 份報告，到 b_hive_atrium；時間 {"day":1,"hour":8,"minute":0} → {"day":1,"hour":8,"minute":6}
- 在站上：b_hive_atrium:F9；位置 {"district":"hive","block":"b_hive_atrium","facility":"F9"}
- 搭車流程：上車 → 等車 → 坐一站 → 坐一站 → 坐一站 → 坐一站（之後處理了 1 件事件） → 下車
- 搭 tl_metro_red 到 b_crown_plaza:F10（b_crown_plaza）；visited = ["b_hive_atrium:F9","b_crown_plaza:F10"]
- 下車後叫計程車回 b_hive_atrium:F9：可以

### nomad（b_oldport_container_city）走路出門

- 沿 exits 最近的站：3 個街區之後（b_oldport_container_city→E1；b_oldport_night_market→E2；br_oldport_boardwalk→E1）
- b_oldport_container_city 走出口 E1：2 份報告（grid.move、world.arrive）；現在在 b_oldport_night_market
- b_oldport_night_market 走出口 E2：2 份報告（grid.move、world.arrive）；現在在 br_oldport_boardwalk
- br_oldport_boardwalk 走出口 E1：2 份報告（grid.move、world.arrive）；現在在 b_oldport_pier
- 走了 6 份報告，到 b_oldport_pier；時間 {"day":1,"hour":8,"minute":0} → {"day":1,"hour":8,"minute":42}
- 在站上：b_oldport_pier:F8；位置 {"district":"oldport","block":"b_oldport_pier","facility":"F8"}
- 搭車流程：上車 → 等車 → 坐一站 → 坐一站（之後處理了 1 件事件） → 坐一站 → 下車
- 搭 tl_metro_sakura 到 b_crown_plaza:F11（b_crown_plaza）；visited = ["b_oldport_pier:F8","b_crown_plaza:F11"]
- 下車後叫計程車回 b_oldport_pier:F8：可以

### pleasure（b_kabuki42_lower）走路出門

- 住處街區本身就有站：b_kabuki42_lower:F8（tl_metro_red）
- 沿 exits 最近的站：2 個街區之後（b_kabuki42_lower→E1；b_kabuki42_mid_south→E1）
- b_kabuki42_lower 走出口 E1：2 份報告（grid.move、world.arrive）；現在在 b_kabuki42_mid_south
- b_kabuki42_mid_south 走出口 E1：2 份報告（grid.move、world.arrive）；現在在 b_kabuki42_mid_north
- 走了 4 份報告，到 b_kabuki42_mid_north；時間 {"day":1,"hour":8,"minute":0} → {"day":1,"hour":8,"minute":48}
- 在站上：b_kabuki42_mid_north:F9；位置 {"district":"kabuki42","block":"b_kabuki42_mid_north","facility":"F9"}
- 搭車流程：上車 → 等車 → 坐一站 → 坐一站 → 下車
- 搭 tl_metro_red 到 b_crown_plaza:F10（b_crown_plaza）；visited = ["b_kabuki42_mid_north:F9","b_crown_plaza:F10"]
- 下車後叫計程車回 b_kabuki42_mid_north:F9：可以

### oldport（b_oldport_container_city）走路出門

- 沿 exits 最近的站：3 個街區之後（b_oldport_container_city→E1；b_oldport_night_market→E2；br_oldport_boardwalk→E1）
- b_oldport_container_city 走出口 E1：2 份報告（grid.move、world.arrive）；現在在 b_oldport_night_market
- b_oldport_night_market 走出口 E2：2 份報告（grid.move、world.arrive）；現在在 br_oldport_boardwalk
- br_oldport_boardwalk 走出口 E1：2 份報告（grid.move、world.arrive）；現在在 b_oldport_pier
- 走了 6 份報告，到 b_oldport_pier；時間 {"day":1,"hour":8,"minute":0} → {"day":1,"hour":8,"minute":42}
- 在站上：b_oldport_pier:F8；位置 {"district":"oldport","block":"b_oldport_pier","facility":"F8"}
- 搭車流程：上車 → 等車 → 坐一站 → 坐一站（之後處理了 1 件事件） → 坐一站 → 下車
- 搭 tl_metro_sakura 到 b_crown_plaza:F11（b_crown_plaza）；visited = ["b_oldport_pier:F8","b_crown_plaza:F11"]
- 下車後叫計程車回 b_oldport_pier:F8：可以

### sakura（b_sakuramachi_senbon）走路出門

- 住處街區本身就有站：b_sakuramachi_senbon:F8（tl_metro_sakura）
- 沿 exits 最近的站：1 個街區之後（b_sakuramachi_senbon→E1）
- b_sakuramachi_senbon 走出口 E1：2 份報告（grid.move、world.arrive）；現在在 b_sakuramachi_theater
- 走了 2 份報告，到 b_sakuramachi_theater；時間 {"day":1,"hour":8,"minute":0} → {"day":1,"hour":8,"minute":18}
- 在站上：b_sakuramachi_theater:F12；位置 {"district":"sakuramachi","block":"b_sakuramachi_theater","facility":"F12"}
- 搭車流程：上車 → 等車 → 坐一站 → 下車
- 搭 tl_metro_sakura 到 b_crown_plaza:F11（b_crown_plaza）；visited = ["b_sakuramachi_theater:F12","b_crown_plaza:F11"]
- 下車後叫計程車回 b_sakuramachi_theater:F12：可以

### under（b_under_platform_market）走路出門

- **沿 exits 走不到任何有站的街區**。這個街區連得到的分量共 12 個街區：b_under_platform_market、br_under_catways、br_under_shaft_relay、b_under_drain_hall、b_under_relay、br_under_shaft_books、br_under_shaft_backbone、b_under_bookstreet、b_under_backbone、br_under_shaft_sanctum、br_under_tunnel、b_under_sanctum_front
- 分量外的哪些街區的 exits 指進這個分量：（沒有）

## B2：開局所有中間人的委託看板是 0 件

- 有登記玩法的面：meat、net、opinion；enemy_pick 單位來源：有；中間人 8 位；委託類型 19 種。

| 中間人 | 設定的類型數 | eligibleTypes | 看板（board） |
|---|---|---|---|
| fx_alian（出身 hive） | 3 | 3 | open=true offers=0 rep=0 |
| fx_alian（出身 corp） | 3 | 3 | open=true offers=0 rep=0 |
| fx_mara（出身 nomad） | 2 | 2 | open=true offers=0 rep=0 |
| fx_monroe（出身 pleasure） | 3 | 3 | open=true offers=0 rep=0 |
| fx_lubo（出身 oldport） | 3 | 3 | open=true offers=0 rep=0 |
| fx_chihaya（出身 sakura） | 3 | 3 | open=true offers=0 rep=0 |
| fx_bookshop（出身 under） | 5 | 5 | open=true offers=2 rep=0 |

### 失敗原因彙總（數字抹成 N）

- 16 次：沒有 fits 含 ct_type_escort 的地圖可以放下這一件。
- 12 次：沒有 fits 含 ct_type_steal_data 的地圖可以放下這一件。
- 8 次：沒有 fits 含 ct_type_rescue 的地圖可以放下這一件。
- 8 次：沒有 fits 含 ct_type_collect 的地圖可以放下這一件。
- 8 次：沒有 fits 含 ct_type_sabotage 的地圖可以放下這一件。
- 8 次：沒有 fits 含 ct_type_seize 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_poach 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_honeypot 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_promote 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_assassinate 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_smear 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_expose 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_firefight 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_erase 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_tamper 的地圖可以放下這一件。
- 4 次：沒有 fits 含 ct_type_mind 的地圖可以放下這一件。

### fx_alian（阿蓮；hive/b_hive_atrium）

- kinds：ct_type_collect、ct_type_rescue、ct_type_escort；eligibleTypes：ct_type_escort、ct_type_rescue、ct_type_collect
- 類型 ct_type_escort：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_escort 的地圖可以放下這一件。
- 類型 ct_type_rescue：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_rescue 的地圖可以放下這一件。
- 類型 ct_type_collect：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_collect 的地圖可以放下這一件。

### fx_monroe（夢露；kabuki42/b_kabuki42_mid_north）

- kinds：ct_type_honeypot、ct_type_poach、ct_type_rescue；eligibleTypes：ct_type_poach、ct_type_rescue、ct_type_honeypot
- 類型 ct_type_poach：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_poach 的地圖可以放下這一件。
- 類型 ct_type_rescue：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_rescue 的地圖可以放下這一件。
- 類型 ct_type_honeypot：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_honeypot 的地圖可以放下這一件。

### fx_chihaya（白鷺千早；sakuramachi/b_sakuramachi_theater）

- kinds：ct_type_escort、ct_type_steal_data、ct_type_promote；eligibleTypes：ct_type_escort、ct_type_steal_data、ct_type_promote
- 類型 ct_type_escort：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_escort 的地圖可以放下這一件。
- 類型 ct_type_steal_data：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_steal_data 的地圖可以放下這一件。
- 類型 ct_type_promote：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_promote 的地圖可以放下這一件。

### fx_kuga（久我課長；crown/b_crown_garden）

- kinds：ct_type_assassinate、ct_type_sabotage、ct_type_seize、ct_type_steal_data；eligibleTypes：ct_type_assassinate、ct_type_sabotage、ct_type_seize、ct_type_steal_data
- 類型 ct_type_assassinate：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_assassinate 的地圖可以放下這一件。
- 類型 ct_type_sabotage：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_sabotage 的地圖可以放下這一件。
- 類型 ct_type_seize：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_seize 的地圖可以放下這一件。
- 類型 ct_type_steal_data：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_steal_data 的地圖可以放下這一件。

### fx_lubo（陸伯；oldport/b_oldport_pier）

- kinds：ct_type_collect、ct_type_escort、ct_type_sabotage；eligibleTypes：ct_type_sabotage、ct_type_escort、ct_type_collect
- 類型 ct_type_sabotage：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_sabotage 的地圖可以放下這一件。
- 類型 ct_type_escort：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_escort 的地圖可以放下這一件。
- 類型 ct_type_collect：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_collect 的地圖可以放下這一件。

### fx_vivian（薇薇安·柯爾；glass_shore/b_glass_shore_villas）

- kinds：ct_type_expose、ct_type_smear、ct_type_firefight；eligibleTypes：ct_type_smear、ct_type_expose、ct_type_firefight
- 類型 ct_type_smear：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_smear 的地圖可以放下這一件。
- 類型 ct_type_expose：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_expose 的地圖可以放下這一件。
- 類型 ct_type_firefight：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_firefight 的地圖可以放下這一件。

### fx_mara（瑪拉；rustbelt/b_rustbelt_rose_station）

- kinds：ct_type_escort、ct_type_seize；eligibleTypes：ct_type_seize、ct_type_escort
- 類型 ct_type_seize：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_seize 的地圖可以放下這一件。
- 類型 ct_type_escort：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_escort 的地圖可以放下這一件。

### fx_bookshop（伊萊莎·瓦爾加；under/b_under_bookstreet）

- kinds：ct_type_steal_data、ct_type_erase、ct_type_tamper、ct_type_mind、ct_type_salvage；eligibleTypes：ct_type_steal_data、ct_type_erase、ct_type_tamper、ct_type_mind、ct_type_salvage
- 類型 ct_type_steal_data：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_steal_data 的地圖可以放下這一件。
- 類型 ct_type_erase：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_erase 的地圖可以放下這一件。
- 類型 ct_type_tamper：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_tamper 的地圖可以放下這一件。
- 類型 ct_type_mind：失敗，重抽 4 次；原因：沒有 fits 含 ct_type_mind 的地圖可以放下這一件。
- 類型 ct_type_salvage：**成功**，重抽 1 次；原因：OK

### enemy_pick 直接問（faction × grade × rank）

- 挑得到 246 格；挑不到 24 格
  - nightingale/1/minion：挑不到敵人：勢力 nightingale、等級 1、位階 雜兵（minion） 沒有符合的兵種（要是這個勢力的制式兵種、位階對、等級範圍含這一級或最接近）。
  - nightingale/2/minion：挑不到敵人：勢力 nightingale、等級 2、位階 雜兵（minion） 沒有符合的兵種（要是這個勢力的制式兵種、位階對、等級範圍含這一級或最接近）。
  - nightingale/3/minion：挑不到敵人：勢力 nightingale、等級 3、位階 雜兵（minion） 沒有符合的兵種（要是這個勢力的制式兵種、位階對、等級範圍含這一級或最接近）。

## B2 假設的修法（只在探針記憶體裡把 special_map.fits 每項補 `ct_type_` 前綴；不改包、不改 engine/src）

- 每個中間人 × 每種 eligible 類型（共 26 組）：成功 25 組
  - 失敗原因 4 次：沒有 fits 含 ct_type_smear 的地圖可以放下這一件。
- fx_alian / ct_type_escort：成功（重抽 1 次）
- fx_alian / ct_type_rescue：成功（重抽 1 次）
- fx_alian / ct_type_collect：成功（重抽 1 次）
- fx_monroe / ct_type_poach：成功（重抽 1 次）
- fx_monroe / ct_type_rescue：成功（重抽 1 次）
- fx_monroe / ct_type_honeypot：成功（重抽 1 次）
- fx_chihaya / ct_type_escort：成功（重抽 1 次）
- fx_chihaya / ct_type_steal_data：成功（重抽 1 次）
- fx_chihaya / ct_type_promote：成功（重抽 1 次）
- fx_kuga / ct_type_assassinate：成功（重抽 1 次）
- fx_kuga / ct_type_sabotage：成功（重抽 1 次）
- fx_kuga / ct_type_seize：成功（重抽 1 次）
- fx_kuga / ct_type_steal_data：成功（重抽 1 次）
- fx_lubo / ct_type_sabotage：成功（重抽 1 次）
- fx_lubo / ct_type_escort：成功（重抽 1 次）
- fx_lubo / ct_type_collect：成功（重抽 1 次）
- fx_vivian / ct_type_smear：失敗（重抽 4 次）：沒有 fits 含 ct_type_smear 的地圖可以放下這一件。
- fx_vivian / ct_type_expose：成功（重抽 1 次）
- fx_vivian / ct_type_firefight：成功（重抽 1 次）
- fx_mara / ct_type_seize：成功（重抽 1 次）
- fx_mara / ct_type_escort：成功（重抽 1 次）
- fx_bookshop / ct_type_steal_data：成功（重抽 1 次）
- fx_bookshop / ct_type_erase：成功（重抽 1 次）
- fx_bookshop / ct_type_tamper：成功（重抽 1 次）
- fx_bookshop / ct_type_mind：成功（重抽 1 次）
- fx_bookshop / ct_type_salvage：成功（重抽 1 次）

| 出身的中間人 | 看板件數（board.offers） | 可接（無 block） |
|---|---|---|
| fx_alian（hive） | 3 | 3 |
| fx_alian（corp） | 3 | 3 |
| fx_mara（nomad） | 3 | 3 |
| fx_monroe（pleasure） | 3 | 3 |
| fx_lubo（oldport） | 3 | 3 |
| fx_chihaya（sakura） | 3 | 3 |
| fx_bookshop（under） | 3 | 3 |

## 和規格不一致的地方

- **B1-under** 出身 under 的住處街區 b_under_platform_market 所在的連通分量（12 個街區）沒有任何出口通到分量外，也沒有站；規格（docs/world/DISTRICTS.md 第 10 節「它在冠冕區、四十二番街、櫻町、蜂巢、舊港的底下各有數個入口，彼此相連」）要地下層與地面相連。
- **B2** 開局七個出身的中間人看板全是 0 件（under 的伊萊莎只有 salvage 一種生得出來）：每個類型的生成都卡在「沒有 fits 含 ct_type_X 的地圖可以放下這一件」。規格（dev/work/M2-commission-gen.md「每天三件」、`gen.ts:78` OFFERS_PER_DAY；dev/work/M2-commission-gen.md 第 23 行「地圖從 `fits` 含這個類型的模板裡抽」；docs/systems/DATA.md 9.3 節樣本 `fits: ["steal_data", …]` 與 1890 行類型 id 是 `ct_type_<x>`）兩邊的寫法合不起來：包裡 132 張 special_map 的 `fits` 全是不帶前綴的短碼（19 種類型 0 種對得上），引擎 `features/fixer/gen.ts:920` 用 `m.fits.includes(type.id)` 全字比對。
- **B2-b** `ct_type_smear` 沒有任何 special_map 的 `fits` 列它（補前綴之後仍失敗）；規格 docs/content/COMMISSION_TEMPLATES.md 的抹黑模板「常抽的地圖：俱樂部、旅館、辦公樓層、宅邸、片場」，這五張圖的 `fits` 沒有 smear。
