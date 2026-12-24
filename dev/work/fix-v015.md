# v0.1.5 工單

使用者 2026-12-24「都照建議放 v0.1.5」。v0.1.4 的 tag 推了再派。子代理用 Opus；先往外查影響範圍；不 commit、不 stash。編號指 `r53-triage.md`。

| 單 | 代理 | 內容 | 主要的檔案 |
|---|---|---|---|
| Q1 | cpp-feature | 機甲開賣（`mech-shops.md`）；甲 2 的代號（引擎與換裝預覽） | `features/mech`、`tools/import/base_rules.py`、`ui/src/lib/garageView.ts` |
| Q2 | cpp-feature | 甲 1 蜜腺線接得到、甲 3 投降的開場、甲 4 升階那句、甲 10 的文字；乙 2 改抗議的說明 | 內容文件、`features/defeat`、`features/work` |
| Q3 | cpp-architect | 甲 5、甲 6 給 AI 的請求；甲 8 現金與帳戶互換 | `shell/ai`、`features/director` |
| Q4 | cpp-feature | 乙 1：內海敵人最後一件構裝不壞，改成傷害骰少 1 顆 | `features/netcombat/jam.ts` |
| Q5 | cpp-ui | 甲 7 快照分頁讀引擎、甲 9 匯入落點；丙的版面 | `ui/src` |
| Q6 | cpp-architect | 走一格第 4～7 條（`dev/reports/perf/walk-step.md`）：走路中先不存檔，停下來才存；單獨驗 | `ui/src/stores/engine.ts`、引擎的複製 |
| Q7 | cpp-architect | 給 AI 的請求補主角與 NPC 的性別 | `shell/ai` |
| Q8 | cpp-feature | 機甲後續（使用者 2026-12-24）：①墳場買的殘骸帶著骨架原本的武器（stock），退役標售的照舊不帶；買之前的說明與預覽寫得出帶什麼；②選機師時隊友只列有機師路數的，主角不受限；引擎也要擋，不能只在畫面上藏 | `features/mech`、`ui/src/lib/garageView.ts`、買機甲的畫面 |

- 不做：乙 3（「不拿走裝備」時的戰敗劇情文字）。
- 乙 1 只改敵人；我方與夥伴照舊會壞。內海戰鬥會變難一點，做完量幾場回合數與勝負。
- 改內容的單只有一張能重建內容包，其餘由總指揮合併重建。Q5、Q6 不同時改 `engine.ts`。
- 驗：r53 的「戊、沒驗到」一起排進下一輪重驗。

## 共同規則

- 照 `dev/work/fix-long.md` 的共同規則。先在現在的版本重現或確認，再改；往外查同一個原因還會影響哪裡，同類的一起修，寫明查了什麼。
- 不 commit、不 stash、不切分支。要建內容包時在自己的 worktree（`/tmp/claude-0/s/236196172884/scratchpad/<單號>/wt`，node_modules 用符號連結，做完先拆連結再移除），正式的 `pack.json`、`content.generated.ts` 由總指揮重建。
- 六張同時在改：只動自己那一列的檔案；要碰別張的檔案，寫在交回裡、不要改。`ui/src/stores/engine.ts` 只有 Q6 能改。
- vitest：`flock /tmp/cpp-vt1`（或 2、3）、`--maxWorkers=1`、`NODE_OPTIONS=--max-old-space-size=3072`，只跑相關檔；tsc 用 6144，不和 vitest 同時跑。沒有「Tests」那一行就不算過。
- 不變式寫「待編號」，不改 `dev/invariants.md`、`dev/待修清單.md`、`DECISIONS.md`。文件增減行數時照 `tools/import/lore_reref.py` 的說明；`lore_entry` 要是 328。
- 成年、沒有血腥、沒有懷孕；不加提示詞規則、不審查 AI 的正文；說明和引擎不一致時改說明。
- 介面的改動要在瀏覽器裡看過；觸控照手指座標點，不用會自動捲動的點法。
- 交回用中文：原因、怎麼改、改了哪些檔、測試實際輸出、玩家會感覺到的變化、沒驗到的、待編號不變式、要使用者決定的。
