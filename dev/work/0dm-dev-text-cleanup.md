# 0dm：資料裡留下的開發用字清除

- 交給：cpp-data（2026-12-10）。來源：待修清單 0dm 列、dev/work/0dg-u-leftovers.md 第 3 項。
- 最高準則：只清我們自己內建資料的開發字；不碰玩家匯入的世界包與其處理。
- 不變式：2922　玩家看得到的資料文字沒有開發字。測試：`tools/import/tests/test_0dm.py`。
- 做法：轉換器（`tools/import/dev_text.py`，接在 `player_text.clean_pack_content` 最後）；另改設計書 1 處（QUESTS.md 第 4754 行，原地改行不增減行數）。**沒有覆寫** `engine/packs/base/pack.json` 與 `tools/import/out/`（建置在 scratchpad 驗證），正式重建由總指揮做。

## 判斷：設計書寫在玩家文字裡，還是轉換器帶進來

- 設計書本來就把「效果」「報酬」「連動」寫成一整段設計說明（旗標名、`cm_*` 權重、稽核編號都夾在句子裡），是 0at／0bl 同一類問題：轉換器照原文取欄位，沒有把設計說明分開。這一批照 0bl 的作法在**轉換器**分開，設計書原文不動（它同時是設計者的紀錄）。
- 例外：QUESTS.md 4754 行的傳聞「（AUDIT-events E16 的轉換規則）：四號塔的住戶都在說想再來一口」，括號與冒號後面寫反了，轉換器把括號裡的字當成傳聞內容（`{kind: rumor, text: "AUDIT-events E16 的轉換規則"}`）。這是**設計書寫法**的問題，已原地改成「傳聞（四號塔的住戶都在說想再來一口）（住戶不是具名的人，沒有狀態可放；轉換規則見 AUDIT-events E16、AUDIT-quests Q21）」；傳聞內容現在是正確的一句，設計說明仍被轉換器拿去放 design_note／未決清單。
- 去向：任務的結局報酬與摘要搬走的子句放進「走到這個結局的任務點」的 `design_note`（欄位表只有任務點有）；其他種類沒有 `design_note` 欄位（欄位表與引擎的檢查不收，加欄位要動 `engine/src`），搬走的字寫進 `out/player_text.devnotes.json`（`ticket: 0dm`，含原文、清完後、搬走的子句）。

## 規則（`dev_text.py`）

1. 反引號裡的 id：設計書的表有「`id`｜中文名」或「中文名｜`id`」（兩邊對不上時只認「名｜id」）且 id 至少 6 個字元的，換成「中文名」（例：`no_collateral`→「不准傷到旁人」）；沒有名字的，那一句（詞條、技能）或那個子句（結局報酬）搬走。`cm_*` 是副本機制 id，一律搬走。
2. 括號（…）裡有開發內容的子句拿掉，其他留著；整個括號都是開發內容的整個拿掉。
3. 算式（`1d20 ＋ mod(智識) ＋ 介面`）、地圖記號（`K`）、狀態名（`吃飽了`）：只去反引號。
4. 評語：暫定、待補、待定、待平衡、待查、原文如此、沒有讀者、見下面的備註、只寫在正文、不是物品、計數器不動、引擎資料、引擎沒有帶參數、AUDIT-／IMP-／DOC-／FIX-、尾巴的稽核編號（，E30）。
5. 任務結局報酬（`endings[].reward.text`）與摘要：照「，；」切子句，有開發內容的子句搬走（開頭的「…時，」條件跟著搬）；全部搬光則欄位拿掉。

## 清單（117 筆，分 8 類）

- A 詞條「效果」裡的 id 與權重句：33 筆
- B 任務結局報酬／摘要／傳聞：49 筆
- C 直播目標的「（拿到 旗標）」：7 筆
- D 技能：2 筆
- D 敵人招牌：1 筆
- E 事件與戰敗事件的括號內程式寫法：9 筆
- F 算式的反引號：5 筆
- G 夜課條件：6 筆
- H 任務點文字裡的「（數字待平衡）」「（數字待查）」「（計數器要宣告在引擎資料…）」：5 筆（bq_jo、bq_akari、bq_lulu、fc_angel、oth_return；改 `player_text._RE_COMMENT`，由 0bl 的任務點搬 design_note 的既有通道處理）

（筆數是 devnotes 的條數；night_skill 一個夜課有兩條——整句與其中一個子條件——各算一筆，所以約是 80～110。）

| 類 | 種類 | id | 欄位 | 搬走／拿掉的字（前 70 字） | 設計書出處（找得到逐字行才有） | 改法 |
|---|---|---|---|---|---|---|
| A | commission_modifier | airgapped | text | （名字對照：airgap_open→開啟隔離區） | COMMISSION_TEMPLATES.md:1543 | 轉換器 dev_text.py |
| A | commission_modifier | blackout | text | `cm_blackout` 在這個階段必定擲到。；（名字對照：cams_off→關掉監視器、power_cut→切斷電力或網路） | COMMISSION_TEMPLATES.md:1388 | 轉換器 dev_text.py |
| A | commission_modifier | bot_army | text | `cm_op_bot_flood` 權重 ×3。 | COMMISSION_TEMPLATES.md:1593 | 轉換器 dev_text.py |
| A | commission_modifier | captive_weak | text | 有 `captive_status` 時 | COMMISSION_TEMPLATES.md:1499 | 轉換器 dev_text.py |
| A | commission_modifier | cargo_fragile | text | （名字對照：intact→東西要完整） | COMMISSION_TEMPLATES.md:1668 | 轉換器 dev_text.py |
| A | commission_modifier | cargo_heavy | text | （名字對照：escape_route→撤離路線） | COMMISSION_TEMPLATES.md:1662 | 轉換器 dev_text.py |
| A | commission_modifier | client_double_cross | text | `cm_client_extra` 權重 ×2。 | COMMISSION_TEMPLATES.md:1656 | 轉換器 dev_text.py |
| A | commission_modifier | client_no_stream | text | （名字對照：no_exposure→不准曝光） | COMMISSION_TEMPLATES.md:1650 | 轉換器 dev_text.py |
| A | commission_modifier | crowded | text | 敵方也不用 `lethal`。；（名字對照：no_collateral→不准傷到旁人） | COMMISSION_TEMPLATES.md:1436 | 轉換器 dev_text.py |
| A | commission_modifier | curfew | text | `cm_es_roadblock` 必定擲到。 | COMMISSION_TEMPLATES.md:1442 | 轉換器 dev_text.py |
| A | commission_modifier | ex_acquaintance | text | （名字對照：no_exposure→不准曝光） | COMMISSION_TEMPLATES.md:1487 | 轉換器 dev_text.py |
| A | commission_modifier | family_home | text | 直接拿到 `cornered`。；`cm_db_family` 必定擲到。；（名字對照：no_collateral→不准傷到旁人） | COMMISSION_TEMPLATES.md:1511 | 轉換器 dev_text.py |
| A | commission_modifier | guest_plus_one | text | `cm_ho_plus_one` 必定擲到。 | COMMISSION_TEMPLATES.md:1517 | 轉換器 dev_text.py |
| A | commission_modifier | hot_topic | text | （名字對照：op_major→輿論大勝、op_lost→輿論敗） | COMMISSION_TEMPLATES.md:1605 | 轉換器 dev_text.py |
| A | commission_modifier | inside_man | text | 之後的階段 `cm_insider_cold_feet` 權重 ×2（他可能反悔）。 | COMMISSION_TEMPLATES.md:1454 | 轉換器 dev_text.py |
| A | commission_modifier | kaleido_interested | text | `goal_take_center` 的打賞 ×2。 | COMMISSION_TEMPLATES.md:1617 | 轉換器 dev_text.py |
| A | commission_modifier | mech_present | text | `cm_mech_in_garage` 權重 ×3。 | COMMISSION_TEMPLATES.md:1424 | 轉換器 dev_text.py |
| A | commission_modifier | netlocked_captive | text | （`cm_rs_netlocked` 必定擲到） | COMMISSION_TEMPLATES.md:1505 | 轉換器 dev_text.py |
| A | commission_modifier | netvigil_sweep | text | 追蹤度到 90 的定位改走 `bridge_lock`（貞網局）。；`cm_net_patrol` 權重 ×3。 | COMMISSION_TEMPLATES.md:1555 | 轉換器 dev_text.py |
| A | commission_modifier | new_scan_gate | text | `cm_new_scan_gate` 必定擲到。；（名字對照：staff_cred→員工憑證、keycard→門禁卡） | COMMISSION_TEMPLATES.md:1412 | 轉換器 dev_text.py |
| A | commission_modifier | old_building | text | `cm_blackout` 權重 ×2。；（名字對照：power_cut→切斷電力或網路） | COMMISSION_TEMPLATES.md:1394 | 轉換器 dev_text.py |
| A | commission_modifier | old_hardware | text | `cm_net_echo` 權重 ×3。 | COMMISSION_TEMPLATES.md:1567 | 轉換器 dev_text.py |
| A | commission_modifier | on_alert | text | 保全的預設打法從 `capture` 換成 `lethal`（企業）。 | COMMISSION_TEMPLATES.md:1406 | 轉換器 dev_text.py |
| A | commission_modifier | opponent_preempt | text | `cm_op_preempt` 權重 ×3。 | COMMISSION_TEMPLATES.md:1587 | 轉換器 dev_text.py |
| A | commission_modifier | party_tonight | text | `cm_party_tonight` 在這個階段必定擲到。；（名字對照：no_collateral→不准傷到旁人） | COMMISSION_TEMPLATES.md:1370 | 轉換器 dev_text.py |
| A | commission_modifier | pink_nest | text | 網內戰敗走 `pinned`。；`cm_net_pink_offer` 權重 ×3。 | COMMISSION_TEMPLATES.md:1561 | 轉換器 dev_text.py |
| A | commission_modifier | police_sweep | text | （名字對照：police→市警拘留） | COMMISSION_TEMPLATES.md:1448 | 轉換器 dev_text.py |
| A | commission_modifier | reporter_on_site | text | 那個階段有記者：敵方不用 `lethal`；（名字對照：live_footage→現場畫面或實體文件、no_exposure→不准曝光） | COMMISSION_TEMPLATES.md:1629 | 轉換器 dev_text.py |
| A | commission_modifier | rival_crew | text | `cm_rival_crew` 在第一個階段必定擲到。 | COMMISSION_TEMPLATES.md:1460 | 轉換器 dev_text.py |
| A | commission_modifier | shift_change | text | `cm_shift_change` 在這個階段權重 ×3。 | COMMISSION_TEMPLATES.md:1376 | 轉換器 dev_text.py |
| A | commission_modifier | suppress_nearby | text | （有 `suppress_delayed` 時改成第 4 回合）；走 `quarantine`。；`cm_hd_suppress_early | COMMISSION_TEMPLATES.md:1674 | 轉換器 dev_text.py |
| A | commission_modifier | target_moved | text | `cm_target_moved` 在決定性的前一個階段必定擲到。；（名字對照：located→定位目標） | COMMISSION_TEMPLATES.md:1469 | 轉換器 dev_text.py |
| A | commission_modifier | target_paranoid | text | `cm_hp_bodyguard`、`cm_as_double` 權重 ×2。 | COMMISSION_TEMPLATES.md:1475 | 轉換器 dev_text.py |
| B | quest | cp_mashiro_mech | endings[done].reward.text | （名字對照：cp_mashiro_free→真白自由了） | QUESTS.md:3127 | 轉換器 dev_text.py |
| B | quest | cp_ray | nodes[2a].text | E30 | QUESTS.md:2847 | 轉換器 dev_text.py |
| B | quest | cp_rei | endings[end_named].reward.text | （`fx_kuga_resigned`） | QUESTS.md:2949 | 轉換器 dev_text.py |
| B | quest | cp_shiori | nodes[2].text | E30 | QUESTS.md:2990 | 轉換器 dev_text.py |
| B | quest | cp_shiori | endings[end_live].reward.text | 詩織的頻道一次 `subs +3000`（訂閱 +30% 的差額）、她的公信力 +5 | QUESTS.md:3032 | 轉換器 dev_text.py |
| B | quest | cp_shiori | endings[end_home].reward.text | 有 `cp_shiori_sold` 時另得 C$13000 | QUESTS.md:3034 | 轉換器 dev_text.py |
| B | quest | cp_yuzu | nodes[3].text | E30 | QUESTS.md:2895 | 轉換器 dev_text.py |
| B | quest | fc_blackspring | endings[end_exposed].reward.text | 打輸：`fc_blackspring_expose_failed` | QUESTS.md:6844 | 轉換器 dev_text.py |
| B | quest | fc_hizakura | endings[end_retainer].reward.text | （`fc_hizakura_report_true`）；`fc_hizakura_tuned` 且照實回報 | QUESTS.md:6157 | 轉換器 dev_text.py |
| B | quest | fc_hizakura | endings[end_candid].reward.text | `fc_hizakura_untuned` 且照實回報；計數器不動 | QUESTS.md:6187 | 轉換器 dev_text.py |
| B | quest | fc_hizakura | endings[end_covered].reward.text | （`fc_hizakura_report_lie`） | QUESTS.md:6205 | 轉換器 dev_text.py |
| B | quest | fc_hizakura | endings[end_outsider].reward.text | （`fc_hizakura_refused`） | QUESTS.md:6206 | 轉換器 dev_text.py |
| B | quest | fc_honey | endings[end_elders].reward.text | 計數器不動 | QUESTS.md:6931 | 轉換器 dev_text.py |
| B | quest | fc_honey | endings[end_war].reward.text | （`district_state { district: kabuki42, state: gang_war, days: 7 }`，回收員 | QUESTS.md:6932 | 轉換器 dev_text.py |
| B | quest | fc_honey | endings[end_sister].reward.text | 計數器不動 | QUESTS.md:6933 | 轉換器 dev_text.py |
| B | quest | fc_maids | endings[end_independent].reward.text | 計數器不動 | QUESTS.md:7577 | 轉換器 dev_text.py |
| B | quest | fc_nectar | endings[end_whitecoat].reward.text | 蜜腺握著你的病歷：之後敗給蜜腺時；`lab` 多調一項橋參數 | QUESTS.md:6504 | 轉換器 dev_text.py |
| B | quest | fc_nectar | endings[end_leak].reward.text | （`fx_viv_`）；計數器不動 | QUESTS.md:6505 | 轉換器 dev_text.py |
| B | quest | fc_nightingale | endings[end_template].reward.text | 計數器不動 | （找不到逐字行；經轉換改寫） | 轉換器 dev_text.py |
| B | quest | fc_nightingale | endings[end_sold].reward.text | 世界旗標 `world_whisper_core_route`（牆語者有了一條進機房的路） | QUESTS.md:6591 | 轉換器 dev_text.py |
| B | quest | fc_nora | endings[end_kept].reward.text | `fc_nora_stalled` 且 `fc_nora_contract_back` | QUESTS.md:7265 | 轉換器 dev_text.py |
| B | quest | fc_police | endings[end_dirty].reward.text | （`cash` 固定值：報酬表 II 級的中間值，數字待查） | QUESTS.md:8194 | 轉換器 dev_text.py |
| B | quest | fc_rose | endings[end_family].reward.text | 引擎沒有帶參數的旗標；之後車隊的事件照 `fc_rose_kid_home`；`fc_rose_kid_chose` 寫 | QUESTS.md:7452 | 轉換器 dev_text.py |
| B | quest | fc_starbelle | endings[end_reenlist].reward.text | （`fc_lonestar_` 讀這個旗標） | QUESTS.md:6319 | 轉換器 dev_text.py |
| B | quest | fc_starbelle | endings[end_lonestar].reward.text | 計數器不動 | （找不到逐字行；經轉換改寫） | 轉換器 dev_text.py |
| B | quest | fc_suppress | endings[end_report].reward.text | 之後你的 `quarantine` 帳單減半 | QUESTS.md:8277 | 轉換器 dev_text.py |
| B | quest | fc_suppress | endings[end_crossed].reward.text | （`rg_justice_`） | QUESTS.md:8279 | 轉換器 dev_text.py |
| B | quest | rg_absolve | endings[end_burn].reward.text | `rogue_absolve -1` | QUESTS.md:5426 | 轉換器 dev_text.py |
| B | quest | rg_awoo | endings[end_bring].reward.text | `rg_awoo_promised` 時野良好感改成 −10 | QUESTS.md:4981 | 轉換器 dev_text.py |
| B | quest | rg_awoo | endings[face_returned].reward.text | 旗標 `rg_awoo_face_returned` 給野良線 ③「三毛的合約」讀：緋櫻映畫手上少了那張臉的原檔 | QUESTS.md:4982 | 轉換器 dev_text.py |
| B | quest | rg_encore | endings[end_sing].reward.text | （見下面的備註）；調校的原型不是物品 | QUESTS.md:5512 | 轉換器 dev_text.py |
| B | quest | rg_headmaid | endings[end_master].reward.text | （見下面的備註，不是物品）；女僕長之後在你的港灣房間打理一切：旗標 `rg_headmaid_end_master` 留著；港灣長休的回復率 | QUESTS.md:5465 | 轉換器 dev_text.py |
| B | quest | rg_hiss | endings[end_stop].reward.text | `rogue_hiss -1` | QUESTS.md:5222 | 轉換器 dev_text.py |
| B | quest | rg_july | endings[end_new].reward.text | `fame +5` 是被捧的人這一區的名聲；原文如此；暫定給主角 | QUESTS.md:5124 | 轉換器 dev_text.py |
| B | quest | rg_justice | endings[end_sortie].reward.text | （每週一件 `wa_justice_net` 一定抽到）；（見下面的備註，不是物品） | QUESTS.md:5888 | 轉換器 dev_text.py |
| B | quest | rg_mommy | endings[end_rest].reward.text | （`checks`） | QUESTS.md:3842 | 轉換器 dev_text.py |
| B | quest | rg_next | endings[end_silent].reward.text | （`later` 的 `effects` 只收 `repeat_days` 的親密度）；下一位說她會繼續替你值夜班：之後在據點長休每週一次  | QUESTS.md:5330 | 轉換器 dev_text.py |
| B | quest | rg_onemore | endings[end_feed].reward.text | （II，生體；成人場景裡用口建立的連接契合 +2，吞精之後沉溺 −1，數字待平衡） | QUESTS.md:4759 | 轉換器 dev_text.py |
| B | quest | rg_onemore | endings[end_stop].reward.text | （II；口腔，成人場景裡用口建立的連接契合 +3、主動權 +5，吞精之後自己的感載 −2（兩處一起改），夜課「口與吞嚥」的技能開場時對方感載 | QUESTS.md:4760 | 轉換器 dev_text.py |
| B | quest | rg_paladin | endings[end_watch].reward.text | （`wa_col_stay`） | QUESTS.md:5762 | 轉換器 dev_text.py |
| B | quest | rg_purify | endings[end_sealed].reward.text | `wa_col_paladin_purify` 只剩寧死不屈 | QUESTS.md:5811 | 轉換器 dev_text.py |
| B | quest | rg_queen | endings[end_open].reward.text | （改造師、義體學 DC 22；寫成 tuning 加 tuning_fuse，id tn_craving_proto 換成 tn_cravi | QUESTS.md:6067 | 轉換器 dev_text.py |
| B | quest | rg_queen | endings[end_refuse].reward.text | `wall -1` | QUESTS.md:6068 | 轉換器 dev_text.py |
| B | quest | rg_roam | endings[end_ride].reward.text | （`vehicle_rule.mod_discounts`，改裝費 ×0.8） | QUESTS.md:4660 | 轉換器 dev_text.py |
| B | quest | rg_thorn | endings[end_mommy].reward.text | `rogue_mommy` 先拉回 0 再加 | QUESTS.md:3785 | 轉換器 dev_text.py |
| B | quest | rg_unfinished | endings[end_stop].reward.text | （委託通知的權重讀旗標 `rg_unfinished_end_stop` ×0.5，E33） | QUESTS.md:5029 | 轉換器 dev_text.py |
| B | quest | rg_unit07 | endings[end_off].reward.text | `wall -1`；`rogue_unit07 -1` | QUESTS.md:5173 | 轉換器 dev_text.py |
| B | quest | rg_yours | endings[end_page].reward.text | 線索 `rg_yours_page` | QUESTS.md:4313 | 轉換器 dev_text.py |
| B | quest | vl_moretti | endings[walked].summary | 含 `_name`、`_asked`、`_walked` | BOND_QUESTS.md:2664 | 轉換器 dev_text.py |
| C | stream_goal | goal_all_tastes | text | （拿到 taste_deep） | COMMISSION_TEMPLATES.md:687 | 轉換器 dev_text.py |
| C | stream_goal | goal_city_watching | text | （拿到 city_watching） | COMMISSION_TEMPLATES.md:451 | 轉換器 dev_text.py |
| C | stream_goal | goal_one_pass_delete | text | （拿到 backup_destroyed） | COMMISSION_TEMPLATES.md:857 | 轉換器 dev_text.py |
| C | stream_goal | goal_talk_to_imprint | text | （拿到 item_found） | COMMISSION_TEMPLATES.md:1045 | 轉換器 dev_text.py |
| C | stream_goal | goal_tape_gone | text | （拿到 source_destroyed） | COMMISSION_TEMPLATES.md:1241 | 轉換器 dev_text.py |
| C | stream_goal | goal_two_out | text | （拿到 captive_status） | COMMISSION_TEMPLATES.md:512 | 轉換器 dev_text.py |
| C | stream_goal | goal_walked_out | text | （挖角版，有 target_willing） | COMMISSION_TEMPLATES.md:388 | 轉換器 dev_text.py |
| D | ability | sk_pilot_bastion | text | 「不能自己換位」用既有的 `rooted` 狀態。 | SKILL_TREES.md:128 | 轉換器 dev_text.py |
| D | ability | sk_pilot_feedback_buffer | text | （機甲的回灌是骨架 `backlash` 陣列逐檔位的百分比，技能 −5、輔助槽的機械神經元也 −5，疊起來最低 10%） | SKILL_TREES.md:119 | 轉換器 dev_text.py |
| D | enemy | en_kd_prog_cam | signature[].text | 觀看數到 6 時，全隊戰敗改走 `exposed`，這一段會被剪成片放上萬華鏡。 | ENEMY_ROSTER.md:794 | 轉換器 dev_text.py |
| E | defeat_event | df_fed_sweetheart_backroom | versions.default.stages[].text | （沒有 `adult_scene`） | DEFEAT_EVENTS.md:2559 | 轉換器 dev_text.py |
| E | defeat_event | df_fed_sweetheart_lossprev | versions.default.stages[].text |  | DEFEAT_EVENTS.md:2608 | 轉換器 dev_text.py |
| E | defeat_event | df_lab_field | versions.masc.stages[].text | （`load +6`） | DEFEAT_EVENTS.md:679 | 轉換器 dev_text.py |
| E | defeat_event | df_police_cell | versions.masc.stages[].text | （`cred −2000`） | DEFEAT_EVENTS.md:206 | 轉換器 dev_text.py |
| E | defeat_event | df_quarantine_center | versions.yuri.stages[].text | （`flag suppress_ace_number`） | DEFEAT_EVENTS.md:1139 | 轉換器 dev_text.py |
| E | defeat_event | df_stripped_rustladder | versions.default.stages[].text | （第二天夜晚，`time` 推到夜晚） | DEFEAT_EVENTS.md:1670 | 轉換器 dev_text.py |
| E | event | wk_promote_metro_2 | text | （`cash +30`） | EVENTS_CITY.md:3961 | 轉換器 dev_text.py |
| E | event | wk_promote_peach_2 | text | （`cash +10`，按 6 一小時、兩小時算） | EVENTS_CITY.md:3788 | 轉換器 dev_text.py |
| E | event | wk_promote_pod_3 | text | （`cash +60`，按 7 一小時、8 小時算） | EVENTS_CITY.md:3826 | 轉換器 dev_text.py |
| F | item | it_script_jammer_1 | desc |  | ITEMS.md:1666 | 轉換器 dev_text.py |
| F | item | it_script_jammer_2 | desc |  | ITEMS.md:1666 | 轉換器 dev_text.py |
| F | item | it_script_jammer_3 | desc |  | ITEMS.md:1666 | 轉換器 dev_text.py |
| F | item | it_script_jammer_4 | desc |  | ITEMS.md:1666 | 轉換器 dev_text.py |
| F | special_map | map_server_room | sheets[].cells[].name |  | COMMISSION_MAPS.md:565 | 轉換器 dev_text.py |
| G | night_skill | nt_costume_transform_3 | requires.conditions[].text | 身上帶著一件帶 `magical_girl` 標籤的道具（閃亮亮），或魔法少女風格的服裝 | NIGHT_LESSONS.md:325 | 轉換器 dev_text.py |
| G | night_skill | nt_costume_transform_3 | requires.conditions[].text | 身上帶著一件帶 `magical_girl` 標籤的道具（閃亮亮） | NIGHT_LESSONS.md:325 | 轉換器 dev_text.py |
| G | night_skill | nt_grow | requires.conditions[].text | （設計圖 tags 有 `morph`） | NIGHT_LESSONS.md:264 | 轉換器 dev_text.py |
| G | night_skill | nt_grow | requires.conditions[].text | （設計圖 tags 有 `morph`） | NIGHT_LESSONS.md:264 | 轉換器 dev_text.py |
| G | night_skill | nt_sense_entangle_3 | requires.conditions[].text | （設計圖 tags 有 `tentacle`） | NIGHT_LESSONS.md:205 | 轉換器 dev_text.py |
| G | night_skill | nt_sense_entangle_3 | requires.conditions[].text | （設計圖 tags 有 `tentacle`） | NIGHT_LESSONS.md:205 | 轉換器 dev_text.py |
| H | quest | fc_angel | nodes[2] | （數字待查） | QUESTS.md（任務點文字） | 轉換器 player_text.py（_RE_COMMENT） |
| H | quest | oth_return | nodes[3] | （計數器要宣告在引擎資料，改成旗標：只問「失敗過沒有」） | QUESTS.md（任務點文字） | 轉換器 player_text.py（_RE_COMMENT） |
| H | quest | bq_jo | nodes[bq_jo_3] | （數字待平衡） | QUESTS.md（任務點文字） | 轉換器 player_text.py（_RE_COMMENT） |
| H | quest | bq_akari | nodes[bq_akari_3] | （數字待平衡） | QUESTS.md（任務點文字） | 轉換器 player_text.py（_RE_COMMENT） |
| H | quest | bq_lulu | nodes[bq_lulu_2] | （數字待平衡） | QUESTS.md（任務點文字） | 轉換器 player_text.py（_RE_COMMENT） |

## 掃描的誤判（不是開發字，沒動）

「引擎蓋」「引擎空轉」「引擎」（人名或詞）、「骨架」當身體或機械的骨架（含任務點標題「星旗的骨架」）、`@all_eyes`（流竄 AI 的帳號名，id 是 `rogue_alleyes`）、事件選項「問初見 SKIN 的後面是誰」（SKIN 是遊戲裡的帳號名；test_0dm.py 的 WHITELIST 有這一筆與理由）、「Spotlight」「B1／B2／B3」（樓層）、`opinion_card` 名字的「工單」（遊戲裡的詞）、`name_pool` 的「引擎」（名字）。事件的 `outcomes[].key`（`ai:這杯我請:owed_cup`）是鍵不是玩家文字，測試不掃 key。

## 沒清掉、要設計書補的（回報給總指揮）

1. 找不到中文名所以整句搬走的 id（詞條「效果」）：`lethal`、`capture`（`on_alert`、`crowded`、`reporter_on_site` 的「敵方不用／預設打法從 capture 換成 lethal」）、`cornered`（`family_home`）、`captive_status` 的一處條件子句（`captive_weak`）、`goal_take_center`（`kaleido_interested`）、`suppress_delayed`／`quarantine`（`suppress_nearby`）、`bridge_lock`／`pinned`（`netvigil_sweep`、`pink_nest` 的戰敗走向）、`police`（`police_sweep` 的戰敗事件）。這些句子現在不給玩家看；設計書若在表裡替這些 id 補「中文名」（「`lethal`｜致命」這種一列），`dev_text.name_map()` 會自動換上，句子就回來。
2. `commission.links.<id>.name` 只有 id 本身的有 30 筆（例：`cp_akari_c_solo` 的 `venue_held`、`cp_mashiro_c_seventh` 的 `tag_cleared`；全部是各委託副本的「連動一覽」，設計書只寫 id 與效果箭頭，沒有中文名）。這是缺值，不是「帶進來的註記」，沒法從這一層去掉；要設計書在連動一覽補名字，或 UI 決定連動名字缺時怎麼顯示。測試只掃有中文的字串，所以不攔這 30 筆。
3. 結局報酬現在有幾處拼接略不順（原文在 design_note）：`fc_nectar end_whitecoat`（「…，報酬：…」）、`rg_headmaid end_master`。要整句重寫需要設計者，不在這張的「照原樣轉寫」內。
4. 沒有開發字樣式、但仍是設計說明的句子，沒動：任務點文字的「同上面主角主導與對方主導的兩個選項」「旗標的寫法同『讓她反過來叫你長官』」（`bq_lulu`、`bq_jo`、`bq_akari`）；報酬文字的「給 perk「暖爐」」（`rg_mommy`，perk 是英文詞）。
5. 其他種類沒有 `design_note` 欄位：這一批搬走的字只在 `out/player_text.devnotes.json`，不在包裡。若要讓 AI 與編輯器在包裡也看得到，要在欄位表加 `design_note`（commission_modifier、night_skill、ability、enemy、event、defeat_event、stream_goal）並改 `engine/src/features/*/check.ts` 的未知鍵檢查（那邊現在拒收，例如 quest 的 `endings[]` 與 `reward` 只認固定的鍵）。這張沒碰 engine/src。

## 影響範圍

- `docs/content/QUESTS.md` 只改第 4754 行的一句（原地改行，行數不變）；世界書行號引用（NPCS、CULTURE、GANGS、DISTRICTS、CORPORATIONS、WORLD、LIFE、FACTIONS）與 `tools/import/dict` 的 src.line 都沒動到。
- 用 scratchpad 的完整建置比對：和現行正式包相比，只有這些筆的玩家文字不同：commission_modifier 33、quest 40（結局報酬與摘要、傳聞、點文字）、defeat_event 6、stream_goal 7、item 4、night_skill 3、event 3、ability 2、enemy 1、special_map 1；種類與筆數沒變。`check-pack` 通過（警告條數與改前同為 1017）。

## 測試

- 新增 `tools/import/tests/test_0dm.py`（13 個）：單元（`dev_text.clean_text` 各種形狀、結局報酬搬進 design_note）＋掃描總包的玩家欄位（預設讀 `tools/import/out/all.pack.json`；`CPP_0DM_PACK` 可指別的檔）。**總指揮重建 out/ 之前，掃描那一條會因為 out/ 還是舊的而失敗**（舊包有 41 處以上）；重建後轉綠。
- 改了 `tools/import/tests/test_player_text.py` 的 `test_placeholder_ticks_removed` 一處：輸入不再帶 `cash +30` 的反引號寫法（這種寫法現在由 dev_text 拿掉），只看 `$a` 的反引號。
- scratchpad 完整建置後跑 `tools/import/tests` 全部 1068 個：只剩 `test_npc_gen.test_committed_outputs_are_current` 一個錯，是 scratchpad 沒有 `ui/` 目錄的環境問題（與這張無關）。`python3 tools/docs/check.py`：67 個檔案，0 個問題。

## 要總指揮做的

1. 跑 `python3 -I tools/import/build_all.py` 重建 `out/` 與 `engine/packs/base/pack.json`，再跑 `tools/import/tests/test_0dm.py`（應全綠）。
2. 不變式編號：2922（已回填）。
3. 若要讓設計書補名字（上面第 1、2 點），那是設計決定。
