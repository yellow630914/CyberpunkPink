# 探針紀錄：機甲（己方）（2026-12-03）

腳本：`engine/tests/probe/mech.probe.test.ts`。情境：`M6_SETUPS.mech_own`（第 13 天星期日；主角、喬、路人各一具 I 級標準機〔`mf_tw6_std_1`，耐久 33，背著〕；主角學會編隊；站在車庫街；帳戶 50,000；種子 6、AI 關閉）。
規格：COMBAT_SYSTEM 9.3、9.4；CORE_RULES 5；CRAFTING 15.1～15.5；ITEMS 14.1；dev/work/M6-mech.md、M6-mech-own.md、M6-mech-garage.md。

這一輪探針涵蓋：登錄表與帶法、啟動（數值逐項）、名額、換檔、挨打與回灌、手動解除、損毀、戰後寫回、持續與時間到、各種傷害類型對機體、損毀之後的下一場、五項檢查的灰掉原因、每週整備費、欠費上限、修理估價（含 CRAFTING 15.5 的野馬例子）。
**沒有涵蓋（由 mech 單元測試與冒煙 `m6-mech` 覆蓋，這一輪沒有追報告）**：部位（arm／leg／sensor／link）、主砲充能與齊射、開艙與停機（機師過載）、副駕、載具上的機甲、臨檢沒收與戰敗拆走、大修／換裝／升級／換骨架／緊急處理、備援路線。

# 一、登錄表與帶法

## 登錄表與掛鉤（探針開之前的實際內容）

- 戰鬥行動（owner = mech）：mech.activate、mech.shift、mech.shift_free、mech.release、mech.charge、mech.fire、mech.hatch、mech.copilot、mech.copilot_fire
- 戰鬥掛點（mech 有掛的）：unit.ready（1 個 mech／共 12）、attack.before（2 個 mech／共 9）、attack.after（5 個 mech／共 17）、action.done（4 個 mech／共 18）、battle.start（1 個 mech／共 10）、out（1 個 mech／共 9）、round.start（3 個 mech／共 14）、ai.step（2 個 mech／共 6）、turn.start（3 個 mech／共 20）、overload（3 個 mech／共 14）、turn.end（2 個 mech／共 12）、hull.end（2 個 mech／共 5）、hull.hit（5 個 mech／共 6）、hull.mount（2 個 mech／共 3）、attack.hit（1 個 mech／共 5）、turn.control（1 個 mech／共 2）
- 戰鬥修正：1 個（owner mech）；戰後處理（onEnd）有 mech：true
- 掛鉤 gear.slots_taken：mech
- 掛鉤 scan.carried：gear、mech
- 掛鉤 defeat.gear：gear、mech、cyberware
- 掛鉤 bill.collect：mech、cyberware、roster、home、drugs、curtain、away
- 掛鉤 bill.settled：mech、cyberware、roster、home、drugs、curtain、away
- 掛鉤 rest.done：mech、netcombat、npcs、roster、home、home、drugs
- 內容種類 mech_frame：3 筆
- 內容種類 mech_weapon：6 筆
- 內容種類 mech_rule：1 筆

## 開打前的存檔與五項檢查

- 存檔裡的機甲：[{"id":"m1","pilot":"pc","where":"carried","dur":33,"state":"intact","since":0},{"id":"m2","pilot":"joe","where":"carried","dur":33,"state":"intact","since":0},{"id":"m3","pilot":"third","where":"carried","dur":33,"state":"intact","since":0}]
  - m1：own✓ formation✓ sync✓ carried✓ battle✓
  - m2：own✓ formation✓ sync✓ carried✓ battle✓
  - m3：own✓ formation✓ sync✓ carried✓ battle✓
- 核對 V1：ownView 三具的五項都成立：規格（COMBAT_SYSTEM 9.4「能不能啟動」；M6-mech-own 10）= 15；實際 = 15 → 一致

## 帶法：背著的機甲佔主武器格（COMBAT 9.3；ITEMS 14.1）

- gear.slots_taken 回傳：[{"owner":"mech","result":[{"slot":"main","by":"m1","name":"摺起來的標準機","size":4}]}]
- scan.carried 回傳（掛著武器）：[{"owner":"mech","result":[{"item":"mech_m1","name":"標準機","legal":"banned","seize":[{"op":"mech.patch","id":"m1","patch":{"where":"seized","seized":{"faction":"f_corp","day":13},"core":null}}]}]}]
- 核對 N1：背著機甲佔一格、大小 4：規格（COMBAT_SYSTEM 9.3 帶法；M6-mech-own 要做的 4）= 4；實際 = 4 → 一致
- 核對 N2：臨檢一定掃得到（違禁）：規格（COMBAT_SYSTEM 9.3「藏不住，臨檢一定掃得到」）= true；實際 = true → 一致
- 核對 N3：掛著武器的機甲是違禁（banned）：規格（ITEMS 14.1 合法性；M6-mech-own 5）= "banned"；實際 = "banned" → 一致

# 二、一場戰鬥（三位機師對兩個精英）

## 開打

- 順序：a1:測試主角、f1:精英甲、f2:精英乙、a2:喬、a3:路人
- 三位的 mech_ready：{"frame":"mf_tw6_std_1","grade":1,"sync":3,"weapons":["mw_tw6_gun","mw_tw6_arm"],"durability_now":33,"max_cut":0,"source":"own","ref":"m1"} ｜ {"frame":"mf_tw6_std_1","grade":1,"sync":3,"weapons":["mw_tw6_gun","mw_tw6_arm"],"durability_now":33,"max_cut":0,"source":"own","ref":"m2"} ｜ {"frame":"mf_tw6_std_1","grade":1,"sync":3,"weapons":["mw_tw6_gun","mw_tw6_arm"],"durability_now":33,"max_cut":0,"source":"own","ref":"m3"}
- 例行的一步（敵方、同伴的）只記一行；重要的步驟記完整的 changes、拍、掛鉤與事件順序

## 主角啟動（9.3「花 3 點行動點，每場一次」）

- 戰術選單裡的 mech.activate：{"cost":{"ap":3},"blocks":[],"group":"system"}
### mech.activate（主角）

- 報告 `battle.step`（kind combat，result step）：測試主角 啟動了標準機（機體 33／33）。
  - changes：{"op":"battle","state":{"id":"b1","mode":"meat","grade":1,"round":1,"order":["a1","f1","f2","a2","a3"],"turn":0,"units":{"a1":{"name":"測試主角","actor":"pc","control":"player","grade":1,"rank":"elite","attrs":{"body":20,"reflex":20,"tech":20,"intellect":20,"resolve":18,"charm":20},"skills":{"mechanics"…
  - 時間軸的拍：hull{"target":"a1","mount":true,"name":"標準機","hp":{"now":33,"max":33}}
- 花的分鐘：0；狀態：機甲 測試主角 33/33
- 掛鉤呼叫：battle:hull.mount×3、battle:action.done×18、report.before×25、report.after×31
- 掛鉤回傳了東西的：
  - battle:hull.mount（mech）→ false
  - battle:hull.mount（mech）→ false
  - battle:hull.mount（abilities）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（combat）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（hack）→ false
  - battle:action.done（curtain）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（mech）→ false
- 事件順序：
  ```
  077 core/state/commit report.before r6
  078 core/state/commit report.after r6
  ```

- 機體：{"name":"標準機","hp":{"now":33,"max":33},"armor":4,"backlash":0.2,"turns":5,"ap":2,"tags":["machine","hull"],"links":2,"owner":"mech","ext":{"gear":"standard","grade":1,"frame":"mf_tw6_std_1","traits":[]}}
- 單位：{"ap":{"now":6,"max":9,"regen":3},"armor":0,"weapons":["雙聯機槍[lmg,4d,1-6]","刃臂（標準機）[melee,4d,1-1]"],"mech":{"used":true,"gear":"standard","parts":{}}}
- 核對 A1：花 3 點行動點：規格（COMBAT_SYSTEM 9.3 啟動）= 3；實際 = 3 → 一致
- 核對 A2：機體耐久 I 級 33：規格（COMBAT_SYSTEM 9.3 表（I 33））= 33；實際 = 33 → 一致
- 核對 A3：護甲 +4（機師護甲 + 加值，上限 8）：規格（COMBAT_SYSTEM 9.3 表、9.4「受擊」）= 4；實際 = 4 → 一致
- 核對 A4：持續 2＋同步（同步 3）= 5 回合：規格（COMBAT_SYSTEM 9.3 啟動）= 5；實際 = 5 → 一致
- 核對 A5：每回合多回 2 點行動點：規格（COMBAT_SYSTEM 9.3 表（行動點））= 2；實際 = 2 → 一致
- 核對 A6：標準檔回灌 20%：規格（COMBAT_SYSTEM 9.3 表（回灌））= 0.2；實際 = 0.2 → 一致
- 核對 A7：機甲算 2 台連結量：規格（COMBAT_SYSTEM 9.3「和無人機一起用」）= 2；實際 = 2 → 一致
- 核對 A8：武器換成機甲的武器：規格（COMBAT_SYSTEM 9.3 表（武器）；M6-mech 1）= ["雙聯機槍","刃臂（標準機）"]；實際 = ["雙聯機槍","刃臂（標準機）"] → 一致
- 核對 A9：啟動不改機師自己的感載：規格（COMBAT_SYSTEM 9.3（回灌才改感載））= 0；實際 = 0 → 一致
- 核對 A10：機體耐久上限 = 骨架耐久（無板材、無欠費）：規格（CRAFTING 15.1；M6-mech 1（掛上））= 33；實際 = 33 → 一致

## 同一場第二次啟動（9.3「每場戰鬥一次」）

### mech.activate（主角第二次，同一回合）

- 被擋（refused）：這一場已經啟動過了。

- 核對 A11：第二次被擋：規格（COMBAT_SYSTEM 9.3 啟動）= false；實際 = false → 一致

## 換檔（CORE_RULES 5；9.4「回灌」）

- mechView.gears：[{"id":"shallow","check":-2,"pct":10,"blocks":[]},{"id":"standard","check":0,"pct":20,"blocks":["已經是標準檔了。"]},{"id":"deep","check":2,"pct":30,"blocks":["敏感度要 40 才能開深檔（現在 30）。"]},{"id":"full","check":4,"pct":75,"blocks":["同步要 5 級才能開全檔（現在 3 級）。","敏感度要 70 才能開全檔（現在 30）。"]}]
### mech.shift 到深檔（主角同步 3、敏感度 30）

- 被擋（refused）：敏感度要 40 才能開深檔（現在 30）。

- 深檔：被擋：敏感度要 40 才能開深檔（現在 30）。；主角橋的敏感度 30（CORE_RULES 5：深要同步 3、敏感度 40）
- 核對 B0：敏感度 30 開不了深檔（要 40）：規格（CORE_RULES 5「深要敏感度 40」）= false；實際 = false → 一致
### mech.shift 到淺檔

- 報告 `battle.step`（kind combat，result step）：測試主角 換到淺檔（回灌 10%）。
  - changes：{"op":"battle","state":{"id":"b1","mode":"meat","grade":1,"round":1,"order":["a1","f1","f2","a2","a3"],"turn":0,"units":{"a1":{"name":"測試主角","actor":"pc","control":"player","grade":1,"rank":"elite","attrs":{"body":20,"reflex":20,"tech":20,"intellect":20,"resolve":18,"charm":20},"skills":{"mechanics"…
  - 時間軸的拍：hull{"target":"a1","gear":"shallow","from":"standard","backlash":10}
- 花的分鐘：0；狀態：機甲 測試主角 33/33
- 掛鉤呼叫：battle:action.done×18、report.before×25、report.after×31
- 掛鉤回傳了東西的：
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（combat）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（hack）→ false
  - battle:action.done（curtain）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（mech）→ false
- 事件順序：
  ```
  074 core/state/commit report.before r7
  075 core/state/commit report.after r7
  ```

- 核對 B1：淺檔回灌 10%（×0.5）：規格（COMBAT_SYSTEM 9.3 表；CORE_RULES 5）= 0.1；實際 = 0.1 → 一致
### mech.shift 同一回合第二次

- 被擋（refused）：這個回合已經換過檔了。

- 核對 B2：同一回合第二次換檔被擋：規格（COMBAT_SYSTEM 9.4「機師換檔…每回合一次」）= false；實際 = false → 一致
- 核對 B3：淺檔：機甲的進階動作灰掉：規格（COMBAT_SYSTEM 9.4「回灌」列）= true；實際 = true → 一致
- 淺檔的 advanced_block："淺檔：機甲的進階動作不能用。"

## 挨打：傷害先打機體、回灌進感載、不擲重創、溢出不打機師（9.4「受擊」）

### 主角結束回合

- 報告 `battle.step`（kind combat，result step）：輪到 敵・精英甲。
  - changes：{"op":"battle","state":{"id":"b1","mode":"meat","grade":1,"round":1,"order":["a1","f1","f2","a2","a3"],"turn":1,"units":{"a1":{"name":"測試主角","actor":"pc","control":"player","grade":1,"rank":"elite","attrs":{"body":20,"reflex":20,"tech":20,"intellect":20,"resolve":18,"charm":20},"skills":{"mechanics"…
  - 時間軸的拍：turn{"unit":"f1","round":1}
- 花的分鐘：0；狀態：機甲 測試主角 33/33
- 掛鉤呼叫：battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、battle:action.done×18、report.before×25、report.after×31
- 掛鉤回傳了東西的：
  - battle:turn.end（mech）→ false
  - battle:turn.end（enemies）→ false
  - battle:turn.end（summons）→ false
  - battle:turn.end（abilities）→ false
  - battle:turn.end（abilities）→ false
  - battle:turn.end（abilities）→ false
  - battle:turn.end（abilities）→ false
  - battle:turn.end（cyberware）→ false
  - battle:turn.end（netcombat）→ false
  - battle:turn.end（hack）→ false
  - battle:turn.end（abilities）→ false
  - battle:turn.end（mech）→ false
  - battle:turn.control（mech）→ false
  - battle:turn.control（malware）→ false
  - battle:turn.start（enemies）→ false
  - battle:turn.start（mech）→ false
  - battle:turn.start（enemies）→ false
  - battle:turn.start（enemies）→ false
  - battle:turn.start（enemies）→ false
  - battle:turn.start（summons）→ false
  - battle:turn.start（mech）→ false
  - battle:turn.start（abilities）→ false
  - battle:turn.start（abilities）→ false
  - battle:turn.start（abilities）→ false
  - battle:turn.start（abilities）→ false
  - battle:turn.start（abilities）→ false
  - battle:turn.start（abilities）→ false
  - battle:turn.start（cyberware）→ false
  - battle:turn.start（netcombat）→ false
  - battle:turn.start（netcombat）→ false
  - battle:turn.start（hack）→ false
  - battle:turn.start（drugs）→ false
  - battle:turn.start（abilities）→ false
  - battle:turn.start（mech）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（combat）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（hack）→ false
  - battle:action.done（curtain）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（mech）→ false
- 事件順序：
  ```
  108 core/state/commit report.before r8
  109 core/state/commit report.after r8
  ```

- 敵方與同伴一步（精英甲）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 敵方與同伴一步（精英甲）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 敵方與同伴一步（精英甲）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 敵方與同伴一步（精英甲）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 敵方與同伴一步（精英乙）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 敵方與同伴一步（精英乙）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:hull.hit×7、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- hull.hit 掛點收到（含當下的快照）：[{"unit":"測試主角","amount":18,"type":"physical","by":"精英乙","crit":false,"hull":15,"hp":40,"load":0}]
- 機體 33 → 15；機師生命 40 → 40；感載 0 → 2；傷勢 {}
- 核對 C1：機師的生命沒有被打到（機體吸收）：規格（COMBAT_SYSTEM 9.4「受擊」）= 40；實際 = 40 → 一致
- 核對 C2：感載增加 = 機體掉的點 × 回灌比例（淺檔 10%）：規格（COMBAT_SYSTEM 9.3 表；進位規格未寫（四捨五入只是參考））= 2；實際 = 2 → 一致
- 核對 C3：打在機體上不擲重創（機師沒有新傷勢）：規格（COMBAT_SYSTEM 9.4「打在機體上的一擊不擲重創」）= {}；實際 = {} → 一致
- 主角的機體持續：5（啟動 5、結束一個回合之後）

## 名額：同場兩具（9.4「同時啟動的己方機甲最多兩具」）

- 等喬：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等喬：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
### mech.activate（喬）

- 報告 `battle.step`（kind combat，result step）：喬 啟動了標準機（機體 33／33）。
  - changes：{"op":"battle","state":{"id":"b1","mode":"meat","grade":1,"round":1,"order":["a1","f1","f2","a2","a3"],"turn":3,"units":{"a1":{"name":"測試主角","actor":"pc","control":"player","grade":1,"rank":"elite","attrs":{"body":20,"reflex":20,"tech":20,"intellect":20,"resolve":18,"charm":20},"skills":{"mechanics"…
  - 時間軸的拍：hull{"target":"a2","mount":true,"name":"標準機","hp":{"now":33,"max":33}}
- 花的分鐘：0；狀態：機甲 測試主角 15/33、喬 33/33
- 掛鉤呼叫：battle:hull.mount×3、battle:action.done×18、report.before×25、report.after×31
- 掛鉤回傳了東西的：
  - battle:hull.mount（mech）→ false
  - battle:hull.mount（mech）→ false
  - battle:hull.mount（abilities）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（combat）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（hack）→ false
  - battle:action.done（curtain）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（mech）→ false
- 事件順序：
  ```
  077 core/state/commit report.before r17
  078 core/state/commit report.after r17
  ```

- 核對 D1：喬（副職 3 階）的 I 級機甲也啟動了：規格（COMBAT_SYSTEM 9.4「夥伴機師也開自己的機甲」）= true；實際 = true → 一致
- 等路人：喬 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
### mech.activate（路人，第三具）

- 被擋（refused）：場上已有兩具己方機甲。

- 核對 D2：第三具被擋：規格（COMBAT_SYSTEM 9.4「第三位機師的啟動鈕灰掉」）= false；實際 = false → 一致

## 手動解除（9.4「自己解除」：1 點、不算損毀、這一場不能再啟動）

- 等主角（解除）：路人 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 解除前：機體 15、持續 4、行動點 9、檔位 shallow
### mech.release（主角）

- 報告 `battle.step`（kind combat，result step）：測試主角 解除了標準機。
  - changes：{"op":"battle","state":{"id":"b1","mode":"meat","grade":1,"round":2,"order":["a1","f1","f2","a2","a3"],"turn":0,"units":{"a1":{"name":"測試主角","actor":"pc","control":"player","grade":1,"rank":"elite","attrs":{"body":20,"reflex":20,"tech":20,"intellect":20,"resolve":18,"charm":20},"skills":{"mechanics"…
  - 時間軸的拍：hull{"target":"a1","end":"manual"}
- 花的分鐘：0；狀態：機甲 喬 33/33
- 掛鉤呼叫：battle:hull.end×6、battle:action.done×18、report.before×25、report.after×31
- 掛鉤回傳了東西的：
  - battle:hull.end（enemies）→ false
  - battle:hull.end（mech）→ false
  - battle:hull.end（mech）→ false
  - battle:hull.end（abilities）→ false
  - battle:hull.end（netcombat）→ false
  - battle:hull.end（probe）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（combat）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（hack）→ false
  - battle:action.done（curtain）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（mech）→ false
- 事件順序：
  ```
  080 core/state/commit report.before r20
  081 core/state/commit report.after r20
  ```

- 解除後：hull=undefined；ext.mech={"used":true,"gear":"shallow","parts":{},"shifted_round":1,"left":15}；武器 空手；感載 0 → 0
- 核對 E1：解除後機體拿掉：規格（COMBAT_SYSTEM 9.4「怎麼下來」）= undefined；實際 = undefined → 一致
- 核對 E2：花 1 點行動點：規格（COMBAT_SYSTEM 9.4「自己解除」）= 1；實際 = 1 → 一致
- 核對 E3：不算損毀：感載沒有 +15：規格（COMBAT_SYSTEM 9.4「自己解除…不算損毀」）= 0；實際 = 0 → 一致
- 核對 E4：記下剩下的耐久（保留）：規格（COMBAT_SYSTEM 9.4「剩的耐久保留」）= 15；實際 = 15 → 一致
- 核對 E5：解除後武器換回機師自己的：背著機甲沒有主武器，只剩徒手：規格（COMBAT_SYSTEM 9.3 帶法「背著機甲的人沒有主武器」）= ["空手"]；實際 = ["空手"] → 一致
### mech.activate（主角，解除之後）

- 被擋（refused）：這一場已經啟動過了。

- 核對 E6：這一場不能再啟動：規格（COMBAT_SYSTEM 9.4「這一場不能再啟動」）= false；實際 = false → 一致

## 名額釋放（9.4「一具解除或損毀後名額釋放」）

- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:wound×3、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:out.before×5、battle:out×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：喬 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：喬 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：喬 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:hull.hit×7、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:hull.hit×7、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:hull.hit×7、battle:hull.end×6、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：喬 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:out.before×5、battle:out×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:wound×3、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 等路人（名額釋放後）：精英乙 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：測試主角 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 等路人（名額釋放後）：精英甲 的一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31

## 損毀（9.4「機體歸零」：感載 +15、掛點武器壞一件、溢出不打機師）

- hull.end 掛點收到：[{"unit":"測試主角","why":"manual","left":15,"hp":40,"load":0,"mech":{"used":true,"gear":"shallow","parts":{},"shifted_round":1,"left":15}},{"unit":"喬","why":"break","left":0,"hp":40,"load":19,"mech":{"used":true,"gear":"standard","parts":{},"left":0,"broke":"mw_tw6_arm"}}]
- 喬的損毀：打之前 {"hull":12,"hp":40,"load":4,"backlash":0.2}；之後 {"hp":40,"load":21,"mech":{"used":true,"gear":"standard","parts":{},"left":0,"broke":"mw_tw6_arm"}}；最後一次 hull.hit {"unit":"喬","amount":12,"type":"physical","by":"精英乙","crit":false,"hull":0,"hp":40,"load":4}
- 核對 F1：損毀：感載至少 +15（另加最後吃下的那一點回灌）：規格（COMBAT_SYSTEM 9.3「感載 +15」）= true；實際 = true → 一致
- 核對 F2：掛點武器壞一件：規格（COMBAT_SYSTEM 9.4「掛點的武器隨機壞一件」）= true；實際 = true → 一致
- 核對 F3：溢出不打機師（生命沒掉）：規格（COMBAT_SYSTEM 9.4「溢出不打機師」）= 40；實際 = 40 → 一致
- 核對 F4：損毀的 ext.mech.left = 0：規格（M6-mech 9）= 0；實際 = 0 → 一致
- 核對 F5：機師留在原地（沒有因為機甲毀掉而倒下）：規格（COMBAT_SYSTEM 9.4「機甲仍記成損毀，不變成機師倒下」）= true；實際 = true → 一致

## 戰鬥結束與寫回（9.4「戰鬥結束」；CRAFTING 15.1）

- 結果：{"outcome":"lose","text":"全隊倒下：戰敗。"}
### finishBattle

- 報告 `battle.end`（kind combat，result lose）：車庫街：和精英甲、精英乙打了 15 回合，戰敗。全隊倒下：戰敗。倒下：測試主角。倒下：喬。倒下：路人。標準機剩 15 點，重損。。標準機剩 0 點，損毀。。喬在戰鬥裡倒下，忠誠 -3。路人在戰鬥裡倒下，忠誠 -3。
  - changes：{"op":"actor.track","id":"pc","track":"hp","delta":-39}；{"op":"actor.track","id":"joe","track":"hp","delta":-39}；{"op":"actor.track","id":"joe","track":"load","delta":19}；{"op":"actor.track","id":"third","track":"hp","delta":-39}；{"op":"snapshot.mark","kind":"battle","data":{"lost":{"battle":"b1","outcome":"lose"}}}；{"op":"ext","key":"defeat","value":{"event":"df_tw_generic","version":"default","outcome":"lose","fails_commission":false,"lines":[],"choices":["accept","retry","stage"],"view":"always","skipped":false,"battle":"b1","stage":"ask","tier":"generic","origin":{"by":"core"}}}；{"op":"mech.patch","id":"m1","patch":{"durability_now":15,"state":"heavy","broken":[]}}；{"op":"mech.patch","id":"m2","patch":{"durability_now":0,"state":"wrecked","broken":["mw_tw6_arm"],"overhauled":false}}；{"op":"meter","kind":"loyalty","key":"joe","delta":-3}；{"op":"meter","kind":"loyalty","key":"third","delta":-3}；{"op":"media.add","record":{"at":17880,"source":{"kind":"battle","ref":"b1","report":"r112"},"label":"車庫街：和精英甲、精英乙的戰鬥（戰敗）","type":"battle","involves":{"factions":[],"people":[]},"exclusive":true,"event":"battle:b1","by":null,"grade":0,"marks":["crit","lost"],"pov":{"kind":"self_pov"},"miss":"none"}}；{"op":"battle","state":null,"fold":true}；{"op":"rng","advance":1}；{"op":"chain","slot":{"id":"c1","floor":1,"detail":{"chain":"battle_end","steps":[{"id":"settle","kind":"code","status":"done","marks":[],"result":{"kind":"combat","action":"battle.end","location":{"district":"tw6_ward","block":"tw6_garage"},"actor":"pc","party":[{"id":"pc","name":"測試主角","hp":[40,1,…；{"op":"npcs.memory.add","where":{"district":"tw6_ward","block":"tw6_garage"},"who":["joe","third"],"text":"車庫街：和精英甲、精英乙打了 15 回合，戰敗。全隊倒下：戰敗。倒下：測試主角。倒下：喬。倒下：路人。標準機剩 15 點，重損。。標準機剩 0 點，損毀。。喬在戰鬥裡倒下，忠誠 -3。路人在戰鬥裡倒下，忠誠 -3。","weight":2}
  - 時間軸的拍：battle.start{"battle":"b1","mode":"meat"}；round{"round":1}；turn{"unit":"a1","round":1}；hull{"target":"a1","mount":true,"name":"標準機","hp":{"now":33,"max":33}}；hull{"target":"a1","gear":"shallow","from":"standard","backlash":10}；turn{"unit":"f1","round":1}；miss{"attacker":"f1","target":"a1","weapon":"rifle","natural":10,"blocked":false}；miss{"attacker":"f1","target":"a2","weapon":"rifle","natural":1,"blocked":false}；cover.hit{"side":"ally","slot":2,"amount":10,"by":"f1"}；reload{"unit":"f1"}；turn{"unit":"f2","round":1}；hit{"attacker":"f2","target":"a3","weapon":"rifle","natural":12}；damage{"target":"a3","type":"physical","amount":17,"left":23,"by":"f2"}；cover.hit{"side":"ally","slot":3,"amount":6,"by":"f2"}；hit{"attacker":"f2","target":"a1","weapon":"rifle","natural":18}；hull{"target":"a1","type":"physical","amount":18,"left":15,"by":"f2"}；load{"target":"a1","amount":2,"now":2}；reload{"unit":"f2"}；turn{"unit":"a2","round":1}；hull{"target":"a2","mount":true,"name":"標準機","hp":{"now":33,"max":33}}；turn{"unit":"a3","round":1}；round{"round":2}；turn{"unit":"a1","round":2}；hull{"target":"a1","end":"manual"}；turn{"unit":"f1","round":2}；crit{"attacker":"f1","target":"a3","weapon":"rifle","natural":20}；damage{"target":"a3","type":"physical","amount":11,"left":12,"by":"f1"}；status{"target":"a3","status":"bleeding"}；wound{"target":"a3","part":"torso","level":1}；cover.hit{"side":"ally","slot":3,"amount":9,"by":"f1"}；cover.break{"side":"ally","slot":3,"level":0,"by":"f1"}；turn{"unit":"f2","round":2}；crit{"attacker":"f2","target":"a3","weapon":"rifle","natural":17}；damage{"target":"a3","type":"physical","amount":17,"left":0,"by":"f2"}；down{"target":"a3","how":"down","rank":"elite","side":"ally","by":"f2"}；turn{"unit":"a2","round":2}；crit{"attacker":"a2","target":"f2","weapon":"lmg","natural":15}；damage{"target":"f2","type":"physical","amount":19,"left":91,"by":"a2"}；cover.hit{"side":"foe","slot":2,"amount":20,"by":"a2"}；cover.break{"side":"foe","slot":2,"level":0,"by":"a2"}；miss{"attacker":"a2","target":"f2","weapon":"lmg","natural":1,"blocked":false}；round{"round":3}；turn{"unit":"a1","round":3}；turn{"unit":"f1","round":3}；crit{"attacker":"f1","target":"a2","weapon":"rifle","natural":18}；hull{"target":"a2","type":"physical","amount":11,"left":22,"by":"f1"}；load{"target":"a2","amount":2,"now":2}；cover.hit{"side":"ally","slot":2,"amount":11,"by":"f1"}；cover.break{"side":"ally","slot":2,"level":0,"by":"f1"}；hit{"attacker":"f1","target":"a2","weapon":"rifle","natural":16}；hull{"target":"a2","type":"physical","amount":10,"left":12,"by":"f1"}；load{"target":"a2","amount":2,"now":4}；turn{"unit":"f2","round":3}；hit{"attacker":"f2","target":"a2","weapon":"rifle","natural":11}；hull{"target":"a2","type":"physical","amount":12,"left":0,"by":"f2"}；hull{"target":"a2","end":"break"}；hull{"target":"a2","broke":"mw_tw6_arm"}；load{"target":"a2","amount":15,"now":19}；load{"target":"a2","amount":2,"now":21}；crit{"attacker":"f2","target":"a2","weapon":"rifle","natural":15}；damage{"target":"a2","type":"physical","amount":27,"left":13,"by":"f2"}；turn{"unit":"a2","round":3}；round{"round":4}；turn{"unit":"a1","round":4}；turn{"unit":"f1","round":4}；reload{"unit":"f1"}；miss{"attacker":"f1","target":"a2","weapon":"rifle","natural":5,"blocked":false}；turn{"unit":"f2","round":4}；reload{"unit":"f2"}；hit{"attacker":"f2","target":"a2","weapon":"rifle","natural":9}；damage{"target":"a2","type":"physical","amount":23,"left":0,"by":"f2"}；down{"target":"a2","how":"down","rank":"elite","side":"ally","by":"f2"}；round{"round":5}；turn{"unit":"a1","round":5}；crit{"attacker":"a1","target":"f1","weapon":"melee","natural":16}；damage{"target":"f1","type":"physical","amount":10,"left":100,"by":"a1"}；turn{"unit":"f1","round":5}；miss{"attacker":"f1","target":"a1","weapon":"rifle","natural":16,"blocked":false}；reload{"unit":"f1"}；turn{"unit":"f2","round":5}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":7,"blocked":false}；reload{"unit":"f2"}；round{"round":6}；turn{"unit":"a1","round":6}；hit{"attacker":"a1","target":"f1","weapon":"melee","natural":4}；damage{"target":"f1","type":"physical","amount":6,"left":94,"by":"a1"}；turn{"unit":"f1","round":6}；miss{"attacker":"f1","target":"a1","weapon":"rifle","natural":1,"blocked":false}；turn{"unit":"f2","round":6}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":5,"blocked":false}；round{"round":7}；turn{"unit":"a1","round":7}；turn{"unit":"f1","round":7}；watch{"unit":"f1"}；miss{"attacker":"f1","target":"a1","weapon":"rifle","natural":1,"blocked":false}；turn{"unit":"f2","round":7}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":3,"blocked":false}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":4,"blocked":false}；round{"round":8}；turn{"unit":"a1","round":8}；turn{"unit":"f1","round":8}；miss{"attacker":"f1","target":"a1","weapon":"rifle","natural":13,"blocked":false}；reload{"unit":"f1"}；turn{"unit":"f2","round":8}；reload{"unit":"f2"}；crit{"attacker":"f2","target":"a1","weapon":"rifle","natural":20}；damage{"target":"a1","type":"physical","amount":17,"left":23,"by":"f2"}；status{"target":"a1","status":"limb_hurt"}；wound{"target":"a1","part":"limb","level":1}；round{"round":9}；turn{"unit":"a1","round":9}；crit{"attacker":"a1","target":"f1","weapon":"melee","natural":19}；damage{"target":"f1","type":"physical","amount":10,"left":84,"by":"a1"}；turn{"unit":"f1","round":9}；watch{"unit":"f1"}；turn{"unit":"f2","round":9}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":1,"blocked":false}；reload{"unit":"f2"}；round{"round":10}；turn{"unit":"a1","round":10}；turn{"unit":"f1","round":10}；watch{"unit":"f1"}；miss{"attacker":"f1","target":"a1","weapon":"rifle","natural":17,"blocked":false}；turn{"unit":"f2","round":10}；hit{"attacker":"f2","target":"a1","weapon":"rifle","natural":16}；damage{"target":"a1","type":"physical","amount":20,"left":3,"by":"f2"}；round{"round":11}；turn{"unit":"a1","round":11}；hit{"attacker":"a1","target":"f1","weapon":"melee","natural":10}；damage{"target":"f1","type":"physical","amount":8,"left":76,"by":"a1"}；turn{"unit":"f1","round":11}；watch{"unit":"f1"}；turn{"unit":"f2","round":11}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":1,"blocked":false}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":9,"blocked":false}；round{"round":12}；turn{"unit":"a1","round":12}；turn{"unit":"f1","round":12}；miss{"attacker":"f1","target":"a1","weapon":"rifle","natural":19,"blocked":false}；reload{"unit":"f1"}；turn{"unit":"f2","round":12}；reload{"unit":"f2"}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":8,"blocked":false}；round{"round":13}；turn{"unit":"a1","round":13}；turn{"unit":"f1","round":13}；watch{"unit":"f1"}；miss{"attacker":"f1","target":"a1","weapon":"rifle","natural":10,"blocked":false}；turn{"unit":"f2","round":13}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":2,"blocked":false}；reload{"unit":"f2"}；round{"round":14}；turn{"unit":"a1","round":14}；turn{"unit":"f1","round":14}；watch{"unit":"f1"}；turn{"unit":"f2","round":14}；miss{"attacker":"f2","target":"a1","weapon":"rifle","natural":11,"blocked":false}；round{"round":15}；turn{"unit":"a1","round":15}；turn{"unit":"f1","round":15}；hit{"attacker":"f1","target":"a1","weapon":"rifle","natural":20}；damage{"target":"a1","type":"physical","amount":10,"left":0,"by":"f1"}；down{"target":"a1","how":"down","rank":"elite","side":"ally","by":"f1"}；battle.end{"outcome":"lose"}
- 報告 `defeat.pending`（kind event，result defeat）：你醒來的時候人在巷子裡。
  - changes：{"op":"ext","key":"defeat","value":{"event":"df_tw_generic","version":"default","outcome":"lose","fails_commission":false,"lines":[],"choices":["accept","retry","stage"],"view":"always","skipped":false,"battle":"b1","stage":"playing","tier":"generic","origin":{"by":"core"}}}；{"op":"npcs.memory.add","where":{"district":"tw6_ward","block":"tw6_garage"},"who":["joe","third"],"text":"你醒來的時候人在巷子裡。","weight":2}
- 報告 `event.open`（kind event，result open）：你醒來的時候人在巷子裡。
  - changes：{"op":"uid","advance":1}；{"op":"ext","key":"director","value":{"scopes":{},"seen":{},"recent":[],"deferred":[],"notices":[],"city":{"day":0,"blocking":0},"turn":{"key":"","blocking":0,"notices":0},"open":{"id":"ev2","event":"df_tw_generic","inline":{"id":"df_tw_generic","name":"df_tw_generic","versions":{"default":{"text":"…
  - 時間軸的拍：event.open{"event":"df_tw_generic","version":"default","cast":{}}
- 花的分鐘：0；狀態：戰鬥外
- 掛鉤呼叫：activity.end×23、report.before×75、report.after×93、defeat.options×2、turn.end×3
- 掛鉤回傳了東西的：
  - activity.end（roster）→ {"changes":[{"op":"meter","kind":"loyalty","key":"joe","delta":-3},{"op":"meter","kind":"loyalty","key":"third","delta":-3}],"lines":["喬在戰鬥裡倒下，忠誠 -3","路人在戰鬥裡倒下，忠誠 -3"]}
  - activity.end（media）→ {"changes":[{"op":"media.add","record":{"at":17880,"source":{"kind":"battle","ref":"b1","report":"r112"},"label":"車庫街：和精英甲、精英乙的戰鬥（戰敗）","type":"battle","involves":{"factions":[],"people":[]},"exclusive":true,"event":"battle:b1","by":null,"grade":0,"marks":["crit","lost"],"pov":{"kind":"self_pov"},"mi…
  - report.before（npcs）→ [{"op":"npcs.memory.add","where":{"district":"tw6_ward","block":"tw6_garage"},"who":["joe","third"],"text":"車庫街：和精英甲、精英乙打了 15 回合，戰敗。全隊倒下：戰敗。倒下：測試主角。倒下：喬。倒下：路人。標準機剩 15 點，重損。。標準機剩 0 點，損毀。。喬在戰鬥裡倒下，忠誠 -3。路人在戰鬥裡倒下，忠誠 -3。","weight":2}]
  - report.after（defeat）→ [{"kind":"event","action":"defeat.pending","location":{"district":"tw6_ward","block":"tw6_garage"},"party":[],"timeline":[],"changes":[{"op":"ext","key":"defeat","value":{"event":"df_tw_generic","version":"default","outcome":"lose","fails_commission":false,"lines":[],"choices":["accept","retry","sta…
  - report.before（npcs）→ [{"op":"npcs.memory.add","where":{"district":"tw6_ward","block":"tw6_garage"},"who":["joe","third"],"text":"你醒來的時候人在巷子裡。","weight":2}]
- 事件順序：
  ```
  000 shell/ai/chain chain.step settle running
  001 core/rules/effects effects.resolve
  025 shell/ai/chain chain.step settle done
  026 shell/ai/chain chain.step relate skipped
  027 shell/ai/chain chain.step text running
  028 shell/ai/chain chain.step text fallback
  029 shell/ai/chain chain.step apply running
  203 core/state/commit report.before r113
  204 core/state/commit report.after r113
  205 core/state/commit report.before r114
  206 core/state/commit report.after r114
  207 core/state/commit report.before r115
  208 core/state/commit report.after r115
  209 shell/ai/chain chain.step apply done
  ```

- 存檔 m1（pc）：耐久 15、狀態 heavy、overhauled true、broken []
- 存檔 m2（joe）：耐久 0、狀態 wrecked、overhauled false、broken ["mw_tw6_arm"]
- 存檔 m3（third）：耐久 33、狀態 intact、overhauled true、broken []
- 核對 G1：主角手動解除：剩的耐久寫回、不算損毀：規格（COMBAT_SYSTEM 9.4「自己解除」；CRAFTING 15.1）= true；實際 = true → 一致
- 核對 G2：沒啟動的路人那一具不動：規格（M6-mech-own 6「沒啟動過的不動」）= {"dur":33,"state":"intact"}；實際 = {"dur":33,"state":"intact"} → 一致
- 核對 G3：損毀的那一具 overhauled=false：規格（CRAFTING 15.1／15.3「損毀要大修」）= false；實際 = false → 一致
- 核對 G3b：損毀記進 broken 一件：規格（CRAFTING 15.1 表；M6-mech-own 6）= 1；實際 = 1 → 一致
- 核對 G4：狀態四段照耐久與上限：規格（CRAFTING 15.1 表（完好／受損／重損／損毀））= "heavy"；實際 = "heavy" → 一致
- 結算報告的敘述：車庫街：和精英甲、精英乙打了 15 回合，戰敗。全隊倒下：戰敗。倒下：測試主角。倒下：喬。倒下：路人。標準機剩 15 點，重損。。標準機剩 0 點，損毀。。喬在戰鬥裡倒下，忠誠 -3。路人在戰鬥裡倒下，忠誠 -3。你醒來的時候人在巷子裡。你醒來的時候人在巷子裡。
- 核對 G5：結算敘述沒有連續的句號（bug B083，dev/bugs/2026-12-03-B083.md）：規格（文字品質（一句一個句號）；M6-mech-own 6 的範例句「野馬剩 18 點，重損。」）= false；實際 = true → **不一致**

# 六、損毀之後的下一場（CRAFTING 15.1／15.3；M6-mech-own 1）

## 開打

- 喬的 mech_ready：undefined；主角的："m1"；路人的："m3"
- 核對 W1：損毀、沒大修的那一具不帶進戰鬥：規格（CRAFTING 15.1「損毀：啟動不了，要大修」；M6-mech-own 1）= undefined；實際 = undefined → 一致
- 核對 W2：其他兩具照常帶進戰鬥：規格（M6-mech-own 1）= ["m1","m3"]；實際 = ["m1","m3"] → 一致
- 一步（測試主角）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 一步（測試主角）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 一步（測試主角）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 一步（測試主角）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 一步（測試主角）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 一步（精英甲）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 一步（精英甲）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 一步（精英甲）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 一步（精英甲）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 一步（精英乙）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:wound×3、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 一步（精英乙）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 一步（精英乙）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 一步（精英乙）：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 輪到喬時的 mechView：{"ready":false,"activate":{"ok":false,"blocks":[]}}
- 核對 W3：喬硬按啟動被擋：規格（CRAFTING 15.1「損毀：啟動不了」）= "refused"；實際 = "refused" → 一致
- 被擋的原因：["喬 沒有這個行動。"]

## 五項檢查少一項：灰掉的鈕要寫原因（9.4「少哪一項就把哪一項寫在灰掉的鈕上」）

- 主角（沒學編隊）：{"ready":true,"activate":{"ok":false,"blocks":["還沒學會「編隊」，不能啟動機甲。"]}}
- 喬（IV 級、同步 3）：{"ready":true,"activate":{"ok":false,"blocks":["同步不夠：要 4，你是 3。"]}}
- 路人（放在車庫）：{"ready":false,"activate":{"ok":false,"blocks":[]}}
- 核對 W4：沒學編隊：有鈕、灰掉、寫原因：規格（COMBAT_SYSTEM 9.4 第 2 項、「少哪一項就把哪一項寫在灰掉的鈕上」）= true；實際 = true → 一致
- 核對 W5：同步不夠：有鈕、灰掉、寫「同步不夠：要 4，你是 3。」：規格（COMBAT_SYSTEM 9.4 第 3 項；M6-mech 要做的 1「同步不夠：要 4，你是 3。」）= ["同步不夠：要 4，你是 3。"]；實際 = ["同步不夠：要 4，你是 3。"] → 一致
- ownView（出發前那一頁）對路人的第 4 項：{"key":"carried","ok":false,"reason":"機甲放在車庫，要先帶出來。"}
- 核對 W6：放在車庫：出發前的檢查寫出原因「機甲放在車庫，要先帶出來。」：規格（COMBAT_SYSTEM 9.4 第 4 項、「少哪一項就把哪一項寫在灰掉的鈕上」；CRAFTING 15.7「出發前」頁）= {"ok":false,"reason":"機甲放在車庫，要先帶出來。"}；實際 = {"ok":false,"reason":"機甲放在車庫，要先帶出來。"} → 一致

# 三、傷害類型對機體（COMBAT_SYSTEM 9.4「受擊」；ENEMIES 11.1）

## 做法

- 主角啟動標準機之後，複製一份戰鬥（`structuredClone(g.battle)`）與狀態，用核心的 `BattleRun.damage` 對機體打；不動真正的狀態。每一種各用一份新的複製。

## 一：物理 10

### 物理 10

- 前：{"hull":33,"hp":40,"load":0,"backlash":0.2,"armor":0}；打：{"dealt":2,"track":"hull"}；後：{"hull":31,"hp":40,"load":0,"backlash":0.2,"hasHull":true}；拍：[{"tag":"hull","text":"測試主角 的標準機受到 2 點物理傷害（剩 31）。","data":{"target":"a1","type":"physical","amount":2,"left":31,"by":"f1"}}]
- 事件：6 個（core/battle/registry/hook.call(battle:hull.hit)）

- 核對 H1：機師生命沒動：規格（COMBAT_SYSTEM 9.4「受擊」）= 40；實際 = 40 → 一致
- 核對 H2：回灌 = 機體掉的點 × 20%（進位未規定）：規格（COMBAT_SYSTEM 9.3 表）= 0；實際 = 0 → 一致

## 二：電磁 10（機體加倍；回灌升一檔，這一輪有效）

### 電磁 10

- 前：{"hull":33,"hp":40,"load":0,"backlash":0.2,"armor":0}；打：{"dealt":8,"track":"hull"}；後：{"hull":25,"hp":40,"load":2,"backlash":0.3,"hasHull":true}；拍：[{"tag":"hull","text":"測試主角 的標準機受到 8 點電磁傷害（剩 25）。","data":{"target":"a1","type":"em","amount":8,"left":25,"by":"f1"}},{"tag":"hull","text":"測試主角 的標準機被電磁打中：這一輪回灌升到 30%。","data":{"target":"a1","em":true,"backlash":30}},{"tag":"load","text":"測試主角（回灌）感載 +2。","data":{"target":"a1","amount":2,"now":2}}]
- 事件：6 個（core/battle/registry/hook.call(battle:hull.hit)）

- 對照：物理 10 掉 2、電磁 10 掉 8
- 核對 H3：電磁對機體：不看護甲、傷害 ×2、再乘攻擊者的位階倍率（靶子雜兵）：規格（COMBAT_SYSTEM 5 表（電磁：護甲「不看」、對機甲加倍）；9.4「電磁加倍」）= 8；實際 = 8 → 一致
- 核對 H4：電磁讓回灌升一檔：20% → 30%：規格（COMBAT_SYSTEM 9.4「部位」列、9.3「電磁加倍」；M6-mech 8）= 0.3；實際 = 0.3 → 一致
- 核對 H5：電磁的附帶狀態（失效）不上身：規格（COMBAT_SYSTEM 9.4「熱能的燃燒、電磁的失效在機體吃下時不上身」）= []；實際 = [] → 一致
- 電磁之後單位的狀態：[]
- 核對 H6：電磁的回灌用升檔後的比例（機體掉的點 × 30%）：規格（COMBAT_SYSTEM 9.4「回灌升檔在這一步，最後才把回灌加到感載」）= 2；實際 = 2 → 一致

## 三：神經 10、快感 10（打不到機體，直接打機師）

### 神經 10

- 前：{"hull":33,"hp":40,"load":0,"backlash":0.2,"armor":0}；打：{"dealt":9,"track":"load"}；後：{"hull":33,"hp":40,"load":9,"backlash":0.2,"hasHull":true}；拍：[{"tag":"load","text":"測試主角感載 +9。","data":{"target":"a1","amount":9,"now":9,"by":"f1"}}]
- 事件：0 個（）

- 核對 H7：神經打不到機體：規格（COMBAT_SYSTEM 9.4「神經與快感打不到機體」）= 33；實際 = 33 → 一致
- 核對 H8：神經的傷害落在機師的感載：規格（COMBAT_SYSTEM 9.4「直接打機師本人」）= true；實際 = true → 一致
### 快感 10

- 前：{"hull":33,"hp":40,"load":0,"backlash":0.2,"armor":0}；打：{"dealt":9,"track":"load"}；後：{"hull":33,"hp":40,"load":9,"backlash":0.2,"hasHull":true}；拍：[{"tag":"load","text":"測試主角感載 +9。","data":{"target":"a1","amount":9,"now":9,"by":"f1"}}]
- 事件：2 個（core/battle/registry/hook.call(battle:sink.before)）

- 核對 H9：快感打不到機體：規格（COMBAT_SYSTEM 9.4「神經與快感打不到機體」）= 33；實際 = 33 → 一致

## 四：熱能 10（燃燒不上身）

### 熱能 10

- 前：{"hull":33,"hp":40,"load":0,"backlash":0.2,"armor":0}；打：{"dealt":3,"track":"hull"}；後：{"hull":30,"hp":40,"load":1,"backlash":0.2,"hasHull":true}；拍：[{"tag":"hull","text":"測試主角 的標準機受到 3 點熱能傷害（剩 30）。","data":{"target":"a1","type":"thermal","amount":3,"left":30,"by":"f1"}},{"tag":"load","text":"測試主角（回灌）感載 +1。","data":{"target":"a1","amount":1,"now":1}}]
- 事件：6 個（core/battle/registry/hook.call(battle:hull.hit)）

- 核對 H10：熱能的燃燒狀態不上身：規格（COMBAT_SYSTEM 9.4「熱能的燃燒…不上身」）= false；實際 = false → 一致

## 五：溢出（機體只剩 5、挨 50；機體歸零那一下的溢出不打機師）

### 溢出

- 前：{"hull":33,"hp":40,"load":0,"backlash":0.2,"armor":0}；打：{"dealt":5,"track":"hull","hpBefore":40,"loadBefore":0}；後：{"hull":null,"hp":40,"load":16,"backlash":null,"hasHull":false}；拍：[{"tag":"hull","text":"測試主角 的標準機受到 5 點物理傷害（剩 0）。","data":{"target":"a1","type":"physical","amount":5,"left":0,"by":"f1"}},{"tag":"hull","text":"測試主角 的標準機損毀，解除了。","data":{"target":"a1","end":"break"}},{"tag":"hull","text":"測試主角 的刃臂（標準機）隨著機甲損毀壞掉了，戰後要修。","data":{"target":"a1","broke":"mw_tw6_arm"}},{"tag":"load","text":"測試主角（機甲損毀）感載 +15。","data":{"target":"a1","amount":15,"now":15}},{"tag":"load","text":"測試主角（回灌）感載 +1。","data":{"target":"a1","amount":1,"now":16}}]
- 事件：11 個（core/battle/registry/hook.call(battle:hull.hit)、core/battle/registry/hook.call(battle:hull.end)）

- 核對 H11：機師生命沒動（溢出丟掉）：規格（COMBAT_SYSTEM 9.4「機體歸零那一下的溢出不打機師」）= 40；實際 = 40 → 一致
- 核對 H12：機體拿下：規格（COMBAT_SYSTEM 9.3「機體耐久歸零：機甲損毀」）= false；實際 = false → 一致
- 損毀時的 ext.mech：{"used":true,"gear":"standard","parts":{},"left":0,"broke":"mw_tw6_arm"}；感載 0 → 16
- 核對 H13：感載至少 +15（損毀）：規格（COMBAT_SYSTEM 9.3「感載 +15」；回灌是否再加在損毀那一擊上，9.4 寫「最後才把回灌加到機師的感載」，實際值見上一行）= true；實際 = true → 一致
- 核對 H14：損毀記 left = 0 與壞一件武器：規格（CRAFTING 15.1 表；M6-mech 9）= {"left":0,"broke":true}；實際 = {"left":0,"broke":true} → 一致
- 核對 H15：壞掉的武器是機甲武器之一：規格（COMBAT_SYSTEM 9.4「掛點的武器隨機壞一件」）= true；實際 = true → 一致

# 四、持續與時間到（COMBAT_SYSTEM 9.3「持續 2＋同步 回合」；9.4「時間到」）

## 每個自己的回合開始時的樣子（主角啟動後一直結束回合）

### 主角啟動

- 報告 `battle.step`（kind combat，result step）：測試主角 啟動了標準機（機體 33／33）。
  - changes：{"op":"battle","state":{"id":"b1","mode":"meat","grade":1,"round":1,"order":["a1","f1"],"turn":0,"units":{"a1":{"name":"測試主角","actor":"pc","control":"player","grade":1,"rank":"elite","attrs":{"body":20,"reflex":20,"tech":20,"intellect":20,"resolve":18,"charm":20},"skills":{"mechanics":5,"interface":…
  - 時間軸的拍：hull{"target":"a1","mount":true,"name":"標準機","hp":{"now":33,"max":33}}
- 花的分鐘：0
- 掛鉤呼叫：battle:hull.mount×3、battle:action.done×18、report.before×25、report.after×31
- 掛鉤回傳了東西的：
  - battle:hull.mount（mech）→ false
  - battle:hull.mount（mech）→ false
  - battle:hull.mount（abilities）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（combat）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（enemies）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（hack）→ false
  - battle:action.done（curtain）→ false
  - battle:action.done（abilities）→ false
  - battle:action.done（mech）→ false
  - battle:action.done（mech）→ false
- 事件順序：
  ```
  077 core/state/commit report.before r6
  078 core/state/commit report.after r6
  ```

- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:hull.hit×6、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:hull.hit×6、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:hull.hit×6、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:hull.hit×6、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:hull.end×6、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.hit×5、battle:damage.hp×1、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:attack.before×9、battle:attack.after×17、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:action.done×18、report.before×25、report.after×31
- 木樁一步：battle.step/step（changes battle）；掛鉤 battle:ai.step×6、battle:turn.end×12、battle:round.start×14、battle:turn.control×2、battle:turn.start×20、report.before×25、report.after×31

| 輪 | 機體 | 持續（開始時） | 上回合結束剩的行動點 | 行動點（開始時） | 這回合回復了 | 行動點上限 |
|---|---|---|---|---|---|---|
| 1 | 無 | — | — | 9 | — | 9 |
| 2 | 32/33 | 4 | 0 | 5 | 5 | 9 |
| 3 | 31/33 | 3 | 0 | 5 | 5 | 9 |
| 4 | 31/33 | 2 | 0 | 5 | 5 | 9 |
| 5 | 30/33 | 1 | 0 | 5 | 5 | 9 |
| 6 | 無 | — | 0 | 3 | 3 | 9 |
| 7 | 無 | — | 1 | 4 | 3 | 9 |
| 8 | 無 | — | 2 | 5 | 3 | 9 |
| 9 | 無 | — | 3 | 6 | 3 | 9 |
| 10 | 無 | — | 4 | 7 | 3 | 9 |

- hull.end：[{"round":5,"unit":"測試主角","why":"time","left":29}]
- 啟動之後、機甲還在的自己的回合開始：4 個；那幾回合的回復：[5,5,5,5]；機甲下來之後第一個回合的回復：3
- 核對 K1：時間到下來（why=time）：規格（COMBAT_SYSTEM 9.4「時間到：正常解除」）= "time"；實際 = "time" → 一致
- 核對 K2：持續 2＋同步（3）= 5：啟動那一回合算第 1 個，之後 4 個自己的回合機甲還在：規格（COMBAT_SYSTEM 9.3「持續 2＋同步 回合」）= 4；實際 = 4 → 一致
- 核對 K3：機甲在的每個回合開始，行動點回復 = 3 + 2：規格（COMBAT_SYSTEM 9.3 表（行動點每回合多回 2））= [5,5,5,5]；實際 = [5,5,5,5] → 一致
- 核對 K4：時間到之後的第一個回合：機甲已經下來、行動點不給加值（回復 = 3）：規格（COMBAT_SYSTEM 9.4「怎麼下來：時間到」（回合開始剩 1 回合的機甲，那一回合已經沒有機甲））= {"hull":false,"regen":3}；實際 = {"hull":false,"regen":3} → 一致
- 機甲在的最後一個回合（持續剩 1）回復 5；第一個沒有機甲的回合回復 3。表上「持續」是回合開始、倒數之後的值

# 五、整備費與修理（CRAFTING 15.2～15.5）

## 每週整備費（CRAFTING 15.2；M6-mech-garage 1）

- 帳單掛鉤 bill.collect 的擁有者：mech、cyberware、roster、home、drugs、curtain、away
- 現在第 13 天；三具都是第 0 天取得
- 第 1 週（取得後的第一個週一，應該免）：[]
- 第 2 週：[{"id":"mech_upkeep:m1","name":"標準機整備","amount":63,"order":10},{"id":"mech_upkeep:m2","name":"喬的標準機整備","amount":63,"order":10},{"id":"mech_upkeep:m3","name":"路人的標準機整備","amount":63,"order":10}]
- 核對 U1：取得的下一個週一不收（W84）：規格（dev/work/M6-mech-garage.md 要做的 1）= 0；實際 = 0 → 一致
- 核對 U2：I 級每週整備費 = 250 × 0.25 = 63（四捨五入）：規格（CRAFTING 15.2 表（I 63））= [63,63,63]；實際 = [63,63,63] → 一致
- 核對 U3：每具一行：主角「<機甲名>整備」、夥伴「<人名>的<機甲名>整備」：規格（M6-mech-garage 1（W85））= ["標準機整備","喬的標準機整備","路人的標準機整備"]；實際 = ["標準機整備","喬的標準機整備","路人的標準機整備"] → 一致
### 時間過到第二個週一的早上 07:00（第 14 天，結算）

- 花的分鐘：1260；狀態：帳戶 49811、現金 3000
- 掛鉤呼叫：report.before×50、report.after×62、time.passed×21、bill.collect×7、bill.settled×7、director.pool×1、turn.end×3
- 掛鉤回傳了東西的：
  - bill.collect（mech）→ [{"id":"mech_upkeep:m1","owner":"mech","name":"標準機整備","kind":"due","amount":63,"order":10,"pay":"cred","detail":"1 級每週的固定開銷 250 × 0.25 × 修理係數 1"},{"id":"mech_upkeep:m2","owner":"mech","name":"喬的標準機整備","kind":"due","amount":63,"order":10,"pay":"cred","detail":"1 級每週的固定開銷 250 × 0.25 × 修理係數 1"},{"id":"…
  - time.passed（bills）→ [{"kind":"downtime","action":"bill.settle","location":{"district":"tw6_ward","block":"tw6_garage"},"actor":"pc","party":[],"timeline":[{"layer":"meat","text":"標準機整備：付了 63。","tag":"bill.line","data":{"id":"mech_upkeep:m1","owner":"mech","name":"標準機整備","kind":"due","amount":63,"order":10,"pay":"cred",…
- 事件順序：
  ```
  151 core/state/commit report.before r5
  152 core/state/commit report.after r5
  153 core/state/commit report.before r6
  154 core/state/commit report.after r6
  ```

- 欠費記錄：[{"id":"m1","owed":0},{"id":"m2","owed":0},{"id":"m3","owed":0}]；帳戶 49811

## 欠整備費：兩週不付，上限 −10（CRAFTING 15.2；M6-mech-own「欠整備費兩週：上限 −10」）

- 核對 U4：欠兩週：機體耐久上限 33 − 5 × 2 = 23：規格（CRAFTING 15.2「每欠一週，機體耐久的上限 −5，最多 −15」）= 23；實際 = 23 → 一致
- 核對 U5：欠很多週：上限 −15 封頂：規格（CRAFTING 15.2「最多 −15」）= 18；實際 = 18 → 一致

## 修理估價：I 級標準機剩 13 點（CRAFTING 15.2、15.3）

- 在修車廠（F2）：{"id":"m1","missing":20,"points":20,"self":{"how":"self","service":"rack","points":20,"money":120,"plates":1,"parts":[{"need":{"type":"plate","grade":1,"label":"板材（第 1 件）"},"by":"part","id":"pl_tw6_1","name":"標準機的plate"}],"minutes":480,"check":{"by":"pc","skill":"mechanics","dc":12,"bonus":10,"chance":0.95,"rolls":1},"block":"自己修要在家裡的整備架（住處有一間房是車庫）。"},"shop":{"how":"shop","service":"shop","points":20,"money":240,"plates":1,"parts":[{"need":{"type":"plate","grade":1,"label":"板材（第 1 件）"},"by":"part","id":"pl_tw6_1","name":"標準機的plate"}],"minutes":240,"check":null,"block":null}}
- 核對 R1：每點 150 × 0.08 = 12（送修，×1）；缺 20 點 = 240：規格（CRAFTING 15.2）= 240；實際 = 240 → 一致
- 核對 R2：每 20 點一件板材：缺 20 點 = 1 件：規格（CRAFTING 15.3「一次修理吃的零件」）= 1；實際 = 1 → 一致

## CRAFTING 15.5 的例子：III 級星旗野馬、三塊 III 級板材、剩 18 點

- 野馬：{"frame":"mf_probe_mustang_3","grade":3,"plates":["pl_probe_3","pl_probe_3","pl_probe_3"],"durability_now":18}；滿 = 66
- 核對 R4：板材連同骨架最多同級精英生命 × 0.4：167 × 0.4 = 66：規格（CRAFTING 15.5「滿是 66，不是 55＋15＝70」）= 66；實際 = 66 → 一致
- 主角在修車廠看野馬（by=pc）：{"id":"m2","missing":48,"points":48,"self":{"how":"self","service":"rack","points":48,"money":2150,"plates":3,"parts":[{"need":{"type":"plate","grade":2,"label":"板材（第 1 件）"},"by":"part","id":"pl_probe_3","name":"野馬的板材"},{"need":{"type":"plate","grade":2,"label":"板材（第 2 件）"},"by":"part","id":"pl_probe_3","name":"野馬的板材"},{"need":{"type":"plate","grade":2,"label":"板材（第 3 件）"},"by":"part","id":"pl_probe_3","name":"野馬的板材"}],"minutes":1440,"check":{"by":"pc","skill":"mechanics","dc":16,"bonus":10,"chance":0.75,"rolls":3},"block":"自己修要在家裡的整備架（住處有一間房是車庫）。"},"shop":{"how":"shop","service":"shop","points":48,"money":4301,"plates":3,"parts":[{"need":{"type":"plate","grade":2,"label":"板材（第 1 件）"},"by":"part","id":"pl_probe_3","name":"野馬的板材"},{"need":{"type":"plate","grade":2,"label":"板材（第 2 件）"},"by":"part","id":"pl_probe_3","name":"野馬的板材"},{"need":{"type":"plate","grade":2,"label":"板材（第 3 件）"},"by":"part","id":"pl_probe_3","name":"野馬的板材"}],"minutes":720,"check":null,"block":null}}
- 核對 R5：送修：48 點 × 89.6 = 4,301：規格（CRAFTING 15.5）= 4301；實際 = 4301 → 一致
- 核對 R6：送修：板材 3 件：規格（CRAFTING 15.5）= 3；實際 = 3 → 一致
- 核對 R7：送修：12 小時：規格（CRAFTING 15.5）= 720；實際 = 720 → 一致
- 核對 R8：自己修：材料 ×0.5 = 2,150：規格（CRAFTING 15.5（估價欄；實際要在自己家的車庫才修得了））= 2150；實際 = 2150 → 一致
- 核對 R9：自己修的檢定 DC = 10 + 3 × 2 = 16：規格（CRAFTING 15.5；15.3）= 16；實際 = 16 → 一致
- 第 3 週的整備費（含野馬）：[{"id":"mech_upkeep:m1","name":"標準機整備","amount":63},{"id":"mech_upkeep:m2","name":"喬的野馬整備","amount":420},{"id":"mech_upkeep:m3","name":"路人的標準機整備","amount":63}]
- 核對 R10：野馬（喬）每週整備費 = 2,400 × 0.25 × 0.7 = 420：規格（CRAFTING 15.5）= 420；實際 = 420 → 一致

# 記下的事（規格沒寫清楚、不算違反）

- 背著的機甲在 gear.slots_taken 回的格名是「main」（M6-mech-own 工單寫 primary）；格名要和 gear 的主武器格 id 對得上，這一支探針沒有穿主武器來驗
- 主角解除之後沒有再輪到路人（戰鬥先結束了），D3 沒有取到樣本
- 結算敘述的機甲行只寫骨架名（「標準機剩 26 點，受損」），兩具同型號的機甲（主角與喬都是標準機）分不出是誰的；M6-mech-own 6 的範例句也只有骨架名（「野馬剩 18 點，重損」），所以不算違反，但玩家看會混
- 放在車庫（或整備坑）、損毀的機甲不帶進戰鬥（M6-mech-own 工單：yard、garage 不帶進戰鬥），所以戰鬥裡路人那一格沒有啟動鈕（ready=false、blocks 空）；COMBAT_SYSTEM 9.4「少哪一項就把哪一項寫在灰掉的鈕上」在戰鬥裡只對第 2、3、5 項成立（W4、W5、D2），第 1、4 項的原因只在出發前的 ownView 看得到。照工單這樣做，規格的字面讀法則是要在戰鬥裡也有灰掉的鈕：待使用者裁決
- 損毀的那一具沒有 mech_ready，所以啟動鈕「沒有」而不是「灰掉並寫原因」；COMBAT_SYSTEM 9.4「少哪一項就把哪一項寫在灰掉的鈕上」指的是五項檢查，第 1 項「機甲不是損毀」只在 ownView 的檢查裡寫得出原因，戰鬥裡的鈕看不到
- 物理 10 → 機體掉 2（機師護甲 0＋機體加值 4）；9.4「受擊」寫護甲上限 8 但沒寫機體吃傷害時怎麼減，引擎沿用一般護甲規則
- 持續的讀法：9.3「2＋同步 回合」、9.4「回合開始剩 1 回合的機甲，那一回合已經沒有機甲」。實際：啟動那一回合算第 1 個，其後 4 個自己的回合有機甲（持續倒數 4、3、2、1），第 6 個回合開始時機甲下來、不給加值；合起來 5 個回合，兩句都對得上

# 和規格不一致的地方

- **G5** 結算敘述沒有連續的句號（bug B083，dev/bugs/2026-12-03-B083.md）：規格（文字品質（一句一個句號）；M6-mech-own 6 的範例句「野馬剩 18 點，重損。」）= false，實際 = true
