# 0bo：寫正文時 `<results>` 是空的、正文殘留請求標籤與後設回答

來源：dev/待修清單-已完成.md「測試 session 長局第一輪」的 L1（報告 dev/reports/0s-campaign-2026-12-09.md，在分支 claude/0s-real-ai）。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 改動的路徑：
  - `engine/src/shell/ai/freeAction.ts`（`NO_RESULTS`、`numbered`、`inputJson`、`checkProse`、`META_ERROR`）。
  - `engine/src/shell/ai/proseTags.ts`（新；`REQUEST_TAGS`、`cleanRequestTags`）、`engine/src/shell/ai/index.ts`（匯出）。
  - 設計書：`docs/systems/PROMPTS.md`（5.2 節 `<results>` 的說明、新增「請求標籤的整理」一列）、`docs/plan/AI_TASKS.md`（正文的原文那一條）。
  - 測試：`engine/tests/shell/0bo-empty-results.test.ts`（新，14 條）、`engine/tests/shell/M7-ai-wiring.test.ts`（散文槽的 `<results>` 改成 `NO_RESULTS`）。
- 不可以做的事：不改核心（L0～L5）：沒有新增效果種類、掛點或報告欄位；不動 `ui/`（含 `engine.ts`）；不動預設資料（`data/prompts`，提示詞版本不變）；不變式寫「(待編號)」，不動 `dev/invariants.md`。
- 最高準則：只處理**格式上的殘留**。判斷只看「文字裡有沒有出現請求用過的標籤名」這個形狀；不看內容主題、不掃詞、不改寫玩家匯入的任何東西、不動年齡限制（H5）。

## 根因

**一、`<results>` 為什麼是空的**：不是漏組，是真的沒有結果。結果來源是 `narration.results`（戰鬥是 `endBattle` 的 `lines`：倒下、被制伏、功能的結束句、活動結束句；自由行動是算回報與算關係交的句子）。一場沒人倒下、沒有掉落的戰鬥（脫離、投降、打平）與一次沒有任何回報的自由行動，這份陣列就是 `[]`。兩處都沒有該組沒組的東西。
問題在送出去的樣子：`numbered([])` 送「（沒有）」放在 `<results>` 裡，`<input>` 的 JSON 又多一個 `"results": []`。對 AI 來說這是「請求缺了該有的東西」，Haiku 就回了後設說明（「目前 `<results>` 是空的……請把要寫的結果填進……」）。同一段程式也是散文槽（`texts.ts`，`results: []`）、`narrated` 鏈（`draft.narration?.results ?? []`）、潤色共用的，所以一起改。

**二、正文的檢查沒擋**：`checkProse`（寫正文與潤色共用）只取出 `<covered>`、擋空的、硬規則 H4／H10；沒有任何一步看請求標籤，所以後設回答與殘留的 `</results>` 原樣存成正文。

## 1. 沒有結果時給一句規則面的事實

- `freeAction.ts` 新常數 `NO_RESULTS`：「這一步沒有另外定案的結果（沒有數值變化）：只照 report 的經過與摘要寫，不自己補收穫、損失或狀態的變化。」寫的是事實與寫法，不含編號。
- `numbered([])` 改送 `NO_RESULTS`（寫正文與潤色兩個 build）；`<input>` 的 JSON 在 results 是空的時拿掉 `results` 這個鍵（`inputJson`）。有結果時請求和以前逐位元組相同。
- 沒有動 `<covered>`：沒有編號可寫就交空的，照舊。

## 2. 請求標籤的整理（接在 `checkProse` 取出 `<covered>` 之後）

`cleanRequestTags(text)`（`shell/ai/proseTags.ts`）只看形狀。標籤名取請求裡真的用過的（`results`、`report`、`mode`、`bystanders`、`written`、`direction`、`input`、`text`、`protagonist`、`actor`、`cast`、`people`、`data`、`worldbook`、`lore`、`place`、`faction`、`person`、`instructions`、`notes`、`previous_error`、`content_limits`、`city`、`style`、`hard_rules`、`adult_scene`、`adult_style`、`role`、`framework`、`execution`、`negative`、`legal`、`cap`），角括號寫法、大小寫不拘、可帶屬性：

| 形狀 | 處理 |
|---|---|
| 沒有任何請求標籤 | 原樣（逐字相同） |
| 殘留在整段的頭或尾、或自己占一行 | 拿掉標籤，正文照留 |
| 整段包在一對標籤裡（開頭開標籤、結尾關標籤） | 拿掉這一對，裡面照留 |
| 夾在句子中間、包著一小段（`<results>為空…</results>`）、被反引號包住 | `meta`：整段是在講請求的格式 → `checkProse` 回失敗（`META_ERROR` 進 `<previous_error>`），照 2.5 節自動重試；試到最後走退路（不寫正文，可重寫），不寫進日誌 |

不看內容、不掃詞；沒有請求標籤名的後設說明（例如純文字的「報告是空的」）不在這張單的範圍（那要靠內容判斷）。標籤名在正文裡不是請求格式的用法（例如玩家世界的角色說話提到 `<br>`）不在清單上，不動。

## 3. 測試

`tests/shell/0bo-empty-results.test.ts`（假的服務商）：
- 空結果不再送空標籤：預覽請求、潤色、`commitNarrated`（沒有 narration、results 是空陣列）、戰鬥結算。
- `cleanRequestTags` 各形狀（頭尾殘留、成對、大小寫與屬性、meta、非請求標籤不動）。
- 接上檢查：殘留 `</results>` 被拿掉再存；後設回答算失敗、重試帶 `<previous_error>`、重試的正文才進日誌；一直不改走退路，後設的字不在任何報告裡。

## 請測試 session 用真 AI 重驗

1. 打一場沒人倒下的戰鬥（脫離或投降）與一次沒有回報的自由行動：請求的 `<results>` 是「這一步沒有另外定案的結果……」那一句，`<input>` 沒有 `"results": []`；正文不再有「`<results>` 是空的」這類話。
2. 長局裡搜日誌：不該再有 `<results>`、`</results>` 等請求標籤殘留；遇到被擋下重試的，看 `retryNotes` 有沒有「請求用的標籤名」那一條。
3. 注意 Haiku 若看到 `NO_RESULTS` 反過來去「說明沒有結果」（把那句話當成要寫的內容）：記回待修清單，那就要改成不放進 `<results>`、改放 `<mode>` 一類的位置。
