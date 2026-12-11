# 0gv：FIX-ui-3 街區圖抽查的紅燈

## 根因
正式包街區圖（70 塊）實際筆數：wall 2864、half_cover 156、cover 35、water 111、door_locked 0。
`door_locked` 變 0 是 0ff（39a9814）有意為之：街區與橋接區版面的 `%` 改用圖例當 door（不變式 2987），
街區圖上不再有鎖著的門。資料照規格，是測試的期望過時。

## 改動
`ui/tests/fix/FIX-ui-3.test.ts`「正式包的街區圖抽查」：必有清單由 half_cover、cover、water、door_locked
改成 wall、half_cover、cover、water，並加一條 door_locked 為 0（對應 2987）。
檢查意義不變：這張圖上每一種走不過去的格子，畫出來都不像地板。鎖著的門的畫法仍由同檔的逐種測試與樣式表測試守著。

## 不變式
無新增。
