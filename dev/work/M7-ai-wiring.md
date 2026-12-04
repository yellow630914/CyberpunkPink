# M7-ai-wiring（推遲功能補接 第 B3 批；寫的人 cpp-architect，2026-12-04）

- 交給：核心那一半 cpp-architect（已做完）；功能那一半拆成四張細單，見第三節。
- 目標：把 AI 這一側推遲的幾項接上。
  - 算關係一般的鏈的 AI 那一半。
  - 登記 commission_gen、npc_act（只有一輪）、flavor_roster、flavor_shop（AI 的今天優惠）、npc_news；pr_move 已經是判讀 `intent:pr_move`（M5），只缺預設資料。
  - 寫正文的 continue、rewrite、event_open、defeat_cliffhanger、pitch 模式。
  - 注入配方。
  - PROMPTS 第 5 節「還沒接」的標籤。
  - 事件的開頭由 AI 改寫。
- 規格出處：
  - dev/work/M7-plan.md 第 8 節 B3；dev/work/audit-deferred.md 的 AI 那幾條。
  - AI_TASKS 2.7（鏈的 JSON）、3.1（第 4 步「新的人」）、3.12、3.14、3.16、3.17、3.19、3.23、4.1、4.3、4.4 節。
  - PROMPTS 3.1、3.2、5.2、5.4、5.7、5.8 節。
  - NPC_SYSTEM 4.8（生成的人的細節）、6.1（交涉）、第 11 節的表；TRADE 第 10 節（進店）。
  - dev/adr/0027（這一批的決定）。
- 使用者的規則（2026-12-04，優先於本單其他內容）：
  - 不審核玩家匯入或輸入的東西。AI 的回應只做格式驗證，不做內容過濾，不加詞表。
  - 角色都是成年人。
  - AI 關閉時一切照常走（固定種子可重現）；AI 的回應走既有的驗證與退路。
- 不在這一批：AI 提出的事件（agent_event）。Agent 支線整個移到 roadmap 的 Agent 模式（使用者 2026-12-04），見 dev/adr/0027 第八節。多輪談判不做。

## 一、核心那一半（cpp-architect，已做完）

驗收：`engine/tests/shell/M7-ai-wiring.test.ts`（不變式 1603～1621）；`engine/tests/whitebox/shell-battle.whitebox.test.ts` 與 `engine/tests/core/M2-core-fix1.test.ts`（不變式 1622）。

| 項 | 做了什麼 | 檔 | 不變式 |
|---|---|---|---|
| 1 填表 | `k.forms`（FormRegistry）：表的欄位（pick、int、text、rows）、讀（`Game.readForm`）、填（報告的 `forms` 代辦、`Game.fillForms`、`form.fill` 報告）、探針 form.skip／form.drop／form.reject、`checkFormOut` 只驗格式與範圍 | `engine/src/core/action/forms.ts`、`engine/src/shell/forms.ts`、`engine/src/shell/filler.ts`、`engine/src/shell/game.ts` | 1603～1610 |
| 2 填表任務 | 每一張表註冊成自己的 AI 任務（id 就是表的 id；名字、分組、大小照表）；`fakeForm` 自動合格的回應；設定 `forms` 的開關（舊的 `bg_flavor_shop`、`bg_flavor_roster`、`bg_npc_news` 是同名表的開關） | `engine/src/shell/ai/formTask.ts`、`engine/src/shell/ai/settings.ts`、`engine/src/shell/ai/fakeProvider.ts` | 1606、1607、1620 |
| 3 散文槽 | `TextSlotDef.narrate`：走寫正文的模式；`reportProse` 寫一份報告自己的正文；代辦的 ref 寫 `REPORT_SELF`，提交時換成那一份的 id；`<mode>` 送「id：寫法」 | `engine/src/core/action/texts.ts`、`engine/src/core/types/report.ts`、`engine/src/core/state/commit.ts`、`engine/src/shell/texts.ts` | 1611、1612、1621 |
| 4 續寫與重寫 | `Game.moreText(reportId, { mode: 'continue' \| 'rewrite', direction? })`：continue 帶 `<written>`，rewrite 要有意圖；寫回用 text.fill，不進回退 | `engine/src/shell/game.ts`、`engine/src/shell/ai/freeAction.ts` | 1613、1614 |
| 5 算關係一般的鏈 | `relateCast`（對象加隊伍裡的 NPC，最多 8 位）；AI 交 `items: [{ id, amount, tag?, memory? }]`；tag 只能用 `rel_tags` 的 id；好感照單次上限夾；退路什麼都不記；戰鬥結束的鏈同樣（這一場有具名的 NPC 打過才問） | `engine/src/shell/ai/freeAction.ts`、`engine/src/shell/game.ts` | 1615、1622 |
| 6 新的人 | 掛點 `action.new_person`（核心）；自由行動鏈的 person 是程式的一步（判定說 `new_person: true` 而且有功能回答時跑）；回答的變更、結果、填表代辦接在這一次行動的報告上 | `engine/src/core/state/hooks.ts`、`engine/src/shell/ai/freeAction.ts` | 1616 |
| 7 注入配方 | `k.prompts.data`（資料的種類）；外殼照預設資料 `tasks/<鍵>.json` 的 `recipe` 挑資料放進 `<data>`，每一類一個子標籤；提示詞組的 `recipe` 調筆數、關掉選用的；外殼內建 actor、cast、here、continuity | `engine/src/core/action/promptData.ts`、`engine/src/shell/ai/recipe.ts`、`engine/src/shell/ai/promptData.ts`、`engine/src/shell/ai/compose.ts`、`engine/src/shell/ai/promptset.ts` | 1617～1619 |
| 8 report.before 宣告 forms | 掛鉤的回答可以帶 `forms`（接在報告自己的後面） | `engine/src/core/state/hooks.ts`、`engine/src/core/state/commit.ts` | 1610 |

## 二、還要接的（功能與資料）

- 功能自己的散文槽、表、資料種類：事件、戰敗、中間人、NPC、店。
- 預設資料：五個新任務的檔、各任務的配方、樣本、relate 的 general 段落、`intent:pr_move` 的檔。
- 畫面：在哪裡叫 `readForm`、`fillForms`、`moreText`，顯示細節與近況（第五節，交給 B12 或 cpp-ui 另開）。

## 三、細單

| 細單 | 交給 | 內容 | 驗收 | 不變式 | 開工條件 |
|---|---|---|---|---|---|
| [M7-ai-wiring-a](M7-ai-wiring-a.md) | cpp-feature | director 的 `event_open`、defeat 的 `defeat_cliffhanger`、fixer 的 `commission_pitch` 與 `commission_gen`、資料種類 `commission` | `engine/tests/pending/M7-ai-wiring-a.test.ts`（18 條） | 1623～1627 | 現在可以做（B10 已提交，fa1488e） |
| [M7-ai-wiring-b](M7-ai-wiring-b.md) | cpp-feature | npcs：新的人、`flavor_roster`、`npc_news`、`npc_act` 與 `dealInput`、資料種類 relations、memories、rel_tags | `engine/tests/pending/M7-ai-wiring-b.test.ts`（21 條） | 1628～1632 | M7-npc-gaps（B8）提交之後（B8 正在改 `npcs/index.ts`、`cells.ts`、`nearby.ts`，新增 `street.ts`） |
| [M7-ai-wiring-c](M7-ai-wiring-c.md) | cpp-feature | trade：今天的優惠 `flavor_shop`、買優惠 | `engine/tests/pending/M7-ai-wiring-c.test.ts`（6 條） | 1633、1634 | 現在可以做（B10 已提交，fa1488e） |
| [M7-ai-wiring-data](M7-ai-wiring-data.md) | cpp-data | 預設資料：五個新任務、配方、樣本、relate 的 general、`intent:pr_move` | `engine/tests/pending/M7-ai-wiring-data.test.ts`（6 條） | 1635、1636 | a、b、c 都做完（任務要先登記，測試才找得到） |

- 順序：a 與 c 現在就可以並行（檔不重疊）；b 等 B8 提交；data 最後（a、b、c 都做完）。
- 每張做完：把 pending 的測試搬到 `engine/tests/features/`（data 的搬到 `engine/tests/data/`），跑那一張的測試與 `npx tsc --noEmit -p .`；不跑整套。

## 四、共同的規則（四張細單都適用）

- 功能只 import `'../../core'`；功能之間不 import。
- 表、散文槽、資料種類的函式都是純函式：不改狀態、不推進亂數。嚴格模式（測試的預設）改了狀態會丟錯。
- AI 關著（或這一張表、這一槽被設定關掉）：不發請求；讀回 fallback；填不寫回；散文槽不寫。遊戲照模板走，固定種子兩局一模一樣。
- AI 交回來的只驗格式與範圍（核心的 `k.forms.check`、文字槽的字數）。不看字的內容、不比對詞表、不篩選。玩家自己寫的字（稱呼、描述、記憶、談判的目標）原樣放進請求。
- 不寫血腥；人物都是成年人（生成的人照 npcs 原本的年齡規則）。

## 五、畫面要接的（不在這四張；給 B12 M7-ui-gaps 或 cpp-ui 另開）

1. 委託的簡報打開時：`await game.readForm('commission_gen', { fixer, offer })`，拿到的 `value` 在按「接」時傳 `accept(..., { pay, gen: value })`；`value` 是 null 就不帶。
2. 進店時：`game.fillForms('flavor_shop', [shopId])`（背景跑，不等它）；店的畫面顯示 `shopView(...).deals`（c 做完之後才有），買的那一列寫 `deal: true`。
3. 「請他幫一個大忙」：按下之前先 `await game.readForm('npc_act', { npc, goal })`（goal 是玩家寫的一句，可以不寫），列出選項；玩家選一個之後用 `dealInput(k, state, npc, 那一列)` 組輸入再 `game.act`。
4. 事件視窗：event.open 那一份有 `narration.text` 時顯示正文，沒有時顯示摘要（模板的字）。戰敗的 defeat.pending、接案的 fixer.accept 同樣。
5. 報告的「續寫」「重寫」按鈕：`game.moreText(id, { mode, direction })`；結果的 `status` 照 `MoreTextResult` 的說明顯示。
6. NPC 的資料頁顯示 `actor.ext.flavor`（外觀、性格、背景、職業、口癖、鉤子）與 `actor.ext.npc_news.text`；委託的頁顯示 `job.stage_lines`（有才顯示）。

## 六、設計書的同步

- 已經同步的：
  - PROMPTS 3.2、第 5 節開頭、5.1、5.2、5.4、5.7、5.8、5.10。
  - AI_TASKS 2.7、3.1、3.12、3.14、3.16、3.17、3.19、3.23。
  - EVENTS 2.4 節 `start_commission` 那一列、3.7 節的表（多一列「事件的開頭」，`start_commission` 那一列改寫）。
  - TRADE 第 10 節末尾的「實作」段。
- 細單做完時，各自把對應段落的「引擎的接縫已接，……在 dev/work/M7-ai-wiring-x.md」改成「已接」。
