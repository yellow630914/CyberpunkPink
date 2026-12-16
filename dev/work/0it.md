# 0it：夜后「牆薄一點」沉溺到 100 時保底送一次

- 來源：dev/work/0ir-m.md 第四節第 1 條（夜后的「牆薄一點」很難碰到）；使用者 2026-12-16 決定：**條件第一次成立時（沉溺到 100 以上而且夜后的門開著），直接送一次這件事件；之後照原本的機率。**
- 做的人：cpp-feature（導演 L6）。不提交；總指揮驗證後提交。沒有碰 `ui/src/stores/engine.ts`、沒有碰核心（L0～L5）。
- 最高準則：不因審核處理玩家匯入的東西；所有角色都是成年人。這一張沒有碰任何匯入處理；題材篩選照現有規則（`eventOpenable`、`lure_open` 的 filter），沒有另加。

## 一、做法與理由

做成**事件的通用欄位 `guarantee_once`**（布林，選填），放在導演（`engine/src/features/director/`），資料驅動：

- 意思：事件的 `requires`、`where`、`when`、`repeat_days` 與內容篩選**第一次全部成立的那個觸發點**（`triggers` 寫的，這裡是 `daily`）一定放行；不擲範圍的機率、不看範圍的冷卻與每天上限（和 event_seed「長出來」的事件走同一條路：候選的 `forced`，不受每回合通知上限管）。
- 只保一次：放行過就把事件 id 記進 `state.ext.director.guaranteed`（整份導演狀態裡，進存檔、跟著回退）。**不論是保底放行、還是之前被隨機抽到放行，都算「送過」**，之後不再保底，照原本的機率與 `repeat_days`。
- 條件沒成立、被玩家的題材篩選關掉（`eventOpenable`；夜后的門被 `ai:夜后` 關掉時 `lure_open` 不成立）的那一次不送、也不記，等成立的下一個 `daily` 才送。
- 排進延後佇列的（別的活動擋著）還沒放行就還沒記；從佇列放行時才記（`recordRelease`）。佇列過期作廢時，下一個 `daily` 條件還成立就再保底一次（因為還沒真的送出）。
- 不能和 `chain_only` 同寫（`eventProblems` 擋）。

為什麼不做在 lure 功能自己的規則：蠱惑的抽法（中間人、20%）只是範圍 `rogue_ai` 的機率加事件的 `requires`，lure 沒有自己的「抽」的規則，條件也全在事件資料裡；放在導演做成通用欄位，資料與設計書一看就懂，其他「條件很嚴、隨機抽要等很久」的門之後也能用。lure 與導演之間沒有新增任何互相 import。

資料流：設計書 `docs/content/LURE_EVENTS.md`「牆薄一點」的類型一行寫 `` `guarantee_once: true` `` → 轉換器 `tools/import/lib/ev_where.py`（`parse_type`）讀走 → `tools/import/events.py` 寫成 `guarantee_once: true` → 重建 `engine/packs/base/pack.json`。整個正式包只有這一件寫保底。

## 二、改了哪些檔

| 檔 | 改了什麼 |
|---|---|
| engine/src/features/director/model.ts | `EventEntry.guarantee_once`；`eventProblems` 檢查型別、不能和 `chain_only` 同寫；`DirectorState.guaranteed`（`directorOf` 讀回）；`EligibleOpts.only`（只看指定的幾件） |
| engine/src/features/director/flow.ts | `collect`：每個觸發點先查還欠保底的事件（`guaranteeOwed`），過了 `eligibleEvents` 的全部篩選就當 `forced` 候選；`recordRelease`：放行時記進 `guaranteed` |
| engine/data/schemas/event.json | 欄位 `guarantee_once`（含範例） |
| docs/systems/EVENTS.md、docs/systems/DATA.md | 2.1 節欄位表與資料格式寫上 `guarantee_once` |
| docs/content/LURE_EVENTS.md | 「牆薄一點」類型一行加 `` `guarantee_once: true` `` 與使用者決定 |
| tools/import/lib/ev_where.py、tools/import/events.py | `parse_type` 讀 `guarantee_once`；`convert_one` 寫進事件 |
| engine/packs/base/pack.json、tools/import/dict/districts.json | 重建的結果（lore_entry 328；districts.json 只是 DATA.md 多一行造成的行號出處更新） |
| engine/tests/features/0it.test.ts、tools/import/tests/test_0it.py | 新測試 |

## 三、新不變式（3386～3392）

編號由總指揮和其他 session 協調後再填。

| 暫號 | 內容 | 測試 |
|---|---|---|
| 3386 | 事件寫 `guarantee_once` 時，條件第一次全部成立的那個觸發點一定放行（範圍的機率是 0 也送），並記進 `state.ext.director.guaranteed` | engine/tests/features/0it.test.ts「條件成立的第一個 daily 一定送出」 |
| 3387 | 條件沒成立（或被題材篩選關掉）的觸發點不送、不記；成立的下一個觸發點才送 | 同檔「條件沒成立不送」「被玩家的題材篩選關掉的不送」 |
| 3388 | 只保底一次：送過之後條件照樣成立也不再保底；之後照範圍的機率與 `repeat_days`（間隔內不來、過了又來，`guaranteed` 不變） | 同檔「只保底一次」「保底之後照原本的機率與 repeat_days」 |
| 3389 | 別的活動擋著時保底延後，沒放行就不記，從佇列放行時才記、不重複排隊 | 同檔「別的事件視窗開著時延後」 |
| 3390 | `guarantee_once` 要是布林、不能和 `chain_only` 同寫 | 同檔「格式」 |
| 3391 | 正式包「牆薄一點」（`wa_mm_queen_thin`）寫 `guarantee_once`，整包只有它；沉溺 100 以上且夜后的門開著時第一個 `daily` 一定送出並記保底；沉溺 99、門被 `ai:夜后` 關掉時不送、不記，打開後才送 | 同檔「正式包：夜后『牆薄一點』」四條 |
| 3392 | 轉換器讀類型一行的 `` `guarantee_once` `` 與 `` `guarantee_once: true/false` ``；「牆薄一點」轉出 `guarantee_once: true`，包裡只有這一件 | tools/import/tests/test_0it.py |

## 四、驗收

- `engine`：`NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit` 無錯；`tests/features/0it.test.ts` 12 條全過；相關的 layers、M2-director、M6-director-seams、M6-director.whitebox、M7-engine-G、0hi-seed-repeat、0ir-m、0ip-b、tests/data/schemas、M7-data-packs、0h-content-fixes、smoke/invariants-doc 全過。
- `python3 tools/docs/check.py`：0 個問題。`python3 -I -m unittest discover -s tools/import/tests`：1294 條全過。
- 正式包重建後 lore_entry 328；`npm run check-pack -- --mode base packs/base/pack.json` 沒有問題。

## 五、遇到的問題（沒動）

- `engine/tests/features/M7-small-5-downstream.test.ts`「三件委託通知的 start_commission 帶 on_done」紅：它還期待 `wa_mm_queen_thin` 的 `on_done` 旗標是 `queen_wall_1`，但 0ip-B 起正式包寫 `story:queen_wall_1`。這是這張單之前就有的紅燈（與保底無關），測試的期待值要改成 `story:queen_wall_1`。
- 範圍 `rogue_ai` 在 `engine/data/rules/event_scopes.json` 的 `daily` 機率是 0.1（工單背景寫的 20% 在 LURE_EVENTS 文件），這張單沒動機率；保底不吃這個機率。
