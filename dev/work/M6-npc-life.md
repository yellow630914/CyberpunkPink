# M6-npc-life

- 交給：cpp-feature（sonnet）
- 目標：NPC 自己的日子改成資料：列的內容種類、內建的列寫成預設資料（行為逐列不變）、存檔規則三項、專情的門檻、冷卻、`nl:` 旗標、旗標解鎖的列、`feed` 與 `spawn`；另註冊 `later` 要用的兩個效果 `npc_news`、`npc_state`。
- 規格出處：NPC_SYSTEM 9.1、9.2 節（全部；含例子 `nl_ray_nana_meet`）；DATA 第 4 節（`feed` 的格式、`later` 和日子的差別）；UI 15.1 節（遊戲分頁的三個數字）；dev/work/M5-closeout-notes.md「NPC 自己的日子改成資料加 requires／tags／cooldown、存檔規則三項」；dev/adr/0021 第六節末、W41、W50。
- 可以改的路徑：`engine/src/features/npcs/`（`life.ts`、`lifeRules.ts`、新檔 `lifeRows.ts`、`model.ts`、`index.ts`）、`engine/src/core/` **不改**（存檔規則的三個鍵如果要進核心的 `SaveRules` 型別，回報給 cpp-architect；先放在 npcs 讀 `state.rules` 的選填鍵，型別用 `declare module` 補）、`engine/tests/features/M6-npc-life.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `npc_news`、`npc_state`）、dev/invariants.md（1042～1051）。
- 可以用的介面：npcs 既有的 `lifeDraft`、`lifeSubjects`、`newsOf`、`NEWS_MAX`、`lifeRules`；`k.conditions`（`requires`）、`tagsAllowed`、`affinity`；`k.effects.register`；效果 `feed`（M6-later）與 `event_seed`（M6-director-seams）——有人註冊才給；核心 `flag` 變更。
- 不可以做的事：不改核心；日子的列不寫任務旗標、不動計數器、不推進任務（`nl:` 以外的旗標在載入時擋）；不 import 別的功能；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 內容種類 `npc_life`（內容，不是規則表；一列一筆）：`{ id: 'nl_…', who?: npc id[] | 'runner' | 'citizen' | 'staff', p: number | { base, per, step, of }, requires?, tags?, intimate?, cooldown_days?, result: { news?, feed?, state?, effects?, spawn?, flag? } }`（NPC_SYSTEM 9.2 的欄位；`flag` 只能是 `nl:` 開頭）。
- 內建的八列（9.1 的「擲什麼」：自己接了案、受傷、被捕、欠債、沉溺上升、被挖走、換了義體、有了一段關係）改寫成預設資料（`DEFAULT_LIFE_ROWS`，資料包沒有給 `npc_life` 時用它）；**數字與現在的 `npc_life_rule` 一樣**，機率是式子的（被捕的 2%＋每 20 點 +2%）用 `p` 的物件寫法。原本寫死在 `life.ts` 的特殊結果（錢、升階、離開名冊、溺感邊緣）保留成 `result` 的封閉鍵（`job`、`promote`、`leave`、`near_sink`），不改行為。
- 存檔規則（W50；`state.rules` 的選填鍵）：`npcLifeEvery`（預設 3；0 是關）、`npcLifeCatchup`（10；0～30）、`npcLifeIntimate`（60；`null` 是關）。開新局時帶預設；舊存檔沒有就用預設。
- 效果：`npc_news { npc, text }`（`ai: false`；進那個人的近況，6 則上限照舊；W41）、`npc_state { npc, name, hours }`（`ai: false`；npcs 記一個帶期限的標記 `state.ext.npcs.states[npc]`；`name: '外出'` 時「今天在哪」與日子把他當成不在出沒地）。

## 要做的

1. **擲的規則**照 9.1：誰（名冊、被關注、親密度 30 以上、主角持約的契約人）、幾天擲一次（`npcLifeEvery`）、補擲上限（`npcLifeCatchup`）、固定亂數（id＋日子）；**每一列各擲一次**，條件不成立的不擲、帶被關掉的標籤的不擲（不留記錄）；同一個人同一次擲標 `intimate` 的最多生效一列（照表的順序）；專情的門檻（`npcLifeIntimate`）擋 `intimate` 的列（包括旗標解鎖的列）。`cooldown_days`：那個人那一列生效之後幾天內不擲（記在 `state.ext.npcs.cooldown`）。
2. **結果**：`news` → 近況；`feed` → 效果 `feed`（每一則，`who` 的 `$self` 換成那個人；有人註冊才給）；`state` → `npc_state`；`effects` → `k.effects`（EVENTS 2.4 的封閉清單；內建的來源）；`spawn { event, p }` → 效果 `event_seed`（有人註冊才給）；`flag` → `flag` 變更（`nl:`）。
3. **報告**：照舊 `npc.life`（有變化時一份；出事的帶 `npc_life` 觸發點）；近況的格式不變。
4. **設定**：匯出 `lifeSettings(state)`（三個數字的現值，給設定頁）與 `setLifeSettings(k, state, patch)`（夾在範圍內；回報告草稿 `npc.life_rules`，kind `system`）。

## 驗收條件（`engine/tests/features/M6-npc-life.test.ts`）

- **行為不變**：用內建的列跑 M2-npc-life 的既有測試，全部原樣過（拿 `tests/features/M2-npc-life*.test.ts` 當對照）。
- NPC_SYSTEM 9.2 的例子 `nl_ray_nana_meet`：沒有旗標不擲；有旗標、親密度到門檻不擲；門檻關掉之後擲；`ntr` 關掉不擲；擲到時近況一則、兩則貼文（替身的 `feed`）、20% 長出事件（固定種子）；`cooldown_days: 6` 之內不再擲。
- 同一次擲兩列 `intimate` 都中只生效第一列。
- `npcLifeEvery: 0` 整個停住、不補擲；改成 1 之後每天擲；`npcLifeCatchup` 照上限補。
- `npc_news`：第 7 則擠掉最舊的；`npc_state { name: '外出', hours: 12 }` 期間「今天在哪」不在出沒地、到期恢復。
- `flag` 不是 `nl:` 開頭的列載入時擋；寫了 `counters` 的列擋。
- AI 的來源給 `npc_news`、`npc_state` 整批驗證不過。
- `npx tsc --noEmit` 0 錯。

## 依賴

M6-npc-rel（同一個資料夾，依序）。

## 完成時回報

改了哪些檔、測試結果、三個存檔規則要不要進核心的 `SaveRules`（建議與理由）、NPC_SYSTEM 9.1、9.2 與 UI 15.1 要跟著改的句子。
