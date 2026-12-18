# 0kv-C：戰敗事件「共通的結果」帳單以外的效果補匯入（使用者 2026-12-18；接 0kv-A）

- 做的人：cpp-feature（子代理）；不提交；沒有改 `ui/src/stores/engine.ts`、沒有碰核心 L0～L5。
- 最高準則：不因審核處理玩家匯入的東西；這張只改匯入器的格式轉換。
- 出處：docs/content/DEFEAT_EVENTS.md 各件的「**共通的結果**」：`df_bridge_lock_censor`（第 515 行）、`df_bridge_lock_raid`（第 561 行）、`df_triage_platinum`（第 699 行）、`df_quarantine_center`（第 1106 行）、`df_polluted_blacklace`（第 1197 行）。

## 一、使用者的決定（2026-12-18）

1. `df_triage_platinum` 的「問她那一項」（ask）失敗（設計書「她說你想太多，照收」）也收同一筆 1600「手術費」（一週、都可以付）。
2. 共通的結果裡帳單以外的效果也補匯入，用引擎現成效果；套用範圍同帳單：選項那一行寫了「共通的結果」才套；自己已寫同種效果的不另加。

## 二、做了什麼（`tools/import/defeat.py`）

- `_common_effects`：把「共通的結果」裡反引號的小句（bill 除外）交給共用的 `parse_clause` 讀；condition 後面括號寫「N 天」的，days 取 N。`condition habit:<標籤>`（標籤要抽）與沒寫內容的 `memory` 寫不成固定效果，略過並記進 unresolved（`not-expressible`，不擋）。
- `_put_common_effects`：寫進 default 各段裡 id 在名單內的選項的每一組結果；選項自己已寫同種效果（同 kind；condition 同 id；flag 同 key，`hostility_floor` 同勢力算同種）的那一種不另加。masc／yuri 是 `inherit default.stages.N`，自動帶到。
- `_common_option_ids`：選項那一行的「第二段的共通的結果」（censor 的 endure、rush 的「鎖橋照判：第二段的共通的結果」）是指到後面一段，不算該選項自己套。
- `ASK_FAIL_BILL`／`_put_ask_fail_bill`：`df_triage_platinum` 的 `ask` 的 `fail`（與 `fumble`，沒有就不加）多共通的帳單。
- 「抑制劑療程」＝資料裡的 `cd_suppressant`（`condition_defs.json`：名字「抑制劑療程」、預設 7 天；匯入器的名字表已對上），days 照設計書寫的 7、3 天給。
- 現成寫法：`flag record_leak:<勢力>` 與引擎 `record_leak` 效果寫的旗標同一個 key（`medical/leak.ts`），照 df_bridge_lock_raid scan 已有的寫法；`flag hostility_floor:<勢力>:+N` 照 df_bridge_lock_censor argue 已有的寫法（旗標）；`sink`、`condition`、`memory` 是現成效果。

## 三、每件補了什麼（正式包只有這五件變）

- `df_triage_platinum`：第一段 `pay` 多 `flag record_leak:angel`；`ask` 失敗多 1600「手術費」（成功仍是 1120；`split`、`complain` 不動）。
- `df_quarantine_center`：第二段 `pay`（付錢，走）多 `cd_suppressant` 7 天、`sink −3`、`flag hostility_floor:suppress:+10`（帳單 1300 是 0kv-A）。
- `df_bridge_lock_censor`：第二段 `watch`（選項那一行寫「共通的結果」）多 `cd_bridge_locked` 7 天、`flag hostility_floor:netvigil:+10`。
- `df_bridge_lock_raid`：第一段 `scan`、第二段 `quiet` 多同樣兩筆（scan 原有的 `record_leak:netvigil` 不動；quiet 是成功與失敗兩格都加）。
- `df_polluted_blacklace`：第一段 `clinic`（「沉溺照共通的結果漲」）成功與失敗兩格多 `sink +5`。

## 四、沒補的與原因（交回總指揮）

- `df_lab_sanatorium`、`df_lab_field`（`flag record_leak:nectar`）、`df_quarantine_field`（`cd_suppressant` 3 天、`flag hostility_floor:suppress:+10`）、`df_polluted_imprint`、`df_polluted_deep`：沒有任何選項那一行寫「共通的結果」，照規則一個都沒套（unresolved 記 `field-mismatch`，不擋）。lab 兩件的設計書有「取消 record_leak」的選項（steal、run），意思像是「預設全部都有、少數取消」；要不要改成這兩件所有選項都套，請決定（取消的那兩個選項沒有現成的「去掉旗標」寫法，要另想）。
- `condition habit:<標籤>`（blacklace、imprint、deep）：標籤要從表抽、或寫「印記的標籤」，設計書自己在選項裡暫以「束縛」「溺愛」代表；沒有固定值，沒補。imprint 的 `memory`（地點、名字、約三選一）沒寫哪一則，沒補（選項 truth、leave 已自己寫 `memory $a 一個沒赴的約`）。imprint 的 `sink +5`、deep 的 `sink +5` 因選項沒寫「共通的結果」而沒套。
- `hostility_floor` 現在寫的是旗標（和既有寫法一致），引擎的 `hostility_floor` 效果在戰敗事件裡「必須寫 days」，設計書的共通的結果只寫 +10 沒寫天數，所以旗標不會讓下限真的生效；要生效得有人決定天數（設計書沒寫，沒猜）。
- netvigil 的語意缺口：設計書說「第一段的選項已經寫了鎖橋天數的，以選項的天數為準，第二段的共通的結果只算沒寫天數的」，這是「前面有沒有寫天數」的執行時判斷，資料寫不成；現在 `watch`、`quiet` 無條件加 7 天，玩家先走 `plead`（5 天）再走 `watch` 時，鎖橋會被 7 天蓋回去。raid 的 `quiet` 設計書只寫「成功：共通的結果」，失敗也加是照統一規則（失敗「用他們的方法」本來也是上鎖）。
- 設計書的 clinic（`cred −1300`）在資料裡沒有輸出（既有問題，不是這一張），未動。

## 五、0kv-A 的不變式 4052 被改到

- 4052 原寫「自己寫了帳單的選項（分期、問她那一項、投訴、少一行）不另加」；現在 `ask` 失敗另加 1600（成功仍只有 1120）。`test_0kv_a.py`、`0kv-a-defeat-bills.test.ts` 的 `ask` 斷言已改成 `[1120, 1600]`。其餘（split 600、complain 800＋200、refuse 1120、沒提共通的結果的選項不帶）不變。

## 新不變式（4056～4059）

1. （不變式 4056）**`df_triage_platinum`：`pay` 帶 `flag record_leak:angel`；`ask` 失敗帶一筆 1600「手術費」（一週、都可以付），成功仍是 1120；`split`、`complain` 不帶旗標。**（`engine/tests/features/0kv-c-defeat-common.test.ts`、`tools/import/tests/test_0kv_c.py`）
2. （不變式 4057）**`df_quarantine_center` 第二段 `pay` 帶 `cd_suppressant` 7 天、`sink −3`、`flag hostility_floor:suppress:+10`；`informant`、`escape` 與第一段不帶。**（同上）
3. （不變式 4058）**netvigil 兩件：選項那一行寫「共通的結果」的選項（censor 的 `watch`、raid 的 `scan` 與 `quiet`）帶 `cd_bridge_locked` 7 天與 `flag hostility_floor:netvigil:+10`；自己寫了鎖橋天數的選項、指到「第二段的共通的結果」的選項（`plead`、`argue`、`endure`、`rush`、`trick`、`info`）不另加。**（同上）
4. （不變式 4059）**`df_polluted_blacklace` 的 `clinic` 帶 `sink +5`；沒有任何選項寫「共通的結果」的事件（lab 兩件、quarantine_field、imprint、deep）不補。**（同上）

## 六、驗證

見交回報告（check-pack 錯誤 0、相關測試、docs 檢查）。
