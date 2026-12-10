# 0co：出身線的三件後續（阿蓮線進店才開頭、門口一天最多問一次、桃桃七號全天班）

來源：使用者 2026-12-10，照總指揮建議 0cg 回報裡的三件後續。執行：cpp-feature（引擎一處）＋資料（設計書、轉換器）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮重建資料包、驗收）
- 交給：cpp-feature＋資料
- 規格出處：[QUESTS](../../docs/content/QUESTS.md)「出身的開場」共通規則、「阿蓮『帳』」；[DATA](../../docs/systems/DATA.md) 14.3 節（`block`、`door`）、14.10 節（`skipped`）；[NPCS](../../docs/world/NPCS.md) 14.1、14.2 節（站位「顧店」）、桃桃七號條目；[SITES](../../docs/world/SITES.md) 16.6 節；[NPC_SYSTEM](../../docs/systems/NPC_SYSTEM.md) 5.2 節「店裡的人」
- 改動的路徑：
  - `engine/src/features/quest/triggers.ts`（`doorLines`；一處）
  - `tools/import/tests/test_0co.py`（新）、`tools/import/tests/test_0r6.py`（兩處「顧店 19 列」改 20：桃桃七號加了一列顧店）
  - `tools/import/quests.py`（`block` 開頭也讀「開頭的相遇」欄）、`tools/import/lore/prose.json`（桃桃七號那一條世界書的兩句行程）
  - 設計書：`docs/content/QUESTS.md`（只動出身共通規則兩條、七條出身線的「開頭的說明」那一句、阿蓮線的開頭段落）、`docs/systems/DATA.md`（14.3 節 `block`、`door` 兩列，14.10 節 `skipped`）、`docs/world/NPCS.md`（桃桃七號的住處與行程、14.2 節那一列）、`docs/world/SITES.md`（16.6 節一句）
  - 測試：`engine/tests/features/0co-origin-followups.test.ts`（新）；`engine/tests/features/0cg-origin-doorstep.test.ts`（「現在不管」那一條照新規則）
- 沒有改核心（L0～L5）、shell、ui（含 `engine.ts`）、`engine/packs/`、別的 L6 功能。不變式寫「(待編號)」。
- 最高準則：不審核、不改寫玩家匯入或寫的任何東西。這張只動我們自己的開場資料與開頭觸發。

## 一、阿蓮線 `fx_lian` 第一次走進阿蓮雜貨才開頭

- 改前：`line: fixer`、`start: { kind: 'auto' }`、沒有條件；建角提交那一刻就掛上。
- 現成的種類做得到：`block` 開頭本來就認 `facility`（`enteredLines`：報告帶 `location` 變更、動身前不在那個街區與設施、現在在；`world.arrive` 或走上有小地圖的 F 格都帶 `location` 變更），不必發明新的。資料：`{ kind: 'block', block: 'b_hive_atrium', facility: 'F1', text }`（F1 是阿蓮雜貨，`npc: npc_lian`）。
- 做法（只動資料與轉換器）：
  1. QUESTS「阿蓮『帳』」的開頭改 `block`；多一個「**開頭的相遇**」欄（開頭那一幕的字：阿蓮問你吃飯了沒、八條行規還記不記得）。
  2. `quests.py`：「開頭的相遇」欄原本只有 `door` 讀成 `start.text`，現在 `block` 也讀（沒有這一欄的 `block` 線照舊不寫 `text`，其他 `block` 線的資料一筆都沒變）。
  3. 出身共通規則「和阿蓮線 ① 的關係」整理：阿蓮線開局不掛；七個出身一律是第一次走進阿蓮雜貨才開頭。蜂巢、企業（第一個中間人就是阿蓮）：出身線 ① 在阿蓮雜貨，走進去時阿蓮線的開頭那一幕一起彈出，可以先選「現在不管」；`org_rules_done` 同時設 `fx_lian_rules` 照舊。其他出身：開頭那一幕就是原本寫的「縮成一段對話」（她問你吃飯了沒、再問那八條記不記得）；選「接下來」才開頭，然後照阿蓮線 ① 的任務點走。
- **設計上的取捨**（請總指揮看）：原本寫的「阿蓮線 ① 縮成一段對話、然後設 `fx_lian_rules`」，引擎沒有對應做法（沒有「開頭時順手設旗標、跳過任務點」的能力），資料裡也從來沒有實作。這張改成「開頭那一幕就是那段對話，接下來之後照 ① 走（① 本來就是阿蓮講八條行規）」，不另做縮短版，也沒有補引擎。如果之後要「其他出身進店就直接跳過 ①」，需要 `start` 或開頭那一幕能設旗標（核心之外的新效果），到時再提。
- 實測（暫存包）：蜂巢、企業出身接了出身線、走到阿蓮雜貨 F1：彈出阿蓮線的開頭那一幕（出身線 ① 的視窗不會同時開）；舊存檔裡已經開頭的阿蓮線（via `auto`）照舊在進行中，不會再問。

## 二、門口「現在不管」：當天不再問，隔天第一次出門才再問

- 改前（0cg）：`door` 開頭選「現在不管」只記 `skipped`，之後每次出門都再問。
- 做法：`quest/triggers.ts` 的 `doorLines` 多一個過濾：這條線在 `store.skipped[線]` 有記，而且記的那個總分鐘落在「現在這一個遊戲日」就不列。`skipped[線]` 本來就存「那一幕彈出的總分鐘」（`introDraft` 清、`skipIntro` 寫），不另存欄位、不改存檔格式。
- 「日」＝遊戲時間的日曆日（`floor(總分鐘 / 1440) + 1`，和畫面上的「第 N 天」一樣，午夜換日）。決定理由：畫面上看到日期變了才算隔天；`segmentDayOf`（深夜算前一天）是排事件與班表用的，不是玩家看到的日子。**這是暫定讀法**（暫定寫進 DATA 14.3 節）：如果希望「睡過 08:00 的每日結算才算隔天」，改成比對 `dailyCrossings` 的日界線即可，一行。
- 真實時間完全不看（測試把 `Date.now` 撥快五天，不影響結果）。
- 只影響 `door` 線（七條出身線）；`block` 線（含阿蓮線）仍是「離開再進來才再問」，沒有動。
- 設計書：DATA 14.3 節 `door` 一列與 14.10 節 `skipped` 一列；QUESTS 出身共通規則的「開頭」與七條線各自「開頭的說明」那一句。

## 三、桃桃七號（桃子屋蜂巢店）全天班

### 查證
- 資料現況：`npc_peachy_7` 的出沒表是 `b_hive_atrium`／`F2`、六個時段（NPCS 14.2 的「全」），店（`convenience_store`，種類沒寫 `hours`，`block.facilities.F2` 沒寫 `open`）本來就是全天營業；DISTRICTS 也寫「二十四小時營業」。所以「人在不在店裡」與「店開不開」其實已經對。
- 實際的缺口（跑正式包量到的）：她的那一列沒寫站位「顧店」，所以走進店裡時櫃檯後面顧店的是**無名店員**（`npcs:clerk:b_hive_atrium:F2:host`，名字「店員」）；桃桃七號本人只是站在店裡的客人位置。設計書的行程文字也還寫著「清晨、上午、中午：她在倉庫的充電座上關機」「夜班店員」，和「班表 24 小時」矛盾，世界書（`lore_entry`「桃桃七號」，AI 讀的）也是同一段話。
- 結論：不需要引擎。改設計書與轉換器讀得到的三處：

### 做法
1. `NPCS.md` 14.2 節那一列：站位欄寫「顧店」（轉換器 `world_haunts.py` 本來就讀這欄，寫成 haunt 的 `post: 'host'`）。說明欄寫明全天班。
2. `NPCS.md` 桃桃七號條目的「住處」「行程」改成全天在櫃檯顧店（充電座在櫃檯後面、一邊顧店一邊充電、深夜沒客人的兩個小時對著監視器說話）。**行數不變**（世界書的出處 `NPCS:428` 是標題行號，不能讓後面的行移動）。條目的標題「夜班店員」沒改：標題文字是世界書出處與 `npc.occupation` 的來源，改了要連動世界書與 npc 資料；留給總指揮決定（見回報的待決定）。
3. `tools/import/lore/prose.json`：桃桃七號那一條世界書的「她『住』在……」「桃桃七號的一天」兩句，照新行程重寫（同一份內容，AI 讀的就是這裡）。
4. `SITES.md` 16.6 節「不寫 `hours`（全天）的種類」那一句，在 `convenience_store` 後面補一句：桃子屋二十四小時營業。**沒有在「個別的店」表加一行 `open: {}`**：`tests/data/0r-5-data.test.ts` 的 OPEN 表與「兩張表之外的店不寫 open」會擋，而種類本來就是全天，加了只是重複。

## 四、驗收（暫存包）

- 暫存包做法（和 0cg 一樣，沒有跑 `build_all.py`、沒有動 `engine/packs/`）：把 `docs`、`tools`、`engine/data` 複製到 scratchpad 的 `repo/`，在那裡依序跑 `quests.py`、`facility_rooms.py`、`world_people.py`、`npc_shells.py`、`world_haunts_late.py`、`legacy_copy.py`（含 `--picks`）、`bond_life.py`、`lore_build.py`，再 `build_all.py --pack-only`，產出 `repo/engine/packs/base/pack.json`。和現行正式包逐筆比對，有意的差異只有三筆：`quest/fx_lian`（`start`）、`npc/npc_peachy_7`（haunt 多 `post: host`）、`lore_entry/lore_npc_012`（桃桃七號的世界書）。（改完整順序重跑 `world_people`→`npc_shells`→`quests`→`world_haunts_late`→`legacy_copy`→`bond_life`→`lifepath`→`lore_build` 之後，只剩這三筆；`check-pack` 暫存包 0 個錯誤、警告 1042 個，和正式包一樣。）（過程中 SITES 16.6 的個別店表曾加過一行 F2 `open: {}`，會讓 `block/b_hive_atrium` 多一筆，後來因為 0r-5-data 的 OPEN 表擋而拿掉，見三、做法 4。）
- `engine/tests/features/0co-origin-followups.test.ts`（用 `CPP_0CO_PACK=<暫存包>`；資料包重建之後不用環境變數）：
  - 資料：`fx_lian` 是 `block`／`b_hive_atrium`／`F1`、有字；桃桃七號的出沒表全時段、寫 `post: host`、沒有星期限制；店是超商種類、營業時間沒有限制。
  - 七個出身：開新局任務簿是空的（沒有阿蓮線、也沒有出身線）、出門略過出身線之後也沒有阿蓮線。
  - 第一次走進阿蓮雜貨：街區入口不彈；走上 F1 才彈（字照資料）、接下來才開頭（via `block`）、只開一次；選「現在不管」離開再進來才再問。
  - 門口：同一天進門再出門多次不問；晚上睡一覺（隔天）第一次出門再問；再略過又是當天不問；接下來之後不再問。午夜換日（第 3 天 23:55 不問、第 4 天 00:10 問）；真實時間撥快五天不影響。
  - 桃桃七號：第 3～9 天、六個時段，`whereIs`／`whereNow` 都在 `b_hive_atrium`／`F2` 且 `post: host`、店開著；每個時段走進店，`counterOf` 的顧店人都是 `npc_peachy_7`（改前是無名店員）。
- 其他驗收見回報（0cg 測試、M6-quest*、tools/import 的 python 測試、smoke、`npm run layers`、`python3 tools/docs/check.py`、暫存包的 check-pack）。

## 五、需要總指揮重建資料包

跑 `python3 -I tools/import/build_all.py`。預期 `engine/packs/base/pack.json` 只有：`quest` 的 `fx_lian`（`start` 變成 `{ kind: 'block', block: 'b_hive_atrium', facility: 'F1', text }`）、`npc` 的 `npc_peachy_7`（haunts 多 `post: 'host'`）、`lore_entry` 的 `lore_npc_012`（桃桃七號世界書的住處與一天兩句）三筆不同。重建前 `0co-origin-followups.test.ts` 用預設的正式包會紅（資料還是舊的），這是預期的。另外 `tools/import/tests/test_imp33.py`（世界書出處對得上、設計書沒變）與 `test_0r6.py` 的「顧店列數對包」兩條，在重建前會因為 out/ 還是舊的（`lore.todo.json` 記的 NPCS.md 雜湊、`npc.json` 的顧店列數）而紅，重建（`build_all.py` 會先跑 `lore.py` 與 `world_people.py`）之後就過；我在暫存目錄照同樣順序重跑過，兩條都過。重建後也請跑 `0r-5-data`、`0r-6-named`（顧店人數、小地圖）確認。

## 六、請測試 session 重驗

1. 七個出身開新局：任務簿（日誌）完全是空的（連阿蓮線也沒有）。
2. 出門：彈出出身線的相遇；選「現在不管」，再進門再出門（當天）不再問；睡一覺到隔天，第一次出門再問。
3. 走進阿蓮雜貨（走上 F1 的格子進店）：第一次彈出阿蓮線的開頭那一幕；蜂巢、企業出身在出身線 ① 之前就會先看到它，選「現在不管」後離開再進來才再問。接下來之後阿蓮線 ① 在店裡的節點照舊。
4. 桃子屋蜂巢店（天井市場 F2）：任何時段走進去，櫃檯後面都是桃桃七號本人（名字、對話選單、買東西的功能掛在她身上），不是「店員」；深夜也不打烊。
5. 真 AI 開著時，世界書的桃桃七號行程（全天顧店、不再說清晨到中午關機在倉庫）是否被 AI 用對。

## 七、規格問題與待決定（請總指揮裁決）

1. 阿蓮線 ① 沒有「縮短版」：見一、設計上的取捨。
2. 「隔天」用日曆日（午夜換日），不是 08:00 的每日結算：見二。
3. 桃桃七號條目的標題「夜班店員」（`NPCS.md` 第 428 行、世界書 comment、`npc.occupation`、`jb_peach_night` 打工「桃子屋蜂巢店・夜班」）沒改：標題與打工是另一個題目（玩家打夜班的工），要不要改成「店員」請總指揮決定；改標題要連動世界書出處。
4. 開頭那一幕在阿蓮雜貨與出身線 ① 同一地點時，蜂巢、企業出身會連續看到兩個「阿蓮問你吃飯了沒」；目前文字刻意寫成同一個口氣，沒有去重。
