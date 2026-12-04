# M7-district-aftermath

- 交給：cpp-feature
- 目標：委託做完時，照「怎麼做的」與目標勢力，在委託的那一區加區域狀態（委託的餘波）。
- 規格出處：DOWNTIME 6.1 節（來源「委託的餘波」：在舊港殺了胭脂堂的人 → 舊港「火拼」）；COMMISSIONS 第 8 節（路線與後果的表）；dev/adr/0025；不變式 1517。
- 相依：核心那一半已經做完。不靠 M7-district-data（驗收測試自帶假資料；預設的那一條寫的 `gang_war` 在資料到了之後才真的生效，資料沒有那一種時略過）。可以和其他幾張平行。
- 可以改的路徑：
  - `engine/src/features/commission/model.ts`（`CommissionRules.aftermath`、`DEFAULT_COMMISSION_RULES`、`ruleProblems`、`commissionRules`）
  - `engine/src/features/commission/close.ts`（新增 `aftermathEffects`；`settleDone` 套用）、`engine/src/features/commission/index.ts`（匯出 `aftermathEffects`）
  - `engine/data/rules/commission_rules.json`（加同樣的 `aftermath`，資料要等於預設：`tests/data/M2-data-rules.test.ts` 驗）
  - `engine/data/schemas/commission_rule.json`（欄位表加 `aftermath` 一格；寫法照 `engine/schemas/README.md` 與同一張表的其他陣列欄位；`tests/data/schemas.test.ts` 要照舊過）
  - 做完把 `engine/tests/pending/M7-district-aftermath.test.ts` 搬到 `engine/tests/features/M7-district-aftermath.test.ts`
- 可以用的介面：
  - 效果 `district_state`（核心；`engine/src/core/rules/district.ts` 的 `DistrictStateEffect`）：`{ kind: 'district_state', state, district, source: 'commission', days? }`；內建的來源（`effectCtx(k, state, { source: 'builtin' })`）不受 AI 的限制。
  - 狀態查不查得到：`k.content.has('district_state', id)`（核心的種類 `DISTRICT_STATE_KIND`）。
  - 勢力的類別：`k.content.get('faction', id)?.class`（corp、street、public）。

## 要做的

1. `CommissionRules` 加 `aftermath: AftermathRule[]`，`AftermathRule = { state: string; faces?: Array<'meat' | 'net' | 'opinion'>; target_class?: string[]; days?: number }`。
   - 預設 `[{ state: 'gang_war', faces: ['meat'], target_class: ['street'] }]`（暫定：COMMISSIONS 第 8 節「有階段走了現實：目擊者、監視畫面」＋ DOWNTIME 6.1 節的例子）。
   - `ruleProblems`：`aftermath` 有寫時要是陣列，每一條：`state` 是 id（`isId`）、`faces` 是 `meat`／`net`／`opinion` 的非空陣列、`target_class` 是 `corp`／`street`／`public` 的非空陣列、`days` 是 1～60 的整數；不合格的訊息以 `aftermath ` 開頭（後面接一個半形空格，例：`aftermath 第 2 條的 faces 只能寫 meat、net、opinion`；`commissionRules` 用第一個空格前的字判斷哪一欄壞了）。
   - `commissionRules`：寫了而且合格就整張換掉，否則用預設（複製一份）。
2. `aftermathEffects(k, state, info: { district: string; route: RouteEntry[]; target_faction?: string }): Effect[]`（`close.ts`，匯出）：
   - 照 `commissionRules(k).aftermath` 的順序，每一條：狀態查不到 → 略過；`faces` 有寫而 `route` 裡沒有任何一段的 face 在裡面 → 略過；`target_class` 有寫而目標勢力沒有、或它的 class 不在裡面 → 略過。
   - 對上的回 `{ kind: 'district_state', state, district: info.district, source: 'commission', ...(days !== undefined ? { days } : {}) }`（鍵的順序照這個寫，測試用 toEqual）。
3. `settleDone`：`k.effects.has('district_state')` 而且 `run.def.district` 有值時，`aftermathEffects(k, state, { district: run.def.district, route: run.route, ...(run.def.target_faction ? { target_faction: run.def.target_faction } : {}) })` 用內建的來源 validate、resolve，沒有錯就把 changes 與 lines 接在敵對值與歷練點的後面（寫法照同一個函式裡的 hostility）；`result` 多一個 `aftermath: <加了哪幾種狀態的 id>`（空的不寫）。
4. 更新 `close.ts` 檔頭與 `settleDone` 的註解（出處 DOWNTIME 6.1、COMMISSIONS 第 8 節）。

## 不可以做的事

- 不改 `engine/src/core/**`。
- 功能之間不互相 import。
- 輿論戰的區域狀態**不在這張**：OPINION 第 9 節的「大勝時改變一個區幾天」由議題資料的 `on_end` 直接寫效果 `district_state`（不用寫程式）。
- 委託失敗與撤退沒有餘波（COMMISSIONS 第 8 節：沒有部分完成，失敗回退）。
- 不改既有測試的判準。

## 驗收測試

- `engine/tests/pending/M7-district-aftermath.test.ts`；必須全部通過。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts M7-district-aftermath`。
- 另跑：`npx tsc --noEmit`；`npx vitest run tests/features/M2-commission-close.test.ts tests/features/M2-commission-run.test.ts tests/data/M2-data-rules.test.ts tests/data/schemas.test.ts`；分層檢查 `npx vitest run tests/core/layers.test.ts`。

## 完成時回報

改了哪些檔、測試結果、規格與這張工單對不上的地方。
