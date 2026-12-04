# M7-engine-followups-2（cpp-architect；總指揮 2026-12-04；收 M7-deferred-entry 回報要引擎補的）

1. `prepView`：準備好的預備技能的剩餘時效、提示文字、對象名字（`PreparedEntry` 現在只有 id、scope、key、target）。
2. 擂台的今天的對手：每日的對手名單與級別（內容種類或規則表；種子決定，讀檔重來相同）；介面現在用示意包的固定五個（`ui/src/data/demo/arena.ts`），補了之後換掉。
3. 擂台的格子 use：`grid.here.uses` 列 `arena.enter`（介面現在在 MainScreen 自己用 `arena.options()` 判斷）。
4. 擂台的內容篩選：擂台屬哪個題材標籤，`arenaOptions`／`arenaBlock` 在 `contentOff` 含它時擋下（照 LEWD_SYSTEM 第 6 節與內容篩選的慣例）。
5. 任務鏈的名字：`ChainTemplate` 加 `name`（照 TaskDef 的做法），介面 `ui/src/lib/chainView.ts` 的 `CHAIN_NAMES` 改讀引擎。
- 不改既有規則；不變式接在區域狀態那張之後（等它回報再分配）。
