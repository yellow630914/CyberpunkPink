# 0s 任務巡覽 片 2（47 條）

自動產生（tests/real-ai/quest-sweep.test.ts；2026-12-09T21:11:20.471Z）。繞過：任務線直接寫成進行中、任務點用 world.arrive 直接到。

## 概況

- 任務線 47；做了的任務點 15；走完 0；卡住 3；沒有開著的點 17；帶 AI 正文的報告 157
- AI：319 次呼叫、約 US$0.193、錯誤 0、拒絕 0；重試 1、用規則代替 0
- 卡住的原因：走不到標記：小麥「…」正在進行，先把這一步做完。×1；開不了任務點：緋櫻重工：奉公正在進行，先把這一步做完。×1；開不了任務點：女僕公會：有牌的職人正在進行，先把這一步做完。×1

## 內容面

- （沒有）

## 系統面

- 【refused】［os_ayame］任務（quest.node）：被擋下（找不到對象（$pc）：場景的對象要是已經在場的人。找不到對象（npc_ayame）：場景的對象要是已經在場的人。）
- 軟斷點「os_ayame」：任務：quest.node 沒有套用（refused：找不到對象（$pc）：場景的對象要是已經在場的人。找不到對象（npc_ayame）：場景的對象要是已經在場的人。）【at Player.narrate (/home/user/CyberpunkPink/engine/tests/real-ai/player.ts:127:41) ← at process.processTicksAndRejections (node:internal/process/task_queues:103:5)】
- 軟斷點「os_kate」：緋櫻綾女「沒有鏡頭的一夜」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】
- 軟斷點「os_greta」：緋櫻綾女「沒有鏡頭的一夜」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】
- 軟斷點「os_odette」：緋櫻綾女「沒有鏡頭的一夜」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】
- 軟斷點「os_carmen」：緋櫻綾女「沒有鏡頭的一夜」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】
- 軟斷點「vl_ezekiel」：緋櫻綾女「沒有鏡頭的一夜」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】

## 每一條

- org_nomad（origin）車族的開場：
- org_under（origin）地下層的開場：
- pth_ripper（path）改造師「執照」：（沒有開著的任務點）
- pth_streamer（path）主播「真的那種」：街頭棚試播：check → （沒有開著的任務點）
- fx_chihaya（fixer）白鷺千早「請不要接」：（沒有開著的任務點）
- fx_mara（fixer）瑪拉「沒有檢查哨的路」：（沒有開著的任務點）
- fd_chihaya（fixer）白鷺千早「白手套的茶」：（沒有開著的任務點）
- cp_mugi（partner）小麥「不對的耳朵」：不對的耳朵：check → 不對的耳朵：check → 不對的耳朵：check → 不對的耳朵：check → 卡住：走不到標記：小麥「不對的耳朵」正在進行，先把這一步做完。
- cp_penny（partner）潘妮「證據不夠」：
- cp_mashiro（partner）真白「再開一次」：
- cp_shiori（partner）詩織「樓下的黑色轎車」：
- ntr_kuga（other）久我課長 × 真白：保護費：
- rg_tail（rogue）小尾巴：
- rg_silk（rogue）絲：
- rg_lock（rogue）鎖匠：
- rg_hush（rogue）噓：
- rg_onemore（rogue）再一口：
- rg_unfinished（rogue）還沒好的下一版：（沒有開著的任務點）
- rg_hiss（rogue）摸得到接縫的地方：（沒有開著的任務點）
- rg_absolve（rogue）神父不在：（沒有開著的任務點）
- rg_outlaw（rogue）二十年沒人跑完的路：（沒有開著的任務點）
- rg_justice（rogue）一起掉下去：（沒有開著的任務點）
- fc_hizakura（faction）緋櫻重工：奉公：社員的試用：commission → 戰鬥 win → 戰鬥 win → 戰鬥 win → 副本撤退 → 社員的試用：commission → 事件 cm_target_moved → 戰鬥 win → 戰鬥 win → 事件 cm_body_found → 戰鬥 win → 副本撤退 → 社員的試用：commission → 戰鬥 lose → 事件 df_stripped_oldport_van → 事件 df_stripped_oldport_van → 戰敗 → 社員的試用：commission → 事件 cm_target_moved → 戰鬥 win → 事件 cm_body_found → 戰鬥 lose → 事件 df_stripped_oldport_van → 事件 df_stripped_oldport_van → 場景 → 戰敗 → 社員的試用：commission → 事件 cm_target_moved → 戰鬥 win → 戰鬥 win → 事件 cm_civilian_witness → 戰鬥 win → 副本撤退 → 社員的試用：commission → 戰鬥 win → 事件 cm_target_moved → 戰鬥 win → 戰鬥 win → 副本撤退 → 社員的試用：commission → 事件 cm_civilian_witness → 戰鬥 win → 戰鬥 win → 戰鬥 win → 副本撤退 → 社員的試用：commission → 戰鬥 win → 事件 cm_body_found → 戰鬥 win → 戰鬥 win → 副本撤退 → 卡住：開不了任務點：緋櫻重工：奉公正在進行，先把這一步做完。
- fc_nightingale（faction）夜鶯系統：你在它的房子裡：
- fc_honey（faction）蜜糖會：姐妹：糖罐的會費：繳會費 → （沒有開著的任務點）
- fc_nora（faction）野良：沒有主人：貓道的記號：第一層：check → 貓道的記號：第二層：check → 貓道的記號：第三層：check → 貓道的記號：死巷：combat → 戰鬥 win → （沒有開著的任務點）
- fc_maids（faction）女僕公會：有牌的職人：見習的派遣：commission → 副本撤退 → 見習的派遣：commission → 副本撤退 → 見習的派遣：commission → 副本撤退 → 見習的派遣：commission → 副本撤退 → 卡住：開不了任務點：女僕公會：有牌的職人正在進行，先把這一步做完。
- fc_lonestar（faction）孤星連：自己的連：
- fc_orihime（faction）織女電子：家電：
- fc_suppress（faction）鎮溺隊：愛與正義：
- bq_mugi（bond）小麥「收件人」：
- bq_penny（bond）潘妮「紅燈」：
- bq_mashiro（bond）真白「口令」：
- bq_lian（bond）阿蓮「櫃檯後面」：
- bq_mara（bond）瑪拉「沒有橋的人」：
- nb_pudding（bond）布丁「最舊的那一台」：
- bq_peach7（bond）桃桃七號「清單以外的話」：（沒有開著的任務點）
- bq_haruka（bond）佐伯遙「睡滿六個小時」：請假單：替她煮一鍋粥 → （沒有開著的任務點）
- bq_min（bond）Min「窗外的人」：一整頁：用打字回覆，陪她打完一整頁 → 一整頁：開口說「好 → （沒有開著的任務點）
- bq_norashin（bond）諾拉·辛「壓住這裡」：肋骨：說「讓我背你 → 肋骨：說「讓我背你 → 肋骨：不理她，直接替她檢查 → （沒有開著的任務點）
- bq_hongxiao（bond）紅綃「盤扣」：一杯茶：說「這是我請的 → （沒有開著的任務點）
- os_ayame（bond）緋櫻綾女「沒有鏡頭的一夜」：搭上：只喝一杯，聽她說她母親從來不上鏡頭
- os_kate（bond）凱特·沃克「領事的酒」：
- os_greta（bond）葛蕾塔「這次我先問」：
- os_odette（bond）奧黛特「三道鎖」：
- os_carmen（bond）卡門「那首歌不是我的」：
- vl_ezekiel（bond）以西結·霍爾「擦手」：
