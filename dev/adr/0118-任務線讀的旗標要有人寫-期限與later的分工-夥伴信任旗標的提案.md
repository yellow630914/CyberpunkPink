# ADR 0118：任務線讀的旗標要有人寫：期限與 later 的分工、反方向的 story: 讀法、夥伴信任旗標的提案

- 工單：dev/work/0iq.md（下游提案 dev/work/0iq-b.md）
- 日期：2026-12-16
- 不變式：（待編號）寫在 dev/work/0iq.md 第三節，總指揮編號
- 依據：dev/待修清單.md 0iq 列；DATA 第 4 節（later）、14.5（期限）、14.7（旗標）；FIX-Q8（pth_gunner 7b 讀戰敗事件裡 later 立的旗標）
- 改掉的：docs/content/QUESTS.md、EVENTS_CITY.md、DEFEAT_EVENTS.md、ADULT_EVENTS.md、LAYOUTS.md；docs/systems/DATA.md；tools/import/quests.py、tools/import/dict/site_entries.json；engine/packs/base/pack.json（重建）；新測試 engine/tests/data/0iq-flag-writers.test.ts、tools/import/tests/test_0iq.py、engine/tests/pending/0iq-b.test.ts

## 背景

正式包裡任務線讀了 35 個沒有人寫的旗標，另外有 4 個前綴對不上、6 處反方向（事件等讀任務線的旗標沒寫 `story:`）。原因分三種：

1. 前綴：任務線的旗標存 `story:<名>`（資料不寫前綴，引擎加），事件的 `flag x` 寫的是原樣的鍵；`later` 的 `flags` 不准寫 `story:`，它的 `requires` 簡寫讀的也是原樣的鍵。兩邊混用就讀不到。
2. 計時的寫法：設計書有幾處「過一段時間才發生」寫成期限，有幾處「期限內沒做完」寫成 `later`。引擎的期限（DATA 14.5）是「帶期限的那一點在期限內做完」：到期結算 `on_expire`，那一點變成 expired、永遠不再開，所以期限表達不了「過一段時間才開」；`later` 寫的旗標在 `story:` 外面，條件也讀不到任務線的旗標，所以表達不了「到期時這條線還沒做到哪一步」。
3. 寫入的內容或規則根本沒有（夥伴信任、委託內部的結果、幾件沒寫的事件）。

引擎的載入檢查（`questWarnings`）早就把「讀了沒人寫」列成警告，但只是警告，沒人看。

## 選項與決定

### 1. 期限與 later 的分工

選項：(a) 統一用期限；(b) 統一用 `later`；(c) **照語意分**。

決定 (c)：
- 「期限內沒做完就失去」→ 期限，帶在要做的那一點上（柚 ②：60 天，從 `cp_yuzu_secret` 起算，到期立 `cp_yuzu_taken` 並關掉 ②）。
- 「過一段時間才開下一步」→ `later` 立原樣的旗標，任務線用核心條件 `flag { key: <名字> }` 讀（FIX-Q8 的寫法；阿返 1b、阿蓮 2b、陸伯 ②）。`later` 要掛一個固定 NPC（照那條線的人）。
- 轉換器補讀任務點本文的「期限：`deadline { … }`」（原本整行丟掉），欄位對不對交給引擎的載入檢查。

### 2. 讀別人的旗標寫完整的鍵

任務線以外的內容（事件、戰敗事件、要地的入口）讀任務線的旗標一律寫 `story:<名字>`；跨線的世界旗標（吉祥物線索、會員旗標）也存 `story:`，由事件用 `flag story:…` 立。只給事件自己讀的照舊不帶前綴。

### 3. 「讀了沒人寫」在正式包當錯誤

選項：(a) 引擎的載入檢查改成錯誤；(b) **正式包用資料測試當錯誤，引擎照舊警告**。

決定 (b)：世界包可能只帶一部分內容，載入時擋太硬；正式包由 engine/tests/data/0iq-flag-writers.test.ts 檢查，例外放白名單、每筆寫理由，白名單和實際沒人寫的集合要完全一樣（補好了必須拿掉）。同一份測試也查前綴的三個方向。

### 4. 夥伴信任旗標（提案，等總指揮決定）

選項：(a) **引擎規則**：`roster_rule.trust`，委託做完時隊上親密度夠的夥伴立 `story:cp_<夥伴>_trust`；(b) 每位夥伴一件事件（13 件）。

建議 (a)（dev/work/0iq-b.md）：13 位共用 NPC_SYSTEM 10.3 的同一條規則，「一起做完委託」事件的條件寫不出來。roster 本來就聽 `activity.end`；任務檢查的 `scanOther` 把 `roster_rule.trust.flags` 算成寫入來源。第二個、第三個同類規則（別的世界包的夥伴）只要在 `trust.flags` 多寫一列。

## 後果

- 柚的倒數、阿返的「四週後再來」、阿蓮與陸伯的借款線都走得通了（之前前兩條條件錯、後兩條選「借」會卡死）。阿蓮、陸伯的借款暫時沒有帳單，八週一到就當還清（dev/work/0iq.md 第四節 9）。
- 剩 29 個沒人寫的旗標都在白名單，每一個都有去處：引擎寫 1、設計決定 1、待補 27（夥伴信任 13 個最重要，其次 fc_chrome 整條線做不完、os_carmen 開不了頭）。
- 之後新寫的任務線、事件只要讀了沒人寫的旗標，或前綴寫錯，資料測試就紅。
