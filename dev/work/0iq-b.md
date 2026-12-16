# 0iq-B：夥伴的信任旗標（cp_<夥伴>_trust）

> 狀態：**完成**（2026-12-16）。使用者 2026-12-16 照建議決定走引擎規則（dev/work/0iq.md 第四節 1），讀法「只在做完委託那一刻看親密度、不回溯」也照建議定案（不再是暫定）。做法與結果見文末「實作紀錄」。

- 交給：cpp-feature
- 目標：一起做完委託、親密度 20 以上的夥伴，立起他的信任旗標 `story:cp_<夥伴>_trust`，讓 13 條夥伴線與 `ntr_ray`、`ntr_kuga` 開得了頭。
- 規格出處：NPC_SYSTEM 10.3 節（關係線的表「2 信任｜親密度 20＋一起完成過一件委託｜他說出『想要』」）；QUESTS「夥伴線」那一節的開頭說明（「親密度 20 而且一起完成過一件委託時，他說出『想要』，設 `cp_<夥伴>_trust`」）；DATA 14.7（旗標存 `story:`、資料不寫前綴）；本單第 2 節。
- 可以改的路徑：
  - `engine/src/features/roster/index.ts`、`engine/src/features/roster/model.ts`（規則的讀法、載入檢查、activity.end 的處理）
  - `engine/data/rules/roster_rules.json`、`engine/data/schemas/roster_rule.json`
  - `engine/src/features/quest/check.ts`（只動 `scanOther`：把 `roster_rule.trust.flags` 算成寫入來源）
  - `engine/tests/data/0iq-flag-writers.test.ts`（白名單 `ALLOWED` 拿掉 13 個 `cp_*_trust`）
  - 測試搬家：`engine/tests/pending/0iq-b.test.ts` → `engine/tests/features/0iq-b.test.ts`
  - 設計書同步：`docs/systems/NPC_SYSTEM.md` 10.3（寫明誰立、什麼時候立）、`docs/systems/DATA.md`（roster_rule 的欄位）
- 可以用的介面：
  - 掛鉤 `activity.end`（`engine/src/core/action/activity.ts` 的 `ActivityEndPayload`：`state` 是結束之前的狀態、`kind`、`outcome`；回傳 `{ changes, lines }`）。roster 已經聽 `activity.end`（戰鬥裡倒下扣忠誠），加在同一個處理函式或另開一個都可以。
  - 委託做完：`engine/src/features/commission/run.ts` 的 `finish` 發 `activity.end`，`kind: 'commission'`、`outcome: 'done'`（失敗是 `failed`）。
  - `meterOf(k, state, 'affinity', npc)`（`engine/src/core/state/meters.ts`）、`state.party`、`rosterRules(k)`（`roster/model.ts`）、`isFlagName`（`engine/src/features/quest/model.ts` 有；roster 不要 import quest，照同樣的規則自己寫一個或放進 core 的 util）。
- 不可以做的事：
  - 不改 `ui/src/stores/engine.ts`。
  - roster 不 import quest 的程式（L6 之間只透過登錄表與掛鉤）；quest 的檢查讀 `roster_rule` 內容是讀內容登錄表，可以。
  - 不立 `story:` 以外的旗標；不改親密度、忠誠。
- 驗收測試：`engine/tests/pending/0iq-b.test.ts`（全部要過）；`engine/tests/data/0iq-flag-writers.test.ts`（拿掉 13 筆之後要過）。只跑這兩個與 roster 的既有測試（`engine/tests/features/M2-roster.test.ts`、`M2-roster.boundary.test.ts`），不跑整套。
- 完成時回報：改了哪些檔、測試結果、遇到的規格問題；不變式寫「（待編號）」放本單第 3 節。

## 1. 為什麼是引擎規則

「親密度 20 而且一起完成過一件委託」是 13 位夥伴共用的同一條規則，條件裡有「一起完成委託」——事件的條件寫不出來（沒有「剛做完委託、誰在隊上」的條件）。寫成 13 件事件要另外造觸發點；寫成規則只有一份資料表。

## 2. 規格

### 2.1 資料

`roster_rule` 多一個選填欄位 `trust`：

```json
"trust": {
  "affinity": 20,
  "flags": {
    "npc_xiaomai": "cp_mugi_trust", "npc_jo": "cp_jo_trust", "npc_zero": "cp_zero_trust", "npc_cheng": "cp_cheng_trust",
    "npc_penny": "cp_penny_trust", "npc_nana": "cp_nana_trust", "npc_amber": "cp_amber_trust", "npc_akari": "cp_akari_trust",
    "npc_mashiro": "cp_mashiro_trust", "npc_ray": "cp_ray_trust", "npc_yuzu": "cp_yuzu_trust", "npc_kuga_rei": "cp_rei_trust",
    "npc_shiori": "cp_shiori_trust"
  }
}
```

- `affinity`：0～100 的整數。
- `flags`：npc id → 旗標名（不寫 `story:`，引擎加；名字照任務旗標的規則：小寫英文、數字、底線）。
- 載入檢查（錯誤，`ContentError`）：`affinity` 不是 0～100 的整數；旗標名寫了 `story:` 或不合規則；npc 不在 `npc` 內容裡（ready 階段查，`npc` 內容種類沒有時略過）。
- 沒寫 `trust`：這條規則不做事（世界包可以不用）。

### 2.2 行為

`activity.end`，`kind === 'commission'` 而且 `outcome === 'done'`：

1. 讀 `rosterRules(k).trust`，沒有就結束。
2. 照 `state.party` 的順序，略過主角（`state.pc`）。對每一個 `id`：`flags[id]` 有寫、`state.flags['story:' + flags[id]]` 不是 `true`、`meterOf(k, state, 'affinity', id) >= affinity` → 變更 `{ op: 'flag', key: 'story:' + flags[id], value: true }`，結果加一行（帶名字，例「小麥開始信任你，說出了她想要的東西。」；名字照 roster 既有的 `nameOf`）。
3. 其他活動種類、其他結果（`failed` 等）、同行（tagalong）、不在隊上的人都不管。

暫定（寫進 NPC_SYSTEM 10.3）：只在「做完委託的那一刻」看親密度。先一起做完委託、之後親密度才到 20 的，下一次一起做完委託時才立（不回溯）。

### 2.3 任務檢查

`engine/src/features/quest/check.ts` 的 `scanOther`：內容種類 `roster_rule` 的每一筆，`trust.flags` 的每個值記成寫入來源（`add(idx.writers, <旗標名>, 'roster_rule/<id>')`）。這樣 `questWarnings` 不再對 `cp_*_trust` 發「讀了沒人寫」的警告，0iq 的資料測試白名單也要拿掉這 13 筆。

## 3. 不變式（3404～3410）

測試都在 `engine/tests/features/0iq-b.test.ts`（下面用引號寫 `it` 的開頭），另註明的除外。

- （3404）正式規則表 `roster_rule/default` 帶 `trust`：親密度 20；13 位夥伴對到各自的 `cp_<夥伴>_trust`（照 QUESTS「夥伴線」；小麥是 `cp_mugi_trust`、久我玲是 `cp_rei_trust`），13 個 npc 都在正式內容裡。內建的預設（`DEFAULT_ROSTER_RULES`）沒有 `trust`。（「預設規則有 trust」；engine/tests/data/M2-data-rules.test.ts 的 roster_rule 逐格比對把 `trust` 兩邊拿掉）
- （3405）任務檢查（`buildIndex` 的 `scanOther`）把每一筆 `roster_rule` 的 `trust.flags` 的值算成寫入來源，寫的人記 `roster_rule/<id>`；正式包任務線讀的 `cp_*_trust` 剛好就是那 13 個；0iq 資料測試的白名單不再有它們（「任務線讀的 cp_*_trust 剛好就是」；engine/tests/data/0iq-flag-writers.test.ts ①）。
- （3406）委託做完（`activity.end`，kind `commission`、outcome `done`）時，照 `state.party` 的順序、略過主角，`trust.flags` 有他、親密度 ≥ `trust.affinity`（剛好等於也算）、`story:<旗標>` 還不是 `true` 的人，回傳變更 `{ op: 'flag', key: 'story:<旗標>', value: true }` 與一行「（名）開始信任你，說出了自己想要的東西。」；同時在隊上的兩位各立各的（「隊上的小麥親密度 25」「親密度剛好 20 也算」「已經立過不再寫」）。
- （3407）實際走 `commission.finish`：旗標進狀態，做完那一份報告的 `narration.results` 有那一行；同隊親密度不夠的人不立（「實際做完一件委託」）。
- （3408）不立的情況：委託失敗（`failed`）、撤退（`retreat`）、別種活動（戰鬥）、不在隊上（只有親密度）、同行（名冊的 `tagalong`、不在 `state.party`）、親密度不夠、已經立過、不在 `trust.flags` 裡的人、主角自己；資料沒寫 `trust` 時什麼都不做（「不在隊上…都不立」「撤退（retreat）不立」「主角自己不算」「沒寫 trust 照舊」）。
- （3409）不回溯：做完委託時親密度不夠、之後親密度才到門檻，旗標不會自己立；下一次一起做完委託才立（「不回溯」）。
- （3410）載入檢查：`trust` 不是物件、少了 `affinity` 或 `flags`、多了別的鍵、`affinity` 不是 0～100 的整數、旗標名寫了 `story:` 或不是小寫英文數字底線 → `ContentError`（load）；`flags` 的 npc 不在 `npc` 內容裡 → `ContentError`（ready），訊息是「roster_rule/<id>.trust.flags.<npc>：npc 內容裡沒有 <npc> 這個人」（「旗標寫了 story:」「載入錯誤指到那一筆」）。

## 4. 待決定

1. **久我玲（`npc_kuga_rei`）的 `cp_rei_trust` 立不起來**（影響：`cp_rei` 整條線開不了頭）。→ **已決定 (a)**（使用者 2026-12-16），由 dev/work/0iw-a.md 第 1 節做完。她是 `citizen`、沒有路數，不是行者，進不了隊伍（只能同行；QUESTS 久我玲一節也寫「她不是行者，不進隊伍，只能同行」）；這條規則只看 `state.party`，所以永遠不會立她的旗標。資料測試（0iq ①）看得到 `roster_rule/default` 是寫入來源，所以不會紅——是「靜態有人寫、實際寫不出來」。另外 QUESTS 寫她的第 2 段是「親密度 20＋替她在截止前把一份文件送到空中花園一次」，本來就和其他 12 位不一樣。
   - (a) **建議**：規則把「這一趟的同行」也算進去（roster 自己的 `readRoster(state).tagalong`，只限 `trust.flags` 有寫的人）；QUESTS 她的第 2 段改寫成「親密度 20＋同行做完一件委託」。改動小（roster 一處、測試「同行不立」改成「同行也立」、NPC_SYSTEM 10.3 與 DATA 14.7 的「不含同行」拿掉），以後世界包的非行者夥伴也接得上。要改使用者 12-16 的「隊上」這個字。
   - (b) 照 QUESTS 原文補內容：一件「送文件到空中花園」的事件（或任務線的開頭點）立 `story:cp_rei_trust`，`trust.flags` 拿掉 `npc_kuga_rei`。不動引擎，要派內容單。
   - 已先在 NPC_SYSTEM 10.3、DATA 14.7、QUESTS 久我玲一節標「⚠ 待決定／待改寫」。
2. **世界編輯器的「用在哪」看不到這個寫入來源**（不擋遊戲）：`engine/src/studio/world/usage.ts` 只從效果、`set_flags`、`later` 找寫入，不認得 `roster_rule.trust.flags`，所以 13 條夥伴線在編輯器的右欄會列「讀了卻沒人寫的旗標 cp_*_trust」（`ui/src/components/editor/UsagePanel.vue` 的提醒）。建議另開一張小單：欄位表加一個標記（例：`roster_rule.json` 的 `trust.flags` 寫 `x-cpp.flagWrites: true`，值是寫出的旗標名），`usage.ts` 照欄位表收進 `flagWriters`，保持「只讀欄位表的格式知識」。這是 studio 的格式（engine/schemas/README.md），要 cpp-architect 定。
3. （記一下，不用決定）`trustRefProblems` 查的是每一筆 `roster_rule`，任務檢查也收每一筆的 `trust.flags`；但名冊只讀 `id: default` 那一筆（規則表的慣例，DATA 1.2）。別的 id 寫了 `trust` 會被當成寫入來源、實際不寫。目前只有 `default`，照工單第 2.3 節的寫法（每一筆）做。

## 實作紀錄（2026-12-16）

- 程式：`engine/src/features/roster/model.ts`（`RosterTrust`、`trust` 的載入檢查併進 `ruleProblems`、`trustRefProblems`（ready）、`rosterRules` 讀 `trust`、`trustDue`）；`engine/src/features/roster/index.ts`（`activity.end` 另掛一個處理函式；`ready` 先查 npc）；`engine/src/features/quest/check.ts`（`scanOther` 收 `roster_rule.trust.flags`）。
- 資料：`engine/data/rules/roster_rules.json`（`trust`）、`engine/data/schemas/roster_rule.json`（`trust` 欄位，親密度唯讀、`flags` 用 json 元件；完整的例子補一筆）、`engine/data/index.ts`（`SOURCES.roster_rule` 補出處）。
- 測試：`engine/tests/pending/0iq-b.test.ts` 搬到 `engine/tests/features/0iq-b.test.ts`，補「0iq-B 補充」四條；`engine/tests/data/0iq-flag-writers.test.ts` 白名單拿掉 13 個 `cp_*_trust`；`engine/tests/data/M2-data-rules.test.ts` 的 roster_rule 逐格比對拿掉 `trust`（內建預設故意沒有）。
- 設計書：NPC_SYSTEM 10.3、DATA 1.2 表與 14.7（新的一條「夥伴的信任旗標」、「誰能寫」、旗標盤點表）、QUESTS「夥伴的關係線」開頭與久我玲一節。
- 正式包：重建過（`quests.py`、`build_all.py`），和改之前一個位元組都沒變（quest 188、lore_entry 328）；`roster_rule` 在規則包（engine/data），不在正式的基本世界裡。
- 對 `ui/src/stores/engine.ts` 的改動：沒有。
