# IMP-58：正式世界的固定 NPC 出沒表與生成 NPC 的規則

- 交給：cpp-data
- 目標：正式包的固定 NPC 有出沒表（haunts）、每區有生成 NPC 的規則（npc_gen），開局後街區裡看得到人。
- 規格出處：待修清單 0m（最優先）與 0v 的更正；[NPCS](../../docs/world/NPCS.md) 各人的「行程」與第 6 節「在哪」、1.5 資料對照表；[NPC_SYSTEM](../../docs/systems/NPC_SYSTEM.md) 5.1、5.2、13.1、13.8 節；[CORE_RULES](../../docs/systems/CORE_RULES.md) 7.4 節（六個時段）。
- 日期：2026-12-09
- 範圍：只有固定 NPC 與生成 NPC。無名路人（`npc_street_rule.passers`）不在這張單；0v 已裁決不進「附近的人」。0r（設施改小地圖）之後做，這張單照現有格式放到街區與設施格上。

## 做了什麼

1. **NPCS 新增第 14 節「出沒表（匯入用）」**（加在檔案最後，既有章節與行號不動，世界書的行號出處不用重對）：
   - 14.2 固定 NPC 的出沒表：每位把「行程」文字整理成 `(街區, 設施標記, 時段, 星期, 權重)`，來源欄寫「行程」「在哪」「暫定」，說明欄寫文字對到哪裡、近似在哪。
   - 14.3 不放街上的人與時段（網內、潛網、出任務）。
   - 14.4 沒寫行程的人的預設規則（暫定）。
   - 14.6 生成 NPC 的出沒範本（每區 5～8 筆，照 DISTRICTS 1.4「日與夜」：冠冕區與玻璃岸白天的區、四十二番街與舊港夜晚的區、櫻町與蜂巢兩者都醒著）。
   - 14.7 文件沒寫或前後對不上的地方。
   - 1.5 表下面那句「haunts 文件沒寫」改成指向第 14 節。
2. **`tools/import/world_haunts.py`（新）**：讀 14.2、14.3、14.6；檢查街區在包裡、設施標記在那個街區的 `facilities` 與地圖（special_map）的格子上；轉成引擎的 Haunt 形狀。
3. **`tools/import/world_people.py`**：npc 的 `haunts` 讀 14.2；note 與 src 寫出處（14.2）；對不上的列丟掉並記在 `npc.unresolved.json`（class `bad-place`，現在 0 條）；沒有出沒表的人記 class `no-haunts`。
4. **`tools/import/world_haunts_late.py`（新）**：任務轉換（quests.py）後補進 npc.json 的小雛，等 quests.py 跑完才有，這支補她的出沒表。
5. **`tools/import/world_npc_gen.py`（新）**：每區一筆 `npc_gen`（`ng_<區>`）。人數、職業與勢力、名字池權重、獸化態度、主場風格、性別比例照 NPC_SYSTEM 13.1、13.8（`npc_gen.py` 的 convert，一個字不改）；`haunts` 範本讀 14.6。`name_pool` 每次重寫（內容和原本的 out/name_pool.json 逐位元組相同）。
6. **`tools/import/build_all.py`**：STEPS 加 `world_npc_gen.py`（npc_shells.py 之後）與 `world_haunts_late.py`（quests.py 之後）。
7. **測試**：`tools/import/tests/test_imp58.py`（17 筆）；`engine/tests/long/formal-npcs.test.ts`（3 筆，放長冒煙）。

## 統計

- 固定 NPC 有出沒表的 100 位、共 298 筆出沒；其中：
  - 照行程文字：75 位（含嵐：公演的晚上照 10.8 的週日、其餘晚上暫定）；
  - 第 6 節只寫「在哪」：2 位（兔子、狐面）；
  - 沒寫行程、照職業、勢力、住處給預設（暫定）：23 位（莫里森與第 11～13 節的人、小雛）。
- 沒有出沒表：蕾諾拉、澪（網內）；老鴉、白百合（只在委託裡登場，沒有 `kind`、`age`，加了出沒表會讓 npc 欄位檢查要求補欄位）；四十二個流竄 AI 的殼（住牆外的群落，由群落功能放）。
- 網內或出任務的時段不寫（14.3）：零、潘妮、菫、宵、諾瓦、阿蟹。
- npc_gen：8 區各一筆，出沒範本共 50 筆（蜂巢 8、四十二番街 8、櫻町 6、冠冕區 5、舊港 6、玻璃岸 5、鏽帶 6、地下層 6）。
- 星期欄用到：週六高架橋下同人夜市（Min、蒲公英、壁社團社長）、週末地下二階（柚）、週日劇場（天羽光、嵐）、週五六旅館坡查房（梶原沙耶）。

## 驗收

- `python3 -I tools/import/build_all.py` 跑兩次：兩次都是 40 步全部 ok（含新增兩步）。
- `cd engine && npm run check-pack -- packs/base/pack.json`：errorCount 0。
- `cd engine && npx vitest run --config vitest.long.config.ts real-pack-smoke`：4/4（和 formal-npcs 一起跑，7/7）。
- import unittest（`python3 -I -m unittest discover -s tools/import/tests -t tools/import`）：835 筆全綠（含 test_imp58 的 17 筆）。第一次全跑時 `test_world.Counts` 看到 npc 145 筆（少 1），應該是同時有人在跑 build_all（IMP-57）寫 out/；重建後再跑兩次都全綠。
- `python3 tools/docs/check.py`：64 個檔案 0 個問題。
- 引擎端長測試 `engine/tests/long/formal-npcs.test.ts`：
  1. 八區各走進主要街區，每區都有生成的人且他們有出沒表；清晨、上午、中午、下午四個時段主要街區的 `npcsHere` 都至少有人。開局後實測每區每時段 1～15 人（四十二番街中城段・北最少：白天 0～1 人，已加一筆白天範本，現在 ≥1）。
  2. 固定 NPC 抽查 15 組（阿蓮、縫縫、三毛、露露、久我課長、千早、布丁、陸伯、薇薇安、瑪拉、伊萊莎、夢露）在他寫的時段 `whereNow` 對到街區與設施，站在那個街區時 `npcsHere` 有他。
  3. 蕾諾拉與澪六個時段都不在街上。

## 近似

- 文件的地點在街區表裡沒有的，用意思最近的設施、或站在那個街區的街上（14.2 說明欄逐筆寫）：陸伯與九姑的老宅、烏木廳（放上城段高級酒吧 F4）、菫的潛艙店（文件寫中城段・北，那裡沒有潛艙店，放中城段・南 F6）、琥珀的舊書店咖啡店、冠冕門・南的咖啡館（放橋接區）、黑拳場（放黑拳的報名處 F7）、住宅的房間（放街上或同街區設施）。
- 「偶爾出現」（兔子、狐面）：出沒表沒有「不在」的選項，寫了就每天都在那個時段；兔子只放深夜，狐面只放黃金時段與深夜。
- 每個時段有兩列以上時，引擎一天只挑一列，所以「或者」「有時」寫成權重分流；「每個月一晚」「每星期一晚」這種沒放。
- 嵐只在週日的黃金時段站劇場最後面（10.8 寫週日；她那一節沒寫公演日），其餘的晚上留在教官室（暫定）。
- 預設規則（14.4）：住處的街區是地盤，白天在對得上職業的設施，黃金時段與深夜回住處。
- 生成範本是暫定：文件沒寫生成的人在哪，照 DISTRICTS 各區的特色與「日與夜」寫，權重是我給的。

## 要總指揮決定的問題

1. **生成的人的名額被固定 NPC 佔滿**：照 `planRoster`，固定 NPC 佔那一區 `npc_gen.citizens`、`runners` 的名額。冠冕區街坊 12 位固定（名額 8）、玻璃岸街坊 6 位固定（名額 6），這兩區**不會生成街坊**，只會生成行者（冠冕區 1、玻璃岸 3）。要不要加名額是平衡的事，我沒動數值（13.8 的數字照原樣）。
2. **固定 NPC 只在他住的那一區的名單建好之後才出現**（`fixedHomed` 照 `home.district`）。例：霜住地下層、上班在冠冕區的夜鶯機房，玩家沒去過地下層就看不到她在冠冕區。這是引擎的做法，我沒改；若要「跨區上班的人也要在開局就有」，要改引擎或把他們的 `home` 改成上班的區。
3. **千早的 `home`**：1.5 表寫 `b_sakuramachi_senbon`（千本通），她那一節寫住在白手套樓上的店長室（劇場通）。出沒表照那一節（劇場通 F4），`home` 沒動（區是同一個，不影響名單）。
4. **運河橋屬哪一區**：兔子的「在哪」寫「蜂巢的運河橋」，資料裡 `br_canal_bridge` 的區是舊港。出沒表放在 `br_canal_bridge`（舊港）。
5. **烏木廳、菫的潛艙店**：見近似。要不要補街區表的設施（烏木廳是 club_bar、中城段・北補一間潛艙店），是 DISTRICTS、LAYOUTS 的事，和 IMP-57 與 0r 可能撞，我沒動。
6. **老鴉、白百合**沒有 `kind`、`age`，不放街上；若要讓他們站街，要先補這兩個欄位（kind 與 age 設計書都沒寫）。
7. **0v 的更正已讀**：這張單不處理無名路人；0r（設施改小地圖）時，把 14.2 的「街區＋設施」搬進小地圖即可，格式已經寫清楚設施標記。
8. 文件裡「蜂巢的運河橋」「中城段・北的潛艙店」這類地名對不上的，建議之後潤色時改文件或補資料，兩邊只要有一邊動，14.7 與 14.2 的說明欄要跟著改。

## 改了哪些檔

- docs/world/NPCS.md（第 14 節新增；1.5 表下一句改指向 14）
- tools/import/world_haunts.py（新）、world_haunts_late.py（新）、world_npc_gen.py（新）
- tools/import/world_people.py、tools/import/build_all.py
- tools/import/tests/test_imp58.py（新）
- engine/tests/long/formal-npcs.test.ts（新）
- engine/packs/base/pack.json（build_all 的產物：npc 加 haunts、新增 npc_gen 8 筆；name_pool 沒變）
- dev/work/IMP-58.md（這份）

## 總指揮審定（2026-12-09）

收下。
- 第 2 點（固定 NPC 要等他 home 那一區的名單建好才出現）：玩家會直接看到，列入待修 0z，交 cpp-architect 改引擎。
- 第 1 點（冠冕區、玻璃岸的生成街坊名額被佔滿）是平衡問題，列入待修 0z 的附註，等使用者裁決。
- 第 3、4 點照交回的做法。
- 第 5、6 點等 0r 設施小地圖一起處理。
- pack.json 與 IMP-57 一起提交。
