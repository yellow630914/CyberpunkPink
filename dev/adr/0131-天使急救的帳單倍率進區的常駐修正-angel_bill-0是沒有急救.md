# 0131：天使急救的帳單倍率 `angel_bill` 進區域效果欄位與區的常駐修正；0 是沒有急救；倍率乘在改寫那一步

- 工單：0kq-AN（使用者 2026-12-18「補天使急救」；來源 dev/work/0kq-C.md 第 13 筆）
- 日期：2026-12-18
- 規格：DEFEAT_EVENTS「會員病房的照顧」（共通的結果 `bill +500`）；DISTRICTS 舊港、鏽帶、地下層的區域規則；DOWNTIME 6.3 節；DATA 第 12 節

## 背景

正式包沒有任何 `angel: true` 的戰敗事件，`choose.ts` 的第一順位（會員資格有效時優先選天使事件）永遠落空；`df_triage_members`（會員病房的照顧）沒有 `angel` 旗標，設計書「共通的結果：`bill +500`」也沒匯入。區域的 `mods` 沒有帳單倍率，舊港「到場時間加倍、帳單加倍」、鏽帶「不保證到」、地下層「沒有急救」沒地方寫（0kq-XC 先把這幾句改成氣氛）。

## 一、欄位叫什麼、放哪

**選項**：(a) 只加 district 的獨立欄位；(b) 加進區域效果欄位（`DISTRICT_MULT_FIELDS`）與區的常駐修正（`STANDING_MOD_KEYS`）；(c) 不動核心，天使事件的帳單由資料寫死三個版本。

**決定**：(b)。`DISTRICT_MULT_FIELDS` 多一個 `angel_bill`（`DistrictStateDef.angel_bill`；`districtMods(...).angel_bill` 照倍率相乘，沒寫是 1），`STANDING_MOD_KEYS` 多 `angel_bill`（區與街區的 `mods` 都收）。區域狀態也能寫（例如將來的大事「急救罷工」）。欄位表 `district_state.json`、`district.json`、`block.json` 同步，`x-cpp` 的 `order` 往後挪一格。

**後果**：核心只多一個倍率欄位，查詢入口、讀法、存檔都沿用 ADR 0045 與 0025，沒有新掛點、新效果種類、報告欄位。

## 二、0 是什麼意思

**背景**：其他倍率欄位都要大於 0（`live_audience: 0.01` 表示「幾乎沒有」）。地下層是「沒有急救」，不是「免費」。

**決定**：`angel_bill` 可以寫 0～10；0＝這裡沒有急救：戰敗時 `choose.ts` 的天使順位不選（會員資格有效也一樣），照一般的順位往下。格式檢查（`multProblems`）多一個「0 可以」的白名單（只有 `angel_bill`），別的倍率仍然要大於 0；訊息寫「要是 0 以上、最多 10 的倍率（0 是沒有急救）」。倍率相乘，所以區的 0 加上任何狀態都還是 0。

**後果**：副本用 `origin.ext.defeat_event` 硬指定一件 `angel: true` 的事件、而所在的區是 0 時，事件照演、帳單照原價（`rewriteOf` 把 0 當 1；沒有急救的區不會自己選到它，硬指定的人自己負責）。

## 三、帳單倍率乘在哪

**選項**：(a) 戰敗流程在接受時另外加一筆帳單；(b) 事件資料裡的 `bill` 效果在改寫那一步（`rewriteEffects`，和扣現金的上限、拿裝備的規則同一處）乘倍率。

**決定**：(b)。`Rewrite` 多選填欄位 `bill`；`rewriteOf(k, state, entry?)` 多一個選填的 entry，entry 是 `angel: true` 才查區的 `angel_bill`。演（交給事件視窗的內嵌事件、chain 帶出來的那一件）、不演（`settleSkipped`、預覽）三條路都經過它，所以預覽、事件視窗、接受三邊的數字一致。只乘新增的帳單（`kind: 'bill'`、`amount > 0`），四捨五入、至少 1；減帳單項目（`item`）不動。不是天使事件（entry 沒給或沒標）不受影響。

**後果**：事件資料自己寫的 bill（例如以後有選項的升級手續費）也會乘；`cred` 的扣款（升級會員 −500）是會費不是帳單，不乘。

## 四、共通帳單怎麼進資料

設計書「共通的結果」沒有對應的事件欄位（匯入器本來就不讀它）。**決定**：不加引擎欄位；匯入器（`tools/import/defeat.py`）讀 `**angel**：true` 與 `**共通的結果**` 裡的「`bill +N`」，把一筆 `{ kind: bill, amount: N, name: 急救費, weeks: 1, pay: either }` 寫進 default 第一段的每一個選項的每一組結果（成功與失敗都有；選項自己寫了 bill 的以選項的為準）。masc、yuri 沒寫段落，照 default，所以不重複。不演（取第一個選項）與演（任何選項）都收一次。DEFEAT_EVENTS 的 `df_triage_members` 多一行 `**angel**：true`。

**後果與限制**：事件視窗的「自由回應」選項（AI 自己寫結果）不經過資料裡的選項，不收這筆帳單；這一點沿用事件視窗的規則，沒有另外補。`df_triage_platinum`（非會員的白金隊長）的共通 `bill +1600` 設計書同樣寫了、匯入器同樣沒讀（其他事件的「共通的結果」也都沒讀）；這張單沒動它，待使用者決定要不要比照補。

## 五、資料的數字

DISTRICTS 的資料括號：舊港 `mods: { angel_bill: 2 }`（原句「帳單加倍」）；鏽帶 `angel_bill: 1.5`（原句「不保證到」，近似成帳單較高，沒有做成機率不到：機率要再加一個欄位與骰面）；地下層 `angel_bill: 0`（原句「沒有急救」）。到場時間加倍沒有做（引擎的天使急救沒有到場時間）。數字暫定。
