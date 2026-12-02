# B044：0020 第十三節的掛點表寫的幾個答覆，程式裡沒有
- 發現者：cpp-tester-smoke（M5 冒煙，掛點表逐列對程式）
- 嚴重度：小問題（文件與程式不一致；沒有功能因此壞掉：沒有人答的掛點當沒有）
- 規格出處：dev/adr/0020 第十三節「功能對功能的掛點」表：`channel.episode` 的答覆者「idol、abilities」；`opinion.moves`、`opinion.passives`、`opinion.open` 的答覆者「abilities、channel、idol」
- 實際行為：用 `createKernel(allFeatures()).hooks.owners(…)` 問，現在的答覆者是：`channel.episode` → `idol`（`abilities` 走的是衍生數值 `episode_bonus` 的 provider，不是這個掛點）；`opinion.moves` → `abilities`（沒有 `channel`、`idol`）；`opinion.passives` → `abilities`、`idol`（沒有 `channel`）；`opinion.open` → `abilities`、`idol`（沒有 `channel`）。其餘各列（`media.*`、`opinion.check`、`away.jobs`〔home、idol〕、`away.terms`〔contract〕、`home.people`〔contract〕、`craft.stock`〔home〕、`bill.collect`／`bill.settled`〔home、away〕、`defeat.options`〔media〕）和表一致；每一個掛點的宣告方都有 `declare module '../../core'`；答覆方都沒有 import 宣告方。`social.feed` 現在沒有答覆者（表上寫「之後的線索池、npcs」，符合）。
- 重現：`engine/tests/smoke/m5-layers.test.ts` 的 `it.fails('B044：…')`。沒有種子（靜態檢查）。
- 規格要問（不自己裁決）：表是想要的設計（`channel` 要答輿論戰的招與被動、`abilities` 要答 `channel.episode`），程式漏做？還是程式的做法（衍生數值、只有 idol 答）才是本意，表要改？
- 可能的位置（只寫推測，不改）：`features/channel/index.ts`（沒有 `opinion.*` 的 `hooks.on`）；`features/abilities/`（沒有 `channel.episode` 的 `hooks.on`）。
- 狀態：開著。
