# IMP-10-ui-districts（匯入計畫 I10；介面代理，2026-12-05）

- 狀態：**做完**。`vue-tsc --noEmit` 乾淨；跑了 `ui/src/data`、`ui/src/stores/engine.test.ts`、`ui/tests/body`、`ui/tests/contract`、`ui/tests/fixui` 共 14 個檔 240 條全過（沒跑整套）。
- 對照：`ave42`→`kabuki42`、`sakura`→`sakuramachi`、`glass`→`glass_shore`、`rust`→`rustbelt`；`hive`、`crown`、`oldport`、`under` 本來就對。
- 沒動 `ui/src/stores/engine.ts`、`engine/`、`tools/`、`docs/world`。UI.md 148、1497～1498 行已是新 id，不用再改。

## 1. 改動列表（全在 `ui/`）

| 檔案 | 改了什麼 |
|---|---|
| `src/styles/tokens.css` 61～66 | `[data-district=…]` 四個選擇器 |
| `src/data/types.ts` 130 | `DistrictId` 聯集 |
| `src/data/districts.ts` | 四個區的 `id`；七個街區定義的 `district:` |
| `src/data/profile.ts` 36 | `START_FAME` 的鍵 |
| `src/data/transit.ts` | 各站 `district:` |
| `src/data/shops.ts` | 店的 `district:` |
| `src/data/demo/world.ts` | `GRADE`、`STEP_MINUTES`、區的派系表的鍵 |
| `src/data/demo/people.ts` | 出沒表的 `district`、`blockIdOf(…)`、每區生成規則的區 id |
| `src/data/demo/life.ts` | 住處 `res_ave42_capsule`→`res_kabuki42_capsule`、其 `district`、`blockIdOf` |
| `src/data/demo/lore.ts` | `lore_ave42_mid`→`lore_kabuki42_mid`、`districts: [...]` |
| `src/data/demo/market.ts` | 區行情的鍵 |
| `src/data/demo/commission.ts` | 中間人的 `district`、示意地圖的 `district_weight` |
| `src/data/demo/contract.ts`、`auction.ts` | `district`、`blockIdOf` |
| `src/data/demo/demo.test.ts` | 街區 id `b_ave42_*`→`b_kabuki42_*`、住處 id |
| `tests/body/M4-ui-body.test.ts`、`tests/contract/M4-ui-contract.test.ts` | `blockIdOf('ave42', …)` |

街區 id 是由區 id 產生的（`b_<區>_<序>`），所以 `b_ave42_N` 跟著變 `b_kabuki42_N`；`oldport`、`hive`、`crown`、`under` 的街區 id 不變。

## 2. 查過、刻意沒改的（同字不同種）

- 出身 id `sakura`、`oldport`、`under`（`data/creation.ts`、`data/demo/creation.ts`、`stores/engine.test.ts`）。
- 緋櫻映畫格子 id `sakura`（`demo/opinion.ts`、`lib/opinionView.ts`、三個測試的 `scores`）。
- 地鐵線 id `sakura`（`data/transit.ts` 的 `LineId`、`demo/transit.ts`）。
- 洗錢據點 `street42`（`demo/life.ts` 的 `alian.launder`）：是引擎 `trade_rules.json` 的據點 id，不是區 id；改名要連引擎一起，沒動。
- 沒有任何區 id 存進 localStorage 或存檔（查過 ui/src 的 localStorage 用處），不需要舊值對應。

## 3. 給 cpp-architect／總指揮的發現（引擎資料還是舊 id，我沒碰）

示意包的區 id 與 `engine/data` 沒有互相引用而斷掉的地方（測試全過），但示意局載入的 `CORE_PACK` 規則還寫舊 id，所以**這些在示意局裡對不到區**，轉換第 3 步要一起對齊：

- `engine/data/rules/district_states.json`：`districts` 清單用 `ave42`、`sakura`、`rust`（約 32、81、117、245、445 行等）。
- `engine/data/world/lore_entries.json` 64、108 行：`ave42`、`rust`。
- `engine/data/world/maps.json` 12、333 行：`district_weight` 的 `sakura`（其餘已是 `kabuki42`、`glass_shore`）。
- `engine/data/rules/trade_rules.json` 172 行、`schemas/shop.json`：據點 `street42`（若要改成 `kabuki42`，`ui/src/data/demo/life.ts` 91 行要同步）。
- 規格範例檔 `engine/data/schemas/*.json` 的 `b_sakura_1` 等（範例字串）。
