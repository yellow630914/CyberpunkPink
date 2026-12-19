# 0lf-B：r43 的迷宮館三項（加碼、熔斷場地說法、審判兩格）

來源：測試 session 的 r43 重驗（錯誤 4、5 與「審判打兩格時兩個目標都是自然 20」）。做的人：cpp-feature（子代理）；不提交；沒碰委託／探索（0lf-A）、`ui/src`、`ui/src/stores/engine.ts`（0lf-C）、核心 L0–L5。

## 逐項：原因 → 修法

### 1 迷宮館加碼（錯誤 4）

原因（兩個）：

1. 出現條件：事件 `nt_isle_bonus` 的 `where` 只寫 `region: maze`，`enter_floor` 在每一層第一步都發，所以最後一層（館主廳）也會跳；開場寫「這一層與下一層的獎勵都會更豐厚」，最後一層沒有下一層，句子不實。CYBERSPACE 8.2 的三層表也只寫前庭（「加碼可能在這裡出現」）。
2. 效果：接受只留旗標 `isle:double_reward`、`isle:forced_deep`（EVENTS_CITY 當初寫「只留旗標給 AI 敘述，沒有倍率與檔位限制的效果」），**整個引擎沒有任何地方讀這兩個旗標**（`isle:half_bonus` 也一樣），所以紀錄只有「接受。」、獎金還是 450。

修法：

1. 資料：`where` 補 `layer: [前庭, 迴廊]`（轉換器 `tools/import/dict/events.json` 的 `where_extra`；`engine/packs/base/pack.json` 照轉換器重建，驗過 build_all 的結果和這個檔逐位元組一樣；`docs/content/EVENTS_CITY.md` 的說明同步）。enter_floor 的 `where.layer` 本來就是這一層的名字，不用改引擎。
2. 效果（`engine/src/features/maze/`，沒動核心）：迷宮館在 `report.after` 讀 `isle:double_reward`（×2）與 `isle:half_bonus`（×1.5），記下是在第幾層接的（計數器 `maze:<id>:boost`、`:boostpct`），清掉旗標，發一份 `maze.bonus` 報告，寫出「加碼管哪幾層」。管接到的那一層與下一層：開寶箱（含寶箱怪打贏之後）的籌碼乘倍率，紀錄寫「原本幾枚」；最後一層（館主廳）在範圍內時（在迴廊接受），破關獎金與獎品室的籌碼也乘，結算句寫「館方的加碼算在最後一層」、`MazeResult.boost`、摘要多「加碼 ×2」。結算後計數器歸零。同一趟只算第一次；不在迷宮館時旗標不碰。`mazeView` 多 `boost` 欄、`prize` 預估已含加碼。
3. `isle:forced_deep`（同步檔位強制「深」）仍然沒有機制，只留旗標；沒有補。

### 2 迷宮館倒下後說法矛盾（錯誤 5）

規則（依據）：CYBERSPACE 8.2「館方的熔斷設定讓倒下不加沉溺（6.7 節的「沉溺 +2」不算），也不會有人被扣線。感載與餘韻是真的，打完照樣帶回現實」；6.7／2.4「倒下：身體昏迷，一個小時內不能再潛入」；6.5「重創：記是哪一件構裝，帶到下一場」都沒有為熔斷場地免除。引擎也是這樣做的、並有測試守著（`M3-netcombat-out.test.ts`「safe：核心不加沉溺，這裡照給」、不變式 143、179）。所以**重創、破損與一個小時的冷卻是對的，錯的是文字**。

原因：`netrun/close.ts` 的 `SUMMARY.defeat` 寫「熔斷的場地沒有真的倒下」，和同一份報告後面的「重創」「不能再潛入」矛盾；「重創：緋的構裝破損」只寫角色名，沒說是哪一件；「一陣子不能再潛入」不說多久。

修法：

- `netrun/close.ts`：`SUMMARY.defeat` 改成「館方的熔斷保護：沒有加沉溺、沒有人被扣線。倒下的人身體還是要歇，暫時不能再潛入。」（後面接迷宮館自己的「你被送回了館方的回復室。押金沒收了…」，不再重複回復室。）
- `netcombat/jam.ts`：重創的紀錄寫出構裝名：「重創：緋的構裝「X」破損（要修理）」（單位記了 `carry` 就寫名字；沒記是哪一件的照舊寫「構裝破損」）。
- `netcombat/out.ts`：「一陣子不能再潛入：」改成「一個小時內不能再潛入：」（照規則表 `burn_minutes` 寫，`burnSpan`：60→一個小時、120→2 個小時、其餘寫分鐘）。
- `docs/systems/CYBERSPACE.md` 8.2 補一句：熔斷只擋沉溺與扣線，倒下的冷卻與重創照給。

### 3 審判打兩格兩個目標都是自然 20：不是 bug，照舊

依據：COMBAT_SYSTEM「打相鄰幾格的武器」（含構裝「審判」）：「只擲**一顆 d20**，每個人各自拿這個骰面比自己的迴避；**傷害骰擲一次**，每個打中的人各自扣自己的護甲」；dev/adr/0126；核心 `core/battle/run.ts` 的 `areaAttack`（`natural: main.natural`）與 `netcombat/actions.ts` 的註解「一擊只擲一顆 d20」。兩個目標都顯示「自然 20」就是同一顆骰，是規格要的。沒改程式、沒加測試。

## 改的檔

- 引擎：`engine/src/features/maze/{model,ops,index,view}.ts`、`engine/src/features/netrun/close.ts`、`engine/src/features/netcombat/{jam,out}.ts`
- 資料：`engine/packs/base/pack.json`（一行）、`tools/import/dict/events.json`、`docs/content/EVENTS_CITY.md`、`docs/systems/CYBERSPACE.md`
- 測試：`engine/tests/features/M3-maze.test.ts`（加 0lf-B-1～8、11）、`engine/tests/features/M3-netcombat-out.test.ts`（0lf-B-9）、`engine/tests/features/M3-netcombat-jam.whitebox.test.ts`（0lf-B-10）、`engine/tests/features/0lf-b-pack.test.ts`（新，0lf-B-12、13）、`tools/import/tests/test_0lf_b.py`（新）

## 新不變式（4308～4320）

1. （不變式 4308）0lf-B-1　**在前庭接受加碼**（旗標 `isle:double_reward`）：迷宮館在那份報告之後發 `maze.bonus`、記計數器（接到第 1 層、200%）、清掉旗標；紀錄寫「前庭」與「迴廊」加倍，不提破關獎金。測試：`M3-maze.test.ts`。
2. （不變式 4309）0lf-B-2　**加碼管接到的那一層與下一層**：前庭接受，前庭與迴廊的寶箱籌碼加倍（紀錄寫原本幾枚），館主廳照舊。測試：同上。
3. （不變式 4310）0lf-B-3　**討價還價成功（`isle:half_bonus`）加五成**：4 枚變 6 枚。測試：同上。
4. （不變式 4311）0lf-B-4　**在迴廊接受**：管迴廊與館主廳，破關獎金乘 2（`MazeResult.boost`、結算句、摘要「加碼 ×2」），前庭的寶箱不加倍；結算後 boost 計數器歸零。測試：同上。
5. （不變式 4312）0lf-B-5　**沒有加碼、或加碼沒管到最後一層**：破關獎金照舊（S 評價 450），沒有 `boost` 欄。測試：同上。
6. （不變式 4313）0lf-B-6　**同一趟已經接過**：再來的旗標不再記、也清掉（`maze.bonus` 結果 `ignored`）；不在迷宮館時旗標原樣不動、不發報告。測試：同上。
7. （不變式 4314）0lf-B-7　**寶箱怪打贏之後的籌碼照加碼乘**。測試：同上。
8. （不變式 4315）0lf-B-8　**熔斷場地全隊倒下的結算句**不說「沒有真的倒下」；寫沒加沉溺、沒人被扣線、倒下的人暫時不能再潛入。測試：`M3-maze.test.ts`。
9. （不變式 4316）0lf-B-9　**倒下的紀錄寫「一個小時內不能再潛入」**（熔斷場地也一樣；`burn_minutes` 改了照著寫）。測試：`M3-netcombat-out.test.ts`。
10. （不變式 4317）0lf-B-10　**重創的紀錄寫出是哪一件構裝破損**（單位記了 `carry`）；沒記的照舊寫「構裝破損」。測試：`M3-netcombat-jam.whitebox.test.ts`。
11. （不變式 4318）0lf-B-11　**迷宮館每一層第一步的 `enter_floor`**：`where` 是 `{ face: net, region: maze, layer: 前庭／迴廊／館主廳 }`。測試：`M3-maze.test.ts`。
12. （不變式 4319）0lf-B-12　**正式包的 `nt_isle_bonus` 的 `where.layer` 是前庭、迴廊**（迷宮館的層名去掉最後一層）：館主廳對不上；開場「這一層與下一層」的每一層都有下一層。測試：`engine/tests/features/0lf-b-pack.test.ts`、`tools/import/tests/test_0lf_b.py`。
13. （不變式 4320）0lf-B-13　**`nt_isle_bonus` 接受留 `isle:double_reward`、討價還價成功留 `isle:half_bonus`**，就是迷宮館讀的那兩個旗標（`FLAG_DOUBLE`、`FLAG_HALF`）。測試：`0lf-b-pack.test.ts`。

受影響的既有不變式：143（safe 場地不加沉溺：沒改，說法補在結算句）、179（熔斷場地打輸：行為沒改，只改摘要文字）、188（重創的紀錄多了構裝名）、4044（`nt_isle_bonus` 開場：文字沒改，`where` 多了 `layer`）。`MazeView` 多一欄 `boost`、`MazeResult` 多可選欄 `boost`（ui 沒有字面量建構，不受影響）。

## 驗證

見交回報告。
