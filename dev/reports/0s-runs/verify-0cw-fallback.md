# 0s 重驗 0cw 退路帳本

自動產生（tests/real-ai；2026-12-10T09:50:48.483Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 5 | 2838 | 3107 | 2566 | 0 | 3 | 0 | 19.3 | 0.0019 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| （開局前） | 5 | narrate | 8511 | 3 | 0.0019 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 2 | （開局前） | narrate | opening/text | 2 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：network |
| 3 | （開局前） | narrate | rewrite/text | 1 |  | claude-haiku-5-5 | 8042 | end | 1419 | 1187 | 1283 | 0 | 447 |  |
| 4 | （開局前） | narrate | opening/text | 1 |  | claude-haiku-5-5 | 0 |  | 0 | 0 | 0 | 0 | 0 | 注入：refusal |
| 5 | （開局前） | narrate | rewrite/text | 1 |  | claude-haiku-5-5 | 11214 | end | 1419 | 1920 | 1283 | 0 | 504 |  |
