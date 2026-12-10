# 0s 內海：ferry

自動產生（tests/real-ai/inner-sea.test.ts；2026-12-10T06:16:21.052Z）。AI 關；存檔 dev/reports/0s-saves/late-pleasure.json。

## 繞過（系統報告，摘要「（繞過）」；action 是 test.sea_*，網內進行中的那一筆是 netrun.sea_bypass）

- test.sea_deck：主角沒有甲板，把入門甲板（cyb_starter_deck_100）直接放進腦部；正式包裡這個出身沒有白給的甲板，也沒有人走過去義體店買。
- test.sea_kit：背包補三件一級構裝（cs_support_hotline_1、cs_light_blade_1、cs_static_1）；裝上走真的 deck.install。
- test.sea_skills：基本功補到 interface 5、sync 3、composure 3、firearms 3（只補不夠的）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_roam/ai_outlaw/ai_sentinel }（colony.enter 是 launch 開的，它的觸發點沒進導演）。
- netrun.sea_bypass：網內地圖 m4 的 6 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- test.sea_advance：亂數往前 6 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_purify/ai_spotlight/ai_cling }（colony.enter 是 launch 開的，它的觸發點沒進導演）。
- netrun.sea_bypass：網內地圖 m6 的 5 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- test.sea_advance：亂數往前 9 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。

## 涵蓋率

- 流竄 AI 見到 6 位：到哪算哪（ai_roam；搭話 1；事件 無）；夜露死苦（ai_outlaw；搭話 1；事件 無）；愛與正義（ai_sentinel；搭話 1；事件 無）；請低頭（ai_purify；搭話 1；事件 無）；本台（ai_spotlight；搭話 1；事件 無）；小尾巴（ai_cling；搭話 1；事件 無）
- 蠱惑事件（rogue_ai 範圍）2 件：nt_colony_stall［o3「點頭走開」拒絕］；wa_col_stay［o3「再待一會兒」拒絕］
- 事件開過：hm_res_hiding×1、nt_colony_stall×1、cm_target_moved×1、wa_col_stay×1
- 深海海域 2 個：sea_3（溫水灣 {"warm":true}）、sea_4（無聲帶 {"silent":true}）；三選一：無
- 群落（四軸）拜訪：無
- 戰鬥 0 場：無
- rg_* 任務起了 6 條：rg_justice（active；做了 1 點）、rg_outlaw（active；做了 1 點）、rg_roam（active；做了 8 點）、rg_onair（active；做了 5 點）、rg_purify（active；做了 1 點）、rg_tail（active；做了 1 點）
- 報告種類：test.late_affinity×63、test.effect×18、grid.move×16、quest.seen×11、quest.start×7、colony.talk×6、quest.open×6、quest.node×6、quest.act×5、event.open×4、event.close×4、commission.enter×4、commission.face×4、commission.branch×4、commission.retreat×4、rewind×4、bill.settle×3、deck.install×3、roster.join×2、npc.life×2、test.sea_wall×2、colony.enter×2、colony.sea_trigger×2、colony.rest×2、colony.stall×2、colony.unplug×2、colony.dive×2、deep.sea×2、netrun.enter×2、netrun.sea_bypass×2、netrun.descend×2、netrun.use×2、netrun.end×2、deep.choice×2、deep.end×2、game.new×1、creation.commit×1、home.enter×1、home.exit×1、quest.intro×1、quest.skip×1、test.late_money×1、test.late_rep×1、test.late_sink×1、test.late_insight×1、test.late_favor×1、test.late_flags×1、test.late_time×1、quest.posted×1、test.sea_deck×1、test.sea_kit×1、test.sea_skills×1、home.weekly×1、quest.leave×1、test.sea_advance×1、opinion.start×1

## 發現（被擋下的動作、錯誤、軟斷點）

- 拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮（共 2 次）

## 系統面（Player 的檢查）


## 內容面

- （沒有）

## AI 用量

- 0 次呼叫、約 US$0.000、錯誤 0、拒絕 0；重試 0、用規則代替 0

## 路線紀錄

- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 補了甲板之後 deck_grade = 1
- —— 渡口第 1 次：站著 到哪算哪（ai_roam）、夜露死苦（ai_outlaw）、愛與正義（ai_sentinel）
- 格子上看得到的人：到哪算哪@1,1、夜露死苦@4,1
- 眼前的事：事件 nt_colony_stall［default・第 1／1 段］/o3（拒絕）
- 【發現】拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮
- 海域 sea_3（深度 1，海況 high_tide）；地形 {"warm":true}
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 第 1 次之後：活動 無；潛入 無
- —— rg_* 任務：rg_justice（active；開著 1）、rg_outlaw（active；開著 1）、rg_roam（active；開著 1）
- 眼前的事：副本撤退
- 眼前的事：副本撤退
- 眼前的事：事件 cm_target_moved［default・第 1／1 段］/o1、副本撤退
- 眼前的事：副本撤退
- —— 渡口第 2 次：站著 請低頭（ai_purify）、本台（ai_spotlight）、小尾巴（ai_cling）
- 眼前的事：事件 wa_col_stay［default・第 1／1 段］/o3（拒絕）
- 格子上看得到的人：請低頭@1,1、本台@4,1
- 海域 sea_4（深度 1，海況 other_diver）；地形 {"silent":true}
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 第 2 次之後：活動 無；潛入 無
- —— rg_* 任務：rg_onair（active；開著 1）、rg_purify（active；開著 1）、rg_tail（active；開著 1）、rg_justice（active；開著 0）、rg_outlaw（active；開著 0）、rg_roam（active；開著 1）

## 渡口搭話的結果

- 第 1 次搭話 到哪算哪（ai_roam）：quest.start：到哪算哪開口了。「到哪算哪」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 夜露死苦（ai_outlaw）：quest.start：夜露死苦開口了。「二十年沒人跑完的路」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 愛與正義（ai_sentinel）：quest.start：愛與正義開口了。「一起掉下去」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 請低頭（ai_purify）：quest.start：請低頭開口了。「祓一祓」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 本台（ai_spotlight）：quest.start：本台開口了。「本台」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 小尾巴（ai_cling）：quest.start：小尾巴開口了。「小尾巴」開始了。｜quest.seen：任務日誌有了新的進度。

## 任務點紀錄

- rg_justice：第一份淨化名單：check → （沒有開著的任務點） → （沒有開著的任務點）
- rg_outlaw：第一場夜騎：check → （沒有開著的任務點） → （沒有開著的任務點）
- rg_roam：遠處的營火：開了就結算（沒有視窗；之後 active，開著 ① 第一條推薦路線） → ① 第一條推薦路線：check → ② 送雅各出城：commission → ② 送雅各出城：commission → ② 送雅各出城：commission → ② 送雅各出城：commission → ② 送雅各出城：開不了任務點（到哪算哪正在進行，先把這一步做完。） → ② 送雅各出城：開不了任務點（本台正在進行，先把這一步做完。）
- rg_onair：聚光燈打下來：開了就結算（沒有視窗；之後 active，開著 ① 最後一位被推上首頁的人、② 全城的晚間節目） → ① 最後一位被推上首頁的人：check → ② 全城的晚間節目：opinion → ② 全城的晚間節目：視窗等著 → ② 全城的晚間節目：開不了任務點（本台正在進行，先把這一步做完。）
- rg_purify：第一次清理：開不了任務點（本台正在進行，先把這一步做完。）
- rg_tail：衣角：開不了任務點（本台正在進行，先把這一步做完。）
