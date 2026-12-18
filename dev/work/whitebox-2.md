# 白箱第 2 批：fixer、commission、quest、leads、series、director

範圍與做法見 `dev/work/whitebox-plan.md` 第 2 批；起點是 `dev/reports/whitebox/coverage-0.md`。測試都在 `engine/tests/whitebox/wb2-*.whitebox.test.ts`，每條測試的名字寫它測的規格（文件與節）。

## 覆蓋率（分支，限定這六個資料夾）

| 功能 | 前 | 後 |
|---|---|---|
| commission | 87.0% | 87.7% |
| director | 89.4% | 90.2% |
| fixer | 87.2% | 89.1% |
| leads | 73.2% | 86.4% |
| quest | 88.2% | 88.9% |
| series | 73.8% | 90.3% |
| 合計 | 86.6% | 88.8% |

（前後是同一組測試量的，數字和 coverage-0.md 的全套數字不同：這裡只跑了和這六個資料夾相關的測試。）

## 補的測試（187 條）

| 檔 | 條數 | 內容 |
|---|---|---|
| `wb2-leads` | 62 | 線索與 `lead_rule` 的格式、載入檢查、線索事件開不開得起來、過期、`clue` 效果、`lead` 條件、買消息、牆報、讀橋與線人、狀態的讀法 |
| `wb2-series` | 56 | 系列的格式（34 種壞寫法）、載入檢查、中間人路的報酬、發出的路、成員狀態與可見、`series` 條件、三種變更、故事系列的委託成員（B122）、事件成員記 seen |
| `wb2-fixer` | 38 | 中間人的變更 23 種格式錯誤、`scout_reveal`、營業時間的字、待處理清單、AI 接縫的退路 |
| `wb2-director` | 12 | 待處理清單、看窗外、打贏才給、`rumor` 的格式、導演的三種變更 |
| `wb2-commission` | 10 | 跨段記住開過的門、副本裡的地名、任務鏈的路由與 `relate.cast` |
| `wb2-quest` | 9 | 任務點「在哪、幾點」的提示：時段換鐘點、出沒表、營業時間的每條退路 |

## 不變式（4009～4015）

總指揮編號後搬進 `dev/invariants.md`；測試裡寫「不變式（待編號）W2-n」。

| 暫號 | 內容 | 測試 |
|---|---|---|
| 4009 | 白箱第 2 批： **線索的格式與退路**：`leadProblems` 與 `lead_rule` 的每一種壞寫法都擋（含載入時事件沒有 `lead` 觸發點、不存在的效果與條件種類）；線索事件的 `where` 或 `requires` 不成立時只回一句、不記 done、線索留著；`clue` 效果揭不到時夾掉並提醒、不重複得知；買消息錢不夠灰掉、硬買丟 `ActionBlocked`；做完的線索不會過期 | `tests/whitebox/wb2-leads.whitebox.test.ts` |
| 4010 | 白箱第 2 批： **系列的格式與狀態**：`seriesProblems` 34 種壞寫法都擋；`series.done` 記過不改（failed 不被 done 蓋掉）、`series.seen` 不重複、格式錯誤整份報告不套；讀存檔時壞掉的 `bound`／`done`／`seen` 丟掉；話題的 act 對篩選關掉、條件不成立、正在進行、查不到的都丟一句話、狀態不動 | `tests/whitebox/wb2-series.whitebox.test.ts` |
| 4011 | **任務線開的委託做完或失敗，在任務線推出來的故事系列裡記 done／failed**（B122；DATA 20.4、20.2） | `tests/whitebox/wb2-series.whitebox.test.ts` W2-S8 |
| 4012 | 白箱第 2 批： **中間人的變更不合法一律丟錯、狀態不動**（23 種，含 `fixer.scout` 揭不是這件的未知、已揭過的）；營業時間的字照時段與星期接（跨午夜接成一段、全天、查不到是 null）；AI 接縫在 AI 關著、ctx 壞掉、委託不在時退回、不丟錯 | `tests/whitebox/wb2-fixer.whitebox.test.ts` |
| 4013 | 白箱第 2 批： **導演的退路**：待處理清單略過過期與查不到的事件；看窗外在地鐵、公車、月台擋下、同一站同一天只一次；`on_win` 做不成的那一筆略過、寫一行、不擋結算；`rumor` 的格式錯誤都擋；`director.seed`／`unseed` 不重複、拿掉沒有的不動 | `tests/whitebox/wb2-director.whitebox.test.ts` |
| 4014 | 白箱第 2 批： **委託副本的記憶與地名**：跨段只記版面上鎖、實例改成開著的門，寫回時略過壞座標與已不是門的格；不在副本、還沒選面時不回答地名；任務鏈的 `relate.cast` 去掉主角、去重，紀錄壞掉時不回答 | `tests/whitebox/wb2-commission.whitebox.test.ts` |
| 4015 | 白箱第 2 批： **任務點提示的退路**：時段換鐘點（清晨從 `dawnHour` 起、跨圈接成一段）；出沒表與營業時間缺欄位、查不到、內容沒有那一種時都回 undefined，不丟錯 | `tests/whitebox/wb2-quest.whitebox.test.ts` |

## 找到的問題

- **B122**（`dev/bugs/B122-derived-story-commission-not-done.md`）：任務線開的委託做完或失敗，推出來的故事系列不記 done，備忘錄裡那件從進行中變成不列。已修：`engine/src/features/series/index.ts` 的 `membersOfEnd`，`origin.by === 'quest'` 改在 `seriesDefs`（資料寫的系列加推出來的故事系列）裡找；推出來的成員沒有 `on_done`／`on_fail`，只記 done。
- **M2-fix-review「應修 3」兩條在乾淨 HEAD 就紅**：測試過時，不是引擎錯。0ip-M（提交 32b104843）把副本內事件的擲骰從選面（`commission.face`）移到選好路（`commission.branch`），這兩條還是只選面就檢查。加了 `openStage`（選面＋選強攻），三條改用它；九條都過。

## 沒補的（只有內容壞掉才走得到）

- `leads` 的規則表一欄不合法就整條略過：內容格式檢查會先擋。
- `commission` 的階段是空陣列：格式要求至少一段。
- `quest/hint.ts` 的出沒表某筆只寫設施、沒寫區或街區時會寫成「酒吧（）」：內容格式要求寫區，照理走不到；沒有把這個寫法鎖進測試。
