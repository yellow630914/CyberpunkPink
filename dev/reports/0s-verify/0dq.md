# 0s 重驗 0dq（事件把人搬出要地）

自動產生（tests/real-ai/verify-0dq.test.ts；2026-12-10T09:22:43.475Z）。存檔 late-pleasure.json。繞過都標明（test.verify_*、g.launch、直接判輸）。

- AI：86 次呼叫、約 US$0.049、錯誤 0、拒絕 0

## 結論

- 1. 外海平台 si_rig_wind 趕上船（成功／失敗）後走、交易、搭車：✘
- 3. 搬走後再進同一處要地是新實例：✔
- 2. 其他四處要地事件（搬到街區能走能交易；t9 move site 只換層）：✘
- 4. 要地戰敗＋戰敗事件搬人，sites.thrown 只一份：✔

## 1. 外海平台 si_rig_wind「趕上船」

### 「趕上船」成功

- （別的事件 ev_st_glass_beach_waker/o1 先處理掉）
- 進要地：run st_platform/deck；活動 site；world.go 忙碌原因：你在外海平台裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。
- 第 1 次（（繞過）g.launch 直接開事件）：選項報告 event.close｜success｜趕上船（成功）。前往：遊艇碼頭。；HP 52→52（success）
- 選項之後的報告：event.close｜success｜趕上船（成功）。前往：遊艇碼頭。 ／ sites.thrown｜cleared｜你已經不在外海平台裡了。
- AI 正文（事件那一份）前 150 字：你在最後一刻跳上了船的跳板，腳底還踩著濕滑的鐵板，船身已經開始往外移。你回頭看了一眼岸上的人群，沒有人追過來，才鬆了口氣。沿著甲板走到船尾，海風吹散了身上的汗。船長在駕駛台裡朝你揮了揮手，示意你可以找地方坐下。你沿著指示牌走向船艙，穿過幾道狹窄的走廊，最後在舷窗邊停下來。窗外的港口燈火漸漸遠去，遊艇
- 人在 b_glass_shore_marina/-；run null；活動 []；外海平台實例剩 0 份；sites.thrown 1 份（你已經不在外海平台裡了。）
- 忙碌原因：world.go=null、commit:trade.checkout=null、commit:transit.taxi=null、commit:transit.board=null
- 走一步 (12,4)→(11,4)：applied；報告 grid.move
- 走一步 (11,4)→(12,4)：applied；報告 grid.move、world.arrive
- 走一步 (0,4)→(1,4)：applied；報告 grid.move
- 走路時走出了出口（人在 b_glass_shore_club_street/-），沿出口走回遊艇碼頭
- 走到渡輪站 F6：applied，人在 b_glass_shore_marina/F6
- 搭車 上車：applied；transit.board｜boarded｜你在玻璃岸遊艇碼頭站用現金買了單程票，進了月台。渡輪往舊港碼頭站。；正文：
- 等車：applied；transit.wait｜waited｜你在玻璃岸遊艇碼頭站的月台等了 30 分鐘，渡輪進站了，你上了車。；正文：
- 坐一站：applied；transit.stop｜stopped｜渡輪開到了冠冕區濱海站。；正文：
- 下車：applied；transit.alight｜alighted｜你在冠冕區濱海站下了車。坐了 1 站，花了 8（現金）。前往：濱海。；正文：車門滑開時，冷風從月台灌進來，帶著海邊特有的鹹味。你把現金遞給司機，從座位上站起來，腳步還有些發軟。車廂裡，桃樂絲·帕克靠著窗，目光落在手裡的書上，沒有抬頭。凌霄坐在另一頭，耳機掛在脖子上，像是沒注意到你下車。 月台的燈一盞一盞亮著，濱海站的招牌已經褪色，字跡有些模糊。你踏上月台，回頭看了一眼緩緩關
- 下車後人在 b_crown_shore/F1
- 計程車：applied；transit.taxi｜departed｜你叫了一輛浮空計程車往玻璃岸遊艇碼頭站，10 公里，車資 260（帳戶）。 ／ transit.taxi｜arrived｜你到了玻璃岸遊艇碼頭站。；正文：；人在 b_glass_shore_marina/F6
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_glass_shore_club_street（最近有店的街區）
- 走到 F4高級訂製店：applied
- 交易卡住：今天的清單上沒有巷口帆布高筒鞋。
- 結論：✘

## 3. 搬走後再進同一處要地

- 走回 F7：applied，人在 b_glass_shore_marina/F7
- 第一次的實例 m4；這一次 run st_platform/deck 實例 m10；外海平台實例 1 份（m10）；ext.sites.seq 1→2；守衛 {}
- 結論：✔

### 「趕上船」失敗

- （別的事件 ev_st_glass_beach_waker/o1 先處理掉）
- 進要地：run st_platform/deck；活動 site；world.go 忙碌原因：你在外海平台裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。
- 第 1 次（（繞過）g.launch 直接開事件）：選項報告 event.close｜fumble｜趕上船（大失敗）。生命：受了一點傷。前往：遊艇碼頭。；HP 52→46（fail）
- 選項之後的報告：event.close｜fumble｜趕上船（大失敗）。生命：受了一點傷。前往：遊艇碼頭。 ／ sites.thrown｜cleared｜你已經不在外海平台裡了。
- AI 正文（事件那一份）前 150 字：你追到碼頭邊時，船已經開始解纜，纜繩拖過木板，發出刺耳的摩擦聲。你甩開肩上的包，從濕滑的石階直衝下去，腳底在青苔上一滑，整個人失去平衡，膝蓋和手肘重重撞在鐵欄杆上。一陣刺痛從腿上竄起，掌心也擦破了皮，你咬住牙，沒有停下來。 船身已經離岸一截，甲板上有人朝你伸手，喊著什麼，風把聲音吹散了。你一瘸一拐地
- 人在 b_glass_shore_marina/-；run null；活動 []；外海平台實例剩 0 份；sites.thrown 1 份（你已經不在外海平台裡了。）
- 忙碌原因：world.go=null、commit:trade.checkout=null、commit:transit.taxi=null、commit:transit.board=null
- 走一步 (12,4)→(11,4)：applied；報告 grid.move
- 走一步 (11,4)→(12,4)：applied；報告 grid.move、world.arrive
- 走一步 (0,4)→(1,4)：applied；報告 grid.move
- 走路時走出了出口（人在 b_glass_shore_club_street/-），沿出口走回遊艇碼頭
- 走到渡輪站 F6：applied，人在 b_glass_shore_marina/F6
- 搭車 上車：applied；transit.board｜boarded｜你在玻璃岸遊艇碼頭站用現金買了單程票，進了月台。渡輪往舊港碼頭站。；正文：
- 等車：applied；transit.wait｜waited｜你在玻璃岸遊艇碼頭站的月台等了 30 分鐘，渡輪進站了，你上了車。；正文：
- 坐一站：applied；transit.stop｜stopped｜渡輪開到了冠冕區濱海站。；正文：
- 下車：applied；transit.alight｜alighted｜你在冠冕區濱海站下了車。坐了 1 站，花了 8（現金）。前往：濱海。；正文：車廂的廣播在你身後響起，報出「濱海站」三個字，聲音被濕冷的空氣壓得有些發悶。你站起身，隨著人流走向門邊。桃樂絲·帕克坐在靠窗的位置，低頭看著膝上的平板，沒有抬頭。凌霄站在車門旁，背靠著扶手，目光落在窗外漸漸變慢的街燈上。 車門滑開，海風從月台另一端灌進來，帶著鹹味和一點機油的氣息。你付過現金車資，把
- 下車後人在 b_crown_shore/F1
- 計程車：applied；transit.taxi｜departed｜你叫了一輛浮空計程車往玻璃岸遊艇碼頭站，10 公里，車資 260（帳戶）。 ／ transit.taxi｜arrived｜你到了玻璃岸遊艇碼頭站。；正文：；人在 b_glass_shore_marina/F6
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_glass_shore_club_street（最近有店的街區）
- 走到 F4高級訂製店：applied
- 交易卡住：今天的清單上沒有巷口帆布高筒鞋。
- 結論：✘

## 2. 其他要地事件的 move

### si_t9_inspection o2 成功（move site f5：只換層）

- 第 1 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜fumble｜裝成巡檢的外包工人（大失敗）。敵對值（緋櫻）：+2。前往：四號塔。；人在 b_hive_tower4/-；run null
- （別的事件 wa_curio_net/o1 先處理掉）
- （別的事件 wa_curio_net/o1 先處理掉）
- 第 2 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜fumble｜裝成巡檢的外包工人（大失敗）。敵對值（緋櫻）：+2。前往：四號塔。；人在 b_hive_tower4/-；run null
- 第 3 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜fumble｜裝成巡檢的外包工人（大失敗）。敵對值（緋櫻）：+2。前往：四號塔。；人在 b_hive_tower4/-；run null
- 第 4 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜fumble｜裝成巡檢的外包工人（大失敗）。敵對值（緋櫻）：+2。前往：四號塔。；人在 b_hive_tower4/-；run null
- 第 5 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜fumble｜裝成巡檢的外包工人（大失敗）。敵對值（緋櫻）：+2。前往：四號塔。；人在 b_hive_tower4/-；run null
- 第 6 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜fail｜裝成巡檢的外包工人（失敗）。敵對值（緋櫻）：+2。前往：四號塔。；人在 b_hive_tower4/-；run null
- 第 7 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜fail｜裝成巡檢的外包工人（失敗）。敵對值（緋櫻）：+2。前往：四號塔。；人在 b_hive_tower4/-；run null
- 第 8 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜critical｜裝成巡檢的外包工人（大成功）。；人在 b_kabuki42_lower/F9；run st_tower9/f5
- 報告：event.close｜critical｜裝成巡檢的外包工人（大成功）。 ／ sites.floor｜floor｜你到了九號塔的5F・機房。
- AI 正文前 150 字：第二十天一早，你把外包公司發的藍色連身工作服套上，胸前的識別證夾在口袋邊，上面的照片是前幾天在茶水間借同事的燈光拍的，勉強看得出是你。夾板上的巡檢表格印得一絲不苟，你在第一欄寫下今天的日期，字跡工整得像每天都在做這件事。 門口的警衛只瞄了你一眼，核對了派工單，點頭讓你進去。你沒有多說話，只說是來做例
- 活動 [site]；world.go=你在九號塔裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。；commit:trade.checkout=你在九號塔裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。
- 只換層：run 還在（floor f5）、活動 site 還在、sites.thrown 0 份
- 結論：✔

### si_t9_inspection o2 失敗（→ b_hive_tower4）

- 第 1 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜fumble｜裝成巡檢的外包工人（大失敗）。敵對值（緋櫻）：+2。前往：四號塔。；人在 b_hive_tower4/-；run null
- 報告：event.close｜fumble｜裝成巡檢的外包工人（大失敗）。敵對值（緋櫻）：+2。前往：四號塔。 ／ sites.thrown｜cleared｜你已經不在九號塔裡了。
- AI 正文前 150 字：你穿上那件借來的橘色背心，胸口別著偽造的巡檢證，在管線井口前站了一會兒，才抬手敲門。門內的人隔著鐵板問了兩句，你照著記熟的口令回答，聲音平穩，動作也沒有多餘的停頓。 要是只看流程，這一步本來該過去的。可你話說到一半，對方的視線落在你的鞋上，停了停。那是外包工人才會穿的軟底靴，和巡檢隊配發的硬頭靴不一
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_tower9 剩 0 份
- 走一步 (0,4)→(1,4)：applied；報告 grid.move
- 走一步 (1,4)→(2,4)：applied；報告 grid.move
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_hive_atrium（最近有店的街區）
- 走到 F2桃子屋蜂巢店：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 走到 F3糰糧與二手衣攤：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 走到 F4零件攤：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 走到 F5義體扭蛋攤：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 走到 F10天井家具行：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 結論：✘

### si_t9_inspection o3（→ b_hive_rooftop）

- 第 1 次：進 st_tower9/f1（繞過 g.launch）；選 o3 → event.close｜critical｜從屋頂撤（大成功）。前往：屋頂村。；人在 b_hive_rooftop/-；run null
- 報告：event.close｜critical｜從屋頂撤（大成功）。前往：屋頂村。 ／ sites.thrown｜cleared｜你已經不在九號塔裡了。
- AI 正文前 150 字：第二十天的傍晚，你沿著鐵梯從屋頂下來，腳底踩到生鏽的鐵板時發出一聲悶響。剛才那一段退路走得比預想中順，巡邏的人影還在另一側的天台上來回，沒有回頭看你。你貼著排水管的陰影移動，直到聽不見身後的腳步聲，才停下來喘了口氣。 風從高處吹下來，帶著晾衣繩上潮濕布料的味道。你沿著窄巷往北走，穿過幾片歪斜的鐵皮棚
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_tower9 剩 0 份
- 走一步 (6,8)→(6,7)：applied；報告 grid.move
- 走一步 (6,7)→(7,7)：applied；報告 grid.move
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_hive_atrium（最近有店的街區）
- 走到 F2桃子屋蜂巢店：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 走到 F3糰糧與二手衣攤：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 走到 F4零件攤：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 走到 F5義體扭蛋攤：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 走到 F10天井家具行：refused（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 結論：✘

### si_well_pump_flood o2 成功（→ b_under_platform_market）

- 第 1 次：進 st_well/low（繞過 g.launch）；選 o2 → event.close｜critical｜游過去（大成功）。前往：月台市。；人在 b_under_platform_market/-；run null
- 報告：event.close｜critical｜游過去（大成功）。前往：月台市。 ／ sites.thrown｜cleared｜你已經不在井裡了。
- AI 正文前 150 字：你把外套脫下來綁在腰上，踩進冰冷的水裡。河面比看起來寬，暗流一下一下拉著你的腿，你沒有停下來猶豫，把呼吸放慢，一臂一臂往對岸划。水很冷，衣服吸了水變得沉重，你只能盯著對岸那排燈火，不去想還剩多遠。 中段時一道暗流猛地推你往下游，你嗆了一口水，手指在滑溜的水草上抓了一把，才穩住身子。等你爬上淺灘，夜風
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_well 剩 0 份
- 走一步 (12,4)→(11,4)：applied；報告 grid.move
- 走一步 (11,4)→(12,4)：applied；報告 grid.move、world.arrive
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_under_platform_market（最近有店的街區）
- 走到 F1月台市集：applied
- 交易 s_under_platform_market_f1 買 fu_plant（300）：applied；trade.checkout｜deal｜在月台市集買了植物（真的） ×1；付了 300（現金晶片）。；正文：你在月台市集的攤位前停下，攤主是個背著工具袋的中年男人，正把一排盆栽往遮陽棚下挪。你挑中一盆葉片厚實、泥土還帶著濕氣的植物，葉尖沾著水珠，摸上去是真的涼和真的粗糙，和市集上那些只會發出綠色光點的假貨完全不同。攤主見你盯著看，咧嘴笑了笑，說這盆是從外環溫室收來的，活得比多數人都久。 你把它抱起來，花盆
- 結論：✔

### si_eden_scan o2 失敗（→ b_crown_garden）

- 第 1 次：進 st_paradise/f1（繞過 g.launch）；選 o2 → event.close｜success｜說出白槌的推薦人名字（成功）。；人在 b_kabuki42_lower/F9；run st_paradise/f1
- 第 2 次：進 st_paradise/f1（繞過 g.launch）；選 o2 → event.close｜fumble｜說出白槌的推薦人名字（大失敗）。前往：空中花園。；人在 b_crown_garden/-；run null
- 報告：event.close｜fumble｜說出白槌的推薦人名字（大失敗）。前往：空中花園。 ／ sites.thrown｜cleared｜你已經不在樂園裡了。
- AI 正文前 150 字：你話到嘴邊沒能收住，那個本該咽回去的名字就這樣滑了出來。說完你才察覺四周靜了一瞬，對面的人眉梢微微一動，像是把這句話記進了什麼地方。白槌的事你原本打算繞開，現在卻等於親手把線頭遞了出去。 懊惱還沒散去，你已經決定不在原地多留。那段對話就此打住，你轉身離開，腳下的路把你帶往空中花園。
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_paradise 剩 0 份
- 走一步 (6,8)→(6,7)：applied；報告 grid.move
- 走一步 (6,7)→(5,7)：applied；報告 grid.move
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_crown_plaza（最近有店的街區）
- 走到 F6企業大廳（一）：applied
- 交易卡住：今天的清單上沒有工裝連身服 M1。
- 結論：✘

### si_star_recruit o3（→ b_rustbelt_mech_graveyard）

- 第 1 次：進 st_starbase/camp（繞過 g.launch）；選 o3 → event.close｜o3｜說你走錯了。前往：機甲墳場。敵對值（星旗）：+2。；人在 b_rustbelt_mech_graveyard/-；run null
- 報告：event.close｜o3｜說你走錯了。前往：機甲墳場。敵對值（星旗）：+2。 ／ sites.thrown｜cleared｜你已經不在星旗前進基地裡了。
- AI 正文前 150 字：那人打量了你一眼，語氣平淡地說：「你走錯了。」你還沒來得及解釋，他已經側過身，朝另一條岔路抬了抬下巴。你順著那個方向走下去，腳下的水泥逐漸被鏽蝕的鋼板取代，兩側堆著剝落裝甲與扭曲的骨架，這裡就是機甲墳場。空氣裡有金屬和機油放久了的氣味，遠處偶爾傳來零件墜落的響聲。 那人沒有跟上來，只是站在岔口，看著
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_starbase 剩 0 份
- 走一步 (0,4)→(1,4)：applied；報告 grid.move
- 走一步 (1,4)→(2,4)：applied；報告 grid.move
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_rustbelt_factory_town（最近有店的街區）
- 走到 F8雜貨：applied
- 交易 s_rustbelt_factory_town_f8 買 drug_cotton（27）：applied；trade.checkout｜deal｜在雜貨買了止痛劑 ×1；付了 27（帳戶）。；正文：你走進街角那家雜貨店時，天已經暗了一半。貨架間的日光燈有一根在閃，嗡嗡地響。你在藥品那一排停下來，找到熟悉的那盒止痛劑，翻過來看了看保存期限，然後夾在手肘邊走到櫃台。店員沒抬頭，只把條碼對著掃描器晃了一下。你把手腕貼上感應點，帳戶那邊很快跳出扣款的提示，你瞥了一眼就收回視線。藥盒塞進外套口袋時，指尖
- 結論：✔

## 4. 要地戰敗＋戰敗事件把人搬走

- （別的事件 wa_curio_net/o1 先處理掉）
- （別的事件 wa_curio_net/o1 先處理掉）
- 第 2 次：躲失敗，打起來（meat）；run {"kind":"site","id":"st_tower9","map":"m3","entry":"force","floor":"f1","since":
- （繞過）這一場直接判輸，戰敗事件指定 df_police_patrol_car
- 結算：applied；battle.end｜lose｜和警備局巡查、家政課女僕打了 1 回合，戰敗。（繞過）直接判輸。 ／ defeat.pending｜defeat｜你在巡邏車的後座醒來，駕駛座上的女巡警正從後照鏡看你，她的搭檔坐在你旁邊，把你的現金晶片一枚一枚疊在你的大腿上。她們說今晚的業績還差一點。 ／ event.open｜open｜你在巡邏車的後座醒來，駕駛座上的女巡警正從後照鏡看你，她的搭檔坐在你旁邊，把你的現金晶片一枚一枚疊在你的大腿上。她們說今晚的業績還差一點。 他們把你的現金晶片擺
- 等待中的戰敗：df_police_patrol_car（playing／always）；選項 watch(灰)、skip(灰)、accept(灰)、retry、stage
- 戰敗事件視窗：df_police_patrol_car（give、haggle、body、sneak）；run 還在
- 選 give：event.choose｜chosen｜讓他們把晶片拿走。失去：現金 650。前往：暗巷。 ／ sites.thrown｜cleared｜你已經不在九號塔裡了。；人在 br_kabuki42_back_alley/-；run null；正文前 150 字：那枚晶片是你這二十天來一直藏在內襯裡的東西。對方站在巷口的燈下，伸手等你交出來。你沒有多說，把它遞過去，他們接過去，看也不看就塞進口袋。另一人壓著你的手腕，從你的外套裡抽走那一疊現金，動作利落，像做過很多次。 他們沒有傷你，也沒再多說一句。兩人轉身走進另一條街，腳步聲很快就被遠處的車流吞掉。你站在原
- （別的事件 df_police_patrol_car/double 先處理掉）
- 接受：defeat.accept｜accepted｜你接受了這個結果。這一趟的委託算失敗。；人在 br_kabuki42_back_alley/-
- 這一段全部報告：text.fill、event.close、battle.end、defeat.pending、event.open、text.fill、event.choose、sites.thrown、event.close、defeat.accept
- sites.thrown：全部 1 份（選項那一份後面 1、接受那一份後面 0）；活動 []
- 結論：✔

