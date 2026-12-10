# 0s 內海：deep

自動產生（tests/real-ai/inner-sea.test.ts；2026-12-10T02:22:48.758Z）。AI 關；存檔 dev/reports/0s-saves/late-pleasure.json。

## 繞過（全部是 test.sea_* 系統報告，摘要「（繞過）」）

- test.sea_deck：主角沒有甲板，把入門甲板（cyb_starter_deck_100）直接放進腦部；正式包裡這個出身沒有白給的甲板，也沒有人走過去義體店買。
- test.sea_kit：背包補三件一級構裝（cs_support_hotline_1、cs_light_blade_1、cs_static_1）；裝上走真的 deck.install。
- test.sea_skills：基本功補到 interface 5、sync 3、composure 3、firearms 3（只補不夠的）。
- test.sea_wall：正式包沒有礁的海圖設施與礁的街區，遊戲裡走不到牆；旗標 story:wall_crossed 存檔裡已有，直接 launch 渡口（setup.from = wall、origin = wreck／wall）。
- test.sea_foes：這一張網內地圖的 5 個遭遇標成打贏（主角打不贏 IV 級的深海遭遇）。
- test.sea_advance：亂數往前 6 步、時間過一天（抽不同的流竄 AI、事件過冷卻）。

## 涵蓋率

- 流竄 AI 見到 0 位：無
- 蠱惑事件（rogue_ai 範圍）0 件：無
- 事件開過：hm_res_hiding×1
- 深海海域 1 個：sea_4（無聲帶 {"silent":true}）；三選一：無
- 群落（四軸）拜訪：無
- 戰鬥 0 場：無
- rg_* 任務起了 0 條：無
- 報告種類：test.late_affinity×63、test.effect×18、deck.install×3、roster.join×2、quest.start×2、quest.seen×2、bill.settle×2、game.new×1、creation.commit×1、test.late_money×1、test.late_rep×1、test.late_sink×1、test.late_insight×1、test.late_favor×1、test.late_flags×1、test.late_time×1、quest.posted×1、npc.life×1、event.open×1、event.close×1、test.sea_deck×1、test.sea_kit×1、test.sea_skills×1、test.sea_wall×1、colony.enter×1、colony.dive×1、deep.sea×1、netrun.enter×1

## 發現（被擋下的動作、錯誤、軟斷點）

- ［海域 sea_4（深度 1，海況 neap）：第 1 層］被擋下或出錯：正在網內：只能做網內的事（走格子、處理節點、戰鬥、登出）。要離開就登出，或走到出口。
- 第 1 趟第 1 個海域沒走到三選一（pending=-）
- 第 1 趟收尾時深海的一趟還沒結束（走到一半）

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
- 第 1 層：壓力 sink
- 【發現】［海域 sea_4（深度 1，海況 neap）：第 1 層］被擋下或出錯：正在網內：只能做網內的事（走格子、處理節點、戰鬥、登出）。要離開就登出，或走到出口。
- 【發現】第 1 趟第 1 個海域沒走到三選一（pending=-）
- 【發現】第 1 趟收尾時深海的一趟還沒結束（走到一半）
- 第 1 趟之後：活動 netrun、deep；潛入 無；上一趟 null
- —— 第 2 趟（繞過戰鬥）

## 任務點紀錄

