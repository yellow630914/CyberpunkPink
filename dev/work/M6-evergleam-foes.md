# M6-evergleam-foes

- 交給：cpp-feature（sonnet）
- 目標：永晝園與深海的敵人「碎片」：DATA 6.2 的格式（`fragment`、`form_a`／`form_b`、`constructs[].marks`、`adult`）在 enemies 收與正規化；六個效果記號〔縛〕〔灌〕〔挑〕〔疊〕〔範〕〔染〕在 netcombat 實作。只用 10～12 筆**測試資料**，不寫進 `engine/data`。
- 規格出處：DATA 6.2 節（碎片的格式與五筆示意）；CYBERSPACE 8.7 節（記號的表、雙形象、篩選關掉時）、8.9 節「敵人：流竄 AI 的碎片」、8.6 節「深海的敵人」；ENEMIES 第 9 節；dev/adr/0021 第十一節、W78、W79。
- 可以改的路徑：`engine/src/features/enemies/`（`kinds.ts` 的格式、`forms.ts` 的正規化）、`engine/src/features/netcombat/`（新檔 `marks.ts`、`model.ts` 的規則、`index.ts`）、`engine/tests/features/M6-evergleam-foes.test.ts`（新）、dev/invariants.md（1133～1142）。
- 可以用的介面：enemies 既有的 `forms: { a, b }`、`neutral`、`pickForm`（擲 A／B 的規則、對 `male` 一律 A、篩選關掉時的中性外觀）；`k.content`（`rogue_ai` 的 `filter`）；`tagsAllowed`；netcombat 的構裝效果、`run.addLoad`、`run.applyStatus`、`overload` 掛點、`run.gainSink`；地圖實例的 `ext.taint`（evergleam 寫，這一張只讀）。
- 不可以做的事：不改核心；不 import evergleam、deep；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 敵人資料（`kind: 'program'`）多：`fragment: { source: string | null, axis, zone, tag, class: 1 | 2, lord: boolean }`、`form_a`、`form_b`（`{ name, desc, attacks: string[] }`）、`constructs[].marks?: ('bind' | 'pour' | 'tease' | 'stack' | 'area' | 'taint')[]`、`adult: true`（碎片一律）。`rank` 只能 `minion` 或 `elite`（`boss` 只有原點的首領：`fragment.zone: 'origin'` 時可以）。
- 規則表 `mark_rule`（netcombat，`overridable`；W79）：`bind`（行動點 −1、不能換位；打倒那個敵人或隊友花 1 點在相鄰解開）、`pour`（感載 ×1.5）、`tease`（感載 −2 最少 1、目標下一次命中 −1）、`stack`（這一擊灌到過載時多疊一層餘韻）、`area`（對方每個人各 +3 感載）、`taint`（地圖實例 `ext.taint` 時命中的人沉溺 +1）。
- 戰鬥狀態（資料）：`mark_bind`、`mark_tease`。

## 要做的

1. **格式與正規化**（W78）：`form_a`／`form_b` 載入時轉成 `forms: { a, b }`（`attacks` 照 `constructs` 的順序對到每一件構裝的名字，`moves` 的鍵是構裝的 id）；兩種寫法都寫是錯誤；`fragment.source` 的流竄 AI 被內容篩選關掉時這一筆不出現（遭遇的抽法與 `pick` 都略過它）；`adult` 一律 true。
2. **記號**：netcombat 的構裝攻擊命中時，照那一件的 `marks` 各自套（多個記號都套）；`bind` 用狀態、解開的行動 `net.unbind`（1 點，相鄰的隊友；`icon: 'unbind'`）；`tease` 的「下一次命中 −1」用狀態到他下一次攻擊；`stack` 聽 `overload`（這一擊造成的）；`area` 對全隊每人一次（各自結算）；`taint` 只在 `ext.taint` 的地圖實例（永晝園）生效、走 `run.gainSink`（所以也吃 `sink.before` 的倍率與夾值）。
3. **層主與位階**：`lord: true` 的可以當層主；當層主時由發起的功能在 `netrun.foe_ref` 把 `rank` 升成 `boss`（evergleam）；在深海只當 `elite`（deep）。這一張提供 `fragmentsFor(k, state, { axis?, zone?, lord? })`（過篩選之後的清單），給 deep 與 evergleam 用（**它們不 import enemies**：放在 enemies 的匯出，給測試與 view 用；功能之間經 `k.content` 讀內容自己過濾——這一張在回報寫清楚過濾的規則，讓兩邊照抄）。

## 驗收條件（`engine/tests/features/M6-evergleam-foes.test.ts`；DATA 6.2 的五筆加歡迎回來廳、湯屋各再三筆，共 11 筆）

- 正規化：五筆的 `forms` 逐項對；兩種寫法都寫被擋；`rank: 'boss'` 只有原點的過得去。
- 雙形象：對 `male` 一律 A；其他照固定亂數 B 60%／A 40%（400 場的分布）；篩選關掉某一類時排除；兩個都排除時中性外觀；數值不隨形象變。
- 篩選：關掉 `npc_spotlight` → 聚光燈與麥克風都不出現。
- 記號：六種各一條；`taint` 在沒有 `ext.taint` 的地圖不生效；`area` 對全隊；`bind` 解開兩種方式。
- netcombat、enemies 既有的測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

M6-netrun-sink（`taint` 走的 `sink.before`）。排在第十四步：M6-deep（第十五步）要用碎片的格式。

## 完成時回報

改了哪些檔、測試結果、內容過濾的規則（給 deep 與 evergleam）、ENEMY_ROSTER「永晝園的住客」要補的數字欄位。
