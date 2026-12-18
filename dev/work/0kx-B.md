# 0kx-B：測試 session 第 41 輪重驗的道具與資料錯誤（6 項）

來源：`r41`（分支 `claude/0s-real-ai`）。引擎為準：說明和引擎不一致時改說明；不開新機制；不為了困惑加說明文字。核心（L0–L5）一行都沒動；`ui/src/stores/engine.ts` 沒動；ui 只動 `lib/itemInfo.ts`（ItemInfo 的顯示）。

## 一、逐項結論

| # | 結論 | 做法 | 改在哪 |
|---|---|---|---|
| 1 活尾 | 效果有套到、沒有錯 | 實測正式包的活尾：用在對方身上之後，對方的座位上有 `parts_extra: ['tail']`、`part_sense: { tail: 10 }`（`partMod` 回 10），放的人沒有。每回合 +0 是設計：資料的 `scene` 沒有 `on_use` 的感載，掛載只有保養費（每次用出 40），尾的敏感只在有連接接在尾上時才算。畫面側的部位列（`ScenePerson` 的 chips）本來就列得出「尾」；敏感度數字畫面不顯示（`PartView` 沒有這欄），是介面要不要多顯示的事（見三）。未改 | 無（補測試鎖住） |
| 2 胸針鏡頭、髮飾麥克風 | 引擎有讀，不是沒接；原始鍵外露是顯示的錯 | 戴著時 `footage_cap`、`live_record_quality` 都進衍生數值（0km-CV 已有測試）。看不出生效的原因：素材品質上限 = min（`cap_base` 3 ＋ `footage_cap`，那一則的鏡頭等級），測試員的鏡頭是 I 級，上限本來就是 1；髮飾的紀錄品質加成也被同一個上限夾住。IV 級鏡頭戴胸針上限 3 變 4，這個有測。**說明句本身已經是白話**（「戴著時，素材品質的上限 +1。」），露出代號的是詳情的「效果」列：數值鍵 `STAT_NAMES` 沒有這兩個名字，退回鍵本身。修法：物品有說明、而效果的數值鍵沒有名字時，不列那一行（不寫死名字在介面；核心的名字表不動）。順手也解了同樣沒名字的 `bench_anywhere`、`cyber_strip_anywhere`、`no_bridge_log`、`style_value` 四個鍵的外露 | `ui/src/lib/itemInfo.ts`（`itemEffectsOf`） |
| 3 快駭程式 | 三件都是真的 | (a) 沒說明：資料與商品的 `desc` 本來就有（`programItem` 帶了），是介面的 `store.info()` 只查 `deck`、`construct`、`skin`，漏了 `quickhack`，查不到就空白——**在 `engine.ts`，交 0kx-C**（見三）。(b) 等級：引擎 `describePiece` 把快駭程式的 `grade` 寫成它有的最高級（4），商店標最低級（I）；改成「照這副甲板會跑幾級」＝它有的、不超過甲板的最高一級，甲板比最低級還低就寫最低級（`runsAt` 同值）。構裝與其他不動。(c) 開發備註：來源在 `docs/gear/ITEMS.md` 第 11.9 節駭鏈路那列的末尾「（控制版已刪，使用者 2026-12-05）」，刪掉。查全包，同類露出還有兩處：任務「第零號面具」一個節點文字的「（0cs-2 接）」（`docs/content/QUESTS.md`，線索照樣由 `clue` 給）、世界書條目「雷鳥」莫里森的標題「（使用者 2026-11-25 新增，細節待潤色）」（`docs/world/NPCS.md` 與 `tools/import/lore/prose.json`、`reref.json`）。設計備註欄（`design_note`）本來就不給玩家看，不算 | `engine/src/features/deck/state.ts`、docs 三處、`tools/import/lore/*.json`、重建的 `pack.json` |
| 4 內海面「被授權鎖住」 | 真的錯 | `netWhy` 只看 `off.why === 'lock'`，臨檢掃到違禁、合約逾期這類有期限的義體鎖也是 `why: 'lock'`（帶 `until`），被當成授權鎖。授權鎖沒有期限（要解鎖才開）。新增種類 `timed`：有 `until` 的 lock 寫「腦裡的甲板被暫時鎖住了（約 N 小時後解開）」；沒有期限的還是授權鎖 | `commission/assist.ts`、`commission/run.ts` |
| 5 無人機、「快取格裡沒有能用的道具」 | 不是錯，不改 | 句子是真的：無人機不是「使用道具」的那一類，是放進快取格後從技能清單放出；「使用道具」只列有 `use` 的道具。原因句沒有說成背包裡沒有，也沒有誤導，是玩家不知道無人機的用法（困惑類，不加說明）。未改 | 無 |
| 6 素材標題 `scan_sakura_checkpoint` | 真的錯 | 掃橋的事件是現場組的（id `scan_<點>`，不在內容裡），事件結束寫素材紀錄時標題退回 id。改成：內容有名字用內容的，沒有就用起它的那一方給的名字（掃橋 `setup.name`，例「警備局臨檢」），都沒有才是 id（M5-media-chain 的舊行為） | `media/record.ts`（`fromEvent`） |

## 新不變式（4233～4239）

不寫進 `dev/invariants.md`；總指揮統一編號。

1. （不變式 4233）**正式包的活尾用在對方身上之後，被掛的人的座位有尾部位、尾的敏感 +10，放的人沒有；資料沒有感載負載（每回合 +0 是設計）**。測試：`engine/tests/features/0kx-b.test.ts`。
2. （不變式 4234）**胸針鏡頭戴著時素材品質的上限 = min（3 ＋ 1，鏡頭等級）：IV 級鏡頭 3 變 4，I 級鏡頭仍是 1**。測試：`0kx-b.test.ts`。
3. （不變式 4235）**物品有說明、而效果的數值鍵沒有名字時，詳情不列那一行（不露 `footage_cap`），也不寫「沒有額外的效果」；有名字的照列；沒有說明的物品不吞**。測試：`ui/tests/fix/0kx-b-effect-names.test.ts`。
4. （不變式 4236）**快駭程式在構裝槽與候選上寫的等級是照這副甲板會跑的那一級（不是它有的最高級）；商品帶程式的說明、標最低級**。測試：`0kx-b.test.ts`。
5. （不變式 4237）**正式包玩家看得到的文字沒有「使用者 20xx」「控制版已刪」「工單 0x」「0xx-N 接」這類開發備註**（設計備註欄除外）。測試：`0kx-b.test.ts`、`tools/import/tests/test_0kx_b.py`。
6. （不變式 4238）**有期限的義體鎖（臨檢、合約逾期）讓腦裡的甲板失效時，內海面的原因寫「暫時鎖住、約 N 小時後解開」，不寫授權鎖；沒有期限的才是授權鎖**。測試：`engine/tests/features/0ke-c.test.ts`（有期限的鎖寫暫時鎖住；授權鎖照舊）。
7. （不變式 4239）**掃橋的事件留下的素材紀錄標題用掃橋的名字，不露 `scan_<點>`**。測試：`0kx-b.test.ts`。

## 三、交給別張單、待決定

- **交 0kx-C（改 `ui/src/stores/engine.ts`）**：`info(id)` 查內容的那一圈 `['deck', 'construct', 'skin']` 補 `'quickhack'`，快駭程式的商店「性能與功用」與背包詳情就有說明。`quickhack` 沒有 `grade`／`price`／`legal` 的單值（是 `grades` 與逐級陣列），照 `programItem`（`features/trade`）取：`grade` 取 `min(grades)`、`price`、`legal` 取最低級那一個，不要用 `grade ?? 1`。背包清單與商店「賣」分頁的等級來源同理（`withOtherKinds` 的 `constructOf` 只認構裝）。
- 待使用者決定：胸針鏡頭的實際用處很窄（只有鏡頭 IV 級以上才看得到 +1；髮飾麥克風同理被上限夾住）。要不要放寬（例如讓 `footage_cap` 也抬高鏡頭等級的夾制）屬平衡，這張單沒動。
- 待決定：要不要在場景畫面顯示部位的敏感加成（活尾的 +10）。`PartView` 沒有這欄，要顯示得加欄位與畫面。
- 「0cs-2 接」「使用者 2026-11-25」兩處是順手清的；其他設計書（docs）裡的「使用者 20xx」備註還很多，只有進到玩家可見資料的才處理。
