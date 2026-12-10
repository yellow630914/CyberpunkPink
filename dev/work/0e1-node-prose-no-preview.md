# 0e1：任務點的正文只寫這一步——第一週 ④ 選「下去打」先寫了 ④a 的潛下去

來源：待修 0e1（`dev/待修清單.md`；測試 session 重驗 0dn 的 N4，分支 `claude/0s-real-ai` 的 `dev/reports/0s-verify/0dn.md`）。
執行：cpp-architect（總指揮派；和 0e3 同一個人，提示詞只升一次：0.3.15 → 0.3.16）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- 規格出處：`docs/plan/AI_TASKS.md` 2.7 節（寫正文的資料）、`docs/systems/PROMPTS.md` 5.2 節（`<report>` 的 `next`）、`docs/systems/DATA.md` 14.6 節（結果的 `text`）；`dev/adr/0091`（0cn，`<story>`）、`dev/adr/0095`（0cw，`next`）。決定記在 `dev/adr/0101`。
- 最高準則：不審核、不處理玩家匯入的任何東西（下一點的本文是內容資料的字，原樣照抄）。
- 沒碰：`docs/content/QUESTS.md` 第一週 ④ 的字與正式包的資料（0e2 在改，帶中間人的名字）；這張只處理寫正文的機制。

## 一、查證

用正式包、假服務商（歡場出身，有橋），第一週寫成 ①～③ 做完，開 ④ 的視窗，用 `commitNarrated` 選「下去打」，看寫正文的請求：

| 位置 | 改之前 | 有沒有洩漏下一步 |
|---|---|---|
| `<report>` 的 `summary` | 「下去打。第一場內海的仗：做完了。」 | 間接：選項的結果沒寫 `text`，程式組的一句說「做完了」，任務點的名字正是那場仗 |
| `<report>` 的 `timeline` | 「第一場內海的仗：做完了。」 | 同上 |
| `<story>` | ④ 的本文（子網、白蕾絲、粉蕾絲、「有橋的話你下去打……」）＋「你選了「下去打」」 | 本文在講接下來的仗，沒有一處說仗是下一步 |
| ④a 的標題、本文 | 沒有 | 沒有 |
| 沒選的選項 | 沒有 | 沒有 |
| `<results>` | 「這一步沒有另外定案的結果……」 | 沒有 |

結論：下一步的標題沒洩漏；誤寫來自「做完了」與「不知道仗是下一步」。

## 二、改法（通用；dev/adr/0101）

1. **程式組的一句**（`features/quest/run.ts` 的 `settleNode`）：結果沒寫 `text` 時，玩家在視窗按了選項（`settleDraft`）寫「<任務點>：選了「<選項>」。」；沒有選項的「做完了」、失敗的「沒有成功」、戰鬥與委託交回的結算（`onEnd`）照舊。摘要那一句已經寫了選項時不再重複。
2. **下一步進 `next`**：`nextStory(k, before, after, entry, self)` 列這一步開出來的任務點（同一條線、結算前做不了、結算後做得了、不含這一點、照資料順序、最多 `NEXT_NODES_MAX` = 3），一行「任務「<線>」的下一個任務點「<名>」：<本文>」。`settleNode` 沒走到結局時接進 `run.next`（敘事點開了就結算的那條也接），草稿的 `narration.next` 有才有。
3. **核心型別**：`ReportNarration.next?: string[]`（`core/types/report.ts`）。
4. **外殼**：`freeAction.ts` 的 `nextPart`；`narrated.ts` 的 `narrateInputOf` 與 `game.ts` 的 `reportNarrateInput`（續寫、重寫）都把它放進 `<report>` 的 `next`。
5. **`NEXT_RULE` 改寫**（預設資料 `narrate.json` 的 `next` 段同步）：「<report> 的 next（有才有）是主角下一步才會遇到、還沒發生的事（例：出門時才會遇到的那一幕、任務的下一個任務點）：這一段只寫到這一步本身為止，收尾停在這一步做完的那一刻；next 的事不寫它發生，也不寫主角朝它動身，最多留下一點跡象（例如門外有人在等）。」
6. **提示詞 0.3.15 → 0.3.16**（和 0e3 同一版）：`version.json`、`index.ts` 的版本說明、`narrate.json` 的 `source`；版本檢查的三個測試（0bi、0bp、0bq）放寬到 0.3.16。

改完的請求（同一個情境）：`summary`、`timeline` 是「第一場內海的仗：選了「下去打」。」；`<report>` 多 `next`：「任務「第一週（新手教學的第二段）」的下一個任務點「第一場內海的仗：下去打」：你接上線，跟著中間人的聲音下到那座子網的第二層……」；`<story>` 不變。

## 三、改了哪些檔

- 功能：`engine/src/features/quest/run.ts`
- 核心型別：`engine/src/core/types/report.ts`
- 外殼：`engine/src/shell/ai/freeAction.ts`、`engine/src/shell/narrated.ts`、`engine/src/shell/game.ts`
- 提示詞資料：`engine/data/prompts/{version.json,index.ts,tasks/narrate.json}`
- 測試：`engine/tests/shell/0e1-node-prose-no-preview.test.ts`（新）；`engine/tests/shell/{0bi-ai-prose-fixes,0bp-work-intimacy-dup,0bq-prose-language}.test.ts`（版本清單加 0.3.16）
- 設計書：`docs/plan/AI_TASKS.md` 2.7 節、`docs/systems/PROMPTS.md` 5.2 節、`docs/systems/DATA.md` 14.6 節
- ADR：`dev/adr/0101-…md`（新）
- 沒動：`ui/`、`engine/packs`、`tools/import`、`docs/content`、`dev/invariants.md`。存檔格式只多一個選填欄位，不用重建資料包。

## 四、不變式（2933～2935）

2933 ①任務點選了選項、結果沒寫字時，報告那一拍與摘要是「<任務點>：選了「<選項>」。」，不是「做完了」；戰鬥、委託交回的結算照舊。
2934 ②這一步開出來、還沒發生的任務點（同一條線、結算前做不了、結算後做得了，最多 3 個）在報告的 `narration.next`，寫正文的 `<report>` 有同一份（續寫、重寫也有）；走到結局、沒有新開的點時沒有這個鍵；下一點不進 `<story>`。
2935 ③寫正文的 system 一直有 `NEXT_RULE`（只寫到這一步本身為止、不寫 next 發生、不寫主角朝它動身）；提示詞 0.3.16。

## 五、測試

`engine/tests/shell/0e1-node-prose-no-preview.test.ts`（11 項，假服務商）：
- 正式包第一週 ④ 選「下去打」：摘要與 timeline 不含「做完了」、是「選了「下去打」」；`next` 是 ④a；請求的 `<report>` 有 `next`、`<story>` 沒有 ④a；system 有 `NEXT_RULE`；報告上留著（正式包沒有第一週 ④／④a 時略過）。
- 最小資料：選了選項的那一句、`next` 只列新開的點（沒開的、本來就開著的都不列）；結果有寫字照舊；走到結局沒有 `next`；敘事點的 `next`；最多 3 個、沒寫字只有名字；`nextStory` 只讀。
- 請求：`<input>` 也有 `next`；空字串略過；續寫（`moreText continue`）帶同一份。
- 提示詞：`NEXT_RULE` 的字、預設資料 `next` 段相同；版本 ≥ 0.3.16。

跑過：`tests/shell`、`tests/smoke`（全部通過）、quest 的功能測試（`0dn-week1-escort-dive` 有一項紅：0e0 改了測試的構裝 id、正式包還沒重建，和這張無關）、`npm run layers`、`npx tsc --noEmit`（src 無錯）、`python3 tools/docs/check.py`（0 個問題）。

## 六、要請測試 session 重驗的點（真 AI）

1. 第一週 ④ 選「下去打」（有橋的出身，例：歡場；也試沒有甲板、由中間人帶潛的出身）：那一則 `quest.node` 的正文只寫主角決定下去、或和中間人搭上線；**不寫**接上線之後潛下去、在子網裡走、看到白蕾絲粉蕾絲。請求的 `<report>` 有 `next`（④a 那一行），摘要是「第一場內海的仗：選了「下去打」。」。
2. 接著 ④a 開戰那一則：正文照常寫潛下去與戰鬥（`next` 不影響它；那一則沒有 `next`，除非又開出新的點）。
3. 第一週 ④ 選「在旁邊看中間人打」（沒有橋的出身）：這個選項的結果有寫字（中間人在螢幕上打給你看），那是這一步本身的事，正文照它寫；看有沒有被 `next`（若有新開的點）帶到下一點。
4. 抽幾條其他任務線「選項只立旗標、開出下一點」的步驟（例：出身線的抉擇、羈絆線的選項），看正文有沒有收在這一步、不往下一點寫；也看有沒有反過來「太短、只剩一句決定」的情形。
5. 有寫結果 `text` 的選項（例：小麥線 `bq_mugi_1`）：正文照舊（0cn），`next` 有新開的點時不影響結果那一句。
6. 提示詞 0.3.16 的 `next` 段：開場白的結尾（0cw）有沒有更穩地停在屋裡（和 0e3 O1 一起看）。
