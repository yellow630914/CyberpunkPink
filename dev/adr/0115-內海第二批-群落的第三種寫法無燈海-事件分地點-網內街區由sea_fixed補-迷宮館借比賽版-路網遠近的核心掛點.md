# ADR 0115：內海第二批——群落的第三種寫法（無燈海）、群落事件分地點、網內街區由 sea_fixed 補、迷宮館借比賽版（`deck_kit`）、路網遠近的核心掛點 `route.hops`

- 工單：dev/work/0ct-sea-batch2.md（併入 0i1）
- 日期：2026-12-11
- 不變式：(待編號) 1～9（寫在工單第三節，總指揮編號）
- 規格：dev/work/SPEC-0cl-sea.md 第二節決定 5、6、7、9、13（使用者 2026-12-10 全部照建議）；dev/待修清單.md 0i1（使用者 2026-12-11 併入 0ct）；dev/adr/0092（第一批）。
- 改掉的：核心 `engine/src/core/state/hooks.ts`；功能 colony、deep、deck、maze、dive、world；規則包 `colony_rules.json`；欄位表 `colony_rule`、`maze_rule`、`net_site`、`facility_type`、參數表 `deck_kit`；轉換器 `sea_fixed.py`、`facility_rooms.py`；設計書 COMMISSION_MAPS 34～38、LAYOUTS 49、LURE_EVENTS、SITES 13.8 等。**存檔格式**：`actor.ext.deck` 多選填 `kit`、迷宮館狀態多選填 `lent`、群落的 `visit` 多選填 `deep`；舊檔沒有這幾欄照常讀。

## 背景

第一批（ADR 0092）做了網內的區 `inner_sea`、鯨落與渡口搭話，留下第二批：四軸的群落與居民的門、無燈海與五位中間人、牆外事件分地點、其他 16 塊網內街區。0i1 的三件事（迷宮館新手組在正式包進不去、潛入中改化身被擋、找潛艙店不是照遠近）同屬內海，一起做。

要取捨的地方有六個：無燈海怎麼接在群落與深海之間；事件怎麼分地點；16 塊街區的資料從哪裡來；比賽版怎麼「借」；正式包的 `maze_rule` 怎麼寫；「最近的潛艙店」誰算。

## 選項與決定

### 一、無燈海

- (a) 做成新的活動或新的功能：要重寫走進去、門、回海流，和群落一模一樣。
- (b) 做成固定子網（`net_map`）：子網有戰鬥與閘門，無燈海不戰鬥；門的敲法也不同。
- (c) **群落的第三種寫法**（決定）：`net_site.colony: { deep: true, name, map, residents? }`，和渡口（`wall`）並列。不屬於任何一軸、不畫園門（不通永晝園）、整份內容最多一筆。
  - 走進去：活動 `colony` 的 `setup` 多一種 `{ deep: true, back: 'deep' }`；全隊沉溺 ≥ `colony_rule.deep_sink`（新欄位，預設 100）。
  - 深海三選一多一項 `deeper`「往更深處」：活動 `colony` 有人登記、內容有無燈海、全隊沉溺夠才**列出**（不到不列——SPEC「多一項」）。deep 只認活動名字與 `net_site.colony.deep`，門檻讀 `colony_rule` 的 `deep_sink`（讀名字與欄位，不 import colony）。
  - 回海流照四軸的群落（`activity.end` 的 `result` 多 `deep: true`），deep 那邊照「從群落回來」處理，還在三選一。
- 後果：第二、第三個「更深的地方」接得上同一套（只是 `deep` 最多一筆的限制要放寬）；中間人的門就是居民的門（`rogue_door`），敲門照舊由任務線回答，不另寫。

### 二、群落事件分地點

- (a) 新的觸發點（每個群落一個）：事件要改 `triggers`，範圍 `rogue_ai` 要多收。
- (b) **觸發點 `colony` 的 `where` 帶地點，事件寫 `where` 篩**（決定）：四軸 `{ axis, site }`、渡口 `{ site, wall: true, ais }`、無燈海 `{ site, deep: true }`；事件寫 `where: { axis }` 或 `where: { site }`，沒寫的每個群落都抽得到。用的是 director 本來就有的 `where` 子集比對，引擎不用改。
- 後果：27 件分到四軸、`wa_ako_firstsight` 只在無燈海；渡口只剩兩件沒寫 `where` 的（待使用者決定要不要補渡口自己的事件，工單第六節第 1 點）。

### 三、16 塊網內街區的資料

- (a) 寫進 world_geo（現實的區的轉換器）：world_geo 讀 DISTRICTS 的區表，網內的區故意不進那張表（ADR 0092），混在一起會讓城市地圖、隨機區域狀態、開車都要再排除一次。
- (b) **沿用 `sea_fixed.py`**（決定）：SITES 13.8 新表（街區｜街區 id｜網內的區域｜潛入的去處｜`need`｜說明）列 16 塊，名字、`look`、`mods` 照 13.3～13.6 同名那一列，`facilities`、`exits` 照 LAYOUTS；在 build_all 最後合併。網內街區裡種類是店的那一間（`dict/shop_places.json` 的 `facility_to_type`）照 world_trade 的寫法補 `shop`；種類有營業時間的那一間寫 `open: {}`（網內的店不打烊），`facility_rooms.py` 重跑不拿掉網內街區的 `open`。
- 後果：店的貨還沒轉（後續工單 1，驗收在 `engine/tests/pending/0ct-net-shops.test.ts`）；新的店種類加進 `shop_places` 就會跟著寫。

### 四、迷宮館「館方發的比賽版」

- (a) 報名時把比賽版**放進背包並裝上**，結算時拿走：會動到玩家的背包與 `slots`，結算失敗或讀檔時容易留下東西；也會被帶潛借走、被賣掉。
- (b) 租一副「已經裝好比賽版」的甲板（擴 `deck_rental`）：比賽甲板的槽數與構裝綁死，公開組（用自己的甲板）用不了。
- (c) **借一套構裝蓋在自己的甲板上**（決定）：效果 `deck_kit { ids | null, who? }`（deck 的效果，只有內建的來源）寫 `actor.ext.deck.kit`；有 `kit` 時 `deckOf` 的槽算的是這幾件（不看背包），自己 `slots` 的列在不生效、清單不動，借著的時候不帶潛借給別人。maze 只認效果名字 `deck_kit`（不 import deck）：組別的 `lend` 決定借不借（新手組每個人、公開組只借給自己裝的不合這一組或沒有能用武器的人、無差別組不借），報名時借、`closeRun` 收。租甲板與借構裝都寫 `actor.ext.deck`，**同一次 `resolve`**（一筆一筆套在同一份複製的狀態上），否則後寫的蓋掉先寫的。
- 後果：第二個要「暫時借裝備」的功能（例：委託方配發的構裝）也能用 `deck_kit`；`kit` 不進背包、不能賣、不能轉借。載入時寫了 `lend` 的組別 `kit` 要每一件查得到。

### 五、正式包的 `maze_rule`

- 規則表同 id 整筆取代（不是逐欄合併）。正式包要寫 `kit` 與 `lend`，就得寫整筆。
- (a) 只在規則包改：規則包是規則，比賽版是基本世界的內容（構裝 `cs_maze_*` 在正式包），規則包不能指到正式包的 id。
- (b) **正式包照抄規則包那一筆再蓋上 `kit`、`lend`**（決定；`sea_fixed.py` 讀 `engine/data/rules/maze_rules.json`）。規則包之後改了，重建正式包就跟上；`test_0ct` 守著「其餘欄位一字不差」。比賽版四件照 I 級照抄（`legal: free`、`price: 0`、`series` 是自己的 id）。

### 六、「最近的潛艙店」

- (a) dive 自己讀街區的出口算距離：dive 要知道城市路網的格式（world 的事），第二個要「最近的」的功能又要再寫一次。
- (b) **核心掛點 `route.hops`**（決定）：`{ state, from, to[] } → { 街區: 塊數 }`，world 回答（`cityGraph` 的走道，雙向、廣度優先、最少塊數；網內的區不在 `cityGraph` 裡；不看橋現在封不封，和帶路同一個做法）。沒有人回答時照各功能原本的排法。dive 的 `diveSpots` 照它排，一樣遠的同一區優先，網內的街區不列。
- 後果：之後要「最近的診所」「最近的車站」都用同一個掛點；要改成算分鐘只改 world 一處。

## 後果

- 正式包重建後：block 86（多 16）、net_site 23（多 21：16 塊街區＋5 個群落）、special_map 196（多 21）、construct 139（多 4）、maze_rule 1、shop 56（多 1）、facility_type 48（多 `skin_shop`）；`check-pack` 0 錯誤、警告數和重建前一樣。
- 群落地圖的 `$` 標記要照版面讀取順序編號（`special_map` 的檢查）；COMMISSION_MAPS 第 34～38 節照這個寫。
- 畫面不用改 store：三選一的選項照 `deepView.options` 畫，只在 `outsideView.ts` 多一句「往更深處」的說明。
- 還沒做的（工單第五節）：網內的店的貨、潛入中網內的其他功能（牆報）、前台的事件、「知道地址才去得了」。
