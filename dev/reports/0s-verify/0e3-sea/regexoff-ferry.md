# 0s 內海：ferry

自動產生（tests/real-ai/inner-sea.test.ts；2026-12-10T12:51:53.271Z）。AI 開（正式的服務商）；存檔 dev/reports/0s-saves/late-pleasure.json。

## 繞過（系統報告，摘要「（繞過）」；action 是 test.sea_*，網內進行中的那一筆是 netrun.sea_bypass）

- test.sea_deck：主角沒有甲板，把入門甲板（cyb_starter_deck_100）直接放進腦部；正式包裡這個出身沒有白給的甲板，也沒有人走過去義體店買。
- test.sea_kit：背包補三件一級構裝（cs_support_hotline_1、cs_light_blade_1、cs_static_1）；裝上走真的 deck.install。
- test.sea_skills：基本功補到 interface 5、sync 3、composure 3、firearms 3（只補不夠的）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- colony.sea_trigger：補發進渡口的觸發點 colony { site: ns_wall_ferry, wall: true, ais: ai_roam/ai_outlaw/ai_sentinel }（colony.enter 是 launch 開的，它的觸發點沒進導演）。
- netrun.sea_bypass：網內地圖 m4 的 6 個遭遇標成打贏、2 隊巡邏拿掉（主角打不贏 IV 級的深海遭遇）；action 不能叫 test.*，會被活動 netrun 擋下。

## 涵蓋率

- 流竄 AI 見到 3 位：到哪算哪（ai_roam；搭話 1；事件 無）；夜露死苦（ai_outlaw；搭話 1；事件 無）；愛與正義（ai_sentinel；搭話 1；事件 無）
- 蠱惑事件（rogue_ai 範圍）1 件：nt_colony_stall［o3「點頭走開」拒絕］
- 事件開過：hm_res_hiding×1、nt_colony_stall×1、nt_deep_logout×1
- 深海海域 1 個：sea_3（溫水灣 {"warm":true}）；三選一：無
- 群落（四軸）拜訪：無
- 戰鬥 0 場：無
- rg_* 任務起了 3 條：rg_justice（active；做了 1 點）、rg_outlaw（active；做了 0 點）、rg_roam（active；做了 0 點）
- 報告種類：test.late_affinity×63、test.effect×18、grid.move×8、quest.seen×5、quest.start×4、bill.settle×3、event.open×3、event.close×3、deck.install×3、colony.talk×3、roster.join×2、gear.kit×2、text.fill×2、game.new×1、creation.commit×1、home.enter×1、home.exit×1、quest.intro×1、quest.skip×1、test.late_money×1、test.late_rep×1、test.late_sink×1、test.late_insight×1、test.late_favor×1、test.late_flags×1、test.late_time×1、quest.posted×1、npc.life×1、test.sea_deck×1、test.sea_kit×1、test.sea_skills×1、test.sea_wall×1、colony.enter×1、colony.sea_trigger×1、colony.rest×1、colony.stall×1、colony.unplug×1、colony.dive×1、deep.sea×1、netrun.enter×1、netrun.unplug×1、netrun.sea_bypass×1、netrun.descend×1、netrun.use×1、netrun.end×1、deep.choice×1、deep.end×1、quest.open×1、quest.node×1、home.weekly×1

## 發現（被擋下的動作、錯誤、軟斷點）

- 拔線之後還在渡口：（沒拔成，渡口這次不能再拔）；改潛入深海再上浮

## 系統面（Player 的檢查）


## 內容面

- 【模板或標籤殘留】colony.talk：「<net>」
- 【模板或標籤殘留】colony.talk：「<net>」
- 【模板或標籤殘留】colony.talk：「<net>」
- 【模板或標籤殘留】colony.rest：「<net>」
- 【模板或標籤殘留】colony.stall：「<net>」
- 【模板或標籤殘留】event.close：「<net>」
- 【模板或標籤殘留】colony.unplug：「<net>」
- 【模板或標籤殘留】colony.dive：「<net>」
- 【模板或標籤殘留】event.close：「<net>」
- 【模板或標籤殘留】deep.choice：「<net>」

## AI 用量

- 14 次呼叫、約 US$0.017、錯誤 0、拒絕 0；重試 0、用規則代替 0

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
- —— rg_* 任務：rg_justice（active；開著 0）、rg_outlaw（active；開著 1）、rg_roam（active；開著 1）

## 渡口搭話的結果

- 第 1 次搭話 到哪算哪（ai_roam）：quest.start：到哪算哪開口了。「到哪算哪」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 夜露死苦（ai_outlaw）：quest.start：夜露死苦開口了。「二十年沒人跑完的路」開始了。｜quest.seen：任務日誌有了新的進度。
- 第 1 次搭話 愛與正義（ai_sentinel）：quest.start：愛與正義開口了。「一起掉下去」開始了。｜quest.seen：任務日誌有了新的進度。

## 任務點紀錄

- rg_justice：第一份淨化名單：check → （沒有開著的任務點）
- rg_outlaw：（超過 SEA_QCAP=1 條，沒有玩）
- rg_roam：（超過 SEA_QCAP=1 條，沒有玩）
