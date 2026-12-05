# M7-net-gaps（推遲功能補接 B5；寫的人 cpp-architect，2026-12-05）

- 交給：cpp-feature（sonnet）。第 1～5、7 項架構師已經做完；這一張只剩第 6、8、9 項。第 10 項是介面的，併進 B12（M7-ui-gaps）。
- 目標：
  - 輔助槽的器靈晶片（第 6 項）。
  - 構裝體的原廠修復（第 8 項）。
  - 天使像的回灌 ＋10%（第 9 項）。
- 規格出處（只讀這幾節）：
  - CRAFTING 15.2（器靈訂閱那一段）、15.4 節（輔助槽的表）。
  - ITEMS 11.6（構裝體的表、「打爛與修復」、「實作的讀法」）、14.2 節（御劍）。
  - dev/adr/0028 第七節。
- 開工條件：無（和 B6、B7 不同檔，可以並行；B6 的 abilities 改動不碰這裡的檔）。
- 驗收測試：`engine/tests/pending/M7-net-gaps-feature.test.ts`（11 條，不變式 1712～1714）。
  - 開工時搬到 `engine/tests/features/M7-net-gaps-feature.test.ts`（import 的相對路徑不變），必須全部通過。
  - 跑法：`cd engine && npx vitest run tests/features/M7-net-gaps-feature.test.ts`。
  - 再跑：`tests/features/M7-gaps-feature.test.ts`、`M6-mech-spirit.test.ts`、`M6-mech-garage.test.ts`、`M6-mech-counter.test.ts`、`M6-construct.test.ts`、`tests/data/schemas.test.ts`，以及 `npx tsc --noEmit -p .`。不跑整套。
- 可以改的路徑：
  - `engine/src/features/mech/`：`parts.ts`、`spirit.ts`、`refit.ts`、`garage.ts`。
  - `engine/src/features/hack/mech.ts`。
  - `engine/src/features/deck/`：`model.ts`、`body.ts`、`index.ts`。
  - `engine/src/features/netcombat/`：`body.ts`、`model.ts`。
  - `engine/data/schemas/`：`construct.json`、`facility_type.json`、`deck_rule.json`、`mech_rule.json`（只改說明文字）。
  - 上面幾個功能自己的測試；`dev/invariants.md`（只改 1712～1714 的「哪裡驗」路徑）。
- 不可以做的事：
  - 不改核心（`engine/src/core/`）；覺得核心少了什麼，停下來回報。
  - 不 import 別的 L6 功能（hack 讀機體的 `hull.ext.aux` 是資料契約，不 import mech）。
  - 不改 `engine/data/` 的內容資料（哪一間設施是夜鶯的原廠、晶片的零件資料，等內容匯入）。
  - 不動 `ui/`。

## 已經做完的（架構師，2026-12-05；不用再做）

| 項 | 內容 | 程式 | 測試 |
|---|---|---|---|
| 1 | 內海拔線走拔線檢定：沉溺區的戰鬥帶 `origin.ext.net.unplug`，netcombat 的 `net_jack_out` 照它擲意志；失敗留在戰鬥裡、沉溺 ＋fail（exact）、這一場不能再拔 | `netcombat/unplug.ts`、`out.ts`；`netrun/sink.ts`、`fight.ts` | `tests/features/M7-net-gaps.test.ts` 第 1 項；`M6-netrun-sink.test.ts`「M7-net-gaps：沉溺區的戰鬥帶…」 |
| 2 | 扣探索回合的共用入口：核心掛點 `explore.spend` 與 `spendExplore`，netrun 回答；千衣迴廊的「換回」花 1 回合 | `core/state/hooks.ts`；`netrun/uses.ts`；`deep/terrain.ts` | `tests/core/M7-net-gaps-core.test.ts` 第三節；`M6-netrun-sink.test.ts`；`M6-deep-seas.test.ts` |
| 3 | 「這場不在場」的正式做法：`run.sitOut`（只在 battle.start 裡）、`out: 'absent'`；深海的「被聲音帶走」改用它 | `core/battle/run.ts`、`setup.ts`、`step.ts`；`deep/terrain.ts` | `tests/core/M7-net-gaps-core.test.ts` 第一節；`M6-deep-seas.test.ts` |
| 4 | 永晝園進場的兩個欄位：netrun 的 `setup.layer_decay`、`setup.lose`；拿掉永晝園的繞道 | `netrun/start.ts`、`common.ts`、`loss.ts`；`evergleam/trip.ts`、`index.ts` | `M6-evergleam.test.ts`（湯屋、戰敗） |
| 5 | 聚光 `spot` 進存檔（記在戰鬥單位的 `uses['evergleam.spot']`；一趟的狀態不再有 spot） | `evergleam/model.ts` | `M6-evergleam.test.ts`「聚光跟著戰鬥狀態進存檔」 |
| 7 | 戰鬥中的人氣條件 `when.pop_min` | `abilities/types.ts`、`format.ts`、`conditions.ts` | `tests/features/M7-net-gaps.test.ts` 第 7 項 |
| — | 給 B6 的核心修正 `hull_backlash`（構裝體每吃一下回灌加減） | `core/battle/run.ts`、`rules.ts` | `tests/core/M7-net-gaps-core.test.ts` 第四節 |

溫水灣的「冷卻類效果減半」與 `cooling` 標籤：使用者 2026-12-04 刪掉，不做。

## 六、輔助槽的器靈晶片（不變式 1712）

CRAFTING 15.4 節輔助槽的「晶片＋軟體（一組佔一格）：槍靈或器靈，每回合第一次換彈不花行動點，但可以被駭」。

做法（暫定：一組讀成一件零件，類型 `spirit_chip`）：

1. `mech/parts.ts`：`AUX_TYPES` 末尾加 `'spirit_chip'`。順序就是 `auxTypes` 回傳的順序，測試要 `['sensor', 'power', 'actuator', 'neuron', 'spirit_chip']`。
2. `mech/refit.ts` 第 109 行的原因改成「只收感測器、電源、致動器、機械神經元、器靈晶片」。
3. `mech/garage.ts` 的輔助槽說明（第 122 行那一段 switch）加 `case 'spirit_chip': return '每回合第一次換彈不花行動點（可以被駭）'`。
4. `mech/spirit.ts` 的換彈修正：
   - 條件從「`spiritSpeaks`」改成「`spiritSpeaks` 或 `chipSpeaks`」。
   - `chipSpeaks(u)`：`isMech(u)`、機體沒停機、沒開艙、`hull.ext.aux` 有 `'spirit_chip'`。不看訂閱。
   - 記號同一個 `reloaded`：骨架的器靈和晶片都有時，每回合也只免一次。
   - 晶片**不給**命中 ＋1，不加 `spirit` 招牌。
5. `hack/mech.ts` 的 `mechTargetBlocks`：鎖槍的條件從「招牌有 spirit」改成「招牌有 spirit，或 `t.hull?.ext?.aux` 是陣列而且有 `'spirit_chip'`」。用一個小函式 `hasSpirit(t)`，原因照舊 `MECH_REASON.noSpirit`。
6. 改 `spirit.ts` 開頭與 `hack/mech.ts` 開頭的註解。
7. `mech_rule.json` 的 aux 說明加 `spirit_chip`。

## 八、構裝體的原廠修復（不變式 1713）

ITEMS 11.6「在哪裡修」：原廠（夜鶯的守門人）照表價 ×1.5，當場修好，而且會登記。

資料：

- 設施種類的新欄位 `construct_factory`：牌子 id 的陣列（至少一個）。站在這種設施時，那幾個牌子的構裝體可以原廠修。
  - 格式不對（不是陣列、空陣列、有不是字串的）載入時擋下，原因要有 `construct_factory`。
  - 檢查照 `constructShopFieldProblems` 的做法，在 deck 的 `ready` 裡跑。
  - `facility_type.json` 加這個欄位（`type: array`、`items: string`、`minItems: 1`、label「構裝體原廠」、help 寫「這些牌子的構裝體可以在這裡原廠修：表價 × 1.5、當場修好、會登記」）。
- `deck_rule` 的 `body_repair` 多一個 `factory_mult`（數字，1～10，預設 1.5）。
  - `BodyRepairRules`、`DEFAULT_BODY_REPAIR`、`BODY_REPAIR_KEYS`、`bodyRepairProblems`、`deck_rule.json` 都要加。
  - `engine/data/rules/deck_rules.json` 不用加（沒寫用預設）。

程式（`deck/body.ts`）：

1. `RepairHow` 加 `'factory'`。
2. `factoryHere(k, state, brand)`：牌子在現在站的設施種類的 `construct_factory` 裡。
   - 判斷「站在哪種設施」照 `atConstructShop` 的做法（`at_facility` 條件）。
   - 構裝體沒寫 `brand` 永遠不是。
3. `BodyRepairRow` 加 `factory: number | null`：
   - 站在它的原廠時是 `Math.round(送修價 × factory_mult)`，否則 null。
   - 送修價就是 `bodyRepairPrice`。
4. `bodyRepairRows`：現在只在構裝店列。改成構裝店**或**任何一件的原廠都列。
   - `bodyRepairBlock` 的「這裡不能修構裝體」只擋 shop 與 self。
5. `bodyRepairBlock` 的 `'factory'`：
   - 順序：角色、活動（照舊）→ 沒有打爛的／那一件沒打爛（照舊）→ 不是原廠 → 現金。
   - 不是原廠：`這裡不是「${row.name}」的原廠。`
   - 現金：`現金不夠：原廠修要 ${formatAmount(cost)}，手上只有 ${formatAmount(cash)}。`
6. `bodyRepairDraft` 的 `'factory'`：
   - 變更只有 `cash`（−價錢）與 `actor.ext` deck（拿掉 wrecked、`registered` 加這一件；已經在就不重複）。
   - 不加 time，不擲骰，沒有 `rng`。
   - 摘要：`${name}把構裝體「${row.name}」送回原廠，付了 ${formatAmount(cost)}，當場修好了。這一件在原廠登記過了。`
   - 結果 `repaired`；時間軸一拍，tag `deck.body_repair`，data `{ id, how: 'factory', cost }`。
7. `deck/model.ts` 的 deck ext 加 `registered?: string[]`：
   - 讀的時候去重、只收字串；空的不寫。
   - `extValue` 的 patch 收 `registered`，和 `wrecked` 同一個寫法。
   - 暫定：只記、不讀（「會登記」以後被查到時的後果等設計）。
8. `installBody` 的 `k.grid.usesOf`：
   - 現在只在構裝店列 shop、self。改成構裝店列 shop、self，站在那一件的原廠多列 factory。
   - factory 的 id 是 `deck.body_repair:factory:<構裝體的 id>`，名字 `原廠修構裝體「<名字>」（<價錢>）`，block 照 `bodyRepairBlock(…, 'factory', id)`。
   - 這些 use 目前只列出來給畫面看，沒有地方解析 id 來執行（介面直接呼叫 `bodyRepairDraft`）。這一張也不加解析。
9. 改 `body.ts` 開頭的註解（拿掉「不做：原廠」那一行）。

## 九、天使像的回灌另外 ＋10%（不變式 1714）

ITEMS 11.6 的表：天使像「沒有安全限制：回灌另外 +10%」。

1. `deck/model.ts`：`BODY_TRAITS` 末尾加 `'backlash_plus_10'`。
   - 格式檢查的句子「這四款特性」改成照 `BODY_TRAITS.length` 寫（測試只比對 traits「flying」的那一句）。
   - `construct.json` 的特性說明加一句「backlash_plus_10（回灌另外 +10 個百分點）」。
2. `netcombat/body.ts`：
   - `bodyBacklash(view, gear, plus = 0)` 回 `Math.max(0, Math.min(1, pct / 100 + plus))`。
   - `mountBody`：特性有 `backlash_plus_10` 時 plus 是 0.1，記在機體的 `ext.backlash_plus`（0.1），啟動時就用它。
   - `refreshBodyBacklash`：讀 `u.hull.ext.backlash_plus`（數字才算），照樣加。
   - 開頭註解的特性清單加這一款。
3. `netcombat/model.ts` 的特性說明（第 263 行附近）同步。

## 十、介面（併進 B12；這一張不做）

- 千衣迴廊的「換回」要帶 kernel：`ui/src/stores/engine.ts` 第 1705～1706 行改成 `deepChangeBackBlock(game.state, game.k)`、`deepChangeBackDraft(game.state, game.k)`。不帶的話引擎照舊只換衣服、不花探索回合。
- 構裝體的啟動鈕：戰鬥的行動 `net_body`（灰掉的原因一條一句，`bodyBlocks`）。
- 構裝體的修復畫面：
  - 列 `bodyRepairRows`（`shop`、`self`、`factory`、`dc`、`minutes`）。
  - 按鈕送 `bodyRepairDraft(k, state, actor, how, id)`；灰掉的原因用 `bodyRepairBlock`。
  - 也可以直接用格子的「這裡能做什麼」（`deck.body_repair:*`）。
- 戰鬥中拔線在沉溺區要擲骰：拔線鈕的說明換成行動的 `desc`（引擎已改）。灰掉的原因照 `blocks`。

## 完成時回報

- 改了哪些檔、測試結果（11 條）。
- 暫定讀法：
  - 晶片讀成一件零件。
  - 原廠修「會登記」只記不讀。
  - `factory_mult` 預設 1.5。
- 設計書要跟著改的：
  - CRAFTING 15.2 第 656 行與 15.4 第 698 行的 ⚠。
  - ITEMS 11.6「尚未實作」那一行。
  - DATA 的 facility_type、deck_rule 欄位。
