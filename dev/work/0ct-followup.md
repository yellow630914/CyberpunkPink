# 0ct-followup：內海第二批的後續（網內的店的貨、潛入中能做什麼、前台的事件）

- 交給：總指揮驗證、提交（子代理不提交）。
- 範圍：dev/work/0ct-sea-batch2.md 第五節的 1～3 項。第 4 項（知道地址才去得了）等使用者決定，沒動。
- 最高準則：不審核、不處理玩家匯入的任何東西。這張單只碰我們自己的設計書、轉換器、引擎與正式包。所有角色是成年人，沒有血腥、沒有懷孕。
- `ui/src/stores/engine.ts` 沒動、不必動（0ih 正在改它；貨架畫面讀 `shopView` 的 `shelf`，構裝與 SKIN 一樣是一列，沒有新欄位）。

## 一、做了什麼

### 1. 網內的店的貨

| 項目 | 內容 |
|---|---|
| 引擎：構裝與 SKIN 上架 | `shop` 多 `fixed_constructs`（構裝 id）、`fixed_skins`（SKIN id）。不放進 `fixed`：`fixed` 的 refs 只認 `item`，構裝與 SKIN 是別的內容種類。`itemOf` 多一條「買的那一側查得到構裝與 SKIN」（`programItem`）：價錢是它們自己的 `price`、合法性照構裝的 `legal`（SKIN 自由）、類別 `construct`／`skin`（貿易類別 electronics／apparel）、件數照規則 `stock_by_category`（兩種都 20，等於不缺貨）。賣的那一側查不到，所以**只買不收** |
| 引擎：店的營業時段 | `shop.open { time?, weekday? }`：不在時段內 `shopBlock` 回「現在沒有開。營業時間：…」。沒寫是全天。用核心的時段 id（`dawn`…`late`）與星期（0 是週一） |
| 資料：21 間店 | SITES 新 13.9 節（表）＋ `tools/import/dict/net_shops.json`（每間的規則）＋ `tools/import/net_shops.py`（展開）。SKIN 照 ITEMS 11.8「哪裡拿」那一欄展開；構裝照牌子、類別、系列、等級、合法性選取。5 種店的種類：`net_shop`（帳戶、掃橋、表價）、`net_shop_orihime`（九折）、`net_reef_stall`（暗礁；現金晶片或帳戶、不掃橋）、`net_reef_stall_d`（九折）、`net_reef_black`（老攤 ×1.3） |
| 對應 | 皮店賣 20 套 SKIN；備品庫賣 44 件構裝（沒有聖堂、同人、駭入程式、違禁）；崑崙商城 5 套 SKIN＋織女專櫃 15 件（九折）；桃子屋 3 套＋深夜櫃（`late`）1 套；攤位巷 12 套 SKIN＋12 件同人構裝（I～II 級）；四十二番街白天 2 套非成人向、夜間櫥窗（`prime`＋`late`）13 套成人向；玻璃岸 6 套、女僕公會 1 套、零時 2 套（`late`）；老攤 39 件違禁構裝（×1.3）；午夜印刷 4、牆語者 3 套＋聖堂 20 件、同人社團 6、手寫構裝攤同人 35 件（×0.9）；星旗補給站 5 套；鏡廳 2 件；夜鶯原廠櫃台 20 件；崑崙前台織女窗口 5 套＋15 件（照表價） |
| 沒做的店 | 寫在 SITES 13.9 節「沒有做的店」表：好感門檻與員工證的（冠冕區接待處、黑泉禮拜亭後堂、員工福利社 9 間、特攻姬聚會場）、白石門商店（13.3 與 13.6 對不起來）、沒有貨的前台、沒有對應功能的（擺設店、甲板展示間、置物櫃、獎品兌換所、官方周邊攤、洗錢櫃台）、限定款 |

### 2. 潛入中能做什麼

CYBERSPACE 2.1、2.3 節「能做什麼」逐條對 `DIVE_ALLOW`／`DIVE_NET_ONLY`（同 0i1 ②：只放網內做得了的）：

| 清單上寫的事 | 結果 |
|---|---|
| 在內海裡走動、進任何區（2.1） | 已放行：`grid.`、`commit:grid.`、`commit:world.`（腳下是網內） |
| 戰鬥（2.1）；玩（2.3：迷宮館、遊戲） | 已放行：`netrun.start`、`commit:netrun.`、`commit:maze.`、`battle.`、`commit:battle.`、事件、戰敗、場景 |
| 買、付錢（2.1、2.3） | 已放行：`commit:trade.`（腳下是網內）；這一批新的店走同一條 |
| 逛、打聽（2.3） | 已放行：`commit:npc.`（腳下是網內） |
| 改化身、染色（4.3 節） | 已放行（0i1 ②、`commit:gear.dye`） |
| 看牆報、接牆報上的貼文 | **新放行 `commit:quest.start`**（`DIVE_NET_ONLY`，腳下是網內才放行）。能不能接由 quest 自己擋：要站在牆報板前（`onBoard`），貼文的條件照舊 |
| 耳語、快駭、逛櫥窗 | 是**投影**的事（2.1），不走潛入 |
| 開直播、發文、動用親衛隊、置物櫃（`home.stash`）、治療 | 有對應的功能，但沒有放行：留在現實，要先登出（要放行得另開單；直播與置物櫃的規格在 SITES 13.3、13.4） |

注意：資料包裡**沒有任何設施種類寫 `board: true`**（`notice_board` 只有 `functions: [job_board, info]`），所以網內的牆報廣場現在列不出「看牆報」（現實的牆報板也一樣）。這是原本就有的缺口，不是這一批造成的；要補得改設施種類（影響全城的牆報，要單獨開單、和任務線的貼文一起看）。

### 3. 企業環礁的事件在前台抽得到

- **做法**：`block.faction`（新欄位，勢力 id，要同時寫 `net_zone`）；`sea_fixed.py` 讀 SITES 13.8 節表新的最後一欄「前台的企業」寫進九塊前台。`blockTrigger` 對有 `faction` 的街區多帶 `faction`（事件的 `$faction` 換成那一家）。`nt_atoll_frontdesk` 的 `where` 由 `{ face: net, fixed: true }` 改成 `{ face: net, region: atoll }`（EVENTS_CITY 一處）。
- **和工單暫定做法不同的地方**：工單暫定「讓 `nt_atoll_*` 在前台抽得到」。我只讓**前台自己的** `nt_atoll_frontdesk` 在前台抽；環礁四件（`credential`、`white_lace`、`pink_lace`、`archive`）照使用者 2026-12-04 的裁決（不變式 1311）仍然只在固定子網。理由：四件的內容是員工區以下的東西（白蕾絲巡邏、粉蕾絲勸降會戰鬥、檔案庫），前台「沒有追蹤度、不能動手」（SITES 13.1、13.6）；`fixed: true` 不帶進前台的觸發點，它們就不會在前台冒出來。資料包現在沒有 `net_map`，所以固定子網裡的四件目前哪裡都抽不到（原本就是這樣）。

## 二、改動的路徑

- 引擎：`features/trade/{model,checkout,index}.ts`、`features/world/{model,arrive,index}.ts`、`features/dive/index.ts`。
- 欄位表與規則：`engine/data/schemas/{shop,block}.json`（含完整範例）、`engine/data/rules/trade_rules.json`（`stock_by_category` 多 `construct`、`skin`）。
- 設計書：SITES 13.8（欄位、文字）、13.9（新）；EVENTS_CITY（`nt_atoll_frontdesk` 的 `where` 與備註）；CYBERSPACE 2.3（潛入中放行的事）；TRADE（構裝與 SKIN 上架、營業時段）；DATA（`block.faction`）。
- 轉換器：`tools/import/net_shops.py`（新）、`dict/net_shops.json`（新）、`sea_fixed.py`（呼叫、`faction`）；重建時 `dict/districts.json` 的出處行號跟著 SITES 移動（自動）。
- 正式包：`engine/packs/base/pack.json`（重建過：shop 78、shop_type 30、block 86、event 795、lore_entry 328）。
- 測試：`engine/tests/features/0ct-net-shops.test.ts`（從 `tests/pending/` 搬來；`goodsOf` 也讀 `fixed_constructs`、`fixed_skins`）、`0ct-net-shop-goods.test.ts`、`0ct-dive-allow.test.ts`、`0ct-atoll-frontdesk.test.ts`；Python：`test_net_shops.py`（新）、`test_0ct.py`、`test_world.py`（筆數與網內店不照設施種類對名字）。

## 三、新的不變式（3193～3199；各自的測試）

1. 3193：**網內的店的貨**：`shop.fixed_constructs`、`fixed_skins` 的每個 id 都在包裡且有定價；公開的地方（大街、樂園島、前台）的店不賣違禁的構裝；比賽版（`cs_maze_*`）不賣；聖堂的貨只在牆語者的攤位；備品庫不賣聖堂、同人、駭入程式。測試：`tests/features/0ct-net-shop-goods.test.ts`、`tools/import/tests/test_net_shops.py`。
2. 3194：**構裝與 SKIN 只買不收**：買得到（背包多一件、帳戶少錢，登記的要用帳戶）、`shopView` 的 `shelf` 有它們、`sell` 沒有；`fixed_constructs`／`fixed_skins` 指到沒有的構裝或 SKIN 載入時報錯。測試：`0ct-net-shop-goods.test.ts`。
3. 3195：**店的營業時段**：`shop.open` 時段外 `shopBlock` 說原因、結帳丟錯；時段內放行；`shopProblems` 擋不認得的時段、星期、鍵與空的 `open`。測試：`0ct-net-shop-goods.test.ts`。
4. 3196：**SKIN 照「哪裡拿」**：網內店賣的 SKIN 的 ITEMS 11.8「哪裡拿」都在那間店寫的清單裡；成人向的 SKIN 白天的四十二番街不賣、只在夜間櫥窗；賣不到的 SKIN 剛好是 SITES 13.9「沒有做的店」與限定款那幾件。測試：`test_net_shops.py`。
5. 3197：**潛入中接牆報貼文**：`commit:quest.start` 在 `DIVE_NET_ONLY`、不在 `DIVE_ALLOW`；腳下是網內放行，是現實的街仍擋（先登出）；任務線其他的動作（`commit:quest.settle` 之類）、休息、家園、治療仍擋。測試：`tests/features/0ct-dive-allow.test.ts`。
6. 3198：**前台的企業**：九塊前台各寫 `faction`（id 的後半、是資料裡有的勢力），別的街區不寫；前台的 `enter_floor` 的 `where` 多 `faction`、不帶 `fixed`；`nt_atoll_frontdesk` 對那一家的敵對值 20 以上才在前台抽得到、`$faction` 就是那一家；環礁四件在前台抽不到。測試：`tests/features/0ct-atoll-frontdesk.test.ts`、`test_0ct.py`。
7. 3199：**驗收（工單）**：備品庫有 shop 賣構裝、皮店有 shop 賣 SKIN、網內街區的 shop 都在 `inner_sea`、不洗錢、至少 3 間。測試：`tests/features/0ct-net-shops.test.ts`。

## 四、驗證

- 重建：`python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py` 過（`sea_fixed：… shop_type 5、shop 22 …（unresolved 0）`；`lore_entry` 328；shop 78、shop_type 30）。
- `npm run check-pack -- ../tools/import/out/all.pack.json`：ok、0 錯誤。
- Python：`python3 -I -m unittest discover -s tools/import/tests` 1263 項全過。
- engine：`npx tsc --noEmit -p .` 過；ui：`npx vue-tsc --noEmit` 過（`NODE_OPTIONS=--max-old-space-size=8192`）。
- vitest 只跑相關的，全過：`tests/features/0ct-*`（四個新檔）、M2-trade、M2-market、M5-shop（含 whitebox）、M7-small-13、M7-economy-gaps、0hu、0if、m2-trade.boundary、M3-dive、M7-engine-G、0cr-sea-batch1、0ho-0hv；整個 `tests/data`（欄位表、規則包）、`tests/core`（含分層檢查 `layers.test.ts`）、`tests/smoke/invariants-doc.test.ts`。
- 文件：`python3 tools/docs/check.py` 0 個問題。

## 五、待使用者或總指揮決定的事（照最合理的暫定做了）

1. **前台的事件只放 frontdesk**（工單暫定是 `nt_atoll_*` 都放）。現況：前台抽得到 `nt_atoll_frontdesk`，環礁四件仍只在固定子網。若使用者要四件也在前台出現，得改它們的 `where`（前台的事件會有戰鬥與 `net_descend`，和「前台不能動手」衝突）。建議維持現狀；真正的缺口是資料包沒有 `net_map`，固定子網（員工門後面）還沒有地圖，四件現在哪裡都抽不到，要另開單。
2. **成人向的 SKIN 與「內容篩選」**：引擎沒有店層級的內容篩選（只有標籤）。四十二番街與桃子屋的成人向貨用營業時段（夜間才開）分開，不是篩選；玻璃岸藝廊的睡裙、零時的兩套、午夜印刷的幾套成人向 SKIN 沒有夜間限制（SITES 沒寫時段，零時寫了 22～4 點、已照 `late`）。「內容篩選關掉時不出現」要另開單（需要店的標籤或篩選掛點；核心的改動）。
3. **時段只能整段**：`late` 是 23～3 點，SITES 的「0～4 點」「22～4 點」只能用最接近的一段；四十二番街夜間櫥窗 SITES 沒寫幾點，暫定 `prime`＋`late`（19～3 點）。要精確到小時得改核心的時段（或 `open` 多寫 `hours`）。
4. **好感門檻、員工證、受邀**：這幾間（冠冕區接待處、黑泉禮拜亭後堂、特攻姬聚會場、員工福利社 9 間）沒做。店需要「條件」欄位（用核心的條件）才做得了；建議另開單，欄位 `shop.requires`（條件陣列）、不新增效果種類。
5. **許可類沒有掃執照**：SITES 13.1「許可的貨要出示許可」；trade 只有登記類的掃橋。許可類的構裝（武器 II 級、防護 IV 級、構裝體）現在直接買得到。要做得先有執照的狀態（貞網局的許可申請）。
6. **不收購**：玩家賣不回構裝與 SKIN（TRADE 沒有收這一類）。要做二手收購，得決定收購價（`buy_ratio`）與 `uid` 實例，建議不做。
7. **白石門的商店**：13.6 寫「和禮拜亭的正面櫃台同款」，但 13.3 的禮拜亭只寫了後堂（好感 10）的貨，正面櫃台沒有寫賣什麼；沒做。需要使用者（或設計書）決定黑泉的 SKIN 與構裝哪些放正面。
8. **老攤的駭入程式**：13.5 把破城槌與拖把列在老攤，13.7 又說同人的程式在同人自己的攤位；兩處都做了（同人伺服器的手寫構裝攤賣同人牌的全部，老攤也賣）。
9. **「備品庫」工具的牌子**：13.3 寫「夜鶯、織女與黑泉的武器…防護…工具裡標自由與登記的」，「夜鶯、織女與黑泉」是否也限定工具不明；暫照「備品庫什麼牌子都賣」，工具多收萬華鏡（鏡像），不收同人（同人在攤位巷）。
10. **沒做的店內機制**：同人社團的訂做（等 3 天）、玻璃岸的預約（交涉 DC 13）、夜鶯原廠保固、老攤每件擲 1d6 的後門或追蹤；店的「每隔幾天換櫥窗」（皮店）。
11. **牆報廣場列不出「看牆報」**：見上面第二節的注意（設施種類沒有 `board: true`）。
12. **`$faction` 只對前台有值**：`blockTrigger` 多帶的 `faction` 是額外的鍵；任何 `where` 寫了 `faction` 的事件都會對它比對。現在只有 `nt_atoll_frontdesk` 用到。
