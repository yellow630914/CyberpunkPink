# V-C6 查證：C6.md（83 條）

- 做法、鍵值、自加的根因代號與匯入工具根因的說明同 V-C5.md 的檔頭。
- 本批多出的匯入工具根因：tools/import/lib/q_node.py:309-334 quest_endings 把結局條列整段（含「打輸時…」）當成 reward，全包 3 筆（C6-025）；同一段讓報酬在任務點與結局各寫一次（C6-024）。
- 「RETRY」附錄（三類全部步驟、引擎最小改法）涵蓋 C5、C6 兩批，放在這個檔的檔尾。

編號｜判定｜影響｜根因代號｜證據｜最小的改法｜改哪裡
C6-001｜要使用者決定｜中｜LOC｜列出的點都沒有 at，成立；rg_ 22 條共 43 點沒有 at（委託不算），和 C5-008 同一批。end_wall、fc_netvigil 1、oth_peach7 3 是「你潛進去」的寫法，玩家看不出矛盾｜照 C5-008 的決定；end_、fc_、oth_ 的不動｜引擎＋說明
C6-002｜確定是錯｜高｜LOC｜fc_blackspring 2b、3、3a～3c、fc_honey 3c、3d、fc_angel 2 都沒有 at，文字是外海平台、樂園、總站平台；st_platform、st_paradise、b_crown_garden F6 都存在｜fc_blackspring 補 site st_platform，fc_honey 補 site st_paradise，fc_angel 2 補 b_crown_garden F6｜資料
C6-003｜確定是錯｜低｜LOC｜rg_curio 3a、rg_awoo 3a、rg_either 3a、rg_encore 3a 的 at 帶到前一點的街區，場景寫標本館、後台；目前因 C6-063 到不了｜修 C6-063 時拿掉這四點的 at｜資料
C6-004｜確定是錯｜中｜LOC｜rg_awoo 3 的 at 是月台市的貓道；npc_sanmao.haunts 全在 b_hive_rooftop｜at 改 b_hive_rooftop F1｜資料
C6-005｜確定是錯｜中｜LOC｜rg_absolve 2 的 at 是 b_glass_shore_villas，文字「外海平台的告解室」；st_platform 存在｜at 改 site st_platform｜資料
C6-006｜確定是錯｜中｜LOC｜rg_outlaw 4 的 at 是 b_crown_plaza，文字「冠冕區的服務層」；b_crown_service 存在｜at 改 b_crown_service｜資料
C6-007｜確定是錯｜低｜LOC｜rg_outlaw 6 的 at 是 b_rustbelt_east_gate；荒地邊緣是 b_rustbelt_mech_graveyard F8｜at 改 b_rustbelt_mech_graveyard F8｜資料
C6-008｜說明要改｜低｜TIME｜列出的點都沒有 time.hours，屬實（rg_unit07 3 與 end_ 各點看過）；多半是氣氛描寫｜把寫死的時刻改成「夜裡」「這時候」，不加時段（end_ 線加了會更難排）｜說明
C6-009｜確定是錯｜低｜LOC｜rg_atelier 2a 的 at 是 b_glass_shore_marina。原報告說走私洞只在廢教堂底下，不全對：碼頭 F8「海蝕洞（走私洞的下層，漲潮會淹）」就是走私洞｜at 補 facility F8 就好，街區不用換｜資料
C6-010｜確定是錯｜低｜LOC｜fc_nora 3a、3b 的 at 仍是劇場通；屋頂村的人都在 b_hive_rooftop｜at 改 b_hive_rooftop｜資料
C6-011｜要使用者決定｜中｜CAST｜fc_festival 2、2a 的蜜糖會帳房叫「小鈴」；npc_xiaoling 同名而且會進名冊；另見 C5-010｜改名，和 C5-010 一起定（建議帳房換成一個全新的名字）｜資料
C6-012｜確定是錯｜高｜TXT｜rg_justice 3 正文印著「星見（…沒有 NPC 條目）」；npc_hoshimi 存在（女，41 歲，b_crown_plaza F2、b_hive_tower4）｜刪括號；要見面的話 at 用 npc npc_hoshimi｜資料＋說明
C6-013｜確定是錯｜中｜FLOW｜fc_rose 3 正文把「小磊…」「跑掉的是他的表妹阿禾」兩個版本一起印｜用 text_if 依 fx_mara_lei_* 旗標分開｜資料
C6-014｜說明要改｜低｜TXT｜部分成立。fc_tokko 4 的選項已寫「替霞代打」「替凜代打」，4a、4b 也有名字；只有 4c「替她上場」與「替身」不清楚｜4c 的「她」改成名字｜說明
C6-015｜確定是錯｜低｜CAST｜rg_next 3 在別墅區的白金待命站見諾拉；npc_nora_sin.haunts 只有 b_crown_garden F6；點本身不需要她在旁邊，不影響進行｜文字加「她今晚來這裡支援」｜說明
C6-016｜確定是錯｜低｜GENDER｜fc_hizakura 5a「說謊護著他」；被試的人可能是橘靜（女）｜改成「這個人」｜說明
C6-017｜要使用者決定｜中｜CAST｜oth_return 1、1b 只寫「他」，沒有名字或來歷，也沒有 cast 或 allies 條件｜選項：A 用 cast 代入最親近的人，沒有人時不開線（建議）；B 寫成固定的一位（縫縫或陸伯）｜資料
C6-018｜確定是錯｜高｜REWARD｜逐一看過：fc_ 二十九條的 success、fail、extra、reward 沒有任何 item（效果統計只有 favor 156、hostility 41、affinity 29、city_event 11、sink 9、flag 6 等）。附錄寫了 id 的零件、調校、設計圖都存在，全包也沒有別處給（part_soft_wall_club_quirk 除外，nt_reef_doujin 會給）。附錄「流形・花沒有」不對：part_cultured_muscle_manifold_bloom_prototype 存在。查無的只有守衛程式「回禮」、糰糧的配方、印記｜有的照附錄補 item；沒有的刪掉那句（守衛程式、「II 級崑崙步槍與青鸞」沒指明哪一把的也刪）｜資料
C6-019｜確定是錯｜高｜REWARD｜七個結局 reward 都沒有 item：rg_xian ★end_shen、★end_gozen（part_cloud_brocade_mogami 存在）、rg_headmaid ★end_master（tn_loyal_dog_proto）、rg_encore ★end_sing（tn_spotlight_proto）、rg_justice ★end_sortie（tn_ice_queen_proto）、rg_queen ★end_open（part_endless、tn_craving_proto）。★end_refuse 的印記包裡沒有｜前六個補 item；★end_refuse 刪那句｜資料
C6-020｜要使用者決定｜高｜REWARD｜逐一看過，十三處都沒有 cash 或 bill（fc_ 全部沒有 cash 效果）｜選項：A 照同一級委託現在的報酬取整數，付的扣、收的給，扣薪那句刪掉（建議）；B 全部改成不提錢｜資料
C6-021｜要使用者決定｜中｜REWARD｜oth_blast ★end_sell、★end_walker、oth_tower9 ★end_off、oth_return 2a、2b 都沒有 cash，設計備註寫刻意留白｜選項：A 刪「價錢最高」，改成「他們開的價你沒有還」（建議）；B 給固定數字｜說明
C6-022｜要使用者決定｜高｜REWARD｜十處都沒有 roster_add，成立。有固定 NPC 的只有：fc_tokko ★end_eighth_kasumi（npc_rin）、fc_angel 2（npc_nora_sin）、fc_suppress ★end_retire（npc_shirayuri）、oth_peach7 ★end_kept（npc_peachy_7）；其餘六處是沒有名字的人（銀章女僕、退伍兵、見習騎士、冷庫的人、契約人、家政課女僕）｜四個有 NPC 的補 roster_add；六個沒名字的改文字（建議），或另做六位 NPC｜資料＋說明
C6-023｜確定是錯｜高｜REWARD｜八處都沒有 owed_to_pc，成立；引擎有這個效果，rg_hiss 有用。同一種寫法不轉是因為 q_lang.py:407 _OWED 只認「X 欠你一個 N 人情」整句，「欠你一份情（中人情）」與接在別句後面的認不得。能掛人的：npc_rin、npc_nora_sin、npc_dandelion；御前、新總長、獵頭、被試的人沒有固定 NPC｜有 NPC 的補 owed_to_pc；沒有的掛到勢力代表或改文字｜資料（匯入工具）
C6-024｜確定是錯｜高｜DUP｜引擎確定會拿兩次：settleNode 套任務點的 success，complete 時 finishEnding 再用 run.outcome 套一次結局 reward（run.ts:179-198、:371-374）。逐條見檔尾「DUP」。八條全部成立，其中 oth_peach7 只有「留著」的織女敵對 +10 重複，歷練點不重複｜留結局 reward，任務點那份的 effects、counters、xp 拿掉｜匯入工具＋資料
C6-025｜確定是錯｜高｜IMP｜fc_kunlun、fc_kaleido、fc_blackspring 的 ★end_exposed reward 帶著打輸的敵對（+20、+30、+30）、*_expose_failed、公信力 −10 與打輸的文字。根因：tools/import/lib/q_node.py:309-334 quest_endings 把結局條列整段（含「打輸時…」）交給 parse_outcome｜匯入工具遇到「打輸時」就切掉後半（全包 3 筆）｜匯入工具
C6-026｜確定是錯｜中｜DUP｜fc_chrome ★end_pushed reward.effects 有兩筆 favor chrome +10，實得 +20｜刪一筆｜資料
C6-027｜確定是錯｜中｜FLOW｜fc_rose 3 三個選項都走 ★end_family，reward 一律立 fc_rose_kid_stayed｜旗標移到「讓他自己選」那個選項｜資料
C6-028｜確定是錯｜中｜REWARD｜七處都沒有對應的 affinity 或 favor：rg_firstsight ★end_keep、fc_lonestar ★end_free、rg_outlaw ★end_run、rg_atelier ★end_tea、rg_curio ★end_drawer、★end_skin、rg_purify 2a｜補 affinity、favor；「在隊時」用 extra.requires.allies｜資料
C6-029｜說明要改｜中｜NOFX｜rg_unit07 ★end_rest_pc 沒有 time；「馴化 +2」沒有這個效果｜補 time 24，刪「馴化 +2」｜資料＋說明
C6-030｜要使用者決定｜高｜NOFX｜六處 combat 都沒有限人；fightLaunch 固定整隊。同 C5-022｜跟 C5-022 一起決定（建議改文字）｜說明（或引擎）
C6-031｜說明要改｜高｜NOFX｜fc_hizakura 3、fc_maids 2a 的 combat 只有打倒對手一種勝法｜改成「把她打到認輸」，刪回合數與生命一半｜說明
C6-032｜說明要改｜中｜NOFX｜fc_hizakura 5 的說謊選項直接進 5a，5a 沒有檢定｜刪「說謊得先過定力 DC 22…」；要保留就給 5a 加 resolve/composure 19（一行）｜說明
C6-033｜說明要改｜中｜NOFX｜fc_starbelle_doubted 全包沒有人讀；fc_starbelle_c_2 也沒有起始追蹤度｜刪括號｜說明
C6-034｜要使用者決定｜中｜NOFX｜fc_nora 1、1a、1b 失敗只立下一段旗標，文字「多繞一段，遇一場地下層的遭遇（II 級）」，沒有戰鬥｜選項：A 失敗改成 time 1＋load 10，文字只寫多繞一段（建議）；B 補一點戰鬥｜資料
C6-035｜要使用者決定｜高｜NOFX｜fc_nightingale 3 的 kind 是 story，按一下就過；文字寫守門的是具名敵人「夜啼」；fc_nightingale_c_gate 不在包裡。later 只等 1 小時｜選項：A 改成 netfight，用現有的夜鶯敵人（建議）；B 文字拿掉守門的人｜資料
C6-036｜說明要改｜低｜NOFX｜fc_kunlun 1 只有一次檢定；文字「連過三次」｜改成「過得了這一關」｜說明
C6-037｜確定是錯｜高｜FLOW｜rg_july 2 只有一個 success，沒有選人；★end_new 一律 favor starbelle +5｜2 拆成選項：自己、黛比、其他人；好感用旗標掛在黛比那一項（結局 reward 改 extra 條件）｜資料
C6-038｜確定是錯｜高｜FLOW｜rg_queen 2（零）、rg_ako 3（琥珀）、fc_lonestar 2（喬在、不在）都沒有 allies 條件；fc_lonestar 2 兩個選項同時出現｜選項加 allies；零那段移到 extra 帶 requires.allies｜資料
C6-039｜確定是錯｜中｜NOFX｜rg_purify_copy 只有自己立，全包沒有人讀；那句話又放在「先拷一份」的 fail.text｜刪「夜后的線讀註解比較容易」，其餘移到選項 text｜說明
C6-040｜說明要改｜低｜TIME｜檢定 1 小時後能再試（retry_hours），戰鬥沒有冷卻；五處文字都說下週｜「下週」改「之後」｜說明
C6-041｜說明要改｜低｜NOFX｜fc_doujin 1 只有一次檢定，文字「賣出去就算過」｜改成「讓人掏錢就算過」｜說明
C6-042｜確定是錯｜中｜REWARD｜oth_peach7 2「讓他們把她帶走」complete end_orihime，選項沒有好感與歷練點；★end_orihime reward 也沒有，文字卻寫織女好感 +15｜好感與 xp 移到 ★end_orihime reward，3c 那份刪掉｜資料
C6-043｜說明要改｜中｜NOFX｜fc_orihime_end_certified 全包沒有人讀；oth_peach7 2 沒有那個選項｜刪那句｜說明
C6-044｜確定是錯｜中｜FLOW｜rg_unit07_serial 只在 rg_unit07 與 oth_peach7；3、3b 只看 oth_peach7_serial，3c 同｜3c 的 flags 改 flags_any，加 rg_unit07_serial｜資料
C6-045｜確定是錯｜低｜TXT｜oth_dolly 4a combat 是 en_bs_trooper n 4；文字「兩名見習騎士」｜文字改「四名」｜說明
C6-046｜確定是錯｜高｜FLOW｜fc_banquet 3 失敗：卡蜜拉親密度 −10 後 complete end_guard，reward 好感 +10、親密度 +15，文字「入社考驗由你出題」｜失敗改 complete 到一個新的失敗結局（failed: true，一句文字）｜資料
C6-047｜說明要改｜高｜NOFX｜fc_banquet 1 沒有服裝加值；2 沒有給程式，包裡也沒有這支｜兩句都刪｜說明
C6-048｜說明要改｜高｜REWARD｜「糰糧的配方（第十四行）」包裡沒有；fc_sweetheart_end_stolen、world_ration_dose_held 全包沒有人讀｜刪「可以交給…或拿去爆料」，改成她把那一行抄給你看｜說明
C6-049｜確定是錯｜高｜FLOW｜fc_netvigil 1a「放她走」後 2 的正文仍是「對象是白鴿」，沒有 text_if｜2 用 text_if 分兩種開場｜資料
C6-050｜說明要改｜低｜NOFX｜oth_return ★end 是 sink −20；開線 100 以上，130 的人只會到 110｜改成「退了一截」｜說明
C6-051｜說明要改｜低｜NOFX｜nectar_knows_pc 全包沒有人讀｜改成「病歷會留一份在蜜腺」，不說知道你是誰｜說明
C6-052｜說明要改｜低｜REWARD｜end_gavel ★buy cash +5000，前面沒有扣過錢；文字說你買下大筆契約、利潤極薄｜補一句「第一筆分紅進了帳」｜說明
C6-053｜確定是錯｜高｜RETRY｜列出的 21 條第 1 點都查到 fail，文字都寫「可以再試」，失敗後第一點 done（報告開頭說二十二條，第 22 條 rg_queen 1 沒寫可再試，歸 055）；20 條整條卡死，rg_awoo 不卡（2c 沒有條件，C6-064），只丟掉 1a、2 與 face_returned。原報告說 fail 只有 text 不對：21 條都帶 time 2，rg_unfinished、rg_ako、rg_absolve、rg_justice 另有 sink 1，rg_xian、rg_encore、rg_paladin 另有 load 10，所以不能只拿掉 fail｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C6-054｜確定是錯｜高｜RETRY｜end_tape 1、3、7、9 與 oth_blast 3、5、10、12 是純文字、oth_tower9 7 有 load 10，都查到。end_tape 四點、oth_blast 5、10、12、oth_tower9 7 必卡；oth_blast 3 失敗只丟 4，5 要 returned 或 pth_pilot_pod，沒走過機師線的人會卡｜八點純文字的直接拿掉 fail（不用改引擎）；oth_tower9 7 用 retry: true｜引擎＋資料
C6-055｜確定是錯｜高｜RETRY｜十一點都查到。必卡：rg_queen 1（sink 2）、rg_unfinished 2（{}）、rg_hiss 2a（{}，3 要 rg_hiss_want）、rg_xian 2a（{}）、rg_awoo 2e（{}）、rg_outlaw 2a（春香 −3）、2d（{}）、5（{}）、rg_justice 3a（{}，3 已 done）、rg_atelier 2b（{}，2 已 done）。rg_queen 2b 是選修，不卡主線｜空的 fail 直接拿掉（戰鬥輸了會自動可再來，run.ts:1029）；rg_queen 1、rg_outlaw 2a 用 retry: true｜引擎＋資料
C6-056｜確定是錯｜高｜RETRY｜五處都必卡：rg_unfinished 3「叫牠停下」（sink 2）、rg_curio 2「開口要」（好感 −2）、2b（被抓，rg_curio_caught 沒有人讀）、rg_xian 2「說破」（−3）、rg_absolve 2「讓她破色戒」（純文字）｜fail 加 retry: true（引擎見檔尾「RETRY」）；rg_absolve 2 直接拿掉 fail｜引擎＋資料
C6-057｜確定是錯｜高｜RETRY｜四點都沒有 complete，*_failed、fc_doujin_swept 全包沒有人讀。兩種：fc_kunlun 3b、fc_doujin 2 文字寫可以再來；fc_kaleido 3a「線結束」、fc_blackspring 3c「文件被收回」本來就該結束｜fc_kunlun 3b、fc_doujin 2 加 retry: true；fc_kaleido 3a、fc_blackspring 3c 的 fail 加 complete 到失敗結局（failed: true）｜引擎＋資料
C6-058｜確定是錯｜高｜FLOW｜fc_nectar 1a「放她走」失敗只立 fc_nectar_released_seen，2 要 returned 或 released，必卡｜失敗也立 fc_nectar_released｜資料
C6-059｜確定是錯｜高｜FLOW｜fc_angel 2「刪掉」失敗只立 fc_angel_nora_caught＋敵對 10，沒有人讀、沒有 complete，必卡｜fail 補 complete: end_company｜資料
C6-060｜確定是錯｜高｜FLOW｜fc_netvigil 2「暫緩」失敗只有網安局敵對 20、霜親密度 5，沒有旗標與 complete，必卡｜fail 補 complete: end_informant（霜替你擋下，語意最近）；文字要改一句｜資料
C6-061｜確定是錯｜高｜FLOW｜fc_nightingale 1a「不回報」success 只有文字，沒有旗標、later；2 要的旗標沒人寫，必卡｜刪掉這個選項（不想回報就離開視窗，點還開著），文字「四週後」一起刪｜資料
C6-062｜確定是錯｜高｜START｜五條 start.kind 都是 event，全包沒有 start_quest 指到。自然開頭見檔尾「開頭」；其他勢力線都用 npc、block 開頭，寫法現成｜start 改 npc 或 block｜資料
C6-063｜確定是錯｜高｜IMP｜十五點全部成立：條件要的結局旗標只在帶 complete 的結果裡立，finishEnding 已經 delete s.active（run.ts:198），所以是「永遠到不了」，不是「線結束後還會出現」。逐件見檔尾「063」。根因：tools/import/quests.py:1535-1546 只要結果立了結局旗標就補 complete（全包 18 點）｜匯入工具：後面還有任務點讀這個旗標時不補 complete，改由那一點 complete（場景可跳過就再給一個「就到這裡」的選項）｜匯入工具
C6-064｜確定是錯｜高｜FLOW｜rg_awoo 2c 沒有 requires，線一開就能按，成功直接立 rg_awoo_caught，跳過 1、2、2a、2b；rg_awoo_chase_1～3 全包沒有人讀｜2c 加 requires.flags_any chase_1～3；要算兩段得拆兩點，建議只要一段｜資料
C6-065｜說明要改｜低｜FLOW｜rg_awoo 3 三個選項都 complete；文字「和上面兩個不互斥」｜刪這句｜說明
C6-066｜確定是錯｜中｜FLOW｜rg_july ★marlene 沒有任何 complete 指到；3b「撕掉，再把原片貼回去」走 end_tear｜3b 那個選項 complete 改 marlene｜資料
C6-067｜確定是錯｜高｜FLOW｜fc_eden ★end_heir 沒有任何 complete 指到，part_skin_eden_original_sin 也就拿不到｜fc_eden 3 補一個選項：requires favor eden 80，complete end_heir｜資料
C6-068｜確定是錯｜中｜IMP｜fc_kaleido 3 沒留副本時只剩「簽下合約」；文件有拒絕的結局 fc_kaleido_end_refused，全包查無，沒有轉進來｜補選項「不簽」與結局 end_refused｜資料（匯入工具漏）
C6-069｜確定是錯｜高｜FLOW｜fc_maids 1a「告訴對手」只立 fc_maids_betrayed（沒有人讀）＋好感 −10，沒有 complete，必卡｜加 complete 到失敗結局（failed: true）｜資料
C6-070｜確定是錯｜高｜FLOW｜oth_balloon 3a「不回頭走出去」立 oth_balloon_3（只有圖鑑條目 lore_secret_059 讀，原報告說沒人讀不對），沒有 complete；3b 有 complete: true｜選項加 complete: true｜資料（匯入工具 quests.py:1530）
C6-071｜確定是錯｜高｜FLOW｜oth_blast 6 拒絕沃克後，沒有 fx_lu_ledger_seen 的人 7、8、10 都不開，線停住（之後走陸伯的線看到真帳仍可接上，畫面沒說）｜10 的 flags_any 加「拒絕沃克」的旗標｜資料
C6-072｜確定是錯｜高｜FLOW｜oth_rescue 4 三個選項各要蜜糖會、素體教、野薔薇好感 20，沒有無條件的｜「糖罐」拿掉好感門檻｜資料
C6-073｜確定是錯｜中｜FLOW｜fc_suppress_c_lily 有條件 alive、no_kill，但任務點 success 一律立 fc_suppress_c_lily_done；fc_suppress_end_report 只有 2a 的選項自己寫，2a 的 flags_none 沒有作用｜刪「用實彈打倒她…直接結束」那句，2a 的 flags_none 一起拿掉｜說明＋資料
C6-074｜確定是錯｜中｜IMP｜fc_banquet 2「找一位收錢的「捐獻者」、fc_netvigil 2「替她改成「暫緩」被截，成立；quests.py:682。全包 21 個，不是只有這兩個（C5-153）｜同 C5-153｜匯入工具
C6-075｜確定是錯｜高｜IMP｜十五處都查到，fail.text 裡同時寫了成功與失敗的樣子；同 C5-165，quests.py:775-789｜同 C5-165；「成功時…；失敗時…」能切開的直接分到 success、fail｜匯入工具
C6-076｜確定是錯｜中｜IMP｜十三處都查到，做法、門檻或「不加好感，兩個都不想要時用」印在 success.text；「敘述：」整段都進 success｜匯入工具：選項條列裡「成功：」之前的敘述放選項 text；「不加好感…」是設計備註，刪｜匯入工具＋說明
C6-077｜確定是錯｜中｜TXT｜十二處都有 ①～⑤ 或「在 ③ 已給」「③ 關閉」之類的流程話｜改寫成劇情句｜說明
C6-078｜確定是錯｜中｜TXT｜列出的點都在正文、結果或結局裡看到設計說明（rg_queen ★end_open 一整段）｜刪或搬到 design_note｜說明
C6-079｜確定是錯｜中｜TXT｜六點整段正文只有設定值或成敗說明；fc_orihime 1b 還沒修就先說修好之後的樣子｜各補一句場面，fc_orihime 1b 那句移到 success｜說明
C6-080｜確定是錯｜中｜TXT｜fc_nightingale ★end_sold、fc_blackspring ★end_bargain、fc_suppress ★end_report 都沒有 text｜各補一句｜說明
C6-081｜確定是錯｜中｜TXT｜fc_guard ★end_officer_tetsu、★end_officer_self 文字是「同上。」；fc_honey 3d「（方法同 3c）」｜寫完整｜說明
C6-082｜確定是錯｜中｜TXT｜四處都是流程話：「打輸時改走「公司」」「這條線結束」「手術不用重做」「直接走結局「交給織女」」｜改寫｜說明
C6-083｜確定是錯｜中｜IMP｜列出的 18 處都看到「主角」（C6 範圍 12 條線 19 處）；同 C5-146｜同 C5-146｜匯入工具

## 附：RETRY（「寫了 fail 就結算」）全部受影響的步驟

用全包的狀態搜尋算出「失敗之後任何結局都到不了」的步驟，再逐點看文字。「＊」表示 fail 帶代價（時間、負荷、沉溺、好感、錢、追蹤度等），不能只把 fail 拿掉。C5、C6 範圍：

### 甲、文字寫明可以再試，但失敗後整條線卡死（53 處）

pth_gunner 1＊；cp_akari 4；rg_mommy 2＊、3＊、3a＊；rg_bigsis 2＊、3「去警備局的內勤組請假」＊、3「直接改出勤系統」＊；rg_tail 2＊、4a＊；rg_everyone 2＊、3、5；rg_thorn 2＊；rg_majesty 2＊；rg_lock 2＊、3b、3a＊；rg_onair 4＊；rg_hush 3＊；rg_onemore 2＊；rg_hands 2＊、4「切掉一段」＊；rg_curio 1＊；rg_unfinished 1＊；rg_either 1＊；rg_july 1＊；rg_unit07 1＊；rg_hiss 1＊；rg_ako 1＊；rg_next 1＊；rg_xian 1＊；rg_absolve 1＊；rg_headmaid 1＊；rg_encore 1＊；rg_lounge 1＊；rg_outlaw 1＊；rg_firstsight 1＊；rg_paladin 1＊；rg_purify 1＊；rg_justice 1＊；rg_sarge 1＊；rg_atelier 1＊；fc_kunlun 3b＊；fc_doujin 2＊；end_tape 1、3、7、9；oth_tower9 7＊；oth_blast 5、10、12

- 另有三處文字寫可再試、失敗不一定卡主線，也要一起改：rg_awoo 1＊（丟掉 1a、2 與臉還給三毛）、oth_blast 3（沒走過機師線的人會卡在 5）、pth_fixer 4＊、4a、4b（單題失敗是正常分支，答錯兩題以上才卡；見 C5-087，不能套同一個改法）。

### 乙、文字沒說可再試，但失敗後整條線卡死（38 處）

pth_streamer 3；cp_rei 2「拿名單去逼課長認她」；rg_excuse 2＊；rg_treat 2＊、3「去茶樓找九姑談」＊；rg_silk 2＊；rg_thorn 3「說服他自己燒」＊；rg_yours 2＊；rg_signet 2＊、3「談」＊；rg_alleyes 2＊；rg_hush 4；rg_haze 2＊；rg_roam 2＊；rg_newissue 2＊、3「換」＊；rg_onemore 4；rg_curio 2「開口要」＊、2b＊；rg_awoo 2e；rg_unfinished 2、3「叫牠停下」＊；rg_hiss 2a；rg_xian 2「說破」＊、2a；rg_absolve 2「讓她破色戒」；rg_outlaw 5、2d、2a＊；rg_justice 3a；rg_atelier 2b；rg_queen 1＊；fc_nectar 1a「放她走」＊；fc_kaleido 3a＊；fc_blackspring 3c＊；fc_chrome 2「拒絕，不接上她們的同步」；fc_angel 2「刪掉」＊；fc_netvigil 2「替她改成「暫緩」＊

- 其中六處本來就該結束或接下去，改的是資料，不用再試：fc_kaleido 3a、fc_blackspring 3c（補失敗結局），fc_nectar 1a、fc_angel 2、fc_netvigil 2、fc_chrome 2（補旗標或 complete）。fc_chrome 2「拒絕，不接上她們的同步」是兩份報告都沒列的新發現：失敗只立 fc_chrome_refuse_failed，全包沒有人讀。
- 沒有代價的空 fail（{}）直接不寫就好：戰鬥、輿論戰、委託輸了，沒寫 fail 會自動留著可再來（run.ts:1029）。
- ntr_kuga 4「攔下」成功、失敗都沒有結局，歸 C5-108。rg_onair 2、rg_queen 2b 失敗只丟掉選修，不卡。

### 丙、失敗本來就該結束，或有另一條路（不用改）

- fail 自己寫了 complete（27 處）：pth_idol 5a；fx_lian 3a、5「九號塔」、5「九號塔，帳上有紅格」；fx_monroe 4b；fx_chihaya 5d；fx_lu 3「抄一頁」；cp_jo 4；cp_penny 2；cp_mashiro 3；cp_jo_mech 3；cp_mashiro_mech 3；rg_mommy 4「讓他安息」；rg_everyone 6「在副歌前切斷」；rg_treat 4「替牠討最後一筆，好好談」、4「替牠討最後一筆，施壓」；rg_lock 4「請牠讓你進門」；rg_alleyes 4「替牠閉上一隻眼」；rg_onemore 5「讓牠停下來」；rg_lounge 3「讓它客滿一晚」；rg_firstsight 3a；rg_paladin 3「替牠再守一夜」；rg_sarge 3a；fc_lonestar 3「讓連上投票，主張接」、3「讓連上投票，主張不接」；fc_banquet 3「陪她在家族的餐桌上自己摘下面紗」；fc_angel 2a
- fail 立旗標接到別的點（107 處）：org_hive 2、3b；org_nomad 3「繞進貨櫃城」；org_pleasure 3a；pth_gunner 4；pth_pilot 1「撬開艙門」、1「從泥底下潛過去」、4a；pth_ripper 1a、2、3；pth_netrunner 5、5a、5b；pth_performer 2a、3、3b「用面具撒嬌婉拒」、3b「用面具說理婉拒」；pth_fixer 1、3「交給胭脂堂」、3a、4c「開口替她留一個位子」；fx_lian 1、3「找出稽核檔」；fx_monroe 1「讀他的橋」、1「壓他」、2；fx_chihaya 5a「說服她」、5b「說服她」、5c「說服她」；fx_kuga 1、2「改掉檢體編號」、2「換掉檢體盒」；fx_lu 2、2a「說理」、2a「嚇住」；fx_viv 2「替她接話」、3；fx_mara 3、4b；fx_eliza 2「甩掉」；fd_monroe 2；cp_mugi 3；cp_zero 3a「清掉吻」；cp_mashiro 2「讓她開」；cp_shiori 4、4a「談條件」；cp_jo_mech 2；cp_mashiro_mech 1「找那具白殼」、1「從鉸鏈的磨損看出它是練習機」；ntr_ray 2、3「促成」；ntr_kuga 2「攔下」、3「攔下」；rg_bigsis 3a「把決定還給她」；rg_tail 3「兩個一起」、3a「兩個一起」、3b「兩個一起」、4「替牠找一個不會走的人」；rg_excuse 3；rg_treat 3a；rg_silk 3「藏起來」、3a；rg_yours 3；rg_onemore 3「混在夜班的搬運工裡進配料室」、3「從點單系統摸到配方庫」；rg_hands 3「悄悄種下去」；rg_awoo 1a；rg_july 3「隱匿進去」、3「冒充新招的傭兵」；rg_hiss 2「不打，偷」；rg_next 2b；rg_outlaw 4「騎過去」、4「走維修井」；rg_purify 2「先拷一份」；rg_atelier 2a；fc_hizakura 2、3a「說自己沒看到」；fc_starbelle 1「用交涉」、1「用表演」；fc_nectar 2b；fc_kaleido 3「用交涉拿那份副本換條件」、3「用威嚇拿那份副本換條件」；fc_eden 1「讓她跑掉」；fc_blackspring 1「用表演遮好」、1「用隱匿遮好」、3a；fc_honey 1a、3a；fc_rouge 2、3b「查那個帳戶」；fc_chrome 4c「用表演給她看照片」、4c「用交涉給她看照片」；fc_nora 1、1a、1b、2a、2b；fc_rose 1a；fc_festival 3「讓夏祭只是夏祭」；fc_lonestar 1「替野良說話」、2「讓兩個人把話說完」；fc_orihime 2「從背後的檢修埠關掉它」；oth_return 3；oth_dolly 2「上前交涉，說這輛車是替野薔薇運燃料的例行貨運」、2「亮出自己的身分，請當班的人放行」、2「在路口另一頭弄出動靜，把人引開」

### 範圍外也必卡的失敗（只列出，沒有逐條查文字）

nb_lulu 1「從催繳單與店面的帳本對出」；nb_lulu 2「潛進星旗後勤子網」；nb_lulu 2「直接去領事館的窗口問」；nb_pudding 1「交涉延期」；nb_pudding 2「修好電源」；nb_nagi 1「比對訂席簿上的日期，找出」；nb_nagi 1「看凪每次幫客人拉椅子的時」；vl_moretti 1「拔掉點滴」

### 不是失敗，但選了就卡死（全包狀態搜尋）

fx_chihaya 4「交人」、cp_ray 2a「交給他自己決定」（C5-100）、ntr_kuga 2～4「攔下」、ntr_ray 與 ntr_club 整條、fc_nightingale 1a「不回報」、fc_maids 1a「告訴對手」、oth_balloon 3a「不回頭走出去」；範圍外：nb_lulu 1「吃完她推過來的派」、vl_ezekiel 1「忍耐」、vl_moretti 1「讓她照勾調」（範圍外只由腳本找到，請另外確認）。

### 「付代價、步驟留著」最小要改哪裡

1. convert.ts：Outcome 加一個布林 `retry`（:488 介面、:544 空值、:548 OUTCOME_KEYS、:570-622 讀入）；check.ts 的 outcomeFields（約 :334）只准寫在 fail，而且不可同時有 complete。
2. run.ts settleNode（:306-379）：走 fail 而且 out.retry 時，照套效果、旗標、文字，但不寫 `nodes[id]='done'`、不記 picks，只刪 window（:353-360 那一段）。檢定（:757）、戰鬥與委託（:1029）都經過 settleNode，一處就涵蓋。
3. run.ts:936 的提示條件由「沒有 fail」改成「沒有 fail 或 fail.retry」。
4. fail 沒寫 time 的（例如只扣沉溺、好感）建議補預設的 retry_hours（1 小時），不然可以連按；這一點要定案。
5. 匯入工具：quests.py:949（任務點 fail）、:775-789（選項 fail）、:881（條列失敗）遇到「可以再試、再讀、再找、再來、重來」就輸出 `retry: true`。全包 fail 276 個，文字寫明可再試的 59 個（純文字 12、帶代價或旗標 47）；純文字的直接不輸出 fail，不靠引擎也能修。乙類沒有關鍵字，要在 QUESTS.md 的失敗句補「可以再試」。

## 附：開不了的 11 條線，各自最自然的開頭

全包沒有任何 start_quest 指到這 11 條；start.kind 是 event 時只能由效果開（triggers.ts:9）。改 start 就好，requires 照舊。

線｜建議的 start｜理由
fx_kuga｜npc：npc_kuga，where b_crown_garden F1｜第 1 點就在他的長椅
cp_jo｜npc：npc_jo，where b_hive_east F2｜第 1 點在彈殼，喬深夜在那裡；修好後 cp_jo_mech 也通
cp_jo_mech｜不用改 start（已經是 npc：npc_jo）｜缺的是 cp_jo_secret，修好 cp_jo 就能開
cp_zero｜npc：npc_zero，where b_under_platform_market｜第 1 點在那裡，零白天都在
cp_yuzu｜npc：npc_yuzu，where b_hive_tower4｜第 1 點在他房間門口
ntr_kuga｜npc：npc_kuga_rei，where b_hive_tower4｜第 1 點是玲送文件；還要 fx_kuga_brief，要先修 fx_kuga
fc_nightingale｜auto｜第 1 點沒有 at，邀請本來就是系統送來的；沿用現有的好感 40、信譽 2。夜鶯的 npc_lenora 沒有 haunts，不能當面開
fc_kaleido｜block：b_kabuki42_upper F2｜第 1 點的地點，npc_morikawa 也在那裡
fc_festival｜block：b_oldport_container_city F3｜第 1 點的地點
fc_guard｜block：b_sakuramachi_theater F2｜第 1 點的地點
fc_suppress｜block：b_oldport_container_city｜第 1 點的地點

## 附：DUP（C6-024，任務點和結局各給一次）逐條

settleNode 先套任務點 success，complete 再由 finishEnding（run.ts:179-198）套結局 reward，兩份都進。下面是重複的部分，實得兩倍：

- fc_starbelle 3a：交給沃克（星旗好感 10、計數器 hizakura −1、xp 60）；交給久我（緋櫻好感 15、hizakura +1、xp 60）；交給黛比（孤星連好感 15、黛比親密度 15、星旗敵對 20、xp 60）
- fc_kunlun：3a（只有 xp 60）；3b（崑崙敵對 30、truth +1、xp 60；結局又混進打輸的 +20，共 +80）；3c（崑崙敵對 20、xp 60）
- fc_nectar：3 接受（蜜腺好感 20、xp 60）、3 拒絕（只有 xp 60）；3b（蜜腺好感 −20、敵對 30、xp 60）
- fc_nightingale 3a：交出報告（夜鶯好感 10、wall −1、xp 60）；留在大廳（沉溺 5、xp 60）；賣給牆語者（牆語者好感 15、夜鶯敵對 40、wall +1、xp 60）
- fc_kaleido：3 簽下（只有 xp 60）；3 換條件兩項（敵對下限 10 是設定值，不會加倍；xp 60）；3a（萬華鏡敵對 40、truth +1、xp 60；加上打輸的 +30，共 +110）
- fc_eden 3、3a：持有（伊甸園好感 20、contract +1、xp 60）；作廢（蜜糖會好感 10、伊甸園好感 −10、contract −1、xp 60）；3 不舉牌（只有 xp 60）
- fc_blackspring：3 替他保守（只有 xp 60）；3 換一件事（黑泉好感 5、xp 60）；3c（黑泉敵對 40、truth +1、xp 60；加上打輸的 +30，共 +110）
- oth_peach7 3c：只有「讓她留著」的織女敵對 10；xp 與另外兩個選項不重複

同型、兩份報告都沒列的：fx_kuga 2「讓他被抓」（緋櫻好感 5＋5）；計數器重複的 rg_mommy 4、rg_everyone 6、rg_silk 4、rg_majesty 4、4b、rg_lock 4；範圍外 nb_lulu 3（孤星連好感 3＋3、露露親密度 5＋5）。rg_ 的沉溺 2＋3 是文件寫的「另外」，不算錯。

## 附：063（結局之後的任務點）逐條

原報告寫的是「永遠到不了」，不是「線結束後還會出現」；查證結果也是前者。下面每一點的條件旗標都只在帶 complete 的結果裡立，結局一出現線就從進行中刪掉。

點｜條件旗標｜立旗標的點
rg_curio 3a 戴回白手套｜rg_curio_end_drawer、end_skin、end_return｜3（三個選項都收線）
rg_awoo 3a 標本館的中庭｜rg_awoo_end_bring｜3
rg_unfinished 3a 一層一層換｜rg_unfinished_end_self｜3
rg_either 3a 葵想試試新的身體｜rg_either_end_recipe、end_her｜3
rg_unit07 3a 當一天的人偶｜rg_unit07_end_rest_pc｜3
rg_hiss 3a 一條接縫一條接縫｜rg_hiss_end_self｜3
rg_next 3a 夜班的病房｜rg_next_end_tell、end_silent｜3
rg_headmaid 3a 服侍｜rg_headmaid_end_master｜3
rg_encore 3a 後台｜rg_encore_end_sing、end_dark｜3
rg_firstsight 3b 關台的直播間｜rg_firstsight_end_face、end_cut、end_keep｜3、3a
rg_paladin 3a 卸下盔甲｜rg_paladin_end_rest｜3
rg_purify 3a 弄髒一次｜rg_purify_end_soiled｜3
rg_justice 3b 解除變身｜rg_justice_end_retire、end_sortie｜3、3a
rg_atelier 3a 茶會之後｜rg_atelier_end_tea｜3
rg_queen 3a 夜后的樣子｜rg_queen_end_open｜3

同型：cp_shiori 5（C5-105）、cp_amber 3（C5-098）、rg_majesty 4b（C5-122）。這十五點和 cp_shiori 5 都帶成人場景，玩家現在一個都看不到。
