# 美術風格與繪圖管線

> 上層：[GAME_DESIGN](../GAME_DESIGN.md)。依賴：[DISTRICTS](../world/DISTRICTS.md)（地圖）、[CORE_RULES](../systems/CORE_RULES.md)（三條軌的顏色語意）。
> 檔案：`docs/art/`（SVG 原稿）、`docs/mockups/`（HTML 樣稿與可以操作的 Demo）、`docs/art/preview/`（轉出來的 PNG，給人看的）、`tools/art/render.mjs`（轉檔）。

設計階段能畫的東西先畫出來：地圖、介面樣式、圖標。**人物圖與背景圖不在這裡做**——那是之後生圖管線的事（ElondiaRPG 的 PORTRAITS、BACKGROUNDS）。

## 1. 怎麼畫

地圖、圖標與介面是**手寫的向量與網頁**，不靠生圖模型。人物立繪與地點背景、首頁圖是使用者用外部工具生好、放進 repo 隨遊戲附的預設圖（0kl；第 7 節）：**遊戲裡不生成背景**，預設立繪也不在遊戲裡生。玩家自己用生圖功能生的圖（[PROMPTS](../systems/PROMPTS.md) 第 10 節）存在瀏覽器，不在存檔裡；匯出存檔時由玩家選要不要連圖一起帶（預設不帶）。

| 種類 | 格式 | 為什麼 |
|---|---|---|
| 地圖、示意圖、圖標 | SVG | 文字檔，可以進版本控制、可以逐行修改、之後能直接放進遊戲 |
| 介面樣稿 | HTML + CSS | 樣稿裡的 CSS 變數就是實作時要用的設計代幣，不用重做一次 |
| 預覽 | PNG | 由 `tools/art/render.mjs` 用無頭瀏覽器轉出，方便在任何地方看 |

```bash
node tools/art/render.mjs
```

不給參數時把 `docs/art/` 與 `docs/mockups/` 裡的 SVG、HTML 全部轉到 `docs/art/preview/`；也可以指定檔案。需要 Node 22 與 Playwright。

**改圖的流程**：改 SVG 或 HTML → 轉檔 → 看 PNG → 再改。預覽圖進版本控制，這樣在 GitHub 上直接看得到。

## 2. 目前有的圖

| 圖 | 原稿 | 預覽 | 說明 |
|---|---|---|---|
| 緋夜城地圖 v1 | [`art/city-map.svg`](city-map.svg)（由 `tools/art/gen_city.py` 產生） | [`art/preview/city-map.png`](preview/city-map.png) | 八個區、海岸線與海灣（鏡灣、櫻堀、彈坑灣）、城牆以內整片的街道網、各區自己的街道（冠冕區放射、蜂巢密格、舊港碼頭、玻璃岸彎路、鏽帶地形線）、主幹道、地鐵兩線、輕軌、巴士、渡輪、地標、地下層入口。示意圖，非比例 |
| 地圖規模 v0 | [`art/map-scale.svg`](map-scale.svg)（由 `tools/art/gen_scale.py` 產生） | [`art/preview/map-scale.png`](preview/map-scale.png) | 一塊街區的格子樣本（蜂巢・天井市場，13×9）與八個區的 39 塊街區 |
| 街區結構 v0 | [`art/district-blocks.svg`](district-blocks.svg)（由 `tools/art/gen_maps.py` 產生） | [`art/preview/district-blocks.png`](preview/district-blocks.png) | 八個區各自的街區、橋接區、要地與出口 |
| 內海結構 v0 | [`art/cyberspace.svg`](cyberspace.svg)（同上） | [`art/preview/cyberspace.png`](preview/cyberspace.png) | 網路空間的七個分區、粉牆、現實的接點 |
| 樣式規劃 v0 | [`mockups/style-guide.html`](../mockups/style-guide.html) | [`art/preview/style-guide.png`](preview/style-guide.png) | 色彩、三條軌的量條、按鈕與標籤、紀錄、字、圖標風格（24 個樣本） |
| 勢力圖 v0 | [`art/factions.svg`](factions.svg) | [`art/preview/factions.png`](preview/factions.png) | 勢力之間的關係示意，對應 [FACTIONS](../world/FACTIONS.md) 的草稿 |
| 各區的街區圖 v0 | `art/street-<區>.svg` 八張：[蜂巢](street-hive.svg)、[四十二番街](street-banchi.svg)、[櫻町](street-sakuramachi.svg)、[冠冕區](street-crown.svg)、[舊港](street-oldport.svg)、[玻璃岸](street-glassshore.svg)、[鏽帶](street-rustbelt.svg)、[地下層](street-underlayer.svg)（由 `tools/art/gen_district_maps.py` 產生） | `art/preview/street-<區>.png`，例：[蜂巢](preview/street-hive.png) | 比街區結構圖細一級：每塊街區畫成 13 × 9 格，一條大街、兩條巷子與路口，六塊店面裡放 [SITES](../world/SITES.md) 第 2～9 節列的設施（配設施圖標，粗名是地標）；車站與地下層入口放在店面，往隔壁街區、要地、出口的畫成街道。位置照街區結構圖的欄與列，店面的位置是排版、不是定案 |
| 路線圖 v0 | [`art/transit-map.svg`](transit-map.svg)（由 `tools/art/gen_transit.py` 產生） | [`art/preview/transit-map.png`](preview/transit-map.png) | 車站介面用：地鐵紅線、櫻線、輕軌環線、外環巴士、渡輪，18 站，轉乘站與出站步行轉乘，下方是每條線的每站時間、班距、付錢與特性（[DISTRICTS](../world/DISTRICTS.md) 1.2.1 節）。外環巴士照城市地圖在精煉廠分兩支 |
| 義體部位圖 v0 | [`art/body-slots.svg`](body-slots.svg)（由 `tools/art/gen_body.py` 產生） | [`art/preview/body-slots.png`](preview/body-slots.png) | 中性的人體模型與九個部位的熱點、每個部位的槽與典型義體（[CYBERWARE](../gear/CYBERWARE.md) 第 1 節），左下角是背面的後頸（橋）。熱點的位置照[角色與義體](../mockups/character.html)的身體分頁，左右也照它（畫面的左邊是左） |

**可以操作的 Demo**（HTML，直接用瀏覽器打開；它們是三個戰場畫面的現行參考，[UI](UI.md) 照它們寫）：

| Demo | 檔案 | 內容 | 規則在哪 |
|---|---|---|---|
| 現實戰鬥 | [`mockups/combat-demo.html`](../mockups/combat-demo.html) | 四格對四格的站位、行動圓環、生命值與感載兩條量條 | [COMBAT_SYSTEM](../systems/COMBAT_SYSTEM.md) 第 10 節 |
| 內海戰鬥 | [`mockups/net-demo.html`](../mockups/net-demo.html) | 同一個站位版面，加上同步檔位與管理行動的按鈕 | [CYBERSPACE](../systems/CYBERSPACE.md) 第 6 節 |
| 輿論戰 | [`mockups/opinion-demo.html`](../mockups/opinion-demo.html) | 3×3 的棋盤、手牌、聲量與風向 | [OPINION](../systems/OPINION.md) 第 3、4、10 節 |
| 兩套皮 | [`mockups/style-board.html`](../mockups/style-board.html) | 現實與內海兩套皮並排 | 第 3 節 |
| 主畫面 | [`mockups/main-screen.html`](../mockups/main-screen.html) | 現實皮的主畫面（桌面三欄、手機版），含第 3.1 節的動態與第 4.2 節的小隊列 | [UI](UI.md) 第 3 節 |
| 委託 | [`mockups/commission.html`](../mockups/commission.html) | 接案、踩點、召集、副本四個分頁 | [UI](UI.md) 第 7 節 |
| 角色與義體 | [`mockups/character.html`](../mockups/character.html) | 角色卡與概要、身體、裝備、橋、成人五個分頁 | [UI](UI.md) 第 8 節 |
| 技能樹 | [`mockups/skill-tree.html`](../mockups/skill-tree.html) | 八棵樹（以槍手為例）與夜課 | [UI](UI.md) 8.4 節 |
| 頻道 | [`mockups/channel.html`](../mockups/channel.html) | 頻道的經營層：預算與額度、開一集與預覽、編制、集數、設備、事件 | [UI](UI.md) 6.2 節 |
| 成人場景 | [`mockups/adult-scene.html`](../mockups/adult-scene.html) | 參與者、部位與連接、體位、契合與主動權、行動列與預覽；`#gate` 是開場的確認框 | [UI](UI.md) 第 10 節 |
| 背包與日常 | [`mockups/daily.html`](../mockups/daily.html) | 背包、商店、關係、待處理事件、每週帳單 | [UI](UI.md) 3.3、3.7～3.10 節 |
| 媒體與事件 | [`mockups/overlays.html`](../mockups/overlays.html) | 直播面板、素材與剪片、戰敗事件、掃橋、打工 | [UI](UI.md) 3.11、3.12、4.1、6.3、6.4 節 |
| 據點與其他 | [`mockups/workshop.html`](../mockups/workshop.html) | 組裝、家園、名冊、契約、建角、城市地圖、指南 | [UI](UI.md) 3.6、3.13、第 9、11～14 節 |
| 原型 | [`mockups/index.html`](../mockups/index.html) | 所有示意頁合在一起，左邊切換 | — |
| 三種錢 | [`mockups/currency.html`](../mockups/currency.html) | 帳戶、現金晶片、人情在狀態列、談判、分帳、人情帳、商店的樣子 | [UI](UI.md) 3.5 節 |

![緋夜城地圖](preview/city-map.png)

## 3. 視覺方向

**現實與內海是兩套皮。** 同一套版面與元件，換配色與質感。

| | 現實 | 內海 |
|---|---|---|
| 一句話 | 深紫黑的底，粉只當訊號，介面可愛，像隔著終端機看城市 | 糖果偶像 × 賽博朋克 |
| 底色 | 深紫黑 | 糖粉 |
| 主體色 | 奶白、淡紫 | 薄荷青、奶白 |
| 輪廓 | 用底色切出的縫（形狀之間的間隔） | 粗的深藏青輪廓 |
| 粉 | **只當訊號**：每個元素只有一個重點是粉的，整個畫面的粉不超過一成 | 主色之一，可以大面積用 |
| 質感 | 很淡的格線、終端機的冷靜；可愛靠形狀，不靠顏色 | 貼紙感、網點與掃描線、錯位的色塊陰影 |

兩套共用的賽博朋克語言：
- **斜切一角**：面板與按鈕切掉一角。
- **錯位的色塊**：像印刷沒對準，小面積點綴。
- **條碼與型號的小字**。
- **霓虹的外暈**：只給重要的東西。

### 3.1 動態

動態只做氣氛，不擋操作；系統設定「減少動態」（`prefers-reduced-motion`）打開時全部關掉。

戰鬥與報告的動畫特效（命中、要害、倒下……）照樣品 `docs/mockups/fx-preview.html` 做（DECISIONS 2026-12-17）：引擎推「特效提示」（[AUDIO](AUDIO.md) 第 7 節；`Game.fx`），戰鬥依屬性 × 動作類型 × 結果、成人場景依動作類型、直播、檢定與錢、轉場分，和聲音同一個分類；哪一拍出哪一種是引擎的固定表，資料不另外指定特效。狀態的特效（上狀態、過載、倒下）也照同一個分類。

| 效果 | 哪一套皮 | 規格 |
|---|---|---|
| **面板邊框** | 現實 | 面板外框 2px，內層斜切一角、底色 86% 不透明，讓後面的心跳線透出來。左上與右下各一組 16px 的粉色 L 形角標，左上角標旁邊一排紫色短虛線（像型號刻字）。內海皮不加，保留它錯位的色塊陰影 |
| **呼吸燈** | 現實 | 邊框顏色在 `#45305C` 與 `#B0508A` 之間來回，一輪 3.6 秒；角標的透明度跟著在 0.45 與 1 之間 |
| **心跳線** | 兩套 | 畫面中間一條橫向的心電圖，高 360px，波形只有一個波峰、一個波谷，位置在中間偏右（約 60% 寬處）。平時是一條淡的底線（不透明度 0.16）。一跳：粉色的線 0.2 秒由左掃到右，掃過的地方停一下後在 1.4 秒內慢慢淡回底線。閒置時每 5 秒跳一次；按鍵盤時跳一次，兩跳之間至少隔 1 秒；滑鼠不觸發。現實皮用濾色疊在面板上 |
| **滑鼠移動** | 現實 | 游標後面留下 4px 的粉色與紫色像素點，向四周飄開、0.52 秒淡掉；偶爾一條薄荷色的短橫線像訊號錯位 |
| | 內海 | 游標後面冒出愛心與星星（深藏青描邊），往上飄、轉一點角度，0.72 秒淡掉 |
| **滑鼠點擊** | 現實 | 一個斜切角的粉色方框從點擊處放大淡出（0.46 秒），旁邊跳出一行薄荷色的等寬小字「ACK//0x＿＿＿＿」（0.7 秒），加三條錯位的短橫線 |
| | 內海 | 一個圓環放大，加十顆愛心與星星向外炸開（0.62 秒） |

**勢力徽記**（v1）：每個勢力用自己的風格，不套同一個框（套同一個框會彼此分不出來）；企業的標誌多半是單色或雙色，只有性質花俏的勢力才用多色；**徽記不用字**，唯一的例外是特攻姬的「夜露死苦」（暴走族的風格），圖要做成標誌（簡化、可以縮小、一眼認得），不是插圖。圖標規格（剪影、扁平、留縫）仍然適用。**二十九個都已畫好**：總覽 [`style/emblems-v1.svg`](style/emblems-v1.svg)（預覽 `preview/emblems-v1.png`），畫面引用 [`style/emblems-sprite.svg`](style/emblems-sprite.svg)（`em-勢力id`，viewBox 120），都由 `tools/art/gen_emblems_v1.py` 產生。各勢力的方向：

| 勢力 | 方向 | 色 |
|---|---|---|
| 緋櫻重工 | 戰國家紋：丸に櫻（樣本） | 單色・緋紅 |
| 星旗防務 | 軍事承包商的模板噴漆：星與 V 形，硬邊 | 單色・深藍 |
| 崑崙智造 | 玉璧，中間的孔裡是崑崙的雪山 | 雙色・玉綠與淺玉 |
| 蜜腺生技 | 藥廠的圓潤標誌：一滴蜜與六角分子 | 雙色・琥珀與白 |
| 夜鶯系統 | 粗硬的幾何標誌，兩片翼讀成 N（樣本） | 單色・薄荷青 |
| 萬華鏡 | 花俏：六重對稱的萬花筒（樣本） | 多色漸層 |
| 伊甸園 | 奢華的細線徽：蘋果與鑰匙孔 | 單色・金 |
| 黑泉能源 | 工業的粗塊標誌：油滴與泉 | 單色・黑底金字 |
| 天使急救 | 醫療的乾淨標誌：十字與一對翼 | 雙色・白與紅 |
| 織女電子 | 織女星：四芒星，一條絲線斜斜穿過 | 單色・薰衣草 |
| 貞網局 | 公文體的盾與眼 | 單色・鋼藍 |
| 甜心食品 | 花俏：桃子吉祥物 | 多色・粉嫩 |
| 蜜糖會 | 霓虹招牌的唇印 | 霓虹粉 |
| 胭脂堂 | 花牌的梅（樣本） | 緋、黑、白 |
| 無宿眾 | 扁而寬的黑漆斗笠（沿一道金色刻線，簷伸出圓牌外，頂結兩條紅飄帶往後飄），斗笠下只露一條分件的金屬面罩，縫裡兩點紅色眼芒（不畫臉的輪廓），背後長刀從左上伸出圓牌外、機械弓在右側（樣本） | 黑漆、金，一點紅 |
| 特攻姬 | 尖角的菱盾，金線框裡是毛筆字的「夜露死苦」（字形取自 Yuji Boku，OFL，轉成路徑） | 黑、金、白 |
| 野良 | 噴漆模板的貓與漆滴（樣本） | 單色・橘 |
| 牆語者 | 細線的秘儀符號 | 單色・暗紫 |
| 野薔薇 | 生鏽鐵板切出的薔薇 | 鏽紅 |
| 祭典組 | 花俏：狐面 | 紅白加金 |
| 女僕公會 | 公會的紋章：頭飾與茶杯 | 黑白 |
| 拆體客 | 廢料貼紙：螺栓、扳手與警示斜紋 | 灰與警示黃 |
| 同人眾 | 手繪的貼紙塗鴉：筆尖與本子 | 雙色・青與粉 |
| 親衛隊 | 花俏：應援團的愛心與螢光棒 | 多色・螢光 |
| 孤星連 | 警長星徽 | 單色・藍白 |
| 素體教 | 墨線的手掌與圓 | 白與紅 |
| 夜宴社 | 新月與一隻蝙蝠 | 兩種紅 |
| 市警 | 警徽盾 | 雙色・藏青與金 |
| 鎮溺隊 | 花俏：魔法少女的徽章 | 粉與白 |

舊的 v0 留在 [`style/emblems-v0.svg`](style/emblems-v0.svg) 當反例。

**三個 Demo 的風格**：`tools/art/restyle_demos.py` 在 Demo 的樣式後面插一段覆蓋層，不改 Demo 的程式；現實戰鬥與輿論戰用現實皮，內海戰鬥用內海皮。

**樣稿**：[`style/emblem-v0.svg`](style/emblem-v0.svg)（徽章）、[`style/icons-v0.svg`](style/icons-v0.svg)（同一組圖標的兩套配色），預覽在 `preview/`。

## 4. 顏色的語意

色票與代號在樣稿的 `:root` 裡。語意固定，不混用：

| 顏色 | 意思 |
|---|---|
| 紅 | 生命值（偏橘的紅）、肉體傷害、危險 |
| 粉 | 感載、沉溺（DNA 鏈）、神經、主要動作、粉蕾絲 |
| 青 | 海、冷的東西 |
| 金 | 行動點、錢、冠冕區與企業 |
| 薄荷 | RAM、網內、成功、地下層 |
| 紫 | 蜂巢、一般的強調 |
| 鏽橘 | 鏽帶、巴士、舊的東西 |

每個區有代表色（地圖上的那一組）。進入該區時，介面的強調色換成那個顏色——玩家不看地名也知道自己在哪。

錢的顏色：帳戶是淡紫（`#C9B8E8`），現金晶片是粉（`#F06AA0`，跟設定裡的晶片同色），人情是金（`#F2C14E`）。三種錢各有圖示，當作單位，數字前面不寫 C$（[UI](UI.md) 3.5 節）。

### 4.1 物品的等級色

物品（設計圖、零件、成品、義體、飾品、消耗品）的顏色由等級決定，用在物品的名字、格子的邊框與等級標上：

| 等級 | I | II | III | IV | V |
|---|---|---|---|---|---|
| 顏色 | 白 | 綠 | 藍 | 金 | 橘 |

- **非制式的獨特物品**（具名敵人、特殊任務與 V 級報酬給的獨特零件與義體，[ITEMS](../gear/ITEMS.md) 第 12、13 節）照它的等級上色，另外在格子右上角加一個**紫色小標**。
- 等級色只用在物品上，和第 4 節的顏色語意是兩套：金色的 IV 級物品不代表錢或企業。
- 現有的示意頁用的還是單色的等級標（白底黑字），之後照這張表換。

### 4.2 小隊列與量條

每個人一列，頭像在左：

```
[頭像]  名字 |∿∿∿∿∿|58                 職能
        ████████████████████▸
        ▨▨▨▨▨▨▨▨▸                  ▪ ▫ ▫
```

| 部分 | 規格 |
|---|---|
| **沉溺** | 放在名字旁邊，46×10px。一條粉色的單股 DNA：正弦的主鏈，每個波峰、波谷各掛一根短的鹼基線，一個週期 12px。到達的部分是亮粉、帶微光，1.1 秒往右流一個週期；沒到達的部分是同樣的圖案，不透明度 0.22，不會動。0 與上限兩端各一條 1px 的粉色細豎線。數值寫在右邊（等寬字、淡粉） |
| **生命** | 第二行，高 8px。偏橘的紅漸層（`#FF4A4A` → `#FF8A5C`） |
| **感載** | 第三行，高 8px。粉色細斜紋（`#F06AA0` 與 `#F58DBA` 交錯，120 度），帶粉色外暈；右邊是餘韻點數（三個小格，亮起的是粉色） |
| **右端的波浪** | 生命與感載沒有滿的時候，條的右端是一道直向的波浪：寬 5px，每 8px 高一個波，沿直向流動，生命 1.8 秒一個波、感載 1.4 秒。滿格時沒有波浪，右端是圓角 |
| **空槽** | 比面板亮一階的深紫（`#2E2339`），看得出滿格在哪裡 |

## 5. 圖標與標誌

- **剪影＋扁平化**：保留物件的辨識度與美感（手槍看得出是手槍），用大色塊填色，不用線條畫，也不是拿基本幾何拼湊。
- **3～4 色**：取自那一套皮的主色。
- **形狀之間有小間隔**：現實用底色切縫；內海用深藏青的粗輪廓加縫。
- **現實的圖標只有一個重點是粉的**（手槍的滑套線、麥克風的環、耳罩、鎖）。
- 每個圖標最多一個賽博朋克的點綴：斜切角、電路線、像素缺口或錯位色塊。
- 一份圖標原稿，用 CSS 變數（`--o` 輪廓或縫、`--a` 重點色、`--b`、`--c` 主體）換兩套皮，不畫兩次。
- 16px 要認得出來：一個主體、最多兩個細節。
- **標誌**是一枚貼紙徽章：貓耳終端機、愛心接頭、資料鰭、訊號波，加上「CYBERPUNK」橫幅與「PINK」膠囊。參考的是妄想天使那種風格，符號全部原創，不用它的翅膀、愛心頭盔與光環。
- 義體部位在第 2 層裡，勢力徽記見第 3 節，基本功、傷害類型、設施見 5.1 節。勢力徽記可以用勢力自己的顏色。
- **任務標記**（街區圖上的兩個圖示，[UI](UI.md) 3.1 節）：**開啟點**是朝上的三角加「!」，色用 `--ap`；**回報點**是圓加「?」，色用 `--b`。**緊急**（引擎標 `urgent`）時兩者都換成 `--danger`。同一格有多條線時，圖示右上掛一個小圓的**數字角標**。這兩個圖示是 **CSS 幾何形狀**（三角用 `clip-path`，圓用 `border-radius`），**不是 sprite**，不進 `icons-sprite.svg`，也不走第 1～3 層的規則；在右欄清單、牆報與圖例用同樣的形狀，只是縮小。

**物品圖標分三層**：

| 層 | 什麼時候用 | 圖標 |
|---|---|---|
| 1 | 完全未知的物品（沒鑑定、包著、看不出是什麼） | 一個立體方塊加問號 |
| 2 | 知道類型或部位，但還沒有自己的圖 | 那個部位或類型的通用圖標（例如「腦的義體」「手槍」「外套」「晶片零件」） |
| 3 | 每一件物品自己的圖標 | 照這一節的規格一件一件畫 |

- 第 3 層還沒畫到的物品退回第 2 層，所以第 2 層要先畫齊：義體部位、穿著 10 格、飾品、攜帶、十二種零件、設計圖、消耗品各一個。
- 圖標外面的格子照 4.1 節的等級色；獨特物品右上角的紫色小標疊在圖標上面。

**技能圖標**：九棵樹的每一個技能各一個，同一棵樹用同一組主色，招牌技能與終極技能可以多一個點綴。還沒畫的先用備用圖標：底框的形狀照樹的類（現實方、內海圓、社交菱、媒體星形、夜課心），中間是技能種類的符號（主動、被動、反應、姿態、預備、日常），右下角一個小徽記分出同一類的樹。

### 5.1 已經畫好的圖標與第 3 層的生成清單

- [第 1、2 層與技能的備用圖標](style/icons-l2.svg)（[預覽](preview/icons-l2.png)）：物品 53 個（含內海的七個：武器、防護、工具構裝，駭入程式、構裝體、專屬構裝、SKIN）、技能 54 個，由 `tools/art/gen_icons.py` 產生。畫面引用 [icons-sprite.svg](style/icons-sprite.svg) 裡的 `ic-<id>`。
- **基本功、傷害類型、設施**（同一張總覽的「基本功・傷害類型・設施」段，同一份 sprite）：基本功 18 個（`ic-bs_…`，[CORE_RULES](../systems/CORE_RULES.md) 第 2 節）、傷害類型 5 個（`ic-dmg_…`，[COMBAT_SYSTEM](../systems/COMBAT_SYSTEM.md) 第 5 節）、設施 50 個（`ic-fac_…`，0du 加了加油站、二手車行、改裝店、澡堂、劇場、賭場、警局、中間人店、公告板、招呼站、交易所、地標、工作場所、訓練場、工地、當鋪、蛤蠣店、女僕店、人偶店 19 個；設施類型到圖標的對照在 `ui/src/lib/facilityIcon.ts`，單一設施的 `icon` 欄可蓋掉；原 31 個：[TRADE](../systems/TRADE.md) 第 2 節的 17 種商店，加上從 [DOWNTIME](../systems/DOWNTIME.md) 第 4 節與 [SITES](../world/SITES.md) 的設施歸出來的 14 種：酒吧、潛艙店、旅館、住處、餐館、擂台、片場、修車廠、神社、地鐵站、渡輪碼頭、巴士站、地下層入口、橋接區）。向量原稿在 `tools/art/subjects/basics.py`；那裡的 `FACILITY_KEYWORDS` 把街區設施的名字對到設施圖標，街區圖用它。清單在 [glyphs.csv](icons/glyphs.csv)（`icon_manifest.py` 產生，會拿三份規則文件的表來對，對不上會印出來）。這三組是通用圖標，沒有第 3 層。
- ⚠ **渡口、群落、深海的專屬圖示待畫**（M6-ui-outside）：現在借用 `ic-fac_gate`、`ic-net_defense`、`ic-bs_negotiate`、`ic-bs_resolve`、`ic-cargo`。
- **一律置中**：產生器先用瀏覽器量每個圖標的幾何外框（存在 `style/icon-centers.json`），再把外框的中心對到 (100, 100)。技能的符號另外縮到 84 以內；心形底框的視覺中心比較低，符號往下放 6。改了圖形就跑一次 `python3 tools/art/gen_icons.py --measure`。
- **第 3 層已經畫好**（[總覽](../mockups/icons-l3.html)）：物品 1645 個（含構裝與 SKIN 132 個，左下角一個青色游標表示是網內的東西）、技能 280 個，由 `tools/art/gen_icons_l3.py` 產生，輸出 [icons-l3-sprite.svg](style/icons-l3-sprite.svg)，id 與下面兩份清單一致。這台機器沒有 GPU，所以沒用 ComfyUI，改成向量拼裝：
  - 主體圖庫在 `tools/art/subjects/`：武器與工具 39 種、服裝飾品與成人道具 68 種、義體零件與藥品 35 種、技能符號 226 種，一個主體畫一次。成人道具只畫物件，露骨的一律用愛心禮盒；夜課只用抽象符號。
  - 每件物品的配色先看名字裡的顏色字（黑、白、粉、櫻、金、銀……），再看牌子，都沒有就照名字固定挑一組；名字裡有櫻、蕾絲、心、星、月、蝶、貓、雪、火的，右下角加一個小花紋；IV 級加一顆星光、V 級兩顆；獨特物品背後一圈淡紫的光。
  - 技能放在樹的底框裡，右下角是樹的徽記，招牌技能頂上多一顆星。
  - 主體一樣的物品（例如同一系列的晶片）只靠配色、花紋與星光分開；要換成更獨特的圖，在 `subjects/wear.py` 的 `ITEM_SUBJECT` 或 `subjects/skills.py` 的 `SKILL_SUBJECT` 改對應，或加新的主體，再跑 `python3 tools/art/gen_icons_l3.py --measure`。
- **第 3 層的清單**：`python3 tools/art/icon_manifest.py` 從 ITEMS、SKILL_TREES、NIGHT_LESSONS 讀出每一筆，寫成 [items.csv](icons/items.csv)（物品）與 [skills.csv](icons/skills.csv)（技能與夜課）。每一列有名字、分類、等級、牌子、退回用的第 2 層圖標，以及一段英文提示詞。
- **提示詞**由這幾段組成：共同的風格句（扁平向量、粗剪影、3～4 色、深色粗輪廓與縫、單一物件置中、純色底、不要文字）、照中文名字推的主體、牌子的設計語言、照等級調的細節量（I 很簡單到 V 很精緻）、獨特物品加一圈淡紫的光，最後是現實皮的配色。夜課的技能只用抽象的符號，不畫人體。
- **負向提示詞**（全部共用）：`text, letters, watermark, signature, photo, realistic, 3d render, gradient background, multiple objects, cropped, blurry, noisy, nsfw, nudity, gore, blood`。
- **生圖之後**：去背、縮到 200×200 並把物件置中（留 16 的邊）、把顏色收斂到那一套皮的色票、輪廓壓成 `--o`；最後轉成向量放進 sprite，id 用清單的 `id`。
- 手改提示詞請寫在 `icons/overrides.csv`（同樣的欄位，只放要改的列）；重跑清單程式會蓋掉 items.csv 與 skills.csv。

## 6. 之後要畫的

- ~~物品圖標的精緻版~~：不做（使用者 2026-12-16：用 ComfyUI 不一定比較好）。向量拼裝的第 3 層就是正式版；5.1 節的提示詞清單保留，給玩家自己想換時用。

## 7. 預設美術的對照（0kl）

預設圖放在 `ui/public/art/`，登記表在 `ui/src/lib/defaultArt.ts`（靜態清單，不在執行時探測檔案，所以沒有圖的人與地點不會 404）。帶標誌的宣傳版放 `dev/art-src/cover/`，不進遊戲。

| 種類 | 位置 | 內容 | 規則 |
|---|---|---|---|
| 預設立繪 | `art/npc/<npc id>.webp`（1152×1536） | 121 位 NPC | 玩家自己生的圖一律優先；沒有玩家的圖、而且這個人在清單裡，立繪框與小頭像顯示預設圖；不在清單裡的人照舊顯示向量剪影（立繪框）或名字第一個字（小頭像）。「生成」照舊可以按。主角沒有預設圖。`npc_arashi`（嵐）的圖來源檔名是 `npc_ran` |
| 地點背景 | `art/bg/bg_<名字>.webp`（2560×1440，33 張） | 見下 | 主畫面、子網、牆外與地點畫面鋪在最底下，用主題底色的漸層壓暗，面板略微透出；不影響文字對比。專屬圖優先於區的預設 |
| 首頁 | `art/cover/` | 橫：`cover_title_main` 與 `cover_pc_{maimai,shiori,yuzu}.clean`；直：`cover_mb_{akari,jo,mashiro}.clean` | 每次打開隨機挑一張；寬 < 高用直的一組。都是不帶標誌的版本（首頁自己有標題字） |

**地點背景怎麼對**（由專屬到預設）：

1. 在中間人的店裡（設施的 npc）：阿蓮雜貨 `shop_lian`、半夢 `shop_hanmu`（夢露）、白手套 `shop_white_gloves`（千早）、久我的長椅 `shop_kuga_bench`、海棠樓 `shop_haitang_1f`（3F 帳房 `shop_haitang_3f`）、製作人的別墅 `shop_vivian_villa`、瑪拉的卡車 `shop_mara_truck`、探員的書店 `shop_eliza_books`。
2. 街區有專屬圖：天井市場 `hive_atrium`；千本通、社宅群、神社坡 `sakura_alley`；內海的大街三塊 `net_avenue`、樂園島三塊 `net_isle`、暗礁兩塊 `net_reef`、企業環礁九家前台 `net_atoll`。
3. 橋與查不到的：`city_panorama`（搭車時也用它）。
4. 區的預設：蜂巢 `hive_exterior`、四十二番街 `banchi_street`、櫻町 `sakura_avenue`、冠冕區 `crown_towers`、舊港 `oldport_containers`、玻璃岸 `glassshore_cliff`、鏽帶 `rustbelt_refinery`、地下層 `under_platform`、內海 `net_harbor`。
5. 要地與任務區域：精煉廠 `rustbelt_refinery`、水下殘骸 `net_wreck`、貨櫃迷宮 `oldport_containers`，其餘用所在區的預設。
6. 子網（依種類）：企業環礁 `net_atoll`、深海 `lightless_sea`、迷宮館 `net_isle`、暗礁 `net_reef`、一般 `net_harbor`、沉船帶 `net_wreck`。牆外的群落：門町 `colony_mon`、湯屋街 `colony_yuya`、標本館 `colony_specimen`、後台 `colony_backstage`、無燈海 `lightless_sea`、渡口 `wall_ferry`；過礁 `net_reef`、海域 `lightless_sea`；牆外其他 `net_wall`。
