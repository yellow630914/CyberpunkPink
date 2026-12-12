# 0ip-B：batch10 返工（背包與內海）

來源：dev/待修清單.md 0ip 列（【新問題・背包與內海】11 項＋③兌換窗口）、claude/0s-real-ai 的 dev/reports/0s-verify/batch10-sea.md、batch10-misc.md。做的人：cpp-ui（兼引擎、資料）。不提交；總指揮驗證後提交。
不碰 ui/src/stores/engine.ts（另一張單在改）；用到的 store 接口都是既有的（`eng.deck.construct`、`eng.gear`、`eng.trade.sellHere`）。

## 1. 各項做法

| 項 | 做法 | 檔案 |
|---|---|---|
| 兌換窗口完整 | `exchange: true` 的窗口：框內寫「已換／還能換」、右欄選項寫「兌換（…）・這週還能換」；引擎擋下的原因句（額度用完、不夠、沒有開張的店面）也寫「換」 | ShopLaunder.vue、MainScreen.vue、engine/src/features/trade/black.ts |
| 鯨落「洗錢櫃台」 | 查證：SITES 13.9 節寫明「網內的店不開洗錢」，所以它只是地標是設計；問題在名字誤導。改資料：地標改名「舊帳櫃台」（說明寫舊時洗帳的窗口、現在只剩招牌）。來源 LAYOUTS.md、SITES.md、dict/net_shops.json 改了，重跑 quests.py 與 build_all.py（lore_entry 328 不變） | docs/content/LAYOUTS.md、docs/world/SITES.md、tools/import/dict/net_shops.json、engine/packs/base/pack.json |
| ① 背包構裝全 I 級沒說明 | `withOtherKinds` 多收第三個參數（構裝內容的查詢，四個呼叫處都傳 `eng.deck.construct`）：等級、合法性照內容；背包詳情欄寫構裝的說明、數字（`constructLines`）、佔幾槽 | lib/gearView.ts、BagDialog.vue、GearTab.vue、StashPanel.vue、TalkDialog.vue |
| ② 網內構裝店不收備用構裝 | 引擎：`programItem` 賣的那一側開放構裝（SKIN 照舊只買不收）；`wornCount` 把裝在甲板槽上的算進「穿著中」，賣不掉、原因寫「先卸下來」；網內五種店型 `buys: ["construct"]`（dict/net_shops.json）。SITES 13.9 節、TRADE.md 補寫 | engine/src/features/trade/model.ts、checkout.ts、tools/import/dict/net_shops.json、docs |
| ③ 身體頁 afterglow_double、「（沒存）」 | 單位標籤用引擎的調校開關名字（`TUNING_FLAG_NAME`：餘韻的正面效果加倍）；沒有名字又像代號的整筆不列（`effectTexts` 濾掉）。形狀類沒改過的格子（胸、腰、臀、臉型）寫「沒特別改過」 | lib/bodyView.ts、itemInfo.ts、SinkPanel.vue、MalwarePanel.vue、BodyShape.vue、CoursePanel.vue |
| ④ 夜后的門只寫「需要的那件事」 | 引擎：任務線開頭條件的旗標說明句，找不到任務點寫它時，再找事件發的委託做完立的旗標（`start_commission.on_done` 的 `flag story:…`）：寫「要先做完『牆薄一點』的委託」；`wall_crossed` 寫「要先越過牆」。資料 bug：事件 `wa_mm_queen_thin` 立的旗標寫成 `queen_wall_1`，任務線讀 `story:queen_wall_1`，永遠對不上（夜后的門永遠開不了）；改 LURE_EVENTS.md 的寫法為 `flag story:queen_wall_1` 後重建 | engine/src/features/quest/convert.ts、docs/content/LURE_EVENTS.md、pack.json |
| ⑤ 路人句「。。」 | `passerLine` 用引擎的 `endSentence` 收尾 | lib/peopleView.ts |
| ⑥ 交通站表列出自己這一站 | 引擎 `transitView` 的目的地表不列現在這一站（環線繞一圈回原站也不列）；上車不選目的地照樣能坐 | engine/src/features/transit/view.ts |
| ⑦ 入港廣場小地圖頂端化身被裁、⑪ 小地圖自動捲動後左格點不到 | 同一個原因（用瀏覽器＋最小頁面查過視窗位置的算法沒錯）：視窗模式的 `.gm` 是 `overflow: hidden`，瀏覽器為了讓聚焦／點到的棋子「看得到」會把它捲動，視窗的第一列、第一欄就被推出去。視窗位置只由 `center` 決定：改 `overflow: clip`（不能被捲）並在 `@scroll` 把捲動量歸零（不支援 clip 的瀏覽器的後備） | components/GridMap.vue |
| ⑧ 網內正文串流露出 `<net>` | `liveParagraphs` 顯示前先照引擎存檔時同一套換：`<net>` → 〔網〕、`</net>` 拿掉、句尾寫到一半的標記（`<ne`）先不顯示；原文不改 | lib/engineView.ts |
| ⑨ 背包列出不在隊上的雷的衣物 | 「夥伴身上的」仍列（東西還在背包、數量要算），但名單上不在隊上的人名字後面標「（不在隊上）」（`wearerNames` 讀名冊的 `in_party`） | lib/wearers.ts |
| ⑩ 鎖橋器說明矛盾 | 帶 `restraint` 標籤的道具在「怎麼用」多一句（放進快取格，戰鬥中「制伏」用它代替束帶；可重複使用或用一次就沒了，照內容的 consumable），所以不再寫「沒有額外的效果」 | lib/itemInfo.ts |

## 2. 對 engine.ts 的改動

沒有。

## 3. 不變式（待編號）

- （3332）兌換窗口（`exchange: true`）的原因句寫「換」不寫「洗」；洗錢據點照舊（engine/tests/features/M7-economy-gaps.test.ts「0ip-B：兌換窗口」）。
- （3333）網內五種店型收背包裡備用的構裝：賣得出去、收購價低於賣價；裝在甲板槽上的（actor.ext.deck.slots）賣不了、原因寫「先卸下來」；SKIN 照舊只買不收。**改寫不變式 3194**（原文「構裝與 SKIN 只買不收」；engine/tests/features/0ct-net-shop-goods.test.ts 同名那一條已照新規則改）。
- （3334）居民之門的灰掉原因說出是哪一件事：夜后的門「要先做完『牆薄一點』的委託」、沒過牆「要先越過牆」；全部 rogue 開頭的線的原因都沒有「需要的那件事」；事件 `wa_mm_queen_thin` 的委託做完立 `story:queen_wall_1`（engine/tests/features/0ip-b.test.ts）。
- （3335）鯨落沒有叫「洗錢櫃台」的地標（網內的店不開洗錢）；網內店型都 `buys` 構裝（同上）。
- （3336）交通站表的目的地不列現在這一站（環線也不列）（engine/tests/features/0ip-b.test.ts；M2-transit.test.ts 環線那一條照新規則改）。
- （3337）畫面（ui/tests/fix/0ip-b.test.ts）：兌換窗口的字；背包構裝的等級與合法性照內容、詳情欄寫說明；單位標籤寫中文名、沒名字的不列；形狀類寫「沒特別改過」；路人句不接出「。。」；網內串流的 `<net>`；不在隊上的夥伴標註；拘束類道具有用法；視窗模式的地圖不能被捲動。

## 4. 待決定

- 事件發的委託做完立的旗標，LURE_EVENTS 其他地方有沒有同樣漏了 `story:` 前綴？這次只查到 `queen_wall_1`（任務線讀、事件寫對得上的只有 `wall_crossed`）；`cp_*_trust`、`fc_chrome_*`、`oth_return_again`、`pth_gunner_duel_lost` 任務線讀了、但任務線與事件的資料裡都沒查到有人寫（和這張單無關，可能是別的任務線的前置，請 cpp-architect 另查）。
- 「舊帳櫃台」只是改名。要不要真的做一個網內洗錢（鯨落的洗錢的人是常駐居民）是設計決定，需要使用者拍板；沒決定前網內不開洗錢。
- 背包的「丟掉」按鈕仍是「還沒有開放」（不在這張單）。
