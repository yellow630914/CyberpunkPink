# IMP-60：正式世界的生命軌跡（建角第 5 步的七張表）

- 交給：cpp-data
- 日期：2026-12-09
- 規格出處：[CHARACTER](../../docs/systems/CHARACTER.md) 第 3 節（七張表）、5.5 節（結果的格式）、第 6 節（`lifepath_entry` 樣本）、第 2 節（七個出身）；[DISTRICTS](../../docs/world/DISTRICTS.md)（各區的樣子與口氣）；[LEWD_SYSTEM](../../docs/systems/LEWD_SYSTEM.md) 第 9 節（內容篩選）；待修清單 0。
- 範圍：只有七張表的條目與轉換器。潛在性癖不是表，不在範圍；引擎、介面、`ui/src/data/demo/creation.ts` 沒動。

## 做了什麼

1. `docs/content/LIFEPATH.md`（新）：七張表共 38 條。每一節兩張表：結果表（id、名稱、預設說法、結果的 JSON、標籤、白話）與照出身換說法表（七個出身各一句）。
2. `tools/import/lifepath.py`（新）：讀上面那份，寫 `out/lifepath_entry.json`、`.src.json`（出處 doc、節、行號）、`.unresolved.json`。結果 JSON 照原樣放進 `result`，不補不改；出身名對 `out/origin.json`、勢力對 `out/faction.json`、特質對 `out/perk.json`，查不到的整筆不寫；七個出身的說法缺一個也整筆不寫。
3. `tools/import/build_all.py`：STEPS 最後加 `lifepath.py`。
4. `tools/import/tests/test_imp60.py`（新）：每張表 4～6 條、七個出身說法都有、出處、id 引用（勢力、特質、出身）都在正式包、結果鍵只放在能放的表、標籤已知、性經歷表在對象標籤關掉時仍有四條、數字照 CHARACTER 5.5 與示意世界、文字不含未成年／懷孕／血腥字眼；轉換器的規則用假文件測。
5. `engine/tests/long/formal-lifepath.test.ts`（新）：正式包七個出身，第 5 步七張表都列得出至少 4 條、說法照出身換；每一條單獨選都過檢查、報告組得出、沒有「沒有功能接得住／套不上去」的提醒、有效果／人／目標的真的多出變更；七張表各選一條走完開局（生成 4 個人、旗標 `goal:find_truth`、性經歷記錄）；性經歷對象標籤全關時仍有四條。
6. `docs/systems/CHARACTER.md` 第 3 節末補一條，指到 LIFEPATH 與條數。

## 每張表的條目

| 表 | 條數 | 條目 |
|---|---|---|
| 家人 | 5 | 還在住得近（人，+20）、還在很少聯絡（人，+5）、失散（目標 find_family）、過世（無）、是某個勢力的人（出身勢力的人，+5） |
| 那件事 | 6 | 欠債（孤星連 C$2,000，週利 5%）、橋出過事（沉溺下限 +5）、被公司開除（緋櫻敵對 +15）、替人頂罪（市警敵對 +15）、有人失蹤（目標 find_missing）、過載倒下（缺陷 底子薄） |
| 朋友 | 5 | 一起長大（出身勢力，+30，名冊）、救過你（+40）、一起做過一票（出身勢力，+35，名冊）、你幫過的（+25）、沒什麼朋友（無） |
| 仇人 | 5 | 被你害過（−30）、市警裡的人（−20，市警 +15）、搶同一個位置（−10）、拆體客（−25，拆體客 +10）、貞網局（−20，貞網局 +15） |
| 舊情 | 5 | 分了（+10）、被拆散（+25，目標 find_ex）、對方不見了（目標 find_ex）、還有聯絡（+40）、沒有這樣的人（無） |
| 想要的 | 6 | 錢、名、一個人、真相、離開這座城、被記住（各一個目標） |
| 性經歷 | 6 | 沒有、很少、普通（耐受 +5）、豐富做過這一行（慾求 +5、扮相 +1 級）、多半和女性（`female_partner`）、多半和男性（`male_partner`） |

## 決定與暫定的地方

- **數字全部暫定**：CHARACTER 5.5 與第 6 節寫過的（敵對值 +15、債 C$2,000、沉溺下限 +5）照寫；其餘沿用示意世界同類條目（親密度 5～40、敵對 10～15、性經歷次數與橋參數）。
- **只換說法的限制**：結果相同、七句說法要對得上。所以仇人若有敵對值，勢力是固定的（市警、拆體客、貞網局），不用 `origin`（出身給好感的勢力不會是仇人）；朋友、家人用 `origin` 時說法不點勢力名。
- **條目沒有引用固定 NPC 的 id**：`lifepath_entry` 的結果沒有「某個固定 NPC」的欄位（`npc` 是生成的人），效果裡寫 `affinity` 給固定 NPC 要他已經認識，建角時沒有；所以引用的只有勢力與特質。
- **沒有做**：「附一則線索」「一條生活系列的開頭」「舊情與性經歷連到同一位 NPC」（`result` 沒有對應欄位）；出身的 `lifepath_extra`（每個出身專屬的選項）。

## 驗收

- `python3 -I tools/import/build_all.py` 跑兩次：兩次 `engine/packs/base/pack.json` 的 md5 相同（`cd4f2aa4…`）；diff 只多 `lifepath_entry` 38 行。
- `cd engine && npm run check-pack -- packs/base/pack.json`：0 error（1049 warning，同前，沒有一條和 lifepath 有關）。
- import unittest 全套 861 個通過（含 test_imp60 的 21 個）。
- `cd engine && npx vitest run --config vitest.long.config.ts formal-lifepath`：16 個通過。
- `python3 tools/docs/check.py`：65 個檔案，0 個問題。

## 要總指揮決定的

1. 性經歷只有六條，男娘與偽娘、TS、扶他三個對象標籤沒有條目（上限 6）。要補的話要放寬「每張 4～6 條」，或換掉「很少」「普通」。
2. 待修清單 0 可以搬到「已修」；DECISIONS 與設計書成品要不要重發由總指揮定（我沒動 `tools/book`）。
3. 引擎的 `kink` 表正式世界沒寫（建角畫面本來就不列），沒有影響。

## 總指揮審定（2026-12-09）

收下。性經歷的男娘與偽娘、TS、扶他三個對象標籤沒有條目：列入待修 0ad，等使用者決定放寬上限或換條目。「附一則線索」「生活系列的開頭」「連到同一位 NPC」沒有欄位：記在 0ad 附註。
