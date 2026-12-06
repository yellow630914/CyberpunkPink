# PROBE-stage-walk：冒煙第八、九輪的委託階段斷點（B-八1 走不到、B-八2 打輸、B-九2 撤退後還 active）

- 做的人：cpp-tester-probe；日期 2026-12-06；分支 claude/stoic-gauss-lqlz0t
- 只追查，沒改 `engine/src`、`docs/content`、`formal-full-game.test.ts`；沒 commit、stash，沒跑整套測試。
- 探針：`engine/tests/probe/stage-walk.probe.test.ts`（`cd engine && PROBE_OUT=<檔案> npx vitest run tests/probe/stage-walk.probe.test.ts`，約 80 秒；24 個 it；`-t "所有有 fits"` 只跑靜態掃描、`-t "B-九2"` 只跑撤退那組）
- 原始輸出：`dev/probes/stage-walk-2026-12-06-raw.txt`
- 對照日誌：`/home/user/claude_formal_run53.log`（54、55 同樣的斷點）。注意：工作樹裡 FIX-scale 已經進了 `commission/run.ts`（`squadOf`、`scaleEncounter`），單人現在第一個守備崗只有 1 個敵人，冒煙的「砍成 2 個」已經是空動作。

## B-八1：委託階段 walkTo 走不到／「沒有開這一面」

### 結論（每個出身的實際原因）

| 出身 | 斷在 | 原因 | 類別 |
|---|---|---|---|
| hive、corp | 階段 3，walkTo post G2 | 階段 3 的 assault 入口是 `E4`(0,7)，在 `map_shop_street` 後巷最左邊，被 (2,7) 的半掩體 `o` 封在 2 格的口袋裡，連憑證都走不出去 | 資料 ＋ 生成器沒驗證 |
| oldport | 階段 3，walkTo post G1 | 入口 `lower`(2,0) 到 G1(8,3) 要過上鎖的門 `%`；walkTo 不撬鎖 | 測試（要先撬鎖／拿憑證） |
| under | 階段 3，chooseFace meat | under 的委託主面是 net，階段 3 只開 net，不開 meat | 測試 |
| under | 階段 2，走到 post 之後 | 目標在 `floor`，路上踩上連接格換了圖（站到 lobby(1,1)），目標沒到 | 資料（見下面 office_floor） |
| nomad | 階段 3，walkTo post | 不是走不到：開戰失敗「Cannot read properties of undefined (reading 'map')」 | 引擎／資料（新，B-八3） |
| pleasure | 第二件 engage | 同 hive：post 走不到（`rooms` 圖） | 資料 |

### 根本原因 1：商店街一段的後巷入口 E4（hive、corp，也影響 collect／sabotage／rescue／promote／escort 全部用這張圖的委託）

- 版面 `map_shop_street`，第 7 列 `E,o,3,,,,X,o#`：(0,7) 是 E4、(1,7) 是地面、**(2,7) 是半掩體 `o`**。半掩體 `walk:false`（`engine/src/core/grid/model.ts:57`），後巷只有一格寬（第 6、8 列是牆），所以 E4 只剩 (0,7)、(1,7) 兩格，連憑證也走不到 G1、G2、X1、X2、T1、T2 或後巷其餘部分。
- 後巷本來就只靠上鎖的門 `%`(7,6) 接到店裡、再接到街上（設計如此，要憑證／撬鎖／接管）；但 E4 這一側連走到那扇門都走不到。
- 規格也是這張圖：`docs/content/COMMISSION_MAPS.md` 第 18 節的圖，第 7 列同樣是 `E,o,3,,,,X,o#`；入口表寫 E4「沒有條件」，所以規格自己前後不一致（`o` 是「擋路的擺設」，不該放在一格寬的走道上）。
- 引擎有關的點：`engine/src/features/fixer/gen.ts:1007`（`entries = shuffle(rng, marksOf(sheet, 'E'))`）、`:1049`（`f.post = rng.pick(guards)`）、`:1053`（`goal.at = rng.pick(marksOf(...))`）、`:710`（`sheetsFor`）：入口、保全崗、目標都是亂數各挑各的，沒有驗證「入口走得到崗與目標」。
- 重現：種子 20261121、hive、接 fx_alian 第一件、出發、三個階段都選 assault；階段 3 進場在 `street`(0,7)，`gridMove([6,2])` 回「走不到那裡。」（`core/grid/walk.ts:176`）。walkTo 本身沒有錯。
- 最小修法：
  1. 資料（首選）：`docs/content/COMMISSION_MAPS.md` 第 18 節 `map_shop_street` 的 `street` 圖，第 7 列 (2,7) 的 `o` 改成 `,`（後巷的垃圾箱半掩體改放別處，例如 (4,7) 的遭遇點周圍；遭遇點 ③ 的掩體配置用的是遭遇點表，不靠版面的 `o`）。這樣 E4 能走到後巷與 X3，到街上的 G、X 仍要過 `%`(7,6)（拿憑證或撬鎖）。
  2. 引擎（保險，建議另開單）：生成時驗證（gen.ts 1007～1053 附近），只挑「入口 → 崗 → 目標」彼此可達（憑證算可達）的組合；或在內容檢查（`commissionMapProblems`）加「每個 E 到每個 G／目標標記，圖內可達（連接格當終點、上鎖的門算過得去）」。靜態掃描見下表，目前 53 個（入口,目標）組合連憑證都走不到。
  3. 冒煙（不等資料修）：階段進場後若 `walkTo` 丟「走不過去」，先試 `unlock`（`features/explore/uses.ts:196`，pick／break）；仍不行就 `retreat` 並記繞過（這是合法的玩家路），不要記成斷點。

### 根本原因 2：上鎖的門 `%`（oldport 階段 3 等）

- `map_lab` `lower` 圖：入口 E1(2,0) 到 G1(8,3) 要過 `%`。`engine/src/features/explore/walk.ts:263` 的放行規則：有憑證（K）或那一區被接管才放行，否則 `gridWalk` 尋路把門當牆 → 「走不到那裡」。這是設計（SITES 12.5 節「門鎖」），不是資料錯。
- 玩家的路：站到門旁，`unlock(k, state, [x,y], 'pick'|'break')`（`explore/uses.ts:196`；`unlockBlock` 先問能不能），成功後門變 `door` 才走得過去。冒煙沒有這一步。
- 同類（只要憑證／撬鎖／接管就通）的組合在掃描表裡標「要憑證」，共 約 100 個（入口,目標）組合，是這個類別，不是資料錯。

### 根本原因 3：階段只開別的面（under 階段 3）

- `抹除・目標樓層` 的主面是 net，階段 3 `faces` 只有 net。`chooseFace('meat')` → `commission/run.ts:77`「這個階段沒有開這一面。」。
- 冒煙的 `playStageSafe` 無條件 `chooseFace(g.k, g.state, 'meat')`。修法（測試）：先看 `readRun(state).def.stages[stage-1].faces` 有沒有 `meat`；沒有（只開 net／opinion）就停下，用 `retreat` 收（階段 3 是決定性的一步，只能在主面完成，`run.ts:78`），標成「等網內步驟」的軟斷點，不是引擎問題。

### 根本原因 4（新，B-八3）：meat 面挑到沒有武器的網內兵種

- nomad 階段 3 的守備是 `rank: boss, faction: starbelle, grade: 2`（決定性的一步）。`engine/src/features/enemies/pick.ts:78` 的現實挑選只排除 `kind` 是 lace／program／mech；星旗防務的首領只有兩個：`en_sb_sergeant`（軍士長，有武器）與 `en_sb_controller`（管制官的化身，`kind: human`、寫了 `constructs`、**沒有 `weapons`**），等級都是 4～5，離 2 級同樣遠，同距離取 id 排序後抽——抽到 controller。
- `engine/src/features/enemies/stats.ts:92` `buildWeapons`：`e.weapons.map` → 「Cannot read properties of undefined (reading 'map')」，`gridMove` 把它包成「這裡的戰鬥開不起來（…）」整步回 refused（`shell/game.ts:2087`）。
- 影響：任何現實面守備的位階與勢力湊到「只有 net 兵種可挑」的組合都會中。無武器又不是 lace／program／mech 的兵種（`kind` 非這三種、沒 `base`）有：`en_sb_controller`、`en_ng_chief`、`en_whisper_ferryman`、`en_whisper_reefwarden`，還有 elite／minion 的 `en_ng_netrunner`、`en_netvigil_agent`、`en_whisper_hearer`、`en_whisper_navigator`、`en_deep_stayer`、`en_sb_ew_avatar`、`en_bs_contractor_avatar`、`en_whisper_avatar`、`en_whisper_salvager`。
- 最小修法：引擎 `pick.ts:78` 現實（`!net`）也跳過 `weapons` 為空的兵種（或 `netCapable` 且沒有 `weapons` 的）；資料：`docs/content/ENEMY_ROSTER.md` 第 283 行起「管制官的化身」的 kind 改成 `program`／`lace`，與其他網內的化身一致。兩個都做最穩。

### 其他入口到 post／goal 走不到的圖（靜態掃描，原始輸出 `stage-walk-2026-12-06-raw.txt` 第 77 行起）

做法：對 `engine/packs/base/pack.json` 的 `special_map`（132 張；fits 有東西的 30 張），每張每個 E 算圖內可達（連接格 `links` 當終點不穿過、`%` 分「不帶憑證」「帶憑證」兩種）到每個 G（post）與 X／T（reach／take／check 的目標）。

連憑證也走不到（資料問題，都在 `docs/content/COMMISSION_MAPS.md` 對應那一節的版面）：

| 圖 | 圖內 sheet | 入口 | 走不到 |
|---|---|---|---|
| map_office_floor | floor | E1 (1,6) | G1(10,4)、T1(2,1)、T2(5,1)、T3(10,1)：E1 在左下 (1..3,6..7) 的小間，(4,6)(4,7) 是牆，唯一出口是 (3,5) 門通到 (3,4) 的連接格，直接換到 lobby |
| map_mansion | garden | E1 (12,3) | G1(2,6)、G2(6,7)、X1(0,2)、X2(11,4) |
| map_studio | studio | E1 (0,1) | G1(8,2)、G2(1,7)、T1(7,1)、T3(3,5)、X1(9,7) |
| map_studio | studio | E2 (0,7)、E3 (10,7) | T2(3,2) |
| map_casino | hall | E1 (0,2) | G1(11,2)、G2(3,7)、T1(8,1)、T2(7,5)、X1(5,7)、X2(11,7) |
| map_shop_street | street | E4 (0,7) | G1(10,1)、G2(6,2)、T1(5,4)、T2(9,4)、X1(1,1)、X2(11,2)、X3(9,7)（根因 1） |
| map_rooftop | roof | E1 (8,2)、E2 (10,4) | G2(2,6) |
| map_rooftop | roof | E3 (3,8) | G1(7,5)、T1(2,2)、T2(4,3)、T3(8,3)、X1(9,4)、X2(9,6) |
| map_maid_cafe | cafe | E1 (0,2) | G1(8,4)、G2(8,6)、T2(8,1)、T3(2,6)、X1(9,7) |
| map_maid_cafe | cafe | E2 (10,7) | G1(8,4)、G2(8,6)、T1(2,1)、T2(8,1)、T3(2,6) |
| map_maid_cafe | cafe | E3 (3,8) | T1(2,1)、X1(9,7) |
| map_service_level | kitchen | E1 (0,6) | X1(11,7) |
| map_service_level | kitchen | E2 (12,7) | G1(9,7)、T1(4,5) |
| map_truck_stop | diner | E1 (6,0) | G1(8,5)、T1(10,3) |

要憑證／撬鎖／接管才到（設計內，測試要先 `unlock`；不是資料錯）：office_small、office_floor（lobby）、server_room、lab、club、doll_house、clinic、mansion、apartment、hotel、casino、convenience、subway、sewer、venue、checkpoint、maid_cafe、company_dorm、dive_parlor、shop_street（E1～E3 到 X3）。

沒有 E 或沒有 G 的 sheet（內部層，只在用連接格進去；`sheetsFor`（gen.ts:710）已經擋掉當第一個以外的入口用，不是錯）：office_floor.top、club.vip、doll_house.booths、mansion.upstairs／hall（沒有 G）、subway.tunnel、sewer.entry／basin、yacht.cabins。

注意：位於 `lobby` 等「入口層」的 sheet 另一層（例如 floor）被階段 2、3 當成 meat 面的 sheet 時，生成器的 `sheetsFor` 取 `min(i, sheets.length-1)`，這時 E 的選擇就用該層的 E——所以 floor 的 E1 真的會被抽到，under 階段 2 的實況就是這樣（站到 lobby(1,1) 而不是 floor 的崗）。

## B-八2：守備砍到 2 個之後仍然輸

### 先對事實

目前工作樹（含 FIX-scale）、照冒煙順序（建角 → 穿 → 睡 → 換衣服 → 接 → 出發）逐階段打，7 個出身 × 2 種順序的結果：

| 出身 | 打贏 | 打輸或沒打到 |
|---|---|---|
| hive | 階段 1、2 | 階段 3 沒打（入口走不到，根因 1） |
| corp | 階段 1、2 | 同上 |
| nomad | 階段 1、2 | 階段 3 沒打（根因 4，開戰丟錯） |
| under | 階段 1、2 的 post（其中 smoke 順序階段 2 站錯圖） | 階段 3 沒有 meat 面 |
| pleasure | 階段 1 | 階段 2 輸（進場血量 9／52，smoke 順序）；階段 3 的守備是 `樂園的白衣` 精英（120hp、護甲 4、磁鎖手銬的電擊 12d）輸 |
| oldport | 階段 1 | 階段 2（smoke 順序）進場血量 40，輸給 `看貨人`（麻醉槍 4d）；plain 順序贏；階段 3 走不到 |
| sakura | 無 | 階段 1 就輸：近戰柳葉刀 3d+4 打 `同擔` 41hp、4d（滿血 52hp 也輸；兩種順序一樣） |

也就是說：**hive、corp、nomad、under 在目前的工作樹裡沒有輸**（日誌 run53～55 也沒有「階段的戰鬥輸了」這一行：輸的是 pleasure、oldport、sakura，nomad 在 run55 有一次，之後就變成開戰丟錯）。這四個出身斷的是走不到、沒有開面、開戰丟錯，不是打輸。如果日誌裡有看到它們打輸，是更早的工作樹（FIX-scale 之前）。

### 兩邊差在哪（上一個探針 vs 冒煙）

1. **裝備：一樣，都有穿上**。探針逐項檢查：`equip` 都成功，`gearOf` 是 `worn.armor`／`carry.side`（hive）、`worn.upper/lower`（corp 西裝）、nomad 只有霰彈槍（`carry.side`，沒有護甲，`arm0`），戰鬥單位的武器與護甲值兩邊相同（例：hive `通用手槍框 初版 3d+0`、`arm3`；corp `通用手槍框-200 3d+2`、`arm0`）。冒煙的睡覺、換衣服（`dressDraft`）把制服放進 `worn.upper`，沒有碰 `armor`／`carry`，不影響。corp 的西裝護甲值是 0，nomad 沒有護甲：這是資料（建議裝備），不是沒穿上。
2. **砍的是哪一份 ranks：砍的是實例上的 `ext.guards[<崗>].foes`**（`state.maps.instances[map].ext.guards`），不是 `face.encounter`（模板的位階陣列，`commission/run.ts` 的 `planMeat` 讀它再照人數縮減）。兩邊的砍法一樣；現在 FIX-scale 讓單人一開始就只有 1 個敵人，所以「砍成 2」不再有效果（日誌「保全崗守備砍成 2 個」是空動作）。
3. **戰鬥用的 AI 一樣**：都是 `testkit` 的 `fightOut` → `playOut` → `battleNext({ anyone: true })`，我方也由 AI 選動作；沒有第二套自動打法。
4. **真正的差別是狀態不連續**（上一個探針只打第一階段、第一場；冒煙連打三個階段）：
   - 血量不會回：階段與階段之間 `breathe`（`commission/run.ts:798`）只補彈匣（`rest.done stage`），不補血；建議裝備裡的 `it_medgel_1`（hive 2 個）冒煙沒用。pleasure 階段 2 進場血量 9/52、oldport 40/52 就是這樣。
   - 階段 3 的位階是 `["elite","elite","minion","minion"]`（最後一個階段，`fixer/gen.ts` 的 `enc.last`）：單人縮減之後只剩一個精英以上的東西（pleasure 的白衣 120hp 護甲 4），單人穿 12 點裝備打不過；這是遭遇縮減（FIX-scale）的數字問題，不是裝備沒穿。
   - sakura 的近戰武器單人輸給同擔，原因沒有追到（是我上一個探針留的疑問，這次兩種順序一樣輸）。
   - 隨機：睡覺、換衣服、出發之前的步驟不同，骰面不同（hive 階段 1 的敵人 smoke 順序是扒手，plain 順序是野犬），所以靠近平衡線的戰鬥兩邊結果可能不同。

### 冒煙該怎麼對齊

- 不用再砍守備（FIX-scale 已經縮減）；`playStageSafe` 的 `trimGuards` 可以拿掉，並把輸的處理保持：輸是合法的路，走 `takeDefeat`。
- 要讓贏的路徑連續打得下去：每個階段打完用背包的 `it_medgel_1`（`use`）補血，或階段間 `breathe`；階段 3 單人打不贏精英的出身（pleasure、oldport、sakura）就不要強求打贏，記成「輸的路」。
- 連打前先把血量補滿的繞過要標在路線裡（和其他繞過同一種）。

## B-九2：打完或撤退之後委託還是 active，後面被「進行中」擋住

### 先對事實（日誌 run55）

- 被「「抹除・攝影棚」進行中，只能做副本裡的事…」擋住的是 **under 與 pleasure**（BOND、商店、存讀、推進 14 天各一行）；corp、nomad 在 run55 沒有這句，corp、nomad 的後續斷點是「你不在這個任務點的地方」（BOND 開窗的位置，另一件事）。
- 被擋的不是第一件委託，是**第二件**（`委託・打輸一次（投降）`）：標題是「抹除・攝影棚」，不是第一件的「抹除・目標樓層」。

### 規格語意

- 撤退：`docs/systems/COMMISSIONS.md` 第 43 行（封閉）、第 137 行（「**撤退**永遠是選項。撤退會把所有進度回退到進副本之前，委託還在手上，可以重新準備再進去。副本沒有『部分完成』」）、第 381 行（「撤退與委託失敗都回退到進副本之前」）。`fixer/board.ts:418` 的註解也寫「撤退不是放棄：那是回到進去之前，委託還在手上」。
- 所以：**撤退只收副本（commission 活動結束），委託（Job）還是 `active`，可以再出發**。不是失敗。
- 「進行中」的擋法：擋的是**副本這個活動**（`commission` 活動，order 90，進行中是封閉的，只放行白名單；`engine/src/features/commission/index.ts` 檔頭、`commit:*` 的 `activity.blockOf`），不是「手上有 active 的委託」。探針驗證：委託 active 但沒有 run 時，商店（`commit:trade.checkout`）、睡覺（`commit:rest.sleep`）、存檔都不擋；只要 `readRun(state)` 還在就擋。所以規格與引擎一致，不需要改擋法。

### 為什麼第二件打輸之後 run 還開著

- 第二件「打輸一次」是 `surrender` → 戰敗事件 → `acceptDefeat`。戰敗事件的 `fails_commission` 決定結果（`commission/close.ts` 檔頭：true 回到入口並結算失敗；**false → 不回退，留在這個階段、回到選分支之前**）。under 的 `df_robbed_nora_roof`（hive、corp 也是這個，或 `df_pow_lonestar`）是 `fails_commission: false`：接受之後委託仍 `active`、`run.step === 'branch'`、副本還開著。探針（B-九2 under）：takeDefeat 之後 `run={"id":"cm_fx_bookshop__1__1","step":"branch","stage":1}`，商店與睡覺都被擋。
- 其他出身（nomad、oldport、sakura）的事件 `fails_commission: true`，接受之後委託 `failed`、run 結束，不擋。

### 怎樣把委託收掉（各條路的入口）

| 想要的結果 | 入口 | 結果 |
|---|---|---|
| 做完 | 最後一個階段打完，`commission.finish`（`commission/run.ts:820`，目標達成會自動接）→ 委託 `done` | 結算、報酬 |
| 只離開副本，委託留著 | `retreat(k, state)`（`features/commission`，`run.ts:809`；戰鬥中不能撤退） | run 清掉、委託仍 `active`（探針：under 撤退後兩件都 `active`，商店、睡覺都不擋） |
| 失敗 | 戰敗事件 `fails_commission: true` 的 `acceptDefeat`；或全員倒下（`takeDefeat` 的第 3 步） | 委託 `failed` |
| 放棄（把委託還給中間人，信譽扣） | `drop(k, state, jobId)`（`features/fixer/board.ts:420`；只收 `active`，不看有沒有 run） | 從手上拿掉；出發前 −2、出發後 −5 街頭信譽 |

### 冒煙要離開委託、繼續做別的事，正確的步驟

1. 輸了 → `takeDefeat`（事件 → 成人場景停下 → `acceptDefeat`）。
2. 之後 `readRun(g.state)` 還有（`fails_commission: false` 的事件）：`g.commit(retreat(g.k, g.state))`。不要靠 `jobOf(...).status` 判斷，要看 run。
3. 手上還有 `active` 的委託（第一件撤退收掉的、第二件 `false` 事件留下的）：不影響商店、存讀、推進 14 天，可以留；若要乾淨，`drop`，並接受信譽扣分，或不管它。
4. 冒煙現在的 `playStageSafe` 壞掉時用 `retreat`（`formal-full-game.test.ts` 的「階段的步驟丟錯…撤退收掉副本」那一段）是對的；沒有的是「打輸一次」那一步：`takeDefeat` 之後沒有檢查 run，要補 `if (readRun(g.state)) g.commit(retreat(g.k, g.state))`。

### 另一件在這一路上看到的（B-九3，資料）

- hive、corp 第二件打輸之後，`acceptDefeat` 丟錯：「戰敗事件 df_pow_lonestar 的內文解不開：yuri.1：改完之後有 5 個選項，最多 4 個」（`engine/src/features/defeat/flow.ts:377`；檢查在 `defeat/body.ts:201`、`director/body.ts:264`）。`defeatOf().lines` 寫「戰敗事件開不起來（這件內嵌的事件格式不對：yuri…），這一次只列出結果」，事件不演、接受也丟錯，等著的戰敗卡住，之後全被核心的 `defeat` 活動擋。
- 資料：`docs/content/DEFEAT_EVENTS.md` 第 1050 行「孤星連的營房（`df_pow_lonestar`）」的 `yuri` 版本，第 2 段 `inherit: default.stages.1` 已經 4 個選項，又 `more` 加了 `stay_b`（「留下來喝…」）變 5 個，超過 `MAX_OPTIONS` 4。修法：`stay_b` 取代 default 的一個選項（`patch`），或把 default.stages.1 少一個。
- 只在抽到 `yuri` 版本時出現（探針的 hive/corp 第二件是；冒煙 run55 的 hive/corp 走到 `default` 版所以過了）。

## 要交給別人的

| 編號 | 問題 | 類別 | 最小修法 | 位置 |
|---|---|---|---|---|
| B-八1a | `map_shop_street` 後巷 E4 被 (2,7) 的 `o` 封死 | 資料 | (2,7) `o` → `,` | `docs/content/COMMISSION_MAPS.md` 第 18 節 street 圖第 7 列；同步 pack |
| B-八1b | 生成器不驗證入口、崗、目標可達 | 引擎 | gen.ts 1007～1053 只挑可達組合；或內容檢查加可達性 | `engine/src/features/fixer/gen.ts:1007,1049,1053` |
| B-八1c | 上鎖的門擋 walkTo | 測試 | 先 `unlock`（撬鎖／破門），或拿憑證 | `explore/uses.ts:196` |
| B-八1d | 階段只開 net，冒煙仍 `chooseFace meat` | 測試 | 先看 `stage.faces`，沒有就 retreat、標等網內步驟 | `commission/run.ts:77` |
| B-八1e | 另外 8 張圖的入口被封（office_floor.floor、mansion.garden、studio、casino.hall、rooftop、maid_cafe、service_level.kitchen、truck_stop.diner） | 資料 | 見上表，每張修版面 | `docs/content/COMMISSION_MAPS.md` 各節 |
| B-八3 | meat 面挑到沒有武器的網內兵種（`en_sb_controller` 等），開戰丟 TypeError | 引擎＋資料 | pick.ts:78 現實也跳過無 `weapons` 的；ENEMY_ROSTER 把 controller 的 kind 改 program | `engine/src/features/enemies/pick.ts:78`、`stats.ts:92`、`docs/content/ENEMY_ROSTER.md` 283 行 |
| B-八2 | 沒有「打輸」，hive/corp/nomad/under 是走不到／沒開面／開戰丟錯；輸的是血量不回與階段 3 精英 | 測試（＋平衡待決） | 補血、不強求階段 3 贏 | `formal-full-game.test.ts` 的 `playStageSafe` |
| B-九2 | 撤退後委託仍 active，副本沒收造成被擋 | 測試（引擎與規格一致） | takeDefeat 之後若 run 還在就 `retreat` | `formal-full-game.test.ts` 第二件步驟 |
| B-九3 | `df_pow_lonestar` yuri 版 5 個選項 | 資料 | 見上 | `docs/content/DEFEAT_EVENTS.md` 1050 行 |
