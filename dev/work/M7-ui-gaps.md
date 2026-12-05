# M7-ui-gaps（第 B12 批；cpp-ui，2026-12-05）

- 交給：cpp-ui。依據：dev/work/M7-plan.md 第 8 節 B12；dev/work/M7-ai-wiring.md 第五節；M7-plan 的「轉給 B12」四段（B8、B10、B11、B3）。
- 規則：元件只編排；規則（命中、價格、DC、能不能做）全在引擎；介面不審核任何字（AI 回的字、玩家匯入或輸入的字一律原樣、文字插值、沒有 v-html）；角色都是成年人；間距用 `var(--space-N)`、介面沒有 Math.random。

## 一、A 組（引擎已做完、畫面接上）

| 項 | 用的引擎介面 | 畫面 |
|---|---|---|
| 委託簡報的 AI 欄 | `Game.readForm('commission_gen', { fixer, offer })` | `TakePanel.vue` 打開時讀；接時傳 `accept(..., { pay, gen: value })`；null 不帶 |
| 進店的今天優惠 | `Game.fillForms('flavor_shop', [shop])`、`shopView().deals` | `ShopDialog.vue` 背景填、列 deals、車裡 `deal: true` 的列（`lib/lifeView.ts` 的 `CartRow.deal`） |
| 請他幫一個大忙 | `readForm('npc_act', { npc, goal })`、`dealInput` | `TalkDialog.vue` 的「big」窗格：列選項，選一個後 `act` |
| 事件、戰敗、接案的正文 | 報告的 `narration.text` | `EventBody.vue`、`DefeatPanel.vue`（`lib/afterBattleView.ts`）、`CommissionScreen.vue`；沒有正文顯示摘要 |
| 續寫、重寫 | `Game.moreText(id, { mode, direction })` | 新 `components/MoreTextBar.vue`，放進 `LogView.vue`；status 照 `MoreTextResult` 顯示 |
| NPC 細節與近況、委託階段句 | `actor.ext.flavor`、`actor.ext.npc_news.text`、`job.stage_lines` | `TalkDialog.vue`、`RelationsDialog.vue`、`CommissionScreen.vue` |
| B11 世界 | `areaView.flood`、`areaView.refresh.state`、`alarmLeft` | `lib/siteView.ts` 的 `areaFacts`、`alarmText`；`SiteScreen.vue` 警報標籤 |
| B10 店面與合夥 | `partners`、`workShift.with`、`shiftBlock` | `home/ShiftBox.vue` 夥伴選單 |
| B10 黑市、洗錢、長期折扣 | `shopView().black`、`escortDraft`、`launderRows`、`launderDraft`、`negotiateLong`、`longBlock` | 新 `shop/ShopBlack.vue`、`shop/ShopLaunder.vue` |
| B10 月台市以人情付 | `Cart.pay: 'favor'`、`price_cash` | `ShopDialog.vue`、`toCart` |
| B10 拍賣 | `bid`、`next_bid`、`bidDraft`、`bidBlock` | `garage/RoutesPanel.vue` 出價鈕 |
| B8 近況與路人 | 附近的人的 `doing`、路人角色 | `people/PersonRow.vue`、`people/NearbyPeople.vue`（`lib/peopleView.ts` 的 `splitPassers` 只分組） |
| B8 換韌體、雇看門 | `reflashBlock`／`reflash`、陣營清單 | `home/PeoplePanel.vue`；耳目旗標不顯示 |

store 轉接都在 `ui/src/stores/engine.ts`。

## 二、B 組（原 B12）

- 做了：角色卡改讀引擎（`characterCard()`：名字、出身、信譽與稱號、特質與缺陷、六屬性基礎值與有效值；`CharacterDialog.vue`）。重設塑形入口原本就在 `NetTab.vue`。
- 沒做（原因）：
  - 指南收集：指南是介面自己存的清單，引擎沒有「碰過哪些系統」的查詢；等架構師給。
  - 「待處理」清單：引擎沒有查詢，照單子的指示跳過、回報。
  - 這裡的舊服務、存檔外層 `legacy`、車上能做的事與改目的地、橋參數效果句、讀檔每一樓重試／回退、偽造授權與藥泵裝藥畫面：這一輪時間用在 A 組與驗收，沒開工；各自的引擎介面沒有逐項查過。

## 三、暫定的地方

- `characterCard` 的屬性加成來源（`src`）一律 null：引擎沒有查詢。
- 示意世界的 `FakeProvider` 非自動模式回「（假的服務商）」，戰敗開頭因此顯示 AI 的字（測試已改為「有正文就用正文」）。
- 說明字去掉了「親密度 +1」這類寫死的數字（Hint 掃描測試不准），改成沒有數字的句子；正確數字應由引擎給。

## 四、驗收

`ui/tests/gaps/M7-ui-gaps-ai.test.ts`（21 條）、`ui/tests/gaps/M7-ui-gaps-world.test.ts`（14 條）；共用 `ui/tests/helpers/gapsWorld.ts`。真引擎、假 AI。

## 五、B12b（cpp-ui，2026-12-05）

範圍：B 組剩下的六項逐項查引擎介面；有就接，沒有就列給架構師。再替沒截過圖的新畫面截 1440 與 390 兩種寬度（`gapsb-*`）並修版面。

做了：
- 這裡的舊服務：診所、身體療程（療養院）、買車改裝、烤漆染色改由引擎問設施（`e.placeServices.list()`，讀 `clinicHere`、`bodyworkHere`、`shopHere`、`dyeShopHere`）；示意資料只剩中間人與不動作的小服務，以及機甲整備。
- 讀檔每一樓重試／回退：存檔對話框的紀錄分頁列 `undoLabels`，每列「回退」（`undoSteps(n)`），最新一列有「重試」（`stepActions().retry`）；引擎讀檔時會清掉回退堆，所以讀檔後沒有舊樓可退。
- 偽造授權：診所「修理與解鎖」多偽造區塊（請中間人或請夥伴；報價、花的時間與失敗代價都讀 `forgeQuote`／`forgeBlock`）。
- 藥泵裝藥：角色「身體」分頁多藥泵面板（`pumpView`、`pumpItemBlock`、`pumpBlock`、`loadPumpDraft`）。
- 橋參數效果句：M4-fix-2 已接（`bridgeParamEffect`），這次不用動。
- 版面：商店（今日特價、黑市、洗錢、平台市集）、事件正文、戰敗、續寫／重寫鈕、人物詳情（風味、近況）、委託簡報與階段、據點警報倒數與淹水都截圖看過。修掉：黑市同一句原因出現兩次；續寫與插圖鈕直排改成一列；藥泵與偽造的下拉選單改用代幣上色。

沒做（原因）：
- 存檔外層 `legacy`：還在用的有 `guides`（指南收集，等架構師查詢）、`pending`（待處理，等架構師查詢）、`character`（標題與新遊戲畫面）。其餘欄位是死資料但 repro、saves 測試還斷言它們，沒刪。
- 車上能做的事與改目的地：引擎沒有改目的地的操作，搭車期間只放行 `commit:transit.`、`commit:event.`、`event.start`、`chain:free_action`、`commit:npc.`、`grid.`、`commit:grid.`，也沒有「車上能做什麼」的查詢。
- 指南收集與「待處理」：照單子這次不做。

示意資料新增（供截圖與測試）：暗盤與月台市集（`demo_dark`、`demo_bazaar`）、阿蓮雜貨洗錢、溜槽淹水、廠區警報與增援、月台市多一個格子、`bp_pump` 設為藥泵。

暫定：
- 機甲整備維持示意資料：`servicesHere` 在 `features/mech/garage_common`，沒有進入口檔，B043 不准深層 import。
- 「重試」只給最新一步，原因讀引擎。

要架構師補：
- `features/mech/index.ts` 匯出 `servicesHere`。
- 搭車改目的地的操作，和「搭車時可做的事」查詢。
- 設施種類欄位或查詢（中間人的店）。
- 指南收集與待處理清單的查詢（這也擋住 `legacy` 瘦身）。
- `characterCard` 的屬性加成來源 `src`。

驗收：`ui/tests/gaps/M7-ui-gaps-b.test.ts`（17 條），真引擎、假 AI。全部 `ui` 測試 105 檔 1908 條通過，vue-tsc 0 個錯。
