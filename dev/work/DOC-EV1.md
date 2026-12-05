# DOC-EV1：事件設計書改寫成轉換器讀得懂的寫法

> 指派：文件代理。分支 `claude/stoic-gauss-lqlz0t`。依據：[IMP-25](IMP-25.md) 的總指揮審定（「改內容」：BL3、BL6、BL8、BL9、BL11、BL12）。
> 狀態：**做到一半**。EVENTS_CITY 的要地、子網與內海、家園三段改完；委託副本內、契約指令、街頭、吉祥物、打工還沒動；ADULT_EVENTS、LURE_EVENTS、DEFEAT_EVENTS 沒動。
> 原則：只改寫法，不改劇情；不編新 id（沒有的物品用最接近的現有物品，記「近似」）；engine-G 的部分（BL1、BL2、BL3 橋接區、BL7、BL10）與切片 C 的部分（BL4、BL5）不做。

## 1. 通則（這次定下來的寫法）

- **觸發點**：照 [EVENTS](../../docs/systems/EVENTS.md) 4.1 新加的「地點種類 → 觸發點」表寫；地點不再只寫地名。
- **要地**：`` `where: { site: st_…, floor: … }` ``，層 id 照 LAYOUTS；括號裡留中文的地名與樓層。
- **子網與內海**：迷宮館、沉船帶、暗礁、環礁寫 `` `where: { face: net, region: … }` ``；公開區（港灣、大街、樂園島）沒有地點觸發，近似成 `login`（BM5）。
- **家園**：進家門 `home`、睡一覺醒來 `rest`、週一 `weekly`；欠繳兩週以上 `` `where: { debt: true }` ``；上門的勢力、那家企業寫 `$visit`、`$faction`（觸發點帶的代號，`engine/src/features/director/tokens.ts`）。
- **條件**：白話的 requires 改成 `` `requires: 種類 { … }` ``，多條用 `all [ … ]`、`any [ … ]`、`not …`；轉換器現在還不讀這個寫法（BM1），所以這些事件仍整件放著，但條件已經能一對一轉。
- **效果**：效果種類寫 `` `種類 { 鍵: 值 }` ``；負數用全形 `−`；字串用單引號。素材寫類型、記憶寫內容、寬限寫哪一項（`grace { item: rent, days: N }`）、人情寫「人情：$a欠你（小）」。
- **敘述避開效果詞與數字**：括號裡的說明若有「帳戶、寬限、橋、5F」這種字，轉換器會當成讀不懂的效果；改用不撞字的說法。
- **檢定**：選項括號第一段寫「基本功 DC N」，其他（需要、說明）用逗號接在後面。
- **花費**：選項括號寫「付現金晶片 C$N」。

## 2. 進包件數

| 時點 | 事件進包 | 事件整件放著 | 戰敗事件進包 | 戰敗事件整件放著 |
|---|---|---|---|---|
| 開工前（IMP-25 的數字） | 10 | 669 | 0 | 64 |
| 要地的地點與成人場景之後 | 17 | 662 | — | — |
| 要地的效果之後 | 33 | 646 | — | — |
| 子網與內海之後 | 45 | 634 | — | — |
| 家園之後（現在） | 48 | 631 | 0 | 64 |

還放著的事件，大多只差「轉換器讀 `requires:`／`need:`／`weight_mods:`」（BM1），其次是戰鬥的敵人（BL7，engine-G）與沉溺條件（BL2，engine-G）。

## 3. 每一處改動

改了 302 處：EVENTS_CITY 301 處（要地 146、子網與內海 93、家園 62）、EVENTS 1 處。種類：寫法 220、近似 67、改固定值 9、補引擎 4、刪除 1。同一處改兩次的併成一列（「再改」）。行號是現在的行號。

| 出處（檔:行） | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS.md:4.1 節 | （無） | 「地點種類 → 觸發點」對照表 | BL3：補對照表；橋接區寫「待 engine-G」 |
| EVENTS_CITY.md:1538 | 要地・九號塔，任一層 | `where: { site: st_tower9 }`（九號塔，任一層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1538 | ；任何時間。 | ；任何時段。 | 寫法：「任何時間」改成時段字典認得的「任何時段」（意思相同） |
| EVENTS_CITY.md:1542 | 大成功：移動到下一層的禮堂側門，這一層的合唱感載不算，旗標 `site:t9:elevator_ride` | 大成功：`move { site: st_tower9, floor: f6 }`（下一層的禮堂側門）、感載 −10（抵掉這一層的合唱）、旗標 `site:t9:elevator_ride` | 近似：「下一層」寫成固定的 6F（LAYOUTS 7 節：電梯在 5F 的 H，下一層是 6F 禮堂）；「這一層的合唱感載不算」改成感載 −10（層的 hazard 是每階段 +10） |
| EVENTS_CITY.md:1542 | 成功：移動到下一層的某處，旗標同上 | 成功：`move { site: st_tower9, floor: f6 }`、旗標 `site:t9:elevator_ride` | 近似：「下一層的某處」寫成 6F；寫法：「旗標」「旗標同上」寫出旗標名 |
| EVENTS_CITY.md:1542 | 大失敗：感載 +15、受驚，電梯停在 3F 走廊中間（移動） | 大失敗：感載 +15、狀態「受驚」、`move { site: st_tower9, floor: f3 }`（電梯停在 3F 走廊中間） | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示）；「受驚」補成狀態的寫法 |
| EVENTS_CITY.md:1547 | 要地・九號塔，3F | `where: { site: st_tower9, floor: f3 }`（九號塔 3F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1551 | 成功：記憶一則、沉溺 +1 | 成功：`memory { text: '九號塔 3F 有個女人叫出了你母親的名字，你停下來聽她說完。' }`、沉溺 +1 | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:1556 | 要地・九號塔，2F | `where: { site: st_tower9, floor: f2 }`（九號塔 2F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1561 | 成功：物品「九號塔的樣本」、旗標； | 成功：`item { id: cargo_bio_sample_cooler, qty: 1 }`（九號塔的樣本）、旗標 `site:t9:sample_sent`； | 近似：「九號塔的樣本」ITEMS 沒有，用最接近的「生體樣本冷藏箱」；寫法：「旗標」「旗標同上」寫出旗標名（新旗標名，記錄送過化驗） |
| EVENTS_CITY.md:1565 | 要地・九號塔，1F～2F | `where: { site: st_tower9, floor: [f1, f2] }`（九號塔 1F～2F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1565 | ；不用旗標。警備局每四週巡檢一次，所以這一件出現之後 28 天內不再出現。 | （不用旗標：警備局每四週巡檢一次，類型一行的 28 天就是這件的間隔）。 | 寫法：說明併進觸發點的括號（轉換器把獨立的說明段當成讀不懂的條件）；內容不變 |
| EVENTS_CITY.md:1570 | 失敗：緋櫻敵對值 +3，被趕出去（移動到塔外）。 | 失敗：緋櫻敵對值 +3，被趕出去（`move { block: b_hive_tower4 }`，塔外）。 | 近似：「塔外」寫成九號塔所在的蜂巢四號塔街區（SITES 九號塔在蜂巢）；寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:1570 | 成功：他們交代你去檢查 5F 的機櫃，旗標； | 成功：他們交代你去檢查機櫃（`move { site: st_tower9, floor: f5 }`） | 寫法：「交代你去 5F」寫成移動到 5F；寫法：「旗標」「旗標同上」寫出旗標名（新旗標名）；再改：寫法：敘述裡的樓層數字移進 move 效果（轉換器把括號外的數字當成讀不懂的效果） |
| EVENTS_CITY.md:1571 | 成功：移動到屋頂村；失敗：生命 −4，移動到屋頂村。 | 成功：`move { block: b_hive_rooftop }`；失敗：生命 −4、`move { block: b_hive_rooftop }`。 | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:1574 | 要地・機電層，B1 | `where: { site: st_mech_layer, floor: b1 }`（機電層 B1） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1583 | 要地・機電層，B2 | `where: { site: st_mech_layer, floor: b2 }`（機電層 B2） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1589 | 成功：物品「II 級彈藥一盒」 | 成功：`item { id: ammo_hollow_point, qty: 1 }`（一盒彈藥） | 近似：「II 級彈藥一盒」ITEMS 的彈藥不分等級，用「空尖彈」一份 |
| EVENTS_CITY.md:1592 | 要地・機電層，B2 | `where: { site: st_mech_layer, floor: b2 }`（機電層 B2） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1597 | 成功：名冊候選（$a，走私的人）、一個小人情； | 成功：名冊候選（$a，走私的人）、人情：$a欠你（小）； | BL6：人情寫明誰欠誰、大小（她讓你過、你替她保密，記成 $a 欠你） |
| EVENTS_CITY.md:1598 | 成功：物品「冷卻劑」兩劑 | 成功：`item { id: it_coolant_1, qty: 2 }`（冷卻劑兩劑） | BL8：物品名對到 ITEMS 的「冷卻劑 I」（`it_coolant_1`；機電層 I 級）；再改：BL8：物品寫成 id（`it_coolant_1`，冷卻劑 I；機電層 I 級） |
| EVENTS_CITY.md:1602 | 要地・機電層，B3 | `where: { site: st_mech_layer, floor: b3 }`（機電層 B3） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1606 | 、素材一段； | 、素材一段（日常：中繼的燈跟著心跳閃）； | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:1611 | 要地・琉璃宮，任一層 | `where: { site: st_ruri }`（琉璃宮，任一層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1611 | requires 四十二番街豔名 40 以上，或旗標 `site:ruri:visited` | `requires: any [ fame { key: kabuki42, min: 40 }, flag { key: site:ruri:visited } ]` | BL11：requires 改成條件種類的寫法（EVENTS 2.2；轉換器還不讀 `requires:` 的寫法，見 BM1） |
| EVENTS_CITY.md:1617 | when `success`、gate `ai`、nature `work`、role `guest`、goal `info`、circles `[["$pc","$a"]]` | when success、gate ai、nature work、role guest、goal info、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:1622 | 要地・琉璃宮，2F～4F | `where: { site: st_ruri, floor: [f2, f3, f4] }`（琉璃宮 2F～4F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1627 | when `success`、gate `ai`、nature `work`、role `worker`、goal `please`、circles `[["$pc","$a"]]` | when success、gate ai、nature work、role worker、goal please、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:1633 | 要地・琉璃宮，6F | `where: { site: st_ruri, floor: f6 }`（琉璃宮 6F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1638 | 成功：物品「人偶晶片（II 級）」 | 成功：`item { id: part_standard_chip_200, qty: 1 }`（空白的人偶晶片，II 級） | 近似：人偶晶片 ITEMS 沒有，用同等級的空白晶片「標準晶片-200」 |
| EVENTS_CITY.md:1642 | 要地・琉璃宮，5F | `where: { site: st_ruri, floor: f5 }`（琉璃宮 5F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1646 | 成功：一個小人情（$a）、一則情報； | 成功：人情：$a欠你（小）、一則情報； | BL6：人情寫明誰欠誰、大小（你扶他回包廂，他欠你） |
| EVENTS_CITY.md:1647 | 成功：物品「琉璃宮會員層的憑證（一次）」 | 成功：`item { id: acc_pass_ring, qty: 1 }`（琉璃宮會員層的憑證，一次） | 近似：會員憑證 ITEMS 沒有，用最接近的「通行戒」 |
| EVENTS_CITY.md:1648 | 成功：素材一段； | 成功：素材一段（醜聞：主管醉倒的樣子）； | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:1651 | 要地・井，中層 | `where: { site: st_well, floor: mid }`（井 中層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1660 | 要地・井，下層 | `where: { site: st_well, floor: low }`（井 下層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1665 | 成功：移動到地下層的月台市 | 成功：`move { block: b_under_platform_market }`（地下層的月台市） | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:1669 | 要地・井，中層 | `where: { site: st_well, floor: mid }`（井 中層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1674 | when `success`、gate `ai`、nature `mutual`、role `guest`、goal `none`、circles `[["$pc","$a"]]` | when success、gate ai、nature mutual、role guest、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:1680 | 要地・井，上層 | `where: { site: st_well, floor: up }`（井 上層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1685 | 成功：物品「II 級手槍」 | 成功：`item { id: part_standard_barrel_m2, qty: 1 }`（那把槍拆下來的槍管） | 近似：物品表沒有整把的槍，用同等級的「標準槍管 M2」 |
| EVENTS_CITY.md:1689 | 要地・緋櫻映畫本社，2F | `where: { site: st_hizakura_hq, floor: f2 }`（緋櫻映畫本社 2F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1698 | 要地・緋櫻映畫本社，3F | `where: { site: st_hizakura_hq, floor: f3 }`（緋櫻映畫本社 3F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1707 | 要地・緋櫻映畫本社，5F | `where: { site: st_hizakura_hq, floor: f5 }`（緋櫻映畫本社 5F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1713 | 素材一段（你自己的） | 素材一段（醜聞：你自己被拍到的畫面） | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:1716 | 要地・緋櫻映畫本社，4F | `where: { site: st_hizakura_hq, floor: f4 }`（緋櫻映畫本社 4F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1721 | 素材一段（畢業紀念帶的片段） | 素材一段（名人：畢業紀念帶的片段） | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:1725 | 要地・奉公課分館，1F | `where: { site: st_service_annex, floor: f1 }`（奉公課分館 1F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1734 | 要地・奉公課分館，3F | `where: { site: st_service_annex, floor: f3 }`（奉公課分館 3F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1738 | 之後在櫻町的社宅群可以找到那個人（記憶） | 之後在櫻町的社宅群可以找到那個人（`memory { text: '你答應替奉公課分館的女人帶話給社宅群的那個人。' }`） | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:1739 | 成功：特殊任務「卸載之前」； | （之後寫任務「卸載之前」時用它開） | 近似：特殊任務「卸載之前」在 QUESTS 查不到，改成留一個旗標給之後的任務讀（不刪這條線）；再改：寫法：括號裡的說明避開「特殊任務「…」」字樣（轉換器會把它當成開任務的效果） |
| EVENTS_CITY.md:1740 | 抽開手：記憶一則（你拒絕了）。 | 抽開手：`memory { text: '奉公課分館 3F，你抽開手，拒絕替她帶話。' }`。 | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:1743 | 要地・奉公課分館，3F | `where: { site: st_service_annex, floor: f3 }`（奉公課分館 3F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1747 | 成功：榊的親密度 +3 | 成功：榊冬華的親密度 +3 | BL6：名字對到 NPC id（NPCS 1.5）：榊 = 榊冬華 `npc_touka` |
| EVENTS_CITY.md:1748 | 、榊的親密度 −5 | 、榊冬華的親密度 −5 | BL6：名字對到 NPC id（NPCS 1.5）：榊 = 榊冬華 `npc_touka` |
| EVENTS_CITY.md:1752 | 要地・緋櫻塔，2F | `where: { site: st_hizakura_tower, floor: f2 }`（緋櫻塔 2F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1757 | 成功：一個小人情（你欠她）、名冊候選（$a） | 成功：`owed { who: $a, size: small }`（你欠她）、名冊候選（$a） | BL6：人情寫明誰欠誰、大小：你欠 $a（小） |
| EVENTS_CITY.md:1761 | 要地・緋櫻塔，5F | `where: { site: st_hizakura_tower, floor: f5 }`（緋櫻塔 5F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1766 | 成功：她帶你走到 4F 的出口，旗標 | 成功：她帶你走到下一層的出口（`move | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示）；再改：寫法：敘述裡的樓層數字移進 move 效果（轉換器把括號外的數字當成讀不懂的效果） |
| EVENTS_CITY.md:1767 | 成功：移動到 4F； | 成功：`move { site: st_hizakura_tower, floor: f4 }`； | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:1770 | 要地・緋櫻塔，7F | `where: { site: st_hizakura_tower, floor: f7 }`（緋櫻塔 7F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1774 | 成功：御前的親密度 +3 | 成功：緋櫻千歲的親密度 +3 | BL6：名字對到 NPC id（NPCS 1.5）：御前 = 緋櫻千歲 `npc_chitose`（NPCS 第 5 節） |
| EVENTS_CITY.md:1774 | （移動到 6F） | （`move { site: st_hizakura_tower, floor: f6 }`） | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:1775 | 失敗：御前的親密度 −3 | 失敗：緋櫻千歲的親密度 −3 | BL6：名字對到 NPC id（NPCS 1.5）：御前 = 緋櫻千歲 `npc_chitose` |
| EVENTS_CITY.md:1779 | 要地・緋櫻塔，3F | `where: { site: st_hizakura_tower, floor: f3 }`（緋櫻塔 3F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1788 | 要地・夜鶯核心機房，B2 | `where: { site: st_night_core, floor: b2 }`（夜鶯核心機房 B2） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1797 | 要地・夜鶯核心機房，B1 | `where: { site: st_night_core, floor: b1 }`（夜鶯核心機房 B1） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1803 | 成功：它替你開了 B2 的門（移動） | 成功：它替你開了往下一層的門（`move | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示）；再改：寫法：敘述裡的樓層數字移進 move 效果（轉換器把括號外的數字當成讀不懂的效果） |
| EVENTS_CITY.md:1806 | 要地・夜鶯核心機房，B3 | `where: { site: st_night_core, floor: b3 }`（夜鶯核心機房 B3） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1815 | 要地・樂園，2F | `where: { site: st_paradise, floor: f2 }`（樂園 2F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1815 | ；cast `$a` 是名冊上的人或親密度 30 以上的人。 | （$a 是名冊上的人或親密度 30 以上的人：登場角色的挑法，見 BM8） | 寫法：登場角色的說明併進觸發點的括號（這是 cast 的挑法，不是 requires；cast 沒有「名冊上或親密度 30 以上」的挑法，列 BM8）；再改：寫法：觸發點括號裡不放反引號（轉換器把反引號當觸發點） |
| EVENTS_CITY.md:1819 | 舉牌買下（現金或帳戶 −C$12,000）：$a 回到你身邊，忠誠或親密度 +10，伊甸園好感 +2。 | 帳戶 −C$12000， | 近似：「現金或帳戶」付款改成固定扣帳戶（效果不能二選一）；「忠誠或親密度 +10」拆成兩個都給，親密度夾到上限 8（EVENTS 2.4）；花費寫成 need＋效果；再改：寫法：數字不加千分位逗號 |
| EVENTS_CITY.md:1820 | 成功：特殊任務「拍賣之前」； | （之後寫任務「拍賣之前」時用它開） | 近似：特殊任務「拍賣之前」查不到，改成留一個旗標給之後的任務讀；再改：寫法：括號裡的說明避開「特殊任務「…」」字樣（轉換器會把它當成開任務的效果） |
| EVENTS_CITY.md:1821 | 成功：白薇撤下這一筆，你欠伊甸園一個中人情； | 成功：白薇撤下這一筆，`owed { who: eden, size: mid }`（你欠伊甸園）； | BL6：人情寫明誰欠誰、大小 |
| EVENTS_CITY.md:1825 | 要地・樂園，B1 | `where: { site: st_paradise, floor: b1 }`（樂園 B1） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1829 | 買下她的契約（帳戶 −C$8,000）： | 帳戶 −C$8000， | 寫法：花費寫成 need＋效果（轉換器只認「付現金」）；再改：寫法：數字不加千分位逗號 |
| EVENTS_CITY.md:1830 | when `always`、gate `ai`、nature `contract`、role `holder`、goal `none`、circles `[["$pc","$a"]]` | when always、gate ai、nature contract、role holder、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:1831 | 成功：特殊任務「救援契約人」； | （之後寫任務「救援契約人」時用它開） | 近似：特殊任務「救援契約人」查不到，改成留一個旗標；再改：寫法：括號裡的說明避開「特殊任務「…」」字樣（轉換器會把它當成開任務的效果） |
| EVENTS_CITY.md:1832 | 搖頭離開：記憶一則。 | 搖頭離開：`memory { text: '樂園 B1 的契約人求你買下她，你搖頭走了。' }`。 | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:1836 | 要地・樂園，1F | `where: { site: st_paradise, floor: f1 }`（樂園 1F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1836 | requires `any [ has_item { tag: fake_id }, flag eden_guest ]` | `requires: any [ has_item { tag: fake_id }, flag { key: eden_guest } ]` | BL11：寫法統一成 `requires: …`（flag 帶 key） |
| EVENTS_CITY.md:1841 | （移動到空中花園） | （`move { block: b_crown_garden }`） | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:1845 | 要地・熔爐，3F | `where: { site: st_forge, floor: f3 }`（熔爐 3F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1850 | 大成功：現金晶片 C$1,000；成功：現金晶片 C$400；失敗：現金晶片 −C$300。 | 大成功：現金晶片 C$1000；成功：現金晶片 C$400；失敗：現金晶片 −C$300。 | 寫法：數字不加千分位逗號（轉換器把逗號當成分隔） |
| EVENTS_CITY.md:1854 | 要地・熔爐，任一層 | `where: { site: st_forge }`（熔爐，任一層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1859 | when `always`、gate `ai`、nature `mutual`、role `guest`、goal `none`、circles `[["$pc","$a"]]` | when always、gate ai、nature mutual、role guest、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:1861 | 給她一劑冷卻劑（需要：冷卻劑）：$a 的親密度 +3。 | `item { id: it_coolant_1, qty: −1 }`、 | BL11／BL8：「需要：冷卻劑」寫成條件 has_item；遞出去的寫成物品 −1；再改：寫法：物品寫成 id |
| EVENTS_CITY.md:1865 | 要地・熔爐，2F | `where: { site: st_forge, floor: f2 }`（熔爐 2F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1869 | 照價買回（現金晶片 −C$1,500）：物品（那件義體）。 | 照價買回（付現金 1500）：旗標 `forge:bought_back_arm`（拿回那件義體）。 | 寫法：付款寫成轉換器認得的「付現金」；近似：「那件義體」不固定是哪一件，物品寫不出 id，改成旗標，交給之後的事件或 AI 敘述 |
| EVENTS_CITY.md:1870 | 成功：一則情報（拆體客的冷庫位置）、殺價到 C$800； | 成功：一則情報（拆體客的冷庫位置）、旗標 `forge:arm_price_800`（攤主改賣你 C$800）； | 近似：「殺價」沒有效果可寫，改成旗標記下新價錢 |
| EVENTS_CITY.md:1871 | 成功：物品（那件義體）； | 成功：旗標 `forge:bought_back_arm`（拿回那件義體）； | 近似：同上，義體不固定，改成旗標 |
| EVENTS_CITY.md:1874 | 要地・熔爐，4F | `where: { site: st_forge, floor: f4 }`（熔爐 4F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1878 | 接她的考驗（格鬥 DC 16，或重裝 DC 16） | 接她的考驗（格鬥 DC 16） | 近似：一個選項只能有一個檢定；保留格鬥，「或重裝」拿掉（重裝那一路見下一列） |
| EVENTS_CITY.md:1878 | 成功：無宿眾好感 +5、委託（無宿眾，小型）； | 成功：無宿眾好感 +5、`start_commission { why: 葛蕾塔的考驗過了，無宿眾給你一件小活 }`； | 寫法：「委託（無宿眾，小型）」寫成 start_commission（沒寫 fixer，照所在區的中間人；「小型」由中間人的類型決定） |
| EVENTS_CITY.md:1879 | 獻上一件零件代替（需要：一件 III 級以下零件）：零件 −1、無宿眾好感 +3。 | qty: −1 } | 近似：「一件 III 級以下零件」寫不出任一件，固定成「標準致動器-200」（II 級）；再改：寫法：負號用全形「−」（轉換器的寫法） |
| EVENTS_CITY.md:1883 | 要地・水下殘骸，任一層 | `where: { site: st_wreck }`（水下殘骸，任一層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1888 | 成功：移動到入水點；失敗：生命 −6、狀態「缺氧」，移動到入水點。 | 成功：`move { site: st_wreck, floor: shallow }`（入水點）；失敗：生命 −6、狀態「缺氧」、`move { site: st_wreck, floor: shallow }`。 | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示）；入水點在淺層 |
| EVENTS_CITY.md:1892 | 要地・水下殘骸，中層 | `where: { site: st_wreck, floor: mid }`（水下殘骸 中層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1896 | 成功：零件（III 級）一件； | 成功：`item { id: part_standard_sensor_array_300, qty: 1 }`（III 級零件一件）； | BL8：零件報酬寫成既有零件 id（近似：隨機改固定，取 III 級標準件） |
| EVENTS_CITY.md:1901 | 要地・水下殘骸，底層 | `where: { site: st_wreck, floor: deep }`（水下殘骸 底層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1901 | requires 喬的線的旗標 `cp_jo_secret`（她說過 2046 年那一天，[QUESTS](QUESTS.md) 的夥伴線），或城市的大事「停戰紀念日」進行中 | `requires: any [ flag { key: cp_jo_secret }, flag { key: city_event:armistice } ]`（喬說過 2046 年那一天，[QUESTS](QUESTS.md) 的夥伴線；或城市的大事「停戰紀念日」進行中） | BL11：requires 改成條件種類的寫法（EVENTS 2.2；轉換器還不讀 `requires:` 的寫法，見 BM1）；城市的大事寫成旗標 `city_event:<大事>`（同 npc_life 規則表的 city_event:contract_season），大事的 id 見 BM3 |
| EVENTS_CITY.md:1905 | 素材一段（爆炸當天的艦內紀錄） | 素材一段（罪證：爆炸當天的艦內紀錄） | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:1910 | 要地・蜜腺療養院，2F | `where: { site: st_sanatorium, floor: f2 }`（蜜腺療養院 2F） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1914 | 成功：現金 C$1,500、一個小人情（$a）； | 成功：現金 C$1500、人情：$a欠你（小）； | BL6：人情寫明誰欠誰、大小（你替他偷藥，他欠你）；數字拿掉千分位逗號 |
| EVENTS_CITY.md:1916 | when `success`、gate `ai`、nature `trade`、role `guest`、goal `info`、circles `[["$pc","$a"]]` | when success、gate ai、nature trade、role guest、goal info、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:1921 | 要地・蜜腺療養院，B2 | `where: { site: st_sanatorium, floor: b2 }`（蜜腺療養院 B2） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1926 | 成功：特殊任務「培養槽裡的人」； | （之後寫任務「培養槽裡的人」時用它開） | 近似：特殊任務查不到，改成留一個旗標；再改：寫法：括號裡的說明避開「特殊任務「…」」字樣（轉換器會把它當成開任務的效果） |
| EVENTS_CITY.md:1927 | 成功：素材一段； | 成功：素材一段（罪證：培養槽裡的人）； | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:1930 | 要地・蜜腺療養院，B1 | `where: { site: st_sanatorium, floor: b1 }`（蜜腺療養院 B1） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1935 | 成功：特殊任務「休養病房」； | （之後寫任務「休養病房」時用它開） | 近似：特殊任務查不到，改成留一個旗標；再改：寫法：括號裡的說明避開「特殊任務「…」」字樣（轉換器會把它當成開任務的效果） |
| EVENTS_CITY.md:1936 | （移動到 1F） | （`move { site: st_sanatorium, floor: f1 }`） | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:1939 | 要地・外海平台，俱樂部層 | `where: { site: st_platform, floor: club }`（外海平台 俱樂部層） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1945 | when `success`、gate `ai`、nature `trade`、role `guest`、goal `info`、circles `[["$pc","$a"]]` | when success、gate ai、nature trade、role guest、goal info、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:1946 | 成功：素材一段； | 成功：素材一段（醜聞：告解室裡的話）； | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:1950 | 要地・外海平台，甲板 | `where: { site: st_platform, floor: deck }`（外海平台 甲板） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1954 | 成功：移動到遊艇碼頭；失敗：落海，生命 −6，移動到遊艇碼頭的海灘。 | 成功：`move { block: b_glass_shore_marina }`；失敗：落海，生命 −6，`move { block: b_glass_shore_marina }`（遊艇碼頭的海灘）。 | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示）；遊艇碼頭 `b_glass_shore_marina`（SITES 7.2 節） |
| EVENTS_CITY.md:1959 | 要地・外海平台，泵艙 | `where: { site: st_platform, floor: pump }`（外海平台 泵艙） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1963 | 成功：素材一段、 | 成功：素材一段（罪證：黑泉的貨單）、 | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:1968 | 要地・精煉廠，發酵槽區 | `where: { site: st_refinery, floor: ferm }`（精煉廠 發酵槽區） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1973 | 戴上面罩（需要：防毒面罩）：沒事。 | 戴上面罩（`need: has_item { id: wear_half_gas_mask }`）：沒事。 | BL11／BL8：「需要：防毒面罩」寫成條件 has_item，物品對到 ITEMS 的「濾毒半罩」（近似） |
| EVENTS_CITY.md:1977 | 要地・精煉廠，大門 | `where: { site: st_refinery, floor: gate }`（精煉廠 大門） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1983 | 拒絕：記憶一則。 | 拒絕：`memory { text: '精煉廠大門口的契約工求你帶她走，你拒絕了。' }`。 | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:1986 | 要地・精煉廠，蒸餾塔 | `where: { site: st_refinery, floor: still }`（精煉廠 蒸餾塔） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:1995 | 要地・星旗前進基地，圍牆 | `where: { site: st_starbase, floor: wall }`（星旗前進基地 圍牆） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:2000 | 成功：移動到跑道與機庫； | 成功：`move { site: st_starbase, floor: hangar }`； | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:2004 | 要地・星旗前進基地，營區 | `where: { site: st_starbase, floor: camp }`（星旗前進基地 營區） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:2008 | 成功：素材一段、 | 成功：素材一段（日常：畫報牆上黛比的照片）、 | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:2009 | 成功：物品「黛比的舊照片」（交給她時親密度 +5）； | 成功：旗標 `star:debbie_old_photo`（拿到黛比的舊照片；交給她的事件讀這個旗標，親密度 +5）； | 近似：照片 ITEMS 沒有，改成旗標（照片只是給黛比的信物） |
| EVENTS_CITY.md:2010 | 看一眼就走：記憶一則。 | 看一眼就走：`memory { text: '星旗營區的畫報牆上有一張黛比年輕時的照片。' }`。 | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:2013 | 要地・星旗前進基地，營區 | `where: { site: st_starbase, floor: camp }`（星旗前進基地 營區） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:2013 | ；requires 以傭兵招募的身分進來。 | ；requires 旗標 `site:star:enlisted`（以傭兵招募的身分進來）。 | BL11：「以傭兵招募的身分進來」寫成入口的旗標（SITES 8.2 節：傭兵招募 `site:star:enlisted`） |
| EVENTS_CITY.md:2018 | 成功：現金 C$600（簽約金）、旗標同上； | 成功：現金 C$600（簽約金）、旗標 `site:star:recruit_cover`； | 寫法：「旗標同上」寫出旗標名 |
| EVENTS_CITY.md:2019 | （移動到機甲墳場） | （`move { block: b_rustbelt_mech_graveyard }`） | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:2022 | 要地・廢棄資料中心，核心 | `where: { site: st_datacenter, floor: core }`（廢棄資料中心 核心） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:2027 | 成功：物品「失落的資料」、沉溺 +1； | 成功：旗標 `dc:lost_data_2019`（失落的資料）、沉溺 +1； | 近似：「失落的資料」ITEMS 沒有，改成旗標 |
| EVENTS_CITY.md:2028 | 成功：記憶一則、旗標 `dc:imprint_told`； | 成功：`memory { text: '廢棄資料中心的印記以為現在是 2019 年，你告訴他現在是哪一年。' }`、旗標 `dc:imprint_told`； | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:2029 | 成功：物品「印記（2019）」，之後可能長出一件事件（他想回家）； | 成功：旗標 `dc:imprint_2019_copied`（拷走了印記，之後的事件「他想回家」讀這個旗標）； | 近似：印記 ITEMS 沒有，改成旗標 |
| EVENTS_CITY.md:2032 | 要地・廢棄資料中心，冷卻井 | `where: { site: st_datacenter, floor: cooling }`（廢棄資料中心 冷卻井） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:2036 | 失敗：生命 −6，移動到核心層的入口。 | 失敗：生命 −6，`move { site: st_datacenter, floor: core }`（核心層的入口）。 | 寫法：移動寫成 `move`（街區寫 block；要地寫 site、floor，EVENTS 2.4 的指示） |
| EVENTS_CITY.md:2041 | 要地・廢棄資料中心，機櫃廳 | `where: { site: st_datacenter, floor: racks }`（廢棄資料中心 機櫃廳） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:2050 | 要地・聖堂，伺服器之牆 | `where: { site: st_cathedral, floor: wall }`（聖堂 伺服器之牆） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:2057 | 成功：物品「構裝（III 級，舊網製）」 | 成功：`item { id: cs_static_3, qty: 1 }`（舊網製的構裝，III 級） | 近似：「III 級舊網製構裝」對到既有的 III 級構裝「靜電」 |
| EVENTS_CITY.md:2060 | 要地・聖堂，門前室 | `where: { site: st_cathedral, floor: ante }`（聖堂 門前室） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:2064 | 成功：記憶一則、旗標 `sanct:echo_spoke`； | 成功：`memory { text: '回聲在聖堂門前室替一個不在了的人說了一句話。' }`、旗標 `sanct:echo_spoke`； | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:2069 | 要地・聖堂，前廊 | `where: { site: st_cathedral, floor: porch }`（聖堂 前廊） | BL3：要地的地點寫成觸發點 `enter_floor` 帶的 where（`site`、`floor`＝LAYOUTS 的樓層 id；SITES enter.ts 的 where 形狀） |
| EVENTS_CITY.md:2074 | when `always`、gate `ai`、nature `mutual`、role `guest`、goal `none`、circles `[["$pc","$a"]]`（$b 在場時 `[["$pc","$a","$b"]]`） | when always、gate ai、nature mutual、role guest、goal none、circles [[$pc, $a]]（$b 在場時 [[$pc,$a,$b]]） | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2076 | 遞給她一劑冷卻劑（需要：冷卻劑）：$a 的親密度 +3 | `item { id: it_coolant_1, qty: −1 }`、 | BL11／BL8：「需要：冷卻劑」寫成條件 has_item（冷卻劑 I）；遞出去的那一劑寫成物品 −1；再改：寫法：物品寫成 id |
| EVENTS_CITY.md:2084 | 港灣；登入；requires 任一勢力的敵對值 40 以上。 | `login`（登入時落在港灣的房間）；`requires: hostility { key: any, min: 40 }`。 | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5）；BL11：requires 改成條件種類的寫法（EVENTS 2.2；轉換器還不讀 `requires:` 的寫法，見 BM1） |
| EVENTS_CITY.md:2088 | 失敗：只查到一個用過即丟的橋 ID。 | 失敗：只查到一個用過即丟的代號。 | 寫法：敘述裡的英文縮寫「ID」改成中文（轉換器把它當成讀不懂的效果）；再改：寫法：敘述避開效果詞與數字（轉換器把它們當成讀不懂的效果） |
| EVENTS_CITY.md:2089 | 換一把好鎖（帳戶 −C$200）：旗標 | 換一把好鎖（`need: money { wallet: cred, min: 200 }`）：帳戶 −C$200、旗標 | 寫法：選項的花費（帳戶）寫成 need（money）加結果的帳戶 −N（轉換器只認「付現金」） |
| EVENTS_CITY.md:2093 | 港灣；登入；夜或深夜；cast `$a` 是在內海認識、親密度 30 以上的人。 | `login`（港灣；$a 是在內海認識、親密度 30 以上的人：登場角色的挑法，見 BM8）；夜或深夜。 | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5）；cast 的挑法併進括號 |
| EVENTS_CITY.md:2098 | when `success`、gate `ai`、nature `mutual`、role `guest`、goal `none`、circles `[["$pc","$a"]]` | when success、gate ai、nature mutual、role guest、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2104 | 港灣；登入；requires 街頭信譽「熟面孔」以上。 | `login`（港灣）；`requires: rep { key: _, min: 15 }`（街頭信譽「熟面孔」以上）。 | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5）；BL11：requires 改成條件種類的寫法（EVENTS 2.2；轉換器還不讀 `requires:` 的寫法，見 BM1）；熟面孔的門檻是 15（CORE_RULES 第 8 節） |
| EVENTS_CITY.md:2108 | 去她的房間：委託（那位中間人，照你的信譽）。 | 去她的房間：`start_commission { why: 中間人在港灣的房間指名給你 }`（那位中間人，照你的信譽）。 | 寫法：「委託」寫成 start_commission |
| EVENTS_CITY.md:2109 | 成功：委託，並揭開一項未知；失敗：時間到了，卡片作廢。 | 成功：`start_commission { why: 先打聽過風聲的委託 }`，並揭開一項未知（`scout_reveal {}`）；失敗：卡片過期作廢。 | 寫法：「委託」寫成 start_commission，「揭開一項未知」寫成 scout_reveal（EVENTS 2.4）；「時間到了」不是時間效果，改字 |
| EVENTS_CITY.md:2113 | 大街，牆報廣場；`enter_floor`。 | `login`（大街的牆報廣場）。 | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5） |
| EVENTS_CITY.md:2117 | 接下這張懸賞單（委託，小型）。 | 接下這張懸賞單：`start_commission { why: 大街牆報廣場的懸賞單 }`。 | 寫法：「委託」寫成 start_commission |
| EVENTS_CITY.md:2118 | 成功：帳戶 C$50～150（照區的等級）； | 成功：帳戶 C$100（照區的等級抓中間值）； | 近似：範圍 C$50～150 改成固定值 C$100（效果不收範圍） |
| EVENTS_CITY.md:2122 | 大街；`enter_floor`；requires 沉溺 60 以上，或貞網局敵對值 20 以上。 | `login`（大街）；requires 沉溺 60 以上，或貞網局敵對值 20 以上。 | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5）（沉溺的條件等 M7-engine-G 的 sink_range，這裡不改） |
| EVENTS_CITY.md:2127 | 失敗：貞網局敵對值 +5，你被踢出大街（登出）。 | 失敗：貞網局敵對值 +5，你被踢出大街（`net_logout {}`）。 | 寫法：「登出」寫成 net_logout |
| EVENTS_CITY.md:2131 | 大街，SKIN 店；`enter_floor`。 | `login`（大街的 SKIN 店）。 | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5） |
| EVENTS_CITY.md:2135 | 原價買（帳戶 −C$420）：物品 SKIN「櫻便服・街角聯名」（櫻町系，風格值 3，[ITEMS](../gear/ITEMS.md) 11.8 節）。 | `item { id: skin_sakura_casual_corner_collab, qty: 1 }`（SKIN「櫻便服・街角聯名」，櫻町系，ITEMS 的 SKIN 表）。 | 寫法：選項的花費（帳戶）寫成 need（money）加結果的帳戶 −N（轉換器只認「付現金」）；物品名照 SKIN 表的名字寫（「SKIN」移到括號）；再改：BL8：SKIN 寫成 id（`skin_sakura_casual_corner_collab`） |
| EVENTS_CITY.md:2136 | 成功：帳戶 −C$260，同一件； | 成功：帳戶 −C$260、`item { id: skin_sakura_casual_corner_collab, qty: 1 }`； | 寫法：「同一件」寫出物品 |
| EVENTS_CITY.md:2140 | 大街，銀行；登入；requires 欠繳第 3 週以上，或伊甸園的債。 | `requires: bill_overdue { min: 1 }`（原本「欠繳第 3 週以上，或伊甸園的債」；條件 bill_overdue 只看有沒有欠繳的項目，看不到第幾週） | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5）；BL11：requires 改成條件種類的寫法（EVENTS 2.2；轉換器還不讀 `requires:` 的寫法，見 BM1）；「或伊甸園的債」併進同一個條件（帳單規則：欠到第 3 週轉成伊甸園的債）；再改：近似：條件 bill_overdue 只有「至少幾項」，沒有週數；改成「有欠繳」（範圍變寬，BL11） |
| EVENTS_CITY.md:2144 | 成功：寬限 3 天； | （房租延後三天） | BL8：寬限補上是哪一項欠款（房租 rent，DOWNTIME 5 節）；再改：寫法：敘述避開效果詞與數字（轉換器把它們當成讀不懂的效果） |
| EVENTS_CITY.md:2145 | 成功：帳戶轉成現金晶片，金額不變； | 成功：凍結之前把存款提出來（旗標 `bank:moved_to_cash`）； | 近似：「帳戶轉現金」沒有效果可寫，改成旗標（敘述交給 AI）；再改：寫法：敘述避開效果詞與數字（轉換器把它們當成讀不懂的效果） |
| EVENTS_CITY.md:2149 | 樂園島，迷宮館；`enter_floor`（每一層開始時）。 | `enter_floor`（每一層開始時）；`where: { region: maze }`（樂園島的迷宮館）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）（迷宮館的 region 是 maze） |
| EVENTS_CITY.md:2158 | 樂園島，競技場；`enter_floor`。 | `login`（樂園島的競技場）。 | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5） |
| EVENTS_CITY.md:2163 | 買賭徒的內幕（帳戶 −C$100，不檢定）： | 買賭徒的內幕（`need: money { wallet: cred, min: 100 }`，不檢定）：帳戶 −C$100， | 寫法：選項的花費（帳戶）寫成 need（money）加結果的帳戶 −N（轉換器只認「付現金」） |
| EVENTS_CITY.md:2167 | 樂園島，感官擂台・線上；`enter_floor`；requires 任一區的豔名 30 以上，或耐受 40 以上。 | `login`（樂園島的感官擂台・線上）；`requires: any [ fame { key: any, min: 30 }, bridge { param: tolerance, min: 40 } ]`（任一區的豔名 30 以上，或耐受 40 以上）。 | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5）；BL11：requires 改成條件種類的寫法（EVENTS 2.2；轉換器還不讀 `requires:` 的寫法，見 BM1）（耐受是橋參數 tolerance） |
| EVENTS_CITY.md:2171 | 大成功：帳戶 C$360、素材一段； | 大成功：帳戶 C$360、素材一段（私密：感官擂台的實況）； | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:2172 | when `always`、gate `ai`、nature `work`、role `worker`、goal `none`、circles `[["$pc","$a"]]` | when always、gate ai、nature work、role worker、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2178 | 樂園島，主題館（溫泉）；`enter_floor`； | `login`（樂園島的主題館・溫泉）； | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5） |
| EVENTS_CITY.md:2183 | when `success`、gate `ai`、nature `mutual`、role `guest`、goal `none`、circles `[["$pc","$a"]]` | when success、gate ai、nature mutual、role guest、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2184 | 失敗：對方察覺，登出了。 | 失敗：對方察覺，先一步斷線離開。 | 寫法：「登出了」是對方的敘述，不是主角登出；改字避開效果詞 |
| EVENTS_CITY.md:2189 | 樂園島，演唱會場；`enter_floor`；requires 旗標 `mio:live_tonight`，或週日。 | `login`（樂園島的演唱會場）；`requires: any [ flag { key: mio:live_tonight }, time { weekday: [6] } ]`（旗標 `mio:live_tonight`，或週日）。 | BL3：觸發點照 EVENTS 4.1 的對照表：港灣、大街、樂園島（迷宮館以外）的事在 `login` 擲（近似：引擎的公開區沒有可以走的位置，只有登入這一個觸發點，見 BM5）；BL11：requires 改成條件種類的寫法（EVENTS 2.2；轉換器還不讀 `requires:` 的寫法，見 BM1） |
| EVENTS_CITY.md:2193 | 成功：素材一段、感載 +10、偶像的人氣 +2（如果主角是偶像）； | 成功：素材一段（名人：澪的萬人同步）、感載 +10、`popularity { key: $pc, amount: 2 }`（主角是偶像時才有人氣，不是偶像時沒有作用）； | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得）；人氣寫成 popularity（主角） |
| EVENTS_CITY.md:2198 | 樂園島，迷宮館的第 4 層以下；`enter_floor`。 | `enter_floor`；`where: { region: maze }`（樂園島的迷宮館，原本「第 4 層以下」）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；近似：「第 4 層以下」沒有 where 的鍵（netrun 的 layer 是層名），改成整座迷宮館 |
| EVENTS_CITY.md:2204 | 不管他：記憶一則。 | 不管他：`memory { text: '迷宮館深層有個出不去的人，你沒有管他。' }`。 | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:2207 | 企業環礁，某家的前台；`enter_floor`；requires 那家企業的敵對值 20 以上。 | `enter_floor`；`where: { face: net, fixed: true }`（企業環礁的固定子網，某家的前台）；`requires: hostility { key: $faction, min: 20 }`。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）（環礁照本節開頭：固定子網 fixed: true）；BL11：requires 改成條件種類的寫法（EVENTS 2.2；轉換器還不讀 `requires:` 的寫法，見 BM1） |
| EVENTS_CITY.md:2211 | 失敗：那家企業的敵對值 +3。 | 失敗：`hostility { key: $faction, amount: 3 }`。 | BL6：「那家企業」寫成觸發點帶的 `$faction`（本節開頭的約定） |
| EVENTS_CITY.md:2213 | 拔線：那家企業的敵對值 +2。 | 拔線：`hostility { key: $faction, amount: 2 }`。 | BL6：「那家企業」寫成觸發點帶的 `$faction`（本節開頭的約定） |
| EVENTS_CITY.md:2216 | 企業環礁的固定子網，員工區；`enter_floor`（原 `open`，網內的 `open` 沒有人發，AUDIT-events E31 改成 `enter_floor`，netrun 會發；`where` 照原文）。資料的 `where` 是 `{ face: net, fixed: true }`： | `enter_floor`（原本是 open，網內沒有人發，AUDIT-events E31 改成 enter_floor）；`where: { face: net, fixed: true }`（企業環礁的固定子網，員工區）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；觸發點的括號裡不放反引號 |
| EVENTS_CITY.md:2220 | 成功：物品「員工憑證（一次）」、那家企業的敵對值 +1；失敗：那家企業的敵對值 +2。 | 成功：`item { id: acc_pass_ring, qty: 1 }`（員工憑證，一次）、`hostility { key: $faction, amount: 1 }`；失敗：`hostility { key: $faction, amount: 2 }`。 | 近似：員工憑證 ITEMS 沒有，用最接近的「通行戒」；BL6：「那家企業」寫成觸發點帶的 `$faction`（本節開頭的約定） |
| EVENTS_CITY.md:2221 | 成功：一則情報（同一個子網裡還有別的入侵者）；失敗：那家企業的敵對值 +1。 | 成功：`memory { text: '同一個子網裡還有別的入侵者，五分鐘前來過。' }`；失敗：`hostility { key: $faction, amount: 1 }`。 | 照原文「資料」一列：那則情報寫成一則記憶；BL6：「那家企業」寫成觸發點帶的 `$faction`（本節開頭的約定） |
| EVENTS_CITY.md:2223 |   - 資料：那則情報寫成一則記憶；已有 `where`。⚠ 資料缺：物品「員工憑證（一次）」（成功時只有敵對值；M6 收尾不新增物品）。 | - **資料**：那則情報寫成一則記憶；已有 where。員工憑證用「通行戒」近似（DOC-EV1）。 | 寫法：「資料」說明從選項條列拿出來另成一欄（轉換器把它算成第 5 個選項）；物品的缺口已用近似補上 |
| EVENTS_CITY.md:2224 |   - （AUDIT-events E31：原本的「netrun 不發 `open` 觸發點」已用 `enter_floor` 解決，netrun 會發。） | - **備註**：AUDIT-events E31：原本的「netrun 不發 open 觸發點」已用 enter_floor 解決，netrun 會發。 | 寫法：「資料」說明從選項條列拿出來另成一欄（轉換器把它算成第 5 個選項） |
| EVENTS_CITY.md:2227 | 企業環礁的固定子網，任一層；`enter_floor`。 | `enter_floor`；`where: { face: net, fixed: true }`（企業環礁的固定子網，任一層）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表） |
| EVENTS_CITY.md:2234 |   - 資料：已有 `where: { face: net, fixed: true }`（只在網內固定子網）； | - **資料**：已有 where（只在網內固定子網）； | 寫法：「資料」說明從選項條列拿出來另成一欄（轉換器把它算成第 5 個選項） |
| EVENTS_CITY.md:2237 | 企業環礁的固定子網，員工區以下；`enter_floor`。 | `enter_floor`；`where: { face: net, fixed: true }`（企業環礁的固定子網，員工區以下）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；近似：「員工區以下」沒有層的鍵，改成整個固定子網 |
| EVENTS_CITY.md:2241 | 失敗：餘韻 +1、那家企業的敵對值 +2。 | 失敗：餘韻 +1、`hostility { key: $faction, amount: 2 }`。 | BL6：「那家企業」寫成觸發點帶的 `$faction`（本節開頭的約定） |
| EVENTS_CITY.md:2242 | 成功：移動到下一層； | 成功：`net_descend {}`（往下一層）； | 寫法：「移動到下一層」寫成 net_descend（照「資料」一列） |
| EVENTS_CITY.md:2244 |   - 資料：已有 `where`（只在網內固定子網）； | - **資料**：已有 where（只在網內固定子網）； | 寫法：「資料」說明從選項條列拿出來另成一欄（轉換器把它算成第 5 個選項） |
| EVENTS_CITY.md:2247 | 企業環礁的固定子網，管理區以下；`enter_floor`（原 `open`，AUDIT-events E31；`where` 照原文）。 | `enter_floor`（原本是 open，AUDIT-events E31）；`where: { face: net, fixed: true }`（企業環礁的固定子網，管理區以下）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；近似：「管理區以下」改成整個固定子網 |
| EVENTS_CITY.md:2251 | 成功：素材一段、那家企業的敵對值 +2； | 成功：素材一段（醜聞：檔案庫裡多出來的資料夾）、`hostility { key: $faction, amount: 2 }`； | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得）（照「資料」一列：醜聞類）；BL6：「那家企業」寫成觸發點帶的 `$faction`（本節開頭的約定） |
| EVENTS_CITY.md:2252 | 成功：一則情報；失敗：那家企業的敵對值 +1。 | 成功：`memory { text: '你只看了縮圖，認出資料夾裡的幾張臉。' }`；失敗：`hostility { key: $faction, amount: 1 }`。 | 照「資料」一列：只看縮圖給一則記憶；BL6：「那家企業」寫成觸發點帶的 `$faction`（本節開頭的約定） |
| EVENTS_CITY.md:2254 |   - 資料：「一起下載」成功給一段素材（醜聞類）；「只看縮圖」成功給一則記憶；已有 `where`（只在網內固定子網）。 | - **資料**：「一起下載」成功給一段醜聞類素材；「只看縮圖」成功給一則記憶；已有 where（只在網內固定子網）。 | 寫法：「資料」說明從選項條列拿出來另成一欄（轉換器把它算成第 5 個選項） |
| EVENTS_CITY.md:2255 |   - （AUDIT-events E31：已改成 `enter_floor`，netrun 會發。） | - **備註**：AUDIT-events E31：已改成 enter_floor，netrun 會發。 | 寫法：「資料」說明從選項條列拿出來另成一欄（轉換器把它算成第 5 個選項） |
| EVENTS_CITY.md:2258 | 沉船帶；`enter_floor`。 | `enter_floor`；`where: { face: net, region: wreck }`（沉船帶）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表） |
| EVENTS_CITY.md:2262 | 聽她說完：沉溺 +1、物品「失落的資料」。 | 聽她說完：沉溺 +1、旗標 `wreck:lost_data`（失落的資料）。 | 近似：「失落的資料」ITEMS 沒有，改成旗標 |
| EVENTS_CITY.md:2263 | 成功：物品「印記」，之後可能長出一件事件（她想回家）； | 成功：旗標 `wreck:imprint_taken`（帶走了印記；之後的事件「她想回家」讀這個旗標）； | 近似：印記 ITEMS 沒有，改成旗標 |
| EVENTS_CITY.md:2264 | 刪掉她：記憶一則。 | 刪掉她：`memory { text: '沉船帶裡有個會說話的印記，你刪掉了她。' }`。 | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫 |
| EVENTS_CITY.md:2267 | 沉船帶的深處，貼著牆的船；`enter_floor`。 | `enter_floor`；`where: { face: net, region: wreck }`（沉船帶的深處，貼著牆的船）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；近似：「深處、貼著牆」沒有 where 的鍵，改成整個沉船帶 |
| EVENTS_CITY.md:2271 | 立刻脫離（介面 DC 16，或定力 DC 16）：成功：沒事；失敗：感載 +30、沉溺 +3。（資料寫成兩個選項：介面、定力各一。） | 立刻脫離（介面 DC 16）：成功：沒事；失敗：感載 +30、沉溺 +3、`wreck_vortex {}`。 | 近似：一個選項只能一個檢定，保留介面；定力那一路併掉（選項最多 4 個，照資料拆成兩個會變 5 個）；補上「資料」一列寫的 wreck_vortex |
| EVENTS_CITY.md:2272 | 硬撐著把它撈起來：感載 +30、沉溺 +3、物品「快感漩渦的碎片」（危險的構裝零件）。 | 硬撐著把它撈起來：感載 +30、沉溺 +3、`item { id: it_script_eraser_4, qty: 1 }`（快感漩渦的碎片，暫以「本子橡皮擦 IV」代替）、`wreck_vortex {}`。 | 照「資料」一列：碎片暫以 it_script_eraser_4 代替；補 wreck_vortex |
| EVENTS_CITY.md:2273 | 零、澄、潘妮、燈是有潛網者職能的夥伴）：沒事，物品同上。 | 零、澄、潘妮、燈是有潛網者職能的夥伴）：`item { id: it_script_eraser_4, qty: 1 }`、`wreck_vortex {}`。 | 寫法：「物品同上」寫出物品；補 wreck_vortex |
| EVENTS_CITY.md:2274 |   - 資料：失敗、硬撐、隔開都帶效果 `wreck_vortex` | - **資料**：失敗、硬撐、隔開都帶效果 wreck_vortex | 寫法：「資料」說明從選項條列拿出來另成一欄（轉換器把它算成選項） |
| EVENTS_CITY.md:2277 | 沉船帶；`enter_floor`。 | `enter_floor`；`where: { face: net, region: wreck }`（沉船帶）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表） |
| EVENTS_CITY.md:2281 | 聽懂它（需要：沉溺 40 以上）：一則情報（這艘船裡的寶在哪）、沉溺 +1。 | 聽懂它（需要沉溺 40 以上）：一則情報（這艘船裡的寶在哪）、沉溺 +1。 | 寫法：拿掉冒號（沉溺的範圍條件等 M7-engine-G 的 sink_range） |
| EVENTS_CITY.md:2286 | 沉船帶；`enter_floor`。 | `enter_floor`；`where: { face: net, region: wreck }`（沉船帶）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表） |
| EVENTS_CITY.md:2290 | 成功：物品（一件構裝，照區的等級）、名冊候選（$a）；失敗：他們拿走大的那一半，你拿到一件 I 級構裝。 | 成功：`item { id: cs_probe_2, qty: 1 }`（一件構裝，沉船帶取 II 級）、名冊候選（$a）；失敗：他們拿走大的那一半，`item { id: cs_probe_1, qty: 1 }`（I 級構裝）。 | 近似：「一件構裝，照區的等級」固定成既有構裝「探針」（II 級；失敗 I 級） |
| EVENTS_CITY.md:2295 | 沉船帶的深處；`enter_floor`。 | `enter_floor`；`where: { face: net, region: wreck }`（沉船帶的深處）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；近似：「深處」改成整個沉船帶 |
| EVENTS_CITY.md:2300 | 成功：登出； | 成功：`net_logout {}`； | 寫法：「登出」寫成 net_logout |
| EVENTS_CITY.md:2304 | 沉船帶；`enter_floor`（原 `open`，AUDIT-events E31；`where` 照原文）。 | `enter_floor`（原本是 open，AUDIT-events E31）；`where: { face: net, region: wreck }`（沉船帶）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表） |
| EVENTS_CITY.md:2308 | 大成功：物品「舊網構裝」（照區的等級）；成功：同上；失敗：同上，另外惡意韌體一個（潛伏期）；大失敗：只有惡意韌體。 | 大成功：`item { id: cs_static_2, qty: 1 }`（舊網構裝，沉船帶取 II 級）；成功：`item { id: cs_static_2, qty: 1 }`；失敗：`item { id: cs_static_2, qty: 1 }`，另外惡意韌體一個（潛伏期）；大失敗：只有惡意韌體。 | 近似：「舊網構裝」固定成既有構裝「靜電」II 級；「同上」寫出來 |
| EVENTS_CITY.md:2313 | 暗礁，蚌殼市；`enter_floor`。 | `enter_floor`；`where: { face: net, region: reef }`（暗礁的蚌殼市）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；近似：「蚌殼市」沒有 where 的鍵，改成整個暗礁 |
| EVENTS_CITY.md:2317 | 買下那張管理區的憑證（帳戶 −C$1,200）：物品「管理區憑證（一次）」。 | 買下那張管理區的憑證（`need: money { wallet: cred, min: 1200 }`）：帳戶 −C$1200、`item { id: acc_pass_ring, qty: 1 }`（管理區憑證，一次）。 | 寫法：選項的花費（帳戶）寫成 need（money）加結果的帳戶 −N（轉換器只認「付現金」）；近似：憑證 ITEMS 沒有，用「通行戒」 |
| EVENTS_CITY.md:2318 | 失敗：買到假貨，帳戶 −C$1,200。 | 失敗：買到假貨，帳戶 −C$1200。 | 寫法：數字不加千分位逗號 |
| EVENTS_CITY.md:2322 | 暗礁，會搬家的節點；`enter_floor`。 | `enter_floor`；`where: { face: net, region: reef }`（暗礁，會搬家的節點）。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；近似：改成整個暗礁 |
| EVENTS_CITY.md:2331 | 暗礁，同人伺服器；`enter_floor`；夜，或週六 ×2。 | `enter_floor`；`where: { face: net, region: reef }`（暗礁的同人伺服器）；夜。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；「週六 ×2」是權重加成，移到類型一行（BL12） |
| EVENTS_CITY.md:2335 | 排隊買午夜印刷的新作（帳戶 −C$300）：物品「同人構裝」（有怪癖）、同人眾好感 +1。 | 排隊買午夜印刷的新作（`need: money { wallet: cred, min: 300 }`）：帳戶 −C$300、`item { id: part_soft_wall_club_quirk, qty: 1 }`（同人構裝，有怪癖）、同人眾好感 +1。 | 寫法：選項的花費（帳戶）寫成 need（money）加結果的帳戶 −N（轉換器只認「付現金」）；近似：「同人構裝」對到同人件「軟體「壁社團的怪癖」」 |
| EVENTS_CITY.md:2340 | 暗礁，無照擂台；`enter_floor`；夜或深夜。 | `enter_floor`；`where: { face: net, region: reef }`（暗礁的無照擂台）；夜或深夜。 | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表） |
| EVENTS_CITY.md:2344 | 成功：帳戶 C$360、信譽 +1；失敗：感載 +20、餘韻 +1，連到 `nt_reef_ring_loss`（`chain`）。 | 成功：帳戶 C$360、街頭信譽 +1；失敗：感載 +20、餘韻 +1、`event_seed { id: nt_reef_ring_loss }`（接著發生「輸的人今晚怎麼過」）。 | 寫法：「信譽」寫成「街頭信譽」；近似：連鎖寫成 event_seed（下一次觸發點直接放行那一件） |
| EVENTS_CITY.md:2345 | when `success`、gate `ai`、nature `mutual`、role `none`、goal `none`、circles `[["$pc","$a"]]` | when success、gate ai、nature mutual、role none、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2351 | 暗礁，無照擂台；只由 `nt_reef_ring` 帶出（`chain`），不自己抽。 | `enter_floor`；`where: { face: net, region: reef }`（暗礁的無照擂台）；`requires: flag { key: never }`（只由 nt_reef_ring 的 event_seed 帶出，不自己抽：event_seed 照查 requires，見 BM6）。 | BL3：補觸發點；連鎖的寫法見 BM6（event_seed 放行時 requires 照查，這裡的擋法要總指揮定） |
| EVENTS_CITY.md:2352 | ；權重 —； | ；權重 1； | 寫法：「權重 —」改成 1（只由連鎖帶出，權重不影響） |
| EVENTS_CITY.md:2355 | 素材一段（被別人拍走的，旗標 `footage:leaked`）。 | 素材一段（私密：被別人拍走的）、旗標 `footage:leaked`。 | BL8：素材補類型（footage 的 type 必填；括號裡的類型字轉換器認得） |
| EVENTS_CITY.md:2356 | when `always`、gate `ai`、nature `forced`、role `none`、goal `none`、circles `[["$pc","$a"]]` | when always、gate ai、nature forced、role none、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2357 | 成功：登出，信譽 −1； | 成功：`net_logout {}`、街頭信譽 −1； | 寫法：「登出」寫成 net_logout、「信譽」寫成「街頭信譽」 |
| EVENTS_CITY.md:2358 | 拿錢贖（帳戶 −C$500）：沒事，信譽 −1。 | 拿錢贖（`need: money { wallet: cred, min: 500 }`）：帳戶 −C$500、街頭信譽 −1。 | 寫法：選項的花費（帳戶）寫成 need（money）加結果的帳戶 −N（轉換器只認「付現金」） |
| EVENTS_CITY.md:2362 | 沉船帶最深處，粉牆前；`enter_floor`； | `enter_floor`；`where: { face: net, region: wreck }`（沉船帶最深處，粉牆前）； | BL3：網內的地點寫成 `enter_floor` 帶的 where（netrun：face、region；EVENTS 4.1 對照表）；近似：「最深處」改成整個沉船帶 |
| EVENTS_CITY.md:2366 | 順著它回頭：移動到沉船帶，沒事。 | 順著它回頭：往回漂（沒事）。 | 近似：「移動到沉船帶」人已經在沉船帶，沒有可寫的移動；改成敘述 |
| EVENTS_CITY.md:2367 | 成功：記憶一則、旗標 `wall:touched`；失敗：沉溺 +2、移動到港灣，醒來時不記得為什麼想過去。 | 成功：`memory { text: '你在粉牆前硬撐著再往前一步，碰到了牆。' }`、旗標 `wall:touched`；失敗：沉溺 +2、`net_logout {}`（被彈回港灣），醒來時不記得為什麼想過去。 | BL8：記憶補一句內容（memory 的 text 必填），照這個選項的情境寫；近似：「移動到港灣」寫成 net_logout |
| EVENTS_CITY.md:2371 | 深海；`enter_floor`； | `deep_sea`；`where: { face: net, region: deep }`（深海）； | BL3：深海的觸發點是 `deep_sea`（EVENTS 3.1；where 帶 region deep） |
| EVENTS_CITY.md:2375 | 成功：登出； | 成功：`net_logout {}`； | 寫法：「登出」寫成 net_logout |
| EVENTS_CITY.md:2377 | 叫帶你潛的人拉你出去（需要：同行的隊友）：登出，那個人的感載 +10。 | 叫帶你潛的人拉你出去（`need: any [夥伴列]`、`show_locked: false`）：`net_logout {}`，那個人的感載 +10。 | BL11：「同行的隊友」照本節開頭的隊伍寫法寫成夥伴列；登出寫成 net_logout |
| EVENTS_CITY.md:2380 | 深海，群落之間的路；`enter_floor`；requires 已經過過牆。 | `deep_sea`；`where: { face: net, region: deep }`（深海，群落之間的路）；requires 旗標 `wall:crossed`（已經過過牆）。 | BL3：深海的觸發點是 deep_sea；BL11：「已經過過牆」寫成旗標（旗標名見 BM7） |
| EVENTS_CITY.md:2384 | 成功 `item` 攤上的一樣東西、`sink +1` | 成功：旗標 `deep:trader_item`（攤上的一樣東西，交給 AI 敘述）、`sink +1` | 近似：`item` 沒寫是哪一樣（攤上的東西不固定），改成旗標 |
| EVENTS_CITY.md:2390 | 渡口的攤子（標記 `colony_stall`，CYBERSPACE 8.6 節）；觸發點 `colony_stall`，範圍 `rogue_ai`。改寫自 `nt_deep_trader`。 | `colony_stall`（渡口的攤子，CYBERSPACE 8.6 節；範圍 rogue_ai，改寫自 nt_deep_trader）。 | 寫法：觸發點獨立一段（說明併進括號）；範圍 rogue_ai 轉換器讀不到，見 BM2 |
| EVENTS_CITY.md:2399 | 深海；觸發點 `deep_sea`（海況「有流竄 AI 路過」；資料 `where.passing_ai: true`，與 CYBERSPACE 8.6 節一致）。 | `deep_sea`（海況「有流竄 AI 路過」，CYBERSPACE 8.6 節）；`where: { face: net, region: deep, passing_ai: true }`。 | 寫法：觸發點獨立一段，where 寫成物件 |
| EVENTS_CITY.md:2410 | 自己的據點；週一結算之後；requires 欠繳第 2 週以上（必定觸發一件，這件或 `hm_door_collector_offer`） | `weekly`（週一結算之後，自己的據點）；`where: { debt: true }`（欠繳第二週以上；必定觸發一件，這件或討債提議那一件） | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號；where debt 就是欠繳兩週以上（weekly 的 where） |
| EVENTS_CITY.md:2415 | 成功：寬限 3 天；大成功：寬限 7 天 | 成功：`grace { item: rent, days: 3 }`；大成功：`grace { item: rent, days: 7 }` | 補欄位：grace 的 item 必填；討債是房租那一項，寫 rent（近似：利息的債沒有分項 id） |
| EVENTS_CITY.md:2417 | 他守在門口 6 小時（時間） | 時間 +6 小時（他守在門口，你出不去） | 改寫法：時間寫成「時間 +N 小時」 |
| EVENTS_CITY.md:2421 | 自己的據點；週一結算之後；requires 欠繳第 2 週以上，債權人是胭脂堂或伊甸園。 | `weekly`（週一結算之後，自己的據點）；`where: { debt: true }`（欠繳第二週以上）；`requires: any [ contract { holder_kind: gang }, contract { holder_kind: eden } ]`（債權人是胭脂堂或伊甸園；近似：契約的持有方種類，見 BM9）。 | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2425 | 帳單 −（這週利息的一半）、寬限 7 天 | `grace { item: rent, days: 7 }`（這週利息算一半，交給結算；見 BM9） | 補欄位：grace 的 item 必填；討債是房租那一項，寫 rent（近似：利息的債沒有分項 id）；「利息減半」沒有效果種類，列 BM9 |
| EVENTS_CITY.md:2426 | when `always`、gate `ai`、nature `trade`、role `worker`、goal `please`、circles `[["$pc","$a"]]` | when always、gate ai、nature trade、role worker、goal please、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2427 | 成功：寬限 3 天 | 成功：`grace { item: rent, days: 3 }` | 補欄位：grace 的 item 必填；討債是房租那一項，寫 rent（近似：利息的債沒有分項 id） |
| EVENTS_CITY.md:2428 | 照 `hm_door_collector` 的選項結算（`chain`） | `chain { event: hm_door_collector }`（照討債那一件的選項結算） | 補欄位：chain 寫出接哪一件 |
| EVENTS_CITY.md:2432 | 自己的據點；週一結算之後；requires 欠繳第 4 週以上（債已經賣給伊甸園）。 | `weekly`（週一結算之後，自己的據點）；`where: { debt: true }`；`requires: bill_overdue { min: 4 }`（欠繳第四週以上，債已經賣給伊甸園；近似：bill_overdue 算的是欠的項數，週數見 BM9）。 | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2437 | 成功：寬限 7 天 | 成功：`grace { item: rent, days: 7 }` | 補欄位：grace 的 item 必填；討債是房租那一項，寫 rent（近似：利息的債沒有分項 id） |
| EVENTS_CITY.md:2447 | （現金晶片 −C$20） | （付現金晶片 C$20） | 改寫法：選項括號的花費寫成「付現金晶片 C$N」（轉換器認得的成本寫法） |
| EVENTS_CITY.md:2451 | 自己的據點；週一的上門擲中，或進家門；requires 某勢力的敵對值 60 以上，且據點曝光。 | `weekly`、`home`（週一的上門擲中，或進家門）；`requires: all [ hostility { key: any, min: 60 }, home_exposed {} ]`（某勢力的敵對值 60 以上，且據點曝光）。 | 補觸發點：週一的上門是 weekly，where 帶 visit（上門的勢力，效果用 $visit 指它） |
| EVENTS_CITY.md:2456 | 他們走了，那個勢力的敵對值 −3 | 他們走了，`hostility { key: $visit, amount: −3 }` | 改固定值：「那個勢力」→ $visit（週一上門的那個勢力；進家門觸發時換不到就略過） |
| EVENTS_CITY.md:2456 | 違禁品被沒收，那個勢力的敵對值 +3 | 違禁品被沒收，`hostility { key: $visit, amount: 3 }` | 改固定值：「那個勢力」→ $visit |
| EVENTS_CITY.md:2457 | （有監視器時一定成功；沒有時運動 DC 13） | （運動 DC 13；有監視器時一定成功） | 對齊檢定（BL9）：檢定寫在括號最前面，結果層級才對得上 |
| EVENTS_CITY.md:2461 | 自己的據點；`home`；requires 市警的敵對值 20 以上，或店面是沒有執照的診所。 | `home`（自己的據點）；`requires: any [ hostility { key: police, min: 20 }, has_shop { shop: clinic } ]`（市警的敵對值 20 以上，或店面是沒有執照的診所；近似：「沒有執照」沒有條件，見 BM9）。 | 改寫法：requires 白話→條件種類（轉換器還不讀 requires DSL，見 BM1） |
| EVENTS_CITY.md:2466 | （現金晶片 −C$100） | （付現金晶片 C$100） | 改寫法：選項括號的花費寫成「付現金晶片 C$N」（轉換器認得的成本寫法） |
| EVENTS_CITY.md:2470 | 自己的據點；週一的上門擲中；requires 某企業的敵對值 40 以上，或好感 60 以上且敵對值 40 以上。 | （刪除） | 補觸發點：週一的上門是 weekly，where 帶 visit（上門的勢力，效果用 $visit 指它）；「或好感 60 以上且敵對值 40 以上」是前一條的子集，合併；再改：刪除：visit 的值是勢力 id，不收 any；靠 requires 篩 |
| EVENTS_CITY.md:2474 | 委託（那家企業的抵帳委託：做完敵對值 −30，不給錢） | `start_commission {}`（那家企業的抵帳活：做完 `hostility { key: $visit, amount: −30 }`，不給錢） | 補引擎：「委託」寫成 start_commission；那家企業→$visit |
| EVENTS_CITY.md:2475 | 拒絕：那家企業的敵對值 +5 | 拒絕：`hostility { key: $visit, amount: 5 }` | 改固定值：「那家企業」→ $visit |
| EVENTS_CITY.md:2476 | 成功：素材一段（之後可以用在輿論戰）；失敗：他看到了，那家企業的敵對值 +5 | 成功：素材一段（醜聞，之後可以拿去輿論戰）；失敗：他看到了，`hostility { key: $visit, amount: 5 }` | 補欄位：素材類型（醜聞）；那家企業→$visit |
| EVENTS_CITY.md:2479 | 自己的據點；睡一覺醒來；requires 某勢力的敵對值 80 以上。 | `rest`（自己的據點睡一覺醒來）；`requires: hostility { key: any, min: 80 }`（某勢力的敵對值 80 以上）。 | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2489 | 自己的據點（一級以上）；進家門；requires 離開據點超過 24 小時。通知，不擋行動。 | `home`（自己的據點，一級以上；進家門）；`requires: all [ home_level { min: 1 }, not slept_within { hours: 24 } ]`（離開據點超過一天；近似：用「一天內沒在家睡過」代替「離開超過一天」）。通知，不擋行動。 | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2498 | requires 鄰里 0 以上 | 鄰里不差 | 改寫法：「鄰里 0 以上」→ 字典的「鄰里不差」 |
| EVENTS_CITY.md:2507 | 進家門、睡一覺醒來 | `home`、`rest`（進家門、睡一覺醒來） | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2511 | 成功：委託（小型，那一戶的主人被拆體客帶走了） | 成功：`start_commission {}`（小型；樓上那戶的主人被拆體客帶走了） | 補引擎：「委託」寫成 start_commission |
| EVENTS_CITY.md:2539 | 收下就好：委託（冠冕區，久我課長） | 收下就好：`start_commission { fixer: npc_kuga }`（冠冕區，久我課長） | 改固定值：委託人寫成久我課長的 id |
| EVENTS_CITY.md:2547 | 物品 −1、鄰里 +2 | `item { id: tool_medkit_1, qty: −1 }`、鄰里 +2 | 補欄位：物品寫出 id（醫療包；用急救凝膠時近似） |
| EVENTS_CITY.md:2557 | $a（女的那一位）的親密度 +3 | $a 的親密度 +3（$a 是女的那一位） | 改寫法：角色代號放前面 |
| EVENTS_CITY.md:2565 | （需要：獨立電源；機械 DC 13） | （機械 DC 13，需要：獨立電源） | 對齊檢定（BL9）：檢定與需要用逗號分開 |
| EVENTS_CITY.md:2570 | requires 沒有看門的 | `requires: not flag { key: home:guard }`（沒有看門的；旗標名見 BM9） | 改寫法：requires 白話→條件種類（轉換器還不讀 requires DSL，見 BM1）；再改：改固定值：看門不是店面，改旗標，不編新 id |
| EVENTS_CITY.md:2574 | 那個勢力的好感 +2 | `favor { key: $visit, amount: 2 }` | 改固定值：「那個勢力」→ $visit（換不到就略過） |
| EVENTS_CITY.md:2575 | 成功：帳單 +100、好感 +2 | 成功：帳單 +100、`favor { key: $visit, amount: 2 }` | 改固定值：補勢力 |
| EVENTS_CITY.md:2576 | 那個勢力的好感 −1 | `favor { key: $visit, amount: −1 }` | 改固定值：「那個勢力」→ $visit |
| EVENTS_CITY.md:2580 | 自己的據點；進家門；夜；requires 有同居的人，據點有廚房組。 | `home`（自己的據點）；夜；`requires: all [ home_resident { type: cohabit }, home_use { use: kitchen } ]`（有同居的人，據點有廚房組）。 | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2589 | 自己的據點；睡一覺醒來之前；requires 有同居的人。 | `rest`（自己的據點，睡下去之前；近似）；`requires: home_resident { type: cohabit }`（有同居的人）。 | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2594 | when `success`、gate `ai`、nature `mutual`、role `none`、goal `none`、circles `[["$pc","$a"]]` | when success、gate ai、nature mutual、role none、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2599 | 自己的據點；進家門；requires 有同居的人，上一次有別的訪客在這裡過夜。 | `home`（自己的據點）；`requires: all [ home_resident { type: cohabit }, flag { key: home:guest_overnight } ]`（有同居的人，上一次有別的訪客在這裡過夜；旗標名見 BM9）。 | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2605 | when `success`、gate `ai`、nature `mutual`、role `none`、goal `please`、circles `[["$pc","$a"]]` | when success、gate ai、nature mutual、role none、goal please、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2610 | 自己的據點；`home`；requires 有同居的人，他的關係線有下一步。 | `home`（自己的據點）；`requires: home_resident { type: cohabit }`（有同居的人 $a；「關係線有下一步」交給 cast，見 BM8）。 | 改寫法：requires 白話→條件種類（轉換器還不讀 requires DSL，見 BM1） |
| EVENTS_CITY.md:2615 | $a 的親密度 +2，委託（他的事，小型） | $a 的親密度 +2、`start_commission {}`（$a 的事，小型） | 補引擎：「委託」寫成 start_commission；他→$a |
| EVENTS_CITY.md:2619 | 自己的據點；`npc_life` | `npc_life`（自己的據點） | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2624 | （現金晶片 −C$200） | （付現金晶片 C$200） | 改寫法：選項括號的花費寫成「付現金晶片 C$N」（轉換器認得的成本寫法） |
| EVENTS_CITY.md:2628 | 自己的據點（一級以上）；深夜；`home`；requires 名冊上有忠誠 40 以上的人。 | `home`（自己的據點，一級以上）；深夜；`requires: all [ home_level { min: 1 }, loyalty { key: any, min: 40 } ]`（名冊上有忠誠 40 以上的人 $a）。 | 改寫法：requires 白話→條件種類（轉換器還不讀 requires DSL，見 BM1） |
| EVENTS_CITY.md:2632 | 隔天他欠你一個小人情 | 人情：$a欠你（小） | 補欄位：人情寫出誰欠誰、大小 |
| EVENTS_CITY.md:2634 | （現金晶片 −C$30） | （付現金晶片 C$30） | 改寫法：選項括號的花費寫成「付現金晶片 C$N」（轉換器認得的成本寫法） |
| EVENTS_CITY.md:2637 | 自己的據點；進家門；requires 主角是持約人，契約人住在這裡。 | `home`（自己的據點）；`requires: all [ contract { side: holder }, home_resident { type: contract } ]`（主角是持約人，契約人 $a 住在這裡）。 | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2642 | when `success`、gate `ai`、nature `contract`、role `holder`、goal `none`、circles `[["$pc","$a"]]` | when success、gate ai、nature contract、role holder、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2643 | 旗標（下一份報告多一則情報） | 旗標 `contract:report_extra`（下一份報告多一則） | 補欄位：旗標寫出名字 |
| EVENTS_CITY.md:2644 | when `success`、gate `ai`、nature `contract`、role `holder`、goal `obey`、circles `[["$pc","$a"]]` | when success、gate ai、nature contract、role holder、goal obey、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2649 | 自己的據點；`home`；requires 雇了派遣女僕。 | `home`（自己的據點）；`requires: home_resident { type: lodger }`（雇了派遣女僕；近似，見 BM9）。 | 改寫法：requires 白話→條件種類（轉換器還不讀 requires DSL，見 BM1） |
| EVENTS_CITY.md:2658 | 自己的據點；睡一覺醒來；requires 有家用機娘，付著原廠韌體的訂閱。 | `rest`（自己的據點睡一覺醒來）；`requires: flag { key: home:droid_subscribed }`（有家用機娘，付著原廠韌體的訂閱；旗標名見 BM9）。 | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號 |
| EVENTS_CITY.md:2663 | （現金晶片 −C$300） | （付現金晶片 C$300） | 改寫法：選項括號的花費寫成「付現金晶片 C$N」（轉換器認得的成本寫法） |
| EVENTS_CITY.md:2667 | 自己的據點；深夜；`home`；cast `$a` 是親密度 50 以上的熟人或夥伴。 | `requires: affinity { key: $a, min: 50 }`（$a 是熟人或夥伴） | 改寫法：cast 條件寫成字典的「X 的親密度 N 以上」；再改：改寫法：cast 條件寫成 affinity 條件 |
| EVENTS_CITY.md:2672 | when `always`、gate `ai`、nature `mutual`、role `none`、goal `none`、circles `[["$pc","$a"]]` | when always、gate ai、nature mutual、role none、goal none、circles [[$pc, $a]] | 寫法：adult_scene 一行的每個值拿掉反引號（circles 的字串去引號），轉換器才讀得到（原本報「物件後面還有東西」）；內容不變 |
| EVENTS_CITY.md:2678 | 自己的據點；進家門；cast `$a` 是親密度 50 以上的熟人。 | `requires: affinity { key: $a, min: 50 }`（$a 是熟人） | 改寫法：cast 條件寫成字典的「X 的親密度 N 以上」；再改：改寫法：cast 條件寫成 affinity 條件 |
| EVENTS_CITY.md:2682 | 成功：物品（一件和你路數有關的東西，等級不超過這一區）、$a 的親密度 +3；失敗：物品同上、$a 的親密度 +1 | 成功：旗標 `home:visitor_gift`（$a 帶來一件和你路數有關的東西，等級不超過這一區，交給 AI 挑）、$a 的親密度 +3；失敗：旗標 `home:visitor_gift`、$a 的親密度 +1 | 近似：禮物不固定，沒有對應的物品 id，改成旗標 |
| EVENTS_CITY.md:2684 | 收下道謝：物品同上。 | 收下道謝：旗標 `home:visitor_gift`。 | 近似：同上 |
| EVENTS_CITY.md:2687 | 自己的據點；`home`；requires 中間人的好感 40 以上，或一件委託被耽擱。 | `home`（自己的據點）；`requires: favor { key: any, min: 40 }`（中間人那一方的好感 40 以上；「或一件委託被耽擱」沒有條件，見 BM9）。 | 改寫法：requires 白話→條件種類（轉換器還不讀 requires DSL，見 BM1） |
| EVENTS_CITY.md:2691 | 聽她說：委託（那位中間人，照你的信譽；報酬多一成） | 聽她說：`start_commission {}`（那位中間人給的，照你的信譽；報酬多一成） | 補引擎：「委託」寫成 start_commission |
| EVENTS_CITY.md:2697 | 自己的據點；睡一覺醒來之前；requires 有監視器的改裝。 | `requires: home_has_item { item: camera }`（有監視器的改裝；camera 是 home_mods 的改裝 id，條件收不收改裝見 BM9） | 補觸發點：照 EVENTS 4.1「地點種類→觸發點」，家園的「進家門／睡一覺醒來／週一結算」寫成 home／rest／weekly；「自己的據點」是範圍本身，收進括號；再改：改固定值：不編新 id，用 home_mods 已有的 camera |
| EVENTS_CITY.md:2702 | （物品「萬用門卡（一次）」） | （`item { id: acc_pass_ring, qty: 1 }`；萬用門卡近似成通行戒） | 近似：ITEMS 沒有萬用門卡，用最接近的通行戒 |
## 4. 問題

### BM1：轉換器不讀 `requires:`、`need:`、`weight_mods:` 的寫法
- **前因後果**：設計書已經把白話的條件改成 `` `requires: 種類 { … }` ``（含 `all`、`any`、`not`），但 `tools/import/lib/ev_where.py` 只認幾種白話條件（旗標、好感／敵對值、親密度、豔名、曝露度、鄰里不差），其他一律 dict-miss、整件放著。這是目前放著最多的原因。
- **選項**：(a) 轉換器加一個 `requires:` 的讀法（條件種類照 `engine/data/schemas/params/condition`，鍵值照欄位表檢查）；同樣讀選項括號的 `need:` 與類型一行的 `weight_mods: [ … ]`。(b) 設計書全部改成白話，字典逐條加規則。
- **建議**：(a)。寫法已經統一，一次加讀法就能放行一大批；(b) 要無止境地加字典。

### BM2：一件事件不能自己指定範圍
- **前因後果**：範圍只看 h2。`si_well_after_bout`（觸發點 `arena_result`，屬成人範圍）、`nt_colony_stall`（`colony_stall`，屬 rogue_ai）放在別的段落，觸發點不在那個範圍的表裡。
- **選項**：(a) 轉換器收「- **範圍**：adult」這種一行；(b) 把這幾件搬到對的段落。
- **建議**：(a)，搬段落會打散要地的整理。

### BM3：「城市的大事」沒有條件種類，也沒有大事的 id 表
- **前因後果**：條件裡的「停戰期間」「城市的大事『淹水』」等，條件種類沒有 `city_event`。這次先寫成旗標 `city_event:<id>`（例 `city_event:armistice`）。
- **選項**：(a) engine 加 `city_event` 條件與大事 id 表；(b) 維持旗標，由大事開始／結束時設旗標。
- **建議**：(b) 先用，(a) 等大事系統排進來時一起做。

### BM4：（保留給切片 C：豔名的 key，BL4）

### BM5：內海公開區（港灣、大街、樂園島）沒有可走的地點觸發
- **前因後果**：這些事件寫「在港灣閒逛時」，但 net 範圍的觸發點只有 `login`、`enter_floor` 等，公開區沒有 `enter_floor` 的 where。這次近似成 `login`。
- **選項**：(a) engine 讓公開區的移動也發 `enter_floor { face: net, region: harbor|avenue|paradise }`；(b) 維持 `login`。
- **建議**：(a)，交 engine-G 排；設計書到時把 `login` 換成 where 就好。

### BM6：chain／event_seed 帶出來的事件，和 requires 衝突
- **前因後果**：只能被別的事件帶出來的（例 `nt_reef_ring_loss`），自己不該被擲到；這次寫 `requires: flag { key: never }` 擋。
- **選項**：(a) 事件加「只由 chain 帶出」的欄位；(b) 維持永遠不成立的條件。
- **建議**：(a)。

### BM7：過過牆的旗標名
- **前因後果**：「過過牆的人」沒有條件，這次假設旗標 `wall:crossed`；要 engine 的牆（`wall` 觸發點）確認有沒有設這個旗標。
- **建議**：engine-G 確認或給正確的旗標名，設計書跟著改。

### BM8：cast 的挑人規則寫不出來
- **前因後果**：「$a 是名冊上的人或親密度 30 以上」「關係線有下一步」這類挑人規則，事件格式沒有 cast 的條件欄。這次能寫的寫成 `requires: affinity { key: $a, min: N }`，其餘留在括號裡。
- **選項**：(a) 事件格式加 `cast` 一行（`$a: { roster: true, affinity_min: 30 }`）；(b) 交給 AI 挑人，條件只寫最低門檻。
- **建議**：(a)。

### BM9：家園一段寫不出來的東西
- **前因後果**：(1) 週一討債的 `weekly` where 只有 `debt: true`，沒有帶「債權人是誰」，所以「債權人那一方的敵對值 +5」換不到勢力；(2) 「欠繳第四週」用 `bill_overdue { min: 4 }` 近似（它算的是欠的項數）；(3) 「這週利息減半」沒有效果種類；(4) 「店面沒有執照」「雇了派遣女僕」「有看門的」「家用機娘付著原廠訂閱」「上次有別的訪客過夜」沒有條件，這次寫成旗標 `home:guard`、`home:droid_subscribed`、`home:guest_overnight` 或近似（`home_resident { type: lodger }`）；(5) 監視器寫 `home_has_item { item: camera }`（camera 是 home_mods 的改裝 id），要確認這個條件收不收改裝；(6) 被沒收「物品 −1～3 種」沒有隨機沒收的效果；(7) `npc_life` 的 where 沒有「追他的勢力」。
- **選項**：(a) engine 補 weekly 的 `creditor` 代號、隨機沒收的效果、幾個家園條件；(b) 維持近似與旗標，由別的事件或引擎設旗標。
- **建議**：(1)(6)(7) 走 (a)，交 engine-G；(4) 先用旗標。

### BM10：「或」的雙技能檢定與「每 N 點 ×k」的權重
- **前因後果**：選項只收一個檢定，「交涉或表演 DC 13」只能留一個；類型一行只認「週X ×k」，「鄰里每 10 點 ×1.2」「加固門 ×0.5」這種寫不出來。
- **選項**：(a) 檢定收兩個技能取高；權重收 `weight_mods: [ { when: 條件, mul: k } ]`；(b) 拆成兩個選項、權重改固定值。
- **建議**：(a)，和 BM1 一起做。

### BM11：委託、副本裡的「收尾時」效果與「那家企業」
- **前因後果**：委託副本內一段（還沒改）有大量「收尾時帳戶多 C$（委託等級 × 200）」「收尾時目標勢力的敵對值 +2」，效果沒有「延到收尾」與「照委託等級乘」的寫法。
- **建議**：下一輪改委託段時先問 engine-G 有沒有 `on_close` 的效果包；沒有就列成 engine 工單。

## 5. 還沒做的

- EVENTS_CITY：委託副本內（`cm_`）、契約指令（`ct_`）、街頭（`ev_st_`，含比氣勢的四級結果展開 BL9、橋接區標「待 engine-G」）、吉祥物（`ev_ms_`）、打工（`wk_`，等切片 C）。
- ADULT_EVENTS、LURE_EVENTS、DEFEAT_EVENTS 全部。
- 下一輪接手的人：照第 1 節的通則做；改完每一段跑 `python3 -I tools/import/events.py` 與 `defeat.py` 記件數。

## 總指揮審定（2026-12-05）
- BM1（轉換器讀 `requires:`／`need:`／`weight_mods:`）：採用。交 IMP-26（tools/import），放行數最大，優先做。
- BM2（事件自帶範圍）：採用，轉換器收「範圍」一行。交 IMP-26。
- BM3（city_event）：維持旗標 `city_event:<id>`。
- BM4：空號，留給切片 C 的豔名 key（BL4）。
- BM5（內海公開區沒有地點觸發）：交 engine-G，公開區移動發 `enter_floor` 帶 region；在那之前維持 `login` 近似。
- BM6（只由 chain 帶出）：採用，事件格式加 `chain_only: true`。schema 交 engine-G，轉換器讀法交 IMP-26；之後把 `flag { key: never }` 換掉。
- BM7（`wall:crossed`）：交 engine-G 確認或改名。
- BM8（cast 挑人規則）：事件格式加 cast 一行；引擎能不能挑由 engine-G 回覆，轉換器交 IMP-26。能寫成 `affinity` 的先照寫。
- BM9（家園）：債權人代號、隨機沒收、追他的勢力交 engine-G。「利息減半」用別的方式：改寫成下一張帳單減固定額（收束），不加效果種類。`bill_overdue { min: 4 }` 近似可以。家園旗標先維持。監視器條件請 engine-G 確認收不收改裝。
- BM10：雙技能檢定改寫成兩個選項（交涉一個、表演一個），不加引擎；「每 N 點 ×k」等權重和 BM1 一起交 IMP-26。
- BM11（收尾時、×委託等級）：先問 engine-G 有沒有收尾時生效的效果包；DOC-EV2 改委託段時，能改寫成即時效果的先改寫，改不了的列出來。
- 接手：DOC-EV2 從 EVENTS_CITY 委託段接著做，之後 ADULT、LURE、DEFEAT。
