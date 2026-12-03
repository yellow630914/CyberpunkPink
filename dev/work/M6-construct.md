# M6-construct

- 交給：cpp-feature（sonnet）
- 目標：內海的構裝體（M3 留下的）：機師在內海啟動構裝體——吃感載的機體、要駕駛艙、打爛之後要修復。規則和現實的機甲相同，但走 netcombat 與 deck，不經 `features/mech`。
- 規格出處：ITEMS 11.6 節（構裝體的表、打爛與修復）；CYBERSPACE 4.2 節、第 5 節的機師列、6.4 節（檔位）；SKILL_TREES 機師「編隊」的內海欄；DATA 7.3 節（`class: 'body'`、`durability`、`guard_bonus`、`weapon`、`needs`、`repair_fee`）；dev/adr/0021 第二節末、W14。
- 可以改的路徑：`engine/src/features/netcombat/`（新檔 `body.ts` 與 `index.ts` 的註冊）、`engine/src/features/deck/`（構裝體的格式、打爛的記號、修復的入口）、`engine/tests/features/M6-construct.test.ts`（新）、`tests/features/M1-picks.test.ts` 的圖示清單、dev/invariants.md（885～894）。
- 可以用的介面：M6-core-hull 的 `mountHull`（`track: 'load'`）／`dropHull`／`hull.end`／`overload`；netcombat 的 `unit.ext.net`（`sync`、構裝的清單）、`gearOf`、`netcombatRules`；deck 的構裝資料與裝在甲板上的清單；`k.grid.usesOf`（修復的地方）；`k.content`（設施種類）；技能的條件 `ability`（有沒有「編隊」）。
- 不可以做的事：不改核心；不 import `features/mech`；不改現實的機甲；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **格式**：deck 的構裝 `class: 'body'` 收 `durability`（級的陣列或一個數）、`guard_bonus`、`weapon`（一件構裝的 id 或內嵌）、`needs: ['unique:cockpit']`、`repair_fee`、`slots: 2`、`traits`（`gate_trace_5`、`lasting_plus_1`、`deep_only`、`no_move`，照 ITEMS 11.6 的四款，封閉的鍵）。打爛的記號存在 deck 的狀態（那一件構裝 `wrecked: true`）。
2. **啟動** `net.body`（netcombat 註冊，內海的戰場；3 點、每場一次）：條件一條一個原因——甲板上裝著一件構裝體、而且裝著駕駛艙（`unique:cockpit`）；那一件沒有打爛；同步（基本功）≥ 構裝體的級；學了「編隊」（條件 `ability`；沒有人註冊就當作有）；這一場還沒啟動過。`mountHull`：`track: 'load'`、`hp` ＝ 構裝體的耐久、`armor` 是 0（防護另外用 `guard_bonus` 加，`k.battle.modifier` 的 `guard` 或 netcombat 既有的防護加法）、`ap: 2`、`turns` ＝ 2＋同步（`lasting_plus_1` 再 +1）、武器換成構裝體的那一件、`backlash` 照 netcombat 現在的檔位（20% × 檔位倍率）、`owner: 'netcombat'`。`deep_only`：深檔以下開不了；`no_move`：啟動期間不能換位；`gate_trace_5`：啟動時這一趟的追蹤度 +5（有 trace 量表才加）。
3. **停機與損毀**：過載 → 停機一回合（和現實同一條）；`hull.end` 的 `break` → 感載 +15、deck 記那一件 `wrecked`、這一場不能再啟動；其餘原因照常結束。
4. **修復**：deck 的入口 `deck.body_repair`：站在帶 `construct_shop: true` 的設施（大街的構裝店「備品庫」這一類；資料欄位）照表價、一個晚上（時間）；自己修一半的錢、一個晚上、介面檢定 DC 10＋級 × 2，失敗錢照扣隔天再試；修好拿掉 `wrecked`。費用 ＝ 滿耐久 × 每點的修理費（I 12、II 40、III 130、IV 480）× 修理係數 × 0.5，四捨五入到十位（規則表 `deck_rule.body_repair`）。
5. **W14**：打在構裝體上的那一份不加沉溺（核心已經這樣做；這一張只要測得到）。

## 驗收條件（`engine/tests/features/M6-construct.test.ts`；測試自帶兩件構裝體、一件駕駛艙）

- 五個條件各自擋下、原因句對；啟動之後神經與快感傷害先扣構裝體、回灌照檔位、本人不加沉溺；換檔之後回灌跟著變。
- `deep_only`、`no_move`、`lasting_plus_1`、`gate_trace_5` 各自生效。
- 打爛：感載 +15、記 `wrecked`、登出之後啟動不了（原因「構裝體還沒修好。」）；修復兩條路（送修、自己修的成功與失敗）的錢與時間對。
- 現實的戰場沒有 `net.body`。
- 拿掉 `deck`：`net.body` 沒有可以啟動的構裝體，其餘內海戰鬥照常。
- netcombat、deck 既有的測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

M6-core-hull。

## 完成時回報

改了哪些檔、測試結果、ITEMS 11.6 的「耐久就是構裝體自己的感載上限」怎麼讀（這一張讀成 `hp`）、和 SKILL_TREES 機師內海欄對不上的地方。
