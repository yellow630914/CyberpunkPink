# 0cs-6：稱呼範例（`call_example`）

- 總覽：`dev/work/0cs-editor-seven.md`。
- 來源：使用者 2026-12-10 裁決；DATA 1.2.1 第 337 行；UI 15.2.2「人物」表的「稱呼與傾向的選項」（「『你怎麼叫他』『他怎麼叫你』可選的範例（**稱呼範例之後，高優先**）」）。
- 拆成四張子單：**6A 引擎**（cpp-feature，小）、**6B 轉換器與設計書**（cpp-data）、**6C 內容**（cpp-data；可以和 6B 同一個代理）、**6D 介面**（cpp-ui，排隊用 engine.ts）。
- 依賴：沒有。6A 改 `features/npcs/`，開工前問總指揮有沒有別張在改 npcs（0cl 的鎖已經解了，但 0cr、0ct 可能碰）。6C 是純文件，可以馬上開工。
- **最高準則（這張特別相關）**：玩家自己寫的稱呼照舊**原樣**存、原樣交給 AI，不篩、不改、不提示「不適合」。範例只是讓玩家點了填進去，點了之後玩家照樣可以改。除了已經做好的年齡限制，我們不審核。

## 一、盤點

**設計書的定義**

- [NPC_SYSTEM](../../docs/systems/NPC_SYSTEM.md) 7.0：詳情裡兩格「你怎麼叫他」「他怎麼叫你」（例：「前輩」「小貓」），玩家自由填，空著照名字與他的習慣（13 節的稱呼規則）；最多 12 字；存在人物資料裡，正文與對話都照用；不改親密度；關係很淺被叫得太親，正文寫他的反應，數字不變。
- [UI](../../docs/art/UI.md) 15.2.2：編輯器的「稱呼與傾向的選項」那一組要有「可選的範例」。

**引擎有什麼、缺什麼**

| 項目 | 現況 |
|---|---|
| 稱呼本身 | 已有：`engine/src/features/npcs/index.ts` 的 `callNamesOf`、`callNamesBlock`（只擋超過 `CALL_MAX` 字）、`callNamesDraft`、`CALL_MAX` |
| 介面 | `ui/src/dialogs/TalkDialog.vue` 163～165 兩個輸入框與「存稱呼」；store `ui/src/stores/engine.ts` 2648～2653 |
| 範例 | **沒有內容種類、沒有資料、畫面沒有範例** |
| 欄位表 | 沒有 |

**在等它的內容**：沒有別的內容讀它；它本身就是內容（編輯器那一列是灰的）。

**轉換器**：沒有。**內容**：一筆都沒寫（設計書只有「前輩」「小貓」兩個例子）。

## 二、格式

內容種類 `call_example`（owner `npcs`，不可蓋；一個範例一筆，世界包可以加）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | `call_` 開頭 |
| `side` | 是 | `them`（你怎麼叫他）、`me`（他怎麼叫你）、`both` |
| `text` | 是 | 範例的字，1～`CALL_MAX`（12）字 |
| `group` | 否 | 分組（例：敬稱、暱稱、親近、職業、玩笑），畫面照組排 |
| `tags` | 否 | 內容篩選的標籤（例：成人的細項）；被玩家關掉的不列 |
| `order` | 否 | 組裡的順序 |

視圖：`callExamples(k, state, side)`：照 `group`、`order` 排好的 `{ id, text, group }[]`，已經過內容篩選。

## 介面（0cs 第 0 波定）

0cs 第 0 波（cpp-architect）照這一節寫好兩份 pending 測試：`engine/tests/pending/0cs-6-call-examples.test.ts`（6A，假資料，用 `makeWorldGame` 的 `npc_tw_friend`）與 `engine/tests/pending/0cs-6-call-examples.pack.test.ts`（整張的驗收，讀正式包；共用輔助 `engine/tests/pending/fixtures/0cs-pack.ts`）。和「二、格式」寫得不一樣或沒寫到的地方，以這一節為準。

1. **`callExamples(k, state, side: 'them' | 'me')`**（`features/npcs` 匯出）→ `Array<{ id, text, group: string | null }>`：`side` 是 `them` 的列 `them` 與 `both`，`me` 的列 `me` 與 `both`；排序：組照「第一次出現的順序」（內容的順序），沒寫 `group` 的排在最後（`group: null`）；組裡照 `order`，沒寫 `order` 的排在組裡最後，再照 id；內容篩選關掉的不列；沒有範例是空陣列。
2. **載入錯誤**（ContentError，訊息指出欄位）：`text` 空字串或超過 `CALL_MAX`（剛好 `CALL_MAX` 字可以）、`side` 不認得、id 不是 `call_` 開頭。
   （總指揮 2026-12-16：欄位表加必填的 `name`（編輯器清單看的名字，M7-names 要求每種內容都有名稱），6B 轉換器要輸出 `name`；沒寫就用範例的字。）
3. **最高準則的回歸（不變式 3658）**：範例只是可以點的字，**不是白名單**。`callNamesBlock` 的規則不變（只看字數，原因的句子照舊）；任意內容（標點、角括號、引號、符號、全形空白）的稱呼原樣存、`callNamesOf` 原樣回來、存讀之後一樣；交給 AI 的兩條路都原樣：`personFor(state, id)`（`engine/src/shell/ai/people.ts`）的 `call_them`、`call_me`，注入配方 `relations` 那一行的「你叫他「…」」「他叫你「…」」。**範例被內容篩選關掉時，玩家自己打同樣的字照樣存得進去、照樣原樣交給 AI**（篩選只管範例清單，不管玩家寫的字）。
4. pack 測試的第 3 項（玩家自己寫的稱呼）現在就會過：它只用已有的稱呼功能，是最高準則的回歸，6A～6C 不可以讓它變紅。

## 6A 引擎（交給 cpp-feature）

- 可以改的路徑：`engine/src/features/npcs/`（`defineKind` 一行、驗證、`callExamples`、匯出）、`engine/data/schemas/call_example.json`（新，`x-cpp.category: people`、`x-cpp.group` 是「稱呼與傾向的選項」那一組在欄位表裡用的名字）、`engine/data/schemas/index.ts`、`engine/tests/features/0cs-6-call-examples.test.ts`（新）、`engine/tests/pending/0cs-6-call-examples.test.ts`。
- 不可以做的事：**不改 `callNamesBlock` 的規則**（只擋字數；不加任何字詞篩選）；不改 `features/index.ts`；不改 `ui/`。
- 驗收（開工前寫成 pending 測試）：
  1. fixture：`side` 三種各一筆；`callExamples(k, state, 'them')` 列出 `them` 與 `both`；照 group、order 排。
  2. `text` 超過 12 字、`side` 不認得 → 載入錯誤。
  3. 標籤被關掉的不列。
  4. 玩家存一個不在範例裡、而且任意內容的稱呼（12 字以內）：照樣存得進去、`callNamesOf` 原樣回來（最高準則的回歸測試）。

## 6B 轉換器與設計書（交給 cpp-data）

- 可以改的路徑：
  - `docs/systems/NPC_SYSTEM.md` 7.0：加「範例」一段與範例表（6C 的內容）；寫明範例只是填進輸入框，玩家照樣自由填、不篩。
  - `docs/systems/DATA.md`：1.2 加 `call_example`；1.2.1「人物」那一列加 `call_example`；第 337 行拿掉「稱呼範例」；第 8 節（NPC）末尾加一小節「稱呼範例（`call_example`）」。
  - `docs/art/UI.md` 15.2.2：拿掉「稱呼範例之後，高優先」；3.x 人物詳情的稱呼那一段加「範例可以點」。
  - `tools/import/call_examples.py`（新）：讀 NPC_SYSTEM 7.0 的範例表 → `out/call_example.json`。
  - `tools/import/build_all.py` STEPS：加 `('call_examples.py', [])`（沒有依賴）。
- 不可以做的事：不改 `engine/`；不跑 `build_all.py`。

## 6C 內容（交給 cpp-data）

- **24 筆**（建議；量見總覽「要使用者決定的事」）：`them` 12、`me` 12；分組：敬稱（前輩、老闆、師父、大姊……）、暱稱（小貓……）、親近（親愛的……）、職業（醫生、主播……）、玩笑。
- 用城裡的說法（照 NPCS 第 1 節的文字規則）；成年人之間的稱呼；帶成人意味的（例：主人）寫成人細項的標籤。
- 可以改的路徑：`docs/systems/NPC_SYSTEM.md` 7.0 的範例表。
- 不可以做的事：不改稱呼的規則；不加「不能用的字」清單。

## 6D 介面（交給 cpp-ui；排隊用 engine.ts）

- 可以改的路徑：`ui/src/stores/engine.ts`（`people` 區段加 `callExamples(side)`；一行）、`ui/src/dialogs/TalkDialog.vue`（兩個輸入框下各一排可點的範例，點了填進輸入框；玩家照樣可以改）。
- 不可以做的事：不改引擎；不在畫面上加任何篩選或提示「不適合」。
- 驗收：元件測試：點一個範例填進輸入框；再手改成別的字也存得進去。

## 整張的驗收（基於實際遊戲；讀正式包）

已經寫成 `engine/tests/pending/0cs-6-call-examples.pack.test.ts`（第 1、2 項目前會失敗、第 3 項現在就過；packGame，輔助在 `engine/tests/pending/fixtures/0cs-pack.ts`；重建前用 `CPP_0CS_PACK`；做完搬到 `engine/tests/features/0cs-6-call-examples.pack.test.ts`）：

1. 正式包有 24 筆 `call_example`，兩邊各 ≥ 10。
2. 開新遊戲、認識一位 NPC，`callExamples` 兩邊都列得出來；存其中一個（`callNamesDraft` 提交），`callNamesOf` 回來的是它，送給 AI 的人物資料裡的稱呼也是它（`engine/src/features/npcs/ai.ts` 284 的人物行、`engine/src/shell/ai/people.ts` 的 `call_them`）。
3. 存一個玩家自己寫、不在範例裡的稱呼，原樣存、原樣用。

## 完成時回報

改了哪些檔、測試結果；正式包要總指揮重建。不變式寫「(待編號)」。
