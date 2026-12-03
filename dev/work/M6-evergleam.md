# M6-evergleam

- 交給：cpp-feature（sonnet）
- 目標：新功能 `evergleam`：永晝園的 M6 範圍——從群落的園門進、四層（前庭、園區 A、園區 B、原點）、歡迎回來廳與湯屋的給與取、休息室與「留一會兒」、出口鈴（層 1、2）、原點的推薦與首領、沉溺的各項、戰敗（`_plain`）、不能直播。
- 規格出處：CYBERSPACE 8.9 節（**「M6 的範圍」的表是範圍**；遊程、園區表的歡迎回來廳與湯屋兩列、原點的推薦、和 8.1、8.6 不一樣的地方、沉溺怎麼漲、休息室、打輸會怎樣、沉積、能不能反覆去、和別的系統、篩選關掉時）、8.7 節（兩座共通的規則）；DATA 第 10 節（`evergleam` 的欄位、`sink` 的永晝園那一欄）、6.2 節；dev/adr/0021 第十一節、W71～W77。
- 可以改的路徑：`engine/src/features/evergleam/`（新）、`engine/src/features/index.ts`（加 `evergleamFeature`，排在 `colonyFeature` 之後）、`engine/src/features/live/`（**只有一處**：開播前看所在的地圖實例 `ext.no_live`，W77）、`engine/tests/features/M6-evergleam.test.ts`（新）、dev/invariants.md（1202～1216）。
- 可以用的介面：netrun 的活動（`launch`，`setup.region`）、`netrun.round`／`netrun.close`／`netrun.foe_ref`／`netrun.finish_request`、M6-netrun-sink 的 `sink` 區（數字照 DATA 第 10 節的永晝園那一欄）；`k.grid.usesOf`（園門 `colony_door`、休息室、出口鈴）；`k.battle.on`（`battle.start`、`round.start`）、`k.battle.modifier`（`hit`、`load_taken_pct`、`ai_target_pct`）、`activity.end`（戰敗被接受）；效果 `tendency`（有人註冊才給）；`sinkUpChanges`；`actor.condition`（`habit:`）；`k.content`（碎片：M6-evergleam-foes 的格式、`rogue_ai` 的篩選）；`tagsAllowed`。
- 不可以做的事：不改核心、不改 netrun、不改 colony；標本室、遊行大道、標本館與後台的門、第五層、詞條、休息室的流竄 AI 路過、舊客人的任務線、舊母帶與具名構裝、成人場景版的戰敗都不做（8.9 的「之後補」欄）；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 規則表 `evergleam_rule`（`overridable`）：`region`（`net_region` 的 `evergleam` 一筆：`map_kind: 'evergleam'`、11×9、`carve` 28～36、`pressure: 'sink'`、`sink`（`enter` 2、`layer` 3、`layer_deep` 4、`deep_from` 3、`step { 4, 1 }`、`battle` 1、`pleasure_mult` 1.5、`hit_cap` 6、`unplug { 12, 8, 25, 2 }`、`lock { 80, composure, grade }`）、密度、`safe` 不寫）、`layers`（四層：名字與等級 IV、IV、V、V）、`doors`（`welcome` → A 歡迎回來廳、B 湯屋；`bath` → A 湯屋、B 歡迎回來廳）、`bells` `[1, 2]`、`stay`（留一會兒：沉溺 +2、傾向經驗 +1）、`defeat`（`event: 'df_polluted_evergleam_plain'`、`sink: [1, 4, 4]`（1d4＋4）、`down` 2、`habit_days` 14、`loss` `[1, 4]`）、`calm_at` 60、`sediment`（d6 六列；6 沒有舊母帶時重擲成夢的樣本）。
- 內容種類 `evergleam_zone`（`overridable`；`welcome`、`bath` 兩筆：`{ id, axis, give, take }`，`give`／`take` 是封閉的鍵：`battle_hp_pct`、`battle_load`、`sediment_plus`、`battle_sink`、`leave_toll`、`rest_full_hp`、`spotlight`、`no_load_decay`、`step_sink`）。
- 狀態 `state.ext.evergleam = { run?: { door, zones: [A, B], layer, bells: number[], toll?: Array<{ item }>, spot?: { round, unit }, boss_tag?: string }, seq }`。
- 地圖實例的 `ext`：`no_live: true`、`taint: true`（資料慣例；live 與 netcombat 讀）。
- 報告：`evergleam.enter`、`evergleam.layer`、`evergleam.stay`、`evergleam.toll`、`evergleam.bell`、`evergleam.close`、`evergleam.end`。

## 要做的

1. **進園**（W71）：回答 `k.grid.usesOf` 的 `colony_door` 格（colony 判斷門開了才列；evergleam 只在 colony 已經判斷開的那一格列「走進去」——讀 colony 的 view 不行（不 import），所以**兩邊用同一份條件重算**：W81 的條件寫在 evergleam 的 `doorOpen(k, state, zone)`，和 colony 的那一份一樣，測試兩邊對同一組狀態答案一樣）；`launch` netrun（`setup.region` 照 `evergleam_rule.region`、四層、`grade` 照層、`seed` 照固定亂數）；地圖實例寫 `no_live`、`taint`；照門擲出 A、B。
2. **遭遇**（`netrun.foe_ref`）：前庭與原點的敵人照 8.9「原點與前庭的敵人」（測試資料的兵種清單）；園區照那一軸的碎片（過篩選；M6-evergleam-foes 回報的過濾規則）；層主從那個園區標「主」的碎片擲、`rank` 升 `boss`、記 `boss_tag`；原點照全隊的傾向標籤抽那一軸的碎片（沒有標籤的人隨機）、掉落多擲一次（W75）；首領「永遠的接待員」（測試資料）。
3. **給與取**（W72）：歡迎回來廳：每場開始全隊生命 +10%（上限內）、感載 −5；這一層的沉積多擲一次；每場結束每人沉溺 +1（另於 `battle` 的 +1 之外）；離開這一層時每個這一層拿到的沉積一筆帳：交出那一件或沉溺 +2（玩家逐筆選：`evergleam.toll` 的入口，未選完不能往下一層）。湯屋：休息室的短休生命回滿；每輪開始照固定亂數照亮一人（命中 +1、受到的感載 ×1.5）；這一層探索回合不消退感載（`net_load_decay` 視為 0：給 netrun 的 `setup` 一個覆寫，或回報要 netrun 加一個欄位）、每 3 個探索回合沉溺 +1（另於 `step` 之外）。
4. **休息室與留一會兒**（W73）：休息點照 8.1（感載歸零、餘韻全消、RAM 回滿）；多一個選項「留一會兒」：生命全滿、清掉一個負面狀態（不含 `habit:`）、沉溺 +2、這一層的園區那一軸的傾向經驗 +1。
5. **出口鈴**（W74）：層 1、2 的安全點：站上去免檢定登出、東西全帶（`evergleam.bell`）。層 3、4 沒有，要拔線就走檢定。
6. **原點通關**：打贏接待員 → 「散場」：出口自動打開（`netrun.finish_request` 以 `done` 收掉、東西全帶；`evergleam.end`）。
7. **60 以上溫和**（W70）：沉溺 ≥ `calm_at` 而且這一場還沒攻擊過的人 `ai_target_pct` −100；撈沉積多擲一次。
8. **戰敗**（W76）：`battle.start` 記 `origin.ext.defeat_event`（資料有那件事件時）；戰敗被接受 → 每人沉溺 +1d4＋4（照固定亂數）＋2、主角 `habit:<boss_tag>` 十四天（層主還沒出現時擲那個園區標「主」的一筆）；倒下丟東西 d6 1～4（netrun 的帶出去才算數照 8.1，這一區的機率給 netrun 的 `setup`；沒有欄位就回報）。
9. **不能直播**（W77）：live 開播前看所在的地圖實例 `ext.no_live`，有就擋（原因「牆外沒有訊號出去。」）；也不加豔名（這一張確認 live 與 fame 的來源在園裡不發）。
10. **篩選**：兩個園區各至少一位流竄 AI 沒被篩掉才開門（W81，和 colony 同一份條件）；某一位被篩掉 → 牠的碎片不出現、層主改擲同軸別的「主」；對象的性別與類型全部找不到時戰敗走 `_plain`（M6 一律是 `_plain`）。
11. 給畫面的：`evergleamView(k, state)`（第幾層、園區的名字、給與取的一句說明、這一層的帳、出口鈴、每個人的沉溺）。

## 驗收條件（`engine/tests/features/M6-evergleam.test.ts`；兩個測試群落、11 筆碎片、接待員）

- 從門町進：A 歡迎回來廳、B 湯屋；從湯屋街進：反過來；門沒開時沒有「走進去」。
- 沉溺：不碰快感、不倒下、不留一會兒、兩個園區的「取」照算的一趟，各層的增量照 8.9 的表；和「估一趟」對得上（不算快感與取約 +30）；快感 ×1.5 夾 6。
- 歡迎回來廳：開場 +10% 與 −5、每場結束 +1、離開時的帳（交出或 +2，未選完不能往下）。湯屋：短休回滿、照亮的人命中 +1 與 ×1.5、感載不消退、每 3 個探索回合 +1。
- 留一會兒、出口鈴（層 1、2 有、3、4 沒有）、拔線 DC 12＋沉溺÷8、80 以上 `lock`。
- 原點：推薦照標籤、掉落多擲一次、打贏「散場」。
- 戰敗：沉溺 +7～10（含倒下 2）、`habit:` 十四天、丟東西的機率。
- 開播被擋、原因句對。
- 篩選：關掉一位 → 牠的碎片不出現、層主改擲；關掉一整個園區的 → 兩扇門都不開。
- 拿掉 `colony`：沒有門、永晝園進不去，其餘照常；拿掉 `evergleam`：colony 的門只有灰掉的「推門」。
- live 既有的測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

M6-colony、M6-netrun-sink、M6-evergleam-foes。

## 完成時回報

改了哪些檔、測試結果、live 改的那一處、netrun 缺的 `setup` 欄位（感載不消退、丟東西的機率）、CYBERSPACE 8.9 要跟著改的地方。
