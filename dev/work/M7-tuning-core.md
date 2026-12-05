# M7-tuning-core（M7-tuning-engine 與 M7-skill-mech-a 交接後的引擎收尾：TE-1、下游 B、C，MA6、MA9、MA13、MA15、MA17；總指揮 2026-12-05）

cpp-architect 自己設計、實作與測試。ADR [0061](../adr/0061-豁免算齊被動檢定-兩種抵抗的名字-群眾回答有人在看-制伏放掉失去回合-暫時遮蔽只留核心一種-拿到時選風格.md)；不變式 2637～2642。
編號：派工時最大是 ADR 0059、不變式 2626，M7-small-5 同時用掉了 ADR 0060 與不變式 2627～2636，這張接在後面。

## 1. 做了什麼

### 1.1 TE-1：戰鬥的豁免算齊被動的 { check }（ADR 0061 第一節）

- `core/kernel.ts`：被動的戰鬥修正對 `save` 改用 `saveCheckCtx(q)`：情境標籤照 `q.view.checkTags(unit, tags, other, { attr, skill })`（戰場的 `net`、`hurt`、`sync:*`，late 提供者的 `watched`／`audience:<n>`、`carry`、`mech`），加上對手的單位標籤與 `resist_lace`；基本功、屬性、對象（`target` ＝ 對手的 actor）一起交給 `checkParts`。`modParts` 與 `checkParts` 都傳 `unitTracks(q.unit)`，`per` 讀這一場的感載、生命、餘韻。
- `core/rules/passive.ts`：`checkParts` 多選填的 `tracks`。
- 戰鬥外的檢定不變；防守值那一邊不變（見 Q2）。

### 1.2 下游 C、MA15：tease 與 afterglow_none 搬回核心（第二節）

- `core/battle/rules.ts` 的 `RESIST_TAGS` 收 `tease → resist_lure`；features/combat 的 `RESIST_TAGS_EXTRA` 拿掉。
- `core/battle/run.ts`：`afterglowPer` 認得 `afterglow_none`（正的一律 0，優先於 `afterglow_double`）；`statusSave` 照 `RESIST_TAGS` 把豁免標籤對到的抵抗標籤帶上（控制類照舊帶 `resist_control`）。
- **features/tuning 只動了 `battle.ts` 的 afterglow 那一段**（拿掉 afterglow_none 的戰鬥修正與 `perLayer`）。tuning 的 `index.ts` 第 23 行、`model.ts` 第 64 行的註解還寫「修正（afterglow_none）」「戰鬥修正抵掉」，因為 M7-small-5 正在改這兩個檔，這張沒碰（見第 3 節 C）。

### 1.3 MA6：兩種抵抗的名字（第三節）

- 文件：CORE_RULES 4.3 節加「兩種抵抗」（抵抗標籤 `resist_*` 與抵抗修正 `resist`）；CHARACTER 4.5 節的標籤表那一列改寫（多 `resist_contract`、控制類的狀態）、`watched` 那一列補 netcombat；DATA 加「M7-tuning-core 加的」一段。
- 程式：`core/rules/tags.ts` 多 `RESIST_CONTROL`、`RESIST_CONTRACT`，檔頭寫兩種的分別；`MOD_KINDS` 的 `resist` 說明改成「抵抗修正」。features/combat 的 `resistOf` 改名 `resistTagBonus`；features/contract 的 `RESIST_TAGS`（和核心同名、意思不同）改名 `CONTRACT_RESIST_TAGS`（`draft.ts`、`play.ts`、`dress.ts`、`holder.ts`）；features/sink 的分段改用 `RESIST_LURE`、`RESIST_CONTROL` 常數。`resist:suppressed` 這類豁免標籤照舊。

### 1.4 下游 B：內海的群眾回答有人在看（第四節）

- 新檔 `features/netcombat/audience.ts`（`installAudience`，netcombat 的 index 裝上）：已提交的 `state.battle` 是內海的戰鬥、`battle.field` 有 `crowd:watch` 或 `crowd:rally`、問的人有單位在場上 → `{ tier: 0, by: 'netcombat' }`。

### 1.5 MA9：制伏放掉「失去回合」（第五節）

- features/combat/tactics.ts：效果 `subdue` 多 `waive`（`SUBDUE_WAIVES = ['lose_turn']`；非空、值在清單裡、不重複）。束帶、近身、精英與首領的餘韻照舊。
- 參數表 `engine/data/schemas/params/battle/subdue.json` 多 `waive`（例子多一筆）；DATA 3.1 的牽著走範例改成 `{ op: subdue, bonus: 4, waive: [lose_turn] }`。

### 1.6 MA17：暫時的遮蔽只留核心一種（第六節）

- 核心：`BattleCover.shift` 多 `turn { of, at, skip? }`（`core/types/battle.ts`）；`run.shiftCover(side, slot, levels, span, by)` 的 `span` 是輪數或 `own_turn_start`／`own_turn_end`（`SHIFT_OWN_TURNS`，`core/battle/rules.ts`）；`run.expireShifts(of, at?)`：turn.ts 在他的回合開始（失去回合也算）與結束時呼叫，`leave` 時全拿掉；拿掉時變回暴露的人排進監視。
- 效果 `cover` 多 `until`（和 `rounds` 只能寫一個；參數表 `cover.json` 兩個都寫 `onlyWhen`）。
- abilities：`cover_temp` 效果、它的計時（turn.start／turn.end／out 三個掛點）與 `ext.abilities.coverTemps` 拿掉；`params/battle/cover_temp.json` 刪除、`params/index.ts` 拿掉那一行。`engine/data/rules/abilities.json` 的跑位射擊改寫 `{ op: cover, who: self, levels: 1, until: own_turn_start }`。
- 行為和 cover_temp 不同的地方寫在 ADR 第六節的後果（打不破、不疊、跟著格子走、讀有效遮蔽要用 `coverLevel`）。

### 1.7 MA13：拿到時選風格（第七節）

- 核心 `core/content/styles.ts`（新）：`StylePick { count, from? }`、`STYLE_PICK_MAX = 3`、`stylePickProblems`、`chosenStyleProblems`、`styleData`（一個寫 `data.style`、兩個以上寫 `data.styles`）。`ItemEntry.style_pick` 與載入時的檢查（`core/content/kinds.ts`）；欄位表 `engine/data/schemas/item.json` 多 `style_pick`（例子多一筆）。
- 核心的效果 `item` 多 `styles`（`core/rules/coreEffects.ts`；參數表 `params/effect/item.json`）：拿到時寫進新那一疊的實例資料；只有寫了 `style_pick` 的物品、qty 正的時候能寫；沒寫照舊。
- features/trade：`CartLine.styles`（只對買有意義；選不同風格的是不同的列）、`planCheckout` 的檢查、`checkout` 寫 `data`、紀錄的 `buy` 帶 `styles`；`ShelfRow`、`DealView` 多 `style_pick`。
- features/gear 沒有改：`has_outfit` 本來就讀 `data.style`／`data.styles`。

## 2. 測試結果

- 新的：`engine/tests/features/M7-tuning-core.test.ts` 18 個全綠（不變式 2637～2641）。
- 搬家（`git mv`，pending 全綠後）：`engine/tests/features/M7-tuning-engine-battle.test.ts`、`engine/tests/features/M7-tuning-engine-crowd.test.ts`；連同新檔 3 檔 27 個全綠。
- 跟著改的既有測試：`M4-followups-2`（RESIST_TAGS 多 tease）、`M7-perk-stats`（被動看得到對手的單位標籤，原本鎖的是舊行為）、`M1b-review-features`、`M1b-skill-gunner-broker`、`M1b-abilities-fix3`、`W011-lost-turn-ability-timers`、`W012-W013-ability-timers`、`tests/whitebox/abilities-m1b.whitebox.test.ts`、`tests/whitebox/sweep-m1b.whitebox.test.ts` 與 W011、W012 的固定檔（cover_temp → cover 的 until；讀 `coverLevel`；到期改用 `run.expireShifts` 或真的輪回合）。
- 跑過的範圍：tests/features 裡戰鬥、內海、技能、調校、裝備、交易、契約、沉溺、甲板、召喚相關的 102 檔 3,392 個全綠（含上面的白箱兩檔）；`tests/core`、`tests/data`、`tests/smoke/invariants-doc.test.ts` 93 檔 2,196 個全綠。
- `npx tsc --noEmit` 0 錯；`python3 tools/docs/check.py` 0 個問題。
- 給下游的：`engine/tests/pending/M7-tuning-core-import.test.ts` 4 個，3 個照預期紅（轉換器還沒寫），「期望本身載得進引擎」那 1 個綠。
- 紅 0。

### 2.1 總表要列的一行（TE-1；數字都沒改）

戰鬥的豁免開始算到的被動 `check`（以前只比對豁免自己帶的標籤，現在情境標籤、基本功、屬性、對象都算）：

| 來源 | 筆數 |
|---|---|
| engine/data：`condition_defs`（狀態） | 41 |
| engine/data：`medical_rules` | 1 |
| engine/data：`sink_rules`（沉溺的分段） | 1 |
| tools/import 的產出：藥 | 15 |
| tools/import 的產出：零件 | 2 |
| tools/import 的產出：調校（聚光、忠犬、冰后、共鳴） | 4 |

## 3. 下游要接的

### A. 資料與轉換器（交 DATA-3，cpp-data）

驗收：`engine/tests/pending/M7-tuning-core-import.test.ts` 全綠後搬到 `engine/tests/data/`。

1. `it_toy_costume_swap_pack` 寫 `style_pick: { count: 1, from: [maid, idol, pictorial, xianxia, nurse, nun, knight, miko, magical_girl, vtuber, nightlife, tokko, goth, cosplay] }`（ITEMS 第 9 節的十四款，id 照 LEWD_SYSTEM 第 2 節）。
2. `it_toy_hologram_wardrobe` 寫 `style_pick: { count: 3 }`。
3. 牽著走 `nt_rel_leash_3` 的 `outside.meat.do` 寫 `[{ op: subdue, bonus: 4, waive: [lose_turn] }]`。
4. 十四款各自的價錢（「價錢照牌子」）引擎沒有寫法：照現在一個價（100），要分價就拆成十四個物品，各寫 `style_pick: { count: 1, from: [那一款] }` 或直接不選（交總指揮）。
5. `dev/reports/skill-effects.md`、`.json` 還寫 `cover_temp`（報告的快照），下次重產時會變成 `cover`。

### B. 介面（交 cpp-ui）

`ui/` 這張單不能碰，驗收寫在這裡：

1. 店的架上（`shopView().shelf`）與今天的優惠（`deals`）那一列有 `style_pick` 時，加進購物車前要問風格：`count` 是 1 用單選、大於 1 用複選且剛好 `count` 個；`from` 有寫就只列那幾個，沒寫就列 LEWD_SYSTEM 第 2 節的全部風格（中文名照那張表）。選好的放進購物車那一列的 `styles`。
2. 同一樣東西選了不同風格要是兩列（不能合併數量）。
3. 結帳的錯誤句子照 `planCheckout().problems` 顯示（例：「一夜限定要選 1 個風格。」）。
4. 背包裡帶 `data.style`／`data.styles` 的那一疊，名字後面顯示風格（例：一夜限定（女僕））。

### C. features/tuning 的兩行註解（交 M7-small-5 或下一張碰 tuning 的單）

`engine/src/features/tuning/index.ts` 第 23 行「修正（afterglow_none）」拿掉；`engine/src/features/tuning/model.ts` 第 64 行「戰鬥修正抵掉」改成「核心的 run.afterglowPer 認得」。

## 4. 問題（交總指揮）

### Q1　固定 DC、對人擲的檢定不看抵抗標籤

背景：釘住、制伏、`check` 寫 `dc` 對人擲時，只有抵抗修正（`resist`）加在 DC 上；對方身上的抵抗標籤（冰后的 `resist_lure`、沉溺的 `resist_control`）不算。對防守值擲的（`vs: { will }`）才算。後果：勸降如果寫成固定 DC，冰后吃不到抵抗。選項：(a) 照現在；(b) `run.save` 帶 `other` 時，把 `RESIST_TAGS` 對到的抵抗標籤的被動加值加在 DC 上（`statusSave` 除外，那裡的 other 是給的人）。建議 (a)，寫資料時對人的誘惑、勸降一律對防守值擲；平衡要時再開 (b)。

### Q2　防守值不看定力、意志類的被動 check.skills

背景：別人對你的意志、防火牆擲時，防守值只加抵抗標籤（`resistTagBonus`），被動的 `check: { skills: ['composure'] }` 不加。後果：「定力 +2」的狀態或調校在被誘惑時不幫忙防守，只幫自己擲的豁免。選項：(a) 照現在；(b) 防守值照 `checkParts` 的基本功也算。建議 (a)：防守值是屬性算的，混進基本功兩套數字對不上。

### Q3　對手的單位標籤和自己的情境標籤同名

背景：TE-1 照特質的做法，對手的單位標籤也對得到被動的 `check.tags`。後果：被動效果寫 `sync:deep` 這類兩邊都可能有的標籤時，對手同步深也會觸發。選項：(a) 照現在；(b) 對手的標籤加前綴 `vs:` 再比。建議 (a)，現有資料沒有撞名；轉換器遇到 `check.tags` 寫 `sync:*`、`lace*` 以外的單位標籤時警告。

### Q4　快速換裝用的時候改選

背景：ITEMS「存三套風格」可以讀成買的時候定三套，也可以讀成之後能換。這張只做了拿到時選。選項：(a) 照現在；(b) gear 加一個「換存的風格」的動作（改那一疊的 `data.styles`）。建議 (a)，等成人場景的換裝流程定了再開。

### Q5　暫時的遮蔽和原本 cover_temp 的差異

背景：見 ADR 0061 第六節的後果（打不破、同一格不疊、跟著格子走）。後果：跑位射擊比原本稍強（升的那一級打不掉）。選項：(a) 照現在；(b) shift 也吃得到傷害。建議 (a)，數字留平衡。

## 總指揮審定（2026-12-05）

- 收下：TE-1、下游 B、C、MA6、MA9、MA13、MA15、MA17。ADR 0061，不變式 2637～2642。
- TE-1 的平衡面影響列進總表：會開始在豁免裡生效的資料，engine/data 43 筆、轉換產出 21 筆，數字都沒改。
- Q1～Q5：照建議。Q5（跑位射擊稍強）列總表，留平衡。
- tuning 的 `index.ts`、`model.ts` 兩行舊註解，總指揮已改成指向核心的 `afterglowPer`。
- 下游：
  - A 併進 DATA-3 的接續，連同 27 列技能改寫一起做。
  - B 開 UI-STYLE-1。
