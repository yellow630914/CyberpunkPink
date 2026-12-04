# M7-data-rules（第 30 張）

- 交給：cpp-data
- 目標：把 M7 新增的「載具、世界書、崑崙骨架」三批資料照規格原樣轉寫成正式資料，每批註明出處；規格沒寫的值列出來回報，不猜。
- 規格出處：
  - 載具：ITEMS 14.3（型號表、價格公式、改裝一段）、DATA 7.6（四種內容的欄位與預設）、dev/work/M7-vehicles.md「新的格式與鍵」、DECISIONS「M7 開工前的裁決」Q11 與「第二批裁決」第 1、2 條、M7-plan 第 9 節 Q16。
  - 車店與設施：SITES 薔薇驛一列與 16.1 節「加油站與修車廠」、DATA 7.6 `vehicle_shop`（`id` 就是設施種類的 id）。
  - 野薔薇的改裝折扣：QUESTS「到哪算哪」結局表「走一趟」（`rg_roam_end_ride`）、QUESTS 野薔薇「一家人」（`fc_rose_end_family`）、STORY_QUESTS 野薔薇一列（改裝費 ×0.8）。
  - 世界書：PROMPTS 9.1～9.6、13.1；WORLD 第 1、3 節、LIFE 5.5（燒蜜醇與車）；欄位表 `engine/data/schemas/lore_entry.json`。
  - 崑崙骨架：ITEMS 14.2「御劍」一列、14.1「回灌」、CRAFTING 15.2（器靈訂閱）、M7-plan 第 9 節 Q13（暫照建議 (a)）。
- 相依：第 5 張 M7-vehicles（功能與驗證：`engine/src/features/vehicles`）、第 22 張 M7-lore（`engine/src/features/lore`）；骨架用 M6 的 `engine/src/features/mech`。三張都已提交。
- 可以改的路徑：
  - `engine/data/world/vehicles.json`、`vehicle_mods.json`、`vehicle_shops.json`、`lore_entries.json`、`mech_frames.json`（新檔）
  - `engine/data/rules/vehicle_rules.json`（新檔）、`engine/data/rules/facility_types.json`（加兩種設施：二手車行、載具改裝）
  - `engine/data/index.ts`（import、`CORE_CONTENT`、`BASE_KINDS`、`SOURCES_M7_RULES`、`PROVISIONAL_M7_RULES`）
  - 設計書同步：ITEMS 14.3、SITES 16.1、DATA 7.6、QUESTS／STORY_QUESTS 的暫定標記、DECISIONS 一筆。
  - 驗收測試：`engine/tests/pending/M7-data-rules.test.ts`，全過後搬到 `engine/tests/data/M7-data-rules.test.ts`（import 的相對路徑不變）。
- 不可以做的事：不改 `engine/src/**`；不改平衡（數值照規格抄，規格沒寫的記成暫定）；不加任何內容檢查或詞表；人物一律成年人、不寫血腥與懷孕。

## 要做的

1. **載具**（`vehicle`，`data/world/vehicles.json`）：ITEMS 14.3 表的七款，II～III 級的各寫一筆（`vh_<款>_<級>`），共 12 筆；牌子 id 照 ITEMS 1.2（無牌 `generic`、緋櫻 `hizakura`、無宿改 `chrome`、星旗 `starbelle`、織女 `orihime`；改裝車照表寫「無牌」）；`price`、`trip_min`、`cargo`、`cover_hp`、`seats` 照表；`mech_carry` 不寫（用預設）；`traits` 只放表上「特性」欄的字（`{ note }`）。
2. **二手車行賣的同款**（暫定）：表上沒有二手的數字，所以照一條機械的算法另寫三筆（夜櫻、咆哮、騾子的二手版，`vh_<款>_used`）：級 1、價 ＝ 同款 II 級買價 × 0.6 捨入到 10、`trip_min` ＋ 2、`cover_hp` − 5、`cargo` 與牌子與類同 II 級。算法與三筆都標暫定、列給使用者。
3. **改裝**（`vehicle_mod`，`data/world/vehicle_mods.json`）：用欄位表 `vehicle_mod.json` 的四個例子（`vm_turbo`、`vm_rack_big`、`vm_trunk`、`vm_plate`）原樣，標暫定（ITEMS 14.3 只定機制、沒有清單）。
4. **車店**（`vehicle_shop`，`data/world/vehicle_shops.json`）：`id` 是設施種類的 id。`gas_garage`（加油站與修車廠，賣新的 10 筆：七款去掉雲梭）、`used_car_lot`（二手車行，賣三筆二手）、`vehicle_mod_shop`（載具改裝，薔薇驛，裝四種改裝）。雲梭（浮空車）沒有店賣，只能用 `vehicle_grant` 給；二手車行與載具改裝這兩種設施放在哪個街區也沒定。兩件都列給使用者。
5. **設施種類**（`facility_type`）：加 `used_car_lot`（二手車行）、`vehicle_mod_shop`（載具改裝），因為 `vehicle_shop` 的 id 要對得到設施種類。功能：二手車行 `buy`、`sell`；載具改裝 `modify`（暫定）。
6. **規則表**（`vehicle_rule`，`data/rules/vehicle_rules.json`）：每一格等於 `DEFAULT_VEHICLE_RULE`，只有 `mod_discounts` 多一條：`any` 兩個旗標（`story:rg_roam_end_ride`、`story:fc_rose_end_family`）任一個成立，改裝費 ×0.8。`district_mult` 與 `no_drive` 規格只給了「例」，不寫值（空）。
7. **世界書的示範條目**（`lore_entry`，`data/world/lore_entries.json`）：六筆，每一種注入方式各一（常駐、關鍵字、依區、依層）加一筆帶變體、一筆講車的；只寫散文，不放規則與數字；繁體；`uid` 從 9001 起。標示範。
8. **崑崙骨架一筆**（`mech_frame`，`data/world/mech_frames.json`）：御劍 III（`mf_sword_3`），照 ITEMS 14.2 那一列：耐久 45、護甲 +4、行動點 +2、持續 `2+sync`、掛點 2／2／2、回灌照標準（10／20／30／50）、合法違禁、目錄價 3,960,000、骨架價 7,920、牌子 `kunlun`、招牌 `spirit`。出廠武器（智慧步槍、飛劍）資料裡沒有 `mech_weapon`，不寫 `stock`。
9. **接進資料包**：`CORE_CONTENT` 加七個種類；`BASE_KINDS` 加 `vehicle`、`vehicle_mod`、`vehicle_shop`、`lore_entry`、`mech_frame`（都是不可蓋的內容）；`vehicle_rule` 自動歸規則包。`SOURCES_M7_RULES` 每批一句出處（文件與節）、`PROVISIONAL_M7_RULES` 列暫定的格子。

## 規格沒寫或對不上的（回報，不猜）

1. 二手車行賣的同款的數字（要 2 的算法，暫定）。
2. 改裝的清單與價錢（ITEMS 14.3 沒有；先用欄位表例子）。
3. 哪些車在哪一家店賣（ITEMS 14.3 沒有「哪裡弄得到」欄）；雲梭沒有店賣。
4. 二手車行、載具改裝兩種設施放在哪個街區。
5. `vehicle_shop` 的欄位表（`schemas/vehicle_shop.json`）例子寫 `vs_gas_garage`，DATA 7.6 與功能的讀法是設施種類的 id；資料照後者。
6. 「一家人」結局寫「薔薇驛的車與改裝 −20%」，`vehicle_rule` 只有改裝折扣、沒有車價折扣；資料只寫改裝那一部分。
7. `no_drive` 與 `district_mult` 只有例子、沒有正式值。
8. Q13 是「暫照建議」、還沒有使用者的明確裁決；崑崙骨架那一筆放在獨立的檔，改選 (b) 時整個檔拿掉。

## 驗收

`engine/tests/pending/M7-data-rules.test.ts` 全過（搬到 `engine/tests/data/`）；`engine/tests/data/schemas.test.ts`、`M7-data-packs.test.ts`、`M2-data-rules.test.ts`、`M7-data-params.test.ts` 與 `tests/features/M7-vehicles.test.ts`、`M7-lore*.test.ts` 照樣全過；`npx tsc --noEmit` 過；`python3 tools/docs/check.py` 0 個問題。

## 完成時回報

改了哪些檔、測試結果、暫定的格子、等使用者的題目。
