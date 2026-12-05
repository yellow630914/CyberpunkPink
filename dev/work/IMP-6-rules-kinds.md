# IMP-6-rules-kinds（匯入計畫 I6／D10；cpp-data，2026-12-05）

- 交給：cpp-data
- 狀態：**做完，但驗收有一項沒過（第 4 節）**：`attribute`、`skill` 已挪進規則包；指向 `skill` 的斷引用清掉了，規則包單獨載入仍剩 27 條指向 `faction`／`item`／`enemy`，所以空殼正式包不補 `--fill-legacy` 仍過不了。
- 目標：把 `attribute`、`skill`（24 筆）從基本世界挪進規則包，讓規則包單獨載入不再有指向 `skill` 的斷引用；確認它們仍是不可蓋的種類。
- 規格出處：`dev/work/import-plan.md` 第 6 節 D9、D10、第 9 節 I6（使用者 2026-12-05 裁決 (a)）；`dev/work/IMP-1-cli.md` 第 4 節第 1 點；DATA 15.1（規則包與基本世界的分法）、1.2（可蓋不等於規則表）。
- 可以改的路徑：`engine/data/index.ts`（`BASE_KINDS` 與相關匯出）、必要的測試、文件。
- 不可以做的事：改 core、shell、features（架構師的 M7-engine-followups-3 正在改）；改任何資料值；commit、stash。
- 驗收：`engine/tests/data/M7-data-packs.test.ts`（不變式 2045～2047）；跟著改的 `engine/tests/studio/IMP-1-cli.test.ts`；`python3 tools/docs/check.py` 0 個問題。
- 完成時回報：改了哪些檔、測試結果、check-pack 的輸出、要使用者決定的事。

## 1. 做了什麼

- `engine/data/index.ts`：`BASE_KINDS` 拿掉 `attribute`、`skill`（`pick(false)` 因此自動把它們收進 `RULES_PACK`）；新增匯出 `RULES_PACK_FIXED = ['attribute', 'skill']`（給測試與註解用，不影響載入）；檔頭註解與 `RULES_PACK`、`BASE_PACK` 的說明同步。資料檔、`CORE_PACK`、`SOURCES`、`PROVISIONAL_*` 沒動；兩個種類的筆與順序和以前逐筆相同。
- 不可蓋沒變：「可蓋」是種類定義（`overridable`）的屬性，和放在哪一包無關。疊法的實際行為：玩家的包照舊整筆取代同 id（DATA 15.3，玩家的包可取代任何內建的東西）；內建的包之間（含基本世界）同 id 照舊整批擋下。測試 2047 用「舊的分法」與新的分法逐項對照，行為相同。（注意：工單要求的「玩家的包不能蓋」和現況不一致，現況本來就能蓋，見第 4 節第 2 點。）
- 測試：`M7-data-packs.test.ts` 改分法的斷言並加 2045～2047；`IMP-1-cli.test.ts` 的 2034（不補的那一條）改成新的現況（27 條、全是 faction／item／enemy）、`--fill-legacy` 那條改用 `perk` 當「補了的種類」的例子。
- 文件：DATA 15.1（分法表、「⚠ 暫定」27 條斷引用、正式基本世界那一段）；import-plan D10、I6、新增 I7、進度；`dev/invariants.md`（IMP-1-cli 的 2034 說明、新區 2045～2049）；`docs/log/DECISIONS.md` append 一筆；`dev/work/IMP-1-cli.md` 第 4 節加追記。

## 2. 測試結果

- `npx vitest run`（M7-data-packs、IMP-1-cli、M7-data-rules、M7-names-data、M7-audio-data、M7-ts-data、M7-studio-world、M7-engine-followups、M7-names-core、layers、save）：全過。
- 沒有跑整套；`npx tsc --noEmit` 對這張單動到的三個檔沒有錯。
- 存檔與讀檔：`engine/tests/core/save.test.ts` 過。

## 3. check-pack

| 指令 | 結果 |
|---|---|
| `npm run check-pack -- @base` | 0 錯（退出碼 0） |
| `npm run check-pack -- packs/base/pack.json`（空殼，不補） | 27 錯（退出碼 1）：`facility_type`（3）→ `faction` bare／doujin／honey；`bodywork_rule`（1）→ `faction` nectar；`wreck_rule`（2）、`deep_rule`（7）、`evergleam_rule`（11）→ `item` 共 7 個不同的 id；`deep_rule`（3）→ `enemy` 3 個 id。沒有任何一條指向 `skill` |
| 加 `--fill-legacy` | 過（沿用 IMP-1-cli） |

## 4. 要使用者決定的事

1. **規則包單獨載入還有 27 條斷引用（工單的驗證第 3 項「空殼不補也過」沒達成）。**
   - 前因：IMP-1-cli 看到的 39 條全指向 `skill`，是因為載入時 `ready` 檢查依序丟第一個錯，後面的被擋住沒列出。`skill` 補上之後，後面的才現形：規則表的預設值引用了基本世界的 `faction`、`item`、`enemy`（清單見第 3 節）。
   - 這不是挪 `attribute`、`skill` 能解的；`faction`、`item`、`enemy` 是內容（D9：要匯入的），不能也挪進規則包。
   - 選項：(a) 規則表裡的預設引用改成不指向內容（要動 engine 資料，可能要動功能的 `ready`，屬架構師）；(b) 承認規則包不自給自足，正式基本世界一定要帶這三種（匯入的 `faction`、`item`、`enemy` 要包含這些 id），check-pack 的嚴格檢查改成「規則包＋正式基本世界」一起看，不再單獨看規則包；(c) 轉換期一律 `--fill-legacy`，第 12 步再選。
   - 建議：(b)。(a) 要改資料與功能，成本高，而且那些預設引用（沉積物掉落、深海首領、診所的勢力人情）本來就是在指內容。（已記成 import-plan I7。）
2. **「不可蓋」其實只擋內建的包之間**：玩家的包可以整筆取代 `attribute`、`skill`（DATA 15.3 與載入程式都是這樣，這張單沒改，也不是這張單造成的）。工單寫「玩家的包和基本世界照樣不能蓋」；基本世界確實不能蓋（重複 id 整批擋下），玩家的包本來就能蓋。要不要改成玩家不能蓋，是核心的事；我照現況寫了測試與文件，沒動。
3. 小問題（不用急）：`engine/src/studio/world/cli.ts` 的「加 `--fill-legacy`」提示只在訊息是「引用了不存在的」時才出，現在這 27 條是「查不到」「不在內容裡」，所以空殼不補時沒有那行提示。那是 IMP-1-cli 的檔，不在這張單的範圍，沒改；等 I7 決定後一併處理（若選 (b) 提示的文字也要換）。

## 5. 不變式（2045～2049）

| # | 不變式 | 出處 | 哪裡驗 |
|---|---|---|---|
| 2045 | `attribute`、`skill` 共 24 筆在規則包、不在基本世界；筆與順序和 `CORE_PACK` 一模一樣；仍是不可蓋的種類；一個種類只在一個包 | import-plan D10；DATA 15.1 | `engine/tests/data/M7-data-packs.test.ts` |
| 2046 | 規則包單獨載入：任何訊息都不再指向 `skill`／`attribute`；剩下的只有指向 `faction`、`item`、`enemy` 的 27 條（已知）；每一筆的 `originOf` 是 `rules` | import-plan I7 | 同上 |
| 2047 | 換包之後疊法的行為和以前（放在基本世界）一樣：玩家的包整筆取代同 id、內建的第三個包再放同 id 整批擋下 | DATA 15.3、1.2 | 同上 |
| 2048 | （保留給 IMP-6-rules-kinds 的後續，還沒用） | — | — |
| 2049 | （保留給 IMP-6-rules-kinds 的後續，還沒用） | — | — |
