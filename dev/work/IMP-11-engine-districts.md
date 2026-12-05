# IMP-11-engine-districts（匯入計畫 I10 引擎部分；2026-12-05）

- 狀態：**做完，存檔遷移待架構師**。依據：`dev/work/IMP-doc-ids.md`、`IMP-10-ui-districts.md`（區 id 對照：`ave42`→`kabuki42`、`sakura`→`sakuramachi`、`glass`→`glass_shore`、`rust`→`rustbelt`）。出處：import-plan I1、I10。
- 做法：只換「指區」的 id，不重跑轉換、不改內容。`engine/src` 沒有寫死舊區 id，沒改。

## 1. 改動（區 id）

| 檔案 | 內容 |
|---|---|
| `data/rules/district_states.json` | 各區域狀態的 `districts` 清單（`sakura`、`ave42`、`rust`） |
| `data/world/lore_entries.json` | `districts: ["ave42"]`、`["rust"]` |
| `data/world/maps.json` | 兩處 `district_weight` 的 `sakura` |
| `data/rules/perks.json` | `origin_sakura` 的檢定標籤 `place:sakura`→`place:sakuramachi`（見 N1） |
| `data/prompts/samples/judge.json` | 範例的 `location.district` 與 `b_sakura_1`→`b_sakuramachi_1` |
| `data/schemas/` 範例 | `district.json`（id、blocks、說明）、`transit_line.json`（街區）、`transit_rule.json`（km 的 b）、`site.json`、`residence.json`、`commission.json`、`event.json`（where.district）、`special_map.json`（district_weight）、`vehicle_rule.json`（no_drive） |
| `tests/data/M7-district-data.test.ts`、`M7-data-rules.test.ts` | 預期的區清單 |

## 2. 查過、刻意沒改的（同字不同種）

- 出身 id `sakura`（`rules/origins.json`）及其在 `perks`（`origin_sakura` 的 id）、`tests/data/M0-data.test.ts` 的引用：出身不是區（介面同樣沒改）。
- 緋櫻映畫格子 `sakura`：`topic.json`、`topic_kinds.json`、`fixer_rules.json` 與 `schemas/fixer_rule.json`、`topic_kind.json`、`pr_opponent.json`、`city_card.json`、`commission_type.json` 的 scores／cell／cells 清單；`src/features/opinion/*`、`fixer/opinion.ts` 的 `CELLS`。
- 據點 `street42`（`rules/trade_rules.json`、`schemas/trade_rule.json`、`schemas/shop.json`、`src/features/trade/model.ts`）：據點 id，不是區。
- `lore_demo_ave42`：lore 條目 id（不是區引用），沒改。
- `tests/core/M7-district-state.test.ts` 的 `rust`：測試自帶假資料，與 data 無關，沒改（tests/core 避開架構師）。
- 地鐵線 `sakura`：引擎資料沒有（只在 ui）。

## 3. 驗證

- `npx tsc --noEmit` 乾淨；`npm run check-pack -- @base` 退出碼 0（711 applied、0 problems）。
- 跑 `tests/data` 全部、`tests/core/M7-district-state`、`tests/features/M5-opinion`（705 條）；`tests/shell`、`M7-vehicles`、`M7-district*`、`M7-lore*`、`M6-commission*`（493 條）全過。沒跑整套。
- `ui`：`tests/body`、`tests/contract`、`src/data/demo`、`src/stores/engine.test.ts` 共 116 條過。
- `python3 tools/docs/check.py`：見回報。

## 4. 交架構師：存檔遷移

區 id 會進存檔：`state.location.district`（`src/core/state/meters.ts:163` 讀它）與區域狀態、區的量表（以區 id 為鍵）。遷移機制在 `engine/src/shell/save.ts` 的 `MIGRATIONS`（現 `STATE_VERSION = 6`，`src/core/types/state.ts:22`）。用過示意包的舊存檔裡若有 `ave42`、`sakura`、`glass`、`rust`，讀進來會對不到區。是否要寫一步遷移（改名對照表）、或判定示意存檔不保留，由架構師決定；我沒碰 `STATE_VERSION`。

## 5. 要使用者決定

- N1. `perks.json` 的 `place:sakura` 標籤：標籤字串由發起檢定的功能決定（`stats.ts:17` 註解），目前 `src` 裡沒人產生 `place:<區>`，我判斷它是「區標籤」（同檔 `place:hive`）所以改成 `place:sakuramachi`。若改為「出身標籤」就要改回。建議維持現狀。
