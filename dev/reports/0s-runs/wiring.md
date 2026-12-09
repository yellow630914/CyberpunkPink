# 0s 接線檢查

自動產生（tests/real-ai；2026-12-09T11:58:05.203Z）。金額照 tests/real-ai/kit.ts 的價目表估。

## 合計

| 呼叫 | input | output | cache 讀 | cache 寫 | 錯誤 | 拒絕 | 耗時（秒） | 估計花費（US$） |
|---|---|---|---|---|---|---|---|---|
| 3 | 910 | 752 | 0 | 0 | 2 | 0 | 0.3 | 0.0005 |

## 每一步

| 步驟 | 呼叫 | 任務 | token | 錯誤 | US$ |
|---|---|---|---|---|---|
| 自由行動 | 1 | judge | 0 | 1 | 0.0000 |
| 自由行動（重試） | 2 | judge、reward | 1662 | 1 | 0.0005 |

## 每一次請求

| # | 步驟 | 任務 | 鏈/步 | 試 | 成人 | 模型 | ms | 停 | in | out | c讀 | c寫 | 字 | 錯誤 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 自由行動 | judge | c1/judge | 1 |  | claude-haiku-5-5 | 204 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |
| 2 | 自由行動（重試） | judge | c1/judge | 1 |  | claude-haiku-5-5 | 0 | end | 910 | 752 | 0 | 0 | 266 |  |
| 3 | 自由行動（重試） | reward | c1/reward | 1 |  | claude-haiku-5-5 | 108 |  | 0 | 0 | 0 | 0 | 0 | bad_request：請求不被接受（模型名稱、參數或請求大小有問題）（HTTP 400）。 output_config.format.schema: For 'object' type, 'additionalProperties' must be explicitly set to false |

## 觀察

- 第一次 status=paused；步驟：roll:done judge:failed hint:waiting person:waiting reward:waiting relate:waiting text:waiting apply:waiting
- status=paused；步驟：roll:done judge:done hint:done person:done reward:failed relate:fallback text:waiting apply:waiting
