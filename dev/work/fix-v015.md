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

- 不做：乙 3（「不拿走裝備」時的戰敗劇情文字）。
- 乙 1 只改敵人；我方與夥伴照舊會壞。內海戰鬥會變難一點，做完量幾場回合數與勝負。
- 改內容的單只有一張能重建內容包，其餘由總指揮合併重建。Q5、Q6 不同時改 `engine.ts`。
- 驗：r53 的「戊、沒驗到」一起排進下一輪重驗。
