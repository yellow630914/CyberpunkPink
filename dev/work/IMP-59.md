# IMP-59：正式包的店面種類表與住處的 shop_ok

- 交給：cpp-data
- 日期：2026-12-09
- 規格出處：[DOWNTIME](../../docs/systems/DOWNTIME.md) 7.11 店面表與例外、7.2 住處表；[DATA](../../docs/systems/DATA.md) 的 `shop_kind` 列。
- 範圍：只有店面種類與住處 `shop_ok`。第一件（街坊名額）已由總指揮撤回：名額只計生成的人，改在引擎（FIX-npc-home）；NPC_SYSTEM 3.1 沒動（已改回原樣）。

## 做了什麼

1. `tools/import/world_shop.py`（新）：讀 DOWNTIME 7.11 表，轉出 `shop_kind` 五筆（bar、clinic、doll、relay、workshop）。表上有的欄照表（name、districts、fitting、base、check.skill、manager）；表上沒有的欄（check.attr、weekly、rewards、stages、tags、note）讀 `engine/data/rules/shop_kinds.json` 同 id 一列，一個字不改（做法同 base_rules.py）。對不上的記 unresolved（現在 0 條 mismatch）。出處寫在 `out/shop_kind.src.json`。
2. `tools/import/build_all.py`：STEPS 加 `world_shop.py`（world_life 之後）。
3. `tools/import/dict/residences.json`、`world_life.py`：四個三級住處的 `shop_ok`（使用者 2026-12-09 裁決，出處寫在 src 的 `shop_basis`）。
4. `docs/systems/DOWNTIME.md`：7.11 補「各住處能開哪幾種店」與「例外：臨海的別墅」；7.2 車庫特色補轉播站。
5. 測試：`tools/import/tests/test_imp59.py`（新）、`test_world.py`（車庫 shop_ok 改）、`engine/tests/long/formal-home-sleep.test.ts`（加兩筆：正式包有店面種類；三級住處列得出種類）。

## shop_ok

| 住處 | shop_ok |
|---|---|
| rs_hive_high_unit | bar、clinic、relay、workshop |
| rs_kabuki42_lower_flat | bar、clinic、doll、relay |
| rs_rustbelt_garage | workshop（7.11 例外）、relay |
| rs_glass_shore_villa | relay、bar、clinic、doll（酒吧、診所、人偶館是 7.11 的例外） |

其他住處不寫（不限；非三級用不到）。

## 要改引擎（我沒改）

`engine/src/features/home/shop.ts` 的 `openBlockFor`（第 278 行起）先查 `shop_ok`（第 284 行），再查 `kind.districts`（第 288 行），所以 `shop_ok` 有寫、區對不上的種類仍被擋：車庫的工坊（鏽帶）、別墅的酒吧、診所、人偶館（玻璃岸）目前開不了，原因是「不能開在……」。以前車庫過得去，是因為規則包的 `shop_kinds.json` 沒寫 districts（M5-closeout-notes：區是世界內容）；正式包現在照 7.11 寫了 districts，就擋下來了。

建議改法（一行）：第 288 行改成

```ts
if (kind.districts && !r?.shop_ok?.includes(kind.id) && !kind.districts.includes(b.district)) return ...
```

即住處的 `shop_ok` 有寫的種類不受區限制。改了之後，formal-home-sleep 的新測試不用動（它接受「開得了，或只被區限制擋住」）；可以再補一筆斷言四個住處的 shop_ok 全部開得了。

## 總指揮審定（2026-12-09）

收下。區限制照建議由總指揮改引擎一行：`engine/src/features/home/shop.ts` 的 `openBlockFor`，住處 shop_ok 明寫的種類不受 `kind.districts` 限制。formal-home-sleep 的斷言改成「shop_ok 裡的種類一定開得了」，10/10 過。人偶館的中城、下城街區限制寫不進 shop_kind，先只限區。
