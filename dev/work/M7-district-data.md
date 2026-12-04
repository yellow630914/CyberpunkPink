# M7-district-data

- 交給：cpp-data
- 目標：把 DOWNTIME 6.2 節的 15 種區域狀態（斷貨、清倉分兩筆，共 16 筆）與規則表 `district_state_rule` 寫進 CORE_PACK。
- 規格出處：DOWNTIME 第 6 節（6.1 怎麼來、6.2 狀態表）；dev/adr/0025（格式的決定、暫定的數字）；`engine/data/schemas/district_state.json`（欄位表：每一格的意思與範圍）；不變式 1502。
- 相依：核心那一半已經做完（`engine/src/core/rules/district.ts`）。這張做完之後，M7-district-economy／street／move 的驗收測試不靠這份資料（它們自帶假資料），可以平行做。
- 可以改的路徑：
  - `engine/data/rules/district_states.json`（新建；16 筆，照下面的表）
  - `engine/data/rules/district_state_rules.json`（新建；一筆）
  - `engine/data/index.ts`：import 兩個檔；`CORE_CONTENT` 加 `district_state: districtStates, district_state_rule: districtStateRules`（放在 M6 那一段的後面，加一行註解「M7 區域狀態（dev/work/M7-district-data.md）」）；新增 `export const SOURCES_M7_DISTRICT: Record<string, string>`（鍵是 `district_state/<id>` 與 `district_state_rule`，值是出處加「暫定」的說明，寫法照 `SOURCES_M6_FIX`）
  - 做完把 `engine/tests/pending/M7-district-data.test.ts` 搬到 `engine/tests/data/M7-district-data.test.ts`（import 的相對路徑不變）
- 可以用的介面：
  - 格式檢查：`districtStateProblems(e)`（`engine/src/core/rules/district.ts`）；它擋什麼就是不能寫什麼。欄位的意思看欄位表 `engine/data/schemas/district_state.json` 的 `description`。
  - 貿易類別：`engine/data/rules/trade_rules.json` 的 `categories`（十三個）。
  - 企業勢力：`engine/data/world/factions.json` 裡 `class` 是 `corp` 的（照 id 排序）。

## 資料（每一筆都標暫定；數字照 DOWNTIME 6.2 節，規格只寫「+」「−」的由 ADR 0025 定）

共同的：`weight` 照表；`districts` 沒寫的是「任何」（不寫這個欄位）；每一筆都要 `name`、`text`（一句完整的中文，句號結尾，最多 80 字）、`days`。區的 id：hive 蜂巢、ave42 四十二番街、sakura 櫻町、crown 冠冕區、oldport 舊港、glass 玻璃灣、rust 鏽帶、under 地下層。

| id | name | days | weight | districts | 其餘欄位 | text（照寫） |
|---|---|---|---|---|---|---|
| blockade | 封鎖 | [1, 3] | 1 | （任何） | `bridges: { close: 1, dc: 16, fee: [50, 200] }` | 一處橋接區被路障封住，要繞路、硬闖或付錢才過得去。 |
| checkpoint | 臨檢 | [2, 4] | 2 | hive、sakura、ave42 | `scan: 1, hostility_mult: 1.5` | 路口設了臨檢，掃描變嚴，惹到的人記仇也記得比較重。 |
| martial_law | 戒嚴 | [3, 7] | 1 | crown | `ai: false, scan: 2, bridges: { close: 'all' }, goods: [{ mult: 1.5, legal: ['banned'], types: ['black_market'] }]` | 軍警接管了整區，進出的橋都設了關卡，黑市的違禁品跟著漲價。 |
| gang_war | 火拼 | [2, 5] | 2 | oldport、hive、sakura、rust | `events: [{ mult: 2, scopes: ['street'], tags: ['combat'] }], trade: { weapon: 1.3, ammo: 1.3, medicine: 1.3 }, shops: [{ close: 0.2 }], work_mult: 0.8` | 兩個勢力在街上開打，槍枝、彈藥和藥都在漲，兩成的店拉下了鐵門。 |
| protest | 抗議 | [1, 3] | 1 | sakura、ave42 | `vars: { faction: [企業勢力，見下] }, checks: [{ amount: 2, skills: ['stealth'] }], no_drive: true, shops: [{ close: 1, faction: '$faction' }], live_audience: 1.3` | 人潮堵住了大街，車開不進來，被抗議的那家企業的店都關了。 |
| blackout | 斷電 | [1, 2] | 1 | hive、oldport | `power_out: true, trade: { electronics: 1.2 }, events: [{ mult: 1.5, when: 'night' }]` | 整區停電，接入艙都用不了，入夜之後街上更亂。 |
| flood | 淹水 | [3, 7] | 1 | under | `tags: ['flood']` | 淺層一半的通道泡在水裡，只剩高處的路走得通。 |
| sandstorm | 沙暴 | [2, 5] | 1 | rust | `travel_mult: 2, no_drive: true, trade: { fuel: 1.3 }` | 沙暴封了外環公路，走到哪裡都要多花一倍的時間，燃料跟著漲。 |
| festival | 祭典 | [1, 3] | 1 | sakura、ave42、hive | `trade: { food: 1.2, luxury: 1.2, apparel: 1.2 }, fame_mult: 1.5, events: [{ mult: 2, tags: ['pickpocket'] }], work_mult: 1.2` | 祭典組封了一段街辦祭典，人潮多、生意好，扒手也多。 |
| shipment | 貨到港 | [2, 4] | 1 | oldport | `goods: [{ mult: 0.75, legal: ['banned'], types: ['black_market'] }, { mult: 0.8, tags: ['cyberware'], used: true }]` | 一批貨剛進港，黑市的違禁品和二手義體都便宜了。 |
| shortage | 斷貨 | [3, 6] | 1 | （任何） | `vars: { category: [十三個貿易類別，見下] }, exclusive: 'trade_pick', trade: { $category: 1.5 }` | 這一類的貨進不來，架上剩的都漲了五成。 |
| clearance | 清倉 | [2, 4] | 1 | （任何） | `vars: { category: [同上] }, exclusive: 'trade_pick', trade: { $category: 0.7 }` | 這一類的貨堆滿了倉庫，店家打七折出清。 |
| worm_tide | 蠕蟲潮 | [3, 6] | 1 | ave42、oldport、under | `malware_mult: 2, clean_fee: 1.5` | 一波蠕蟲在這一區的二手件裡流竄，清除的價錢也跟著漲。 |
| throttle | 降流 | [2, 4] | 1 | （任何） | `reach_mult: 0.7, live_audience: 0.7` | 萬華鏡在壓這一區的訊號，發出去的東西沒什麼人看得到。 |
| sink_sweep | 鎮溺隊清查 | [2, 4] | 1 | （任何） | `sink_check: 60` | 鎮溺隊在這一區盤查，沉溺重的人一過閘門就會被攔下來。 |
| raid | 掃蕩 | [1, 2] | 1 | oldport | `shops: [{ close: 1, types: ['black_market'] }], scan: 1` | 夜市碼頭被掃蕩，黑市全關了，街上查得也比較緊。 |

- 斷貨與清倉的 `vars.category`：`trade_rules.json` 的 `categories` 照原本的順序，每一個寫成 `{ "id": "<類別>", "name": "<中文名>" }`（例：`{ "id": "food", "name": "食物" }`）。
- 抗議的 `vars.faction`：`factions.json` 裡 `class: "corp"` 的每一個，照 id 排序，只寫 `{ "id": "<勢力>" }`（不寫 name：畫面用勢力的短名）。
- JSON 裡欄位的順序：`id, name, text, days, weight, districts, tags, vars, exclusive, ai`，然後其餘欄位照表的寫法。`weight` 是 1 也要寫。
- 規則表 `district_state_rules.json`：`[{ "id": "default", "name": "區域狀態規則", "counts": [2, 5, 3], "ai_max_hours": 72 }]`。

## 不可以做的事

- 不改 `engine/src/**`、欄位表 `engine/data/schemas/**`、核心的檢查函式。格式擋下來的寫法，照檢查函式改資料，並在回報列出來。
- 不改驗收測試的判準（只搬位置）。
- 不加表上沒有的欄位（規格表裡「外環公路封閉」「祭典組封一段街」「淹水封一半通道」「溺感者躲起來」「只開冠冕門・南」只寫在 text 裡，ADR 0025 第五節）。
- 不加街區、區的資料（engine/data 沒有街區；`bridges.open` 先不寫）。

## 驗收測試

- `engine/tests/pending/M7-district-data.test.ts`；必須全部通過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-district-data`。
- 另跑：`npx tsc --noEmit`、`npx vitest run tests/data`、`npx vitest run tests/smoke/m2-world.test.ts`（冒煙會載入資料的區域狀態；每週隨機的狀態改了物價或店開不開而讓冒煙紅了，記下是哪一步、哪一種狀態，回報，不要改冒煙的測試）。
- `tests/data/M7-data-packs.test.ts` 若因為規則包多了兩種而紅，照它的訊息看是不是只要更新種類清單；是的話在回報列出來給 cpp-architect，不要自己改它的判準。

## 完成時回報

改了哪些檔、測試結果（含冒煙）、格式擋下來而改了寫法的地方、你覺得表上的數字或 text 和 DOWNTIME 6.2 節對不上的地方。
