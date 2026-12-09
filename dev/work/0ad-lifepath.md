# 0ad-lifepath：生命軌跡的結果加「附一則線索」與「性經歷連到舊情那位」；出身專屬選項先接兩條

- 交給：cpp-architect 自己做（小單，不另派；使用者 2026-12-09 裁決、總指揮派工）。
- 目標：`lifepath_entry.result` 多兩種結果（`clue`、`partner_from`），正式包用上；出身的 `lifepath_extra` 先寫兩條試接線。
- 規格出處：[CHARACTER](../../docs/systems/CHARACTER.md) 第 3 節（那件事「附一則線索」、性經歷「可能連到舊情那位 NPC」）、5.5 節（結果的格式）、第 2 節（出身多幾個相關的選項）；[EVENTS](../../docs/systems/EVENTS.md) 2.4 節的效果 `rumor`；[SERIES](../../docs/systems/SERIES.md) 5.3 節；[LEWD_SYSTEM](../../docs/systems/LEWD_SYSTEM.md) 與 DATA 第 8 節的 `sex_record.people`；docs/content/LIFEPATH.md；dev/待修清單.md 0ad；docs/log/DECISIONS.md 2026-12-09 最後一條。
- ADR：dev/adr/0085。不變式 2798～2804（dev/invariants.md「0ad」）。
- 可以改的路徑：`engine/src/features/creation/`、`engine/data/schemas/lifepath_entry.json`、`engine/tests/features/0ad-lifepath.test.ts`（新）、`engine/tests/long/formal-lifepath.test.ts`、`docs/content/LIFEPATH.md`、`docs/systems/CHARACTER.md`、`tools/import/lifepath.py`、`tools/import/tests/test_imp60.py`、`engine/packs/base/pack.json`（只由 build_all 重建）。
- 不可以做的事：不動 `engine/src/features/npcs`、`director` 與其他功能（npcs 正由 0al 修改）；不改核心；不加新的效果種類或變更種類；不寫別的出身的專屬選項、不替共用的「那件事」補線索（要指到真的有的東西，等做內容時補）。

## 1. 線索：`result.clue`

- 格式：`{ text, texts? }`。`text` 是一句話（非空、最多 80 字，和 `rumor` 的 `text` 同上限）；`texts` 是「出身 id → 一句話」（同樣限制），只換文字不換結果，沒有這個出身的用 `text`。只收這兩個鍵。每張表都能寫。
- **用既有的機制，不另造**：引擎現在唯一的「一則線索」是 director 註冊的效果 `rumor`（EVENTS 2.4 節：一則傳聞；SERIES 的線索池做好之後 `rumor` 改成先揭開一則線索）。正式內容的「一條線索」也都寫成 `rumor`。所以 creation 在提交時把 `clue` 變成一筆 `{ kind: 'rumor', text }`，照 `effects` 同一條路（內建來源、落在主角、套在複製的狀態上驗過）。`rumor` 之後換做法，這裡跟著換；內容不用改。
- 報告：那一筆效果的說明句（現在是「聽到一則傳聞：…」）接在建角報告的 `outcome.summary` 後面（`joinSentences`，和事件的寫法一樣，日誌看得到），也各寫一拍 `timeline`（`tag: 'lifepath.clue'`，`data: { table, entry }`）。
- 沒有人註冊 `rumor`：不算、寫提醒（路徑 `lifepath.<表>.clue`），和 `effects` 沒人接一樣。
- `ready`：`rumor` 有人註冊時，每一句（`text` 與每個 `texts`）照 `rumor` 的格式驗。
- 總覽頁（`lifepathSummary`）：一條 `{ kind: 'clue', text: '一則線索：<照出身換好的那句>' }`；沒人接時寫明這一局不會生效。

## 2. 性經歷連到那一位：`result.partner_from`

- 格式：一張表的名字（`family`、`incident`、`friend`、`enemy`、`ex`、`want`；不能是 `sex`、`kink`）。**只有性經歷那張表能寫**（和 `sex_record` 一樣，ONLY_IN），而且同一個結果要有 `sex_record`，`partners` 與 `times` 都至少 1（沒有經驗連不到人）。
- 意思：「這份性經歷的對象裡，有那張表給的那一位」。性經歷表只問多少（使用者 2026-12-09），所以連結寫在性經歷的條目上，指向舊情那張表；正式包的「很少、普通、豐富」三條寫 `"partner_from": "ex"`，「沒有」不寫。
- 那一位是誰：**creation 決定每一條生成的人的 id**，經掛點 `creation.step`（lifepath）的 pick 多給 `npc_id`（`lifepathPersonId(table)` ＝ `gen_lp_<表>`，和 npcs 現在自己算的 `lifepathNpcId` 同一個規則）。提交時：
  - 那張表這次選的條目有 `npc`，而且這份報告的變更裡真的有 `actor.add` 那個 id：主角的 `sex_record.people[<id>] = n`，`n = round(times ÷ partners)`，夾在 1～times（暫定）。`partners` 照條目寫的（`people` 只有一位，不會把人數拉高）。
  - 那張表跳過、選的條目沒有 `npc`：不連、不提醒（「可能連到」）。
  - 有 `npc` 但那個人沒有生成（npcs 沒裝、篩選把性別都關掉）：不連，寫一句提醒。
- 只寫主角這一邊；那一位自己的性經歷不動（NPC 的 `sex_record` 由 npcs、scene 管；要補時由它們讀 pick 的 `partner_from` 與那張表 pick 的 `npc_id`）。
- 總覽頁：那張表選的條目有 `npc` 時多一條 `{ kind: 'partner', text: '對象裡有那位<角色名>' }`。

## 3. 出身專屬的選項：`origin.lifepath_extra`

- 引擎已經有：被某個出身的 `lifepath_extra` 認領的條目只有那個出身看得到（`lifepath.ts` 的 `originBlock`）。這次只接資料。
- LIFEPATH.md 新的第 9 節「出身專屬的選項（`lifepath_extra`）」，一張表：`| id | 出身 | 表 | 名稱 | 說法 | 結果 | 標籤 | 變成什麼 |`。只有一個出身看得到，所以不寫七個出身的說法表：說法就是 `text`。
- `tools/import/lifepath.py`：讀這張表（出身名對 `out/origin.json`、表名要是七張之一、結果照原樣、引用照舊查），寫進 `lifepath_entry`（沒有 `texts`）；寫完照文件的順序把 id 寫進 `out/origin.json` 那個出身的 `lifepath_extra`（整欄換掉，沒有的出身拿掉這一欄；可重跑），`origin.src.json` 的 section 加「lifepath_extra：LIFEPATH 第 9 節」。
- 試接線兩條（暫定）：
  - `lp_hive_tower_nine`（蜂巢，那件事）：在九號塔的門口撿到過一張巡檢的工作證；結果只有一則線索（九號塔的門每隔幾週會在夜裡開一次，有人進去巡檢；依據 NPCS 佐伯遙的秘密：出勤紀錄每四週一筆「九號塔巡檢」）。
  - `lp_under_radio_names`（地下層，家人）：失散了，名字被轉播站的深夜節目唸過；結果是個人目標 `find_family` 加一則線索（依據 DISTRICTS 豎井那一列：轉播站的深夜節目一個一個唸著名字）。

## 4. 欄位表與匯入

- `engine/data/schemas/lifepath_entry.json` 的 `result` 多 `clue`（`text` 必填、`texts`、`additionalProperties: false`）與 `partner_from`（enum 六張表，`onlyWhen: { sex_record: present }`）；範例 2 寫上兩個。
- `tools/import/tests/test_imp60.py`：結果鍵多兩個；「每張 4～6 條」「七個出身的說法」只算共用的條目；出身專屬的條目只有一個出身認領、沒有 `texts`；轉換器的第 9 節與寫回 origin 用假文件測。
- 跑 `python3 tools/import/build_all.py` 兩次，pack.json 兩次一樣。

## 5. 驗收

- `engine/tests/features/0ad-lifepath.test.ts`（不變式 2798～2804）。
- `engine/tests/long/formal-lifepath.test.ts`：共用條目照舊每張 4～6 條；每個出身只列自己認領的專屬條目；每一條單獨選（看得到的才選）都沒有提醒；七張表各選一條時主角的 `sex_record.people` 有 `gen_lp_ex`；蜂巢選九號塔那一條，報告的摘要有那句線索、計數器 `rumor:heard` 是 1。
- 既有：`engine/tests/features/M4-creation*.test.ts`、`tests/smoke/m4-body`、`m4-world`、layers、invariants-doc；`npx tsc --noEmit`；check-pack 0 error；import unittest；`python3 tools/docs/check.py`。

## 6. 之後（不在這張）

- npcs 改讀 pick 的 `npc_id`（現在是自己算同一個規則；0al 交回後一行的改動），兩邊的規則就只剩一處。
- 共用的「那件事」六條的線索、其餘出身的專屬選項：等做內容時補，線索要指到世界裡真的有的東西。
- 「一條生活系列的開頭」（CHARACTER 第 3 節家人、舊情）：還沒有欄位；系列（SERIES）的引擎種類做好之後再接。
- 線索池做好之後：`rumor` 改成揭開一則線索時，這裡的 `clue` 跟著走；要不要給生命軌跡的線索固定的 id（備忘錄用）到時再定。

## 總指揮審定（2026-12-09）

- 收。重驗：0ad、invariants-doc、layers、schemas 230 條過；check-pack 0 error；tsc 只剩舊的；docs/check 0 個問題。
- 設計照 ADR 0085。id 兩份規則、lifepath_extra 載入檢查、對方 NPC 記錄三件開成待修 0am。共用條目的線索等做內容時補；「生活系列的開頭」問使用者。
