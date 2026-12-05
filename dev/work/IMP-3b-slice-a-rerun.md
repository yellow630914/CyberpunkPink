# IMP-3b-slice-a-rerun（匯入計畫第 5 節第 3 步重跑；cpp-data，2026-12-05）

- 狀態：**做完**。轉換器改讀 [DOC-L-fields](DOC-L-fields.md) 補的欄位；待補的格子不寫、必填欄待補整筆不進包；6 個壞測試修好；全部重跑。
- 只動 `tools/import/`（程式、字典、測試、README）與 `dev/work/`；沒動 `docs/`、`engine/`、`ui/`；沒重跑 `lore.py`、`lore_build.py`，沒改 `lore/prose.json`；沒 commit。
- 最高準則：照原文、不審核、不補設計書沒寫的值。「（待補）」「（待平衡）」「（待街區）」＝故意留空，轉換器不填。
- 依據：[IMP-3-slice-a](IMP-3-slice-a.md)、[DOC-L-fields](DOC-L-fields.md)；各轉換器檔頭寫了依據的文件與節。每一批的出處仍在 `out/<種類>.src.json`（檔、節、行）。

## 1. 規則

1. 欄位值是（待補）／（待平衡）／（待街區）：**該欄不寫**（`lib/pending.py`）。
2. 該欄是**必填**：整筆不進包，放 rejected 與 partial，`unresolved` 標 `design-pending`（「設計書待補」）。不用全名、預設值、別的欄位湊（例：簡稱待補不用全名，單張圖沒有 id 不用 `kind`）。
3. 一個物件裡的欄位彼此有依賴的，整個不寫，免得意思變了：入口 `need` 的 JSON 裡有（待補）值 → 整個 `need` 不寫（少一個 `scouted` 就變成沒條件）；效果的 `stage` 待補 → 只加在那一階段的 `foes_plus`、`attached` 也不寫（沒有 `stage` 會變成每一場）；`lock_face` 缺 `stage` 整個不寫。
4. 欄位只收一個值、原文寫了兩面（連動的 `from`／`to`）：不寫、不挑一個，標 `multi-value`（架構師的事）。

## 2. 每支轉換器改了什麼

| 轉換器 | 改成讀 | 說明 |
|---|---|---|
| `factions.py` | FACTIONS 1 名單的「簡稱」欄 | 29 列都有簡稱；待補的整筆不進包（測試用假文件驗）。不再讀 3.1／3.2 矩陣標題 |
| `facility.py` | SITES 16 四張表的 `id` 欄 | `dict/facility.json` 拿掉設施名→id（只剩功能詞→代碼，那份文件沒有欄） |
| `maps.py` | 單張模板的「**圖**：id、名稱」；入口表的 `need` 欄；`fits` 用 COMMISSION_TEMPLATES 類型標題（`ct_type_poach`、`ct_type_entertain`）蓋過字典 | 不再有 `--single-sheet-fallback`；`need` 不再取自 JSON 樣本；`district_weight` 仍只取文件裡完整的 JSON 樣本（屬平衡，文件沒補） |
| `commission_templates.py` | 每型的 `brief`、`branches`；共用連動表與每型底下小表的 `from`／`to`／`type`／名稱；詞條的「效果的欄位」 | 見第 3 節 |
| `pr_opponent.py` | 每個對手的「欄位」塊：`start`、`cell_priority` 先後、`actions`、`once` | 開場與先後以「欄位」塊為準（散文只當對照）。`strength` 文件不寫、權重全待平衡 → 必填欄沒有值，30 個都不進包 |
| `transit.py` | DISTRICTS 1.2.1 的「線的資料」與站表 | 線 id、`kind`、`wait`、`fare`、`pay`、`loop` 照表；`scan`、`faction`、`night` 待補／待平衡／原文沒寫的不寫；站的 `block`、`at` 全是（待街區）→ 5 條線都不進包 |
| `build_dicts.py` | FACTIONS 名單的簡稱欄（寫進 `dict/factions.json` 的短名） | 其餘字典重跑後只有出處的行號與 ITEMS 一組名稱（`緋櫻義臂・一分咲` 等，文件改了）變動；敵人轉出的 143 筆與重跑前逐筆相同 |
| `build_slice_a.py` | 加 `--with-lore` | 切片 A 的包加上現有的 `out/lore_entry.json`（不重跑 `lore.py`）合成 `out/slice-a-lore.pack.json` |

## 3. 筆數：第一輪 → 這一輪

| 種類 | 第一輪進包 | 這一輪進包 | 沒進包的原因（這一輪） |
|---|---|---|---|
| enemy | 143 | 143 | 同前（網內類 83、4 筆沒過） |
| faction | 29 | 29 | 0；簡稱改讀表（市警、鎮溺隊的簡稱就是全名，文件寫的） |
| facility_type | 43 | 43 | 0；id 改讀表 |
| special_map | 19 個模板、41 張圖 | **30 個模板、52 張圖** | 0；單張的 11 個因為文件補了圖 id 與名稱進來。入口 101 個，`need` 寫了 55 個（其中 8 個 JSON 之外還有待補的說明，只寫 JSON 部分）；沒寫的 46 個：`—` 沒條件 11、待補 35 |
| stream_goal | 2 | 2 | 38 過不了欄位表（L5，事件不夠；沒動） |
| commission_modifier | 50 | 50 | `effect` 有鍵的 2 筆（`on_alert`：`alert_start 20`；`hounds`：`attached en_bs_hound ×2`）；其餘 48 筆 `{}`：42 筆文件寫「欄位表沒有對應的鍵」、6 筆（`blackout`、`vip_visit`、`mech_present`、`subnet_maintenance`、`offline_backup`、`double_booked`）有鍵但 `stage` 或敵人待補／生成時才定 |
| commission_link | 0 | **9** | 92 列沒進包：名稱待補 81（每一型底下的連動，全部沒有名字）、`type` 待補 37、`from`／`to` 寫兩面 21（欄位只收一個）、`from`／`to` 待補 8；一筆只要有一欄不齊就不進包（各欄的數字有重疊）。進包的是 `cams_off`、`doors_unlocked`、`shift_rigged`、`power_cut`、`airgap_open`、`keycard`、`floor_reached`、`guard_turned`、`op_minor` |
| commission_type | 0 | 0 | 19 型的 `brief` 全是（待補）；`branches` 12 型有（待補）。`stages`、`extra`、`gives`、`main` 等都轉好，在 partial |
| pr_opponent | 0 | 0 | `strength` 文件寫「每一場指定」→ 沒有值；`cell_priority` 權重全（待平衡）→ 沒有值（兩個都必填）；`actions` 102 條裡 34 條的 `when` 待補（25 個對手至少一條）；`once` 47 條裡 41 條缺 `when` 或 `squad`。partial 檔有 `start`、先後、能寫的 `actions`／`once` |
| transit_line | 0 | 0 | 站的 `block`、`at` 是（待街區）。5 條線的其餘欄位在 partial |
| **合計** | **286** | **306** | |
| lore_entry（世界書，照用） | 247 | 247 | 不重跑 |

## 4. 檢查結果

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：**107 個全過**（第一輪 103 個，6 個失敗已修，新增待補行為的測試）。
- 層 0（manifest）、層 1（欄位表逐筆）、層 2（引用）：`out/slice-a-lore.pack.json` 553 筆，0 錯、0 未解引用。
- 層 3 `cd engine && npm run check-pack -- --fill-legacy --compact ../tools/import/out/slice-a-lore.pack.json`：載入 553 筆，`ok: false`，**21 條錯，和第一輪逐條相同**，全是別的批：
  - 16 條 `deep_sea`（暫定世界補進來的）與 4 條規則包的 `deep_rule`（`en_deep_whalefall`、`en_deep_vortex`、`en_deep_reflection`、`en_deep_drift`）：要 `en_deep_*` 的深海敵人（網內類，I4 不轉，等網內批）；
  - 1 條 `net_site/ns_wall_ferry`：`colony.map map_wall_ferry` 查不到（網內的地圖，不在 COMMISSION_MAPS）。
  - 警告 2 條：`goal_no_one_down`、`goal_two_crits` 沒有 `name`（文件沒有；L5 前就有）。
  - 沒有 faction、facility_type、special_map、commission_link 與規則包撞號或引用不到的錯。
- 覆蓋對帳（`lib/coverage.py`，每一筆文件有包沒有的都有理由，「沒有理由」0）：faction 29/29、facility_type 43/43、special_map 30/30、commission_modifier 50/50；commission_link 文件 97 個 id（101 列，`hyped`、`cornered`、`panic_off`、`verified` 各跨兩型）包 9；commission_type 19→0、pr_opponent 30→0、transit_line 5→0（各有理由）。
- `python3 tools/docs/check.py`：0 個問題。

## 5. 修好的 6 個測試

不寫死行號或舊現況，之後文件再改也不容易壞：

- `test_lore.test_three_entries_verbatim`（寫死 `DISTRICTS:250`）：用「文件＋標題」找段落（`3. 蜂巢`、`阿蓮（`、`緋櫻重工（`）；同檔其他寫死 `NPCS:59`、`CORPORATIONS:81` 的也一併改。
- `FactionsTest`（兩個）：筆數、簡稱對名單表逐列比；待補的行為用暫存假文件驗。
- `FacilityTest.test_sites_16`：id 對表的 `id` 欄；待補 id 用假文件驗。
- `PrOpponentTest.test_partial_only`：筆數對標題數；必填欄沒值、`when` 沒有待補字樣。
- 另外 `MapsTest`（筆數、單張圖 id、`need`）、`TransitTest`、`CommissionTemplatesTest` 的舊數字也改成對標題與表的列數（它們是同一個原因，在我改轉換器之後會壞）。

## 6. 還缺什麼

**設計書待補（文件代理或使用者寫）**
1. 19 型的 `brief`（簡介）；`branches` 12 型的（待補）（先確認是「這一型沒有那種分支」還是要補基本功）。
2. 每一型底下 81 個連動的名稱；連動的 `type` 37 個（→ 輿論、麻煩、必要、大勝才給…，原文的種類詞不在 `skip`／`ease`／`open`）；`from`／`to` 待補 8 個（`bought_slot`、`decoy_news`、`escape_route` 等）。
3. 入口 `need` 35 個沒寫（待補）、8 個只寫了一部分（`scouted` 揭開哪一則情報、付錢、「有宴會的晚上」之類）；`devices` 的裝置詞 54 處沒有代碼（L9 (a)）；`district_weight` 26 個模板沒有數字（平衡）。
4. 輿論對手：`cell_priority` 權重、`offer_per_grade`（平衡）；`actions` 34 條與 `once` 41 條的 `when`／`squad`。
5. 交通線：兩條地鐵的 `faction`、`scan`；巴士的 `scan`、`faction`；輕軌、巴士、渡輪的 `night`；所有站的 `block`、`at`（切片 C 的街區）。
6. 詞條 `effect`：`vip_visit`、`mech_present`、`double_booked` 的決定性階段（`stage` 數字）、`mech_present` 是哪一台機甲；`lock_face` 的 `stage` 都是「生成時定」。

**架構師**
7. `pr_opponent.strength` 必填，但設計書說每一場指定（S1）。
8. `commission_link` 的 `from`／`to` 只收一個值，原文有 21 處寫兩面（S2）；連動 id 跨類型重複（`hyped` 等）、`type` 列舉不夠。
9. `commission_modifier` 的屬性（種類、作用在、適用、權重、互斥）沒有欄位；42 個詞條的效果沒有鍵。
10. 渡輪的「人情」不是 `pay` 的值；`transit_line.stops[].block/at` 要等街區 id。
11. L5：38 個直播目標用到引擎沒有的事件（`stream_goal`，沒動）。

**其他切片**
12. 網內類敵人 83 筆（網內批）、`en_deep_*` 12 個與 `map_wall_ferry`：check-pack 剩的 21 條錯。
13. 站的 `block`／`at`、街區：切片 C。物品、`blueprint` 等：切片 B。
14. 世界書的 ref 對回（`lore_entry` 的出處行號在文件改了之後是舊的）：IMP-5d。

## 7. 等使用者決定（S 開頭，接 [IMP-3-slice-a](IMP-3-slice-a.md) 第 4 節的 L 之後；格式同 import-plan 第 9 節）

- S1. **`pr_opponent.strength` 必填，設計書每一場才指定**（卡 30 個輿論對手全部進不了包）。選項：(a) 架構師把 `strength` 改選填（沒寫＝照委託指定，DATA 6.3 說沒指定時照等級）／(b) 文件代理每個對手補一個預設強度（平衡的數字，使用者定）／(c) 對手先不進包。建議：(a)。
- S2. **連動的 `from`／`to` 兩面都給的 21 處**（例：`located` 現實與內海都給；卡約 20 個連動）。選項：(a) 架構師把 `from`／`to` 改成陣列／(b) 文件代理拆成兩筆連動（id 不同）／(c) 文件只挑一面。建議：(a)。
- S3. **連動的種類詞對不上 `skip`／`ease`／`open`**（→ 輿論、麻煩、必要、大勝才給……，37 處）。選項：(a) 架構師加列舉值／(b) 文件代理把這些改寫成現有三種／(c) 這些連動先不進包。建議：(a) 看哪幾個真的需要新種類，其餘 (b)。
- S4. **類型特有連動的名稱（81 個）與 19 型的簡介**：原文沒有，都是要新寫給玩家看的句子，我沒編。選項：(a) 文件代理照原文的效果寫（使用者抽看）／(b) 使用者給／(c) 先不進包。建議：(a)。
- S5. **`branches` 的（待補）12 型**：是「這一型沒有那種分支」還是要補一項基本功（R7 的 (a)／(b)）。選項：(a) 沒有就寫空（欄位表允許）／(b) 補一項。建議：(a)，使用者抽看。
