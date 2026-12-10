# 0s 內海：deep

自動產生（tests/real-ai/inner-sea.test.ts；2026-12-10T02:28:19.470Z）。AI 關；存檔 dev/reports/0s-saves/late-pleasure.json。

## 繞過（系統報告，摘要「（繞過）」；action 是 test.sea_*，網內進行中的那一筆是 netrun.sea_bypass）

- test.sea_deck：主角沒有甲板，把入門甲板（cyb_starter_deck_100）直接放進腦部；正式包裡這個出身沒有白給的甲板，也沒有人走過去義體店買。
- test.sea_kit：背包補三件一級構裝（cs_support_hotline_1、cs_light_blade_1、cs_static_1）；裝上走真的 deck.install。
- test.sea_skills：基本功補到 interface 5、sync 3、composure 3、firearms 3（只補不夠的）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- netrun.sea_bypass：網內地圖 m3 的 5 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- netrun.sea_bypass：網內地圖 m4 的 5 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- netrun.sea_bypass：網內地圖 m5 的 4 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- netrun.sea_bypass：網內地圖 m6 的 6 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- test.sea_advance：亂數往前 6 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- netrun.sea_bypass：網內地圖 m8 的 5 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- netrun.sea_bypass：網內地圖 m9 的 5 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- netrun.sea_bypass：網內地圖 m10 的 5 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- netrun.sea_bypass：網內地圖 m11 的 5 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。

## 涵蓋率

- 流竄 AI 見到 0 位：無
- 蠱惑事件（rogue_ai 範圍）1 件：wa_curio_net［o3「問牠是誰」拒絕］
- 事件開過：hm_res_hiding×1、nt_deep_trader×1、nt_deep_logout×1、df_polluted_deep×2、wa_curio_net×1、nt_deep_passing_ai×1
- 深海海域 8 個：sea_4（無聲帶 {"silent":true}）、sea_6（溫室 {"pollen":true}）、sea_3（溫水灣 {"warm":true}）、sea_8（鏡潮 {"mirror":true}）、sea_5（軟珊瑚原 {"shape":true}）、sea_1（繫泊林 {"tether":true}）、sea_7（千衣迴廊 {"wardrobe":true}）、sea_2（回聲廳 {"call":true}）；三選一：deep.current、deep.current、deep.current、deep.current、deep.current、deep.current、deep.ferry
- 群落（四軸）拜訪：無
- 戰鬥 0 場：無
- rg_* 任務起了 0 條：無
- 報告種類：test.late_affinity×63、test.effect×18、grid.move×16、netrun.enter×9、netrun.sea_bypass×8、netrun.use×8、event.open×7、event.close×7、netrun.descend×7、netrun.end×7、deep.choice×7、quest.seen×3、bill.settle×3、deck.install×3、colony.enter×3、colony.dive×3、deep.sea×3、director.queue×3、deep.end×3、roster.join×2、quest.start×2、test.sea_wall×2、battle.end×2、defeat.pending×2、event.choose×2、defeat.accept×2、game.new×1、creation.commit×1、test.late_money×1、test.late_rep×1、test.late_sink×1、test.late_insight×1、test.late_favor×1、test.late_flags×1、test.late_time×1、quest.posted×1、npc.life×1、test.sea_deck×1、test.sea_kit×1、test.sea_skills×1、scene.end×1、test.sea_advance×1、home.weekly×1

## 發現（被擋下的動作、錯誤、軟斷點）

- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- ［海域 sea_8（深度 4，海況 neap）：第 1 層］被擋下或出錯：路上的戰鬥沒有贏（lose）
- 第 1 趟第 4 個海域沒走到三選一（pending=-）
- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- ［海域 sea_2（深度 1，海況 other_diver）：第 1 層］被擋下或出錯：這一層的戰鬥沒有贏（lose）
- 第 3 趟第 1 個海域沒走到三選一（pending=-）

## 系統面（Player 的檢查）


## 內容面

- （沒有）

## AI 用量

- 0 次呼叫、約 US$0.000、錯誤 0、拒絕 0；重試 0、用規則代替 0

## 路線紀錄

- —— 第 1 趟（繞過戰鬥）
- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 補了甲板之後 deck_grade = 1
- 海域 sea_4（深度 1，海況 neap）；地形 {"silent":true}
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 三選一：surface、current、ferry
- 【發現】三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 海域 sea_6（深度 2，海況 calm）；地形 {"pollen":true}
- 第 1 層（外圍）：壓力 sink
- 第 1 層被打斷（走不到 9,1：眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。），處理完再走
- 眼前的事：事件 nt_deep_trader［default・第 1／1 段］/o1
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 三選一：surface、current、ferry
- 【發現】三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 海域 sea_3（深度 3，海況 dream_rain）；地形 {"warm":true}
- 第 1 層（外圍）：壓力 sink
- 第 1 層被打斷（走不到 1,1：眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。），處理完再走
- 眼前的事：事件 nt_deep_logout［default・第 1／1 段］/o1
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 三選一：surface、current、ferry
- 【發現】三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 海域 sea_8（深度 4，海況 neap）；地形 {"mirror":true}
- 第 1 層（外圍）：壓力 sink
- 【發現】［海域 sea_8（深度 4，海況 neap）：第 1 層］被擋下或出錯：路上的戰鬥沒有贏（lose）
- 眼前的事：事件 df_polluted_deep［yuri・第 1／2 段］/unplug、事件 df_polluted_deep［yuri・第 2／2 段］/stay_with、場景（mutual）、戰敗
- 【發現】第 1 趟第 4 個海域沒走到三選一（pending=-）
- 第 1 趟之後：活動 無；潛入 無；上一趟 {"how":"defeat","depth":4,"seas":["sea_4","sea_6","sea_3","sea_8"],"since":28563,"reported":true}
- —— 第 2 趟（繞過戰鬥）
- 海域 sea_4（深度 1，海況 other_diver）；地形 {"silent":true}
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 三選一：surface、current、ferry
- 【發現】三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 海域 sea_5（深度 2，海況 calm）；地形 {"shape":true}
- 第 1 層（外圍）：壓力 sink
- 第 1 層被打斷（眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。），處理完再走
- 眼前的事：事件 wa_curio_net［default・第 1／2 段］/o3（拒絕）
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 三選一：surface、current、ferry
- 【發現】三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 海域 sea_1（深度 3，海況 whale_song）；地形 {"tether":true}
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 三選一：surface、current、ferry
- 【發現】三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 海域 sea_7（深度 4，海況 passing_ai）；地形 {"wardrobe":true}
- 第 1 層（外圍）：壓力 sink
- 第 1 層被打斷（走不到 9,6：眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。），處理完再走
- 眼前的事：事件 nt_deep_passing_ai［default・第 1／1 段］/o1
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 三選一：surface、current、ferry
- 【發現】三選一沒有「去群落」：正式包沒有任何 net_site 帶 colony.axis（只有渡口 ns_wall_ferry），deep 的 colonySite（trip.ts:134）查不到任何一軸
- 第 2 趟之後：活動 colony；潛入 無；上一趟 {"how":"colony","depth":4,"seas":["sea_4","sea_5","sea_1","sea_7"],"since":30443,"reported":true}
- —— 第 3 趟（真的打）
- 海域 sea_2（深度 1，海況 other_diver）；地形 {"call":true}
- 第 1 層（外圍）：壓力 sink
- 【發現】［海域 sea_2（深度 1，海況 other_diver）：第 1 層］被擋下或出錯：這一層的戰鬥沒有贏（lose）
- 眼前的事：事件 df_polluted_deep［default・第 1／2 段］/unplug、事件 df_polluted_deep［default・第 2／2 段］/stay_with、戰敗
- 【發現】第 3 趟第 1 個海域沒走到三選一（pending=-）
- 第 3 趟之後：活動 無；潛入 無；上一趟 {"how":"defeat","depth":1,"seas":["sea_2"],"since":30648,"reported":true}

## 任務點紀錄

