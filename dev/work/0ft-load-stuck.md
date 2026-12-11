# 0ft：做完委託之後「現在不在街區上」（出口、任務、休息都動不了）

來源：待修 0ft（`dev/待修清單.md`；測試 session 瀏覽器回報 K1，`origin/claude/0s-real-ai:dev/reports/0s-feature/commission-combat.md` 問題 1）。
執行：cpp-feature。AI 關。

- 狀態：完成（待總指揮驗收、提交）
- 不變式：2994
- 最高準則：和玩家匯入的東西無關；只修位置狀態，沒有新的檢查。
- 沒有改 `ui/src/stores/engine.ts`、核心（L0～L5）、正式包 pack.json。

## 一、根因

和「存檔、讀檔」無關，**做完委託那一刻**位置就丟了，存檔只是把壞掉的狀態原樣存下來（測試 session 沒有試過不讀檔直接點出口，所以不確定；引擎測試證實不讀檔也會）。

- 玩家的位置是兩份資料：`state.location`（哪一區、哪一塊街區、哪個設施）與 `state.maps.at`（站在哪一張格子地圖的哪一格）。左邊的格子地圖、出口、任務的放行都看 `maps.at`；`location` 只管名字。
- 進副本時，副本的地圖是一張一張開的（`openMap` 把 `maps.at` 換成副本地圖）；每個階段做完（`milestone`）把那張副本地圖關掉，關的時候 `maps.at` 設成 `null`；下一階段再開新的。最後一個階段做完之後 `finish` **沒有把人放回去**：`maps.at` 一直是 `null`，`location` 還寫著「b_hive_atrium、F1」。
- 失敗與撤退不會這樣：它們用 `rewind`（回到進去之前的快照），位置跟著快照回來。只有「做完」這條路沒有人接。
- 結果：`gridHere` 回 null → 畫面「現在不在街區上」、`gridWalk` 丟「現在不在格子地圖上。」、任務標記的位置（`placeOfState` 看格子）找不到人在哪，說「到天井市場去。」。休息、露宿與格子無關，但人沒有格子，走路與任務都做不了，玩家只能一直卡著。
- 順帶一個發現：任務線（阿蓮「帳」）進副本時，人是站在**阿蓮雜貨的店裡**（店的小地圖實例，owner `world.room`）；放回去的位置要是「進去那一刻站的那一格」，不能假設是街上。

重現（`engine/tests/features/0ft-load-stuck.test.ts`）：正式世界、蜂巢出身，接阿蓮「帳」的「押金」，三階段打完、動手檢定過，委託 `readRun` 變 null 的那一刻 `state.maps.at === null`。

## 二、改法

1. **預防（`engine/src/features/commission/`）**
   - `Run.back`（`model.ts`，選填）：進副本那一刻的 `state.maps.at`（`enterDraft` 記）。進去時不在格子地圖上就沒有這欄。
   - `backCell(state, run)`（`run.ts`）：做完時要放回的格子——有 `back`、現在 `maps.at` 是 null、那份實例還在才回，不然 null。
   - `finish`（`run.ts`）：`backCell` 有值就多一筆 `{ op: 'map.at', to }`（接在 activity.end 的變更後面）。
   - 在店裡進副本的，做完回到店裡同一格（店的實例離開時才關，副本期間還在）；街上進的回街上。`location` 整趟沒有動，不用改。
2. **舊存檔自救（`engine/src/features/world/repair.ts`、`index.ts` 一行掛鉤）**
   - `save.loaded` 讀檔修復 `repairStreetPosition`：`location.block` 是這份內容有的街區、不在格子地圖上（`gridHere` 是 null）、沒有戰鬥、**沒有任何活動在進行**，就用 `planArrive(block)` 站回那塊街區的第一個入口（有實例沿用，看過的格子留著；店的實例照 planArrive 的規矩關掉；`location.facility` 清掉）。報告 `save.repair`（system）一份。
   - 有活動時不補：副本兩個階段之間、內海面、事件視窗、戰敗三選一，人本來就可以不在格子地圖上。補不了（版面站不上去）不補、不讓讀檔失敗。
   - 這是 world 讀 world 自己的資料（`state.ext.world` 的實例記錄），沒有新增跨功能 import。
3. 取捨（沒做的）：
   - 沒有用 `turn.end` 在執行中補：許多測試與流程的狀態是「有 location 沒有格子」，會到處多出報告。
   - 舊存檔裡「進行到一半的副本」（沒有 `Run.back`）做完時 `backCell` 回 null，人還是 null；那一份存檔要再存讀一次才會被讀檔修復補上。不另外做（舊存檔的相容照使用者 2026-12-05 的規矩只做最小）。
   - 舊存檔自救是站回**街區入口**，不是做完那一刻站的地方（舊存檔沒有記）；玩家站在街區的第一個入口。

### 二之補（總指揮驗收發現：簾後館 smoke 兩條紅）

簾後館結算、落幕後也是同一類 bug：網內的一趟（netrun）走完把自己那張網內地圖關了，`maps.at` 變 null；netrun 本來只有「導演開的固定子網」才記出發的格子（`NetRun.from`），簾後館等館開的一趟沒有記，所以走完人不在任何格子地圖上，修復讀檔又把人搬到街區入口，存讀前後就不等價（`tests/smoke/m4-curtain.test.ts` 的 after-settle、after-fall）。
- `netrun/start.ts`：`from`（出發時站的一般格子地圖）改成除了委託（`origin.by === 'commission'`，它自己有 `Run.back`、階段之間本來就沒有格子）之外的所有起點都記，不再要求是導演開的固定子網。收尾 `closeDraft` 原本就會放回。
- `netrun/close.ts` `onDefeatAccepted`：館方演的戰敗（`staged`，簾後館落幕；人留在原地不被送走）接受之後也放回 `from`。一般戰敗接受之後人去哪由戰敗自己的移動決定，不放。
- 讀檔修復的條件沒有放寬也沒有再加：仍是「沒活動、沒戰鬥、不在格子地圖上、location 有街區」。這種狀態在修好來源之後正常存檔不會出現（簾後館、委託之外的網內入口：迷宮、暗礁、群落、沉船等的相關測試全過）；只有真的動不了的舊壞存檔會被搬。
- 檢查過會讓 `maps.at` 是 null 的其他結束路徑：委託（本單）、網內的一趟（本節）、車廂 `transit`／要地 `sites`／潛入 `dive`／家 `home` 都自己有放回的變更（原始碼裡有 `map.at`），測試未發現問題。

## 三、測試

`engine/tests/features/0ft-load-stuck.test.ts`（6 條，跑約 20 秒；第 6 條是簾後館一趟走完回到報名時站的格子、存讀相同）：

1. 押金做完：`maps.at` 等於進去前的格子（阿蓮雜貨的店裡）、`location` 不變；出店、走到街上的出口換街區。
2. 做完、快速存檔、讀檔：還在那一格、沒有多的修復報告、出口走得動（K1）。
3. 舊版壞存檔（做完後把 `maps.at` 改成 null 再讀）：讀檔後站回街上入口、`save.repair` 一份、沿用原本那份街區實例（不另開）、出口走得動；再存再讀不會再修。
4. 不該修的：副本進行中、副本兩個階段之間（`maps.at` null 但活動在）讀檔不動、沒有修復報告。
5. `backCell`：沒有 `back`、人已站在別的地圖、實例不見，都回 null。

拿掉兩處修正（finish 的 map.at、save.loaded 掛鉤）重跑，1、2、3 三條紅，4、5 綠，確認測試真的抓得到。

## 四、給總指揮

- `ui/src/stores/engine.ts` 不用改。
- UI 提示（可另開單）：畫面「現在不在街區上」沒有救援按鈕；現在引擎兩邊都補了，應該不會再出現，不需要。
- 規格：`docs/systems/COMMISSIONS.md` 沒有寫做完之後人在哪裡；建議補一句「做完回到進副本前站的那一格」（我沒改文件）。
