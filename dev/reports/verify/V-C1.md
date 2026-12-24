# V-C1 查證：C1.md（133 條）

- 每一條都從 engine/packs/base/pack.json 照 id 取資料，再對照 engine/src 與 tools/import；只讀不改，沒有跑遊戲。
- 資料鍵值都是 pack.json 的 content.event；「o1」是第一個選項。程式路徑省略 engine/src/features/。
- 「改資料」指 EVENTS_CITY.md 與內容包要一起改（內容包是匯入工具產生的）；寫「資料＋匯入工具」的，工具修好重匯就會一起改。
- 自己加的根因：無。
- 匯入工具根因的全包影響（tools/import/lib，實跑 events.convert，772 件、沒寫檔）：〔效果〕留在傳聞 20 件（ev_clauses.py:552）；「同上、同失敗、照…」變空結果約 23 件（:501-502）；付錢、被摸走變成拿錢 3 件 5 處（:311）；「以上、以下、%」的條件數字被當成效果 3 件（沉溺、感載規則約 :315，加上好感規則：nt_deep_logout、wa_haze_net、ev_st_sakura_housekeeping_standoff）；括號註解裡的數字被當效果 3 件（ct_work_ring、wk_overload_s3_well、ev_ad_venue_well_invite）；戰鬥沒有勢力 55 處 40 件，其中 36 處約 32 件是原文寫了對手卻認不得（:599）；旗標鍵是佔位字 5 件；同一句有街區又有區就丟掉區 13 件（ev_where.py:103）：ev_ad_downed_rooftop、ev_ad_drug_honey_withdrawal、ev_ad_drug_honey_withdrawal_back、ev_ad_out_mistaken_worker、ev_ad_out_remote_hijack、ev_ad_out_remote_hijack_found、ev_ad_out_leash_walk、ev_st_port_chrome_standoff、ev_st_sleep_strippers、ev_ms_rain_drain、hm_nb_borrow、hm_nb_quarrel、hm_nb_protection。
- 選項條列以外的「任何選項之後」一行沒讀（events.py）。

編號｜判定｜影響｜根因代號｜證據｜最小的改法｜改哪裡

C1-001｜確定是錯｜低｜LOC｜event.ev_st_hive_rent_drone.where 的 block 含 b_hive_atrium，文字「四號塔十二樓的走廊上」｜block 只留 b_hive_tower4｜改資料
C1-002｜確定是錯｜低｜LOC｜event.ev_st_hive_lost_elder.where 的 block 含 b_hive_tower4，文字在天井市場牆報板前｜block 只留 b_hive_atrium｜改資料
C1-003｜確定是錯｜低｜LOC｜event.ev_st_42_eden_standoff.where 含中城段北、南；琉璃宮只在 b_kabuki42_upper F1｜block 只留 b_kabuki42_upper｜改資料
C1-004｜確定是錯｜中｜LOC｜ev_st_42_izakaya_guest 觸發 enter_block、walk；店是 b_kabuki42_mid_north F4；在店裡走路不發 walk（world/index.ts onEnter），所以一定是在街上看到「橫丁最裡面那一間」｜觸發改 enter_facility，where 加 marker: F4｜改資料
C1-005｜確定是錯｜低｜LOC｜event.ev_st_sakura_checkpoint.where 含 b_sakuramachi_denki，文字「劇場通的巨型螢幕底下」；設計書是刻意寫兩塊街區｜開場拿掉「劇場通的」（保留兩塊街區）｜改資料
C1-006｜確定是錯｜中｜LOC｜ev_st_sakura_graduate 觸發 enter_block、walk；洗衣房是 b_sakuramachi_dorms F5（landmark，停上去會發 enter_facility 帶 marker，world/index.ts:338）｜觸發改 enter_facility，where 加 marker: F5｜改資料
C1-007｜確定是錯｜中｜LOC｜ev_st_crown_service_note 觸發含 enter_block、walk、lead；員工食堂是 b_crown_service F2；這件也由線索（lead）觸發，lead 的 where 只有 district、block，改成 marker 會讓線索永遠開不了，所以改字｜開場改成在服務層的走道上遇到（不寫食堂）｜改資料
C1-008｜確定是錯｜低｜LOC｜event.ev_st_crown_security_standoff.where 含 b_crown_garden、b_crown_shore；噴水池只在 b_crown_plaza F9｜block 只留 b_crown_plaza｜改資料
C1-009｜確定是錯｜中｜LOC｜ev_st_crown_hotel_bar 觸發 enter_block、walk；飯店是 b_crown_shore F3｜觸發改 enter_facility，where 加 marker: F3｜改資料
C1-010｜確定是錯｜中｜LOC｜ev_st_crown_council_eve 觸發 enter_block、walk；垃圾處理間是 b_crown_service F7｜觸發改 enter_facility，where 加 marker: F7｜改資料
C1-011｜確定是錯｜低｜LOC｜ev_st_port_salvage 的 where 含 b_oldport_crater_bay，魚市在 b_oldport_pier F3。原報告「只留碼頭」會弄壞線索：lead l_port_salvage 就放在 b_oldport_crater_bay｜開場「魚市的盡頭」改成「岸邊的盡頭」，where 不動｜改資料
C1-012｜確定是錯｜中｜LOC｜ev_st_port_fuxing_vip 觸發 enter_block、walk；福星是 b_oldport_pier F2（有小地圖，人在店裡時 walk 不發）｜觸發改 enter_facility，where 加 marker: F2｜改資料
C1-013｜確定是錯｜中｜LOC｜ev_st_glass_auction_preview 觸發含 lead；白槌是 b_glass_shore_club_street F2；這件也由線索（lead）觸發，lead 的 where 只有 district、block，改成 marker 會讓線索永遠開不了，所以改字｜開場改成在白槌門口被請進去看預展｜改資料
C1-014｜確定是錯｜中｜LOC｜ev_st_glass_pageant 觸發 enter_block、walk；遊艇俱樂部是 b_glass_shore_marina F2｜觸發改 enter_facility，where 加 marker: F2｜改資料
C1-015｜確定是錯｜低｜LOC｜event.ev_st_under_netvigil_hurt.where 含 b_under_drain_hall，文字「書店街的一個轉角」；線索 l_under_netvigil_hurt 在 b_under_bookstreet，只留它不會壞｜block 只留 b_under_bookstreet｜改資料
C1-016｜確定是錯｜低｜LOC｜event.ev_st_under_drowning_edge.where 含 b_under_platform_market，文字「聖堂前的接入席上」｜block 只留 b_under_sanctum_front｜改資料
C1-017｜確定是錯｜低｜LOC｜ev_st_transit_mistaken 觸發 transit_stop；transit/trip.ts:307 是車開到一站時發，人還在車上，文字「月台上」｜「月台上」改成「車廂裡」｜改資料
C1-018｜確定是錯｜低｜LOC｜ev_st_transit_ferry_parcel 觸發 transit_stop，人已經在船上，文字「上船前」｜改成「靠站的時候」｜改資料
C1-019｜要使用者決定｜低｜IMP｜ev_st_sleep_strippers.where.block 只有 br_rust_stairs。玩家看不出矛盾，但根因是匯入工具：tools/import/lib/ev_where.py:103 _place() 只要認得一塊街區，就丟掉同一句裡只寫到「區」的部分。全包 13 件受影響（清單在檔頭）｜選項：A 匯入工具把漏掉的區展開成它的街區，13 件一起補（建議；C2-025、C2-028 是同一個根因而且影響高）；B 只改設計書的說明｜匯入工具＋資料
C1-020｜確定是錯｜低｜LOC｜ev_ms_last_train.where 只有 kind: metro；transit_stop 每一站都發，文字「過了蜂巢天井站」｜改成「末班車過了一站」（不限線）｜改資料
C1-021｜確定是錯｜低｜LOC｜ev_ms_peach_door 沒有 where，文字「桃子屋門口」；沒有桃子屋的街區也抽得到｜文字改成「便利店門口」，或 where 列出有桃子屋的街區｜改資料
C1-022｜確定是錯｜低｜LOC｜ev_ms_returned_neighbor.where 是 district: hive，文字「四號塔的走廊盡頭」｜where 改 block: b_hive_tower4｜改資料
C1-023｜確定是錯｜低｜TIME｜ev_st_hive_alian_errand 的時段含 afternoon；npc_lian.haunts 下午在 b_hive_tower4，不在櫃檯後面｜when.time 拿掉 afternoon｜改資料
C1-024｜確定是錯｜低｜LOC｜ev_st_hive_diner 由 lead 觸發，where 只有 b_hive_east，人在街上；露露已經把咖啡放在你面前；這件也由線索（lead）觸發，lead 的 where 只有 district、block，改成 marker 會讓線索永遠開不了，所以改字｜開場補一句你走進餐館坐下｜改資料
C1-025｜確定是錯｜低｜LOC｜ev_st_42_chapel_morning 觸發 enter_block、walk，正在走路卻「在長椅上醒過來」。原報告要改成睡醒觸發也行，但 where 會變窄｜開場改成在長椅上坐著等酒退（最小；和 038、050 同一件一起改）｜改資料
C1-026｜確定是錯｜低｜LOC｜event.ev_st_sakura_tokko_standoff.where 含神社坡，文字「千本通的鐵捲門」｜拿掉「千本通的」｜改資料
C1-027｜確定是錯｜低｜TIME｜ev_st_crown_kuga_bench 的時段含 dawn；npc_kuga.haunts 清晨在 b_sakuramachi_dorms F1｜when.time 拿掉 dawn｜改資料
C1-028｜確定是錯｜低｜TIME｜ev_st_port_shipyard_noon 時段 dawn～afternoon，文字「午休」｜when.time 只留 noon｜改資料
C1-029｜確定是錯｜低｜LOC｜event.ev_st_port_chrome_standoff.where 含 br_south_gate，文字「從倉庫之間慢慢踱出來」。往鏽帶的路也因 ev_where.py:103 沒進資料｜文字改「從路邊慢慢踱出來」｜改資料
C1-030｜確定是錯｜低｜LOC｜ev_st_glass_black_rose 的 where 含 b_glass_shore_villas，文字「林蔭道的路燈下」。原報告「只留林蔭道」會弄壞線索：lead l_glass_black_rose 就在別墅區｜「林蔭道的路燈下」改成「路燈下」｜改資料
C1-031｜確定是錯｜中｜LOC｜ev_st_rust_blackspring_standoff 沒有載具條件，走路的人也被念車牌、叫下車｜開場改成「你的名字在名單上，叫你停下」｜改資料
C1-032｜確定是錯｜低｜LOC｜ev_st_rel_story 觸發 enter_facility 沒有 where，診所、銀行也會「點了兩碗一樣的」（現在因 097 根本不出現，修好 097 之後才會露出來）｜where.facility 列吃東西的種類｜改資料
C1-033｜確定是錯｜高｜LOC｜三件都是人在場館裡、資料只寫街區。其中 ev_st_sakura_carmen_back_row 不只是地點不對：要 npc_here npc_carmen＋prime／late 街頭，但她 prime 在 b_sakuramachi_senbon F1（有小地圖，不站在街上，npcs/cells.ts streetPeople）、late 在舊港，平常永遠抽不到（約她見面或隊友除外）。ev_st_lg_arashi_theater、ev_st_lg_carmen_barefoot 沒有 npc_here，會出現，只是在街上看到場館裡的事｜三件都改 enter_facility＋marker: F1（b_sakuramachi_theater F1、b_sakuramachi_senbon F1）；back_row 的 when 只留 prime｜改資料
C1-034｜確定是錯｜低｜LOC｜ev_ms_row_of_suits 的 where 含 b_kabuki42_lower，選項「退出市場」｜「退出市場」改「退出去」｜改資料
C1-035｜確定是錯｜低｜TIME｜si_tower_garden 沒有 when，選項「問今晚的月亮」｜改「問月亮」｜改資料
C1-036｜確定是錯｜低｜LOC｜event.si_wreck_valve.where 只有 site: st_wreck（設計書寫任一層），文字「在艦橋的殘骸裡轉身時」｜「艦橋的殘骸」改「殘骸」｜改資料
C1-037｜確定是錯｜中｜GENDER｜ev_st_hive_roster_borrow 文字寫死「他」；$npc 是名冊上任何人。引擎的 {他} 只跟登場角色走（director/seams.ts:49-59、run.ts:200），觸發點帶的 $npc 沒有代名詞代號；｜改寫成不用代名詞的句子（或引擎補 {npc.他}，一次解決 037、040、041）｜改資料
C1-038｜確定是錯｜中｜CAST｜ev_st_42_chapel_morning：cast a 是 gen:{}，文字寫死「他」，而且條件是有同行夥伴、登場的卻是新生成的陌生人（npcs/index.ts:781 castGen）｜cast 改名冊的人（pick: { roster: true }），「他」改 {他}｜改資料
C1-039｜確定是錯｜高｜CAST｜ev_st_glass_poached：文字與選項都說是你名冊上的人被挖角，cast a 是 gen:{}｜cast 改 pick: { roster: true }｜改資料
C1-040｜確定是錯｜中｜GENDER｜ev_st_rust_roster_hurt 寫死「他」。同 037｜同 037｜改資料
C1-041｜確定是錯｜中｜GENDER｜ev_st_under_drowning_edge 寫死「他」。同 037｜同 037｜改資料
C1-042｜確定是錯｜中｜CAST｜si_eden_catalog：cast a 是 gen:{}，文字「是你沒見過的乖順」「回到你身邊」講的是你認識的人｜cast 改 known: {}｜改資料
C1-043｜確定是錯｜中｜CAST｜ev_st_sakura_carmen_tape：文字燈和柚都在，條件是 any。實際只會有燈：燈 late 在 F9（沒有小地圖，站在街上）成立，柚 prime 平日與 late 都在四十二番街、週末 prime 在 F1 裡。原報告「改成 all」會讓它永遠不出現｜文字只寫燈一個人；requires 只留 npc_akari｜改資料
C1-044｜確定是錯｜低｜CAST｜ev_st_port_roster_arrested：奈奈報信，$npc 可能就是 npc_nana（life.ts 的 arrested 不排除她）｜requires 加「$npc 不是 npc_nana」；條件寫不出來就把報信的人改成不具名的街坊｜改資料
C1-045｜要使用者決定｜低｜GENDER｜ev_st_under_wedding：文字「新娘」「她們」，cast a、b 都不限性別｜選項：A 兩位釘 female（建議，照開場的寫法）；B 文字改成不分性別的「兩位新人」｜改資料
C1-046｜確定是錯｜中｜CAST｜ev_ms_returned_neighbor：文字是你認得腳步的失蹤鄰居，cast a 是 gen:{}｜文字改「某戶失蹤的鄰居」（最小；鄰居不一定在認識的人裡）｜改資料
C1-047｜確定是錯｜中｜IMP｜ev_st_hive_pink_leak o1：success 是 []，critical 鄰里 +3、fail 鄰里 +1；設計書「成功，同上，沒有謝禮」。根因 tools/import/lib/ev_clauses.py:501-502：沒有效果詞與數字的小句只進 narrative，不報錯；｜success 補 neighborhood +3、affinity npc_fengfeng +2｜改資料＋匯入工具
C1-048｜確定是錯｜中｜SIGN｜ev_st_hive_bead_night o2 fail 是 cash +30；設計書「扒手摸走現金 C$30」。根因 ev_clauses.py:311 的現金規則不看前面的「摸走、付」｜改 cash −30｜改資料＋匯入工具
C1-049｜確定是錯｜中｜IMP｜ev_st_42_festival_block o3 fail 只有 cash −450；設計書「失敗，同一件，現金 −450」（「同一件」沒讀）。四個選項也都沒有 district_state（tools/import/events.py 的 _opt 只讀選項條列，不讀「任何選項之後」那一行）｜fail 補 part_standard_actuator_200；四個選項各補 district_state { festival, 6 }｜改資料＋匯入工具
C1-050｜確定是錯｜高｜SIGN｜ev_st_42_chapel_morning o1 success 是 cash +100，撤銷要付錢卻拿到錢。同 048 的根因｜改 cash −100｜改資料＋匯入工具
C1-051｜確定是錯｜中｜IMP｜ev_st_42_eden_chase o1 fumble 是 []（設計書「同失敗」），比 fail 輕；fail 的 fight 沒寫 faction（設計書「回收員動手（戰鬥，伊甸園）」，「回收員」認不得）。根因 tools/import/lib/ev_clauses.py:501-502：沒有效果詞與數字的小句只進 narrative，不報錯；｜fumble 補成和 fail 一樣；fight 加 faction: eden｜改資料＋匯入工具
C1-052｜確定是錯｜中｜IMP｜ev_st_42_hotel_raid o3 fail 只有 cash −100，和 success 一樣；設計書「照配合結算」。根因 tools/import/lib/ev_clauses.py:501-502：沒有效果詞與數字的小句只進 narrative，不報錯；｜fail 補 o1 的 start { scan, hotel_raid }｜改資料＋匯入工具
C1-053｜確定是錯｜中｜IMP｜ev_st_sakura_checkpoint o2 fail 是 []；設計書「照配合結算」。根因 tools/import/lib/ev_clauses.py:501-502：沒有效果詞與數字的小句只進 narrative，不報錯；｜fail 補 o1 的 start { scan, sakura_checkpoint }｜改資料＋匯入工具
C1-054｜確定是錯｜高｜IMP｜ev_st_sakura_housekeeping_standoff o3 success 有 favor tokko +20；設計書只是括號裡「好感 20 以下時」的條件。ev_clauses.py 的好感規則沒有排除「以上、以下」｜刪掉 favor +20，只留 hostility +2｜改資料＋匯入工具
C1-055｜確定是錯｜低｜CRIT｜ev_st_sakura_graduate o1 critical 只有 affinity +3，缺 success 的旗標與設計書的門禁卡。outcomeList（director/body.ts:316-321）只取 critical；旗標 graduate_contact 沒有人讀，所以玩家實際只少一張卡｜critical 補 item acc_pass_ring（或同級的門禁卡）與旗標｜改資料
C1-056｜確定是錯｜高｜SIGN｜ev_st_port_chrome_toll o2 success +15、fail +45，o3 fail +60 都變成拿錢；設計書「付現金 15／45／60」。同 048 的根因｜三處改成負數｜改資料＋匯入工具
C1-057｜確定是錯｜低｜FLAG｜鍵名是佔位字：masque_seen:<NPC>、mascot_door:<區>、missing:<名字>、old_node:<位置>（ids 四件都成立）。四個鍵都沒有人讀，旗標也不寫進畫面（coreEffects.ts 旗標的 describe 回空字串），玩家看不到｜鍵改成固定字（去掉冒號後段）；匯入工具遇到 <…> 要報錯。全包還有第五件 stripped:<件>（見 103）｜改資料＋匯入工具
C1-058｜確定是錯｜低｜IMP｜ev_st_rust_sandstorm o1 fumble 只有鎖義眼；設計書「同失敗，…」。根因 tools/import/lib/ev_clauses.py:501-502：沒有效果詞與數字的小句只進 narrative，不報錯；｜fumble 補 time +4、hp −4｜改資料＋匯入工具
C1-059｜確定是錯｜低｜IMP｜ev_st_rust_mech_exhibition o1 fumble 是 []，fail 是 hp −2；設計書「同失敗」｜fumble 補 hp −2｜改資料＋匯入工具
C1-060｜確定是錯｜中｜IMP｜ev_st_under_drain_deal o2 success 只有 cash −250；設計書「東西到手」沒寫物品 id，沒有讀成效果｜success 補 part_standard_actuator_200｜改資料
C1-061｜確定是錯｜中｜IMP｜ev_st_under_soft_voice o2 fail 是 []；設計書「照回應的失敗」。根因 tools/import/lib/ev_clauses.py:501-502：沒有效果詞與數字的小句只進 narrative，不報錯；｜fail 補 load +10、sink +2｜改資料＋匯入工具
C1-062｜確定是錯｜低｜IMP｜ev_st_bridge_shinbon_line o2 fail 是 []；設計書「同上」｜fail 補 time +1｜改資料＋匯入工具
C1-063｜確定是錯｜低｜IMP｜ev_ms_smile_review o2 fail 是 []；設計書「失敗，惡意韌體：潛伏期」沒寫 id，被當敘述｜fail 補 malware { pool: lace, stage: 0 }（同檔 soft_voice 的寫法）｜改資料
C1-064｜確定是錯｜中｜NOFX｜si_t9_inspection o1 fumble：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「戰鬥（沒寫誰）」查不到只進 notes；同件 fail 就寫 hizakura｜fight 補 faction: hizakura｜改資料＋匯入工具
C1-065｜確定是錯｜中｜IMP｜si_mech_smuggler o3 success 白拿兩劑冷卻劑（設計書「價錢是天井市場的一半」沒有數字，沒讀）；o2 fail 是 []（設計書「照付過路錢」）｜o3 success 補扣錢（冷卻劑牌價的一半 ×2）；o2 fail 補 cash −50｜改資料＋匯入工具
C1-066｜確定是錯｜中｜NOFX｜si_tower_cleaning o1、o2、o3：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「家政課、警備局」查不到只進 notes；o1 設計書寫精英，補 ranks｜fight 補 faction: hizakura｜改資料＋匯入工具
C1-067｜確定是錯｜低｜IMP｜si_ngc_lenora o2 fail 是 []；設計書「惡意韌體一個（潛伏期）」。整件現在因 102 不出現｜fail 補 malware { pool: lace, stage: 0 }｜改資料
C1-068｜確定是錯｜高｜REWARD｜si_forge_pit o1 是 cash +800、fight、favor +3 並列，還沒打就先給，輸了也有。「；贏：」不合 ev_clauses.py 的「打贏：」寫法（_WIN），沒拆成 on_win｜獎勵移進 fight.on_win｜改資料＋匯入工具
C1-069｜確定是錯｜中｜IMP｜si_sanct_wall o2 fail 是 []；設計書「照「聽那個聲音」」｜fail 補 sink +2、旗標 wall:server_data｜改資料＋匯入工具
C1-070｜確定是錯｜低｜REWARD｜ev_st_hive_diner o3「撐一個早上」沒有 time；設計書也沒寫｜補 time +4｜改資料
C1-071｜確定是錯｜低｜REWARD｜ev_st_42_studio_extra 文字說站兩小時，沒有 time；設計書也沒寫｜補 time +2｜改資料
C1-072｜確定是錯｜低｜IMP｜ev_st_42_hanmu_lockout o1 fumble 只有 honey −1；設計書「同失敗，蜜糖會好感 −1」｜fumble 補 time +1｜改資料＋匯入工具
C1-073｜確定是錯｜低｜IMP｜ev_st_port_market_raid o2 fumble 只有胭脂堂敵對 +3；設計書「同失敗，…」｜fumble 補 rep −1｜改資料＋匯入工具
C1-074｜要使用者決定｜高｜REWARD｜五件都成立：coreEffects.ts:23-60 內建事件一次拿到的錢照地方等級夾（I 120、II 360、III 1200），舊港與蜂巢都是 I 級。fuxing_vip 150/300/500、hiyosai 200、doujin_market（br_overpass 屬蜂巢）900/800、si_well_drug_swap（st_well I 級）200 都只剩 120；si_nectar_rich（st_sanatorium III 級）1500 剩 1200。畫面有提示，但大成功和成功一樣、賭贏拿不回說好的數字｜選項：A 把金額改到上限內並拉開大成功與成功（最省）；B 給賭贏、賣貨這種效果一個「付款」記號不夾（引擎已有 payout，建議：先列出哪幾類算付款，其餘照 A）｜資料或引擎
C1-075｜要使用者決定｜低｜REWARD｜ev_st_rust_boneyard_scale o3 fail 只有 cash −450；設計書就這樣寫，不是漏讀，但玩家付更多卻什麼都沒有、也沒說明｜選項：A 照 049 的寫法（同一件、比較貴，建議）；B 改成只被騙一部分｜改資料
C1-076｜要使用者決定｜低｜REWARD｜ev_st_rust_tavern_fuel o1 fail 只有 cash −70（成功 −40 有貨）；設計書就這樣寫｜同 075：建議失敗也給貨，只是比較貴｜改資料
C1-077｜確定是錯｜低｜REWARD｜si_t9_bowl o3 沒有 need，也不扣糰糧｜補 need has_item it_ration_day 與 item −1｜改資料
C1-078｜確定是錯｜中｜NOFX｜si_ruri_chip_room o1 fail：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「回收員」查不到只進 notes；同一筆還加伊甸園敵對｜fight 補 faction: eden｜改資料＋匯入工具
C1-079｜確定是錯｜中｜NOFX｜si_ruri_drunk_exec o2 fumble：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「契約保全」查不到只進 notes；同件 fail 加伊甸園敵對｜fight 補 faction: eden｜改資料＋匯入工具
C1-080｜確定是錯｜中｜IMP｜si_well_pump_flood o3「退回上層」只有 time +1，人還在下層；o2 fail「被沖回上層」只有 hp −6。沒有反引號 move 的「上層」沒讀｜兩處補 move { site: st_well, floor: mid }｜改資料
C1-081｜確定是錯｜中｜IMP｜si_hzk_sim_pod o3 只有 favor +1，選項說得離開這一層；設計書「（移動到 2F）」在括號裡，被 ev_clauses.py 第 4 步去掉｜補 move { site: st_hizakura_hq, floor: f2 }｜改資料＋匯入工具
C1-082｜確定是錯｜中｜NOFX｜si_hzk_rooftop_eye o1 fail：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「警備局」查不到只進 notes｜fight 補 faction: hizakura｜改資料＋匯入工具
C1-083｜確定是錯｜中｜NOFX｜si_hzk_master_count o2 fail：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「警備局」查不到只進 notes｜fight 補 faction: hizakura｜改資料＋匯入工具
C1-084｜確定是錯｜中｜NOFX｜si_hoko_message o2 fail：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「家政課」查不到只進 notes｜fight 補 faction: hizakura｜改資料＋匯入工具
C1-085｜確定是錯｜中｜NOFX｜si_tower_ledger o2 fumble：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「警備局」查不到只進 notes｜fight 補 faction: hizakura｜改資料＋匯入工具
C1-086｜要使用者決定｜中｜NOFX｜si_ngc_lenora o3 的 fight 沒寫對手，設計書是蕾諾拉（首領）。整件現在因 102 不出現｜選項：A fight { faction: nightingale, ranks: [boss] }（建議，先不用新敵人）；B 做蕾諾拉專屬的敵人｜改資料
C1-087｜確定是錯｜低｜NOFX｜si_forge_my_arm o3 fail：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「戰鬥（沒寫誰）」查不到只進 notes；整件現在因 103 不出現｜fight 補 faction: chrome｜改資料＋匯入工具
C1-088｜要使用者決定｜低｜REWARD｜si_wreck_valve o3 是 []：共用氣瓶不付代價；設計書「氧氣各剩一半，只能再走一層」寫不出效果｜選項：A 補旗標 wreck:low_air，和 o1 失敗同樣代價（建議）；B 維持免費，當成有隊友的好處｜改資料
C1-089｜確定是錯｜中｜NOFX｜si_nectar_rich o1 fumble：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「生體保全」查不到只進 notes｜fight 補 faction: nectar｜改資料＋匯入工具
C1-090｜確定是錯｜中｜NOFX｜si_nectar_ward o2 fail：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「生體保全」查不到只進 notes｜fight 補 faction: nectar｜改資料＋匯入工具
C1-091｜確定是錯｜中｜NOFX｜si_rig_confession o3 fail：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「無橋私兵」查不到只進 notes｜fight 補 faction: blackspring｜改資料＋匯入工具
C1-092｜確定是錯｜中｜NOFX｜si_ref_worker o1 fail：fight 沒有 faction；沒寫 faction 的簡寫戰鬥是無勢力（director/run.ts:749）；根因 ev_clauses.py:599 fight() 只認勢力全名，「無橋私兵」查不到只進 notes｜fight 補 faction: blackspring｜改資料＋匯入工具
C1-093｜確定是錯｜中｜FLAG｜ev_st_rust_blackspring_standoff o2 need 旗標 blackspring_manifest；si_rig_manifest 寫的是 blackspring:manifest｜need 的鍵改 blackspring:manifest｜改資料
C1-094｜確定是錯｜低｜FLAG｜ev_st_bridge_crown_gate 讀 not flag crown_pass，全包與 engine/src 沒有人寫｜改成 not has_item acc_pass_ring｜改資料
C1-095｜確定是錯｜高｜CAST｜ev_st_rel_favor：requires 用 $a；街頭沒有人綁 $a（bindCandidates 的三個回答者 world:454、contract:119、series:134 都不給），換不到的代號照舊不成立（director/model.ts requiresOk），cast 又是 gen:{}，所以永遠不出現。gate_clear 在事件裡只有這四件會給，不出現＝認識的人的親密度門檻沒有街頭這條路。原報告只改資料不夠：cast 在事件開了之後才挑，挑不到就換臨時角色（npcs/index.ts:511 castPick），沒有人在等的時候會變成陌生人登場｜引擎：抽事件時先看 cast 的 pick／known 有沒有人符合，沒有就不抽；資料：cast 改 pick { gate_waiting: true }＋known.requires（人在這裡；npc_here 現在一定要寫 npc，要改成沒寫就看候選人），requires 拿掉 $a 那幾條（親密度用 known.stage 或 affinity_stage；affinity 條件一定要寫 key，不能照候選人測）。這一個引擎改動也解決 C2-036、C2-075｜引擎＋資料
C1-096｜確定是錯｜高｜CAST｜ev_st_rel_together：requires 用 $a；街頭沒有人綁 $a（bindCandidates 的三個回答者 world:454、contract:119、series:134 都不給），換不到的代號照舊不成立（director/model.ts requiresOk），cast 又是 gen:{}，所以永遠不出現。gate_clear 在事件裡只有這四件會給，不出現＝認識的人的親密度門檻沒有街頭這條路。原報告只改資料不夠：cast 在事件開了之後才挑，挑不到就換臨時角色（npcs/index.ts:511 castPick），沒有人在等的時候會變成陌生人登場｜引擎：抽事件時先看 cast 的 pick／known 有沒有人符合，沒有就不抽；資料：cast 改 pick { gate_waiting: true }＋known.requires（人在這裡；npc_here 現在一定要寫 npc，要改成沒寫就看候選人），requires 拿掉 $a 那幾條（親密度用 known.stage 或 affinity_stage；affinity 條件一定要寫 key，不能照候選人測）。這一個引擎改動也解決 C2-036、C2-075｜引擎＋資料
C1-097｜確定是錯｜高｜CAST｜ev_st_rel_story：requires 用 $a；街頭沒有人綁 $a（bindCandidates 的三個回答者 world:454、contract:119、series:134 都不給），換不到的代號照舊不成立（director/model.ts requiresOk），cast 又是 gen:{}，所以永遠不出現。gate_clear 在事件裡只有這四件會給，不出現＝認識的人的親密度門檻沒有街頭這條路。原報告只改資料不夠：cast 在事件開了之後才挑，挑不到就換臨時角色（npcs/index.ts:511 castPick），沒有人在等的時候會變成陌生人登場｜引擎：抽事件時先看 cast 的 pick／known 有沒有人符合，沒有就不抽；資料：cast 改 pick { gate_waiting: true }＋known.requires（人在這裡；npc_here 現在一定要寫 npc，要改成沒寫就看候選人），requires 拿掉 $a 那幾條（親密度用 known.stage 或 affinity_stage；affinity 條件一定要寫 key，不能照候選人測）。這一個引擎改動也解決 C2-036、C2-075｜引擎＋資料
C1-098｜確定是錯｜高｜CAST｜ev_st_rel_trouble：requires 用 $a；街頭沒有人綁 $a（bindCandidates 的三個回答者 world:454、contract:119、series:134 都不給），換不到的代號照舊不成立（director/model.ts requiresOk），cast 又是 gen:{}，所以永遠不出現。gate_clear 在事件裡只有這四件會給，不出現＝認識的人的親密度門檻沒有街頭這條路。原報告只改資料不夠：cast 在事件開了之後才挑，挑不到就換臨時角色（npcs/index.ts:511 castPick），沒有人在等的時候會變成陌生人登場｜引擎：抽事件時先看 cast 的 pick／known 有沒有人符合，沒有就不抽；資料：cast 改 pick { gate_waiting: true }＋known.requires（人在這裡；npc_here 現在一定要寫 npc，要改成沒寫就看候選人），requires 拿掉 $a 那幾條（親密度用 known.stage 或 affinity_stage；affinity 條件一定要寫 key，不能照候選人測）。這一個引擎改動也解決 C2-036、C2-075｜引擎＋資料
C1-099｜確定是錯｜中｜FLAG｜ev_st_lg_hale_uso requires 旗標 uso_tour，全包沒有人寫，永遠不出現；ev_st_hive_uso_tour 還有星旗好感 20 可走｜由 ev_st_hive_uso_tour 立 uso_tour，hale_uso 就接得上；uso_tour 那件自己的條件拿掉這個旗標｜改資料
C1-100｜確定是錯｜高｜LOC｜ev_st_hive_hebo_cabinet 觸發 enter_block、walk，要 npc_here npc_hebo＋afternoon／late；他這兩段在 b_hive_tower4 F2（有小地圖，不站街上），平常永遠不成立。旗標 site:t9:hebo_map 只有這件寫：st_tower9 的地下入口打不開；oth_tower9 開線還可走 site:t9:nora_guide，所以不是整條線死掉｜觸發改 enter_facility，where 加 marker: F2｜改資料
C1-101｜確定是錯｜中｜FLAG｜si_well_after_bout 觸發 arena_result，where 沒寫 won；arena/settle.ts announceDraft 贏輸都發，where.won 是字串 true／false，輸了也看到「輸給你的對手」｜where 加 won: "true"｜改資料
C1-102｜確定是錯｜高｜FLAG｜si_ngc_lenora requires 旗標 site:ngc:reached_core，沒有人寫，永遠不出現（蕾諾拉只在這裡見得到）｜拿掉這個條件（where 已經限 st_night_core b3）｜改資料
C1-103｜要使用者決定｜中｜FLAG｜si_forge_my_arm requires 旗標鍵是字面的 stripped:<件>，沒有人寫，永遠不出現｜選項：A 被拆走義體的戰敗事件（df_stripped_oldport_van、df_stripped_rustladder、df_chrome_road 等）立固定旗標 stripped，這裡改讀它（建議）；B 引擎補「少了一件義體」的條件｜改資料
C1-104｜確定是錯｜低｜FLAG｜ev_st_hive_diner 立 diner_saved 之後自己不擋，repeat_days 過後店又快要收；diner_saved 有任務 nb_lulu 讀｜requires 加 not flag diner_saved｜改資料
C1-105｜要使用者決定｜中｜NOFX｜十二件都成立：roster_borrow、alian_errand、tape_booth、lost_doll、kuga_bench、service_note、council_eve、gambler、masque、tanker、roster_hurt、lightrail_gang 的 start_commission 都沒寫 type，fixer/push.ts 由當區中間人隨機湊一件。全包同樣寫法 29 處、23 件（C2 的 hm_res_talk、hm_door_corp_talk、ct_serve_partner_talk、nt_harbor_fixer、nt_avenue_bounty、hm_vis_fixer 也是；後三件文字本來就只說「一件委託」，不算錯）｜選項：A 逐件補 type、title、brief（建議，參數引擎都有）；B 開場與選項改成「介紹你一件別的活」｜改資料
C1-106｜確定是錯｜低｜FLAG｜ev_st_crown_kuga_bench 的 any 裡 met_kuga 沒有人寫，只剩街頭信譽 15｜met_kuga 改成 npc_known／affinity npc_kuga｜改資料
C1-107｜要使用者決定｜高｜NOFX｜ev_st_port_roster_arrested：npcs/life.ts、churn.ts 只加 arrested，engine/src 找不到移除；被捕的人算缺席、不能派。o1 付 1500、o2 斡旋都救不回來，o3 是隨機委託｜選項：A 補一個「放人」效果，o1、o2 成功用它，並讓被捕自己有期限（建議）；B 只給期限，事件改成縮短；C 事件只寫探望。牽涉引擎與平衡｜引擎＋資料
C1-108｜確定是錯｜低｜FLAG｜ev_st_glass_pool_party o3 fail、ev_st_glass_pageant o1 fumble 都立 glass_guard_watch，沒有人清，ev_st_glass_polite_guard 的權重從此 ×2（兩件都成立）｜兩處補 later { after_hours: 168, flags: { glass_guard_watch: false } }｜改資料
C1-109｜確定是錯｜低｜FLAG｜si_ruri_recognized 的 any 裡 site:ruri:visited 沒有人寫，只剩四十二番街豔名 40｜拿掉那一條，或在 st_ruri 第一次進場立旗標｜改資料
C1-110｜確定是錯｜低｜FLAG｜si_eden_scan 的 any 裡 eden_guest 沒有人寫，只剩 fake_id 物品｜拿掉那一條｜改資料
C1-111｜確定是錯｜中｜IMP｜ev_st_hive_armistice_vet：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-112｜確定是錯｜中｜IMP｜ev_st_hive_uso_tour：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-113｜確定是錯｜中｜IMP｜ev_st_hive_nose_art：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-114｜確定是錯｜中｜IMP｜ev_st_42_festival_block：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-115｜確定是錯｜中｜IMP｜ev_st_42_izakaya_guest：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「〔效果〕，」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-116｜確定是錯｜中｜IMP｜ev_st_crown_hotel_bar：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-117｜確定是錯｜中｜IMP｜ev_st_port_salvage：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-118｜確定是錯｜中｜TXT｜ev_st_glass_poached 開場第一句是「（有人來挖你名冊上的人；$a 是名冊上的一位。）」；tools/import/events.py:663 _open_text 照抄，player_text.py 只拿掉帶工單號或「暫定」的括號｜刪掉括號那一句｜改資料
C1-119｜確定是錯｜中｜IMP｜ev_st_rust_mech_exhibition：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-120｜確定是錯｜中｜IMP｜ev_st_rust_tavern_fuel：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜整句只剩〔效果〕：拿掉 text，或補一句內容；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-121｜確定是錯｜中｜IMP｜ev_st_rust_drive_in：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-122｜確定是錯｜中｜IMP｜ev_st_transit_mistaken：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-123｜確定是錯｜中｜TXT｜ev_st_rel_favor 開場把（街坊）（行者）兩種寫法一起印，o1、o2 也沒有 need。事件現在因 095 不出現，修好 095 時一起改｜只留街坊那一種；行者的寫法拆成另一件或用版本｜改資料
C1-124｜確定是錯｜中｜TXT｜ev_st_rel_story 同樣兩種寫法一起印；o1 的傳聞是「關於{他}的一件事，寫進{他}的關係條目」。現在因 097 不出現｜只留一種寫法；傳聞拿掉 text｜改資料
C1-125｜確定是錯｜中｜IMP｜ev_ms_balloon_wire：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-126｜確定是錯｜中｜IMP｜ev_ms_honey_bounty：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-127｜確定是錯｜中｜IMP｜ev_ms_coldstore_suit：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-128｜確定是錯｜中｜IMP｜ev_ms_smile_review：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-129｜確定是錯｜低｜TXT｜si_ruri_recognized 的 rumor.text 是「這一層的未知揭開一項」，是效果說明｜改成 scout_reveal，或寫成一句傳聞｜改資料
C1-130｜確定是錯｜中｜IMP｜si_hzk_trainee：rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印「聽到一則傳聞：…」。根因 ev_clauses.py:481 先把「旗標 `x`」換成〔效果〕，:552 rumor() 只會剝「旗標…」｜整句只剩〔效果〕：拿掉 text，或補一句內容；工具改了一次修好全包 20 件｜改資料＋匯入工具
C1-131｜要使用者決定｜低｜TXT｜合成條目逐件看：點到名的 28 件都有至少一筆「只有題目」的傳聞，全部成立；其中 bridge_halfway「外環這週哪一段有無宿眾的騎手」、sakura_graduate「你看到忠誠調校的痕跡」、vending_overload「緋櫻的內部文件」語意還算完整，影響最小。C1、C2 之外也一樣：全包有 text 的傳聞 129 筆｜選項：A 逐件寫成有內容的一句（129 筆，量大）；B rumor 遇到短題目時改顯示成「你打聽到了：…」並交給 AI 寫內容（建議，只改一處）；C 不改｜資料或引擎
C1-132｜確定是錯｜低｜TXT｜ev_st_rel_trouble 選項字「對方是行者，照行者的規矩替對方擋下來」，need 只有親密度 80，不查行者。現在因 098 不出現｜選項字拿掉「對方是行者，」｜改資料
C1-133｜不是問題｜低｜TXT｜ev_st_crown_service_note 是服務層街頭、折四折塞外套口袋；si_tower_note 是要地「緋櫻塔」裡、洗衣房的小方塊。兩件在不同地方、後續選項不同，玩家看到的是兩種遞法｜不改｜—
