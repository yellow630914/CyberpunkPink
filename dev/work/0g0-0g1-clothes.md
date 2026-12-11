# 0g0 + 0g1：留著外套走的外套進背包；夥伴起始衣物

來源：待修 0g0、0g1（`dev/待修清單.md`）；測試 session 的 0ei 重驗（`git show origin/claude/0s-real-ai:dev/reports/0s-verify/0ei.md` 第 6、13 點）；使用者裁決 2026-12-10。
執行：cpp-feature（總指揮派）。不打真的 API；真 AI 重驗交給測試 session（第六節）。

- 狀態：完成（待總指揮重建 pack.json、驗收、編不變式號碼、提交）
- 不變式：3018～3021（第三節依序）。
- 最高準則：沒有新加任何審核或篩選；衣物都是現有的服裝物品，年齡、內容欄位沒動。
- 不在這張單：開場白時間不符、正文替主角穿衣、home.stay（0ge 已處理）；開場白讓主角脫外套（0ge 的「AI 不得在正文替主角穿衣」處理）。

## 一、根因

1. **0g0**：事件 `ev_st_sleep_coat`（有人替你蓋了外套）的選項「留著外套走」，設計書（EVENTS_CITY）原寫「物品：舊外套」，匯入時因為「表上沒有舊外套」被改成一則 `memory`（DOC-EV3 的改寫表第 1258 行），所以選了之後只有記憶、沒有東西；正文照記憶寫「外套披在肩上」，裝備與背包卻都沒有。
2. **0g1**：夥伴起始裝備（0dc；NPCS 第 4 節表）只給了一把槍，沒有衣物；夥伴的穿著格是空的，裝備畫面寫「身上沒有穿著什麼」，而寫正文的請求「現在穿著」又讀不到東西，AI 就照夥伴外觀自己編衣服（0ei 3/3）。

## 二、怎麼改（沒有新的效果種類、掛點、報告欄位；核心沒動）

### 0g0
- `docs/content/EVENTS_CITY.md`（`ev_st_sleep_coat` 的「留著外套走」）：加既有的物品效果 `item { id: wear_alley_tech_jacket, qty: 1 }`，記憶那一則留著。外套進背包，**不自動穿上**（穿不穿由玩家在裝備頁決定；和 0ge 的「正文不替主角穿衣」一致）。
- 外套用現有的 `wear_alley_tech_jacket`（巷口機能夾克，街頭風、大小 1、外套格）。**暫定**：設計書寫的是「舊外套」，物品表沒有，找不到更貼近的；不新增物品（規格 GEAR 沒有要補的）。蜂巢、四十二番街、櫻町的露宿都用同一件。
- 這張資料來源是 `tools/import/events.py` 讀 `docs/content/EVENTS_CITY.md`，所以改的是設計書那一行，轉換器沒動。

### 0g1
- 規格：NPCS 第 4 節「夥伴的起始裝備」沒有寫穿著；GEAR（EQUIPMENT 第 3 節）、CHARACTER、NPC_SYSTEM 也沒寫夥伴的起始穿著。**用最小合理預設（暫定）**：每位夥伴在 `kit` 的槍後面多給一套基本衣物（上身、下身、鞋；有的加過膝襪或帽），照各人「穿著」一段的大意從現有服裝物品挑最接近的，不給外套、內衣褲與飾品（和主角出身的 `kit_free` 一樣是三件）。表在 NPCS 第 4 節（`kit` 欄），`tools/import/world_people.py` 的 `_kits` 本來就讀得進，轉換器沒動。
- `engine/src/features/gear/kit.ts`：`kitAfterJoin` 對 kit 裡「穿得上的服裝物品（含襪）」不只放進背包，還穿在她身上（用既有的 `wearOf` 與 `wearChanges`；一格已經有東西就不蓋掉、衣物留在背包），有穿衣物就立旗標 `kit_wear:<npc>`；報告 `gear.kit` 分兩句：「X帶著自己的槍。」「X身上穿著……。」
- 舊存檔：`kit.ts` 的 `repairKitWear`，`gear/index.ts` 掛 `save.loaded`（照 `world/repair.ts` 的做法，只回變更、不發報告）。只補「有 `kit_given:<npc>`、沒有 `kit_wear:<npc>`、穿著格一件都沒有、沒被穿著鎖鎖著」的夥伴，補一次立旗標；玩家之後脫光她、再載入不會再補；沒給過 kit 的人（還沒進過名冊）、身上穿了任何東西的人不動。
- 衣物放進**共用的背包**、穿著格記物品 id（和主角的衣物、夥伴的槍同一個做法；背包的重量與負重只算身上穿的人自己，不影響主角負重）。背包裡那一件被賣掉就自動脫下（既有的 `staleWorn`）。
- 沒有改裝備畫面的說法：夥伴脫光時仍寫「身上沒有穿著什麼」（使用者裁決）。

## 三、不變式（3018～3021）

1. **夥伴進名冊時，kit 裡穿得上的衣物穿在身上**：上身、下身、鞋都有（連身服佔上下兩格）；格子已經有東西的不蓋掉；離開再回來不再給、不會把玩家脫下的穿回去；立旗標 `kit_wear:<npc>`。
2. **夥伴的 kit：第一件是槍，其餘是現有的服裝物品；沒有外套與內衣褲**（資料檢查，`tests/features/0g1-partner-wear.test.ts` 第一組）。
3. **舊存檔載入（`save.loaded`）**：給過 kit、沒有 `kit_wear`、穿著格全空且沒被鎖的夥伴補穿一次；已穿任何一件、沒給過 kit、補過一次的不動。
4. **事件選項「留著外套走」讓背包多一件外套（`wear_alley_tech_jacket`）**，不自動穿上；另兩個選項不給。

## 四、改了哪些檔

- `docs/content/EVENTS_CITY.md`（`ev_st_sleep_coat` 那一行）
- `docs/world/NPCS.md`（第 4 節「夥伴的起始裝備」：說明與十二列的 `kit` 欄）
- `docs/gear/EQUIPMENT.md`（第 70 行一條）、`docs/systems/DATA.md`（`kit` 那一列）
- `engine/src/features/gear/kit.ts`、`engine/src/features/gear/index.ts`
- 測試：新增 `engine/tests/features/0g0-coat-event.test.ts`、`engine/tests/features/0g1-partner-wear.test.ts`；改 `engine/tests/features/0dc-partner-kit.test.ts`（kit 的第一件是槍、其餘衣物略過槍的檢查，兩處）。

沒有改：核心（L0～L5）、`engine/src/shell/ai/*`、`engine/data/prompts/*`、`ui/*`（含 `ui/src/stores/engine.ts`）、別的功能、0ew-2／0gf／0gi／0ew-3／0ge 的檔。

## 五、資料改動（給總指揮重建 pack.json 用）

我沒有在主工作區重建；在暫存目錄（scratchpad 的 `w/`，tools、docs、engine/data、engine/packs 的複本）跑過兩次 `python3 -I tools/import/build_all.py`（有改、沒改各一次）比對，**總包的差別只有這十三筆，沒有別的**：

- `event` `ev_st_sleep_coat`：選項 o3「留著外套走」的 `outcomes.any` 多一筆 `{ kind: item, id: wear_alley_tech_jacket, qty: 1 }`（排在 memory 前面）。
- `npc` 十二筆的 `kit`（原本只有槍，現在槍後面接衣物；`note` 沒變）：
  - `npc_xiaomai`：wear_alley_hoodie、wear_lonestar_denim_shorts、wear_alley_canvas_high_tops
  - `npc_jo`：wear_m42_uniform_shirt、wear_alley_cargo_pants、wear_longhaul_desert_boots
  - `npc_zero`：wear_alley_hoodie、wear_lonestar_denim_shorts、wear_alley_canvas_high_tops、wear_neon_stripe_long_socks
  - `npc_cheng`：wear_angel_white_nurse_scrubs（上下一套）、wear_angel_soft_sole_shoes
  - `npc_penny`：wear_gray_suit_white_shirt、wear_lonestar_denim_shorts、wear_twenty_denier_black_tights、wear_rivet_boots
  - `npc_nana`：wear_dragon_embroidered_cardigan、wear_gray_suit_slim_pants、wear_champagne_stilettos
  - `npc_amber`：wear_gray_suit_white_shirt、wear_sakuramachi_pleated_skirt、wear_sakura_loafers
  - `npc_akari`：wear_alley_hoodie、wear_lonestar_denim_shorts、wear_rivet_boots
  - `npc_mashiro`：wear_peachshop_work_coverall（上下一套）、wear_steel_toe_work_boots、wear_alley_baseball_cap
  - `npc_ray`：wear_gray_suit_white_shirt、wear_gray_suit_slim_pants、wear_gray_pointed_flats
  - `npc_yuzu`：wear_ruffle_puff_sleeve_blouse、wear_sakuramachi_pleated_skirt、wear_zettai_thigh_highs、wear_guild_mary_janes
  - `npc_shiori`：wear_gray_suit_white_shirt、wear_sakuramachi_pleated_skirt、wear_gray_pointed_flats

重建指令：`python3 tools/import/build_all.py`（主工作區）。**重建前**，兩個資料測試在正式包上是紅的（預期）：`0g0-coat-event.test.ts` 第一個 describe、`0g1-partner-wear.test.ts` 第一個 describe；用環境變數 `CPP_0G0_PACK`、`CPP_0G1_PACK` 指到暫存包時全綠（暫存包：scratchpad 的 `pack_new.json`；總指揮重建後正式包就綠，不用環境變數）。引擎那幾組測試不依賴重建（測試自己把資料補進去）。

## 六、給測試 session 的確切步驟

前置：這兩項都改資料（pack.json 要由總指揮重建後的版本才有）；新的存檔才有 0g1 的起始衣物；舊存檔載入也會補（見步驟 4）。

**A. 0g0：外套真的進背包**
1. 新開一局，出身選蜂巢、四十二番街（歡場）或櫻町任一個（這個事件的區是 `hive`、`kabuki42`、`sakuramachi`）。
2. 到上述區的街頭露宿（不回家睡：照 DOWNTIME 第 3 節的露宿；每次醒來約 25% 機率遇到這件事）。遇到「有人替你蓋了外套」時選第三個選項「留著外套走」。（機率不高：多露宿幾次，或回退後重擲；測試 session 若有能直接開事件的手段也可以開 `ev_st_sleep_coat`。）
3. 驗證：結果的第一行是「拿到：巷口機能夾克」；打開背包找得到「巷口機能夾克」×1；裝備畫面外套格仍是空的（不會自己穿上）；在背包按「裝上」可以穿上。
4. 再自由行動一次「看看自己」：正文如果寫外套，要和裝備畫面一致（穿上了才寫穿著，沒穿就只能寫拿在手上、塞進背包）。正文照舊不得替主角穿衣（0ge）。
5. 另外兩個選項（「還外套並道謝」「問他為什麼幫你」）背包不會多外套。

**B. 0g1：夥伴有起始衣物**
1. 新開一局（蜂巢出身最快：小麥與雷開場就在名冊上）。
2. 更多 → 名冊 → 小麥 → 「裝備」：上身（巷口連帽T）、下身（孤星牛仔短褲）、鞋（巷口帆布高筒鞋）都有東西，不再是「身上沒有穿著什麼」。雷也一樣（襯衫、長褲、尖頭鞋）。背包裡也有這幾件（共用的背包）。
3. 在小麥旁邊做自由行動「轉頭仔細看看小麥今天穿了什麼」（至少 3 次）：正文寫的衣服要是上面那三件的樣子（連帽上衣、短褲、帆布鞋）；不應該再出現她沒有的外套、針織衫。預期錯誤率 25% 以內過。
4. 把小麥的上衣脫下（裝備畫面「脫下」），再問一次：不應再寫連帽上衣。
5. 其他出身各開一局看夥伴：企業（潘妮）、車族（真白）、歡場（琥珀）、舊港（奈奈）、櫻町（燈）、地下層（零），裝備畫面都有上身、下身、鞋；零多一雙過膝襪、真白多一頂鴨舌帽。
6. 舊存檔：載入一份 0g1 之前存的檔（夥伴沒穿東西）：載入後夥伴身上穿著起始衣物，背包多那幾件；再把她脫光、存檔、再載入，不會又穿上。
7. 不要用「收進名冊再離隊再回來」測：這條規則是每位夥伴只給一次。

注意：開場白讓主角脫外套那一類（0ei 第 13 點的開場白部分）是 0ge 的範圍，這兩張單不處理。

## 七、規格問題與暫定

- NPCS／EQUIPMENT／CHARACTER／NPC_SYSTEM 都沒寫夥伴的起始穿著：本單的衣物表是暫定（只是起點，措辭與挑哪件交給之後潤色與玩家自己換）。設計書已在 NPCS 第 4 節、EQUIPMENT 第 3 節、DATA 的 `kit` 一列標「暫定」。
- 「舊外套」暫用巷口機能夾克（grade 2、價 580）。物品表沒有「舊」的外套；如要貼近文字，之後可在 `tools/import/items.py`／物品資料補一件便宜的舊外套再改 id，引擎不用動。
- 衣物進的是共用背包：新局開始時背包會多這些件（蜂巢 6 件、其他出身類似），玩家可以賣掉、丟掉（夥伴那件就自動脫下）。這和 0dc 的槍同一個做法，沒另開夥伴自己的背包。
- 舊存檔補穿用「穿著格全空」判定；玩家自己把夥伴脫光、又沒載入過新版就存檔的夥伴，第一次載入新版會被補穿一次（之後不會）。這個做法的邊界沒有更好的訊號（舊存檔沒有紀錄），暫定。
- 另外兩項 0ei 順帶看到的（「街上進的場景結尾 2/8 寫成有床的房間」屬於 0g1 那一列的附註）不在這張單：那是場景請求的地點資訊，和 0ge 的「在家裡」同類，沒有改。

## 八、驗證

- `0g1-partner-wear.test.ts`（15 條）、`0g0-coat-event.test.ts`（5 條）、`0dc-partner-kit.test.ts`（13 條）：正式包上只有兩條資料測試是紅的（等總指揮重建 pack.json；預期）；用 `CPP_0G0_PACK`／`CPP_0G1_PACK` 指到暫存包（`pack_new.json`）全綠。
- 暫存目錄換上新包，跑含 `inventory`、`gear.kit`、`kit_given`、`.worn`、`wearFor`、「現在穿著」的 50 個 engine 測試檔（不含 pending、long、boundary、probe）：1475 條全過（唯一一個檔是暫存目錄的相對路徑讀不到 pack，非本單造成）。
- `npm run -s layers` 過；`npx tsc --noEmit` src 0 錯（tests 裡的錯是別的單的檔與 0dc 既有的未用變數）；`python3 tools/docs/check.py` 0 個問題。
