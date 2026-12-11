# 0h9 工作紀錄：夥伴的實際位置（開場白、任務列、下一步）

來源：`dev/待修清單.md` 的 0h9；細節 `dev/work/0gz-0gj-0gg.md` 第三節；使用者 2026-12-11 裁決（`docs/log/DECISIONS.md` 最後一條「0gz②」）：出身夥伴開局照出沒表在別處，開場白照實際位置寫，不寫她們在主角屋裡；玩家要找人用約見面；不改出沒規則。
規則：不改 `ui/src/stores/engine.ts`（0ew-6 獨佔）；不 commit；新不變式總指揮編號。⑥（琥珀第 1 天不在半夢）不做，等測試 session 給存檔。

## 一、做了什麼

### ① 開場白照夥伴實際位置寫（提示詞 0.3.25）
- 根因：開場白的請求把出身夥伴列在 `people`，模式說明還寫「people 是主角開局時生活裡的人，不一定都在場」，AI 只要不確定就寫成她們在屋裡；請求裡沒有任何她們實際在哪的資料。
- 資料：新 `engine/src/shell/whereabouts.ts` 的 `awayNote`：夥伴不在主角這一處（`npcsHere`，例：家裡的訪客就算在場）時回「不在主角屋裡，現在在〈設施（區・街區）〉」；位置是 npcs 的 `whereNow`（出沒表加約見面，不改出沒規則）。`shell/opening.ts` 的 `openingInputOf` 對「這次開局進名冊的人」（`joinedIn(covered)`）把這句放進 `people` 那一筆的新欄位 `where`。門口找你的人（出身線開頭的 `start.npc`）不是夥伴，不加；主角不加。
- 不需要新掛點或報告欄位：`people` 的每一筆本來就是外殼自己組的 JSON（`PersonRef` 之外多一欄，核心與功能都沒碰）。
- 提示詞：`freeAction.ts` 的 `NARRATE_MODES.opening` 把「（people 是主角開局時生活裡的人，不一定都在場）」換成「（people 是主角開局時生活裡的人；有 where 的人，where 就是她現在的位置，開場白照 where 寫：她在那裡過自己的日子，在主角的屋裡只有想起她、或手機裡來的消息；沒有 where 的人才在主角身邊）」，只寫正面的樣子（0bq：反例會被照抄）；結尾還在屋裡、門外有跡象的部分一字未動。這句在程式裡（不是 `engine/data/prompts/*.json` 的 sections），所以資料檔只升版本：`version.json` 0.3.24 → 0.3.25、`data/prompts/index.ts` 的 `PROMPT_SOURCES.version` 加 0.3.25 一段；`docs/systems/PROMPTS.md` 的 opening 那一列同步。
- 真 AI 會不會照寫不是決定性的：要測試 session 重驗（見第四節）。
- 實測的 `where`（正式包七個出身，seed 3）：小麥「不在主角屋裡，現在在蜂巢・四號塔」、琥珀「…下城的臨街公寓（四十二番街・下城段）」、雷「…胭脂堂的小賭場（四十二番街・中城段・南）」等。
- 順手：小麥的出沒表開局時落在四號塔（和主角的家同一塊街區），所以句子是「在蜂巢・四號塔」而不是別處；仍然不在屋裡。

### ③ 某人此刻在哪（純讀）＋點任務列說她在哪並走過去
- 引擎：`shell/whereabouts.ts` 的 `whereNowView(k, state, id)`（已從 `@engine/src` 匯出）：回 `{ id, name, district, block, facility?, text, here, next, hops }` 或 null（不在城裡、缺席、這個時段不在任何地方）。`here` 是她在主角現在這塊街區；`next` 是不在這一塊時沿街區之間的出口走過去的下一塊街區（廣度優先，`cityGraph` 的走道；不看橋現在封不封，封了走的時候引擎說原因）；`hops` 是要過幾個出口。放在外殼是因為它同時用 npcs 與 world 兩個功能（分層檢查不許功能互相 import）。npcs 原有的 `whereNow`（區、街區、設施 id）沒動。
- 畫面：新純函式 `ui/src/lib/questNext.ts` 的 `tripToPerson`（說什麼、怎麼走）；`MainScreen.vue` 的 `pickMarker`：附近就談話（照舊）→ 有格子就走（照舊）→ 跟著人走的標記改走 `goToPerson`：在這一塊站得遠（附近的人折疊的那一筆）走到她旁邊、她在這一塊的某間設施走到那間設施的格子、在別的街區說她現在在哪並走向通往她那邊的出口（走的方式沿用右欄「出口」的 `goExit`，所以店裡、上鎖的門的原因照舊）、查不到說她不在（附平常的提示）。
- **store 還沒接 `people.whereNow`**（engine.ts 不能動）：`MainScreen.vue` 用 `(e.people as unknown as { whereNow?: … }).whereNow` 取，沒有就退回舊的 toast「到琥珀去。（平常：…）」；接上 patch 之後自動生效，不必再改 MainScreen。

### ④ 沒有標記時仍顯示下一步
- `lib/questNext.ts` 的 `nextStepMarkers`：把日誌（`e.quest.log()`，store 已有）裡進行中、開著、有寫在哪的任務點轉成和地圖標記同一個形狀（回報點），最多 4 列。
- `MainScreen.vue`：`questRows`（這塊街區的標記）是空時才有 `nextRows`，右欄在「任務」那一節的位置多一節 `data-quest-next`「下一步」，用同一個 `QuestMarkerList`，點一列走 `pickMarker`（所以跟著人走的那一列也會走到 ③）。有標記時行為完全不變。
- 不處理的：沒寫在哪的任務點不列（標記型別要求有 where）；街區類（block）的下一步點下去仍只說「到某某去」，沒有跨街區的走過去（要另外的路徑讀法，見第三節的建議）。

### ⑤ CityDialog 的 @go 更新右欄
- 查過：`CityMap.pickDistrict` 本來（0gg）就 `emit('go', 區, 街區)`，`CityDialog` 的 `@go="pick"` 也本來就 `target = { district, block }`，右欄是照 target 畫的，所以「點區右欄換」在現行程式碼已經成立（測試 session 看到沒更新是在 0gg 修之前的版本）。補的是反向同步：`CityDialog` 把 `:picked-district` 綁到 `target?.district`、`CityMap` 多一個 `watch(pickedDistrict)`，右欄與地圖的選擇永遠一致（例如以後別處改 target）。
- 沒有街區的區仍不動（沿用 0gg 的規則）。

### ②、⑥
- ② store 的 `nameOf` 走 `withLeftNames`：不能改 engine.ts，見第二節 patch。
- ⑥ 沒做。

## 二、要總指揮接的 store patch（`ui/src/stores/engine.ts`，等 0ew-6 交回後）

1. **②（結算卡真名）**：第 1303 行附近的 `nameOf`（結算卡用的那個）改成走已離場的人的名字：
   ```ts
   (id) => withLeftNames(state.value).actors[id]?.name ?? id
   ```
   （`withLeftNames` 同檔上面已有，`describeChanges` 在用；行號會隨 0ew-6 變動，找 `nameOf` 傳給 `debriefOf` 的那一行。）接上之後 `debriefOf` 的「對方」兜底仍留著不礙事。

2. **③（`people.whereNow`）**：
   - import：`@engine/src` 那幾行 import（第 4 行或第 5 行風格的）加上 `whereNowView`，型別 `WhereNowView` 要的話一起加：
     ```ts
     import { whereNowView } from '@engine/src'
     import type { WhereNowView } from '@engine/src'
     ```
   - 放在 `people` 區的 `isRunner` 旁邊（目前約第 2779 行）：
     ```ts
     /** 某人此刻在哪（引擎的 whereNowView；純讀）：名字、這一塊與否、走過去的下一塊街區；不在任何地方是 null */
     whereNow: (id: string): WhereNowView | null => { void state.value; return whereNowView(game.k, game.state, id) },
     ```
   - 接上後 `MainScreen.vue` 的 `whereNowFn` 那一行可以簡化成 `e.people.whereNow`（不改也行：現在的寫法兩種情況都能過 vue-tsc）。
   - 驗證：進遊戲（蜂巢開局）→ 出門 → 任務欄有跟著人走的標記（例如歡場線的琥珀）→ 點那一列：toast「琥珀現在在…，先往…走」並開始走向出口；在同一塊街區視野外時走到她旁邊。

## 三、要總指揮／使用者決定

1. **街區類的下一步也要走過去嗎？** 目前「下一步」列上 `where.kind` 是 block／bridge 的只說「到某某去（提示）」。引擎已有路徑算法（`whereabouts.ts` 的 `blockPath`，現在只給人用）；要的話再開一張小單：加 `world.routeTo(blockId)` 讀法與 store 接線，`tripToPerson` 一樣用。我沒做是因為會再動 store，也不在這張單的範圍。
2. **出門前夥伴在哪的畫面**：開場白之後玩家只能靠任務列或「約見面」找人。使用者 2026-12-11 的裁決是這樣，我沒有加別的入口（例如名冊上的「現在在哪」）；名冊成員卡很適合放 `people.whereNow` 的結果，是個便宜的加法，要不要加請決定。
3. **提示詞版本**：0.3.25 是我升的。若同時有別的單也升到 0.3.25（0h7 事件人稱若碰提示詞），合併時要改成下一個號碼，並把 `0ge-dress-rule`、`0gk-0gm-0g5-0gx`、`0gp-prose-leftovers` 三個斷言精確版本的測試與 `0bi`、`0bp`、`0bq` 三個清單測試一起改。

## 四、給測試 session 的重驗步驟（真 AI）

1. 歡場新局（夥伴琥珀、雷）：開場白不應該寫琥珀或雷在屋裡、不應該寫她們走進門；可以寫主角想到她們或手機訊息；結尾仍在屋裡、門外有跡象。七個出身各看一次（每個出身都有一位固定在別處的夥伴與雷）。重寫開場白也一樣。
2. 出門後點任務欄跟著人走的那一列（需要 store patch）：toast 寫她現在在哪；在同一塊街區就走到她旁邊；在別的街區走向出口；她不在任何地方時說不在。
3. 走到沒有標記的街區（例如中城段・北）：右欄有「下一步」一節（列進行中任務的下一步）；有標記的街區沒有這一節。
4. 城市地圖點另一區：右欄換成那一區的街區；再點街區按鈕：右欄與地圖高亮一致。

## 五、改了哪些檔（全是工作區，未 commit）

引擎
- `engine/src/shell/whereabouts.ts`（新：`whereNowView`、`awayNote`）、`engine/src/shell/index.ts`（匯出）、`engine/src/shell/opening.ts`（夥伴的 where）、`engine/src/shell/ai/freeAction.ts`（`NARRATE_MODES.opening`）
- `engine/data/prompts/version.json`、`engine/data/prompts/index.ts`（版本說明）→ 0.3.25；`docs/systems/PROMPTS.md`（opening 一列）

畫面
- `ui/src/lib/questNext.ts`（新）、`ui/src/screens/MainScreen.vue`（`pickMarker`、`goToPerson`、`nextRows`、「下一步」一節）、`ui/src/components/CityMap.vue`、`ui/src/dialogs/CityDialog.vue`

測試
- 新：`engine/tests/shell/0h9-partner-whereabouts.test.ts`（8 條）、`ui/tests/fix/0h9-quest-next.test.ts`（9 條）
- 改（版本斷言 0.3.24 → 0.3.25）：`engine/tests/shell/0ge-dress-rule.test.ts`、`0gk-0gm-0g5-0gx.test.ts`、`0gp-prose-leftovers.test.ts`；清單加 0.3.25：`0bi-ai-prose-fixes.test.ts`、`0bp-work-intimacy-dup.test.ts`、`0bq-prose-language.test.ts`

## 六、新不變式（3083、3084）

- 開場白的 `people` 裡，這次開局進名冊的夥伴不在主角這一處時多一欄 `where`（「不在主角屋裡，現在在…」，位置照出沒表、約見面的人照約好的那一塊）、在這一處的沒有、主角與門口找你的人沒有；`whereNowView` 純讀（`engine/tests/shell/0h9-partner-whereabouts.test.ts`）。
- 點跟著人走的任務列：照她現在的位置說話並決定怎麼走（同一塊走到旁邊或設施、別的街區走向出口、查不到說不在）；這塊街區沒有標記時右欄仍列進行中任務的下一步；城市地圖點區右欄與地圖選擇同步（`ui/tests/fix/0h9-quest-next.test.ts`）。

## 七、驗證

- vitest：`0h9-partner-whereabouts`（8）、`0cw`、`0e3`、`0cv`、`0ge`、`0gk`、`0gp`、`0bi`、`0bq`、`0bp`、`layers` 與 `tests/data`、`0o`、`0ce`、`0e5`、`0ds`、`0e1` 全過；UI `0h9-quest-next`（9）、`0gz-0gj-0gg-ui` 過。
- `npx tsc --noEmit`（engine）0 個錯；`npx vue-tsc --noEmit`（ui）與 `python3 tools/docs/check.py` 結果見交回簡報。
- 沒有改資料內容（`docs/content/*`、pack.json），不必重建包。
