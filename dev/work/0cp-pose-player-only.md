# 0cp：體位只檢驗玩家（A1）與完整版說話不用選部位（A2）

- 交給：cpp-feature。狀態：做完（2026-12-10），待總指揮提交。
- 來源：測試 session 的 A1（直接開三人一圈 4／4 被擋「資料裡沒有這 3 個人都會的 3 人體位」；主角學了 sandwich 等，NPC 不會）與 A2（完整版說話被擋）。
- 規格出處：[LEWD_SYSTEM](../../docs/systems/LEWD_SYSTEM.md) 3.5 節三（體位）、第四點（部位與連接）、第五點（對方的一步）、第七節（分圈）、第八節（精簡版）；NIGHT_LESSONS 開頭的寫法；ADR 0080（0p 的接觸流程，不變）。
- 可以改的路徑：`engine/src/features/scene/`（`model.ts`、`index.ts`、`play.ts`、`view.ts`）、對應的測試、`docs/systems/LEWD_SYSTEM.md`、`docs/content/NIGHT_LESSONS.md`、本檔。
- 不可以做的事：不改 `ui/src/stores/engine.ts`；不改 `engine/src/shell/`（另一張單在改 AI 請求；要它改的點寫在「要請外殼那張單接的」）；不改核心、不碰玩家匯入的任何東西（最高準則）。
- 0p 的接觸流程（ADR 0080）不變。

## 使用者裁決（2026-12-10，原話）

「所有體位都只檢驗玩家會不會就好，NPC完全不限制體位，玩家被擺出某些體位時也不阻擋，所有體位是否能使用，都在玩家主動使用的時候做限制，玩家被動、NPC被動、NPC主動都不做限制」

規則一句話：**只有玩家自己主動選或換體位時，才看玩家會不會（NPC 會不會一律不看）**；開場、NPC 主動換、NPC 把玩家擺成某個位置、人數變了自動換的，都不看誰會不會。內容篩選關掉的體位照舊不出現（那是玩家自己的設定，不是「會不會」）。

## 一、現況：用到「會不會這個體位」的地方（grep `knownPositions`、`knownAll`、`positionFor`、`startProblems`、`sandwich`、體位）

| # | 位置 | 做什麼 | 怎麼改 |
|---|---|---|---|
| 1 | `scene/index.ts` `startProblems`（開場前檢查） | `knownAll(全圈).length === 0` 就擋「資料裡沒有這 N 個人都會的 N 人體位」（**A1 的原因**） | 改成只看資料：`allPositions(這個人數).length === 0`（資料沒寫、或全被內容篩選關掉）才擋，句子改成「資料裡沒有 N 人體位（或都被你的內容篩選關掉了），場景開不起來。」 |
| 2 | `scene/index.ts` `startScene`（開場挑體位） | `openingPositionOf`（資料寫的起始體位，本來就不要求學過）失敗時挑 `knownAll(...)[0]!` | 改用新的 `defaultPosition`（見第二節的預設挑法）；永遠挑得出來 |
| 3 | `scene/play.ts` `positionFor(ids)`：`circleBlocks`（換圈）、`callBlocks`（叫人）都用它判斷「去得了嗎」 | 全圈都會的第一個，沒有就是 null，換圈與叫人被擋「沒有共同會的 N 人體位」 | `positionFor` 改成 `defaultPosition`；只有這個人數一個體位都沒有才是 null，句子改成「資料裡沒有 N 人體位（或都被你的內容篩選關掉了）：換不了圈／叫不過來。」 |
| 4 | `scene/play.ts` `reposition()`（有人退出、換圈、叫人後人數變了自動換） | `positionFor ?? 決定的人會的第一個 ?? 任何一個` | 全部併進 `defaultPosition`（全圈都會的 → 主角會的 → 任何一個）；不再看「決定的人」會的 |
| 5 | `scene/play.ts` `blocks` 的 `switch`（切換體位）：「`${me}還不會「X」：要先學會開放它的夜課技能`」 | 不分誰，做的人沒學過就擋 | **只有做的人是主角時才查 `knownPositions`**；NPC 不查（含 AI 給的 `env.moves`，它們走同一個 `blocks`）。另補一條：被內容篩選關掉的體位 NPC 也不換（原本靠 `knownPositions` 順便濾掉，現在明寫） |
| 6 | `scene/play.ts` `choiceFor`（AI 關著時 NPC 的「有更好的體位就換」） | 只在 `knownPositions(NPC)` 裡挑最有利的 | 改從 `switchablePositions`（NPC 是這個人數的全部，主角是他學過的）裡挑；`posScore` 的挑法不變 |
| 7 | `scene/view.ts` 行 270、487（玩家的切換體位清單） | `knownPositions(主角)` | **不改**：這是玩家主動換，仍只列他學過的 |
| 8 | `scene/view.ts` 行 213（`PersonView.known.positions`，「他會的體位」） | 顯示用 | 不改（只是資訊，不是限制） |
| 9 | `shell/ai/sceneBrief.ts` 行 82（`legalMoves`：給 AI 的合法行動，體位來自 `knownPositions(w)`） | 替 NPC 列合法行動時只列他會的體位 | **本單不能改外殼**：新增 `switchablePositions`（見下）；**外殼那張單要把這一行改成 `switchablePositions(p.k, p.state, w, n, p.isPc(w))`**。沒改之前 AI 只看到 NPC 會的體位（引擎本身已經不擋了，AI 就算給了別的體位也收） |
| 10 | `shell/ai/sceneChains.ts` 行 358（給 AI 的「這個人會的體位」清單） | `knownPositions(who)` | 同上：這個清單的用途是「AI 可以選什麼」，外殼那張單要改成 `switchablePositions`；資料夾裡的提示詞若寫「會的體位」要改成「可以換的體位」 |
| 11 | `scene/night.ts` 行 147（P32：NPC 沒寫 skills 時由軸、標籤與性經歷推出他學了什麼技能與體位） | 顯示用的推算 | 不改（資訊） |
| 12 | `features/nightclass`（學技能時把開放的體位記進 `actor.ext.scene.positions`） | 玩家學體位 | 不改（玩家主動換的依據） |
| 13 | `performMoves`／`SceneEnv.moves` 文件註解「體位要會」 | 說明文字 | 註解改成「玩家才看會不會」 |
| 14 | `docs/systems/PROMPTS.md` 行 402、404、709（actor_adult、cast_adult、scene_turn 規則 3 提到「會的體位」） | 提示詞說明 | 屬於提示詞／外殼那張單，不在這張；列在回報給總指揮 |
| 15 | 資料：`engine/packs/base/pack.json` 的 `position`（含 sandwich）的 `unlocked_by` | 哪個技能開放它 | **不改**（`engine/packs/` 不在範圍；規則改在引擎，資料的 `unlocked_by` 仍是玩家學習的依據） |

新增的介面（`scene/model.ts`，由 `scene/index.ts` 的 `export *` 一併匯出）：

- `allPositions(k, state, people)`：這個人數的全部體位（不看誰會不會；扣掉內容篩選關掉的；基本的在前、照內容順序）。
- `switchablePositions(k, state, id, people, isPc)`：玩家是他學過的（`knownPositions`），NPC 是 `allPositions`。給外殼的合法行動用。
- `defaultPosition(k, state, ids, pc)`：沒有人主動選時挑哪一個（見下）。

## 二、「沒有玩家主動選」時怎麼挑體位（預設挑法）

開場、人數變了自動換、換圈與叫人之後，沒有玩家主動選的體位時，照順序挑第一個有的：

1. **這一圈全部的人都會的體位**（基本的在前、照內容順序）——這就是原本的挑法，所以原本能開的場景開出來的體位不變；
2. **主角會的體位**（基本的在前）——主角學了 sandwich 等，就優先用它（A1 的案例：主角學了三人體位、NPC 不會）；
3. **這個人數的任何一個**（基本的在前、照內容順序）。

資料寫了 `adult_scene.start_position`（id 或體位名）、人數對得上、沒被內容篩選關掉時，照資料開（本來就不要求學過，0bv）。只有「資料裡這個人數一個體位都沒有、或全被玩家的內容篩選關掉」才開不起來（那是資料或玩家自己的設定，不是「沒人會」）。

## 三、A2：完整版的說話被擋「要選用你的哪個部位…」

查證：**是引擎要求部位，介面沒帶**。`ui/src/components/scene/SceneActions.vue` 的說話只有一個文字框，送出 `{ kind: 'talk', text }`，沒有任何部位的選項（行動列也沒有 picks 的畫面給說話用）；但引擎 `play.ts` 的 `blocks`／`talk()` 用 `pairFor(..., forceAuto = probe/false)`，完整版（`mode: 'full'`）沒給 `pick` 就擋「要選用你的哪個部位。要選接對方的哪個部位。」。行動列用 `probe = true` 問「能不能」，所以 `blocks` 是空的（看起來能做），送出才被擋，和測試 session 實測 3 次吻合。設計書本來就寫說話是「**可以**選用哪個部位」（LEWD 3.5 節表），不是必選。

修法（只改引擎，介面不用動）：

- `play.ts`：說話（`blocks` 的 `talk`、說話用法技能的 `useBlocks` 的 `talk`、`talk()` 建連接那一處）三處的 `pairFor` 一律 `forceAuto = true`：玩家給了 `pick` 就照給的驗（驗不過照舊擋）；沒給就由程式照精簡版的挑法（空著的部位優先、有標籤的優先、都佔著換掉最早建立的那一條）挑，仍建立一條說話的連接（不算接觸）。
- `view.ts`：說話的 `picks`（行動列的說話與說話用法的技能）宣告 `required: false`。技能與道具的部位仍是完整版必選。
- 順手：說話用法的技能（`use: 'talk'`，例：說悄悄話）走同一條路，一併修（否則同樣在完整版被擋）。

## 四、驗收測試（會失敗的：舊程式 13 個裡有 11 個紅）

`engine/tests/features/0cp-pose-player-only.test.ts`：

- 三人開場，NPC（和主角）不會任何三人體位也開得起來；四人、精簡版也一樣；沒有全圈都會的，優先挑主角會的；資料裡這個人數沒有體位才擋且原因不提「都會」；`allPositions`、`switchablePositions` 的內容。
- NPC 換成玩家（和他自己）都不會的體位不被丟掉、玩家被擺成那個位置沒有擋；NPC 自己挑（`choiceFor`）不卡住；玩家主動選不會的仍擋（原因句不變）、清單只列學過的；換圈後自動換體位不看誰會不會。
- 完整版說話不選部位送得出去（行動列 `blocks` 空、`picks` 不必填、建立說話的連接；三人指定對象；給了部位照給的驗；說話用法的技能）；技能與道具的部位完整版仍必選。

跟著改的舊測試（舊的斷言寫的就是被改掉的規則）：`M2-scene.test.ts`（完整版說話要選）、`M4-scene-circles.test.ts`（兩處句子）、`M4-scene.whitebox.test.ts`（換圈、叫人的句子）。

不變式：2887、2888（體位只在玩家主動換時看玩家會不會；完整版說話不用選部位）。

## 五、要請外殼那張單接的（本單不能改 `engine/src/shell/`）

1. `shell/ai/sceneBrief.ts` `legalMoves`：切換體位的候選改用 `switchablePositions(p.k, p.state, w, p.activeIds().length, p.isPc(w))`（NPC 列這個人數的全部）。
2. `shell/ai/sceneChains.ts` `turnInputOf`：`actor.positions` 同上；`scene_turn` 的提示詞規則 3「會的體位與技能」對體位改成「可以換的體位」（PROMPTS 5.5 節同步）。
3. `actor_adult`／`cast_adult` 的「會的體位」是顯示用，可以不改。

## 完成時回報

見交回的訊息。
