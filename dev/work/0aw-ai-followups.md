# 0aw：0s 真 AI 白箱的後續（#26 打工第一班的雇主、#27 還不是角色的人、#28 睡覺的正文、scene_gate 拿掉成人區塊）

- 交給：cpp-feature（2026-12-09，總指揮派工；發現：分支 `claude/0s-real-ai` 的 `dev/待修清單.md` #26～#28、`dev/reports/0s-formal-game-2026-12-09.md`；第 4 項來自 dev/work/0aq-ai-quality.md「要決定的」第 2 點，技術決定已同意）。
- 目標：待修 #26、#27、#28，加上 scene_gate 不帶成人區塊 `adult_scene`。
- 規格出處：[AI_TASKS](../../docs/plan/AI_TASKS.md) 3.5 節（可能進成人場景的行動）、3.13 節（work_shift）、2.x 的算關係；[NPC_SYSTEM](../../docs/systems/NPC_SYSTEM.md) 6.1、6.5 節；[PROMPTS](../../docs/systems/PROMPTS.md) 5.2、5.5、6.2、9.6 節；[DOWNTIME](../../docs/systems/DOWNTIME.md) 4.1a（生成的雇主）；dev/adr/0029、0062、0087。
- 不變式：2838～2840（narrate 那一條是提示詞文字，不列不變式）（測試檔 `engine/tests/shell/0aw-ai-followups.test.ts` 的 describe 標題都寫「不變式 2838～2840」）：①第一次上班才生的雇主算關係看得到他、②對還不是角色的人做會進場景的行動先認識他、③scene_gate 不帶 adult_scene、④narrate 規則多一條身體感受只寫有的（提示詞 0.3.5）。
- 可以改的路徑（實際改了的）：
  - `engine/src/shell/draftChains.ts`（`castStateOf`、`draftCast`、relate 的輸入）——**外殼，在 project.json 的 coreDirs 裡**，見下面「碰到核心的地方」。
  - `engine/src/shell/ai/sceneChains.ts`（`sceneStateOf`、`castIds`、`gateInputOf`、scene_setup）——同上。
  - `engine/src/shell/ai/sceneTasks.ts`（`sceneSpec` 多一個可選的 `adult`、scene_gate 傳 `adult: []`）——同上。
  - `engine/src/features/actions/index.ts`（`meetFirst`：資料裡走 adult_action 的種類補起手）、`engine/src/features/work/chains.ts`（註解）。
  - `engine/data/prompts/tasks/narrate.json`、`version.json`（0.3.5）、`index.ts`（版本說明）。
  - 設計書：PROMPTS 5.2、5.5、6.2、9.6；AI_TASKS 3.5、3.13；NPC_SYSTEM 6.5。
  - 測試：`engine/tests/shell/0aw-ai-followups.test.ts`（新，11 條）、`tests/shell/0aq-ai-quality.test.ts`（版本檢查改成不低於 0.3.4）。
- 不可以做的事：不改 `ui/`、`tools/import`、`engine/packs`；不打真的 API；不跑 tests/long；不動 0av 在改的移動、director/rumor、game.ts 的用量（這張單沒有碰到那幾個檔）。
- 最高準則：這張單只處理「誰在場、進不進場景」與提示詞的文字，沒有任何掃詞、過濾或改寫玩家的東西；年齡限制（H5、18 歲）沒有動。

## 1. #26 打工 `work_shift` 鏈的 relate 被 skip

**根因**：`work.shift` 的草稿（`features/work/shift.ts`）在第一次上班時才生成雇主：生人的變更（`uid`、`npcs.gen`、`actor.add`、`npcs.promote`）與「記下雇主」的工作狀態（`ext`）都排在草稿的 `changes` 最前面，但任務鏈開始時狀態還沒套草稿。算關係的人選走 `draftCast`：`relateCast(ctx.state, [...])` 只留 `state.actors[id].role === 'npc'` 的人，而 `relate.cast` 的回答（work 的 `chains.ts`）又用 `employerOf(q.state, …)` 讀工作狀態上記的雇主。兩處讀的都是鏈開始前的狀態，所以第一班的雇主查不到，cast 是空的，`relate` 被 `cast_present` 略過（程式註解本來就寫「這一班不算他」，是已知的缺口）。

**改法**（兩條路之一：「cast 在生成後重算」）：`shell/draftChains.ts` 新增 `castStateOf(k, state, draft)`：草稿的 `changes` 裡有 `actor.add`（草稿自己生了人）時，回傳「複製一份狀態、套上草稿的變更」的那一份，同一份草稿與同一份狀態只算一次（WeakMap）；沒有生人就是原本的狀態（不複製、不多花時間）。`draftCast`（人選與 `relate.cast` 的問答）與 relate 的輸入 `state` 都改用它。這樣：
- `relate.cast` 的回答讀到已記下雇主的工作狀態、雇主在 `state.actors` 裡，第一班就回 `[雇主]`；
- 算關係驗證 AI 的回答時（`relateCheck` 的 `effects.resolve`）用的是套過草稿的狀態，夾值照「草稿的親密度變化之後」算；
- 套用時算關係交的變更本來就接在草稿的變更後面（`withRelate`），所以順序是「生人 → … → 算關係的親密度與共同記憶」，不會對一個還不存在的人下變更。
- 套不上去（理論上不會）退回原本的狀態，等於舊行為，不丟錯。

為什麼不選「雇主在鏈開始前就生成」：生人必須是一次獨立的提交（先 commit 再開鏈），Game 沒有這個接點，而且玩家按了上班又取消時會留下一個多生的人。

**測試**：`0aw-ai-followups.test.ts` 的前四條：第一班 relate 不是 skipped、`<cast>` 是剛生的雇主；第二班照舊；AI 給雇主 +3 與共同記憶時，變更排在 `actor.add` 之後、狀態裡親密度 ≥ 3、正文的 `<results>` 有那句；AI 關著時套用的和功能交的逐位元組相同。

## 2. #27 對還不是角色的人做 `flirt`／`npc_seduce`

**規格查證**：NPC_SYSTEM 6.5 只寫「誘惑成功時，引擎判斷可能……才送 scene_gate」；AI_TASKS 3.5 沒有寫對象還不是角色的情況；NPC_SYSTEM 6.1 的互動表也沒有。**規格沒寫**，所以照工單的指示選 (a)：adult_action 鏈開始時先讓對方成為角色，照「認識」的既有流程，之後照常問 scene_gate。理由：玩家對一個站在旁邊、還沒認識的人誘惑，本來就是「第一次互動」，npcs 的其他互動（聊天、送禮……）已經用 `ActionKindDef.prelude` 在起手先認識他（`interact.ts` 的 `def.prelude`），誘惑跟著一致比另外做一種「先擋下」的提示少一種例外；(b) 要多一個「先認識他」的原因句與介面的灰掉，而介面的互動選單是「先認識再互動」，玩家碰得到的路徑上本來就沒有擋的必要。

**根因**：`npc_seduce` 已經有 prelude（認識），但 adult_action 鏈的 `castIds`／`gateInputOf`／`startProblems` 都看鏈開始前的 `ctx.state`，`state.actors` 裡還沒有他，`gate_possible` 不成立，scene_gate 被略過、沒有原因。資料裡的 `flirt`（actions 功能註冊）沒有 prelude，對任何不是角色的 id 都一樣。

**改法**：
- `shell/ai/sceneChains.ts`：新增 `sceneStateOf(ctx)` = 鏈開始時的狀態先套行動的起手變更（`actionPrelude(...).after`；沒有起手變更不複製；同一個行動輸入與同一份狀態只算一次）。`castIds`、scene_gate 的輸入、`scene_setup` 的 `startProblems` 都改用它。報告本來就把起手變更排在最前面（`buildActionReport`），所以場景由 launch 開起來時他已經是角色。
- `features/actions/index.ts`：資料裡 `chain: adult_action` 的行動種類（flirt）註冊時補 `prelude = meetFirst`：對象還不認識（沒有關係條目）就經登錄表解 `meet` 效果取起手變更（不 import npcs：先問登錄表有沒有 `meet` 效果與 `knows` 條件）。對象查不到、是主角、沒有對象、已經認識都是空的，行為和以前一樣。

**測試**：`npc_seduce` 對還不是角色的何伯：status applied、gate 不是 skipped、`scene_gate` 被問一次、cast 是他、他成了角色（`knows`）、場景開起來（seats 有他）；`flirt` 同上；已經認識的人 prelude 是空的、對象查不到或不寫對象不丟錯也不問 scene_gate。

## 3. #28 睡覺的正文寫進沒發生的感官狀態

**根因**：`narrate.json` 的 execution 只有「後果要具體……而且只寫報告裡有的事」，沒有針對身體感受的限制，模型睡醒後把上一場的「感載」之類寫成還在發作。

**改法**：`engine/data/prompts/tasks/narrate.json` 的 execution 在「後果要具體」後面加一條：「身體的感受只寫報告與 <results> 裡有的，例如疲勞、傷勢、感載、餘韻；沒有的不要編。睡了一覺、休息了一陣的人，不寫沒發生過的殘留感覺。」提示詞資料版本 0.3.4 → 0.3.5（`version.json`、`index.ts` 的版本說明）。PROMPTS 5.2 的 execution 與 6.2 的主持人口吻表同步。只改資料文字，程式的退路文字（`NARRATE_PROMPT`）本來就沒有「後果要具體」那一句，沒有跟著加（資料版是玩家按「恢復預設」看到的那一份）。

**測試**：預設資料版本是 0.3.5、narrate 的 execution 有這一條、組裝後的 system 裡看得到。

## 4. scene_gate 拿掉成人區塊 `adult_scene`

**做法**：`shell/ai/sceneTasks.ts` 的 `sceneSpec` 多一個可選的 `adult`（沒給還是 `['adult_scene']`）；scene_gate 傳 `adult: []`。scene_turn、scene_talk、sex_record、sink、tendency 照舊帶。scene_gate 仍然走成人路由（成人的文風、成人的世界書、成人的前段自訂、硬規則、輸出格式、H5 都照舊），只是不帶那一塊約 1,500 字的寫正文規則。PROMPTS 5.5 開頭加一段說明、scene_gate 的表多一列「共用區塊」、9.6 的字數預算表把 scene_gate 拆出來。

**測試**：預設資料與程式退路兩種：scene_gate 的 system 沒有那一塊的開頭句也沒有 `<adult_scene>` 標籤；預設資料下 scene_talk 還有（證明不是資料裡沒有）；scene_gate 的輸出格式與 H12 還在。

## 碰到核心的地方（請總指揮確認）

這張單的 #26、#27、第 4 項要改 `engine/src/shell/`（`draftChains.ts`、`ai/sceneChains.ts`、`ai/sceneTasks.ts`），而 `project.json` 把 `engine/src/shell` 列在 coreDirs。派工的說明已經把這三件事都點名要在這張單裡做（#26 寫「cast 在生成後重算」、第 4 項是 scene_gate 的組裝），所以照做了，但沒有新增效果種類、掛點、報告欄位：全部是外殼內部的函式，核心的型別與登錄表沒動。要核心審查的話看這三個檔的 diff 就好，每一處都只有幾行。

## 完成時回報

- 測試：`engine/tests/shell/0aw-ai-followups.test.ts` 11 條全過；`tests/shell` 全部、`tests/features/M7-small-6`、`M7-chains-a`、`0o-scene-opening`、`M2-npc-interact`、`tests/core/layers`、`tests/studio`、`tests/data` 的結果記在交回的報告；`npx tsc --noEmit`（engine）的錯誤只剩這張單之前就有的 `tests/long`、`tests/probe` 兩處；`python3 tools/docs/check.py` 0 個問題。
- 沒打真的 API：#26～#28 的實際效果要 0s 的測試 session 重跑確認（打工第一班的 relate 有沒有跑、對路人誘惑有沒有進 scene_gate、睡覺的正文有沒有再寫沒發生的感覺、scene_gate 的 input token 少了約 1,500 字）。
