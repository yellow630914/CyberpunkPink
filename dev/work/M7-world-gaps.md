# M7-world-gaps（推遲功能補接 第 B11 批；總指揮 2026-12-04）

- 交給：cpp-feature（sonnet）
- 目標：把「世界」這一側推遲的幾項接上：要地的層危害 `hazard` 與入口警報 `alarm_minutes`；任務區域的長休與營地、每週輪替小圖、淹水與漲潮、區域狀態觸發的重擺、整張重新生成；核對 quest 的「逐筆剔除留給 M7」並收尾；垃圾滑道的區域條目（已有，核對）。
- 規格出處：SITES 1.3 節（守備、增援）、第 11 節（任務區域：刷新、安全點、淹水）、第 15 節（`hazard`、`alarm_minutes`）；DISTRICTS 1.3 節（只有骨場是隨機生成、荒地邊緣輪替）、第 2 節（增援）；DOWNTIME 第 2 節（睡一覺）、6.2 節（淹水）；DATA 14.4（要地與任務區域的欄位）、14.12 與 15.3（逐筆剔除）；dev/work/audit-deferred.md「世界與劇情」；M7-plan 第 8 節 B11；ADR 0021 W100、W104、W108、W109。
- 可以改的路徑：`engine/src/features/sites/`（新檔 `hazard.ts`、`alarm.ts`、`flood.ts`、`regen.ts`；改 `model.ts`、`areas.ts`、`areaRun.ts`、`enter.ts`、`floors.ts`、`index.ts`）、`engine/src/features/quest/check.ts`（只改註解）、`engine/data/schemas/{site,area,area_rule}.json`、`engine/data/rules/area_rules.json`、`engine/tests/pending/M7-world-gaps.test.ts`（完成後搬到 `engine/tests/features/`）、dev/invariants.md（1640～1659）、docs/（SITES、DATA、DISTRICTS 的同步）。
- 不可以做的事：不改核心（`engine/src/core`）；不 import 別的 L6 功能；不動 `ui/`；不碰 B3（AI 接線）的檔；內容資料只放測試自帶的最小假資料（`engine/data` 的內容類是暫定示意）；**不審核**——玩家匯入的世界包只查格式。
- 完成時回報：改了哪些檔、不變式號碼、測試數、暫定的地方、要架構師或介面接的事、等使用者決定的題目。

## 新的格式與鍵

### 要地（`site`）

- `floors[].hazard?`：`{ strain_per_stage?: 0～100, resist?: { attr, skill?, dc: 1～40 }, fail?: { immersion?: 1～10, load?: 1～100 } }`。至少寫 `strain_per_stage` 或 `resist` 其中一樣；`fail` 要和 `resist` 一起寫；不認得的鍵是格式錯誤。
  - 每進一層算一次：進入、走樓梯換層、事件換層、從地下通道回到另一處的那一層；同一層裡走動不重算。任務區域與其他地方不讀。
  - 主角的感載 +`strain_per_stage`（最多加到感載上限 −1）；擲一次 `resist`（`rollCheck`，亂數用途 `sites/hazard/<要地>/<層>/<第幾次進來>`，變更帶 `{ op: 'rng', advance: 1 }`）；失敗：沉溺 +`immersion`（走核心 `sinkUpChanges`，調校的 `sink_resist` 照算）、感載再 +`load`（同一條夾值）。
  - 報告：進來與換層的那一份報告多帶時間軸拍子 `site.hazard`（感載）與 `grid.roll`（檢定）；走樓梯換層時另接一份 `sites.hazard` 報告（`GridEffect.followUps`）。
- `entries[].alarm_minutes?`：1～1440。用這個入口進來（強闖）就拉警報：`run.alarm = { at: 進來那一刻 + 分鐘 }`；進來那一份報告多一拍 `site.alarm`。
- `reinforce?`：`{ foes, faction?, cover? }`（同入口的 `fight`）。警報時間到了，在玩家站的那一格開打（`origin.ext.sites.reinforce: true`）；沒寫就只說「警報響了，不過沒有人趕來」。有入口寫了 `alarm_minutes` 卻沒寫 `reinforce` 是載入警告。
- 警報進行中，要地裡每走一步花 `area_rule.alarm_step_minutes` 分鐘（預設 1；0 是走路不花時間，只剩事件與休息花的時間）；時間到了（含其他活動花掉的）的那一步響；一次警報只響一次（`run.alarm.done`）。離開、被丟出來、換到另一處要地時 run 重開，警報跟著結束。
- 查詢：`alarmLeft(state)`（還剩幾分鐘；沒有是 null）給畫面。

### 任務區域（`area`）

- `refresh.mode` 多三種：
  - `week`：每週輪替的小圖。`rotate?: [special_map 的 id]`（只和 `week` 一起），輪替表是 `[map, ...rotate]`，第 n 週用第 `(n−1) mod 長度` 張（第一個週一 06:00 起是第 1 週）；換了一週就關掉舊的、開這一週輪到的圖（不重擺）；同一週內存著同一份。
  - `state`：`refresh.state` 是區域狀態的 id。那種狀態在這個區的區域每新發生一次（key 不同），遭遇與藏貨重擺一次（第一次進去用作者的版面）；沒有進行中就沿用。「雨季的排水道：每次淹水」。
  - `regen`：整張重新生成。第一次進去與每隔 `days`（預設 1）天，用核心的生成器（`generateSheet`）重挖每一層。`gen?: { carve?: [最少, 最多], counts?: { M?, P?, L?, R?: [最少, 最多] } }`（只和 `regen` 一起）；預設每層挖 [25, 40] 步、R [1,1]、M [1,3]、P [0,1]、L [1,2]；區資料沒有對應的鍵（遭遇、陷阱、藏貨）的記號不放。地圖本身當樣板：層數、每層的 id、名字、大小、暗不暗照它；版面、標記、連接格換成生成的。生成保證：第 1 層恰一個 E、其餘層沒有、每層至少一個 R、樓梯成對、M／P／L 的 `kind` 是區資料的鍵、過 `sheetProblems`。
- `flood?`：`{ floors: [圖的 id], mode?: 'sink' | 'open', tide?: { per_day, high_hours, offset_hours? }, state?: 區域狀態的 id }`，`tide` 與 `state` 至少一樣；`floors` 不能包含第 1 層。
  - 淹水＝潮汐在高潮（每天 `per_day` 次，每次週期開頭起 `high_hours` 小時；週期 24 ÷ `per_day`，從 `offset_hours` 起算），或區域狀態 `state` 在這一區進行中（`districtStates`）。
  - `sink`（預設）：淹水時往 `floors` 那幾層的樓梯走不下去（停在樓梯上，說明原因）；`open`：只有淹水時才進得去。已經站在那幾層裡的人不受影響（不會被水困住）。事件的 `move { area, floor }` 不擋。
- 長休與營地：營地＝第 1 層的入口 `E`，或標記 `kind: 'camp'` 的安全點 `R`。站在營地列「睡一覺」：花 `camp_minutes`（480）分鐘、隊上每個人感載與餘韻歸零、生命回上限的 `camp_rate`（0.1）、發 `rest.done`（`sleep`，spot `camp`）、計數器 `sleeps:<週>` +1、觸發點 `rest`；兩次之間至少隔 `camp_gap_hours`（16）小時（記在 `state.ext.sites.camped`）。報告 `sites.camp`。
- 規則表 `area_rule` 多四欄：`camp_minutes`、`camp_rate`、`camp_gap_hours`、`alarm_step_minutes`（要地與任務區域共用這張表）。
- `areaView` 多 `flood: { active, blocked, mode } | null`；`refresh` 多 `state`；`nextDay` 也算 `regen`。
- 垃圾滑道：區域條目 `ar_chute`（`engine/data/world/areas.json`）已在 M6 收尾修正批（裁決 16）補上，這一張核對它載得進來並寫進測試；SITES 第 11 節的「缺 id」改成「已有」。

### 核對 quest/check.ts 的「逐筆剔除留給 M7」

M7-core-pack 已經做了世界包的逐筆剔除（`shell/game.ts`，DATA 15.3）：功能 `ready` 丟的 `ContentError`，訊息以「`quest/<線 id>：`」開頭的，歸給那一條線，只剔除那一筆。這一張核對：quest 的 `ready` 錯誤每一條都有這個前綴；玩家的包裡寫錯的一條線只丟那一條、其他照收、載入報告列出原因；內建的線被玩家的包整條覆寫後新版有錯，回到內建的版本；內建的包照舊整批擋下。做完把 `check.ts`、`index.ts` 的註解改成現況。

## 暫定

- hazard：只影響主角（隊友不加感載、不擲）；感載夾在上限 −1；`fail` 只有 `immersion`、`load` 兩種。
- alarm：增援時間只看入口的 `alarm_minutes`，不讀 DISTRICTS 第 2 節那一區的預設值（區的資料沒有這個欄位）；走路花時間只在警報進行中；事件的 `move` 不拉警報。
- 營地睡一覺自己算（不碰 features/rest 的「上次睡的時間」與「喘口氣次數」）；和睡在別處的間隔各算各的。
- regen 的預設數字、沒有數字的潮汐（`per_day` 2、`high_hours` 3 是範例，區資料自己寫）。
- 淹水不擋事件的 `move`；潮汐只看遊戲時鐘；`flood.floors` 要列所有被淹的層（只列最上面一層，站在更深一層往回走上去會被當成「從沒淹的層走進淹水層」而被擋）。
- regen 的樣板每一層大小要在 5～41（生成器的限制，載入檢查會擋）；生成器的「出口」要是標記，所以往下的樓梯先放一格 `X`（撤離點）、生成之後換成 `>`（SITES 的圖不能留 `X`）。

## 驗收

`engine/tests/pending/M7-world-gaps.test.ts` 全過後搬到 `engine/tests/features/M7-world-gaps.test.ts`；不變式 1640～1659（dev/invariants.md）；`npx tsc --noEmit` 的錯誤只剩別人的（本張沒有新錯）；`tests/core/layers.test.ts` 過；`python3 tools/docs/check.py` 0 問題。
