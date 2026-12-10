# 0e5：寫正文的主角資料多一行「出身的中間人：○○」（0e2 的 C 案）

來源：待修 0e5（`dev/待修清單.md`；背景 `dev/work/0e2-week1-fixer-name.md` 的「替代 C」，A 案已提交在 816a48b；測試 session N5：AI 替只寫「中間人」的他編了「任大勇」「加藤雅人」）。使用者 2026-12-10 裁決 A＋C 都做。
執行：cpp-architect（總指揮派；介面、實作、測試一起做）。不打真的 API；真 AI 重驗交給測試 session（見第六節）。

- 狀態：完成（待總指揮驗收、編不變式號碼、提交）
- 規格出處：`docs/systems/PROMPTS.md` 3.2 節（注入配方的 `actor`）、5.2 節（narrate）；`docs/systems/CHARACTER.md` 第 2 節（出身的中間人）。決定記在 `dev/adr/0105`。
- 不變式：2953、2954。
- 最高準則：只把出身與 NPC 資料裡的名字放進給 AI 的資料；玩家匯入的世界走同一條路，名字原樣，不篩選、不改寫、不檢查。

## 一、結論

給 AI 的主角摘要（注入配方 `actor`，請求裡是 `<data>` 的 `<actor>`）在「名字：」之後多一行「出身的中間人：<名字>」；沒有出身中間人的主角不寫這一行。配方有 `actor` 的任務是 **narrate（寫正文，所有模式：new、opening、continue、rewrite、event_open、defeat_cliffhanger、pitch、gig……都是 target `narrate`，同一份配方）** 與 **judge（判定）**，兩個都帶。寫正文的 system 多一段 `fixer`（一直都在）說明這一行怎麼用。提示詞 0.3.17 → 0.3.18。

## 二、查到的：哪些請求會讓 AI 提到中間人、各自怎麼處理

| 請求 | 會不會寫到主角的中間人 | 這一張 |
|---|---|---|
| narrate（寫正文，全部模式） | 會：任務、事件的字只寫「中間人」，自由行動「打給我的中間人」，開場白 | **帶這一行＋system 一句**（配方本來就有 `actor`，必要的類別 `[4, 4, 4]`，玩家關不掉） |
| judge（判定） | 會：轉折一句、理由（之後進寫正文的報告、算回報引用） | **帶這一行**（配方本來就有 `actor`）；規則**沒加**那一句：判定只交一句轉折，而且 0ed 同時在改判定的規則（`judge.json`、`freeAction.ts` 的 judge），兩邊不同時改同一段。真 AI 重驗看轉折會不會另編名字（第六節第 4 點），會的話再補 |
| reward（算回報） | 少：記憶的字引用判定與玩家的原話 | 沒帶（配方只有地點；0ed 正在改它）。要的話在 `reward.json` 的 `recipe` 加 `actor` 即可，不必改程式 |
| polish（潤色） | 不會新寫：只改已經寫好的正文 | 沒帶（沒有配方） |
| relate、npc_act、npc_news、scene_* | 對象是具名的人（中間人本人在場時名字已經在 `<cast>`／描述裡） | 沒帶 |
| commission_gen、寫正文的 `pitch`、`gig` | 委託的中間人（不一定是出身的那一位），名字由委託給 | 沒帶這一份；`pitch`、`gig` 走 narrate，會帶，但規則只說「寫到主角的中間人而沒寫名字時」，委託的報告本來就寫著那位中間人的名字 |

## 三、改了什麼

- `engine/src/shell/ai/people.ts`：新增 `originFixerName(k, state)`。問掛點 `director.role`（creation 替主角答 `fixer_npc`：出身的 `fixer` → 中間人資料的 `npc` 欄；和任務的字裡的 `$pc.fixer_npc` 同一條路，`quest/roles.ts` 的 `pcIds`），第一個答了 `fixer_npc` 的算；名字照「場上角色的名字 → NPC 資料的名字」查（和 0e2 的 `pcNames` 同一個順序）。沒有出身的中間人、沒人答、查不到名字：`undefined`。純讀。檔頭補一句。
- `engine/src/shell/ai/promptData.ts`：外殼內建的 `actor` 的 rows：`名字：…`、`出身的中間人：…`（有才有）、`屬性：…`、`基本功：…`。排在名字後面，配方照字數截（`chars`）時先截後面的屬性與基本功。`actor` 的筆數 `[4, 4, 4]` 剛好四行，不改配方。檔頭的說明補一句。
- `engine/src/shell/ai/freeAction.ts`（只動寫正文的兩處，判定、算回報沒碰）：
  1. 新增常數 `FIXER_RULE`（放在 `STAY_RULE` 之後、`DIRECTION_RULE` 之前）。
  2. `NARRATE_PROMPT` 的 `extra` 在 `stay` 之後多 `{ id: 'fixer', text: FIXER_RULE }`。
- `engine/data/prompts/tasks/narrate.json`：`sections` 在 `stay` 之後多 `fixer`（和 `FIXER_RULE` 一字不差）；`source` 補 0.3.18 那一段。
- `engine/data/prompts/version.json`：0.3.17 → 0.3.18；`engine/data/prompts/index.ts` 的 `PROMPT_SOURCES.version` 補 0.3.18 的說明。
- 測試：新增 `engine/tests/shell/0e5-fixer-name-prompt.test.ts`；`engine/tests/shell/{0bi-ai-prose-fixes,0bp-work-intimacy-dup,0bq-prose-language}.test.ts` 的版本清單照前例加 `'0.3.18'`。
- 設計書：`docs/systems/PROMPTS.md` 只動兩處（3.2 節表裡 `actor` 那一列；5.2 節「注入配方」那一列）；`docs/systems/CHARACTER.md` 第 2 節「建角時記下…出身的中間人」那一條補一句。
- `dev/adr/0105-…md`、`dev/invariants.md`（最後兩列，編號待定）。

**沒有改**：`engine/src/shell/game.ts`、`engine/src/shell/ai/chain.ts`（0eb 的未提交改動，一行都沒碰）、`ui/src/stores/engine.ts`、核心（L0～L5）、功能（L6）、存檔格式。

寫正文的那一句（`FIXER_RULE`，預設資料 narrate 的 `fixer` 段）：

> `<data>` 的 actor 裡「出身的中間人」那一行（有才有）是主角的中間人的名字：`<story>`、`<report>` 或玩家的話寫到主角的中間人而沒有寫名字時，指的就是他，用這個名字稱呼他。沒有這一行時，沒寫名字的中間人就寫「中間人」，不另外替他取名字。

## 四、不變式（2953、2954）

1. 2953 **主角有出身的中間人時，寫正文與判定的主角摘要（`<data>` 的 `<actor>`）在「名字」之後多一行「出身的中間人：名字」**：名字和任務的字裡的 `$pc.fixer_npc` 換出來的一樣；沒有出身的中間人、查不到名字就沒有這一行，不寫 id；配方照字數截時先截屬性與基本功。
2. 2954 **寫正文的 system 一直有 `fixer` 那一句**：預設資料與程式的退路一字不差，有沒有那一行 system 都一樣；提示詞 0.3.18。

## 五、測試

`engine/tests/shell/0e5-fixer-name-prompt.test.ts`（17 條，全過，約 9 秒）：
- 組 1（最小替身：`director.role` 的替身替主角答 `fixer_npc`；前面先掛一個只答 `faction` 的，驗「第一個有 `fixer_npc` 的才算」）：第二行是「出身的中間人：夢露」、他是場上角色時用角色的名字、沒人答時沒有這一行（其餘行不變）、查不到人時沒有這一行也不寫 id、玩家把 `actor` 的字數調小時先截屬性與基本功、真的請求（假服務商的自由行動）judge 與 narrate 的 `<data>` 都有這一行而 reward、polish 沒有。
- system：版本 0.3.18 以上、`narrate.json` 的 `fixer` 和 `FIXER_RULE` 一字不差、有沒有那一行 system 都一樣、預設資料與程式的退路都帶。
- 組 2（正式包 `engine/packs/base/pack.json`，真的 creation 答掛點）：七個出身的寫正文 `<actor>` 第二行都是「出身的中間人：<出身 → 中間人資料 → NPC 資料的名字>」，而且和 `fillPcNames('$pc.fixer_npc')`（0e2 任務的字）一樣；假服務商、AI 開著時開場白那一份寫正文的請求有這一行、system 有那一句。

跑過的（都在 `engine/`）：
- `npx vitest run tests/shell tests/data/M7-prompt-data.test.ts tests/data/M7-ai-wiring-data.test.ts tests/data/M7-context-data.test.ts tests/data/M7-context-core-data.test.ts tests/data/M7-prompt-samples.test.ts tests/features/0e2-quest-text-names.test.ts`：50 檔 871 條全過。
- `npx vitest run tests/smoke`：37 檔 460 條全過。
- `npm run layers`：30 條全過。
- `npx tsc --noEmit`：**這一張的檔沒有錯**。整體有 35 個錯：33 個在別的測試檔（0ba、0bh、0br、0bv、0by、0ce、0dc×2、0ds×2、0ec、long、probe），在乾淨的 HEAD 複本上一模一樣（`git archive HEAD` 到 scratchpad 跑過），是原本就有的；另外 2 個在 `src/shell/ai/freeAction.ts` 的判定那一段（`JUDGE_PLACES_RULE`、`placesOf` 找不到），是 0ed 正在改、還沒改完的部分，不是這一張的。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。

紅燈：0（這一張）。

## 六、請測試 session 用真 AI 重驗的點

1. **N5 的情形**：七個出身各開一次第一週 ④（有橋、沒有橋都看），寫正文的請求 `<data>` 的 `<actor>` 第二行是「出身的中間人：<那位>」（蜂巢、企業：阿蓮；車族：瑪拉；歡場：夢露；舊港：陸伯；櫻町：白鷺千早；地下層：伊萊莎·瓦爾加），正文裡的中間人名字和它一樣，不另編。
2. **自由行動**：寫「打電話給我的中間人」「去找中間人問有沒有活」這類話（不寫名字），判定的轉折與理由、寫正文都用那位的名字，不另編。
3. **只寫「中間人」的別的字**：別的任務、事件的字只寫「中間人」的（搜正式包的任務與事件文字），正文用出身那一位的名字；**委託的中間人**（`pitch` 的開場、`gig` 的收尾、委託的報告寫著另一位的名字時）**不要被寫成出身的那一位**。
4. **判定沒有加規則那一句**：只靠 `<actor>` 那一行。看判定的轉折還會不會自己編中間人的名字；會的話回報，再把同一句加進判定的規則（`judge.json` 一段，排在 0ed 之後）。
5. **開場白**：七個出身的開場白提到中間人時（出身線的開頭那一幕在 `next`），名字和出身那一位一樣。
6. **沒有出身中間人的主角**（舊存檔、匯入的世界、出身資料沒寫 `fixer`）：請求裡沒有那一行；正文寫到中間人時寫「中間人」，不另外取名字。
7. 請求裡沒有 `npc_` 這類 id 漏出來（那一行只寫名字）。

## 七、要總指揮做的

1. 編不變式號碼：`dev/invariants.md` 最後兩列的「(待編號)」、測試檔兩個 describe 的「不變式（待編號）」、本檔與 ADR 0105 的「(待編號)」。
2. 驗收、提交（提交訊息建議：「0e5：寫正文與判定的主角摘要多一行「出身的中間人：名字」（和任務的字的 $pc.fixer_npc 同一個名字）；寫正文的 system 多 fixer 那一句（不變式 …，ADR 0105，提示詞 0.3.18）」），待修清單 0e5 那一列改狀態，DECISIONS 視需要記一筆。
3. 把第六節交給測試 session。
