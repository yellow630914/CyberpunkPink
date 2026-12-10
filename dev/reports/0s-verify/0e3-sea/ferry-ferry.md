# 0s 內海：ferry

自動產生（tests/real-ai/inner-sea.test.ts；2026-12-10T12:55:33.132Z）。AI 開（正式的服務商）；存檔 dev/reports/0s-saves/late-pleasure.json。

## 繞過（系統報告，摘要「（繞過）」；action 是 test.sea_*，網內進行中的那一筆是 netrun.sea_bypass）

- test.sea_deck：主角沒有甲板，把入門甲板（cyb_starter_deck_100）直接放進腦部；正式包裡這個出身沒有白給的甲板，也沒有人走過去義體店買。
- test.sea_kit：背包補三件一級構裝（cs_support_hotline_1、cs_light_blade_1、cs_static_1）；裝上走真的 deck.install。
- test.sea_skills：基本功補到 interface 5、sync 3、composure 3、firearms 3（只補不夠的）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_roam/ai_outlaw/ai_sentinel }（colony.enter 是 launch 開的，它的觸發點沒進導演）。
- netrun.sea_bypass：網內地圖 m4 的 6 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- test.sea_advance：亂數往前 6 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_encore/ai_wildcard/ai_treat }（colony.enter 是 launch 開的，它的觸發點沒進導演）。
- netrun.sea_bypass：網內地圖 m6 的 5 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。
- test.sea_advance：亂數往前 9 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_atelier/ai_sentinel/ai_absolve }（colony.enter 是 launch 開的，它的觸發點沒進導演）。

## 涵蓋率

- 流竄 AI 見到 8 位：到哪算哪（ai_roam；搭話 1；事件 無）；夜露死苦（ai_outlaw；搭話 1；事件 無）；愛與正義（ai_sentinel；搭話 2；事件 無）；安可（ai_encore；搭話 1；事件 無）；嗷（ai_wildcard；搭話 1；事件 無）；再一口（ai_treat；搭話 1；事件 無）；請入座（ai_atelier；搭話 1；事件 無）；神父不在（ai_absolve；搭話 1；事件 無）
- 蠱惑事件（rogue_ai 範圍）2 件：nt_colony_stall［o3「點頭走開」拒絕］；wa_justice_net［o1「順著牠，讓她收起魔杖抱住你，在光圈裡和她做愛」跟著走；o3「順著牠，讓她收起魔杖抱住你，在光圈裡和她做愛」拒絕］
- 事件開過：hm_res_hiding×1、nt_colony_stall×1、nt_deep_logout×1、nt_deep_trader×1、wa_justice_net×1
- 深海海域 2 個：sea_3（溫水灣 {"warm":true}）、sea_6（溫室 {"pollen":true}）；三選一：無
- 群落（四軸）拜訪：無
- 戰鬥 0 場：無
- rg_* 任務起了 8 條：rg_justice（active；做了 1 點）、rg_outlaw（active；做了 0 點）、rg_roam（active；做了 0 點）、rg_awoo（active；做了 0 點）、rg_encore（active；做了 0 點）、rg_onemore（active；做了 0 點）、rg_absolve（active；做了 0 點）、rg_atelier（active；做了 0 點）
- 報告種類：test.late_affinity×63、grid.move×22、test.effect×18、quest.seen×10、quest.start×9、colony.talk×9、event.open×5、event.close×5、text.fill×4、bill.settle×3、npc.life×3、deck.install×3、test.sea_wall×3、colony.enter×3、colony.sea_trigger×3、colony.rest×3、colony.stall×3、colony.unplug×3、roster.join×2、gear.kit×2、colony.dive×2、deep.sea×2、netrun.enter×2、netrun.sea_bypass×2、netrun.descend×2、netrun.use×2、netrun.end×2、deep.choice×2、deep.end×2、test.sea_advance×2、game.new×1、creation.commit×1、home.enter×1、home.exit×1、quest.intro×1、quest.skip×1、test.late_money×1、test.late_rep×1、test.late_sink×1、test.late_insight×1、test.late_favor×1、test.late_flags×1、test.late_time×1、quest.posted×1、test.sea_deck×1、test.sea_kit×1、test.sea_skills×1、netrun.unplug×1、quest.open×1、quest.node×1、home.weekly×1、event.choose×1、scene.end×1、condition.end×1

## 發現（被擋下的動作、錯誤、軟斷點）

- 拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮（共 2 次）

## 系統面（Player 的檢查）


## 內容面

- （沒有）

## AI 用量

- 40 次呼叫、約 US$0.045、錯誤 0、拒絕 0；重試 0、用規則代替 0

## 路線紀錄

- 眼前的事：事件 hm_res_hiding［default・第 1／1 段］/o1
- 補了甲板之後 deck_grade = 1
- —— 渡口第 1 次：站著 到哪算哪（ai_roam）、夜露死苦（ai_outlaw）、愛與正義（ai_sentinel）
- 格子上看得到的人：到哪算哪@1,1、夜露死苦@4,1
- 眼前的事：事件 nt_colony_stall［default・第 1／1 段］/o3（拒絕）
- 【發現】拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮
- 眼前的事：事件 nt_deep_logout［default・第 1／1 段］/o1
- 海域 sea_3（深度 1，海況 high_tide）；地形 {"warm":true}
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 第 1 次之後：活動 無；潛入 無
- —— rg_* 任務：rg_justice（active；開著 1）、rg_outlaw（active；開著 1）、rg_roam（active；開著 1）
- —— 渡口第 2 次：站著 安可（ai_encore）、嗷（ai_wildcard）、再一口（ai_treat）
- 格子上看得到的人：安可@1,1、嗷@4,1
- 眼前的事：事件 nt_deep_trader［default・第 1／1 段］/o1
- 海域 sea_6（深度 1，海況 calm）；地形 {"pollen":true}
- 第 1 層（外圍）：壓力 sink
- 第 2 層（最後一層）：壓力 sink
- 第 2 層被打斷（眼前有一件事要先回應：選一個選項，或寫下你要做的別的事。），處理完再走
- 眼前的事：事件 wa_justice_net［default・第 1／2 段］/o1（跟著走）、事件 wa_justice_net［default・第 2／2 段］/o3（拒絕）、場景（mutual）
- 第 2 層（最後一層）：壓力 sink
- 第 2 次之後：活動 無；潛入 無
- —— rg_* 任務：rg_awoo（active；開著 2）、rg_encore（active；開著 1）、rg_onemore（active；開著 1）、rg_justice（active；開著 0）、rg_outlaw（active；開著 1）、rg_roam（active；開著 1）
- —— 渡口第 3 次：站著 請入座（ai_atelier）、愛與正義（ai_sentinel）、神父不在（ai_absolve）
- 格子上看得到的人：請入座@1,1、愛與正義@4,1
- 第 3 次之後：活動 無；潛入 無
- —— rg_* 任務：rg_absolve（active；開著 1）、rg_atelier（active；開著 1）、rg_awoo（active；開著 2）、rg_encore（active；開著 1）、rg_onemore（active；開著 1）、rg_justice（active；開著 0）、rg_outlaw（active；開著 1）、rg_roam（active；開著 1）
- —— rg_* 任務：rg_absolve（active；開著 1）、rg_atelier（active；開著 1）、rg_awoo（active；開著 2）、rg_encore（active；開著 1）、rg_onemore（active；開著 1）、rg_justice（active；開著 0）、rg_outlaw（active；開著 1）、rg_roam（active；開著 1）

## 渡口搭話的結果

- 第 1 次搭話 到哪算哪（ai_roam）：quest.start：到哪算哪開口了。「到哪算哪」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 夜露死苦（ai_outlaw）：quest.start：夜露死苦開口了。「二十年沒人跑完的路」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 愛與正義（ai_sentinel）：quest.start：愛與正義開口了。「一起掉下去」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 安可（ai_encore）：quest.start：安可開口了。「再一首」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 嗷（ai_wildcard）：quest.start：嗷開口了。「月亮底下的追獵」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 再一口（ai_treat）：quest.start：再一口開口了。「再一口」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 請入座（ai_atelier）：quest.start：請入座開口了。「一場沒有人失禮的茶會」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 愛與正義（ai_sentinel）：（沒有 quest.* 報告）
- 第 1 次搭話 神父不在（ai_absolve）：quest.start：神父不在開口了。「神父不在」開始了。｜quest.seen：任務日誌有了新的進度。

## 任務點紀錄

- rg_justice：第一份淨化名單：check → （沒有開著的任務點）
- rg_outlaw：（超過 SEA_QCAP=1 條，沒有玩）
- rg_roam：（超過 SEA_QCAP=1 條，沒有玩）
- rg_awoo：（超過 SEA_QCAP=1 條，沒有玩）
- rg_encore：（超過 SEA_QCAP=1 條，沒有玩）
- rg_onemore：（超過 SEA_QCAP=1 條，沒有玩）
- rg_absolve：（超過 SEA_QCAP=1 條，沒有玩）
- rg_atelier：（超過 SEA_QCAP=1 條，沒有玩）
