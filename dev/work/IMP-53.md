# IMP-53：自訂輿論牌 7 張，加 FIX-Q8 收尾

- 做的人：cpp-data
- 規格出處：docs/content/COMMISSION_TEMPLATES.md（特殊任務專用的牌表）、docs/content/QUESTS.md（各牌的說明與開場表）、docs/systems/OPINION.md 4.3、4.3a、6（牌的種類與數字）、engine/src/features/opinion/model.ts 的 `cardProblems`；FIX-Q8：dev/work/IMP-49.md Q3、DOC-DF10.md Q3、Q4、FIX-Q7.md Q4、docs/gear/ITEMS.md 4 節。
- 照規格轉寫，沒改引擎、沒碰 ui、沒碰服裝欄。數字語意規格沒寫清楚的，照同類既有牌近似，全部標暫定。

## A. 自訂輿論牌 7 張（IMP-53）

放的地方：COMMISSION_TEMPLATES.md 的「牌」表底下新增「牌的欄位」一段，一個 ```json 圍欄放 7 筆 `opinion_card`（寫法同直播目標的圍欄）。`commission_templates.py` 新增 `convert_cards`，寫 `out/opinion_card.json`（過 `opinion_card` 欄位表）；build_all 自動收進總包。`lib/q_embed.py` 的 World 讀 out 的牌，所以開場表的 `add_card` 接回來（原本因為查不到牌而整個拿掉）。

| 牌 id | 牌名（QUESTS 原文） | 種類 | 花費 | 數字 | 為什麼這樣寫（暫定） |
|---|---|---|---|---|---|
| `card_master_30s` | 母帶的前三十秒 | line | 2 | wind 2、`inside: true` | 原文「說法牌，數字 5，對手不能下架」；說法牌風向上限 ±2，取上限；不能下架 = 內幕牌的旗標 |
| `card_backup_30s` | 備份的前三十秒 | line | 1 | wind 1 | 原文「說法牌，數字 3」；照比例母帶 2、備份 1。「沒有查證時對手可以否認讓它失效一次」欄位表沒有鍵，沒寫 |
| `card_gasoline_cam` | 後門巷子的監視畫面 | fuel | 2 | voice 5 | 原文「高數字的料」；內幕牌是聲量 4、花費 2，高一點取 5。「只在第 3 階段那一場用得到」由開場表只在那一階段加牌達成 |
| `card_ledger_page` | 退伍金只付了一半的那一頁 | fuel | 2 | voice 5 | 同上 |
| `card_old_ad` | 二十年前的那張廣告 | fuel | 2 | voice 5 | 同上 |
| `card_raid_order` | 搜查令 | fuel | 2 | voice 5 | 同上 |
| `card_trace_order` | 追蹤她的工單 | fuel | 2 | voice 5 | 同上；「對手第一次下架她的牌無效」是委託自己的對手規則，欄位沒有 |

接回 `add_card` 的委託：fx_monroe_c_fourth（gasoline_cam）、fx_viv_c_master（master、backup）、cp_penny_c_story（trace_order）、fc_starbelle_c_ledger（ledger_page）、fc_nora_c_contract（old_ad）、rg_paladin_c_bathhouse（raid_order）。其餘 `card_inside_scoop` 本來就是引擎內建牌。

## B. 收尾（FIX-Q8）

### 1. 任務點的「戰敗：自訂」改指新事件

- `lib/q_node.py`：`戰敗：`df_…``寫戰敗事件的 id 就直接指那一筆（原本只讀類 kind）。
- QUESTS.md 改寫（逐筆）：

| 出處 | 原本 | 改成 |
|---|---|---|
| pth_gunner 7a（柊） | `戰敗：自訂（見上）。` | `戰敗：`df_duel_hiiragi`（不算失敗）。` |
| fc_hizakura 3（椿） | `戰敗：醒在別墅的客房（不走戰敗事件，不算失敗）。` | `戰敗：`df_exam_guestroom`（醒在別墅的客房，不算失敗）。` |
| fc_kunlun 3a（蘇凝） | 沒有戰敗行（只在內文寫「輸了可以下週再來」） | 加 `戰敗：`df_exam_lounge`（醒在考核場地的休息室，不算失敗）。` |
| fc_maids 2a（玖月） | `戰敗：醒在白手套的休息室（不算失敗）。` | `戰敗：`df_exam_lounge`（醒在白手套的休息室，不算失敗）。` |
| fc_orihime 2a（織姬） | 沒有戰敗行 | 加 `戰敗：織女的預設。`（同奏那一點的寫法，讀成 `df_arrest_orihime`） |
| oth_peach7 2a（奏） | `戰敗：織女的預設。` | 不動，原本就讀成 `df_arrest_orihime` |

產出已驗：6 個戰鬥點的 `combat.defeat` 都有值，都沒有 `fail`（戰敗不算失敗）。

### 2. 柊「一週後才能再打」

寫得出來，用既有的寫法：
- 戰敗事件 `df_duel_hiiragi` 的「收下名片」：`flag story:pth_gunner_duel_lost`（原本寫 `flag pth_gunner_duel_lost`，沒有 `story:`，任務條件讀不到，一併修）加 `later { npc: npc_debbie_reed, after_hours: 168, flags: { pth_gunner_duel_ready: true } }`。
- `lib/ev_clauses.py`：寫了 `npc:` 的 `later { … }` 才轉成 `later` 效果；EVENTS_CITY 那幾句沒有 npc 的說明照舊不轉（測試守著）。
- QUESTS：7a 條件加「沒有 `pth_gunner_duel_lost`」；新增 7b「一對一（一週後再來）」，條件 `accept`＋`lost`＋`flag { key: pth_gunner_duel_ready }`，內容與 7a 相同。所以輸了之後 7a 關、一週（168 小時）後 7b 開。
- 近似之處：`later` 一定要掛一個固定 NPC，柊不是固定 NPC，借這條線的黛比（只立旗標，不演她）；「一週」照原文 168 小時，名片上寫的是「日期」。

### 3. 軟著陸樣品的藥效

`tools/import/dict/drugs.json`（items.py 讀的藥機制表）新增 `drug_soft_landing_sample`：持續 480 分鐘（一次長休）、`eases_withdrawal: true`、藥效過後 `after.instant` 沉溺 +1（同紅線的 sink +1）、不寫成癮（ITEMS 原文「沒有」）；`use` 照其他藥。ITEMS 4.2 表後加一條說明。近似：「一覺過完一次戒斷」引擎沒有，用「生效中戒斷懲罰減半」。`test_data2` 的 `unmechanized` 例外已拿掉，有 drug 的藥從 26 增為 27。

## 驗收

- `python3 tools/import/build_all.py`：38 個步驟全 ok（含 lore_build）；總包 5258 筆（opinion_card 7）。
- `cd engine && npm run check-pack -- packs/base/pack.json`：errorCount 0。
- `cd engine && npx vitest run --config vitest.long.config.ts real-pack-smoke`：見回報。
- tools/import unittest：790 個全綠（原 781，新增 test_imp53 的 9 個）。
- `python3 tools/docs/check.py`：0 個問題。

## 沒做、要總指揮決定的

1. **還有 5 張牌沒有任何說明**：`card_hero_clip`、`card_testimony`、`card_second_source`、`card_false_sighting`、`card_lookbook` 在 COMMISSION_TEMPLATES 與 QUESTS 的開場表用到，但文件沒有登記、也沒有名字與數字（只有 id），照「不補沒寫的」沒做；那幾列的 `add_card` 仍舊拿掉（`quest.unresolved` 有記）。要不要補名字與數字？建議補（名字照 id 的意思，例如「英雄」說法牌風向 +2 在 QUESTS 連動一覽有寫）。
2. **赤鳶沒有任務點**：QUESTS 裡沒有赤鳶的戰鬥點（只有 ENEMY_ROSTER 的傳奇人物表），所以只有 enemy 帶 defeat，沒有任務點可改。
3. **QUESTS 還有 12 個「戰敗（自訂）：醒在四號塔的樓梯間」**：開場的前公司對手（org_corp 線，12 家各一點），不在這張單列的範圍，沒有對應的戰敗事件，仍是自訂（原文留在 text）。要不要也各補一筆（或共用一筆）戰敗事件？
4. 蘇凝（崑崙）「下週再來」與椿「隔天再試」：照 DOC-DF10 審定列為近似，沒有加時間冷卻。
5. 7b 是複製的任務點；若要避免複製，可請引擎讓條件支援「旗標 A 不在或旗標 B 在」。建議維持現狀。

## 總指揮審定（2026-12-06）

收下。驗收全過：build_all 38 步、check-pack 0 錯、real-pack-smoke 4/4、import 測試 790、docs check 0。

1. 補那 5 張只有 id 的牌：要補。收束原則是改寫到能進遊戲，不是拿掉，開 IMP-54 補。名字和數字從 QUESTS 的上下文和連動一覽推，近似照內幕牌，全部標暫定。
2. 赤鳶只有 enemy 帶 defeat：照現狀。
3. org_corp 開場線那 12 個「醒在四號塔的樓梯間」：要補。開 IMP-54 寫一筆共用的戰敗事件，12 點都指它。
4. 椿和蘇凝不加時間冷卻：照現狀（DOC-DF10 的近似）。
5. 7b 複製 7a 的任務點：照現狀。
- `later` 借黛比掛旗標的近似：接受。
