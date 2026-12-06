# PROBE-formal-block：正式世界整局冒煙的兩個阻斷（B1 出不了住處街區、B2 看板 0 件）

- 做的人：cpp-tester-probe；日期 2026-12-06；分支 claude/stoic-gauss-lqlz0t
- 目標：追出兩個阻斷的根本原因、判斷資料或引擎、給最小修法。只追查，不改 `engine/src`、不改資料。
- 產出：
  - 探針腳本 `engine/tests/probe/formal-block.probe.test.ts`（四個 `it`；`PROBE_OUT=<檔案> npx vitest run tests/probe/formal-block.probe.test.ts`，約 70 秒；重新產生會覆蓋人寫的摘要）
  - 追蹤紀錄 `dev/probes/formal-block-2026-12-06.md`
  - bug：`dev/bugs/2026-12-06-B116.md`（大）、`B117.md`（中）、`B118.md`（小）
- 規則遵守：不審核玩家匯入的東西；改檔只用 Write／Edit；沒有 commit、stash；沒有跑整套測試（只跑 formal-full-game 與自己的探針）。

## B1 結論

- 原因不是缺站、也不是開局少記一站去過，**是整局冒煙的 `moveAway`（`engine/tests/long/formal-full-game.test.ts`）只試計程車**：它先要求 `transit.visited` 非空，不然丟「沒有去過別的街區的站」，從不走路。
- 規格：docs/world/DISTRICTS.md 1.2.1「去過的站才能搭」「要走到車站才能上車」，沒有寫開局記一站去過；存檔規則 `anywhere`（讓沒去過的站也能搭）預設 false，正式包沒有 `transit_rule`。引擎（`transit/trip.ts:430` 的 `taxiBlock`、`transit.visit` 只在上車、下車、計程車抵達時記）和規格一致。
- 示意世界的新角色：住處街區 `tw_tower` 自己就有「塔下站」（`testkit/world.ts` 的 `tw_tower` F2），`cityFlow` 走過去用 `rideTo`；沒有預先記去過的站，也不靠計程車。
- 正式包：街區 `exits` 連成的圖，地面 57 個街區連成一塊，17 個有站的街區都走得到。六個出身（hive、corp、nomad、pleasure、oldport、sakura）用走的 1～3 個街區（6～48 分鐘）到站，上車、下車後 `visited` 有兩站，計程車叫得回來（探針 B1 的逐步紀錄）。`pleasure` 與 `sakura` 的住處街區本身有站（F8），但開局站在 F9，要先走到站的標記。
- 唯一真的出不去的是 **under**：地下層 12 個街區自成連通分量，地面入口只是 `landmark` 設施 → B117（資料）。
- 少的是什麼：對六個出身，**什麼都不少**（測試腳本的問題）；對 under 少的是地下層與地面的連接（資料）。**不需要**引擎開局把最近的站記成去過。

### 建議的測試腳本修法（不是我改的；formal-full-game.test.ts 目前另有人在改）

`moveAway` 改成：不要求 `visited`；用 `state.location.block` 沿 `block` 的 `exits` 做廣度優先找最近的有站街區；逐段 `walkTo(g, 出口標記)`，每段之後 `clearPending`（走路會開街頭事件）；到站街區後 `walkTo(g, 站的 at)`；`rideTo(g, line, 停靠點 id)`。注意：
- `rideTo` 的第三個參數是線上的停靠點 `id`（如 `crown_central`），不是站的 key（`b_crown_plaza:F10`）。
- `rideTo`（`testkit/steps.ts:90`）不處理車上與月台開出來的事件：探針在 hive、nomad、oldport 的車上各被一個事件擋下（「眼前有一件事要先回應」），要在每一步之後 `clearPending`（探針的 `ride()` 是做法）。
- 搭車要有帳戶錢（開局 cred 是 0）：探針先給 500；整局冒煙可以用出身的白給或先打工。
- under 在 B117 修好之前這一步會是真的斷點，建議照 B117 的結論標記成已知。

## B2 結論

- **資料／引擎的接縫問題**（兩邊都照各自的規格寫，合不起來）：special_map.fits 是短碼、commission_type.id 是 `ct_type_` 開頭，`gen.ts:920` 全字比對 → 地圖池空 → `gen.ts:924` 回「沒有 fits 含 ct_type_X 的地圖可以放下這一件」。詳見 B116。
- 逐一追（八位中間人 × eligible 類型 26 組）：全部卡在同一道門（地圖），`enemy_pick`、規模、信譽、地點、模板階段都沒有輪到；唯一例外 `ct_type_salvage`（主面 net，不選現實地圖）。`eligibleTypes` 有 2～5 種是因為它只查模板與有人登記面，不查地圖。
- 示意世界有件：類型 id 與 `fits` 都是 `t_tw_hit`（全 id），對得上。
- 驗證修法（只在探針記憶體裡補前綴）：26 組成功 25 組；七個出身的看板都是 3 件可接。剩 `ct_type_smear` → B118。
- 最小修法（擇一）：
  - 引擎一行：`engine/src/features/fixer/gen.ts:920`，`m.fits.includes(type.id)` 改成同時認短碼（`f === type.id || \`ct_type_${f}\` === type.id`）。規格依據：DATA.md 2022 行樣本與 `engine/data/schemas/special_map.json:81` 的說明都是短碼，DATA.md 1890 行類型 id 是 `ct_type_<x>`。
  - 資料一行：`tools/import/maps.py:436-437` 的 `fits.append(code)` 改成 `fits.append('ct_type_' + code)`，重跑 `build_all.py`，並把 DATA.md 樣本、schema 說明、`COMMISSION_TEMPLATES.md:2327` 樣本同步成帶前綴。
  - 依「收束」的預設傾向資料，但規格兩處與匯入字典都已是短碼，引擎一處改動最小；請總指揮決定。

## 其他觀察（不是這兩個阻斷）

- `enemy_pick` 直接問 270 格（勢力 × 等級 1～3 × 位階），挑不到的只有 `nightingale` 的雜兵（三個等級各一）。目前沒有哪個中間人的類型會用到，但之後勢力是夜鶯的現實面委託會死在這裡。
- check-pack 0 error 但委託系統整個死掉：建議加一條載入警告（有現實面階段的 `commission_type` 在所有 `special_map.fits` 都找不到）。
- 探針腳本在 git 裡已被「進行中」的自動提交帶進去過一次（397fe2d），之後我又改了；以工作樹為準。
