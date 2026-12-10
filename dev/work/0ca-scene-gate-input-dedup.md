# 0ca：scene_gate 的 `<input>` 不再重複獨立標籤裡已經有的東西

來源：0bi（dev/work/0bi-ai-prose-fixes.md 第 2 節）回報 scene_gate 的 `<input>` JSON 重複了 `trigger`、`natures`、`goals`，約 500 字，而且是沒快取的 user 訊息；使用者同意做（docs/log/DECISIONS.md 2026-12-10 第三條「scene_gate 重複送的輸入現在做」）。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收）
- 改動的路徑：
  - `engine/src/shell/ai/sceneTasks.ts`（新函式 `gateShown`；scene_gate 的 `build` 改用它）。
  - `engine/src/shell/ai/fakeProvider.ts`（scene_gate 的自動回應改讀 `<natures>` 的第一行）。
  - 設計書：`docs/systems/PROMPTS.md`（5.5 節 scene_gate 的變動後段）。
  - 測試：`engine/tests/shell/0ca-scene-gate-input-dedup.test.ts`（新，13 條）；改 `tests/shell/M4-scene-ai.test.ts`、`tests/shell/0aq-ai-quality.test.ts`、`tests/shell/0bi-ai-prose-fixes.test.ts` 裡讀 `<input>` 的 `natures`、`trigger`、`forced` 的斷言，改成讀對應的標籤。
- 不可以做的事：不改核心（L0～L5）：沒有新的效果種類、掛點或報告欄位；`GateInput` 的型別與 `gateInput()`（eventGate.ts）不動，只改「送出去的 `<input>` 長什麼樣」。不動 `ui/`、`engine/src/features/`、`tools/import/`、`engine/packs/`、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不變式寫「(待編號)」。
- 最高準則：只調整「給 AI 的請求格式」；沒有任何掃詞、過濾、改寫，沒有改 AI 的判斷與答案的驗證；被內容篩選關掉的性質照舊在請求任何地方都不出現；年齡限制（H5）沒有動。

## 1. 現況：哪些欄位重複

scene_gate 的 `build`（sceneTasks.ts）原本送 `<trigger>`、`<natures>`、`<goals>`、`<direction>`，最後的 `<input>` 是 `{ ...input }` 整份 JSON，所以下面這些各出現兩次：

| `<input>` 的欄位 | 同一件事的另一處 | 處置 |
|---|---|---|
| `trigger`（action、degree、summary、place、text、leads、leadsOk） | `<trigger>`（`gateTriggerLine`：行動（成功程度）：摘要、玩家寫的、場所、「這一步寫好了」兩種） | 拿掉 |
| `natures`（id、name） | `<natures>`（一行「id：名字（什麼時候選）」） | 拿掉 |
| `goals` | `<goals>` | 拿掉 |
| `direction` | `<direction>` | 拿掉 |
| `forced`（只在 true 時才有） | `<trigger>` 的「這個情境本來就是被迫的。」（同一個條件：清單裡有被迫而且 forced） | 拿掉 |
| `fixed.place` | `<trigger>` 的「場所：…」（事件那條路兩處都是 `spec.place`） | 只在兩處一樣時省掉；不一樣的留著 |
| `pc`、`cast`、`fixed`（其餘） | 沒有獨立標籤（`<cast>`、`<data>` 的 `cast` 還沒接成這個任務的標籤；`who` 只用來挑場景層的人物描述） | 留著：AI 需要的資訊都在某一處 |

AI 需要的資訊一樣不缺：每一項都還在上表「另一處」（或留在 `<input>`）。規則文字（`GATE_RULES`、預設資料 `tasks/scene_gate.json`）本來就是指向 `<trigger>`、`<natures>`、`<goals>`，只有「`<input>` 有 fixed」那一句指 `<input>`，而 fixed 還在；**所以提示詞資料沒有改、版本沒有升**（仍是 0.3.9）。

## 2. 做法

- `gateShown(input, fixedOn)`（sceneTasks.ts，匯出給測試）：回 `{ pc, cast, fixed? }`；`fixed` 只在性質沒被內容篩選關掉時送（原本的規則），`fixed.place` 和 `trigger.place` 一樣時拿掉 `place`。build 用它取代原本的 `{ ...input, forced, fixed }`。
- 假的服務商（fakeProvider.ts）：自動模式的 scene_gate 原本讀 `input.natures[0].id`；改成讀 `<natures>` 的第一行（`sectionOf(req, 'natures')` 第一行「：」前面的 id）。清單由內容篩選決定，第一項被篩掉時順延，和原本的行為一樣。`fixed` 仍讀 `<input>`（還在）。
- 測試：讀 `inputOf(req).natures/.trigger/.forced` 的地方改讀 `sectionOf(req, 'natures')`、`sectionOf(req, 'trigger')`，並鎖「`<input>` 沒有這些鍵」。

## 3. 量化（同一個請求）

請求：flirt 搭訕成功 → adult_action 鏈 → scene_gate（`makeBodyGame` 的 M6 世界、何伯、玩家寫「我靠過去，笑著請他喝杯酒。」），用假的服務商送出，數的是請求的字元數（中文一字一個；`Array.from(...).length`）。同一個種子、同一份請求，只差這次改動。

| | system | user 訊息 | 合計 | 其中 `<input>` |
|---|---|---|---|---|
| 預設資料，改前 | 2,452 | 1,195 | 3,647 | 744 |
| 預設資料，改後 | 2,452 | 611 | 3,063 | 160 |
| 退路文字，改前 | 857 | 1,195 | 2,052 | 744 |
| 退路文字，改後 | 857 | 611 | 1,468 | 160 |

- system 沒有變（成人區塊本來就不帶，0aw；這次沒動提示詞）。
- user 訊息少 584 字（約 49%）；這一段是沒有快取的 input token，所以是真的降的部分。快取過的 system 不受影響。
- 其他標籤的字數沒變：`<trigger>` 59、`<natures>` 208、`<goals>` 178。
- 剩下的 160 字是 `pc` 與 `cast`；`json()` 用縮排 1 格的格式（`JSON.stringify(v, null, 1)`），要再省可以改成不縮排（會動到全部任務的 `json()`，這張單沒做）。
- 事件那條路（`gate: ai`）還會再省 `fixed.place` 和 `forced`（各一行），沒另外量。

## 4. 測試（`tests/shell/0ca-scene-gate-input-dedup.test.ts`，不變式 (待編號)）

- 預設資料與退路兩種：`<input>` 的鍵只有 `cast`、`pc`；`trigger`、`natures`、`goals`、`direction`、`forced` 都不在；`<trigger>`（行動、成功程度、摘要、玩家寫的、場所、被迫）、`<natures>`、`<goals>`（含說明）、`<direction>` 照舊有。
- 摘要、玩家的原話、場所、性質與目的的名字、導演的話，在 user 訊息裡各只出現一次。
- `<input>` 不到原本整份 JSON 的一半。
- `fixed` 還在；`fixed.place` 和 `<trigger>` 的場所一樣才省；性質被篩掉的 fixed 不送；`gateShown` 不改傳進去的輸入。
- 被篩掉的性質（被迫）在 `<natures>`、`<trigger>`、`<input>` 都不出現。
- 0bt：`leads` 的那一行在 `<trigger>`；0bu：`leadsOk` 的那一行在 `<trigger>`、有 `leads` 時只有 `leads` 那一行、任務場景的 `cast` 還在 `<input>`。
- 假的服務商：自動模式交 `<natures>` 的第一項；清單變了就跟著變；有 `fixed` 時照 `fixed`（含目的、分圈）。
- 真的鏈（flirt → adult_action → scene_gate；預設資料與退路各一）：`<input>` 只有 `pc`、`cast`；假的服務商照 `<natures>` 答了、場景開起來（nature 是 mutual）；user 訊息少於 700 字。

## 請測試 session 重驗

1. 真 AI 跑 flirt 成功 → scene_gate：請求的 user 訊息（`<trigger>`、`<natures>`、`<goals>`、`<input>`）比對字數，`<input>` 應只剩 `pc`、`cast`（有明寫設定時加 `fixed`）。看 enter／nature／goal 的分布和 0bi 的重驗有沒有差別（AI 看到的資訊沒變，只是少一份重複；若 nature 又變 trade／info，記回待修清單）。
2. 事件 `gate: ai` 與任務場景（0bt 失敗也算、0bu 成功也說明）：`<trigger>` 的「這一步寫好了」行還在，AI 的 reason 有沒有照它判。
