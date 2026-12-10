# 0s 重驗 0dq（事件把人搬出要地）

自動產生（tests/real-ai/verify-0dq.test.ts；2026-12-10T09:34:54.883Z）。存檔 late-pleasure.json。繞過都標明（test.verify_*、g.launch、直接判輸）。

- AI：91 次呼叫、約 US$0.055、錯誤 0、拒絕 0

## 結論

- 1. 外海平台 si_rig_wind 趕上船（成功／失敗）後走、交易、搭車：✔
- 3. 搬走後再進同一處要地是新實例：✔
- 2. 其他四處要地事件（搬到街區能走能交易；t9 move site 只換層）：✔
- 4. 要地戰敗＋戰敗事件搬人，sites.thrown 只一份：✔

## 1. 外海平台 si_rig_wind「趕上船」

### 「趕上船」成功

- （別的事件 ev_st_glass_beach_waker/o1 先處理掉）
- 進要地：run st_platform/deck；活動 site；world.go 忙碌原因：你在外海平台裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。
- 第 1 次（（繞過）g.launch 直接開事件）：選項報告 event.close｜success｜趕上船（成功）。前往：遊艇碼頭。；HP 52→52（success）
- 選項之後的報告：event.close｜success｜趕上船（成功）。前往：遊艇碼頭。 ／ sites.thrown｜cleared｜你已經不在外海平台裡了。
- AI 正文（事件那一份）前 150 字：你追到岸邊時，纜繩已經鬆了一半，船身貼著碼頭晃。你沒有多想，抓住欄杆翻了上去，膝蓋撞在甲板邊緣，痛得眼前一黑，等緩過來，船已經離岸。 船上的人只看了你一眼，沒有人問話。你扶著濕滑的欄杆站起來，海風把頭髮吹到臉上，你撥開，回頭望了一眼越來越小的岸線。剛才那段路跑得太急，喉嚨裡還有血腥味，但至少人已經在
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
- 下車：applied；transit.alight｜alighted｜你在冠冕區濱海站下了車。坐了 1 站，花了 8（現金）。前往：濱海。；正文：列車減速時，廣播的女聲報出站名，你才發現差點坐過頭。你把手從扶杆上收回來，拉了拉外套的袖口，跟著前面幾個人往車門移動。 車廂裡的人不多。靠窗那排，桃樂絲·帕克低著頭看膝上的終端，指尖一頁一頁地滑過去，沒有抬頭。斜對面的凌霄靠著椅背閉著眼，耳機線垂在胸前，呼吸平穩，像是睡著了。你們之間隔著幾排座位，誰
- 下車後人在 b_crown_shore/F1
- 計程車：applied；transit.taxi｜departed｜你叫了一輛浮空計程車往玻璃岸遊艇碼頭站，10 公里，車資 260（帳戶）。 ／ transit.taxi｜arrived｜你到了玻璃岸遊艇碼頭站。；正文：；人在 b_glass_shore_marina/F6
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_glass_shore_club_street（最近有店的街區）
- 走到 F4高級訂製店：applied
- 交易 s_glass_shore_club_street_f4 買 acc_inari_charm（84）：applied；trade.checkout｜deal｜在高級訂製店買了稻荷的御守 ×1；付了 84（帳戶）。；正文：你走進那間高級訂製店時，店裡很安靜，玻璃櫃裡的織物在燈下泛著柔光。店員朝你點頭，沒有多問。你在櫃檯角落看見一只小小的紅布御守，上面用金線繡著稻荷的字樣，便拿了起來仔細端詳。 結帳時，店員把御守用薄紙包好，遞還給你。你在終端前輕觸帳戶，扣款的提示亮了一下便隱去。你把御守收進外套內袋，指尖碰到那層布料，
- 結論：✔

## 3. 搬走後再進同一處要地

- 走回 F7：applied，人在 b_glass_shore_marina/F7
- 第一次的實例 m4；這一次 run st_platform/deck 實例 m10；外海平台實例 1 份（m10）；ext.sites.seq 1→2；守衛 {}
- 結論：✔

### 「趕上船」失敗

- （別的事件 ev_st_glass_beach_waker/o1 先處理掉）
- 進要地：run st_platform/deck；活動 site；world.go 忙碌原因：你在外海平台裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。
- 第 1 次（（繞過）g.launch 直接開事件）：選項報告 event.close｜fumble｜趕上船（大失敗）。生命：受了一點傷。前往：遊艇碼頭。；HP 52→46（fail）
- 選項之後的報告：event.close｜fumble｜趕上船（大失敗）。生命：受了一點傷。前往：遊艇碼頭。 ／ sites.thrown｜cleared｜你已經不在外海平台裡了。
- AI 正文（事件那一份）前 150 字：你衝下坡道的時候，鞋底在潮濕的石階上打滑，膝蓋重重磕在欄杆邊。船的汽笛已經響了第二聲，纜繩正一圈圈被收上去。你咬著牙往前撲，手掌擦過粗糙的木板，掌心立刻火辣辣地疼，腳踝也扭了一下，痛得你差點停下來。 可你還是抓住了船側垂下的扶手，半個身子掛在船舷邊，被身後的人拉了一把才翻進甲板。喘氣聲、海風聲和引擎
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
- 下車：applied；transit.alight｜alighted｜你在冠冕區濱海站下了車。坐了 1 站，花了 8（現金）。前往：濱海。；正文：你在冠冕區的濱海站下了車。車門在身後合上，電車繼續往前開，聲音越來越遠。車廂裡還剩幾個乘客，桃樂絲·帕克靠著窗戶打盹，凌霄低頭看著手裡的東西，沒有人朝你這邊看。你付的車資是現金，錢從口袋裡出去的那一下，你才想起這趟車其實不必坐。 站台上的風帶著海味，鹹而潮，混著附近修船廠飄來的機油味。你把外套領子拉
- 下車後人在 b_crown_shore/F1
- 計程車：applied；transit.taxi｜departed｜你叫了一輛浮空計程車往玻璃岸遊艇碼頭站，10 公里，車資 260（帳戶）。 ／ transit.taxi｜arrived｜你到了玻璃岸遊艇碼頭站。；正文：；人在 b_glass_shore_marina/F6
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_glass_shore_club_street（最近有店的街區）
- 走到 F4高級訂製店：applied
- 交易 s_glass_shore_club_street_f4 買 acc_inari_charm（84）：applied；trade.checkout｜deal｜在高級訂製店買了稻荷的御守 ×1；付了 84（帳戶）。；正文：第二十一天的午後，你走進那間高級訂製店。店裡燈光偏暖，櫃檯後的店員見你進來，只點了點頭，沒有多問。你在陳列架前停下，目光落在一只小巧的布製御守上，上面繡著稻荷的字樣，針腳細緻，不像量產的東西。你拿起來翻看了一會兒，才走到櫃檯。店員替你包好，你把手機靠向付款機，帳戶裡的款項無聲地轉了出去。收據在螢幕上
- 結論：✔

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
- AI 正文前 150 字：第二十天的清晨，你把外包公司的工作證別在胸前，換上灰藍色的巡檢制服，袖口還留著前一位同事的汗味。你在走廊盡頭對著玻璃反光整理了一下領子，確認表情像每天照例來做例行檢查的人，不多看一眼，也不少看一眼。門口的警衛只抬頭掃了你的證件一下，就在簿子上打了勾，連話都沒說。你走過配電室的鐵門，腳步保持和平常一樣
- 活動 [site]；world.go=你在九號塔裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。；commit:trade.checkout=你在九號塔裡：只能做這裡的事（走、打、這裡的事件）；要出去就走到入口。
- 只換層：run 還在（floor f5）、活動 site 還在、sites.thrown 0 份
- 結論：✔

### si_t9_inspection o2 失敗（→ b_hive_tower4）

- 第 1 次：進 st_tower9/f1（繞過 g.launch）；選 o2 → event.close｜fumble｜裝成巡檢的外包工人（大失敗）。敵對值（緋櫻）：+2。前往：四號塔。；人在 b_hive_tower4/-；run null
- 報告：event.close｜fumble｜裝成巡檢的外包工人（大失敗）。敵對值（緋櫻）：+2。前往：四號塔。 ／ sites.thrown｜cleared｜你已經不在九號塔裡了。
- AI 正文前 150 字：你套上那件印著巡檢字樣的背心，把工牌別在胸前，自以為模樣已經夠像。走進走廊時，你刻意放慢腳步，學著那些例行巡視的人，目光掃過每一扇門和每一個監視器。 可是在第二道閘口，守衛多看了你一眼。你回答他的問題時慢了半拍，話說得太順，反而露了底。那一瞬間，你注意到角落裡的緋櫻停下了手上的動作。她沒有開口，只是
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_tower9 剩 0 份
- 走一步 (0,4)→(1,4)：applied；報告 grid.move
- 走一步 (1,4)→(2,4)：applied；報告 grid.move
- 交易前忙碌原因：（沒有）
- （街區開頭的任務相遇 fc_sweetheart 跳出來，選「現在不管」）
- 沿出口走到 b_hive_atrium（最近有店的街區）
- 走到 F2桃子屋蜂巢店：applied
- 交易 s_hive_atrium_f2 買 drug_black_coffee（16）：applied；trade.checkout｜deal｜在桃子屋蜂巢店買了提神錠 ×1；付了 16（帳戶）。；正文：第二十天的傍晚，你走進桃子屋的蜂巢店。店裡是一格格疊起來的小櫃，燈是淡淡的橘色，空氣裡有股甜甜的合成果香。你在貨架間繞了一圈，停在標著「提神」的那一格，拿下一盒薄薄的錠劑，盒面上印著一顆歪歪的桃子。 櫃台的店員抬頭看了你一眼，用指尖在終端上點了幾下。你把手腕貼上感應片，帳戶那邊輕輕震了一下，像有人在
- 結論：✔

### si_t9_inspection o3（→ b_hive_rooftop）

- 第 1 次：進 st_tower9/f1（繞過 g.launch）；選 o3 → event.close｜critical｜從屋頂撤（大成功）。前往：屋頂村。；人在 b_hive_rooftop/-；run null
- 報告：event.close｜critical｜從屋頂撤（大成功）。前往：屋頂村。 ／ sites.thrown｜cleared｜你已經不在九號塔裡了。
- AI 正文前 150 字：你是在第二十天的傍晚從屋頂離開的。身後的鐵門還在晃，你把最後一截繩索甩過欄杆，沒有回頭看下面的巷子，順著排水管滑到二樓的平台，腳落地時幾乎沒有聲音。風從西邊吹來，帶著煤煙和晾在外頭的濕衣服味。你貼著牆走了幾步，確定沒有人跟上來，才鬆開一直繃著的肩膀。 穿過兩條窄巷，天色已經暗到只剩屋簷下的燈泡還亮著
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_tower9 剩 0 份
- 走一步 (6,8)→(6,7)：applied；報告 grid.move
- 走一步 (6,7)→(7,7)：applied；報告 grid.move
- 交易前忙碌原因：（沒有）
- （街區開頭的任務相遇 fc_sweetheart 跳出來，選「現在不管」）
- 沿出口走到 b_hive_atrium（最近有店的街區）
- 走到 F2桃子屋蜂巢店：applied
- 交易 s_hive_atrium_f2 買 drug_black_coffee（16）：applied；trade.checkout｜deal｜在桃子屋蜂巢店買了提神錠 ×1；付了 16（帳戶）。；正文：第二十天的傍晚，你推開桃子屋蜂巢店的玻璃門，冷氣直接撲在臉上。貨架間的燈管嗡嗡地響，收銀台後的店員抬了抬眼，沒說話，又低頭看回螢幕。你繞過兩排泡麵，在最底層的架子上找到那盒提神錠，包裝上的字有些褪色，但還認得出來。拿起來時指尖微涼，你想起這幾天睡得太少，眼皮一直往下墜。 走到收銀台，你把盒子放上去，
- 結論：✔

### si_well_pump_flood o2 成功（→ b_under_platform_market）

- 第 1 次：進 st_well/low（繞過 g.launch）；選 o2 → event.close｜critical｜游過去（大成功）。前往：月台市。；人在 b_under_platform_market/-；run null
- 報告：event.close｜critical｜游過去（大成功）。前往：月台市。 ／ sites.thrown｜cleared｜你已經不在井裡了。
- AI 正文前 150 字：你脫下外套捲起來綁在背上，踩進水裡的時候，冷意一下子爬到膝蓋。水流比看起來急，你沒有猶豫，順著它的方向划開。 前半段最吃力。水面上有碎浪拍過來，嗆進鼻腔的水又鹹又澀，你每划三下就要換一次氣。可是你的手腳很穩，節奏一直沒亂，像是身體早就知道該怎麼做。游到中段，你回頭看了一眼來時的岸邊，那邊的燈已經小得
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_well 剩 0 份
- 走一步 (12,4)→(11,4)：applied；報告 grid.move
- 走一步 (11,4)→(12,4)：applied；報告 grid.move、world.arrive
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_under_platform_market（最近有店的街區）
- 走到 F1月台市集：applied
- 交易 s_under_platform_market_f1 買 fu_plant（300）：applied；trade.checkout｜deal｜在月台市集買了植物（真的） ×1；付了 300（現金晶片）。；正文：攤位夾在月台的柱子之間，棚布被列車風吹得一下一下地鼓起來。你走近時，攤主正把一排空瓶子往角落推，抬頭看了你一眼，沒說話，只用下巴朝桌上那盆東西點了點。 那是一株植物。葉子是真的綠，邊緣有細細的鋸齒，葉面上還沾著一點水珠，在燈下反著光。你湊近聞了聞，有泥土和一點青澀的味道，和市集裡到處飄著的機油與熱塑
- 結論：✔

### si_eden_scan o2 失敗（→ b_crown_garden）

- 第 1 次：進 st_paradise/f1（繞過 g.launch）；選 o2 → event.close｜success｜說出白槌的推薦人名字（成功）。；人在 b_kabuki42_lower/F9；run st_paradise/f1
- 第 2 次：進 st_paradise/f1（繞過 g.launch）；選 o2 → event.close｜fumble｜說出白槌的推薦人名字（大失敗）。前往：空中花園。；人在 b_crown_garden/-；run null
- 報告：event.close｜fumble｜說出白槌的推薦人名字（大失敗）。前往：空中花園。 ／ sites.thrown｜cleared｜你已經不在樂園裡了。
- AI 正文前 150 字：你把那個名字說了出口，話才離開嘴唇就知道不對。音節在舌尖打了結，聲音比你預想的響，周圍幾道視線同時轉過來。白槌的眉頭皺了一下，沒有立刻開口，那種沉默比責問更讓人難受。你想補救，卻只擠出半句辯解，連自己都聽得出來有多牽強。 房間裡的空氣一下子變得很薄。有人把杯子放回桌面，發出一聲輕響。你知道這場談話已
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_paradise 剩 0 份
- 走一步 (6,8)→(6,7)：applied；報告 grid.move
- 走一步 (6,7)→(5,7)：applied；報告 grid.move
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_crown_plaza（最近有店的街區）
- 走到 F6企業大廳（一）：applied
- 交易 s_crown_plaza_f6 買 wpn_m1_issue_pistol（417）：applied；trade.checkout｜deal｜在企業大廳（一）買了M1 制式手槍 ×1；付了 417（帳戶）。；正文：第二十一天，企業大廳（一）的人比你預期的少。冷氣開得很低，地磚映著頭頂的燈，櫃台後的店員只抬了一下眼，就把一本薄薄的登記簿推到你面前。凌霄站在不遠的立柱旁，手裡轉著一罐喝到一半的飲料，目光落在別處，像是只是順路經過。你沒有問他要不要一起看，他也沒有開口。 櫃台上擺著一把M1制式手槍，槍身的烤漆在燈下
- 結論：✔

### si_star_recruit o3（→ b_rustbelt_mech_graveyard）

- 第 1 次：進 st_starbase/camp（繞過 g.launch）；選 o3 → event.close｜o3｜說你走錯了。前往：機甲墳場。敵對值（星旗）：+2。；人在 b_rustbelt_mech_graveyard/-；run null
- 報告：event.close｜o3｜說你走錯了。前往：機甲墳場。敵對值（星旗）：+2。 ／ sites.thrown｜cleared｜你已經不在星旗前進基地裡了。
- AI 正文前 150 字：第二十天的傍晚，你在街口被人攔下。攔你的是個提著油燈的老人，他看了看你的鞋，又看了看你身後的路，搖頭說：「你走錯了。」你想說自己照著地圖走，話還沒出口，他已經抬手指向另一條巷子，說那才是通往城外的路。你順著他的手指看過去，巷子深處隱約有鐵鏽與機油的味道飄出來，心裡一沉，知道自己這一路都繞進了不該去的
- 活動 []；world.go=null；commit:trade.checkout=null
- sites.thrown 1 份；實例 st_starbase 剩 0 份
- 走一步 (0,4)→(1,4)：applied；報告 grid.move
- 走一步 (1,4)→(2,4)：applied；報告 grid.move
- 交易前忙碌原因：（沒有）
- 沿出口走到 b_rustbelt_factory_town（最近有店的街區）
- 走到 F8雜貨：applied
- 交易 s_rustbelt_factory_town_f8 買 drug_cotton（27）：applied；trade.checkout｜deal｜在雜貨買了止痛劑 ×1；付了 27（帳戶）。；正文：第二十天傍晚，你推開雜貨店的玻璃門，冷氣撲在臉上。貨架間的日光燈有一管在閃，你沒多看，直接走向角落那排藥品。手指在包裝盒之間停了一下，最後抽出一盒止痛劑，翻到背面看了看劑量，確認沒拿錯。 結帳時，店員低頭掃了條碼，螢幕跳出金額。你把手腕貼上感應器，帳戶那頭很快傳來確認的震動。收據從機器裡吐出來，你順
- 結論：✔

## 4. 要地戰敗＋戰敗事件把人搬走

- （別的事件 wa_curio_net/o1 先處理掉）
- （別的事件 wa_curio_net/o1 先處理掉）
- 第 2 次：躲失敗，打起來（meat）；run {"kind":"site","id":"st_tower9","map":"m3","entry":"force","floor":"f1","since":
- （繞過）這一場直接判輸，戰敗事件指定 df_police_patrol_car
- 結算：applied；battle.end｜lose｜和警備局巡查、家政課女僕打了 1 回合，戰敗。（繞過）直接判輸。 ／ defeat.pending｜defeat｜你在巡邏車的後座醒來，駕駛座上的女巡警正從後照鏡看你，她的搭檔坐在你旁邊，把你的現金晶片一枚一枚疊在你的大腿上。她們說今晚的業績還差一點。 ／ event.open｜open｜你在巡邏車的後座醒來，駕駛座上的女巡警正從後照鏡看你，她的搭檔坐在你旁邊，把你的現金晶片一枚一枚疊在你的大腿上。她們說今晚的業績還差一點。 他們把你的現金晶片擺
- 等待中的戰敗：df_police_patrol_car（playing／always）；選項 watch(灰)、skip(灰)、accept(灰)、retry、stage
- 戰敗事件視窗：df_police_patrol_car（give、haggle、body、sneak）；run 還在
- 選 give：event.choose｜chosen｜讓他們把晶片拿走。失去：現金 650。前往：暗巷。 ／ sites.thrown｜cleared｜你已經不在九號塔裡了。；人在 br_kabuki42_back_alley/-；run null；正文前 150 字：你把手從外套內袋抽出來，攤開掌心，讓那個人看清楚你沒有藏武器。他們之中個子較高的那個朝同伴點了點頭，伸手從你口袋裡取走了那枚晶片。動作很乾脆，沒有多說一句話。 另一個人則在你面前晃了晃終端，螢幕上的數字跳動了幾下，最後停在一個你早就預料到的數字上。現金被劃走了六百五十，你的帳戶餘額頓時薄得像一張紙。
- （別的事件 df_police_patrol_car/double 先處理掉）
- 接受：defeat.accept｜accepted｜你接受了這個結果。這一趟的委託算失敗。；人在 br_kabuki42_back_alley/-
- 這一段全部報告：text.fill、event.close、battle.end、defeat.pending、event.open、text.fill、event.choose、sites.thrown、event.close、defeat.accept
- sites.thrown：全部 1 份（選項那一份後面 1、接受那一份後面 0）；活動 []
- 結論：✔

