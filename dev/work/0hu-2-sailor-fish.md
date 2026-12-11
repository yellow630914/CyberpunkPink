# 0hu-2：櫻町水手服依性別、魚市補魚

出處：docs/log/DECISIONS.md 末尾兩條（使用者 2026-12-11，0hu 後續）。

## 做了什麼
1. **水手服依性別**
   - ITEMS 新增 `wear_girl_sailor_top`（女性水手服上衣，I 級、女剪裁，欄位與價 C$260 照 `wear_otokonoko_sailor_top`）。
   - `kit_free` 項目加選填 `gender`（性別代號陣列）：schema（engine/data/schemas/origin.json）、驗證（core/content/kinds.ts）、發放（core/rules/body.ts 的 `kitGivenTo`；features/gear/creation.ts 與 features/deck/creation.ts 讀 kit_free 處）。沒寫 gender 大家都給。
   - CHARACTER 2.2 節表：櫻町寫 `wear_girl_sailor_top`（女、跨女、扶他）、`wear_otokonoko_sailor_top`（男、男娘）；匯入（tools/import/legacy_copy.py）讀 id 後的全形括號。II 級 `wear_sakuramachi_sailor_top` 不白送。穿著不加限制。
   - 建角出身卡（ui/src/lib/originCard.ts）在白給後註明性別。
2. **魚市補魚**：ITEMS 5.2 日用品新增 `it_grilled_fish_skewer`（C$6）、`it_fresh_fish`（C$10），貿易類別食物（tools/import/consumables.py）；dict/shop_places.json extras 的 `b_oldport_pier/F3`（魚市）固定上架。店名不改。

## 測試
engine/tests/data/0hu-2-sailor-fish.test.ts（五個性別開局的水手服、gender 檢查、魚市貨架有魚）；FIX-wear 測試的白給衣服依女性草稿過濾。

## 新不變式
3105：各性別開局只拿到自己的水手服；魚市固定上架兩樣魚。
