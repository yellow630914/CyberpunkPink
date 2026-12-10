# 0s 內海：natural

自動產生（tests/real-ai/inner-sea.test.ts；2026-12-10T06:16:54.715Z）。AI 關；存檔 dev/reports/0s-saves/late-pleasure.json。

## 繞過（系統報告，摘要「（繞過）」；action 是 test.sea_*，網內進行中的那一筆是 netrun.sea_bypass）

- （讀回存檔）過礁第 2 段沒過，讀回這一段開始前的狀態、亂數往前 3 步再擲。
- netrun.sea_bypass：網內地圖 m8 的 11 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- netrun.sea_bypass：網內地圖 m10 的 6 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- test.sea_advance：亂數往前 6 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_servo/ai_veteran/ai_oath }（colony.enter 是 launch 開的，它的觸發點沒進導演）。
- test.sea_advance：亂數往前 9 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_lounge/ai_dose/ai_oath }（colony.enter 是 launch 開的，它的觸發點沒進導演）。
- test.sea_advance：亂數往前 12 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_paladin/ai_veteran/ai_avatar }（colony.enter 是 launch 開的，它的觸發點沒進導演）。

## 涵蓋率

- 流竄 AI 見到 9 位：到哪算哪（ai_roam；搭話 1；事件 無）；這杯我請（ai_oath；搭話 3；事件 無）；姐姐大人（ai_mentor；搭話 1；事件 無）；鏘！（ai_servo；搭話 1；事件 無）；長官（ai_veteran；搭話 2；事件 無）；今晚幾位（ai_lounge；搭話 1；事件 無）；暈（ai_dose；搭話 1；事件 無）；寧死不屈（ai_paladin；搭話 1；事件 無）；初見（ai_avatar；搭話 1；事件 無）
- 蠱惑事件（rogue_ai 範圍）2 件：nt_colony_stall［o1「坐下來談」跟著走；o3「點頭走開」拒絕；o3「點頭走開」拒絕］；wa_col_stay［o3「再待一會兒」拒絕］
- 事件開過：hm_res_hiding×6、nt_wreck_imprint×1、cm_net_trace60×1、nt_colony_stall×3、cm_client_extra×1、wa_col_stay×1
- 深海海域 1 個：sea_1（繫泊林 {"tether":true}）；三選一：無
- 群落（四軸）拜訪：無
- 戰鬥 0 場：無
- rg_* 任務起了 3 條：rg_bigsis（active；做了 2 點）、rg_roam（active；做了 7 點）、rg_treat（done；做了 4 點）
- 報告種類：test.late_affinity×378、test.effect×108、grid.move×40、quest.seen×29、colony.talk×24、quest.start×20、bill.settle×16、event.open×13、event.close×13、roster.join×12、quest.intro×8、quest.node×8、npc.life×7、world.arrive×7、game.new×6、creation.commit×6、home.enter×6、home.exit×6、quest.skip×6、test.late_money×6、test.late_rep×6、test.late_sink×6、test.late_insight×6、test.late_favor×6、test.late_flags×6、test.late_time×6、quest.posted×6、world.enter×6、quest.open×6、netrun.descend×4、colony.enter×4、colony.rest×4、home.weekly×4、colony.stall×4、quest.act×4、commission.enter×4、commission.face×4、commission.branch×4、commission.retreat×4、rewind×4、dive.enter×3、reef.leg×3、netrun.trace×3、test.sea_advance×3、test.sea_wall×3、colony.sea_trigger×3、dive.exit×2、dive.go×2、reef.buy×2、reef.start×2、netrun.enter×2、netrun.sea_bypass×2、netrun.end×2、free×1、reef.done×1、wreck.enter×1、wreck.wall×1、colony.unplug×1、colony.dive×1、deep.sea×1、netrun.use×1、deep.choice×1、deep.end×1、quest.leave×1、world.leave×1

## 發現（被擋下的動作、錯誤、軟斷點）

- ［租來的甲板去鯨落］被擋下或出錯：這裡只有自己的甲板進得去：租來的甲板不行。
- ［前往 b_hive_west］被擋下或出錯：走不過去（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 任務 rg_bigsis 的點「肩上的手」要在現實，但還在渡口：先離開渡口

## 系統面（Player 的檢查）


## 內容面

- （沒有）

## AI 用量

- 0 次呼叫、約 US$0.000、錯誤 0、拒絕 0；重試 0、用規則代替 0

## 路線紀錄

- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 【發現】［租來的甲板去鯨落］被擋下或出錯：這裡只有自己的甲板進得去：租來的甲板不行。
- 換存檔：自己的甲板
- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 清視窗前：活動 無
- 沒有要收的視窗（現在沒有開著的任務點。）
- 【發現】［前往 b_hive_west］被擋下或出錯：走不過去（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 眼前的事：任務開頭
- 清視窗前：活動 無
- 沒有要收的視窗（現在沒有開著的任務點。）
- 第 1／3 段（DC 16、4 級）：露 擲 潛行（躲開掃蕩）（成功率 35%）
- 第 2／3 段（DC 16、4 級）：露 擲 潛行（躲開掃蕩）（成功率 35%）
- 第 2 段沒過（第 1 次），讀回重擲
- 第 3／3 段（DC 16、4 級）：露 擲 潛行（躲開掃蕩）（成功率 35%）
- 眼前的事：事件 nt_wreck_imprint［default・第 1／1 段］/o1
- 眼前的事：事件 cm_net_trace60［default・第 1／1 段］/o2
- —— 渡口第 1 次：站著 到哪算哪（ai_roam）、這杯我請（ai_oath）、姐姐大人（ai_mentor）
- 格子上看得到的人：到哪算哪@1,1、這杯我請@4,1
- 眼前的事：事件 nt_colony_stall［default・第 1／1 段］/o1（跟著走）
- —— rg_* 任務：rg_bigsis（active；開著 1）、rg_roam（active；開著 1）、rg_treat（active；開著 1）
- 【發現】任務 rg_bigsis 的點「肩上的手」要在現實，但還在渡口：先離開渡口
- 拔線沒成：潛入深海、走一個海域再上浮
- 海域 sea_1（深度 1，海況 neap）；地形 {"tether":true}
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 眼前的事：事件 cm_client_extra［default・第 1／1 段］/o1、副本撤退
- 眼前的事：副本撤退
- 眼前的事：副本撤退
- 眼前的事：副本撤退
- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 清視窗前：活動 無
- 沒有要收的視窗（現在沒有開著的任務點。）
- —— 渡口第 101 次：站著 鏘！（ai_servo）、長官（ai_veteran）、這杯我請（ai_oath）
- 格子上看得到的人：鏘！@1,1、長官@4,1
- 眼前的事：事件 nt_colony_stall［default・第 1／1 段］/o3（拒絕）
- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 清視窗前：活動 無
- 沒有要收的視窗（現在沒有開著的任務點。）
- —— 渡口第 102 次：站著 今晚幾位（ai_lounge）、暈（ai_dose）、這杯我請（ai_oath）
- 眼前的事：事件 wa_col_stay［default・第 1／1 段］/o3（拒絕）
- 格子上看得到的人：今晚幾位@1,1、暈@4,1
- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 清視窗前：活動 無
- 沒有要收的視窗（現在沒有開著的任務點。）
- —— 渡口第 103 次：站著 寧死不屈（ai_paladin）、長官（ai_veteran）、初見（ai_avatar）
- 格子上看得到的人：寧死不屈@1,1、長官@4,1
- 眼前的事：事件 nt_colony_stall［default・第 1／1 段］/o3（拒絕）

## 自然路線的逐步紀錄

- driveTargets 的區：hive、oldport、kabuki42、sakuramachi、rustbelt、under、glass_shore、crown；有 inner_sea：false；有 b_reef_whalefall：false
- driveBlock(b_reef_whalefall)：「鯨落在內海裡，車開不進網內。」
- world.arrive(b_reef_whalefall)：沒有被擋（草稿做得出來）
- move 效果（來源 ai）：errors「effects[0]：鯨落在內海裡，要從潛入的去處進去」；changes 0 筆
- move 效果（來源 builtin）：errors「effects[0]：鯨落在內海裡，要從潛入的去處進去」；changes 0 筆
- world.arrive 的草稿提交之後：位置 b_reef_whalefall／區 inner_sea；活動 無
- 自由行動「我前往鯨落」：status applied；位置 b_kabuki42_lower → b_kabuki42_lower（AI 關著只走規則，AI 寫的 move 指示要有 AI 才驗）
- 〔進潛艙店（late-pleasure，沒有自己的甲板）〕現金 6500、帳戶 28900；在 b_hive_west／F2；活動 無；deck_grade 0；潛入 無；格子 main(4,5)
- 潛入選項：潛艙店（費用 30、押金 50、租 潛艙店的租用甲板、安全 1）；甲板來源 rental；現金要 80；能潛 true；擋「無」
- 〔租甲板潛入之後〕現金 6420、帳戶 28900；在 b_hive_west／F2；活動 dive；deck_grade 1；潛入 rental（潛艙店）；格子 main(4,5)
- 現金 6500 → 6420（差 -80；預期費用 30＋押金 50 = −80）
- 潛入的去處 1 個：鯨落（ns_reef_whalefall／block／need deck／這裡只有自己的甲板進得去：租來的甲板不行。）
- 租來的甲板去鯨落：goBlock =「這裡只有自己的甲板進得去：租來的甲板不行。」
- 登出：現金 6420 → 6470（差 50；預期押金 +50 退回）；潛入 結束
- —— 換成有自己甲板的存檔（dev/reports/0s-saves/late-hive.json）——
- 〔進潛艙店（有自己的甲板）〕現金 11500、帳戶 29700；在 b_hive_west／F2；活動 無；deck_grade 1；潛入 無；格子 main(4,5)
- 潛入選項：甲板來源 own；費用 30、押金 0、現金要 30；能潛 true；擋「無」
- 現金 11500 → 11470（差 -30；預期費用 −30、不收押金）
- 潛入的去處：鯨落（去得了）
- 〔到了鯨落〕現金 11470、帳戶 29700；在 b_reef_whalefall／街上；活動 dive；deck_grade 1；潛入 own（潛艙店）；格子 main(6,0)
- 鯨落的版面標記：E1「看門狗的門」@6,0、F1「窩」@1,1、F2「蚌殼市的老攤」@3,1、F3「洗錢櫃台」@5,1、F4「後門寄放處」@7,1、F5「暗礁的牆報」@9,1、F6「酒館「斷線」」@1,7、F7「簾口的領位員」@2,7、F8「試程式的空地」@6,7、F9「沉船帶的閘口」@10,7
- 〔站在 F2〕現金 11470、帳戶 29700；在 b_reef_whalefall／F2；活動 dive；deck_grade 1；潛入 own（潛艙店）；格子 main(3,1)
- reefView.buy：蚌殼市的老攤 價 600，擋「無」；開始過礁：在水道口，擋「要一張有效的水道圖。」
- 買水道圖：現金 11470 → 10870（差 -600；預期 −600）；水道圖 {"reach":"wall","until":32944,"minutesLeft":4320}
- 開始過礁前：擋「無」
- 〔開始過礁之後〕現金 10870、帳戶 29700；在 b_reef_whalefall／F2；活動 reef、dive；deck_grade 1；潛入 own（潛艙店）；格子 main(3,1)
- 〔過礁之後〕現金 10870、帳戶 29700；在 b_reef_whalefall／F2；活動 netrun、dive；deck_grade 1；潛入 own（潛艙店）；格子 l1(9,6)
- 沉船帶：壓力 trace、追蹤度 {"value":40,"peak":40,"marks":[30,60,90],"stage":"suspect","located":null}
- 事件 cm_net_trace60 選「塞錢給他」→ 沒有開線；最後幾份報告：netrun.descend：穿過閘門，到了底艙。追蹤度沒有歸零。｜netrun.trace：追蹤度 70。｜event.open：一個化身從天花板的節點垂下來，SKIN 是公司配發的灰色款，名牌上寫著值班工程師。他說他今晚只想準時下班，你現在走，他就當沒看到。｜event.close：塞錢給他。失去：帳戶 500。追蹤度：−10。
- 〔在接縫前〕現金 10870、帳戶 29200；在 b_reef_whalefall／F2；活動 netrun、dive；deck_grade 1；潛入 own（潛艙店）；格子 l4(5,1)
- 〔過牆之後〕現金 10870、帳戶 29200；在 b_reef_whalefall／F2；活動 colony、dive；deck_grade 1；潛入 own（潛艙店）；格子 shore(1,3)
- 到渡口：flag story:wall_crossed true、visit {"id":"c1","site":"ns_wall_ferry","map":"m9","since":28724,"wall":true,"ais":["ai_roam","ai_oath","ai_mentor"],"origin":{"by":"wreck","ref":"wall"}}
- 搭話 到哪算哪（第 1 次）：quest.start：到哪算哪開口了。「到哪算哪」開始了。｜quest.seen：任務日誌有了新的進度。
- 搭話 到哪算哪（第 2 次）：colony.talk：你走向到哪算哪，搭了話。
- 搭話 這杯我請（第 1 次）：quest.start：這杯我請開口了。「這杯我請」開始了。｜quest.seen：任務日誌有了新的進度。
- 搭話 這杯我請（第 2 次）：colony.talk：你走向這杯我請，搭了話。
- 搭話 姐姐大人（第 1 次）：quest.start：姐姐大人開口了。「姐姐大人」開始了。｜quest.seen：任務日誌有了新的進度。
- 搭話 姐姐大人（第 2 次）：colony.talk：你走向姐姐大人，搭了話。
- —— 繞過造訪 1（讀回 dev/reports/0s-saves/late-hive.json）——
- —— 繞過造訪 2（讀回 dev/reports/0s-saves/late-hive.json）——
- —— 繞過造訪 3（讀回 dev/reports/0s-saves/late-hive.json）——
- 事件 wa_col_maid_atelier_tea：這一趟沒有出現（要求 {"all","of":[{"flag","key":"story:wall_crossed"},{"any","of":[{"lure_count","ai":"ai_homemaker","follow_min":1},{"lure_count","ai":"ai_atelier","follow_min":1}]）
- 事件 wa_col_justice_rescue：這一趟沒有出現（要求 {"all","of":[{"flag","key":"story:wall_crossed"},{"lure_count","ai":"ai_sentinel","follow_min":1}]}）
- 事件 wa_col_xian_firstsight：這一趟沒有出現（要求 {"all","of":[{"flag","key":"story:wall_crossed"},{"any","of":[{"lure_count","ai":"ai_zenith","follow_min":1},{"lure_count","ai":"ai_avatar","follow_min":1}]}]}）
- 進渡口那一刻的觸發點 colony（自然路線過牆，沒有補發）：這一趟自然進渡口之後開的 wa_*／nt_colony 事件 wa_col_stay（含繞過造訪的）

## 渡口搭話的結果

- 第 1 次搭話 到哪算哪（ai_roam）：quest.start：到哪算哪開口了。「到哪算哪」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 到哪算哪（ai_roam）：colony.talk：你走向到哪算哪，搭了話。
- 第 1 次搭話 這杯我請（ai_oath）：quest.start：這杯我請開口了。「這杯我請」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 這杯我請（ai_oath）：colony.talk：你走向這杯我請，搭了話。
- 第 1 次搭話 姐姐大人（ai_mentor）：quest.start：姐姐大人開口了。「姐姐大人」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 姐姐大人（ai_mentor）：colony.talk：你走向姐姐大人，搭了話。
- 第 1 次搭話 鏘！（ai_servo）：quest.start：鏘！開口了。「摸得到接縫的地方」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 鏘！（ai_servo）：colony.talk：你走向鏘！，搭了話。
- 第 1 次搭話 長官（ai_veteran）：quest.start：長官開口了。「准你稍息」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 長官（ai_veteran）：colony.talk：你走向長官，搭了話。
- 第 1 次搭話 這杯我請（ai_oath）：quest.start：這杯我請開口了。「這杯我請」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 這杯我請（ai_oath）：colony.talk：你走向這杯我請，搭了話。
- 第 1 次搭話 今晚幾位（ai_lounge）：quest.start：今晚幾位開口了。「今晚幾位」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 今晚幾位（ai_lounge）：colony.talk：你走向今晚幾位，搭了話。
- 第 1 次搭話 暈（ai_dose）：quest.start：暈開口了。「暈」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 暈（ai_dose）：colony.talk：你走向暈，搭了話。
- 第 1 次搭話 這杯我請（ai_oath）：quest.start：這杯我請開口了。「這杯我請」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 這杯我請（ai_oath）：colony.talk：你走向這杯我請，搭了話。
- 第 1 次搭話 寧死不屈（ai_paladin）：quest.start：寧死不屈開口了。「再守一夜」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 寧死不屈（ai_paladin）：colony.talk：你走向寧死不屈，搭了話。
- 第 1 次搭話 長官（ai_veteran）：quest.start：長官開口了。「准你稍息」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 長官（ai_veteran）：colony.talk：你走向長官，搭了話。
- 第 1 次搭話 初見（ai_avatar）：quest.start：初見開口了。「SKIN 的後面是誰」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 初見（ai_avatar）：colony.talk：你走向初見，搭了話。

## 任務點紀錄

- rg_bigsis：肩上的手：開了就結算（沒有視窗；之後 active，開著 ① 金牌教練的教室） → ① 金牌教練的教室：check → （沒有開著的任務點）
- rg_roam：遠處的營火：開了就結算（沒有視窗；之後 active，開著 ① 第一條推薦路線） → ① 第一條推薦路線：check → ② 送雅各出城：commission → ② 送雅各出城：commission → ② 送雅各出城：commission → ② 送雅各出城：commission → ② 送雅各出城：開不了任務點（到哪算哪正在進行，先把這一步做完。）
- rg_treat：滿著的那一杯：開了就結算（沒有視窗；之後 active，開著 ① 第一張會員卡） → ① 第一張會員卡：check → ② 老船工阿海：替他付 → ③ 帳本的最後一頁：替牠討最後一筆，好好談 → （done：討最後一筆）
