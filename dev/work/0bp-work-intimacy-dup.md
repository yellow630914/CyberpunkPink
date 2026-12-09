# 0bp：打工的親密度加兩次、自由行動照抄傳聞句、正文混英文短句

來源：dev/待修清單.md 最後一行（測試 session 長局第二輪的 L6、L7、L5）。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 改動的路徑：
  - `engine/src/shell/draftChains.ts`（`DraftChainSpec.relateYieldsAffinity`、`settledAffinity`、relate 的 aiInput、work_shift 的寫法）、`engine/src/shell/ai/freeAction.ts`（`RelateInput.settled`、`relateCheck`；`NARRATE_PROMPT` 退路文字）。
  - 提示詞資料：`engine/data/prompts/tasks/narrate.json`（framework 加兩條）、`version.json`（0.3.6 → 0.3.7）、`index.ts`（版本說明）。
  - 設計書：`docs/plan/AI_TASKS.md`（3.13 節的實作說明）、`docs/systems/PROMPTS.md`（5.2 節的規則表）。
  - 測試：`engine/tests/shell/0bp-work-intimacy-dup.test.ts`（新）、`engine/tests/shell/0bi-ai-prose-fixes.test.ts`（版本檢查改成 0.3.6 或 0.3.7）、`engine/tests/shell/0aw-ai-followups.test.ts`（#26 那一條原本鎖「算關係的 +3 另外加上」，改成鎖記憶排在生人之後、親密度只有班自己的 +1）。
- 不可以做的事：不改核心（L0～L5）：沒有新增效果種類、掛點或報告欄位；不動 `ui/`（含 `engine.ts`）、`dev/invariants.md`、`dev/待修清單.md`；不變式寫「(待編號)」。
- 最高準則：**不在程式裡偵測或改寫 AI 的輸出**。L7、L5 只調整給 AI 的規則文字；正文裡出現英文、照抄的傳聞句都原樣收。L6 處理的是引擎自己的兩筆變更重複，不看玩家或 AI 的內容。

## L6 根因：真的加了兩次，不是只有摘要寫兩次

打工一班的草稿（`work.shift`）自己就帶雇主的親密度：每做 1 小時依成功程度加 `affinity_per_hour / affinity_scale` 點、零頭記在工作狀態的 `aff`（DOWNTIME 4.2a；`shift.ts`）。這一班走 `work_shift` 鏈（算關係 → 寫正文），算關係的輸入 `report` 帶著草稿的 summary 與 `results`，裡面已經有「親密度（早川晴人）：+1」；relate 的提示詞又說「依據是程式的結算」，模型就照抄同一個數字交 `amount`。`withRelate` 把算關係的變更接在草稿後面一起套用，所以：

- 狀態：雇主的親密度加了兩次（+1 與 +1，或 +4 與 +4）；
- 報告：兩筆 meter 變更、`results` 與 summary 各兩句「親密度（X）：+N」（日誌看到的重複）。

測試 session 的三次都在 `work.shift`、數字兩兩相同，正是模型照抄。

## 規格怎麼寫、誰讓

- 0av（ADR 0088 第五節）：reward 與 relate 同時給同一個人的親密度，**relate 優先**（人和主角的關係是 relate 的事，AI_TASKS 第 1 節第 2 條；PROMPTS 5.4 節）。但同一節也寫明「功能的結算（事件的結果、打工的雇主）加上 relate 的不在這一條，照舊相加」。
- DOWNTIME 4.2a：打工的雇主親密度是**規則表算的獨立一筆**，有零頭（`aff`）要接著用、「升階看這一班做完之後」的檢查在草稿裡就用了它、被好感度門檻夾住、雇主不在店裡時不加不扣。AI_TASKS 3.13 節第 6 步 relate 管「雇主與客人」的關係，沒有說要再加一次親密度。
- 所以這裡是「relate 讓」：若讓班的那一筆讓給 relate，零頭、升階、AI 關著時的數字都要跟著變，而且 relate 的 amount 常是照抄的。

## 做法

1. `DraftChainSpec.relateYieldsAffinity`：只有 `work_shift` 設 true（事件、委託結束、輿論戰結束照 ADR 0088 仍相加）。
2. relate 步驟的輸入多 `settled`（草稿的變更裡已經有親密度 meter 的人；`settledAffinity`）。`settled` 不放進請求，只給驗證用。
3. `relateCheck`：`settled` 裡的人，AI 交的 `amount` 不收（變更與那一行都沒有）；`tag`、`memory` 照收；不在 `settled` 的人（例：雇主不在店裡這一班沒加親密度、隊友）照算。AI 關著與走退路時沒有 relate 的變更，草稿原樣，和以前逐位元組相同。
4. 沒有改 relate 的提示詞（要省 token 可以之後在 relate 的 `general` 註明「報告裡已經有親密度的人不用再給 amount」，列在回報）。

## L7 根因：系統那一句整句進了 `<results>`，規則又說每一行都要寫到

傳聞的效果 `buzz` 的 describe 寫「蜂巢開始有人在傳：〈text〉」（`core/rules/buzz.ts`），算回報給出這個效果時，那一句成為 `reward.lines`，進 `<results>` 與報告 summary。寫正文的 framework 說「`<results>` 每一行都要寫到」，`<covered>` 檢查也要求編號都覆蓋，模型就照抄整句。沒有東西告訴它這是系統記下的結果、不是文本。

做法（只調給 AI 的脈絡）：narrate 的 framework 加一條：`<results>` 與 summary 是系統記下來的結果，不是要照抄的句子；寫成故事裡發生的事，記錄的句式（例：「某地開始有人在傳：……」）要寫成誰在傳、怎麼傳進你耳裡。不改 `<results>` 的內容、不篩選、不改寫 AI 的輸出；覆蓋檢查照舊。

## L5 查證：narrate.json 沒寫

硬規則 H7 有「所有文字與對白都用{{language}}寫；其他語言只以專有名詞、招呼與口頭禪出現，不寫整句的外語」，但 narrate 自己的規則（framework、execution、negative）沒有一條講正文的語言。Haiku 約 3,000 次 2 次混整句英文。做法：narrate 的 framework 補一條（用 `{{language}}` 變數，和 H7 同一個說法），提示詞版本 0.3.6 → 0.3.7（`version.json`、`index.ts` 版本說明、測試的版本檢查）。不在程式裡偵測或改寫英文。

## 測試

`engine/tests/shell/0bp-work-intimacy-dup.test.ts`（不變式：(待編號)）：假服務商讓 relate 回雇主 +1、+3，打工一班：只有一筆親密度變更、狀態 +1、summary 與 `results` 各一句；標籤與記憶照收；`relateCheck` 對不在 `settled` 的人照算；AI 關著逐位元組相同；只有 `work_shift` 設了旗標；提示詞 0.3.7 的兩條規則（預設資料與程式退路都有）；AI 回英文短句與照抄的傳聞句時原樣寫進正文。

## 要請測試 session 用真 AI 重驗

1. 打工幾班（含第一次上班才生雇主的那份工作）：摘要同一人的親密度只出現一次；雇主的親密度 = 規則表的數字。
2. 自由行動讓 AI 給出傳聞（buzz）：正文不再整句照抄「……開始有人在傳：」；`<covered>` 照樣涵蓋。
3. 長局統計：正文混英文整句的比例（0.3.7 之後）。
