# UI-NPC-LOOK-1（生成 NPC 的外貌上畫面；cpp-ui 2026-12-05）

- 派工：總指揮。接 NPC-GEN-1（引擎的 `npcView.look`、`npcLookText`、`npcOutfit`）。規格：UI.md 3.9 節（說話視窗）與人物詳情（描述分外觀、穿著、性格）。

## 範圍

1. 名冊詳情的「描述」三段：固定 NPC 讀 `npcDescOf`（`view.desc`），生成的人讀 `view.look`；沒有的段不畫。
2. 說話視窗左欄、名字與身分下面：可折疊的「外觀」（外觀、穿著兩段）。
3. Bug：說話視窗共同記憶用 `recall`（AI 檢索，不限這個人）。改成只列這個人參與過的，新到舊。
4. 外觀文字送進 AI 的人物描述與立繪的描述。

## 做了什麼

- **畫面**：`lib/peopleView.ts` 新 `descRows(view)`（只排文字：desc 優先，沒有就用 look；空段濾掉）。`RelationsDialog.vue` 的描述改用它。`TalkDialog.vue` 新 `<details data-look>`。
- **折疊的預設（我的判斷）**：桌機展開，手機寬度（720px 以下）收起。理由：說話視窗的目的是看著人說話，外觀是主要資訊；手機版左欄在最上面，展開會把對話與互動選單推到第二屏。照 LiveGoals 的 matchMedia 寫法，沒有 matchMedia 的環境（測試）照桌機。
- **共同記憶**：引擎 `features/npcs/memory.ts` 新 `memoriesWith(state, id)`（who 有他、時間新到舊、同刻照記下的順序倒過來），從 index 匯出。store 的 `people.memoriesOf` 改用它；TalkDialog 改用 `people.memoriesOf`。名冊詳情本來就用 `memoriesOf`（只篩人），現在順序也是新到舊。`people.recall` 留著（M2 測試在比它），畫面不再用。
- **AI 與立繪（先查的結果）**：
  - 立繪描述（`features/npcs/subject.ts` `answerSubject`）與 AI 人物描述（`shell/ai/people.ts` `profileFor`）原本只讀 `npcDescOf`，生成的人不是固定 NPC，所以是空的。
  - 接上：`profileFor` 在沒有 desc 時用 `npcView.look`（body 當外觀、outfit 當穿著）；`answerSubject` 在沒有 desc 且是生成的人時用 `npcLookText`（外觀與穿著，換行相接）。
  - `describe.ts`（提示的人物欄位層）NPC-GEN-1 已接，沒改。
  - 只在畫面層的 `text` 加字，不改 facts；穿著是這一週的那一套，立繪的圖片快取鍵（`data-image-key` 的 subject）沒動。
- 沒有寫任何規則在元件裡；沒有發現 ui/ 裡需要回報搬走的新規則（本單範圍內）。

## 測試

- `ui/tests/people/UI-NPC-LOOK-1.test.ts`：5 項（descRows；生成的人在說話視窗有 details、外觀、穿著、沒有性格段；固定 NPC 的有無對應；共同記憶不含別人的、新到舊、說話視窗依此顯示；profileFor 與 answerSubject 帶外貌句子）。5 passed。
- `ui/tests/people` 全部 84 passed；`engine/tests/features/NPC-GEN-1.test.ts` 30 passed；含 profileFor／answerSubject／image.subject 的引擎測試 6 檔 160 passed。
- `vue-tsc --noEmit` 過。引擎 `tsc --noEmit` 見回報。`python3 tools/docs/check.py` 見回報。
- 沒跑全套。

## 問題

- **NL1 名冊詳情沒有渲染層測試**：選人的狀態在元件內部，SSR 渲染看不到選中的畫面，所以名冊詳情只由 `descRows` 單元測試加原始碼比對保證。(a) 維持；(b) 給 RelationsDialog 一個 `sel` 的 prop／路由參數。建議 (a)。
- **NL2 生成的人沒有性格段**：`npcView` 的 look 只有 body／outfit；性格由 AI 填表 flavor_roster 寫進 actor.ext.flavor，現在顯示在詳情的另一塊（flavor）。(a) 維持，兩塊並存；(b) 把 flavor 的外觀、性格併進描述三段。建議 (a)，(b) 要引擎先定 flavor 與 look 誰蓋誰。
- **NL3 立繪描述每週穿著會換**：`answerSubject` 的文字含這一週的穿著；若立繪有快取鍵只看 id，換週後畫面與圖片的衣服可能不同。(a) 維持（Q7 之後單品改物品 id 一起處理）；(b) 立繪的描述只給外貌句子。建議 (a)。
- **NL4 手機預設收起靠 matchMedia 只在載入時判斷**：視窗大小之後改變不會重設（使用者手動開合優先）。建議維持。

## 改了哪些檔

- 引擎：`engine/src/features/npcs/memory.ts`、`engine/src/features/npcs/index.ts`、`engine/src/features/npcs/subject.ts`、`engine/src/shell/ai/people.ts`
- 介面：`ui/src/stores/engine.ts`、`ui/src/lib/peopleView.ts`、`ui/src/dialogs/TalkDialog.vue`、`ui/src/dialogs/RelationsDialog.vue`、`ui/tests/people/UI-NPC-LOOK-1.test.ts`（新）
- 文件：`docs/art/UI.md`（3.9 說話視窗一段）、`dev/work/UI-NPC-LOOK-1.md`（新）

## 使用者本機怎麼看

`cd ui && npm run dev`，開新遊戲（示意世界包，demo 開著）。走到有人的地方，「附近的人」點「談」；生成的 NPC 在櫻町、玻璃岸、四十二番街這幾區比較多。左欄名字下面有「外觀」折疊塊；名冊（關係）選一個生成的人，詳情的「描述」會有外觀與穿著。何伯（固定 NPC）說話時右欄只剩他自己的記憶。

## 總指揮審定（2026-12-05）
- NL1：(a)。
- NL2：(a) 兩塊並存。
- NL3：(a)，和 NPC-GEN-1 的 Q7 一起處理。
- NL4：維持。
