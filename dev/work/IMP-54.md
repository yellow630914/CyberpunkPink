# IMP-54：補 5 張只有 id 的牌；org_corp 開場線 12 個戰敗點的戰敗事件

- 做的人：cpp-data
- 規格出處：docs/content/COMMISSION_TEMPLATES.md（牌表、各類型的 opinion 欄）、QUESTS.md（連動一覽、org_corp 3a～3m、各委託的 opinion_setup）、OPINION.md 4.3；IMP-53 審定。

## A. 5 張牌（全部暫定，近似照既有牌）

寫進 COMMISSION_TEMPLATES「牌的欄位」圍欄（文件另有一段說明名字怎麼推的）。converter 不用改。

| 牌 | 名字 | 種類與數字 | 推的依據 |
|---|---|---|---|
| `card_hero_clip` | 英雄 | line、風向 2、花費 2 | QUESTS 連動一覽：「牌庫多一張『英雄』說法牌，風向 +2」 |
| `card_testimony` | 證詞 | line、風向 1、花費 1 | 連動 `second_source`／`captive_status`／`victim_found`（當事人的話）；OPINION 4.3 說法牌「當事人的訪談」 |
| `card_second_source` | 第二個消息來源 | line、風向 1、花費 1 | 連動 `second_source`（找到第二個肯說的人），查證過的報導 |
| `card_false_sighting` | 假目擊 | means（shift 轉移焦點）、花費 1 | 連動 `located`（鎮溺隊的公告對手）；假消息引開目光，最近的是手段牌「轉移焦點」 |
| `card_lookbook` | 造型集 | fuel、聲量 3、花費 1 | 連動 `taste_known`／`dressed_up`（伊甸園陪伴；造型與喜好）；比內幕牌低 |

結果：總包 opinion_card 12 筆；委託裡 add_card 全部對得到牌；quest.unresolved 裡「開場表的牌」記錄 0 條（原 12 條）。

## B. org_corp 開場線 12 個戰敗點（3a、3c～3m）

- 新增戰敗事件 `df_corp_stairwell`（DEFEAT_EVENTS，kind `recall`，只有 default 一段，`fails_commission: false`，`factions` 空）：醒在四號塔的樓梯間，東西被收走，不算失敗。
- 12 點改成 `戰敗：`df_corp_stairwell`（…）`，`combat.defeat` 都有值，沒有 `fail`。
- 「東西被收走」：QUESTS 沒有指哪一件物品，做不到扣物品，近似成旗標：事件的「爬起來」設 `story:org_corp_item_lost`、`story:org_corp_recall`（與選項「讓他們拿走」同一組）。
- 原本 12 點各有一行「失敗：設 `org_corp_item_lost`、`org_corp_recall`」，內容搬進事件，這 12 行拿掉（否則會有 fail）。

## 驗收

- build_all 跑兩次，38 步都 ok；總包 5264 筆（defeat_event 70、opinion_card 12）。
- check-pack errorCount 0；real-pack-smoke 4/4；unittest 796 個全綠（新增 test_imp54 6 個；test_imp53 一條改成「7 張都在」）；docs check 0。

## 要總指揮決定的

1. 打輸後 3a～3m 任務點仍開著（戰敗不算完成），可以再打，贏了會再設 `org_corp_item_kept`，與 `item_lost` 並存。要不要給這 12 點加條件「沒有 `org_corp_item_lost`」？建議加；這次沒改（超出工單）。
2. 5 張牌名字與數字全是近似，平衡時一併調。
