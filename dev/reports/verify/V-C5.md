# V-C5 查證：C5.md（170 條）

- 每一條都從 engine/packs/base/pack.json 照 id 取資料，再對照 engine/src 與 tools/import；只讀不改，沒有跑遊戲。
- 資料鍵值都是 content.quest；「★」是結局。程式路徑 run.ts、triggers.ts、nodes.ts、convert.ts、check.ts 都在 engine/src/features/quest/。「改資料」指 QUESTS.md 與內容包一起改（內容包由匯入工具產生）。
- 自己加的根因：`DUP`（同一份報酬給兩次）、`FLOW`（流程接不起來，或某一點永遠到不了）。
- 判斷：文字答應了、包裡有現成東西的判「確定是錯」；包裡沒有、引擎也沒有這種效果的判「說明要改」（以引擎現況為準，不為此開新機制）；改法不只一種的判「要使用者決定」。
- 匯入工具根因的全包影響：
  - 選項名右引號被截：tools/import/quests.py:682 的 `.strip('「」')`，21 個選項（C5、C6 範圍 5，bq_ 16）。
  - 立了結局旗標就自動補 complete：quests.py:1535-1546，後面的點到不了，18 點（rg_ 15、cp_amber 3、cp_shiori 5、rg_majesty 4b）；沒有結局欄的線只在最後一點的任務點層級補 complete（:1530、:1556），最後一點是 choice 時不生效，ntr_ray、ntr_club 永遠不完成。
  - 「失敗：」之後的整句都歸 fail.text：quests.py:775-789，C5、C6 範圍 14 點以上（C5-165、C6-075）。
  - 「進名冊候選」留成敘述：tools/import/lib/q_lang.py:456-458。人情只認「X 欠你一個 N 人情」：q_lang.py:407。
  - mech_grant 沒寫 pilot 就丟掉：quests.py:1188-1189，2 筆（cp_jo_mech、cp_mashiro_mech）。
  - 「主角」沒換成「你」：全包 114 條線 281 處；段號 ①②③：47 條線 103 點；「feed（人名）」：25 處。清理規則應放 tools/import/player_text.py。

編號｜判定｜影響｜根因代號｜證據｜最小的改法｜改哪裡
C5-001｜要使用者決定｜低｜LOC｜pth_netrunner 2、3b、5、5a～5c 都沒有 at，成立；但 2、5 開打的是網內戰，玩家從任何街上接進去看不出矛盾，只有 3b 的文字寫了實體地點。沒寫 at＝街上或店裡都能按（nodes.ts hereMatches）｜跟 C5-008 一起決定；單獨改的話只補 3b 的 at｜資料
C5-002｜確定是錯｜中｜LOC｜pth_performer 3 的 at 是 site st_ruri floor 5，文字「從員工門進琉璃宮，1F 的型錄審核要先過」｜floor 改 1｜資料
C5-003｜確定是錯｜低｜LOC｜pth_fixer 3 的 at 是 b_oldport_container_city，文字「陸伯就坐在你對面喝茶」；npc_lubo 的 haunts 只有 b_oldport_pier｜at 改 b_oldport_pier F1（3a 才去貨櫃城）｜資料
C5-004｜確定是錯｜中｜LOC｜fx_eliza 5 沒有 at，文字「粉牆前（網內）」，在任何街上按就到牆前｜at 補 b_under_backbone F6「門（通往粉牆的接入點）」｜資料
C5-005｜確定是錯｜中｜LOC｜cp_zero 4a 的 at 是 b_under_sanctum_front F3，文字「某個深夜的舊網節點」；書店街 F4 就是舊網節點（目前整條線也開不了，C5-095）｜at 改 b_under_bookstreet F4，加 time.hours 深夜｜資料
C5-006｜確定是錯｜中｜LOC｜cp_penny 2 沒有 at，正文開頭「地點：主角的據點或潘妮的房間（她直播時）；決定性的一步在…」是工單寫法｜刪掉「地點：…」整句，at 補 npc npc_penny｜資料
C5-007｜不是問題｜低｜LOC｜b_crown_plaza 的 F1～F11 沒有銀行設施，沒有更準的地方可指；玩家在中央廣場按「銀行的保單子網」看不出矛盾｜不用改（要改就把「櫃檯」改成「企業大廳的櫃檯」）｜不改
C5-008｜要使用者決定｜高｜LOC｜C5 範圍 rg_ 20 條共 82 點沒有 at（委託不算），數字相符；C6 範圍 22 條 43 點同樣。文字寫「地點在門町、無燈海」，實際是街上或店裡都能按；而人在內海裡時 hereMatches 不成立，反而按不了（nodes.ts:199-200 只認街區與設施的地圖）｜選項：A 引擎讓沒寫 at 的 rogue 線在網內也能按，文字改成「牠從你的橋上接你過去」（建議，一處改、內容不用補地點）；B 每點補群落的 at（125 點）；C 只改文字｜引擎＋說明
C5-009｜確定是錯｜中｜CAST｜pth_netrunner.start.where 是 b_sakuramachi_denki F7；npc_min.haunts 只有 b_hive_tower4 F5 與週六黃金 br_overpass。當面的話題要人在旁邊又在 start.where（triggers.ts:355、:419），所以店裡永遠遇不到；認識之後傳訊不看地點，仍開得了，所以不是完全開不了｜npc_min.haunts 加 b_sakuramachi_denki F7（下午、黃金）｜資料
C5-010｜要使用者決定｜中｜CAST｜pth_idol 2 有一位「小鈴」會剪片、會架網路；npc_xiaoling 也叫小鈴，而且會進名冊（rg_awoo）。fc_festival 還有第三位「小鈴」（C6-011）｜改名：pth_idol 的改一個新名字，fc_festival 的帳房改另一個（建議保留 npc_xiaoling）；要使用者定名字｜資料
C5-011｜確定是錯｜中｜CAST｜pth_idol 的結局 reward 對 npc_guard_captain（共用的親衛隊長）親密度 +10，和玩家在 2 選的隊長無關；選的人都不是固定 NPC｜reward 拿掉這筆 affinity，文字也不提｜資料
C5-012｜確定是錯｜低｜TIME｜fd_lian 3「一個下午的櫃檯」；b_hive_atrium F1 open.time 沒有 afternoon，npc_lian 下午也在 b_hive_tower4｜「一個下午」改「一個上午」｜資料
C5-013｜確定是錯｜中｜CAST｜fd_mara.start.where、2、4 是 b_rustbelt_rose_station F5；npc_mara.haunts 是 F1（清晨、上午、中午、深夜）、F3（下午）、機甲墳場 F8。當面開不了；認識後傳訊仍可開｜npc_mara.haunts 的深夜改 F5，或 start.where 改 F1（建議後者，一處）｜資料
C5-014｜確定是錯｜中｜CAST｜cp_penny.start.where 是 b_glass_shore_marina F4；npc_penny.haunts 只有天井市場 F7（清晨）與 b_hive_west。當面開不了；傳訊仍可開｜npc_penny.haunts 加 b_glass_shore_marina F4（下午）｜資料
C5-015｜確定是錯｜高｜NOFX｜org_corp 3a～3m 沒有寫被收的是什麼；門禁權限、軍規通訊器、配方筆記在包裡都查無；org_corp_item_kept 全包沒有人讀，也沒有 item｜每個變體寫出是哪一件；「留下」給一件包裡已有的 it_ 物品｜資料
C5-016｜說明要改｜低｜NOFX｜org_nomad 結局現金 240，路上 72＋168 已經給足；3b 的 cash −24 剛好是一成，由玩家付；文字「這一成記在瑪拉帳上」相反｜改字：「這一成先從你的份裡扣，瑪拉說會去討回來」｜說明
C5-017｜說明要改｜低｜NOFX｜org_oldport 3a success 只有旗標，「攤子如果被打翻…陸伯會很不高興」沒有對應結果｜刪這句｜說明
C5-018｜說明要改｜中｜NOFX｜部分成立。org_week1 1 沒有給 SKIN、6 沒有 owed，2 與 5 按一下就完成，都屬實；但 2 有給 C$40／34、5 有歷練點，是教學的簡化。org_week1 已經有「這一步會學到…」的說明性質｜1 改成「在皮店看看」不說換到一套；6 改成「他先墊，這次不用還」；2、5 不動｜說明
C5-019｜確定是錯｜高｜NOFX｜org_week1 3 success 只有旗標 org_week1_craft 與 xp 5，沒有 item；文字「成功後那件東西歸你」｜success 加 item（一把 I 級武器的成品或零件，包裡有）｜資料
C5-020｜確定是錯｜高｜FLOW｜pth_gunner 3a requires pth_gunner_bounty_won（3 已打贏、人已倒），正文還在教「用生命打倒她…把她的感載灌滿再制伏」｜改成「她倒在收費亭旁邊，還醒著。怎麼處置她？」｜資料
C5-021｜確定是錯｜高｜REWARD｜pth_gunner 6 success 只有旗標與崑崙敵對 +30；npc_shen_tang 存在但沒有 roster_add；pth_gunner_c_6 也沒給｜補 roster_add npc_shen_tang；「小滿」包裡查無就刪那半句；拿掉括號｜資料
C5-022｜要使用者決定｜高｜NOFX｜pth_gunner 7a combat 沒有限人；fightLaunch 固定整隊 battleEntrants(state.party)。文字「夥伴、無人機、名冊的支援都不能用」。同型 C6-030 共 6 處｜選項：A 改文字，拿掉「單打」（建議，照現有引擎）；B 引擎給 combat 加 solo 欄位，7 處一起生效｜說明（或引擎）
C5-023｜確定是錯｜高｜REWARD｜pth_pilot 1 沒有 item；it_quest_cockpit_log 在包裡，全包沒有人給｜success 加 item it_quest_cockpit_log｜資料
C5-024｜說明要改｜中｜REWARD｜pth_pilot 3b「她的機師章（道具，賣不掉）」沒有 item，包裡也沒有這件｜改成一句敘述：她把機師章別在你的外套上（不說是道具）｜說明
C5-025｜說明要改｜低｜NOFX｜pth_ripper 2 成敗都沒有 cash，也沒有 item；文字「比不出來也買得到，只是貴一點」｜刪「只是貴一點」，或兩邊各補 cash（一行）｜說明
C5-026｜說明要改｜中｜TIME｜pth_ripper 4a 沒寫 fail，1 小時後就能再考（run.ts:757 後段、retry_hours 1）；文字「下一次考試在信譽再升一階之後」｜改成「落榜的話，過一陣子可以再考」｜說明
C5-027｜要使用者決定｜高｜NOFX｜pth_netrunner 1 success 只有旗標與親密度；C$300 沒扣、程式「午夜印刷・初版」包裡查無｜選項：A 刪掉買賣，改成她教你一招（建議）；B 補一支現成 I 級快駭並扣 C$300（要選哪一支）｜資料
C5-028｜確定是錯｜高｜IMP｜pth_netrunner 3b success 只有旗標與計數器；文件的沉溺 +5 沒有轉進來，文字說染上潛伏期｜success 補 sink 5；「潛伏期」改成一句感覺｜資料（匯入工具漏句）
C5-029｜說明要改｜中｜REWARD｜pth_netrunner 4a、4b success 沒有 item；包裡沒有「印記」這類物品｜「你拿到一個印記（道具）」改成敘述：她在你的甲板上留下一個印記｜說明
C5-030｜說明要改｜高｜NOFX｜pth_netrunner 5c；fled、jack_out 在 run.ts:1029 前是 clear，只關視窗、點還開著，不算成功｜拿掉「或甩掉」｜說明
C5-031｜說明要改｜中｜NOFX｜pth_fixer 1 是當場擲的 check，失敗只立旗標；文字說「當週結帳才知道…變成一件要處理的事件」｜改成當場知道結果，失敗「那個人空手回來」｜說明
C5-032｜說明要改｜低｜NOFX｜pth_fixer 2b 的 pth_fixer_own_line 只有 pth_fixer 3 讀；沒有每隔幾週的小委託｜刪括號那句｜說明
C5-033｜要使用者決定｜高｜NOFX｜pth_fixer ★betrayed 沒有 affinity 也沒有 failed: true；文字「八位中間人的親密度歸零」｜選項：A 補八筆 affinity（−20 或固定值）並寫 failed: true（建議 −20）；B 改成「冷了下來」。歸零沒有對應寫法｜資料
C5-034｜確定是錯｜中｜NOFX｜pth_streamer 1 沒有 subs 效果，文字「開一個頻道，訂閱起始 50」；引擎有 subs 效果（media/publish.ts:9）｜success 加 subs 50；若頻道系統已自帶起始值就刪數字｜資料
C5-035｜說明要改｜低｜TIME｜pth_idol 1 沒寫 fail，1 小時後可再試；at 條件 weekday 6，同一天還能再來｜「可以下週日再來」改「可以再上一次台」｜說明
C5-036｜確定是錯｜中｜IMP｜fx_lian 3「找出稽核檔」fail 只有 set_flags fx_lian_dive，沒有 trace；文件寫追蹤度 +20，rg_lock 3a 的同樣寫法有轉成 trace 20｜fail 加 trace 20，文字改成「警報亮了，有人順著線找過來」｜資料
C5-037｜要使用者決定｜中｜NOFX｜fx_monroe ★moved；npc_monroe.haunts 與半夢（b_kabuki42_mid_north F1）都不會動，之後還在原處｜選項：A 結局文字改成「在月台市開了分店」（建議）；B 引擎加 NPC 搬家｜說明
C5-038｜確定是錯｜高｜IMP｜fx_chihaya 3「槿進名冊候選」；npc_mukuge 存在，success 沒有 roster_add。匯入工具 lib/q_lang.py:456-458 遇到「進名冊候選」一律留成敘述｜success 補 roster_add npc_mukuge，文字改「進名冊」｜資料（匯入工具）
C5-039｜要使用者決定｜高｜NOFX｜fx_chihaya 5d opinion.setup 沒有 from_flags，三個 vote 旗標只決定能不能打；from_flags 目前只在委託的格式裡（commission/model.ts:77），任務的輿論戰沒有這個寫法｜選項：A 刪「開場多佔一格」（建議）；B 任務的 opinion 支援 from_flags（C5-076 也用得到）｜說明（或引擎）
C5-040｜要使用者決定｜中｜NOFX｜fx_kuga 3「照做」success 沒有 affinity，也沒讓玩家選賣哪一位（陸伯、薇薇安、瑪拉）｜選項：A 拆成三個選項各扣一位的親密度（建議）；B 文字改成固定一位｜資料
C5-041｜說明要改｜高｜REWARD｜fx_lu 3「抄一頁」沒有 item；包裡沒有「抄本」；fx_lu_page_copied 沒有人讀｜改成當場換成 cash 2000（一行），或刪掉可賣的說法（建議前者）｜資料
C5-042｜說明要改｜低｜NOFX｜fx_viv_met 全包沒有人讀，沒有每週的事件｜「她開始每週一告訴主角這週的答案」刪掉｜說明
C5-043｜要使用者決定｜高｜NOFX｜fx_mara 3a「替他把診所的錢付掉，讓他走」沒有 cash，而且立 fx_mara_lei_back（和「說服他回去」同一個旗標）；正文「讓他留下」與選項名也對不清楚｜選項要定金額（建議 C$500）；旗標改成 fx_mara_lei_stay 或保留 back 並把選項名改「替他付清診所的錢，帶他回去」（建議後者，照現有旗標）｜資料
C5-044｜說明要改｜中｜REWARD｜部分成立。fx_mara ★map_pc 沒有地圖物品，屬實；但它有 cash 3000、item part_no_whistle、黑泉與孤星連敵對 +10，不是「只差現金」｜文字補一句「地圖你記在腦子裡」，不用補物品｜說明
C5-045｜說明要改｜低｜TIME｜fx_eliza 1 一次檢定就過，沒寫 fail，1 小時後可再試；文字「一週內每天來一次…隔天再試」｜改成「答不出來，待會再試」｜說明
C5-046｜說明要改｜高｜NOFX｜fx_eliza_reported 只有 fx_eliza 5 的一個選項與 bq_eliza 的 flags_none 讀；書店照開、後面仍是伊萊莎｜刪「書店關門一個月；改由霜帶路」，改成「伊萊莎知道是你」｜說明
C5-047｜說明要改｜中｜NOFX｜fd_viv 3 check 只有 intellect/investigate 13；文字「表演 DC 13 也行，取較高的」｜刪這句｜說明
C5-048｜說明要改｜中｜NOFX｜fd_eliza 2 check 只有 investigate 12；文字「街頭直覺也行」｜刪這句｜說明
C5-049｜說明要改｜高｜NOFX｜cp_mugi 兩個結局 reward 是空的（只有旗標），旗標只有 bq_mugi 讀；文字「隱匿與運動 +1／街頭直覺 +1」。沒有改 NPC 技能的效果｜刪加值，改成她的變化｜說明
C5-050｜要使用者決定｜高｜NOFX｜cp_jo 2「後巷解鎖」bill 80 weeks 1，只扣一週；文字「每週帳單多一項」｜選項：A weeks 寫 8（建議）；B 文字改「下一張帳單多一項」｜資料
C5-051｜要使用者決定｜中｜NOFX｜cp_jo_end_paid、cp_zero_crossed、cp_akari_end_company、cp_shiori_left、cp_mashiro_taken 都只有旗標；引擎沒有「離開名冊」的效果（全 engine/src 查無），人留在名冊｜選項：A 引擎加一個離開名冊的效果，五條共用（這五個結局的重量都靠它，建議）；B 文字改成留下來｜引擎＋資料（或說明）
C5-052｜說明要改｜中｜NOFX｜cp_zero 3a「零失去副職 1 階」沒有效果；cp_zero_cleaned 只有下一點讀｜改成描寫：她有些東西不再記得｜說明
C5-053｜說明要改｜中｜NOFX｜cp_amber_page 只有自己立，全包沒有人讀｜刪「可以給陸伯或夢露的線當線索」｜說明
C5-054｜說明要改｜高｜NOFX｜cp_amber ★bare reward 只有一次物品；「面具有關的失效一半，換來掮客的副職 +1 階（例外，寫明）」沒有效果｜刪掉這句與括號｜說明
C5-055｜要使用者決定｜高｜NOFX｜cp_akari 3 bill 150 weeks 1，只扣一週；文字「直到第 5 段結束」｜選項：A weeks 寫 6（建議）；B 文字改「這週」。引擎沒有「到某個旗標為止」的帳單｜資料
C5-056｜說明要改｜中｜NOFX｜cp_yuzu 2「替他還」一次 cash −12000；文字「可以分兩次付」｜刪這句｜說明
C5-057｜說明要改｜高｜NOFX｜cp_yuzu ★end_stage reward 只有物品；「偶像副職 +1 階（例外，寫明）」沒有效果｜刪掉這句｜說明
C5-058｜要使用者決定｜高｜NOFX｜cp_rei 2a「給奉公課」只立 cp_rei_to_hokou，只有 cp_rei 3a 讀；沒有 fx_kuga_taken｜選項：A 刪「久我課長的線直接進被帶走」（建議，fx_kuga 現在也開不了）；B 立 fx_kuga_taken（會直接關掉 fx_kuga 後段與 ntr_kuga）｜說明
C5-059｜確定是錯｜中｜FLOW｜cp_shiori 3 說服柏木後立 cp_shiori_kashiwagi，文字說「坐在駕駛座上，不下車」；4 固定「柏木站在後門旁邊」，沒有 text_if｜4 加 text_if（flags cp_shiori_kashiwagi）｜資料
C5-060｜說明要改｜低｜REWARD｜cp_jo_mech 2 success 只有旗標；零件其實是裝在老七上（3 才給機甲）｜改成「挑到兩件沒被泡壞的，當場裝上老七」｜說明
C5-061｜確定是錯｜高｜IMP｜cp_jo_mech 3 沒有 mech_grant；骨架 mf_old_seven 存在，全包只有 pth_pilot 用到這個效果。tools/import/quests.py:1188-1189 沒寫 pilot 就丟掉這筆效果，影響 2 筆（這條與 C5-062）｜匯入工具：沒寫 pilot 就用 cx.npc；或直接補 mech_grant { frame: mf_old_seven, pilot: npc_jo }｜匯入工具＋資料
C5-062｜確定是錯｜高｜IMP｜cp_mashiro_mech 3 沒有 mech_grant；mf_chick 存在；同 C5-061 的根因｜補 mech_grant { frame: mf_chick, pilot: npc_mashiro }｜匯入工具＋資料
C5-063｜說明要改｜高｜REWARD｜rg_mommy ★end_rest reward 沒有 perk；包裡查無「暖爐」｜刪「給 perk 暖爐：機械檢定 +2」｜說明
C5-064｜說明要改｜高｜REWARD｜rg_excuse ★end_rival 沒有 item；包裡查無「拆窩」｜從結局文字拿掉構裝，改一句收尾｜說明
C5-065｜要使用者決定｜高｜NOFX｜rg_everyone_hyped 全包沒有人讀；5 的 foes 固定審查官 1＋隊員 2｜選項：A 刪「少一個雜兵」（建議）；B 5 拆成兩點，依旗標給不同 foes（只改資料，也做得到）｜說明
C5-066｜說明要改｜高｜REWARD｜rg_everyone ★sang 沒有 item；包裡查無「共鳴・原型」｜從結局文字拿掉｜說明
C5-067｜說明要改｜高｜NOFX｜rg_treat 4「一筆勾銷」沒有動 owed；引擎沒有「抹掉主角欠的人情」的效果｜改成「牠替你記著，不催」之類的敘述｜說明
C5-068｜確定是錯｜高｜REWARD｜rg_treat ★end_collect reward 沒有 owed_to_pc（引擎有這個效果，convert.ts:401）；構裝「記帳」包裡只有蜂巢互助・記帳，沒有這一個｜補 owed_to_pc 中；構裝那句刪掉｜資料
C5-069｜說明要改｜高｜REWARD｜rg_silk ★end_cut 只有 roster_add；包裡的「剪刀」part_scissors 是別的零件，不能拿來給｜從結局文字拿掉構裝｜說明
C5-070｜說明要改｜高｜REWARD｜rg_thorn ★end_thorn 沒有給；包裡只有一般的 tn_pain_translate，沒有原型｜從結局文字拿掉（或改給 tn_pain_translate）｜說明
C5-071｜確定是錯｜高｜REWARD｜rg_yours ★end_keep 沒有給；tn_loyal_dog_proto 存在，全包沒有人給（rg_headmaid ★end_master 也答應同一件，C6-019）｜reward 加 item tn_loyal_dog_proto｜資料
C5-072｜確定是錯｜高｜REWARD｜rg_lock ★end_guard 沒有給；tn_ice_queen_proto 存在｜reward 加 item tn_ice_queen_proto｜資料
C5-073｜說明要改｜高｜REWARD｜rg_lock ★end_silent 沒有給；包裡查無「保管箱」｜從結局文字拿掉｜說明
C5-074｜說明要改｜中｜NOFX｜rg_signet 3「重畫」success 只有旗標與親密度；rg_signet_redrawn 沒有人讀；沒有給刺青｜改成敘述，不說多了一個刺青｜說明
C5-075｜說明要改｜高｜NOFX｜rg_signet 4「洗掉」只有旗標；★end_wash 沒有 item，墨七的圖稿（誘惑 +1）包裡查無｜刪飾品與加值，記號消失留成敘述｜說明
C5-076｜要使用者決定｜高｜NOFX｜rg_onair_proof 全包沒有人讀；4 的 opinion.setup 沒有 from_flags（任務目前沒有這個寫法，同 C5-039）｜選項：A 刪「牌庫多一張內幕」（建議）；B 引擎支援 from_flags，和 C5-039 一起｜說明（或引擎）
C5-077｜確定是錯｜高｜REWARD｜rg_onair ★end_light 結局沒有給，屬實；但原報告「包裡找不到同名的東西」不對，tn_spotlight_proto「聚光・Encore」存在｜reward 加 item tn_spotlight_proto，名字改成包裡的｜資料
C5-078｜確定是錯｜高｜REWARD｜rg_hush ★end_return 沒有給；tn_still_water_proto 存在｜reward 加 item tn_still_water_proto｜資料
C5-079｜確定是錯｜高｜REWARD｜rg_haze ★end_spread 沒有給；tn_craving_proto 存在｜reward 加 item tn_craving_proto｜資料
C5-080｜說明要改｜高｜REWARD｜rg_roam ★end_close reward 沒有 item；包裡查無「里程牌」｜從結局文字拿掉構裝｜說明
C5-081｜說明要改｜高｜REWARD｜rg_newissue ★end_burn reward 沒有 item；包裡查無「分鏡」｜從結局文字拿掉構裝｜說明
C5-082｜說明要改｜高｜REWARD｜rg_hands ★end_cut reward 沒有 item；包裡查無「切下來的那一段」｜從結局文字拿掉構裝｜說明
C5-083｜確定是錯｜低｜FLOW｜org_oldport 4 正文「她說她那個人情不急」沒有條件；沒收過消息（沒有 org_oldport_tip）也顯示｜移到 text_if（flags org_oldport_tip）｜資料
C5-084｜說明要改｜中｜TIME｜部分成立。org_week1 1、2、4、5 沒有時間條件，線一開全部能做（3 只要 at_home）；6 只要 at_home＋weekday 0，1～5 不做也能直接收尾｜summary 的「每天早上給你一件」改成「這一週有幾件事可以做」；6 的 requires 加 org_week1_craft｜說明＋資料
C5-085｜確定是錯｜高｜RETRY｜pth_gunner 1：fail 只有 cash −20，文字「失敗可以再試」。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）；第一點失敗，出身線整條沒了｜fail 加 retry: true（引擎見檔尾「RETRY」）；保留 cash −20｜引擎＋匯入工具（資料）
C5-086｜確定是錯｜高｜FLOW｜pth_fixer 2b 選「交給名冊上的人」只立 pth_fixer_own_line；3、3a、3b 的正文與敵人都固定是陶三。只有「交給陶三」立 pth_fixer_vouched｜3 的 requires 改成 pth_fixer_vouched，另加一個名冊版的短點；最小：2b 只留陶三｜資料
C5-087｜要使用者決定｜高｜RETRY｜pth_fixer 4、4a、4b 三題各自 fail 立 q*_miss；答錯兩題以上時 4d～4g 都不成立，線停住（狀態搜尋確認）。正文「過一題以下，下一週可以再來一次」沒有做。單題失敗是正常分支，不能每題都改成可再試｜選項：A 補一點「椅子收走」給失敗結局（failed: true）並刪「下一週再來」（建議）；B 引擎加「重開幾點」的效果｜資料
C5-088｜確定是錯｜高｜RETRY｜pth_streamer 3：委託失敗只立 pth_streamer_throttled，4 要 pth_streamer_unthrottled。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-089｜確定是錯｜高｜FLOW｜fx_chihaya 1a 接了委託時槿已被帶出社宅群，2 的 at 仍是社宅群；「不接」的文字說她逃到白手套門口，2 也不在那裡｜2 的 at 改 b_sakuramachi_theater F4（白手套），正文用 text_if 分接、不接｜資料
C5-090｜確定是錯｜高｜FLOW｜fx_chihaya 4「交人」只立 gave_up、secret；5 要 fx_chihaya_shizuka，後面沒有任何點能開（狀態搜尋確認必卡）｜「交人」也立 fx_chihaya_shizuka；5 的「替獨立拉票」「勸千早自己走」加 flags_none fx_chihaya_gave_up｜資料
C5-091｜確定是錯｜高｜START｜fx_kuga.start.kind 是 event，全包沒有任何 start_quest 指到它（triggers.ts:9）。連帶 fx_kuga_brief 立不了，ntr_kuga 也開不了；最像開頭的事件 hm_nb_rei 只給 start_commission｜start 改成 npc：npc_kuga，where b_crown_garden F1（1 就在那裡），requires 照舊｜資料
C5-092｜說明要改｜低｜TIME｜fx_kuga 5 沒有時段或隔日條件，4 做完馬上能做；文字「明天早上」｜5 加 time.hours 6～11；或刪「明天早上」｜資料
C5-093｜確定是錯｜中｜FLOW｜部分成立。fx_kuga 5a 兩個選項各要 fx_kuga_climbing、has_favor（中人情）；兩樣都沒有時按不了。5a 還開著，之後拿到中人情可以回來，所以是停住不是永久卡死｜「替他找到另一份成績」拿掉 has_favor，改成一個檢定｜資料
C5-094｜確定是錯｜高｜START｜cp_jo.start.kind 是 event，全包沒有任何 start_quest 指到它（triggers.ts:9）。cp_jo_mech 要 cp_jo_secret，跟著開不了｜start 改成 npc：npc_jo，where b_hive_east F2（1 就在那裡），requires 照舊｜資料
C5-095｜確定是錯｜高｜START｜cp_zero.start.kind 是 event，全包沒有任何 start_quest 指到它（triggers.ts:9）。｜start 改成 npc：npc_zero，where b_under_platform_market（1 就在那裡），requires 照舊｜資料
C5-096｜說明要改｜低｜TIME｜cp_cheng 4b 沒有時間條件，4a 做完就開；文字「一個月後」｜「一個月後」改「過了一陣子」｜說明
C5-097｜確定是錯｜中｜FLOW｜cp_nana 3c requires.flags_any 含 cp_nana_own_door、cp_nana_quit；選「收手」也走 3c，正文與 ★end_leave 都說「她把場子搬到四十二番街」｜3c 與 ★end_leave 用 text_if 分 own_door、quit｜資料
C5-098｜確定是錯｜高｜IMP｜cp_amber 2a 三個選項立結局旗標，quests.py:1535-1546 自動補 complete，線在 2a 收掉，3 永遠到不了；cp_amber_named 立不起來，而 bq_amber.start 讀它（同組 cp_shiori 5、rg_majesty 4b、rg_ 15 條，全包 18 點）｜2a 不寫 complete，3 依旗標給結局｜匯入工具＋資料
C5-099｜確定是錯｜高｜RETRY｜cp_akari 4：委託失敗只有文字「她說下次再來」。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-100｜確定是錯｜高｜IMP｜cp_ray 2a「修好」「不修」complete（fixed、kept），finishEnding 刪 active，3 看不到；只有「讓他自己決定」到得了 3，而 3 沒有 complete，線掛著、拿不到「受試者 R-19」（part_subject_r_19 存在）｜2a 拿掉 complete；3 依 cp_ray_fixed、kept、his 給結局，his 補一個結局｜匯入工具＋資料
C5-101｜確定是錯｜高｜START｜cp_yuzu.start.kind 是 event，全包沒有任何 start_quest 指到它（triggers.ts:9）。｜start 改成 npc：npc_yuzu，where b_hive_tower4（1 就在那裡），requires 照舊｜資料
C5-102｜確定是錯｜高｜RETRY｜cp_rei 2「逼課長認她」：fail 只立 cp_rei_dropped，全包沒有人讀。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）；而且整點 done，另外兩個選項也沒了｜fail 加 retry: true（引擎見檔尾「RETRY」）；另外文字「她的合約不續」要改成這次沒談成｜引擎＋匯入工具（資料）
C5-103｜說明要改｜低｜TIME｜cp_rei_trust_run 1、2 都沒有 hours；文字「過了九點窗口就關了」｜2 加 time.hours 18～21，或刪這句（建議刪）｜說明
C5-104｜確定是錯｜低｜LOC｜cp_shiori 1b、1c 的 at 是旅館，文字「她來敲主角的門」；也沒有等待｜「敲主角的門」改「敲旅館的門」；「第四天」「第八天」改「過了幾天」｜說明
C5-105｜確定是錯｜高｜IMP｜cp_shiori 4、4a 成功 complete（end_live、end_deal），5 永遠開不了；同 C5-098 的根因｜4、4a 拿掉 complete，移到 5；失敗路 4b 照舊｜匯入工具＋資料
C5-106｜確定是錯｜高｜FLOW｜ntr_ray 1、3、4「攔下」只立 ntr_ray_veto_nana，沒有 complete，後面沒有點接，線一直掛著。新發現：5 的 complete 寫在 choice 任務點層級，settleNode 只看選項（run.ts:308），所以正常走完也永遠不完成｜「攔下」加 complete: true；5 的 complete 移到每個選項｜資料（匯入工具 quests.py:1556）
C5-107｜確定是錯｜高｜START｜ntr_kuga.start.kind 是 event，全包沒有任何 start_quest 指到它（triggers.ts:9）。它還要 fx_kuga_brief，只有 fx_kuga 1a 會立，所以 fx_kuga 也要修好｜start 改成 npc：npc_kuga_rei，where b_hive_tower4（1 就在那裡），requires 照舊｜資料
C5-108｜確定是錯｜高｜FLOW｜ntr_kuga 2、3「攔下」成功立 ntr_kuga_delay，4「攔下」立 ntr_kuga_blocked，兩個旗標全包沒有人讀，也沒有 complete，線停住（4 失敗也一樣）｜「攔下」與 4 的失敗加 complete: true；刪「等你下一次信譽升階才會再翻開」｜資料
C5-109｜確定是錯｜高｜FLOW｜ntr_club 1、2a、3「攔下」只立 ntr_club_veto_shiori，沒有 complete。新發現：4 和 ntr_ray 5 一樣，complete 寫在任務點層級，整條線永遠不完成｜「攔下」加 complete: true；4 的 complete 移到選項｜資料（匯入工具 quests.py:1556）
C5-110｜確定是錯｜中｜FLOW｜部分成立。ntr_club 3 要詩織親密度 30，「參與」沒寫條件；3a 要 40。30～39 時選了會停在 3a，但之後親密度到 40 仍會打開，不是永久卡死｜選項「參與」加 requires.affinity 40｜資料
C5-111｜確定是錯｜高｜RETRY｜rg_mommy 2、2a：2 失敗 time 2＋rg_mommy_lace；2a 打贏沒有立任何旗標；兩邊都接不回 3。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）｜fail 加 retry: true（引擎見檔尾「RETRY」）；2a 保留｜引擎＋匯入工具（資料）
C5-112｜確定是錯｜高｜RETRY｜rg_mommy 3、3a：fail 只有 time 24、鄰里 −1。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-113｜確定是錯｜高｜RETRY｜rg_bigsis 2、3 兩個選項：fail 只有 time 1、春香親密度 −2。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-114｜確定是錯｜高｜RETRY｜rg_tail 2、4a：fail 只有 time 1、sink 1（4a sink 2）。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-115｜確定是錯｜高｜RETRY｜rg_excuse 2：fail 只有 time 1、sink 1，沒有文字。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-116｜確定是錯｜高｜RETRY｜rg_everyone 2、3、5：2 load 10、3 純文字、5 只立沒人讀的 rg_everyone_want_fail。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-117｜確定是錯｜高｜RETRY｜rg_treat 2、3「找九姑談」：fail 只有 time 1、胭脂堂好感 −2。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-118｜確定是錯｜高｜RETRY｜rg_silk 2：fail 只有 time 2、sink 1。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-119｜確定是錯｜中｜FLOW｜rg_silk 3a 失敗：文字「小椿被帶走；之後要用救援委託把她帶出樂園」，同時 affinity npc_tsubaki +5、rg_silk_want_fail 全包沒有人讀；4「剪斷」照樣 roster_add 小椿｜fail 拿掉 affinity，文字改成「她當晚被帶走，隔天自己逃回來」（不用補救援委託）｜資料
C5-120｜確定是錯｜高｜RETRY｜rg_thorn 2、3「說服他自己燒」：fail 只有 load 10、time 24；2 文字寫「可以再讀」、3 沒寫。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），2 是甲類、3 是乙類｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-121｜確定是錯｜高｜RETRY｜rg_majesty 2：fail 只有 load 15；DC 19，最容易撞到。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-122｜確定是錯｜高｜IMP｜rg_majesty 4a 成功 complete end_sat，線收掉，4b「坐過之後」永遠到不了；★end_sat 只有計數器，「空椅」（part_empty_chair 存在）拿不到；同 C5-098 的根因｜4a 拿掉 complete｜匯入工具＋資料
C5-123｜確定是錯｜高｜RETRY｜rg_yours 2：fail 只有 time 2。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-124｜確定是錯｜高｜RETRY｜rg_lock 2、3a、3b：2 sink 1、3a trace 20、3b 純文字。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）｜fail 加 retry: true（引擎見檔尾「RETRY」）；「下一次 DC −3」沒有這個寫法，刪掉｜引擎＋匯入工具（資料）
C5-125｜確定是錯｜高｜RETRY｜rg_signet 2、3「談」：fail 只有 time 1、胭脂堂好感 −2。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-126｜確定是錯｜高｜RETRY｜rg_alleyes 2：fail 只有 load 15、sink 1；DC 19。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-127｜確定是錯｜高｜RETRY｜rg_onair 2、4：4 失敗只立 rg_onair_want_fail（沒有人讀）＋萬華鏡敵對 3，5 打不開；2 失敗只丟掉 3，主線還走得下去（部分）。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），4 是甲類、卡死；2 不卡｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-128｜確定是錯｜高｜RETRY｜rg_hush 3、4：3 只有 time 2；4 的 fail 是空的 {}。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），3 是甲類、4 是乙類｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-129｜確定是錯｜高｜RETRY｜rg_haze 2：fail 只有 sink 1、cd_distracted 2 小時。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-130｜確定是錯｜高｜RETRY｜rg_roam 2：fail 只有 time 2、load 10。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-131｜確定是錯｜高｜RETRY｜rg_newissue 2、3「換」：fail 只有 time 1、社長親密度 −3。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字沒說可再試，但線卡死（乙類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-132｜確定是錯｜高｜RETRY｜rg_onemore 2、4：2 sink 1、hp 5；4 的 fail 是空的 {}。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），2 是甲類、4 是乙類｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-133｜確定是錯｜高｜RETRY｜rg_hands 2、4「切掉一段」：fail 只有 afterglow 1、sink 1。寫了 fail 就 settleNode 記 done（run.ts:757、:353-360），文字寫明可以再試（甲類）｜fail 加 retry: true（引擎見檔尾「RETRY」）｜引擎＋匯入工具（資料）
C5-134｜確定是錯｜高｜TXT｜org_corp 3、3a～3m 十三個變體的正文都有「回收單（上表）」「上表那一列」「已經算在基本功裡」｜換成那家公司來收的人與東西；和 C5-015 一起改｜說明
C5-135｜確定是錯｜低｜TXT｜org_week1 5 正文同一段印出「主角有主播或偶像的路數時：…其他路數：…」｜說明移到兩個選項的 text｜說明
C5-136｜確定是錯｜中｜TXT｜pth_gunner 3、5、7b 正文是「掉落「烙鐵」（槍管，II 級）。」「（智慧手槍，IV 級…）」「其餘…和 7a 完全相同。」｜各補一句場面，設定搬到 design_note｜說明
C5-137｜確定是錯｜中｜TXT｜pth_pilot 1、3b、4d：「這份紀錄這條線不讀」「機甲修理費 −10% 約八週的差額」「黑拳手降到雜兵」都在正文｜刪或改成敘述｜說明
C5-138｜確定是錯｜中｜IMP｜pth_ripper 2a 選項名「拿去「無名」被截（quests.py:682 strip）；3a「具名精英（見下）」、4「在 ③ 之後聯絡你」、4c 只有地點｜選項名靠匯入工具；其餘刪括號、4c 補一句｜匯入工具＋說明
C5-139｜確定是錯｜低｜TXT｜pth_netrunner 2、5、5c 的括號：「兩個老據點之一」「固定子網」「具名精英，見下」｜刪括號｜說明
C5-140｜確定是錯｜中｜TXT｜pth_performer 2b 整段正文只有「回收員是精英。」｜補一句場面｜說明
C5-141｜確定是錯｜低｜TXT｜pth_fixer 3a「陶三是具名精英（見下）」｜刪括號與「具名精英」｜說明
C5-142｜確定是錯｜中｜TXT｜pth_idol 3a、3c、5、5a：「具名首領，見下」「同 ③a」「簽約的那一條：…」｜各補一句場面｜說明
C5-143｜確定是錯｜中｜TXT｜fx_lian 3a「具名敵人，見下」「追蹤度到 90」「④、⑤ 永久關閉」｜改寫成劇情｜說明
C5-144｜確定是錯｜中｜TXT｜fx_monroe 4a、4b 整段是輿論戰的設定值｜各補一句場面｜說明
C5-145｜確定是錯｜中｜TXT｜fx_chihaya 1、4、4a、5d：「② 照樣開」「⑤ 只剩「留下」」「具名，見下」「腳本化，6 回合」｜改寫｜說明
C5-146｜確定是錯｜中｜IMP｜實算 C5 範圍 37 條線、任務點 100 點左右（全包 114 條 281 處）正文、選項、結果有「主角」；匯入工具沒有把任務文字的「主角」換成「你」｜tools/import/player_text.py 加規則：任務的玩家文字「主角」→「你」（要避開 design_note）｜匯入工具
C5-147｜確定是錯｜中｜TXT｜fx_lu 2b「具名精英（見下）」、3「④ 改成…」、4「奈奈的線第 5 段改走「接下算盤」」都在玩家文字｜刪或改寫｜說明
C5-148｜確定是錯｜中｜TXT｜fx_viv 3「留到 ④ 再決定。兩張都在時，只有母帶那一張進牌庫…」｜刪後兩句｜說明
C5-149｜確定是錯｜中｜TXT｜fx_mara 4c 整段是「對手黑泉的騎士長「灰十字」（具名，見下）＋一名見習騎士」｜補一句場面｜說明
C5-150｜確定是錯｜中｜TXT｜fx_eliza 2、3：「事件帶出來，在任一街區」「⑤ 的「一起過去」關閉」「沒過完三個檢定的話…」｜刪｜說明
C5-151｜確定是錯｜高｜IMP｜fd_ 六條共 25 處（原報告寫 18 點；fd_monroe 5、其餘五條各 4）結果文字原樣印「feed（人名）」，沒有轉成動態｜匯入工具把「feed（人名）「…」」轉成結果的 feed；沒有轉以前至少去掉記號（25 筆）｜匯入工具
C5-152｜確定是錯｜中｜TXT｜fd_ 六條與 cp_rei_trust_run 的結局文字整段是「沒有報酬以外的東西。」（7 處）｜各換成一句收尾｜說明
C5-153｜確定是錯｜中｜IMP｜fd_viv 4「說「週年快樂」、cp_amber 2a「戴上「第零號」被截；根因 tools/import/quests.py:682 的 strip(「」)，全包 21 個選項（C5、C6 範圍 5，其餘 16 在 bq_）｜只有整個名字被「」包住才拆括號｜匯入工具
C5-154｜確定是錯｜中｜TXT｜cp_jo 4 整段正文是輿論戰的議題、分數、對手、強度｜補一句場面｜說明
C5-155｜確定是錯｜中｜TXT｜cp_nana 3 第一句「照順序，第一個成立的就是這一段的收尾」｜刪第一句｜說明
C5-156｜確定是錯｜中｜TXT｜cp_amber 2「（近似「第三天、第五天兩次 DC 13…」）」｜刪括號｜說明
C5-157｜確定是錯｜中｜TXT｜cp_mashiro 2「（瑪拉親密度 20）」、★taken 整段「見下面的「什麼時候離開」」、★free「**V 級**」｜補劇情句，去掉 **｜說明
C5-158｜確定是錯｜低｜TXT｜cp_ray 1 還沒查，正文就寫「（紀錄在玻璃岸的蜜腺療養院 B1）」｜刪括號｜說明
C5-159｜確定是錯｜中｜TXT｜cp_yuzu 2「倒數還沒到時才能選」、3 寫了一段沒有做的舊記憶卡調查（DC 10、親密度 +3），包裡沒有這個檢定｜刪這兩段｜說明
C5-160｜確定是錯｜中｜FLOW｜cp_rei 3a 兩種去處（給千早、給奉公課）一起印｜用 text_if 依 cp_rei_to_hokou 分開｜資料
C5-161｜確定是錯｜中｜TXT｜cp_shiori 1b 兩個版本一起印；3、4、4a 有「④ 時」「腳本化」「DC 19」｜1b 用 text_if；其餘刪｜說明
C5-162｜確定是錯｜中｜TXT｜cp_jo_mech 2「由她自己動手挑（DC 13）」，check 是 DC 14；cp_mashiro_mech ★done「仍然要靠她關係線的「第七席」」｜刪括號；結局改成敘述｜說明
C5-163｜確定是錯｜中｜TXT｜ntr_ray 4、ntr_kuga 3、4、ntr_club 3：「參與有兩種…接 ④a」「攔下也可以用籌碼」；三條都沒有籌碼的選項｜刪｜說明
C5-164｜確定是錯｜高｜TXT｜ntr_ray 4a、ntr_kuga 4a、ntr_club 3a 正文把「自己主導：…」的各版本連印（印出來看過，幾乎同一句）｜正文只留一句，體位版本搬到選項或 adult_scene｜說明
C5-165｜確定是錯｜高｜IMP｜「怎麼做」的句子放進 fail.text：ntr_ray 3、ntr_kuga 2～4、rg_bigsis 3a、rg_tail 4、rg_everyone 6、rg_alleyes 4、rg_onemore 3、5、rg_signet 3、rg_hands 4、rg_silk 3、rg_lock 4 都查到。根因：quests.py:775-789 在「失敗」處切開，後面整句都歸 fail｜匯入工具：「失敗：」之後的「敘述：」移到選項的 text；兩份報告範圍共 14 處｜匯入工具
C5-166｜確定是錯｜中｜IMP｜C5 範圍 33 條線 86 點的標題或正文帶 ①②③（全包 47 條 103 點），數字相符｜player_text.py：標題開頭的段號去掉；正文裡「回 ①」這種逐處改｜匯入工具＋說明
C5-167｜確定是錯｜低｜TXT｜rg_mommy 3b、rg_hush 2 正文有「（事件文字交代）」｜刪｜說明
C5-168｜確定是錯｜中｜TXT｜rg_treat 4、rg_signet 4、rg_alleyes 4、rg_tail 4、rg_onemore 5、rg_hush 5、rg_hands 4 整段正文就是「地點在…。」｜各補一句場面｜說明
C5-169｜確定是錯｜中｜TXT｜rg_majesty 3、4b、rg_roam 3、rg_alleyes 3a、rg_onair 3、4、rg_tail 3a～3c 的設計說明都在正文｜改寫｜說明
C5-170｜確定是錯｜中｜TXT｜rg_haze 2 失敗「表內已有「分神」（AH15）；恍神；…街頭直覺 −2」、rg_onair 2 失敗「四小時：表演 −2」｜改成劇情句｜說明

## 附：查證時多找到的（C5 範圍）

- ntr_ray 5、ntr_club 4 的 complete 寫在 choice 任務點層級，選項沒有，兩條線永遠不完成（併進 C5-106、C5-109）。
- 「RETRY」的三類清單、引擎最小改法與「開不了的線」的開頭都在 V-C6.md 檔尾。
