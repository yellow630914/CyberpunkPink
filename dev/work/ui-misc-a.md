# ui-misc-a：畫面雜項批 A（0go、0gr、0gq ④⑤⑦⑧、0fd）

- 做的人：cpp-ui（2026-12-11）。不變式 3047～3052（dev/invariants.md）。
- 來源：測試 session 報告 `dev/reports/0s-verify/0gd.md`、`0gf-0gh.md`、`0ft-0fu-0ew.md`、`dev/reports/0s-feature/create-save.md`、`commission-combat.md`、`net-event-free.md`（都在 `origin/claude/0s-real-ai`）。
- 沒有動 `ui/src/stores/engine.ts`。資料改了，pack.json 要總指揮重建（見最後一節「資料與重建」）。

## 已做

### 0go-1 店名「星旗零件的黑市」→「星旗零件」
- 根因：0gd 把這間改成槍店，但店名還是原本依名字寫的「黑市」，店頭卻寫「槍店（收現金）」。
- 修法：`docs/content/LAYOUTS.md` 2.4 的 F7、`docs/world/SITES.md` 第 70 行（連同 16.1 槍店列的「星旗零件黑市」）、`docs/content/QUESTS.md` 第 690 行、`tools/import/dict/facility_names.json` 的三個鍵。QUESTS 只動 690 行那一處（0gi 的 3c 沒碰）。
- 測試：`engine/tests/features/0fu-no-weapon-hint.test.ts` 改成名單有「星旗零件」、沒有名字帶「黑市」的店。這一條要等 pack.json 重建後才會綠（現在的 pack.json 還是舊名，跑會紅）。
- 不變式：見 3047～3052

### 0go-2、0gr（進店右欄寫「沒有可以用的服務」、「附近沒有人」）
- 根因：人在店裡時買賣都在顧店的人身上（右欄「附近的人」），「這裡」這一格本來就沒項目，可是文字照舊寫「這個設施沒有可以用的服務」，站到店員旁也一樣。
- 修法：`MainScreen.vue` 新增 `roomNote`：在店裡時用引擎的 `counterOf`（`e.people.counter()`）；相鄰寫「某某就在旁邊：買賣、進店都在上面『附近的人』點他」，太遠寫引擎的 `counter.reason` 加櫃台在哪。
- 沒做的一半：店內地圖大半是黑的（迷霧），櫃台在暗角。視野是 `features/explore/sight.ts`，0ew-2 正在改，屬他們的範圍。見「沒做」。
- 測試：原始碼層面的斷言（`data-here-empty` 的字改由 roomNote 供）；實際畫面在瀏覽器驗。

### 0go-4 購物車露出物品代號
- 根因：`ShopDialog.vue` 的 `nameOf` 只查貨架、收購、內容的 `item`；槍是 `blueprint`，優惠那一列也不在貨架裡，查不到就退回 id。
- 修法：先查貨架、收購、今天的優惠（引擎給的 name），最後用 `itemName(contentName, id)`（item、part、blueprint 都試）。
- 測試：`ui/tests/fix/0go-ui-misc-a.test.ts`（原始碼斷言；實際購物車在瀏覽器驗）。

### 0go-6 背包價錢與按鈕
- 根因：成品詳情的「價錢」用帳戶圖示，但那是目錄價，既不是現金也不是帳戶，也不等於買的時候的實付（優惠 112、目錄 117）；已裝上的東西按鈕還是「裝上」。
- 修法：欄位改叫「參考價」、不放錢包圖示、說明寫買賣各看店價與優惠；用引擎的 `gearOf`（worn、carry、acc 的格子對到這件）判斷帶著，按鈕改「卸下（主武器）」，走引擎的 `unequip`，灰掉原因用引擎的 `unequipBlock`。灰掉的原因另外直接寫在按鈕上方（`data-equip-why`），手機看得到。
- 測試：`ui/tests/fix/0go-ui-misc-a.test.ts` 第一組（裝上前後的按鈕字、`data-worn`、價錢欄沒有 svg）。
- 不變式：見 3047～3052

### 0go-9 滿血用急救凝膠沒提示
- 根因：`features/combat/ops.ts` 的 `heal` 效果呼叫 `run.heal`，一點也沒回就什麼都不寫。
- 修法：回 0（生命本來就滿）而且想回的量大於 0 時寫「生命已經是滿的，沒有回復」；有回的照舊由 `run.heal` 寫「生命 +N」。
- 測試：`engine/tests/features/0el-consumable-use.test.ts` 新增一條（滿血、受傷各一次）。
- 不變式：見 3047～3052

### 0go-10 打烊原因只在滑鼠停上去才看得到
- 根因：`HereOptions.vue` 只把原因放在 `title`。
- 修法：灰掉的選項把自己的原因直接寫在按鈕裡（`data-opt-why`）；判定中的暫時原因不重複寫（行動列已有）。
- 測試：`ui/tests/fix/0go-ui-misc-a.test.ts`。

### 0gr-1 營業時間「黃金時段～深夜」沒寫幾點
- 根因：`hoursText` 只有時段名；時段的鐘點在時間規則（`k.timeRules.dawnHour`）裡，沒帶進文字。
- 修法：`features/world/model.ts` 的 `hoursText(h, rules?)`，給了規則就在時段名後面括號寫鐘點（「黃金時段～深夜（19:00～03:00）」，不連續的各寫各的）；`world/index.ts`、`world/room.ts` 的呼叫都傳 `k.timeRules`。不傳時是原本的字（純函式的舊測試不動）。
- 測試：`engine/tests/features/0go-ui-misc-a.test.ts`；原本寫死營業時間字串的 `0r-2-enter`、`M2-world`、`0r-5-data`、`ui/tests/world/0r-4-ui` 照新字更新。
- 備註：洗錢攤帳單另寫「20:00～5:00」是洗錢功能自己的字，這張單沒動。
- 設計書待同步：SITES 16.6「營業時段的字」加一句鐘點（暫定）。
- 不變式：見 3047～3052

### 0gr-3 家園升級的圖示
- 根因：升級按鈕是粉紅底，裡面的小現金圖示（粉紅）看不見；「先扣帳戶…」只有 title。
- 修法：按鈕只寫「升級（N 級）・費用・N 天」；按鈕下面多一行直接寫「升級費 N：先扣帳戶〔圖示〕，帳戶不夠才扣現金晶片〔圖示〕」，圖示 16px。
- 測試：原本 `M5-ui-home` 的升級按鈕測試仍過；字在 `data-upgrade-pay`。

### 0gr-5 地圖圓點蓋住區名
- 根因：圓點置中在 `map_x, map_y`，區名畫在底圖那一點的正下方。
- 修法：圓點往上提到區名上方（CSS margin）。區按鈕那一排本來就保證手機可選。

### 0gr 車站名「番街下城」少了「四十二」
- 根因：站名資料就是「番街上城／中城／下城」。
- 修法：`docs/world/DISTRICTS.md` 95、97、123、125 行、`docs/content/LAYOUTS.md` 四處設施名、`SITES.md` 109 行、`facility_names.json` 八個鍵、`tools/import/tests/test_slice_a.py` 兩處，全改「四十二番街上城／中城／下城」。`python -m unittest tests.test_slice_a` 過。
- 要重建 pack.json 才生效。

### 0gr-6 洗錢視窗上半是空的商店
- 修法：`ShopDialog.vue` 的 `launderOnly`：洗錢攤沒有貨架、沒有優惠、玩家也沒有能賣給它的東西時，只顯示洗錢（`data-launder-only`）。判斷的資料都是引擎的 shopView。

### 0gr-7 開局「封鎖（剩 22 小時）」沒說原因
- 修法：`DistrictStateTags.vue` 在標籤後面直接寫「這一次的原因（`why`）」，沒有就寫這種狀態的那一句（`text`），都是引擎的 `districtStateView`；主畫面、城市地圖、商店共用。
- 測試：`ui/tests/fix/0go-ui-misc-a.test.ts`。
- 注意：開局那個封鎖如果資料沒有 `why`，只會顯示這種狀態的通用一句；要寫具體原因得資料補（見「給總指揮」）。

### 0gq-④ 空手開局，夥伴的槍在主角背包可裝備、三處說法不一
- 根因：夥伴的裝備也記在共用的 `state.inventory` 裡，引擎的 `planEquip` 沒檢查這一件是不是別人正帶著，所以主角可以「裝上」同一把；建角說空手、裝備頁說「背包裡有武器」、戰鬥說「到槍店買」三處各看各的。
- 修法：
  - 引擎 `features/gear/equip.ts`：成品（uid）已被別的角色帶著或穿著時擋下，原因「某某現在在小麥身上，要先請他卸下。」。
  - UI `weaponHint` 多一個 `canEquip`（引擎的 `equipBlock` 是不是 null）：背包裡的武器主角帶不了，就算沒有，提示說「手上沒有武器…到槍店買」，不再叫人「選一個攜帶格帶上」。
  - 背包把不能裝的原因直接寫出來（同 0go-6 的 `data-equip-why`）。
  - 「收現金的二手武器攤最方便」這句寫死的店名拿掉（改成只說要找收現金的店；店名由建角的引擎句 `weaponShopLine` 給）。
- 測試：`engine/tests/features/0go-ui-misc-a.test.ts`（夥伴帶著 g1：主角擋下、另一把能帶、夥伴自己能帶）；`ui/tests/fix/0go-ui-misc-a.test.ts`（`weaponHint`）。
- 不變式：見 3047～3052

### 0gq-⑤ 委託中回主畫面寫「現在不在街區上。」
- 根因：委託進行中人在副本的地圖上，`e.world.grid()` 是 null，主畫面落到最後那句通用字。
- 修法：`MainScreen.vue` 用引擎的 `commission.view()`：有就寫「委託『名稱』進行中（第 N 階段）：街區圖先收起來，要做事到委託頁」加「回到委託」按鈕；都沒有才寫「現在沒有街區圖可以看（人不在任何街區上）」。
- 測試：`ui/tests/fix/0go-ui-misc-a.test.ts`（原始碼斷言；實際畫面在瀏覽器驗）。

### 0gq-⑦ 「小心後面！。」多一個句號
- 根因：`features/abilities/reactions.ts`（兩處）與 `battle.ts` 把技能名後面一律補「。」，技能名自己已經有「！」。
- 修法：`format.ts` 新增 `withStop`，名稱已以。！？結尾就不補。
- 測試：`engine/tests/features/0go-ui-misc-a.test.ts`。
- 另外：資料裡 `engine/data/rules/abilities.json` 有 23 筆技能說明是「名稱！。內海：…」（例：「我還可以！。內海：…」「我來擋！。…」），是匯入器把名稱接說明時補的句號，屬資料；見「給總指揮」。

### 0gq-⑧ 建角第 10 步空手提示寫「這一步挑」
- 根因：第 9、10 步共用同一句，句子寫「可以在這一步挑一把」。
- 修法：`features/gear/weaponHint.ts` 改「要挑的話在第 9 步（錢與裝備）選一把」。蜂巢只寫夜市碼頭那一點：句子是資料驅動的（0gd／0gh 後有四間槍店），重建 pack.json 之後句子就列四間；UI 裡寫死店名的地方已拿掉。
- 測試：`engine/tests/features/0go-ui-misc-a.test.ts`。

### 0fd 的其中幾項
- **K11 路線寫「現實・back_s1」、分支「stash_found」**：`trackChose` 查不到分支名時只寫面；`RunTab` 把看過的分支名記下來（做完的階段不在現在的清單裡），連動名查內容的 `commission_link`。測試：`ui/tests/fix/0go-ui-misc-a.test.ts`。
- **讀檔後視窗不關**：使用者 2026-12-11 裁決成功就關。`SaveDialog.vue` 的 `landed()` 一律 `closeAll()`，在標題畫面再導頁；失敗視窗留著顯示原因。`FIX-ui-1`（0l）的期待已改。
- **標題「N 個存檔」沒算快速存檔（K25）**：存檔數 = 手動格 + 快速存檔；自動 = 自動格 + 最近一局。
- **世界頁「載入報告：規則包 548 筆…」**：只在有問題時才顯示。
- **快速開始角色卡灰掉寫「還沒有做」**：卡片沒拿掉（2026-11-25 使用者決定留著灰掉），只把字改成玩家看得懂的「預設角色之後才會提供：現在請按『基本資料』，自己建一個角色」。要不要整區藏起來是設計決定，見「給總指揮」。
- **第 6、9 步右欄「目前的角色」不見**：寬版這幾步原本整個藏起來；改成縮窄（260px）留著，窄螢幕疊到下面。
- **擲骰「+ -1」（S4）**：`LogView.vue` 負加值寫成「− 1」。
- **潛入後自由行動框被擠窄（S2）**：行動列的格線改成輸入框至少 280px、按鈕列太長就換行。

## 沒做（與原因）

| 項目 | 原因 |
|---|---|
| 0go-3 城市地圖東側不列店與營業時間 | 要引擎新查詢（每個街區有哪些店、時間字），得改 `ui/src/stores/engine.ts`。依指示先停下回報。UI 端可以用的資料：`e.world.entry('block', id).facilities` 與設施種類的 hours，但營業時間的字要用 `hoursText(…, k.timeRules)`，store 沒有給 kernel。建議在 store 的 `world` 加 `blockPlaces(blockId)`（名字、種類、時間字、現在開不開），城市地圖右欄列出。 |
| 0go-5 槍店貨多是 III 級衣服 | 資料與規格（`shop_type` 的 catalog、各店的固定貨與分類）問題，不是畫面。交 cpp-data 與使用者決定。 |
| 0go-8 戰鬥結算的地點寫阿蓮雜貨 | 結算標題用的是報告的 `location`，委託副本裡報告帶的是接案時的地點，屬 `features/commission`（0ew）的報告資料。要由 commission 在副本中的報告寫副本地點。 |
| 0go／0gr 進店大半黑、櫃台在暗角 | 視野（`features/explore/sight.ts`）在 0ew-2 手上，小房間可考慮「進店就全看見」。 |
| 0gq-⑦ 遭遇沒交代前因 | 走進遭遇直接開戰沒有交代敵人是誰、為什麼打，是 commission／explore 開戰前的報告句，屬 0ew。這張單只修了句號。 |
| 0fd workwear 1／street 1／find_family／get_known | 建角代號 0gp 在處理，指示明說不做。 |
| 0fd「沒有橋」生命軌跡仍寫橋出過事 | 引擎的生命軌跡（creation）規則；交 cpp-feature／architect。 |
| 0fd 地下層住處前後不一、櫻町給男娘水手服 | 資料（出身的起始住處、白給衣物）；交 cpp-data。 |
| 0fd K11「得到 unreg_part ×1」 | 摘要來自核心 `ContentRegistry.stackName`（L2，只有 architect 能改）：`unreg_part`（常數 `UNREG_STACK_ID`）要特判成「未登錄零件」。 |
| 0fd S1 成人場景標題被蓋、S3 說話視窗不捲到最新、S5 日誌地點沒更新、S7 桃子屋沒事做、S9 共同記憶全標重要與樹的字、S10 錯字 | 沒做：S5 是報告的 location（引擎）、S7 資料、S10 是 AI 輸出；S1／S3／S9 要在瀏覽器裡對照才好修，這張單沒有瀏覽器。 |
| 0fd S6 日誌標籤「套用 完成」「不寫正文」「併進上一條」 | 這是文字狀態的設計（`LogView` 的狀態標籤），改不改是設計決定。 |
| 0fd S8 ≡ 選單像開發者頁面 | 使用者決定的事（`entry.ts` 的 0ap U20 已把 dev 頁收在開發模式），這張單沒動。 |
| 0fd W21 | 找不到對應的報告段落，沒做。 |

## 給總指揮

1. **重建 pack.json**（`python3 tools/import/build_all.py`）：這張單改了 LAYOUTS（F7 店名、四個車站設施名）、SITES、QUESTS 690、DISTRICTS（站名）、`facility_names.json`。重建後要重跑：`engine/tests/features/0fu-no-weapon-hint.test.ts`（現在會紅一條，原因是 pack.json 還是舊名）、`tools/import/tests`。
2. 要不要把 0fd 的「快速開始」整區藏起來（現在只改字）。
3. 開局四十二番街封鎖若是開局資料給的，建議補 `why`（一句具體原因），畫面已經會顯示。
4. 資料：`abilities.json` 23 筆「名稱！。…」的句號（匯入器接名稱與說明時補的）。
5. 給 cpp-architect：`ContentRegistry.stackName` 對 `unreg_part` 回「未登錄零件」。
6. 設計書待同步：SITES 16.6 的營業時段字加鐘點；`equip` 的「別人帶著的成品不能拿」（EQUIPMENT 第 2 節）。

## 資料與重建

- 改的資料檔：`docs/content/LAYOUTS.md`、`docs/world/SITES.md`、`docs/content/QUESTS.md`（只 690 行）、`docs/world/DISTRICTS.md`、`tools/import/dict/facility_names.json`、`tools/import/tests/test_slice_a.py`。
- 我沒有重建 pack.json。

## 驗證

- `npx vue-tsc --noEmit`（ui）：0 個錯。
- `npm run -s layers`（engine）：過。
- `python3 tools/docs/check.py`：0 個問題。
- engine：`0go-ui-misc-a`（新）、`0el-consumable-use`、`0r-2-enter`、`M2-world`、`0r-5-data`、`0fp-move-facility`、`0fp-free-action-consistency`、gear 相關七個檔：過；`0fu-no-weapon-hint` 紅 1（等 pack.json 重建）。
- ui：`tests/fix/0go-ui-misc-a`（新）、`tests/world/0r-4-ui`：過；更大的子集（gear/home/world/fix/creation/commission/formal/gaps/flow，67 檔 819 測試）跑完有 5 紅，皆是我的改動撞到舊測試，已處理：M4 快速開始文字（測試改新字）、0bc 的 `.act` 欄寬（我的 auto-fit 改動已還原）、FIX-ui-1 讀檔（已還原）、M5 scan 兩項（CityMap 白名單更新成 `margin: -36px 0 0 -13px`）。處理後這五個檔再跑全過。engine 的 whitebox/boundary/M1 子集唯一紅是 `ai-tasks-2.5-effects.boundary` B034（32 秒，高負載逾時，與本批無關）。

## 給測試 session 的確切步驟（一局走完）

前提：重建 pack.json 之後的版本；一般建議組合開局（蜂巢），再開一局空手開局（`BP_NO_SUGGEST=1`）。AI 開不開都行（只看字）。

1. **標題**：存一格、快速存一次；回標題看「讀檔」那顆寫「N 個存檔、M 個自動存檔」：N 要含快速存檔。
2. **開新局**：世界頁沒有「載入報告：…筆」那一行；快速開始卡的灰字是「預設角色之後才會提供…」。
3. **建角（空手那局）**：第 6、9 步右欄「目前的角色」在（窄一點）；第 9 步與第 10 步的空手提示寫「要挑的話在第 9 步（錢與裝備）選一把」，且列出四間槍店。
4. **開局**：城市地圖（M）看「四十二番街」：封鎖的標籤旁有一句說明；圓點在區名上方、不蓋字；手機寬 390 也看。
5. **背包／裝備（空手那局）**：背包點夥伴的那兩把槍：「裝上」是灰的、按鈕上方寫「…現在在小麥身上，要先請他卸下」；角色→裝備頁的提示寫「手上沒有武器…到槍店買一把」，不是「背包裡有武器」。
6. **去蜂巢東側**：地圖提示、地點標題、店視窗標題都是「星旗零件」；進店走到櫃台旁前，右欄寫「店員就在旁邊／要站到某某旁邊才行」，不是「這個設施沒有可以用的服務」。把時間拖到打烊（03:00 後）站到門口：「進去」下面直接寫「現在沒有開。營業時間：上午～深夜（08:00…）」之類（含鐘點），不必滑鼠停上去。
7. **買一把槍**：優惠那把放進車，購物車那行是中文槍名，不是 wpn_ 開頭；結帳、到背包：價錢欄叫「參考價」、沒有帳戶圖示；按「裝上」後同一顆鈕變「卸下（主武器）」。
8. **熔爐軍火檯／洗錢攤**（舊港，晚上）：白天按 E 的原因含鐘點（19:00～03:00）；洗錢攤開出來只有洗錢，沒有空的商店。
9. **四十二番街下城**：叫計程車的按鈕寫「四十二番街下城站」。
10. **家園**：升級按鈕不含圖示，底下一行寫「先扣帳戶、不夠才扣現金晶片」，圖示看得到。
11. **接案進委託**：選第 1 段事件走完回主畫面：左邊寫「委託『…』進行中（第 N 階段）…」加「回到委託」，不再寫「現在不在街區上」；委託路線列「你：現實・某某」只有中文，沒有 back_s1、assault、stash_found。
12. **戰鬥**：快取格放急救凝膠，滿血時對自己用：紀錄有「生命已經是滿的，沒有回復」；有隊友掩護的技能「小心後面！」紀錄是「小心後面！」不是「小心後面！。」。擲骰明細：有負加值時寫「− 1」。
13. **存讀檔**：遊戲中開存讀檔，按某一格「讀取」：成功時視窗自己關掉、留在遊戲畫面；再按一個空格「讀取」：視窗不關，顯示失敗原因。
14. **潛入後**（西棟潛艙店）：主畫面自由行動輸入框不被擠成幾個字（按鈕換行）。
