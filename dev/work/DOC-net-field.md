# DOC-net-field：內海型的 `net` 欄位

日期 2026-12-05。對應 [IMP-13-converters](IMP-13-converters.md) 的 Y2。只改 `docs/` 與 `dev/work/`。

## 1. 做了什麼

`docs/content/COMMISSION_TEMPLATES.md` 五個內海型，在「決定性的欄位」那一行後（「決定性的一步」前）各加一行 `**內海的欄位**（`net`）：{…}`，JSON 照 `engine/data/schemas/commission_type.json` 的 `net`（`facility`、`objectives`、`airgap`、`lace`，不許別的鍵），值已逐一核過（目標種類在 enum 內、`airgap` 在 0～1）。

| 型 | `net` |
|---|---|
| steal_data | `{"facility": "office", "objectives": ["defeat", "download"], "airgap": 0.3}` |
| erase | `{"facility": "server", "objectives": ["defeat"]}` |
| tamper | `{"facility": "office", "objectives": ["defeat"]}` |
| mind | `{"objectives": ["defeat"]}` |
| salvage | `{"objectives": ["defeat", "extract"]}` |

拿不準、取最合理值的地方：竊密的設施 `office`（常抽地圖有辦公室、機房、實驗室，欄位只收一個）；抹除 `server`（刪資料與備份，常抽機房）；竄改 `office`（人事、契約、前科）；刪除、改紀錄、動手腳都發生在核心層的戰鬥裡，所以目標只寫 `defeat`；蕾絲顏色散文沒定，都不寫。`check.py` 0 個問題。

## 2. 問題（Z1 起）

- **Z1 設施與目標是推的**：散文沒直接寫設施，欄位又只收一個。選項：(a) 照現在的；(b) 竊密改 `lab` 或 `server`；(c) 使用者逐型指定。建議 (a)。另外「竊密的隔離區三成」只有竊密有機率，抹除、竄改只靠詞條 `airgapped`；若要它們也有基本機率，選項：(a) 維持；(b) 各補 0.2～0.3。建議 (a)。
- **Z2 `employers` 沒補**：各型的「委託人」散文是勢力與一般人混著（例「想從紀錄裡消失的人」「對立的企業」），能對到 id 的只有幾個（竊密：doujin、whisper；抹除：rouge；心智：rouge、banquet、whisper；打撈：doujin）。寫成 `employers` 會把委託人收窄到那幾個，改變生成。選項：(a) 不補，沒寫就從那一區的勢力抽；(b) 只對這五型補能對到 id 的；(c) 十九型全補。建議 (a)。
- **Z3 其他有內海面的型**（暗殺等主面不是內海、但階段列了內海）沒有 `net`：欄位選填，沒寫就用預設。要補的話再開單。
