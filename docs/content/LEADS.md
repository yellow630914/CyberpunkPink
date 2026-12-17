# 線索

> 上層：[SERIES](../systems/SERIES.md) 第 5 節（線索、線索池、怎麼得知）。資料格式：[DATA](../systems/DATA.md) 第 19 節（`lead`、`lead_rule`）。轉換器：`tools/import/leads.py`（讀這一份，寫進 `lead`；出處寫在 `tools/import/out/lead.src.json`）。L4 的內容。所有登場角色都是成年人。

**資料列由 0cs-2C 填**。這一份現在只有表頭與寫法（0cs-2B）；表上沒有列時轉換器輸出空的 `lead.json`。

## 1. 怎麼讀

- **一列一條線索**。欄位名就是 [DATA](../systems/DATA.md) 19.1 節 `lead` 的欄位；寫了才有，**沒寫（`—`）的欄不補預設**（引擎自己的預設看 DATA 19.1）。
- **種類 `kind`**（必填）收束成三種：`event`（線索事件：不該在那裡的人、小委託、流動攤販都寫成一件事件；`event` 欄寫事件 id，那件事件的 `triggers` 要有 `lead`）、`stash`（藏東西：走到就拿到；`effects` 必填）、`info`（只是知道：得知時就套 `effects`；`effects` 必填）。
- **`hint`**（必填）：玩家得知時看到的一句，最多 60 字。**`name`**（必填）：這一條的名字（編輯器與檢查工具用）。
- **`effects`、`requires`、`on_known`、`on_found`、`on_expire`**：反引號包起來的 JSON（`effects`、`on_*` 是效果的陣列，寫法照 [EVENTS](../systems/EVENTS.md) 2.4 節；`requires` 是一個條件物件，寫法照 EVENTS 2.2 節）。效果 `clue` 的 `lead` 要指到這一份（或系列）寫了的線索。
- **`block`、`cell`**：`where` 的街區 id 與格子 `[x, y]`；區看節。沒寫 `cell` 時引擎在那一區（或那一塊）照固定亂數挑一格。
- **`source`**：預設的得知管道，`board`、`fixer`、`ask`、`informant`、`bridge`、`scout`、`event` 其中一個。**`expires`**：得知後幾天過期（整數）。**`weight`**：隨機池的權重（數字）。**`truth`**：給系列與檢查工具看的一句真相（玩家看不到）。**`tags`**：內容篩選的標籤（反引號、頓號分隔）。
- **隨機線索**（第 2 節）：一區一節，節標題寫區 id（「（`hive`）」）。這一節的每一列轉換器都寫 `where.district` 為節的區、`random: true`（寫在節標題與這一句裡，不重複寫成欄）。
- **系列的線索**（第 3 節）：不進隨機池，所以不寫 `random`；`series` 欄寫系列 id，`district` 欄選填。這一節歸 0cs-3。
- 轉換器的檢查：id 要 `l_` 開頭、不重複；`kind`、`hint`、`name` 必填；`kind: event` 要有 `event` 且那件事件查得到、`triggers` 有 `lead`；`stash`、`info` 要有 `effects`；`block` 查得到而且屬於那一區；`source` 在上面那七個之中。格式錯的整筆放著（`unresolved`，不猜、不補）。轉換器不篩字詞、不改寫（最高準則）。

## 2. 隨機線索

每區 6 條（4 條 `event`、2 條 `stash`；2C 照 [0cs-2 工單](../../dev/work/0cs-2-leads.md)）。

### 蜂巢（`hive`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `l_hive_gacha_stall` | 天井的義體扭蛋機 | event | 天井市場角落多了一台手推的扭蛋機，攤主說裡面是真的義體零件。 | `ev_st_hive_gacha_stall` | — | `b_hive_atrium` | — | — | — | — | — | — | — | — | — | — |
| `l_hive_diner_last` | 露露餐館的最後一個月 | event | 露露餐館收到催繳單，老闆說這個月月底就要收店。 | `ev_st_hive_diner` | — | `b_hive_east` | — | — | — | — | — | — | — | — | — | — |
| `l_hive_pink_leak` | 四號塔的粉紅色漏水 | event | 四號塔的走廊夜裡滲下粉紅色的水，樓上那戶敲了沒人應。 | `ev_st_hive_pink_leak` | — | `b_hive_tower4` | — | — | — | — | — | — | — | — | — | — |
| `l_hive_nose_art` | 機鼻上缺一張臉 | event | 孤星連車庫的後門夜裡開著，裡面有一架機頭在等人畫臉。 | `ev_st_hive_nose_art` | — | `b_hive_east` | — | — | — | — | — | — | — | — | — | — |
| `l_hive_wall_cash` | 牆縫裡的現金 | stash | 四號塔後巷的牆縫裡，有人塞過一張現金晶片。 | — | `[{"kind": "cash", "amount": 60}]` | `b_hive_tower4` | — | — | — | — | — | — | — | — | — | — |
| `l_hive_market_crate` | 市場角落的小箱子 | stash | 天井市場有個沒人認領的小箱子，裡面是急救用品。 | — | `[{"kind": "item", "id": "it_medgel_1", "qty": 1}]` | `b_hive_atrium` | — | — | — | — | — | — | — | — | — | — |
| `l_hive_tower_nine` | 九號塔的巡檢 | info | 九號塔的門每隔幾週會在夜裡開一次，有人進去巡檢。 | — | `[{"kind": "memory", "text": "九號塔的門每隔幾週會在夜裡開一次，有人進去巡檢。"}]` | — | — | 出勤紀錄每四週一筆「九號塔巡檢」（NPCS 佐伯遙的秘密）。 | — | — | — | — | — | — | — | — |

### 四十二番街（`kabuki42`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `l_k42_tape_booth` | 帶子街的試聽間 | event | 帶子街的攤販說剛剪好一捲新帶，先聽再付。 | `ev_st_42_tape_booth` | — | `b_kabuki42_mid_south` | — | — | — | — | — | — | — | — | — | — |
| `l_k42_clinic_tout` | 刀巷的拉客 | event | 刀巷的灰色診所門口有人拉客，說義體是退下來的，封條還在。 | `ev_st_42_clinic_tout` | — | `b_kabuki42_knife_alley` | — | — | — | — | — | — | — | — | — | — |
| `l_k42_eden_chase` | 赤腳的人偶 | event | 夜裡有個手腕扣著伊甸園識別環的人偶，從巷口跑出來。 | `ev_st_42_eden_chase` | — | `b_kabuki42_mid_south` | — | — | — | — | — | — | — | — | — | — |
| `l_k42_hotel_raid` | 旅館坡的查房 | event | 旅館坡夜裡有市警一間一間敲門查房。 | `ev_st_42_hotel_raid` | — | `b_kabuki42_hotel_slope` | — | — | — | — | — | — | — | — | — | — |
| `l_k42_vending_cash` | 販賣機底下的現金 | stash | 下城段的販賣機底下，有人掉了一張現金晶片。 | — | `[{"kind": "cash", "amount": 80}]` | `b_kabuki42_lower` | — | — | — | — | — | — | — | — | — | — |
| `l_k42_alley_lockpick` | 刀巷的工具袋 | stash | 刀巷的垃圾桶旁邊，丟著一袋沒人要的開鎖工具。 | — | `[{"kind": "item", "id": "tool_lockpick_set_1", "qty": 1}]` | `b_kabuki42_knife_alley` | — | — | — | — | — | — | — | — | — | — |
| `l_k42_perf_recall_list` | 下一季的回收名單 | info | 琉璃宮五樓的主管喝多了，說起下一季要續約與要「回收」的人偶名單。 | — | `[{"kind": "memory", "text": "琉璃宮五樓的主管喝多了，說起下一季要續約與要「回收」的人偶名單。"}]` | `b_kabuki42_upper` | — | 名單上的名字與日期（QUESTS pth_performer 3a；名媛「第零號面具」）。 | — | — | — | — | — | — | — | — |

### 櫻町（`sakuramachi`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `l_sakura_handshake` | 握手會的隊伍 | event | 劇場通的握手會排到地鐵口，有個人的螢光棒比別人粗一圈。 | `ev_st_sakura_handshake` | — | `b_sakuramachi_theater` | — | — | — | — | — | — | — | — | — | — |
| `l_sakura_lost_doll` | 跟著人走的機娘 | event | 電器街有具家政機娘跟著路人走，說她的導航壞了。 | `ev_st_sakura_lost_doll` | — | `b_sakuramachi_denki` | — | — | — | — | — | — | — | — | — | — |
| `l_sakura_guard_brawl` | 散場後的推擠 | event | 劇場通散場後，兩支親衛隊會在巨型螢幕底下推擠。 | `ev_st_sakura_guard_brawl` | — | `b_sakuramachi_theater` | — | — | — | — | — | — | — | — | — | — |
| `l_sakura_vending` | 販賣機前的社員 | event | 社宅群的販賣機廣場夜裡有社員倒在機器前。 | `ev_st_sakura_vending_overload` | — | `b_sakuramachi_dorms` | — | — | — | — | — | — | — | — | — | — |
| `l_sakura_taiyaki_cash` | 鯛魚燒店後面的現金 | stash | 千本通的鯛魚燒店後面，有人掉了一張現金晶片。 | — | `[{"kind": "cash", "amount": 70}]` | `b_sakuramachi_senbon` | — | — | — | — | — | — | — | — | — | — |
| `l_sakura_shrine_pack` | 神社坡的雜訊包 | stash | 神社坡的石階上，放著一包沒拆的雜訊包。 | — | `[{"kind": "item", "id": "it_noise_pack", "qty": 1}]` | `b_sakuramachi_shrine_hill` | — | — | — | — | — | — | — | — | — | — |

### 冠冕區（`crown`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `l_crown_scan_gate` | 掃橋閘門的黃燈 | event | 中央廣場的掃橋閘門，輪到的人有時會從綠燈跳成黃燈。 | `ev_st_crown_scan_gate` | — | `b_crown_plaza` | — | — | — | — | — | — | — | — | — | — |
| `l_crown_service_note` | 清潔工的紙條 | event | 服務層的員工食堂，有清潔工會往人的口袋塞一張折成四折的紙條。 | `ev_st_crown_service_note` | — | `b_crown_service` | — | — | — | — | — | — | — | — | — | — |
| `l_crown_sphere_face` | 球體上的臉 | event | 夜裡的中央廣場，萬華鏡的球體會閃過路人的臉，不到一秒。 | `ev_st_crown_sphere_face` | — | `b_crown_plaza` | — | — | — | — | — | — | — | — | — | — |
| `l_crown_angel_night` | 空中花園的救護車 | event | 夜裡空中花園有救護浮空車降下來，擔架要人搭手。 | `ev_st_crown_angel_night` | — | `b_crown_garden` | — | — | — | — | — | — | — | — | — | — |
| `l_crown_shore_cash` | 長椅縫裡的現金 | stash | 濱海的長椅縫裡卡著一張現金晶片。 | — | `[{"kind": "cash", "amount": 120}]` | `b_crown_shore` | — | — | — | — | — | — | — | — | — | — |
| `l_crown_garden_meal` | 長椅上的食物 | stash | 空中花園的長椅上，留著一份沒動過的真的食物。 | — | `[{"kind": "item", "id": "it_real_food", "qty": 1}]` | `b_crown_garden` | — | — | — | — | — | — | — | — | — | — |

### 舊港（`oldport`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `l_port_salvage` | 彈坑灣撈上來的東西 | event | 魚市盡頭有人把彈坑灣撈上來的東西攤在帆布上，一件一件賣。 | `ev_st_port_salvage` | — | `b_oldport_crater_bay` | — | — | — | — | — | — | — | — | — | — |
| `l_port_arbitration` | 海棠樓前的吵架 | event | 海棠樓門口有兩個漁工為了一張網吵架，要找外人作證。 | `ev_st_port_arbitration` | — | `b_oldport_pier` | — | — | — | — | — | — | — | — | — | — |
| `l_port_market_raid` | 夜市的哨聲 | event | 夜市碼頭夜裡有人吹哨，攤販趕著把貨捲進帆布。 | `ev_st_port_market_raid` | — | `b_oldport_night_market` | — | — | — | — | — | — | — | — | — | — |
| `l_port_knocking` | 貨櫃裡的敲打聲 | event | 貨櫃城最底層有個貨櫃被焊了鐵條，裡面三短三長三短地敲。 | `ev_st_port_knocking` | — | `b_oldport_container_city` | — | — | — | — | — | — | — | — | — | — |
| `l_port_warehouse_cash` | 貨櫃縫裡的現金 | stash | 倉庫區的貨櫃縫裡，塞著一張現金晶片。 | — | `[{"kind": "cash", "amount": 50}]` | `b_oldport_warehouse` | — | — | — | — | — | — | — | — | — | — |
| `l_port_pier_coolant` | 纜樁旁的冷卻劑 | stash | 碼頭的纜樁旁，有人忘了一罐冷卻劑。 | — | `[{"kind": "item", "id": "it_coolant_1", "qty": 1}]` | `b_oldport_pier` | — | — | — | — | — | — | — | — | — | — |

### 玻璃岸（`glass_shore`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `l_glass_auction_preview` | 白槌的預展 | event | 白槌的預展廳開著門，第三號拍品的年份對不上。 | `ev_st_glass_auction_preview` | — | `b_glass_shore_club_street` | — | — | — | — | — | — | — | — | — | — |
| `l_glass_polite_guard` | 客氣的保全 | event | 別墅區白天有私人保全客氣地攔人問話。 | `ev_st_glass_polite_guard` | — | `b_glass_shore_villas` | — | — | — | — | — | — | — | — | — | — |
| `l_glass_black_rose` | 林蔭道的黑玫瑰 | event | 別墅區的林蔭道夜裡放著一朵黑玫瑰，往廢教堂的方向每隔十步一片花瓣。 | `ev_st_glass_black_rose` | — | `b_glass_shore_villas` | — | — | — | — | — | — | — | — | — | — |
| `l_glass_beach_waker` | 海灘上醒來的人 | event | 遊艇碼頭的海灘夜裡有人赤著腳醒來，不知道自己在哪。 | `ev_st_glass_beach_waker` | — | `b_glass_shore_marina` | — | — | — | — | — | — | — | — | — | — |
| `l_glass_marina_cash` | 棧板縫裡的現金 | stash | 遊艇碼頭的棧板縫裡，卡著一張現金晶片。 | — | `[{"kind": "cash", "amount": 150}]` | `b_glass_shore_marina` | — | — | — | — | — | — | — | — | — | — |
| `l_glass_club_smoke` | 俱樂部街的煙霧彈 | stash | 俱樂部街的垃圾桶旁，有人丟了一顆沒用過的煙霧彈。 | — | `[{"kind": "item", "id": "it_smoke_1", "qty": 1}]` | `b_glass_shore_club_street` | — | — | — | — | — | — | — | — | — | — |

### 鏽帶（`rustbelt`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `l_rust_preacher` | 傳教所門口的人 | event | 廠前鎮傳教所門口有素體教徒攔路，問人晚上睡得好不好。 | `ev_st_rust_preacher` | — | `b_rustbelt_factory_town` | — | — | — | — | — | — | — | — | — | — |
| `l_rust_boneyard_scale` | 骨場的磅秤站 | event | 骨場門口的磅秤站有人收零件，挖到的東西照重量算。 | `ev_st_rust_boneyard_scale` | — | `b_rustbelt_boneyard` | — | — | — | — | — | — | — | — | — | — |
| `l_rust_field_runner` | 田裡亂晃的手電筒 | event | 夜裡燃料作物的田裡有人被巡邏無人機追著跑。 | `ev_st_rust_field_runner` | — | `b_rustbelt_factory_town` | — | — | — | — | — | — | — | — | — | — |
| `l_rust_mech_lights` | 機甲墳場的同步燈 | event | 夜裡機甲墳場有具機甲的同步燈在閃，會對路過的人發握手請求。 | `ev_st_rust_mech_lights` | — | `b_rustbelt_mech_graveyard` | — | — | — | — | — | — | — | — | — | — |
| `l_rust_gate_cash` | 路肩上的現金 | stash | 東門外的路肩上，有人掉了一張現金晶片。 | — | `[{"kind": "cash", "amount": 80}]` | `b_rustbelt_east_gate` | — | — | — | — | — | — | — | — | — | — |
| `l_rust_station_box` | 薔薇驛的零件盒 | stash | 薔薇驛的月台下，塞著一個沒標籤的零件盒。 | — | `[{"kind": "item", "id": "part_standard_actuator_200", "qty": 1}]` | `b_rustbelt_rose_station` | — | — | — | — | — | — | — | — | — | — |

### 地下層（`under`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `l_under_barter` | 月台市的零件 | event | 月台市有修理匠把拆下來的零件擺出來，只收現金晶片或一個人情。 | `ev_st_under_barter` | — | `b_under_platform_market` | — | — | — | — | — | — | — | — | — | — |
| `l_under_netvigil_hurt` | 書店街轉角的人 | event | 書店街轉角有個貞網局的人受了傷，不想讓人知道。 | `ev_st_under_netvigil_hurt` | — | `b_under_bookstreet` | — | — | — | — | — | — | — | — | — | — |
| `l_under_wedding` | 月台上的婚禮 | event | 月台市的廢車廂掛滿紙花，有人在找證婚人。 | `ev_st_under_wedding` | — | `b_under_platform_market` | — | — | — | — | — | — | — | — | — | — |
| `l_under_flood` | 水位標變紅 | event | 排水大廳的水位標跳到紅色時，流民會抱著東西往高處跑。 | `ev_st_under_flood` | — | `b_under_drain_hall` | — | — | — | — | — | `{"kind": "district_state", "state": "flood"}` | — | — | — | — |
| `l_under_relay_cash` | 電纜槽裡的現金 | stash | 轉播站外的電纜槽裡，塞著一張現金晶片。 | — | `[{"kind": "cash", "amount": 40}]` | `b_under_relay` | — | — | — | — | — | — | — | — | — | — |
| `l_under_backbone_lamp` | 維修梯下的頭燈 | stash | 骨幹的維修梯下，有人留了一盞頭燈。 | — | `[{"kind": "item", "id": "it_headlamp", "qty": 1}]` | `b_under_backbone` | — | — | — | — | — | — | — | — | — | — |
| `l_under_radio_names` | 轉播站的深夜節目 | info | 轉播站的深夜節目每晚一個一個唸著失散者的名字。 | — | `[{"kind": "memory", "text": "轉播站的深夜節目每晚一個一個唸著名字，你家人的名字唸過一次。"}]` | — | — | 轉播站的深夜節目唸名字（DISTRICTS 地下層豎井那一列）。 | — | — | — | — | — | — | — | — |

## 3. 系列的線索

歸 0cs-3（總指揮決定：八個委託系列的 `l_*` 線索由 0cs-3C 從 [COMMISSION_TEMPLATES](COMMISSION_TEMPLATES.md)「委託系列的範例」的線索表轉進這一張，`leads.py` 照舊讀；`series.py` 不寫線索，只檢查成員線索的 `series`、`tags`）。**資料列由 0cs-3C 填**，寫法：

- `kind` 一律 `info`；若那條線索指向事件就用 `event`（`event` 欄寫事件 id；注意 `leads.py` 排在 `series.py` 之前，所以不能指到系列自己的事件）。`info` 要 `effects`（得知時套的效果；表上沒寫的由 0cs-3C 補）。
- **`info` 的 `effects`（0cs-3C 定）**：一筆 `memory`，`text` 抄那條線索的 `hint`（和第 2 節 `info` 那一列同一個寫法：`[{"kind": "memory", "text": "<hint>"}]`）；真正的後續（旗標）寫在 `on_known`、`on_expire`。系列的線索要靠系列成員的效果 `clue { lead }` 揭開（委託的 `on_done`／`on_fail`、事件的選項結果），沒有人揭開就永遠不會得知。
- `name` 取表內短標籤；沒有就用 `hint` 的前半句；再沒有用 id。`hint` 照表的「提示」欄（最多 60 字）。
- `series` 欄寫系列 id（有 `series` 的線索不進隨機池）；系列的 `tags` 也寫進這裡的 `tags` 欄；過期寫 `expires`（天）、`on_expire`；`truth` 寫表的「真假」欄。

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `district` | `block` | `cell` | `truth` | `source` | `expires` | `series` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `l_drone_nest` | 無人機晚上停在哪 | info | 收租無人機每天凌晨飛回東側某棟塔的屋頂充電 | — | `[{"kind": "memory", "text": "收租無人機每天凌晨飛回東側某棟塔的屋頂充電"}]` | hive | b_hive_atrium | — | 半真：塔是對的，但屋頂上還有孤星連的狙擊位 | board | 5 | iou | `{"kind": "any", "of": [{"kind": "flag", "key": "s:iou:collect_done"}, {"kind": "flag", "key": "s:iou:neighbor_helped"}]}` | `[{"kind": "flag", "key": "s:iou:nest_known", "value": true}]` | — | `[{"kind": "flag", "key": "s:iou:nest_lost", "value": true}]` | `iou` |
| `l_chip_stall` | 晶片被賣去哪了 | info | 她的晶片被一個攤商買走了，三天內會被拷成帶子賣出去 | — | `[{"kind": "memory", "text": "她的晶片被一個攤商買走了，三天內會被拷成帶子賣出去"}]` | kabuki42 | — | — | 真 | fixer | 3 | chip_locker | `{"kind": "flag", "key": "s:chip_locker:escape_failed"}` | `[{"kind": "flag", "key": "s:chip_locker:stall_known", "value": true}]` | — | `[{"kind": "flag", "key": "s:chip_locker:chip_lost", "value": true}]` | — |
| `l_stalker` | 跟著她的人 | info | 跟著她的人每天散場後會去西棟的一間潛艙店 | — | `[{"kind": "memory", "text": "跟著她的人每天散場後會去西棟的一間潛艙店"}]` | sakuramachi | b_sakuramachi_senbon | — | 半真：人是對的，但他不是一個人，同擔裡有三個人輪流跟 | ask | 4 | offstage | `{"kind": "flag", "key": "s:offstage:escort_done"}` | `[{"kind": "flag", "key": "s:offstage:stalker_known", "value": true}]` | — | — | — |
| `l_real_owner` | 那份紀錄是誰的 | info | 會議紀錄是久我上面那位部長的，裡面記著他怎麼把外包的人當成耗材 | — | `[{"kind": "memory", "text": "會議紀錄是久我上面那位部長的，裡面記著他怎麼把外包的人當成耗材"}]` | crown | b_crown_service | — | 真 | scout | 7 | photocopy | `{"kind": "flag", "key": "s:photocopy:copy_done"}` | `[{"kind": "flag", "key": "s:photocopy:owner_known", "value": true}]` | — | — | — |
| `l_engineer` | 想說話的工程師 | info | 寫排行參數的工程師想離開，她今晚在一艘遊艇上等人接 | — | `[{"kind": "memory", "text": "寫排行參數的工程師想離開，她今晚在一艘遊艇上等人接"}]` | glass_shore | b_glass_shore_marina | — | 真 | informant | 2 | filter | `{"kind": "any", "of": [{"kind": "flag", "key": "s:filter:tape_failed"}, {"kind": "flag", "key": "s:filter:data_failed"}]}` | `[{"kind": "flag", "key": "s:filter:engineer_known", "value": true}]` | — | `[{"kind": "flag", "key": "s:filter:engineer_gone", "value": true}]` | — |
| `l_clinic` | 他在哪一間裝橋 | info | 一個說話帶著鏽帶口音的年輕人問過刀巷哪一間最便宜，手術排在後天晚上 | — | `[{"kind": "memory", "text": "一個說話帶著鏽帶口音的年輕人問過刀巷哪一間最便宜，手術排在後天晚上"}]` | kabuki42 | — | — | 真 | ask | 2 | empty_truck | `{"kind": "flag", "key": "s:empty_truck:runaway_known"}` | `[{"kind": "flag", "key": "s:empty_truck:clinic_known", "value": true}]` | — | — | — |
| `l_node` | 座標 | info | 箱子裡是一串座標，指向排水大廳底下一個沒有接上夜鶯的機房 | — | `[{"kind": "memory", "text": "箱子裡是一串座標，指向排水大廳底下一個沒有接上夜鶯的機房"}]` | under | — | — | 真 | event | — | orphan_node | `{"kind": "flag", "key": "s:orphan_node:salvage_done"}` | `[{"kind": "flag", "key": "s:orphan_node:node_known", "value": true}]` | — | — | `牆` |
| `l_original` | 本人去了哪 | info | 衣架上原本的主人被萬華鏡關在旅館坡的一間房裡，等新的她上線就會被換掉橋 | — | `[{"kind": "memory", "text": "衣架上原本的主人被萬華鏡關在旅館坡的一間房裡，等新的她上線就會被換掉橋"}]` | kabuki42 | b_kabuki42_hotel_slope | — | 真 | event | 3 | understudy | `{"kind": "flag", "key": "s:understudy:return_mask"}` | `[{"kind": "flag", "key": "s:understudy:original_known", "value": true}]` | — | `[{"kind": "flag", "key": "s:understudy:original_lost", "value": true}]` | `rogue:Ａ子`、`tendency:角色扮演` |
