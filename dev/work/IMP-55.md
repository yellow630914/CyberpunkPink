# IMP-55：地下層與地面接起來（B117）、抹黑有地圖可放（B118）

- 來源：dev/bugs/2026-12-06-B117.md、B118.md；dev/probes/formal-block-2026-12-06.md（B1、B2-b）。規格：DISTRICTS 第 10 節「入口彼此相連」、COMMISSION_TEMPLATES 抹黑模板「常抽的地圖」。
- 做法（總指揮決定補資料）：LAYOUTS 的地下層入口標記改成出口 E，兩頭成對；COMMISSION_MAPS 五張圖的「適合：」加抹黑。引擎不改。

## A. B117：地下層入口改成出口

出口的名字照原文（前面加「→ 」），座標與原本的 F 同一格；通往欄寫對面街區的 id，轉換器照「對面指回這一張的 E」配對。

| 圖 | 原本 | 現在 | 通往 |
|---|---|---|---|
| b_under_platform_market | F6 (1,7) 入口（蜂巢，舊排水口） | E2 | b_hive_atrium（到 E4） |
| b_under_platform_market | F7 (3,7) 入口（四十二番街，地鐵的廢支線） | E3 | b_kabuki42_mid_south（到 E3） |
| b_hive_atrium | F10 (11,7) 地下層入口（舊排水口） | E4 | b_under_platform_market（到 E2） |
| b_kabuki42_mid_south | F9 (11,6) 地下層入口（地鐵的廢支線） | E3 | b_under_platform_market（到 E3） |
| b_under_drain_hall | F7 (3,7) 入口（舊港，貨櫃城） | E2 | b_oldport_container_city（到 E3） |
| b_under_drain_hall | F8 (5,7) 入口（冠冕區，服務層） | E3 | b_crown_service（到 E2） |
| b_oldport_container_city | F7 (11,6) 地下層入口 | E3 | b_under_drain_hall（到 E2） |
| b_crown_service | F8 (5,6) 地下層入口 | E2 | b_under_drain_hall（到 E3） |

不是照指示直接做的地方（都是被引擎的規則逼出來的）：

1. 引擎的 F 要連號（specialMapProblems：照由上到下、由左到右）。第一版我留著 F 的編號不動，check-pack 報 10 個錯、real-pack-smoke 4 個全紅。所以 F 一律重編：月台市 貓道迷宮 F8→F6、豎井 F9→F7；排水大廳 雨季的排水道 F9→F7；冠冕區服務層 夜鶯核心機房的方塊 F9→F8、維修井入口 F10→F9。E 也照讀取順序重編（月台市的豎井 E2→E4；排水大廳的豎井 E2→E4；蜂巢的高架橋下 E4→E5；貨櫃城的彈坑灣 E3→E4）。
2. 被重編影響的引用都跟著改：`tools/import/dict/site_entries.json` 的 st_mech_layer（F9→F7）、st_night_core 兩條（F9→F8、F10→F9）、st_hizakura_tower 貨梯（F10→F9）；區域的入口是照名字找的，自動跟上。
3. 月台市 F7 原本是井（st_well）「從地下層走泵站上來」那個入口的 `from`。F7 變出口後 `from` 沒有設施可指，所以在月台市新增 F8「舊泵站的閘門」（`landmark`，(10,7)，原本是牆），st_well 的 underground 入口改指它。名字是我照 SITES 第 3 節井的「下」層（舊泵站、一道通往地下層的閘門）寫的大概，暫定。

### 其他入口標記

| 標記 | 狀態 | 理由 |
|---|---|---|
| 櫻町 b_sakuramachi_theater F13（地下層入口，舊舞台機坑） | 沒改 | 同時是 st_hizakura_hq「舊舞台機坑」入口的 `from`；LAYOUTS 41 節與 SITES 第 9 節寫它通排水大廳。 |
| 排水大廳 F6（入口，櫻町，劇場的舊舞台機坑） | 沒改 | 和上一列是一對，不單獨改。 |

其餘七個入口標記都接上了（上表）。地下層六塊街區與地面 57 個街區（含橋接區）現在雙向走得通，七個出身在地下層開局可以沿 `exits` 走出去。

### 設計書同步

- LAYOUTS 的月台市、排水大廳、天井市場、中城段・南、貨櫃城、服務層六張圖：版面、設施與出口數、區塊表、入口表、標記表都改了，每處加一段說明原本是什麼、改成什麼。
- LAYOUTS 41 節開頭「地面的入口是設施，不是出口」那一條改寫（現況、沒改的櫻町一對、F7 到 F8 的移位）。
- 未動：SITES、DISTRICTS（說的是「→ 地下層入口」，仍然成立）。

## B. B118：抹黑的地圖

- docs/content/COMMISSION_MAPS.md：辦公樓層、夜店俱樂部、宅邸、片場、旅館五節的「適合：」加「抹黑」；1.6 節俱樂部的 JSON 樣本 `fits` 加 `smear`（test_slice_a 拿樣本逐欄比對）。`dict/commission_types.json` 本來就有「抹黑 → smear」，不用動。
- 放不放得下（engine/src/features/fixer/gen.ts 的 sheetsFor：每張用到的圖要有 E 與 G）。抹黑的決定性一步在輿論（`type.main` 是 opinion），所以沒有「決定性標記在最後一張」的要求，只看 E、G：

| 圖 | 各張 E／G | 放得下的現實階段數 |
|---|---|---|
| map_hotel | front 2/1、rooms 1/1 | 任何數量 |
| map_studio | 單張 3/2 | 任何數量 |
| map_club | dance 4/2、vip 0/1 | 只有 1 個現實階段 |
| map_office_floor | lobby 3/2、floor 1/1、top 0/1 | 最多 2 個 |
| map_mansion | garden 3/2、hall 2/0、upstairs 0/2 | 只有 1 個 |

  抹黑最多有 4 個現實階段，所以俱樂部、辦公樓層、宅邸在階段多時會被 sheetsFor 刷掉重抽，旅館與片場永遠放得下。這和這幾張圖原本的其他類型一樣（VIP 層、頂層、二樓本來就沒有 E），沒有改圖。

## 驗收

- `python3 -I tools/import/build_all.py` 兩次：全 ok。
- `npm run check-pack -- packs/base/pack.json`：0 error（warning 1049，都是 part、blueprint 欄位與 event，和這張無關）。
- `npx vitest run --config vitest.long.config.ts real-pack-smoke`：4/4。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：805 條全綠，含新的 tools/import/tests/test_imp55.py（8 條：地下層與地面沿 exits 走 BFS 互相可達、四組出口成對且標記對得上版面、所有街區圖 F 連號且和 facilities 一致、要地入口的 `from` 都指得到設施、smear 的圖數與 E／G）。
- `python3 tools/docs/check.py`：0 個問題。

## 改了哪些檔

- docs/content/LAYOUTS.md、docs/content/COMMISSION_MAPS.md
- tools/import/dict/site_entries.json
- tools/import/tests/test_imp55.py（新）
- engine/packs/base/pack.json、tools/import/out/（build_all 重建）
- dev/work/IMP-55.md

## 給總指揮決定

1. 櫻町劇場通 F13 與排水大廳 F6 要不要也改成出口？要的話得像月台市 F7 一樣，在劇場通新增一個設施（例如 F14 舊舞台機坑）接 st_hizakura_hq 的 `from`；我沒做，因為這會多出沒有設計書依據的設施。目前地下層靠蜂巢、四十二番街、舊港、冠冕區四條就和地面相連。
2. 月台市新增的 F8「舊泵站的閘門」（暫定）要不要留。替代做法是讓 st_well 的地下層入口改指別處或拿掉，但 SITES 寫井有「從地下層走泵站上來」。
3. 設計書成品（artifact）還沒重建發布。
4. 工作區裡 engine/tests/long/formal-board.test.ts 有別人的未提交改動，不是這張改的。

## 總指揮審定（2026-12-06）

收下。地下層經 4 對出口和地面相連，抹黑有 5 張圖。B117、B118 結案。
1. 櫻町 F13 和排水大廳 F6：維持入口標記，不改出口。4 條已經夠用，不為此新增沒有設計書依據的格子。
2. 月台市 F8「舊泵站的閘門」：保留，名字暫定。
3. 設計書成品的重發布：這一輪不做，等內容全部定稿再做。
4. F、E 照讀取順序重編：接受，site_entries 已經跟著改。
5. 抹黑在俱樂部、辦公樓層、宅邸這幾張圖放不下的階段會重抽：接受。
