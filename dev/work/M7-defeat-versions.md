# M7-defeat-versions：戰敗事件收 ADR 0056 的版本物件

- 來源：dev/work/M7-engine-I.md 第 5.1 節、GI-7（總指揮審定 2026-12-05）。規格：dev/adr/0056 第一節。
- 驗收測試：`engine/tests/features/M7-engine-I-defeat.test.ts`（原在 `tests/pending/`，4 條，已搬）；另補 `engine/tests/features/M7-defeat-versions.test.ts`（14 條）。
- 不變式：2587（戰敗版本不收 `requires`）、2588（戰敗版本物件照 ADR 0056 繼承 default）。

## 做了什麼

| 檔 | 改動 |
|---|---|
| `engine/src/features/defeat/model.ts` | `DefeatVersion` 的 `text` 改選填，多 `cast`、`requires`（`requires` 只是型別，格式檢查擋它）。`entryProblems`：default（沒有 default 時每一版）照舊要 `text` 與三種段落寫法之一；masc、yuri 可以只寫 `cast`；`cast` 要是物件的陣列；`text` 寫了就要是敘事；段落的 `patch` 要是 `{ id: 物件 }`、`more` 要是物件的陣列（至少一個）、兩者都只能和 `inherit` 一起寫、不和 `options` 一起寫；**GI-7：任何版本寫了 `requires` 直接擋**，訊息一句完整的話、帶位置。 |
| `engine/src/features/defeat/body.ts` | `normalVersion`：三種段落寫法都沒寫時不補「接受這個結果」、不帶 `stages`，`text` 沒寫也不帶。`inlineEvent`：`cast`、`requires` 原樣帶過去。`rewriteStages`：扣錢上限也套在 `patch` 的 `outcomes`、`add` 與 `more` 的選項。「不演」（`flatStages`、`resolveStage`）：沒寫段落的版本走 default 的；inherit 之後依序 `swap` → `patch` → `more`（新增 `swapRoles`、`patchOptions`，照 director 的語意寫的一份，沒有 import director）。`effectProblems` 也查 `patch` 的 `outcomes`、`add` 與 `more`，位置寫進訊息。 |
| `engine/src/features/defeat/flow.ts` | `openPending`：版本沒寫 `text` 時用 default 的。 |
| `engine/src/features/defeat/choose.ts` | 沒改。`pick` 本來就用核心的 `openVersions`，它已經看 `castForVersion`；`tests` 的「抽版本看合併之後的 cast」確認結果對。 |
| `engine/data/schemas/defeat_event.json` | 新 `version_over`（masc、yuri 用：沒有必填、可以只寫 `cast`）；default 的 `version` 多 `cast`；段落多 `patch`、`more`（照 event.json）；description、help 改成新寫法並寫明不收 `requires`；`examples` 多兩筆（版本物件的例子、default 舊寫法加 cast）。 |
| `docs/systems/DATA.md` 第 5 節 | `versions` 那一列、「版本物件怎麼繼承 default」的標題說明、`requires` 那一條改成新現況（戰敗不收、格式檢查擋）。 |
| `dev/invariants.md` | 接在 2586 之後加 2587、2588（先查過最後一號是 2586）。 |

## 測試結果（在 engine/ 跑）

- `tests/features/M7-engine-I-defeat.test.ts`、`tests/features/M7-defeat-versions.test.ts`：全過。
- 戰敗相關 features（M1／M2／M3／M5 的 defeat、`M5-opinion-face`、`M7-engine-I`）、`tests/data`、`tests/core/layers.test.ts`（分層檢查）、`tests/smoke/invariants-doc.test.ts`：42 檔 872 條，870 過；紅 2 是 `tests/data/M7-data-params.test.ts` 的 `net.untether`、`net.cut` 缺參數表（M7-skill-mech-a 在修，和這張無關）。
- `npx tsc --noEmit`：0 錯。`python3 tools/docs/check.py`：0 個問題。

## 問題（附選項與建議）

### DV-1　`patch` 的 `add` 與繼承來的那一格各自套扣錢上限
- **前因後果**：`inlineEvent` 只能在交給事件視窗前改寫，事件視窗才解 inherit。`patch` 的 `add` 是「接在繼承來的那一格後面」，繼承來的那一格已經在 default 裡套過上限，`add` 又單獨套一次上限；兩個加起來可能超過 `moneyLimit`。驗收測試與 5.1 節只要求各自套上限，所以照做。
- **選項**：(a) 維持各自套上限，內容端避免在同一格 `add` 扣錢；(b) `inlineEvent` 改成先解開 inherit 再改寫（輸出變成攤平的 stages，要改驗收測試對 `inherit` 的期待）；(c) 事件視窗結算時再看合計（要動 director 與核心）。
- **建議**：(a)。DEFEAT_EVENTS 的 `add` 都是 `affinity` 之類，沒有扣錢；真的出現再補。

### DV-2　「不演」的 `swap` 是照寫的一份，比 director 的 `swapRoles` 粗
- **前因後果**：功能之間不能 import，defeat 這邊自己寫了字串與物件鍵裡每個 `$鍵` 都換的版本；director 的版本多了「整個字串是代號」與旗標名結尾的細節（`placeholderIn`、`placeholderKey`，在核心）。大部分情況結果一樣，邊角（整個字串是 `$a` 時前者也會換成 `$b`，結果相同；旗標名結尾 `_$a` 也換）看起來等價，但沒有逐一對過。
- **選項**：(a) 維持；(b) 把 `swapRoles` 搬進核心共用（要 cpp-architect）。
- **建議**：(a)。「不演」略過含 `$` 代號的效果，換錯的影響只在文字，不影響結算。

### DV-3　戰敗事件的版本 `requires` 在 inlineEvent 仍原樣帶過去
- **前因後果**：驗收測試要求 `inlineEvent` 把 `requires` 帶給事件視窗；GI-7 在格式檢查擋，所以內建與匯入的資料進不來，只有程式直接組出來的物件才會有。
- **選項**：(a) 維持（測試要求）；(b) `inlineEvent` 也丟掉。
- **建議**：(a)。

## 總指揮審定（2026-12-05）

- 收下。GI-7 由格式檢查擋掉；驗收測試搬到 features。
- DV-1：照建議維持；DEFEAT_EVENTS 的 `add` 都不是扣錢，平衡時再看合計上限。
- DV-2、DV-3：照建議維持。
