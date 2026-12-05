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
