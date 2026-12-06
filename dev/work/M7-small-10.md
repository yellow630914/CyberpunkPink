# M7-small-10：沒寫合法性的照等級推（cpp-architect 自己做）

- 交給：cpp-architect（小單，設計與實作一起）
- 目標：物品、設計圖、零件沒寫 `legal` 的，載入時照 ITEMS 1.1 節照等級補（原本一律 `free`），讀合法性的地方全部讀同一個值。
- 規格出處：ITEMS 1.1 節（合法欄「沒寫的照等級」、V 級的獎勵零件）、第 9 節（屬性對照：防掃描 `scan_block`、掃不到 `scan_immune`）；CRAFTING 第 4 節、3.4、8.1 節；EQUIPMENT 6.3 節；LIFE 3.1 節；DATA 7.9 節；dev/adr/0035 第一節、0064 第三節；dev/work/M7-small-9.md 問題 S9-1 與總指揮審定。
- 決定：dev/adr/0065。不變式 2660～2662（dev/invariants.md「M7-small-10」）。

## 欄位怎麼認（先查的結果）

| 要認的 | 欄位 | 備註 |
|---|---|---|
| 等級 | 物品、設計圖、零件都是 `grade`（1～5） | 選填，沒寫的先補 I 級（`PROVISIONAL_GRADE`），所以合法性是自由 |
| 生體件 | 零件的 `material: 'bio'`（`PART_MATERIALS`：mech、bio） | 設計圖沒有材質欄，看槽（`require`、`optional`）的 `material`（mech、bio、any；沒寫是 any）。物品沒有材質 |
| 外皮 | 零件的 `type: 'skin'` | 服裝是物品（`category: clothing`），不是外皮零件 |
| 防掃描 | `stats.scan_block` 大於 0（ITEMS 第 9 節；總包 10 件）、`traits` 的 `scan_immune`（「掃不到」；總包 39 件，全是生體）或 `scan_proof`（引擎的掃描讀的；總包 0 件） | 三種都認：核心的 `partAntiScan` |

辨認不出來的：沒有。只有「生體的物品」認不出來（物品沒有材質欄），照等級推，見問題 S10-3。

## 做了什麼

- **規則**（新檔 `engine/src/core/content/legal.ts`，L2，從 `engine/src` 匯出）：
  - `GRADE_LEGAL`（I、II `free`，III `permit`，IV、V `banned`）與 `gradeLegal(grade)`（不是 1～5 當 I 級）。
  - `partAntiScan(p)`、`partUnscannable(p)`（生體件或帶防掃描）、`SCAN_TRAITS`。
  - `partDefaultLegal`：生體件 `free`；外皮沒帶防掃描 `free`；其餘照等級。
  - `blueprintDefaultLegal`：槽至少一個、每一個都寫 `material: 'bio'` 的 `free`；其餘照等級。
  - `itemDefaultLegal`：照等級。
- **載入時補**（`engine/src/core/content/provisional.ts`）：`fillItem`／`fillBlueprint`／`fillPart` 沒寫 `legal` 時呼叫上面三個。拿掉 `PROVISIONAL_LEGAL`（一律 `free`；engine、ui、tools 都沒有人 import）。寫了的 `legal` 照寫的；傳進 `load` 的那一份不改。
- **讀的人一行都沒改**：trade、auction、home 的 `home_seize`、npcs 的送禮、security（經 gear、cyberware）、條件 `has_item`／`stackLegal` 都讀登錄表那一筆的 `legal`。逐一查過，沒有一處另外寫 `?? 'free'` 去讀物品、設計圖、零件（`security` 的 `'free'` 是整理掛點回答時的保底，`deck` 的是甲板內容，`unreg` 有自己的規則表，都不是這三種內容）。
- **註解與說明**：`engine/src/core/rules/product.ts` 的 `stackLegal` 註解；欄位表 `engine/data/schemas/item.json`、`part.json`、`blueprint.json` 的 `legal` 說明（原本寫「沒寫時載入補 free」）；DATA 7.9 節的暫定值表多一列「合法性」（共通那一列拿掉 `legal → free`）；ADR 0035、0064 各加一行後記指到 0065；不變式 2654 的「暫定值（free）」改成照等級。

改的檔：
- 核心：`engine/src/core/content/legal.ts`（新）、`engine/src/core/content/provisional.ts`、`engine/src/core/content/index.ts`、`engine/src/core/rules/product.ts`（只有註解）。
- 資料：`engine/data/schemas/item.json`、`part.json`、`blueprint.json`（只有 `legal` 的 help）。
- 測試：`engine/tests/features/M7-small-10.test.ts`（新）、`engine/tests/features/M7-engine-followups-4.test.ts`、`engine/tests/features/M7-small-9.test.ts`；給下游的 `engine/tests/pending/M7-scan-block.test.ts`（新）。
- 文件：`dev/adr/0065-…`（新）、`dev/adr/0035-…`、`dev/adr/0064-…`、`dev/invariants.md`、`docs/systems/DATA.md`、`dev/work/M7-scan-block.md`（新）。
- 沒碰：ui/、tools/、engine/src/features/（含 scene）。

## 改了的既有測試（把舊的 free 寫死的）

- `engine/tests/features/M7-engine-followups-4.test.ts`「part：補等級、合法性……」：III 級的機械零件 `pt_fu4` 的 `legal` 從 `free` 改成 `permit`（加一行註解）。
- `engine/tests/features/M7-small-9.test.ts`：只改一行註解與一條 `it` 的標題（那件物品是 I 級，照等級還是 `free`，斷言不變）。
- 其餘沒有：改之前先跑一次全套當底，改完再跑全套，沒有別的測試因為這次變紅（見「測試結果」）。

## 總包的統計（總表用）

腳本：`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/s10/legal-stats.mjs`（用法 `node legal-stats.mjs <engine 資料夾> <包.json>`；用引擎自己的 fill，經 vite 載入 TypeScript）。對象 `tools/import/out/all.pack.json`。

| 種類 | 件數 | 寫了 legal | 沒寫 | 因此從 free 變成 permit | 變成 banned |
|---|---|---|---|---|---|
| 物品 `item` | 569 | 569 | 0 | 0 | 0 |
| 設計圖 `blueprint` | 325 | 325 | 0 | 0 | 0 |
| 零件 `part` | 722 | 722 | 0 | 0 | 0 |
| 合計 | 1,616 | 1,616 | 0 | **0** | **0** |

- 總包的物品、設計圖、零件**每一筆都寫了合法**（轉換器照設計書的合法欄寫），這次沒有一件改變。會受影響的只有之後沒寫 legal 的內容：玩家匯入的、世界編輯器新做的。
- 參考（不改，寫了的照寫的）：寫了的值和照規則推的不同的，物品 103 件、設計圖 69 張、零件 70 件。大宗是「寫登記、照規則是自由」（II 級寫登記：物品 41、設計圖 35、零件 64，CRAFTING 第 4 節「II 自由或登記」允許）；「寫自由、照規則是許可或違禁」的有物品 15、設計圖 22、零件 1，幾乎都是服裝（見問題 S10-2）。
- 其他種類（構裝、快駭、機甲、載具、SKIN）不經過這三個 fill，不在這張單。

## 測試結果

- `engine/tests/features/M7-small-10.test.ts`：14 條全綠（不變式 2660～2662：等級表、物品／設計圖／零件照等級、寫了的不動、傳進來的不改；生體件、外皮與三種防掃描、槽全是生體的設計圖；has_item／stackLegal、成品、trade 的 `goodsOf`／`productItem`／`fenceable`、npcs 的 `giftGain`、`home_seize`）。
- 受影響的 `M7-small-9`、`M7-engine-followups-4`：綠。
- 全套（改完，`npx vitest run`）：17,544 條全綠，紅 0。改之前的底是 17,530 條、紅 1（`defeat.whitebox`，跑的中途總指揮的提交已經修好）；多的 14 條是這張單的。
- `npx tsc --noEmit`：0 錯。`python3 tools/docs/check.py`：63 個檔案，0 個問題。
- `npm run check-pack -- --fill-legacy ../tools/import/out/all.pack.json`：`ok: true`，0 錯（警告 234，沒有一條和合法性有關；大宗是「價錢沒有填」這類編輯器提醒）。

## 下游

- **掃描認不得 `scan_block`（cpp-feature）**：`dev/work/M7-scan-block.md`，驗收測試 `engine/tests/pending/M7-scan-block.test.ts`（3 條，2 條紅）。gear 的 `scanFinds` 與 cyberware 的 `scanAnswer` 只認 `traits: scan_proof`，總包裡 10 件帶防掃描的零件（陶瓷夾層、消光、屏蔽襯裡）在引擎裡掃得到；換成核心的 `partUnscannable`。
- **介面**：不用改（合法性照舊從引擎的物品／成品資料拿）。

## 問題（交總指揮）

- **S10-1 II 級帶防掃描的外皮**：ITEMS 1.1 節說帶防掃描的外皮「照等級」（II 自由），外皮那一節的開頭寫「帶防掃描的兩個系列（消光、屏蔽襯裡）照等級：I 自由、II 登記、III 許可、IV 違禁」。照派工單與 1.1 節的通則用 II 自由；設計書現有的消光、屏蔽襯裡每一件都寫了合法（II 級寫登記），不受影響。建議文件代理把外皮那一節改成「照合法欄寫的」或和 1.1 節一致，或總指揮定成 II 登記（要改 `partDefaultLegal` 一行：帶防掃描的外皮 II 級 `register`）。
- **S10-2 服裝要不要一律自由**：設計書 III、IV 級的服裝都明寫自由（物品 11 件，例 `wear_butler_vest`、`wear_ivory_long_coat`；護甲設計圖 18 張，多是服裝，例 `arm_qipao_3`、`arm_gothic_dress_4`，也有 `arm_tactical_helmet_3`、`arm_gas_mask_3`），飾品與成人道具另有 4 件、義體設計圖 4 張；規格的通則沒有把服裝列成例外，所以玩家新做的 III 級服裝沒寫合法時會是許可。要「服裝一律自由」就在 ITEMS 1.1 節加一句，引擎的 `itemDefaultLegal`（`category: clothing`）與 `blueprintDefaultLegal`（護甲設計圖要先定怎麼分服裝與護甲）跟著加。
- **S10-3 生體的物品**：物品沒有材質欄，「活體」的成人道具（`it_toy_living_tail`、`it_toy_living_tentacle`、`it_toy_tentacle_tank`，III、IV 級）寫了自由，不受影響；之後沒寫合法的生體物品會照等級。要分就得給物品加材質欄，建議不做。
- **S10-4 掃橋看設計圖的 legal、不看成品**：`features/gear/index.ts` 回答 `scan.carried` 時合法性取 `bp.legal`，不是 `productOf` 的（CRAFTING 第 4 節「合法性看最高的那個零件」：II 級的手槍裝了 IV 級的槍管算違禁）；`home_seize` 只看物品，不看成品與零件。都不是這張單的範圍（合法性的值已經對了，是讀哪一個的問題），列進引擎候補；改法是兩處都用核心的 `stackLegal`（M7-small-9）。
- 編號：ADR 0065、不變式 2660～2662（M7-small-9 的佔位 2657～2659 沒動）。M7-small-8 沒有用 ADR 與不變式編號。

## 總指揮審定（2026-12-06）

- 收下。ADR 0065，不變式 2660～2662。沒寫合法性的照等級推；總包 1,616 筆都已經寫了，變動 0。這次只影響之後沒寫合法性的內容。
- S10-1、S10-2：規格層級的取捨，留給使用者，寫進總表第四部分。在使用者決定前，照現在的做法：外皮 II 級算自由；服裝不另外當自由。
- S10-3：照建議，不加材質欄，列為近似。
- S10-4：兩處讀錯對象，列進引擎候補：gear 掃描要看成品、home_seize 要看成品和零件。
- 下游 M7-scan-block 已派 cpp-feature。
