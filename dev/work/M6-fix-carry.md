# M6-fix-carry

- 交給：cpp-feature（sonnet）
- 目標：M5 收尾之後留下的引擎欠帳（dev/work/M5-closeout-notes.md 末節「M5 收尾之後留下的」引擎那幾條，和「12-02 排進收尾但移到第二輪」的兩條），一次收掉；不加新玩法。
- 規格出處：dev/work/M5-closeout-notes.md 末節；MEDIA 2.2 節（攝影臂、針孔）；CYBERSPACE 4.1、3.2 節（化身、SKIN 店）；OPINION 第 7 節（編輯台）；MEDIA 4.2 節（超領公帳）；COMMISSIONS 第 8 節（輿論委託的收穫）；dev/adr/0021 W90、W91；dev/adr/0020「實作補記：M5 收尾修正批」各組。
- 可以改的路徑：`engine/src/features/media/`、`engine/src/features/deck/`（只有化身那一塊：`avatar.ts` 與它的入口）、`engine/src/features/opinion/desk.ts` 與 `index.ts` 的匯出、`engine/src/features/fixer/`（只有 `PayoutRecord` 與結算那一處）、`engine/src/features/channel/`（只有超領公帳的規則欄位）、`engine/tests/features/M6-fix-carry.test.ts`（新）、與上面改動有關的既有測試、dev/invariants.md（814～823）。
- 可以用的介面：`k.grid.usesOf`、`k.content`（設施種類）、`k.effects.register`、報告的 `triggers`、`state.location`、既有的 media 狀態與 `media.cameras` 掛點、`desk.ts` 的 `seatsOf`、fixer 的結算函式、channel 的 `DEFAULT_…` 規則表。
- 不可以做的事：不改核心；不改 `ui/`（介面那一半是 M6-fix-carry-ui）；不加事件內容；不 import 別的功能；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **夾著的攝影臂與藏著的針孔留在現場**（W91）：
   - 夾上一支攝影臂（現有的入口）時，那一件物品**離開背包**（`item` 變更 −1），記進 media 的狀態 `placed[]`：`{ id, kind: 'arm' | 'pinhole', item?, grade, at: { district, block, facility }, since }`。藏針孔同樣記一筆（沒有物品）。現有「在這個地點才錄」的判斷改讀 `placed`。
   - 回到同一個地點（三欄都一樣）時 `k.grid.usesOf` 列「收回攝影臂」「拆掉針孔」：攝影臂回到背包、針孔那一筆拿掉；不在那個地點時沒有這兩項。戰鬥中的「收走夾著的」照舊只收這裡的。
   - 走進一個有 `placed` 的地點（報告的 `location` 換到那裡）時，那一份報告帶觸發點 `cam_found_chance`（`where` 帶 `district`、`block`、`facility` 與 `placed` 的 id）；**不自己擲被發現**，交給事件（範圍 `street` 的資料）。效果 `cam_lost { id }`（`ai: false`）：拿掉那一筆，攝影臂不回背包。
   - 舊存檔：夾著的資料在舊的欄位裡的，讀檔時搬進 `placed`（物品若還在背包照舊扣一件）。
2. **化身的外觀只在特定設施換**（W90）：化身的**詞條**（性別、外觀詞條、加裝、尾、觸手）的入口加一條件：站在設施種類帶 `avatar: true` 的地方（網內街區的 SKIN 店這一類；設施種類的欄位是資料，載入檢查收 `avatar` 是布林）；不是時擋下，原因「化身的樣子要到 SKIN 店改。」。**自由描述照舊隨時可以改**（拆成兩個入口或在入口裡分辨；不改存檔的形狀）。建角時的化身不受影響。
3. **opinion 匯出 `seatsOf` 的原因**：`seatsOf`（`desk.ts`）現在只回座位；加一個 `seatsBlock(k, state, raw, passives): string | null`（坐太多人時回「編輯台最多坐 N 個人。」，N 從規則表讀），匯出；`seatsOf` 的行為不變。
4. **fixer 的 `PayoutRecord` 帶 `opinion_reward`**：輿論委託做完時給的訂閱與公信力（COMMISSIONS 第 8 節；M5-fix-bugs 的 B070）記進結算的那一筆：`opinion_reward?: { subs: number; credibility: number; grade: 'major' | 'minor' | 'draw' | 'lost' }`。只加欄位，不改給的數字。
5. **超領公帳的規則欄位**：channel 現在寫死「每超過多少，那個勢力好感 −1、敵對值 +1」；把好感與敵對值的量做進 `channel_rule`（`overdraw: { per, favor: -1, hostility: 1 }`），預設照舊。
6. **補測試（M5 沒驗到的）**：寄放處（M5-fix-bugs B049）的三條成功路徑——家具超載進寄放處、沒有家時給的家具與箱子內容進寄放處、搬家時超出的進寄放處——各一條（用 testkit 直接造超載的狀態，不必經過介面）；店長那一處的互斥（頻道編制、店長、派工同一週只能一件；換下來當週其他兩處都灰掉、原因句對）。只寫測試；**測出 bug 不在這一張修**，寫進回報（總指揮開 bug 報告）。

## 驗收條件（`engine/tests/features/M6-fix-carry.test.ts`）

- 夾上攝影臂之後背包少一件、`placed` 多一筆；換一個地點不在現場時錄不到；回到原地「收回」之後背包多回一件、`placed` 少一筆；`cam_lost` 拿掉之後收不回；走進有 `placed` 的地點那一份報告帶 `cam_found_chance`；舊存檔讀進來搬得對。
- 不在 `avatar: true` 的設施上改詞條被擋、原因句對；自由描述照樣改得了；在 SKIN 店改得了。
- `seatsBlock` 超過上限回句子、沒超過回 null；`seatsOf` 的結果和改之前逐位元組一樣。
- 輿論委託做完的結算記錄帶 `opinion_reward`，數字和實際給的一樣；非輿論委託沒有這個欄位。
- `channel_rule.overdraw` 改數字之後超領的後果跟著變；不寫時和改之前一樣。
- 寄放處三條、店長互斥各有測試（紅的照實回報）。
- 既有的 `M5-media-*`、`M5-opinion-*`、`M5-fixer-opinion`、`M5-channel*`、`M3-deck*` 測試全過（有字面要跟著改的寫進回報）；`npx tsc --noEmit` 0 錯。

## 依賴

無。和 M6-core-hull 同一步做。

## 完成時回報

改了哪些檔、測試結果、寄放處與店長互斥測出來的問題、MEDIA 2.2 與 CYBERSPACE 4.1 要跟著改的句子（W90、W91 寫進設計書的位置）。

## 做完了（2026-12-03，cpp-feature）

- 六項都做完。新測試 `engine/tests/features/M6-fix-carry.test.ts`（31 條）；不變式 814～823 寫進 dev/invariants.md，並在 300、699、703、767、518 標明被取代或改寫的說法。
- 測試：新檔 31 全過；相關既有（`M5-media*`、`M5-opinion*`、`M5-fixer-opinion`、`M5-channel*`、`M3-deck*`、`M4-scene-net`、`M4-followups`、`M2-fix-bugs`、`M5-home*`、`M5-commission-opinion`、`M2-fixer-pay`、`M5-changes.whitebox`、probe/media、`tests/smoke`）60 檔 1647 條全過；分層檢查 `tests/core/layers.test.ts` 29 條過；`npx tsc --noEmit` 0 錯；ui 的 `M5-ui-media`、`M5-ui-live` 50 條仍過（介面那半是 M6-fix-carry-ui）。紅 0。
- 既有測試跟著改的字面：`M5-media-cam`／`M5-media-pov`（`cams`/`uid` 改 `placed`/`id`、夾上後背包少一件、換地方改成「帶 uid 一律擋」、原因句「背包裡的攝影臂都是戴著的：先把戴著的拆下來。」）、`M5-changes.whitebox`（`media.cam` 的形狀）、`M2-fix-bugs`（B022 清單加 `cam_lost`）、`M5-media-chain`（掃原始碼：`battle.ts` 也讀背包）、`M4-scene-net`／`M4-followups`（改詞條要站在 avatar 設施）。
