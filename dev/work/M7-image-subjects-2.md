# M7-image-subjects-2（外觀性別、私密義體、獸化的 key；寫的人總指揮，2026-12-04）

- 交給：**cpp-feature**。
- 背景：M7-image-fix 回報與使用者裁決（docs/DECISIONS.md「生圖的性別與人數標籤」）。
- 要做的：
  1. **外觀性別**（不算成人的事實）：creation（主角）與 npcs（NPC、隊伍成員）各回答一條 `look.gender`，值是 `female`、`male`、`neutral` 三種之一，不標 adult。
     - 主角：照 `look.body.face_gender` 與性別推（女性、男娘、扶他、TS 多半是 female；男性是 male；臉的性別印象寫了中性的是 neutral）。推法寫成一個小表放在 creation，寫進測試。
     - NPC：照 NPC 資料的性別與外觀推，規則同上。
     - 五種性別的細節（`sex`）照舊是成人的事實，不動。
  2. **私密義體標成人**：cyberware 對 `intimate` 部位（以及其他裝在私處的部位，照 `features/cyberware/model.ts` 的 `PART_IDS` 判斷）的事實標 `adult: true`。
  3. **獸化的 key**：獸化零件和一般義體分開，key 改成 `cyberware.beast.<部位>.<第幾件>`（或你看程式後覺得更清楚的寫法，寫進 engine/data/image/README.md 的 key 慣例一節並回報）。
  4. `features/creation/subject.ts` 第 5 行過時的註解改掉（現在 sex 是標成人的事實）。
  5. `engine/tests/repro/replay.test.ts` 的 `m6-mech-duel.json` 固定檔原本就紅：hull 少了 `parts` 欄位（M7-gaps-core 加的）。照現在的程式重錄或補欄位，讓它綠；說明改了什麼。
- 可以改的路徑：`engine/src/features/{creation,npcs,cyberware}/**`（只加或改 image.subject 的回答）、`engine/tests/features/M7-image-subjects.test.ts`、`engine/tests/repro/**`（只為第 5 項）、`engine/data/image/README.md`（只改 key 慣例那一節）、`dev/invariants.md`。
- 不可以做的事：不改 `core/**`、`shell/**`、`testkit`、`ui/`、`docs/`、`engine/data/schemas/**`、`engine/data/image/*.json`；不寫任何年齡類的詞；不 commit、不 git stash。
- 不變式：暫用 1426～1428（另一張工單同時在用 1421～1425；總指揮之後壓緊編號）。
- 驗收：`tests/features/M7-image-subjects.test.ts`（含新加的：一般路由看得到 `look.gender`、看不到 `sex` 與私密義體；成人路由都看得到）、`tests/repro/replay.test.ts`、三個功能原有測試、`tests/smoke/invariants-doc.test.ts` 綠；`npx tsc --noEmit` 0 錯。回報設計書要跟著改的地方。
