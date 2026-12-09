# ADR 0083：開局送一張床，擺在家裡（出身多 `start_furniture` 欄位；建角提交時照版面擺進主室第一個放得下的位置；放不下或沒有家就進背包）

- 工單：dev/work/FIX-start-bed.md
- 日期：2026-12-09（使用者裁決：開局就送一張床，而且擺在家裡）
- 不變式：2753～2757（dev/invariants.md「FIX-start-bed」）
- 改掉的：`engine/src/features/home/start.ts`（新函式與建角報告的補法）、`place.ts`（只把 `nextUid` 匯出）、`index.ts`（匯出 `startFurnitureOf`）；`engine/src/studio/world/check.ts`（check-pack 與世界編輯器）；`tools/import/legacy_copy.py`（讀設計書的表）。**沒有動核心、沒有動存檔格式、沒有加掛點或變更種類。**

## 背景

正式家具表（FURNITURE，IMP-61）有十款床，但第 6 節當時的決定是「開局不送家具」：家裡是空的，睡覺不靠床（站在自己住處的設施上就能睡），床要玩家自己買、自己擺。使用者 2026-12-09 改裁決：**開局就送一張床，擺在家裡**，站在床旁邊就能「睡一覺」。

## 決定

### 一、資料：出身多一個選填欄位 `start_furniture`

- `start_furniture: [{ id, room? }]`。`id` 是有 `furniture` 欄位的物品（家具）；`room` 是版面 zones 的字母（房間），沒寫是版面的第一間房（正式包九個住處的第一間都是 `m`：主室，防空室叫主廳、車庫的是車庫）。
- 和 `residence` 同一個做法：核心的 `OriginEntry` 不收這一欄（沒有核心改動），由 home 用交集型別 `OriginWithResidence` 讀。核心的欄位檢查不認識的欄位照舊忽略，所以舊包、玩家的包沒寫就是沒有家具，行為和以前一樣。
- **為什麼不放 `kit_free`**：`kit_free` 是「進背包」的白給，建角第 9 步（gear）給，gear 不能 import home（功能之間不直接 import）；ADR 0077 又讓 `kit_free` 只收物品與 SKIN。家具要擺進家裡才有意義，所以另開欄位，由知道版面的 home 處理。
- 每個出身的床（**暫定**，依據寫在 CHARACTER 2.3 節「開局的家具」那張表，匯入 `tools/import/legacy_copy.py` 讀）：

| 出身 | 床 | 價 | 為什麼 |
|---|---|---|---|
| 蜂巢 | `fu_hive_foldbed` 蜂巢折疊壁床 | 120 | 蜂巢單位常見的壁床 |
| 企業 | `fu_bunk` 上下鋪 | 250 | 使用者 2026-12-09 裁決改成上下鋪（原本選雙人床 600） |
| 車族 | `fu_capsule` 膠囊床艙 | 300 | 住的是車（貨櫃屋是近似），塞得進去的一人艙 |
| 歡場 | `fu_futon` 和室被褥組 | 500 | 水床 1,500 太貴，取使用者建議的被褥組 |
| 舊港 | `fu_mattress` 折疊床墊 | 40 | 倉庫隔間 |
| 櫻町 | `fu_futon` 和室被褥組 | 500 | 老公寓、櫻町系 |
| 地下層 | `fu_mattress` 折疊床墊 | 40 | 月台市的鋪位 |

  全部是 1×2（雙人床 2×2），舒適度 0～2、床位 1～2：加上「臥室 +1」與不再「擁擠 −2」，開局的舒適度最多 +3，到不了「睡得好」的 6 分，**不給開局的睡眠加成**（平衡不動）。

### 二、引擎：建角提交時，home 在同一份報告裡擺

- 位置在 `start.ts` 的 `creationStartChanges`（`report.before`，只在 `creation.commit`）：換家之後、放人之前，把 `start_furniture` 擺進「之後住的那一處」（換了家是出身的住處，沒換是現在的家）。一份 `ext home` 變更寫完，沒有第二份。
- **擺的位置**：版面的第一間房（或 `room`），依「圖的順序、y 由上到下、x 由左到右」一格一格試，先轉向 0、全部不行再轉 90 度，第一個 `placeCheck` 通過而且落在指定房間的位置。`placeCheck` 就是玩家自己擺的那一個檢查（超出地圖、壓牆、擋門與出入口、家具位、限定房間、堵路），所以開局擺好的和玩家擺的完全同一套規則；它要背包裡有那件家具，所以對一份試擺用的狀態副本問（副本的背包多一件，副本的 `ext.home` 是目前擺到哪），不改真的狀態。
- uid 照 `h.seq` 往上加（`f1`、`f2`……，`place.ts` 的 `nextUid` 匯出共用）。開局人不在家的地圖裡，沒有 `map.sheet` 補丁要打；進門時 `enter` 把全部家具一次補上（既有做法）。
- **放不下、沒有家、這份報告裡別人寫了家（`ext home`）、`room` 指到版面沒有的房間**：那一件放進背包（`item` 變更，數量 1），不丟錯。查不到、不是家具（沒有 `furniture` 欄位）、格式不對的項目一律略過，不進背包。
- 站在床旁邊的「睡一覺」入口是既有的 `hereUses`（家具的 `FUNC_USES`），不用動；不進門也能睡的規則照舊。

### 三、check-pack 與世界編輯器

- `studio/world/check.ts` 的 `checkWorld` 對每個出身的 `start_furniture` 每一項查：要是陣列、項目要是 `{ id, room? }`（`room` 是非空字串）；`id` 要是有 `furniture` 欄位的物品。是別的種類（設計圖、SKIN、構裝……）報「是『x』，要是有 furniture 欄位的物品」，物品沒有 `furniture` 報「不是家具」，查不到報「查不到」。路徑 `start_furniture[i].id`，error。
- 放在 `studio` 而不是 home 的 `ready`：和 ADR 0077 對 `kit_free` 一樣，check-pack 是報告、不改載入規則；引擎自己遇到壞的項目照二的規則略過，不擋載入。

### 四、匯入

- `tools/import/legacy_copy.py`：`parse_start_furniture` 讀 CHARACTER 2.3 節那張「`start_furniture`」表（表頭第二欄是 `start_furniture` 的那一張），`apply_start_furniture` 補到 `origin` 上（接在 `residence` 後面）；`parse_residences` 改成只讀表頭第二欄是 `residence` 的那一張（2.3 節現在有兩張表）。
- 出處：origin 的來源註記加「start_furniture 取自 2.3 節（FIX-start-bed）」。

## 後果

- 正式世界七個出身開局：家裡主室已擺好一張床，進門站在旁邊列得出「睡一覺」，背包裡沒有那張床。FURNITURE 第 6 節與 DOWNTIME 7.5 節的「開局不送家具」改成「開局送一張床」。
- 買家具的長測試（`formal-furniture`）原本假設開局沒家具，改成「開局已有一張床；再買一張擺在旁邊」。匯入的測試 `test_imp61` 的「開局沒有家具」只看 `kit*` 欄位，仍成立（家具不在 `kit_free`）。
- 開局送的是「物品」，不是「白給」：不佔 5.4 節的裝備點數；搬家時會跟著其他家具走（和玩家自己擺的一樣）。
- 已知的不足：一個出身只寫一張床（欄位是陣列，可以多件）；最大的家具（2×2）在版面很擠的住處放不下時走背包，由玩家自己擺；介面的建角出身卡沒有顯示「家裡有一張床」（`ui/` 不在這張單的範圍）。
