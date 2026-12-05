# M7-media-gaps（推遲功能補接 第 B9 批；總指揮 2026-12-05）

- 交給：cpp-feature（sonnet）
- 目標：把「媒體」這一側推遲的四項有設計的補上：頻道事件佇列、輿論戰重來時素材次數退回、簽公司偶像的製作費公司出一半、內海開播的 `trace_round`。第五項（發文的敵對值與親密度後果、傳聞）**不在這張**：ADR 0026 已經設計並做完大半，剩下的缺口寫在回報裡，等使用者決定。
- 規格出處：MEDIA 4.3a（公演：簽公司「製作費公司出一半」）、4.7（頻道事件）、第 6 節（在內海開播追蹤度每回合 +1）；OPINION 第 3 節的「決定性的一場沒贏」（重來這一場）、4.3a（料進牌庫扣一次）；EVENTS 3.4、3.6（延後與通知的佇列）；UI 6.2（頻道的事件塊與徽章）；DATA 第 11 節（`idol_rule`）；dev/adr/0020（V16、`cost_mult` 的回報 a、c）、0026（第五項已涵蓋的部分）；dev/work/audit-deferred.md「媒體」一節。
- 可以改的路徑：
  - `engine/src/features/director/`（只新增 `pending.ts`，`index.ts` 加一行安裝與匯出）
  - `engine/src/features/channel/`（新增 `events.ts`；`episode.ts`、`index.ts`）
  - `engine/src/features/media/`（新增 `refund.ts`；`record.ts`、`index.ts`）
  - `engine/src/features/opinion/`（新增 `refund.ts`；`lost.ts`、`index.ts`）
  - `engine/src/features/idol/`（`hooks.ts`、`model.ts`）
  - `engine/data/rules/idol_rules.json`、`engine/data/schemas/idol_rule.json`、`engine/data/index.ts`（只補 `PROVISIONAL_M5.idol_rule` 的說明）
  - 測試：`engine/tests/pending/M7-media-gaps.test.ts`（做完搬到 `engine/tests/features/M7-media-gaps.test.ts`）
  - 文件：`docs/systems/MEDIA.md`、`OPINION.md`、`EVENTS.md`、`DATA.md`、`docs/art/UI.md`、`docs/log/DECISIONS.md`；`dev/work/audit-deferred.md`、`dev/invariants.md`（1800～1819）
- 不可以做的事：不改核心（`engine/src/core`）；不 import 別的 L6 功能（跨功能只經掛點、條件、效果、變更、衍生數值）；不動 `ui/`、`src/shell/ai`、`engine/data/prompts`、核心的任務鏈；不碰不變式 1750～1799；不替第五項發明規則。需要新的效果種類、核心掛點或報告欄位就停下來回報。
- 完成時回報：改了哪些檔、不變式號碼、測試數、暫定的地方、要介面接的事、第五項還缺的設計（列成題目）。

## 一、頻道事件佇列

### 現況

MEDIA 4.7：頻道每一集、每一週抽一次事件（範圍 `channel`，觸發點 `episode`、`channel_week`；V16）。導演放行之後有三種狀態：事件視窗開著（`state.ext.director.open`）、延後（`deferred`，另一個活動佔著時排隊）、通知排隊（`notices`）。**沒有任何查詢能只看「範圍是 channel 的」那幾件**，所以頻道畫面的「待處理的事件」塊與工具列的徽章（UI 6.2、3.1）一直拿掉（M5-fix-ui ⑫），等這個查詢。

### 做法

- 導演新增掛點 **`director.pending`**（唯讀，導演回答；`pending.ts`，照 `director.preview` 的做法在檔內 `declare module` 宣告）：問 `{ state, scope }`，回答 `{ scope, events: PendingEvent[] }`。沒有裝導演沒有人回答。
- `PendingEvent`：`{ id, name, state: 'open' | 'deferred' | 'notice', trigger: string | null, since: number | null, until: number | null, minutes_left: number | null, text?: string }`。
  - `open`：事件視窗開著、而且那件事件（資料裡的 `event`，或內嵌那一筆的 `scope`）的範圍是這個 scope。`trigger`、`since`、`until`、`minutes_left` 是 null（視窗開著不會過期，OpenEvent 也沒記觸發點）。
  - `deferred`、`notice`：`Queued` 裡 `scope` 相同而且還沒過期（`until` > 現在）的。`since` 是 `from`，`minutes_left` 是 `until − 現在`。`notice` 帶事件的 `text`（通知的內文，有寫才有）。
  - `name`：事件的 `name`，沒寫就是 id；事件內容查不到（已經被拿掉）的略過。
  - 排序：`open` 在最前，其餘照 `since`（舊的在前），同時的照 id。
  - 純函式、不寫存檔、不擲骰。
- channel 新增 `channelEvents(k, state)`：問 `director.pending`（字串名字，不 import 導演）、範圍用 `EPISODE_SCOPE`（`'channel'`），回傳 `ChannelEvent[]`（同 `PendingEvent`）；`channelEventCount(k, state)` 回數量（給工具列的徽章）。沒有人回答是空陣列。兩個都從 `channel/index.ts` 匯出。
- 「處理」：`open` 那一件就是現在的事件視窗（`eventView`／`chooseOption`），介面開對應的對話框；`deferred` 與 `notice` 是排隊中，由導演照回合放行，介面只列、不給按鈕。引擎不另做「稍後處理」的狀態（暫定）。

### 暫定

- 範圍的 id 就叫 `channel`（照 V16 與 `episodeEvents` 現況）。
- 事件的七類（對手頻道、金主、平台、當局、觀眾、編制、錢；MEDIA 4.7 的表）不是引擎的欄位，這一版不分類；之後事件的 `category` 或 `tags` 要分，由內容寫。

## 二、輿論戰重來：素材的使用次數退回

### 現況

開戰時 `bring` 的每件料經 `media.spend`（`how: 'deck'`）扣一次，扣的變更在**快照之後**（快照是開戰那份報告的第一筆變更）。「重來這一場」回到快照，但 media 的 `rewind.keep` 保留回去之前的素材庫，所以次數沒回來；介面再用快照的 `setup` 開一次，**又扣一次**。OPINION 第 3 節寫「素材的次數在引擎裡還不回來，之後補」。

### 做法

- media 新增掛點 **`media.refund`**（唯讀，media 在 `refund.ts` 宣告、`record.ts` 的 `onRewind` 問）：問 `{ current, restored }`（回到快照時的兩個狀態），**誰答誰負責**，回答 `string[]`：要退回一次使用次數的料（素材 `ft…` 或片 `cl…`）。多個回答合併、同一件只退一次。
- `onRewind` 把素材庫（`footage`、`clips`）裡的那幾件 `uses` 各 +1，**不超過回去之後的那份素材庫（`restored`）裡那件的次數**（沒有就不超過 20 的格式上限）；查不到的略過。同一個 `ext` 變更一併寫回，沒有排序的問題。
- opinion 回答（`refund.ts`，字串名字掛，不 import media）：這一步裡有一份報告帶 `rewind`、種類是 `OPINION_SNAPSHOT`（= `current.reports` 裡在 `restored.reports` 之後的、沒被收回的報告；重來、回到階段而沒有階段快照時改走重來、戰敗入口的重來都是這種）時，答最近一份 `opinion` 快照的 `data.setup.bring`（字串陣列；沒有就不答）。
- 其他的回到快照（撤退、失敗、回到階段 `stage`、讀檔回退）**不退**：現況不變。
- opinion 的重來報告多帶資訊給介面：`retryRefunds(state): string[]`（匯出；沒有快照或沒帶料是空陣列）；`retryWar` 那一拍的 `data` 在有退料時多 `refund: string[]`，沒有退料時 `data` 逐位元組和以前一樣。

### 暫定

- 只在回到 `opinion` 快照（開戰前）時退；「回到這個階段開始」（`stage` 快照）走原本的規則（不退），列給使用者（見回報）。
- 退回上限用「回去之後那件料的次數」，所以退不會讓一件料比開戰前多。
- 重來之後介面照快照的 `setup` 再開一次會再扣一次：這是對的（再帶一次）。

## 三、簽公司的偶像：公演製作費公司出一半

### 現況

MEDIA 4.3a：「簽公司的偶像（9.4 節）大場地的檔期由公司排，製作費公司出一半」。ADR 0020 回報 a、c 寫明沒做：`channel.episode` 的回答表達不了「製作費減半」，要加選填 `cost_mult`。簽約只有一個旗標（`idol_rule.sing.flag`，預設 `idol_signed`；全域旗標，`sing.ts` 已經這樣用）。

### 做法

- `EpisodeAnswer` 加選填 **`cost_mult`**（0～1 的有限數字；形狀不對略過）。多個回答相乘，**只能減、不能加**（每個回答先各自夾在 1 以下再相乘，想加價的當沒有、不吃掉別人的減免）。
- channel 的 `planEpisode`：製作費 `cost_base` 不變，付的是 `cost = ceil(cost_base × 乘數)`（捨去的零頭算玩家的，公司出 `company = cost_base − cost`）。預算不夠的原因用**實際要付的那個數字**。`EpisodePreview` 多 `cost_base`、`company`；開一集報告的 `data.cost` 是實付，有減免時多 `cost_base`、`company`（沒減免時 `data` 和以前一樣）。`showOptions` 的 `cost` 也是實付（沒有減免時不變），多 `cost_base`、`company`。`lines` 由回答者提供。
- idol 的 `episodeAnswer`：上鏡的是偶像、旗標 `sing.flag` 立著、節目在 `signed.shows`（預設 `['concert']`）時多回 `cost_mult: signed.cost_pct / 100`（預設 50）與一句 `lines`（不帶數字）。握手會的回答條件不變（`handshake.shows`、選了才有 `extra_slots` 等）；兩者互相獨立。
- `idol_rule` 多 `signed: { cost_pct, shows }`：`cost_pct` 0～100 的整數（玩家付的百分比）、`shows` 節目 id 陣列。資料檔、欄位表、`ruleProblems` 同步。

### 暫定

- 套用在所有舞台大小（地下室到巨蛋）。MEDIA 4.3a 的第二處寫的是「大場地」，第一處（4.3a 末句）沒限定；規則表沒有留 `sizes`，要限定再加。
- 簽約是全域旗標：只要旗標立著，任何偶像上鏡的公演都減（和 `singBlocks` 一致）；夥伴簽約沒有資料格式，這張不做。
- 人氣「一部分記在公司名下」與橋權：MEDIA 4.3a 同一句的後半，沒有數字，這張不做（列在回報）。

## 四、內海開播的 `trace_round`

M5-live-houses 已經做完（`features/live/trace.ts`；探索回合走 `netrun.round`、戰鬥回合走修正 `trace_round`；`live_rule.trace_round` 預設 1、模板可蓋掉；迷宮館與簾後館沒有追蹤度）。`dev/work/audit-deferred.md` 那一行是過期的。**這張只補回歸測試**（規則表蓋掉、收播之後不再加、時段直播不算、資料檔寫了），不改程式。

## 五、不做：發文的敵對值與親密度後果、傳聞

ADR 0026（使用者 2026-12-04 裁決題 1～4）已經設計，並由 M7-post-core、-media、-social、-readers 做完；這張不碰。還缺的設計寫在回報。

## 驗收測試

`engine/tests/pending/M7-media-gaps.test.ts`，完成後搬到 `engine/tests/features/M7-media-gaps.test.ts`。不變式 1800～1819（寫在 `dev/invariants.md` 的「M7-media-gaps」一節，1812～1819 保留）：

| 編號 | 內容 |
|---|---|
| 1800 | `director.pending`：只回指定範圍的 open／deferred／notice、排序、過期的略過、查不到的事件略過 |
| 1801 | channel 的 `channelEvents`、`channelEventCount`：問導演、沒有導演是空的、其他範圍不混進來 |
| 1802 | 真的由頻道一集（觸發點 `episode`）抽到的事件：開著時是 open、處理完就空；播出前預覽也問得到（deferred 與 notice 由 1800 用導演的真流程測） |
| 1803 | 重來退回次數：素材與片各 +1、不超過回去之後的次數、同一件只退一次 |
| 1804 | 不該退的情況：階段快照、撤退、失敗、沒帶料；再開一次再扣、再重來再退 |
| 1805 | `retryRefunds`、重來那一拍的 `data.refund`；沒帶料時 `data` 不變 |
| 1806 | idol 的 `cost_mult`：只有簽約的偶像、在 `signed.shows` 的節目 |
| 1807 | channel 套用：預覽、實付、報告、預算不夠時的原因都用實付數字；`showOptions` |
| 1808 | 夾值與相乘：≥ 1 與壞值不加價、多個回答相乘；沒簽約、不是公演、不是偶像都不變 |
| 1809 | `idol_rule.signed` 的格式、預設、資料檔 |
| 1810 | 內海開播的追蹤度：規則表蓋掉、收播之後不再加、時段直播不算 |
| 1811 | 資料檔：`live_rule.trace_round`、模板的 `trace_round` |
