# M7-data-params-2

- 交給：cpp-data
- 目標：欄位表與參數表裡用 help 文字寫的「大於 0」「至少寫一個」「只能寫一個／二選一」改成表單看得懂的寫法（`exclusiveMinimum`、`x-cpp.requiredWhen`、`x-cpp.onlyWhen`），讓世界編輯器的即時檢查擋得到。
- 規格出處：`engine/schemas/README.md`「參數表」底下的「表達不出的規則怎麼寫」（M7-engine-followups-2 第 7 項的決定，有對照表）；同一份 README 的「條件」一節（`requiredWhen`、`onlyWhen` 的寫法）。
- 相依：無（`exclusiveMinimum`、`exclusiveMaximum` 已經進 `engine/src/studio/schema` 與 meta-schema）。
- 可以改的路徑：
  - `engine/data/schemas/*.json`、`engine/data/schemas/params/**/*.json`（只改這幾種寫法與對應的 help 文字；不加、不刪欄位）
  - 驗收測試：`engine/tests/pending/M7-data-params-2.test.ts` 做完搬到 `engine/tests/data/M7-data-params-2.test.ts`（import 的相對路徑不變）。
- 可以用的介面：`fieldTableProblems`、`paramTableProblems`、`checkEntry`（`engine/src/studio/schema`）；`engine/tests/data/schemas.test.ts`（欄位表的一致性 (b)～(h)）、`engine/tests/data/M7-data-params.test.ts`（參數表的例子要過 kernel 的檢查）。
- 不可以做的事：不改 `engine/src/**`、任何檢查函式或數值；改了寫法之後檢查函式和表對不上（例：表說 `exclusiveMinimum: 0`，validate 卻收 0），照檢查函式寫，回報列出來。

## 要做的

驗收測試照 help 的字找出要改的格子（現在紅：「大於 0」38 格、「至少寫一個」29 格、「只能寫一個／二選一」17 格；跑一次測試就有清單）。每一格：

1. **「大於 0」的數字欄**：寫 `"exclusiveMinimum": 0`（原本寫了 `minimum: 0` 的拿掉 `minimum`；兩個只寫一個）。整數欄也可以改寫成 `"minimum": 1`。上限照舊用 `maximum`。help 裡的「大於 0」可以留著。
2. **「至少寫一個」**：那幾個鍵各寫 `x-cpp.requiredWhen`：「其他幾個都沒寫時要寫我」。兩個鍵 `min`、`max`：`min` 寫 `{ "max": "absent" }`、`max` 寫 `{ "min": "absent" }`；三個鍵 `slot`、`bp`、`uid`：`slot` 寫 `{ "bp": "absent", "uid": "absent" }`，另外兩個照推。help 寫在物件那一格（參數表是最外層的 `help`）的，條件寫在那個物件的欄位上。
3. **「只能寫一個」「二選一」**：那幾個鍵各寫 `x-cpp.onlyWhen`：其他的都是 `"absent"`。「二選一」（剛好一個）再加上第 2 條的 `requiredWhen`。本來就寫成 `oneOf` 的不用改。
4. 條件必填的鍵不能同時列在 `required`（meta 的檢查會擋）；`requiredWhen`、`onlyWhen` 只寫在物件的欄位上（`properties` 底下那一格）。
5. 欄位表的例子：條件改了以後 `examples[0]`（最小的一筆）要寫上條件成立時必填的那一個；完整的例子合起來每一欄照樣至少寫一次（互斥的分幾筆寫）。`engine/tests/data/schemas.test.ts` 的 (d)、(h) 會拿條件去試 validate：沒擋的照檢查函式改條件或寫 `x-cpp.lenient`（一句原因）。
6. 真的寫不出來的那一格（例：兩個欄位互相比大小、要看內容才知道）：help 照舊，加 `x-cpp.lenient`（一句原因）；驗收測試放過寫了 `lenient` 的格子。用到的每一格列在回報裡。

## 驗收

`engine/tests/pending/M7-data-params-2.test.ts` 全過；`engine/tests/data/schemas.test.ts`、`engine/tests/data/M7-data-params.test.ts` 照樣全過；`npx tsc --noEmit` 過。

## 完成時回報

改了哪些檔、測試結果；寫了 `lenient` 的格子與原因；表和檢查函式對不上的地方（給 cpp-architect）。
