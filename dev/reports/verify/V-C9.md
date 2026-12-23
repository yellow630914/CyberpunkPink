# V-C9 查證：C9.md（29 條）

- 每一條都從 engine/packs/base/pack.json 照 id 取資料，再對照 engine/src、ui/src；只讀不改，沒有跑遊戲、沒有重匯。
- 程式路徑省略 engine/src/features/；資料鍵值是 content.npc、content.lore_entry。「改資料」是改 docs/world/NPCS.md（人物、世界書）或 docs/content 的任務文件再重匯。
- 自己加的根因：`AGE`（沒寫年齡）、`LORE`（和世界書或任務對不上）、`KEY`（世界書關鍵字送不到或亂送）、`DUP`（同一個人兩筆）。
- 固定人物出沒的規則（npcs/model.ts:1019-1057）：haunts 沒有條件欄位；沒寫 home 就用第一個 haunts 的區當住處，所以有 haunts 的固定人物**開局就在城裡**，直到有 dead 旗標、該區名單把他移除，或存檔裡另外改過 haunts。
- 查證時另外找到：一之瀨雅臣的年齡文件本來就有（docs/content/QUESTS.md:3018「一之瀨雅臣（52）」），只是沒有進人物表。

編號｜判定｜影響｜根因代號｜證據｜最小的改法｜改哪裡
C9-001｜確定是錯｜高｜CAST｜df_exposed_guard_corps 的 cast a 是 npc_guard_captain（gender male，就是鐵板），masc 版寫「她說推的會員裡女粉很多」「由她親自出鏡」；成人場景 circles 有 $a｜cast a 改成 gen（female、公司親衛隊長），和同場 b、c 一樣｜改資料
C9-002｜確定是錯｜高｜AGE｜npc_ichinose_masaomi 沒有 age，畫面 25 歲，女兒詩織 24 歲｜填 52（QUESTS.md:3018 已寫）｜改資料
C9-003｜要使用者決定｜高｜AGE｜62 位沒有 age，npcs/model.ts:912 一律 25；TalkDialog.vue:202、RelationsDialog.vue:125、給 AI 的 npcs/ai.ts:126、頭像 npcs/subject.ts:55 都用它。兩張名單與建議年齡見下｜真人照下表填；AI 與身分不明的畫面與 AI 都寫「不明」（內部仍當成年）｜改資料＋引擎＋介面
C9-004｜確定是錯｜高｜LORE｜npc_rosa、npc_eunah 的 faction 是 sweetheart（甜心食品），職業卻是蜜糖會會長、少壯派的頭；蜜糖會是 honey（夢露、琥珀都是）｜兩位改成 honey（NPCS.md:116-117）｜改資料
C9-005｜確定是錯｜低｜LORE｜npc_xiaochu 的 note「蜜糖會琉璃宮的人偶」；琉璃宮是伊甸園的，fc_eden 1 是替伊甸園追她。職業沒寫，畫面只顯示身分類，note 不顯示給玩家｜改成「伊甸園琉璃宮的人偶」｜改資料
C9-006｜要使用者決定｜低｜GENDER｜npc_nova gender female；lore_npc_083 寫「2047 年轉換療程之後的樣子」「做完轉換療程」。同樣轉換過的伊萊莎、K 都是 trans_f。選項：甲、改 trans_f；乙、維持 female，刪掉世界書那兩句。建議甲，和另外兩位一致｜gender 改 trans_f｜改資料
C9-007｜確定是錯｜低｜TXT｜lore_npc_077 寫「三人的頻道」，成員列了潔絲、長鏡頭、三秒、一萬四位｜改「四人」｜改資料
C9-008｜確定是錯｜低｜GENDER｜lore_npc_065 只有「她是油罐車司機，公路與車廂是她的場子；她是男娘」用「她」，其餘與近況都用「他」｜這一句改「他」，「被叫她也被叫他，都不介意」留著｜改資料
C9-009｜確定是錯｜中｜LORE｜npc_headmaid 全天在劇場通 F4 白手套，職業「Homemaker 的人形」；lore_wild_032 說牠住牆外、沉溺 50 才揭露；rg_headmaid 裡千早說「不收不在櫻町的女僕」。沒過牆的玩家開局就看得到她｜拿掉 haunts、home、faction，只在 rg_headmaid 裡出現｜改資料
C9-010｜確定是錯｜中｜LORE｜（瑞）haunts 全天在刀巷 F5 黑診所「後巷」，沒有任何條件；沒寫 home，照規則算四十二番街的住戶，**開局就在那裡**，沒有別的東西擋。只有一點限制：診所只在黃金時段、深夜開門。rg_unfinished 2 卻說她被關在蜜腺試驗田。職業「被救出來的轉換中的人」也先說破｜拿掉 haunts（救出來時本來就會 roster_add 進名冊）｜改資料
C9-011｜確定是錯｜低｜LORE｜（小雛）haunts 全天在上城段 F1 琉璃宮正門；note 寫她已經跑了；fc_eden 1 送走她之後照樣在。全包沒有效果動 npc_xiaochu｜拿掉 haunts，只在任務裡出現｜改資料
C9-012｜確定是錯｜低｜LORE｜npc_mukuge 全天在社宅群 F1，fx_chihaya 2 接走或被橘靜帶走之後都不變；沒有效果動她｜拿掉 haunts｜改資料
C9-013｜確定是錯｜中｜KEY｜lore_npc_034、lore_secret_034 的 key 只有標題「緋櫻家：家規與繼承」，全包給玩家與 AI 的文字沒有這一串（只在設計備註出現），lore/answer.ts:66 比對不到，永遠不送｜key 加「緋櫻家」「家臣錄」「白子」「繼承」｜改資料
C9-014｜確定是錯｜中｜KEY｜沒有次關鍵字、又是日常用語的有八條：大家、您的、新刊、都可以、下一位、安可、初見、長官；沉溺 50 之後常會誤中。推翻的部分：絲、噓、暈已有 keysecondary（要同時提到流竄 AI、妖精、牆外才送）。每條平均約 290 字，擠掉的額度不大，問題是 AI 以為在講牠們｜這八條補同一組 keysecondary｜改資料
C9-015｜確定是錯｜中｜KEY｜大半推翻：燈、零、雷、九、霜、K、喬、澄、柚、宵、嵐、凪、菫、澪十四位全部有 keysecondary，「檯燈」「零件」單獨不會中。成立的是沒有次關鍵字的六個：布丁、兔子、一番、辣椒、熔爐、南門；熔爐在 36 段文字命中，送的卻是葛蕾塔｜「熔爐」「南門」「一番」「辣椒」從 key 拿掉，布丁、兔子補 keysecondary｜改資料
C9-016｜確定是錯｜中｜KEY｜只提短名、沒提全名的段數：黛比 52、千早 40、薇薇安 27、伊萊莎 27、久我 22、諾拉 18、恩雅 10；這些段落對不到 key。人在場時請求裡有全名，會送｜key 補兩個字以上的短名；遙、朔、光、凜這種單字不要補（光有 147 段誤中）｜改資料
C9-017｜確定是錯｜中｜TXT｜occupation 直接顯示（ui/src/lib/peopleView.ts:38、TalkDialog.vue:202）：槿、壁社團社長、瑞、女僕長、鐵板、森川、葵七位是寫手說明；森川「ミミ的中之人」是 rg_firstsight 要揭的事｜改成：女僕、同人社團的社長、轉換療程的病人（瑞、葵）、女僕、地下偶像的親衛隊長、主播｜改資料
C9-018｜確定是錯｜中｜TXT｜npc_guard_captain 名字「親衛隊長」，任務與 en_nm_pth_idol_1 都叫鐵板；公司那邊的 en_grd_captain 也叫親衛隊長｜name 改「鐵板」｜改資料
C9-019｜要使用者決定｜低｜DUP｜npc_headmaid（人形）與 npc_homemaker（流竄 AI 的殼）都叫「女僕長」，好感分開算。選項：甲、併成 npc_homemaker，rg_headmaid 的場景改用它；乙、留兩筆，人形只當場景用。建議甲，好感不會分兩份｜照建議併｜改資料
C9-020｜確定是錯｜中｜TXT｜lore_secret_003、017、034、059、067、070 都在：「（第 5 節…）」「文件不裁決誰對」「見 Min 的條目」「這份文件不寫死」「現在還沒有定，先保持神祕感」；會原文送給 AI，工坊也看得到｜刪掉節號與文件字樣；未定的寫成「沒有人知道」｜改資料
C9-021｜確定是錯｜低｜TXT｜「這個傾向只供 AI 寫他的反應，不開成人線」在 21 條，lore_npc_068 另有「奪的線的載體」，lore_npc_056 有「加註」。這句對 AI 有實際作用，不能只刪｜換成角色層面的說法，或移到不顯示的欄位｜改資料
C9-022｜確定是錯｜低｜TXT｜lore_wild_019「不是標籤的含義」；038 第三段結尾少句號；042「原名是「不明。有人說是專案代號 Endless」，那是…產品型錄上的名字」｜照原報告的寫法改三處｜改資料
C9-023｜確定是錯｜低｜TXT｜列出的 14 條確實同段交替用「牠」「她」；另外 lore_wild_012 也有一處｜統一用「牠」（002、024 的「她」指別人，不要動）｜改資料
C9-024｜確定是錯｜中｜LORE｜npc_camilla 清晨到下午在別墅區 F2，用本名與「伯爵夫人」；世界書寫「只在入夜之後出現」「我從不在白天出現」，白天身分是 lore_secret_061 的秘密｜拿掉白天那一筆 haunts｜改資料
C9-025｜說明要改｜低｜LORE｜久我上午與黃金時段、陸伯黃金時段的出沒，和世界書「一天」不同；露露全天顧店，世界書寫黃金時段交班。以出沒表為準｜世界書「一天」照出沒改三處｜改資料
C9-026｜確定是錯｜中｜LORE｜16 條逐一對過都成立：主條目沒有條件，卻已寫出要走完人物線才給的事。例：026 奈奈「偷偷和沈克的人見面」、031 柚「抵押品是他自己」、062 凪的連載、065 多莉「約拿接下他載來的人」、069 梶原「不出勤簿」、076 菫「希望姐姐被貞網局抓回來」｜主條目刪掉那幾句，留在 lore_secret_｜改資料
C9-027｜要使用者決定｜中｜TXT｜npc_life 16 則含「主角」，逐則確認，直接顯示給玩家。和 C7-059 同一個決定；建議一起換成「你」｜和 C7-059 一起，匯入時換｜匯入工具
C9-028｜不是問題｜低｜—｜艾格尼絲的出沒在玻璃岸，rg_absolve 2 的地點也掛在玻璃岸別墅區；結局只說「調離平台」，沒說離開玻璃岸，玩家看不出矛盾｜不用改｜—
C9-029｜確定是錯｜低｜TXT｜nl_bq_amber_hair 名稱「放下來的頭髮」，內容是把頭髮綁起來｜名稱改「綁起來的頭髮」｜改資料

## 沒有年齡的 62 位

### 名單一：真人，該填（14 位）

「文件已有」的兩位照填就好；其餘 12 位是建議，請使用者定。

- npc_ichinose_masaomi 一之瀨雅臣：**52**。文件已有（QUESTS.md:3018）。
- npc_shirayuri 白百合：**33**。資料已有（敵人 en_nm_fc_suppress_1 的描述「三十三歲」）。
- npc_crow 老鴉：**68**。敵人描述是「瘦小的老人」。
- npc_maid_gold 金章女僕：**38**。公會最高一階，圍裙上有一排年資的星，應該比千早（31）資深。
- npc_mukuge 槿：**26**。在家政課做過幾年，離開後從銅章重新開始。
- npc_guard_captain 鐵板：**36**。帶一隊人的老應援，穿工地的裝備。
- npc_wall_circle_boss 壁社團社長：**35**。手上有 K（31）用舊筆名畫的絕版本，入行要更早。
- npc_xiaoling 小鈴：**22**。跑屋頂的信差，任務寫明是成年女子。
- npc_rui 瑞：**24**。獨立的年輕成年人，之後當改造師助手。
- npc_aoi 葵：**27**。自己決定做轉換療程的成年人。
- npc_agnes 艾格尼絲：**32**。隨軍修女，資歷夠久才被派上平台。
- npc_lingxiao 凌霄：**29**。崑崙的師姐，比同門年長，比沈棠（34）年輕。
- npc_morikawa 森川：**28**。演ミミ演到要被公司換掉的主播。
- npc_tielan 鐵蘭：**31**。這一季的熔爐冠軍，贏得過人的年紀，比葛蕾塔（40）年輕。

### 名單二：AI 或身分刻意不明，該顯示「不明」（48 位）

- 面具下不明（2）：npc_rabbit 兔子、npc_kitsune 狐面。
- AI 或構裝（4）：npc_peachy_7 桃桃七號、npc_lenora 蕾諾拉（沒有身體，形象三十歲上下）、npc_mio 澪（形象二十歲出頭）、npc_headmaid 女僕長的人形。
- 流竄 AI 的殼（42）：npc_hearthside、npc_mentor、npc_cling、npc_rival、npc_unison、npc_oath、npc_tether、npc_threshold、npc_sovereign、npc_comply、npc_abstain、npc_signet、npc_lens、npc_spotlight、npc_murmur、npc_dose、npc_roam、npc_fanworks、npc_treat、npc_reach、npc_curio、npc_wildcard、npc_morph、npc_fluid、npc_contour、npc_unit、npc_servo、npc_persona、npc_triage、npc_zenith、npc_absolve、npc_homemaker、npc_encore、npc_lounge、npc_outlaw、npc_avatar、npc_paladin、npc_purify、npc_sentinel、npc_veteran、npc_atelier、npc_endless。
- 做法：人物資料加一個「年齡不明」的欄位；內部仍當 25 歲的成年人，畫面兩處、給 AI 的「年齡」、頭像說明改讀這個欄位，寫「不明（成年的樣子）」。
