# M6-reef-wreck

- 交給：cpp-feature（sonnet）
- 目標：新功能 `wreck`：貼牆最小版的暗礁通路與沉船帶，加上牆——目的只有一個，**保證玩家走得到深海**。
- 規格出處：CYBERSPACE 8.4 節（暗礁的通路）、8.5 節（沉船帶；**末尾「M6 的最小版」的表是範圍**）、8.6 節開頭（牆）、8.1 節（生成、密度表沉船帶那一列、錨點、帶出去才算數）；DATA 第 10 節（`reef`、`wreck` 的欄位）；NETRUNNING 7.1 節；dev/adr/0021 第十節、W59～W63。
- 可以改的路徑：`engine/src/features/wreck/`（新）、`engine/src/features/index.ts`（加 `wreckFeature`，排在 `netrunFeature`、`diveFeature` 之後）、`engine/tests/features/M6-reef-wreck.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `reef_chart`）、dev/invariants.md（1146～1157；實作時用的是 1245～1256，M6-smoke 重編）。
- 可以用的介面：netrun 的活動（`launch`，`setup.region` 放這一區的規則）、`netrun.round`／`netrun.close`／`netrun.foe_ref`、地圖實例的 `ext.net`（只讀格式）、M6-netrun-sink 的 `pursuit: false` 與 `unplug_trace`；`k.activity.define`、`k.activity.allow('dive', 'commit:reef.'…)`；`k.grid.usesOf`；`rollCheck`、`run.save`；`launch` 戰鬥；`hostility`、`hostility_floor`、`sink` 的效果；核心 `flag`；`k.content`（設施種類 `reef_chart`、遭遇、物品）。
- 不可以做的事：不改核心、不改 netrun；近岸、中段、八種船、詞條、守礁人、具名 V 級、牆語者的前哨與嚮導、自己找水道都不做（8.5 最小版的「不做」欄）；不 import deep（過牆之後 `launch` 深海是交給活動，deep 沒裝時只剩「勸回頭」）；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 規則表 `reef_rule`（`overridable`）：`reach.wall`（3 段、DC 16、船 IV～V、追蹤度起點 40）、`chart_days` 3、`assist` 2、`events`（d6 六列，W59：`{ id, check?: { skill, attr?, dc: 'grade' | n }, fail?: 結果, pay?: { per_grade }, choose?: ['give_item' | 'fight' | 'pay'], fight?: { foes, grade? }, effects? }`）、`back_dc` −2、`big_dc` 2。
- 規則表 `wreck_rule`（`overridable`）：`ship`（無名的船：四層的名字、遭遇表貼牆那一欄的兵種 id、殘骸 d6 的六列（6 重擲）、船心首領的兩個遭遇 id、必掉的構裝表）、`region`（`net_region` 的那一筆：`map_kind: 'wreck'`、11×9、`pressure: 'trace'`、`pursuit: false`、`unplug_trace`、追蹤度的上升（往下一層 +15、戰鬥每回合 +2、漩渦碎片 +10、野生白蕾絲 +5））、`wall`（`sink_min` 50、`hostility_floor`（W63）+10、`faction`（貞網局的 id））。
- 效果 `reef_chart { reach, days }`（`ai: false`）：拿到一張水道圖（存在 `state.ext.wreck.chart`，到期失效）。水道圖的商品是資料（設施種類 `reef_chart: { price, reach }`，蚌殼市；這一張用測試資料）。
- 活動 `reef`（order 55）：暗礁的通路。狀態 `state.ext.wreck = { chart?, passage?: { reach, leg, back, picks }, big: string[] }`。
- 報告：`reef.buy`、`reef.leg`、`reef.event`、`reef.done`、`wreck.enter`、`wreck.wall`、`wreck.back`。

## 要做的

1. **水道圖**：站在帶 `reef_chart` 的設施上「買水道圖」（錢、`reef_chart` 效果、三天）；沒有有效的圖不能過礁（原因「要一張有效的水道圖。」）。
2. **過礁**（活動 `reef`；要在潛入中，站在網內帶 `reef: true` 的街區格子——資料）：三段；每段由隊伍挑一個人擲介面、潛行或意志（三選一）對 DC 16，另一人可以協助 +2；成功過去；失敗擲 `events` 一列（照固定亂數），處理完照樣過去；處理是二選一的（付錢或打一場、交一件東西或打一場）在視窗裡選；「水道搬家」時間 +1 小時並要重新找水道（水道圖作廢）；打一場是 `launch` 戰鬥。三段走完 → `launch` netrun（沉船帶：`setup.region` 照 `wreck_rule.region`、`reach: 'wall'`、`ship: 'nameless'`、追蹤度起點 40、層四、`seed` 照固定亂數）。
3. **沉船帶**：遭遇照 `wreck_rule.ship` 的兵種（`netrun.foe_ref` 回答等級與兵種）；殘骸 d6（`netrun.close` 或節點的回答；6 重擲）；船心最後一場擲船魂或蕾絲的巢、必掉一件大潮崩之前的構裝（W61）；每層一個錨點（netrun 的安全點：站上去追蹤度回到起點、可以免檢定登出、用過一次就斷）。
4. **大件的東西**（W60）：掉落帶 `big: true` 的記在 `state.ext.wreck.big`；從沉船帶登出（錨點、拔線）時丟掉，除非在錨點或船的入口選「走回程」：開活動 `reef` 的回程（`back: true`：同樣三段、DC −2、身上有大件 +2），走完才算帶出去。
5. **牆**（W62、W63）：船心的接縫是一個節點（格子標記 `seam`，`k.grid.usesOf` 列「穿過接縫」）：隊伍裡每個人的沉溺都 ≥ 50 → 這一趟以 `wall` 收掉（`netrun.finish_request`；追蹤度就地結算、不算登出、沒有敵對值），第一次立 `story:wall_crossed`、貞網局的敵對值下限 +10，接著 `launch` 活動 `netrun`（深海：`setup.region` 是 `deep`；**由 deep 回答它要的設定**：這一張發一個資料慣例的 `launch`：`{ activity: 'deep', setup: { from: 'wall' } }`——deep 沒有登記活動 `deep` 就照「勸回頭」那一支）；有人不到 50 → 一段固定的事件（文字），醒在船心的錨點（`map.at` 移到那一格），這一趟繼續。**全隊**還是**個人**：照 8.6「沉溺到 50 的人，牆讓他過去」，有人不到 50 時全隊都不能過（W：寫進回報，等使用者看）。
6. 給畫面的：`reefView(k, state)`（水道圖、這一段、可以擲的人與成功率、事件的選擇）、`wreckView`（這一層、錨點、追蹤度與拔線的 DC、大件的清單、接縫能不能過）。

## 驗收條件（`engine/tests/features/M6-reef-wreck.test.ts`；兵種、遭遇、物品、設施都是測試資料）

- 買圖 → 三天內可以過礁、第四天失效。
- 三段：成功、失敗擲事件（六列各一條：遭遇、二選一、時間 +1 並作廢水道圖、感載與沉溺）、協助 +2。
- 過完進沉船帶：四層、追蹤度起點 40、往下一層 +15、到 90 不定位（`pursuit: false`）、拔線照表、錨點回到起點並可以登出一次。
- 殘骸 6 重擲；船心首領必掉一件。
- 大件：直接登出丟掉；走回程（DC 14、身上有大件 16）帶得出去。
- 牆：全隊 ≥ 50 過去、`story:wall_crossed`、敵對值下限 +10（第二次不再加）；有人不到 50 醒在錨點、這一趟繼續。
- 拿掉 `deep`：接縫只有「勸回頭」那一支（全員 ≥ 50 也一樣），不丟錯。
- 拿掉 `wreck`：netrun、dive 的測試照常。
- `npx tsc --noEmit` 0 錯。

## 依賴

M6-netrun-sink。

## 完成時回報

改了哪些檔、測試結果、牆是全隊還是個人的讀法、和 deep 交接的 `launch` 格式（活動 `deep`）、CYBERSPACE 8.4、8.5 要跟著改的地方。
