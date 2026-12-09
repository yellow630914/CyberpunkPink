# 0s 任務巡覽 片 0（47 條）

自動產生（tests/real-ai/quest-sweep.test.ts；2026-12-09T21:05:28.456Z）。繞過：任務線直接寫成進行中、任務點用 world.arrive 直接到。

## 概況

- 任務線 47；做了的任務點 34；走完 0；卡住 10；沒有開著的點 19；帶 AI 正文的報告 150
- AI：204 次呼叫、約 US$0.121、錯誤 0、拒絕 0；重試 1、用規則代替 0
- 卡住的原因：開不了任務點：你不在這個任務點的地方。×6；開不了任務點：現在還不到這一步的時候。×2；走不到標記：走不到那裡。×1；開不了任務點：零「…」正在進行，先把這一步做完。×1

## 內容面

- 【模板或標籤殘留】fc_chrome・quest.act：「</br>」

## 系統面

- 【refused】［os_selin］任務（quest.node）：被擋下（找不到對象（$pc）：場景的對象要是已經在場的人。找不到對象（npc_selene_wu）：場景的對象要是已經在場的人。）
- 軟斷點「os_selin」：任務：quest.node 沒有套用（refused：找不到對象（$pc）：場景的對象要是已經在場的人。找不到對象（npc_selene_wu）：場景的對象要是已經在場的人。）【at Player.narrate (/home/user/CyberpunkPink/engine/tests/real-ai/player.ts:127:41) ← at process.processTicksAndRejections (node:internal/process/task_queues:103:5)】
- 軟斷點「os_kajiwara」：賽琳·吳「紅燈熄了」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】
- 軟斷點「os_sumire」：賽琳·吳「紅燈熄了」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】
- 軟斷點「ex_kajiwara」：賽琳·吳「紅燈熄了」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】

## 每一條

- org_hive（origin）蜂巢的開場：
- org_oldport（origin）舊港的開場：
- pth_gunner（path）槍手「最後一發」：試槍：check → 試槍：check → （沒有開著的任務點）
- pth_performer（path）名媛「第零號面具」：卡住：開不了任務點：你不在這個任務點的地方。
- fx_lian（fixer）阿蓮「帳」：行規：check → 卡住：走不到標記：走不到那裡。
- fx_lu（fixer）陸伯「規矩」：（沒有開著的任務點）
- fd_lian（fixer）阿蓮「櫃檯底下」：（沒有開著的任務點）
- fd_mara（fixer）瑪拉「路邊的營火」：（沒有開著的任務點）
- cp_zero（partner）零「聽見」：吻：check → 吻：check → 吻：check → 吻：check → 卡住：開不了任務點：零「聽見」正在進行，先把這一步做完。
- cp_amber（partner）琥珀「哪一個是我」：
- cp_yuzu（partner）柚「前輩坐在台下」：
- cp_mashiro_mech（partner）真白「雛」：
- rg_mommy（rogue）媽咪：
- rg_everyone（rogue）大家：
- rg_majesty（rogue）陛下：
- rg_alleyes（rogue）@all_eyes：
- rg_roam（rogue）到哪算哪：
- rg_curio（rogue）第七號抽屜：（沒有開著的任務點）
- rg_july（rogue）下個月的封面：（沒有開著的任務點）
- rg_next（rogue）隔簾後面叫號：（沒有開著的任務點）
- rg_encore（rogue）再一首：（沒有開著的任務點）
- rg_paladin（rogue）再守一夜：（沒有開著的任務點）
- rg_atelier（rogue）一場沒有人失禮的茶會：（沒有開著的任務點）
- fc_kunlun（faction）崑崙智造：回傳：試用一把有槍靈的槍：check → 試用一把有槍靈的槍：青鸞的人格：毒舌 → （沒有開著的任務點）
- fc_eden（faction）伊甸園：資產：回收員的見習：硬闖 → 回收員的見習：硬闖：combat → 戰鬥 lose → 戰敗 → 回收員的見習：硬闖：combat → 戰鬥 lose → 戰敗 → 回收員的見習：硬闖：combat → 戰鬥 lose → 戰敗 → 回收員的見習：硬闖：combat → 戰鬥 lose → 戰敗 → 回收員的見習：硬闖：combat → 戰鬥 lose → 戰敗
- fc_chrome（faction）無宿眾：更多：熔爐的黑拳：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景 → 戰敗 → 熔爐的黑拳：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景 → 戰敗 → 熔爐的黑拳：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景 → 戰敗 → 熔爐的黑拳：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景 → 戰敗 → 熔爐的黑拳：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景 → 戰敗 → 熔爐的黑拳：combat → 戰鬥 lose → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 事件 df_chrome_forge_pit → 場景 → 戰敗
- fc_rose（faction）野薔薇：一家人：
- fc_doujin（faction）同人眾：壁社團：卡住：開不了任務點：你不在這個任務點的地方。
- fc_banquet（faction）夜宴社：品味：品味的考驗：誘惑 → 品味的考驗：誘惑 → （沒有開著的任務點）
- fc_sweetheart（faction）甜心食品：我們很遺憾：夜班與笑容考核：check → 夜班與笑容考核：check → 夜班與笑容考核：check → （沒有開著的任務點）
- oth_peach7（other）桃子屋的第七號：她對著監視器說話：向店長借這一週的監視器錄影 → 她對著監視器說話：向店長借這一週的監視器錄影 → 她對著監視器說話：向店長借這一週的監視器錄影 → 織女要回收她：跟回收的人談 → 織女要回收她：擋住回收機娘 → 擋住回收機娘：combat → 戰鬥 lose → 戰敗 → 擋住回收機娘：combat → 戰鬥 lose → 戰敗 → 擋住回收機娘：combat → 戰鬥 lose → 戰敗 → 擋住回收機娘：combat → 戰鬥 lose → 戰敗
- bq_zero（bond）零「貼在耳邊」：卡住：開不了任務點：你不在這個任務點的地方。
- bq_amber（bond）琥珀「第七張面具」：新的名字：念出來 → 新的名字：念錯了，請她再說一次 → 卡住：開不了任務點：現在還不到這一步的時候。
- bq_yuzu（bond）柚「都可以」：他還是她：說「叫你自己想要的 → （沒有開著的任務點）
- bq_chihaya（bond）白鷺千早「規矩」：今晚的規矩：把茶喝完，說規矩都照辦 → （沒有開著的任務點）
- nb_lulu（bond）露露「撫卹金的帳」：催繳單：吃完她推過來的派，之後再看 → 卡住：開不了任務點：你不在這個任務點的地方。
- nb_nagi（bond）凪「最後一章」：卡住：開不了任務點：你不在這個任務點的地方。
- bq_lenora（bond）蕾諾拉「大廳的客人」：卡住：開不了任務點：你不在這個任務點的地方。
- bq_maggie（bond）瑪姬「看清楚再畫」：草稿：問她想畫誰 → （沒有開著的任務點）
- bq_k（bond）K「不准站在背後」：那一格：指出最不像的那一格，說明為什麼 → （沒有開著的任務點）
- bq_rosa（bond）蘿莎「來，坐下」：糖：請她坐下，自己站著替她倒茶 → （沒有開著的任務點）
- bq_camilla（bond）卡蜜拉「新的感覺」：一杯茶：把茶喝完，說「茶很好 → （沒有開著的任務點）
- os_hikaru（bond）天羽光「十分鐘」：搭上：只是坐著，陪她聽完那個聲音 → 搭上：斷開橋，關掉休息室的燈，和天羽光並排躺下，由你主導 → 搭上：只是坐著，陪她聽完那個聲音 → 卡住：開不了任務點：現在還不到這一步的時候。
- os_selin（bond）賽琳·吳「紅燈熄了」：
- os_kajiwara（bond）梶原沙耶「這件事要看情況」：
- os_sumire（bond）菫「連發訊息」：
- ex_kajiwara（bond）梶原沙耶「不出勤的一夜」：
