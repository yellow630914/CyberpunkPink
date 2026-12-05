# UI-STYLE-2：介面的風格清單與名字改讀引擎（cpp-ui）

依據：dev/work/M7-small-7.md「下游」與總指揮審定、ADR 0063 第二節。

## 做了什麼

- `ui/src/stores/engine.ts`
  - `trade.styleChoices(pick)` 改呼叫引擎的 `styleChoices(game.k.content, pick)`；不再讀 `tendency_tag` 的 `axis: costume`。
  - `gearLook.styleName` 改讀引擎的 `styleName`，查不到退回 id。
  - `gear.style()` 多回 `mainName`（主要風格的名字，引擎的 `styleName`，查不到退回 id）；`GearTab.vue` 的「風格」那一列改顯示名字，不再露 id。
- grep 過 ui/src：其餘 `tendency_tag` 的用法（傾向面板、curtain 口味單、場景的招式標籤）是傾向標籤，不是風格，不動。其他顯示風格的地方（區的 `style` 是描述字串）不屬於風格表。
- 介面沒有寫死風格名單，也沒有規則。

## 測試

- 新增 `ui/tests/life/UI-STYLE-2.test.ts`：store 清單與名字（from 有寫、沒寫、查不到退回 id；tendency_tag 的假 costume 條目不會出現）、掛載 ShopDialog 驗證選風格面板用的 `pickChoices` 是引擎的風格表、原始碼檢查。
- `UI-STYLE-1.test.ts`：測試包補 `style_tag`；沒寫 from 的清單改為「包含」（規則包本身帶 23 筆風格）。

## 問題

- 無缺的引擎函式。
- 觀察：`ui/src/data/demo/*` 的假資料仍有 `tendency_tag` 的 costume 條目，沒有 `style_tag`；示範模式若要顯示風格清單，示範資料要補 `style_tag`（規則包通常已帶）。

## 總指揮審定（2026-12-05）

- 收下。介面的風格選擇和風格名改讀引擎；裝備頁顯示風格名，不顯示 id。
- 示範資料 9 件物品和 2 個 skin 的中文風格名，總指揮已直接換成 id（creation.ts、net.ts）。家具的 style（home.ts 的「工裝」）不在風格表的檢查範圍，沒動，列進白箱規劃。
- tests/fixui、tests/life、tests/gear 共 220 項全過。
