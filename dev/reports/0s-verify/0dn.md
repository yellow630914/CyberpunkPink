# 0s 重驗 0dn

自動產生（tests/real-ai/verify-0dn.test.ts；2026-12-10T09:03:36.888Z）。開線、設旗標、入隊是標明的繞過（test.verify_*）；有沒有橋、甲板用建角草稿控制。

- AI：68 次呼叫、約 US$0.055、錯誤 0

## 結論（手寫）

- 第 1、3、4、5、6 點 ✔。第 2 點：建角第 6 步明寫「不要橋」（`bridge: null`）時 ✔；**照 `flow.draftFor` 的建議配置（草稿裡沒有 `bridge` 這一欄）時 ✘**：lewd 在建角時補上預設的橋參數，`has_bridge` 是真的，④ 只看得到「下去打」，看不到「在旁邊看」。工單第八節說「照建議配置建角是沒有橋」，這在引擎裡不成立（出身的 `suggested` 沒寫 `bridge`；`suggestedKit` 只在 `sg.bridge !== undefined` 時才改草稿的橋）。這種主角走的是第 1 點的路（中間人帶潛），所以玩起來不會卡住；要不要讓建議配置等於「沒有橋」，請總指揮決定。
- ④a 戰鬥裡：帶潛的主角拿到借來的甲板（等級 1、防火牆 10、`cs_starter_pistol_1` 和 `cs_support_window_1`）；打完以後 `has_deck` 仍然是 false。
- 附帶發現：
  - hive 照建議配置建角，戰鬥裡自己甲板的構裝是空的（建議裝備裡的 `cs_support_hotline_1` 沒有裝上），連 6 回合沒有攻擊可用，最後只能拔線。nomad 帶潛時也卡住，拔線收場，原因還沒查。
  - ④ 選「下去打」那一則（`quest.node`），AI 寫的正文已經是潛下去、在子網裡走（等於先寫了 ④a 的內容）。有兩局還替中間人編了名字（nomad「任大勇」、pleasure 的另一局「加藤雅人」），因為 ④ 的文字只寫「中間人」，沒有寫名字。
- 沒驗到：④a 戰鬥中的護甲數值、RAM 數字（unit 上只看到 `ext.deck`、`ext.net`）；潛艙店照舊要租；⑤、⑥ 照常、⑥ 完成整條線；有甲板的出身只做了 hive（沒做老港、櫻、地下層）；甲板是潛艙店租來時的 org_under ③。

## 判定

- 1（pleasure）：✔ ④ 選項只有下去打：true；④a 開得了、不灰：true；開戰：true；開戰那一則有「帶你潛」：true；打完 win、deck_grade 0、has_deck false；中間人 fx_monroe
- 1（corp）：✔ ④ 選項只有下去打：true；④a 開得了、不灰：true；開戰：true；開戰那一則有「帶你潛」：true；打完 win、deck_grade 0、has_deck false；中間人 fx_alian
- 1（nomad）：✔ ④ 選項只有下去打：true；④a 開得了、不灰：true；開戰：true；開戰那一則有「帶你潛」：true；打完 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 7 回合））、deck_grade 0、has_deck false；中間人 fx_mara
- 2（pleasure・不要橋（bridge: null））：✔ ④ 只有在旁邊看：true；不開戰：true；直接成功（org_week1_net）：true；④a 不出現：true（硬開：要先完成『第一場內海的仗』）
- 2（corp・不要橋（bridge: null））：✔ ④ 只有在旁邊看：true；不開戰：true；直接成功（org_week1_net）：true；④a 不出現：true（硬開：要先完成『第一場內海的仗』）
- 2（nomad・不要橋（bridge: null））：✔ ④ 只有在旁邊看：true；不開戰：true；直接成功（org_week1_net）：true；④a 不出現：true（硬開：要先完成『第一場內海的仗』）
- 2（pleasure・建議配置（不帶 bridge））：✘ ④ 只有在旁邊看：false；不開戰：true；直接成功（org_week1_net）：false；④a 不出現：true（硬開：要先完成『第一場內海的仗』）
- 2（corp・建議配置（不帶 bridge））：✘ ④ 只有在旁邊看：false；不開戰：true；直接成功（org_week1_net）：false；④a 不出現：true（硬開：要先完成『第一場內海的仗』）
- 2（nomad・建議配置（不帶 bridge））：✘ ④ 只有在旁邊看：false；不開戰：true；直接成功（org_week1_net）：false；④a 不出現：true（硬開：要先完成『第一場內海的仗』）
- 3（hive）：✔ ④ 只有下去打：true；開戰：true；開戰那一則沒有「帶你潛」：true；打完 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 6 回合））
- 4（夥伴同行）：✔ 隊伍夥伴 琥珀；開戰：true；開戰那一則寫夥伴留在外面：true
- 5（沒有甲板）：✔ 看得到（不灰）：守著身體
- 5（有甲板）：✔ 看得到（不灰）：跟她下去、守著身體
- 6（fc_netvigil 1）：✔ 灰掉（開點被擋或動作灰）：你沒有甲板，不能在內海戰鬥。

## 1. 有橋、沒有甲板：④ 只有「下去打」→ ④a 帶潛

### pleasure

- pleasure（建角：橋 cyb_hive_generic_100、甲板 不買）→ ext.bridge 有（橋參數）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_pleasure:略）後在 b_kabuki42_lower
- ④ 開點：ok；動作 -；選項 「下去打」
  - quest.node｜success｜下去打。第一場內海的仗：做完了。｜正文：你沒有等中間人再說一次。橋接上的訊號一亮，你就把意識沉了下去。 內海裡的顏色比外面淡，像舊紙上的水漬。這座子網很小，兩層，是一間倒掉的小公司留下的，沒人維護，也沒人來收。第一層的牆薄得像是隨時會散開，你順著它往裡走，感覺到底下有東西慢慢繃緊。那是粉色的雜訊，她在試著釘住你。你記得中間人的提醒，所以沒
  - quest.seen｜seen｜任務日誌有了新的進度。
- 選完之後 org_week1 開著的點：1、2、3、5、4a
- ④a 開點：ok；動作 netfight；選項 （沒有）
  - quest.act｜launch｜第一場內海的仗：下去打：動手了。夢露帶你潛，借來的構裝槽只在這一場算數。｜正文：你閉上眼，接線的涼意從後頸爬上來。眼前的白光一層層剝開，像有人把蓋著的布慢慢掀起。中間人的聲音在前面不遠處響著，不高，帶著一點催促。你跟著那聲音往下沉，子網的第二層在腳底展開，走廊是一條條發亮的灰線，牆面泛著淡藍的訊號紋。 夢露走在你身側，她的輪廓比你清楚些，腳步很穩。她說，借給你的構裝槽只在這一場
  - battle.start｜step｜戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。
  - 戰鬥 net；我方 pc
  - 主角在戰鬥裡的甲板：等級 1、防火牆 10、構裝 cs_starter_pistol_1(weapon)、cs_support_window_1(defense)；unit 的 ext 鍵 deck、abilities、wallet、net；ext.net {"sync":"standard","sync_max":"standard","broken":[]}
  - 打完：win；之後的報告：
- 打完之後：deck_grade 0、has_deck false；旗標 org_week1_net true；org_week1 開著的點：1、2、3、5
- **判定 ✔**：④ 選項只有下去打：true；④a 開得了、不灰：true；開戰：true；開戰那一則有「帶你潛」：true；打完 win、deck_grade 0、has_deck false；中間人 fx_monroe

### corp

- corp（建角：橋 cyb_hive_generic_100、甲板 不買）→ ext.bridge 有（橋參數）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_corp:略）後在 b_hive_tower4
- ④ 開點：ok；動作 -；選項 「下去打」
  - quest.node｜success｜下去打。第一場內海的仗：做完了。｜正文：你躺進接入座，把頭頸貼好接觸片，數到三，沉進內海。 那座子網是一間倒掉的小公司留下來的，沒人管，也沒人記得密碼。第一層像一間空了很久的辦公室，牆上的標記剝落了一半，你從門框跨進去的時候，有幾根殘留的訊號從地板縫裡往上冒。中間人站在你身後半步，沒有說話，只是把節奏放慢，讓你的感載慢慢貼上這裡的重量。那
  - quest.seen｜seen｜任務日誌有了新的進度。
- 選完之後 org_week1 開著的點：1、2、3、5、4a
- ④a 開點：ok；動作 netfight；選項 （沒有）
  - quest.act｜launch｜第一場內海的仗：下去打：動手了。阿蓮帶你潛，借來的構裝槽只在這一場算數。｜正文：你接上線的時候，身體還躺在接入點的椅子上，意識已經沉進了子網的入口。阿蓮的聲音從前面傳來，平平的，像在提醒你腳下有台階：「跟緊，別停。」 下到第二層，訊號的顏色一層層變暗，粉色的雜訊貼著耳朵嗡嗡響。那份帳就藏在走廊最裡面。白的提著燈在前頭晃，光圈掃過兩側的牆，又很快收回去。粉的守在帳的旁邊，身形散開
  - battle.start｜step｜戰鬥開始。—— 第 1 回合 ——輪到 露。
  - 戰鬥 net；我方 pc
  - 主角在戰鬥裡的甲板：等級 1、防火牆 10、構裝 cs_starter_pistol_1(weapon)、cs_support_window_1(defense)；unit 的 ext 鍵 deck、abilities、wallet、net；ext.net {"sync":"standard","sync_max":"standard","broken":[]}
  - 打完：win；之後的報告：
- 打完之後：deck_grade 0、has_deck false；旗標 org_week1_net true；org_week1 開著的點：1、2、3、5
- **判定 ✔**：④ 選項只有下去打：true；④a 開得了、不灰：true；開戰：true；開戰那一則有「帶你潛」：true；打完 win、deck_grade 0、has_deck false；中間人 fx_alian

### nomad

- nomad（建角：橋 cyb_hive_generic_100、甲板 不買）→ ext.bridge 有（橋參數）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_nomad:略）後在 b_oldport_container_city
- ④ 開點：ok；動作 -；選項 「下去打」
  - quest.node｜success｜下去打。第一場內海的仗：做完了。｜正文：你躺在接入椅上，聽著房間裡風扇轉動的聲音慢慢變遠。任大勇站在門邊，沒有坐下，只說了一句：「進去之後別回頭看身體，先看路。」你點了頭，意識便沉了下去。 子網比你想像的安靜。這間小公司早就倒了，留下的東西像被人遺忘的倉庫，牆面褪色，訊號稀薄，一層一層的結構像舊檔案櫃一樣疊著。第一層還能看出原本的門禁和流
  - quest.seen｜seen｜任務日誌有了新的進度。
- 選完之後 org_week1 開著的點：1、2、3、5、4a
- ④a 開點：ok；動作 netfight；選項 （沒有）
  - quest.act｜launch｜第一場內海的仗：下去打：動手了。瑪拉帶你潛，借來的構裝槽只在這一場算數。｜正文：你接上線的時候，中間人的聲音先到了，像一根細線從深處拉過來。瑪拉在你旁邊，語氣平平的，只說跟緊。你沒有問她那根線通到哪裡，就沿著它往下沉。 子網的入口比想像中窄，訊號從四面壓過來，顏色一層一層地換，先是灰藍，接著變成發暗的綠。第二層的走廊裡飄著碎掉的標記，有幾片還在微微發亮。白的那個提著燈，燈光在牆
  - battle.start｜step｜戰鬥開始。—— 第 1 回合 ——輪到 敵・粉蕾絲・侍女。
  - 戰鬥 net；我方 pc
  - 主角在戰鬥裡的甲板：等級 1、防火牆 10、構裝 cs_starter_pistol_1(weapon)、cs_support_window_1(defense)；unit 的 ext 鍵 deck、abilities、wallet、net；ext.net {"sync":"standard","sync_max":"standard","broken":[]}
  - 打完：jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 7 回合））；之後的報告：
- 打完之後：deck_grade 0、has_deck false；旗標 org_week1_net false；org_week1 開著的點：1、2、3、5、4a
- **判定 ✔**：④ 選項只有下去打：true；④a 開得了、不灰：true；開戰：true；開戰那一則有「帶你潛」：true；打完 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 7 回合））、deck_grade 0、has_deck false；中間人 fx_mara

## 2. 照建議配置建角（沒有橋）：④ 只有「在旁邊看中間人打」

照建議配置（flow.draftFor：出身 suggested 沒有 bridge，草稿不帶 bridge）與玩家在第 6 步按「我確定不要橋」（草稿 bridge: null）各做一次。

### pleasure・不要橋（bridge: null）

- pleasure（建角：橋 不選、甲板 不買）→ ext.bridge null（沒有橋）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_pleasure:略）後在 b_kabuki42_lower
- ④ 開點：ok；動作 -；選項 「在旁邊看中間人打」
  - quest.node｜success｜在旁邊看中間人打。中間人把自己接上那座子網，讓你在旁邊的螢幕上看他的化身走；他一邊打一邊講：在網裡挨的打叫感載，滿了就過載，過載的那一下是閃斷，那一回合火力斷一拍，只能換位、換檔、回填；每過載一次留一層餘韻，網裡的檢定變好，挨的打也變重，登出之後還會跟著你回到現實；同步檔位開深，打得狠，挨的也痛，退淺，撐得久，卻打不動人；這裡早就沒有人會來，換作有人管的子網，白蕾絲一拉警報，追蹤度就往上爬，爬得越｜正文：中間人沒有等你的橋，也沒有讓你下去。他把椅子拉到螢幕前，指了指旁邊那台接線盒，自己把線插上，頸後的接口亮了一下，螢幕上隨即出現一個灰白的化身，站在一片碎成格子的光裡。 「先看，」他說，聲音從喇叭裡擠出來，有點悶，「這座子網是一間小公司倒掉後留下的，沒人管，裡面還有一份帳，我今天就是來撈它的。」 化身
- 之後：開戰 false；org_week1_net true；開著的點 1、2、3、5；硬開 ④a：要先完成『第一場內海的仗』；
- **判定 ✔**：④ 只有在旁邊看：true；不開戰：true；直接成功（org_week1_net）：true；④a 不出現：true（硬開：要先完成『第一場內海的仗』）

### corp・不要橋（bridge: null）

- corp（建角：橋 不選、甲板 不買）→ ext.bridge null（沒有橋）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_corp:略）後在 b_hive_tower4
- ④ 開點：ok；動作 -；選項 「在旁邊看中間人打」
  - quest.node｜success｜在旁邊看中間人打。中間人把自己接上那座子網，讓你在旁邊的螢幕上看他的化身走；他一邊打一邊講：在網裡挨的打叫感載，滿了就過載，過載的那一下是閃斷，那一回合火力斷一拍，只能換位、換檔、回填；每過載一次留一層餘韻，網裡的檢定變好，挨的打也變重，登出之後還會跟著你回到現實；同步檔位開深，打得狠，挨的也痛，退淺，撐得久，卻打不動人；這裡早就沒有人會來，換作有人管的子網，白蕾絲一拉警報，追蹤度就往上爬，爬得越｜正文：在旁邊的螢幕亮起來的時候，中間人已經把自己接進了那座子網。你看著他的化身沿著倒掉公司留下的資料走廊往裡推進，走廊兩側的雜訊泛著褪色的粉，像舊報紙被水泡過。他沒有回頭，聲音卻從旁邊的喇叭一句一句傳過來，語速不快，像在課堂上講過很多次。 「網裡挨的打，有個叫法，叫感載。」他的化身擋下一道灰色的衝擊，邊緣
- 之後：開戰 false；org_week1_net true；開著的點 1、2、3、5；硬開 ④a：要先完成『第一場內海的仗』；
- **判定 ✔**：④ 只有在旁邊看：true；不開戰：true；直接成功（org_week1_net）：true；④a 不出現：true（硬開：要先完成『第一場內海的仗』）

### nomad・不要橋（bridge: null）

- nomad（建角：橋 不選、甲板 不買）→ ext.bridge null（沒有橋）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_nomad:略）後在 b_oldport_container_city
- ④ 開點：ok；動作 -；選項 「在旁邊看中間人打」
  - quest.node｜success｜在旁邊看中間人打。中間人把自己接上那座子網，讓你在旁邊的螢幕上看他的化身走；他一邊打一邊講：在網裡挨的打叫感載，滿了就過載，過載的那一下是閃斷，那一回合火力斷一拍，只能換位、換檔、回填；每過載一次留一層餘韻，網裡的檢定變好，挨的打也變重，登出之後還會跟著你回到現實；同步檔位開深，打得狠，挨的也痛，退淺，撐得久，卻打不動人；這裡早就沒有人會來，換作有人管的子網，白蕾絲一拉警報，追蹤度就往上爬，爬得越｜正文：你坐在桌邊，盯著牆上那塊螢幕。中間人把接頭插進自己的頸後，呼吸慢下來，螢幕上的畫面一閃，他的化身已經站在子網的入口。那是一片灰藍色的走廊，牆面有一層剝落的舊標記，地板上散著沒人清掉的碎訊號，發出細細的嗡聲。 他邊走邊跟你說話，語速不快，像在教一個不會游泳的人先看水。 「網裡挨的打，不是直接扣血，是先
- 之後：開戰 false；org_week1_net true；開著的點 1、2、3、5；硬開 ④a：要先完成『第一場內海的仗』；
- **判定 ✔**：④ 只有在旁邊看：true；不開戰：true；直接成功（org_week1_net）：true；④a 不出現：true（硬開：要先完成『第一場內海的仗』）

### pleasure・建議配置（不帶 bridge）

- pleasure（建角：橋 不選、甲板 不買）→ ext.bridge 有（橋參數）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_pleasure:略）後在 b_kabuki42_lower
- ④ 開點：ok；動作 -；選項 「下去打」
- 之後：開戰 false；org_week1_net false；開著的點 1、2、3、4、5；硬開 ④a：要先完成『第一場內海的仗』；（注意：ext.bridge 不是 null）
- **判定 ✘**：④ 只有在旁邊看：false；不開戰：true；直接成功（org_week1_net）：false；④a 不出現：true（硬開：要先完成『第一場內海的仗』）

### corp・建議配置（不帶 bridge）

- corp（建角：橋 不選、甲板 不買）→ ext.bridge 有（橋參數）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_corp:略）後在 b_hive_tower4
- ④ 開點：ok；動作 -；選項 「下去打」
- 之後：開戰 false；org_week1_net false；開著的點 1、2、3、4、5；硬開 ④a：要先完成『第一場內海的仗』；（注意：ext.bridge 不是 null）
- **判定 ✘**：④ 只有在旁邊看：false；不開戰：true；直接成功（org_week1_net）：false；④a 不出現：true（硬開：要先完成『第一場內海的仗』）

### nomad・建議配置（不帶 bridge）

- nomad（建角：橋 不選、甲板 不買）→ ext.bridge 有（橋參數）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_nomad:略）後在 b_oldport_container_city
- ④ 開點：ok；動作 -；選項 「下去打」
- 之後：開戰 false；org_week1_net false；開著的點 1、2、3、4、5；硬開 ④a：要先完成『第一場內海的仗』；（注意：ext.bridge 不是 null）
- **判定 ✘**：④ 只有在旁邊看：false；不開戰：true；直接成功（org_week1_net）：false；④a 不出現：true（硬開：要先完成『第一場內海的仗』）

## 3. 有甲板（hive，照建議配置）

- hive（建角：橋 cyb_hive_generic_100、甲板 買）→ ext.bridge 有（橋參數）、deck_grade 1、has_deck true；隊伍 pc；建角報告 created；出門（略過 org_hive:略）後在 b_hive_tower4
- ④ 開點：ok；動作 -；選項 「下去打」
  - quest.node｜success｜下去打。第一場內海的仗：做完了。｜正文：你把意識沉進內海，接入點的冷風從後頸退開，眼前的粉色雜訊慢慢散成一道道訊號的線。中間人走在前面，聲音還留在你耳邊：「先別急著拔。第一層的守衛會往你身上貼，你就用閃斷把它甩開，時機抓在它伸手的那一刻。」 那間倒掉的小公司只剩下這座子網，兩層，牆面還殘著舊的標記，像是有人急著離開，連門都沒來得及鎖。你踩
  - quest.seen｜seen｜任務日誌有了新的進度。
- 選完之後 org_week1 開著的點：1、2、3、5、4a
- ④a 開點：ok；動作 netfight；選項 （沒有）
  - quest.act｜launch｜第一場內海的仗：下去打：動手了。｜正文：你把連線往下壓了一層，視野像被人從上面慢慢抽走，耳邊的噪音退成一片淡粉色的沙沙聲。中間人的聲音從前方傳來，不急也不催，只說：跟著我，別去看牆。你就跟著。子網第二層的走廊窄得很，兩側牆面上流著暗色的訊號，像有人把舊光纖一根根拉進來又捲起來。白的那個提著燈走在前面，燈光一晃一晃，把你的影子拖得很長。 粉
  - battle.start｜step｜戰鬥開始。—— 第 1 回合 ——輪到 露。
  - 戰鬥 net；我方 pc
  - 主角在戰鬥裡的甲板：等級 1、防火牆 10、構裝 ；unit 的 ext 鍵 deck、abilities、wallet、net；ext.net {"sync":"standard","sync_max":"standard","broken":[]}
  - 打完：jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 6 回合））；之後的報告：
- 打完之後：deck_grade 1、has_deck true；旗標 org_week1_net false；org_week1 開著的點：1、2、3、5、4a
- **判定 ✔**：④ 只有下去打：true；開戰：true；開戰那一則沒有「帶你潛」：true；打完 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 6 回合））

## 4. 起始夥伴同行、主角沒有甲板（pleasure、有橋）

- pleasure（建角：橋 cyb_hive_generic_100、甲板 不買）→ ext.bridge 有（橋參數）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_pleasure:略）後在 b_kabuki42_lower
- 出身名冊：npc_amber、npc_ray
- 正式召集 npc_amber；隊伍 pc、npc_amber
- ④ 開點：ok；動作 -；選項 「下去打」
  - quest.node｜success｜下去打。第一場內海的仗：做完了。｜正文：你沒有多想，點了頭，說：下去打。 中間人加藤雅人把橋接上，你的意識一沉，周圍的訊號就換了顏色。那座子網是一間倒掉的小公司留下的，沒人維護，架構鬆散，只有兩層。第一層的牆還保著舊時的樣子，灰白的資料塊整齊排列，像是有人曾經在這裡上班。你往裡走，在角落找到一份沒有刪乾淨的帳，數字已經沒有意義，但它的存在
  - quest.seen｜seen｜任務日誌有了新的進度。
- 選完之後 org_week1 開著的點：1、2、3、5、4a
- ④a 開點：ok；動作 netfight；選項 （沒有）
  - quest.act｜launch｜第一場內海的仗：下去打：動手了。夢露帶你潛，借來的構裝槽只在這一場算數。琥珀沒有橋，這一場留在外面。｜正文：你接上線的時候，周圍的光先散開，再慢慢聚成一條往下的通道。中間人的聲音從前面傳來，催你跟上，別站在路中間。白色的光在走廊上晃來晃去，提著燈，照出一排排發灰的牆；粉色的雜訊貼在牆角，像有誰守在那裡。那份帳就在最深處，還有一段路。 夢露從旁邊靠過來，說這一段由她帶你潛。沒有甲板可以踩，你只能順著她開的路
  - battle.start｜step｜戰鬥開始。—— 第 1 回合 ——輪到 敵・白蕾絲・提燈。
  - 戰鬥 net；我方 pc
  - 主角在戰鬥裡的甲板：等級 1、防火牆 10、構裝 cs_starter_pistol_1(weapon)、cs_support_window_1(defense)；unit 的 ext 鍵 deck、abilities、wallet、net；ext.net {"sync":"standard","sync_max":"standard","broken":[]}
  - 打完：jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 8 回合））；之後的報告：
- 打完之後：deck_grade 0、has_deck false；旗標 org_week1_net false；org_week1 開著的點：1、2、3、5、4a
- **判定 ✔**：隊伍夥伴 琥珀；開戰：true；開戰那一則寫夥伴留在外面：true

## 5. org_under ③

### 甲板：沒有

- under（建角：橋 cyb_hive_generic_100、甲板 不買）→ ext.bridge 有（橋參數）、deck_grade 0、has_deck false；隊伍 pc；建角報告 created；出門（略過 org_under:略）後在 b_under_platform_market
- ③ 開點：ok；動作 -；選項 「守著身體」
- **判定 ✔**：看得到（不灰）：守著身體

### 甲板：有

- under（建角：橋 cyb_hive_generic_100、甲板 買）→ ext.bridge 有（橋參數）、deck_grade 1、has_deck true；隊伍 pc；建角報告 created；出門（略過 org_under:略）後在 b_under_platform_market
- ③ 開點：ok；動作 -；選項 「跟她下去」、「守著身體」
- **判定 ✔**：看得到（不灰）：跟她下去、守著身體

## 6. late-pleasure 的 fc_netvigil 1

- ext.bridge 有（橋參數）、deck_grade 0、has_deck false；開點 你沒有甲板，不能在內海戰鬥。；（沒有視窗）
- **判定 ✔**：灰掉（開點被擋或動作灰）：你沒有甲板，不能在內海戰鬥。
