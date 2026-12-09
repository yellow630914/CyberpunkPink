# 0bq：每個寫字的任務都在 execution 裡寫明輸出語言（提示詞 0.3.8）

來源：測試 session 真 AI（Haiku）長局約 2,900 次呼叫，0.3.7 之後仍有 3 句英文（約千分之一）：`npc_ask_small`（「half-way through the walk she glanced at」）與 `free`（「looking at the clock」「half an hour later」）。0bp 只在 `narrate.json` 的 framework 補了一條語言規則；framework 排在 system 的最前面，離輸出很遠，後面還隔著硬規則、文風、城市常駐條目與用語對照。執行：cpp-feature（提示詞資料與退路文字）。不打真的 API；真 AI 重驗交給測試 session。

- 改動的路徑：
  - 提示詞資料：`engine/data/prompts/tasks/*.json` 十七個檔的 `execution` 最後加一條（下面的表）、`version.json`（0.3.7 → 0.3.8）、`index.ts`（版本說明；各檔 `source` 欄補一句）。
  - 退路文字（程式）：`engine/src/shell/ai/vars.ts`（新增 `LANGUAGE_RULE` 常數，唯一的一份）、`engine/src/shell/ai/freeAction.ts`（narrate、judge、polish、relate 的退路 `execution`）、`engine/src/shell/ai/sceneTasks.ts`（scene_turn、sex_record）、`engine/src/shell/ai/textTask.ts`、`engine/src/shell/ai/partTask.ts`、`engine/src/shell/ai/formTask.ts`（所有填表任務的退路 `execution`：npc_act、npc_news、flavor_roster、flavor_shop、commission_gen、memory_merge、deals 共用）。
  - 設計書：`docs/systems/PROMPTS.md`（6.2 節語言那一列、2.12 節、6.7 節的用字）。
  - 測試：`engine/tests/shell/0bq-prose-language.test.ts`（新）、`engine/tests/shell/0bp-work-intimacy-dup.test.ts`（版本檢查 0.3.7 → 0.3.8）、`engine/tests/shell/0bi-ai-prose-fixes.test.ts`（版本檢查加 0.3.8）、`engine/tests/shell/M7-core-prompts.test.ts`（不變式 1441 那條原本鎖「narrate 的程式退路沒有 execution」，改成退路有 execution、來源是 code）。
- 不可以做的事：不改核心（L0～L5）：沒有新增效果種類、掛點或報告欄位；不動 `ui/`（含 `engine.ts`）、`dev/invariants.md`、`dev/待修清單.md`、`docs/log/DECISIONS.md`；不變式寫「(待編號)」。
- 最高準則：**不在程式裡偵測、過濾或改寫 AI 輸出的英文**。這張單只調整給 AI 的規則文字；AI 回了英文照原樣收（0bp 的測試已鎖，這裡再鎖每個任務）。

## 查證：誰會產生玩家看得到的字、各自有沒有語言規則

| 任務 | 產生的字 | 0.3.7 的語言規則 | 這張單 |
|---|---|---|---|
| `narrate`（自由行動、npc_ask_small 等的 deal 模式、gig、combat_round 都走它） | 正文與對白 | framework 一條（0bp）；硬規則 H7（玩家可以關，而且離輸出遠） | execution 最後加 |
| `polish` | 潤色後的正文 | 無 | 加 |
| `scene_turn` | 對方的一句動作或台詞 | 無 | 加 |
| `judge` | 一句轉折與理由（會進報告與正文的 `<report>`） | 無 | 加 |
| `relate` | 共同記憶一句、關係描述（玩家看得到） | 無 | 加 |
| `sex_record` | 一對一句話（note；之後正文與紀錄會讀到） | 無 | 加 |
| `npc_act` | 態度一句與每個做法的說明 | 無 | 加 |
| `npc_news` | 近況一段 | 無 | 加 |
| `flavor_roster` | 外觀、性格、背景、口癖、鉤子 | 無 | 加 |
| `flavor_shop` | 優惠標題與店主一句話 | 無 | 加 |
| `commission_gen` | 委託標題、簡報、各段名字與說明 | 無 | 加 |
| `memory_merge` | 合併記憶的一句摘要 | 無 | 加 |
| `design_part` | 零件的名字、說明與怪癖 | 無 | 加 |
| `text`、`text:stream_chat`、`text:stream_goal`、`text:footage_caption` | 文字槽、彈幕、直播目標、素材標題 | 無 | 加 |

**不加的任務與原因**
- `reward`：寫的是 `from` 的依據，要照抄玩家的原話（玩家可能用任何語言寫），加了會和「照抄」打架。
- `scene_gate`、`sink`、`scene_talk`：只交一句內部判斷的 `reason`（進日誌，不進玩家看的正文）；`tendency`、`intent`、`intent:post_take`、`intent:pr_move`：只交 id 與數字。
- `image_prompt`、`storyboard`：輸出本來就是給生圖的英文標籤或描述（image_prompt 規則明寫英文）。
- `prompt_review`：建議要貼合玩家寫的提示詞，玩家的提示詞可能是任何語言；它的建議也不進遊戲內的文本。

## 做法

1. 共用的一份：`vars.ts` 新增 `LANGUAGE_RULE`（含 `{{language}}`，送出時換成設定的語言；玩家的提示詞組蓋掉 `language` 變數時跟著變）。提示詞資料沒有「段落共用片段」的機制（`shared` 區塊是整塊放在 system 的城市常駐條目之後，離輸出更遠，而且每塊包標籤），變數表也只認 city、currency、language 三個，所以資料檔各寫同一句（一句話，不是一大段），測試鎖「資料檔裡的字和 `LANGUAGE_RULE` 一字不差」，不會各改各的。
2. 位置：每個任務的 `execution`（規則段落裡最後一組、最靠近輸出的一段；它後面只剩 negative 與共用區塊）的**最後一條**。資料檔與程式的退路都放。填表任務的退路在 `formTask`（`ruleSections` 的 `execution`）統一給，各功能的 `FormDef` 不用改（資料檔的 `execution` 優先於退路，和其他段落一樣）。
3. 寫法（要具體，帶例子）：

   > 所有寫出來的字（正文、對白、標題、說明、理由）都用{{language}}，時間、動作、狀語也是：寫「半小時後」，不寫 half an hour later；寫「看了看時鐘」，不寫 looking at the clock。不夾整句或片語的外語；專有名詞、招呼與口頭禪除外。

   例子取自測試 session 抓到的三句。framework 裡 0bp 的那條不動（0.3.7 的測試鎖著），硬規則 H7 不動。
4. 版本：`version.json` 0.3.8；`index.ts` 的版本說明加一段；`0bi`、`0bp` 的版本檢查跟著調。

## 取捨（寫給總指揮）

- 想過把這一句放進引擎接在 system 最後的 `output`（輸出格式那一句，離輸出最近、玩家改不到）。沒有做：README 第 4 點規定輸出格式不寫在資料裡，而且玩家想用別的語言時應該改 `language` 變數，不是被引擎常數蓋住；放 `execution` 是玩家看得到、可以在 AI 工坊裡調的。若 0.3.8 重驗還有英文，下一步才考慮接在 `output`（要你決定）。
- execution 後面還有 negative、city、shared、世界書（narrate）、adult_scene（成人路由）、輸出格式；所以「最靠近輸出」是規則段落裡最後一組，不是整份 system 最後。

## 測試

`engine/tests/shell/0bq-prose-language.test.ts`（不變式：(待編號)）：
1. 版本 0.3.8。
2. 資料：上表十七個任務檔的 `execution` 最後一條就是 `LANGUAGE_RULE`；不加的任務（reward、scene_gate、sink、scene_talk、tendency、intent 三個、image_prompt、storyboard、prompt_review）的 `execution` 不含它。
3. 請求：用 `PROMPT_SAMPLES` 的樣本對上表每個任務（text 另外對三個槽）用預設資料組請求（`prompts.preview`），system 都含換好的規則（「半小時後」、「繁體中文」，沒有殘留 `{{language}}`），而且它出現在該任務 `execution` 的位置（在 negative 之前）。
4. 退路：不給預設資料時（`makeGame` 沒傳 `promptDefaults`）同一組任務也含規則。填表任務用 `makeGame` 載功能後問 `k.forms.list()` 的每一張表。
5. 玩家把 `language` 變數改成「简体中文」時，請求裡跟著變。
6. 最高準則：假服務商讓 narrate 回帶英文狀語的句子（「half an hour later」），正文原樣收進報告。

## 要請測試 session 用真 AI 重驗

1. 長局（含 npc_ask_small／mid／big、free、打工、gig）正文與對白混英文的比例，和 0.3.7 的 3/2,900 比。
2. 填表類（npc_act 的做法說明、npc_news、commission_gen 的簡報、flavor_*）與 judge 的轉折：有沒有英文短語。
3. 若還有：記下是哪一個任務與哪一句（任務若不在上表就是漏列），再決定要不要接到 `output`。
