# IMP-7-dicts（匯入計畫 I1、I2 的工具端；cpp-data，2026-12-05）

- 狀態：**做完**。`python3 -I -m unittest discover -s tools/import/tests -t tools/import` 63 個全過；`python3 tools/docs/check.py` 0 個問題。
- 只動 `tools/import/` 與 `dev/work/`；沒動 `docs/`、`engine/`、`ui/`、`tools/import/lore/`。沒 commit。
- 依據：[IMP-doc-ids](IMP-doc-ids.md)（I1 區 id、I2 ITEMS 加 `id` 欄）、import-plan 第 9 節 I1～I3、J5。

## 1. 做了什麼

| 項 | 內容 |
|---|---|
| `build_dicts.py` 物品 | 認 ITEMS 各物品表的第二欄 `id`（反引號去掉）；`dict/items.json` 的 id 直接讀表，不再合併、不再自己生。分類粗體列（id 空）略過，名單放 `_meta.category_rows_skipped`（19 列）。名字→id 照舊（鍵是表格原文名字，含括號別名）；多一個 `grade`（那一列「級」欄原文，讓轉換器知道「系列名＋級」）。結果 1,710 個名字、1,700 個不同 id。檢查：id 格式 `[a-z][a-z0-9_]*`、同名不同 id、一個 id 對到不同名字（後者列進 `_meta.ids_with_several_names` 與 `out/dict.unresolved.json`）。 |
| `build_dicts.py` 區 | 讀 `docs/systems/DATA.md` 12 節「區 id 以這份為準」那一段取八組 id，與程式內建的 `DISTRICT_IDS`（讀不到時的底）對，不同就進 unresolved。`dict/districts.json` 八個區全有 id（`id_src` 記 DATA 行號）；別名 `四十二街`、`番街`（DISTRICTS 4 行 284，`kind: alias`，`of` 指全名）。區 id 以設計書為準，重跑不留舊值。 |
| `lore.py` | 區條目的 `districts` 取字典的區 id，`disposition` 由 `pending_district_id` 改 `entry`，骨架 `extensions.cpp.districts: [id]`、`mode: district`、`key: []`（district 模式不要求 key）。四十二番街一條（J5 (a)）。字典沒有區 id 時仍照舊標 `pending_district_id`。`ref` 格式沒變；其他 143 條骨架逐筆與改前相同。骨架 143→151。 |
| 測試 | `test_dicts.py`：區 id 八組、別名、DATA 段落與內建一致、物品 id 來自表（格式、出處、分類列 19、`束帶`＝`it_zip_tie`、`夜櫻`＝`vh_yozakura`）；`test_lore.py`：區條目取字典 id、骨架過欄位表、`rejected` 為空。`enemies.py` 與其測試沒受影響（沒用這兩份字典）。 |
| 文件 | `tools/import/README.md`（字典怎麼補、區條目、測試數）、import-plan 第 8 節一行。 |

## 2. 檢查結果

### 2.1 ITEMS 的 id

- 1,710 個名字、1,700 個 id、19 列分類列略過；全部符合 `[a-z][a-z0-9_]*`；沒有一個**名字**對到兩個不同的 id。
- 一個 id 對到兩個名字的有 10 個，全是 IMP-doc-ids 2.1 說的「同一個東西在 3.1 型號表與設計圖表的兩種寫法」，不是撞號（例：`cyb_hive_generic_100` ← `蜂巢通用型-100`、`蜂巢通用型（-100）`；其餘 `cyb_eden_performer_fullsugar`、`cyb_hizakura_service_s5`、`cyb_jury_bridge_v2`、`cyb_kaleido_spotlight_final_take`、`cyb_nectar_prototype_bloom`、`cyb_nightingale_deepwater_midnight`、`cyb_orihime_standard_300`、`cyb_sanctum_homemade_love`、`cyb_starbelle_field_m3`）。字典兩種名字都收，查名字都查得到。這 10 筆留在 `out/dict.unresolved.json`（物品）當提醒，不是錯。

### 2.2 和引擎已有 id 的對應（I3：引擎資料沒動）

- `engine/data/rules/items.json`（19 個）與 `constructs.json`（4 個）共 23 個 id **全部**在 ITEMS 找得到：
  - 同 id 的 5 個：`it_zip_tie`（束帶）、`it_bridge_lock`（鎖橋器）、`it_stop_bleed`（M2 止血針）、`it_wake_up`（醒腦針「拍醒」）、`it_noise_pack`（雜訊包）。
  - 系列名＋級的 18 個：`it_medgel`、`it_coolant`、`it_script_eraser`、`cs_mop`（各 `_1`～`_4`）、`it_smoke`（`_1`、`_2`）。ITEMS 該列的 id 是去掉級的系列名，與 1.6 的規則一致。
- `engine/data/world/*.json`：`vehicles.json` 15 個 id 全對得上（`vh_street_1`、`vh_sedan_1` 同 id；`vh_yozakura`、`vh_howl`、`vh_mule`、`vh_rigged`、`vh_cloudshuttle` 的 `_2`、`_3`、`_used` 是系列名＋級）；`mech_frames.json` 的 `mf_sword_3` 對 `mf_sword`。其他 world 檔沒有任何 id 與 ITEMS 相同。
- 引擎 `rules/wreck_rules.json`、`world/events.json` 引用的 `it_script_eraser_*`、`it_bridge_lock`、`it_noise_pack` 都對得上。
- **同名不同種**（只有名字相同，id 不同，且不是同一種東西，不是衝突）：技能／能力 `女武神`（`valkyrie`、`sk_pilot_valkyrie`、`valkyrie_net`）↔ 機甲 `mf_valkyrie`；`sk_socialite_false_identity`（假身分）↔ 消耗品 `it_fake_id`；音效 `sfx_camera`（攝影臂）↔ 工具 `tool_camera_arm`；敵人 `en_ev_eyelet`（小眼睛）↔ 成人道具 `it_toy_little_eye`；NPC `npc_signet`（落款）↔ `part_sign_off`、`npc_outlaw`（夜露死苦）↔ `part_yoroshiku`。轉換器用「名字查 id」時要按種類分字典，不要跨種類用 `items.json` 查人物、技能。

### 2.3 區 id 與引擎

- 八個區 id 與 `docs/art/UI.md`、`engine/data/rules/district_states.json`、`origins.json` 的 `under` 一致。
- 仍不一致（I10，不在這張單）：`engine/data/world/maps.json` 的 `district_weight` 用 `sakura`；`ui/src` 用舊區 id。

## 3. 發現的文件問題（沒改 `docs/`）

1. `build_dicts.py` 靠 DATA 12 節那一句「區 id 以這份為準……`區 id：` `hive` 蜂巢、……」的句型取八組（格式：`` `id` 中文名``，到「（範例」前）。改這一段的句型要同步改 `district_id_paragraph()`；對不上時測試 `test_district_ids_agree_with_data_md_paragraph` 會紅。
2. 3.1 有四列沒系列名（I11 已列）：字典的鍵就是 `一分咲` 等原文，與其他系列的 `緋櫻 奉公・五分咲` 形式不同，轉換器要查時照原文。
3. DATA 1949 行的清單範例只有六個區（IMP-doc-ids 已記）。`districts.json` 的 `candidates` 重掃後只剩七個新寫法（hive、kabuki42、sakuramachi、oldport、glass_shore、rustbelt、crown），舊寫法（`sakura`、`42nd` 等）已沒有殘留；`under` 沒出現在掃描裡是因為文件裡沒有 `"district": "under"` 這種句型，不是缺漏。

## 4. 要使用者決定的

無新的。（區條目的整理內容、四十二番街三段寫在同一條，都在文件代理的散文工作裡，J5 已裁。）
