# 0lh-A：代勞不把人放進死角（實玩報告 r44 錯誤 1）

- 原因：`skipStand`（`engine/src/features/commission/goal.ts`）有守衛的段站在崗位「上、右、下、左第一個站得上去的格子」（`standNear`，`guards.ts`）。押金第 2 段（`map_office_small`、崗位 G1 在 (7,2)）第一格是上邊 (7,1)：右邊牆、左邊掩體 O、下邊是守衛，只有守衛那一格出得去。守衛站的格子照規則走不進去（走格規則 `blockerAt`），選「繞過去」只是這個守衛不再問，格子照樣擋路，所以點哪裡都不動；「等一格」同理。
- 修法：`standNear` 多一個選用參數 `{ blocked, goals }`，在相鄰格裡挑守衛格當牆（上鎖的門當作打得開）也走得到 ★ 的一格，其次是走得到出入口，再不行取走得到的格子最多的；`skipStand` 傳這一段所有守衛的 G 與 ★。資料（地圖座標）沒有改；沒有守衛站 ★ 旁邊的分支與 fight 的 ★ 照舊。
- 測試：`engine/tests/features/0lh-a.test.ts`。
