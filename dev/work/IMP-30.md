# IMP-30（cpp-data；切片 C「世界與人」轉換；2026-12-05）

- 依據：[AUDIT-sliceC](AUDIT-sliceC.md)（S、AS1～AS8、AT1～AT15 與審定）、[import-plan](import-plan.md) 第 5 節第 7 步、DOC-BA BB2、DOC-EV6 的 GH-7。照規格原樣轉寫，不改數值、不補沒寫的東西；平衡另一個工作階段做。
- 動了：新增 `tools/import/world_common.py`、`world_geo.py`、`world_sites.py`、`world_trade.py`、`world_life.py`、`world_people.py`、`build_slice_c.py`、`tests/test_world.py`、字典 `dict/facility_names.json`、`fixer_places.json`、`site_entries.json`、`site_owners.json`、`job_places.json`、`jobs.json`、`residences.json`、`shop_types.json`、`shop_places.json`；改了 `maps.py`（區域的圖在 `light` 是 `dark`／`night` 時每張寫 `dark: true`）、`events.py`（BQ11：豔名帶區 id 的事件放行；疊在 `slice-abc-lore` 上）、`build_slice_a.py`（`INCLUDE_TRANSIT = True`）、`tests/test_events.py`、`tests/test_slice_a.py`、`README.md`。
- 沒動：`engine/`、`ui/`、設計書（**沒有任何設計書的改動，所以沒有「出處｜原本｜改成什麼｜為什麼」的套用紀錄**）。沒 commit、沒 stash。

## 1. 結果

| 種類 | 進包 | 沒進包 | 出處 | 備註 |
|---|---|---|---|---|
| `district` | 8 | 0 | DISTRICTS 各區的等級、1.3、2 一覽、各區一節、TRADE 4.2；`mods` 讀 `out/district_mods.json` | `hostility_mult` 讀 `out/district_hostility.json`；`market` 讀 TRADE 4.2（引擎多讀的欄位） |
| `block` | 69（街區 39、橋接區 30） | 1（`br_glass_shore_shuttle`） | SITES 2～9、DISTRICTS 橋接區表、LAYOUTS 版面；`mods` 讀 `out/block_mods.json` | 設施 334 項：`landmark` 172、`transit_stop` 23、`workplace` 3、其餘有種類；出口 69 塊都有 |
| `site` | 17 | 0 | SITES 10、2～9、15；LAYOUTS 7～34、43、44 | 層 75、入口 54（LAYOUTS 每個 E 一個）；`hazard` 寫九號塔、機電層 |
| `area` | 10 | 0 | SITES 11.1、LAYOUTS 任務區域 | 讀 SITES 11.1（BB2）；`map_st_forge` 的 `battle` 已在 `special_map`（IMP-21） |
| `job` | 19 | 0 | DOWNTIME 4.1、4.1a；EVENTS_CITY 打工階段表 | 兩階段 5、三階段 14 |
| `residence` | 8 | 1（`rs_under_bunker`，沒寫街區） | DOWNTIME 7.2 | |
| `shop_type` | 21 | 0（診所不轉） | TRADE 2 | 17 列 − 診所 + 5 個 `_cash` 變體；含引擎原有的 4 種（用設計書的列重寫） |
| `shop` | 50 | 14 設施沒開店（診所 11、當舖 2、現金晶片兌換 1） | TRADE 2、SITES 16.1；街區設施 | 只有現實的店（AS8：內海固定地點延後） |
| `fixer` | 8 | 0 | DISTRICTS 12 | `cut` 一律 0.1（AS7）；`block` 讀 `dict/fixer_places.json` |
| `npc` | 80（runner 23、staff 16、citizen 41） | 0 | NPCS 1.5 資料對照表、各人標題的「——職業」 | 只有骨架：id、名字、kind、性別、年齡、勢力、職業、住處、路數、`note` |

每一筆都有出處（`out/<種類>.src.json`：doc、section、line；`_batch` 記 IMP-30；有輔助出處的另有 `also`、`place`、`block_basis` 等欄）。沒進包與近似的每一處在 `out/<種類>.unresolved.json`（`class`、`reason`）；總數：district 2、block 139（124 條是「名字不在字典，寫 `landmark`」，AS6）、site 21、area 2、job 14、residence 5、shop_type 43、shop 14、fixer 2、npc 13。

連帶結果：

- 切片 A 的 `transit_line` 5 條現在進包（`INCLUDE_TRANSIT = True`），21 條「查不到 block」在 `slice-abc-lore` 上歸零（單獨查 `slice-a`／`slice-ab-lore` 會有這 21 條，因為站引用 C 的 block）。
- BQ11：`out/district.json` 有 8 個區 id，`events.py` 對帶區 id 的 `fame` 放行（key 是 `any`，引擎的「任一區」，也放行）。放行後 33 件事件進包（ev_ad_ 開頭的成人事件 21 件，另有街頭、打工、網內 12 件）；其中 32 件沒有載入錯誤，`ev_ad_recog_eden_scout` 有一個不是區的錯（見 AU20）。
- 區域的圖：28 個「light 是 dark／night 的區，每一張圖都要寫 `dark: true`」載入錯誤，由 `maps.py` 補 `dark: true`（`special_map` 132 張、232 層重轉）。

## 2. 驗證

| 項目 | 結果 |
|---|---|
| `python3 -I -m unittest discover -s tools/import/tests -t tools/import` | 429 個（原 387；新增 `test_world.py` 42 個，其餘是改寫的兩個舊測試）；**1 個失敗**：`test_m7_engine_g.InheritSwap.test_swap_written`（DEFEAT 戰敗事件的 `swap`）。和切片 C 無關：它讀 DEFEAT_EVENTS，那份文件在這張單開工後被別的工作階段大幅改寫（工作樹 895 行增、942 行刪，後來被進行中的 commit 收走）；我沒碰 `defeat.py`、`lib/`、DEFEAT_EVENTS |
| `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-abc-lore.pack.json`（切片 C 疊在 A＋世界書＋B 上） | **31 錯 191 警**：31 個全是 `commission_type` 的 `stream_goals`「直播目標查不到」（切片 A 的 IMP-25 BL1，引擎 `stream_goal` 的列舉，不是切片 C；引擎不能動） |
| 同一個包把 `commission_type.stream_goals` 拿掉再查（`/tmp` 暫存，不進 out/） | **0 錯** 193 警 |
| 只有切片 C 一個包（`slice-c.pack.json`）查 | 不完整：引用切片 A 的地圖、勢力、設施種類、敵人，要用 `slice-abc-lore` 查 |
| `python3 tools/docs/check.py` | 63 個檔案，0 個問題 |
| 切片 C 十種逐筆過欄位表（`lib/schema.py`） | 0 筆沒過 |

check-pack 的警告裡切片 C 有兩條：`st_tower9` 有入口寫了 `alarm_minutes` 卻沒寫 `reinforce`（設計書沒寫增援的敵人）、`st_wreck` 只有一個入口（SITES 1.3 要求至少兩種，LAYOUTS 水下殘骸只有一個 E）。

`slice-events.pack.json`（A＋世界書＋B＋C＋事件）check-pack 是 64 錯：31 個 `stream_goal`＋33 個事件載入錯（31 件事件）。這 33 個**不是切片 C 造成的**：把區 id 的放行關掉（模擬）後事件仍有 32 個載入錯，原因是事件的轉換與別人正在改的 EVENTS 文件與引擎欄位表對不上（見 AU20）。IMP-25 當時的數字是 31 錯。

## 3. 轉換的做法（摘要，細節在各轉換器開頭的說明）

- **district**：`grade`、`price_mult`、`factions`、`step_minutes`、`security`、`style`、`summary`、`look`、`rulers`、`customs`、`street`、`hostility_mult`、`market`、`mods`；`blocks` 列出全部街區（含橋接區）。`price_mult`：地下層不寫（AT15）。
- **block**：id 照 SITES；橋接區 `br_` 前綴（AT1），`district` 放物價倍率較低的一側（AT2）；設施照 LAYOUTS 的 F 標記，名字照原文，`type` 查 `dict/facility_names.json`，查不到寫 `landmark`（AS6）；LAYOUTS 標 landmark 的、交通線的站（`transit_stop`，AT12）、打工場所（`workplace`，AT6）各自歸類；中間人的場所加 `npc`。
- **site**：`grade` 取下限（AS2）、`owner` 來自「主」欄（`dict/site_owners.json`）、`floors` 與圖的 sheets 一對一同順序、`access` 存「權限層」原文、`entries` 每個 E 一筆（`from`、`requires`、`alarm_minutes` 逐筆讀 `dict/site_entries.json`，每筆有 LAYOUTS 行號）。
- **area**：敵人 `{from: enemy, id, grade}`（羅馬數字 → 1～5）、掩體、陷阱 `fail`（`hp`）與 `fight`、藏貨 `table`／`give`；`ar_cat_maze` 要野良好感 20；`ar_rain_drain` 的 `refresh.state` 用 `flood`（近似）。
- **job**：階段二 30 小時、階段三 72 小時，倍率 ×1／×1.5／×2.5；有雇主親密度 20／40，沒雇主 0，好感型 `extra` 用 `favor`（AS4）；階段三的另外條件照 EVENTS_CITY 的表（`any` 組 `fame`、`favor`、`style`、`tendency_tag`、`bridge`、`track`）；三階段的階段二、三 `adult: true`；半夢 `modes: chip／awake`；第七棚 `wage_formula`；勞軍團、墳場、帝國座的 `days`（AT13）。
- **residence**：數字讀表，付法、條件、舒適、車庫、店面在 `dict/residences.json`。
- **shop_type／shop**：`catalog`、`buys` 把表裡的中文詞轉成物品類別或貿易類別（逐列在 `unresolved` 的 `note`）；`shop` 是街區裡每個商店設施一間，type 照設施種類，TRADE 2 指名的 `_cash` 才換，後台勢力只寫 TRADE 6.1 明寫的夜市碼頭（胭脂堂）。
- **npc／fixer**：NPCS 1.5 表原樣；`occupation` 取標題「——」後第一段；性別「文件沒寫」、年齡「—」、勢力「—」、沒有家的都不寫。

## 4. 問題（AU1 起；每條：前因、選項、建議）

- **AU1　診所不是 `shop_type`。** 前因：TRADE 2 表把診所標「（服務）」，賣的是治療，沒有 `catalog` 可寫；表尾「資料的寫法」說 13 種新增，但 17 − 4 − 診所 = 12，再加 5 個 `_cash` 變體是 17，與「13」對不上。黑診所「收二手義體」也寫不進。(a) 維持現狀，診所只是設施，不開 `shop`；(b) 新增一種 `clinic` 的 `shop_type`（`catalog` 空陣列、黑診所 `buys` 寫 `mech`、`part`）。建議 (a)，把「13 種」改成實際數字。
- **AU2　`shop_mult` 兩處寫法不同。** 前因：TRADE 2 資料的寫法說「`shop_mult: 1`」，3.2 說原廠直營 1.1、黑市 1.3、同人攤與市場 0.9、其他 1。我照 3.2（有數字的優先）。建議：資料的寫法那一句改成「照 3.2」。
- **AU3　等級「—」、「依店」、「不定」。** 前因：`grade_max` 必填、1～5 的整數。超商、藥局、帶子街、家具行寫 5（不限），月台市集 5。選項：(a) 5＝不限（現狀）；(b) 1。建議 (a)，文件補一句「—＝不限」。
- **AU4　賣、收的中文詞沒有對應的類別 id。** 前因：`catalog`／`buys` 比物品的 category、tags、`trade_category`。無法對應的：超商的「拋棄號」、服飾店的「外皮、纖維」、同人攤的「同人件、同人程式、本子」、黑市的「違禁品」（看 `legal` 欄，比不了）、扭蛋會館的「扭蛋」、月台市集賣的貨（4.4 沒寫貨，借欄位表範例的 food、daily、furniture）。都用最近的類別近似，`notes` 逐列寫了。建議：TRADE 2 表加一欄「類別 id」（平衡或文件工作階段補）。
- **AU5　`_cash` 變體多半沒用到。** 前因：只有 `apparel_shop_cash`（四十二番街精品店）用到。`gun_shop_cash`（熔爐的槍店：熔爐沒有商店設施，LAYOUTS 只有大門與報名處）、`cyber_shop_cash`（刀巷「黑的那幾間」：沒說哪幾間）、`electronics_row_cash`（「各店照店表選」：沒有這張店表）、`furniture_store_cash`（天井市場沒有家具行設施）都沒有店套用。建議：SITES 或 TRADE 補一張逐店的店表（種類、收不收現金、店主）；補了之後 `dict/shop_places.json` 的 `cash_variants` 加幾條就好。
- **AU6　店沒有店主。** 前因：`shop.owner` 要 NPC id，設計書沒有逐店的店主（TRADE 1 說第一次查看時生成）。不寫；`fixed`、`fixed_products`、`launder` 也不寫（洗錢據點是 AX）。
- **AU7　防空室沒有街區（`rs_under_bunker` 放著）。** 前因：DOWNTIME 7.2 只說「地下層」，SITES 9、LAYOUTS 都沒有防空室；`residence.block` 必填。選項：(a) 在 SITES 地下層某塊街區加一格設施「防空室」（建議放月台市，那裡有「不問身分的住處」）；(b) 先借 `b_under_platform_market` 近似。建議 (a)。
- **AU8　住處的 `look`、`layouts`、`shop_ok`。** 前因：7.2 說「寫進 `look`」的幾項（千本通的町費、防空室的人情付法與沒有天使急救）residence 欄位表沒有 `look`；`layouts` 沒有各級版面；`shop_ok`：高樓層與下城公寓的店面沒說哪一種店，只有車庫寫「只能開工坊」，但 7.11 說工坊只能開在蜂巢與櫻町，鏽帶的車庫開不了，兩處矛盾。都沒寫（車庫寫 `shop_ok: [workshop]`）。建議：文件代理先定車庫能不能開別的店。
- **AU9　月台市帶路的時薪與付哪種錢都是「—」。** 前因：`pay` 必填。寫 `wage: 0`、`pay: cash`（近似）。建議：文件寫明帶路只領小人情（`wage 0`），付法隨便選一種寫上。
- **AU10　勞軍團的營業日。** 前因：4.1 末段寫「週五、六」，4.1a 資料表寫 `weekday: [5, 6]`；引擎 `weekday` 0 是週一，[5, 6] 是週六、週日。我照資料表寫，不改。建議：文件代理核對（若要週五、六就是 [4, 5]）。
- **AU11　電器街修理鋪的附帶。** 前因：4.1a 近似成 `affinity <店主> +1`，但電器街沒有店主的店表（AT8）。不寫 `perks`。
- **AU12　打工的設施選哪一格。** 前因：4.1 的「地點」不是 F 標記。我對 LAYOUTS 的名字取：搬貨 → 天井市場的糰糧與二手衣攤（賣乾貨的攤主）、勞軍團 → 蜂巢東側「車庫前的空地」（勞軍團巡演搭台）、熔爐陪練 → 舊港倉庫區「黑拳的報名處」；後兩者與月曆工坊原本是 `landmark`，改成 `workplace`（AT6）。電器街修理鋪、潛艙店用設施種類（加區）。逐項理由在 `dict/job_places.json`。建議：確認這三處。
- **AU13　`kinds` 的「一般」。** 前因：4.1 場合欄說其餘「填一般」，沒給 id。寫 `general`；引擎只讀 `pleasure`。階段的 `tags`、`perks` 設計書沒有逐階段的列表，不寫。
- **AU14　設施的 `faction`（GH-7）。** 前因：`block.facilities` 的欄位只有 `type`、`name`、`npc`、`open`，引擎沒有 `faction` 欄，設計書也沒有逐設施的勢力欄，所以「那一家企業」沒有來源。不寫。建議：要寫就先加引擎欄位；之後的店表補後台勢力時一起看。
- **AU15　`net_zone`（GG-5）與內海固定地點。** 前因：`block.district` 必填而八個區沒有內海；AS8 已定延後。不寫；`shop` 只做現實的店。
- **AU16　`open`（營業時間）。** 前因：SITES 與 16 的營業時段是文字，沒有逐設施的六個時段對照表。不寫，不猜。
- **AU17　要地的近似（16 處）。** 前因：入口的 `from.facility` 在 LAYOUTS 沒指定哪個 F（後門、員工門、貨梯、服務口、空橋等）、條件的門檻值沒寫（伊甸園好感、過路費、掛號費）、條件沒有對應物品（潛水裝備、「身上沒有槍類」）。都用最近的設施或不寫 `min`／條件，逐條在 `site.unresolved.json`（`approx`）。守衛（G 標記）、增援、記憶旗標清單、水下殘骸氧氣的 DC 沒寫，不寫；`st_wreck` 因此只有一個入口（警告）。
- **AU18　橋接區的 `link`。** 前因：十二座跨區橋只能把 `district` 放一個（AT2），欄位表沒有 `link`，對岸那一區沒地方放。接駁船（`br_glass_shore_shuttle`）不是橋接區（DISTRICTS 表註：遊艇碼頭的設施），所以橋接區 30 座不是 31。
- **AU19　`stream_goal` 31 個載入錯誤。** 前因：切片 A 的 IMP-25 BL1，不是切片 C。要引擎放寬 `stream_goal` 的列舉才能歸零；engine 不能動。
- **AU20　事件包的 33 個載入錯誤（切片 C 之外）。** 前因：EVENTS／ADULT 文件這陣子被別的工作階段大改，轉出的事件有：`flag` 效果沒有 `value`（`wa_treat_dream` 等 6 件）、惡意韌體 id 查不到（`mw_fairy_kiss`、`mw_heat_worm`）、委託類型 id 查不到（`tamper`、`seize`、`salvage` 等，切片 A 的 `commission_type` 只有 19 型）、物品 id 查不到（`arm_mask` 等）、`chain` 連兩層（`ev_ad_recog_fan`）、債務契約沒寫 `debt`（`ev_ad_recog_eden_scout`）、`<另一區的醒來街區>`（AT4）。建議：事件工單（IMP-25 的後續）逐件處理；要先擋就把這 31 件放進 `events.py` 的 hold。
- **AU21　`test_swap_written` 失敗。** 見第 2 節；DEFEAT_EVENTS 被改寫之後 `swap { a: b }` 沒有任何一段寫出。屬戰敗事件工單。
- **AU22　NPC 骨架。** `occupation` 取標題「——」後第一段，兔子與狐面沒有標題職業與性別（照 NPCS 1.5 註留空）；其餘文字欄（外觀、性格…）與結構欄（`bridge`、`sink`、`tendencies`、`haunts`、`affinity_gates`、`secret.gate`、數值）這一批不寫；legacy 的 NPC 用 `--fill-legacy` 時整種類被取代（包有 `npc` 就不補），legacy 事件的 NPC id 以這 80 位為準。
- **AU23　NPC 路數的階（AT14，暫定）。** 照 NPCS 1.5 表寫，傳奇人物主職 5；平衡時再看。

## 5. 之後

1. 要查完整的 A＋B＋C 只用 `slice-abc-lore.pack.json`；`--fill-legacy` 補回的種類是 `ability`、`arena_foe`、`deep_sea`、`defeat_event`、`encounter`、`event`、`maze_table`、`net_site`、`npc_life`、`origin`、`path`（切片 C 的 `npc`、`area`、`district`、`shop_type` 已取代暫定的）。
2. 重轉順序：`maps.py` → `world_geo.py` → `world_sites.py` → `world_trade.py` → `world_life.py` → `world_people.py` → `build_slice_a.py --with-lore` → `build_slice_b.py` → `build_slice_c.py` → `events.py`（README 切片 C 一節）。
3. 平衡會碰的數字（都是設計書原值，不是我的）：打工的時薪與 DC、住處的租買、`fixer.cut` 0.1（AS7）、NPC 路數的階（AT14）。

## 總指揮審定（2026-12-05）

- 切片 C 收下：world、life、trade、people 共 389 筆；合併包裡 transit_line 的 21 個錯誤歸零；BQ11 放行 21 件成人事件。
- AU1：維持（診所是服務）。TRADE 2 表尾的件數改成實際數字，交 DOC-sliceC-2。
- AU2：照 3.2。TRADE 2「一律 1」那句改成「照 3.2」，交 DOC-sliceC-2。
- AU3、AU4：照近似；TRADE 2 的表加一欄「類別 id」，交 DOC-sliceC-2。
- AU5、AU6、AU11、AU13、AU16、AU17、AU18、AU22、AU23：照近似或不寫，列進總表。
- AU7：SITES 在月台市加一格設施「防空室」，交 DOC-sliceC-2；轉換器之後補回 `rs_under_bunker`。
- AU8：不刪，給鏽帶車庫開例外：DOWNTIME 7.11 加一句「鏽帶車庫住處的店面可以開工坊」，交 DOC-sliceC-2。
- AU9：近似收下。
- AU10：資料表照 4.1 正文的「週五、六」，改成 `weekday: [4, 5]`（引擎 0 是週一）；文件那一格由 DOC-sliceC-2 改，轉換器之後跟上。
- AU12：三處都確認。
- AU14（GH-7）：近似，設施的勢力看所在街區的勢力，不加欄位。
- AU15：照 AS8 延後。
- AU19：引擎放寬 `stream_goal`，另開小單。
- AU20、AU21：交 IMP-31（事件、戰敗轉換器正在跟上新寫法）。內容和欄位表對不上的，由 IMP-31 逐件列出。
