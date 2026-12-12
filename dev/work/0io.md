# 0io：0in A 半留給畫面接的

來源：dev/待修清單.md 0io、dev/work/0in-a.md 第 4 節、docs/log/DECISIONS.md 2026-12-12 九項。做的人：cpp-ui（兼 cpp-feature）。不提交；總指揮驗證後提交。
工單檔原本不存在，依總指揮的任務文字與待修清單那一列做。

## 1. 各項做法

| 項 | 做法 | 檔案 |
|---|---|---|
| 居民之門名單可點 | 名單每位是按鈕，點了用引擎的最短路走到門邊（同一張圖；別張圖提示）；站在門前時顯示引擎在這一格列的灰掉的「敲門」原因（here.uses 的 block）。DATA.md 與 UI.md「只在條件成立時列」改成灰掉並寫原因 | OutsideScreen.vue、DATA.md、UI.md |
| 背包成品效果 | ItemInfo 多收 `stack`；crafted 且給了 stack 時，特性與零件數值效果用 `eng.craft.detail(stack)` 的成品資料算（零件換過也對）；沒給 stack 的成品（商店報價）照舊不列 | ItemInfo.vue、BagDialog.vue |
| 品質中文名 | BodyTab 的品質標籤用 `QUALITY_NAME[sel.quality]` | BodyTab.vue |
| 點路人 | store 加 `people.passers`（byState，引擎 passersHere）；`lib/peopleView.passerLine` 整理一句（名字、doing）；主畫面與網內頁點到只有路人的格子都說一句 | engine.ts、peopleView.ts、MainScreen.vue、SubnetScreen.vue |
| 戰鬥僵持提示行 | tag `stall` 那一行加 `stall` 樣式（警示色、底色、左邊線），紀錄裡一眼看得到 | useBattle.ts、battle.css |
| 戰鬥頁標題 | 地點沒有或就叫「現實戰鬥」時只寫一次，不再「現實戰鬥：現實戰鬥」 | CombatScreen.vue |
| 網內店構裝角標 | 構裝與 SKIN 不在物品表，格子等級原本退成 I；改用貨架那一列引擎給的 grade（優惠與貨架） | ShopDialog.vue |
| 牆報廣場在地圖上 | 見 3 待決定：格子圖本來就畫（facility 圖示 ic-fac_board），只是 (1,1) 離入口 (6,0) 超出視野 5，沒走近前蓋霧 | （沒改） |
| 只是地標的設施 | 沒有項目時：設施說明（w.facility.desc）優先；種類是 landmark 寫「這裡只是地標：名字。」；其餘照舊 | MainScreen.vue |
| 兌換窗口 | launder 據點 `exchange: true` 的標題、說明、方向標籤、按鈕、提示與失敗字寫「兌換」，真正的洗錢據點照舊 | ShopLaunder.vue |
| 走路摘要監視器格數 | Walk 多 `camTrip`（這一趟在這一區走了幾格與警戒）；摘要那一句 `camText` 用它，不接上一趟；警戒原因記錄 alert_log 的合併不變。SITES.md 補一句 | engine explore/walk.ts、SITES.md |

## 2. 對 engine.ts 的改動（本單唯一改的人）

- import 加 `passersHere`（from features/npcs）。
- `people` 區加 `passers: byState(() => passersHere(game.k, game.state, { people: peopleNow() }))`（緊接 `nearby`）。

## 3. 不變式（待編號）

- （3274）走路摘要的監視器格數只算這一趟：下一趟接著走同一區，摘要寫 1 格，警戒記錄仍合成一筆（engine/tests/features/0ew-8-whitebox.test.ts）。
- （3275）畫面接線（ui/tests/fix/0io.test.ts）：居民之門名單可點並寫敲門原因；成品效果用 stack；品質中文名；passers 與 passerLine；戰鬥僵持行樣式；戰鬥頁標題不重複；網內店構裝角標照 grade；兌換窗口寫兌換；地標寫「這裡只是地標」。

## 4. 待決定

- 入港廣場牆報廣場「畫出來」：地圖已畫，只是視野（sight 5）外蓋霧。要不要讓網內公開街區（net_zone 區）一進來就全開（引擎 seen 初始化，屬核心或 world 的規則）還是維持走近才看到？沒決定前沒改。
- 還有一處舊測試改字：ui/tests/commission/0i8-a-ui.test.ts（標題運算式改名）、ui/tests/fix/0in-b.test.ts（路人檢查改認 passerLine）。
