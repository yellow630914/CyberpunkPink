# M6-deep

- 交給：cpp-feature（sonnet）
- 目標：新功能 `deep`：一趟潛水——從牆進來、海域（d8）與海況（d8）、每個海域兩層、首領與沉積、敵人的抽法（碎片與深海的生物）、60 以上溫和、第一層一成機會的浮點、海域最後的三選一（上浮、跟著海流、去群落）、深度、戰敗、過牆的標記。八個海域的地形在 M6-deep-seas。
- 規格出處：CYBERSPACE 8.6 節（全部，地形那一欄除外）、8.1 節（生成、密度表深海那一列、壓力條、帶出去才算數）、8.7 節（雙形象、記號）；NETRUNNING 第 7 節；DATA 第 10 節（`deep` 的欄位、`net_region` 的 `deep` 樣本）、6.2 節（碎片的格式）；dev/adr/0021 第十節「深海」、W64～W70。
- 可以改的路徑：`engine/src/features/deep/`（新）、`engine/src/features/index.ts`（加 `deepFeature`，排在 `wreckFeature` 之後）、`engine/tests/features/M6-deep.test.ts`（新）、dev/invariants.md（1158～1172）。
- 可以用的介面：netrun 的活動（`launch`，`setup.region`）、`netrun.round`／`netrun.close`／`netrun.foe_ref`／`netrun.finish_request`、M6-netrun-sink 的 `sink` 區；`k.battle.on('battle.start')`（記 `origin.ext.defeat_event`、`ext.habit`，照 curtain 的做法）、`k.battle.modifier`（`ai_target_pct`）、`activity.end`（戰敗被接受）；`k.activity.define`（活動 `deep`，wreck 交接用）、`k.activity.allow('dive', 'commit:deep.', 'deep')`；`k.grid.usesOf`；`k.content`（`rogue_ai` 內容的 `filter` 標籤、敵人的 `fragment`）；`tagsAllowed`；`actor.condition` 變更（`habit:`）；`sinkUpChanges`。
- 不可以做的事：不改核心、不改 netrun；不做「更深的地方」（沉溺 100 的中間人）；不寫八種地形（M6-deep-seas）；不 import wreck、colony；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 規則表 `deep_rule`（`overridable`）：`region`（`net_region` 的 `deep` 一筆：`map_kind: 'deep'`、11×9、`carve` 24～34、`pressure: 'sink'`、`sink`（DATA 第 10 節的深海數字：`enter` 0、`layer` 0、沒有 `step`、`battle` 0、`pleasure_mult` 1、`hit_cap` 6、`unplug { 10, 10, 25, 1 }`）、密度）、`fragment_share` 0.5、`axis_share` 0.6、`float_layer1` 0.1、`calm_at` 60、`down_sink` 2、`habit_days` 7、`bosses`（d6：1～3 鯨落、4～6 漩渦之心的遭遇 id）、`states`（海況 d8 的八列：`{ id, effects }`，封閉的鍵：`sink_plus`、`sediment_plus`、`event`、`person`、`boss`、`dream_rain`、`float_first`、`grade_plus`）、`sediment`（d6 六列）、`grade_by_depth`（1～2 IV、3 起 V）。
- 內容種類 `deep_sea`（`overridable`；八個海域各一筆：`{ id, name, axis: 'relation' | 'sense' | 'body' | 'look', terrain, sediment, habit, creatures: 兵種 id[] }`；`terrain` 的鍵 M6-deep-seas 才解讀，這一張只收格式）。
- 狀態 `state.ext.deep = { run?: { since, depth, seas: string[], sea, state, layer, pending?: 'current' }, seq }`。
- 活動 `deep`（order 52；進行中＝`state.ext.deep.run` 在；`start` 收 `setup: { from: 'wall' }` → 開一趟、擲第一個海域；放行 `netrun.start`、`commit:netrun.`、`commit:deep.`、`colony.start`、`commit:colony.`、戰鬥、事件、戰敗、場景、自由行動；原因「你還在深海裡，要先上浮。」）。
- 報告：`deep.sea`（進一個海域；帶觸發點 `deep_sea`）、`deep.choice`（三選一）、`deep.surface`、`deep.end`。

## 要做的

1. **一趟**（W64）：活動 `deep` 開始 → 擲海域 d8（`deep_sea` 裡那一軸的流竄 AI 全部被篩掉的海域不出現，擲到重擲）與海況 d8 → `launch` netrun（`setup.region` 是 `deep_rule.region`、兩層、`grade` 照深度、`seed` 照固定亂數）。
2. **敵人**（W65）：`netrun.foe_ref` 回答每場遭遇：碎片 50%（碎片的軸：這個海域的軸 60%、其餘三軸各 13.3%；被篩掉的軸分給其餘）／生物 50%（海域的 `creatures`）；碎片從敵人內容裡 `fragment.axis` 對得上、`fragment.source` 的流竄 AI 沒被篩掉的抽；標「主」的在深海只當 `elite`；等級照深度（W67）；第二層最後一場是首領（`bosses` d6；海況「鯨的歌」固定鯨落）。
3. **沉積**：每個寶的位置擲 d6（深度每 +1 多擲一次、首領兩次；海況「漲潮」多一次）；1～2 海域特有的、3 牆外的構裝、4 夢的樣本、5 牆外的 SKIN、6 印記或名字（物品 id 是資料；查不到略過）。
4. **溫和**（W70）：深海的戰鬥裡，沉溺 ≥ `calm_at` 而且這一場還沒攻擊過的我方單位，敵方的 `ai_target_pct` −100（`k.battle.modifier`）；他攻擊一次（`action.done` 的 `weapon_attack` 或任何攻擊）之後恢復。撈沉積多擲一次（每個 ≥ 60 的人）。
5. **浮點**：第一層照 `float_layer1`（海況「潮間」一定有）放一個浮點（netrun 的安全點）；第二層的首領之後一定有。站上去：**上浮**（免檢定登出、東西全帶；`deep.surface`）。
6. **海域的最後**（第二層的首領之後）：狀態 `pending: 'current'`，`k.grid.usesOf`（或 `deepView` 的三個入口）：**上浮**、**跟著海流**（深度 +1、擲下一個海域，擲到去過的重擲；八個都走過時只能上浮）、**去群落**（沉溺 ≥ 50、這個海域那一軸有群落：問 `k.content` 的 `net_site` 有沒有 `colony.axis` 是這一軸的；**入口交給 colony**：這一張只發 `launch { activity: 'colony', setup: { axis, back: 'deep' } }`，沒有人登記活動 `colony` 就不列這一項）。從群落回來（`activity.end kind colony`）時還在 `pending: 'current'`。
7. **戰敗**（W68）：`battle.start` 時這一場是這一趟開的 → `origin.ext.defeat_event = 'df_polluted_deep'`（內容裡沒有那件事件時不寫）、`origin.ext.habit = 這個海域的 habit`；戰敗被接受（`activity.end kind defeat`、origin 對得上）→ 每個人沉溺 +`down_sink`、主角狀況 `habit:<標籤>` `habit_days` 天；這一趟照 netrun 的戰敗收掉（倒下丟東西的 d6 照 8.1）。
8. **過牆的標記**：在 wreck 已做（`story:wall_crossed`）；這一張不重複，只在活動 `deep` 開始時確認旗標在（沒有就補立，給直接 `launch` 的測試與之後的入口）。
9. 給畫面的：`deepView(k, state)`（深度、海域的名字與軸、海況、這一層、浮點在不在、三選一、每個人的沉溺——中間顯示用 `over100`）。

## 驗收條件（`engine/tests/features/M6-deep.test.ts`；八個海域、碎片、生物、首領都是測試資料）

- 一趟：進一個海域兩層、首領、三選一；跟著海流深度 +1、海域不重複；八個都走過只能上浮；上浮東西全帶。
- 沉溺：一整趟不碰快感、不倒下、不選誘惑的選項，每個人的沉溺**一點都不動**；快感命中 +1、夾 6。
- 敵人的抽法：固定種子跑 400 場，碎片約 50%、本軸約 60%；被篩掉的流竄 AI 的碎片不出現、整軸被篩時那一軸的海域不出現。
- 等級：深度 1～2 IV、3 起 V；首領 d6；海況的八列各自生效（至少「漲潮」「鯨的歌」「潮間」「牆在震」四條各一個測試）。
- 溫和：沉溺 60 的人第一輪不被選、他先攻擊之後被選；撈沉積多擲一次。
- 戰敗：沉溺 +2、`habit:<標籤>` 七天、戰敗事件是 `df_polluted_deep`（資料有時）。
- 去群落：colony 沒裝時不列；裝了的替身回來之後還在三選一。
- 拿掉 `deep`：沉船帶的接縫只剩勸回頭（M6-reef-wreck 測過）。
- `npx tsc --noEmit` 0 錯。

## 依賴

M6-netrun-sink、M6-evergleam-foes（碎片的格式 `fragment` 由 enemies 收）；M6-reef-wreck 已經做完（交接的活動 `deep` 照它發的格式）。

## 完成時回報

改了哪些檔、測試結果、和 wreck、colony 交接的格式、CYBERSPACE 8.6 要跟著改的地方。
