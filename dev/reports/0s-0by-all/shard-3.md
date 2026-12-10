# 0s 任務巡覽 片 3（6 條）

自動產生（tests/real-ai/quest-sweep.test.ts；2026-12-10T02:37:28.950Z）。繞過：任務線直接寫成進行中、任務點用 world.arrive 直接到。

## 概況

- 任務線 6；做了的任務點 6；走完 0；卡住 1；沒有開著的點 1；帶 AI 正文的報告 25；照條件開了 5、開不了 0
- AI：43 次呼叫、約 US$0.020、錯誤 0、拒絕 0；重試 0、用規則代替 0
- 卡住的原因：對象不在附近（跟著 澪）×1

## 內容面

- （沒有）

## 系統面

- 【refused】［bq_eliza］出店（world.leave）：被擋下（夢露「蘇曼」正在進行，先把這一步做完。）
- 【refused】［bq_mio］出店（world.leave）：被擋下（夢露「蘇曼」正在進行，先把這一步做完。）
- 【refused】［bq_mio］出店（world.leave）：被擋下（夢露「蘇曼」正在進行，先把這一步做完。）
- 軟斷點「bq_monroe」：夢露「蘇曼」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:792:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:214:19】
- 軟斷點「bq_eliza」：夢露「蘇曼」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:792:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:132:17】

## 每一條

- bq_jo（bond）喬「接縫」：《喬把右手的義肢卸下來放在桌上，說接口這幾天一直發熱。星旗的控制晶片已經拆掉，接口留下一圈新的疤。她付清了最後一筆，接口仍然是原廠的外殼。》 → 肩上的接口：什麼都不問，只遞毛巾 → （等到下一個點） → 《喬把義肢裝回去，右手卻停在主角的手背上，說這一圈的神經比別的地方敏感很多。》 → 冰涼的手：讓喬把你壓在牆上，她左手撐著你的肩，右臂交給你握著 → 場景（mutual；pc+npc_jo；pos_wall；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound）
- bq_ray（bond）雷「位置」：《打烊之後，雷把兩杯威士忌推到吧台中間，說他看過太多人換位置，今晚想被換一次，問主角敢不敢坐到他的位置上。》 → 換位置：舉杯，什麼都不換 → 換位置：讓雷背靠吧台的牆，由你在上位主導 → 換位置：讓雷把你抱起來，照他平常的做法由他主導 → 場景（mutual；pc+npc_ray；pos_lift；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound） → （沒有開著的任務點）
- bq_monroe（bond）夢露「蘇曼」：《夢露把一枚舊晶片放在桌上，菸嘴放在旁邊，說她今晚什麼都不戴。》 → 桌上的晶片：把晶片收進她的保管櫃，鑰匙還給她 → （等到下一個點） → 《夢露從衣櫃深處拿出一件她在蜜糖會時穿過的黑色兔女郎裝，說這件她沒有給任何人看過，問主角想不想當今晚的客人。》 → 今晚幾位：她把兔女郎裝放回去，說今晚不扮 → 今晚幾位：照規矩坐下點酒，對夢露說今晚一位，讓她坐到你的腿上斟酒
- bq_eliza（bond）伊萊莎·瓦爾加「鎖與鑰匙」：
- bq_mio（bond）澪「只有一位聽眾」：卡住：對象不在附近（跟著 澪）
- bq_debbie（bond）黛比「接縫的零件」：《黛比坐在彈殼最裡面的位子，把一根沒有點燃的雪茄放在桌上，另一根推到主角面前。她要主角陪她把這根菸抽完，不要談公事。她說孤星連現在歸自己了，兩百多人的飯她可以放心煮，今晚第一次沒有人來報告。她說連上的人換了星旗的臂章，她替每一個人簽了字，卻覺得右腿比以前重。》 → 煙：陪她坐到雪茄燃完 → （等到下一個點） → 《黛比的房間裡只有一張行軍床和一面釘滿家屬照片的牆。她把義肢卸下來放在床邊，坐在床緣，說這一圈的皮膚比別的地方敏感，她以前從沒有讓人碰過，她問主角敢不敢。》 → 接縫：讓黛比用大腿夾住你的腰，由她在上位，義肢那一邊留到最後才碰 → 接縫：讓黛比用大腿夾住你的腰，由她在上位，義肢那一邊留到最後才碰 → 場景（mutual；pc+npc_debbie_reed；pos_ride；可切換 pos_face_to_face、pos_from_behind、pos_side_by_side、pos_kneel、pos_ride、pos_entwine、pos_lap、pos_bound）
