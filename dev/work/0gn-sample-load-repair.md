# 0gn：ui 的 M5-ui-home「示意包：開好的家」讀檔紅了

來源：工單 0gn。執行：cpp-feature。AI 關。

- 狀態：完成（待總指揮驗收、提交）
- 不變式：3025
- 最高準則：和玩家匯入的東西無關；只改讀檔修復的容錯與測試的固定資料，沒有新的檢查。
- 沒有改 `ui/src/stores/engine.ts`、核心（L0～L5）、正式包 pack.json。

## 一、根因

兩件事疊在一起，HEAD 才紅：

1. **測試的 oracle 內容不對（觸發）**：`ui/tests/home/M5-ui-home.test.ts` 的 `oracle(e)` 一律用 `[CORE_PACK, PACK]`（測試自帶的小包）建第二個引擎來讀存檔。「示意包：開好的家」這條開的是示意局（`demoPack()`），玩家站在示意包的街區地圖 `m_b_hive_2`（`m_${block.id}`，`ui/src/data/demo/world.ts`），oracle 的內容裡沒有這張地圖。這條測試以前沒紅，是因為讀檔時沒有人會去查玩家站的那張地圖。
2. **引擎的修復有一個洞（0ft 的疏漏）**：0ft 加的 `repairStreetPosition`（`engine/src/features/world/repair.ts`，`save.loaded` 掛鉤）第一步 `gridHere(k, state)` 會去查 `state.maps.at` 那份實例的地圖定義（`mapDef` 查不到就丟「沒有 X 這張地圖」）。這一步寫在 `try` **外面**；`reloadState`（`shell/game.ts`）把掛鉤丟的錯一律當「修復失敗」，整份存檔讀不進來。
   0ft 的工作紀錄自己寫的規矩是「補不了不補、不讓讀檔失敗」，`try` 只包了 `planArrive`，沒包前兩個查詢；這是和規矩不一致的漏洞，不是規格要求。

不是示意包的假設錯：示意包的地圖 id、功能安裝都沒問題，用示意內容讀回去是好的。

## 二、判斷與改法

「修復找不到東西」該怎麼辦：照 0ft 的規矩與修復本質（讀檔修復是補救，不是檢查）——**略過**，不能讓整份存檔讀不進來。換包、少裝功能之後存檔站的地圖查不到是真實會發生的情況（`reloadState` 也給換包用）；此時別的地方會各自處理，修復不該搶先把讀檔擋掉。

1. 引擎：`repair.ts` 把 `gridHere`、`blockEntry` 也放進 `try`，丟錯就回 `undefined`（不修）。行為與 0ft 其他條件不變（沒活動、沒戰鬥、在街區、不在格子上才修）。
2. 測試固定資料：`oracle(e, content?)` 加選填的內容參數；示意局那一條傳 `[CORE_PACK, demoPack()]`。其他條目維持預設。只修引擎不修測試的話，這條會綠但 oracle 用錯的內容去跑 `layoutProblems`（查的是測試小包的住處，不是示意包的），等於沒測到，所以兩邊都修。

## 三、測試

- `engine/tests/features/0gn-sample-load-repair.test.ts`（2 條）：
  1. 存檔站的那份實例的地圖定義被改成不存在（`m_ghost`）：讀檔成功；world 沒有搬人（沒有 `map.*`／`location` 的修復變更、`maps.at` 不變）；`repairStreetPosition` 回 undefined。（別的功能的修復，如橋參數，照常有。）
  2. 照舊：`maps.at` 是 null 的舊壞存檔仍被修回街區入口、一份 `save.repair`。
  還原 `repair.ts` 重跑：第 1 條紅（「沒有 m_ghost 這張地圖」），確認抓得到。
- `ui/tests/home/M5-ui-home.test.ts`：「示意包：開好的家」現在用示意內容讀回去，並真的對示意包的住處跑 `layoutProblems`。

## 四、給總指揮

- 檔案：`engine/src/features/world/repair.ts`、`engine/tests/features/0gn-sample-load-repair.test.ts`、`ui/tests/home/M5-ui-home.test.ts`、本檔。
- 建議把 0ft 的「讀檔修復找不到就略過」補進 SAVE／DATA 規格（`docs/systems/DATA.md` 的 `save.loaded` 一段）；我沒改文件。
- 其他 `save.loaded` 掛鉤（gear 的 `repairKitWear` 等）這次沒有查有沒有同樣把查詢寫在 try 之外；它們沒有讓這條紅。
