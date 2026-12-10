# 0s 任務巡覽 片 2（35 條）

自動產生（tests/real-ai/quest-sweep.test.ts；2026-12-10T02:57:12.058Z）。繞過：任務線直接寫成進行中、任務點用 world.arrive 直接到。

## 概況

- 任務線 35；做了的任務點 35；走完 3；卡住 8；沒有開著的點 4；帶 AI 正文的報告 207；照條件開了 19、開不了 5
- AI：368 次呼叫、約 US$0.220、錯誤 0、拒絕 0；重試 0、用規則代替 0
- 卡住的原因：任務點在 bridge（巡覽不進）×1；到不了 block：前往 劇場通：world.arrive 沒有套用（refused：主播「…」正在進行，先把這一步做完×1；到不了 block：前往 旅館坡：world.arrive 沒有套用（refused：潘妮「…」正在進行，先把這一步做完×1；開不了任務點：緋櫻重工：奉公正在進行，先把這一步做完。×1；開不了任務點：蜜糖會：姐妹正在進行，先把這一步做完。×1；視窗等著（屋頂村的拆遷通知：輿論戰）×1；開不了任務點：野良：沒有主人正在進行，先把這一步做完。×1；開不了任務點：卡門「…」正在進行，先把這一步做完。×1

## 內容面

- （沒有）

## 系統面


## 每一條

- pth_ripper（path）改造師「執照」：（等到下一個點） → 幫一次手術：check → 神經接頭：check → 刀巷的價錢：check → 授權鎖：拿去「無名 → 卡住：任務點在 bridge（巡覽不進）
- pth_streamer（path）主播「真的那種」：街頭棚試播：check → 街頭棚試播：check → 街頭棚試播：check → 第一則獨家：check → 第一則獨家：check
- fx_chihaya（fixer）白鷺千早「請不要接」：
- fx_mara（fixer）瑪拉「沒有檢查哨的路」：
- fd_chihaya（fixer）白鷺千早「白手套的茶」：卡住：到不了 block：前往 劇場通：world.arrive 沒有套用（refused：主播「真的那種」正在進行，先把這一步做完。）
- cp_mugi（partner）小麥「不對的耳朵」：（開不了：「小麥「不對的耳朵」」已經在進行中了。）
- cp_penny（partner）潘妮「證據不夠」：金主：commission → 事件 cm_target_moved → 副本撤退 → 金主：commission → 副本撤退 → 金主：commission → 副本撤退 → 金主：commission
- cp_mashiro（partner）真白「再開一次」：
- cp_shiori（partner）詩織「樓下的黑色轎車」：卡住：到不了 block：前往 旅館坡：world.arrive 沒有套用（refused：潘妮「證據不夠」正在進行，先把這一步做完。）
- ntr_kuga（other）久我課長 × 真白：保護費：（開不了：要先完成『授權晶片』）
- fc_hizakura（faction）緋櫻重工：奉公：社員的試用：commission → 戰鬥 lose → 事件 df_stripped_oldport_van → 事件 df_stripped_oldport_van → 戰敗 → 社員的試用：commission → 戰鬥 win → 事件 cm_body_found → 戰鬥 win → 戰鬥 win → 副本撤退 → 社員的試用：commission → 戰鬥 win → 戰鬥 win → 事件 cm_target_moved → 戰鬥 win → 副本撤退 → 社員的試用：commission → 戰鬥 win → 戰鬥 win → 戰鬥 win → 副本撤退 → 社員的試用：commission → 戰鬥 win → 戰鬥 win → 戰鬥 win → 副本撤退 → 卡住：開不了任務點：緋櫻重工：奉公正在進行，先把這一步做完。
- fc_nightingale（faction）夜鶯系統：你在它的房子裡：漏洞獎金：check → 漏洞獎金：check → 漏洞獎金：回報：回報同人眾的真節點 → 蕾絲的測試員：netfight → 戰鬥 lose → 事件 df_pinned_nightingale → 場景（forced；pc+tmp_47_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 蕾絲的測試員：netfight → 戰鬥 lose → 事件 df_pinned_nightingale → 場景（forced；pc+tmp_50_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 蕾絲的測試員：netfight → 戰鬥 lose → 事件 df_pinned_nightingale → 場景（forced；pc+tmp_53_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 蕾絲的測試員：netfight
- fc_honey（faction）蜜糖會：姐妹：糖罐的會費：繳會費 → 地下路線的一段護送：commission → 事件 cm_target_moved → 副本撤退 → 地下路線的一段護送：commission → 副本撤退 → 地下路線的一段護送：commission → 事件 cm_civilian_witness → 副本撤退 → 地下路線的一段護送：commission → 副本撤退 → 卡住：開不了任務點：蜜糖會：姐妹正在進行，先把這一步做完。
- fc_nora（faction）野良：沒有主人：貓道的記號：第一層：check → 貓道的記號：第二層：check → 貓道的記號：第三層：check → 貓道的記號：死巷：combat → 戰鬥 lose → 事件 df_stripped_oldport_van → 事件 df_stripped_oldport_van → 戰敗 → 貓道的記號：死巷：combat → 戰鬥 win → 屋頂村的拆遷通知：輿論戰 → 屋頂村的拆遷通知：輿論戰：opinion → 卡住：視窗等著（屋頂村的拆遷通知：輿論戰） → 卡住：開不了任務點：野良：沒有主人正在進行，先把這一步做完。
- fc_maids（faction）女僕公會：有牌的職人：
- fc_lonestar（faction）孤星連：自己的連：
- fc_orihime（faction）織女電子：家電：
- fc_suppress（faction）鎮溺隊：愛與正義：
- bq_mugi（bond）小麥「收件人」：
- bq_penny（bond）潘妮「紅燈」：
- bq_mashiro（bond）真白「口令」：
- bq_lian（bond）阿蓮「櫃檯後面」：
- bq_mara（bond）瑪拉「沒有橋的人」：
- nb_pudding（bond）布丁「最舊的那一台」：
- bq_peach7（bond）桃桃七號「清單以外的話」：（開不了：開頭的條件還沒有成立。）
- bq_haruka（bond）佐伯遙「睡滿六個小時」：（開不了：還沒有發生過需要的那件事）
- bq_min（bond）Min「窗外的人」：一整頁：用打字回覆，陪她打完一整頁 → （等到下一個點） → 皮：讓Min坐到你的腿上，皮的動作跟著她的身體同步 → 皮：讓Min坐到你的腿上，皮的動作跟著她的身體同步 → 場景（mutual；pc+npc_min；pos_lap；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （等到下一個點） → 窗：拉上窗簾，只用螢幕 → 場景（mutual；pc+npc_min；pos_side_by_side；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （走完：只對一個人開的皮）
- bq_norashin（bond）諾拉·辛「壓住這裡」：肋骨：說「讓我背你 → 肋骨：不理她，直接替她檢查 → （等到下一個點） → 反過來：只幫她把肋骨綁好，坐在旁邊陪她 → （等到下一個點） → 暗號：對她說「壓住這裡」，兩個人面對面交纏著做愛 → 場景（mutual；pc+npc_nora_sin；pos_entwine；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （走完：暗號）
- bq_hongxiao（bond）紅綃「盤扣」：一杯茶：靜靜等她決定，什麼都不說 → 一杯茶：靜靜等她決定，什麼都不說 → （等到下一個點） → 盤扣：替她把扣子重新扣好，說今晚不必 → 盤扣：替她把扣子重新扣好，說今晚不必 → （等到下一個點） → 不是命令：問她有沒有想說的事 → （走完：只告訴一個人）
- os_ayame（bond）緋櫻綾女「沒有鏡頭的一夜」：搭上：讓綾女走到沙發上，跨到你身上 → 場景（mutual；pc+npc_ayame；pos_ride；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （沒有開著的任務點）
- os_kate（bond）凱特·沃克「領事的酒」：搭上：站著讓凱特把你抱起來 → 場景（mutual；pc+npc_kate_walker；pos_lift；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （沒有開著的任務點）
- os_greta（bond）葛蕾塔「這次我先問」：搭上：說不要 → （沒有開著的任務點）
- os_odette（bond）奧黛特「三道鎖」：搭上：和奧黛特並排躺下，看她把西裝外套一件件掛起來 → 場景（mutual；pc+npc_odette；pos_side_by_side；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （沒有開著的任務點）
- os_carmen（bond）卡門「那首歌不是我的」：搭上：讓卡門跨到你身上，由她主導 → 搭上：讓卡門背靠 2049 年的那張海報，由你在上位 → 搭上：陪她把整瓶酒喝完 → 搭上：讓卡門背靠 2049 年的那張海報，由你在上位 → 卡住：開不了任務點：卡門「那首歌不是我的」正在進行，先把這一步做完。
- vl_ezekiel（bond）以西結·霍爾「擦手」：（開不了：黑泉的好感要在 40 以下）
