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

## 做完了（2026-12-03，cpp-feature）

- 新檔：`engine/src/features/netcombat/body.ts`（`net_body` 啟動、停機、打爛、四款特性、回灌；`index.ts` 註冊並匯出、`ready` 檢查 no_move 要有狀態 `body_heavy`）、`engine/src/features/deck/body.ts`（打爛的記號、修復 `deck.body_repair`、`construct_shop` 設施、格子上的「送修」「自己修」）、`engine/tests/features/M6-construct.test.ts`（44 條）；不變式 885～894。
- 改的舊檔：`netcombat/model.ts`（規則表 `netcombat_rule.body`：`bodyRules`、`DEFAULT_BODY_RULES`）、`netcombat/sync.ts`（`setGear` 末尾呼叫 `refreshBodyBacklash`，2 行）、`deck/model.ts`（構裝體格式、`DeckExt.wrecked`、規則表 `deck_rule.body_repair`：`bodyRepairRules`、`DEFAULT_BODY_REPAIR`）、`deck/battle.ts`（單位的構裝多帶 `wrecked`、`onEnd` 把打爛的記進 `ext.deck.wrecked`，和用掉的腳本合在同一筆）、`deck/state.ts`（構裝體沒寫 `slots` 當 2）、`deck/kinds.ts`（`weapon` 的引用檢查）、`deck/view.ts`、`deck/index.ts`。
- 行動 id 是 **`net_body`**，不是工單寫的 `net.body`：既有的 `M3-netcombat`、`M3-netcombat-out` 規定內海的行動 id 都是 `net_` 或 `adm_` 開頭。圖示鍵 `body`（`modes: ['net']`，不在 `actionsFor('meat')` 裡，`M1-picks` 的清單不用改）。
- **和工單不一樣的地方**：
  - 構裝體的防護 `guard_bonus` 放在 `hull.armor`（工單寫 `armor: 0`、另用 `guard` 修正加）：核心已經在 `damage` 算 `hullArmor`，而且停機、開艙時自動不算；多一條修正只會重複。
  - 構裝體的欄位都**不是載入時必填**（`M3-deck*` 的既有測試只寫 `class: body`）；沒寫耐久或武器的，`net_body` 擋下並說「資料不完整」。
  - 「耐久就是構裝體自己的感載上限」讀成 `hp`（核心 `mountHull` 的 `hp`，track `load`）：不是機師的感載上限。
  - `durability` 的陣列：第 1 項是 I 級、照甲板夾過的等級取，比陣列長取最後一項。
  - 專屬構裝「駕駛艙」：甲板上 `class: unique` 而且 id 或 `series` 叫 `cockpit` 的構裝，或單位帶標籤 `unique:cockpit`（SKILL_TREES 與 ITEMS 11.7 沒說招牌能力怎麼給這件，先留兩條路）。
  - 「編隊」的技能 id 預設 `sk_pilot_formation`（`netcombat_rule.body.ability`，可蓋）。
  - 自己修的價 ＝ 表價 × `self_pct`（50%）；規則算的修復費只在構裝體沒寫 `repair_fee` 時用；修理係數用構裝體的 `repair_coef`（沒寫 1），不讀牌子表。
  - 「一個晚上」＝ 480 分鐘（`body_repair.minutes`）。
  - 停機：內海過載是閃斷、不是失去回合，所以停機到「他下一個自己的回合開始」就恢復，那一回合不給 `hull.ap`、不倒數（和現實同一條程式）。
  - 規則表的新欄位不併進 `NetcombatRules`、`DeckRules`（`M3-data-rules` 逐格對照資料檔），各自用 `bodyRules`、`bodyRepairRules` 讀；資料檔補欄位是 M6-data-rules 的事。
- **不做／留下**：原廠修復（夜鶯的守門人 ×1.5、當場修好、會登記）；天使像的「沒有安全限制：回灌另外 +10%」（不在工單的四款封閉特性裡）；介面畫面（構裝體的啟動鈕、修復入口）。
- 回報的紅燈：`tests/data/M5-data-rules.test.ts` 的 `channel_rule` 一條（資料檔缺 `overdraw`，和這一張無關）。
