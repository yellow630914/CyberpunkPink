# IMP-57：正式世界住處的家園版面（待修清單 0i）
- 交給：cpp-data
- 目標：正式包的 9 個住處每一級都有家園版面，家的地圖畫得出來、睡覺做得到。
- 規格出處：DOWNTIME 7.1（等級與尺寸）、7.2（住處表、放得下機甲的房間）、7.4（版面規則 V47、房間資料）；docs/content/HOME_LAYOUTS.md（新）
- 可以改的路徑：docs/content/HOME_LAYOUTS.md、tools/import（home_maps.py、maps.py、world_life.py、tests）、engine/tests/long
- 不可以做的事：不改 ui；不碰 ui/src/stores/engine.ts、gearView.ts、creation。

## 原因

`ui/src/stores/engine.ts` 的 `home.layout()` 用 `homeFx.layoutOf`（只讀住處自己寫的 `layouts`），引擎其他地方用 `homeLayout`（沒寫就用內建預設）。正式包 9 筆 residence 都沒有 `layouts`，所以引擎能進門、睡覺，畫面卻拿不到版面，顯示「這一級還沒有畫好地圖」。補資料即解；程式面的缺口見下面「交回」。

## 做了什麼

- docs/content/HOME_LAYOUTS.md：16 張版面（九個住處、起始等級到上限），四種形狀 A～D，格式照 LAYOUTS（左版面右區塊）加房間表（區塊｜名稱｜家具位｜特性）。尺寸、房間、V47 照 DOWNTIME 7.1、7.4。
- tools/import/home_maps.py：讀上面那份，寫 `special_map`（kind home，`rooms`、`links`、大門 E）；maps.py 的 main 把它併進 special_map，doc_ids 加上 map_home_*。
- tools/import/world_life.py：residence 填 `layouts`（起始等級到上限，缺一級就 hold）；src 加 `layouts_basis`。
- tools/import/tests/test_imp57.py（8 條）、test_layouts.py（對帳排除 map_home_*）。
- engine/tests/long/formal-home-sleep.test.ts：九個住處每一級過 layoutProblems、有自己的版面；七個出身開局的家有地圖、進得了門、睡得了覺。
- DOWNTIME 7.1：註明正式世界的住處都自己畫了版面。

## 近似

- 貨櫃屋、防空室、薔薇驛的車庫：「放得下機甲的房間」寫在主室（`garage`）；貨櫃屋一級只有兩間房，車庫與主室同一間。
- 臨海的別墅只有三級，一樓照三級規則畫成店面（設計書沒寫別墅有店面）。
- 設計書沒有寫各住處的房間，隔間、大門位置、房名照住處描述與規模合理畫；四種形狀共用。

## 總指揮審定（2026-12-09）

收下。
- 別墅三級有店面：照 7.1 的三級規則，保留。
- 版面另開 HOME_LAYOUTS.md：可以，不合併。
- ui 的兩處改動（`home.layout()` 改走有預設的 `homeLayout`、沒地圖時側欄放睡覺按鈕）列入待修 0x。
- 正式包沒有家具（床）列入待修 0y。
- pack.json 等 IMP-58 交回後一起重建、一起提交。
