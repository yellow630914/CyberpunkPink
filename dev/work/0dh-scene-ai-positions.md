# 0dh：給 AI 的體位候選改成「可以換的體位」（0cp 的外殼那一半）

來源：dev/work/0cp-pose-player-only.md 第五節「要請外殼那張單接的」；dev/待修清單-已完成.md「工單排隊」0dh；docs/log/DECISIONS.md 2026-12-10（使用者裁決，取代「場景要所有人都會同一個體位」）：體位會不會只在玩家主動使用時檢查，NPC 不限制體位。
執行：cpp-architect（外殼 L7 與預設提示詞；總指揮指定設計與實作同一張）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- 交給：cpp-architect（`engine/src/shell/ai/` 兩處、預設提示詞資料、設計書兩句）
- 目標：AI 開著、`sceneAi: 'full'` 時，scene_turn 的 `<legal>` 與 `<input>` 的 `actor.positions` 對 NPC 列這個人數的全部體位（不看他學過沒有），主角仍只列學過的；提示詞規則 3 寫「可以換的體位」。
- 規格出處：`docs/systems/LEWD_SYSTEM.md` 3.5 節三（體位只管玩家主動換）；`docs/systems/PROMPTS.md` 5.5 節 scene_turn（規則 3、實際送的那一列、第 3 條的註）；`docs/plan/AI_TASKS.md` 第 4 節 scene_turn 那一列（輸入與驗證）
- 可以改的路徑：`engine/src/shell/ai/sceneBrief.ts`（`legalMoves`）、`engine/src/shell/ai/sceneChains.ts`（`turnInputOf`）、`engine/data/prompts/tasks/scene_turn.json`、`engine/data/prompts/version.json`（在 0cw 還沒提交的 0.3.12 上面升 0.3.13）、`engine/data/prompts/index.ts`（只在 `PROMPT_SOURCES.version` 的最後接 0.3.13 那一句，0cw 的改動不動）、版本檢查的三個測試（0bi、0bp、0bq 的版本清單加 0.3.13）、`engine/tests/shell/0dh-scene-ai-positions.test.ts`（新）、`docs/systems/PROMPTS.md` 5.5 節、`docs/plan/AI_TASKS.md` scene_turn 那一列、本檔
- 可以用的介面：`switchablePositions(k, state, id, people, isPc)`、`allPositions`、`knownPositions`（`engine/src/features/scene/model.ts`，由 `features/scene/index.ts` 匯出；0cp 新增、已提交）；`Play.isPc`、`Play.activeIds`、`Play.solo`（`engine/src/features/scene/play.ts`）
- 不可以做的事：不改 `engine/src/features/scene/`（0cp 已定）、`engine/src/shell/game.ts`、`engine/src/shell/opening.ts`、`engine/src/shell/ai/freeAction.ts`（0cw 待提交）、`ui/`、`engine/packs/`、`tools/import/`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。不變式寫「(待編號)」。
- 最高準則：不因為審核處理任何玩家匯入的東西。這張只改程式列給 AI 的候選與預設提示詞的一句規則；內容篩選照舊是玩家自己的設定。所有角色都是成年人。

## 一、查證：AI 看到的體位從哪裡來

| # | 位置 | 改前 | 改後 |
|---|---|---|---|
| 1 | `shell/ai/sceneBrief.ts` `legalMoves`（`<legal>`：每一個都問過功能的 `blocks`） | 切換體位的候選是 `knownPositions(w)`：NPC 只列他學過的（三人體位多半一個都沒有） | `switchablePositions(p.k, p.state, w, p.activeIds().length, p.isPc(w))`：NPC 是這個人數的全部，主角是他學過的。主動權、人數、現在的體位、場所的條件（`requires`）、內容篩選照舊由 `blocks` 擋 |
| 2 | `shell/ai/sceneChains.ts` `turnInputOf`（`<input>` 的 `actor.positions`） | `knownPositions(who)` | 同上（`p.isPc(who)`；scene_turn 只問 NPC，主角那一支是共用的算法） |
| 3 | 預設提示詞 `tasks/scene_turn.json` execution 第 2 條（PROMPTS 5.5 節規則 3） | 「照這個人的性格、傾向、會的體位與技能」 | 「照這個人的性格、傾向、可以換的體位與會的技能」；版本 0.3.13 |
| 4 | `shell/ai/sceneTasks.ts` 的退路文字（`turnTask`） | 沒有提到「會的體位」 | 不改 |
| 5 | 驗證（AI 交回來的行動） | 功能的 `blocks` 在 0cp 已經不看 NPC 會不會 | 不改（外殼沒有另外的體位檢查） |
| 6 | PROMPTS 3.2 節 `actor_adult`／`cast_adult` 的「會的體位」 | 顯示用的摘要（還沒接） | 不改（0cp 第五節第 3 點） |

改前的後果：引擎已經收 NPC 換成他沒學過的體位（0cp），但 AI 從來看不到這些候選，三人以上的場景 NPC 幾乎選不到切換體位。

## 二、決定

- `actor.positions` 的意思從「這個人會的體位」改成「這個人可以換的體位」，欄位名不變（`TurnInput` 的形狀不變，舊的提示詞組照樣讀得到）。沒有另外加一欄「NPC 學過的體位」：使用者裁決 NPC 會不會一律不看，學過的只是顯示（LEWD_SYSTEM 3.5 節三），給 AI 當偏好會把它拉回舊的限制。
- 沒有新的取捨要記 ADR：規則是使用者裁決（DECISIONS 2026-12-10），介面是 0cp 定的 `switchablePositions`。

## 三、驗收測試

`engine/tests/shell/0dh-scene-ai-positions.test.ts`（9 個；改前 6 個紅）：

- 合法行動：三人一圈、NPC 沒學過任何三人體位，有主動權的 NPC 的切換候選是這個人數其餘的全部（含主角也沒學過的）；沒有主動權的 NPC 沒有切換；主角只列學過的；一對一 NPC 有他沒學過的兩人體位、主角沒有；內容篩選關掉的不在。
- scene_turn 的輸入（假服務商、`sceneAi: 'full'`）：NPC 的 `actor.positions` 是這個人數的全部（有沒有主動權都一樣），`<legal>` 有切換到他沒學過的體位；內容篩選關掉的兩邊都不在；AI 照 `<legal>` 選了沒人學過的體位，功能收下、沒有被丟掉。
- 預設提示詞 0.3.13：scene_turn 的 execution 與組出來的 system 有「可以換的體位」、沒有「會的體位」。

不變式：2904（給 AI 的體位候選對 NPC 是這個人數的全部，主角只有學過的）。

## 四、請測試 session 用真 AI 重驗的點

1. `sceneAi: 'full'`、三人一圈（NPC 沒學過三人體位、主角對其中一人主動權低於 50）：scene_turn 的 `<legal>` 有切換體位，AI 偶爾會選；換過去之後連接重來、場景照常推進，沒有「被丟掉」的紀錄。
2. 一對一、NPC 有主動權：AI 會換到 NPC 沒學過的兩人體位；換的頻率不要高到每回合都換（若太頻繁，記進待修清單，之後調提示詞的說法或 `legal` 的排序）。
3. 內容篩選關掉某個題材：那個題材的體位不出現在 scene_turn 的請求裡，AI 也沒有自己寫出來。
4. 主角主動換體位的清單（畫面）仍只有學過的（0cp，不受這張影響）。
