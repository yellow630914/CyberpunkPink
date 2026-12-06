# ADR 0071：任務的效果沿用事件的主角代號（`$pc.corp`、`$pc.fixer`、`$pc.fixer_npc`），quest 在結算前換一次，不 import director

- 工單：dev/work/M7-small-17.md（M7-small-15 問題 1 與總指揮審定，選 (a)）
- 日期：2026-12-06
- 不變式：2682～2684（dev/invariants.md「M7-small-17」）
- 改掉的：新檔 `engine/src/features/quest/roles.ts`；`quest/run.ts` 的 `Run.effects` 多一步換代號；`quest/convert.ts` 的 `validateEffects` 對含主角代號的效果略過格式檢查

## 背景

ADR 0070 讓事件可以寫 `$pc.corp` 等代號（導演問掛點 `director.role`，creation 替主角回答），但任務的效果由 `quest/convert.ts` 轉成引擎的效果、`quest/run.ts` 直接交給 `k.effects.resolve`，中間沒有換代號這一步，所以任務寫不出「前公司的好感 +3」「第一個中間人的親密度 +N」。總指揮選 (a)：quest 在轉換、結算效果之前用同一套機制換一次。

## 決定

### 一、換代號放在 `Run.effects`，所有任務效果都走這一個口

`Run.effects(list)` 是任務結算的唯一入口（任務點結果、結局 reward、期限 on_expire、extra、進入任務點的 dress、feed／later 都經過它），在 `k.effects.resolve` 之前呼叫 `settlePcTokens`：

1. 沒有任何效果用到主角代號 → 原樣，不問掛點（舊的任務零影響）。
2. 有 → `pcIds` 問掛點 `director.role`（`actor` 是主角），得到 `{ 'pc.corp', 'pc.fixer', 'pc.fixer_npc' }`，加上 `pc` ＝ 主角 id，交給核心的 `fillPlaceholders` 換。
3. 換完還有 `$pc…` 的（沒有那個屬性）：那一筆**整筆略過**，不報錯、不進 `res.errors`。這和事件的規則（`director/tokens.ts` 的 `settleTokens`）一致：非企業出身沒有 `$pc.corp`，同一份結果的其他效果與旗標照常結算。
4. `feed`、`later` 例外：只換、不略過（句子裡的代號留給結算換名字，與事件接縫同一個慣例）。

載入時（`convertEffects` 的 `refs` 檢查）含 `$pc…` 的效果只查「種類有沒有人註冊」，不跑效果自己的格式檢查（key 是代號、查不到勢力），和事件的 `effectItemProblems` 一致。

### 二、不 import director：問掛點在 quest 自己寫一小段

分層規則：L6 之間不直接 import。事件那一側的 `roleAttrs`／`withRoleAttrs` 在 `director/roles.ts`，quest 不能用。能共用的部分都共用了：

- 掛點 `director.role`（`HookMap` 的宣告在 director，型別全域可見；quest 只呼叫 `k.hooks.run`，不 import）；
- 回答的功能 creation（只替主角答，不用改）；
- 換代號的函式 `fillPlaceholders`（核心）。

重複的只有約十行「對主角問掛點、把 `{ 屬性: 值 }` 整理成 `pc.<屬性>`」（`quest/roles.ts` 的 `pcIds`）。**要完全不重複，要把 `roleAttrs` 搬進核心（L1～L4）**，那是核心改動，不在這張單的範圍；留給總指揮決定（見工單的問題 1）。

### 三、只認 `$pc` 與 `$pc.<屬性>`

任務沒有登場角色（`$a`～`$d`）也沒有觸發點帶來的代號（`$faction`、`$npc`），所以不換別的代號。別的 `$` 字串（`$500`、`$a.faction`）照舊原樣，不當成主角代號、也不略過那一筆。

### 四、任務文件怎麼寫（給 DOC-Q4、DOC-Q5、IMP-47）

照事件的寫法，`kind { 欄位: 值 }`；位置參數（資料裡）照 DATA 14.6 的表。效果的種類是 `favor`（勢力的好感，鍵是勢力）、`affinity`（人的親密度，鍵是 NPC）、`hostility`（勢力的敵對值），鍵都叫 `key`；**沒有收 `faction` 欄位的「好感」效果**。對照表在工單與 DATA 14.4 節「任務效果的主角代號」。

## 不做的

- 不加新的代號（`$pc.fixer_npc` 以外的中間人屬性、前公司的名字等）：要時再由 creation 多答一欄。
- 條件不用代號（條件讀 `origin { corp, fixer }`，ADR 0070）。
- 不改 `director.role` 的格式與 creation 的回答（ADR 0070 已定）。
