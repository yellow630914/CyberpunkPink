# 0kq-AN：補天使急救（使用者 2026-12-18「補天使急救」；dev/work/0kq-C.md 第 13 筆）

- 做的人：cpp-feature（子代理）；不提交；沒有改 `ui/src/stores/engine.ts`。
- 最高準則：不因審核處理玩家匯入的東西；這張沒有碰任何匯入處理（只改我們自己的內容與匯入器的格式轉換）。
- ADR：dev/adr/0131（帳單倍率欄位、0 的意思、乘在哪、共通帳單怎麼進資料）。

## 一、做了什麼

- **匯入器**（`tools/import/defeat.py`）：讀 `**angel**：true` 標 `angel: true`；讀 `**共通的結果**` 的「`bill +N`」，寫成一筆「急救費」（一週、都可以付）放進 default 第一段每個選項的每一組結果。DEFEAT_EVENTS 的 `df_triage_members` 加 `**angel**：true` 並在共通的結果註明轉換方式。正式包只有這一件是 `angel: true`。
- **核心**（`engine/src/core/rules/district.ts`，小改）：`DISTRICT_MULT_FIELDS`、`DistrictStateDef`、`STANDING_MOD_KEYS` 多 `angel_bill`；格式檢查讓它可以是 0（其餘倍率仍然要大於 0）。欄位表 `district_state.json`、`district.json`、`block.json` 同步。
- **戰敗**（`engine/src/features/defeat/`）：`choose.ts` 的天使順位多一個條件「所在的區 `angel_bill` 大於 0」；`body.ts` 的改寫多 `bill` 倍率（新增帳單 × 倍率）；`flow.ts` 的 `rewriteOf` 多選填 entry，天使事件才乘區的倍率（演、不演、chain 三條路）。
- **區域資料**（DISTRICTS 的資料括號，經 `tools/import/mods.py`）：舊港 `angel_bill: 2`、鏽帶 `1.5`（併進「訊號差」那一條，不動行數）、地下層 `0`。DISTRICTS 說明改成實際做的：舊港「來了帳單加倍」、鏽帶「不保證到，來了也收得貴」、地下層「沒有急救」。DATA 第 12 節、DOWNTIME 6.3 節、SITES／DISTRICTS 的 mods 鍵清單同步。
- 沒做：到場時間加倍（引擎的天使急救沒有到場時間）；鏽帶「不保證到」的機率版（近似成帳單 ×1.5，見 ADR）。

## 二、會員與非會員

- 會員（旗標 `story:angel_member`，由 `pth_ripper_end_license` 寫）：任何勢力打贏都先選 `df_triage_members`，帳單 500（舊港 1000、鏽帶 750），地下層不選。
- 非會員：照原本的順位（個別敵人、勢力的預設、通用）；天使急救贏了走 `df_triage_platinum`（白金隊長的順便）。
- 待決定：`df_triage_platinum` 的共通 `bill +1600` 設計書有寫、匯入器沒讀（所有事件的「共通的結果」都沒讀）。現況非會員被天使急救收走時，「照付」選項沒有帳單，會員反而要付 500。要不要比照補（只補這一件，或補所有有 `bill +N` 的共通結果：suppress 的 +1300 也是同一個情形）。

## 三、新不變式（4034～4037）

1. （不變式 4034）**正式包只有 `df_triage_members` 是 `angel: true` 的戰敗事件；它第一段每一個選項的每一組結果都帶一筆 500 的「急救費」帳單，第二段沒有；舊港 `mods.angel_bill` 是 2、鏽帶 1.5、地下層 0，其餘區不寫。**（`engine/tests/features/0kq-AN-angel.test.ts`）
2. （不變式 4035）**會員（`story:angel_member`）戰敗：一般區選到 `df_triage_members`（tier angel），不演與演兩條路的帳單都是 500；舊港 1000、鏽帶 750；地下層（`angel_bill` 0）不選天使事件，照一般的順位往下；非會員不選。** 同一個測試檔。
3. （不變式 4036）**`angel_bill` 只乘 `angel: true` 的事件新增的帳單；別的戰敗事件（例：`df_triage_platinum`）、減帳單項目不動；格式上 `angel_bill` 可以 0～10，別的倍率欄位仍然要大於 0。** 同一個測試檔。
4. （不變式 4037）**整條路：會員在舊港打輸、接受之後，`state.ext.bills` 多一筆 1000 的「急救費」；地下層的會員與一般區的非會員沒有這一筆。** 同一個測試檔。

## 四、驗證

- check-pack 錯誤 0；`tsc --noEmit` 乾淨；新增的測試與 defeat、district、schemas、data 相關測試全過；Python 相關測試；`python3 tools/docs/check.py` 0 個問題（結果見交回報告）。
- 舊測試只動一處：`engine/tests/features/M7-engine-E.test.ts` 的鍵清單（區 11 個、街區 10 個）。
