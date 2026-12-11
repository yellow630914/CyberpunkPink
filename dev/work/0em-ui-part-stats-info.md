# 0em-ui：零件數值鍵換成的效果，畫面寫得出來、寫得對

- 交給：cpp-ui
- 目標：建角、商店的設計圖說明列出原廠零件的數值鍵換成的效果；效果的一行把「感知類」與「同類只算最高的一件」寫清楚。
- 背景：引擎 0em（dev/work/0em-part-stats.md、dev/adr/0114）把零件的 `check_body`、`check_perception`、`skill_*`、`conceal`、`initiative`、`tolerance`、`sensitivity`、`load_max`、`sync_cap`、`echo_cap`、`carry`、`load_hurt_mult`、不是橋的親和換成被動效果（核心 `partStatEffects`）。角色畫面的已裝義體（`cyberView` 的 `effects`）已經列得出來；建角與商店的說明（`ItemInfo`）只讀設計圖自己的 `effects`，所以義臂、義眼、外皮大多還是寫「沒有額外的效果」。效果的一行（`effectText`）把檢定的標籤照原字列，感知類會變成「調查、街頭直覺、perception檢定 +2」。
- 規格出處：ITEMS 2.13 節「引擎怎麼讀」（零件的數值鍵那一條）；CRAFTING 5.2 節「引擎的讀法」；dev/adr/0114；前例 dev/work/0g2-0g3.md 的 J2（`withTraitEffects`）。
- 可以改的路徑：
  - `ui/src/lib/bodyView.ts`（`effectText`）
  - `ui/src/lib/itemInfo.ts`（新增 `withPartStatEffects`）
  - `ui/src/components/ItemInfo.vue`（設計圖、不是 crafted 時接上）
- 可以用的介面：
  - 引擎 `partStatEffects(info, { affinity })`（`@engine/src`，`engine/src/core/rules/partStats.ts`）：`info` 是 `eng.craft.detail({ id, qty: 1 })?.info`（和 `traitEffects` 同一份）；橋（`info.isBridge` 為真的設計圖）傳 `{ affinity: false }`。
  - 常數 `PERCEPTION_CHECK`（`@engine/src`）：`{ skills: ['investigate', 'streetwise'], tags: ['perception'] }`。被動效果多一個欄位 `best`（`PassiveCommon.best`，`engine/src/core/rules/passive.ts`）。
- 要做的：
  1. `effectText`：`check.tags` 有 `perception` 時，那一筆寫成「感知類檢定 +N」（不再列 `investigate`、`streetwise` 與標籤原字）；別的標籤照舊。帶 `best` 而且數字是正的，結尾加「（同類只算最高的一件）」；負的與沒有 `best` 的不加。`if` 的「（有條件）」照舊。
  2. `withPartStatEffects(info, effects, names)`：和 `withTraitEffects` 一樣的純函式——`effects` 空的原樣交回（同一個物件）；否則把每一筆 `effectText` 接在 `info.effects` 後面（已經有一樣的一行不重複）、`plain: false`。
  3. `ItemInfo.vue`：設計圖、不是 `crafted` 時，在 `withTraitEffects` 之後再套 `withPartStatEffects(i, partStatEffects(product, { affinity: !i.isBridge }), eng.body.names)`。
- 不可以做的事：不要改 `ui/src/stores/engine.ts`（同時只能一張單改；這張用不到）；不要改引擎；不要自己算數值（數字都是引擎的 `partStatEffects`）。
- 驗收測試：`ui/tests/pending/0em-part-stats-info.test.ts（做完搬回 tests/fix）`（寫好時會失敗；做完要全部通過），另外跑 `ui/tests/fix/0g2-lens-info.test.ts` 不能退。
- 完成時回報：改了哪些檔、測試結果、遇到的規格問題。
