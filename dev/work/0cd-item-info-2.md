# 0cd：裝備詳細資訊補齊（0bb 的後續）

來源：使用者要求「把裝備詳細資訊補齊」。0bb（dev/work/0bb-gear-detail.md）做了共用的 `ItemInfo`（`ui/src/lib/itemInfo.ts`、`ui/src/components/ItemInfo.vue`），掛在建角、背包、裝備、商店、診所安裝、身體分頁；留下四件事。執行：cpp-ui。

- 狀態：完成（待總指揮驗收）
- 不可以做的事：不動 `ui/src/stores/engine.ts`（另一張單獨佔；需要的介面寫在下面「需要的引擎介面」）、`tools/import/`、`engine/packs/`、`docs/content/`、`engine/src/core/`、`engine/src/features/quest/`、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`。不改內容資料。不跑整套測試或 `tests/long`。不變式寫「(待編號)」。
- 最高準則：只讀內容與引擎、排版；沒有任何掃詞或過濾玩家匯入的東西（未登錄零件照 0bb 的做法，part 由宿主傳進來）。

## 1. 要補的四件事

1. 子網（角色的 NetTab）、診所的拆除（與換零件、修理、授權鎖）、名冊（roster）還沒掛 `ItemInfo`：補上，和已掛的畫面一致（卡片底下摺疊的「詳細性能與功用」，或詳情欄直接展開）。
2. 橋的容量沒有出現在詳情裡：補上。數值讀引擎（`capacityOfProduct` 與 `bridgeCapacityOf` 的 `BridgeCapacity`：晶片總量、四類各自的容量與組成），UI 不寫死、不算。
3. 正式武器缺藍圖：先查清楚是資料缺還是 UI 沒讀（結論在第 3 節）。
4. 盤點所有會列出義體、裝備、武器、道具的畫面，哪些還沒有詳情，一起補（第 4 節）。

## 2. 橋的容量

- `lib/itemInfo.ts`：`InfoSource` 多一個可選的 `bridge`（引擎的 `BridgeCapacity`）；有就多列：`bridge.chip`（晶片總量）與四類容量各一列（`bridge.meat`、`bridge.net`、`bridge.social`、`bridge.media`，值寫「容量（分到 a、補到下限 ±b、零件親和 ±c）」，只寫不是 0 的項）。`ItemInfo` 多 `isBridge`。零件（晶片、軟體）本身多列 `bridge.capacity`（晶片的總容量）與 `bridge.split`（軟體的配分），那是零件資料上寫的數字，不是算的。
- 匯出純函式 `bridgeCapRows(cap)`，`ItemInfo.vue` 在 `gear.info` 還沒帶 `bridge` 時，對「身上現在裝著的那一座橋」（`eng.body.bridge()?.bp === id`）用 `eng.body.capacity()`（引擎的 `bridgeCapacityOf`，含零件親和）補上。
- 還沒裝的橋（建角、商店、診所的候選）要靠引擎介面，見「需要的引擎介面」。

## 3. 正式武器缺藍圖：查證

查 `engine/packs/base/pack.json`（正式基本世界）與實際呼叫 `eng.gear.info`：

- 正式包裡武器全是 `blueprint`（`kind: 'weapon'`）82 筆，沒有 `category: 'weapon'` 的 `item`。82 筆都有 `stock`（原廠零件組合）、`class`、`carry`、`price`、`grade`、`legal`；實跑 `gear.info` 82 筆全部查得到，都有「類型、命中、骰數、射程」，其中 79 筆有穿透或彈匣等欄。所以武器的**性能那一半 UI 有讀**，也沒有「缺 blueprint 欄位」。
- 缺的是**說明文字 `desc`**：正式包的設計圖 325 筆（武器 82、護甲 96、義體 147）`desc` 全是 0 筆，所以所有武器、護甲、義體的詳情都沒有說明那一段。這是資料缺，不是 UI 沒讀（UI 有寫 `info.desc`，有就畫）。依規定不改資料，清單與建議寫在回報。
- 0bb 測試裡「正式包的武器目前是物品」是舊的說法（那是示意世界：測試預設世界是示意，`VITE_WORLD_DEFAULT=demo`）。示意世界的武器物品沒有 `w.*` 的列，說明裡有傷害與距離；不在這張單範圍。

## 4. 盤點：列出義體、裝備、武器、道具的畫面

| 畫面 | 列的東西 | 之前 | 這一張 |
|---|---|---|---|
| 建角第 6、9 步 | 橋、義體、裝備 | 有 | — |
| 建角「身上已經有的」`OwnedList` | 出身給的與這次選的 | 沒有 | 補（摺疊） |
| 背包、角色裝備分頁、身體分頁、商店右欄 | 全部 | 有 | — |
| 診所：安裝 | 背包裡的義體 | 有 | — |
| 診所：拆下、換零件、修理、授權鎖 | 身上的義體、背包裡的零件 | 沒有 | 補（選到的那一件展開） |
| 角色的內海分頁（NetTab） | 甲板、背包裡的甲板、構裝、候選構裝、腳本、SKIN | 沒有 | 補 |
| 名冊 | 成員身上的穿著（引擎的 `gear.dress(actor)`） | 沒有 | 補（成員卡的「身上的穿著」展開） |
| 夥伴的穿著（關係的 `PartnerDress`） | 夥伴身上每一格 | 沒有 | 補 |
| 組裝（`AssemblePane`、`PartList`） | 設計圖、零件 | 沒有 | 補（選到的設計圖、零件清單每一列摺疊） |
| 家園的箱子（`StashPanel`） | 背包、箱子裡的疊 | 沒有 | 補（每一列摺疊） |
| 和 NPC 說話：送禮 | 背包裡的東西 | 沒有 | 補（選到的那一件展開） |
| 換零件、拆解、拆成零件（`SwapPane`、`DissectPane`、`SalvagePane`）、拍賣行（拍品要看貨規則）、染色、車庫與機甲（內容種類是車與機甲，不是 `gear.info` 查得到的設計圖、物品、零件） | — | 沒有 | 不補，原因寫在回報 |

## 5. 驗收

- 測試：`ui/tests/fix/0cd-item-info-2.test.ts`（SSR 結構測試）：各畫面有詳情、橋容量有顯示（身上的橋、`bridgeCapRows`、零件的晶片與軟體）、沒有橋的畫面不亂畫。不變式 2869。
- `npx vue-tsc --noEmit`、相關 ui 測試、`python3 tools/docs/check.py` 0 個問題；`docs/art/UI.md` 的 `ItemInfo` 段落與 `ui/README.md` 同步。

## 6. 需要的引擎介面（不在這張單做）

見回報：`stores/engine.ts` 的 `gear.info` 在 `blueprint` 那一支多帶 `bridge`（還沒裝的橋也要容量）。
