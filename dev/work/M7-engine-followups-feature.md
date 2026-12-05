# M7-engine-followups-feature（各功能回答「待處理清單」與「車上能做的事」；寫的人 cpp-architect，2026-12-05）

- 交給：cpp-feature（sonnet）。
- 目標：核心已經有兩個收集用的掛點，這一張讓各功能回答自己那一塊：
  - 待處理清單 `pending.list`（核心，`engine/src/core/state/pending.ts`）：bills、contract、defeat、director、fixer、roster 各回答自己那一塊。
  - 車上能做的事 `transit.ride_uses`（transit 宣告，`engine/src/features/transit/aboard.ts`）：gear、media、live、director 各回答一件。
- 規格出處（只讀這幾節）：
  - docs/art/UI.md 3.3（待處理）、3.14（搭車）。
  - docs/world/DISTRICTS.md 1.2.1 的「乘客是站在格子上的人」那一條，最後一句講車上能做的事。
  - dev/adr/0030 第二、六節。
  - dev/work/M7-engine-followups.md 上半第 2、3 項。
- 開工條件：
  - M7-media-gaps 已經提交（那一張動 `features/director/pending.ts`、`features/channel`、`features/idol`、`features/opinion`）。
  - 開工前 `git status` 看要改的檔有沒有別人未提交的修改；有就停下來回報。
- 驗收測試：`engine/tests/pending/M7-engine-followups-feature.test.ts`（9 條，不變式 1823、1840）。
  - 開工時搬到 `engine/tests/features/M7-engine-followups-feature.test.ts`，import 的相對路徑不變，必須全部通過。
  - 搬完改 `dev/invariants.md` 第 1823、1840 列的「哪裡驗」路徑。
  - 跑法：`cd engine && npx vitest run tests/features/M7-engine-followups-feature.test.ts`。
  - 再跑每一個改到的功能自己的測試，用 `ls engine/tests/features | grep -iE "bills|contract|defeat|director|fixer|roster|gear|media|live"` 找。
  - 最後跑 `npx tsc --noEmit -p .`。不跑整套。
- 可以改的路徑：
  - `engine/src/features/{bills,contract,defeat,director,fixer,roster,gear,media,live}/`：install 裡加 `k.hooks.on(...)`，回答的函式放在那個功能自己的新檔 `pending.ts`；director 已經有 `pending.ts`，它的新檔叫 `pendingList.ts`。
  - 車上的回答放在新檔 `ride.ts`。
  - 各功能的 index.ts（匯出新的函式）。
  - `dev/invariants.md`：只改第 1823、1840 列的路徑。
- 可以用的介面：
  - `k.hooks.on('pending.list', OWNER, ({ state }) => PendingEntry[] | undefined)`；型別 `PendingEntry` 從 `'../../core'` import（`engine/src/core/state/pending.ts`）。
  - transit 的掛點型別：`k.hooks.on('transit.ride_uses', OWNER, (q) => RideUseAnswer[] | undefined)`，型別在 `engine/src/features/transit/aboard.ts`。
    - 回答的功能不 import transit；`RideUseAnswer` 的形狀照抄成自己的型別就好：`{ id, name, block?, minutes?, hint? }`。
    - 掛點的宣告在 transit 的 `declare module '../../core'` 裡，裝了 transit 才有型別。回答的功能自己的檔裡用 `k.hooks.on('transit.ride_uses' as never, ...)`，或者把那一段 `declare module` 照抄一份。transit 沒裝時，掛點沒有人問，回答不會被叫到。
  - `k.activity.allow('ride', 前綴)`：搭車的活動 `ride` 放行你的報告前綴（車上真的要做那件事時才需要）。
  - 各功能自己現成的讀取函式：`readBills`、`nextMondayMinutes`、`defeatOf`、`readRoster`、`busyReasons`、`openEventOf`、`directorOf`、`pendingOf`；fixer 讀 jobs、pending、pushed 的那幾個函式；contract 讀契約與指令的那幾個函式。
- 不可以做的事：
  - 不改核心與外殼（`engine/src/core/`、`engine/src/shell/`）；覺得少了什麼，停下來回報。
  - 不改 transit；不 import 別的 L6 功能。
  - 回答只讀：嚴格模式下改狀態會丟錯，同一份狀態要回同一個答案。
  - 不改規則與數值、不改報告的 action 名字、不動 `ui/`、不改資料（`engine/data/`）。
  - 不檢查字的內容。

## 一、待處理清單：每個功能回答什麼（不變式 1823）

每一列是 `PendingEntry`：`{ id, kind, title, body?, blocking?, due?, ref? }`。

- `id` 用 `<功能>:<那一件>`，同一件事每次問都一樣。
- `due` 是總分鐘（同 `toMinutes`），沒有期限寫 null 或不寫。
- `ref` 是介面用來打開對應畫面的 id。
- 句子是給玩家看的完整一句；不寫數字以外的系統字。

| 功能 | 什麼時候有一列 | id | kind | blocking | due | ref | title（暫定） |
|---|---|---|---|---|---|---|---|
| defeat | `defeatOf(state)` 不是 null（等著選的戰敗） | `defeat:<battle>` | defeat | **true** | null | battle | 事件有名字用「<事件名>：還沒決定怎麼收場」；查不到事件用「戰敗之後的事還沒決定」 |
| bills | `readBills(state).overdue > 0` | `bills:overdue` | bill | false | `nextMondayMinutes(k, state)` | — | 「帳單欠繳 N 週」；body 寫欠款 arrears（有的話） |
| bills | `readBills(state).due` 不是空的（人在副本裡，到期的週一還沒結） | `bills:held` | bill | false | `due[0]` | — | 「有 N 個週一的帳還沒結」；body「出了副本就結。」 |
| roster | 名冊上的人身上有 `injured` 或 `arrested`（核心共用的 `actor.conditions`；`busy`、`lying_low` 不算出事） | `roster:<actor id>` | roster | false | null | actor id | `BUSY_TEXT` 那一句 |
| fixer | `pending` 裡每一件做完等入帳的 | `fixer:end:<job>` | commission | false | null | job id | 「<委託標題>：等著入帳」（查不到那一件用「一件委託等著入帳」） |
| fixer | `pushed` 裡每一件還沒過期的指名委託 | `fixer:pushed:<fixer>:<offer id>` | commission | false | `until` | offer id | 「<中間人>指名找你」 |
| contract | 每一份契約裡狀態是 `sent` 或 `doing` 的指令 | `contract:<order id>` | contract | false | `deadline` | order id | 指令種類的名字加「（照做或抗拒）」 |
| director | 開著的事件視窗 | `director:open:<event>` | 事件的 scope 是 channel 時寫 channel，其餘寫 event | **true** | null | event id | 事件名 |
| director | 排隊的擋住型事件（`deferred`，還沒過期） | `director:deferred:<event>:<since>` | 同上 | false | `until` | event id | 事件名 |

- 名冊、帳單、指令的句子可以照現有畫面的寫法；不寫血腥。
- 不列的：
  - favors：被討走的是事件，由 director 那一列處理，favors 不回答。
  - channel：它的事件是 director 的事件，scope 是 channel，由 director 那一列處理，channel 不回答。
  - 導演排隊的通知（notices）不列：介面另外顯示件數。
- director 的回答放在新檔 `pendingList.ts`，不改 `pending.ts`；可以叫 `pendingOf(k, state, scope)`，或照它的寫法自己走一遍不分 scope 的。

## 二、車上能做的事：每個功能回答什麼（不變式 1840）

transit 問的時候給 `{ state, line, kind, phase, stop }`。kind 是 metro、light_rail、bus、ferry 之一；phase 是 platform（月台上）或 aboard（車上）；stop 是現在那一站的 id。

每個功能回答一個陣列，通常只有一列：`{ id, name, block?, minutes?, hint? }`。

- id 一定用 `<功能>.` 開頭，驗收測試會查。
- block 是做不到的原因，完整的一句；做得到寫 null 或不寫。

| 功能 | id | name | 什麼時候做得到 | 做的時候 |
|---|---|---|---|---|
| gear | `gear.sort` | 整理背包 | 一直都可以（月台上、車上都可以） | 介面打開背包；不是報告，不用放行 |
| media | `media.tapes` | 看帶子 | 身上有錄好的素材（media 自己的素材清單不是空的）才做得到；沒有就回「你身上沒有可以看的帶子。」 | 介面打開素材的畫面；之後要寫報告的話放行 `media.` |
| live | `live.start` | 開直播 | 照 live 自己開播前的檢查（`channelBlock` 等，回第一句）；車上做得到，月台上也可以 | 介面走原本的開播入口；install 加 `k.activity.allow('ride', 'live.')` |
| director | `director.window` | 看窗外 | kind 是 light_rail 或 ferry，而且 phase 是 aboard；其他回「這條線看不到外面。」或「車還沒開。」；同一趟同一站看過一次之後回「這一站的窗外你已經看過了。」 | 新函式 `windowDraft(k, state, at: { line, kind, stop })`，報告 `director.window` |

`director.window` 的細節，暫定，見 ADR 0030 第六節與回報的待決題：

- 效果：一個 `rumor` 效果，district 是那一站的街區所在的區。從內容 `transit_line` 的 stop.block 找到 block，再找 block.district；讀內容，不 import transit。
- 不花時間（坐車本來就在走），不擲骰；install 加 `k.activity.allow('ride', 'director.window')`。
- 「同一站看過一次」記在 director 自己的 ext，例如 `window: '<line>:<stop>:<day>'`。
- 委託地點先不做：要做時要從 fixer 那裡要一個查詢，另開單。

## 三、完成時回報

- 改了哪些檔、測試結果、紅燈（沒有寫「紅 0」）。
- 暫定讀法與工單沒寫但做了的：例如句子、kind 的對照、看窗外怎麼記看過。
- 和設計書不一致的地方。
