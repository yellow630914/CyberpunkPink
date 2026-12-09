# 0am：生命軌跡與 npcs 的後續三件（id 規則只留一處、lifepath_extra 載入檢查、對方 NPC 也記性經歷）

- 交給：cpp-feature（2026-12-09，總指揮派工；0ad 交回後開的待修）。
- 目標：把 0ad（dev/adr/0085）留下的三件小事收掉。
- 規格出處：[CHARACTER](../../docs/systems/CHARACTER.md) 第 2、3、5.5 節；[LEWD_SYSTEM](../../docs/systems/LEWD_SYSTEM.md) 3.4 節（性經歷「主角、夥伴、NPC 各有一份」）；[NPC_SYSTEM](../../docs/systems/NPC_SYSTEM.md) 8.1 節（性經歷另記，不混進共同記憶）；[DATA](../../docs/systems/DATA.md) 第 8 節（`sex_record`）；dev/work/0ad-lifepath.md 第 6 節；dev/adr/0085 第三節。
- 不變式：2805～2807（暫編，提交時重排；dev/invariants.md「0am」）。測試：`engine/tests/features/0am-lifepath-npc.test.ts`。
- 改的路徑：`engine/src/features/npcs/creation.ts`、`engine/src/features/creation/lifepath.ts`、`engine/src/features/creation/index.ts`、測試、dev/invariants.md、dev/待修清單.md（只動 0am 那一列）。沒有動核心、schema、存檔格式；沒有新的掛點、效果或變更種類。

## 1. id 規則只剩建角一處

- `features/npcs/creation.ts` 的 `answerCreation` 改讀 pick 的 `npc_id`（`isText` 才收）；沒有時才用 `lifepathNpcId(table)`（`gen_lp_<表>`，舊規則原樣留著當退路，存檔與舊呼叫端相容）。
- creation 的 `lifepathPersonId` 不變，仍是唯一決定 id 的地方；註解的「之後改讀」改成現況。

## 2. `lifepath_extra` 載入檢查

- `features/creation/lifepath.ts` 新增 `originExtraProblems(k)`：每個出身的 `lifepath_extra` 每個 id 都要 `k.content.has('lifepath_entry', id)`；`creationFeature.ready` 和 `originFixerProblems` 並排呼叫，一起丟 `ContentError`（一次列出全部）。訊息：`origin/<出身>：lifepath_extra 引用了不存在的生命軌跡選項 <id>`。
- 寫法照既有的 `ready` 檢查（傾向標籤、勢力的引用）。欄位表 `origin.json` 的 `lifepath_extra` 已經有 `x-cpp.ref: lifepath_entry`，不用改。

## 3. 對方 NPC 也記一筆

- 放哪裡：LEWD_SYSTEM 3.4 節寫性經歷「主角、夥伴、NPC 各有一份」，scene 收尾也是對每個在場的人寫 `actor.ext.sex_record`（`recordSceneWith`）；NPC_SYSTEM 8.1 節明說性經歷不混進共同記憶。所以對方那一筆放 `actor.ext.sex_record`，不放 npcs 的關係條目或記憶，沒有造新欄位。
- 內容：`{ partners: 1, times: n, service_times: 0, people: { pc: n } }`；`n` 是主角那邊 `people` 記的同一個數。
- `n` 不在 npcs 重算（會變成規則兩份）：creation 在帶 `partner_from` 的 pick 多給 `partner_times`（= `partnerTimes(sex_record)`，和主角那邊寫 `people` 用的同一個函式）。npcs 的 `answerCreation` 在處理完所有 `npc` 的 pick 之後，對每條帶 `partner_from` 與 `partner_times` 的 pick，找「這一份回答真的生成了的」那張表的人，加一筆 `actor.ext`。沒生成那位（沒裝 npcs、篩選關掉）就不寫；主角那邊的提醒仍由建角寫。
- 主角的 id：建角放進去的主角固定是 `pc`（`buildCreationReport`），npcs 在 creation.ts 用一個本地常數 `PC = 'pc'`。
- 沒做：NPC 的 `first`（第一次）、`favorite`、`notes`、`positions`；這一筆只記「和主角幾次」。場景之後照 `recordScene` 往上加，`people.pc` 已經有數，`first` 的判斷（`rec.times === 0`）會視為不是第一次，和主角那邊一致。

## 驗證

- `tests/features/0am-lifepath-npc.test.ts`（10 條，不變式 2805～2807）；`0ad-lifepath`、`M4-creation*`、npcs 與建角相關測試、`tests/long/formal-lifepath`（`--config vitest.long.config.ts`）、layers、invariants-doc、`npx tsc --noEmit`、`python3 tools/docs/check.py`：結果見交回。
