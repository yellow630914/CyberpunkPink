# IMP-1-cli（匯入計畫第 1 步；cpp-feature；總指揮 2026-12-05）

- 交給：cpp-feature
- 目標：命令列的世界包檢查（`npm run check-pack -- <包.json>...`）：讀世界包 JSON，跑 `checkWorld` 與 `previewWorld`，輸出 JSON 報告，有錯退出碼不是 0；加上一個空殼的正式基本世界包（`engine/packs/base/pack.json`）。
- 規格出處：`dev/work/import-plan.md` 第 3.3、3.5、5（第 1 步）、7（D1 裁決）節；DATA 第 15 節（世界包、載入報告）；PLAN 第 2 節（和玩家的世界包走同一套驗證）；`dev/project.md` 最高準則（不審核）。
- 狀態：**做完（2026-12-05）**。
- 可以改的路徑：`engine/src/studio/world/cli.ts`（新）與 `engine/src/studio/world/index.ts`（加匯出）、`engine/scripts/`（新）、`engine/packs/base/pack.json`（新）、`engine/package.json` 的 `scripts` 加一行、`engine/tests/studio/IMP-1-cli.test.ts`（新）、`dev/`、`docs/`。
- 可以用的介面：`checkWorld`、`readPack`（`engine/src/studio/world/`）、`previewWorld`、`loadWorld`（`engine/src/shell/packs.ts`）、`manifestProblems`、`RESERVED_PACK_IDS`、`createKernel`、`readyFeatures`（core）、`BASE_PACK`、`RULES_PACK`（`engine/data`）、`FIELD_TABLES`（`engine/data/schemas`）、`allFeatures`（`engine/src/features`）。
- 不可以做的事：改 core、shell 的行為；碰 `ui/`、`tools/import/`；為了年齡或內容的理由多做任何處理（最高準則）；動 `engine/data` 的資料。
- 驗收測試：`engine/tests/studio/IMP-1-cli.test.ts`（不變式 2030～2037）；相關：`engine/tests/studio/M7-studio-world.test.ts`、`engine/tests/data/M7-data-packs.test.ts`、`engine/tests/core/layers.test.ts`；`npx tsc --noEmit` 對這張單的檔案沒有錯；`python3 tools/docs/check.py` 0 個問題。
- 完成時回報：改了哪些檔、怎麼用、測試結果、規格問題與要使用者決定的事（見最後一節）。

## 1. 怎麼用

```
cd engine
npm run check-pack -- [選項] <包.json>...
```

- 報告印在 stdout（JSON），說明與參數錯誤印在 stderr。退出碼：0 沒有錯、1 報告裡有錯（`errorCount` 大於 0）、2 參數不對。warning 不算錯。
- 包的路徑照執行指令的資料夾算（用 npm 的 `INIT_CWD`，從 repo 根目錄 `npm --prefix engine run check-pack -- engine/packs/base/pack.json` 也行）。特別的路徑：`@base` 是 `engine/data` 的暫定基本世界（`BASE_PACK`）、`@rules` 是規則包（`RULES_PACK`）。
- 可以一次給多個包，照給的順序疊。
- 每次啟動要幾秒（8 秒左右）：入口用 vite 把整個引擎轉成可以跑的樣子（引擎的原始碼不帶副檔名，Node 直接跑不了）。

| 選項 | 意思 |
|---|---|
| `--mode base`（預設） | 每個包當 `role: base`（本來就是 `rules` 或 `base` 的照舊）放進 builtin，疊在 `--stack` 之後。整份是內建的規矩：載入出錯整批擋。`role` 是 `player` 或沒寫的當成 `base`（`notes` 說明，內容一筆不動） |
| `--mode player` | 每個包包成 `role: player`、`needs.packs` 沒寫就補 `['rules']`，疊在 `--stack` 上；走編輯器匯入同一條路（`readPack`、逐筆剔除）。`id` 是 `core`、`rules`、`base`（玩家的包不能用）的加 `chk_` 前綴 |
| `--stack <路徑>` | 疊在前面的內建的包（`role` 要是 `rules` 或 `base`），可重複，照順序；給了就取代預設。預設：base 模式 `@rules`；player 模式 `@rules @base`（遊戲現在就是這樣疊，玩家的包看到的世界） |
| `--fill-legacy` | 只在 base 模式：輸入沒有寫的內容種類，從暫定的基本世界補上（整個種類補，輸入有寫的種類一筆都不混）。給空殼與還沒做完的包用；補了哪些種類寫在報告的 `filled`。最後的整合（第 12 步）不補 |
| `--out <檔案>` | 報告同時寫進檔案 |
| `--compact` | 報告印成一行 |

報告（`format: "cpp-packcheck"`）的欄位：`ok`、`errorCount`、`warningCount`、`mode`、`stackedOn`（疊在前面的內建的包 id）、`stack`／`inputs`（每個包一列：`path`、`id`、`name`、`role`、`appliedId`、`appliedRole`、`wrapped`、`usable`、`entries`、`removes`、`dropped`）、`filled`、`counts`（每個包與合計，每種內容的筆數）、`errors`／`warnings`（每一條：`level`、`source`、`file`、`pack`、`kind`、`id`、`op`、`path`、`msg`）、`load`（`previewWorld` 的載入報告：`rounds`、每包的 `status`、`applied`、被剔除的每個動作與原因；有輸入讀不進來時是 `null`）、`notes`。

`errors[].source`：`file`（讀不到、不是 JSON、沒給包）、`import`（manifest 與形狀）、`schema`（欄位表）、`age`（內容資料 age 低於 18，既有的 H5）、`load`（試載入：validate、引用、ready）、`pack`（整包沒套上、id 重複）、`warning`（內容的警告，只在 `warnings`）、`world`（內建的包載入失敗但列不出每一條的少見情況）。

範例（自證）：

```
$ npm run -s check-pack -- --compact @base
{"format":"cpp-packcheck","version":1,"mode":"base","ok":true,"errorCount":0,"warningCount":0,"stackedOn":["rules"],"stack":[…],"filled":[],"inputs":[{"path":"@base","id":"base","role":"base","entries":735,…}],"counts":{"packs":{"base":{"entries":735,"kinds":{"ability":216,"arena_foe":12,…}}},…},"errors":[],"warnings":[],"load":{"rounds":1,"packs":[{"id":"rules","status":"ok","applied":377,…},{"id":"base","status":"ok","applied":735,…}],"applied":[]},"notes":[]}
$ echo $?
0
```

## 2. 做了什麼

1. `engine/src/studio/world/cli.ts`：純函式 `runPackCheck(env, inputs, mode, { stack, fillLegacy })`，不讀檔、不碰 process（studio 不 import 功能與資料，欄位表、功能表、暫定基本世界由呼叫端放進 `env`）。`studio/world/index.ts` 加匯出。
2. `engine/scripts/check-pack.ts`：檔案、參數、退出碼（`runCli(argv, cwd)` 不碰 process，測試直接叫）；`engine/scripts/run-check-pack.mjs`：真正的入口，用 vite 的 `ssrLoadModule` 載入 TypeScript。入口不叫 `check-pack.mjs`：同名會讓 vite 的解析把 `import '../scripts/check-pack'` 解到 `.mjs`。
3. `engine/package.json` 的 `scripts` 加 `"check-pack": "node scripts/run-check-pack.mjs"`（`package.json` 在 `coreDirs` 裡，只加這一行，沒有動別的）。
4. `engine/packs/base/pack.json`：空殼正式包（只有 manifest，`content` 是空的），見第 3 節。
5. 報告多做兩件事（不改 core、shell）：①內建的包載入失敗時，引擎的訊息只留前幾條（格式錯誤 20 條、引用斷了 5 條、ready 只丟第一個功能的），所以報告自己照同樣的順序（一個包一個包 `loadPack`、`checkRefs`、`readyFeatures`）建一個用完就丟的 kernel，**把全部的列出來**，一條一個 error、歸到引用別人的那一筆最後寫它的包；匯入一整包時一次只看 5 條會改到天黑。②base 模式的 id 重複（引擎載入內建的包時不比 id，玩家的包才比）報成 `pack` 錯。

## 3. 正式包放哪裡（建議）

**`engine/packs/base/pack.json`**：一個檔、世界包格式、`id: base`、`role: base`。

- 為什麼在 `engine/` 底下：引擎的測試與介面（`@engine` 別名）都能直接 import 或讀它，不用跨到 `engine/` 外面；`tsconfig` 的 `resolveJsonModule` 已開。
- 為什麼不在 `engine/data/`：D1 的裁決是正式世界另開，`engine/data` 的暫定資料保留給舊測試；放在一起會讓人分不清哪份是正式的。
- 為什麼 `id` 用 `base`：規則包與玩家的包的 `needs.packs: ['base']` 認這個 id（`PACK_ALIASES`）；第 12 步介面改載正式包時，換掉的是 `BASE_PACK` 那一份，id 不變，玩家的包不用改。兩份不會同時載入。
- 為什麼是單一檔：檢查工具與介面載入都吃一個包；轉換的中間產物（每種類一檔與出處 `<種類>.src.json`）留在 `tools/import/out/`，由 `build_pack.py` 合成這個檔（import-plan 3.2）。合成的檔提交進 repo（雲端容器會回收，D1 的意思就是 repo 裡有一份正式資料）；缺點是 diff 很大，可以接受。
- 現在是空殼：`content` 是空的、`needs.format: 1`；`engine/packs/` 底下之後可以放別的官方包。
- **介面改載入正式包是第 12 步，這張單不做**（沒有 `FORMAL_BASE_PACK` 的匯出，沒有動 `engine/data/index.ts`）。

## 4. 發現（規格問題與要使用者決定的事）

> 2026-12-05 追記（IMP-8-check-pack）：I7 使用者選 (b)，規則包不自給自足；嚴格檢查本來就是「規則包＋基本世界」一起看，現在「規則包指名的內容不在基本世界裡」每條直接講哪條規則要哪個 id，提示改成「一定要帶它或蓋掉」，`--fill-legacy` 說成轉換期的權宜做法，見 [IMP-8-check-pack](IMP-8-check-pack.md)；2034 的「不補」那一條跟著改。下面第 1 點是當時的狀況。

> 2026-12-05 追記（IMP-6-rules-kinds）：第 1 點的建議 (a) 已做，`attribute`、`skill` 在規則包；但規則包還引用基本世界的 `faction`、`item`、`enemy`（27 條），空殼不補仍過不了，見 [IMP-6-rules-kinds](IMP-6-rules-kinds.md) 第 4 節與 import-plan I7。下面第 1 點與不變式 2034 的描述是當時的狀況。

1. **規則包不是自給自足的：它引用基本世界的 `skill`。** 規則包單獨載入有 39 條引用斷了（`action_kind/beg` 引用 `skill/perform` 等，全是 `skill`；`attribute` 與 `skill` 放在 `BASE_PACK`，因為它們不可蓋）。所以：
   - 空殼正式包（沒有 `skill`）疊在規則包上**嚴格檢查過不了**（退出碼 1，39 條全部列出，歸到 `rules`）；加 `--fill-legacy`（沒寫的種類從暫定基本世界補）才過，退出碼 0。這不是檢查工具的問題，是資料的切法：正式的基本世界一定要自己帶 `attribute` 與 `skill`，否則載不進來。
   - import-plan 第 6 節 D9 說 `attribute`、`skill` 是規則、不匯入。那它們現在放在基本世界就不對了。**建議**：把 `attribute`、`skill` 兩個種類（24 筆）從基本世界挪到規則包（改 `engine/data/index.ts` 的 `BASE_KINDS`，`engine/tests/data/M7-data-packs.test.ts` 的分法跟著改；是 cpp-data／cpp-architect 的事，這張單沒動）。這樣規則包自給自足，正式基本世界不用複製這兩個種類，空殼不補也過。**選項**：(a) 照建議挪；(b) 正式基本世界原樣複製 `attribute`、`skill`（兩邊各一份，日後改數字要記得兩處）；(c) 維持現狀、整合前一律 `--fill-legacy`（第 12 步卡住）。需要在第 3 步（切片 A）之前決定，不然每一張轉換單都要自己帶 `--fill-legacy`。
2. **player 模式的預設疊法和 import-plan 3.3 不同。** 3.3 寫「包成 `role: player`、`needs.packs: ['rules']`，疊在規則包上」；但規則包單獨載不進來（上一點），所以 player 模式預設疊 `@rules @base`（遊戲現在實際的樣子），`needs.packs` 照 3.3 補 `['rules']`。用 player 模式檢查「整份正式基本世界」沒有意義：基本世界的種類不可蓋，和 `@base` 疊在一起會撞；整份正式包用 base 模式檢查。player 模式用來檢查**小的、玩家寫的包**（和編輯器匯入同一條路）。第 12 步之後可以用 `--stack @rules --stack engine/packs/base/pack.json` 讓玩家的包疊在正式的基本世界上。
3. **`--fill-legacy` 補的是整個種類。** 輸入有寫的種類就不從暫定資料補，一筆都不混；所以半成品如果換掉 `npc`、`faction` 這類別的種類引用的種類，暫定資料裡引用舊 id 的（例：`origin` 引用 `npc_*`）會斷，報告會一條一條列出來——這是真的訊號（換掉整個種類本來就要連引用的人一起換），不是工具的毛病。
4. **`tsc --noEmit` 目前有別人的錯**（`src/features/quest/views.ts` 的 `isBoardType`、`src/features/creation/index.ts`、`data/schemas/params/index.ts`），都不是這張單的檔案；這張單的檔案（`studio/world/cli.ts`、`scripts/`、測試）沒有錯。
5. 不審核：報告裡沒有對內容文字的任何判斷；人物的 `age` 沒寫不補、不報警告（`age` 低於 18 由種類的 `validate` 與 `checkWorld` 的既有檢查擋，這裡沒有新增）；測試 2035 用各種文字確認。

## 5. 不變式（2030～2039）

| # | 不變式 | 出處 | 哪裡驗 |
|---|---|---|---|
| 2030 | **自證**：暫定基本世界（`@base`）疊在規則包上，base 模式 0 個錯、0 個警告；每個種類的筆數對得上 `BASE_PACK`；載入報告規則包與基本世界都 `ok`、沒有剔除、1 輪；報告轉一圈 JSON 不變 | import-plan 第 5 節第 1 步 | `engine/tests/studio/IMP-1-cli.test.ts` |
| 2031 | **兩種模式**：base 模式把檔案當 base 放進 builtin（`role: player` 的當成 base 並在 `notes` 說明，內容原樣）；player 模式包成 player（`id` 是保留的加 `chk_`、`needs.packs` 補 `[rules]`，沒改的不動、自己寫了 `needs.packs` 不補、沒有規則包不補），載入報告那一包是 player、`ok`；輸入的檔案值不被改 | import-plan 3.3 | 同上 |
| 2032 | **有錯會抓到並指出是哪個檔案哪一筆**：欄位表、年齡（既有的 H5）、引用斷（player 模式逐筆剔除報 `partial`；base 模式整批擋、引擎只留 5 條的訊息列成全部）、ready 的問題、manifest、形狀錯（略過那一筆、算進 `dropped`）、不是 JSON、讀不到、內建規矩（role、不能 remove）、`--stack` 裡的包不合格、沒給包；沒有 `age` 的人物不補不報 | import-plan 3.5 | 同上 |
| 2033 | **多個包照順序疊**：B 拿掉 A 新增的一筆，[A, B] 套得上、[B, A] 時 B 的 remove 報在 B；base 模式的載入報告順序就是給的順序、id 重複擋下 | import-plan 第 5 節第 1 步 | 同上 |
| 2034 | **空殼正式包 `engine/packs/base/pack.json`**：manifest 合格、`role: base`、沒有內容；`--fill-legacy` 過（補的是暫定基本世界的每個種類）；不補時只有「規則包引用 `skill`」那一類錯（全部列出、沒有載入報告、`notes` 提示 `--fill-legacy`）；player 模式過；補缺不混種類、player 模式不補並說明 | D1 | 同上 |
| 2035 | **不審核**：同一個結構、任意的文字內容（空白、很長、特殊符號、多種語言）報告的結果一樣；報告裡沒有任何「不合規」「過濾」之類的判斷；凍結的輸入跑得過、同輸入同報告、暫定資料不被動到 | dev/project.md 最高準則 | 同上 |
| 2036 | **命令列的外殼**：參數不對退出碼 2（stdout 空、stderr 有說明）、`--help` 0、讀不到的檔案是報告裡的 `file` 錯（退出碼 1）、相對路徑照 cwd、`--compact` 一行、`--mode=player`、`--stack` 寫法、有錯退出碼 1、`--out` 同時寫檔（寫不進去說在 stderr、不改退出碼） | import-plan 3.5 | 同上 |
| 2037 | **真正的入口**：`node scripts/run-check-pack.mjs`：`@base` 退出碼 0、stdout 是 JSON 報告；空殼不補是 1、報告照樣在 stdout；`package.json` 有 `check-pack` script | import-plan 3.5 | 同上 |
| 2038 | （保留給 IMP-1-cli 的後續，還沒用） | — | — |
| 2039 | （保留給 IMP-1-cli 的後續，還沒用） | — | — |

## 6. 實作紀錄

- 2026-12-05：完成。測試 `tests/studio/IMP-1-cli.test.ts` 32 條全過（約 20 秒，其中兩次啟動真正的入口佔大半）；`tests/studio/M7-studio-world.test.ts`、`tests/data/M7-data-packs.test.ts`、`tests/core/layers.test.ts` 與它同跑 121 條全過；分層檢查過（`scripts/` 在 `src/` 外面，不在分層掃描裡；`cli.ts` 只 import core 與 shell）。
