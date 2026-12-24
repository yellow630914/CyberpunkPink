# V-C2 查證：C2.md（111 條）

- 每一條都從 engine/packs/base/pack.json 照 id 取資料，再對照 engine/src 與 tools/import；只讀不改，沒有跑遊戲。
- 「o1」是第一個選項；程式路徑省略 engine/src/features/。匯入工具根因的全包影響筆數寫在 V-C1.md 檔頭。
- 自己加的根因：DUP（兩件文字一樣）。

編號｜判定｜影響｜根因代號｜證據｜最小的改法｜改哪裡

C2-001｜要使用者決定｜低｜LOC｜三件都成立：觸發 login 沒有 where；login 在委託的內海段、自己去的一趟、簾後館開始時也會發（netrun/common.ts:38、dive/ops.ts:68），帶的只有身體所在位置。內海沒有港灣的公開街區可以限。範圍外的 wa_ 另有 12 件 login 事件同樣沒有 where｜選項：A 文字改成「登入時收到」的寫法（建議，最省）；B login 帶出是哪一種登入，where 只收平常的潛入｜資料或引擎
C2-002｜確定是錯｜中｜CAST｜nt_harbor_guest：文字「一個熟悉的化身」，cast a 是 gen:{}，castGen 一律生成新的人｜cast 改 known: {}｜改資料
C2-003｜確定是錯｜中｜LOC｜五件都成立（nt_avenue_bounty、netvigil、skin、bank、nt_lg_yoi_roster）：觸發 login 沒有 where；login 在委託的內海段、自己去的一趟、簾後館開始時也會發（netrun/common.ts:38、dive/ops.ts:68），帶的只有身體所在位置；文字都在大街｜觸發改 enter_floor、where { face: net, region: avenue }；告示柱限 b_avenue_port、SKIN 店限 b_avenue_shops｜改資料
C2-004｜確定是錯｜中｜NOFX｜nt_avenue_netvigil o3 只有敵對 +3，沒有登出。注意：net_logout 只在「一趟」（NetRun）裡作用（netrun/asked.ts:24-30 askBlock「現在不在網內的行程裡」），在內海公開街區走動時補了也沒用，o2 失敗已經寫了的那一筆現在也是空轉｜效果 net_logout 要能同時結束公開內海的潛入（引擎，dive 已有自動登出的做法），再補 net_logout｜引擎＋資料
C2-005｜要使用者決定｜低｜NOFX｜nt_avenue_bank：開場說帳戶已經凍結，資料沒有任何凍結；o2 成功只立沒人讀的 bank:moved_to_cash，錢沒有轉｜選項：A 開場改「快要凍結」，o2 成功 cred −、cash ＋同額（建議）；B 做真的凍結（要新機制）｜改資料
C2-006｜確定是錯｜中｜LOC｜四件都成立（nt_isle_arena_bet、sense_arena、theme_stranger、mio）：觸發 login 沒有 where；login 在委託的內海段、自己去的一趟、簾後館開始時也會發（netrun/common.ts:38、dive/ops.ts:68），帶的只有身體所在位置；文字都在樂園島的場館｜觸發改 enter_floor、where { face: net, region: paradise }；場館限 b_isle_venues、演唱會限 b_isle_stage｜改資料
C2-007｜確定是錯｜中｜NOFX｜nt_atoll_frontdesk o3 只有敵對 +2，沒有登出。注意：net_logout 只在「一趟」（NetRun）裡作用（netrun/asked.ts:24-30 askBlock「現在不在網內的行程裡」），在內海公開街區走動時補了也沒用，o2 失敗已經寫了的那一筆現在也是空轉｜效果 net_logout 要能同時結束公開內海的潛入（引擎，dive 已有自動登出的做法），再補 net_logout｜引擎＋資料
C2-008｜要使用者決定｜低｜TXT｜nt_wreck_vortex 撈的是漩渦的碎片，拿到 it_script_eraser_4（本子橡皮擦 IV）；三個選項的 o2、o3 都給它｜選項：A 換成構裝或打撈品（建議）；B 文字改成漩渦裡裹著一片舊本子｜改資料
C2-009｜確定是錯｜中｜IMP｜nt_wreck_old_program：o1 fumble 是 []（設計書寫中惡意韌體，沒寫 id 被當敘述）；o2 只立 wreck:program_for_eliza，全包與 engine/src 沒有人讀，也沒拿到程式｜o1 fumble 補 malware { pool: lace, stage: 0 }；o2 補 cs_static_2｜改資料
C2-010｜不是問題｜低｜LOC｜nt_reef_clam 開場只有「一個化身拉開大衣」，沒有寫地點；兩塊暗礁街區都說得通，只和設計書不同｜不改｜—
C2-011｜要使用者決定｜中｜REWARD｜nt_reef_clam o2 驗貨失敗直接 cred −1200，沒有貨、也沒有 need money；驗貨成功又是 []｜選項：A 失敗＝沒看出是假的，扣錢拿到假貨並寫明，補 need money（建議）；B 失敗只是價錢變高｜改資料
C2-012｜確定是錯｜中｜NOFX｜nt_reef_sweep o3「拔線」是 []。注意：net_logout 只在「一趟」（NetRun）裡作用（netrun/asked.ts:24-30 askBlock「現在不在網內的行程裡」），在內海公開街區走動時補了也沒用，o2 失敗已經寫了的那一筆現在也是空轉｜效果 net_logout 要能同時結束公開內海的潛入（引擎，dive 已有自動登出的做法），再補 net_logout｜引擎＋資料
C2-013｜確定是錯｜低｜LOC｜nt_reef_doujin.where 只有 region: reef；鯨落 b_reef_whalefall 也會抽到同人伺服器的夜市｜where 加 block: b_reef_doujin｜改資料
C2-014｜不是問題｜低｜LOC｜nt_reef_ring 開場是「一個沒有招牌的節點」，沒有指明鯨落；玩家在哪一塊暗礁都說得通｜不改｜—
C2-015｜確定是錯｜低｜IMP｜nt_reef_ring_loss o2 fail 是 []；設計書「照認輸」。根因 tools/import/lib/ev_clauses.py:501-502｜fail 補 o1 的兩筆（影像、footage:leaked）｜改資料＋匯入工具
C2-016｜確定是錯｜低｜LOC｜兩件都成立（nt_deep_wall、nt_lg_yoi_lantern）：where 只有 region: wreck，第一層就會走到粉牆。自己去的一趟會帶 layer（netrun/walk.ts:48，值是層的名字）｜where 加 layer: 船心（wreck_rules.json 的 ship.layers 最後一層；船名規則若改層名要一起改）｜改資料
C2-017｜確定是錯｜高｜IMP｜nt_deep_logout o2 fail 是 sink +2、time 4、sink +8；+8 是「沉溺 80 以上」被正則回溯讀成 8（ev_clauses.py:315 的 (?!\s*以)）。只有 +8 那筆不成立｜刪掉 sink +8；正則改成 (?![\d,]*\s*(以|%))，全包同型 3 件｜改資料＋匯入工具
C2-018｜要使用者決定｜中｜REWARD｜nt_deep_trader o1、o2 成功只有旗標 deep:trader_item（沒人讀）與沉溺 +1，談成了什麼都沒拿到｜選項：給一件深海的構裝（建議 cs_static_2 或同級）；或文字改成只談到消息並給傳聞｜改資料
C2-019｜確定是錯｜低｜DUP｜nt_deep_trader 與 nt_colony_stall 的 text 一字不差｜渡口那一件改寫開場｜改資料
C2-020｜要使用者決定｜中｜NOFX｜nt_colony_stall o1「坐下來談」是 []｜選項：A 接引擎現有的交易（建議）；B 補一段結果文字與傳聞｜改資料
C2-021｜要使用者決定｜高｜NOFX｜hm_door_collector o1「付一部分」是 []：不扣錢、不寬限、欠款不變，等於免費打發掉收帳的人｜選項：A 固定付 150，寬限 3 天（建議，效果現成）；B 照欠款的比例付並減少欠款（要引擎）｜改資料
C2-022｜確定是錯｜低｜IMP｜hm_door_collector_offer 失敗是 []；設計書「照付一部分」。同 ev_clauses.py:501-502｜補成和 021 改好後的 o1 一樣｜改資料＋匯入工具
C2-023｜確定是錯｜低｜CAST｜hm_door_corp_talk.where 是空的，requires 只有敵對 40；幫派也會派這位西裝業務。另外 o1 一接下就敵對 −30，不等委託做完｜where 加 visit: 企業名單（weekly.ts:253 會帶 visit）｜改資料
C2-024｜確定是錯｜低｜TXT｜hm_nb_noodles o3 文字是「零件攤買的好茶」，need 是泡麵、便當等，效果只有鄰里 +2，不扣物品｜文字改「回一份吃的」，效果補 item −1｜改資料
C2-025｜不是問題｜低｜IMP｜hm_nb_borrow 只在 b_oldport_container_city；住舊港也能說縫縫那裡沒開，玩家看不出矛盾。漏掉蜂巢是 ev_where.py:103 的根因，修工具時一起補回｜不單獨改｜匯入工具（隨 028）
C2-026｜要使用者決定｜低｜GENDER｜hm_nb_quarrel：文字「男人…女人…」，cast a 是 gen:{}；設計書說 $a 是女方｜選項：A a 釘 female（建議）；B 文字改成「兩個人」｜改資料
C2-027｜確定是錯｜低｜TXT｜hm_nb_blackout.where 是蜂巢與舊港、沒有 when；住貨櫃城也說「整棟塔」、白天回家也說九點整｜改「這一帶的燈一起熄掉」，拿掉時刻｜改資料
C2-028｜確定是錯｜高｜LOC｜hm_nb_protection.where 是 block: b_hive_east，那裡沒有任何住處，home 觸發點永遠對不上；效果又用 $visit，home 觸發點的 where 沒有 visit（home/enter.ts:64、sleep.ts:61）。文字還留著給寫作者看的括號「（或特攻服、或旗袍，照那一區）」。根因 ev_where.py:103：「蜂巢東側、櫻町、舊港的據點」只留了街區｜where 改 district: [hive, sakuramachi, oldport]，$visit 換成寫死的勢力，刪掉括號｜改資料＋匯入工具
C2-029｜確定是錯｜高｜CAST｜四件都成立（hm_res_dinner、night_talk、jealous、talk）：requires 同居的人，cast 卻是 gen:{}，親密度加在陌生人身上；引擎支援 home: cohabit（home/peopleInstall.ts:247）｜cast 改 { role: a, home: cohabit }｜改資料
C2-030｜確定是錯｜中｜CAST｜hm_res_hiding 觸發 npc_life（where 帶 $npc），cast a 是 gen:{}，倒進門的是陌生人；名冊忠誠也加不到出事的人｜文字與效果的 $a 換成 $npc（代名詞見 V-C1 的 037）｜改資料
C2-031｜確定是錯｜中｜CAST｜hm_res_drunk：條件是名冊忠誠 40，cast a 是 gen:{}｜cast 改 pick: { roster: true }｜改資料
C2-032｜確定是錯｜高｜CAST｜hm_res_contract：條件是住家裡的契約人，cast a 是 gen:{}｜cast 改 { role: a, home: contract }｜改資料
C2-033｜確定是錯｜中｜FLAG｜hm_res_maid.requires 是 home_resident { type: lodger }，任何留宿的人都成立；女僕是 home_staff 的 maid｜requires 改 home_staff { job: maid }｜改資料
C2-034｜要使用者決定｜低｜NOFX｜hm_res_maid o3「打電話去白手套換人」只有好感 −1，女僕沒有換｜選項：A 選項改寫成「打電話去白手套抱怨」（建議）；B 做換人的效果｜改資料
C2-035｜要使用者決定｜中｜NOFX｜hm_res_droid o2 付 300 換同人韌體，效果只有扣錢與好感；韌體只有 home/crew.ts:148 的動作會改，沒有效果可寫，之後同一件還會再來｜選項：A 加一個效果，直接呼叫現有的換韌體（建議）；B 選項改成「記下來，之後拿去換」，不收錢｜引擎或資料
C2-036｜確定是錯｜高｜CAST｜兩件都成立（hm_vis_night_caller、hm_vis_gift）：requires affinity $a ≥ 50，home 範圍沒有人綁 $a，永遠不出現。原報告只改資料會在沒有人符合時換成陌生人（cast 開了才挑）｜同 C1-095：引擎抽事件時先看 known／pick 有沒有人；資料改 known 加親密度階段（stage）｜引擎＋資料
C2-037｜要使用者決定｜低｜NOFX｜hm_vis_gift o1 收下禮物只立沒人讀的 home:visitor_gift；o2 要有物品但不扣。事件目前因 036 不出現｜選項：o1 給一件小東西（建議日用品）、o2 扣那一件；要定給什麼｜改資料
C2-038｜確定是錯｜低｜CAST｜hm_vis_fixer：條件是任何勢力好感 40，文字是阿蓮上門；不認識她也會來｜requires 加 knows npc_lian｜改資料
C2-039｜確定是錯｜高｜FLAG｜hm_sleep_alarm.requires 是 home_has_item camera；content.item 沒有 camera（它是住處改裝），永遠不出現｜改 home_mod { mod: camera }｜改資料
C2-040｜確定是錯｜中｜LOC｜cm_rival_crew 只有 tags、cm_client_extra 沒有 where，內海、輿論的階段也會抽到通風井與抽屜；兩件都成立｜where 加 face: meat｜改資料
C2-041｜確定是錯｜低｜LOC｜cm_target_moved.where 的 face 是 [meat, net]，內海也看到辦公室與咖啡｜face 改 meat｜改資料
C2-042｜確定是錯｜低｜CRIT｜cm_new_scan_gate o1：critical 只有減壓，success 是開路；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-043｜確定是錯｜低｜TXT｜cm_civilian_witness.where 只有 face: meat，目標是幫派或個人時也說「委託對象那家公司的員工」｜「委託對象那家公司的員工」改成「在這裡上班的人」｜改資料
C2-044｜確定是錯｜中｜CRIT｜cm_blackout o1：critical 只有 cash 300，success 是代勞；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-045｜說明要改｜低｜TXT｜四件都成立（cm_party_crowd、crowd_shield、drunk_target_fit、reporter_footage）：設計書寫「必定擲到、不佔名額」，引擎沒有這種機制，照 stage 30% 一起抽。玩家看不到這句｜設計書照引擎現況改｜說明
C2-046｜確定是錯｜低｜TXT｜cm_net_trace90：文字「你身體所在的那間潛艙店」，從家裡或別的接入點潛入時不對｜改「你身體所在的位置」｜改資料
C2-047｜要使用者決定｜中｜NOFX｜cm_net_trace90 o2 只立 body:guarded，全包與 engine/src 沒有人讀｜選項：A 給真的好處，例如追蹤度 −15（建議）；B 引擎讀這個旗標，減少身體被找到的後果｜改資料
C2-048｜確定是錯｜中｜CRIT｜cm_net_other_diver o1：critical 只有 cs_static_3，success 是代勞與名冊候選；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-049｜確定是錯｜低｜CAST｜cm_net_body_knock.where 只有 face: net；一個人接委託也有「守著你身體的隊友」說話，o1 還叫隊友撐住｜requires 加 roster_has｜改資料
C2-050｜要使用者決定｜低｜DUP｜cm_net_echo 與 cm_net_echo_under 的 text 完全相同，一個看 tags、一個看地下層；地下層的舊硬體委託兩件都抽得到｜選項：A 合成一件（條件用 any，建議）；B 改寫其中一件｜改資料
C2-051｜確定是錯｜中｜CRIT｜cm_as_double o1：critical 只有記憶，success 是開路；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-052｜確定是錯｜中｜LOC｜兩件都成立（cm_as_double、cm_as_last_call）：where 沒寫 face；暗殺第 1 階段有 meat、net、opinion，第 2 階段有 meat、net｜where 加 face: meat｜改資料
C2-053｜要使用者決定｜中｜FLAG｜cm_th_twin_case 拿到假箱子只立 cm:fake_goods，沒有人讀，交差和真的一樣，也沒有告訴玩家｜選項：A 補 commission_mod { client_upset: true }（引擎現成，收尾評價 −1，建議）；B 直接扣酬勞｜改資料
C2-054｜確定是錯｜中｜LOC｜四件都成立（cm_rs_cellmate、cm_rs_netlocked、cm_ab_remote_lock、cm_ab_cold_feet）：where 沒寫 face；救援 1、2 與挖角 2 有 net，挖角 1 有 opinion｜where 加 face: meat｜改資料
C2-055｜確定是錯｜低｜CRIT｜cm_es_detour o1：critical 只有減壓，success 是記憶與親密度 +5；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-056｜確定是錯｜低｜CRIT｜cm_es_roadblock o1：critical 只有減壓，success 是祭典組好感 +2；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-057｜確定是錯｜低｜GENDER｜三件都成立（cm_rs_cellmate、cm_ho_plus_one、cm_venue_club_vip）：文字寫死女子、他、女伴，cast 是 gen:{}｜文字改 {他}、{b.他}，「女伴」改「同伴」｜改資料
C2-058｜確定是錯｜中｜CRIT｜cm_db_family o1：critical 只有空的，success 是開路；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-059｜確定是錯｜低｜LOC｜兩件都成立（cm_db_offer_body、cm_hd_suppress_early）：where 沒寫 face；討債 1 有 net、獵溺 2 有 opinion｜where 加 face: meat｜改資料
C2-060｜確定是錯｜低｜LOC｜三件都成立（cm_ho_plus_one、cm_ho_wrong_taste、cm_hp_bodyguard）：接待第 2 階段有 meat、opinion，where 沒寫 face｜where 加 face: meat｜改資料
C2-061｜確定是錯｜中｜CRIT｜cm_ho_plus_one o1：critical 只有名冊候選 $b，success 是契合 +15、信用點 600；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-062｜確定是錯｜低｜CRIT｜cm_hd_suppress_early o1：critical 只有鎮溺隊好感 +3，success 是減壓；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-063｜確定是錯｜低｜TIME｜cm_ex_source_scared 沒有 when，文字「凌晨三點打來」｜拿掉時刻｜改資料
C2-064｜確定是錯｜中｜CRIT｜cm_venue_club_vip o1：critical 只有沒人讀的旗標 cm:access_card，success 是情報與開路；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-065｜要使用者決定｜中｜LOC｜九件的指令都沒有 place（contract/plans.ts:120 只有侍奉與回報帶持約人的所在），這一點全部成立；但文字真的點名店家的只有五件：parcel 桃子屋、tuning 靜室、film 第七棚、ring 井、party 鏡廳。watch、collect、cyberware、work_tonight 只寫咖啡廳、攤位、診所、店家，矛盾很輕｜選項：A 事件開場前用 move 帶到那個地方；B 指令按種類帶 place（引擎，玩家要自己走到，建議）；C 五件拿掉店名（最省）｜資料或引擎
C2-066｜確定是錯｜中｜CRIT｜ct_errand_watch o1：critical 只有素材，success 是滿意 +5 與情報；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-067｜確定是錯｜中｜CAST｜ct_mod_tuning：契約把 $a 綁成持約人（contract/bind.ts），文字的 {他} 指的卻是靜室技師｜技師改成 role b（cast b gen），文字用 {b.他}｜改資料
C2-068｜要使用者決定｜中｜NOFX｜ct_serve_partner_talk o1 成功只有旗標 ct:debt_grace: 7，沒有人讀，利息照算｜選項：A 換成現有的 grace 或直接減一點欠款（建議）；B 讓契約的月息讀這個旗標｜資料或引擎
C2-069｜確定是錯｜低｜TXT｜ct_serve_intense.where 只有 order、relation，沒有宵禁規矩的人也被說晚了宵禁｜改「說上週你有一件事沒照規矩來」｜改資料
C2-070｜確定是錯｜高｜NOFX｜ct_work_tonight o1 是 cash −130；完成指令（contract/plans.ts completePlan）不結算那一班的收入，照做倒賠。設計書的寫法是先照打工結算一班、再扣掉九成的差額，前半引擎沒有做｜改 cash +14（140 的一成）｜改資料
C2-071｜確定是錯｜高｜NOFX｜ct_work_film o1 cash −90、o3 成功 cash −50，片酬沒有另外給（同 070）；o3 fail 是 []，設計書「照拍」｜改成 +10、+5（照留一成）；o3 fail 補成照拍｜改資料
C2-072｜確定是錯｜中｜IMP｜ct_work_ring o1 同時有滿意 +5 與 −5，互相抵銷；另有豔名 +3。−5 與豔名都是括號註解裡的輸贏說明被讀成效果（tools/import/lib/ev_clauses.py）｜刪掉 −5 與豔名 +3｜改資料＋匯入工具
C2-073｜確定是錯｜中｜FLAG｜ct_report_sink 沒有 requires；沉溺 0 也被說閃黃燈｜requires 加 track { sink, min: 40 }（門檻照沉溺的階段）｜改資料
C2-074｜確定是錯｜低｜LOC｜ct_rule_curfew.where 只有 rule、at；人在哪裡都說「你在過載的吧台上」｜改成不寫店名的寫法｜改資料
C2-075｜確定是錯｜高｜CAST｜ct_rule_forbidden.requires 用 $b；contract/bind.ts 只綁 $a、$faction，永遠不出現。只把門檻搬到 cast 時，沒有人符合會換成臨時角色｜同 C1-095 的引擎改動；資料改 known 加親密度階段（stage）｜引擎＋資料
C2-076｜確定是錯｜低｜GENDER｜ct_rule_forbidden 文字寫死「她」，cast b 是 known: {}。事件現在因 075 不出現｜改 {b.他}｜改資料
C2-077｜確定是錯｜低｜TXT｜ct_rule_dress 寫死歡場風格、工裝、桃子屋；where 只有 rule: dress｜改成「你身上的和持約人規定的不合」，不寫店名｜改資料
C2-078｜確定是錯｜中｜CRIT｜ct_lend_party（o2） o1：critical 只有空的，success 是情報；director/body.ts:316-321 寫了 critical 就只取它｜critical 補上 success 那幾筆｜改資料
C2-079｜確定是錯｜低｜TIME｜ct_overdue_lock.where 只有 penalty: lock，任何時段都會結算；文字「早上醒來時」｜拿掉「早上醒來時」｜改資料
C2-080｜要使用者決定｜低｜NOFX｜ct_overdue_lock o4 成功有滿意 +5，另立 ct:lock_short，沒有人讀；設計書說鎖會縮短，玩家看不到這個承諾｜選項：A 用現有的 cyber_lock 縮短時數（建議）；B 刪旗標、設計書改成只有滿意｜改資料
C2-081｜確定是錯｜低｜LOC｜ct_overdue_surge.where 只有 penalty: load；人在別區也寫天井市場、賣魚的大叔｜拿掉「天井市場」，大叔改「攤主」｜改資料
C2-082｜要使用者決定｜高｜NOFX｜ct_negotiate o1 只立 ct:buyout_rate（50、70），沒有人讀；贖身價只看 rules.buyout（contract/play.ts:243）。o3「收入的分法」只給一次 cash 30｜選項：A 贖身價讀這個旗標，分法另外改 income_keep（建議）；B 這兩個選項拿掉，因為契約面板本來就能談贖身（滿意 80）｜引擎或資料
C2-083｜要使用者決定｜高｜FLAG｜ct_majesty_to_pc.requires 是 ct:majesty_oath，沒有人寫，永遠不出現；任務寫的是 rg_majesty_oath｜選項：A 改讀 rg_majesty_oath（建議，要確認那個誓約就是這件事）；B 另寫一件立誓的事件｜改資料
C2-084｜確定是錯｜中｜FLAG｜ct_h_runaway：文字說抽屜裡的現金不見，沒有扣；o1 追回來只有忠誠 +5，沒有清 ct:may_run，之後還會再逃｜o1 成功補 ct:may_run false；文字拿掉「和你放在抽屜裡的現金」｜改資料
C2-085｜確定是錯｜中｜CAST｜ct_h_eden_offer：side: holder 把 $a 綁成契約人，文字的 {他} 指的是伊甸園業務｜業務改 role b，用 {b.他}｜改資料
C2-086｜要使用者決定｜中｜REWARD｜ct_h_eden_offer 給 cred 4000、6000，照地方等級夾（coreEffects.ts:23-60：I 120、II 360、III 1200、IV 3900）；文字說兩倍的價錢｜選項：A 賣契約算付款，不夾（和 C1-074 一起，建議）；B 改成到上限內的數字｜引擎或資料
C2-087｜要使用者決定｜中｜NOFX｜ct_h_work_back：requires 只要是持約人，沒派過工也說「這週的收入」；o3「收下錢」沒有 cash｜選項：A 文字改成今天在外面接了客人，o3 補一小筆 cash（建議）；B 引擎補「契約人這週派過工」的條件，照實際收入給。契約的條件裡沒有派工這一項（contract/effects.ts:229、250）｜改資料
C2-088｜要使用者決定｜中｜GENDER｜19 件逐件抽過，全部成立：雇主是生成的，job.employer_role 只有 title（13 個工作都沒寫性別），文字寫死「他」或「她」。同樣的還有 wk_market_s2_ledger、wk_peach_s2_nopay、wk_pod_s1_complaint、wk_pod_s2_recorded、wk_studio_s3_blacktape 等，全包 30 件｜選項：A employer_role 釘性別：老婆婆、金星隊長釘 female，其餘照文字；B 文字全改 {他}。建議老婆婆與隊長用 A，其餘用 B｜改資料
C2-089｜確定是錯｜中｜TXT｜wk_promote_peach_2 開場印出「（按 6 一小時、兩小時算）」｜刪掉括號｜改資料
C2-090｜確定是錯｜低｜TXT｜wk_promote_peach_3：cast a 是區域經理，選項卻是「謝謝雇主」｜改「謝謝經理」｜改資料
C2-091｜確定是錯｜中｜TXT｜wk_promote_pod_3 開場印出「（按 7 一小時、8 小時算）」｜刪掉括號｜改資料
C2-092｜確定是錯｜低｜GENDER｜wk_promote_overload_2 叫「領班…她」、_3 叫「老闆…他」，兩件是同一位雇主（employer_role 是領班）｜都叫領班，代名詞用 {他}｜改資料
C2-093｜確定是錯｜高｜CAST｜wk_peach_s3_private.requires 用 $a，work 範圍沒有人綁，永遠不出現；cast a 又是新生成的人。上一件 wk_peach_s3_tasting 的經理也留不住｜上一件立旗標並用 event_seed 帶 tokens: { a: $a } 接過來；requires 拿掉 $a｜改資料
C2-094｜確定是錯｜低｜GENDER｜wk_pod_s3_deep 寫死「他」，cast a 是 gen:{}｜改 {他}｜改資料
C2-095｜要使用者決定｜低｜GENDER｜wk_overload_s2_pair：文字與選項是女方、男方，cast a、b 都是 gen:{}｜選項：A a 釘 female、b 釘 male（建議）；B 改成「兩位客人」｜改資料
C2-096｜要使用者決定｜中｜FLAG｜兩件都成立（wk_overload_s3_well、wk_forge_s3_match）：wk:ring_first_strike 沒有人讀，ct_work_ring 的 ct:ring_first_ap 也是，先看錄影沒有好處。另外 wk_overload_s3_well o1 的豔名 +3 是註解誤讀｜選項：A 擂台開打時讀這三個旗標、給先手（建議）；B 成功改給體悟或減少感載｜引擎或資料
C2-097｜確定是錯｜中｜FLAG｜wk_hanmu_s1_recognized.where 是 stage: 1，o2 need job_stage 2，同時成立不了，選項永遠是灰的｜where 改 stage: [1, 2]｜改資料
C2-098｜確定是錯｜中｜CAST｜wk_hanmu_s3_amber：文字是琥珀，cast a 是 gen:{}，場景的對象是陌生人；親密度倒是加在 npc_amber｜cast 改 { role: a, npc: npc_amber }｜改資料
C2-099｜確定是錯｜低｜GENDER｜wk_studio_s2_partner 寫死「她」，cast a 是 gen:{}｜改 {他}｜改資料
C2-100｜確定是錯｜低｜TIME｜wk_maid_s3_sisters 沒有 when，文字「派駐回來的早上」｜拿掉「的早上」｜改資料
C2-101｜確定是錯｜低｜IMP｜wk_repair_s2_audit o2 fail 是 []；設計書「照補帳的失敗」。同 ev_clauses.py:501-502｜補 cash −40｜改資料＋匯入工具
C2-102｜確定是錯｜低｜GENDER｜wk_forge_s2_loser：文字「一個很高的男人」，cast a 是 gen:{}｜改「一個個子很高的人」，代名詞用 {他}｜改資料
C2-103｜確定是錯｜中｜CAST｜wk_forge_s2_loser 的三筆 event_seed 只有 id、text；_after 的 cast a 是 gen:{}，贏你的人換成別人。範圍內還有 nt_reef_ring → nt_reef_ring_loss 同樣｜event_seed 加 tokens: { a: $a }（director/seed.ts 支援），兩組一起改｜改資料
C2-104｜確定是錯｜低｜LOC｜wk_forge_s3_match 在 jb_forge_sparring 上工時開，人在舊港的熔爐，文字已經在井的坑底；選了才 move。選項「打」沒有開打｜開場改成「教頭說井那邊排了你」，「打」改「過去打」｜改資料
C2-105｜確定是錯｜中｜CAST｜wk_forge_s3_greta：文字是葛蕾塔，cast a 是 gen: female｜cast 改 { role: a, npc: npc_greta }｜改資料
C2-106｜確定是錯｜低｜IMP｜wk_metro_s2_flood o3 fail 是 []；設計書「照找高處的失敗」｜補 hp −4、time +2｜改資料＋匯入工具
C2-107｜確定是錯｜低｜TXT｜wk_lulu_s2_tab o1「對方說可以用陪對方上床還」分不出誰欠誰；player_text.py 把他、她換成「對方」造成｜改「老兵說可以陪你上床來抵帳，你同意」｜改資料
C2-108｜確定是錯｜中｜IMP｜wk_cheer_s1_exhibition o3 success 的 rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印出；根因 ev_clauses.py:552 rumor()｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C2-109｜確定是錯｜中｜IMP｜wk_calendar_s1_face o3 success 的 rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印出；根因 ev_clauses.py:552 rumor()｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C2-110｜確定是錯｜中｜IMP｜wk_uso_s1_stage_gap o3 success 的 rumor.text 留著〔效果〕，director/rumor.ts:55 原樣印出；根因 ev_clauses.py:552 rumor()｜去掉「，〔效果〕」；工具改了一次修好全包 20 件｜改資料＋匯入工具
C2-111｜確定是錯｜低｜TIME｜wk_motel_s2_regular.when 只有 prime、late，沒有星期；文字「每週二晚上八點」「今晚」｜when 加 weekday，或刪「每週二晚上八點」（建議刪，才不會很少出現）｜改資料
