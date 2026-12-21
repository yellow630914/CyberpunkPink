# 0lj-H：landmark 設施補圖標

## 做法與結果
- 基本包 268 個「landmark／workplace」設施（landmark 265、workplace 3）。補了 **50 個**（住處 8、有店 29、依名稱 13），其餘 215 個 landmark 維持塔台圖標；workplace 3 個本來就有 `ic-fac_work`，不動。
- 來源：新增手寫字典 `tools/import/dict/facility_icons.json`（鍵 `街區/標記`，值 icon、名稱、判斷依據）；`tools/import/world_geo.py`（一般街區）與 `tools/import/sea_fixed.py`（網內街區）建包時讀它，只對 `type=landmark` 的設施寫 `icon`。`engine/packs/base/pack.json` 由 `python3 -I tools/import/build_all.py` 重建。
- 圖標只用 `ui/public/icons-sprite.svg` 現有的 `ic-fac_*`。

## 判斷依據（看到什麼欄位）
- landmark 的 `functions` 是空的，引擎沒有「地標能做什麼」的欄位；`usesOf` 只管物品，沒有設施用途。所以「平常能用」只能從下面的引用判斷。
- 有資料支撐（最可靠）：`residence.facility` 指到這格＝可租可住的據點；`shop.facility` 指到這格＝有東西可買（網內商城、員工福利社、攤位等）。
- 依名稱（資料沒有功能欄位，只看名字是日常服務）：淋浴間、自動販賣機、充電樁、酒館、茶館、和菓子老店、健身會所、急救站、休息站／休息區。這一批總指揮可以整批刪（刪字典裡 basis 是「名稱就是日常服務」的列再重建）。
- 沒補的（任務場景或純景點的跡象）：被 `quest.nodes[].at`／`quest.start`／`site.entries`／`area.entrance` 引用、沒有店與住處的（走廊的神龕、熔爐的大門、聖堂的大門……）；`npc.haunts` 只代表有人會在那裡出現，沒有 `post`（140 筆全無），不當作有人顧店。

## 已補清單
| 街區 | 設施 | 判斷依據 | 圖標 |
|---|---|---|---|
| 四號塔（b_hive_tower4） | F1 四號塔的單位 | residence 的 facility 指到這格（可租／可住的據點） | `ic-fac_home` |
| 屋頂村（b_hive_rooftop） | F1 三毛的鐵皮屋 | residence 的 facility 指到這格（可租／可住的據點） | `ic-fac_home` |
| 下城段（b_kabuki42_lower） | F9 下城的臨街公寓 | residence 的 facility 指到這格（可租／可住的據點） | `ic-fac_home` |
| 旅館坡（b_kabuki42_hotel_slope） | F5 自動販賣機巷 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_conv` |
| 千本通（b_sakuramachi_senbon） | F5 只賣熟客的和菓子老店 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_food` |
| 千本通（b_sakuramachi_senbon） | F9 千本通的老公寓 | residence 的 facility 指到這格（可租／可住的據點） | `ic-fac_home` |
| 社宅群（b_sakuramachi_dorms） | F4 自動販賣機廣場 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_conv` |
| 空中花園（b_crown_garden） | F6 天使急救總站（浮空平台） | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_clinic` |
| 濱海（b_crown_shore） | F5 濱海健身會所 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_training` |
| 貨櫃城（b_oldport_container_city） | F1 貨櫃住宅（七八層，鷹架與繩橋） | residence 的 facility 指到這格（可租／可住的據點） | `ic-fac_home` |
| 別墅區（b_glass_shore_villas） | F2 別墅群（每棟有僕人門） | residence 的 facility 指到這格（可租／可住的據點） | `ic-fac_home` |
| 別墅區（b_glass_shore_villas） | F6 天使急救白金待命站 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_clinic` |
| 東門外（b_rustbelt_east_gate） | F2 卡車休息站 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_hotel` |
| 薔薇驛（b_rustbelt_rose_station） | F8 薔薇驛的車庫 | residence 的 facility 指到這格（可租／可住的據點） | `ic-fac_home` |
| 月台市（b_under_platform_market） | F2 不問身分的住處 | residence 的 facility 指到這格（可租／可住的據點） | `ic-fac_home` |
| 外環公路（br_ring_road） | F4 淋浴間 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_bath` |
| 外環公路（br_ring_road） | F5 自動販賣機（一整面） | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_conv` |
| 外環公路（br_ring_road） | F6 充電樁（給玻璃岸的車用） | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_gas` |
| 商店街（b_avenue_shops） | F3 崑崙的網內商城 | shop 的 facility 指到這格（崑崙的網內商城、崑崙的網內商城・織女專櫃） | `ic-fac_market` |
| 商店街（b_avenue_shops） | F4 桃子屋的網內店 | shop 的 facility 指到這格（桃子屋的網內店、桃子屋的網內店（深夜櫃）） | `ic-fac_conv` |
| 商店街（b_avenue_shops） | F7 攤位巷 | shop 的 facility 指到這格（攤位巷） | `ic-fac_market` |
| 頻道街（b_avenue_channel） | F3 四十二番街的網內分店 | shop 的 facility 指到這格（四十二番街的網內分店、四十二番街的網內分店（夜間櫥窗）） | `ic-fac_market` |
| 頻道街（b_avenue_channel） | F4 玻璃岸的網內藝廊 | shop 的 facility 指到這格（玻璃岸的網內藝廊） | `ic-fac_market` |
| 頻道街（b_avenue_channel） | F5 女僕公會的網內接待處 | shop 的 facility 指到這格（女僕公會的網內接待處） | `ic-fac_maid` |
| 頻道街（b_avenue_channel） | F6 黑泉禮拜亭 | shop 的 facility 指到這格（黑泉禮拜亭的後堂） | `ic-fac_shrine` |
| 頻道街（b_avenue_channel） | F7 茶館「靜聽」 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_food` |
| 迷宮館碼頭（b_isle_pier） | F8 休息區 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_hotel` |
| 舞台區（b_isle_stage） | F2 深夜場的小劇場「零時」 | shop 的 facility 指到這格（深夜場的小劇場「零時」） | `ic-fac_theater` |
| 鯨落（b_reef_whalefall） | F6 酒館「斷線」 | 名稱就是日常服務（資料沒有功能欄位，只依名稱判斷） | `ic-fac_bar` |
| 同人伺服器（b_reef_doujin） | F2 午夜印刷的攤位 | shop 的 facility 指到這格（午夜印刷的攤位） | `ic-fac_doujin` |
| 同人伺服器（b_reef_doujin） | F3 牆語者的攤位 | shop 的 facility 指到這格（牆語者的攤位） | `ic-fac_market` |
| 同人伺服器（b_reef_doujin） | F4 同人社團的委託台 | shop 的 facility 指到這格（同人社團的委託台） | `ic-fac_doujin` |
| 同人伺服器（b_reef_doujin） | F5 手寫構裝攤 | shop 的 facility 指到這格（手寫構裝攤） | `ic-fac_construct` |
| 同人伺服器（b_reef_doujin） | F7 特攻姬的聚會場 | shop 的 facility 指到這格（特攻姬的聚會場） | `ic-fac_doujin` |
| 緋櫻重工・表玄關（b_atoll_hizakura） | F3 冠冕區的網內接待處 | shop 的 facility 指到這格（冠冕區的網內接待處） | `ic-fac_market` |
| 緋櫻重工・表玄關（b_atoll_hizakura） | F4 員工福利社 | shop 的 facility 指到這格（緋櫻的員工福利社） | `ic-fac_conv` |
| 星旗防務・補給站（b_atoll_starbelle） | F3 星旗的網內補給站 | shop 的 facility 指到這格（星旗的網內補給站） | `ic-fac_market` |
| 星旗防務・補給站（b_atoll_starbelle） | F4 員工福利社 | shop 的 facility 指到這格（星旗的員工福利社） | `ic-fac_conv` |
| 蜜腺生技・溫室（b_atoll_nectar） | F4 員工福利社 | shop 的 facility 指到這格（蜜腺的員工福利社） | `ic-fac_conv` |
| 萬華鏡・鏡廳（b_atoll_kaleido） | F3 鏡廳的商店 | shop 的 facility 指到這格（鏡廳的商店） | `ic-fac_market` |
| 萬華鏡・鏡廳（b_atoll_kaleido） | F4 員工福利社 | shop 的 facility 指到這格（萬華鏡的員工福利社、萬華鏡的員工福利社・自家構裝） | `ic-fac_conv` |
| 夜鶯系統・客服中心（b_atoll_nightingale） | F3 夜鶯原廠構裝的櫃台 | shop 的 facility 指到這格（夜鶯原廠構裝的櫃台） | `ic-fac_construct` |
| 夜鶯系統・客服中心（b_atoll_nightingale） | F4 員工福利社 | shop 的 facility 指到這格（夜鶯的員工福利社、夜鶯的員工福利社・自家構裝） | `ic-fac_conv` |
| 伊甸園・花園門（b_atoll_eden） | F4 員工福利社 | shop 的 facility 指到這格（伊甸園的員工福利社） | `ic-fac_conv` |
| 崑崙智造・雲闕（b_atoll_kunlun） | F3 偏殿的織女網內窗口 | shop 的 facility 指到這格（偏殿的織女網內窗口） | `ic-fac_market` |
| 崑崙智造・雲闕（b_atoll_kunlun） | F4 員工福利社 | shop 的 facility 指到這格（崑崙的員工福利社、崑崙的員工福利社・自家構裝） | `ic-fac_conv` |
| 黑泉能源・白石門（b_atoll_blackspring） | F3 白石門的商店 | shop 的 facility 指到這格（白石門的商店） | `ic-fac_market` |
| 黑泉能源・白石門（b_atoll_blackspring） | F4 員工福利社 | shop 的 facility 指到這格（黑泉的員工福利社、黑泉的員工福利社・自家構裝） | `ic-fac_conv` |
| 貞網局・派出所（b_atoll_netvigil） | F2 許可申請的窗口 | shop 的 facility 指到這格（貞網局的許可申請窗口） | `ic-fac_board` |
| 貞網局・派出所（b_atoll_netvigil） | F4 員工福利社 | shop 的 facility 指到這格（貞網局的員工福利社） | `ic-fac_conv` |

## 沒補的原因（歸類）
- 任務場景／入口／純景點（約 150 個）：有任務或場景引用、沒有店也沒有住處，例如走廊的神龕、九號塔的封鎖線、熔爐的大門、貓道迷宮、前庭、噴水池、觀景台、墓地等。
- 窗口與櫃台類（客服櫃台×8、人事／債務／契約／型錄／募兵／報名等窗口、員工門）：資料沒有店也沒有功能，不確定能不能用，不補。
- 崗哨與據點類（東側巡守站、警備局巡邏站／崗哨、保全崗、親衛隊據點、黑泉私兵崗……）：有 `ic-fac_police` 可配，但多半是任務或劇情場景，沒資料說平常能用，不補。
- 私人場所（私人會所、私人畫廊、遊艇俱樂部、黑泉俱樂部、濱海飯店等）：多為任務場景或會員限定，不補。
- 服務層（清潔工休息室、廚房、洗衣部、制服倉庫、垃圾處理）：僕役區的任務場景，不補。

## 缺圖建議（日常會用、但 sprite 裡沒有貼切圖示）
| 設施 | 街區 | 建議圖 |
|---|---|---|
| 洗衣間／自助洗衣／洗衣房 | 四號塔、西棟、社宅群 | 洗衣機 |
| 老書店 | 千本通 | 書 |
| 文具店 | 玻璃岸・俱樂部街 | 筆／文具 |
| 船具店 | 玻璃岸・遊艇港 | 船錨 |
| 置物櫃 | 港灣（網內） | 櫃子 |
| 公共登出亭 | 港灣（網內） | 登出／電源鍵 |
| 巡守站／崗哨類（若要補） | 東側、社宅群等 | 現有 `ic-fac_police` 可用，只是缺資料支撐，由總指揮決定 |

## 驗證
- `python3 -I tools/import/build_all.py` 重建完成、`engine` 的 `npm run check-pack` 退出碼 0；`python3 tools/docs/check.py` 0 問題。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：1638 個全過。
- 引擎 `tests/data` 與引用設施的相關測試（wb3-world、0km-W19、0ij-b-places、0ii-board-formal、M7-context-features）72 檔 1462 項全過；沒有快照比對設施資料。
- 重建時 `tools/import/dict/districts.json` 會被改行號（既有副作用），已還原不提交。
