# 0s 內海：natural

自動產生（tests/real-ai/inner-sea.test.ts；2026-12-10T09:18:41.383Z）。AI 開（正式的服務商）；存檔 dev/reports/0s-saves/late-pleasure.json。

## 繞過（系統報告，摘要「（繞過）」；action 是 test.sea_*，網內進行中的那一筆是 netrun.sea_bypass）

- （讀回存檔）過礁第 2 段沒過，讀回這一段開始前的狀態、亂數往前 3 步再擲。
- netrun.sea_bypass：網內地圖 m8 的 11 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- netrun.sea_bypass：網內地圖 m10 的 5 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- test.sea_advance：亂數往前 6 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_servo/ai_veteran/ai_oath }（colony.enter 是 launch 開的，它的觸發點沒進導演）。
- test.sea_advance：亂數往前 9 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_lounge/ai_dose/ai_oath }（colony.enter 是 launch 開的，它的觸發點沒進導演）。

## 涵蓋率

- 流竄 AI 見到 6 位：神父不在（ai_absolve；搭話 1；事件 無）；典藏室（ai_curio；搭話 1；事件 無）；荊棘小姐（ai_threshold；搭話 1；事件 無）；鏘！（ai_servo；搭話 1；事件 無）；長官（ai_veteran；搭話 1；事件 無）；這杯我請（ai_oath；搭話 1；事件 無）
- 蠱惑事件（rogue_ai 範圍）3 件：wa_col_stay［o1「往出口走」跟著走］；wa_col_stay_leave［o2「走出去」拒絕］；nt_colony_stall［o1「坐下來談」跟著走］
- 事件開過：hm_res_hiding×5、cm_net_patrol×1、cm_net_trace60×1、wa_col_stay×2、wa_col_stay_leave×1、nt_deep_logout×1、nt_colony_stall×1
- 深海海域 1 個：sea_3（溫水灣 {"warm":true}）；三選一：無
- 群落（四軸）拜訪：無
- 戰鬥 0 場：無
- rg_* 任務起了 3 條：rg_absolve（active；做了 1 點）、rg_curio（active；做了 1 點）、rg_thorn（active；做了 2 點）
- 報告種類：test.late_affinity×315、test.effect×90、grid.move×31、quest.seen×16、quest.start×13、bill.settle×13、event.open×12、colony.talk×12、event.close×11、roster.join×10、gear.kit×10、quest.intro×7、text.fill×7、world.arrive×6、world.enter×6、game.new×5、creation.commit×5、home.enter×5、home.exit×5、quest.skip×5、test.late_money×5、test.late_rep×5、test.late_sink×5、test.late_insight×5、test.late_favor×5、test.late_flags×5、test.late_time×5、quest.posted×5、npc.life×5、netrun.descend×4、quest.node×4、dive.enter×3、reef.leg×3、colony.enter×3、home.weekly×3、quest.open×3、dive.exit×2、dive.go×2、reef.buy×2、reef.start×2、netrun.enter×2、netrun.trace×2、netrun.sea_bypass×2、netrun.end×2、colony.rest×2、colony.stall×2、test.sea_advance×2、test.sea_wall×2、free×1、form.fill×1、reef.done×1、wreck.enter×1、wreck.wall×1、colony.unplug×1、colony.dive×1、deep.sea×1、netrun.use×1、deep.choice×1、deep.end×1、colony.sea_trigger×1

## 發現（被擋下的動作、錯誤、軟斷點）

- ［租來的甲板去鯨落］被擋下或出錯：這裡只有自己的甲板進得去：租來的甲板不行。
- ［前往 b_hive_west］被擋下或出錯：走不過去（甜心食品：我們很遺憾正在進行，先把這一步做完。）
- 任務 rg_absolve 的點「最後一通電話」要在現實，但還在渡口：先離開渡口
- ［繞過：過牆來到渡口］被擋下或出錯：眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。

## 系統面（Player 的檢查）


## 內容面

- （沒有）

## AI 用量

- 55 次呼叫、約 US$0.038、錯誤 0、拒絕 0；重試 0、用規則代替 0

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
- 眼前的事：事件 cm_net_patrol［default・第 1／1 段］/o1
- 眼前的事：事件 cm_net_trace60［default・第 1／1 段］/o2
- 眼前的事：事件 wa_col_stay［default・第 1／1 段］/o1（跟著走）、事件 wa_col_stay_leave［default・第 1／1 段］/o2（拒絕）
- —— 渡口第 1 次：站著 神父不在（ai_absolve）、典藏室（ai_curio）、荊棘小姐（ai_threshold）
- 格子上看得到的人：神父不在@1,1、典藏室@4,1
- —— rg_* 任務：rg_absolve（active；開著 1）、rg_curio（active；開著 1）、rg_thorn（active；開著 1）
- 【發現】任務 rg_absolve 的點「最後一通電話」要在現實，但還在渡口：先離開渡口
- 拔線沒成：潛入深海、走一個海域再上浮
- 眼前的事：事件 nt_deep_logout［default・第 1／1 段］/o2
- 海域 sea_3（深度 1，海況 wall_quake）；地形 {"warm":true}
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 清視窗前：活動 無
- 沒有要收的視窗（現在沒有開著的任務點。）
- —— 渡口第 101 次：站著 鏘！（ai_servo）、長官（ai_veteran）、這杯我請（ai_oath）
- 格子上看得到的人：鏘！@1,1、長官@4,1
- 眼前的事：事件 nt_colony_stall［default・第 1／1 段］/o1（跟著走）
- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 清視窗前：活動 無
- 沒有要收的視窗（現在沒有開著的任務點。）
- 【發現】［繞過：過牆來到渡口］被擋下或出錯：眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。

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
- 沉船帶：壓力 trace、追蹤度 {"value":55,"peak":55,"marks":[30,60,90],"stage":"suspect","located":null}
- 事件 cm_net_trace60 選「塞錢給他」→ 沒有開線；最後幾份報告：netrun.trace：追蹤度 70。｜event.open：一個化身從天花板的節點垂下來，SKIN 是公司配發的灰色款，名牌上寫著值班工程師。他說他今晚只想準時下班，你現在走，他就當沒看到。｜text.fill：文字換成新寫的（event_open）。｜event.close：塞錢給他。失去：帳戶 500。追蹤度：−10。
- 〔在接縫前〕現金 10870、帳戶 29200；在 b_reef_whalefall／F2；活動 netrun、dive；deck_grade 1；潛入 own（潛艙店）；格子 l4(5,1)
- 〔過牆之後〕現金 10870、帳戶 29200；在 b_reef_whalefall／F2；活動 colony、dive；deck_grade 1；潛入 own（潛艙店）；格子 shore(1,3)
- 到渡口：flag story:wall_crossed true、visit {"id":"c1","site":"ns_wall_ferry","map":"m9","since":28724,"wall":true,"ais":["ai_absolve","ai_curio","ai_threshold"],"origin":{"by":"wreck","ref":"wall"}}
- 搭話 神父不在（第 1 次）：quest.start：神父不在開口了。「神父不在」開始了。｜quest.seen：任務日誌有了新的進度。
- 搭話 神父不在（第 2 次）：colony.talk：你走向神父不在，搭了話。
- 搭話 典藏室（第 1 次）：quest.start：典藏室開口了。「第七號抽屜」開始了。｜quest.seen：任務日誌有了新的進度。
- 搭話 典藏室（第 2 次）：colony.talk：你走向典藏室，搭了話。
- 搭話 荊棘小姐（第 1 次）：quest.start：荊棘小姐開口了。「荊棘小姐」開始了。｜quest.seen：任務日誌有了新的進度。
- 搭話 荊棘小姐（第 2 次）：colony.talk：你走向荊棘小姐，搭了話。
- —— 繞過造訪 1（讀回 dev/reports/0s-saves/late-hive.json）——
- —— 繞過造訪 2（讀回 dev/reports/0s-saves/late-hive.json）——
- 事件 wa_col_maid_atelier_tea：這一趟沒有出現（要求 {"all","of":[{"flag","key":"story:wall_crossed"},{"any","of":[{"lure_count","ai":"ai_homemaker","follow_min":1},{"lure_count","ai":"ai_atelier","follow_min":1}]）
- 事件 wa_col_justice_rescue：這一趟沒有出現（要求 {"all","of":[{"flag","key":"story:wall_crossed"},{"lure_count","ai":"ai_sentinel","follow_min":1}]}）
- 事件 wa_col_xian_firstsight：這一趟沒有出現（要求 {"all","of":[{"flag","key":"story:wall_crossed"},{"any","of":[{"lure_count","ai":"ai_zenith","follow_min":1},{"lure_count","ai":"ai_avatar","follow_min":1}]}]}）
- 進渡口那一刻的觸發點 colony（自然路線過牆，沒有補發）：這一趟自然進渡口之後開的 wa_*／nt_colony 事件 wa_col_stay、wa_col_stay_leave（含繞過造訪的）

## 渡口搭話的結果

- 第 1 次搭話 神父不在（ai_absolve）：quest.start：神父不在開口了。「神父不在」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 神父不在（ai_absolve）：colony.talk：你走向神父不在，搭了話。
- 第 1 次搭話 典藏室（ai_curio）：quest.start：典藏室開口了。「第七號抽屜」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 典藏室（ai_curio）：colony.talk：你走向典藏室，搭了話。
- 第 1 次搭話 荊棘小姐（ai_threshold）：quest.start：荊棘小姐開口了。「荊棘小姐」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 荊棘小姐（ai_threshold）：colony.talk：你走向荊棘小姐，搭了話。
- 第 1 次搭話 鏘！（ai_servo）：quest.start：鏘！開口了。「摸得到接縫的地方」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 鏘！（ai_servo）：colony.talk：你走向鏘！，搭了話。
- 第 1 次搭話 長官（ai_veteran）：quest.start：長官開口了。「准你稍息」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 長官（ai_veteran）：colony.talk：你走向長官，搭了話。
- 第 1 次搭話 這杯我請（ai_oath）：quest.start：這杯我請開口了。「這杯我請」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 2 次搭話 這杯我請（ai_oath）：colony.talk：你走向這杯我請，搭了話。

## 任務點紀錄

- rg_absolve：最後一通電話：check → （沒有開著的任務點）
- rg_curio：第一格抽屜：check → （沒有開著的任務點）
- rg_thorn：開花的刺：開了就結算（沒有視窗；之後 active，開著 ① 校準紀錄） → ① 校準紀錄：check → （沒有開著的任務點）
