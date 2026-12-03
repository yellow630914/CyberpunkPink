# M6-npc-rel

- 交給：cpp-feature（sonnet）
- 目標：NPC 的四件事：任務效果改固定 NPC 的描述（`npc_desc`）；關係標籤 `rel`（效果 `relation_tag`、條件 `relation_tag` 與 `lover`、AI 只能提議）；好感度模板的**機制**（數字等使用者）；對話選單的話題掛點 `npcs.topics`。另外 home 的同居與搬走改標籤、contract 回答 `npcs.lover`。
- 規格出處：DATA 第 4 節（`npc_desc` 的表）；NPC_SYSTEM 7.2 節（`rel`）、7.3 節、10.3 節（關係線的門檻）；EVENTS 2.2 節（人的條件）、2.4 節（`relation_tag` 一列）；DOWNTIME 7.8 節（同居）；LEWD_SYSTEM 7.3 節（主僕關係「戀人」）；dev/work/M5-closeout-notes.md「## M6」第 1、2 點；dev/adr/0021 第六節、W45～W49。
- 可以改的路徑：`engine/src/features/npcs/`（`desc.ts`、`rel.ts`、`templates.ts`、`topics.ts` 新檔，`model.ts`、`interact.ts`、`index.ts`）、`engine/src/features/home/`（同居成立與搬走那兩處，幾行）、`engine/src/features/contract/`（回答 `npcs.lover`，幾行）、`engine/tests/features/M6-npc-rel.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `npc_desc`；`relation_tag` 是給 AI 的）、dev/invariants.md（1030～1041）。
- 可以用的介面：npcs 既有的關係條目、`affinity` 量表（`ceilOf`）、互動清單、`npcOf`、`relationOf`；`k.effects.register`、`k.conditions.register`、`declare module '../../core'`；home 的同居（`home_resident { type: 'cohabit' }`）與搬走的入口；contract 的主僕關係的資料。
- 不可以做的事：不改核心；不 import 別的功能（home、contract 各自回答與發效果）；好感度模板不寫數字（內建的模板都沒有門檻）；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 狀態 `state.ext.npcs` 多：`desc: Record<npc, Record<'appearance' | 'outfit' | 'personality', { base?: string; add: string[] }>>`、`rel_pending: Array<{ npc, tag, from, at }>`；關係條目多 `rel: string | null`。
- 內容種類：`rel_tag`（`overridable`；`{ id, name }`；預設五個：`lover` 戀人、`partner` 伴侶、`ex` 前任、`friend` 朋友、`rival` 宿敵）；`affinity_template`（`overridable`；`{ id, gates: [{ at, requires, note }] }`；內建 `generic`、`fixer`、`runner`、`citizen`、`partner` 五個，**都沒有 `gates`**）。固定 NPC 的資料多 `affinity_template?`；生成的照種類讀 `npc_rule.templates`（`runner`、`citizen`）。
- 效果：`npc_desc { npc, field, op: 'replace' | 'append', text }`（`ai: false`）；`relation_tag { npc, tag: string | null }`（**AI 可用**：來源不是內建時只放進 `rel_pending`，W46）。
- 條件：`relation_tag { npc, tag }`、`lover { npc? }`（沒寫 `npc` 是「有任何一位」）。
- 掛點（npcs 宣告）：`npcs.topics`：`{ state, npc } → Array<{ id, label, block?: string, act: string }> | void`；`npcs.lover`：`{ state, npc } → boolean | void`。
- 入口：`confirmRel(k, state, index)`、`dismissRel(k, state, index)`、玩家自己改標籤 `setRel(k, state, npc, tag | null)`（NPC_SYSTEM 7.2「玩家可以在關係條目自己改」）。
- 報告：`npc.rel`（kind `social`）、`npc.desc`（`npc_desc` 的那一份由事件或任務點帶，這一張只在 `npcView` 讀）。
- 對外：`npcDescOf(k, state, npc)`（三段合併後的文字：`base ?? 設計書（npc 內容）的那一段`，後面接 `add`）、`relTagOf(state, npc)`、`relPending(state)`。

## 要做的

1. **`npc_desc`**（W49）：`replace` 寫 `base` 並清 `add`；`append` 加在 `add`；只對固定 NPC（npc 內容裡有的）；不改傾向、數值、旗標。`npcView` 與 AI 的人物資料：**npcs 內部**給人物卡的地方改讀 `npcDescOf`；外殼（`engine/src/shell`）若有自己組人物描述的地方，列在回報（之後派 cpp-architect 改，這一張不碰 shell）。
2. **`rel`**：效果 `relation_tag`：內建的直接寫（`tag` 要在 `rel_tag` 裡或 `null`）；AI 的放進 `rel_pending`（同一個人只留最新一筆），下一次長休（`rest.done` 的 `sleep`）時丟掉沒確認的。條件 `relation_tag`、`lover`（W47：`rel` 是 `lover` 或 `partner`，或 `npcs.lover` 有人答 true）。
3. **home**（W48）：同居成立時，原本 `rel` 是 `lover` 的改 `partner`；搬走時 `partner` 改 `ex`（有人註冊 `relation_tag` 才發；其他標籤不動）。改 home 的兩處、各發一筆效果。
4. **contract**：回答 `npcs.lover`：主角和那個人有主僕關係「戀人」的契約時 true。
5. **好感度模板的機制**（W45）：`affinity` 量表加 `ceilOf(state, key)`：那個人用的模板（固定 NPC 的 `affinity_template`，生成的照種類，沒寫是 `generic`）的 `gates` 由低到高，第一個 `requires` 不成立的門檻的 `at − 1` 是上限；全部成立或沒有門檻是 100。`final: true` 的效果不受它管（照核心）。`npcView` 多 `gate?: { at, note }`（下一道門檻與一句說明，給畫面顯示「要……才能更親近」；不給條件的內容）。
6. **話題**：宣告 `npcs.topics`；互動清單（`interactions`）把回答列在最後（灰掉的帶原因）；選了由回答的功能自己的入口處理（npcs 只把 `act` 交出去）。

## 驗收條件（`engine/tests/features/M6-npc-rel.test.ts`）

- `npc_desc`：`append` 兩次依序接、`replace` 蓋掉之前的 `append`；不是固定 NPC 落空；AI 的來源整批驗證不過；`npcDescOf` 沒改過時是內容的原文。
- `relation_tag`：內建的寫進去；AI 的進待確認、確認後寫、不確認在長休後消失；`null` 清除；不在清單的標籤驗證不過。
- `lover`：`rel` 戀人、伴侶、契約的戀人三種都成立；朋友不成立；拿掉 `contract` 時第三種不成立、前兩種照舊。
- home：戀人同居變伴侶、伴侶搬走變前任、朋友同居不變。
- 模板：測試資料寫一個 `fixer` 模板（40 要旗標 A）：沒有旗標時事件 +10 停在 39、`final` 的照加；立了旗標之後過得去；內建的模板（沒有門檻）行為和現在一樣（拿既有的 npcs 測試當對照）。
- `npcs.topics`：替身回一個話題，互動清單多一項、灰掉的帶原因；沒人回答時清單和現在一樣。
- npcs、home、contract 既有的測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

無（第六步）。這一步不要有改 `features/contract` 的工單同時在跑（M6-dress 在第十步）。

## 完成時回報

改了哪些檔、測試結果、home 與 contract 各改了哪幾行、shell 裡組人物描述的地方、NPC_SYSTEM 7.2、7.3 要跟著改的句子。

## 做完了

見回報：新增 npcs 的 `desc.ts`、`rel.ts`、`templates.ts`、`topics.ts`、`view.ts`；改 `interact.ts`、`index.ts`、`model.ts`、home 的 `lodge.ts`／`weekly.ts`、contract 的 `holder.ts`／`index.ts`；驗收 `engine/tests/features/M6-npc-rel.test.ts`；不變式 1030～1041。
