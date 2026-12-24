# V-C7 查證：C7.md（65 條）

- 每一條都從 engine/packs/base/pack.json 照 id 取資料，再對照 engine/src 與 tools/import；只讀不改，沒有跑遊戲、沒有重匯。
- 資料鍵值是 pack.json 的 content.quest（人物是 content.npc，日子是 content.npc_life）；「o1」是第一個選項。程式路徑省略 engine/src/features/。「文件」指 docs/content/BOND_QUESTS.md，「改資料」就是改它再重匯。
- 兩個要先知道的引擎事實：(1) 人身上的開頭可以用傳訊談（quest/triggers.ts 的 remote），只要認識而且條件成立，不必當面、不看地點；所以「那個時段她不在」不等於開不了。(2) 有小地圖的店關著時，走到門口不會寫 location.facility（world/index.ts:314、331-334），掛在店裡的任務點就對不上（core/state/place.ts:107）：不是「站在門口做」，是**做不了**。
- 自己加的根因：`DEAD`（完成、結局接錯，線卡住或提早結束）、`LORE`（和世界書對不上）、`TAG`（內容標籤掛錯或沒掛）。
- 檢定失敗把步驟結算（RETRY）的整體分析在 V-C5.md，這裡只列受影響的步驟。
- 匯入工具根因的全包影響：選項引號被剝掉一邊 21 個選項（quests.py:682 的 strip('「」')；C7 列的 16 個之外還有 pth_ripper「拿去「無名」、fd_viv、cp_amber、fc_banquet、fc_netvigil）；feed 的 audience.knows 沒換成人物 id 9 條線（quests.py:1127-1150 只換 who）；結局第二段 npc_desc 沒讀 15 個結局（quests.py:1071 的式子要求每一段前面都重寫一次 `npc_desc`）；選項的標籤掛到整條線 3 條（quests.py:45、1262-1268）。
- 查證時另外找到、原報告沒有的：fd_mara 第 3 點（薔薇驛 F4 交易棚，19–23 點，交易棚只開到 19 點）同樣永遠做不了，第 4 點與結局跟著拿不到（影響高，TIME）；bq_mara_3 的 o「加入大毯子」失敗沒有 complete，和 C7-004 同一種卡法（影響高，DEAD）。

編號｜判定｜影響｜根因代號｜證據｜最小的改法｜改哪裡

C7-001｜要使用者決定｜高｜LOC｜bq_mio 三點、bq_lenora 三點的 at 都是 where:npc；npc_mio 沒有 home 也沒有 haunts，不進城裡名單，約見面也不會站出來，開得了頭（傳訊）卻永遠做不了第 1 點。npc_lenora 有 home（b_crown_service）、沒有 haunts，只有約見面才當面得到，平常碰不到（部分成立）｜選一：甲、節點改成內海的地點（文件寫的樂園島、夜鶯 B3）；乙、給兩人固定出沒。建議甲：她們本來就是內海的人，不必發明實體的住處｜改資料
C7-002｜不是問題｜低｜—｜os_akani 開頭 19–3 可以傳訊談；節點 at 是 b_oldport_container_city，只比地點，不需要她在場，夜裡走得完。只有「當面談」在夜裡做不到｜不改｜—
C7-003｜確定是錯｜高｜DEAD｜nb_pudding_1 交涉有 fail，沒有立 nb_pudding_licensed、nb_pudding_hidden，節點照樣 done（quest/run.ts checkDraft）；nb_pudding_2.requires.flags_any 就是這兩個，永遠不成立，線卡在進行中，bq_pudding 也開不了｜拿掉這個選項的 fail，失敗可以一小時後再試｜改資料
C7-004｜確定是錯｜高｜DEAD｜bq_haruka_2 o「問她想要什麼」的 fail 沒有 complete，節點全部 done 又沒有 closed，線永遠在進行中；bq_mara_3 的「加入大毯子」fail 同樣｜失敗照文件改走另一個結局：補結局旗標與 complete｜改資料
C7-005｜確定是錯｜高｜DEAD｜bq_yuzu_3a、3b 各四個選項的 success 都有 complete，第 4 點永遠不出現，而第 4 點自己又沒有 complete；life_on、親密度 +4、貼文都拿不到。complete 是 quests.py:1631-1643 看到結局旗標就補的｜結局旗標改在第 4 點立（或工具只在後面沒有節點時才補 complete，第 4 點補完結）｜改資料＋匯入工具
C7-006｜確定是錯｜中｜DEAD｜bq_akari_3 o「遞一杯溫水」success.complete=quiet，第 4 點與 bq_akari_life_on 拿不到；關掉「口與吞嚥」時只剩這個選項。另外第 3 點本身現在根本做不了，見 C7-029｜結局旗標改名成一般旗標，結局留給第 4 點｜改資料＋匯入工具
C7-007｜確定是錯｜高｜DEAD｜bq_ray_2「跟雷上船」同時立 bq_ray_end_stay、bq_ray_end_brother，complete=brother；結局 stay 拿不到｜拆成兩個選項（在一起、只此一次），各立一個旗標｜改資料
C7-008｜確定是錯｜中｜DEAD｜ex_saku_1「拒絕」沒有 complete，ex_saku_2 要 ex_saku_signed 或 ex_saku_part，永遠不成立；線掛在進行中，開頭又有 flags_none ex_saku_refused，不會再開價｜拒絕補 complete，拿掉「過幾天再開一次價」｜改資料
C7-009｜確定是錯｜高｜TAG｜bq_yuzu.tags 有 contract_dom、bq_pudding.tags 有 tendency:服從、vl_moretti.tags 有 tendency:性別流動；nodes.ts availability 看線的標籤，關掉任一個整條不出現。vl_moretti_2b「多住一晚」要性別流動關掉才出現，等於永遠看不到。造成的地方：quests.py:1262-1268（「第 2、3 步另帶」對不上 ^第\s*(\d+)\s*步；「第 3 步多一個帶…的選項」對不上 :45 的寫法；第三個寫在同一段括號後面）｜工具認「第 N、M 步」與「帶…的選項」；三條線的 tags 拿掉那一個｜匯入工具
C7-010｜確定是錯｜中｜TAG｜列的 22 步，選項都沒有那個次要題材的 tags，也沒有 content_on 的替代選項；退化寫法只留在 design_note（quests.py:863 記 q11-degrade，沒有展開）。玩家關掉題材，那一步的文字照舊。每一步都有不進場景的選項，所以補了標籤線不會斷。bq_akari_3 屬實，只剩溫水一項｜先在揭開題材的選項補 tags（22 步）；替代文字之後再補｜改資料
C7-011｜確定是錯｜中｜IMP｜15 個結局都只有第一段 npc_desc（quests.py:1071 的 _NPCDESC）；文件 194、241、744、832、920、965、1280、1445、1486、1573、1659、1741、1878、1965、2009 行各有第二段。紅綃的白玉扣因此只在 nl_bq_hongxiao_button 出現｜式子的「`npc_desc`：」改成可省略；影響就是這 15 個結局｜匯入工具
C7-012｜確定是錯｜高｜RETRY｜成立的步驟：nb_lulu_2（潛進子網失敗，照立 nb_lulu_booked）、nb_pudding_2（修電源失敗照立完成旗標）、nb_nagi_1（兩個失敗都照立）、bq_mugi_1、nb_lulu_1（連「吃完派」成功也寫三天後重試）、bq_fengfeng_1、bq_haruka_1、bq_debbie_1、bq_norashin_1、bq_suzuran_3、bq_chihaya_1（「明天再談」）。這些步驟失敗後照樣往下走，線不會斷。ex_saku_1 相反：沒有 fail，一小時後就能再試，文字寫三天｜照 V-C5 的整體決定；不改引擎時，最小是刪掉「三天後再試」「明天再談」這幾個字｜說明
C7-013｜確定是錯｜中｜IMP｜16 個選項標籤都少一個「」」；quests.py:682 用 strip('「」') 把句尾的引號也剝掉。全包 21 個｜整個標籤被一對「」包住時才剝｜匯入工具
C7-014｜確定是錯｜中｜TXT｜13 處都在 text 或 summary 裡看得到；「露露的親密度 30 以上 −2」「追蹤度照 II 級的起算」「介面 13」引擎也沒有對應｜說明句移到【設計備註】，留故事的句子｜改資料
C7-015｜確定是錯｜中｜TXT｜ex_saku_1、ex_kajiwara_1、ex_kate_1 的 text 是「好處（主角得到）：①…代價（付出）：…」的條列｜改成她開口談條件的句子｜改資料
C7-016｜要使用者決定｜高｜REWARD｜三條線的選項只有 set_flags，沒有錢、人情、通行或減罰；全包只有 lore_secret_037、069 與 os_kajiwara、os_kate 的開頭讀 *_done，沒有別處讀 signed、part、owe、owed｜選一：甲、補現有的效果（凱特給 cred、朔與梶原給對應勢力的人情）；乙、文字改成沒有好處。建議甲：線的名字就是利益交換，付了代價要有東西｜改資料
C7-017｜說明要改｜低｜TXT｜ex_kajiwara、ex_kate 拒絕時立 refused 並 complete，開頭 flags_none 擋住｜刪掉「過幾天會再問」「下次還會問」｜說明
C7-018｜確定是錯｜中｜IMP｜nb_lulu_2.text 從括號中間開始、結尾多一個「）」；文件 1008 行的本文是「kind `check`。另一半不是被吞掉…」後接一段帶巢狀括號的註記｜文件那一段註記改成【設計備註】的寫法｜改資料
C7-019｜確定是錯｜中｜CRIT｜bq_viv_3「替她說」沒有 check，卻有 fail，必定成功｜補 check 誘惑 13（文件寫在引號標籤的冒號後面，移到選項括號裡）｜改資料
C7-020｜確定是錯｜中｜NOFX｜bq_akari_3「讓她先決定要不要」沒有 adult_scene，文字寫「進入同一個場景」｜補 `adult_scene` 同上，文字拿掉「進入同一個場景」｜改資料
C7-021｜確定是錯｜低｜REWARD｜nb_lulu_3「分期」success 與結局 reward 各給孤星連好感 +3；「知道就好」success 與結局各給親密度 +5｜選項裡的那一份拿掉｜改資料
C7-022｜要使用者決定｜中｜REWARD｜結局 claimed 的 reward 直接給主角現金 1800，summary 寫錢是露露收到、先付貸款｜選一：甲、留 1800，文字改成她分你一份；乙、拿掉這筆錢。建議甲，引擎不必動｜說明
C7-023｜確定是錯｜中｜LOC｜bq_sanmao.start 的 flags_any 含 fc_nora_end_moved，三點都固定在 b_hive_rooftop F1，文字也寫屋頂村｜有這個旗標時的三點改在月台市（或開頭不收這個旗標，改動最小）｜改資料
C7-024｜確定是錯｜中｜LOC｜bq_monroe_1 在 b_under_platform_market，第 2、3 點在 b_kabuki42_mid_north F1；夢露深夜也在 F1 顧店，kept 與 moved 都一樣｜第 1 點改成 b_kabuki42_mid_north F1｜改資料
C7-025｜確定是錯｜低｜LOC｜bq_shentang_1 在 b_crown_shore F3，第 2、3 點在 b_crown_plaza 街上，文字是同一間套房｜第 2、3 點改成 b_crown_shore F3｜改資料
C7-026｜確定是錯｜低｜LOC｜os_tachibana_1 在 b_sakuramachi_theater，橘靜全天在 b_crown_plaza F5；世界書 lore_npc_038 寫她住緋櫻塔 5F。劇場通 F5 剛好有「女僕公會宿舍」，所以玩家不一定覺得錯，但那不是她住的地方｜改成 b_crown_plaza F5｜改資料
C7-027｜確定是錯｜低｜LOC｜os_sumire_1 在中城段・北，那裡沒有潛艙店；npc_sumire 的 haunts 是中城段・南 F6（潛艙店）、F8｜at 改成 b_kabuki42_mid_south F6（全天開）｜改資料
C7-028｜確定是錯｜中｜TXT｜bq_mugi_2b 與 2a 文字相同（毯子鋪在水塔頂，地點是四號塔）；bq_mara_2b 連地點也相同。只有關掉「野外」的玩家看得到｜2b 另寫室內的一段｜改資料
C7-029｜確定是錯｜高｜TIME｜bq_akari_2、3（b_sakuramachi_senbon F1，劇場只開到 23 點）、bq_chihaya_2、3（劇場通 F4，女僕咖啡只開到 23 點）都要 23–3 點：店關著，location.facility 不會寫，這四點**永遠做不了**，兩條線卡在第 2 點，比原報告說的重。bq_akari_1、bq_chihaya_1 沒有時段，白天做得到；bq_lulu_2、3 是 19–3，黃金時段（19–23）店開著，做得到，這三處不成立｜四點的 at 拿掉 facility（或時段改成 19–23）｜改資料
C7-030｜確定是錯｜中｜LOC｜vl_moretti 由 df_lab_sanatorium 的 adjust 開；同一件事件的出院（sign、pay）已經 move 到 b_glass_shore_villas 街上，第 1 點卻在 F3 療養院，要自己走回去才「在病房醒來」｜第 1 點的開場改成「回診」｜改資料
C7-031｜確定是錯｜低｜LOC｜列的節點 at 都只有街區，同街區有對應的設施（旅館坡 F2、四號塔 F4／F5、東側 F1、別墅區 F2、中央廣場 F4）。站在街上就做得完，線不會斷｜補 facility，只補全天開的店；有營業時間的要先對時段，不然會變成 C7-029｜改資料
C7-032｜確定是錯｜低｜LOC｜os_hikaru_1a 在別墅區、1b 在劇場通 F13，天羽光的 haunts 沒有這兩處；做完一處線就 complete，另一處不會再出現｜只留一個節點，改在劇場通 F1（開到 23 點）並對好時段｜改資料
C7-033｜確定是錯｜低｜DEAD｜bq_akari_4「沒有去」要人站在地下二階才選得到｜第 4 點的 at 拿掉，兩個選項在哪裡都能選｜改資料
C7-034｜要使用者決定｜中｜LORE｜bq_rin 開頭收 fc_tokko_end_eighth_kasumi、_yours；fc_tokko 這兩個結局寫「凜離開特攻姬」，勸退的那一支寫「凜把通知書的碎片燒掉」。第 3 點碎片又在，nl_bq_rin_patrol 還叫她總長｜選一：甲、開頭只收 fc_tokko_end_rin；乙、第八代另寫文字。建議乙，只改第 1、3 點的幾句與兩則日子，不會讓走另外兩個結局的人失去這條線｜改資料
C7-035｜確定是錯｜低｜LORE｜lore_npc_052：她平常皮夾克裡就是那件舞廳留下的紅色亮片細肩帶；bq_enya_3 寫「她很久沒有碰過」、結局寫「藏在衣櫃的最底下」｜bq_enya_3 改成另一件舞衣（例：黑色的舞裙）｜改資料
C7-036｜確定是錯｜低｜LORE｜lore_npc_018：左手的**前臂**有燒傷；bq_dandelion_1 與結局 hand 寫手背。沒戴手套就看得到，所以要改的是線這一邊｜兩處改成「手套拉到手肘，露出前臂的燒傷」一類的寫法｜改資料
C7-037｜確定是錯｜低｜LORE｜lore_npc_072：用兩隻手和對方說話，是別人碰她隊員、她失去耐性時的動作；os_odette_1 寫成對自己人才有｜換一個動作｜改資料
C7-038｜確定是錯｜低｜LORE｜lore_secret_054：她「不確定九姑知不知道」；bq_hongxiao_3 寫「這件事九姑不知道」｜改成「我不知道九姑知不知道」｜改資料
C7-039｜確定是錯｜低｜LORE｜os_kate_1.text「第一次不看窗外的照片」；lore_npc_041 寫照片掛在辦公室牆上｜改成「牆上的照片」｜改資料
C7-040｜說明要改｜低｜GENDER｜bq_nana 結局 even 的 npc_desc 寫「不先叫『哥哥』」；lore_npc_026 寫她叫「哥哥」「姐姐」，女性主角也拿到同一句｜改成「不先叫哥哥姐姐」｜說明
C7-041｜說明要改｜低｜GENDER｜bq_rosa 結局 told 寫「她對主角不再叫『妹妹』」；lore_npc_051 是她管**會裡**的人叫妹妹，這條線裡沒叫過主角妹妹，主角是男性時更不通｜改成不分性別的稱呼｜說明
C7-042｜要使用者決定｜中｜LORE｜npc_mio、npc_lenora 沒有 age 欄，畫面寫 25（npcs/model.ts:912）｜併入 C9 的年齡一條；兩人屬於 AI 或半個 AI，建議顯示不明，並在世界書寫明外表成年｜改資料＋引擎
C7-043｜確定是錯｜中｜SIGN｜nl_bq_haruka_sleep、nl_bq_enya_lighter、nl_bq_penny_honest、nl_bq_penny_redlight 的 feed.who 是 passerby；later/feed.ts:47 會印成「某路人：今天六點下班，回家睡覺。」。恩雅那一則「火苗今天比較穩」可以當路人看，算輕；其他三則成立｜遙改成本人；潘妮兩則改成留言的原話｜改資料
C7-044｜確定是錯｜低｜SIGN｜列的 10 則 passerby 貼文以「路人拍到…」「路人看到…」開頭，畫面是「某路人：路人拍到…」｜刪掉句首的「路人」，改成自己的口氣｜改資料
C7-045｜確定是錯｜中｜IMP｜9 條線的 feed.audience.knows 是 fengfeng、debbie、sanmao、shentang、norashin、suzuran、rosa、camilla、greta；later/feed.ts:16-36 直接拿它查親密度，查不到人，貼文永遠看不到。nl_bq_amber_hair 是 npc_amber，對的｜quests.py bond_feed（:1127-1150）把 knows 也過一次 cx.names.npc｜匯入工具
C7-046｜確定是錯｜低｜SIGN｜bq_jo、bq_lian、bq_chihaya、bq_eliza、bq_fengfeng、bq_shentang 的 feed 掛在最後一個節點（quests.py:1650-1652），哪個結局都發；內容只對其中一個結局成立｜文字改成兩個結局都通的一句｜改資料
C7-047｜確定是錯｜低｜FLAG｜nl_bq_dolly_wall 只看 bq_dolly_life_on，結局 pink 寫「不再按貨來選顏色」之後仍會發「載糧食，指甲是黃色」｜requires 加 bq_dolly_end_polaroid｜改資料
C7-048｜確定是錯｜低｜SIGN｜bq_lian_2.text「發現帳平了」；第 1 點的三個選項有兩個沒有對完帳，日子也沒有補｜改成「帳本已經收好」｜改資料
C7-049｜確定是錯｜低｜SIGN｜bq_nana 結局 owe 的 npc_desc 寫「主角寫給她的欠條」；第 1 點的欠條是奈奈寫的｜改成「她自己寫的那張欠條」｜改資料
C7-050｜確定是錯｜低｜SIGN｜bq_shentang_1 有 fc_kunlun_end_freed 時說到第四十二行，第 3 點固定寫「那張四十一行的紙」｜第 3 點改成「那張紙」｜改資料
C7-051｜說明要改｜低｜CAST｜bq_mara_3、bq_sanmao_3 的 circles 只有主角與本人，選項寫和車隊成員、兩位野良一起｜文字寫成旁邊睡著一圈人、場景只有兩個人｜說明
C7-052｜確定是錯｜低｜REWARD｜nb_nagi_2 寫「客人給主角一份人情」，沒有效果；npc_nagi 的 haunts 沒有條件（引擎的出沒表也沒有條件欄），被辭退後仍每晚在鏡廳｜人情補 owed；「被鏡廳辭退」改成「被鏡廳記了一次警告」｜改資料
C7-053｜要使用者決定｜中｜REWARD｜vl_ezekiel_2 的「封口費」「出入紀錄」只立旗標；vl_ezekiel_paid、vl_ezekiel_proof 沒有別處讀，文字還印著「（數額沒寫）」｜選一：甲、封口費給一筆錢（建議照當地委託的水準），紀錄改成只有文字；乙、兩個都改成沒拿到。建議甲｜改資料
C7-054｜說明要改｜低｜TXT｜ex_saku_2「取消」之後節點 extra 有 complete，線結束｜刪掉「下一次見面她還是提案」｜說明
C7-055｜確定是錯｜低｜TXT｜bq_pudding_2 的選項「打完那局就好，不上樓下的床」，場景在樓上的房間｜改成「不上床」｜改資料
C7-056｜確定是錯｜低｜TXT｜bq_mio_2 她問「別人看到的是誰」，選項寫「只說出她看到的臉」｜改成「只說出你看到的臉」｜改資料
C7-057｜說明要改｜低｜TXT｜os_carmen_1 的「對方」指主角；「站完她整場最後一排」沒有條件，白天談也這樣寫。讀得懂，影響很小｜「對方的站姿」改成「你的站姿」｜說明
C7-058｜確定是錯｜中｜IMP｜列的 17 處都在，其中 bq_amber_2 的「由主角擺放她。」讀得懂，不算；其餘 16 處是半句（os_kate_1「單膝壓上床沿。」、ex_saku_1、vl_ezekiel_2 等）。quests.py:744-756 把場景標記拿掉，只留標記後面的補充說明當結果｜文件把結果寫成完整的一句放在標記前面；os_ 線 11 條逐句補｜改資料
C7-059｜要使用者決定｜低｜TXT｜人物線有 334 段玩家看得到的文字寫「主角」（其中 6 個是選項標籤），引擎不換成「你」（quest/prose.ts 只換 $pc 代號）；全包任務 484 段。和 C1～C6 的同類一起決定｜選一：甲、匯入時把「主角」換成「你」（全包一次，貼文、npc_desc、AI 用的說明除外）；乙、不改。建議甲，但 npc_desc 與近況是給 AI 與第三人稱用的，要留著；6 個標籤先手改｜匯入工具
C7-060｜確定是錯｜低｜TIME｜列的第一個節點都沒有 hours，談好之後白天去也做得完，文字寫今晚、打烊後｜不影響進度。要補 hours 時先查那間店開不開，不然會變成 C7-029｜改資料
C7-061｜不是問題｜低｜—｜bq_zero 開頭 23–3 可以傳訊談（本來就是貼在耳邊的頻道）；第 1 點沒有時段，白天在月台市站到她身邊、或她在隊上就做得完｜不改｜—
C7-062｜不是問題｜低｜—｜屬實：at 是街區的點只比地點（nodes.ts hereMatches），本人排在別處也能做。但文字自己寫她在場，前一步又是和她談好的，玩家只會覺得她來了｜不改｜—
C7-063｜不是問題｜低｜—｜fc_eden_end_heir 全包只有 os_baiwei 的條件提到，沒有人立；flags_any 裡另一個 fc_eden_end_freed 有人立，線開得了，玩家看不到差別｜可順手刪掉｜—
C7-064｜不是問題｜低｜—｜cp_mugi_left、cp_jo_sold、cp_cheng_exposed、cp_penny_sold、cp_ray_sold 沒有人立，放在 flags_none 沒有作用；bq_nana_ask、bq_amber_ask 立了沒有人讀，選項也沒有承諾什麼。和設計書不同而已｜不改｜—
C7-065｜說明要改｜低｜LOC｜nb_nagi_3 文字是員工房、at 是鏡廳 F1；nb_pudding_3 文字是緋夜祭的攤位、at 是 F2；bq_mara_3 寫車隊週四回來，沒有星期條件，任何一天都行｜文字改成大廳角落、店裡的攤位；刪掉「週四」｜說明
