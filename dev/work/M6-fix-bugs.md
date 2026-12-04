# M6-fix-bugs（M6 收尾修正批・bug；寫的人 cpp-architect，2026-12-04）

- 交給：**不要整張派給一個代理，按組派**（組別、檔案範圍、前置與並行都在 `dev/work/M6-fix-review.md`「施工分組」與 `dev/work/M6-plan.md`「修正的排程」）。每一組派工時把 review（或 core）的那一段加上這裡那一組的段落一起交給它。
- 目標：dev/bugs 的 B072～B080、B083、B090～B094、B110～B115 全部修好，B043 由介面那張修；每一條的重現測試轉成正式測試（`it.fails` 改 `it`；現況釘住的那一條一起改成新行為；pending 的固定檔搬進主套件）。
- 規格出處：每一條各自寫在下面；總依據 dev/bugs/ 對應的報告、dev/adr/0022（F1～F14）、docs/DECISIONS.md「2026-12-04 M6 收尾裁決」。
- 不可以做的事：同 M6-fix-review（不改 `docs/`、`ui/`、核心〔甲組除外〕、冒煙檔〔甲二除外〕；不 commit；不 import 別的功能；設計書沒寫的停下來回報）。
- 不變式與 ADR：用各組在 M6-fix-review／M6-fix-core 的號段（甲 1247～1259、乙 1260～1274、丙 1275～1289、丁 1290～1304）；ADR 寫進 0022 文末各組的「實作補記」。
- 一覽：**共 22 條**。這張寫細節的 9 條：乙組 B078、B079；丙組 B072、B075、B076、B077、B080、B093、B115。其餘 13 條的修法已經寫在 review、core、ui 那幾張（照下表找）。

## 歸屬

| bug | 一句話 | 組 | 修法寫在 |
|---|---|---|---|
| B043 | ui 直接 import 引擎功能的內部檔（現在 4 處：quest/model、mech/parts、creation/model ×2） | 己（介面）；引擎的匯出在乙 11、丙 8、丙 10 | M6-fix-ui 第 B 節；轉正：`tests/smoke/m5-layers.test.ts` 那條本來就是 `it`（現在紅），改完就綠 |
| B072 | `start.rogue` 查錯種類 | 丙 | 本張第 3 節；冒煙那條由甲二轉正 |
| B073 | 群落裡任務線被潛入擋 | 丁 | M6-fix-review 丁 11；冒煙那條由甲二轉正 |
| B074 | 事件 `move { net }` 走完不在格子圖上 | 丁 | M6-fix-review 丁 10；冒煙那條由甲二轉正 |
| B075 | 「推超過一半」只看 `counters` 欄位 | 丙 | 本張 |
| B076 | 讀寫索引的 `slice(7)` | 丙 | 本張 |
| B077 | 結局不是物件不報錯 | 丙 | 本張 |
| B078 | 快取格同一件兩人用，戰後扣兩次 | 乙 | 本張 |
| B079 | `wearing` 寫 `$pc` 的原因句 | 乙 | 本張 |
| B080 | 身材帶三帶都 0 過得了載入 | 丙 | 本張 |
| B083 | 戰鬥結算「。。」 | 甲一 | M6-fix-core 甲一 6 |
| B090 | 沉溺區裡事件給的追蹤度（內建）沒拿掉 | 甲一＋丁 | M6-fix-core 甲一 2（`refuse`）＋M6-fix-review 丁 12 |
| B091 | 欠整備費改上限，耐久與狀態沒跟 | 乙 | M6-fix-review 乙 1 |
| B092 | 深海事件的沉溺沒夾在 `hit_cap` | 丁 | M6-fix-review 丁 7（裁決 2） |
| B093 | 私處舊格式夾帶別的鍵 | 丙 | 本張 |
| B094 | 回灌 .5 的浮點 | 甲一 | M6-fix-core 甲一 7 |
| B110 | 「整備」只抬上限 | 乙 | M6-fix-review 乙 1 |
| B111 | `mech_grant` 的耐久不滿 | 乙 | M6-fix-review 乙 1 |
| B112 | `mech_strip` 不看在不在身邊 | 乙 | M6-fix-review 乙 2 |
| B113 | 同輪兩份草稿整份換掉 `gear.wardrobe` | 甲一＋乙 | M6-fix-core 甲一 1（重算）＋M6-fix-review 乙 8（`claims`、轉正） |
| B114 | 同輪兩份草稿整份換掉 `ext.quest` | 甲一 | M6-fix-core 甲一 1（轉正也在那裡） |
| B115 | 任務點結果的敘述「。。」 | 丙 | 本張 |

## 乙組

### 1. B078　快取格的同一件東西：開打時分配、戰後累計扣（ADR 0022 F8；EQUIPMENT 4.1）

- 位置：`features/gear/battle.ts` 的 `quickFor`（15 行）、開打時的回答（33、48 行一帶）、`onEnd`（約 44～70 行）。
- 修：
  - 放的時候照舊只比自己（`gear.quick` 的 validate 不改：快取格是指向背包的「預留」）。
  - 開打時：照隊伍順序（`state.party`，主角在前）分配，記一份「已經帶進去的」：每個人最多帶 `背包數量 − 前面的人帶走的`；帶不到的那幾格這一場是空的（不改他存檔裡的快取格）。
  - 戰後 `onEnd`：`gone` 提到迴圈外（全隊共用），`take = min(用掉的, countItem − 已扣)`；後面的人的 `fitQuick` 也用扣過的數。結束報告一定套得上。
- 轉正：`tests/features/M6-gear.whitebox.test.ts:121` 的 `it.fails` 改 `it`；「B078 的現況」「B078 的前提」兩條照新行為改（前提那條若描述的是放的時候都過，照舊成立就留著）。
- 新測試：背包 1 包、兩人的快取格都放那一包：開打時只有主角帶著；戰後扣 1；背包 2 包時兩人各帶一包、各用掉，戰後扣 2；現實與網內各一條。不變式一條（戰鬥裡全隊快取格的同一件合計不超過背包）。

### 2. B079　`wearing` 寫 `actor: '$pc'` 的原因句

- 位置：`features/gear/wearing.ts` 約 187～188 行（`describe`）。
- 修：和 `testClause`（約 129 行）同一個寫法：`actor` 是 `'$pc'` 時用 `state.pc`。順手看同檔其他讀 `c.actor` 的地方，有一樣的漏洞一起改。
- 轉正：`M6-gear.whitebox.test.ts:261` 的 `it.fails` 改 `it`；「B079 的現況」那條照新行為改。

## 丙組

### 3. B072　`start.rogue` 查流竄 AI（裁決 9 的一半；審查必修 2）

- 位置：`features/quest/check.ts` 約 424～426 行（`start.rogue` 用 `npcRef`）。
- 修：改查內容種類 `rogue_ai`（`k.content.hasKind('rogue_ai')` 不成立時照「還沒有內容種類」的寫法給一句；問題句「start.rogue：查不到流竄 AI <id>」）。**先 grep** `features/quest` 裡其他用到 `start.rogue` 的地方（敲門、灰掉原因、名字），查名字也改讀 `rogue_ai`。
- 測試：`tests/features/M6-quest-start.test.ts` 的 rogue 線改用 rogue_ai 的 id（現在是 `npc_ai`）；新測試：門町的 `rg_tw6_rel`（情境 `evergleam_door`）的線載入得進來、門前有「敲門」。冒煙 `tests/smoke/m6-whitelist.test.ts:86` 由甲二轉正（丙組跑一次確認會過，不改檔）。

### 4. B075　「同一個計數器推超過範圍一半」也算效果寫法

- 位置：`features/quest/check.ts` 約 370 行 `nodeProblems` 的 `perNode`（只走 `r.outcome.counters`）；約 97 行 `takeOutcome` 已經會讀效果裡的 `counters`。
- 修：抽一個小函式「這個結果推了哪些計數器、各多少」（`outcome.counters` 加上 `outcome.effects` 裡 `kind === 'counters'` 的 `values`），兩處共用。
- 轉正：`tests/features/M6-quest-check.whitebox.test.ts:370` 改 `it`。

### 5. B076　讀寫索引把 `story:wall` 記成 `all`

- 位置：`features/quest/check.ts` 約 616 行 `scanOther` 的 `v.key.slice(7)`。
- 修：改 `slice('story:'.length)`（同檔上面寫旗標那一處一起改成同一個寫法）。
- 轉正：`M6-quest-check.whitebox.test.ts:386` 改 `it`。

### 6. B077　結局不是物件要報錯

- 位置：`features/quest/model.ts` 的 `endingsOf`（先 `filter(isRecord)`，濾光了補 `done`）；`check.ts` 約 471 行的格式檢查拿到的是濾過的。
- 修：格式檢查改走原始的 `entry.endings`（`Array.isArray(entry.endings) ? entry.endings : []`），每一筆不是物件的報「endings[<i>] 要是 { id, ... }」；id 的收集與報酬仍用 `endingsOf`。`endingsOf` 只在 `endings` 沒寫（undefined）時補 `done`。
- 轉正：`M6-quest-check.whitebox.test.ts:111` 改 `it`；「B077 的現況」那條照新行為改。

### 7. B080　身材帶的權重三帶都 0 要在載入時擋

- 位置：`features/npcs/model.ts` 的 `figureProblems`（約 487 行只查每一帶 `>= 0`）。
- 修：合併預設之後三帶的權重加起來要大於 0，否則「figure.weights 至少要有一帶大於 0」。不改 `generate.ts`。
- 轉正：`tests/features/M6-npcs.whitebox.test.ts:223` 改 `it`；「B080 的現況」那條照新行為改。

### 8. B093　私處的舊格式只收 `options`、`text`（ADR 0022 F9）

- 位置：`features/creation/lookPrivate.ts` 約 77～84 行（`isLegacyPrivate` 那一支）。
- 修：舊格式（有 `options` 鍵）那一支加「鍵只能是 `options`、`text`」，多了別的鍵整份擋下，原因句照新格式那一句（「私處沒有「<鍵>」這個欄位。」）。不做「兩種格式混寫時各查各的」。
- 轉正：`tests/boundary/M6-look.boundary.test.ts:91` 的三條改 `it`；「B093 的現況」那條照新行為改。

### 9. B115　任務點結果的敘述「。。」（要甲一第 6 項）

- 位置：`features/quest/run.ts` 結算結果時把效果的 `lines` 接到 `quest.node` 報告的摘要（先 grep `summary` 找接的地方）。
- 修：改用核心的 `joinSentences`（`core/util/text.ts`），不要求每個 `describe` 拿掉句號。同功能裡其他把句子串起來的地方（`lines.join('')` 一類）一起看，會出「。。」的都換。
- 測試：`quest_demo` 的 gate 結果帶 `contract_end`，摘要沒有「。。」（新測試寫在 `M6-fix-quest-people.test.ts`；探針沒有 `it.fails`）。

## 驗收

- 上面每一條的 `it.fails` 都改成 `it` 而且綠；「現況」的釘子測試已照新行為改（不刪掉，改寫成新行為的斷言）。
- 固定檔：`tests/whitebox/fixtures/B07x-*.json`、`tests/boundary/fixtures/B093-*.json` 留在原處（它們是測試的輸入，不是重播固定檔）；B091 的搬家見 M6-fix-review 乙 1。
- 每一條在 dev/bugs 的報告末尾把「狀態：開著」改成「狀態：已修（M6 收尾修正批・<組>，<一句做法>）」。
