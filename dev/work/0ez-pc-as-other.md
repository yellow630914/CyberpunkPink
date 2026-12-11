# 0ez：把主角當成別人（測試 session P5，玩家角度）

- 交給：cpp-feature（總指揮派工；測試 session 在瀏覽器用真 AI 回報）
- 狀態：做完（2026-12-10），待總指揮驗收；要請測試 session 用瀏覽器加真 AI 重驗（見第五節）。
- 目標：
  1. 找出「你在主角的單位睡了一覺……露本來就沒有什麼傷」的來源並修好：休息、睡覺的結果句、住處的地點名、給 AI 的報告裡主角被當第三者的地方。
  2. 掃同類問題：別的功能的結果句或地點名，有沒有也把主角寫成「主角」或第三人稱的名字。
  3. 引擎測試與瀏覽器驗收。
- 規格出處：PROMPTS 6.7 節（視角預設第二人稱，`<report>` 的 protagonist 一律寫成「你」）；STYLE 第 85 行（第二人稱只用在主角身上）；
  既有寫法：核心 `entryWho`（`core/battle/entry.ts`：主角寫「你」、別人寫名字）、scene、gear、curtain、quest 的「主角是你」。

## 一、根因（三處）

測試 session 的那一局：主角叫露，在家睡覺。玩家看到的紀錄、地點列、AI 讀到的報告，同一份東西裡主角有三種寫法。

1. **結果句同一份報告裡前一句稱「你」、後一句稱名字**（主因）。`features/rest/ops.ts`：睡一覺的第一句寫死「你在……睡了一覺」，
   接著的描寫句（`healLine`）與認床那一句（「……不是睡在自己的床上」）用 `state.actors[id].name`，主角也走這一條，變成「露本來就沒有什麼傷，睡得很安穩。」。
   這份報告的 `summary`、`timeline`、`narration.results` 就是 AI 的 `<results>` 與 `<report>`：AI 讀到「你」和「露」兩個人，把露寫成睡在沙發上的另一個人。
   `narrateFrame`（0bi）已經在報告帶 `protagonist` 與 `pov: second`，框架也寫了「protagonist 寫成你」，但結果句自己前後不一致時 AI 不會去對。
2. **地點名**：正式包四號塔的設施 F1 叫「主角的單位」（設計書 SITES 照原文寫），街區的 look 是「主角住的塔，十萬人」。
   睡處的名字（`rest/ops.ts` 的 `standingName`）直接取設施名，所以句子是「你在主角的單位睡了一覺」；日誌與上方的地點列、給 AI 的場景層地點描述（`prompts.desc` 的 block look）也是這個字。
3. **給 AI 的其他固定句**把主角寫成第三者：`creation` 的開場白 `<story>`「主角的背景：……」、`dive` 的網內地點「網路空間：主角潛入中」、`condition` 注入配方的「主角：受驚……」。

## 二、改法

照現有的代換機制：**結果句裡的人，主角寫「你」、別人寫名字**，用核心已經匯出的 `entryWho(state, id)`
（quest 的 `run.ts` 本來就從 `'../../core'` 拿它；gear 的 wardrobe、curtain 的 member 各自寫了同樣一行）。沒有新增任何核心介面，沒有每處各寫一套。

### 1. 引擎（features）

- `rest/ops.ts`：區域的 `nameOf` 改成包 `entryWho`；`healLine`（喘口氣與睡一覺的傷勢描寫）、認床那一句、喘口氣的描寫都走它。夥伴照舊寫名字。
- 同類（見第三節）：把「句子裡的人」改成 `entryWho` 的位置，逐處列在下面；改的都只是句子裡的稱呼，沒動規則、數字與資料格式。
- 給 AI 的固定句：`creation/index.ts`「你的背景：」、`dive/index.ts`「網路空間：你潛入中」、`condition/view.ts` 注入配方的列「你：……」。
- `opinion/outsource.ts` 的擋下原因「主角自己要打就自己坐編輯台」改成「你自己要打……」。

### 2. 資料（正式包與設計書；為什麼非改不可）

地點名是資料，引擎沒有把設施名代換成「你的」的機制，也不該有（家會搬，名字不能寫死成「你的」）。改成**不帶人稱的地名**：

| 位置 | 原 | 新 |
|---|---|---|
| 正式包 `engine/packs/base/pack.json`，`b_hive_tower4.facilities.F1.name` | 主角的單位 | 四號塔的單位（和住處 `rs_hive_tower4` 同名） |
| 正式包 `b_hive_tower4.look` | 主角住的塔，十萬人 | 十萬人住的塔 |
| `docs/world/SITES.md` 四號塔那一列（look 與設施） | 同上 | 同上 |
| `docs/systems/DOWNTIME.md` 住處表 `rs_hive_tower4`、`rs_hive_high_unit` 的 `F1` | 主角的單位 | 四號塔的單位 |
| `docs/content/LAYOUTS.md` 四號塔的說明與設施表 F1 | 同上 | 同上 |
| `docs/plan/AI_TASKS.md` 開場白 `<story>` 的說明 | 「主角的背景：」 | 「你的背景：」 |

**注意（pack.json 會被重建蓋掉）**：我做完第一輪後，另一個 session 在 14:57 重跑匯入、把 `pack.json` 整個重寫，用的是過期的 `tools/import/out/block.json`（14:33 產生，還是舊名），結果我的替換被蓋回去，我的測試因此變紅。我重新套了替換並多補一處：`pack.json` 裡設施 F1 的地圖房間標籤 `special_map` 的「主角的單位（一級據點）」→「四號塔的單位（一級據點）」（一處）。**下次重建正式包前請先重產 `tools/import/out/block.json`（讀設計書，設計書已改），否則舊名會回來**；`tools/import/out/*.json` 裡仍是舊名（產物，沒動）。守門測試「資料守門」會在舊名回來時變紅。

正式包是**只替換這兩個字串**（`"look":"…"` 與 F1 的 `"name":"…"`），沒有重建；`tools/import` 沒改（轉換器的名字從設計書讀，設計書已經改了，下次重建會得到同樣的結果；
`tools/import/world_geo.py` 第 339 行的註解舉例還是舊名，只是註解沒改）。0el 正在改正式包與 `tools/import`：這兩處替換是兩個獨立的字串，請提交時一併帶上；重建正式包時不用再處理。

## 三、掃到的同類問題

掃法：靜態找所有「用角色名字組句子」的位置（`nameOf`、`actors[...].name`、`actorName`，約 350 處），挑出「人可能是主角」的結果句與擋下原因；
另用正式包的整局冒煙路線（`tests/long/formal-full-game.test.ts` 的七個出身，主角改叫「薇洛」，記下每一份報告的摘要與經過）動態比對，確認改前會露出名字的句子改後沒有了（臨時檔，已刪）。

### 已改（句子裡的主角改寫「你」）

| 功能 | 位置 | 句子 |
|---|---|---|
| rest | `ops.ts` | 睡一覺、喘口氣的傷勢描寫；認床「不是睡在自己的床上」 |
| sink | `retreat.ts`、`therapy.ts` | 斷線靜修的開始、待一天、提早離開、結算（結算那句「某某在……斷了線……可是**你**已經不想回去了」同一句前後兩種稱呼，和睡覺同一個毛病） |
| evergleam | `trip.ts` | 休息室「你在休息室多留了一會兒。」後面接「某某：生命全滿……」；沉溺 +N 那句 |
| channel | `episode.ts` | 「你開了一集……，由某某上鏡」（主角自己上鏡時） |
| medical | `surgery.ts`、`aid.ts` | 「某某替某某動刀／急救」、「某某自己動刀」（病人與動手的人，含 `patient.name`） |
| maze、colony、deep、wreck、curtain、netrun | 擲骰那一拍（「某某解……／拔線／察覺陷阱／……：成功（骰……）」）、倒下、燒傷、沒有橋的擋下原因、地形事件的句子 | 同上 |
| craft | `assemble.ts`、`swap.ts`、`salvage.ts` | 動手的人 |
| deck | `ops.ts` | 「卸下了某某的甲板」 |
| drugs | `battle.ts` | 戰鬥結束的「服用：某某的……」 |
| gear | `kit.ts` | 「某某帶著自己的……」 |
| enemies | `dissect.ts` | 「某某不會解剖」 |
| abilities | `prep.ts`、`loadout.ts`、`opinion.ts` | 預備、重新配置技能 |
| idol | `hooks.ts`、`guard.ts`、`sing.ts`、`weekly.ts`、`effects.ts`、`march.ts` | 親衛隊、握手會、每週結算（主角當偶像時） |
| mech | `own.ts`、`refit.ts`、`repair.ts`、`grant.ts`、`routes.ts` | 駕駛的名字 |
| opinion | `moves.ts`、`outsource.ts` | 編輯點不夠的那一句；「主角自己要打……」 |
| creation、dive、condition | 見第二節 | 給 AI 的固定句 |

### 沒有改，原因與建議

**別張單的檔（不能碰）：**
- `cyberware/`（0ej）：`surgery.ts` 375、568 行、`modify.ts` 214 行、`repair.ts` 118 行的「某某自己動刀／替某某動刀／某某自己修」（`patient.name`、`nameOf`）；`trace.ts` 104 行「某某的……被對方讀走了」。
  做法同 medical：換成 `entryWho(state, id)`。
- `commission/assist.ts`（0eh）：276、280 行「出事了：某某受傷」「輔助・……面（某某、某某）」。
- `media/`（0ej 在改 `index.ts`）：`lens.ts` 105、109 行鏡頭的名字「某某的攝影臂／錄影無人機」，主角自己戴時是「露的攝影臂」。
- `quest/`（0eh）：沒有掃；任務文字已經走 0e2 的代號換名字。

**核心（只有 cpp-architect 能改）：**
- 戰鬥紀錄：`battle.start` 的摘要與經過「輪到 某某」「某某：被壓住」（單位名字，主角也是名字）。戰鬥是單位名單的畫面，另有場上標記；
  要不要把主角單位的名字寫成「你」是設計決定（影響戰鬥紀錄、AI 的 `<report>`、既有測試），先不動。**需要的介面（如要做）**：核心 battle 單位的顯示名對 `actor === state.pc` 回「你」，或 `BattleUnit` 多一個 `youName`；出處 PROMPTS 6.7。
- 建議新增核心小工具 `whoText(state, id)` 或把 `entryWho` 改名／加別名（現在名字叫「進場原因句的誰」，用在別處讀起來怪）。目前功能各自 `import { entryWho }`，行為相同。

**資料（正式包與 `tools/import`，0el、0eh 在改；量大，建議另開一張資料單）：**
正式包裡「主角」二字還有：任務的 `text` 449 處（多半是設計書的原句「主角輕輕解開……」「她叫主角親愛的」，玩家讀到的是 `$pc` 換過名字的版本，字面的「主角」沒換）、`design_note` 61 處（只給 AI 與編輯器看）、
`summary` 21 處、任務選項 `label` 11 處、任務 `title` 5 處、世界書 `content` 17 處、**NPC 近況 `npc_life.news` 16 處**（例：「小麥這幾天晚上都在水塔頂待到很晚，毯子是主角送的。」玩家在近況裡直接讀到）、
`commission_modifier` 2 處、事件 `text` 2 處（「導演說主角終於來了」是片場台詞，不算）。
建議：玩家會直接讀到的（`npc_life.news`、任務的 `text`／`label`／`title`）寫成「你」（轉換器在 `tools/import/player_text.py` 一處處理）；世界書與 `design_note` 是給 AI 的，不動。要不要做請總指揮決定。

**擋下原因（給玩家看的完整句子，主角寫「主角」；沒有改，量大、不算結果句）：**
`'還沒有主角。'` 約 40 處（還沒建角的狀態，玩家看不到）；`'動手的人要是主角或隊上的人。'`（cyberware、craft、auction、enemies）；
roster「主角不用進自己的名冊」「主角不能是自己的候選人」、fixer「主角自己不用請」、npcs「主角不用認識自己」、drugs「每週帳單只收主角的抑制劑」、scene「對象不能是主角自己」等十幾句。
建議之後一次改成「你」，並逐一補測試（這些句子多半有既有測試鎖字）。

**結構欄位保持名字（沒有改）：**給 AI 的 `report.actor`、`people`、`cast` 的名字欄與 `protagonist`、介面的小隊名單都是名字；寫正文的框架已經說「protagonist 寫成你」，
這些是結構欄位，AI 靠 protagonist 對照。**可選的下一步（要改提示詞，要升 `version.json`）**：在 `people` 裡主角那一筆加 `rel: '你（主角）'`，或在 narrate 的 framework 多一句「`people` 裡和 protagonist 同名的那一位就是你」。這次沒做。

## 四、測試

- 新增 `engine/tests/features/0ez-pc-as-other.test.ts`（9 條）：
  - 正式包建角（叫露、蜂巢出身）在家睡覺：摘要、每一拍、定案的結果裡沒有「露」也沒有「主角」；第一句與第二句都是「你」；
    地點的區、街區、設施名（地點列）是「蜂巢 · 四號塔 · 四號塔的單位」，街區的 look 與場景層的地點描述不帶「主角」。
  - `narrateInputOf`（給 AI 的寫正文報告）：`protagonist` 是露、`pov` 是 second，`summary`、`timeline`、`results` 沒有名字與「主角」。
  - 七個出身的家各睡一覺；喘口氣；正式包的區、街區、設施、住處名與街區 look 都不帶「主角」（資料守門）。
  - 同類：斷線靜修（開始、待一天、提早離開、結算、沉溺 100 以上的那一句）；夥伴的句子照舊寫名字。
  - 開場白 `<story>` 是「你的背景：」。
- 改動既有測試的期望（只改句子裡的稱呼）：`tests/features/M7-engine-B.test.ts`（注入配方 conditions 的列「你：……」）、`tests/shell/0cw-opening-narration.test.ts`（「你的背景：」）。
- 跑完 features/smoke/shell 後又改了 12 個期望（句子裡原本寫「測試主角」，現在是「你」）：`M3-maze`、`M3-netrun-nodes`、`M4-medical`、`M5-away`、`M5-idol`、`M5-opinion-face`、`M6-colony`、`M6-mech-own`、`M6-reef-wreck`、`M6-fix-mech-gear`。順手補了漏的：`mech/grant.ts`、`mech/routes.ts`、`mech/refit.ts` 還在用名字的句子改 `entryWho`；`idol/guard.ts` 的「替他跑腿」主角時寫「替你跑腿」。
- 瀏覽器驗收（Playwright，AI 關閉，乾淨副本 + 目前改動，連接埠 5341，已關）：寬 1400，建角（名字露、蜂巢、照建議）→ 開局在家 → 按「休息」→ 按住處那張卡的「睡一覺」。
  - 視窗裡「剛才」：「你在四號塔的單位睡了一覺（8 小時）。」「你本來就沒有什麼傷，睡得很安穩。」
  - 日誌標頭：「蜂巢 · 四號塔 · 四號塔的單位」；整頁沒有「主角」二字；主控台零錯誤。
  - 截圖在 `/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/shots/0ez/`（01 建角總覽、02 開局、03 休息視窗、04 睡完、05 日誌），不進 repo。

## 五、要請測試 session 用瀏覽器加真 AI 重驗

1. P5 原樣重跑：建角叫露，在家睡覺。看**日誌的紀錄**是「你在四號塔的單位睡了一覺……你本來就沒有什麼傷」，地點列是「蜂巢 · 四號塔 · 四號塔的單位」；
   看**AI 寫的正文**有沒有把露寫成另一個人（睡沙發的那個）。正文用到的家具來自家園的家具清單：沙發在不在家具裡（不在就是 AI 編的，另記）。
2. 喘口氣、在別處（旅館、露宿）睡覺、認床（感載沒全退那一句）各一次，句子裡都是「你」。
3. 帶夥伴睡覺：夥伴那一句寫夥伴的名字，不要被改成「你」。
4. 斷線靜修、深海／渡口、迷宮館這幾條走得到的，看有沒有殘留的「露……」（含擲骰那一拍）。
5. 用一個沒寫背景的與一個寫了背景的角色開場，看 `<story>` 的「你的背景：」AI 有沒有照寫成第二人稱。
6. 戰鬥紀錄仍寫「輪到 露」：這是核心（見第三節），不算這次的回歸。

## 六、提示詞與版本

沒有改提示詞（`engine/data/prompts`）。`<story>` 的「你的背景：」、`ai.net` 的地點句、`conditions` 注入列是**程式送出去的內容**，不是提示詞檔；
如果總指揮認為這些會影響快取或要記版本，請升 `engine/data/prompts/version.json`（我沒有動）。

## 七、不變式（2980～2981）

- 2980 報告給玩家的結果句與給 AI 的結果（`summary`、`timeline`、`narration.results`）裡，主角是「你」：不出現主角自己的名字，也不把主角稱成「主角」；夥伴與別人照名字寫。
  測試：`engine/tests/features/0ez-pc-as-other.test.ts`。
- 2981 正式世界的區、街區、設施與住處的名字，與街區的 look，不帶「主角」二字（地點名在地點列、日誌標頭與給 AI 的場景層裡都會原樣出現）。
  測試：同上，「資料守門」那一條。

## 八、遇到的規格問題

- 設計書的地點名稱「主角的單位」是寫給設計者看的稱呼，原文直接進了資料；SITES、DOWNTIME、LAYOUTS 三份都有。這次一併改了。往後設計書寫地點名要寫「地名」，不寫人稱。
- `entryWho` 住在核心的 battle 資料夾裡、名字是進場原因句專用，實際上是全引擎共用的「句子裡的人」。功能各自 import 它沒有問題，但名字誤導；建議核心改名或加別名（需要 cpp-architect）。
- 給 AI 的 `<data>` 的 `here` 列（`shell/ai/promptData.ts`）送的是區、街區、設施的 **id**（「在：hive / b_hive_tower4 / F1」），不是名字。實際請求的場景層另送地點描述（有名字），
  這一列要不要換成名字請總指揮判斷（和 0ez 無關，順手看到的）。
