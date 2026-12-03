# M6-netrun-sink

- 交給：cpp-feature（sonnet）
- 目標：一趟網內的行程（netrun）認第三種壓力條 `sink`（沉溺：每個人自己一條），與沉船帶的 `pursuit: false`、拔線表；之後的沉船帶、深海、永晝園只給數字。
- 規格出處：DATA 第 10 節「區的規則表的壓力欄位」（全部）；CYBERSPACE 8.1 節「壓力條」「壓力條的種類」「沉溺條怎麼漲」、8.5 節（追蹤度與拔線的表）、8.6 節（拔線、倒下）、8.9 節「沉溺怎麼漲」；CORE_RULES 4.3 節（沉溺、下限、溺感）；dev/adr/0021 第十節、W56～W58。
- 可以改的路徑：`engine/src/features/netrun/`（`model.ts` 的 `NetRegion` 與 `regionProblems`、`rules.ts`、`close.ts`、`nodes.ts`、`fight.ts`、`rounds.ts`、`index.ts`；新檔 `sink.ts`）、`engine/tests/features/M6-netrun-sink.test.ts`（新）、dev/invariants.md（1078～1087）。
- 可以用的介面：M6-core-seams 的 `sink.before` 的 `mult`／`cap`；核心 `sinkUpChanges`、`track` 條件、`run.save`；netrun 既有的探索回合、休息點、安全點、登出、戰鬥結束的結算、`netrun.round`／`netrun.close`；角色的 `sink`（`actor.sink`）。
- 不可以做的事：不改核心；不寫沉船帶、深海、永晝園自己的規則（它們是資料或各自的功能）；`trace` 區的行為逐位元組不變；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵（`net_region`）

- `pressure`：`'trace' | 'sink' | 'none'`（檢查改三個值）。
- `pursuit?: boolean`（只有 `trace` 區可以寫，預設 true）：`false` 時追蹤度照漲，但 30、60、90 的門檻不發增援、不發 `pressure` 觸發點、不定位。
- `sink?`（`pressure: 'sink'` 必填，沒有就過不了檢查）：`{ enter, layer, layer_deep?, deep_from?, step?: { every, add }, battle, pleasure_mult, hit_cap, unplug: { base, div, cap, fail }, lock?: { at, basic, dc } }`（DATA 第 10 節的表；`dc: 'grade'` 照等級）。
- `unplug_trace?: Array<{ max, dc?, load?, sink?, blocked?: true }>`（W58；`trace` 區用：照追蹤度找第一列，`blocked` 是不能拔線）。

## 要做的

1. **不開追蹤度**：`sink` 區開一趟時不寫 `trace` 量表；追蹤度的效果（AI、玩家）與管理行動（擦痕跡）回「這裡沒有追蹤度。」（和迷宮館一樣）；AI 給的追蹤度整筆拿掉。
2. **沉溺的各項**（每個人各算、各自夾 `hit_cap`、走 `sinkUpChanges`）：進區 `enter`（一次）；每進一層 `layer`（從 `deep_from` 起用 `layer_deep`）；探索回合每累計 `step.every` 個 `+step.add`（整趟累計；休息點與安全點的時間不算）；每場戰鬥結束 `battle`（戰鬥結束時還在場上與倒下的每一位，W57）；倒下 +2（`netrun.close` 或戰鬥的結算；W57）；拔線失敗 `unplug.fail`。都寫進那一份報告的變更，結果句一句「沉溺 +3（進到第二層）。」。
3. **快感的倍率**：回答 `sink.before`：這一場戰鬥是這一趟 `sink` 區開的（`origin.ext.net.run` 對得上）時 `mult = pleasure_mult`、`cap = hit_cap`。
4. **拔線**：`sink` 區的 DC ＝ `unplug.base` ＋ 沉溺 ÷ `unplug.div`（捨去），最高 `unplug.cap`；失敗沉溺 +`unplug.fail`、這一層不能再拔（只能走到安全點）。`lock`：沉溺 ≥ `at` 的人每層開始過 `basic` 的檢定（DC 照等級），失敗這一層不能主動拔線（原因「他不想走。」照 8.6 的方向寫）。`trace` 區有 `unplug_trace` 時照表（DC、失敗的感載與沉溺、`blocked`）。
5. **`pursuit: false`**：門檻照記（`t30` 等），但不接 `netrun.pressure`、不發觸發點、不定位。
6. **給畫面的**：`netrunView` 多 `pressure: 'trace' | 'sink' | 'none'`、`sink: Array<{ id, name, value, over100 }>`（每個人的沉溺；超過 100 給 `over100`，畫面顯示「100＋N」）、拔線的 DC。

## 驗收條件（`engine/tests/features/M6-netrun-sink.test.ts`；兩筆測試區：深海的數字、永晝園的數字）

- 深海的數字：進區、換層、走十個探索回合沉溺都不動（使用者裁決）；快感命中 +1、夾在 6；倒下 +2；拔線失敗 +1、這一層不能再拔。
- 永晝園的數字：四層的增量 +2＋3、+3、+4、+4（`deep_from: 3`）；每 4 個探索回合 +1（休息點的時間不算）；每場戰鬥結束每人 +1；快感 ×1.5 進位、夾 6；`lock` 80 以上的人失敗不能主動拔線。
- `sink` 區沒有追蹤度：量表沒有、效果被拒、擦痕跡的原因句對。
- `pursuit: false`：追蹤度到 90 不定位、不發觸發點；`unplug_trace` 照表。
- 拔線 DC 最高 25；沉溺可以超過 100、`over100` 對。
- `pressure: 'sink'` 沒寫 `sink` 過不了檢查；`pursuit` 寫在 `sink` 區過不了檢查。
- `trace` 區、迷宮館、簾後館的測試全部原樣過；`npx tsc --noEmit` 0 錯。

## 依賴

M6-core-seams。

## 完成時回報

改了哪些檔、測試結果、CYBERSPACE 8.1 與 DATA 第 10 節對不上的地方（例：`unplug.fail` 與 `fail_sink` 的鍵名）。
