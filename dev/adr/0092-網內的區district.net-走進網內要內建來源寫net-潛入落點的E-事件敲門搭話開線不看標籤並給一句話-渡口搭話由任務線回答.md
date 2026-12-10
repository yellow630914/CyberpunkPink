# ADR 0092：網內的區 `district.net`；走進網內要內建的來源寫 `net: true`；潛入的落點是版面上的 E；事件、敲門、搭話開線不看標籤並給一句話；渡口搭話由任務線回答

- 工單：dev/work/0cr-sea-batch1.md（內海缺口第一批；使用者 2026-12-10 裁決 dev/work/SPEC-0cl-sea.md 的 14 題全部照建議，這一批做決定 1～4、8、10～12、14）
- 日期：2026-12-10
- 不變式：(待編號)
- 改掉的：核心 `engine/src/core/rules/district.ts`（`randomDistrictStates` 多一行）；功能 `engine/src/features/world/{model,index}.ts`、`quest/{start,index}.ts`、`quest/ferry.ts`（新）、`dive/ops.ts`（一行）、`vehicles/drive.ts`；資料格式 `engine/data/schemas/{district,block,facility_type}.json`（`district.net`、`block.reef`、`facility_type.reef_chart` 的說明，前兩個欄位引擎本來就讀）；轉換器 `tools/import/maps.py`（落點）、`tools/import/sea_fixed.py`（新）、`tools/import/build_all.py`（最後多一步）。**存檔格式不變**；`start_quest` 效果夾值之後多一個只在引擎內部的 `not_yet`（不是資料能寫的欄位）。
- 編號：寫的時候 0093（0dd）、0094 已經有人用，0092 沒看到；提交時若撞號請總指揮改檔名與程式註解裡的 `dev/adr/0092`。

## 背景

正常玩法到不了牆外（SPEC-0cl 第一節）：沒有 `reef: true` 的街區、沒有賣水道圖的設施種類、潛入的清單沒有去處；渡口搭話發 `colony_ai`，沒有人回答；事件開線照樣驗傾向標籤，開不了時玩家一句話都看不到；第二批 22 條線的第一點要一個沒有人立的旗標。

使用者裁決的方向：只做鯨落一塊（1A）、放在新的區「內海」（2A）、蚌殼市的老攤兼賣水道圖（3A）、潛入清單直接列鯨落（4A）、搭話＝敲門（8A）、事件／敲門／搭話開線不看標籤並給一句話（11A）、拿掉 `rg_<id>_start`（12A）、潛艙店的租用甲板照暫定數字（14A）、三條線的開線選項（10）。

## 一、網內的街區屬於哪一區、引擎怎麼認

**選項**：
- (a) 新的區 `inner_sea`，`district` 多一個選填 `net: true`；world 與核心照這一欄把它和現實分開。
- (b) 掛在現實的一區（地下層的舊網節點）。
- (c) 不放在任何區（`block.district` 改成選填）。

**決定 (a)**。(b) 會把網內的街區算成那一區的一部分：城市地圖、區的物價、勢力、區域狀態都會套上去。(c) 改的是 world 的根本假設（每塊街區都有區、`state.location.district` 一定有值），牽動移動、出沒表、區域狀態、AI 的地點變數。

`net: true` 的區，引擎做五件事：

1. `cityGraph` 不列這一區與它的街區（介面的城市地圖、區的列表、全城的區域狀態都照它，不用改介面）。
2. `worldProblems`：出口不能一邊在網內的區、一邊在現實的區（載入錯誤）。網內的街區只從潛入去得了。
3. 效果 `move`：要走進網內的區的街區，只有**內建的來源、又寫了 `net: true`** 的放得進去（潛入的去處 `dive.go`）。AI 生成、玩家要求的、沒寫 `net` 的內建移動（開車、計程車、事件的「前往」）都擋下，一句「<街區>在內海裡，要從潛入的去處進去」。`net` 不寫進 AI 看的效果說明（`guide`）。
4. 核心的 `randomDistrictStates` 不抽這一區：封鎖、斷貨、降流是城裡的事。核心只讀 district 內容的這一欄（和常駐修正讀區的 `mods` 一樣），不認得 world。
5. vehicles 的 `driveTargets` 不列、`driveBlock` 擋（「<街區>在內海裡，車開不進網內」）：只讀 district 內容的 `net`，不 import world。

第 3 點原本只擋 `ai`、`player` 兩種來源。做的時候發現開車（`vehicles/drive.ts`）列出所有街區、用內建的 `move` 放人，會把車開進網內，所以改成「內建也要明寫 `net`」：之後再有內建的移動（新的交通、事件）不必記得這件事，預設就進不去。

**後果**：
- 介面不用改：城市地圖照 `cityGraph`；全城的區域狀態（`cityStateView`）照舊列所有的區，介面的 `cityMapView` 只取 `cityGraph` 有的區。
- npcs 沒有 `inner_sea` 的生成規則（`npc_gen`），引擎照舊不排那一區的名單；網內街上的人是第二批（SITES 13 的「人」欄）。`tools/import/tests/test_imp58.py` 的「每一區一筆規則」改成不算網內的區。
- 網內的區只有一個等級（暫定 III，鯨落是暗礁）。大街、樂園島做好之後要不要拆區，第二批再看。

## 二、潛入的落點畫在哪

鯨落的版面要有一個 E 讓潛入的人站上去（`net_site.marker`）。版面的轉換器（`maps.py`）把 E 當成出口：入口表的「通往」要是另一塊街區，`test_layouts` 要求每個 E 都配成對、E 的數目等於出口數。

**選項**：
- (a) 入口表的「通往」寫潛入的去處的 id（`ns_…`），轉換器把它當成落點，不收進 `block_exits`。
- (b) 落點用新的標記（例如 `L`）。
- (c) 落點用 F（設施格）。

**決定 (a)**：`maps.LANDING_PREFIX = 'ns_'`、`maps.is_landing(cell)`；`build_exits` 跳過落點，`test_layouts` 的成對檢查排除落點並斷言現在只有 `b_reef_whalefall` 的 E1。引擎的格子規則（每張圖至少一個 E、每一格從 E 走得到）不用動；(b) 要改核心的版面字元表，(c) 站在 F 上會被當成走進設施。

## 三、開線時看不看傾向標籤

QUESTS 寫「LURE 事件開線（不看標籤），第一點把標籤設成『有』」，引擎的 `start_quest` 照樣驗 `tendency_tag`。

**選項**：
- (a) 照「怎麼開頭的」決定：事件的 `start_quest`、敲門、渡口搭話不驗傾向標籤（`requires` 的 `tendency` 與 `tendency_tag` 兩個鍵整個拿掉再轉），其餘條件照驗（過牆、沉溺、信譽）。
- (b) 改資料：那幾條線的 `requires` 改成「有標籤，或計數器 ≥ k」。
- (c) 照現在。

**決定 (a)**。`start.ts`：`StartHow` 是線的開頭種類之一，或 `event`（效果 `start_quest`）、`ferry`（渡口搭話）；`TAGLESS = ['event', 'rogue', 'ferry']`。`startBlock(k, state, id, how?)`：how 沒給時照線自己的 `start.kind`，所以鎖著的 `triggers.ts` 敲門（不給 how、線是 `rogue`）自動不看標籤，不必改它。轉好的條件快取兩份（看標籤、不看標籤）。

**後果**：npc、block、door、board、auto、bond 開頭照驗標籤；同一條 `rogue` 線若由 npc 的對話開（how: npc），照驗。

## 四、開不了時給玩家的一句話

**選項**：
- (a) `start_quest` 夾值時，線還沒開、只差開頭的條件 → 留著這一筆、帶 `not_yet`（結果寫一行話，不出變更）。
- (b) 照舊整筆落空，原因寫在夾值的提醒（`clamps`）。
- (c) 兩個都給。

**決定 (a)**。流竄 AI 的線：「<名字>還不打算對你開口：<原因>。」；其他的線：「「<線名>」還沒有開始：<原因>。」（`notYetLine`）。其餘的情形（進行中、走完、錯過、題材關掉、找不到）照舊整筆落空、原因記在提醒裡。(b) 的提醒在介面是小字，玩家選了選項卻不知道為什麼沒事；(c) 會在畫面上重複一次。

**後果**：`tests/features/M6-quest.test.ts`、`M6-quest-start.test.ts` 各一條改成新的行為（`clamps` 空、`lines` 有那一句）。

## 五、渡口搭話怎麼回答

SPEC 的建議寫「和 bond 線的合成候選同一種接法（quest 回答 `director.pool`）」。

**選項**：
- (a) quest 掛 `report.after`，看報告的觸發點 `colony_ai { site, rogue }`，直接回答一份草稿：開得了 → 開線（via `rogue`，和敲門一樣，帶寫正文的 `<story>`）；只差開頭的條件 → 一份 `quest.ferry_refuse`（`not_yet`，那一句話，不改狀態）；線已經在進行、走完、錯過、題材關掉 → 不回答（牠的線與事件自己回答）。
- (b) quest 回答 `director.pool`，合成一件「牠開口了」的事件放進候選池。
- (c) 寫一件通用的搭話事件。

**決定 (a)**。搭話是玩家按下去的，要一定有回答；(b) 進候選池之後還要過導演的權重、冷卻、一輪一件，可能被別的事件搶走，玩家看到的是「搭了話，什麼都沒有」。(c) 要導演的 cast 多認「觸發點帶的流竄 AI」。(a) 的寫法和 `triggers.ts` 的 `afterTick` 一樣：`ext.quest` 是整份換，所以在「套了 tick 的草稿之後」的狀態上算（order 5，排在 tick 與開頭之後）。不 import colony：觸發點只認名字 `colony_ai` 與 `where.rogue` 的格式。

**後果**：中間人不在渡口（colony 的 `MIDDLEMEN_IDS` 排除），他們的五條線要等無燈海（決定 9，第二批）。

## 六、內海固定地點的轉換器

**決定**：新的 `tools/import/sea_fixed.py`，只讀設計書的幾張表，在 `build_all` 的**最後**跑，合併進 `out/` 的 `district`、`block`、`net_site`、`facility_type`，並寫一份新的 `deck`：

- DISTRICTS 第 14 節的表（表頭故意和 `world_geo.py` 認的「各區的等級」不同，它不會把內海當成現實的區）。
- SITES 13.5「鯨落的資料」表（街區 id、區、`net_zone`、`reef`、`map`、潛入的去處與說明、`need: deck`）與同一節的街區表（名字、`look`、事件的權重；那張表**不加 id 欄**：`mods.py` 讀所有「街區｜id」的表，會多算一塊）。
- LAYOUTS 第 49 節的版面（F 的種類寫在名字後面；落點照第二節）。
- SITES 16.1 `clam_stall` 那一列的 `reef_chart: { price: 600, reach: wall }`。
- CYBERSPACE 2.3 的兩張表（潛艙店的 `dive`、租用甲板）。

放在最後，因為 `world_geo` 寫 district／block、`facility_rooms` 改 facility_type／block、`legacy_copy` 寫 net_site 都在前面；切片 C 的中間包因此不含這幾筆（`test_world` 的 Packs 扣掉）。重跑結果逐位元相同（同 id 先拿掉再加；facility_type 的欄位拿掉再加，永遠排在最後），`test_0r5` 的重跑檢查照 build_all 的順序在 `facility_rooms` 之後再跑它。

**不做的**：鯨落其他八個設施先是地標（`landmark`）；老攤其他的貨、看門狗、簾口、往同人伺服器的暗道、`reef:<據點>:known`、近岸與中段的水道圖都是第二批。
