# 0fa 生命軌跡認識的人叫「街坊」（F7；使用者 2026-12-10）

## 問題
測試 session 從玩家角度回報（`dev/reports/0s-feature/create-save.md` F7）：生命軌跡帶來的朋友、仇人、舊情人叫「街坊」「街坊2」「街坊3」，開場紀錄與開場白也這樣寫。使用者另指出：生命軌跡自帶的關係 NPC 應該有正常的名字。

## 根因
- 「街坊」是 `engine/src/features/npcs/generate.ts` 的最後退路：名字池抽不到時用身分類加編號（`街坊`、`街坊2`…）當名字。
- 抽不到的原因在 `engine/src/features/npcs/creation.ts` 的 `homeDistrict`：建角時生成這些人要先決定「住哪一區」（名字池依區查 `npc_gen.names`），它只看出身的 `home`，而正式包的 `home` 是一句話（「蜂巢四號塔的單位」），不是街區或區的 id；建角時主角也還沒站在哪一區，所以回傳空字串，查不到 `npc_gen`，名字池全空。
- 出身開局住哪，正式包是寫在出身的 `residence`（→ 住處的 `district`，也是 `features/home` 開局站的那一處）。
- 為什麼企業出身的朋友有正常名字：朋友帶 `faction_from: origin`，勢力自己有名字池（`name_pool.factions`），勢力的池不需要區；仇人、舊情人沒有勢力，就掉到佔位名。
- 同一批的人名字不重複是 `creation.ts` 的補救（撞名加編號）造成的「街坊3」「街坊4」，區找對之後不再觸發（真有撞名由 `takenNames` 與抽名重抽處理）。

## 規格出處
- `docs/systems/CHARACTER.md` 第 3 節：「擲出來的人照 NPC_SYSTEM 的規則生成（名字由程式產生），所屬的勢力與出身有關。」
- `docs/systems/NPC_SYSTEM.md` 4.1 節第 11 步、4.2 節：名字一律由程式產生，看出身與勢力；名字池依區的權重，勢力有自己的池時先用勢力的；重複就重抽，用完才加編號。
- 性別與名字對得上：`npcs/genName.ts` 照生成的人的性別從池的女名、男名、中性名抽（0f0 另處理稱呼與代名詞）。

## 改法
只改 `engine/src/features/npcs/creation.ts` 的 `homeDistrict`：
1. 出身的 `residence`（查得到住處、住處的 `district` 是真的區）→ 用那一區；
2. 沒有才是原本的 `home`（街區或區的 id）；
3. 再沒有用現在站的那一區；再沒有是空的（和以前一樣）。
沒有改資料與轉換器，沒有動正式包；開場紀錄、關係清單、說話視窗都讀同一個生成的人，名字一處產生，所以三處自然一致。

## 沒有擴大的範圍（0fn）
出身帶來的夥伴有兩條不同的路：
- 生命軌跡的朋友（`roster: true`）：經 `npcs/creation.ts` 生成，親密度照條目的 `affinity`（朋友 +25～+40，已經是「熟」）。名字問題在這一段，已修。
- 出身自帶的固定夥伴（`origin.roster`，例：雷、小麥）：由 `features/roster/ops.ts` 的 `originRosterDrafts` 放進名冊，不經 `npcs/creation.ts`，親密度是 0，關係清單顯示「生0」。這是另一段程式，所以 0fn 的「出身夥伴起始給熟識階段」與「生」改寫階段全名與門檻（UI）**沒有在這張單做**。

## 重驗點
- 引擎：`engine/tests/features/0fa-lifepath-names.test.ts`（七個出身、正式包、家人／朋友／仇人／舊情各一，名字不是「街坊／行者／職員＋編號」、不重複、不和出身固定夥伴撞名、同一個人各處同名）。
- 瀏覽器（Playwright，AI 關，照玩家的流程建角、第 5 步按「擲」、開始）：七個出身的開場紀錄與關係清單都是正常的名字，例：蜂巢「寶拉·墨菲是你出身帶來的夥伴」「親密度（蕭欣然）−25」「親密度（三浦哲也）+10」，關係清單同名。截圖在 scratchpad 的 `shots/0fa/<出身>/`（不進 repo）。
- 本機的 `engine/tests/long/formal-npcs.test.ts`「固定 NPC 抽查」有一條紅燈（`ActionBlocked: 阿蓮「帳」正在進行`），HEAD 版的 creation.ts 也一樣紅，和這張單無關（疑似 0f9 的帳單改動）。

## 不變式
不變式 2986：生命軌跡帶來的人（家人、朋友、仇人、舊情人）的名字來自出身開局住處那一區（或所屬勢力）的名字池，不是「街坊」「行者」「職員」加編號的佔位名；同一批不重複。
