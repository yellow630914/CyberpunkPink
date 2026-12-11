# 0hn：錢、物品與正文對不上

來源：待修清單 0hn（併入 0fl、0hg 汽水與熱咖啡、0hk 買咖啡與 C$ 3）；測試 session 報告 `git show origin/claude/0s-real-ai:dev/reports/0s-verify/batch2-misc.md`、`batch2-0h0-0h2.md`、`0fp-0g8.md`、`dev/reports/0s-feature/world-shop-work.md`（W16）。
使用者 2026-12-11 裁決①：**引擎先定價錢與有沒有拿到，正文照結果寫，不加提示詞規則**。
執行：cpp-feature（子代理）。不打真的 API；真 AI 重驗交給測試 session（第五節）。

- 狀態：**做完，待總指揮驗收、提交**。
- 提示詞版本：0.3.25 → **0.3.26**（`version.json`、`index.ts` 說明、`judge.json`、相關測試的版本清單）。
- 最高準則：沒有處理任何玩家匯入或寫的東西；價錢、貨架、規則表都是引擎資料。
- 新不變式3089：見第三節。
- 沒有改核心（L0～L5）、沒有改 `ui/src/stores/engine.ts`。

## 一、先讀 0gk：現況

0gk（`dev/work/0gk-0gm-0g5-0gx.md`）做的是：判定與算回報帶 `<goods>`（標價是物品的**目錄價**）、沒有標價時帶 `<prices>`、`reconcileSpend` 把「拿到有標價的東西又只有一筆付款」的付款換成標價×件數，寫正文只照 `<results>`。

自由行動的資料流（`engine/src/shell/ai/freeAction.ts`）：擲骰 → judge（AI 交成功程度、理由、轉折）→ reward（AI 交 item／cash 的 items，`check` 裡 normalize → `reconcileSpend` → 驗證）→ narrate（`<results>` 是 reward 驗過、寫成白話的幾行，`<report>` 帶判定的理由與轉折）。行動種類 `rewardByRules`（殺價）不問 reward，結果完全由規則表定，但判定的理由與轉折照樣進報告。

## 二、根因與修法（逐項）

| 項 | 根因 | 修法 |
|---|---|---|
| 自由行動買咖啡扣 5、貨架標 6（0hk） | `<goods>` 的標價是物品的目錄價（5），沒乘區行情（食物 ×1.10）；貨架是 `quote`（店家倍率、區倍率、行情、區域狀態、折扣）。兩邊各算各的 | 新增 `engine/src/features/trade/offer.ts` 的 `localOffer`（trade 是 L6，對外匯出）：站在店的設施上、這間店今天上架它 → 貨架價（`dealPrice` 優惠價或 `quote`）加今天剩幾個；否則 → 目錄價 × 這一區這個貿易類別的行情（街邊價）。`rewardFormat.ts` 的 `rewardGoods`／`rewardStaples` 多收 `state`，價錢都走它，判定、算回報的 `<goods>`、`<prices>` 與驗證（`reconcileSpend`）同一份。**總指揮補充說的「外殼用道具底價沒乘 ×1.10」就是這一項；沒有動核心**（`marketMult`、`quote` 都是 trade 自己的） |
| 超商買咖啡失敗說售完但貨架剩 4（0hk） | 判定與算回報看不到貨架：AI 只能猜有沒有貨 | `<goods>` 站在店裡且店今天上架時，標價後多「；桃子屋今天還剩 3 個」（賣完了寫「今天賣完了」）。是資料，不是規則；judge 的 `goods` 說明句多半句「標價後面接這間店今天上架的剩餘件數（貨架上的事實）」 |
| 汽水大成功判成白撿、正文跟著改（0hg） | 判定理由寫「投下五元，又多滾出一罐」（白撿），reward 交兩罐，`reconcileSpend` 照拿到的件數收兩罐的錢（10），正文照結果寫成「零錢少了十元」，玩家覺得大成功反而多付 | `reconcileSpend` 多收玩家的原話：玩家話裡寫了要買幾個（新函式 `askedQty`：名字前面緊接的「數字＋量詞」，中文數字與阿拉伯數字都認，只讀玩家自己寫的數量，不猜意圖）時，付錢的件數最多算到那個數字；多拿到的是白撿的。結果寫「失去：現金 5」「拿到：汽水 ×2」，正文照寫（先付五元、又多掉一罐）。沒寫數量照拿到的件數 |
| 熱咖啡扣 5 正文說拿到、背包沒有（0hg） | 當時正式包沒有咖啡（`it_coffee_can`「咖啡」是 0h2 才補的，價 5、食物）。0h2 重驗：大成功拿到咖啡並入包 | 不用再改資料：現在資料有咖啡，`<goods>` 對得上「熱咖啡」（名字字串比對）。資料裡真的沒有的東西（例：熱可可）仍是「付了錢、沒有物品」，`<results>` 只有扣款，正文照 `GOODS_FLOW_RULE`（0gk，已存在）不寫收進口袋 |
| 殺價失敗正文說價錢高了實際沒變（0fl） | 殺價結果完全由規則表定（失敗 ×1.00），但判定的轉折（AI 在不知道表的情況下編的後果，如「價錢比剛才高了一截」）照樣進報告的 timeline 與摘要，寫正文看到它 | ① 判定的請求對 `rewardByRules` 的行動多一段 `<outcomes>`：每一種成功程度程式已定的結果（`settledOutcomes`：照行動種類的退路與內建來源驗，寫成白話，和 `<results>` 同一套字；不改狀態），judge 的 system 多一句說明（`JUDGE_OUTCOMES_RULE`，只說這段是什麼、理由照那一級寫）；② 這種行動 judge 的 `check` 把轉折清成空字串（報告與摘要都不帶，結果的那一行由程式寫）。只動殺價（目前唯一的 `rewardByRules`） |
| 正文自編「C$ 3」（0hk） | 開場與事件的正文沒有任何物價資料，AI 提到價錢就自編 | 注入資料 `here` 多一行「物價：咖啡 6、汽水 6、街邊的麵 6」（`promptData.ts` 的 `herePriceRow`：這裡買日常食物最便宜的三樣，照所在地的價，和自由行動的 `<goods>` 同一份）；在網內與沒有位置時沒有。沒加提示詞規則 |

## 三、新不變式3089

1. **價錢照所在地**：自由行動的 `<goods>`、`<prices>` 與付款驗證的價錢，站在店裡且店今天上架它時等於貨架價（`quote`／優惠價）並帶今天剩幾個，其餘等於目錄價 × 這一區的行情；貨架標 6 的東西自由行動也是 6。
2. **付款件數不超過玩家寫的數量**：玩家話裡寫了要買幾個時，付款最多算那個數字的錢；沒寫數量照拿到的件數。
3. **結果由規則表定的行動**（`rewardByRules`）：判定請求帶 `<outcomes>`（每一級的結果），判定交的轉折不收（報告、摘要不帶）。
4. **`here` 有「物價」一行**（現實的位置、有食物物品時）。
5. **提示詞 0.3.26**。

## 四、改了哪些檔

引擎：
- 新增 `engine/src/features/trade/offer.ts`（`localOffer`）；`trade/index.ts` 匯出。
- `engine/src/shell/ai/rewardFormat.ts`：`RewardGood.shop`、`offerOf`、`rewardGoods(k, texts, state?)`、`goodsLines`（店名與剩幾個）、`rewardStaples(k, state?)`、`numberOf`、`askedQty`、`reconcileSpend(items, goods, playerText?)`。
- `engine/src/shell/ai/freeAction.ts`：`JUDGE_GOODS_RULE`（多半句）、`JUDGE_OUTCOMES_RULE`（新）、judge 的 sections／build（`goods` 帶 state、`outcomes`）、judge 的 `check`（清轉折）、`settledOutcomes`（新，匯出）、reward 的 `<prices>`、`reconcileSpend` 傳玩家原話、`goodsOfReward` 帶 state。
- `engine/src/shell/ai/promptData.ts`：`herePriceRow`、`here` 多一行。
- 提示詞資料：`engine/data/prompts/version.json`（0.3.26）、`index.ts` 說明、`tasks/judge.json`（goods 改半句、多 outcomes）。
- 測試：新增 `engine/tests/shell/0hn-money-items.test.ts`（10 條）；版本清單／斷言 0.3.26：`tests/shell/0bi、0bp、0bq、0ge-dress-rule、0gk-0gm-0g5-0gx、0gp-prose-leftovers`。
設計書：`docs/systems/PROMPTS.md`（judge 第 14a、14b 條、reward 3c 句、`here` 列）、`docs/systems/TRADE.md` 第 11 節。

和其他代理同一檔：沒有（`git status` 看到的別人改的檔，我都沒碰；`engine/src/shell/ai`、`features/trade`、`data/prompts` 開工時都是乾淨的）。

## 五、沒做的事與要總指揮／使用者決定的

- **D1　在超商櫃台買「一般的東西」還要擲骰、可能失敗（0hk）**：自由行動一律先擲骰，這是自由行動的設計，不是文字問題。我只讓失敗的敘事看得到貨架（剩幾個），失敗仍不會得到東西。要根治需要設計：站在店的設施上、玩家寫的是買這間店今天上架的東西時，改成直接走結帳（不擲骰、扣庫存、拿到），或把 DC 固定成 trivial。建議做後者之前先問使用者（涉及自由行動與商店兩套系統的分界，且會動核心的行動種類）。
- **D2　自由行動買東西不動貨架庫存**：貨架寫「剩 4」，自由行動買了一罐，貨架仍是 4。要動就要在 reward 的套用多一筆 `trade.shops.sold` 的變更（trade 的 ext），屬於 D1 的一部分，一併決定。
- **D3　失敗／大失敗的錢**：現在由 reward AI 決定（失敗可能沒扣錢，大失敗可能「吞幣」扣了錢），結果與正文一致（0fp 重驗 6/6 一致），沒有再收緊。若要「失敗＝沒買成＝錢不動」的固定規則，是行為決定，要使用者點頭。
- **D4　`<prices>` 與 `here` 的物價都只列最便宜的三樣食物**：玩家買別類東西（頭燈、衣服）仍靠 `<goods>`（話裡提到名字才有）。
- 暫定：`askedQty` 沒寫數量時不夾（照拿到的件數收錢）；寫了「一罐」之類才夾。「買一些汽水」這類不會被夾。

## 六、給測試 session 的重驗步驟（提示詞 0.3.26，要等總指揮提交；瀏覽器真 AI）

1. 超商（桃子屋，四十二番街下城段）貨架標咖啡 6：站在店裡自由行動「買一罐咖啡」×6，每次成功扣 6（不是 5），失敗正文不寫「售完」（請求裡 `<goods>` 寫「桃子屋今天還剩 N 個」）。
2. 街上（天井市場）「在販賣機買一罐汽水」×6：扣款等於這一區汽水的價（食物行情 ×1.10 的區是 6），同一區每次一樣；大成功多掉一罐時只扣一罐的錢、背包 +2，正文寫「付了……掉出兩罐」，不寫成多付。「買兩罐汽水」大成功拿到兩罐時扣兩罐的錢。
3. 熱咖啡 ×6：成功時背包有咖啡、扣款一致，正文不寫沒扣的錢。
4. 殺價失敗（講價）×6：正文不寫「價錢變高了」；結果「殺價沒有談成：今天的價錢不變」。大失敗才寫被抬價（×1.1）。
5. 開場與走路事件的正文提到價錢時，是 `here` 的物價（咖啡 6…），不出現 C$ 3 之類（只看有沒有提到價錢的那幾次）。

## 七、測試結果（都在工作區，沒 commit）

- 新測試 `tests/shell/0hn-money-items.test.ts`：10 條全過（含正式包 `it_coffee_can` 在桃子屋 `localOffer` 6、剩 3 的手動核對）。
- `tests/shell` 整個目錄：943 過、2 失敗，**兩條都是別的代理的改動**（`tests/shell/0cw-opening-narration.test.ts` 的 `openingReports`：多了 `roster.fixer_known` 報告，來自 `features/roster/ops.ts` 的未提交改動），與本單無關。
- 相關檔：`tests/features/M2-market、M2-trade、M2-fix-bugs、M7-perk-stats、0g8-seduce-gate`、`tests/boundary/m2-trade.boundary`、`tests/whitebox/B022`、`tests/data/M7-ai-wiring-data、M2-data-rules`、`tests/shell/M7-ai-wiring、0fp-free-action-consistency、0gk-0gm-0g5-0gx`：全過（332 條）。
- `npx tsc --noEmit`：src 0 錯；tests 只有別人的 `tests/features/0hj-0hb-0hc.test.ts` 2 個錯（不是本單）。
- `npx vitest run tests/smoke`、`tests/core/layers.test.ts`、`tests/data/M7-ai-wiring-data`：39 檔 496 條全過。
- `python3 tools/docs/check.py`：0 個問題。
