# 0s 任務巡覽 片 3（35 條）

自動產生（tests/real-ai/quest-sweep.test.ts；2026-12-10T05:15:49.211Z）。繞過：任務線直接寫成進行中、任務點用 world.arrive 直接到。

## 概況

- 任務線 35；做了的任務點 51；走完 5；卡住 8；沒有開著的點 3；帶 AI 正文的報告 266；照條件開了 25、開不了 5
- AI：377 次呼叫、約 US$0.204、錯誤 0、拒絕 0；重試 0、用規則代替 0
- 卡住的原因：開不了任務點：現在還不到這一步的時候。×1；開不了任務點：久我課長「…」正在進行，先把這一步做完。×1；開不了任務點：雷「…」正在進行，先把這一步做完。×1；開不了任務點：胭脂堂：接班正在進行，先把這一步做完。×1；開不了任務點：拆體客：這顆是初版的正在進行，先把這一步做完。×1；對象不在附近（跟著 奈奈）×1；對象不在附近（跟著 澪）×1；到不了 block：前往 社宅群：world.arrive 沒有套用（refused：鈴蘭「…」正在進行，先把這一步做完×1

## 內容面

- （沒有）

## 系統面

- 【refused】［ex_saku］前往 社宅群（world.arrive）：被擋下（鈴蘭「下班之後」正在進行，先把這一步做完。）
- 軟斷點「bq_suzuran」：鈴蘭「下班之後」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:793:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:217:19】
- 軟斷點「bq_rin」：鈴蘭「下班之後」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:793:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:132:17】
- 軟斷點「os_tachibana」：鈴蘭「下班之後」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:793:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:132:17】
- 軟斷點「os_shimo」：鈴蘭「下班之後」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:793:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:132:17】
- 軟斷點「os_akani」：鈴蘭「下班之後」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:793:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:132:17】

## 每一條

- pth_netrunner（path）潛網者「誰教你」：第一支程式：check → 第一支程式：check → 暗礁的窩：netfight → 戰鬥 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 6 回合）） → 暗礁的窩：netfight → 戰鬥 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 6 回合）） → 暗礁的窩：netfight → 戰鬥 lose → 事件 df_polluted_blacklace → 事件 df_polluted_blacklace → 場景（mutual；pc+tmp_5_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → （同一個點 暗礁的窩 重來 3 次，先放著）
- pth_idol（path）偶像「讓歌被聽到」：卡住：開不了任務點：現在還不到這一步的時候。
- fx_kuga（fixer）久我課長「自己決定」：多一句話：check → 授權晶片：commission → 副本撤退 → 授權晶片：commission → 事件 cm_target_moved → 副本撤退 → 授權晶片：commission → 副本撤退 → 授權晶片：commission → 副本撤退 → 卡住：開不了任務點：久我課長「自己決定」正在進行，先把這一步做完。
- fx_eliza（fixer）伊萊莎·瓦爾加「再看一次」：不肯教：check → 霜：甩掉 → （沒有開著的任務點）
- fd_viv（fixer）薇薇安·柯爾「下午三點的白酒」：那一款紅筆：check → （等到下一個點） → 準時到：帶一份現烤的小點心 → 哪一個字：check → 哪一個字：check → 哪一個字：check → 週年夜：說「週年快樂 → （走完：三件都做完）
- cp_jo（partner）喬「最後一件」：召回：combat → 戰鬥 lose → 事件 df_pow_starbelle → 場景（forced；pc+tmp_20_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 召回：combat → 戰鬥 lose → 事件 df_pow_starbelle → 事件 df_pow_starbelle → 戰敗 → 召回：combat → 戰鬥 lose → 事件 df_pow_starbelle → 事件 df_pow_starbelle → 場景（forced；pc+tmp_25_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → （同一個點 召回 重來 3 次，先放著）
- cp_nana（partner）奈奈「兩邊押注」：（開不了：「奈奈「兩邊押注」」已經在進行中了。）
- cp_ray（partner）雷「沒有變淡的那一段」：十四個月：找老海 → 十四個月：自己查 → 受試紀錄：commission → 副本撤退 → 受試紀錄：commission → 副本撤退 → 受試紀錄：commission → 事件 cm_target_moved → 副本撤退 → 受試紀錄：commission → 副本撤退 → 卡住：開不了任務點：雷「沒有變淡的那一段」正在進行，先把這一步做完。
- cp_jo_mech（partner）喬「老七」：（開不了：要先完成『換手臂』）
- ntr_club（other）媚黑俱樂部：烏木廳：黑卡：促成 → 第一支舞：check → 第一支舞：check → 第一支舞：check → 第一支舞：check → 第一支舞：散場：攔下 → （沒有開著的任務點）
- fc_starbelle（faction）星旗防務：重新徵召：領事樓的雞尾酒會：用表演 → 領事樓的雞尾酒會：隨員：check
- fc_kaleido（faction）萬華鏡：演算法：首頁推薦：照人設演 → 替它滅一場火：commission → 戰鬥 lose → 事件 df_exposed_kaleido_stage → 事件 df_exposed_kaleido_stage → 場景（forced／footage；pc+tmp_41_b；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 替它滅一場火：commission → 戰鬥 lose → 事件 df_exposed_kaleido_stage → 事件 df_exposed_kaleido_stage → 戰敗 → 替它滅一場火：commission → 戰鬥 lose → 事件 df_exposed_kaleido_stage → 事件 df_exposed_kaleido_stage → 場景（forced／footage；pc+tmp_50_b；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → （同一個點 替它滅一場火 重來 3 次，先放著）
- fc_rouge（faction）胭脂堂：接班：茶樓的規矩：開槍 → 紅綃的事：check → 沈克的事：commission → 副本撤退 → 沈克的事：commission → 副本撤退 → 沈克的事：commission → 副本撤退 → 沈克的事：commission → 副本撤退 → 卡住：開不了任務點：胭脂堂：接班正在進行，先把這一步做完。
- fc_whisper（faction）牆語者：牆外的愛：轉播站的值班：打一場 → 轉播站的值班：戒律隊員：combat → 戰鬥 lose → 戰敗 → 轉播站的值班：戒律隊員：combat → 戰鬥 lose → 戰敗 → 轉播站的值班：戒律隊員：combat → 戰鬥 lose → 戰敗 → （同一個點 轉播站的值班：戒律隊員 重來 3 次，先放著）
- fc_strippers（faction）拆體客：這顆是初版的：看貨：check → 看貨：check → 看貨：check → 看貨：check → 卡住：開不了任務點：拆體客：這顆是初版的正在進行，先把這一步做完。
- fc_bare（faction）素體教：得救：避難：check
- fc_netvigil（faction）貞網局：未經許可不得：越牆者：netfight → 戰鬥 lose → 事件 df_communion_chapel → 事件 df_communion_chapel → 場景（forced；pc+tmp_18_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → 越牆者：netfight → 戰鬥 jack_out（內海戰鬥僵住：主角連 6 個回合沒有能用的攻擊（第 6 回合）） → 越牆者：netfight → 戰鬥 lose → 事件 df_communion_chapel → 事件 df_communion_chapel → 場景（forced；pc+tmp_22_a；pos_face_to_face；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → 戰敗 → （同一個點 越牆者 重來 3 次，先放著）
- oth_balloon（other）看到氣球不要回頭：（開不了：吉祥物要在 3 以上）
- bq_jo（bond）喬「接縫」：肩上的接口：替她清接縫 → （等到下一個點） → 冰涼的手：和喬並排躺下，用你的手與口撫摸、舔她的接縫 → 場景（mutual；pc+npc_jo；pos_side_by_side；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （等到下一個點） → 長官：讓她反過來叫你長官 → （走完：外套）
- bq_nana（bond）奈奈「記帳」：欠條：收下欠條 → 卡住：對象不在附近（跟著 奈奈）
- bq_ray（bond）雷「位置」：換位置：讓雷把你抱起來，照他平常的做法由他主導 → 場景（mutual；pc+npc_ray；pos_lift；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （沒有開著的任務點）
- bq_monroe（bond）夢露「蘇曼」：桌上的晶片：問她要不要換個名字叫 → 桌上的晶片：把晶片收進她的保管櫃，鑰匙還給她 → （等到下一個點） → 今晚幾位：照規矩坐下點酒，對夢露說今晚一位，讓她坐到你的腿上斟酒 → 今晚幾位：照規矩坐下點酒，對夢露說今晚一位，讓她坐到你的腿上斟酒 → 場景（mutual；pc+npc_monroe；pos_lap；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （等到下一個點） → 名字：叫她蘇曼 → （走完：夢露）
- bq_eliza（bond）伊萊莎·瓦爾加「鎖與鑰匙」：貓：問她今晚想不想說話 → 貓：陪她把櫃檯的檯燈關掉 → （等到下一個點） → 鑰匙：把鑰匙放回她的手心，說今晚不用 → 鑰匙：握著鑰匙，讓伊萊莎雙手交疊在胸前躺好，由你主導，決定今晚做到哪裡
- bq_pudding（bond）布丁「再來一局」：
- bq_mio（bond）澪「只有一位聽眾」：卡住：對象不在附近（跟著 澪）
- bq_debbie（bond）黛比「接縫的零件」：煙：問她右腿的事 → （等到下一個點） → 接縫：讓黛比用大腿夾住你的腰，由她在上位，義肢那一邊留到最後才碰 → 場景（mutual；pc+npc_debbie_reed；pos_ride；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （等到下一個點） → 沒有人下命令的夜晚：只陪她睡 → 沒有人下命令的夜晚：只陪她睡 → （走完：接縫的零件）
- bq_dandelion（bond）蒲公英「舊零件」：零件盒：一個一個聽她講 → （等到下一個點） → 接頭：讓蒲公英把你的手放到她的工具腰帶上，再由她跨到你身上 → 場景（mutual；pc+npc_dandelion；pos_ride；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （等到下一個點） → 戲服：照劇本演 → 戲服：只穿著戲服逛一圈夜市 → （走完：兩套戲服）
- bq_suzuran（bond）鈴蘭「下班之後」：清單的最後一項：拿起箱子，不問 → 清單的最後一項：問他這樣做會不會被查 → （等到下一個點） → 陽台：只陪他把花澆完 → （等到下一個點） → 今天到此為止：假裝沒看見，晚點私下說 → （等到下一個點） → 兩個名字：兩個都叫，隨著他的反應換
- bq_rin（bond）鬼塚凜「喊口號」：
- os_tachibana（bond）橘靜「單人宿舍」：
- os_shimo（bond）霜「許可申請」：
- os_echo（bond）回聲「說『我』的那一晚」：（開不了：開頭的條件還沒有成立。）
- os_akani（bond）阿蟹「手臂」：
- ex_saku（bond）緋櫻朔「提案書」：卡住：到不了 block：前往 社宅群：world.arrive 沒有套用（refused：鈴蘭「下班之後」正在進行，先把這一步做完。）
- vl_moretti（bond）伊蓮娜·莫雷蒂「編號」：（開不了：開頭的條件還沒有成立。）
