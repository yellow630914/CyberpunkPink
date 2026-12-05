# UI-ENGINE-I-1：M7-engine-I 的引擎資料接上介面

狀態：完成（cpp-ui）。依據：`dev/work/M7-engine-I.md` 5.4 節與總指揮審定、`dev/adr/0056`。
介面只編排，規則在引擎；沒有動 `engine/`、`tools/`、`docs/content/`，沒有 commit。

## 做了什麼

| # | 項目 | 做法 | 檔案 |
|---|---|---|---|
| 1 | `event.chain_skip` | 報告的 timeline 挑出這一拍，句子與原因照引擎的（`text`、`data.reason`）。結果卡多一行（原因放在 title），紀錄（LogView）也多一行；沒有跳過就不畫。 | `ui/src/lib/engineView.ts`（`chainSkips`、`EngineLogEntry.skips`）、`components/EventBody.vue`、`components/LogView.vue` |
| 2 | `look.bridge_level`、`look.mark_covered` | `markTag`：限制級、管理級才標一個小標（遮著的註明）；none、read、沒有欄位不標。句子本身引擎已寫進外貌文字。接在名冊詳情（RelationsDialog 的描述區）與 TalkDialog 的可收合「外觀」。 | `lib/peopleView.ts`、`dialogs/RelationsDialog.vue`、`dialogs/TalkDialog.vue` |
| 3 | `arrived_dress` | store 多 `contract.lastArrival()`（讀最近一份 `contract.arrive` 報告的 `outcome.result` 與 `summary`）。契約人面板按「到了」之後，穿著不合就跳警告提示，並把引擎寫的那一句留在規矩下面。 | `stores/engine.ts`、`components/contract/BoundPanel.vue` |
| 4 | `$chaser` | 查過：引擎做（`director/tokens.ts` 的 `tokenNames`，勢力 id 換勢力名）。只對效果與 feed、later 的句子有效，畫面原樣顯示，已測。**事件正文與選項文字沒有被換（見問題 Q1）。** | 無（只有測試） |
| 5 | `rating_parts.client`、`client_upset` | 副本頁的預估評價下面列評價明細（`ratingPartRows`，只列不是 0 的項，`client` 是「雇主不滿 −1」）。數字是引擎的 `close.parts`。 | `lib/commissionView.ts`、`components/commission/RunTab.vue` |

`stores/engine.ts` 只加了 `contract.lastArrival` 一個函式。

## 測試

- 新增 `ui/tests/engineI/UI-ENGINE-I-1.test.ts`：9 條全過。
  - 1：選項帶出的下一件條件不成立，結果卡與紀錄各有引擎的句子與原因；沒有跳過時不畫。
  - 2：`markTag` 的對照；說話視窗與名冊詳情標出遮著的管理級光紋，read 級不標。
  - 3：穿著不合的回報、侍奉走到那裡，報告結果是 `arrived_dress`、帶 `rule dress broken` 觸發點，`lastArrival` 是 dress；差事照舊 arrived。
  - 4：feed 句子的 `$chaser` 換成勢力名，紀錄沒有代號與 id。
  - 5：`ratingPartRows`；副本裡套 `commission_mod client_upset`，RunTab 多「雇主不滿 −1」，沒有不滿就沒有這一行。
- 相關測試：`tests/people`、`tests/contract`、`tests/commission/M2-ui-commission`、`tests/world/M2-ui-world`、`tests/log`：11 個檔、238 條全過。
- `npx vue-tsc --noEmit`：0 錯。

## 問題

### Q1　事件的正文與選項文字裡的代號沒有被換掉（交 cpp-architect）
- **前因後果**：M7-engine-I 5.4 寫「`$chaser`：事件正文的勢力名照代號換，畫面不用改」。實際上 `tokenNames`／`names` 只用在效果、feed、later 的句子；`eventView().text`（`director/run.ts` 約 327 行）與選項文字原樣回傳。事件正文寫 `$chaser 的人在街口等他。`，AI 關閉時玩家會看到 `$chaser`（`$a`、`$b` 同理，不只這一個）。AI 開著時模板字只是寫作的底，不會有這個問題。
- **選項**：(a) `eventView` 回傳前用同一份 names（代號與登場角色）換掉 `text` 與選項的 `text`；(b) 規定內容的正文不寫代號（只在效果、feed 裡寫），文件註明；(c) 維持，介面自己換。
- **建議**：(a)。介面不該換（那是規則資料的一部分）；內容已經有人在正文寫 `$a`（成人事件、戰敗事件的 patch 文字）。

### Q2　`commission.finish` 的報告沒有 `rating_parts`、`client_upset`
- **前因後果**：`settleDone` 的 `result`（`rating`、`rating_parts`、`client_upset`）只交給 `activity.end` 的接聽者，沒有留在報告或存檔裡。介面在結算框（CommissionScreen 的 `data-settle`）拿不到最終的評價明細，只能在副本進行中看預估（`close.parts`）。結算框現在只讀 `PayoutRecord.rating`。
- **選項**：(a) `commission.finish` 報告的 timeline 多一拍（例：`commission.rating`，`data: { rating, rating_parts, client_upset? }`）；(b) `PayoutRecord` 多 `rating_parts`、`client_upset`；(c) 維持，只看預估。
- **建議**：(b)，結算框本來就讀 payout，改動最小；也方便之後背刺檢查與中間人的態度讀 `client_upset`（GI-2）。引擎補上之後介面再接一行（`ratingPartRows` 已備好）。

### Q3　光紋級別的名字
- **前因後果**：`bridge_level` 只有代號（none、read、limit、manage），引擎沒有顯示名稱；限制、管理級的句子在外貌文字裡，但小標需要一個名稱。目前小標的字（「限制級光紋」「管理級光紋」「（遮著）」）寫在 `ui/src/lib/peopleView.ts`，是顯示用的字，沒有判斷。
- **選項**：(a) 維持（介面的字）；(b) 引擎規則表（`looks.contract`）多一組級別名稱，介面讀它。
- **建議**：(a) 先；(b) 等 DOC 統一橋權級別的名稱時一起做。

### Q4　`arrived_dress` 的訊息沒有存在佇列那一條
- **前因後果**：穿著不合規矩的那一句只在報告的 `outcome.summary`，面板的警告留到下一次動作為止（頁面重開就沒了；紀錄裡仍有）。佇列的每一條沒有「到的時候穿著不合」的記號。
- **選項**：(a) 維持；(b) 引擎在 `order` 上記 `dress_broken: true`，面板在那一條標。
- **建議**：(a)，滿意度的扣分與觸發點的事件已經是主要的回饋。

## 總指揮審定（2026-12-05）

- 五項收下。
- Q1：是 bug。交 M7-tuning-engine 一起做（eventView 回傳前換掉正文和選項的代號）。
- Q2：交 M7-tuning-engine（`PayoutRecord` 帶 `rating_parts`、`client_upset`）。引擎做完後，介面接結算框的那一行。
- Q3、Q4：照建議維持。
