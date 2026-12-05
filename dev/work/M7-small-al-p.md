# M7-small-al-p（兩件小事：AL「先不管」、P「匯入的條目可以改字」；使用者 2026-12-05 對 M7-plan 9.3 P、9.11 AL 回「全照建議」；寫的人 cpp-feature，2026-12-05）

- 交給：cpp-feature（引擎，studio）＋ cpp-ui（介面）。
- 目標：(P) 酒館預設匯入的條目在工坊能直接改字、存進提示詞組、能還原成匯入的原文；(AL)「身體變了，要重畫嗎？」加「先不管」，記下現在的身體，下次身體再變才提醒。
- 規格出處：PROMPTS 2.6（提示詞組與匯入；條目「可以逐條開關、改內容」）、PROMPTS 10.6（立繪的 sheet 指紋與 stale）、M7-plan 9.3 P、9.11 AL、最高準則（dev/project.md：不審核玩家匯入的東西）。
- 狀態：**P 做完；AL 停在核心的介面（見第二節），沒有動程式。**

## 一、P：匯入的條目改字（做了）

### 做法

- 資料放哪：條目本來就在提示詞組的 `Promptset.imported.entries[]`（原樣存在瀏覽器的提示詞組裡、匯出匯入都帶著），所以「改過的條目要存檔」不需要新的存放處：改的是草稿，按「存下來」就存進提示詞組。
- `StEntry` 多一個選填欄位 `orig`（匯入時的原文）：**第一次改字時**把當時的 `text` 記進 `orig`；之後再改不動 `orig`；改回和 `orig` 一樣時拿掉 `orig`（算沒改過）。沒有 `orig` ＝ 沒改過。`readImported`（寫正文時讀的那一份）只讀 `text`，`orig` 完全不進請求。
- 引擎（`engine/src/studio/st/edit.ts`，新）：
  - `editStEntry(set, id, text)` → `{ ok: true, set }` 或 `{ ok: false, reason }`（`set` 是新的一份，原物件不動）。不接受的只有格式上的：沒有匯入或沒有這一條、槽位（`marker`，文字由遊戲提供）、不是字串、超過單條上限（`ST_LIMITS.entryChars` ＝ 32,000，和匯入、讀取同一個上限；超過的條目讀取時會被丟掉，所以這裡先擋）。**不看內容、不剔除、不改寫、不 trim**（空字串也收；`<script>`、HTML、任何字原樣收）。
  - `restoreStEntry(set, id)` → 新的一份：有 `orig` 就把 `text` 換回 `orig` 並拿掉 `orig`；沒改過原樣回一份複本。
  - `stEditedIds(set)` → 改過的條目 id 清單（給畫面標「改過」與決定要不要顯示「還原」）。
  - 三個都放 studio（不碰 shell）；`engine/src/studio/st/index.ts` 匯出。
- 重新匯入：`applyStImport` 換掉整個匯入區塊，改過的字也跟著被新的匯入蓋掉（和「要換就重新匯入覆蓋」一致；介面的提示說清楚）。
- 世界書：匯入的世界書條目放在 `Promptset.lore.added`，工坊的世界書頁（`LorePane`）本來就能改字、刪掉，這次不動。

### 介面（`ui/`）

- `stores/workshop.ts`：`stText(id, text)`、`stRestore(id)` 照 `stEntry` 的樣子改草稿（呼叫引擎的函式，不在這裡寫規則）；`editStEntry` 回 `ok: false` 時回原因給畫面。
- `lib/stView.ts`：`StRow` 多 `edited`（引擎的 `stEditedIds`）。
- `components/workshop/StPanel.vue`：展開條目時，非槽位的條目顯示文字框（`data-st-edit`）代替唯讀的 `pre`，改字當下寫進草稿；改過的條目標「改過」，並有「還原成匯入的原文」（`data-st-restore`）；超過上限時文字框下面顯示引擎給的原因、不寫進草稿。文字照舊用插值當文字顯示，不加內容檢查。

### 可以改的路徑

- `engine/src/studio/st/`（`edit.ts` 新、`types.ts`、`index.ts`）；`engine/tests/features/M7-small-al-p.test.ts`（新）。
- `ui/src/stores/workshop.ts`、`ui/src/lib/stView.ts`、`ui/src/components/workshop/StPanel.vue`；`ui/tests/st/M7-small-al-p.test.ts`（新）。
- 文件：`docs/systems/PROMPTS.md`（2.6）、`docs/log/DECISIONS.md`、`dev/invariants.md`（1920～1929）、`dev/work/M7-plan.md`（9.3 P、9.11 AL）。

### 驗收（不變式 1920～1923）

1920 改字只動這一條的 `text`，第一次改記 `orig`，再改不動 `orig`；改回原文拿掉 `orig`；原物件不動。
1921 不做任何內容檢查：HTML、`<script>`、巨集、前後空白、空字串原樣收；只擋格式（沒有匯入、沒有這一條、槽位、不是字串、超過上限）。
1922 還原：換回 `orig`、拿掉 `orig`；沒改過的原樣；改過的字進寫正文的請求（`readImported` 讀到新字）、還原後回到原文；`stEditedIds` 正確。
1923 存檔：改過的條目連同 `orig` 經 `exportPromptset`／`sanitizePromptset` 來回不丟；重新匯入（`applyStImport`）換掉整個區塊。

## 二、AL：「先不管」（停下來，需要核心的介面）

### 現況

- 提示來自引擎 `GameImages.stale(key)`（`engine/src/shell/image/images.ts`）：目前那一版的 `sheet`（人物資料的指紋）和現在的指紋不同就是 true；介面（`PortraitFrame.vue`）顯示「身體變了，要重畫嗎？」。
- 圖與版本存在 `ImageStore`（`ImageVersionMeta`，`engine/src/shell/image/types.ts`），**不進存檔**（`versions.ts` 開頭）；`sheet` 也記在那裡。

### 為什麼停

「先不管」要記一個值（按下時的指紋），放哪都得改 `engine/src/shell/image/` 或核心狀態：這些在 `project.json` 的 `coreDirs`（外殼也算），只有架構師能改。介面端沒有任何合規的做法（只放介面記憶體會在重整後又出現，使用者也說不行）。

### 需要的介面（給架構師，很小）

1. `ImageVersionMeta`（`shell/image/types.ts`）多選填欄位 `snoozed?: string`：玩家按「先不管」當下的人物資料指紋（`subjectPrint`）。和 `sheet` 同一個地方、同一個生命週期（跟著這張圖與這一局的 `run` 走）。
2. `GameImages.snooze(key): Promise<boolean>`（`images.ts`）：只對立繪（`p`）；目前那一版存在、人物答得出來才做：算現在的指紋，用 `updateMeta`（`versions.ts`）寫進目前那一版的 `snoozed`。回 false 是沒有可以記的。
3. `GameImages.stale(key)` 多一條：`snoozed` 有值而且等於現在的指紋 → false（先不管）；身體再變、指紋又不同 → 照舊 true；重畫出新的一版（新的 `sheet`，沒有 `snoozed`）→ 照舊比 `sheet`。
4. 介面接線（等引擎好了再做）：`stores/engine.ts` 的 `images` 多 `snooze(key)`，呼叫之後重查 stale；`PortraitFrame.vue` 的提示加「先不管」按鈕（`data-stale-snooze`）。
5. 若使用者要「跟著存檔而不是跟著圖庫」（存檔檔案搬到別的瀏覽器，圖庫不跟）：改記在 `GameState`（例如 `images.snoozed: Record<key, 指紋>`，要加 `STATE_VERSION` 與遷移）；成本比上面的大，建議不要，理由是：圖庫不跟著存檔搬的時候，立繪本身也不在，「提醒」根本不會出現。

不變式 1924、1925 預留給 AL（等上面的介面做好後補）。

## 不可以做的事

不改核心（`engine/src/core`、`engine/src/shell`）；不碰 M7-skill-keys 的路徑；不在匯入或改字時做任何內容檢查（最高準則）；不 import 別的 L6 功能。
