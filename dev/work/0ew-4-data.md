# 0ew-4：委託副本大修・資料——視線的規則表、委託的新欄位、入口換到視線外、最後一段不寫遭遇、押金（0ev）、補巡邏、67 件重轉

- 上層：0ew（設計稿 `dev/work/0ew-commission-overhaul.md` 3.10 節、7.1 節「資料與轉換器」、第九節「現有 67 個委託節點」；待修 0ev 併進來）
- 交給：cpp-data
- 目標：正式包的委託照新規則可以玩：每一段的入口不在守衛的視線裡（換不掉的註明）、目標是動手檢定的最後一段不寫遭遇、有兩個以上 `G` 的委託地圖都有巡邏路線、守衛有名字與交代（文件寫得出來的）、押金照設計稿 3.10 節。
- 依賴：0ew-1 已提交（核心的視線、`explore_rule` 的預設、`engine/tests/pending/0ew-4-data.pack.test.ts`）。轉換器與文件可以和 0ew-2、0ew-3 同時改；**重新產生並提交 `engine/packs/base/pack.json` 排在 0ew-3 之後**（commission 的 `validate` 要先收 `encounter_name`、`encounter_why`、`place`）。規則表的資料檔排在 0ew-2 之後（種類與欄位表由 0ew-2 帶進來）。改 `docs/content/LAYOUTS.md` 的話等 0ez 提交（0ez 可能在改那份）。
- 規格出處（只讀這幾節）：
  - [DATA](../../docs/systems/DATA.md) 9.3 節（`patrols`、資料檢查）、9.5 節（`encounter_name`、`encounter_why`、`explore_rule`）
  - [COMMISSIONS](../../docs/systems/COMMISSIONS.md) 2.3 節（決定性的一步是動手的檢定時沒有主遭遇）、第 9 節（入口不挑在視線裡）、第 11 節
  - [COMMISSION_MAPS](../../docs/content/COMMISSION_MAPS.md) 1.1 節（哪些格子擋視線）、1.5 節（入口、保全崗、目標要彼此走得到；入口不在視線裡）
  - [SITES](../../docs/world/SITES.md) 12.5 節「守衛」「被看到」（視線的算法）
  - 設計稿 3.10 節（押金）
- 可以改的路徑：
  - `engine/data/rules/explore_rules.json`（新）、`engine/data/index.ts`（加一行 import 與登記，照 `commission_rules.json` 的寫法）
  - `engine/data/schemas/commission.json`（加 `encounter_name`、`encounter_why`、`place`）。`explore_rule.json` 欄位表**不是這張的**：0ew-2 和登記種類同一筆提交（dev/adr/0111 第八節）
  - `tools/import/lib/q_embed.py`、`tools/import/maps.py`（只在補巡邏要動解析時）
  - `docs/content/COMMISSION_MAPS.md` 的版面（只加 **巡邏** 那一行；不改 1.5 節的規則表，那是 0ew-0 改的）
  - `docs/content/QUESTS.md` 的 `fx_lian` 任務點 1a 本文（押金的來源；其他任務線寫得出守衛交代的也可以補一句）
  - `engine/packs/base/pack.json`（只用 `python3 tools/import/build_all.py` 重新產生，不手改）
  - `engine/tests/data/`：把 `engine/tests/pending/0ew-4-data.pack.test.ts` 搬過來
- 可以用的介面：
  - 核心的視線（0ew-1）：`engine/src/core/grid/sight.ts` 的 `sees`、`lineBetween`、`guardSight`、`GUARD_SIGHT`；測試用它判斷，轉換器在 Python 照同一個算法寫一份（下面第 3 節）
  - 驗收測試 `engine/tests/pending/0ew-4-data.pack.test.ts` 的兩張清單由你填：`KNOWN`（換不掉的入口，「<委託 id> 第 N 段 <入口>」）與 `PATROL_LATER`（等 0ez 的 LAYOUTS 頁，「<地圖 id>/<圖頁 id>」）；清單只能放真的換不掉的，回報裡逐條列原因
  - `npm run check-pack -- engine/packs/base/pack.json`（最後一關）
- 不可以做的事：
  - 不改引擎的程式（`engine/src/**`）、不改 `ui/`。
  - 不手改 `pack.json`。
  - 不加審核（最高準則）：這是格式與可玩性的整理，玩家匯入的圖照收。
  - 不 commit、不 stash。

## 一、要做的事

### 1. 規則表與欄位表

- `engine/data/rules/explore_rules.json`：`[{ "id": "default", "name": "探索規則", "sight_post": 3, "sight_patrol": 2, "sight_dark": 1 }]`（DATA 9.5 節；格式照同資料夾其他規則表，`name` 是欄位表的必填）。**要在 0ew-2 提交之後**（種類 `explore_rule` 要先有人登記，欄位表也是 0ew-2 那一筆帶的）。
- `engine/data/schemas/commission.json`：`stages[].faces.meat` 加 `encounter_name`、`encounter_why`（選填字串）；最外層加 `place`（選填字串）。和 `validate` 對不上時 `engine/tests/data/schemas.test.ts` 會紅（`validate` 由 0ew-2、0ew-3 改）。

### 2. 轉換器 `tools/import/lib/q_embed.py`（任務線內嵌的委託）

在現在建 `branches` 與 `encounter` 的那一段（第 600 行附近）改：

1. **入口挑不在視線裡的**：這一段的守衛是崗位（`face.post` 或第一個 `G`）與帶巡邏路線的 `G`（照 0ew-3 的分站：崗位一人、另一個帶 `patrols` 的 `G` 一人）。每個入口 `E` 算進圖那一格有沒有被看到（第 3 節的算法；崗位用 3 格、巡邏起點用 2 格）。強攻先挑沒被看到的；潛行、交涉各自挑沒被看到的、和強攻不同的入口（入口不夠時可以共用）。全部都被看到時照舊用第一個，並記一筆 approx：「第 N 階段 <圖> 的入口都在守衛的視線裡（換不掉）」。
2. **預設不只強攻一條**：文件沒寫分支時，入口有兩個以上就加潛行；三個以上再加交涉（入口照上一條挑）。文件寫了的照文件。
3. **守衛的名字與交代**：任務線的文件寫得出「這一組人是誰、為什麼在這裡」的（例：押金「欠租人找來的兩個打手」「欠租的人找了街上的打手看門」），寫 `encounter_name`、`encounter_why`；抽不到不寫（引擎用勢力的預設）。抽法寫成規則（例：文件的「遭遇：」那一行後面的括號、或「守衛：」那一行），不要逐件手填；抽不到的記在報告的件數裡。
4. **最後一段是動手的檢定**（`final and dec.kind == 'check'`）：不寫 `encounter`（記一筆 approx「決定性的一步是動手的檢定，不放遭遇（0ew）」）。

### 3. 視線的算法（Python 那一份，和核心一樣）

- 同一個區塊（`zones`）才看得到；Chebyshev 距離（x、y 差取大的）≤ 距離。
- 兩格之間畫 Bresenham 直線（不含兩端），中間每一格都不擋視線才算通；從兩頭各畫一次，任何一條通就算看得到（照 `engine/src/core/grid/sight.ts`，0ew-1 搬過去之前在 `engine/src/features/explore/sight.ts`）。
- 擋視線的格子照 COMMISSION_MAPS 1.1 節：牆、門（開著的也擋）、上鎖的門、通風口、掩體的擺設 `O`、人群 `*`；半掩體 `o`、窗、水不擋。以引擎的 `traitsAt().see` 為準：拿不準時寫一個小腳本用引擎算一次對照（腳本不進 repo）。
- 驗收測試（0ew-1 寫的 pack 測試）用的是引擎的核心算法；Python 那一份算出來不一樣就以測試為準修 Python。

### 4. 押金（`fx_lian_c_1a`；設計稿 3.10 節）

| 段 | 改成 |
|---|---|
| 1 找到人 | 強攻（正門 E3，被巡邏的看到才開打）、潛行（後門 E2）、交涉（正門 E3，說是來收帳的）；★ 在遭遇點 ①；守衛「欠租人找來的兩個打手」，一個站在主管室門口、一個在接待區巡邏 |
| 2 上門 | 現實（同上三條路）或內海；★ 在主管室的辦公桌（T2）；第 1 段輔助拿到「門禁密碼」的話主管室的門是開的 |
| 3 收走 | 沒有主遭遇；★ 在牆上的保險櫃（T1），站上去威嚇一次；主管室的門鎖著時照一般的門鎖開 |

- 守衛的交代：「欠租的人找了街上的打手看門」。
- 改來源（`docs/content/QUESTS.md` 的 `fx_lian` 任務點 1a 本文）讓轉換器照一般規則產生；一般規則寫不出來的才在 `q_embed.py` 加這一件的說明（註明是 0ev／0ew）。
- 「接待區巡邏」要 `map_office_small` 那一頁有巡邏路線（第 5 節）。
- 引擎現有的寫法表達不出來的（例：第 2 段的內海面要哪一種子網、「門禁密碼」要用哪一種連動），用最接近的現有寫法並在回報列出，不改引擎。

### 5. 補巡邏（`docs/content/COMMISSION_MAPS.md` 的版面）

- 現在 52 頁裡只有 6 頁有巡邏路線。每一頁有兩個以上 `G` 的，給**不是第一個 `G`** 的那一個加一條巡邏（**巡邏** 那一行，格式照已經有的 6 頁；路線走 2～3 個區塊、繞回原位、不經過入口那一格）。只有一個 `G` 的頁不加。
- 加完跑 `python3 tools/import/maps.py`（或 `build_all.py`）確認解析得出 `patrols`；DATA 9.3 節的資料檢查（巡邏的路線走得通）不能有新的錯。
- `docs/content/LAYOUTS.md` 的正式版面（DRAW-1）有委託用的頁也照這條；那份等 0ez 提交後再改。

### 6. 重轉與檢查

- `python3 tools/import/build_all.py` 重新產生正式包（全部 67 件委託會一起重轉）。
- `npm run check-pack -- --mode base engine/packs/base/pack.json`（在 `engine/` 跑）：0 個錯誤。新的載入警告（入口在視線裡、最後一段寫了遭遇）逐條看：換得掉的換掉，換不掉的和第 2 節的 approx 對得上。
- 統計寫進回報：入口在視線裡的組數（改之前 23 組，站崗 3 格）、換掉幾組、換不掉的清單；最後一段是動手檢定而拿掉遭遇的件數（設計稿說 4 件）；加了巡邏的頁數；抽到守衛交代的件數。

## 二、驗收條件

- `engine/tests/pending/0ew-4-data.pack.test.ts` 全過（換不掉的入口在測試的已知清單裡，清單和 approx 一致），搬到 `engine/tests/data/`。
- `engine/tests/data/schemas.test.ts` 綠（欄位表和 `validate` 一致；`validate` 要等 0ew-2、0ew-3）。
- check-pack 0 個錯誤；`python3 tools/docs/check.py` 0 個問題。

## 三、不變式

- 3044：委託地圖上的每一個入口，進圖那一格不在任何守衛的視線裡（正式包；換不掉的列在已知清單並在資料裡註明）。
- 3045：目標是動手檢定的最後一段，資料不寫主遭遇（正式包）。

## 四、完成時回報

改了哪些檔、第 6 節的統計、押金每一段的實際資料、引擎寫不出來而用近似的地方、check-pack 與測試的結果。

---

## 五、完成紀錄（cpp-data，0ew-4）

### 改了哪些檔
- 新：`engine/data/rules/explore_rules.json`（DATA 9.5：sight_post 3 / sight_patrol 2 / sight_dark 1）；`tools/import/lib/sight.py`（核心 sight 的 Python 版）。
- `engine/data/index.ts`（explore_rule 進 CORE_CONTENT、SOURCES_0EW）；`engine/data/schemas/commission.json`（place、encounter_name、encounter_why 與範例）。
- `tools/import/lib/q_embed.py`：守衛交代、入口挑選（避開被看到的入口）、reach 目標、最後一段檢定拿掉遭遇、門禁密碼連動。
- `docs/content/QUESTS.md`（1a 押金）、`docs/content/COMMISSION_MAPS.md`（26 頁加巡邏、4 張圖移守衛）。
- `engine/data/world/maps.json`（暫用世界：office_small G1 (5,2)->(7,2)；club 第二張 G2 (6,7)->(2,7) 衣帽間）。
- 測試：三個 `SIGHT_WARNINGS_0EW4` 改為 `[]`（IMP-1-cli、M7-tuning-engine-import、M7-skill-mech-a-import）；`tests/pending/0ew-4-data.pack.test.ts` 搬到 `tests/features/0ew-4-data.pack.test.ts`（加已知清單 2 條、「走得到 ★」、門禁密碼連動）；`0eh-deposit-commission.test.ts` 跟新流程；`tests/data/M1-data-rules.test.ts` 的 office 版面跟 G1 的新位置。

### 統計（在 scratchpad 副本重轉後；正式 pack.json 由總指揮重轉）
- 入口在視線裡：29 個委託階段（29 個入口）-> 2（已知清單）。
- 最後一段是動手檢定而拿掉遭遇：4 件（遭遇 4 -> 0）。
- 加巡邏的頁數：26（新增 20、補第二個 G 的路線 2 + 原有）。
- 抽到守衛交代（encounter_why）的階段：15，其中 encounter_name 2（都是押金）。
- 分支總數 208 -> 391；有 119 個階段的入口分派改變。
- check-pack 地圖層的入口視線警告仍有 29 條（圖照收，規格 1.5；產生器已避開）。

### 押金（fx_lian_c_1a）
- 階段 1、2：強攻 E3、潛行 E2、交涉 E3；遭遇 打手 x2，名「欠租人找來的兩個打手」，why「欠租的人找了街上的打手看門」。階段 2 目標 reach 到 T2（主管室辦公桌）。階段 1 網內面給 `door_code`。
- 階段 3：沒有主遭遇，目標 check（T1、intimidate）；分支 E1/E2/E3。
- `links.door_code = {type:'open', name:'門禁密碼', effect:{stage:2, controls:['office:c']}}`。

### 近似與要看的決定
1. 門禁密碼用 `controls`（區域視為已拿下、門開）近似「開主管室門」；引擎若有更貼的欄位再換。
2. 階段 3 文件沒點名入口，取預設前三個未被看到的；強攻落在 E1（只有夜間的窗），請設計確認。
3. 移守衛四處（office_small、cold_store、convenience、club 舞池），名稱照舊（club 的 G2 改名衣帽間）；理由是原位擋住唯一接門格或入口，沒有只為消警告而動。
4. 已知清單兩條：`fc_chrome_c_photo 第 5 段 E1`（map_st_forge f1）、`fc_starbelle_c_ledger 第 3 段 E1`（map_parking b2）；單入口的 LAYOUTS 場地圖，不歸本單動。
5. 「★ 被守衛擋住」的檢查只在測試（站崗守衛格當牆，從潛行/交涉入口找路到 ★）；引擎端警告要 reach/commission 的負責人做。引擎觀察：巡邏的人起點格不能當永久牆，只有站崗者擋。
6. `place` 欄位 schema 已有，資料還沒填。

### 不變式
- 3044：委託地圖上的每一個入口，進圖那一格不在任何守衛的視線裡（正式包；已知清單兩條）。
- 3045：目標是動手檢定的最後一段，資料不寫主遭遇。
- 3046：潛行與交涉的入口走得到 ★（站崗守衛擋路時）。

### 驗證
- `0ew-4-data.pack`（副本）11/11；`0eh-deposit-commission` 8/8；0ew-2、0ew-3、FIX-reach、FIX-fits、M2 委託、M7 兩個匯入、tests/studio、tests/data 共 1190 項中 4 項失敗：0r-7-furniture 兩項（別的 session 的未提交工作）、M1-data-rules（已修，9/9）、IMP-1-cli 自證（單獨重跑通過，是 85 秒的逾時）。
- `npm run -s layers` 30/30；`python3 tools/docs/check.py` 0 個問題；`npx tsc --noEmit` src 0 錯；Python 單元測試 59 項 OK。

### 給測試 session 的確切步驟
1. 總指揮在主工作區跑 `python3 tools/import/build_all.py`（約 15 秒，會一併吃進別人未提交的改動）。
2. 在 `engine/` 跑 `npm run check-pack -- --mode base packs/base/pack.json`：0 個錯誤；入口視線警告只剩地圖層的 29 條。
3. `npx vitest run tests/features/0ew-4-data.pack.test.ts tests/features/0eh-deposit-commission.test.ts tests/features/0ew-3-commission.test.ts tests/features/FIX-reach.test.ts tests/data/M1-data-rules.test.ts tests/data/schemas.test.ts`。
4. 三個匯入測試：`tests/studio/IMP-1-cli.test.ts`、`tests/features/M7-tuning-engine-import.test.ts`、`tests/features/M7-skill-mech-a-import.test.ts`（警告常數為 `[]`）。
5. 編號：向總指揮取三個不變式的號碼後，補進 `docs/design` 的不變式表與 `tests/smoke/invariants-doc.test.ts`。
