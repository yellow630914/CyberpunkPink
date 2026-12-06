# DOC-EV9：事件轉換器整筆擋下的 23 件事件，改寫成轉換器讀得懂的寫法

> 指派：資料代理。分支 `claude/stoic-gauss-lqlz0t`。依據：`tools/import/out/event.unresolved.json` 的 `rejected`（23 件，每件附原因）；先前的同類工單 [DOC-EV8](DOC-EV8.md) 與 DOC-EV1～7 第 2 節的寫法約定。
> 狀態：做完，`rejected` 23 → 0；有 6 個問題待總指揮審定（第 4 節）。
> 只改 `docs/content/` 的兩個檔（`EVENTS_CITY.md` 22 件、`LURE_EVENTS.md` 1 件）和這份工單；沒有動 engine/、ui/、tools/、QUESTS.md；沒有 commit、沒有 stash。
> 原則：照原文轉寫，不加原文沒寫的效果；規格寫不出的用近似並在原處寫「暫定」或括號說明；所有角色成年；沒有加血腥、懷孕；成人內容沒有動。

## 1. 改寫表

「出處」一欄：原文與新寫法都在 EVENTS_CITY.md（`wa_kiss_latent_first` 在 LURE_EVENTS.md）。「條件」「效果」寫法的對照：engine/data/schemas/params 的 condition／effect 表、engine/data/rules/home_mods.json。

| id | 原文 | 改成什麼 | 為什麼（近似或暫定） |
|---|---|---|---|
| `wa_kiss_latent_first` | 條件說明的括號裡再套一層括號：（…；吻的資料已有（DATA-2）；…） | 拿掉括號裡的括號，條件 `all [ malware { id: mw_fairy_kiss, stage: 0 }, not flag { key: kiss_first_seen } ]` 不變 | 轉換器把括號裡的括號當成條件的一部分，整段讀不懂。內容沒變 |
| `si_well_after_bout` | `arena_result`；（AUDIT-events E26：…`well:fought_today`…） | `arena_result`（範圍 adult；…刪掉原本的 requires 旗標 well:fought_today） | 這件在「要地」節（site 範圍），該範圍沒有 `arena_result`；用 IMP-42 讀的「範圍 <id>」括號語（同 `nt_colony_stall`）改屬 adult 範圍，觸發點 `arena_result` 在那個範圍的表裡。括號裡原本帶反引號的旗標名拿掉反引號（反引號會被當成觸發點一起檢查） |
| `si_tower_ledger` | 成功：帳單 −75（這週的房租減半） | 成功：`bill { item: rent, amount: −75 }`（這週的房租減半） | 帳單減少要寫 item；房租的 item 是 `rent` |
| `si_wreck_signal` | requires 的括號說明裡有 `[QUESTS](QUESTS.md)` 連結 | 連結改成「QUESTS 的夥伴線」純文字，條件 `any [ flag cp_jo_secret, flag city_event:armistice ]` 不變 | 連結的小括號被當成括號的結尾，整段條件讀不懂 |
| `nt_avenue_netvigil` | requires 沉溺 60 以上，或貞網局敵對值 20 以上 | `requires: any [ track { track: sink, min: 60 }, hostility { key: netvigil, min: 20 } ]` | 沉溺用既有的 `track` 條件（sink）；貞網局的勢力 id 是 `netvigil` |
| `nt_wreck_ghost` | 聽懂它（需要沉溺 40 以上） | 聽懂它（`need: track { track: sink, min: 40 }`） | 「沉溺 N 以上」不是技能，改 need |
| `nt_deep_logout` | 按下去（定力 DC 13；沉溺 80 以上時 DC 16）；類型行「沉溺 80 以上 ×1.5」 | 拆兩個選項：沉溺 79 以下 DC 13（`need: track { track: sink, max: 79 }`）、沉溺 80 以上 DC 16（`need: track { track: sink, min: 80 }`），兩個的結果相同；類型行改 `weight_mods: [{ if: track { track: sink, min: 80 }, mult: 1.5 }]` | 選項沒有依狀態換 DC 的寫法，拆成兩個選項（暫定，已在原處寫明）；`weight_mods` 是類型行本來就有的寫法，原文數值不變 |
| `nt_deep_trader` | 坐下來談（交涉 16；有旗標 `deep:knows_price_<自稱>` 時 DC 13）；先問牠要什麼的成功：旗標 `deep:knows_price_<自稱>` | 拆兩個選項：沒有旗標 `deep:knows_price` 時 DC 16、有旗標時 DC 13（`need: not flag` ／ `need: flag`），結果相同；「先問牠要什麼」立旗標 `deep:knows_price` | 旗標鍵不能帶代號，改成固定的 `deep:knows_price`（不分是哪一位流竄 AI，同 `nt_colony_stall` 已有的寫法）；DC 依旗標換拆成兩個選項（暫定） |
| `hm_door_eden_recovery` | 簽字：旗標 `contract:signed_eden`、一條契約指令進佇列（伊甸園） | `order { order_kind: work }`（一條契約指令進佇列，伊甸園的；指令種類原文沒寫，近似成「工作」，暫定） | 契約指令用既有的 `order` 效果；種類照 ADULT_EVENTS 伊甸園契約那兩件（`ev_ad_*` 簽約）用的 `work` |
| `hm_door_raid` | 藏違禁品（隱匿 DC 16；有暗格時 DC 10）：失敗物品 −1～3 種（不含保險箱與暗格）；從後面走（運動 DC 13；有監視器時一定成功）：移動到天井市場（或那一區的街上），物品 −1 種 | 藏違禁品只留 DC 16，失敗 `home_burgle { n: [1, 3] }`；從後面走成功 `move { block: b_hive_atrium }`、`home_burgle { n: [1, 1] }`；「有暗格 DC 10」「有監視器一定成功」不寫 | 「物品 −N 種」用既有的 `home_burgle`（家被闖空門，n 是件數範圍），「不含保險箱與暗格」沒有寫法；天井市場的街區 id 是 `b_hive_atrium`，「或那一區的街上」固定成天井市場（暫定）；事件選項最多 4 個，要拆成 6 個放不下，所以暗格與監視器的差別先不寫（暫定，第 4 節 Q1） |
| `hm_door_police` | 配合：有暗格時什麼都沒找到；沒有暗格時違禁品被沒收（物品 −1 種） | 拆兩個選項：`need: home_mod { mod: hidden }` 什麼都沒找到；`need: not home_mod { mod: hidden }` `home_burgle { n: [1, 1] }` | 暗格用既有的 `home_mod`（改裝 id `hidden`）；這件選項只有 3 個，拆開仍在上限內 |
| `hm_door_assassin` | 叫醒同住的人（需要：住戶）；家用機娘在看家（需要：家用機娘設成看家） | `need: home_resident {}`；`need: flag { key: home:droid_watch }` | 住戶用 `home_resident` 條件；機娘看家沒有條件，用旗標，鍵照 `home:droid_subscribed` 的寫法取名（暫定，Q2） |
| `hm_break_in` | 「。通知，不擋行動。」接在條件說明括號後面；調監視器（需要：監視器）：被拿走的東西照常少；問鄰居的成功：鄰里幫你把一樣東西要回來；清點損失：物品 −1～3 種（不在保險箱與暗格裡的） | 「通知，不擋行動」併進括號；`need: home_mod { mod: camera }`、`home_burgle { n: [1, 3] }`（被拿走的東西照常少）；鄰居成功立旗標 `home:neighbor_returned`；清點損失 `home_burgle { n: [1, 3] }`；類型行「加固門 ×0.5」改 `weight_mods: [{ if: home_mod { mod: door }, mult: 0.5 }]` | 多出來的句子被當成第二個條件讀（所以條件整段讀不懂）；「要回一樣東西」沒有對應的效果，近似成旗標，暫定（Q3）；「舊港的貨櫃屋 ×1.5」沒有條件寫法，維持原文（非阻擋，仍在 unresolved） |
| `hm_nb_noodles` | 回她一包零件攤買的好茶（需要：任一食物或嗜好品） | `need: any [ has_item { id: it_street_noodles }, … it_ration_day, it_peachshop_bento, it_real_food, it_honey_elixir_can, drug_gummy, drug_caramel, drug_sugar_cube ]` | 物品表沒有食物或嗜好品的標籤，把食物與糖果類的 id 逐一列在 `any`（暫定，Q4） |
| `hm_nb_leak` | 失敗：家具一件的舒適 −1（泡壞了） | `bill { amount: 30, name: '漏水泡壞的家具修理費', weeks: 1, pay: either }` | 舒適沒有單件的寫法，近似成修理費；金額 30 是暫定（同區兩件的小額帳單是 20），待平衡 |
| `hm_nb_rei` | 失敗：她說時間太晚了 | 失敗：沒事（她說時間太晚了，鞠個躬就走） | 台詞放括號敘述，效果是「沒事」 |
| `hm_nb_borrow` | 借他（需要：醫療包或急救凝膠）：`item tool_medkit_1 −1`… | 拆兩個選項：`need: has_item { id: tool_medkit_1 }` 扣醫療包、`need: has_item { id: it_medgel_1 }` 扣急救凝膠，其他效果相同 | `any` 只能擋條件，扣的物品卻要看是哪一樣，所以拆成兩個選項；凝膠取 I 級（醫療包原本也是 I 級） |
| `hm_nb_blackout` | 機械 DC 13，需要：獨立電源 | `need: home_mod { mod: power }` | 獨立電源是 home_mods 的改裝 id `power` |
| `hm_nb_protection` | 帳單 +150（每週，看門的）／+100／+200 | `bill { amount: 150／100／200, name: '看門的保護費', weeks: 520, pay: either }` | 帳單新增要寫 name；「每週到取消為止」沒有寫法，期間取欄位上限 520 週（暫定，Q5） |
| `hm_res_hiding` | 追他的勢力敵對值 +3 | 市警敵對值 +3 | 「追他的勢力」近似成一個具體勢力；開場是名冊上的人被捕逃出來，文脈取市警（暫定）。`hostility` 的 key 要是勢力，不收占位 |
| `hm_res_droid` | 失敗：她當機 24 小時，旗標 `droid:offline`（這段時間沒有她的舒適加成） | 旗標 `droid:offline`、`later { after_hours: 24, flags: { 'droid:offline': false } }`（她當機 24 小時…） | 有時效的旗標用既有的 `later` 到期清掉（同 ADULT_EVENTS 俘虜那幾件的做法）；「沒有她的舒適加成」留在括號敘述 |
| `hm_vis_gift` | 回他一份禮（需要：任一物品） | `need: has_item { legal: [free, register, permit, banned] }` | `has_item` 的 `legal` 收陣列，四種合法性全收就是任一物品（暫定） |
| `hm_vis_fixer` | `start_commission {}`（那位中間人給的，照你的信譽；報酬多一成）；成功：委託，並揭開一項未知；失敗：委託；婉拒：那位中間人的親密度 −2 | `start_commission { why: 中間人親自上門，說這件不適合在店裡講 }`（三處）、`scout_reveal {}`、`阿蓮的親密度 −2` | 沒寫 `fixer` 就是主角所在那一區的第一位中間人，和「住在蜂巢以外時來的是那一區的中間人」一致；「那位中間人」的親密度要具名，開場寫的是阿蓮，對到 `npc_lian`（別區的中間人沒有對應，暫定，Q6）；「報酬多一成」沒有欄位，暫不寫 |

## 2. 這次用的寫法（新增或確認的約定）

- 沉溺的範圍條件：`track { track: sink, min/max }`。「沉溺 N 以上」不是技能；若同一個選項的 DC 依沉溺而不同，拆成兩個選項，各帶 `need`。
- 依旗標、改裝換 DC 的選項：同上，拆成兩個選項。
- 住處狀態：`home_mod { mod: hidden | power | camera | door }`（改裝 id 見 engine/data/rules/home_mods.json）、`home_resident {}`；家用機娘的模式（看家）沒有條件，用旗標 `home:droid_*`。
- 家被拿走東西：`home_burgle { n: [最少, 最多] }`。
- 有時效的旗標：旗標 + `later { after_hours: N, flags: { '鍵': false } }`；鍵帶冒號時要加引號。
- 括號敘述裡不放反引號，不放另一層括號，不放連結；不放「物品 −N 種」、「物品 id」這類像效果的字句（轉換器會逐字去讀）。
- 條件說明後面的句子（「通知，不擋行動」）放進括號，不要接在括號後面。
- 觸發點不在所在大節的範圍表裡時，用括號語「範圍 <event_scopes 的 id>」（IMP-42 已讀）。

## 3. 量測

指令：`python3 tools/import/events.py --out <暫存目錄>`（沒有碰 `tools/import/out`，沒有跑 build_all）。

| 項目 | 開工時 | 現在 |
|---|---|---|
| 事件進包 | 730 件 | 753 件 |
| 暫不進包（`rejected`） | 23 件 | 0 件 |
| unresolved | 264 條 | 228 條（都是不擋行動的註記，不比 264 多） |
| `python3 tools/docs/check.py` | 0 個問題 | 63 個檔案，0 個問題 |
| `python3 -I -m unittest discover -s tools/import/tests -t tools/import` | | 605 個測試，全綠 |

進包後抽查（`hm_door_raid`、`hm_nb_borrow`、`hm_vis_fixer`、`nt_deep_trader`、`si_well_after_bout`）：scope、觸發點、need、結果的寫法都和第 1 節一致。`si_well_after_bout` 進包後 scope 是 `adult`、觸發點 `arena_result`。
沒有跑 `check-pack`（它讀 `tools/import/out` 的總包，IMP-44 正在改轉換器，等總指揮整批重建後再跑）。

## 4. 問題（交總指揮）

**Q1　`hm_door_raid` 被選項上限 4 個卡住，暗格與監視器的差別沒有寫。**
背景：原文四個選項裡，「藏違禁品」依有沒有暗格 DC 不同，「從後面走」有監視器時一定成功。兩者都要靠拆選項，拆完是 6 個，超過 `event.json` 的 `options.maxItems`（4）。我留四個選項，藏違禁品只留 DC 16，從後面走只留運動 DC 13，在原處寫了「暫定」。暗格、監視器這兩個改裝在這件事裡就沒有作用了。
選項：(a) 維持；(b) 引擎的檢定加「有某條件時 DC 減 N」（`dc_mods`）；(c) 把「開門應付」和「開打」併成一個選項。
建議：(b)。同樣的需求在 `nt_deep_logout`、`nt_deep_trader` 也出現，現在靠拆選項近似。

**Q2　家用機娘設成看家沒有條件。** 用旗標 `home:droid_watch`，但引擎沒有人立這個旗標。要是引擎之後在機娘切到「看家」時立旗標，這件事就接得上；否則 `hm_door_assassin` 的那個選項永遠灰掉。
選項：(a) 引擎在機娘切模式時立／清旗標；(b) 引擎加條件 `home_staff { job: robot, mode: watch }`。建議 (b)。

**Q3　`hm_break_in` 鄰居「幫你要回一樣東西」沒有效果。** 近似成旗標 `home:neighbor_returned`，沒人讀它。「被拿走的東西」目前沒有記錄，無法指出要回哪一件。需要 `home_burgle` 帶回傳，或家有「被拿走的清單」才做得出。建議先維持。

**Q4　物品沒有「食物」「嗜好品」標籤。** `hm_nb_noodles` 用了 8 個 id 的 `any`。物品表（`tools/import/out/item.json`）的 `tags` 幾乎是空的。如果物品資料之後補 `food`、`hobby` 標籤，這個 `need` 可以改成 `has_item { tag: food }` 之類。

**Q5　`bill` 新增沒有「無期限」。** `hm_nb_protection` 的看門費取了 520 週（欄位上限）。到取消為止的帳單需要引擎的 `weeks` 允許 `forever`，或另外有取消的事件。

**Q6　`hm_vis_fixer` 的「那位中間人」固定成阿蓮。** 開場是蜂巢的阿蓮；「住在蜂巢以外時，來的是那一區的中間人」時，婉拒扣的人會是阿蓮而不是那一區的中間人。要精確需要 `$fixer` 這類占位（引擎從 `start_commission` 的中間人取）。

非阻擋的剩餘：`hm_break_in`「舊港的貨櫃屋 ×1.5」、`hm_nb_rei`「久我課長的委託進行中 ×2」、`hm_nb_protection`「上門擲中過的據點 ×2」三條 `weight_mods` 沒有條件寫法，仍在 unresolved（不擋進包）。

## 5. 沒做的

- 沒有改 tools/import、engine、ui、QUESTS.md。
- 上面三條 `weight_mods` 沒動（要新條件）。
- 沒有新增物品、事件、勢力。

## 總指揮審定（2026-12-06）

- 收下。23 件全部進包，rejected 0。改寫表已補進改寫總表第一部分。
- Q1 有條件時 DC 減 N：照收束，接受拆選項的近似，不改引擎。
- Q2 `home:droid_watch` 沒有人立：選項會永遠灰掉，功能不正常。併進 M7-small-13，由引擎在家用機娘設成看家時立旗標（或補條件）。
- Q3 鄰里要回東西的旗標沒有人讀：接受近似，留在第二部分。
- Q4 食物和嗜好品的標籤：等 IMP-45 交回後再補標籤，然後把 any 改成 tag。
- Q5、Q6 與三條 weight_mods：接受，列進近似。
- 補記（M7-small-13 之後）：`hm_door_assassin` 的看家選項改成讀 `need: home_staff { effect: watch }`（ADR 0068），不再用旗標 `home:droid_watch`。上面幾行舊寫法以此為準。
