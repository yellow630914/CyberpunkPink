# DOC-EV6：EVENTS_CITY 契約段與相關事件照 M7-engine-H 改寫

> 指派：文件代理。分支 `claude/stoic-gauss-lqlz0t`。依據：[M7-engine-H](M7-engine-H.md) 全文（第 4 節的表與總指揮審定）、[ADR 0054](../adr/0054-格式檢查不看狀態-檢查丟錯只算那一筆-事件代號由director.bind綁-契約的三個效果與四個觸發點-戰鬥的on_win-雇主是登場角色.md)、[DOC-EV5](DOC-EV5.md) 第 1 節與審定、[DOC-EV2](DOC-EV2.md) 契約段的改寫與 BN 項、[DOC-EV3](DOC-EV3.md) 的 BO1、BO7、BO8、BO10、dev/project.md 的收束原則（用別的方式實現，不要刪除）。
> 狀態：工單的十二項都做了，只改 `docs/content/EVENTS_CITY.md`（另在 docs/log/DECISIONS.md 補一行）；96 處改動、73 件事件（含新加的 2 件），逐列記在第 3 節。事件進包 693 → 695（轉換器貢獻 0，+2 是拆出來的兩件）；check-pack 事件的錯誤少 2 條（救援委託類型），沒有新增的錯誤與警告。沒有 commit、沒有 stash。
> 原則：內容配合引擎，只改寫法，不改劇情，不審內容（玩家匯入的東西不在範圍，只留現有的年齡限制）；和引擎重複的處置拿掉，引擎已經做了的選項改由面板或引擎做（不是刪除，「為什麼」寫明）；寫不出的近似並列在第 4 節。所有角色都是成年人；沒有加血腥或懷孕的內容。

## 1. 這次用的寫法（DOC-EV5 第 1 節之外）

- **逾期**：觸發點 `overdue`，`where: { penalty: lock | load | expose }`；鎖義體、感載到上限的一半、持約人那一方的敵對值 +10、滿意 −10 都是引擎逾期時已經套的處置（contract_rules 的 overdue 與 satisfaction.overdue），事件不再寫。選項原本另有的扣分，照「合計同原本」只寫差額（例：原本解鎖成功滿意 −15，引擎已扣 10，事件寫 −5），差額寫在括號裡用中文數字說明（見 BR2）。
- **規矩**：觸發點 `rule`：宵禁前一小時 `{ rule: curfew, at: warn }`、服裝 `{ rule: dress, at: warn }`、禁區 `{ rule: zone, at: broken }`。宵禁違規（05:00 查到不在住處）與走進禁區的滿意 −5 引擎已扣。觸發點本身就是主角被綁的那一方，`contract { side: bound }` 與 `ct:rule_*` 旗標拿掉。
- **面板動作**：`ask_order`（where 的 `order` 是面板上選的種類，指令已經由 askOrderDraft 下好、以照做中進佇列）、`negotiate`（同一份契約七天一次，面板管）。
- **改契約本身**：`contract_term { op: add | remove, rule? }`（M7-engine-H 原名 `contract_rule`，GH-4 已改名，一律寫新名字；沒寫 rule 時 add 是宵禁 22 點、已有宵禁就落空，remove 拿掉最後加的那一條）、`order_state { to: forced | delay | now, hours? }`（對的是走到了的那一條）、持有的人那一面 `order_state { to: cancel, npc: $a }`、`contract_relation { to: up, npc: $a }`。
- **救援委託**：`start_commission { type: ct_type_rescue }`。
- **委託的 stage**：where 多 `map`（COMMISSION_MAPS 的地圖 id，陣列是任一個）與 `district`。where 的鍵之間是「而且」，「A 或 B 兩種鍵」拆成兩件（`cm_net_echo_under`）。
- **街頭的 `$faction`**：只在 world 自己的觸發點（`enter_block`、`enter_bridge`、`walk`、`enter_facility`）有，是那一區 factions 的第一個；好感寫 `favor { key: $faction, amount }`、敵對值寫 `hostility { key: $faction, amount }`。「那一家企業」「對家」「債主」照 GH-7 維持旗標。
- **打贏才給**：`` `fight { faction, ranks, on_win: [{ kind: …, key: …, amount: … }] }` ``，寫在反引號裡，負數用全形「−」。
- **雇主**：登場一行 `$a: { trigger: employer }（說法，那份打工的雇主）`，同一行其他人寫 `$b: { gen: {} }`，彼此用「；」隔開、說明放在最後的括號（同 DOC-EV5 的 `ev_ad_am_uso_tent`）。登場一行放在類型一行之後。
- **勢力持約人**：持約人是伊甸園、企業、幫派本身的事件（where 的 `holder` 只有 eden／gang／corp）不用 `$a`；要一個人出面的寫登場角色 `gen`，代號從 `$b` 起。

## 2. 進包件數

量法同 DOC-EV5（BP11）：`python3 -I tools/import/events.py` 的 `convert()`，用**同一份轉換器**跑兩份設計書：「基準」是 HEAD（`ff61b28`，DOC-EV5 已 commit）的 LURE／ADULT／EVENTS_CITY，「現在」是工作區。基準的變化是轉換器的貢獻，現在減基準是這張的貢獻。check-pack 用 `cd engine && npm run check-pack -- --fill-legacy <包>`，包由 `events.main(['--out', <暫存資料夾>])` 各自重建（不寫 tools/import/out）。

| 時點 | 基準（轉換器） 進包／放著 | 現在 進包／放著 | ADULT | EVENTS_CITY | LURE | 契約段 `ct_` | check-pack 錯誤（基準 → 現在） | 這張的貢獻（進包） |
|---|---|---|---|---|---|---|---|---|
| 開工 | 693／57 | 693／57 | 115／21 | 441／36 | 137／0 | 39／0 | 124 → 124 | 0 |
| 結束（96 處改動之後） | 693／57 | 695／57 | 115／21 | 443／36 | 137／0 | 40／0 | 124 → 122 | +2 |

- 中間沒有分段量；轉換器在這張期間沒有變（基準兩次都是 693／57）。
- +2 是新拆出來的 `ct_ask_order_serve`、`cm_net_echo_under`。其餘改動的事件原本就進包，這張改的是進包之後的內容（觸發點、where、效果、登場），件數不變；逐件比對過：改動的 71 件原有事件裡，進包的 69 件除了 `cm_net_echo`（只改說明）以外轉換後的內容都有變，沒有一件因為這次的寫法掉出包。
- 還放著的兩件 `wk_overload_s2_vip`、`wk_cheer_s3_victory` 是原有的 ref-pending（豔名帶區 id，district 還沒進包，DOC-EV5 BQ11），這次只加登場一行。
- check-pack：少的 2 條是 `ct_h_plead`、`wk_rose_s2_starbelle` 的「查不到委託類型 rescue」；新的四個觸發點、三個契約效果、`on_win`、`{ trigger: employer }`、`$faction` 都沒有報錯或警告。這次改過的事件還剩 3 條錯誤，都是 GH-6 的世界資料：`ct_rule_dress` 的物品 `arm_general_clothes`、`ct_overdue_surge` 的 `it_coolant`、`ev_st_crown_scan_gate` 的街區 `b_kabuki42_upper`。
- 轉換器的 unresolved（不擋進包）多 1 條：新的 `ct_ask_order_serve` 和 `ct_ask_order`、`ct_negotiate` 一樣「權重 —（手動觸發）」讀不懂（原有的寫法，照抄）。

## 3. 每一處改動

格式同 DOC-EV5：出處（檔名:改寫後的行號（事件 id））｜原文｜改寫後｜為什麼。原文與改寫後照抄，換行寫成「⏎」，表格裡的直線寫成全形「｜」。新加的事件原文寫「（無）」；登場一行是插在類型一行之後，原文寫那一行類型，改寫後是「類型⏎登場」，出處的行號是插進去的登場那一行。分組照工單的十二項（第 12 項的檢查結果在第 5 節，沒有改動列）。

### 3.1 逾期三件改用 `overdue`（工單第 1 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:3565（`ct_overdue_lock`） | - **在哪、條件**：契約（一條強制的指令過了期限，橋動手的種類抽到「鎖義體」）；`daily`；`requires: flag { key: ct:overdue_lock }`。 | - **在哪、條件**：契約（一條強制的指令過了期限，橋動手的種類抽到「鎖義體」；鎖住一件義體一整天與滿意的扣分由引擎在逾期時套完，這一件只接敘事與選項）；`overdue`；`where: { penalty: lock }`。 | M7-engine-H 第 4 節、BN16：觸發點改成引擎在逾期處置之後發的 `overdue`，處置的種類寫在 where 的 `penalty`；原本的 `daily` 加旗標 `ct:overdue_lock` 沒有人設，拿掉 |
| EVENTS_CITY.md:3569（`ct_overdue_lock`） |   - 接受（不擲）：`cyber_lock { slot: arm, on: true, hours: 24 }`；滿意 −10。 |   - 接受（不擲）：沒事（鎖與滿意的扣分引擎已經套過）。 | BN16、總指揮審定（事件只寫敘事與選項）：鎖二十四小時與滿意 −10 是引擎逾期時的處置（contract_rules 的 overdue.lock.hours 24、satisfaction.overdue −10），事件再套一次會重複，拿掉 |
| EVENTS_CITY.md:3570（`ct_overdue_lock`） |   - 自己解鎖（義體學 19）：成功：`cyber_unlock { slot: arm }`（解開，但持約人知道了），滿意 −15；失敗：鎖照舊，生命值 −4。 |   - 自己解鎖（義體學 19）：成功：`cyber_unlock { slot: arm }`（解開，但持約人知道了），滿意 −5（連同逾期時引擎扣的十點，共扣十五點，同原本）；失敗：鎖照舊，生命值 −4。 | BN16：引擎逾期時已扣滿意 10，原本這個結果合計扣 15，事件只寫差額 −5（合計不變） |
| EVENTS_CITY.md:3571（`ct_overdue_lock`） |   - 到黑診所「無名」請改造師解鎖（付現金晶片 C$300，義體學 15）：成功：`cyber_unlock { slot: arm }`（解開，但持約人知道了），滿意 −15；失敗：鎖照舊，生命值 −4。 |   - 到黑診所「無名」請改造師解鎖（付現金晶片 C$300，義體學 15）：成功：`cyber_unlock { slot: arm }`（解開，但持約人知道了），滿意 −5（連同逾期時引擎扣的十點，共扣十五點，同原本）；失敗：鎖照舊，生命值 −4。 | BN16：同上，只寫差額 −5 |
| EVENTS_CITY.md:3572（`ct_overdue_lock`） |   - 打給持約人道歉（交涉 16）：成功：`flag { key: ct:lock_short, value: true }`（鎖縮短成八小時），滿意 −5；失敗：鎖照舊，滿意 −10。 |   - 打給持約人道歉（交涉 16）：成功：`flag { key: ct:lock_short, value: true }`（鎖縮短成八小時），滿意 +5（逾期時引擎扣了十點，道歉成功只算扣五點，同原本）；失敗：鎖照舊（滿意的扣分引擎已經套過）。 | BN16：失敗的「滿意 −10」就是引擎逾期的扣分，拿掉；成功原本合計扣 5，引擎已扣 10，事件寫 +5 補回差額（合計不變）。`ct:lock_short` 沒有效果可換（M7-engine-H 第 4 節的 GH-12 名單），維持旗標 |
| EVENTS_CITY.md:3575（`ct_overdue_surge`） | - **在哪、條件**：契約（一條強制的指令過了期限，橋動手的種類抽到「一陣感載」）；`daily`；`requires: flag { key: ct:overdue_load }`。 | - **在哪、條件**：契約（一條強制的指令過了期限，橋動手的種類抽到「一陣感載」；感載衝到上限的一半與滿意的扣分由引擎在逾期時套完，這一件只接敘事與選項）；`overdue`；`where: { penalty: load }`。 | M7-engine-H 第 4 節、BN16：觸發點改成 `overdue`，where 寫處置的種類；旗標 `ct:overdue_load` 拿掉 |
| EVENTS_CITY.md:3579（`ct_overdue_surge`） |   - 撐住，走到沒人的地方（定力 16）：成功：感載 +20；失敗：感載 +20，狀態「腿軟」，這一區的豔名 +2。 |   - 撐住，走到沒人的地方（定力 16）：成功：沒事（感載引擎已經加過）；失敗：狀態「腿軟」，這一區的豔名 +2。 | BN16：「感載 +20」是 BN9 對「加到上限的一半」的近似，就是引擎逾期的處置（overdue.load.share 0.5），重複，拿掉；腿軟與豔名是這個選項自己的結果，留著 |
| EVENTS_CITY.md:3580（`ct_overdue_surge`） |   - 吃冷卻劑（`need: has_item { id: it_coolant }`）：感載 +10（加到上限的一半之後立刻降一段）、`item { id: it_coolant, qty: −1 }`。 |   - 吃冷卻劑（`need: has_item { id: it_coolant }`）：感載 −10（引擎已經把感載加到上限的一半，冷卻劑讓它立刻降一段）、`item { id: it_coolant, qty: −1 }`。 | BN16：原本「感載 +10」是「加到一半之後降一段」的合計（其他選項的 +20 減 10）；加到一半的那一段引擎已經做了，事件只寫降的那一段 −10 |
| EVENTS_CITY.md:3581（`ct_overdue_surge`） |   - 坐下來讓大叔幫你叫人（不擲）：感載 +20；鄰里 +1（在蜂巢時）。 |   - 坐下來讓大叔幫你叫人（不擲）：鄰里 +1（在蜂巢時）。 | BN16：「感載 +20」是引擎逾期的處置，重複，拿掉 |
| EVENTS_CITY.md:3585（`ct_overdue_report`） | - **在哪、條件**：契約（一條強制的指令過了期限，橋動手的種類抽到「把位置報出去」）；`daily`；`requires: flag { key: ct:overdue_expose }`。 | - **在哪、條件**：契約（一條強制的指令過了期限，橋動手的種類抽到「把位置報出去」；持約人那一方的敵對值與滿意的扣分由引擎在逾期時套完，這一件只接敘事與選項）；`overdue`；`where: { penalty: expose }`。 | M7-engine-H 第 4 節、BN16：觸發點改成 `overdue`，where 寫處置的種類；旗標 `ct:overdue_expose` 拿掉 |
| EVENTS_CITY.md:3589（`ct_overdue_report`） |   - 躲（隱匿 16）：成功：他們找不到你；失敗：被帶回持約人那裡，`flag { key: ct:order_now, value: true }`（那條指令的侍奉或差事立刻進行）。 |   - 躲（隱匿 16）：成功：他們找不到你；失敗：被帶回持約人那裡，`order_state { to: now }`（指令立刻進行）。 | M7-engine-H 第 4 節、BN15：旗標 `ct:order_now` 換成效果 `order_state { to: now }`；逾期的那一條引擎已經了結，`now` 落在還沒了結的下一條，沒有就落空（BR3） |
| EVENTS_CITY.md:3590（`ct_overdue_report`） |   - 跟他們回去（不擲）：滿意 −5（不再另外扣）；`flag { key: ct:order_now, value: true }`（那條指令立刻進行）。 |   - 跟他們回去（不擲）：滿意 −5（不再另外扣）；`order_state { to: now }`（指令立刻進行）。 | BN15：同上 |
| EVENTS_CITY.md:3591（`ct_overdue_report`） |   - 跑進有人的店（運動 13）：成功：他們在店門口等，時間 +6 小時（等到他們離開）；失敗：被帶回持約人那裡，`flag { key: ct:order_now, value: true }`（同躲的失敗）。 |   - 跑進有人的店（運動 13）：成功：他們在店門口等，時間 +6 小時（等到他們離開）；失敗：被帶回持約人那裡，`order_state { to: now }`（同躲的失敗）。 | BN15：同上 |
| EVENTS_CITY.md:3592（`ct_overdue_report`） | - **篩選**：持約人那一方的敵對值 +10 與滿意 −10 不論選什麼都先套用。`pc_unwilling` 關掉時，「立刻進行」的只會是差事或工作。 | - **篩選**：持約人那一方的敵對值與滿意的扣分由引擎在逾期時先套用（見在哪一行），選項不再另外套。`pc_unwilling` 關掉時，「立刻進行」的只會是差事或工作。 | BN16：「敵對值 +10、滿意 −10 先套用」就是引擎的 overdue.expose.hostility 10 與 satisfaction.overdue −10，改寫成說明，不留數字（括號與篩選裡的數字會被讀成效果） |

### 3.2 規矩三件改用 `rule`（第 2 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:3510（`ct_rule_curfew`） | - **在哪、條件**：契約（規矩「宵禁」生效中；離宵禁還有一小時，主角不在規定的地方；不在委託副本裡）；`daily`；`requires: all [ contract { side: bound }, flag { key: ct:rule_curfew } ]`。 | - **在哪、條件**：契約（規矩「宵禁」生效中；離宵禁還有一小時，主角不在住處；活動與委託副本裡引擎不提醒）；`rule`；`where: { rule: curfew, at: warn }`。 | M7-engine-H 第 4 節、BN16：觸發點改成引擎在宵禁前一小時發的 `rule { rule: curfew, at: warn }`（contract.warn，不扣滿意）；旗標 `ct:rule_curfew` 與 `contract { side: bound }` 拿掉（觸發點本身就是主角被綁的那一方） |
| EVENTS_CITY.md:3516（`ct_rule_curfew`） |   - 不理（不擲）：滿意 −10，感載 +20（橋自己動手，加到上限的一半）。 |   - 不理（不擲）：滿意 −5，感載 +20（橋自己動手，加到上限的一半；宵禁到了還不在住處時，引擎另外記一次違規、扣五點，合起來同原本）。 | BN16：不理就會在宵禁時被引擎查到違規（satisfaction.rule −5，發 `rule { at: broken }`），事件只寫差額 −5，合計同原本的 −10；感載是這個選項自己的結果，留著 |
| EVENTS_CITY.md:3520（`ct_rule_forbidden`） | - **在哪、條件**：契約（規矩「不准見某個人」生效中；那個人是名冊上或親密度夠高的 NPC，在同一區）；`daily`；`requires: all [ contract { side: bound }, flag { key: ct:rule_forbidden } ]`。 | - **在哪、條件**：契約（原本是規矩「不准見某個人」；規矩的種類只有禁區、宵禁、服裝，近似成禁區：主角走進持約人劃的禁區時發，那個人在禁區裡，是名冊上或親密度夠高的 NPC；走進禁區的扣分引擎已經套過）；`rule`；`where: { rule: zone, at: broken }`。 | M7-engine-H 第 4 節、BN16：觸發點改成 `rule { rule: zone, at: broken }`；近似：「不准見某個人」不是規矩的種類（zone、curfew、dress），照工單近似成禁區，選項裡的扣分是被看到跟她說話的後果，不是走進禁區，留著（BR4） |
| EVENTS_CITY.md:3530（`ct_rule_dress`） | - **在哪、條件**：契約（規矩「指定的服裝」生效中；主角身上的風格或曝露度不符合）；`daily`；`requires: all [ contract { side: bound }, flag { key: ct:rule_dress } ]`。 | - **在哪、條件**：契約（規矩「指定的服裝」有要求、主角身上的穿著不合；引擎每天早上八點查一次，只提醒、不扣滿意）；`rule`；`where: { rule: dress, at: warn }`。 | M7-engine-H 第 4 節、BN16：觸發點改成 `rule { rule: dress, at: warn }`；旗標 `ct:rule_dress` 拿掉；選項沒有和引擎重複的處置（提醒不扣滿意），不動 |

### 3.3 主動要求指令與談判改用 `ask_order`、`negotiate`（第 2 項之外，M7-engine-H 第 4 節第三列）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:3595（`ct_ask_order`） | - **在哪、條件**：契約（原本是主角從契約面板按「要求一條指令」，同一天一次）；`home`；`requires: contract { side: bound }`。 | - **在哪、條件**：契約（主角從契約面板按「要求一條指令」、選好種類之後；種類、下指令、同一天一次與「完成時的滿意照主動要求的算」都由面板與引擎做）；`ask_order`；`where: { order: [errand, work, modify, report, lend] }`。 | M7-engine-H 第 4 節、BN16：觸發點改成面板動作發的 `ask_order`（askOrderDraft：選了種類、指令已經以照做中進了佇列、asked 的滿意加成），where 的 `order` 是選的種類；叫你過去（serve）拆到 `ct_ask_order_serve` |
| EVENTS_CITY.md:3599（`ct_ask_order`） |   - 要一件差事（不擲）：`order { order_kind: errand }`（完成時的滿意照主動要求的算，比一般多一些）。⏎  - 要一份工作（不擲）：`order { order_kind: work }`（完成時的滿意照主動要求的算）。⏎  - 要他叫你過去（不擲）：`order { order_kind: serve }`（完成時的滿意照主動要求的算）；$a 的親密度 +2。⏎  - 要一件改造（不擲）：`order { order_kind: modify }`（完成時的滿意照主動要求的算）。 |   - 照他給的地址去（不擲）：沒事（原本的四個選項「要一件差事」「要一份工作」「要他叫你過去」「要一件改造」改成在面板上選種類，指令由引擎下；叫你過去的那一種另寫成一件「主動要一條指令・叫你過去」）。 | BN16：面板的 askOrderDraft 已經照選的種類下了指令，事件的 `order { order_kind }` 會再下一條，重複；四個選項就是面板上的四個種類，改由面板做（用別的方式實現，不是刪除）；選項三另外的「$a 的親密度 +2」搬到新拆出的 `ct_ask_order_serve` |
| EVENTS_CITY.md:3600（`ct_ask_order`） | - **篩選**：`contract_dom` 關掉時只剩前兩個選項。 | - **篩選**：`contract_dom` 關掉時面板只給差事、工作與回報（引擎的 allowedKinds），改造與叫你過去不會出現。 | BN16：「只剩前兩個選項」由面板的種類限制做（engine/src/features/contract/model.ts 的 allowedKinds） |
| EVENTS_CITY.md:3602（`ct_ask_order_serve`） | （無） | ### 主動要一條指令・叫你過去（`ct_ask_order_serve`）⏎- **在哪、條件**：契約（主角從契約面板按「要求一條指令」、選了叫你過去；由「主動要一條指令」拆出來，指令由引擎下）；`ask_order`；`where: { order: serve }`。⏎- **類型**：機會；權重 —（手動觸發）；重複間隔 1 天。⏎- **開場**：你在耳語裡問持約人有沒有事要你做，回覆來得很快，他問你想要哪一種。你選完之後，螢幕上跳出一個你沒預料到的地址。⏎- **選項**：⏎  - 照他給的地址去（不擲）：$a 的親密度 +2（原本選項三「要他叫你過去」；完成時的滿意照主動要求的算，引擎做）。⏎- **篩選**：`contract_dom` 關掉時面板不給叫你過去，這一件不會出現。 | 新加的事件：`ct_ask_order` 原本選項三另外給「$a 的親密度 +2」；一件事件只有一組 where，叫你過去的那一面拆成這一件（同 DOC-EV4 BP12 的拆法），開場照抄；`$a` 照 director.bind 是個人持約人 |
| EVENTS_CITY.md:3611（`ct_negotiate`） | - **在哪、條件**：契約（原本是主角從契約面板提出談判）；`home`；`requires: all [ contract { side: bound }, satisfaction { min: 70 } ]`。 | - **在哪、條件**：契約（主角從契約面板按「談判」，同一份契約七天一次，由面板管）；`negotiate`；`requires: all [ contract { side: bound }, satisfaction { min: 70 } ]`。 | M7-engine-H 第 4 節、BN16：觸發點改成面板動作發的 `negotiate`（negotiateDraft；報告 contract.negotiate）；滿意 70 的門檻留著（BR5） |

### 3.4 `ct:*` 旗標換成 `contract_term`、`order_state`、`contract_relation`（第 3 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:3367（`ct_mod_tuning`） |   - 自己動手腳，裝了但不生效（義體學 19）：成功：調校看起來在，實際不生效，`flag { key: ct:tuning_faked, value: true }`；失敗：滿意 −15，`flag { key: ct:rule_added, value: true }`（持約人加一條規矩）。 |   - 自己動手腳，裝了但不生效（義體學 19）：成功：調校看起來在，實際不生效，`flag { key: ct:tuning_faked, value: true }`；失敗：滿意 −15，`contract_term { op: add }`（持約人加一條規矩；沒指定哪一條，照效果的預設加宵禁晚上十點，已經有宵禁時落空）。 | M7-engine-H 第 4 節、BN15：旗標 `ct:rule_added` 換成 `contract_term { op: add }`（GH-4 改名）；`ct:tuning_faked` 沒有效果可換，維持旗標 |
| EVENTS_CITY.md:3368（`ct_mod_tuning`） |   - 拜託技師替你動手腳（交涉 16）：成功：調校看起來在，實際不生效，`flag { key: ct:tuning_faked, value: true }`；失敗：滿意 −15，`flag { key: ct:rule_added, value: true }`（持約人加一條規矩）。 |   - 拜託技師替你動手腳（交涉 16）：成功：調校看起來在，實際不生效，`flag { key: ct:tuning_faked, value: true }`；失敗：滿意 −15，`contract_term { op: add }`（持約人加一條規矩；沒指定哪一條，照效果的預設加宵禁晚上十點，已經有宵禁時落空）。 | BN15：同上 |
| EVENTS_CITY.md:3369（`ct_mod_tuning`） |   - 拖到期限的最後一刻（表演 13）：成功：`flag { key: ct:order_delay, value: true }`（期限多拖一天的寬限）；失敗：滿意 −5，`flag { key: ct:order_forced, value: true }`（指令改成強制）。 |   - 拖到期限的最後一刻（表演 13）：成功：`order_state { to: delay, hours: 24 }`（期限多拖一天的寬限）；失敗：滿意 −5，`order_state { to: forced }`（指令改成強制）。 | M7-engine-H 第 4 節、BN15：旗標 `ct:order_delay`、`ct:order_forced` 換成 `order_state`；事件在走到 place 時觸發，效果對的是走到了的那一條（這一條改造） |
| EVENTS_CITY.md:3400（`ct_serve_come`） |   - 找理由晚到一點（表演 13）：成功：`flag { key: ct:order_delay, value: true }`（多出兩個小時）；失敗：他已經等得不耐煩，滿意 −5（接著照選項一去）。 |   - 找理由晚到一點（表演 13）：成功：`order_state { to: delay, hours: 2 }`（多出兩個小時）；失敗：他已經等得不耐煩，滿意 −5（接著照選項一去）。 | M7-engine-H 第 4 節、BN15：旗標 `ct:order_delay` 換成 `order_state { to: delay, hours: 2 }`（原文兩個小時）；`ct:day_off` 沒有效果可換，維持旗標 |
| EVENTS_CITY.md:3441（`ct_serve_intense`） |   - 討價還價（誘惑 13）：成功：沒事（改成你主導一半的時間）；失敗：`flag { key: ct:rule_added, value: true }`（他加一條規矩）。 |   - 討價還價（誘惑 13）：成功：沒事（改成你主導一半的時間）；失敗：`contract_term { op: add }`（他加一條規矩；沒指定哪一條，照效果的預設加宵禁晚上十點，已經有宵禁時落空）。 | M7-engine-H 第 4 節、BN15：旗標 `ct:rule_added` 換成 `contract_term { op: add }` |
| EVENTS_CITY.md:3495（`ct_report_weekly`） |   - 把那一行說成別的事（表演 16）：成功：他信了；失敗：滿意 −10，`flag { key: ct:rule_added, value: true }`（他加一條規矩）。 |   - 把那一行說成別的事（表演 16）：成功：他信了；失敗：滿意 −10，`contract_term { op: add }`（他加一條規矩；沒指定哪一條，照效果的預設加宵禁晚上十點，已經有宵禁時落空）。 | M7-engine-H 第 4 節、BN15：旗標 `ct:rule_added` 換成 `contract_term { op: add }`；`ct:report_told` 沒有效果可換，維持旗標 |
| EVENTS_CITY.md:3547（`ct_lend_day`） |   - 抗拒（定力 16）：成功：這一次不去，滿意 −5；失敗：照做，`flag { key: ct:order_forced, value: true }`（指令變成強制）。 |   - 抗拒（定力 16）：成功：這一次不去，滿意 −5；失敗：照做，`order_state { to: forced }`（指令變成強制；「主角非自願」關著時出借不會被強制，落空）。 | M7-engine-H 第 4 節、BN15：旗標 `ct:order_forced` 換成 `order_state { to: forced }`；效果照引擎的 forceable 判斷 |
| EVENTS_CITY.md:3615（`ct_negotiate`） |   - 談贖身的價錢（交涉 19）：大成功：`flag { key: ct:buyout_rate, value: 50 }`（談好的價：還清的那條路只要原價的一半）；成功：`flag { key: ct:buyout_rate, value: 70 }`（原價的七成）；失敗：滿意 −5；大失敗：滿意 −10，`flag { key: ct:rule_added, value: true }`（他加一條規矩）。 |   - 談贖身的價錢（交涉 19）：大成功：`flag { key: ct:buyout_rate, value: 50 }`（談好的價：還清的那條路只要原價的一半）；成功：`flag { key: ct:buyout_rate, value: 70 }`（原價的七成）；失敗：滿意 −5；大失敗：滿意 −10，`contract_term { op: add }`（他加一條規矩；沒指定哪一條，照效果的預設加宵禁晚上十點，已經有宵禁時落空）。 | M7-engine-H 第 4 節、BN15：旗標 `ct:rule_added` 換成 `contract_term { op: add }`（GH-4 改名，寫新名字）；原文沒說是哪一條，用效果的預設；`ct:buyout_rate` 沒有效果可換，維持旗標 |
| EVENTS_CITY.md:3616（`ct_negotiate`） |   - 談少一條規矩（交涉 13）：成功：`flag { key: ct:rule_removed, value: true }`（拿掉一條規矩）；失敗：沒有效果。 |   - 談少一條規矩（交涉 13）：成功：`contract_term { op: remove }`（拿掉一條規矩，最後加的那一條；沒有規矩時落空）；失敗：沒有效果。 | BN15：旗標 `ct:rule_removed` 換成 `contract_term { op: remove }`；沒寫哪一條時效果拿掉最後加的那一條 |
| EVENTS_CITY.md:3658（`ct_h_talkback`） |   - 聽他說完，換一間店（不擲）：$a 的親密度 +3；`flag { key: ct:held_order_cancel, value: true }`（那條工作指令取消）。 |   - 聽他說完，換一間店（不擲）：$a 的親密度 +3；`order_state { to: cancel, npc: $a }`（他的工作安排取消）。 | M7-engine-H 第 4 節、BN15：持有的人那一面的取消寫 `order_state { to: cancel, npc: $a }`（清掉他的工作安排）；`$a` 照 director.bind 是持有的那個人 |
| EVENTS_CITY.md:3719（`ct_h_release`） |   - 改成另一種主僕關係（交涉 13）：成功：`flag { key: ct:held_relation_up, value: true }`（主僕關係改成「夥伴」或「戀人」，看親密度）；失敗：他說他需要再想想。 |   - 改成另一種主僕關係（交涉 13）：成功：`contract_relation { to: up, npc: $a }`（主僕關係往上一階：名實相符改成夥伴，其餘改成戀人）；失敗：他說他需要再想想。 | M7-engine-H 第 4 節、BN15：旗標 `ct:held_relation_up` 換成 `contract_relation { to: up, npc: $a }`；這一件的條件是親密度 60 以上，引擎的 relation_min 60 過得了 |

### 3.5 BN1 拿掉的地圖與區加回去（第 5 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:2764（`cm_party_tonight`） | - **在哪、條件**：委託副本內；`where: { face: meat, tags: [party_tonight] }`（現實面；詞條「今晚有派對」；原本另有「地圖是俱樂部、宅邸、辦公樓層或片場」，`stage` 的 where 沒帶地圖，見 BN1，詞條本身已限定有派對的地圖）。 | - **在哪、條件**：委託副本內；`where: { face: meat, tags: [party_tonight], map: [map_club, map_mansion, map_office_floor, map_studio] }`（現實面；詞條「今晚有派對」；地圖是俱樂部、宅邸、辦公樓層或片場）。 | BN1 加回：M7-engine-H 讓 stage 的 where 帶 `map`（這一段這一面的地圖 id）；地圖 id 照 COMMISSION_MAPS（夜店與俱樂部 map_club、宅邸 map_mansion、辦公樓層 map_office_floor、片場 map_studio） |
| EVENTS_CITY.md:2957（`cm_net_echo`） | - **在哪、條件**：委託副本內；`where: { face: net, tags: [old_hardware] }`（內海面；詞條「舊硬體」；原本另有「或副本的區是地下層」，委託的 where 沒帶區，見 BN1）。 | - **在哪、條件**：委託副本內；`where: { face: net, tags: [old_hardware] }`（內海面；詞條「舊硬體」；「或副本的區是地下層」的那一面拆成「舊資料的回聲・地下層」）。 | BN1 加回：where 的鍵是「而且」，寫不出「舊硬體或地下層」；地下層的那一面拆成 `cm_net_echo_under`（`district: under`），這一件留舊硬體 |
| EVENTS_CITY.md:2965（`cm_net_echo_under`） | （無） | ### 舊資料的回聲・地下層（`cm_net_echo_under`）⏎- **在哪、條件**：委託副本內；`where: { face: net, district: under }`（內海面；副本的區是地下層；由「舊資料的回聲」拆出來，原本「子網建在舊硬體上，或副本的區是地下層」的後一半）。⏎- **類型**：傳聞；權重 2；同一件委託不重複。⏎- **開場**：牆角有一扇不屬於這個子網的門，門後傳來一首很舊的流行歌。門牌上寫的日期是三十年前。⏎- **選項**：⏎  - 進去看一眼（定力 13）：成功：`flag { key: cm:lost_data_echo, value: true }`（一段失落的資料），沉溺 +1；失敗：沉溺 +2，感載 +10。⏎  - 把門封起來（介面 16）：成功：沒事；大成功：追蹤度 −10（這一層的）；失敗：門封不上，歌聲一路跟著你，感載 +10。⏎  - 不理它（不擲）：沒事。 | 新加的事件：BN1 加回「副本的區是地下層」：stage 的 where 現在帶 `district`；一件事件只有一組 where（鍵之間是「而且」），「舊硬體或地下層」拆成兩件，開場與選項照抄 `cm_net_echo`（同一件委託兩件都可能出現一次，BR7） |
| EVENTS_CITY.md:3042（`cm_sb_night_engineer`） | - **在哪、條件**：委託副本內（破壞）；`where: { kind: sabotage, last: false }`（最後一個階段之前；原本另有「地圖是機房、工廠或精煉廠」，stage 的 where 沒帶地圖，破壞的地圖本來多半是這幾種，見 BN1）。 | - **在哪、條件**：委託副本內（破壞）；`where: { kind: sabotage, last: false, map: [map_server_room, map_factory] }`（最後一個階段之前；地圖是機房或工廠；原本另有精煉廠，委託的地圖沒有精煉廠這一張）。 | BN1 加回：`map` 照 COMMISSION_MAPS（機房 map_server_room、工廠 map_factory）；精煉廠只有要地的地圖（SITES 的煉油廠），委託的地圖表沒有，那一種拿不回來（BR6） |
| EVENTS_CITY.md:3133（`cm_hp_early`） | - **在哪、條件**：委託副本內（蜜罐）；`where: { kind: honeypot, stage: [1, 2] }`（第一或第二階段；原本另有「地圖是酒吧、俱樂部或飯店」，stage 的 where 沒帶地圖，蜜罐的地圖本來多半是這幾種，見 BN1）。 | - **在哪、條件**：委託副本內（蜜罐）；`where: { kind: honeypot, stage: [1, 2], map: [map_club, map_hotel] }`（第一或第二階段；地圖是俱樂部或飯店；原本另有酒吧，委託的地圖沒有酒吧這一張，算在夜店與俱樂部裡）。 | BN1 加回：`map` 照 COMMISSION_MAPS（夜店與俱樂部 map_club、旅館 map_hotel）；酒吧沒有自己的地圖，近似成 map_club（BR6） |

### 3.6 救援委託的類型（第 6 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:3649（`ct_h_plead`） |   - 接一件救援委託去救人（不擲）：`start_commission { type: rescue }`（小型，目標伊甸園）；$a 的忠誠 +5。 |   - 接一件救援委託去救人（不擲）：`start_commission { type: ct_type_rescue }`（小型，目標伊甸園）；$a 的忠誠 +5。 | M7-engine-H 第 4 節：委託類型的 id 是 `ct_type_rescue`（COMMISSION_TEMPLATES 的「救援」），check-pack 報「查不到委託類型 rescue」 |
| EVENTS_CITY.md:4708（`wk_rose_s2_starbelle`） |   - 告訴瑪拉（不擲）：野薔薇好感 +1；`start_commission { type: rescue }`（救援，小型）。 |   - 告訴瑪拉（不擲）：野薔薇好感 +1；`start_commission { type: ct_type_rescue }`（救援，小型）。 | M7-engine-H 第 4 節：同上 |

### 3.7 BO7 的 `st:*` 旗標（第 7 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:1107（`ev_st_bridge_road_walker`） |   - 說謊（表演 14）：成功：沒事（他們走了）；失敗：旗標 `st:road_face_noted`（被記下長相；原文是那一區的敵對值加一，巡路的人不是固定勢力，改記旗標）。 |   - 說謊（表演 14）：成功：沒事（他們走了）；失敗：`hostility { key: $faction, amount: 1 }`（被記下長相，這一區的勢力記你一筆）。 | BO7：M7-engine-H 讓 world 在 `enter_bridge` 帶 district 時答底子 `$faction`（那一區 factions 的第一個）；照原文「那一區的敵對值加一」改回 `hostility { key: $faction }`，旗標拿掉 |
| EVENTS_CITY.md:1373（`ev_st_rel_trouble`） |   - 站到他旁邊把話說清楚（交涉 13）：大成功，`gate_clear { npc: $a }`、`$a` 的親密度 +5、旗標 `st:rel_trouble_stood`（他們記得你護過人；原文是這一區那個勢力的好感減一，勢力跟著區變，沒有寫法，見 BO）；成功，`gate_clear { npc: $a }`、`$a` 的親密度 +5、旗標 `st:rel_trouble_stood`；失敗，現金 −30（對方照收）、`$a` 的親密度 +1（沒清）；大失敗，旗標 `st:rel_trouble_stood`（原文是這一區那個勢力的敵對值加二）、`$a` 的親密度 +1。 |   - 站到他旁邊把話說清楚（交涉 13）：大成功，`gate_clear { npc: $a }`、`$a` 的親密度 +5、`favor { key: $faction, amount: −1 }`（他們記得你護過人，這一區的勢力對你冷了一點）；成功，`gate_clear { npc: $a }`、`$a` 的親密度 +5、`favor { key: $faction, amount: −1 }`；失敗，現金 −30（對方照收）、`$a` 的親密度 +1（沒清）；大失敗，`hostility { key: $faction, amount: 2 }`（這一區的勢力記你一筆）、`$a` 的親密度 +1。 | BO7：觸發點是 `enter_block`，world 答底子 `$faction`；照原文「這一區那個勢力的好感減一」「敵對值加二」改回 `favor`／`hostility { key: $faction }`，旗標拿掉 |
| EVENTS_CITY.md:1374（`ev_st_rel_trouble`） |   - 他是行者，照行者的規矩替他擋下來（威嚇 13，`need: affinity { key: $a, min: 80 }`）：大成功，`gate_clear { npc: $a }`、`$a` 的親密度 +5、旗標 `st:rel_trouble_stood`；成功，`gate_clear { npc: $a }`、`$a` 的親密度 +5、旗標 `st:rel_trouble_stood`；失敗，現金 −30（對方照收）、`$a` 的親密度 +1（沒清）；大失敗，旗標 `st:rel_trouble_stood`、`$a` 的親密度 +1。 |   - 他是行者，照行者的規矩替他擋下來（威嚇 13，`need: affinity { key: $a, min: 80 }`）：大成功，`gate_clear { npc: $a }`、`$a` 的親密度 +5、`favor { key: $faction, amount: −1 }`；成功，`gate_clear { npc: $a }`、`$a` 的親密度 +5、`favor { key: $faction, amount: −1 }`；失敗，現金 −30（對方照收）、`$a` 的親密度 +1（沒清）；大失敗，`hostility { key: $faction, amount: 2 }`、`$a` 的親密度 +1。 | BO7：同上（選項二照選項一） |

### 3.8 BO8 特攻姬的單挑（第 8 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:435（`ev_st_sakura_tokko_standoff`） |   - 接下單挑：`fight { faction: tokko, ranks: [elite] }`（特攻姬一名精英，其他人不出手；原文打贏之後她們的敵對值減十、好感加二，打完之後看勝負給效果的寫法沒有，見 BO；輸了照特攻姬的戰敗事件）。 |   - 接下單挑：`fight { faction: tokko, ranks: [elite], on_win: [{ kind: hostility, key: tokko, amount: −10 }, { kind: favor, key: tokko, amount: 2 }] }`（特攻姬一名精英，其他人不出手；打贏才給；輸了照特攻姬的戰敗事件）。 | BO8：M7-engine-H 讓 `fight` 多 `on_win: [效果]`（戰鬥以 win 結束才結算）；照原文「打贏之後敵對值減十、好感加二」寫回，反引號寫法（GH-8：白話的「打贏：」轉換器會讀成開打前就給），負數用全形「−」 |

### 3.9 BO1 打工段的雇主（第 9 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:3763（`wk_promote_hive_haul_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（賣乾貨的攤主，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3773（`wk_promote_peach_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（店長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3801（`wk_promote_pod_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（店長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3811（`wk_promote_pod_3`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（店長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3821（`wk_promote_overload_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（領班，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3831（`wk_promote_overload_3`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（老闆，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3859（`wk_promote_studio_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（導演，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3869（`wk_promote_studio_3`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（導演，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3897（`wk_promote_repair_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（修理鋪的老闆，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3907（`wk_promote_dock_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（胭脂堂的工頭，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3917（`wk_promote_forge_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（教頭，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3945（`wk_promote_metro_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（管帶路生意的老婆婆，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:3955（`wk_promote_metro_3`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（管帶路生意的老婆婆，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4001（`wk_promote_uso_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（舞台監督，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4011（`wk_promote_uso_3`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（舞台監督，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4021（`wk_promote_cheer_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（金星的隊長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4031（`wk_promote_cheer_3`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（金星的隊長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4041（`wk_promote_empire_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（午夜騎兵的領班，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4051（`wk_promote_empire_3`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（領班，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4061（`wk_promote_motel_2`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（旅館老闆，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4071（`wk_promote_motel_3`） | - **類型**：機會；權重 10；重複間隔 365 天。 | - **類型**：機會；權重 10；重複間隔 365 天。⏎- **登場**：$a: { trigger: employer }（老闆，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4100（`wk_market_s2_ledger`） | - **類型**：麻煩；權重 3；重複間隔 3 天。 | - **類型**：麻煩；權重 3；重複間隔 3 天。⏎- **登場**：$a: { trigger: employer }（攤主，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4110（`wk_market_s2_protection`） | - **類型**：麻煩；權重 3；重複間隔 3 天。 | - **類型**：麻煩；權重 3；重複間隔 3 天。⏎- **登場**：$a: { trigger: employer }（攤主，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4138（`wk_peach_s2_regular`） | - **類型**：慾望；權重 3；重複間隔 3 天。 | - **類型**：慾望；權重 3；重複間隔 3 天。⏎- **登場**：$a: { gen: {} }；$b: { trigger: employer }（$a 是買草莓牛奶的熟客；$b 是店長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |
| EVENTS_CITY.md:4149（`wk_peach_s2_nopay`） | - **類型**：麻煩；權重 2；重複間隔 3 天。 | - **類型**：麻煩；權重 2；重複間隔 3 天。⏎- **登場**：$b: { trigger: employer }（店長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4218（`wk_pod_s1_complaint`） | - **類型**：麻煩；權重 3；重複間隔 3 天。 | - **類型**：麻煩；權重 3；重複間隔 3 天。⏎- **登場**：$b: { trigger: employer }（店長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4245（`wk_pod_s2_recorded`） | - **類型**：麻煩；權重 2；重複間隔 5 天。 | - **類型**：麻煩；權重 2；重複間隔 5 天。⏎- **登場**：$b: { trigger: employer }（店長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4255（`wk_pod_s3_deep`） | - **類型**：慾望；權重 3；重複間隔 3 天。 | - **類型**：慾望；權重 3；重複間隔 3 天。⏎- **登場**：$a: { gen: {} }；$b: { trigger: employer }（$a 是帶潛的客人；$b 是店長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |
| EVENTS_CITY.md:4277（`wk_overload_s1_brawl`） | - **類型**：麻煩；權重 3；重複間隔 3 天。 | - **類型**：麻煩；權重 3；重複間隔 3 天。⏎- **登場**：$a: { trigger: employer }（過載的領班，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4295（`wk_overload_s2_vip`） | - **類型**：慾望；權重 3；重複間隔 5 天。 | - **類型**：慾望；權重 3；重複間隔 5 天。⏎- **登場**：$a: { gen: {} }；$b: { trigger: employer }（$a 是包廂的客人；$b 是領班，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |
| EVENTS_CITY.md:4306（`wk_overload_s2_pair`） | - **類型**：慾望；權重 2；重複間隔 5 天。 | - **類型**：慾望；權重 2；重複間隔 5 天。⏎- **登場**：$a: { gen: {} }；$b: { gen: {} }；$c: { trigger: employer }（$a、$b 是那一對情侶；$c 是領班，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |
| EVENTS_CITY.md:4406（`wk_studio_s1_bath`） | - **類型**：麻煩；權重 2；重複間隔 3 天。 | - **類型**：麻煩；權重 2；重複間隔 3 天。⏎- **登場**：$a: { trigger: employer }（導演，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4415（`wk_studio_s2_partner`） | - **類型**：慾望；權重 3；重複間隔 3 天。 | - **類型**：慾望；權重 3；重複間隔 3 天。⏎- **登場**：$a: { gen: {} }；$b: { trigger: employer }（$a 是第一次拍的對手演員；$b 是導演，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |
| EVENTS_CITY.md:4444（`wk_studio_s3_blacktape`） | - **類型**：買賣；權重 2；重複間隔 7 天。 | - **類型**：買賣；權重 2；重複間隔 7 天。⏎- **登場**：$a: { gen: {} }；$b: { trigger: employer }（$a 是黑帶那一卷的對手；$b 是導演，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |
| EVENTS_CITY.md:4540（`wk_repair_s2_audit`） | - **類型**：麻煩；權重 2；重複間隔 5 天。 | - **類型**：麻煩；權重 2；重複間隔 5 天。⏎- **登場**：$a: { trigger: employer }（鋪子的老闆，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4552（`wk_dock_s1_raid`） | - **類型**：麻煩；權重 4；重複間隔 3 天。 | - **類型**：麻煩；權重 4；重複間隔 3 天。⏎- **登場**：$a: { trigger: employer }（工頭，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4587（`wk_dock_s2_ambush`） | - **類型**：麻煩；權重 3；重複間隔 3 天。 | - **類型**：麻煩；權重 3；重複間隔 3 天。⏎- **登場**：$a: { trigger: employer }（工頭，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4598（`wk_dock_s2_shortage`） | - **類型**：麻煩；權重 2；重複間隔 5 天。 | - **類型**：麻煩；權重 2；重複間隔 5 天。⏎- **登場**：$a: { trigger: employer }（工頭，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4619（`wk_forge_s1_bettor`） | - **類型**：買賣；權重 2；重複間隔 3 天。 | - **類型**：買賣；權重 2；重複間隔 3 天。⏎- **登場**：$b: { trigger: employer }（教頭，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4639（`wk_forge_s2_loser`） | - **類型**：慾望；權重 2；重複間隔 5 天。 | - **類型**：慾望；權重 2；重複間隔 5 天。⏎- **登場**：$a: { gen: {} }；$b: { trigger: employer }（$a 是很高的那個對手；$b 是教頭，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |
| EVENTS_CITY.md:4846（`wk_cheer_s3_victory`） | - **類型**：慾望；權重 3；重複間隔 7 天。 | - **類型**：慾望；權重 3；重複間隔 7 天。⏎- **登場**：$a: { gen: {} }；$b: { gen: {} }；$c: { trigger: employer }（$a、$b 是點名的機師；$c 是金星的隊長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |
| EVENTS_CITY.md:4857（`wk_cheer_s1_exhibition`） | - **類型**：機會；權重 3；重複間隔 7 天。 | - **類型**：機會；權重 3；重複間隔 7 天。⏎- **登場**：$a: { trigger: employer }（金星的隊長，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人） |
| EVENTS_CITY.md:4913（`wk_motel_s2_unlisted`） | - **類型**：機會；權重 2；重複間隔 5 天。 | - **類型**：機會；權重 2；重複間隔 5 天。⏎- **登場**：$a: { gen: {} }；$b: { gen: {} }；$c: { trigger: employer }（$a、$b 是十二號房的住客；$c 是旅館老闆，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |
| EVENTS_CITY.md:4924（`wk_motel_s3_longstay`） | - **類型**：慾望；權重 3；重複間隔 5 天。 | - **類型**：慾望；權重 3；重複間隔 5 天。⏎- **登場**：$a: { gen: {} }；$b: { gen: {} }；$c: { trigger: employer }（$a 是點名的長包客；$b 是下班後你請的熟客；$c 是旅館老闆，那份打工的雇主）。 | BO1：M7-engine-H 讓 cast 多 `{ trigger: employer }`（work 答 director.cast：那份工作資料的 employer）；DOC-EV3 把沒有名字的雇主寫成生成的 `$a`，每次都是新的人，改回雇主。這份工作的資料目前沒寫 employer，引擎照臨時角色，和現在一樣（GH-9：工作資料補上之後就是同一個人）；同一行的其他登場角色一起寫成 `$x: { gen: {} }`（混寫白話轉換器不收） |

### 3.10 BO10 憑證的扣除（第 10 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:469（`ev_st_crown_scan_gate`） |   - 出示憑證（`need: has_item { id: acc_pass_ring }`）：沒事（出示一次性的憑證，放行；用掉憑證的那一筆扣除，check-pack 的假狀態背包是空的會報錯，先不扣，見 BO）。 |   - 出示憑證（`need: has_item { id: acc_pass_ring }`）：`item { id: acc_pass_ring, qty: −1 }`（出示一次性的憑證，放行，憑證用掉）。 | BO10：M7-engine-H 的格式檢查不看狀態（`item` 的扣數量包進 liveProblems），check-pack 不再報「背包裡不夠」；照原文加回扣憑證 |

### 3.11 勢力持約人的事件不用 `$a`（第 11 項）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md:3406（`ct_serve_eden_room`） | - **類型**：慾望；權重 3；重複間隔 2 天。 | - **類型**：慾望；權重 3；重複間隔 2 天。⏎- **登場**：$b: { gen: {} }（今晚的客人）。 | M7-engine-H 第 4 節最後一列：持約人是伊甸園本身，沒有 `$a`；房裡的客人原本寫 `$a`（轉換器當生成的人），改成 `$b` 並寫明登場角色 `gen`，免得和個人持約人的 `$a` 混 |
| EVENTS_CITY.md:3410（`ct_serve_eden_room`） |   - 照園方的安排，進房間侍奉客人（不擲）：滿意 +5；這一區的豔名 +2。`adult_scene`：when always、gate ai、nature contract、role bound、goal please、circles [[$pc, $a]] |   - 照園方的安排，進房間侍奉客人（不擲）：滿意 +5；這一區的豔名 +2。`adult_scene`：when always、gate ai、nature contract、role bound、goal please、circles [[$pc, $b]] | 勢力持約人沒有 `$a`：客人改寫 `$b` |
| EVENTS_CITY.md:3411（`ct_serve_eden_room`） |   - 讀資料卡，記下客人是誰（調查 13）：成功：一則情報（那位客人的身分與一個傾向標籤）；失敗：被鏡頭拍到，滿意 −5。`adult_scene`：when always、gate ai、nature contract、role bound、goal please、circles [[$pc, $a]] |   - 讀資料卡，記下客人是誰（調查 13）：成功：一則情報（那位客人的身分與一個傾向標籤）；失敗：被鏡頭拍到，滿意 −5。`adult_scene`：when always、gate ai、nature contract、role bound、goal please、circles [[$pc, $b]] | 同上 |
| EVENTS_CITY.md:3553（`ct_lend_party`） | - **類型**：慾望；權重 2；重複間隔 7 天。 | - **類型**：慾望；權重 2；重複間隔 7 天。⏎- **登場**：$b: { gen: {} }；$c: { gen: {} }（$b 是那個熟悉的聲音，$c 是董事會的另一位）。 | M7-engine-H 第 4 節最後一列：持約人是企業或伊甸園本身，沒有 `$a`；董事會的兩位原本寫 `$a`、`$b`，改成 `$b`、`$c` 並寫明登場角色 `gen` |
| EVENTS_CITY.md:3557（`ct_lend_party`） |   - 照持約人的安排，戴上面具進大廳（不擲）：滿意 +5；`memory { text: '戴著金面具被送給董事會的那一晚' }`。`adult_scene`：when always、gate ai、nature contract、role bound、goal please、circles [[$pc, $a, $b]] |   - 照持約人的安排，戴上面具進大廳（不擲）：滿意 +5；`memory { text: '戴著金面具被送給董事會的那一晚' }`。`adult_scene`：when always、gate ai、nature contract、role bound、goal please、circles [[$pc, $b, $c]] | 勢力持約人沒有 `$a`：`$a`、`$b` 改寫 `$b`、`$c` |
| EVENTS_CITY.md:3558（`ct_lend_party`） |   - 趁機套那個熟悉的聲音的話（誘惑 16）：成功：一則情報（可以賣的：那個熟悉的聲音說溜嘴的事）；大成功：另外是某企業的把柄（旗標，之後一件委託的條件）；失敗：被管家帶離大廳，滿意 −5。`adult_scene`：when success、gate ai、nature contract、role bound、goal info、circles [[$pc, $a]] |   - 趁機套那個熟悉的聲音的話（誘惑 16）：成功：一則情報（可以賣的：那個熟悉的聲音說溜嘴的事）；大成功：另外是某企業的把柄（旗標，之後一件委託的條件）；失敗：被管家帶離大廳，滿意 −5。`adult_scene`：when success、gate ai、nature contract、role bound、goal info、circles [[$pc, $b]] | 同上：熟悉的聲音原本是 `$a`，改寫 `$b` |

## 4. 問題

編號接在 DOC-EV5 的 BQ 後面，從 BR1 起。每一條寫：前因後果、選項、建議。

**BR1　`contract_term { op: add }` 沒寫哪一條規矩**
- 前因後果：原文「持約人加一條規矩」五處（`ct_mod_tuning` ×2、`ct_serve_intense`、`ct_report_weekly`、`ct_negotiate`）都沒說是哪一條。效果沒寫 rule 時照引擎的預設加宵禁 22 點；主角已經有宵禁時這一筆**落空**（寫原因、不擋選項），等於沒有懲罰。
- 選項：(a) 維持預設；(b) 內容逐件挑一條（例：禁區寫那一件的地點、服裝寫一條 wearing）；(c) 引擎：沒寫 rule 而且已有宵禁時，把宵禁提早一小時。
- 建議：(a)，列進總表；試玩時若常落空再做 (c)（一行，contract/effects.ts 的 DEFAULT_RULE 那一段）。

**BR2　逾期與宵禁的選項寫「差額」**
- 前因後果：引擎逾期時已扣滿意 10、宵禁違規扣 5；原本選項各自的扣分（例：自己解鎖成功 −15、道歉成功 −5、不理宵禁 −10）是把處置算在裡面的合計。這次照「合計同原本」只寫差額（−5、+5、−5），所以事件的數字跟著 contract_rules 的 `satisfaction.overdue`、`satisfaction.rule` 走：規則表改了，合計就會變。
- 選項：(a) 維持差額；(b) 選項只留自己的後果，不管合計（解鎖成功變成 0，道歉成功變成 −10）；(c) 引擎讓逾期的處置可以被事件「抵銷」。
- 建議：(a)。差額在括號裡用中文數字寫明了，調規則表時查這幾列（`ct_overdue_lock` 三處、`ct_rule_curfew` 一處、`ct_overdue_surge` 的冷卻劑）。

**BR3　`ct_overdue_report` 的「那條指令立刻進行」落在下一條**
- 前因後果：原文「被帶回持約人那裡，那條指令的侍奉或差事立刻進行」，照工單換成 `order_state { to: now }`。但逾期的那一條引擎已經了結（狀態 overdue），`now` 只對還沒了結的指令：佇列裡還有別條就對那一條（走到了的或最早送達的），沒有就落空。
- 選項：(a) 維持；(b) 引擎：`order_state` 的 `now` 也收「剛逾期的那一條」，把它拉回照做中；(c) 內容改成 `order { order_kind: serve }` 再 `order_state { to: now, order_kind: serve }`（新下一條叫過去，「主角非自願」關掉時寫差事）。
- 建議：(c) 先問總指揮要不要；種類寫死會蓋掉原本「侍奉或差事」看那一條的設計，(b) 比較貼原文但要動引擎。

**BR4　「不准見某個人」近似成禁區**
- 前因後果：規矩的種類只有 zone、curfew、dress；照工單把 `ct_rule_forbidden` 掛在 `rule { rule: zone, at: broken }`：主角走進禁區時才發，「那個人在禁區裡」。「她在月台另一頭揮手」的場面不再跟著那個人走。另外 `$b`（那個人）原本就是生成的人（轉換器照 gen），不是名冊上或親密度夠高的熟人。
- 選項：(a) 維持近似；(b) 引擎加規矩的種類 `person`（不准見某個人），`npc_here` 時發 `rule { rule: person, at: broken, npc }`；(c) 登場改 `$b: { affinity_min: 30 }`（DOC-EV5 的 LURE 寫法），至少是認識的人。
- 建議：(a) 加 (c)，(c) 下一張內容單一起改；(b) 等試玩看這條規矩有沒有人用。

**BR5　談判要滿意 70，面板的七天照樣用掉**
- 前因後果：`ct_negotiate` 留著 `satisfaction { min: 70 }`。面板的「談判」只看七天一次，滿意不到 70 時按下去會記一次談過（negotiateDraft 寫 talked）、沒有事件，玩家什麼都沒得到又要等七天。
- 選項：(a) 拿掉滿意的門檻，讓選項的 DC 決定；(b) 補一件滿意不到 70 時的「他不想談」（`negotiate`，`satisfaction { max: 69 }`，一兩個選項）；(c) 介面的 negotiateBlock 也看滿意（動引擎）。
- 建議：(b)，內容的事；在那之前 UI-CONTRACT-1 做按鈕時可以先提示。

**BR6　委託地圖沒有「精煉廠」「酒吧」**
- 前因後果：BN1 加回地圖時，`cm_sb_night_engineer` 的精煉廠只有要地的地圖（SITES 的煉油廠，不是委託的地圖），`cm_hp_early` 的酒吧沒有自己的一張。這次精煉廠拿掉（範圍變窄）、酒吧算在 `map_club`。
- 選項：(a) 維持；(b) COMMISSION_MAPS 加這兩張。
- 建議：(a)，列進總表。

**BR7　`cm_net_echo` 拆成兩件**
- 前因後果：「舊硬體或地下層」寫不成一組 where，拆成 `cm_net_echo`（舊硬體）與 `cm_net_echo_under`（地下層）。兩個條件都成立的委託裡，兩件各可能出現一次（同一件委託不重複是照事件算），開場一樣。
- 選項：(a) 維持；(b) 新的那一件加 `requires: not`（委託的詞條沒有條件可寫，做不到）；(c) 改其中一件的開場。
- 建議：(a)；機率低，若試玩撞到再做 (c)。

**BR8　主動要求指令：四個選項改由面板做**
- 前因後果：面板的 askOrderDraft 已經照選的種類下好指令，事件再寫 `order { order_kind }` 會多下一條。原本四個選項就是四個種類，這次改由面板選，`ct_ask_order` 只剩一個「照他給的地址去」，叫你過去的「$a 的親密度 +2」拆成 `ct_ask_order_serve`。兩件都只有一個選項。
- 選項：(a) 維持；(b) 每件補一兩個反應的選項（例：問他為什麼是這個地址）。
- 建議：(a)；這兩件是面板動作的回應，一個選項就夠。

**BR9　雇主：工作資料都沒有 employer；幾件沒有改**
- 前因後果：這次改成 `{ trigger: employer }` 的 44 件（21 件升遷、23 件一般），對應的工作（天井市場、桃子屋、潛艙店、過載、第七棚、電器街、夜市碼頭、熔爐、月台市、勞軍團、墳場表演場、帝國座、藍月）在 DOWNTIME 4.1a 的表裡都沒有 `employer`，引擎照臨時角色，和改之前一樣每次是新的人；工作資料補上之後才是同一位（GH-9）。沒有改的：`wk_promote_peach_3`（開場的是甜心食品的區域經理，不是桃子屋的雇主，維持生成的人）；`wk_rose_s2_smuggle` 的車隊長（薔薇驛的雇主是瑪拉，車隊長是另一個人）；`wk_hanmu_s3_amber`、`wk_metro_*` 的客人。另外 `wk_promote_forge_3` 開場是葛蕾塔，轉換器卻轉成生成的 `$a`（原有的問題，不在這張）。
- 選項：(a) 開資料小單，替這十三份工作各定一位雇主 NPC（或在 NPCS 加生成規則）；(b) 維持臨時角色。
- 建議：(a)，和 GH-9 一起；`wk_promote_forge_3` 交下一張內容單改成葛蕾塔。

**BR10　BO7 八個旗標只換得了兩個**
- 前因後果：world 的 `$faction` 只有「這一區的主要勢力」。八個裡 `st:road_face_noted`（`enter_bridge`）、`st:rel_trouble_stood`（`enter_block`）原文就是「這一區的勢力」，換成 `hostility`／`favor { key: $faction }`。其餘六個維持旗標：`st:creditor_grudge`（債主不是勢力，觸發點 `npc_life` 也不是 world 發的）、`st:crown_detained`（那一家企業：敵對值 60 以上的是哪一家，不是冠冕區的主要勢力）、`st:council_resold`／`st:council_burned`（委託當下才定的兩家企業）、`st:hiyosai_spotted`、`st:market_raid_seen`（那一家企業）、`st:poacher_grudge`（對家）。
- 選項：(a) 照 GH-7 等設施的 `faction` 與 `$rival`；(b) 改成固定的一家（例：冠冕區寫緋櫻）。
- 建議：(a)，列進總表。

**BR11　`ct_overdue_lock` 的解鎖對的部位不一定是被鎖的那一件**
- 前因後果：引擎逾期的鎖不寫部位，鎖的是「照槽順序第一件非橋、還沒停著的」，原因是 contract；事件的解鎖寫 `cyber_unlock { slot: arm }`（開場是左手），被鎖的若不是手臂，解鎖落空。
- 選項：(a) 維持；(b) 內容改成 `cyber_lock { on: false, why: contract }`（不寫部位時解開所有因為契約停著的，連同 `ct_mod_cyberware` 那一件的鎖）；(c) 引擎逾期的鎖先挑手臂。
- 建議：(b)，下一張內容單；開場的「左手」改成「一件義體」。

**BR12　忠犬與持約人公司的義體還是旗標**
- 前因後果：照工單與 GH-13 先不改：`ct_mod_tuning` 的 `ct:tuning_loyal_dog`（應寫 `tuning { id: tn_loyal_dog, locked_by: contract }`）、`ct_mod_cyberware` 的 `ct:holder_cyber`（應寫 `cyber_install { blueprint: <持約人那一家的設計圖>, lock: { kind: contract } }`）。調校的資料一筆都沒有，改了 check-pack 會多錯誤。
- 建議：DATA 單把 LEWD 第 4 節的七個調校建成資料之後，開小單改這兩處（`ct_mod_cyberware` 照勢力挑設計圖，一家一個選項分支）。

## 5. 沒換的旗標與 `$a`、`$faction` 的檢查

### 5.1 契約段留著的 `ct:*` 旗標（換不到效果，維持敘事）

| 旗標 | 事件 | 為什麼留著 |
|---|---|---|
| `ct:tuning_loyal_dog` | `ct_mod_tuning` | 調校資料還沒建（GH-13，BR12） |
| `ct:holder_cyber` | `ct_mod_cyberware` | 持約人那一家的設計圖由內容挑，資料單之後（GH-13，BR12） |
| `ct:tuning_faked` | `ct_mod_tuning` | 「裝了但不生效」沒有效果（GH-12） |
| `ct:old_cyber_kept`、`ct:cyber_backdoor` | `ct_mod_cyberware` | 舊義體是哪一件、後門沒有效果（GH-12） |
| `ct:day_off` | `ct_serve_come` | 「一天不下指令」沒有效果（GH-12） |
| `ct:debt_grace` | `ct_serve_partner_talk` | 伊甸園那筆債的寬限，不是帳單（GH-12） |
| `ct:rule_no_deep` | `ct_report_sink` | 規矩種類沒有「不准潛深」（GH-12）；若要近似可寫 `contract_term { op: add, rule: { kind: zone, value: under } }`（整個地下層變禁區，比原文寬），這次照審定不改 |
| `ct:rival_hostility`、`ct:rival_owes` | `ct_errand_mole` | 對家企業沒有來源（GH-7） |
| `ct:held_dig_more` | `ct_h_news` | 下次結算多一則情報，沒有效果（GH-12） |
| `ct:held_tendency_chance` | `ct_h_serve` | 傾向「沒有 → 有」的機會，沒有效果（GH-12） |
| `ct:buyout_rate` | `ct_negotiate` | 贖身價的比例，沒有效果（GH-12） |
| `ct:lock_short` | `ct_overdue_lock` | 鎖縮短成八小時（GH-12；可近似成解鎖再鎖八小時，但部位對不上，見 BR11） |
| `ct:report_told`、`ct:ring_first_ap`、`ct:rough_client_found`、`ct:shop_refuses`、`ct:let_go` | `ct_report_weekly`、`ct_work_ring`、`ct_h_work_back`、`ct_h_talkback`、`ct_h_runaway` | 敘事旗標（GH-12） |
| `ct:may_run` | `ct_h_plead`、`ct_h_talkback`（設）、`ct_h_runaway`（讀） | 有設有讀，照舊 |
| `ct:majesty_oath` | `ct_majesty_to_pc`（讀） | 沒有人設，這件放著（GH-12 審定 (a)） |

契約段以外的 `ct:echo_spoke`（`si_sanct_echo`）、`ct:holder_*`（`si_eden_buy_me`）、`ct:report_extra`（`hm_res_contract`）、`ct:signed_eden`（`hm_door_eden_recovery`）不在這張的範圍，沒有動。

### 5.2 契約事件的 `$a`、`$faction`（照 director.bind 檢查，工單第 12 項）

規則（ADR 0054 第三節）：主角是契約人那一方（`order`、`overdue`、`rule`、`ask_order`、`negotiate`，或 `daily`／`home` 加 `contract { side: bound }`）`$a` 是個人持約人（在 state.actors 裡才綁），`$faction` 是持約人的勢力；主角是持約人那一方（`holder_order`、`daily`／`home` 加 `contract { side: holder }`）每個持有的人一組候選，`$a` 是他、`$faction` 是他的勢力。cast 沒寫或寫 `gen` 的 `$a` 綁到了就是那個人，沒綁到（勢力持約人）照臨時角色。

| 事件 | 一方 | `$a` | `$faction` | 結果 |
|---|---|---|---|---|
| `ct_errand_parcel` | 契約人（order） | 沒用；`$b` 是名冊上替你送的人（生成） | 大失敗 `hostility { key: $faction }` | 對：持約人那一方；個人持約人沒有勢力時那一筆落空（GH-2，engine-I） |
| `ct_errand_lesson`、`ct_errand_watch`、`ct_errand_collect` | 契約人 | 沒用；`$b` 是第三個人（生成） | 沒用 | 對 |
| `ct_errand_mole`、`ct_mod_*`、`ct_work_tonight`、`ct_work_film`、`ct_report_weekly`、`ct_lend_day`、`ct_negotiate`、`ct_rule_curfew`、`ct_rule_dress`、`ct_overdue_*`、`ct_ask_order` | 契約人 | 沒用 | 沒用 | 對 |
| `ct_serve_come`、`ct_serve_partner_talk`、`ct_serve_lover`、`ct_serve_intense`、`ct_serve_play`、`ct_report_sink`、`ct_majesty_to_pc`、`ct_ask_order_serve` | 契約人 | 持約人（個人持約人才綁） | 沒用 | 對；持約人是勢力時 `$a` 是臨時角色（「持約人派來的人」），親密度記在他身上。`ct_serve_come`（名實相符）與 `ct_ask_order_serve` 勢力持約人也會抽到；夥伴、戀人、激烈、情趣四種關係實際上只有個人持約人 |
| `ct_work_ring` | 契約人 | 只在篩選的說明裡（輸了的場景 circles），不轉換 | 沒用 | 說明裡的 `$a` 若照綁定是持約人；原文的對象可能是對手，交下一張內容單看要不要寫成 `$b` |
| `ct_serve_eden_room`、`ct_lend_party` | 契約人（持約人只會是伊甸園或企業） | 改成 `$b`（`$c`），登場 `gen` | 沒用 | 改了（3.11 節） |
| `ct_rule_forbidden` | 契約人（rule） | 沒用；`$b` 是那個人（生成，BR4） | 沒用 | 對（綁定）；人選見 BR4 |
| `ct_h_beg`、`ct_h_plead`、`ct_h_talkback`、`ct_h_news`、`ct_h_runaway`、`ct_h_eden_offer`、`ct_h_work_back`、`ct_h_release` | 持約人（`contract { side: holder }`） | 持有的那個人 | 沒用（伊甸園、蜜糖會照原文寫死） | 對；`order_state { to: cancel, npc: $a }`、`contract_relation { npc: $a }`、`contract_release { npc: $a }` 都指他 |
| `ct_h_serve` | 持約人（`holder_order`，where 帶 npc） | 叫來的那個人 | 沒用 | 對 |

沒有發現要改的綁定；勢力持約人只出現在 3.11 節那兩件。

## 6. 做到哪裡

- 做完：工單十二項。改 `docs/content/EVENTS_CITY.md` 96 處（73 件，新加 2 件），每一處在第 3 節；`docs/log/DECISIONS.md` 補一行。`python3 tools/docs/check.py`：0 個問題。
- 沒做（照工單）：忠犬與持約人公司的義體（GH-13，BR12）；契約段以外的事件檔。
- 給接手的人：第 1 節的寫法照用；量件數用第 2 節的方法（基準取開工時的 HEAD）。BR3、BR4（c）、BR5（b）、BR11（b）是下一張內容單可以直接做的。

## 總指揮審定（2026-12-05）
- BR1：(a)，列進總表。試玩時若常落空，再做 (c) 的一行。
- BR2：(a)，差額照現在寫法。
- BR3：(b)，交 M7-engine-I。`order_state { to: now }` 也收「剛逾期的那一條」，貼近原文「侍奉或差事看那一條」。
- BR4：(a) 加 (c)，(c) 交 DOC-EV7；(b) 等試玩看有沒有人用這條規矩。
- BR5：(b)，交 DOC-EV7。補一件「他不想談」（`negotiate`，`satisfaction { max: 69 }`）。
- BR6～BR10：照建議。內容改動（`wk_promote_forge_3` 改成葛蕾塔等）交 DOC-EV7，其餘列進總表。
- BR11：(b)，交 DOC-EV7。開場的「左手」改成「一件義體」，解鎖改成 `cyber_lock { on: false, why: contract }`。
- BR12：DATA-1 建好七個調校之後開小單，照勢力挑設計圖，一家一個選項分支。
