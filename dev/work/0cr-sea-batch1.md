# 0cr-sea-batch1：內海缺口第一批（礁石到得了、渡口搭話、不看標籤、第一點、三個選項、租用甲板）

- 交給：cpp-architect（這一批已做完，等總指揮重建資料包）；第二批見第五節（cpp-architect 畫地圖與寫 ADR，cpp-data 轉資料，cpp-feature 改 colony／deep）
- 目標：正常玩法走得到牆外，42 位流竄 AI 裡中間人以外的 37 位都摸得到、開了線第一點就打得開。
- 規格出處：dev/work/SPEC-0cl-sea.md 第二節（使用者 2026-12-10 裁決：14 題全部照建議；「現在是收尾階段，除了 roadmap 的新功能，所有內容都要現在可用」）；dev/adr/0092；docs/world/DISTRICTS.md 第 14 節；docs/world/SITES.md 13.5、16.1、17.5；docs/content/LAYOUTS.md 第 49 節；docs/systems/CYBERSPACE.md 2.3、8.4、8.6；docs/systems/DATA.md 第 10、12 節、14.3；docs/content/QUESTS.md 流竄 AI 兩批的「開頭的說明」；docs/content/LURE_EVENTS.md 第二節。
- 狀態：**做完，等總指揮重建資料包**（暫存包驗過）。
- 最高準則：不審核、不處理玩家匯入的任何東西。這張單只碰我們自己的設計書、轉換器與引擎。

## 一、這一批做了什麼

| 決定 | 內容 | 改的地方 |
|---|---|---|
| 1、2 | 網內的區 `inner_sea`「內海」（`net: true`、grade 3、走一格 2 分鐘）；鯨落 `b_reef_whalefall`（`reef: true`、`net_zone: reef`、13×9 版面 `map_b_reef_whalefall`、9 個設施） | DISTRICTS 第 14 節（新）；SITES 13.5「鯨落的資料」表；LAYOUTS 第 49 節（新）；引擎 world 的 `net`（ADR 0092 第一節） |
| 3 | 蚌殼市的老攤 `clam_stall`：`reef_chart: { price: 600, reach: wall }`，沒有小地圖 | SITES 13.5、16.1、17.5 |
| 4 | 潛入的去處 `ns_reef_whalefall`（kind `block`、`need: deck`、落在 E1、不設 `when`） | SITES 13.5；LAYOUTS 49.1 的入口表寫 `ns_reef_whalefall`（`maps.is_landing`，ADR 0092 第二節） |
| 8 | 渡口搭話＝敲門：開得了就開線（via `rogue`），只差開頭的條件就一句「<名字>還不打算對你開口：…」 | `engine/src/features/quest/ferry.ts`（新）、`quest/index.ts`；CYBERSPACE 8.6；DATA 14.3 |
| 10 | `wa_col_maid_atelier_tea` 上茶成功 → `rg_headmaid`；`wa_col_justice_rescue` 帶回去大成功與成功 → `rg_justice`；`wa_col_xian_firstsight` 爬上去成功 → `rg_xian` | LURE_EVENTS 三處 |
| 11 | 事件的 `start_quest`、敲門、渡口搭話開線不驗傾向標籤；只差開頭的條件時結果寫一句話 | `engine/src/features/quest/start.ts`；QUESTS 兩批的共同條件；DATA 14.3 |
| 12 | 第二批 22 條 ① 的 `rg_<id>_start` 拿掉（條件寫「開頭」） | QUESTS 22 行 |
| 14 | 潛艙店 `dive: { fee: 30, rental: dk_pod_rental, deposit: 50, safe: 1 }`；租用甲板 `dk_pod_rental`（I 級、2 槽、防火牆 8、合法） | CYBERSPACE 2.3 兩張表（新） |

做的時候順帶發現、一起修的：

- 開車（`vehicles/drive.ts`）列出所有街區、用內建的 `move` 放人，會把車開進網內。改成 `driveTargets` 不列網內的區、`driveBlock` 擋；`move` 走進網內要內建的來源**又寫** `net: true`（只有潛入的去處寫），之後的內建移動預設進不去（ADR 0092 第一節第 3、5 點）。
- 核心的隨機區域狀態（封鎖、斷貨、清倉、降流、鎮溺隊清查）沒寫 `districts` 的會抽到任何區，包括內海：`randomDistrictStates` 不抽網內的區。

## 二、改動的路徑

- 設計書：`docs/world/DISTRICTS.md`（第 14 節）、`docs/world/SITES.md`（13.5、16.1、17.5）、`docs/content/LAYOUTS.md`（1.2、第 49 節、開頭的批次說明）、`docs/systems/CYBERSPACE.md`（2.3、8.4、8.6）、`docs/systems/DATA.md`（第 10、12 節、14.3）、`docs/content/QUESTS.md`（22 行與共同條件、開頭的說明）、`docs/content/LURE_EVENTS.md`（三處）。
- 資料格式：`engine/data/schemas/district.json`（`net`）、`block.json`（`reef` 的說明）、`facility_type.json`（`reef_chart` 的說明）。
- 引擎：`engine/src/core/rules/district.ts`；`engine/src/features/world/{model,index}.ts`；`engine/src/features/quest/{start,index}.ts`、`quest/ferry.ts`（新）；`engine/src/features/dive/ops.ts`（`move` 帶 `net: true`）；`engine/src/features/vehicles/drive.ts`。
- 轉換器：`tools/import/sea_fixed.py`（新）、`tools/import/maps.py`（落點）、`tools/import/build_all.py`（最後多跑 `sea_fixed.py`）。
- 測試：`engine/tests/features/0cr-sea-batch1.test.ts`（新）；`engine/tests/pending/0cr-sea-batch2.test.ts`（新，第二批的驗收，目前會失敗）；`engine/tests/pending/0cl-sea-spec.test.ts` **刪掉**（三組目標搬進上面兩個檔：礁石、第一點、37 位的路在第一批；中間人在第二批）；`engine/tests/features/M6-quest.test.ts`、`M6-quest-start.test.ts` 各一條改成新的行為（開不了時 `clamps` 空、結果有那一句）；`tools/import/tests/test_0cr.py`（新：`sea_fixed.convert()` 的每一筆、重跑逐位元相同）、`tools/import/tests/test_layouts.py`（落點）、`test_world.py`（district 9、block 70、block 種類 40；切片 C 的中間包扣掉 sea_fixed 的筆）、`test_0r5.py`（重跑檢查照 build_all 的順序再跑 sea_fixed）、`test_imp55.py`（網內的街區不算進現實的連通、落點的 E 不算出口）、`test_imp58.py`（網內的區不要生成規則）。
- ADR：`dev/adr/0092-…md`（新）。
- 沒動：`engine/src/features/quest/{triggers,run}.ts`、`engine/src/shell/`、`engine/src/features/scene/`、`ui/`、`engine/packs/`、`tools/import/out`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。

## 三、做法與驗證

1. 先改設計書，轉換器照設計書讀（`sea_fixed.py` 只讀 DISTRICTS 14、SITES 13.5／16.1、LAYOUTS 49、CYBERSPACE 2.3 的表，不猜）。
2. 暫存目錄重轉（不跑 `build_all.py`、不碰 `engine/packs/`）：複製 `tools/import/out`，跑 `facility.py`、`maps.py`、`facility_rooms.py`、`events.py`、`quests.py`、`legacy_copy.py --picks`、`sea_fixed.py`（都帶 `--out`），`build_all.compose()` 合成。
3. 和正式包逐筆比：只動到 district +1、block +1、net_site +1、deck +1（新種類）、special_map +1、facility_type +1（`clam_stall`）與 `pod_shop` 一筆、quest 22 筆（只少了 ① 的 `requires`）、event 3 筆（三個 `start_quest`）。其餘差異（blueprint、defeat_event、lore_entry、npc）是 `tools/import/out` 比正式包舊，與這張單無關。把這幾種換進正式包的副本：`check-pack` 0 錯誤；警告 1042 → 1020（少了 22 條「讀了沒有人寫的旗標 rg_<id>_start」，沒有新的警告）。

## 四、總指揮要做的

- 重建資料包：`python3 tools/import/build_all.py`（最後多跑 `sea_fixed.py`）。預期 `engine/packs/base/pack.json` 只多出第三節第 3 點的差異（加上 `tools/import/out` 本來就落後的部分）。`lore.py` 會把 DISTRICTS 第 14 節收成一條 `merge_candidate`（DISTRICTS:614），`lore_build.py` 照常過。
- 重建之後跑：
  - `engine/tests/features/0cr-sea-batch1.test.ts`：重建之前讀正式包 40 失敗／72 過（預期）；暫存包 112 全過。
  - `tools/import/tests`：暫存的 out 跑 1009 項（含 `test_0cr` 7 項），只剩 `test_0r6` 兩項失敗（`out/npc.json` 比 0co 舊，19 ≠ 20，現在的 out 也一樣失敗，重建後就好）。
- 不變式：2894～2896（dev/invariants.md）。建議三條：①網內的區不在城市地圖、隨機區域狀態不抽、開車不列，`move` 只放行內建又寫 `net` 的；②事件、敲門、搭話開線不看傾向標籤，只差開頭的條件時有一句話；③渡口搭話由任務線回答（開線或一句話，不改狀態）。
- ADR 編號：0093、0094 已有人用，0092 沒看到；撞號時改檔名與程式註解裡的 `dev/adr/0092`。
- 介面：不用配合。城市地圖照 `cityGraph`（已排除內海）；全城的區域狀態介面只取 `cityGraph` 有的區；搭話的回答是一般的報告（`quest.start`／`quest.ferry_refuse`），照報告顯示。

## 五、下一批（0cr 第二批）：範圍與交接點

驗收測試：`engine/tests/pending/0cr-sea-batch2.test.ts`（14 項，現在全部失敗；`CPP_0CR_PACK` 可指暫存包）。欄位寫法照 SPEC 的建議；第二批的 ADR 定案和測試不同時改測試。

| 項目 | 內容 | 交接點（這一批留下的） |
|---|---|---|
| 決定 9 無燈海 | 群落第三種寫法 `colony: { deep: true, name, map }`（不屬於任何一軸、最多一個）；深海三選一在全隊沉溺 ≥ 100 時多一項「往更深處」；地圖畫五位中間人的 `rogue_door`；入口寫 `when`（不在城裡潛入的清單） | 敲門開線不看標籤（how 沒給、線是 `rogue`，`start.ts` 已處理）；中間人的線要過的條件照 QUESTS。改 `features/colony`（`colonyDefProblems`、渡口以外的第三種）與 `features/deep`（三選一的第四項） |
| 決定 5、6 四個群落 | 門町、湯屋街、標本館、後台各一張 13×9 地圖、`E`、園門 `colony_door`、每位居民一扇 `rogue_door`（11、7、6、13 扇，位置照 NPCS 8.4）；`net_site.colony` 寫 `axis`、`doors`、`residents`；入口只從深海三選一「去群落」，寫 `when` | 版面照 LAYOUTS 的寫法；`maps.is_landing` 只認 `ns_` 開頭的「通往」。轉換器可沿用 `sea_fixed.py` 的寫法（讀表、合併進 `net_site`、在 build_all 最後） |
| 決定 7 牆外事件的 `where` | 群落做好時一起加（門町的事件只在門町）；`wa_ako_firstsight` 只在無燈海 | 現在一件都不加：加了渡口就抽不到 |
| 決定 13 內海固定地點 | SITES 13 的大街、樂園島、企業環礁的前台與暗礁的同人伺服器：版面、店的表、事件的 `net_zone`、潛入清單的去處；全部放在 `inner_sea`（DISTRICTS 第 14 節）。同人伺服器與鯨落之間的暗道走網內的出口（兩邊都在網內的區，`worldProblems` 允許） | 落點、`net` 的 `move`、`sea_fixed.py` 的表格寫法；網內的區只有一個等級（暫定 III），要不要拆區在這時候決定 |
| 鯨落的其他設施 | 看門狗咬人與報名字（E1 的 `gate`）、窩的租房、洗錢櫃台、後門寄放處、暗礁的牆報、酒館「斷線」、簾口的領位員（`curtain_door`）、沉船帶閘口的記名、老攤水道圖以外的貨（SITES 13.5 那一列） | 這一批 F1、F3～F9 都是 `landmark`（SITES 13.5「還沒做的」）；換種類只改 LAYOUTS 49.1 名字後面的「（`種類`）」與 SITES 16 的表 |
| SITES 13.5 的「知道地址才去得了」 | `when: flag reef:<據點>:known`、誰立旗標（大街的嚮導站、打聽一天一次） | 決定 4 這一批選 A（直接列）；做 B 時把 `ns_reef_whalefall` 加 `when` |
| 近岸與中段的水道圖 | CYBERSPACE 8.4 只寫了貼牆；`reef_chart.reach` 現在只有 `wall` | wreck 的 `ReachRule` |
| 網內街上的人 | `inner_sea` 沒有 `npc_gen`，網內的街區沒有生成的路人 | `test_imp58` 已排除網內的區；要加時照 SITES 13 的「人」欄 |
| 內海的區域狀態 | 這一批一個都不抽。網內有沒有自己的狀態（例：貞網局掃蕩）要另寫 | 核心 `randomDistrictStates` 的一行；要加時用 `district_state.districts` 明寫 `inner_sea` 也會被這一行擋掉，要先改那一行 |

## 六、請測試 session 重驗的點（重建之後）

1. 潛艙店：沒有自己的甲板時潛入用租的（押金 50＋費用 30）；潛入的清單有「鯨落」，租來的甲板到不了（一句原因）。
2. 自己的甲板 → 去鯨落：站在 E1；走到老攤（F2）買水道圖 C$600；站在鯨落開「過礁」→ 沉船帶 → 牆 → 渡口。
3. 渡口搭話：過牆、沉溺 50、信譽夠時，搭話一位居民就開牠的線（沒有關係軸標籤也開得了，例如媽咪）；條件不夠時有一句「<名字>還不打算對你開口：…」；線已經在進行時搭話沒有多的回答。
4. 三個事件選項：女僕長上茶成功、愛與正義帶回去（大成功／成功）、小仙爬上去成功，各開那一條線；開不了時事件結果有那一句話。
5. 第二批 22 條（典藏室～夜后）開了線之後第一點直接打得開。
6. 城市地圖、開車的目的地都沒有「內海」；AI 寫的「前往鯨落」被擋下。

## 測試

- `engine/tests/features/0cr-sea-batch1.test.ts`（112 項）：資料（內海、鯨落、老攤、潛入的去處、租用甲板、22 條第一點、三個選項、37 位的路）；用資料包開一局（`cityGraph`、`worldProblems`、隨機區域狀態、`move` 的來源與 `net`、開車、潛艙店的數字、潛入清單與甲板、去鯨落、老攤賣水道圖、渡口搭話媽咪開不了與開得了）；最小替身（`TAGLESS`、`checksTags`、`startBlock` 的 how、`start_quest` 的那一句、`notYetLine`、`ferryTalkTargets`、搭話開線、開不了、進行中不回答、不是搭話不回答）。
- 另跑（都過）：0cl-sea-gaps（暫存包）、M6-quest*（332）、M6-colony、M6-wall-colony、M6-deep*、M6-reef-wreck、M6-wreck、M3-dive*、B024、B030、B031、M3-netrun*、M6-netrun、M7-netrun*、M2-world、M7-world-gaps、M7-district*、core/M7-district-state、M3-deck*、M4-cyber-deck、0ba／0bh／0cc move-lag、M7-vehicles（共 38＋ 個檔）；`tests/smoke`（460）；`npm run layers`（30）；`npx tsc --noEmit` 的 `src/` 沒有錯誤；`python3 tools/docs/check.py` 0 個問題；`tools/import/tests`（暫存的 out，見第四節）。
