# IMP-49：委託副本、輿論戰、直播目標轉成真正的內容（Q-G）

- 做的人：cpp-data
- 規格出處：docs/content/QUESTS.md（各線的委託副本、輿論戰設定）、docs/content/COMMISSION_TEMPLATES.md（類型、連動、直播目標）、OPINION／MEDIA 設計書、dev/work/IMP-47.md（Q2、Q5、Q8 的審定）。
- 照規格轉寫，沒改數值；對不上的收斂到最近的既有形式並記 `approx`（暫定、不擋）。預設的遭遇、地圖、網層是占位，等平衡的工作階段調。

## 做了什麼

1. **委託副本**（`tools/import/lib/q_embed.py` 新、`quests.py` 的 `_embed_pass`）：每個委託副本點轉成一份手寫 `commission`（series＝任務線 id；階段、面、地圖、遭遇、連動、直播目標、輿論面 `opinion_setup`），任務點 kind 改 `commission`、`commission: <id>`；內文「結果：」的效果與旗標併入點的 success，副本內文才立的結局旗標（IMP-47 Q8，例 pth_idol `_half`）接到 success／fail。類型別名表（TYPE_ALIASES）把文件的中文類型收斂到 19 個 ct_type_*。
2. **輿論戰**：kind 輿論的點轉成 `opinion.setup`，議題寫成 `topic` 內容（`out/topic.json`）；文件有 opinion_setup 的 json 圍欄就照用（含外層 `opinion_setup` 鍵的拆開、「pr_x（地下的）或 pr_y（簽約的）」取第一個 id），沒有的照類型的 opinion 欄、分數留預設列。
3. **直播目標**：委託的 stream_goals 只引用既有的 40 個；40 個都補了 `name`（文件只有 text，照 text 縮成短名，暫定；`commission_templates.py` 的 GOAL_NAMES）。check-pack 的 stream_goal 警告 40 → 0。
4. **IMP-47 Q5（人氣條件的 `$pc`）**：讀引擎：條件走 `core/rules/meters.ts` 的 conditionDef，key 不換 `$pc`（換 `$pc` 只在效果，quest/roles.ts 的 settlePcTokens），`$pc` 會被當字面 id 讀成 0、條件永遠不成立。改成 `key: pc`（creation 建角時主角 id 固定是 `pc`）。test_imp47 期望同步改。
5. test_imp47 的 `test_commission_node_is_story_with_note` 改成 `test_commission_node_is_commission`（新行為）。
6. 新增 `tools/import/tests/test_imp49.py`（8 個）。

## 量測（近似成 story 的委託＋輿論點）

| | 前 | 後 |
|---|---|---|
| 委託副本點（kind commission） | 0（約 52 個近似成 story） | 65（引用 64 份 commission 內容） |
| 輿論戰點（kind opinion） | 0（約 14 個近似成 story） | 14（topic 內容 36 筆） |
| 近似成 story、轉不成的 | 67 | 1（fc_nightingale 點 3：任務點沒有地點） |

任務點分布：choice 447、check 172、story 127、combat 73、commission 65、netfight 18、opinion 14。

## 驗收

- build_all.py：成功。
- check-pack：我的內容 0 錯誤、stream_goal 警告 0；總共 12 個錯誤全在 rg_treat、rg_silk、rg_thorn、rg_signet、rg_onair、rg_hush、rg_newissue（npc_ahai、npc_tsubaki、npc_amu、npc_moqi、npc_lili、npc_lin_xiao、npc_wall_circle_boss 不存在），來自 DOC-Q5／NPCS 還在改，不是這張單的。
- real-pack-smoke：4 個失敗，原因是 special_map 的 map_b_kabuki42_lower、map_b_sakuramachi_senbon、map_b_rustbelt_rose_station 的 F 格位置和版面不符（LAYOUTS／IMP-52 還在改），不是這張單的；commission、topic 沒有出現在錯誤裡。
- tools/import unittest：724 個，1 個失敗（test_maps 之類的 `landmark` 反引號進了名字：map_b_kabuki42_lower F9，IMP-52 的改動），其餘綠；test_imp49 8 個全綠。
- tools/docs/check.py：0 問題。

## 逐項改寫表（出處｜原本｜改成什麼｜為什麼）

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| QUESTS pth_gunner 點 6 | 委託副本 `pth_gunner_c_6` | commission 點引用 `pth_gunner_c_6`（ct_type_escort、small、主面 meat、目標勢力 kunlun）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS pth_pilot 點 2 | 委託副本 `pth_pilot_c_2` | commission 點引用 `pth_pilot_c_2`（ct_type_escort、small、主面 meat、目標勢力 strippers）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS pth_pilot 點 4b | 委託副本 `pth_pilot_c_hangar` | commission 點引用 `pth_pilot_c_hangar`（ct_type_seize、medium、主面 meat、目標勢力 hizakura）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS pth_pilot 點 5 | 委託副本 `pth_pilot_c_takeoff` | commission 點引用 `pth_pilot_c_takeoff`（ct_type_escort、large、主面 meat、目標勢力 strippers）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS pth_netrunner 點 4 | 委託副本 `pth_netrunner_c_4` | commission 點引用 `pth_netrunner_c_4`（ct_type_salvage、small、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS pth_streamer 點 3 | 委託副本 `pth_streamer_c_throttle` | commission 點引用 `pth_streamer_c_throttle`（ct_type_promote、medium、主面 opinion、目標勢力 kaleido）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS pth_idol 點 5 | 委託副本 `pth_idol_c_bigstage` | commission 點引用 `pth_idol_c_bigstage`（ct_type_promote、large、主面 opinion、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS pth_idol 點 5a | 委託副本 `pth_idol_c_bigstage` | commission 點引用 `pth_idol_c_bigstage`（ct_type_promote、large、主面 opinion、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_lian 點 1a | 委託副本 `fx_lian_c_1a` | commission 點引用 `fx_lian_c_1a`（ct_type_collect、small、主面 meat、目標勢力 nora）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_lian 點 4a | 委託副本 `fx_lian_c_4a` | commission 點引用 `fx_lian_c_4a`（ct_type_tamper、small、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_monroe 點 2 | 委託副本 `fx_monroe_c_fourth` | commission 點引用 `fx_monroe_c_fourth`（ct_type_escort、medium、主面 meat、目標勢力 eden）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_monroe 點 4a | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fx_monroe_4a', 'nam）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fx_monroe 點 4b | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fx_monroe_4b', 'nam）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fx_monroe 點 4c | 委託副本 `fx_monroe_c_move` | commission 點引用 `fx_monroe_c_move`（ct_type_escort、small、主面 meat、目標勢力 eden）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_chihaya 點 1a | 委託副本 `fx_chihaya_c_take` | commission 點引用 `fx_chihaya_c_take`（ct_type_poach、small、主面 meat、目標勢力 hizakura）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_chihaya 點 3 | 委託副本 `fx_chihaya_c_3` | commission 點引用 `fx_chihaya_c_3`（ct_type_escort、small、主面 meat、目標勢力 maids）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_chihaya 點 5d | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fx_chihaya_5d', 'na）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fx_kuga 點 1a | 委託副本 `fx_kuga_c_1a` | commission 點引用 `fx_kuga_c_1a`（ct_type_seize、small、主面 meat、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_lu 點 1a | 委託副本 `fx_lu_c_collect` | commission 點引用 `fx_lu_c_collect`（ct_type_collect、small、主面 meat、目標勢力 rouge）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_viv 點 1 | 委託副本 `fx_viv_c_1` | commission 點引用 `fx_viv_c_1`（ct_type_firefight、small、主面 opinion、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_viv 點 3 | 委託副本 `fx_viv_c_master` | commission 點引用 `fx_viv_c_master`（ct_type_expose、large、主面 opinion、目標勢力 kaleido）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_mara 點 2 | 委託副本 `fx_mara_c_2` | commission 點引用 `fx_mara_c_2`（ct_type_escort、small、主面 meat、目標勢力 rose）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fx_eliza 點 4 | 委託副本 `fx_eliza_c_wall` | commission 點引用 `fx_eliza_c_wall`（ct_type_salvage、large、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS cp_jo 點 4 | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_cp_jo_4', 'name': '）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS cp_penny 點 1 | 委託副本 `cp_penny_c_1` | commission 點引用 `cp_penny_c_1`（ct_type_steal_data、small、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS cp_penny 點 2 | 委託副本 `cp_penny_c_story` | commission 點引用 `cp_penny_c_story`（ct_type_expose、large、主面 opinion、目標勢力 kaleido）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS cp_nana 點 2a | 委託副本 `cp_nana_c_door` | commission 點引用 `cp_nana_c_door`（ct_type_promote、small、主面 opinion、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS cp_akari 點 2a | 委託副本 `cp_akari_c_2a` | commission 點引用 `cp_akari_c_2a`（ct_type_seize、small、主面 meat、目標勢力 nectar）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS cp_akari 點 4 | 委託副本 `cp_akari_c_solo` | commission 點引用 `cp_akari_c_solo`（ct_type_promote、large、主面 opinion、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS cp_mashiro 點 3 | 委託副本 `cp_mashiro_c_seventh` | commission 點引用 `cp_mashiro_c_seventh`（ct_type_escort、large、主面 meat、目標勢力 hizakura）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS cp_ray 點 2 | 委託副本 `cp_ray_c_2` | commission 點引用 `cp_ray_c_2`（ct_type_steal_data、small、主面 net、目標勢力 nectar）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS cp_yuzu 點 2a | 委託副本 `cp_yuzu_c_tear` | commission 點引用 `cp_yuzu_c_tear`（ct_type_tamper、small、主面 net、目標勢力 eden）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_everyone 點 4 | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_rg_everyone_4', 'na）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS rg_majesty 點 3 | 委託副本 `rg_majesty_c_3` | commission 點引用 `rg_majesty_c_3`（ct_type_tamper、medium、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_signet 點 3a | 委託副本 `rg_signet_c_steal` | commission 點引用 `rg_signet_c_steal`（ct_type_seize、small、主面 meat、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_alleyes 點 3 | 委託副本 `rg_alleyes_c_3` | commission 點引用 `rg_alleyes_c_3`（ct_type_steal_data、medium、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_onair 點 4 | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_rg_onair_4', 'name'）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS rg_haze 點 3 | 委託副本 `rg_haze_c_3` | commission 點引用 `rg_haze_c_3`（ct_type_seize、small、主面 meat、目標勢力 nectar）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_roam 點 3 | 委託副本 `rg_roam_c_3` | commission 點引用 `rg_roam_c_3`（ct_type_escort、medium、主面 meat、目標勢力 rose）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_unfinished 點 2 | 委託副本 `rg_unfinished_c_field` | commission 點引用 `rg_unfinished_c_field`（ct_type_rescue、medium、主面 meat、目標勢力 nectar）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_either 點 2 | 委託副本 `rg_either_c_escort` | commission 點引用 `rg_either_c_escort`（ct_type_escort、small、主面 meat、目標勢力 nectar）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_july 點 2 | 委託副本 `rg_july_c_cover` | commission 點引用 `rg_july_c_cover`（ct_type_promote、small、主面 opinion、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_unit07 點 2 | 委託副本 `rg_unit07_c_serial` | commission 點引用 `rg_unit07_c_serial`（ct_type_steal_data、small、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_ako 點 2 | 委託副本 `rg_ako_c_standin` | commission 點引用 `rg_ako_c_standin`（ct_type_honeypot、small、主面 meat、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_next 點 2a | 委託副本 `rg_next_c_ward` | commission 點引用 `rg_next_c_ward`（ct_type_rescue、small、主面 meat、目標勢力 angel）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_headmaid 點 2 | 委託副本 `rg_headmaid_c_clean` | commission 點引用 `rg_headmaid_c_clean`（ct_type_erase、medium、主面 net、目標勢力 hizakura）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_encore 點 2 | 委託副本 `rg_encore_c_tape` | commission 點引用 `rg_encore_c_tape`（ct_type_seize、small、主面 meat、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_lounge 點 2 | 委託副本 `rg_lounge_c_guest` | commission 點引用 `rg_lounge_c_guest`（ct_type_entertain、small、主面 meat、目標勢力 eden）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_firstsight 點 2 | 委託副本 `rg_firstsight_c_skin` | commission 點引用 `rg_firstsight_c_skin`（ct_type_steal_data、small、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_firstsight 點 3a | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_rg_firstsight_3a', ）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS rg_paladin 點 2a | 委託副本 `rg_paladin_c_bathhouse` | commission 點引用 `rg_paladin_c_bathhouse`（ct_type_escort、medium、主面 meat、目標勢力 suppress）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_purify 點 2a | 委託副本 `rg_purify_c_relic` | commission 點引用 `rg_purify_c_relic`（ct_type_erase、small、主面 net、目標勢力 whisper）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_justice 點 2 | 委託副本 `rg_justice_c_bring` | commission 點引用 `rg_justice_c_bring`（ct_type_hunt_drowned、small、主面 meat、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS rg_sarge 點 3a | 委託副本 `rg_sarge_c_record` | commission 點引用 `rg_sarge_c_record`（ct_type_expose、small、主面 opinion、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_hizakura 點 1 | 委託副本 `fc_hizakura_c_1` | commission 點引用 `fc_hizakura_c_1`（ct_type_collect、small、主面 meat、目標勢力 strippers）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_starbelle 點 2 | 委託副本 `fc_starbelle_c_2` | commission 點引用 `fc_starbelle_c_2`（ct_type_steal_data、small、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_starbelle 點 3 | 委託副本 `fc_starbelle_c_ledger` | commission 點引用 `fc_starbelle_c_ledger`（ct_type_seize、large、主面 meat、目標勢力 starbelle）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_kunlun 點 2 | 委託副本 `fc_kunlun_c_uplink` | commission 點引用 `fc_kunlun_c_uplink`（ct_type_steal_data、medium、主面 net、目標勢力 kunlun）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_kunlun 點 3b | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fc_kunlun_3b', 'nam）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fc_nectar 點 1 | 委託副本 `fc_nectar_c_nightshift` | commission 點引用 `fc_nectar_c_nightshift`（ct_type_seize、small、主面 meat、目標勢力 strippers）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_kaleido 點 2 | 委託副本 `fc_kaleido_c_2` | commission 點引用 `fc_kaleido_c_2`（ct_type_firefight、medium、主面 opinion、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_kaleido 點 3a | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fc_kaleido_3a', 'na）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fc_eden 點 2 | 委託副本 `fc_eden_c_member` | commission 點引用 `fc_eden_c_member`（ct_type_entertain、medium、主面 meat、目標勢力 eden）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_blackspring 點 1a | 委託副本 `fc_blackspring_c_escort` | commission 點引用 `fc_blackspring_c_escort`（ct_type_escort、small、主面 meat、目標勢力 chrome）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_blackspring 點 3c | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fc_blackspring_3c',）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fc_honey 點 2 | 委託副本 `fc_honey_c_2` | commission 點引用 `fc_honey_c_2`（ct_type_escort、small、主面 meat、目標勢力 eden）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_rouge 點 3 | 委託副本 `fc_rouge_c_3` | commission 點引用 `fc_rouge_c_3`（ct_type_collect、small、主面 meat、目標勢力 rouge）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_chrome 點 4 | 委託副本 `fc_chrome_c_photo` | commission 點引用 `fc_chrome_c_photo`（ct_type_rescue、large、主面 meat、目標勢力 chrome）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_nora 點 2a | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fc_nora_2a', 'name'）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fc_nora 點 2b | 委託副本 `fc_nora_c_2b` | commission 點引用 `fc_nora_c_2b`（ct_type_tamper、small、主面 net、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_nora 點 3 | 委託副本 `fc_nora_c_contract` | commission 點引用 `fc_nora_c_contract`（ct_type_seize、medium、主面 meat、目標勢力 hizakura）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_rose 點 2 | 委託副本 `fc_rose_c_2` | commission 點引用 `fc_rose_c_2`（ct_type_escort、medium、主面 meat、目標勢力 rose）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_maids 點 1 | 委託副本 `fc_maids_c_1` | commission 點引用 `fc_maids_c_1`（ct_type_escort、small、主面 meat、目標勢力 banquet）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_guard 點 2b | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fc_guard_2b', 'name）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fc_angel 點 2a | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fc_angel_2a', 'name）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fc_sweetheart 點 2b | 委託副本 `fc_sweetheart_c_line14` | commission 點引用 `fc_sweetheart_c_line14`（ct_type_steal_data、medium、主面 net、目標勢力 sweetheart）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_police 點 2a | kind: opinion（輿論戰設定）| `opinion.setup`（議題 {'id': 'tp_fc_police_2a', 'nam）；議題寫進 topic 內容 | 輿論戰拆成獨立內容，點引用之（Q-G）|
| QUESTS fc_suppress 點 1 | 委託副本 `fc_suppress_c_1` | commission 點引用 `fc_suppress_c_1`（ct_type_hunt_drowned、small、主面 meat、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|
| QUESTS fc_suppress 點 2 | 委託副本 `fc_suppress_c_lily` | commission 點引用 `fc_suppress_c_lily`（ct_type_hunt_drowned、medium、主面 meat、目標勢力 none）| 副本內文轉成手寫 commission；類型對不上的收斂到最近的 ct_type_*（暫定）|

## 文件／規格上看不懂、互相矛盾或缺的（沒有猜，列出來）

1. 輿論戰的「分數 N」沒指到哪一格，議題九格分數留預設列。
2. 自訂牌 7 張沒有 opinion_card 內容（引擎 builtin 牌之外），開場表的 add_card 去掉那一列的鍵；只剩 add_card 的列整列不寫。
3. 開場表有「以旗標為條件」的列（例 pth_idol_cap_rin voice +1、fc_nora 兩列、pth_streamer 一列）：from_links 只收連動，這些列不寫（engine-gap）。
4. 6 個直播目標在 QUESTS 提到、COMMISSION_TEMPLATES 沒定義；轉出的委託不引用它們。
5. pth_idol 5（簽約）與 5a（地下）共用同一份委託，對手與開場格寫成其中一種（地下版，文件用「或」寫兩種）。
6. 委託的失敗結果同時涵蓋非決定性失敗（pth_idol `_half`）。
7. 很多委託的目標勢力文件沒寫，推測不出就 `none`、輿論對手用引擎的通用公關 `pr_generic`（暫定）。
8. 遭遇、地圖、網層是照類型的占位，等平衡。
9. fc_nightingale 點 3：任務點沒有地點，區讀不出，維持 story。
10. 被 hold 的線（cp_cheng 等）不輸出委託內容。

## 對 QUESTS.md 的需求（rg 段落 DOC-Q5 在改，我沒動）

- 本張沒有對 QUESTS.md 做 Edit：文件的寫法夠用。
- rg 線若也有委託副本或輿論戰，請 DOC-Q5 交回後重跑 build_all；DOC-Q5 該在 rg 線的人名換成 NPCS 裡存在的 id（上列 7 個）。

## 要總指揮決定的

1. 人氣條件 key 用 `pc`（現況）還是請引擎讓條件也收 `$pc`。建議：現況，因為主角 id 固定是 `pc`；若將來主角 id 可變再開引擎單。
2. 旗標條件的開場表列（上面第 3 項）。選項：A 不寫（現況）；B 引擎的 from_links 加 `flag`。建議 A，等平衡再說。
3. 自訂牌 7 張要不要補 opinion_card 內容（要補就要有數字語意）。建議另開單，等 OPINION 設計書寫清楚。
4. pth_idol 5／5a 要不要拆成兩份委託。建議拆（文件是兩個條件不同的點），另開單。

## 總指揮審定（2026-12-06）

- 收下。委託的副本點有 65 個，接上 64 份委託；輿論戰點 14 個，接上 36 筆議題；40 個直播目標都補上了名稱。還近似成 story 的只剩 1 處（fc_nightingale 點 3）。
- Q1：維持 `key: pc`。
- Q2：選 A，不寫。
- Q3：自訂牌 7 張要做，不能漏。等 OPINION 的數字語意寫清楚後，開 IMP-53（opinion_card），並把開場表的 `add_card` 接回來。
- Q4：要拆，併入 IMP-50（具名敵人那張也要動 quests.py）。
- Q5：rg 線指到的 7 個 npc id 不存在。DOC-Q5 已在 NPCS 第 12 節補了 8 人，但總包沒有出現，可能是轉換器不讀第 12 節，或 id 對不上。交 DOC-Q6 查清楚並修好。
- real-pack-smoke 全紅，是 special_map 的 F 格位置對不上（kabuki42_lower 等三張），已轉給 IMP-52。test_world 有一條地圖名含反引號的紅燈，也一起交 IMP-52。
