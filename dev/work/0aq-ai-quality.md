# 0aq：0s 真打回報的 AI 品質（算回報、scene_gate、誘惑的鏈、收合的用量、思考中的閒置）

- 交給：cpp-architect（2026-12-09，總指揮派工；發現：分支 `claude/0s-real-ai` 的 `dev/reports/0s-formal-game-2026-12-09.md`、`0s-batch2-2026-12-09.md`）。
- 目標：待修 #23、#30、#29、#24、#32。
- 規格出處：[PROMPTS](../../docs/systems/PROMPTS.md) 5.3 節（reward）、5.5 節（scene_gate）、4 節 H14；[AI_TASKS](../../docs/plan/AI_TASKS.md) 2.6 節（逾時）、4.1 節；[NPC_SYSTEM](../../docs/systems/NPC_SYSTEM.md) 6.5 節；dev/adr/0034 第四節（用量合計不變）；dev/adr/0087。
- 不變式：dev/invariants.md「0aq」2825～2831。
- 下游：dev/work/0aq-effect-guides.md（cpp-feature：L6 的效果補 guide），驗收測試 `engine/tests/pending/0aq-effect-guides.test.ts`。
- 改的路徑：
  - 核心：`engine/src/core/rules/effects.ts`（`EffectGuide`、`EffectDef.guide`、`EffectRegistry.aiGuides`）、`meters.ts`（`meterGuide`）、`coreEffects.ts`、`buzz.ts`、`district.ts`（guide）、`engine/src/core/state/fold.ts`（`foldedUsageOf`）、`commit.ts`。
  - 外殼：`engine/src/shell/ai/rewardFormat.ts`（新）、`freeAction.ts`、`sceneTasks.ts`、`chain.ts`（`fallbackNotice`）、`tasks.ts`（`THINKING_IDLE_MS`）、`provider.ts`（`alive` 事件）、`fakeProvider.ts`、`index.ts`、`engine/src/shell/game.ts`（`usageToFolder`）。
  - 資料：`engine/data/rules/actions.json`（npc_seduce）、`engine/data/prompts/tasks/scene_gate.json`、`reward.json`、`version.json`（0.3.4）、`index.ts`。
  - 服務商：`ui/src/ai/providers/anthropic.ts`、`common.ts`。
  - 測試：`engine/tests/shell/0aq-ai-quality.test.ts`（新，30 條）；跟著改的 `tests/shell/M4-scene-ai.test.ts`、`tests/boundary/M4-ai-scene-tasks.boundary.test.ts`、`tests/boundary/m2-meters-ai.boundary.test.ts`、`tests/features/0o-scene-opening.test.ts`（版本只要不低於 0.3.3）、`ui/tests/ai/M7-ai-providers.test.ts`（加一條）。

## 1. #23 算回報

- 輸出那一句（`rewardOutput(k, form, { said })`）：形狀、from 的合法來源（一般的鏈 degree／judgment／player；場景收尾 settle／log／有 `<said>` 才 player）、整數、人用 `<people>` 的 id、hint 就是正確寫法、asked、空的、例子、每一種效果的寫法表（`aiGuides`）。reward 的 build 用 `TaskPrompt.output` 換上（一般的鏈與場景收尾都換）。
- `<people>`（`rewardPeople`、`peopleLines`）：一般的鏈＝對象、做的人、隊上的人、`relate.cast` 的回答；場景收尾＝這一場的人。最多 8 位，一行「id：名字」。
- 驗證前正規化（`normalizeReward`）：見 ADR 0087 第三節的清單。缺 from 補 degree／settle 是**對 H14 的讀法**（要使用者確認）。
- 錯誤句具體（念出寫的值、合法的值、引用的字、該去哪一段找、可以改成 degree）。
- 走退路留一行日誌：任務鏈套用時，每一個問了 AI 而沒成、自動走退路的步驟（不是 AI 關著、不是按了用規則代替）在報告的 `clamps` 加 `{ path: 'chain.<步驟>', from: <錯誤分類>, to: 'rules', notice: '「算獎勵」AI 交回來的格式試了幾次都不對，這一步照規則處理。' }`。所有鏈、所有任務一樣（判定那種停下來等玩家的不會走到這裡）。
- 假的服務商的 `missing_field`（reward）改成拿掉 `kind`。
- 不變式 330（場景的 AI 任務全部失敗時和 AI 關著時逐欄相同）加註：只差走了退路的步驟在 `clamps` 留的那一行；`tests/shell/M4-scene-ai.test.ts` 的比較跟著不比 `chain.*` 那幾行，另外檢查被拒絕時有 `chain.reward`、AI 關著時沒有。

## 2. #30 scene_gate

- 規則改寫（`GATE_RULES`、預設資料同步、版本 0.3.4）：會問到表示前提已經成立；順著情境走、沒有具體的原因就進；不進要寫出原因；主角主動示好而成功、對方在場就是走到了。拿掉「不確定就不進」「不把不確定的事當成確定」。
- `<trigger>`：「行動（成功程度的中文）：摘要」＋場所一行＋（被迫在清單裡而且情境本來就是被迫的）「這個情境本來就是被迫的。」。`<input>` 的 `forced` 只在 true 時送。
- 輸出那一句寫出 JSON 的形狀。
- 最高準則：只改判斷的方向；內容篩選與年齡限制照舊在請求之前由程式刪。

## 3. #29 誘惑的鏈

- `npc_seduce` 加 `chain: adult_action`。測試：先聊過（對方成了角色）、誘惑判定成功 → 問得到 scene_gate。第一次互動之前（還不是角色）問不到，是 #27。

## 4. #24 收合的用量

- 提交時收掉了報告：被收掉的每一份的 `narration.usage` 加進收的那一份（`foldedUsageOf`）。寫正文挪到後面而那一份在寫完之前被收掉：用量記到收它的那一份。
- 還漏：寫正文失敗或被取消的那一段的用量（沒做，見「要決定的」第 4 點）。

## 5. #32 思考中的閒置

- `AiEvent` 加 `alive`（`phase: 'thinking' | 'answer'`）；Anthropic 在 message_start、ping、區塊開始送 alive，思考的區塊開始送 thinking、結束送 answer；`runTask` 在 thinking 到 answer 之間用 `THINKING_IDLE_MS`（10 分鐘，暫定）；`withSchemaFallback` 不把 alive 算成收到東西。

## 要決定的（給使用者）

1. **H14 的讀法：沒寫 from 當成「照成功程度給的」**。理由與後果見 ADR 0087 第三節。不同意的話改回「沒寫就擋」，代價是第一次常常不過、多一次請求。
2. **scene_gate 要不要拿掉成人區塊 `adult_scene`**：那是寫正文的規則（約 1,500 字），對判斷進不進沒有幫助；拿掉省 token、少一點干擾，但 PROMPTS 5.5 的表要改。建議拿掉（另開小單）。
3. **NPC_SYSTEM 6.5 的引擎「可能」判斷沒有實作**：現在只看成功程度與有沒有對象。規則改寬之後，親密度很低的人也會問 scene_gate，由模型照「關係很差」判斷不進。要不要補引擎的判斷（親密度 20 以上或傾向相合才問）？建議先看 0s 重跑的結果。
4. **寫正文失敗或被取消的用量**沒有進報告（帳本有、`logUsage` 沒有）。要修得把失敗的那一份也寫回報告。建議另開小單給 cpp-architect。
5. **#27（還不是角色的人）**：誘惑或 flirt 對第一次互動的人問不到 scene_gate（鏈開始時他還不是角色）。建議照待修清單 #27 的修法（行動前先擋，或 adult_action 鏈先讓他成為角色）。

## 驗證

- `engine/tests/shell/0aq-ai-quality.test.ts` 30 條全過。跑過：`tests/shell` 全部、用到 reward／scene_gate／clamps／收合的 boundary 與 core 測試、`tests/features/0o-scene-opening`、`M7-log-memory`、`tests/data/M2-data-rules`、`M7-context-data`；`ui/tests/ai/M7-ai-providers.test.ts`；`npx tsc --noEmit`（engine）；`python3 tools/docs/check.py`。沒有打真的 API：#23、#30 要 0s 的測試 session 重跑確認（Haiku 與 Sonnet 各一次）。
