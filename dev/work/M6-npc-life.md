# M6-npc-life

- 交給：cpp-feature（sonnet）
- 目標：NPC 自己的日子改成資料：列的內容種類、內建的列寫成預設資料（行為逐列不變）、存檔規則三項、專情的門檻、冷卻、`nl:` 旗標、旗標解鎖的列、`feed` 與 `spawn`；另註冊 `later` 要用的兩個效果 `npc_news`、`npc_state`。
- 規格出處：NPC_SYSTEM 9.1、9.2 節（全部；含例子 `nl_ray_nana_meet`）；DATA 第 4 節（`feed` 的格式、`later` 和日子的差別）；UI 15.1 節（遊戲分頁的三個數字）；dev/work/M5-closeout-notes.md「NPC 自己的日子改成資料加 requires／tags／cooldown、存檔規則三項」；dev/adr/0021 第六節末、W41、W50。
- 可以改的路徑：`engine/src/features/npcs/`（`life.ts`、`lifeRules.ts`、新檔 `lifeRows.ts`、`model.ts`、`index.ts`）、`engine/src/core/` **不改**（存檔規則的三個鍵如果要進核心的 `SaveRules` 型別，回報給 cpp-architect；先放在 npcs 讀 `state.rules` 的選填鍵，型別用 `declare module` 補）、`engine/tests/features/M6-npc-life.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `npc_news`、`npc_state`）、dev/invariants.md（1043～1052）。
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

## 做完了

- 改了：`engine/src/features/npcs/`（新 `lifeRows.ts`；改 `life.ts`、`model.ts`、`index.ts`）、`engine/tests/features/M6-npc-life.test.ts`（新，40 條）、`engine/tests/features/M2-fix-bugs.test.ts`（B022 補 `npc_news`、`npc_state`）、`dev/invariants.md`（1043～1052）。`lifeRules.ts` 沒動。
- 測試：M6-npc-life 40／40；M2-npc-life、M2-npcs、M2-npc-interact、M6-npc-rel、M2-fix-bugs、M4-creation-lifepath、M5-social、M2-roster、layers、whitebox 全套（1175）全過；`npx tsc --noEmit` 0 錯（M6-director-seams 那邊測試檔的兩個 delete 型別錯誤是它的，不是這張的）。
- 重點讀法（暫定）：
  - 內建列從 `npc_life_rule` 讀數字（所以 M2 的測試原樣過）；內容 `npc_life` 的同 id 蓋掉內建的、新 id 接在後面（不是「有給就整個取代內建」）。
  - 抽數：每一列照形狀固定抽（機率、錢、升階、受傷天數、沉溺量、義體屬性），順序與舊程式一樣；所以舊結果逐位元組相同，但在中間插一列會讓後面的列換結果（和舊程式的性質一樣）。
  - 內建列的「這個人適不適用」（已受傷、已被捕、財富、沉溺 40 以上、屬性到頂）寫在封閉鍵 `condition`、`sink`、`implant` 的處理裡；多出來的封閉鍵：`condition { id: injured|arrested|debt, days?, wealth_max? }`、`sink { min, gain, max }`、`near_sink { at }`、`implant { attr_max }`（工單只列了 job、promote、leave、near_sink）。有封閉鍵的列，一個都沒生效就算沒中（不留近況、不記冷卻）。
  - `requires` 收條件、一串條件、`{ flags, flags_any, flags_none }` 簡寫；字串 `$self` 換成那個人（條件、效果、貼文都適用）。`p` 的 `of`：rival_hostility、sink、affinity。
  - `result.news` 是完整的一句話（報告照原樣用）；內建列的近況沒有主詞（照舊），報告句加名字。
  - 貼文、事件長出：`feed`、`event_seed { id, p }` 只往效果送，`p` 由 event_seed 自己擲；效果時間用那一次擲的時間點。
- 回報：
  - **三個存檔規則要不要進核心的 `SaveRules`：建議要。** 現在放 `state.rules` 的選填鍵行不通：核心的 `sanitizeRules` 重建整個物件、不認得的鍵存讀就丟掉，`rules` 變更也只收 `state.rules` 裡已有的鍵。所以 npcs 暫時：玩家調的存 `state.ext.npcs.life`（優先），讀 `state.rules.npcLife*` 當第二順位（核心補了鍵之後生效），再來是預設。建議核心加 `npcLifeEvery`（預設 3、0～14）、`npcLifeCatchup`（10、0～30）、`npcLifeIntimate`（60、`null` 或 0～100）進 `SaveRules`／`DEFAULT_RULES`／`sanitizeRules`；之後 `setLifeSettings` 改成回 `{ op: 'rules', patch }`、拿掉 `npcs.life.settings` 與 `ext.npcs.life`（存檔遷移：把 ext 的值搬進 rules）。型別已用 `declare module '../../core'` 補在 `SaveRules` 上。
  - 9.1 的八列只做了六列：被挖走（要名冊的忠誠條件）與有了一段關係（要傾向資料）舊程式就沒擲，放進預設會讓有名冊的既有測試多出隨機離隊；`leave` 封閉鍵與格式都做好了（名冊上的人、要有 `roster.leave` 變更才生效，沒有實際的名冊變更時略過），內容或 M6-data-rules 補 `nl_poached`（`requires` loyalty 最大 30、`p` 0.1、`who` 名冊）與 `nl_relation`（`intimate`、`tags`）就行。`roster.leave` 這個變更目前只送 `{ op, who }`，roster 的 `leaveChanges` 還會帶旗標，要不要同步請 roster 那邊定。
  - 9.2 的例子要改的句子：`requires` 的 `intimacy`（NPC 對另一位 NPC 的親密度）目前沒有條件可用，只有對主角的 `affinity`——例子的 `intimacy: { ray: { min: 20 } }` 要嘛補條件、要嘛改寫；`feed` 的 `who: "nana"` 改寫成 `$self` 也行（已支援）。
  - 9.1 要補：存檔規則放哪（暫時 `state.ext.npcs.life`，核心收進去之後是 `SaveRules`）；多了「`外出`」標記讓「今天在哪」不在出沒地；契約人靠 `contract` 條件問。
  - UI 15.1「遊戲」分頁的三個數字：畫面讀 `lifeSettings(state, k)`、寫 `setLifeSettings(k, state, patch)`（回報告 `npc.life_rules`）；數字的欄位名 `npcLifeEvery`、`npcLifeCatchup`、`npcLifeIntimate`。
  - 「日子把他當成不在出沒地」我只接到 `whereIs`／`npcsHere`（`absent`）；日子本身仍然會擲外出的人（沒有規格說要停）。
