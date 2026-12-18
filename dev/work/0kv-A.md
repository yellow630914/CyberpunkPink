# 0kv-A：戰敗事件「共通的結果」的帳單補匯入（使用者 2026-12-18「所有戰敗事件共通的結果的帳單全部補匯入」；接 0kq-AN）

- 做的人：cpp-feature（子代理）；不提交；沒有改 `ui/src/stores/engine.ts`、沒有碰核心 L0～L5。
- 最高準則：不因審核處理玩家匯入的東西；這張只改匯入器的格式轉換。
- 出處：docs/content/DEFEAT_EVENTS.md 的 `df_triage_platinum`（第 699 行）、`df_quarantine_center`（第 1106 行）的「**共通的結果**」；`df_triage_members` 是 0kq-AN（第 747 行）。

## 一、盤點（DEFEAT_EVENTS 每一件的「共通的結果」）

- 有帳單的只有三件：`df_triage_members` `bill +500`（0kq-AN 已補）、`df_triage_platinum` `bill +1600`（手術費）、`df_quarantine_center` `bill +1300`（療程費）。
- 其餘的共通的結果沒有帳單：`df_lab_sanatorium`、`df_lab_field`（`flag record_leak:nectar`）、`df_quarantine_field`（`condition 抑制劑療程` 3 天、`flag hostility_floor`）、`df_polluted_blacklace`／`_imprint`／`_deep`（`sink +5`、`condition habit:…`、`memory`）、netvigil 兩件（`condition 鎖橋`、`flag hostility_floor`）。這些「帳單以外的效果」這一張不補（見下），列出交回。

## 二、做了什麼

- `tools/import/defeat.py`：
  - 「**共通的結果**（註記）：」這種標籤後面接括號註記的寫法，通用的欄位讀法讀不到（`df_triage_platinum`、`df_quarantine_center` 都是），新增 `_common_body` 直接看原行。
  - `_common_bill(body, named)`：非天使事件的帳單名字取 `bill +N` 後面括號的第一個詞（手術費、療程費）；天使事件維持「急救費」。
  - `_common_option_ids`：選項那一行（反引號外）寫了「共通的結果」的選項 id。
  - `_put_common_bill(…, only_ids)`：有給名單時，只寫進 default 各段裡 id 在名單內的選項的每一組結果；選項自己寫了帳單的不另加（照設計書「以選項的為準」）。masc／yuri 都是 `inherit default.stages.N`，自動帶到。
- 正式包：`df_triage_platinum` 第一段 `pay`（照付）多 1600「手術費」；`df_quarantine_center` 第二段 `pay`（付錢，走）多 1300「療程費」。pack 只有這兩處變。

## 三、語意判斷

- 設計書把「共通的結果」當成「選項寫了『共通的結果』四個字，才套用」：`pay` 選項是「`共通的結果`；`time 6`、`move …`」，其他選項（分期、問她、投訴、線人、逃單）自己寫了帳單或寫「不寫 bill」。所以不是「每個選項都套」。
- `df_triage_members` 是例外（0kq-AN 已定）：設計書那一件明寫「轉換器把這一筆寫進第一段每一個選項」。
- `angel_bill` 倍率只乘 angel: true 的事件（不變式 4036）；這兩件不是 angel，帳單不乘。

## 四、沒補的與原因

- `df_triage_platinum` 的 `ask` 失敗（她說你想太多，照收）：設計書只寫「照收」，沒寫「共通的結果」，沒補，所以失敗時沒有帳單；要不要補 1600 請總指揮決定。
- 帳單以外的共通效果（`flag record_leak:angel`、`condition 抑制劑療程`、`sink −3`、`flag hostility_floor:suppress:+10`，以及上面一節其餘事件的共通效果）：這一張只補帳單；`condition 抑制劑療程` 資料裡沒有對應的現成條件 id（選項裡用的是 `cd_suppressant`），不確定，沒補。
- 設計書的標籤寫法不一致（有的是 `**共通的結果**：`，有的接括號註記）；這一張沒有改共用的欄位讀法。

## 新不變式（4052～4053）

1. （不變式 4052）**`df_triage_platinum` 第一段「照付」帶一筆 1600 的「手術費」帳單（一週、都可以付）；自己寫了帳單的選項（分期、問她那一項、投訴、少一行）不另加，沒提「共通的結果」的選項不帶；`df_quarantine_center` 第二段「付錢，走」帶一筆 1300 的「療程費」，第一段與逃走不帶、線人維持 650；不演版走第一個選項時，default／masc／yuri 都多這一筆。**（`engine/tests/features/0kv-a-defeat-bills.test.ts`、`tools/import/tests/test_0kv_a.py`）
2. （不變式 4053）**這兩件不是天使事件，`angel_bill` 倍率不乘：舊港照樣是 1600、1300。**（同上）

## 五、驗證

見交回報告（check-pack 錯誤 0、tsc 乾淨、相關測試、docs 檢查）。
