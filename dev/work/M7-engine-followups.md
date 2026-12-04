# M7-engine-followups（cpp-architect；總指揮 2026-12-04）

M7 各張回報裡要引擎補的小介面，一次收。都是「補介面、不改規則」。

1. **prompt_review 正式登記**（第 24 張）：`shell/game.ts` 的 `useKernel` 加 `registerPromptReviewTask(tasks)`（`./ai/promptReview`）；`engine/data/prompts/index.ts` 把 `tasks/prompt_review.json` 加進 `PROMPT_DEFAULTS.tasks`（兩件一起，M7-prompt-data 測試規定資料裡的任務都要已登記）；`shell/ai/fakeProvider.ts` 的 `goodReply` 加 `prompt_review` 的回應；開 `GamePrompts.run(task, input, opts)`（請求 `meta.chain` 是 `review`，不是 `trial`），`studio/prompts/review.ts` 改用它，`ensurePromptReviewTask` 留著但變空操作或拿掉。
2. **`lifeRowReach(view, row)`**（第 19 張）：從 `features/npcs/life.ts` 的 `whoMatches` 推出「這一列會擲到哪些 NPC」，經 studio（或功能的公開匯出，照分層規則）給世界編輯器用。
3. **計數器沒宣告卻有人讀寫**（第 19 張）：`studio/world` 的 usage 或 check 給出這一條提醒（現在是介面自己做差集）。
4. **`blankField`**（世界編輯器）：`studio/schema` 匯出單格的空白值（`blankEntry` 已有整筆版），介面 `ui/src/components/editor/blank.ts` 之後改用。
5. **效果與條件的種類清單**：`studio/schema` 匯出效果種類、條件種類的清單與各自的欄位（給之後的子編輯器）。
6. **`previewWorld(packs)`**：不建 Game 就能試載入一組世界包、回載入報告（現在介面要建 Game）。
7. **`newGame` 收 packs**（第 18 張）：開新局時直接帶世界包，建角檢查過了才換 kernel；檢查不過時進行中的局完全不動。
8. **變數的大小寫**（第 23 張）：`VAR_RE` 會把小寫的 `{{user}}`、`{{char}}` 當變數換成空字串，和 PROMPTS 2.9「酒館巨集原樣留著」不合。照規格：字典外的酒館巨集名（`user`、`char`、`random`、`setvar`、`getvar` 等，清單照第 27 張的樣本）原樣留著、不換成空字串；`unknownVars` 也不標它們。其他字典外的變數照舊換成空字串並提醒。

- 規則：不改既有規則與數值；第 1、7 兩項要動 `shell/game.ts`，其他代理這時不會碰它（介面那張只動 `ui/`）。
- 驗收：每一項各有測試；`tests/core`、`tests/shell`、`tests/studio`、`tests/data`；`npx tsc --noEmit`；ui 的 `npx vue-tsc --noEmit`（只要 1、7 改了介面會用到的型別）。不跑全套。不變式 1469 起，最多 1478。
- 文件：DATA、PROMPTS、UI 有寫到的地方照實作補，建書後 grep 確認。
