# M7-small-17：任務的效果指到前公司與出身的中間人

- 狀態：完成（待總指揮審定）
- 規格出處：dev/work/M7-small-15.md 問題 1 與總指揮審定（選 (a)）；DATA 14.4、14.6 節；EVENTS 2.1 節；dev/adr/0070 第三節、dev/adr/0056 第五節。
- 決定：dev/adr/0071。不變式 2682～2684（dev/invariants.md「M7-small-17」）。
- 可以改的路徑：engine/src/features/quest/、engine/tests/features/M7-small-17.test.ts、docs/systems/DATA.md（只用 Edit）、dev/。
- 沒碰：ui/、gear／equip／home、tools/import/、docs/content/、核心。

## 做了什麼

- 新檔 `engine/src/features/quest/roles.ts`：
  - `usesPcToken(value)`：整份結構（字串、物件的鍵）裡有沒有 `$pc`、`$pc.<屬性>`（整個字串，或結尾的 `_$pc.<屬性>`）。
  - `pcIds(k, state)`：對主角問掛點 `director.role`（同一個掛點、同一份 creation 的回答），整理成 `{ pc, 'pc.corp', 'pc.fixer', 'pc.fixer_npc' }`。
  - `settlePcTokens(k, state, list)`：用核心的 `fillPlaceholders` 換；換完還有 `$pc…` 的（沒有那個屬性）整筆略過、不報錯；沒用到代號的原樣、不問掛點；`feed`、`later` 只換不略過。
- `quest/run.ts`：`Run.effects()` 在 `k.effects.resolve` 之前呼叫 `settlePcTokens`。這是任務結算唯一的效果入口（任務點的結果、結局 reward、期限 on_expire、extra、dress、feed／later），所以全都有。
- `quest/convert.ts`：`validateEffects` 對含主角代號的效果略過格式檢查（key 是代號、載入時查不到勢力），種類有沒有人註冊照舊在 `convertEffects` 擋。和事件的 `effectItemProblems` 一致。
- docs/systems/DATA.md：14.4 節加一條「任務效果的主角代號」（寫法與規則）；第 1.3 節「出身的記號」那一列把「任務沒有代號的機制」改成指向它。
- dev/invariants.md（2682～2684）、dev/adr/0071、本檔。

### 為什麼不 import director、怎麼重用

L6 之間不能互相 import，所以不能用 `director/roles.ts` 的 `roleAttrs`。共用了：掛點 `director.role`（型別全域可見，quest 只呼叫 `k.hooks.run`）、回答的功能 creation（沒改）、換代號的核心函式 `fillPlaceholders`。重複的只有約十行「對主角問掛點、把回答整理成 `pc.<屬性>`」。見問題 1。

## 任務文件的寫法對照（給 DOC-Q4、DOC-Q5、IMP-47）

寫法照事件（`kind { 欄位: 值 }`），位置參數照 DATA 14.6 的表。效果的鍵一律叫 `key`。

| 想表達 | 任務文件寫 | 轉成資料（位置參數） | 轉成資料（物件） |
|---|---|---|---|
| 前公司的好感 +3 | `favor { key: $pc.corp, amount: 3 }` | `["favor", "$pc.corp", 3]` | `{ "kind": "favor", "key": "$pc.corp", "amount": 3 }` |
| 前公司的敵對值 +N | `hostility { key: $pc.corp, amount: N }` | `["hostility", "$pc.corp", N]` | 同上換 kind |
| 第一個中間人的親密度 +N | `affinity { key: $pc.fixer_npc, amount: N }` | `["affinity", "$pc.fixer_npc", N]` | `{ "kind": "affinity", "key": "$pc.fixer_npc", "amount": N }` |
| 前公司的好感 +3，只有企業出身才給 | 不用另外寫條件：非企業出身那一筆自己略過 | 同上 | 同上 |
| 依出身分支（例：企業出身多一段話） | 條件 `origin { corp: true }`、`not origin { corp: true }`（M7-small-15） | | |

- 有效的代號只有 `$pc.corp`（前公司的勢力 id）、`$pc.fixer`（fixer id）、`$pc.fixer_npc`（中間人的 NPC id）、`$pc`（主角 id）。`$pc.fixer` 目前沒有吃 fixer id 的效果，先備著。
- 非企業出身沒有 `$pc.corp`、蜂巢出身沒有中間人：那一筆整筆略過，不報錯、不留警告；同一份結果的別的效果與旗標照常結算。
- 結果、結局 `reward`、`on_expire` 都可以寫；條件不用代號（條件讀 `origin`）。
- **工單舉的 `好感 { faction: $pc.corp, amount: 3 }` 不是引擎的寫法**：效果叫 `favor`（沒有「好感」這個 kind），勢力放在 `key`，沒有 `faction` 欄位（DATA 14.6 位置參數表：`affinity`、`favor`、`hostility`……是 `key`、`amount`）。DATA 已照這個寫。

## 驗收

- `engine/tests/features/M7-small-17.test.ts`（9 條，用真的 `buildCreationReport` 建角，所以出身的記號就是建角寫的）：
  - 2682：企業出身完成任務點，前公司（選的那一家）的好感 +3、別家不動；選另一家就加另一家；物件寫法與 `hostility` 同樣；舊港、蜂巢、沒有記號的主角，同一筆整筆略過、不報錯、不動任何企業，同份結果的別的效果與旗標照常；
  - 2683：中間人的親密度（企業出身阿蓮、舊港出身陸伯，另一位不動）；兩個代號同一份結果各算各的；蜂巢（沒有中間人）與沒有記號的主角略過；
  - 2684：載入時含代號的效果通過 `questProblems`、沒人註冊的種類照舊擋（載入丟錯）；`usesPcToken` 的邊界（`$500`、`$a.faction` 不算）；沒用到代號的效果原樣結算。
- 結果：
  - M7-small-17 9 條全過。
  - quest 相關 16 檔全過（M6-quest、M6-quest-run、M6-quest-start、M6-quest-check.whitebox、M6-quest.whitebox、M6-fix-quest-people、M6-legend、M6-dress、M6-sites、M6-npc-rel、M7-small-12、M7-world-gaps、M7-quiet-moves、M7-tuning-engine、M7-small-15、tests/smoke/m6-whitelist）；另跑 `invariants-doc`、`tests/data/schemas`、`core/layers`、`m6-layers` 全過。
  - 紅 1，**不是這張單的**：`tests/smoke/m5-layers.test.ts` 的 `data/formal.ts → @engine/packs/base/pack.json`（`ui/` 的 import，M7-small-15 回報過同一條，等 M7-small-16／UI-formal-2）。
  - `npx tsc --noEmit` 0 錯；`python3 tools/docs/check.py` 0 個問題（63 個檔案）；`npm run check-pack -- packs/base/pack.json` 0 錯（865 警告）。注意：中途有一次跑出 8 個錯，但 `errors` 陣列是空的，隔一會再跑連續兩次都是 0 錯；`packs/base/pack.json` 當時正被別張單改，疑似是那個時間差，我沒有改任何包的檔。

## 要總指揮決定的問題

1. **要不要把 `roleAttrs` 搬進核心，讓 quest 和 director 真的共用？**
   - 背景：L6 之間不能 import，quest 只好自己寫約十行問 `director.role` 的程式（`quest/roles.ts` 的 `pcIds`），回答的格式檢查（鍵的格式、值要是不空的字串）和 `director/roles.ts` 的 `roleAttrs` 各一份。
   - 影響：兩份的規則現在一致；以後 `director.role` 的格式變了要兩邊一起改。
   - 建議：先不動（只有兩處、十行）。以後第三個功能要用，再請 cpp-architect 把 `roleAttrs` 搬到核心（L4，和 `fillPlaceholders` 放一起）。
2. **IMP-47 的 q_lang 要能讀 `favor { key: $pc.corp, amount: 3 }`，而且不能拿 `$pc.corp` 去查勢力字典。**
   - 背景：`tools/import/lib/q_lang.py` 的 `_AFF` 只讀「X 的親密度 +N」，勢力好感走 `parse_clause`；兩者都會查 NPC／勢力名。我沒有碰 tools/import。
   - 建議：IMP-47 照上表的寫法，把 `kind { key: $pc.… }` 整段當封閉寫法原樣轉成物件效果；散文「前公司的好感 +3」若要讀，只認「前公司」「第一個中間人」兩個詞對應 `$pc.corp`、`$pc.fixer_npc`。
3. **DATA 的位置**：工單指定補在 14.4，我照辦（14.4 加一條，1.3 節「出身的記號」改成指向它）；效果本身的表在 14.6，如果想集中，可以把這條搬到 14.6 的「效果的位置參數表」下面，內容不用改。
4. **（過程）** 我用 python 一次性腳本改了 DATA.md 與測試檔的幾處字串，沒有用 Edit；結果檔案正確（docs/check 0 問題、測試全過），下次照規定用 Edit。

## 總指揮審定（2026-12-06）

- 收下。任務效果現在可以用 `$pc.corp`、`$pc.fixer`、`$pc.fixer_npc`；主角沒有這個屬性時，整筆效果略過（ADR 0071）。對照表在 DATA 14.4。
- Q1：先不搬，等第三個功能要用時再搬進核心。
- Q2：交 IMP-47 照建議做。封閉寫法照原樣轉，不查字典；散文裡的「前公司」對 `$pc.corp`、「第一個中間人」對 `$pc.fixer_npc`。
- Q3：留在 14.4。
- 用 python 改檔違反了規則；因為結果正確，這次收下，記一筆。
