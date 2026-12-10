# 0s 重驗 0cw 退路帳本

自動產生（tests/real-ai；2026-12-10T12:43:16.441Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 8 | 4785 | 5914 | 3128 | 1564 | 5 | 0 | 37.2 | 0.0037 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| （開局前） | 8 | narrate | 15391 | 5 | 0.0037 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 2 | （開局前） | narrate | opening/text | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 3 | （開局前） | narrate | rewrite/text | 1 |  | claude-haiku-5-5 | 11184 | end | 1595 | 1574 | 0 | 1564 | 665 |  |
| 4 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：refusal |
| 5 | （開局前） | narrate | rewrite/text | 1 |  | claude-haiku-5-5 | 11164 | end | 1595 | 1770 | 1564 | 0 | 646 |  |
| 6 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |
| 7 | （開局前） | narrate | opening/text | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：hang |
| 8 | （開局前） | narrate | rewrite/text | 1 |  | claude-haiku-5-5 | 14804 | end | 1595 | 2570 | 1564 | 0 | 622 |  |
