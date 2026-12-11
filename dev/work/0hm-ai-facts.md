# 0hm：AI 正文寫的事實和遊戲狀態不一致

## 工單

使用者 2026-12-11 的裁示（`docs/log/DECISIONS.md` 最後幾條）：AI 正文寫的事實和遊戲狀態不一致時，**補送缺的事實資料進請求；不加提示詞規則；補了資料 AI 還寫錯就不追**。人稱（他／她）不處理。

子項：隊友與裝備錯（0fw K4、K21；0gc）、地點錯（0gc、0hf）、內海戰鬥寫錯上場的人（0ea）、前一位 NPC 的事帶到下一位（0he）、記憶的天數錯（0he）、0h3（只查因，不修）。

版本：沿用 0.3.26（0hn 已在工作區改 `version.json`），不另升版。

## 工作紀錄

### 隊友寫錯（0fw K4）
- 原因：請求裡沒有明講「誰是隊友」。`here` 的「身邊」與 `<bystanders>` 不含隊伍（`gridPeople` 跳過主角與 `state.party`）；場景層看到的周圍人（野良）卻有完整欄位；自由行動的 `report.people` 只有做事的人與對象；多數草稿 `party: []`，隊友根本不在請求裡。
- 補的資料：`here` 多一行「隊伍：名字、名字（跟著你一起行動）」（沒隊友寫「沒有隊友，只有你一個人」）；`state.party`（不含主角）併進自由行動、`narrated`、戰鬥結束的 `people` 與場景層。
- 測試：`engine/tests/shell/0hm-ai-facts.test.ts`（隊伍列、隊友在 people）。

### 裝備寫錯（0fw K21、0gc P10）
- 原因：請求裡完全沒有「手上拿什麼」。內容裡也沒有盾牌，「雷把盾往前壓」是 AI 自己編的。
- 補的資料：主角、隊友、有裝備紀錄的人多一欄「隨身武器」（`features/gear/held.ts` 的 `heldOf`；沒帶寫「沒有帶武器，空手」，名字加攜帶格，最多 100 字、整項截）。寫正文配方 `pc` 欄位 `["look","wear","hold"]`；判定配方 `["wear","hold"]`。網內的主角不帶這一欄。
- 測試：同上檔（隨身武器）；更新 `0ei-pc-outfit-in-prose`、`0fz-naked-prose` 的期望。

### 地點寫錯（0gc、0hf）
- 原因：委託副本進行中，`state.location` 仍是進去前的街區與店（例：天井市場、阿蓮雜貨）；真正的地方是特殊地圖的那一頁（例：「二樓的辦公室」），請求沒有帶。
- 補的資料：`here` 多一行「委託現場：「委託名」第 N 階段「階段名」，人在<地點>裡（「在：」寫的是進副本前站的街區與店，不是現在的地方）」（`features/commission/place.ts` 的 `runPlaceOf`；只有肉身面的副本有）。
- 限制：場景層地點的描述（`here()`）仍描述街區與設施，沒改；網內面與輿論面沒有地圖，沒有這一行。月台市事件寫成阿蓮雜貨門口那一例，最可能就是委託進入的店，已涵蓋；若是別的原因（非副本）無法證明。
- 測試：同上檔（委託現場）。

### 內海戰鬥寫錯上場的人（0ea）
- 原因：戰鬥結束的 `report.party` 是整個隊伍快照，含沒進網的人（0dk 只帶得進去的人）。
- 補的資料：報告多 `fighters`（上場的我方與手上武器）、`foes`（對面，同名合併「名 ×N」）、`sitting_out`（在隊伍卻沒上場）、`people`（上場加隊伍）；每回合小段的上下文多「我方／對面／沒上場」。`report.party` 不動。
- 測試：同上檔（戰鬥陣容）。

### 前一位 NPC 的事帶到下一位（0he）
- 原因：`memories` 已依 `q.who` 篩選，是對的。混人的是 `continuity`（上一段的結尾，最後 300 字，不管寫的是誰）。
- 補的資料：上一份正文的對象不在這次的 `who` 時，那行改成「上一段的結尾（那一段寫的是○○，不是這一次的人）：…」。
- 測試：同上檔（continuity 標籤）。

### 記憶的天數錯（0he）
- 原因：不是引擎給錯，是缺資料。算關係（relate）的配方沒有 `here`，請求沒有日期與時間，AI 自己編「第 2 天」。`memories` 的列自己帶「第 N 天：」是對的。
- 補的資料：三個算關係請求（自由行動 `relateInputOf`、`battle.ts`、`draftChains.ts`）的報告多 `time`（第 N 天 HH:MM，時段；`people.ts` 的 `relateFrame`）。
- 測試：同上檔（relate time）。

### 0h3（只記原因，不修）
- 現象：AI 新生的 NPC，正文寫「坐在一起」，但那位 NPC 在身邊看不到。
- 原因：`answerNewPerson`（`features/npcs/ai.ts`）生出 NPC 並記 `npcs.meet`（`at` 是當下地點），但位置由生出的 `haunts`（街區範本，依時段與日子）經 `whereIs` 決定；`streetPeople`（`cells.ts`）只列「haunt 這一刻落在這個街區」的人，相遇的地點不用來擺位置（只有約見面的 meet 街區會）。所以剛遇到的人可能不在這個街區或這個時段；`gridPeople` 也跳過隊伍。
- 要使用者決定：新生的 NPC 是否要在相遇的那一刻先放進當下街區（例如暫時的 haunt 或 meet）。未改。

## 動到的共用檔
`shell/ai/promptData.ts`（0hn 也改了物價列）、`shell/ai/freeAction.ts`（0hn）、`shell/narrated.ts`、`shell/battle.ts`、`shell/draftChains.ts`、`shell/ai/people.ts`、`features/commission/index.ts`（0hf）、`features/gear/index.ts`、`data/prompts/index.ts`、兩個任務 JSON（narrate、judge）、`docs/systems/PROMPTS.md`、`docs/plan/AI_TASKS.md`。都只動需要的函式或列，沒有改核心。

## 新不變式3090
1. 隊伍列：請求的 `here` 一定說明隊伍；隊友一定在 `people`。
2. 隨身武器：主角與隊友的描述帶手上武器，沒帶就是空手。
3. 委託現場：副本進行中請求帶特殊地圖的地點。
4. 戰鬥陣容：戰鬥結束報告分 `fighters`／`foes`／`sitting_out`。
5. continuity 對象標籤：上一段的對象不是這次的人時要標。
6. 算關係帶時間：三個算關係請求都有 `time`。

## 已知
- `tests/shell/0cw-opening-narration.test.ts` 兩條失敗是 0hc 多出的 `roster.fixer_known` 報告造成，非本單。
