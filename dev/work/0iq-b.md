# 0iq-B：夥伴的信任旗標（cp_<夥伴>_trust）

> 狀態：**提案，等總指揮決定**（dev/work/0iq.md 第四節 1）。決定走引擎規則（本單）就照下面做；決定改成每位夥伴一件事件，這張單作廢、改派內容單。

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

## 3. 不變式（待編號）

（做的人填）

## 4. 待決定

（做的人填）
