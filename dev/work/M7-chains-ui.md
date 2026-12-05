# M7-chains-ui（B4 的介面那一半；併進 B12 M7-ui-gaps 一起排；寫的人 cpp-architect，2026-12-05）

- 交給：cpp-ui（sonnet）。
- 目標：介面接上 M7-chains 新的三樣東西，並把路由接上之後變了的介面測試改好。
- 規格出處（只讀這幾節）：
  - dev/adr/0029 第三、五、六節。
  - PROMPTS 2.4 節（任務鏈分頁的「用在哪」）。
  - AI_TASKS 3.9 節第 4 步（戰鬥中每一回合一小段）。
- 開工條件：第一、二項現在就能做；第三項等 dev/work/M7-chains-a.md 完成（cpp-feature 的回報會列出 `ui/tests/` 紅了哪幾條）。
- 驗收：沒有預先寫好的測試（介面的事）。每一項在 `ui/tests/` 自己補測試；跑法 `cd ui && npx vitest run <改到的測試檔>`；`npx vue-tsc --noEmit`（照 ui 的慣例）。不跑整套。
- 可以改的路徑：`ui/src/`、`ui/tests/`。
- 可以用的介面（引擎的 `Game`）：
  - `game.chainUses(chain)` → `{ actions: string[]; kinds: string[]; any: boolean }`。
  - `game.chains.list()`（每一條的 `template`、`takes`）。
  - 戰鬥中報告的 `narration.text`（散文槽 `battle_round` 寫回來的；`text.fill` 報告寫回後 `Game` 照常通知）。
- 不可以做的事：
  - 不改 `engine/`；覺得引擎少了什麼，停下來回報。
  - 不檢查、不改寫 AI 寫的字；不加詞表。

## 一、AI 工坊的任務鏈分頁：「用在哪」

每一條鏈的頁頭多一行「用在哪」：

- `chainUses(chain).any` 是 true：寫「沒有指定的都走這一條」（free_action：「沒有寫鏈的行動」；narrated：「沒有登記路由的報告」）。
- 其餘：`actions` 一行（報告的 action，前綴的寫法原樣顯示 `opinion.*`），`kinds` 一行（行動種類的 id；有 `k.actions` 的名字就顯示名字）；兩個都空的寫「現在沒有功能用它」。
- 鏈的 `takes`：`draft` 寫「功能算好的結果」、`action` 寫「玩家的行動」、沒有的寫「引擎自己叫的」。

## 二、戰鬥中每一回合的一小段

設定「戰鬥的正文」選「每回合一小段」（`combat_text` 是 1）時，戰鬥畫面在每一回合的分隔（`tag: 'round'` 的那一拍）之前，顯示開始新回合的那一份報告的 `narration.text`（有才顯示；還沒回來就不顯示，不顯示「載入中」以外的佔位字）。
戰鬥結束時每一步收成一份，這幾段就不在了（整場另外寫一次）；介面不另存。

## 三、路由接上之後變了的介面測試

M7-chains-a 接上之後：喘口氣、輿論戰的每一步、同一個街區裡的移動不再算新的一樓（併進上一樓、沒有正文）；接委託只寫一次正文（中間人的開場）。
照 cpp-feature 回報列的 `ui/tests/` 紅掉的那幾條，改成新的規則；畫面上「這一樓」的顯示若假設每一步都有一樓，一併改。

## 完成時回報

- 改了哪些檔、補了哪些測試、跑了哪些。
- 第三項改了哪幾條斷言、為什麼。
