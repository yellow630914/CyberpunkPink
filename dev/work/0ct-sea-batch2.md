# 0ct-sea-batch2：內海第二批（四軸群落、居民的門、無燈海、其他 16 塊網內街區）＋併入的 0i1

- 交給：cpp-architect（這一批已做完，等總指揮驗證、重建資料包、提交）；後續見第五節。
- 目標：正常玩法走得到四個群落與無燈海，37 位居民各有一扇門、五位中間人的門在無燈海；大街、樂園島、企業環礁的前台與同人伺服器都有地圖、潛得進去；迷宮館新手組在正式包進得去（館方借比賽版）；潛入中改得了化身；找潛艙店照路網遠近排。
- 規格出處：dev/work/SPEC-0cl-sea.md 第二節決定 5、6、7、9、13（使用者 2026-12-10 全部照建議）；dev/work/0cr-sea-batch1.md 第五節；dev/待修清單.md 的 0i1（使用者 2026-12-11 併入 0ct）；dev/adr/0115。
- 最高準則：不審核、不處理玩家匯入的任何東西。這張單只碰我們自己的設計書、轉換器、引擎與正式包。所有角色是成年人，沒有血腥、沒有懷孕。

## 一、這一批做了什麼

| 項目 | 內容 | 改的地方 |
|---|---|---|
| 決定 5、6 四個群落 | 門町（關係，11 扇居民的門＋坡頂的家門 `welcome`）、湯屋街（感官，7＋`bath`）、標本館（身體，6＋`specimen`）、後台（扮相，13＋`parade`）；13×9、一個 `E`、`$` 標記帶 `rogue_door`／`colony_door`；`net_site` 四筆 `ns_colony_<軸>`（`kind: netrun`、`need: any`、`setup: { region: deep, grade: 4 }`、`when: flag colony_by_deep_only`，不在城裡的潛入清單） | COMMISSION_MAPS 第 34～37 節（新）；CYBERSPACE 8.6「群落的資料」表；NPCS 8.3；`sea_fixed.py` 讀表、`maps.py` 轉圖 |
| 決定 9 無燈海 | 群落的第三種寫法 `colony: { deep: true, name, map, residents? }`（不寫 `axis`、`doors`；最多一筆；地圖不畫園門）；五位中間人的門；深海三選一在全隊沉溺 ≥ `colony_rule.deep_sink`（100）時多一項「往更深處」，不到時不列；走進去的觸發點 `colony` 的 `where` 是 `{ site, deep: true }` | COMMISSION_MAPS 第 38 節；引擎 `features/colony`（model、visit、index、view、net）、`features/deep`（trip、model、terrain、index）；`colony_rule.deep_sink`（規則包、欄位表）；DATA 第 10 節；CYBERSPACE 8.6「無燈海」 |
| 決定 7 牆外事件分地點 | 27 件群落事件加 `where: { axis }`（關係 9、感官 6、身體 5、扮相 7）；`wa_ako_firstsight` 是 `where: { site: ns_colony_abyss }`；沒寫的（`wa_col_stay`、`wa_col_stay_leave`）每個群落都抽得到 | LURE_EVENTS 第二節（開頭多一條「分地點」） |
| 決定 13 其他 16 塊網內街區 | 大街 3（入港廣場、商店街、頻道街）、樂園島 3（迷宮館碼頭、舞台區、場館街）、暗礁的同人伺服器、企業環礁 9 個前台（9×7）；都在 `inner_sea`；出口只連網內的街區（入港廣場↔商店街↔頻道街↔迷宮館碼頭…；入港廣場的接駁船↔九個前台；鯨落↔同人伺服器的暗道）；每塊一筆潛入的去處（`kind: block`、落在 `E1`；同人伺服器 `need: rental`、前台 `any`）；有種類的設施：牆報廣場 `notice_board`、緋櫻銀行網內分行 `cash_exchange`（一筆 `shop`，只換現金晶片、不洗錢；`open: {}`）、皮店 `skin_shop`（新種類，`avatar: true`）、備品庫 `construct_store`；其餘是地標 | SITES 13.8（新表）、13.5、16.1、16.6、17；DISTRICTS 14；LAYOUTS 49.1～49.17；`sea_fixed.py`；`facility_rooms.py`（不動網內街區的 `open`） |
| 0i1 ① 迷宮館的比賽版 | `maze_rule.brackets.<組>.lend`：報名時把 `kit` 借給隊上的人（新手組每個人；公開組只借給自己裝的不合這一組或沒有能用武器的人；無差別組不借），借著的人槽裡只算 `kit`（不看背包、自己的列在不生效、不轉借），結算時收回；效果 `deck_kit`（新，只有內建的來源）；正式包的 `maze_rule/default` 照抄規則包那一筆再蓋 `kit`、`lend`；四件比賽版構裝 `cs_maze_*` 照 I 級照抄（`legal: free`、`price: 0`） | CYBERSPACE 8.2；ITEMS 11.1「比賽版的資料」；引擎 `features/maze`（model、ops、index）、`features/deck`（model、state、effects）；`engine/data/schemas/maze_rule.json`、`params/effect/deck_kit.json`（新） |
| 0i1 ② 潛入中改化身 | `DIVE_ALLOW` 收 `commit:deck.avatar`（改詞條仍要站在 `avatar: true` 的設施，由 deck 自己擋） | `features/dive/index.ts`；CYBERSPACE 第 4 節（化身的詞條那一條之後） |
| 0i1 ③ 找潛艙店照遠近 | 核心掛點 `route.hops`（world 回答：現實路網，雙向、廣度優先、最少塊數，不看橋封不封）；`diveSpots` 照它排，一樣遠的同一區優先，網內的街區不列 | `core/state/hooks.ts`；`features/world/index.ts`（`routeHops`）；`features/dive/options.ts`；CYBERSPACE 2.2 |

做的時候順帶發現、一起修的：

- 迷宮館報名時「租比賽甲板」與「借比賽版」都寫 `actor.ext.deck`，分兩次 `resolve` 時後一筆會蓋掉前一筆（甲板不見、netrun 開不起來）。改成同一次 `resolve`（一筆一筆套在同一份複製的狀態上）；結算的收回也一樣。
- 群落地圖的 `$` 標記要照版面的讀取順序（先列後欄）編號，`special_map` 的檢查才對得上；第 34～38 節照這個順序寫。
- `facility_rooms.py` 重跑時會拿掉每一間的 `open`，包括 `sea_fixed.py` 在它之後補的網內街區；改成網內的區的街區不動（`test_0r6` 的「單獨重跑等於 build_all」才成立）。

## 二、改動的路徑

- 設計書：`docs/content/COMMISSION_MAPS.md`（第 34～38 節）、`docs/content/LAYOUTS.md`（49 開頭、49.1 鯨落的 E2、49.2～49.17）、`docs/content/LURE_EVENTS.md`（28 件的 `where`、第二節開頭）、`docs/gear/ITEMS.md`（11.1）、`docs/systems/CYBERSPACE.md`（2.2、第 4 節、8.2、8.6）、`docs/systems/DATA.md`（第 10 節 `colony`、`colony_rule`）、`docs/world/DISTRICTS.md`（14）、`docs/world/NPCS.md`（8.3）、`docs/world/SITES.md`（13、13.5、13.8、16.1、16.6、17）。
- 資料格式與規則包：`engine/data/schemas/colony_rule.json`（`deep_sink`）、`maze_rule.json`（`lend`）、`net_site.json`（`colony` 的說明）、`facility_type.json`（`avatar`）、`params/effect/deck_kit.json`（新）、`params/index.ts`；`engine/data/rules/colony_rules.json`（`deep_sink: 100`）。
- 引擎：`engine/src/core/state/hooks.ts`；`engine/src/features/{colony,deep,deck,maze,dive,world}/…`（第一節表裡的檔）。
- 轉換器：`tools/import/sea_fixed.py`、`tools/import/facility_rooms.py`；重建時 `tools/import/dict/districts.json`、`items.json` 的出處行號跟著設計書移動（自動）。
- 正式包：`engine/packs/base/pack.json`（重建過：block 86、net_site 23、construct 139、maze_rule 1、shop 56、special_map 196、facility_type 48）。
- 畫面：`ui/src/lib/outsideView.ts`（三選一「往更深處」的說明）、`ui/src/components/outside/DeepChoice.vue`（註解）。`ui/src/stores/engine.ts` 沒動、不必動（三選一的選項是 `deepView.options` 照原樣畫）。
- 測試：見第四節。

## 三、新的不變式（3149～3157）

1. 3149：群落有三種寫法：四軸（`colony.axis`，每軸最多一筆）、渡口（`colony.wall`，最多一筆）、無燈海（`colony.deep`，最多一筆，不寫 `axis`／`doors`、地圖不畫 `colony_door`）。`wall` 與 `deep` 只能寫一個。
2. 3150：深海三選一的「往更深處」只在：活動 `colony` 有人登記、內容有無燈海、全隊每個人的沉溺 ≥ `colony_rule.deep_sink`（預設 100）時列出；不到時不列（不灰掉）。選了交給 `colony`（`setup { deep: true, back: 'deep' }`），回來還在三選一。
3. 3151：走進群落的觸發點 `colony` 的 `where`：四軸 `{ axis, site }`、渡口 `{ site, wall: true, ais }`、無燈海 `{ site, deep: true }`。寫了 `where.axis`／`where.site` 的群落事件只在那裡抽；`wa_ako_firstsight` 只在無燈海。
4. 3152：正式包的四個群落：地圖上每位非中間人的居民（37 位）恰好一扇 `rogue_door`、每軸一扇園門（`welcome`、`bath`、`specimen`、`parade`）；無燈海的地圖上五位中間人各一扇門。群落的入口都寫 `when`（不在城裡的潛入清單）。
5. 3153：`maze_rule` 寫了 `lend: true` 的組別：`kit` 不空、每一件查得到（載入檢查）；報名時借給該借的人（效果 `deck_kit`），借著的人槽裡只算 `kit`、自己的 `slots` 不變也不轉借；結算（破關、登出、戰敗）時收回；租甲板與借構裝在同一次 `resolve`。
6. 3154：正式包的 `maze_rule/default` 等於規則包那一筆蓋上 CYBERSPACE 8.2 表的 `kit` 與 `lend`，其餘欄位一字不差。
7. 3155：潛入中 `commit:deck.avatar` 放行；改化身的詞條仍只在 `avatar: true` 的設施。
8. 3156：`diveSpots` 照 `route.hops`（現實路網的最少塊數）由近到遠排，網內的街區不列；`route.hops` 只算現實的街區，`from` 不是現實的街區時沒有回答。
9. 3157：網內的區的 17 塊街區：每塊一筆潛入的去處（`kind: block`、落在 `E1`）；出口只通往網內的街區、兩邊成對；設施種類有營業時間的那一間寫 `open: {}`（網內的店不打烊），`facility_rooms.py` 重跑不拿掉。

## 四、驗證

- 重建：`python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py` 都過（`sea_fixed：district 1、block 17、net_site 22、deck 1、maze_rule 1、shop 1、construct 4、facility_type 3（unresolved 0）`）。
- `npm run check-pack -- ../tools/import/out/all.pack.json`：ok、0 錯誤、1058 警告（和重建前的 HEAD 一樣多）。
- Python：`python3 -I -m unittest discover -s tools/import/tests` 1237 項全過（新 `test_0ct.py`；改 `test_0cr.py`、`test_layouts.py`、`test_converters_net.py`、`test_world.py`、`test_0r5.py`）。
- engine：`npx tsc --noEmit -p .` 過；vitest 只跑相關的（`NODE_OPTIONS=--max-old-space-size=3072`），全過：
  - 新：`tests/features/0ct-route-hops.test.ts`（route.hops、diveSpots、DIVE_ALLOW）；`tests/features/0cr-sea-batch2.test.ts`（從 `tests/pending/` 搬來；中間人的門只看包裡有的 `ai_` 那五位）。
  - 加測試：`M6-deep.test.ts`（往更深處三條）、`M6-colony.test.ts`（無燈海三條）、`M6-colony.whitebox.test.ts`（deep 的格式）、`M3-maze.test.ts`（借比賽版五條）、`M3-maze.whitebox.test.ts`（`lend` 的格式）。
  - 改期待：`0cl-sea-gaps.test.ts`（渡口抽不到分了地點的事件）、`0cr-sea-batch1.test.ts`（鯨落多了往同人伺服器的出口）、`M6-colony.test.ts`（預設規則多 `deep_sink`）、`tests/data/0r-5-data.test.ts`（`skin_shop`、網內的 `open: {}`）。
  - 一起跑過沒改的：M6-colony／deep／wall-colony／data-seams／director-seams、M3-maze／dive／deck 各檔、B024／B025／B027／B030／B031、0i9、0dk、0dn、0e0、M4-cyber-deck、M7-engine-I、M7-world-gaps、M2-world、`tests/data` 全部、`tests/core/layers`、`sites-core-m6`、`M7-core-schema`、`tests/boundary/M6-deep`、`M6-evergleam`。
- 畫面：`npx vue-tsc --noEmit` 過。
- 文件：`python3 tools/docs/check.py` 0 個問題。

## 五、後續（給下游）

| # | 工單 | 交給 | 內容 | 驗收 |
|---|---|---|---|---|
| 1 | 網內的店的貨 | cpp-data（要新的 `shop_type` 或欄位時加 cpp-feature） | SITES 13.3～13.6 每塊後面那張店的表轉成 `shop`：備品庫賣構裝、皮店賣 SKIN（皮店的 `functions` 現在是空的）、其他櫃台照表；`sea_fixed.py` 已經會替網內街區裡 `facility_to_type` 有的種類寫 `shop`（照 `world_trade.py` 的寫法），新的種類加進 `dict/shop_places.json` 就會跟著寫 | `engine/tests/pending/0ct-net-shops.test.ts`（3 項，現在全部失敗） |
| 2 | 網內的牆報與其他功能 | cpp-feature | 潛入中 `DIVE_ALLOW` 沒有放行牆報（`notice_board` 的 `job_board`）與其他網內的事；要照 CYBERSPACE 2.3「能做什麼」逐項列出放行的前綴（像 0i1 ② 一樣只放網內做得到的） | 照那一項寫的「潛入中…」測試 |
| 3 | 企業環礁的事件在前台抽得到 | cpp-data | `nt_atoll_*` 事件寫的是 `where.fixed`（固定子網），九個前台是街區，現在抽不到；要決定前台用街區事件（`net_zone: atoll` 的 `mods`）還是另寫 | 前台的街區事件有可抽的 |
| 4 | 知道地址才去得了（SITES 13.5） | 等使用者決定（第六節第 4 點） | 鯨落與同人伺服器現在直接列在潛入清單 | — |

## 六、待使用者或總指揮決定的事（照最合理的暫定做了）

1. **渡口的隨機事件只剩兩件**：決定 7 照建議把 27 件群落事件分到四軸的群落（`where.axis`）、Ａ子第一次見面放無燈海；結果渡口能抽的只剩 `wa_col_stay`、`wa_col_stay_leave`（之前 29 件都在渡口抽）。37 位居民在渡口仍可以搭話開線（0cr 決定 8），所以開線的路沒斷。建議：維持（群落各有自己的事件，渡口是補給點）；若要渡口熱鬧一點，另開內容單寫幾件 `where: { wall: true }` 的渡口事件。
2. **「往更深處」不到門檻時不列、不灰掉**：SPEC 決定 9 寫「全隊沉溺 ≥ 100 時多一項」，照字面做成不到就不出現。若希望玩家知道有這條路，可以改成灰掉並寫「沉溺要到 100」。建議維持不列（中間人的存在靠事件與傳聞提示）。
3. **公開組借給誰**：規格只寫「新手組只能用館方發的比賽版」。暫定公開組借給「自己裝的不合這一組（III 級以上）、或沒有能用的武器構裝」的人，合的人用自己的；無差別組不借。建議維持。
4. **知道地址才去得了**（SITES 13.5 的 ⚠）：鯨落與同人伺服器現在直接列在潛入清單（同人伺服器 `need: rental`）。要改成「打聽到才列」需要決定誰立旗標（大街的嚮導站、打聽一天一次）。建議等第五節第 2 點（網內的功能）一起做。
5. **網內的區只有一個等級**：17 塊都在 `inner_sea`（III 級）。要不要拆成大街、樂園島、企業環礁、暗礁幾個區，會影響事件權重與生成；建議先不拆。
6. **企業環礁的前台畫成 9×7**（其他街區 13×9）：前台是一間大廳，九個做成同一個版型。建議維持。
7. **路網的遠近**：照現實的出口數（最少塊數），不看橋現在封不封、不算走路的分鐘數（和帶路同一個做法）。建議維持；要算分鐘時改 world 的 `routeHops` 一處。
8. **銀行網內分行**：照兌換攤的寫法給一筆 `shop`（只換現金晶片），不洗錢（洗錢在鯨落）。
9. **ADR 編號 0115**：寫這份時 `dev/adr/` 最後是 0114；撞號時改檔名與程式、文件裡的 `dev/adr/0115`。

## 七、請測試 session 重驗的點（重建之後）

1. 深海走完一個海域、全隊沉溺 ≥ 100：三選一多「往更深處」，進無燈海（五扇中間人的門可以敲）；回到入口「回到海流」還在三選一。沉溺 99 的人在隊上時沒有這一項。
2. 從深海去門町、湯屋街、標本館、後台：每位居民的門敲得到、園門開不開照舊；在門町抽得到 `wa_col_welcome` 這類關係軸的事件，在渡口抽不到。
3. 潛艙店潛入：清單有大街、樂園島、九個前台、同人伺服器（租的甲板也去得了）、鯨落（要自己的甲板）；入港廣場搭接駁船到前台、商店街的皮店改化身（潛入中）。
4. 迷宮館新手組：沒有構裝也報得了，戰鬥裡用的是比賽版；打完、登出或打輸，比賽版收回、自己的構裝回來。
5. 現實裡沒有接入點時，潛入畫面列的潛艙店由近到遠。
