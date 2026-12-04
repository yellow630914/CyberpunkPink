# M7-district-state（推遲功能補接 第二張；先交 cpp-architect 寫細工單與核心那一半；總指揮 2026-12-04）

出處：dev/work/audit-deferred.md「最重要」第 4、5 項；使用者 2026-12-04「先排推遲功能補接那五項」。

- **區域狀態**（DOWNTIME 第 6 節，M2 推遲後沒再排）：每區一組有期限的狀態，改物價、改掃描、改事件、封路。來源：每週隨機（只看種子、區、週）、城市的大事、委託的餘波、輿論戰。狀態表 15 種（6.2）。AI 只讀（`get_here`、敘事）。
- **效果 `district_state`**（EVENTS 152、257）：事件與任務加一區的狀態幾小時到幾天。
- **其他沒人註冊的事件效果**（EVENTS 第 3 節的表）：`start_commission`（生成一件委託；AI 那一半 `commission_gen` 還沒登記，先走模板）、`record_leak`（病歷流到勢力手上）、`neighborhood`（蜂巢鄰里 ±3）；條件「鄰里不差」、效果「一則傳聞」、箱子沒收違禁品視規格補或回報缺設計。
- 牽動的系統：交易（物價倍率）、保安（掃描強度、敵對倍率）、事件（權重）、店開不開、打工時薪、交通（封路、外環封閉、移動時間）、直播與發布（聲量）、潛網（接入艙停電）、惡意程式（機率）。
- **架構師要做**：讀 DOWNTIME 6、EVENTS 3、TRADE 4、COMMISSIONS 8、OPINION 9、LIFE 8.2，定狀態的資料種類（建議 `district_state` 內容種類＋規則表）、存檔位置、每個下游讀狀態的掛點（一個查詢 `district.states(district)`，各功能自己讀，不互相 import）、隨機的種子規則；自己做核心那一半與欄位表格式，寫給 cpp-feature 的細工單（功能那一半）與 cpp-data（15 種狀態的資料）、cpp-ui（區資訊與商店行情列出狀態與剩幾天）。下游各功能的接線可以拆成兩三張。
- 不變式：1491 起。

## 架構師的結果（cpp-architect，2026-12-04）

- **核心那一半已做完**：`engine/src/core/rules/district.ts`（L4）、`engine/src/core/types/district.ts`（L0）、`engine/src/core/util/time.ts` 的 `weekNumberOf`／`weekStartOf`、內容種類 `district_state`／`district_state_rule`（欄位表 `engine/data/schemas/district_state.json`、`district_state_rule.json`）、存檔 `state.districts?`、變更 `district.add`／`district.end`、效果與條件 `district_state`、檢定修正 `district`、提示詞變數 `{{district_state}}`；測試 `engine/tests/core/M7-district-state.test.ts`；不變式 1491～1501；決定寫在 dev/adr/0025。
- **拆出來的細工單**（不變式 1502～1518；每張都附已經寫好、現在會失敗的驗收測試）：

| 順序 | 工單 | 交給 | 相依 | 改的地方 |
|---|---|---|---|---|
| 1 | M7-district-data | cpp-data | 核心（已完成） | `engine/data/rules/district_state*.json`、`engine/data/index.ts` |
| 2 | M7-district-economy | cpp-feature | 核心 | trade、work、cyberware/used、malware/clean |
| 2 | M7-district-street | cpp-feature | 核心 | security、transit/trip 的 `board`、director/model、lewd（豔名）、live、social |
| 3 | M7-district-move | cpp-feature | 核心；M7-district-street 先做完（都改 `transit/trip.ts`） | world（新 bridges.ts）、transit/trip、vehicles/drive、dive/options |
| 2 | M7-event-effects | cpp-feature | 無 | home、medical、director（新檔）、fixer |
| 2 | M7-district-aftermath | cpp-feature | 核心 | commission/model、close、commission_rule 的資料與欄位表 |
| 4 | M7-district-ui | cpp-ui | economy、move，以及 M7-engine-followups 合進來之後 | ui/ 的 store、worldView、ShopDialog、CityMap、MainScreen（驗收測試原文在工單裡） |

- 順序 2 的四張改的檔不重疊，可以平行（同時最多兩個子代理）；move 只和 street 撞同一個檔，排在 street 之後。功能的幾張都自帶假資料，不必等 M7-district-data。
