# B050：`checkTextOut`、`checkIntentPicks` 用 `key in limits` 檢查多的欄位，物件原型上的名字（constructor、toString、__proto__……）不算多的欄
- 發現者：cpp-tester-whitebox（M5 收尾的白箱：`M5-core-ai`）
- 嚴重度：小問題（多的欄位被「安靜地丟掉」而不是「整份不收」；沒有任何東西被寫進狀態）
- 規格出處：AI_TASKS 4.8 節文字槽與判讀的驗證列、dev/adr/0020 第十一節（多的欄位，例如夾帶的數字，整份不收）；dev/invariants.md 第 755 條前後（夾帶欄位）。
- 實際行為：`engine/src/core/action/texts.ts` 的 `checkTextOut` 與 `engine/src/core/action/intents.ts` 的 `checkIntentPicks` 都寫 `if (!(key in limits))`／`if (!(key in fields))`。`in` 會看原型鏈：AI 回 `{"title":"好","constructor":5}`、`{"title":"好","toString":1}`、`{"title":"好","__proto__":{"a":1}}`（`JSON.parse` 產生的自有鍵）時，`problems` 是空的、`out` 只有 `title`，照收；判讀 `{"a":["x"],"toString":["y"]}` 同樣照收。
- 重現：`engine/tests/whitebox/fixtures/B050-ai-extra-key-prototype-names.json`；會失敗的測試：`engine/tests/whitebox/B050-ai-extra-key-prototype-names.test.ts`（`it.fails`）。
- 可能的位置（只寫推測，不改）：兩處都改成 `Object.hasOwn(limits, key)`（同檔的其他讀取已經用 `Object.hasOwn`）。這是 L5 核心，修改歸 cpp-architect。
- 狀態：已修（M5 收尾修正批・甲組，2026-12-03）：`checkTextOut`、`checkIntentPicks` 改 `Object.hasOwn`（連同同檔的 `raw[key]` 讀）；`tests/whitebox/B050-*` 兩條 `it.fails` 改 `it`。
