# 0s 任務巡覽 片 1（47 條）

自動產生（tests/real-ai/quest-sweep.test.ts；2026-12-09T20:55:20.992Z）。繞過：任務線直接寫成進行中、任務點用 world.arrive 直接到。

## 概況

- 任務線 47；做了的任務點 11；走完 0；卡住 6；沒有開著的點 17；帶 AI 正文的報告 75
- AI：89 次呼叫、約 US$0.046、錯誤 0、拒絕 0；重試 1、用規則代替 0
- 卡住的原因：開不了任務點：你不在這個任務點的地方。×4；走不到標記：蜜腺生技：白袍正在進行，先把這一步做完。×1；走不到標記：黑泉能源：乾淨的土地正在進行，先把這一步做完。×1

## 內容面

- （沒有）

## 系統面

- 【refused】［os_touka］任務（quest.node）：被擋下（找不到對象（$pc）：場景的對象要是已經在場的人。找不到對象（npc_touka）：場景的對象要是已經在場的人。）
- 軟斷點「os_touka」：任務：quest.node 沒有套用（refused：找不到對象（$pc）：場景的對象要是已經在場的人。找不到對象（npc_touka）：場景的對象要是已經在場的人。）【at Player.narrate (/home/user/CyberpunkPink/engine/tests/real-ai/player.ts:127:41) ← at process.processTicksAndRejections (node:internal/process/task_queues:103:5)】
- 軟斷點「os_baiwei」：榊冬華「恢復室的小蛋糕」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】
- 軟斷點「os_runa」：榊冬華「恢復室的小蛋糕」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】
- 軟斷點「os_jess」：榊冬華「恢復室的小蛋糕」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】
- 軟斷點「ex_kate」：榊冬華「恢復室的小蛋糕」正在進行，先把這一步做完。【at Game.commit (/home/user/CyberpunkPink/engine/src/shell/game.ts:790:22) ← at /home/user/CyberpunkPink/engine/tests/real-ai/quest-sweep.test.ts:121:13】

## 每一條

- org_corp（origin）企業出身的開場：
- org_sakura（origin）櫻町的開場：
- pth_pilot（path）機師「再開一次」：機師艙：撬開艙門 → （沒有開著的任務點）
- pth_fixer（path）掮客「第九個位子」：轉介：check → （沒有開著的任務點）
- fx_monroe（fixer）夢露「第四次」：（沒有開著的任務點）
- fx_viv（fixer）薇薇安·柯爾「回去或毀了它」：（沒有開著的任務點）
- fd_monroe（fixer）夢露「半夢的鑰匙」：（沒有開著的任務點）
- fd_eliza（fixer）伊萊莎·瓦爾加「第四排第七格」：（沒有開著的任務點）
- cp_cheng（partner）澄「還活著的那一個」：卡住：開不了任務點：你不在這個任務點的地方。
- cp_akari（partner）燈「讓歌被聽到」：
- cp_rei（partner）久我玲「家屬欄」：七筆外包費：check → 七筆外包費：check → 七筆外包費：check → 七筆外包費：check → （沒有開著的任務點）
- ntr_ray（other）雷 × 奈奈：兩邊押注的第三邊：卡住：開不了任務點：你不在這個任務點的地方。
- rg_bigsis（rogue）姐姐大人：
- rg_treat（rogue）這杯我請：
- rg_yours（rogue）您的：
- rg_onair（rogue）本台：
- rg_newissue（rogue）新刊：
- rg_awoo（rogue）月亮底下的追獵：卡住：開不了任務點：你不在這個任務點的地方。
- rg_unit07（rogue）第七號機：（沒有開著的任務點）
- rg_xian（rogue）雲上的背影：（沒有開著的任務點）
- rg_lounge（rogue）今晚幾位：（沒有開著的任務點）
- rg_purify（rogue）祓一祓：（沒有開著的任務點）
- rg_queen（rogue）門前：（沒有開著的任務點）
- fc_nectar（faction）蜜腺生技：白袍：試驗田的夜班：commission → 副本撤退 → 試驗田的夜班：commission → 副本撤退 → 試驗田的夜班：commission → 副本撤退 → 試驗田的夜班：commission → 副本撤退 → 卡住：走不到標記：蜜腺生技：白袍正在進行，先把這一步做完。
- fc_blackspring（faction）黑泉能源：乾淨的土地：精煉廠的護衛：檢查站：用隱匿遮好 → 精煉廠的護衛：commission → 副本撤退 → 精煉廠的護衛：commission → 副本撤退 → 精煉廠的護衛：commission → 事件 cm_civilian_witness → 副本撤退 → 精煉廠的護衛：commission → 副本撤退 → 卡住：走不到標記：黑泉能源：乾淨的土地正在進行，先把這一步做完。
- fc_tokko（faction）特攻姬：街上的日本：
- fc_festival（faction）祭典組：因為想：
- fc_guard（faction）親衛隊：上面：
- fc_angel（faction）天使急救：保單範圍：
- fc_police（faction）市警：按合約辦事：
- oth_return（other）回頭路：
- bq_cheng（bond）澄「那一圈」：
- bq_akari（bond）燈「安可」：
- bq_shiori（bond）詩織「窗邊」：
- bq_viv（bond）薇薇安·柯爾「沒有羞辱」：
- bq_lulu（bond）露露「吃飽沒」：
- bq_nagi（bond）凪「請注意場合」：卡住：開不了任務點：你不在這個任務點的地方。
- bq_fengfeng（bond）縫縫「劑量」：藥單：問她為什麼不自己試 → （沒有開著的任務點）
- bq_sanmao（bond）三毛「擠成一團」：小朋友，過來：摸她的耳朵 → 小朋友，過來：摸她的耳朵 → （沒有開著的任務點）
- bq_shentang（bond）沈棠「一筆一筆」：清單：陪她一行一行核對 → （沒有開著的任務點）
- bq_enya（bond）金恩雅「打火機」：火苗：問她妹妹的事 → （沒有開著的任務點）
- bq_dolly（bond）多莉「副駕駛座」：拍立得：把照片貼到牆上，自己寫一行字 → （沒有開著的任務點）
- os_touka（bond）榊冬華「恢復室的小蛋糕」：搭上：和榊冬華並排躺下，由你主導，她每碰到義體或接縫就先道歉一次
- os_baiwei（bond）白薇「這一次沒有紙」：
- os_runa（bond）水城瑠奈「手環放在桌上」：
- os_jess（bond）潔絲「不算欠」：
- ex_kate（bond）凱特·沃克「來我這邊」：
