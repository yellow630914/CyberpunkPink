# 0kv-D：戰敗事件「共通的結果」續補（使用者 2026-12-18；接 0kv-A、0kv-C）

- 做的人：cpp-feature（子代理）；不提交；沒有改 `ui/src/stores/engine.ts`、沒有碰核心 L0～L5。
- 最高準則：不因審核處理玩家匯入的東西；這張只改匯入器的格式轉換。
- 出處：docs/content/DEFEAT_EVENTS.md：`df_lab_sanatorium`（第 594 行）、`df_lab_field`（第 644 行）、`df_quarantine_field`（第 1143 行）、`df_polluted_imprint`（第 1233 行）、`df_polluted_deep`（第 1275 行）的「**共通的結果**」；`df_polluted_blacklace` 的 `clinic`（第 1187 行起）；`df_bridge_lock_censor`、`df_bridge_lock_raid`、`df_quarantine_center` 的 `hostility_floor`。

## 一、使用者的決定（2026-12-18）

1. 沒有任何選項寫「共通的結果」的五件，除了設計書明寫取消／改寫該效果的選項，全部選項都套用；取消的選項就是不加。habit／memory 沒固定值，不補。
2. `hostility_floor` 改用引擎的 `hostility_floor` 效果（`{ key, amount, days }`），天數跟同一組結果的狀態一樣長（鎖橋 7 天、抑制劑療程 7 天、quarantine_field 3 天）。
3. 補 `df_polluted_blacklace` `clinic` 漏掉的 `cred −1300`。
4. netvigil 先走 plead 5 天再 watch 被 7 天蓋回：維持現狀。

## 二、做了什麼（`tools/import/defeat.py`）

- `COMMON_ALL_OPTIONS`：這五件整件都套，值是不套的選項（取消的選項整個不加）：lab_sanatorium 的 `steal`（設計書「取消 record_leak」）、lab_field 的 `run`（「取消 record_leak」）、quarantine_field 的 `slip`（「沒有療程」）；imprint、deep 沒有。兩段所有選項、每一格（成功失敗都有）都帶；選項自己已寫同種效果的不另加（0kv-C 的規則）。
- `_floors_to_effects`：把 `flag hostility_floor:<勢力>:+N` 換成 `{ kind: hostility_floor, key, amount, days }`，days 取同一組結果裡 `cd_bridge_locked`／`cd_suppressant` 那一筆的天數；找不到就留旗標並記 unresolved（現在一筆都沒有）。對全部戰敗事件做，所以 0kv-C 的兩筆與 censor `argue` 大成功原有的旗標（+5、3 天）一起換。
- clinic 的 `cred −1300` 為什麼沒輸出：`_option` 把「｜」前面的檢定段拆成 prefix，prefix 只拿來找「需要…」，反引號的費用（`` `cred −1300`、義體學 DC 19 ``）被丟掉。現在 prefix 有反引號又不是「需要」開頭的，解成效果，成功失敗每一格開頭各加一份。全檔只有 clinic 一個這種寫法（掃過），其他件沒有變。

## 三、每件補了什麼（正式包 `engine/packs/base/pack.json` 只有戰敗事件變）

- `df_lab_sanatorium`：除 `steal` 外所有選項每格 `flag record_leak:nectar`。
- `df_lab_field`：除 `run` 外所有選項每格 `flag record_leak:nectar`。
- `df_quarantine_field`：除 `slip` 外所有選項每格 `cd_suppressant` 3 天、`hostility_floor suppress 10（3 天）`。
- `df_polluted_imprint`：所有選項（自己沒寫沉溺的）每格 `sink +5`。
- `df_polluted_deep`：同上；`unplug`（失敗 `sink +1`）、`redive`（`sink +2`）、`alone`（失敗 `sink +1`）自己寫了沉溺，照規則不另加。
- 真效果：censor `watch`、raid `scan`／`quiet`：`hostility_floor netvigil 10（7 天）`；censor `argue` 大成功：`netvigil 5（3 天）`；quarantine_center `pay`：`suppress 10（7 天）`。
- `df_polluted_blacklace` `clinic`：成功失敗兩格開頭 `cred −1300`（後面是 0kv-C 的 `sink +5`）。

## 四、`flag hostility_floor:*` 有沒有人讀

查過 engine/src 與 ui/src：沒有任何地方讀這個旗標（`quest/convert.ts` 的 `hostility_floor` 是任務轉換自己的欄位表，不相干），所以旗標不留，整個換成效果。

## 五、沒補的與原因

- `condition habit:<標籤>`（blacklace、imprint、deep）與 imprint 的 `memory`：沒有固定值，沒補（仍記 `not-expressible`，不擋）。
- lab 的「第一段結束時一項橋參數 ±5（看選項）」：沒有反引號、沒有固定值，沒補。
- 取消只能「整個選項不加」：`steal`、`run` 的失敗格（被抓回、被拖回來）設計書沒寫取消，但照使用者的決定整個選項不加；`slip` 的失敗格（chain 到隔離所）也不加療程。
- 先走第一段、第二段的取消選項（`steal`、`run`、`slip`）時，第一段的選項已經立過 `record_leak`／療程，旗標無法收回；這是「沒有去掉效果的寫法」的直接結果，沒另想。
- 設計書的疑義：quarantine_field 設計書沒有任何地方寫 `slip` 以外的取消；`slip` 成功「沒有療程」當成取消。其他沒有矛盾或缺值。

## 六、改到的舊不變式（0kv-C）

- 4057：`flag hostility_floor:suppress:+10` 改成 `hostility_floor suppress 10（7 天）`效果。
- 4058：`flag hostility_floor:netvigil:+10` 改成 `hostility_floor netvigil 10（7 天）`效果；scan 的旗標只剩 `record_leak:netvigil`。
- 4059：「`clinic` 帶 `sink +5`」改成先 `cred −1300` 再 `sink +5`；「lab 兩件、quarantine_field、imprint、deep 不補」整句作廢（改為 0kv-D 不變式 1～3）。
- 測試已同步改：`tools/import/tests/test_0kv_c.py`、`engine/tests/features/0kv-c-defeat-common.test.ts`。`dev/invariants.md` 沒動，請總指揮把上面三條的字改掉。

## 新不變式（4100～4103）

1. （不變式 4100）**lab 兩件（`df_lab_sanatorium`、`df_lab_field`）：除設計書取消 record_leak 的 `steal`、`run` 外，所有選項每格帶 `flag record_leak:nectar`；`steal`、`run` 不帶。**（`engine/tests/features/0kv-d-defeat-common.test.ts`、`tools/import/tests/test_0kv_d.py`）
2. （不變式 4101）**`df_quarantine_field`：除 `slip` 外所有選項每格帶 `cd_suppressant` 3 天與 `hostility_floor suppress 10 days 3`；`df_polluted_imprint`、`df_polluted_deep` 自己沒寫沉溺的選項每格帶 `sink +5`。**（同上）
3. （不變式 4102）**戰敗事件沒有 `flag hostility_floor:*`；每一筆 `hostility_floor` 效果都有 days，與同一組的鎖橋／抑制劑療程天數相同（鎖橋與 quarantine_center 7 天、quarantine_field 3 天、censor argue 大成功 3 天）；效果在引擎裡真的把下限推到 10。**（同上）
4. （不變式 4103）**`df_polluted_blacklace` 的 `clinic` 成功失敗兩格都先 `cred −1300`；檢定前面的費用不再被丟掉。**（同上）

## 七、驗證

- 重建 pack、fixgates、build-content 照流程；check-pack `packs/base/pack.json` errorCount 0。
- Python `test_0k*.py` 201 個全過；vitest 0kv-a、0kv-c、0kv-d、0kq-AN、schemas、M7-core-schema 全過；tsc 乾淨；`python3 tools/docs/check.py` 0 問題。
