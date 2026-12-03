# M6-deep-seas

- 交給：cpp-feature（sonnet）
- 目標：深海八個海域的地形（繫線、呼名、溫水、無聲、塑形、花粉、換裝、鏡面），照 0021 W66 的讀法；**派工前總指揮確認使用者對「要使用者先定的事」第 3 題的裁決**（八種全做、或只做和兩個園區同軸的四種）。
- 規格出處：CYBERSPACE 8.6 節「海域」表的「地形與危險」欄、「戰敗時帶回的習慣」欄；8.1 節（探索回合、休息點）；COMBAT_SYSTEM 2.4 節（換位）、第 1.2 節（行動點）；dev/adr/0021 第十節、W66。
- 可以改的路徑：`engine/src/features/deep/`（新檔 `terrain.ts` 與 `index.ts`）、`engine/tests/features/M6-deep-seas.test.ts`（新）、dev/invariants.md（1115～1124）。
- 可以用的介面：M6-deep 的 `deep_sea` 內容與 `state.ext.deep`；`netrun.round`（探索回合、換層）、`netrun.foe_ref`（多一場遭遇）、地圖實例的 `ext.net`（鏈路的記號，只讀格式）；`k.battle.on`（`battle.start`、`round.start`、`moved`、`action.done`）、`k.battle.modifier`（`hit`、`load_taken_pct`、`evade`）、`run.save`、`run.addLoad`、`run.move`／`run.place`、`run.applyStatus`；`sinkUpChanges`；netcombat 的視野（`sight`，只讀 region 的欄位）。
- 不可以做的事：不改核心、不改 netrun、不改 netcombat；換裝不動甲板的 SKIN（只放一個臨時外觀的記號）；共同的規定見 dev/work/M6-plan.md。

## 要做的（`deep_sea.terrain` 的八個鍵；每一個在那個海域的兩層都生效）

| 鍵 | 讀法（W66） |
|---|---|
| `tether`（繫泊林） | 每層開始照固定亂數挑兩個人繫在一起（記在 `state.ext.deep.run.tether`）；戰鬥裡兩人相鄰時互相協助 +1（`hit` 修正）；一人用行動換位時，另一人跟著移到他相鄰的格（`moved` 的 `by: 'action'`；推拉不帶） |
| `call`（回聲廳） | 每層開始每個人過定力（DC 照等級）；失敗的人這一層的第一場戰鬥不在場（開打時放在後方、不上場：`unit.ready` 時用 `run.place` 放到 0 或發起時不帶他——先確認哪一個做得到，回報）；第二場起照常 |
| `warm`（溫水灣） | 戰鬥每輪開始雙方每個人 +2 感載（`round.start`）；冷卻類的效果減半（標籤 `cooling` 的回復效果：先確認冷卻劑、甲板散熱怎麼標，回報） |
| `silent`（無聲帶） | 視野半徑 1（這一趟 netrun 的 `region.sight` 照 deep 給的值：在 `setup.region` 寫 1）；戰鬥裡距離 3 以上的攻擊 −2；離開這個海域時每個人感載 +10（記在下一份報告的變更） |
| `shape`（軟珊瑚原） | 每層結束每個人記一處外觀的變化（`state.ext.deep.run.marks[人]` +1，文字照固定亂數從規則表的三種挑）；累到三處沉溺 +2 並歸零；上浮回港灣不歸零（「回港灣可以重設」：給一個入口 `deep.reset_shape`，在港灣的 SKIN 店——設施種類 `avatar: true`——用；W90 的同一種設施） |
| `pollen`（溫室） | 每場戰鬥開始每個人過意志（DC 照等級），失敗的人開場疊一層餘韻 |
| `wardrobe`（千衣迴廊） | 每層開始每個人記一個臨時外觀（`state.ext.deep.run.costume[人] = 風格`，風格值 4）；有它的人表演與社交檢定 +2（檢定修正）、每場戰鬥結束沉溺 +1；花一個探索回合換回（入口 `deep.change_back`）。不動甲板的 SKIN |
| `mirror`（鏡潮） | 一半的鏈路是鏡面（生成之後照固定亂數挑，記在 `state.ext.deep.run.mirror`：鏈路的兩端節點 id）；走過鏡面的鏈路擲 d6，1～2 多一場倒影的遭遇（`netrun.foe_ref` 或把下一個節點標成遭遇——先確認 netrun 允許哪一種，回報） |

- 每個地形各自只在那個海域生效；離開海域（跟著海流、上浮、去群落）時清掉這一個海域記的東西（`shape` 的累計除外）。
- 篩選：海域的危險只寫沉溺與快感，不寫傷害與血腥（8.6 末）。
- 戰敗帶回的習慣：M6-deep 已經讀 `deep_sea.habit`；這一張確認八個海域的資料樣本寫得出來。

## 驗收條件（`engine/tests/features/M6-deep-seas.test.ts`；八個海域是測試資料）

- 八種各至少兩條：生效一次、離開海域後清掉。
- `tether`：相鄰時 +1、不相鄰沒有；換位帶著走、推拉不帶。
- `call`：失敗的人第一場不在場、第二場在。
- `warm`：每輪雙方 +2；冷卻減半。
- `silent`：視野 1、遠距離 −2、離開時 +10。
- `shape`：第三處沉溺 +2 並歸零；SKIN 店重設。
- `pollen`：失敗的人開場有一層餘韻。
- `wardrobe`：+2、每場 +1 沉溺、換回之後沒有；甲板的 SKIN 沒動。
- `mirror`：固定種子下鏡面鏈路與倒影遭遇的出現對。
- 一整趟不碰誘惑與快感的人，只有 `shape`、`wardrobe` 會動到沉溺（設計書寫的地形）——測試寫明這兩個例外。
- `npx tsc --noEmit` 0 錯；M6-deep 的測試全過。

## 依賴

M6-deep。

## 完成時回報

改了哪些檔、測試結果、表上「先確認」的四處各自怎麼做的、CYBERSPACE 8.6 要跟著改的讀法。
