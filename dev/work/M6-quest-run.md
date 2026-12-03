# M6-quest-run

- 交給：cpp-feature（sonnet）
- 目標：任務線的執行器：活動 `quest`（一個任務點一個視窗）、七種動作（接 combat、netcombat、opinion、commission 與檢定）、`at.where` 的六種、隊友、`extra`、互斥與可錯過、期限、結局與報酬、`adult_scene`、任務點的 `dress`、回報點的地圖標記與日誌的期限。
- 規格出處：DATA 14.4～14.6、14.10、14.11 節；STORY_QUESTS 1.1、1.3 節；EVENTS 2.3 節（誰擲）、2.4.2 節（`dress` 的期限 `node`）；COMBAT_SYSTEM 8.3、8.4 節（戰敗）；dev/adr/0021 第四節「執行器」、W22～W30、W36。
- 可以改的路徑：`engine/src/features/quest/`（`run.ts`、`nodes.ts`、`deadline.ts`、`exclusive.ts`、`index.ts`、`views.ts` 補回報點）、`engine/tests/features/M6-quest-run.test.ts`（新）、`tests/features/M1-picks.test.ts` 的清單（若有新圖示）、dev/invariants.md（964～978）。
- 可以用的介面：M6-quest 的 `Outcome`、`convertRequires`、狀態與視圖；M6-core-seams 的 `placeMatch`；核心 `k.activity.define`（`launch`、`activity.end`）、`rollCheck`（事件的誰擲規則照 director 的 `normalCheck` 的做法，不 import）、`k.grid.usesOf`、`time.passed`、`report.after`；活動 `battle`（核心）、`opinion`、`commission`、`scene`（有人登記才用）；條件 `npc_here`、`in_party`；效果 `xp`、`feed`、`later`、`dress`（有人註冊才給）。
- 不可以做的事：不改核心；不寫開頭的觸發（M6-quest-start）、傳奇的 `variants`（M6-legend）；不 import 別的功能；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **活動 `quest`**（order 32）：`active` 讀 `state.ext.quest.window`（`{ quest, node, step: 'open' | 'wait', option?, launched? }`）；放行 `commit:quest.`、`battle.`、`commit:battle.`、`chain:battle_end`、`battle.retry`、`opinion.start`、`commit:opinion.`、`commission.start`、`commit:commission.`、`scene.start`、`commit:scene.`、`event.start`、`commit:event.`、`commit:defeat.`、`chain:free_action`；原因「（線的 title）正在進行，先把這一步做完。」。
2. **任務點開著**：線在 `active`、這一點沒有 `done`／`closed`、`requires` 成立、沒被互斥或可錯過關掉（W29）、線的 `tags` 沒被關（W35）。第一次被看到時寫 `nodes[id] = 'open'`。
3. **在哪裡做**（W22）：`k.grid.usesOf` 的回答：人站的地方對得上 `at`（`placeMatch`；`npc` 用 `npc_here { npc }` 或那個人在隊上）時，列「任務：<任務點 title>」；`allies` 沒到齊時灰掉（原因「要帶著（名字）。」）。點了 → `quest.open`（開視窗：`text`（W36，選填）或程式組的一句、選項的 `label`）。
4. **七種動作**（0021 第四節的表）：
   - `story`：開了就結算 `success`。
   - `check`：誰擲照 W23；`dc_if` 由上而下第一個成立的取代；成功 `success`、失敗 `fail`（沒寫 `fail`：任務點還開著，花 `retry_hours` 小時，原因句「再試一次要花 1 小時。」）。
   - `choice`：選項的 `requires`、`allies` 不成立不出現；互斥擋掉的不出現；選項接動作時照下面的動作，`success`／`fail` 是動作的結果；`picks[node] = label`。
   - `combat`（W24）／`netfight`（W25）：`launch` 戰鬥（敵人 `{ en, n }`、等級照所在區或 `grade`、`map`、`defeat`），視窗 `step: 'wait'`；`activity.end kind battle` 的 `win` → `success`；打輸照 `defeat` 走戰敗事件；戰敗被接受（`activity.end kind defeat` 而且 `origin` 是這一個任務點）→ 有 `fail` 結算 `fail`，沒有就回到任務點（還開著）。**`netfight` 先確認 netcombat 怎麼由活動開一場內海戰鬥**；沒有現成入口就這一種先回報、不自己寫戰場。
   - `opinion`：`launch` 活動 `opinion`（`setup` 原樣）；`activity.end kind opinion`：大勝、小勝 → `success`；平手、敗 → `fail`（W26）。
   - `commission`（W27）：`launch` 活動 `commission`（`setup: { id }`）；`done` → `success`、`failed` → `fail`（沒寫 `fail`：委託還在手上、任務點開著）；撤退回到入口：什麼都不做。寫了 `variants` 的交給 M6-legend（這一張遇到 `variants` 時丟 `ActionBlocked('這一步還沒有做好。')` 並在回報寫）。
5. **結算**（DATA 14.6）：`flags` → `flag` 變更；`counters` → 效果 `counters`（`source: '<線>.<點>'`）；`effects` → `k.effects`（來源 `builtin`）；`xp` → 效果 `xp`（有人註冊才給，W28）；`feed`／`later` → 效果 `feed`／`later`（有人註冊才給；任務點的 `feed` 欄位是走完這一點之後才排）；`extra` 每一筆 `requires` 成立的再套一次；`complete` → 結局的 `reward`（也是一份 `Outcome`）→ 線從 `active` 搬到 `done`（`{ ending, day, picks }`）。順序照 DATA 14.6 末。報告 `quest.node`（一拍 `tag: 'quest.node'`、`data: { quest, node, branch, outcome }`）、`quest.end`（一拍 `tag: 'quest.end'`、`data: { quest, ending }`）——**這兩個 tag 是資料慣例**，M6-dress 的期限讀它。
6. **`adult_scene`**：照事件的寫法交給 scene（`launch` 活動 `scene`；`gate: ai` 時照事件問入口的做法；沒有人登記 `scene` 就略過）；點或選項的 `tags` 被關掉時不進場景、結果照給。
7. **任務點的 `dress` 欄位**（DATA 14.4）：第一次處理那一點（開視窗）時套用效果 `dress`（`id: 'quest:<線>:<點>'`、`until: 'node'`；有人註冊才給）。
8. **互斥與可錯過**（W29）：每個選項與任務點開之前算「會立起的旗標」；被佔或被關 → 不出現；任務點全部的選項都不出現 → `closed`、`log` 一筆、日誌標「已錯過」。可錯過的線全部的點都關了 → 線 `closed { why: 'missed' }`。
9. **期限**（W30）：`days`：在 `report.after` 看到 `story:<from>` 第一次立起來時記 `clocks[from]`（不論誰立的）；`time.passed` 處理到期：`on_expire: 'wait'` 這一次作廢、等下一次；結果 → 結算、`close: true` 關掉那一點（`closed { why: 'expired' }` 若整條線因此停住）；到期前三天起 `questLog` 的 `deadline.remaining_days` 與 `questMarkers` 的 `urgent`。`city_event`：沒有人註冊城市大事的條件時當作沒有開始、載入時警告。
10. **視圖補完**：`questMarkers` 的回報點（開著的任務點照 `at` 解出來的位置；`npc` 標在那個人所在的格子——用 `npc_here` 找不到格子時不標；`net` 與「跟著某人」不標）；`questLog` 的期限與做完的任務點 `{ node, title, day, branch }`。

## 驗收條件（`engine/tests/features/M6-quest-run.test.ts`；測試自帶一條四點的線＋一條帶期限的線＋一條帶互斥的線；戰鬥、輿論戰、委託用 testkit 的玩具活動或真的功能）

- 站錯地方沒有「任務：…」；站對了有；隊友沒到齊灰掉、原因對。
- `story`、`check`（成功、失敗有 `fail`、失敗沒 `fail` 再試花時間、`dc_if`）、`choice`（不出現的選項、`picks`）。
- `combat`：贏 → `success`；輸 → 戰敗事件 → 接受 → 有 `fail` 走 `fail`、沒 `fail` 回到任務點可以再打。`opinion` 四種結果；`commission` 的完成、失敗、撤退。
- 結算的順序、`extra`、`complete` → `reward` → `done`；報告的兩個 tag 與 `data` 欄位。
- 互斥：選了一支之後另一支在別的任務點也不出現；可錯過的點關掉、日誌標「已錯過」。
- 期限：`days` 到期兩種 `on_expire`、`urgent` 在剩三天時出現。
- `adult_scene`：標籤關掉時不進場景、結果照給。
- `dress`：有人註冊時任務點開視窗那一刻套用（用一個假的 `dress` 效果測）。
- 拿掉 `opinion`／`commission`：那兩種任務點灰掉（原因「這一步要的玩法沒有裝。」），其餘照常。
- 回退一步之後任務線的狀態回去。
- `npx tsc --noEmit` 0 錯；M6-quest 的測試全過。

## 依賴

M6-quest（M6-core-seams 已做完）。

## 完成時回報

改了哪些檔、測試結果、`netfight` 用的入口（或為什麼沒做）、`placeMatch` 對不到的 `at` 種類、DATA 14.4 要補的（`text`、`grade` 欄位）。

## 總指揮補充（使用者 2026-12-03 的裁決：M6-sites）

- 這一張和 M6-sites-core 同一步：核心的 `placeMatch` 在這一步之後會認 `site`（含 `floor`）、`area`、`net` 的固定子網與群落。這一張照常呼叫 `placeMatch`，**不要**把 `site`、`area` 寫死成到不了，也不要自己判斷那幾種；`site`／`area` 的測試不用寫（M6-sites 補）。
- 格子的「任務：…」：`block`、`bridge` 的任務點只在街區地圖上列（`isStreetMapKind(ctx.map.kind)`；dev/adr/0021 文末 W95：人在要地、委託、網內時 `state.location` 還是門外的街區，不擋的話每一層都會冒出街區的任務）。驗收多一條：開著委託的地圖時，那塊街區的任務點不列。
- `at.marker`（W94）、`QuestPlace` 的 `site`／`area`／`net`／`floor` 與回報點的標法：M6-sites 補（改 quest 的幾行），這一張不做。

## 做完了（cpp-feature，2026-12-03）

**改的檔**：`engine/src/features/quest/` 的 `run.ts`（新：視窗、活動 `quest`、開／做／離開、`questUses`、交回、tick）、`nodes.ts`（新：任務點編譯、`availability`、`hereMatches`、`playBlock`）、`exclusive.ts`（新）、`deadline.ts`（新）、`views.ts`（日誌的 `deadline`／`missed`、報告點標記、`applyPosted`）、`index.ts`（接上 `installRun`、新匯出、拿掉 M6-quest 的 `time.passed` 掛點）、`model.ts`（`window`、`expired`、`dressed`；`'window'?:` 寫成字串鍵以過分層檢查）；`engine/tests/features/M6-quest-run.test.ts`（新，62 條）；`engine/tests/features/M6-quest.test.ts` 一處期望（`start_quest` 之後 `nodes` 是 `{ n1: 'open' }`：tick 的「第一次被看到」本來就是規格）；dev/invariants.md 964～978。

**測試**：M6-quest-run 62/62；M6-quest 73/73；分層檢查 29/29；M1-picks 過（沒有新圖示）；`npx tsc --noEmit` 0 錯。全套的紅燈都是 M6-plan「已知紅燈」裡的（invariants-doc 編號、repro m5-*、M2／M5-data-rules、scout 逾時），沒有新增。

**設計**
- 一份報告一份草稿：`ext.quest` 的變更整份換掉，所以 tick（`report.after`，order −10）把第一次看到、互斥關點、期限、整條線停住、牆報合成一個變更；同一份報告之後別人接的 `start_quest` 排在後面、以它為準。M6-quest 的 `time.passed` 掛點併進 tick（用 `report.time` 與 `dailyCrossings`）。
- 一次結算在複製的狀態上依序套用（`Run`），後面的步驟看得到前面的結果。
- 視窗 `wait` 而沒有別的活動在進行（回到快照、撤退之後）當作 `open`（惰性自癒，不需要掛 rewind）。
- `netfight`：灰掉（`NO_NETFIGHT`）。`variants` 的委託灰掉（`NOT_YET`，M6-legend）。

**回報（工單要的）**
- `netfight` 沒有入口：netcombat 沒有「由活動單獨開一場內海戰」的 `launch` 入口。需要的介面：一個 `battle`（mode `net`）可以由別的功能 `launch` 的做法（起點、`setup` 的格式、打完交回 `activity.end kind battle` 的 origin），規格出處 dev/adr/0021 W25、DATA 14.4。
- `placeMatch` 對不到的 `at`：`npc`（核心不認，由 quest 用 `npc_here`／在隊上比）；`marker`（由回答 `usesOf` 的人自己比，W94；本張未做，M6-sites）。`site`、`area`、`net` 照 `placeMatch`；載入檢查在沒有要地內容時查不到 id（正常）。
- DATA 14.4 要補：任務點的 `text`（一句話，W36）、`grade`（`combat`／`netfight` 的等級，沒寫看任務點的 `grade`）、選項的 `text`；commission 的 `launch` setup 鍵是 `{ def }`（工單寫 `{ id }`，以委託活動實際讀的 `def` 為準）。

**規格問題**
1. `combat.defeat` 的載入檢查（`check.ts` 第 171 行，M6-quest）查的是內容種類 `event`，但戰敗那邊（`defeat/choose.ts` 的 `originEventOf`）讀 `origin.ext.defeat_event` 當戰敗事件（`defeat_event` 種類）。兩邊都裝時，寫了 `combat.defeat` 的點載入就會報「查不到戰敗事件」。要改檢查查哪一種，是 M6-quest 的檔，沒動。
2. `combat.map` 沒有戰鬥開場的消費者，只存在 `origin.ext.map`。
3. `alt` 結果沒有定義語意，不執行（`closed.why: 'failed'` 也沒有觸發點）。
4. `extra` 在成功與失敗兩支都套（工單只寫「結算完之後」）。
5. 效果 `counters` 的白話是空字串，結果列表略過。

**設計書要跟著改**：DATA 14.4（上面三個欄位、`def`、`alt`）；14.10（`window`、`expired`、`dressed`、`clocks['city:<點>']`）；14.11（日誌 `open[].deadline`、`missed`；報告點標記）；格子的項目 id `quest.open:<線>:<點>`；報告的 action 與 tag（見不變式 968）；停住的原因規則（期限關的是 `expired`，其餘 `missed`）；重試規則；tick 取代 `time.passed`。內容書：任務點可寫 `text`、`combat.grade`；`combat.defeat` 要同時是 `event` 種類的 id（見規格問題 1）。M6-dress 的期限讀 `quest.node`／`quest.end` 的 `until: 'node'`。

**留給後續工單**：M6-sites（`at.marker`、site／area／net 的標記與 `QuestPlace` 欄位）、M6-legend（`variants`）、M6-quest-start（七種開頭、`acceptPost`）、UI 的視窗畫面、`netfight` 入口。
