# B047：變更 `media.stage` 的 `add.cut` 沒有驗型別，放行之後 apply 丟 TypeError
- 發現者：cpp-tester-whitebox（M5 收尾的白箱：`M5-changes`：把每筆實際用過的變更的每個欄位換成壞值）
- 嚴重度：小問題（變更是程式自己產生的，AI 與玩家碰不到；但違反 dev/invariants.md 第 2 條「validate 放行的變更，apply 一定套得下去」）
- 規格出處：dev/invariants.md 第 1、2 條（壞的變更整串不套、狀態不變；通過 validate 的就套得下去）；dev/adr/0016（變更的 validate／apply 契約）；`core/state/changes.ts` 的 `ChangeDef.validate`／`apply` 註解。
- 實際行為：`engine/src/features/media/ops.ts` 的 `media.stage`：validate 只檢查 `add.commission`、`add.marks`、`add.people`、`add.factions`，沒有檢查 M5 收尾加的 `add.cut`（階段裡被擊落的無人機，字串陣列）。`add.cut` 是 `0`、`-1`、`1.5`、`NaN`、`Infinity`、`true`、`{}`、`{ a: 1 }` 時 validate 回空陣列，apply 的 `union(old?.cut ?? [], c.add.cut ?? [])` 對不可迭代的值丟 `TypeError: b is not iterable`（`null` 與 `undefined` 走 `?? []` 沒事；字串被攤成字元，等於把 `'x'` 當成 `['x']` 收下，也不對）。
- 重現：`engine/tests/whitebox/fixtures/B047-media-stage-cut-not-validated.json`（變更與期望）；會失敗的測試：`engine/tests/whitebox/B047-media-stage-cut-not-validated.test.ts`（`it.fails`）。`M5-changes.whitebox.test.ts` 的 `KNOWN` 把這一條擋在外面，修好之後清掉。
- 可能的位置（只寫推測，不改）：`media/ops.ts` 的 `media.stage` validate 加一條「`add.cut` 沒有就算了、有就要是字串陣列」；`readStage`（`model.ts`）讀的時候已經用 `texts()` 容錯，所以讀的那一邊沒事。
- 狀態：開著。
