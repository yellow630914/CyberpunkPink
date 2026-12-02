# B049：倉庫（兩件以上的儲物家具）的容量加成跟著另一個箱子被收走時，裝滿的箱子變成超載（用掉 15 種、容量 12）
- 發現者：cpp-tester-whitebox（M5 收尾的白箱：`M5-home-walk` 的倉庫那一條）
- 嚴重度：小問題（沒有東西遺失；但畫面會顯示 15／12，而且之後只進不出：存不進、拿得出來）
- 規格出處：DOWNTIME 7.1 節「倉庫」那一列（兩件以上的儲物家具、這間的儲物容量 +25%，每個置物箱各自捨去：12 種 → 15）與「家具搬走、條件不再滿足時，用途跟著消失」；7.1 節擺放原因表「箱子裡有東西的不能收」。規格沒有寫「用途消失讓容量變小、箱子裡的東西超過新容量時怎麼辦」。
- 實際行為：二級的家，主室放兩個置物箱（storage 12），主室用途設成「倉庫」（容量 15），第一個箱子存滿 15 種。收走第二個箱子（它是空的，`pickUpBlock` 只看「這一個箱子裡有沒有東西」）：主室不再滿足「兩件以上的儲物家具」，`pickUpDraft` 裡的 `pruneChoices` 把用途拿掉，第一個箱子容量掉回 12，`stashView` 回 `used: 15, capacity: 12`。搬（`moveDraft`）把箱子搬離這間房、或轉向也可以走到同一個結果。
- 重現：`engine/tests/whitebox/fixtures/B049-home-storeroom-overload.json`；會失敗的測試：`engine/tests/whitebox/B049-home-storeroom-overload.test.ts`（`it.fails`；另一條對照：沒有裝滿時收走另一個箱子沒事）。
- 規格要問（不自己裁決）：(a) 收走或搬走「讓別的箱子失去倉庫加成」的箱子時，`pickUpBlock`／`moveBlock` 擋下並寫「先把『某箱』裡超過 12 種的東西拿出來」；(b) 允許超載，現況寫進設計書（只進不出、畫面顯示超載）；(c) 超出的部分自動移到背包或丟棄。建議 (a)，和「箱子裡有東西不能收」同一個思路。
- 可能的位置（只寫推測，不改）：`features/home/place.ts` 的 `pickUpBlock`、`moveBlock`（`placeCheck`）；容量算式在 `stash.ts` 的 `capacityOf`。
- 狀態：開著。
