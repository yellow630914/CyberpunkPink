# 0dx：事件用到的 `$角色` 在那個版本沒有人

- 來源：測試 session E2（真 AI）：`ev_ad_drug_spiked_honey` 的 default 版本沒有 `$a`，o3 判定失敗開 `adult_scene circles [["$pc","$a"]]` 的場景被拒「找不到對象（$a）」，事件關不掉。
- 執行：cpp-data（2026-12-10）。總指揮補寫本檔。
- 不變式：2927　每件事件、戰敗事件的每個版本，選項、效果、場景對象用到的 `$角色` 都有人（這一版的 cast，或 chain 所有前一件都帶得到的）。測試：`tools/import/tests/test_0dx.py`。

## 一、原因

- 設計書是對的：ADULT_EVENTS 裡 `ev_ad_drug_spiked` 的登場一行寫「$a 下藥的人（照區的比例）；$b 是你的隊友」，`ev_ad_drug_spiked_honey` 寫「沿用 ev_ad_drug_spiked 的人」。
- 轉換器（`tools/import/events.py`）只為「這一件自己選項用到的角色」補 `{role, gen:{}}`；`ev_ad_drug_spiked` 的選項沒用到 `$a`，所以只有 `$b` 的 cast。
- 引擎 `resolveCast` 只帶「前一件已有的 role」，下一件的 `$a` 換不到。
- 同一類：「前一件只在登場一行寫角色、沒在選項用，下一件沿用卻要用」。

## 二、全掃結果（795 件事件、70 件戰敗事件，逐版本，含 chain 帶來的角色）

- **事件 6 件**（都是 adult_scene 缺對象）：`ev_ad_drug_spiked_honey`、`ev_ad_venue_mirrorhall_both`、`ev_ad_venue_mirrorhall_one`、`ev_ad_downed_lantern_after`、`ev_ad_cap_nectar_guard_take`、`ev_ad_am_mud_bout`。
- **戰敗事件 14 件**：選項用到 `owed $d`（來救你的人），`df_polluted_blacklace`、`df_polluted_deep` 還有 `circles [[$pc,$d]]`。DEFEAT_EVENTS 共用約定（AH11）寫「cast 多一位 `{role: d, known:{stage: familiar}}`」，`defeat.py` 沒實作。
- 文字裡的 `$a`～`$d` 沒有缺人的情形。任務的 `$a/$b` 只在敘述備註裡，不是效果。

## 三、改法（只動轉換器，設計書與行號不動）

- 新增 `tools/import/lib/ev_roles.py`：`scan()` 找沒有人的 `$角色`；`carry_back()` 把「下一件寫沿用、實際用到、前一件這一版沒 cast」的角色補進前一件。
- `events.py`：記下每件登場一行寫「沿用」的角色，`convert()` 末尾補 `{role, gen:{}}`，補完跑 event schema 檢查，derived 記一筆。
- `defeat.py`：選項（任一版本）用到 `$d` 而 cast 沒有 d，補 `event_rules.defeat_helper_cast()`；登場一行自己寫了 `$d` 的不動。
- 重建正式包：pack.json 只變 36 行。

## 四、測試

- `tools/import/tests/test_0dx.py` 13 條：scan、carry_back 的規則；實際轉換的結果 scan 為空；honey 的 `$a` 在 spiked 有 cast；戰敗事件有 `$d`。
- Python 1080 條全過；check-pack ok、0 錯、1017 警告；引擎相關測試全過。

## 五、後續

- 引擎載入時的同類檢查（director 的 castProblems 擴充：選項、效果、場景對象的 `$角色` 不在這一版 cast、也不是 chain 帶來的就報錯）另開 0e4。

## 六、請測試 session 重驗的點（真 AI）

1. `ev_ad_drug_spiked` → `ev_ad_drug_spiked_honey`：default 版走到 o3 判定失敗，場景開得起來、事件關得掉；`$a` 是同一個下藥的人。
2. 鏡廳（`ev_ad_venue_mirrorhall_both`／`_one`）、`ev_ad_downed_lantern_after`、`ev_ad_cap_nectar_guard_take`、`ev_ad_am_mud_bout` 各跑到用到場景的選項。
3. 戰敗：`df_polluted_blacklace` 或 `df_polluted_deep` 走到 `$d` 的場景選項；任一件 `owed $d` 的選項，來救你的人有名字、關係有記到。
