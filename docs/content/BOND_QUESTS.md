# 親密任務線

> 上層：[GAME_DESIGN](../GAME_DESIGN.md)。依賴：[QUESTS](QUESTS.md)（任務線的骨架、各人的最終旗標）、[ADULT_EVENTS](ADULT_EVENTS.md)（`bond` 事件、成人場景的寫法、篩選標籤）、[NPCS](../world/NPCS.md)（人物與傾向）、[DATA](../systems/DATA.md) 第 4 節（`adult_scene`、`npc_desc`、`feed`、`flags_any`）、[NPC_SYSTEM](../systems/NPC_SYSTEM.md) 9.2 節（解鎖的日子）、[LEWD_SYSTEM](../systems/LEWD_SYSTEM.md) 1.1 節（傾向）與 3.5 節（主動權）。L4 的內容。數字待平衡。
> **所有登場角色皆為成年人。** 文字照 [NPCS](../world/NPCS.md) 1.3 節的規則寫。

## 這份文件是什麼

[QUESTS](QUESTS.md) 寫的是每個人**怎麼認識、怎麼麻煩、怎麼收尾**：夥伴的關係線有五段，走到第 5 段她的線就結束了。[ADULT_EVENTS](ADULT_EVENTS.md) 第七類的 `bond` 事件是一次性的小事：親密度到了、關係線走到第 3 段，她在某一個晚上走近一步，事件結束，不留下什麼。

這份寫的是兩者之間缺的那一塊：**她的線結束之後，兩個人還有一段只屬於她的傾向的故事**。它從 QUESTS 的最終旗標接下去，用 2～4 個任務點把她的傾向走完，結局會改她的描述（`npc_desc`）、讓她的日子多出新的列，並在動態牆留下幾則貼文。它不改 QUESTS 的任何旗標與結局，也不取代 `bond` 事件：兩者互不依賴，通常 `bond` 事件先發生，親密任務線在她的線結束之後才出現。

這份文件分三塊：**通則**（所有親密任務線共用的規則，第 1 節）、**十二位夥伴的線**（第 2 節，每人一節）、之後兩批要用的**短線寫法**（一夜情與利益交換，寫在通則 1.8 節；那兩批的內容不在這份）。

| 夥伴 | 線 | 主題（傾向） | 步數 | 前提的旗標（`flags_any`） |
|---|---|---|---|---|
| 小麥 | 收件人（`bq_mugi_`） | 妹系；野外 | 3 | `cp_mugi_end_keep`、`cp_mugi_end_swap` |
| 喬 | 接縫（`bq_jo_`） | 半機娘；畫報系 | 3 | `cp_jo_end_free`、`cp_jo_end_paid` |
| 零 | 貼在耳邊（`bq_zero_`） | 聲音 | 3 | `cp_zero_end_stay` |
| 澄 | 那一圈（`bq_cheng_`） | 戀物 | 3 | `cp_cheng_end_heir`、`cp_cheng_end_license` |
| 潘妮 | 紅燈（`bq_penny_`） | 窺視 | 3 | `cp_penny_end_win`、`cp_penny_end_short` |
| 奈奈 | 記帳（`bq_nana_`） | 恩與債；支配（潛在） | 4 | `cp_nana_end_abacus`、`_ninth`、`_rival`、`_leave` |
| 琥珀 | 第七張面具（`bq_amber_`） | 人偶；角色扮演 | 3 | `cp_amber_named` |
| 燈 | 安可（`bq_akari_`） | 偶像；口與吞嚥（潛在） | 4 | `cp_akari_end_top` |
| 真白 | 口令（`bq_mashiro_`） | 服從 | 3 | `cp_mashiro_free` |
| 雷 | 位置（`bq_ray_`） | 奪與被奪 | 2 | `cp_ray_end_told` |
| 柚 | 都可以（`bq_yuzu_`） | 性別流動；歡場（潛在） | 4 | `cp_yuzu_end_stage` |
| 詩織 | 窗邊（`bq_shiori_`） | 暴露（潛在，「本台」） | 3 | `cp_shiori_end_live`、`cp_shiori_end_deal` |

## 1. 通則

### 1.1 觸發

- **門檻**：夥伴的親密度 ≥ 70，加上她的任務線的**最終旗標**（上表最右欄，寫成 `flags_any`）。70 比 `bond` 事件的 60 高一階，也比第 5 段的 80 低，所以走完第 5 段的人只要親密度沒有掉下去，旗標一立起來就跨得過。中間人與其他固定 NPC 的親密任務線是之後的批次，門檻分別是 70 與 60，照同樣的寫法。
- **離開名冊的結局不開**：`cp_zero_end_crossed`、`cp_akari_end_company`、`cp_mashiro_taken`、`cp_yuzu_taken`、`cp_shiori_end_home`、`cp_ray_sold` 等讓她離開的旗標都不在 `flags_any` 裡；`flags_none` 另外列出 `cp_<夥伴>_left`、`cp_<夥伴>_exposed` 這類永久離開的旗標。喬的 `cp_jo_end_paid` 是例外：她離開名冊，但人還在彈殼，所以這條線照開，地點固定在彈殼的樓上，不要求她在名冊上。
- **第 1 步的觸發點**是 `bond`（[ADULT_EVENTS](ADULT_EVENTS.md) 補充規則 1）：在她所在的地方度過一個時段、長休醒來、或一起做完一件委託回到據點時擲，機率比一般的 `bond` 事件高，權重 4，不受 5 天間隔限制，但**一個存檔只走一次**（`bq_<名字>_1` 立起來之後不再擲）。玩家不用去找：條件成立之後，她下一次出現在身邊就會擲到。
- **後面的步驟**：前一步的旗標、距離前一步**遊戲內 3 天以上**、親密度仍然 ≥ 70，加上各步寫明的時段與地點。步驟之間不會被別的線擋住，但同一天只走一步。
- **`requires` 的寫法**（以小麥為例）：

```json
{ "id": "bq_mugi_1", "series": "bq_mugi", "trigger": "bond", "weight": 4,
  "requires": { "affinity": { "mugi": { "min": 70 } },
                "flags_any": ["cp_mugi_end_keep", "cp_mugi_end_swap"],
                "flags_none": ["bq_mugi_1", "cp_mugi_left"] },
  "where": { "block": "rooftop_village" }, "when": { "time": ["evening", "late"] },
  "tags": ["tendency:妹系", "female_partner"] }
```

- **檢定失敗不會把線卡死**：每一步的檢定失敗時，親密度 +1，同一步 3 天之後再試；同一步失敗兩次，自動走**沒有成人場景的平淡分支**（只寫經過，旗標照給，結果少一半）。每一步都有一個不用檢定的選項，不進場景，也能把旗標立起來。

### 1.2 旗標與編號

旗標是全域的，存成 `story:<名稱>`（[STORY_QUESTS](../world/STORY_QUESTS.md) 1.2 節）。這份文件新增一個前綴，建議登記在那張表：

| 前綴 | 線 |
|---|---|
| `bq_<夥伴>_` | 夥伴的親密任務線（這份文件；`<夥伴>` 與 `cp_` 的後綴相同：`mugi`、`jo`、`zero`、`cheng`、`penny`、`nana`、`amber`、`akari`、`mashiro`、`ray`、`yuzu`、`shiori`） |

- **步驟**：任務點 id 與完成旗標都是 `bq_<名字>_1`、`_2`、`_3`、`_4`。
- **分支**：選了哪一個選項，用 `bq_<名字>_<詞>` 記，例如 `bq_mugi_sky`。
- **結局**：`bq_<名字>_end_<詞>`，每條線 1～2 種，**互斥**，最後一步依選擇立起其中一個。
- **日子**：最後一步結束時另立 `bq_<名字>_life_on`，解鎖她的日子（1.5 節）。
- 這份文件的旗標**只給 `npc_desc`、日子與動態讀**，不推進任何計數器（`hizakura`、`wall`、`contract`、`truth` 一律不動），也不改 QUESTS 的旗標。每一步的歷練點 20，最後一步 30（暫定）。
- 一步就是一個任務點，kind 照 QUESTS 的寫法（`story`、`check`、`choice`）；系列 id 是 `bq_<名字>`（故事），不佔「進行中的任務」的上限。

### 1.3 成人場景與主被動

- 成人場景照 [DATA](../systems/DATA.md) 第 4 節的 `adult_scene`。這份文件的場景都是 `nature=mutual`（兩情相悅）、`gate=ai`、`goal=none`，不標 `pc_unwilling`、`target_unwilling`；AI 關閉時照 DATA 的規定當成 `fixed`。
- **主被動**：版本（`default`、`masc`、`yuri`）只決定對象的性別與寫法，不管誰帶。開場的主動權照 [LEWD_SYSTEM](../systems/LEWD_SYSTEM.md) 3.5 節的公式：50，加上（對方的馴化 − 自己的馴化）÷ 4，再照性質調整。這份文件只用兩種：`role=guest`（主角是客人，+20，開場由主角帶）與 `role=none`（不調整，開場落在 50 上下，由體位與雙方的傾向去推）。
- **主角可以選帶或被帶的地方，寫成兩個選項**：「我來」用 `role=guest`，`start_position` 寫主角在上位或主動的那一邊；「你來」用 `role=none`，`start_position` 寫她在上位。不寫「看對方」，因為每一條線都已經把她的帶法寫進選項裡。男性主角（masc）與女性主角照常：版本的段落不寫主被動。
- 體位名用夜課裡有的（騎乘、跪姿、交纏、並躺、面對面、靠牆、膝上、抱起來、從後面）。想被帶的主角用夜課「交給你」，想接回主動的用「換我在上面」，兩個技能在這些場景都用得到。
- 每一步的成人場景**最多一個**；一步裡有兩條路進場景時，玩家只會走其中一條。

### 1.4 篩選標籤

- **整條線帶她的第一個傾向標籤**，格式照 [ADULT_EVENTS](ADULT_EVENTS.md) 補充規則 5：`tendency:<標籤>`，加上她的性別標籤（`female_partner`、`femboy_partner`、`male_partner`）。標籤關掉時，**整條線不出現**：第 1 步不擲、已立起來的旗標不受影響、後面的步驟不擲、她的日子不多出新的列。
- **潛在的第二個傾向**（奈奈、燈、柚、詩織）與**第二個傾向標籤**（小麥的野外、喬的畫報系、琥珀的角色扮演）只帶在揭開它的那一步。那個標籤關掉時，這一步**改走不含該題材的版本**：地點、動作、道具換掉，結果與旗標照給，線不中斷。每一節在該步的最後一行寫明退化的樣子。
- 某一步的成人場景另外標題材標籤（例如柚的 `contract_dom`），照一般事件處理：標籤被關掉，那個選項不出現，改走沒有那個題材的選項。
- 對象的性別標籤被關掉時，她的整條線不出現（和 `bond` 事件相同）。

### 1.5 結局、`npc_desc` 與日子

- **每條線 1～2 種結局**，由最後一步（有時是倒數第二步）的選項立起來。一個結局帶 1～2 個 `npc_desc` 與一組日子的列。
- **`npc_desc`**：寫法照 [DATA](../systems/DATA.md) 第 4 節。改的是**這個存檔裡**那位 NPC 的描述（外觀 `appearance`、穿著 `outfit`、性格 `personality` 三段之一），不改設計書。這份文件的改動只用 `append`（在原本那一段後面加一句），例外會寫明。文字照 NPCS 1.3 節：每一句有主詞和動詞，寫看得見的東西。範例：

```json
["npc_desc", { "npc": "mugi", "field": "outfit", "op": "append",
  "text": "她的左腳踝上除了褪色的紅繩，又多繫了一條白色的細繩，那是主角送的。" }]
```

- **NPC id**：取任務線系列 id 的後綴（`cp_cheng_` → `cheng`、`cp_amber_` → `amber`）。[ADULT_EVENTS](ADULT_EVENTS.md) 的 `ev_ad_bond_sumi`、`ev_ad_bond_kohaku` 是舊的事件名，指的是同一個人。
- **解鎖的日子**（[NPC_SYSTEM](../systems/NPC_SYSTEM.md) 9.2 節）：最後一步立起 `bq_<名字>_life_on` 與結局旗標，她的日子多出 2～3 列。列的 id 是 `nl_bq_<名字>_<事>`，條件讀結局旗標。寫法：

```json
{ "id": "nl_bq_mugi_roof", "who": ["mugi"], "p": 0.2,
  "requires": { "flags": ["bq_mugi_end_sky"] },
  "tags": ["tendency:野外"], "cooldown_days": 5,
  "result": { "news": "小麥這幾天晚上都在水塔頂上待到很晚，毯子是主角送的。",
              "feed": [{ "who": "mugi", "as": "party", "text": "水塔頂的風今天剛好。", "delay_hours": 3 }] } }
```

- **這些列一律不標 `intimate`**。專情的門檻（預設親密度 60，[NPC_SYSTEM](../systems/NPC_SYSTEM.md) 9.1 節）管所有標了 `intimate` 的列，而夥伴的親密度已經超過 70，標了就等於永遠不擲。這些列寫的是她自己的生活、她和主角的後續，以及和主角無關的人與事；**不寫她和第三個人發展關係**（那是奪的線的事）。
- 列的 `tags`：近況寫到成人的事時帶她的傾向標籤與性別標籤，純生活的列不帶，這樣標籤關掉時她的日子不會整個變空。機率 15%～30%，`cooldown_days` 5～10，列不推進任何任務，也不設任務旗標。
- 列的表在各節以「列、對象、條件、機率、結果」寫出，`cooldown_days` 與標籤寫在列名的括號裡。

### 1.6 `feed`

每條線給一則示範，格式照 DATA 第 4 節的 `feed`（`who`、`as`、`text`、`delay_hours`、`audience`）。貼文只留一句話與氛圍，不寫成人場景的內容，也不改任何狀態。最後一步結束時發當事人的那一則；日子的列另外帶自己的貼文（寫在結果欄）。`audience` 預設所有人，只有主角和她互相知道的事用 `{ "knows": "<名字>" }` 限定。

### 1.7 男性 NPC 與例外

- **男性 NPC 不補親密任務線。** 十二位夥伴裡的雷是夥伴，照一般的寫法（`male_partner`）；柚與澄是男娘，標 `femboy_partner`。
- **例外：明顯的反派**可以做成另類的**非自願成人線**，例如以西結·霍爾。這種線標 `pc_unwilling`（主角被迫）或 `target_unwilling`（對象被迫），`nature=forced`、`role=bound`，主被動照 LEWD 3.5 節的被迫 −35；關掉任何一個標籤，整條線不出現，戰敗事件也不替它補一條。非自願線不給 `npc_desc` 的好處，不解鎖她的日子，只寫反派的下場與玩家的選擇，內容放在之後的批次。

### 1.8 之後兩批的短線寫法

**一夜情**與**利益交換**是 1～2 步的短線，給 [NPCS](../world/NPCS.md) 的「看情況」與「不適合但可以換個方式出場」的固定 NPC 用。兩者的共同規則：**立場不變、事後的關係不變**，所以不改任何旗標以外的狀態，不 `npc_desc`，不解鎖日子，不推計數器，不立 `partner: lover`。

| | 一夜情 | 利益交換 |
|---|---|---|
| 前綴 | `os_<名字>_` | `ex_<名字>_` |
| 步數 | 1～2 | 1～2 |
| 觸發 | `bond` 觸發點，親密度 ≥ 40（不用最終旗標，但她的線若有「離開」的旗標，要寫進 `flags_none`），她所在的地方 | 她的線走到可以談條件的地方（寫旗標）；有的是她提，有的是主角提 |
| `nature` | `mutual` | `trade`（付出好處的一方在場景裡主導：主角付，`role=guest`；主角收，`role=worker`，開場由對方帶） |
| 選項 | 去不去、在哪裡、帶或被帶（兩個選項） | 談條件（交涉）、接受或拒絕；拉攏的版本，主角可以收下好處，場景之後立場照舊 |
| 結果 | 親密度 +2 以內；旗標 `os_<名字>_done` 只用來避免重複 | 好處（情報、放行、折扣、一次人情）與代價在這一步寫完；旗標 `ex_<名字>_done`；敵對值、勢力立場都不動 |
| 標籤 | 她的傾向標籤、性別標籤；她所屬題材（`ntr` 等）要寫明 | 同左，另帶 `tendency` 之外的題材（例如契約的 `contract_dom`） |
| 結束 | 場景之後的早晨，兩個人各自回去，不談以後 | 交易完成就結束，下一次見面照原本的關係 |

- 一夜情的 `feed`：她那一邊發一則不指名的貼文，路人不發；利益交換不發貼文。
- 緋櫻朔這類「用拉攏的方式」出場的人：寫成利益交換，好處是她開出的條件，主角拿了也不加入，`hizakura` 不動，她下次還會再開價。

---

## 2. 十二位夥伴

每一節的格式：一句話、系列與觸發、標籤，接著任務點（地點、條件、經過、選項、`adult_scene`、結果與旗標），然後結局與 `npc_desc`、解鎖的日子，最後一則 `feed` 的示範。人物的外觀、性格與傾向以 [NPCS](../world/NPCS.md) 第 4 節為準。

### 小麥「收件人」（`bq_mugi_`）

小麥送了五年的信，自己一封也沒有收過。這條線從她第一次把信交給主角開始，走到水塔頂上看得到天空的夜晚，最後她第一次在主角的房間裡把窗戶關上。主題是她的妹系：她認定的人，她會貼上去，用臉蹭對方的肩膀。

- **一句話**：替一個送了五年信的信差，成為她的收件人。
- **系列 id**：`bq_mugi`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_mugi_end_keep`、`cp_mugi_end_swap`；`flags_none` `cp_mugi_left`；蜂巢・屋頂村，夜。
- **標籤**：整條 `tendency:妹系`、`female_partner`；第 2 步另帶 `tendency:野外`。

**任務點**

1. **收件人**｜at `block` 屋頂村｜條件：開頭｜kind `story`。小麥從郵差包的夾層拿出一封信，收件人欄寫著主角的名字。有 `cp_mugi_end_keep` 時，她說那封寫給自己的信已經投進四號塔頂樓的信箱，這是第二封；有 `cp_mugi_end_swap` 時，她說自己的那封還在包裡，先給主角。她說她送過上萬封信，第一次不知道手該往哪裡放。
   - 當場拆開讀（交涉 10）：成功，她把臉埋在主角的肩膀上蹭了蹭，親密度 +4，`bq_mugi_read`。失敗，她搶回去說回家再讀，親密度 +1，三天後再試。
   - 收下，說回去再看：親密度 +2，`bq_mugi_wait`。
   - 請她念給你聽（誘惑 10）：成功，她念到第三行就停下來，貼到主角的身邊，親密度 +4，`bq_mugi_read`。
   - 完成：`bq_mugi_1`。沒有成人場景。
2. **水塔**｜at `block` 屋頂村（水塔頂）｜條件：`bq_mugi_1`、夜、不下雨｜kind `choice`。小麥在水塔頂鋪了一條毯子，說她在看得到天空的地方才放得開。
   - 「我來」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,mugi]]、`start_position`=並躺（主角是 A）。結果：親密度 +5，`bq_mugi_sky`。
   - 「你來」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,mugi]]、`start_position`=膝上（小麥是 A，她坐上來，把臉貼在主角的肩窩）。結果：親密度 +5，`bq_mugi_sky`。
   - 只躺著看星星（定力 10）：不進場景，她靠在主角的肩上睡著，親密度 +3，`bq_mugi_sky`。
   - 完成：`bq_mugi_2`。
   - **退化**（`tendency:野外` 關掉）：地點改成四號塔頂樓她的小房間，窗戶開著，場景照進，不帶 `野外`。
3. **關上窗**｜at `block` 四號塔（小麥的小房間）或主角的據點｜條件：`bq_mugi_2`、夜｜kind `choice`。小麥自己提起：她怕被關在室內，可是想試一次，和主角在一起的時候，把門關上。
   - 把門關上，窗戶開著（定力 10）：`adult_scene`：when=always、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,mugi]]、`start_position`=面對面。她抓著主角的衣角，呼吸慢下來之後才放手。`bq_mugi_door`。
   - 門窗都關上（交涉 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=交纏（她從頭到尾貼著主角）；`bq_mugi_closed`，立起 `bq_mugi_end_closed`。失敗：她喘得很快，說想去屋頂，主角陪她爬上去，親密度不變，立起 `bq_mugi_end_sky`。
   - 帶她回屋頂：不進場景，兩個人在水塔頂坐到天亮，`bq_mugi_end_sky`。
   - 完成：`bq_mugi_3`、`bq_mugi_life_on`。

**結局**（互斥）

- **關得上的窗**（`bq_mugi_end_closed`）：她第一次在室內待到天亮。`npc_desc`：`personality` append：「她現在可以在主角的房間裡把窗戶關上，只是會一直拉著主角的衣角，要到呼吸慢下來才放手。」；`outfit` append：「她的左腳踝上除了褪色的紅繩，又多繫了一條白色的細繩，那是主角送的。」
- **屋頂的毯子**（`bq_mugi_end_sky`）：她仍然選擇有天空的地方。`npc_desc`：`personality` append：「她和主角在一起的時候仍然選屋頂；她在水塔頂放了一條毯子，只有主角上得去。」

**解鎖的日子**（`bq_mugi_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_mugi_roof` 水塔頂的毯子（`tendency:野外`、`cooldown_days` 5） | 小麥 | `bq_mugi_end_sky` | 20% | 近況：「小麥這幾天晚上都在水塔頂待到很晚，毯子是主角送的。」貼文：小麥發「水塔頂的風今天剛好。」（3 小時後） |
| `nl_bq_mugi_window` 開著一條縫（`cooldown_days` 7） | 小麥 | `bq_mugi_end_closed` | 20% | 近況：「小麥最近在四號塔的小房間裡把窗戶關到剩一條縫，睡得比以前久。」貼文：路人看到她在電梯口站了一分鐘，沒有搭，轉身走樓梯（6 小時後） |
| `nl_bq_mugi_mail` 一封信（`cooldown_days` 10） | 小麥 | `bq_mugi_life_on` | 25% | 近況：「小麥這個月替自己多送了一封信，收件地址是主角的據點。」不發貼文 |

**`feed`**：`{ who: mugi, as: party, text: "今天的信都送完了，最後一封是自己的。", delay_hours: 3 }`（第 3 步結束後）。

---

### 喬「接縫」（`bq_jo_`）

喬的右臂是星旗的軍規義肢，她從來不讓人碰接縫。這條線從主角替她清理肩上的接口開始，走到她穿回那件駁船外套、聽人用命令的口氣叫她長官。主題是她的半機娘：義肢對觸碰很敏感，她比誰都清楚，只是從沒告訴過別人。

- **一句話**：讓一個不肯被碰的老兵，第一次把義肢的接縫交給主角。
- **系列 id**：`bq_jo`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_jo_end_free`、`cp_jo_end_paid`；`flags_none` `cp_jo_sold`；蜂巢・東側（彈殼的樓上），深夜。喬不必在名冊上。
- **標籤**：整條 `tendency:半機娘`、`female_partner`；第 3 步另帶 `tendency:畫報系`。

**任務點**

1. **肩上的接口**｜at `block` 東側（彈殼樓上）｜條件：開頭｜kind `check`。喬把右手的義肢卸下來放在桌上，說接口這幾天一直發熱。有 `cp_jo_end_free` 時，星旗的控制晶片已經拆掉，接口留下一圈新的疤；有 `cp_jo_end_paid` 時，她付清了最後一筆，接口仍然是原廠的外殼。
   - 替她清接縫（醫療 10）：成功，喬的親密度 +5，`bq_jo_clean`；失敗，她自己動手，說「麻煩」，親密度 +1。
   - 問她願不願意讓你多看一下（交涉 13）：成功，她沉默很久，把手指搭在主角的手腕上，親密度 +4，`bq_jo_clean`。
   - 什麼都不問，只遞毛巾：親密度 +3，`bq_jo_quiet`。
   - 完成：`bq_jo_1`。沒有成人場景。
2. **冰涼的手**｜at `block` 東側（彈殼樓上）｜條件：`bq_jo_1`、深夜｜kind `choice`。喬把義肢裝回去，右手卻停在主角的手背上，說這一圈的神經比別的地方敏感很多。
   - 「我來」（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,jo]]、`start_position`=並躺（主角是 A，手與口放在接縫的位置）。夜課「冰涼的手」在這一場用得到。結果：親密度 +5，`bq_jo_arm`。
   - 「你來」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,jo]]、`start_position`=靠牆（喬是 A，她用左手撐著主角的肩，右臂被主角握住）。結果：親密度 +5，`bq_jo_arm`。
   - 把手拿開，說今晚到這裡就好（定力 10）：不進場景，喬別過頭說「少囉嗦」，耳根紅到領子，親密度 +3，`bq_jo_arm`。
   - 完成：`bq_jo_2`。
3. **長官**｜at `block` 東側（彈殼樓上）｜條件：`bq_jo_2`、深夜｜kind `choice`。喬把那件駁船駕駛的深藍色防水外套從櫃子裡拿出來穿上，領口的反光條已經褪色。她說被人用命令口氣叫「長官」的時候，她會愣一下，然後不反對，問主角敢不敢。
   - 用平穩的口氣下令（表演 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,jo]]、`start_position`=跪姿（主角站著或坐著，喬跪在面前，夜課「准你稍息」在這一場用得到）。`bq_jo_order`，立起 `bq_jo_end_coat`。
   - 讓她反過來叫你長官（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（喬是 A）。`bq_jo_arm2`，立起 `bq_jo_end_coat`。
   - 不玩這個（定力 10）：喬把外套掛回去，坐到床邊，說今晚不用演。立起 `bq_jo_end_arm`。
   - 完成：`bq_jo_3`、`bq_jo_life_on`。
   - **退化**（`tendency:畫報系` 關掉）：外套換成她平常穿的軍綠背心，沒有「長官」那一段，場景改成第 2 步的樣子，不帶 `畫報系`。

**結局**（互斥）

- **外套**（`bq_jo_end_coat`）：她把駁船外套穿回身上。`npc_desc`：`outfit` append：「她現在把那件駁船駕駛的深藍色防水外套穿回身上，領口的反光條重新縫過，背後原本縫部隊徽章的位置，別著一枚主角給的小鐵牌。」；`personality` append：「有人用平穩的命令口氣叫她長官的時候，她會立正，然後耳朵紅到耳根，卻不再說『少囉嗦』。」
- **噴漆**（`bq_jo_end_arm`）：她只想要一條屬於自己的手臂。`npc_desc`：`appearance` append：「她右臂的外殼不再是星旗的橄欖綠，主角陪她用灰色噴漆重漆過，肘關節旁剩一半的序號被她用白漆改寫成一個『J』。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_jo_daylight` 白天走東側（`cooldown_days` 10） | 喬 | `bq_jo_life_on` | 20% | 近況：「喬昨天白天從東側走了一趟，黛比的隊員在路邊敬了禮，她點了一下頭才走。」貼文：路人拍到一個穿深藍色外套的背影（6 小時後） |
| `nl_bq_jo_coat` 外套的領口（`tendency:畫報系`、`cooldown_days` 7） | 喬 | `bq_jo_end_coat` | 20% | 近況：「喬把外套送去補了領口的反光條，取回來那天，在彈殼多坐了一杯。」貼文：喬發一張外套掛在椅背上的照片，配「補好了。」（4 小時後） |
| `nl_bq_jo_paint` 灰色的右臂（`cooldown_days` 7） | 喬 | `bq_jo_end_arm` | 20% | 近況：「喬的右臂最近又補了一次漆，她說灰色比綠色耐髒。」不發貼文 |

**`feed`**：`{ who: jo, as: party, text: "手臂換了顏色，沒有人認得出是誰的。", delay_hours: 4 }`。

---

### 零「貼在耳邊」（`bq_zero_`）

零在現實裡幾乎不開口，一接上網就能連著講十分鐘。這條線把她網內的聲音帶到現實，從只有兩個人的頻道，到月台市車廂裡貼在耳邊的低聲，最後在她每個月聽見聲音的那一晚，讓主角的聲音蓋過牆外的那一個。主題是她的聲音。

- **一句話**：讓一個只在網內開口的潛網者，在現實裡用網內的聲音說話。
- **系列 id**：`bq_zero`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_zero_end_stay`；`flags_none` `cp_zero_crossed`；地下層・月台市（零的車廂），深夜。
- **標籤**：整條 `tendency:聲音`、`female_partner`。

**任務點**

1. **兩個人的頻道**｜at 內海（零自己的頻道）｜條件：開頭｜kind `story`。零在網裡開了一條只有兩個人的頻道，連上之後她講了二十分鐘，每一道蕾絲的名字、哪一道從左邊來。講完她停了很久，問主角：「你聽得到我現在的聲音嗎？」
   - 說聽得到，問她現實裡能不能也這樣（交涉 10）：成功，她沒有回答，頻道一直開到天亮，親密度 +4，`bq_zero_voice`。
   - 請她再講一遍剛才那一段：親密度 +3，`bq_zero_voice`。
   - 完成：`bq_zero_1`。沒有成人場景。
2. **車廂**｜at `block` 月台市（零的車廂）｜條件：`bq_zero_1`、深夜｜kind `choice`。零把膝蓋縮到胸前，坐在車廂地板上，說她想在現實裡用網內的聲音說話，可是她不能被碰到肩膀。
   - 不碰她，坐在旁邊，只用聲音（定力 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,zero]]、`start_position`=並躺（兩個人並肩躺著，主角的手放在身邊，只靠耳語和她自己的手，夜課「咬耳朵」「整夜開麥」在這一場用得到）。她在主角的耳邊說了半個小時。親密度 +5，`bq_zero_ear`。
   - 讓她先碰你（交涉 10）：她用兩根手指碰了主角的手腕，馬上縮回去又碰一次。不進場景，親密度 +3，`bq_zero_ear`。
   - 完成：`bq_zero_2`。
3. **蓋過去**｜at `block` 月台市（零的車廂）｜條件：`bq_zero_2`、遊戲內的每月「聽見」那一晚（QUESTS 的 `cp_zero_` 每四週的事件）｜kind `choice`。這一晚牆外的聲音又來了，零把接頭遞給主角，說她想知道有人的聲音蓋得過去嗎。
   - 說話到天亮（意志 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,zero]]、`start_position`=面對面（兩個人貼著額頭，接頭相連，主角的聲音在她的耳邊從頭到尾沒有停過）。零在內海的 RAM 上限這一晚多出一格（只限這個晚上）。`bq_zero_end_voice`。
   - 念一首她寫的頻道名單：不進場景，零說出她從來沒告訴過別人的第一道蕾絲的名字，`bq_zero_end_quiet`。
   - 失敗：她自己把接頭拔掉，親密度不變，立起 `bq_zero_end_quiet`。
   - 完成：`bq_zero_3`、`bq_zero_life_on`。

**結局**（互斥）

- **現實的聲音**（`bq_zero_end_voice`）：`npc_desc`：`personality` append：「她現在在主角面前也會連續講十分鐘，用的是和網內一樣的語氣，只有在主角的耳邊才會這樣，在別人面前她仍然只點頭和搖頭。」
- **靠過來**（`bq_zero_end_quiet`）：`npc_desc`：`personality` append：「她被主角碰到肩膀時不再僵住，會把頭靠過去；換成別人碰她，她還是會動不了。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_zero_channel` 兩個人的頻道（`tendency:聲音`、`cooldown_days` 5） | 零 | `bq_zero_life_on` | 25% | 近況：「零這個月每天都開那條只有兩個人的頻道，有時整夜沒有說話，只是開著。」貼文：零發「頻道今晚也開著。」（3 小時後） |
| `nl_bq_zero_name` 取名字（`cooldown_days` 8） | 零 | `bq_zero_end_voice` | 20% | 近況：「零替最近遇到的一道蕾絲取了名字，念給主角聽過之後才寫進筆記。」不發貼文 |
| `nl_bq_zero_teastand` 月台茶攤（`cooldown_days` 10） | 零 | `bq_zero_end_quiet` | 20% | 近況：「零這次到月台茶攤點餐，她指了指菜單，沒有點頭也沒有搖頭，老闆自己看懂了。」貼文：路人看到她坐在茶攤最裡面的位子，身邊留了一張空椅子（6 小時後） |

**`feed`**：`{ who: zero, as: party, text: "今晚的頻道，有人在。", delay_hours: 2 }`。

---

### 澄「那一圈」（`bq_cheng_`）

澄迷的是金屬與皮膚相接的那一圈。這條線讓他把這件事說完整：從替主角的接頭做紀錄，到他自己左手背那塊燙傷疤，最後他為主角做了一個小接頭。主題是他的戀物，不寫手術的過程，只寫結果。

- **一句話**：陪一個迷接縫的改造師，說出他為什麼迷。
- **系列 id**：`bq_cheng`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_cheng_end_heir`、`cp_cheng_end_license`；`flags_none` `cp_cheng_exposed`；縫縫診所的地下室（有 `cp_cheng_end_license` 時是他新開的診所），夜晚。主角身上至少一件義體。
- **標籤**：整條 `tendency:戀物`、`femboy_partner`。

**任務點**

1. **紀錄**｜at `block` 四號塔（縫縫診所）或他的診所｜條件：開頭｜kind `story`。澄拿出一本他自己訂的冊子，每一頁貼著他處理過的接頭的照片和編號。他問主角能不能替他拍一張接縫的照片，不拍臉。
   - 讓他拍（交涉 10）：成功，他拍了二十分鐘，每一張都蹲下來對焦，親密度 +4，`bq_cheng_photo`。
   - 問他留這些做什麼：他說因為接縫是人和東西第一次說好要一起用的地方，他不想忘。親密度 +3，`bq_cheng_photo`。
   - 完成：`bq_cheng_1`。沒有成人場景。
2. **手背**｜at 同上｜條件：`bq_cheng_1`、夜晚｜kind `choice`。澄第一次沒有看主角的義體，他把自己左手背那塊硬幣大小的燙傷疤伸過來，說這是他第一個迷上的接縫：皮膚和疤相接的地方。
   - 「我來」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,cheng]]、`start_position`=並躺（主角是 A，手與口放在他手背的疤和主角自己的接頭上）。夜課「冰涼的手」用得到。親密度 +5，`bq_cheng_scar`。
   - 「你來」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=膝上（澄是 A，他坐在主角的膝上，手指一直沒有離開主角的接縫）。親密度 +5，`bq_cheng_scar`。
   - 只握住他的手：不進場景，澄說他第一次有人碰那塊疤的時候沒有想著要拆開它，親密度 +3，`bq_cheng_scar`。
   - 完成：`bq_cheng_2`。
3. **接頭**｜at 同上｜條件：`bq_cheng_2`、夜晚｜kind `choice`。澄用了一個星期，替主角做了一個小的接頭，拇指大，可以裝在義體的插槽上。
   - 裝上去，讓他看（義體學 13，他擲）：成功，`adult_scene`：when=always、gate=ai、nature=mutual、role=none、goal=none、`start_position`=面對面（夜課的「插槽」道具用得到）。立起 `bq_cheng_end_ring`。
   - 收下，不裝：澄點頭說他早就想到你會這樣說，把接頭收進冊子夾層，立起 `bq_cheng_end_log`。
   - 反問他想不想要一個：他戴上主角給的小銀環，環扣在他的左手背燙傷疤旁邊，立起 `bq_cheng_end_ring`。
   - 完成：`bq_cheng_3`、`bq_cheng_life_on`。

**結局**（互斥）

- **銀環**（`bq_cheng_end_ring`）：`npc_desc`：`appearance` append：「他的左手背燙傷疤旁邊多了一圈細細的銀環，環上刻著主角的義體編號。」
- **紀錄**（`bq_cheng_end_log`）：`npc_desc`：`personality` append：「他談起義體的時候偶爾停下來，看主角一眼，問對方今天感覺怎麼樣，而不是只問型號。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_cheng_catalog` 冊子的新頁（`cooldown_days` 7） | 澄 | `bq_cheng_life_on` | 25% | 近況：「澄的冊子多了一頁，只貼了一張照片，沒有編號，標題寫的是主角的名字。」不發貼文 |
| `nl_bq_cheng_ring` 銀環（`tendency:戀物`、`cooldown_days` 8） | 澄 | `bq_cheng_end_ring` | 20% | 近況：「澄今天幫病人縫合的時候，銀環在手術燈下反了一次光，他停下來看了很久才繼續。」貼文：澄發一張手背的特寫，配「今天也有好好戴著。」（3 小時後） |
| `nl_bq_cheng_clinic` 不在地下室（`cooldown_days` 10） | 澄 | `cp_cheng_end_license` 且 `bq_cheng_life_on` | 15% | 近況：「澄的診所今天來了一位老客人，說他的手比以前更穩了。」不發貼文 |

**`feed`**：`{ who: cheng, as: party, text: "新的接頭做好了，戴的人說很合手。", delay_hours: 5 }`。

---

### 潘妮「紅燈」（`bq_penny_`）

潘妮什麼都想看清楚，也習慣在鏡頭前被人看；義眼錄影的紅光亮著的時候她比平常大膽，關掉之後反而不知道手該放哪。這條線讓她把紅光關掉，再決定留不留下那一段錄影。主題是她的窺視：看與被看。

- **一句話**：陪一個習慣被鏡頭看著的記者，關掉紅光之後，仍然被看著。
- **系列 id**：`bq_penny`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_penny_end_win`、`cp_penny_end_short`；`flags_none` `cp_penny_sold`；蜂巢・西棟（潘妮的出租房），夜晚。
- **標籤**：整條 `tendency:窺視`、`female_partner`。

**任務點**

1. **關機**｜at `block` 西棟（潘妮的房間）｜條件：開頭｜kind `story`。潘妮把義眼的錄影功能關掉，紅光滅了，她站在滿牆的紅線與便條紙前面，雙手不知道往哪裡放，問主角：「現在我看起來怎麼樣？」
   - 說實話（交涉 10）：成功，她笑得比直播時還大聲，親密度 +4，`bq_penny_off`。
   - 說「我喜歡你關掉之後的樣子」：親密度 +4，`bq_penny_off`。
   - 完成：`bq_penny_1`。沒有成人場景。
2. **你看著我**｜at `block` 西棟（潘妮的房間）｜條件：`bq_penny_1`、夜晚｜kind `choice`。潘妮說她想試試：沒有鏡頭、沒有觀眾，只有主角在看。
   - 看著她，什麼都不錄（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,penny]]、`start_position`=面對面（主角看著她，她知道自己被看著，這一場沒有直播）。親密度 +5，`bq_penny_seen`。
   - 讓她用義眼錄下來，只給她自己看（交涉 10，雙方情願）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=footage、circles=[[$pc,penny]]、`start_position`=從後面。素材只保存在她的義眼裡，不上傳、不給別人看。親密度 +5，`bq_penny_rec`。
   - 讓她自己決定：親密度 +3，她把義眼蓋上一片黑色的貼紙，`bq_penny_seen`。
   - 完成：`bq_penny_2`。
3. **這段不播**｜at `block` 西棟（潘妮的房間）｜條件：`bq_penny_2`、夜晚｜kind `choice`。潘妮把義眼裡存的那一小段（有 `bq_penny_rec` 時是那一段錄影，沒有時是她替主角剪的、兩個人一起看過的訪談）放在桌上，問主角要留下，還是刪掉。
   - 留下，只有兩個人看得到（交涉 10）：`bq_penny_end_keep`。
   - 一起看完，然後刪掉（定力 10）：`bq_penny_end_delete`。
   - 讓她決定：她說她不播，但想留著，`bq_penny_end_keep`，親密度 +2。
   - 完成：`bq_penny_3`、`bq_penny_life_on`。

**結局**（互斥）

- **留下**（`bq_penny_end_keep`）：`npc_desc`：`appearance` append：「她右眼義眼的虹膜外圈在她看著主角的時候，不再變成錄影的紅色，維持原本的藍色。」
- **刪掉**（`bq_penny_end_delete`）：`npc_desc`：`personality` append：「她現在在直播結束之後，會先向主角說一句今天哪一句話說得不夠誠實，才把義眼的錄影關掉。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_penny_redlight` 紅光（`tendency:窺視`、`cooldown_days` 6） | 潘妮 | `bq_penny_end_keep` | 20% | 近況：「潘妮今天直播的時候，有一段時間紅光是暗的，她沒有解釋。」貼文：留言區有人問「剛才為什麼停了十秒」，潘妮回「想到一件事。」（2 小時後） |
| `nl_bq_penny_honest` 說實話（`cooldown_days` 5） | 潘妮 | `bq_penny_end_delete` | 25% | 近況：「潘妮在直播之後多說了一句更正，說她今天有一句話的證據還不夠。」貼文：潘妮發更正啟事（1 小時後） |
| `nl_bq_penny_door` 門鎖（`cooldown_days` 10） | 潘妮 | `bq_penny_life_on` | 15% | 近況：「潘妮房間的門鎖換了新的，鑰匙多打了一把給主角。」不發貼文 |

**`feed`**：`{ who: penny, as: party, text: "今天有一段沒有播的，我覺得比會播的好看。", delay_hours: 3 }`。

---

### 奈奈「記帳」（`bq_nana_`）

奈奈在每一次靠近之前都先算好誰欠誰，讓對方欠她一次，或者她欠對方一次，她才覺得安心。這條線讓她第一次主動欠主角，再讓帳算平，然後在帳平了之後，她發現自己想要由自己帶。主題是她的恩與債，後面揭開潛在的支配。

- **一句話**：陪一個習慣記帳的跑腿，把帳算平，再看她要不要繼續記。
- **系列 id**：`bq_nana`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_nana_end_abacus`、`cp_nana_end_ninth`、`cp_nana_end_rival`、`cp_nana_end_leave`；`flags_none` `cp_nana_exposed`；舊港・賭船「福星」的艙房，或她的新場子，深夜。
- **標籤**：整條 `tendency:恩與債`、`female_partner`；第 3 步另帶 `tendency:支配`。

**任務點**

1. **欠條**｜at `site` 賭船「福星」（艙房）或她的新場子｜條件：開頭｜kind `choice`。奈奈把一張欠條推到主角面前，說她欠主角一次，數目她寫好了。
   - 收下欠條：親密度 +3，`bq_nana_owe`。
   - 撕掉欠條（交涉 13）：成功，她盯著碎紙很久，說不算平的帳她睡不著，親密度 +2，`bq_nana_tear`；失敗，她另外寫了一張，親密度 +1，`bq_nana_owe`。
   - 說你欠我一個晚上：奈奈笑了一下，把欠條折起來收進口袋，`bq_nana_owe`，親密度 +3。
   - 完成：`bq_nana_1`。沒有成人場景。
2. **算平**｜at 同上｜條件：`bq_nana_1`、深夜｜kind `choice`。奈奈拿出帳本，翻到寫著主角名字的那一頁，說她今晚要把這一頁算平。她說算平的方法由主角決定。
   - 「我來」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=please、circles=[[$pc,nana]]、`start_position`=抱起來（主角是 A，她踮著腳，把手勾在主角的脖子上）。親密度 +5，`bq_nana_even`。
   - 照她說的算：她把帳本裡的一行劃掉，不進場景，說今晚已經平了，親密度 +3，`bq_nana_even`。
   - 問她算平之後想要什麼（交涉 13）：成功，她說不出口，`bq_nana_ask`，進第 3 步的時候多一個選項。
   - 完成：`bq_nana_2`。
3. **換手**｜at 同上｜條件：`bq_nana_2`、深夜｜kind `choice`。帳算平之後，奈奈第一次沒有笑，她說這一次想要由她帶。
   - 交給她（夜課「交給你」）：`adult_scene`：when=always、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,nana]]、`start_position`=騎乘（奈奈是 A）。親密度 +5，`bq_nana_lead`。
   - 搶回主動（夜課「換我在上面」，誘惑 13）：成功，主動權回到主角手上，奈奈笑著說「哥哥好壞」，`bq_nana_lead`，`start_position`=從後面。
   - 問她想不想再欠一次：她愣一下，把手縮回口袋，`bq_nana_owe2`，不進場景。
   - 完成：`bq_nana_3`。
   - **退化**（`tendency:支配` 關掉）：這一步改成她把帳本推給主角，說以後不記了，不進場景，旗標照給。
4. **不記帳**｜at `site` 賭船「福星」或她的新場子｜條件：`bq_nana_3`、深夜｜kind `choice`。奈奈把帳本放進抽屜，鎖上，鑰匙放在主角的手裡。
   - 收下鑰匙：`bq_nana_end_even`。
   - 還給她，說帳本由她自己留著：`bq_nana_end_owe`。
   - 完成：`bq_nana_4`、`bq_nana_life_on`。

**結局**（互斥）

- **不記帳**（`bq_nana_end_even`）：`npc_desc`：`personality` append：「她和主角之間不再記帳；替主角點菸或倒茶的時候沒有報價，也不先叫『哥哥』。」
- **仍然記著**（`bq_nana_end_owe`）：`npc_desc`：`outfit` append：「她左手腕上的金錶多打了一個孔，她把主角寫給她的欠條折成一小塊，塞在錶帶底下。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_nana_table` 福星的牌桌（`cooldown_days` 7） | 奈奈 | `bq_nana_life_on` | 25% | 近況：「奈奈今晚在福星連輸兩把，第三把她沒有上桌，說有人在等她。」貼文：路人拍到她下桌時把一枚籌碼塞給荷官（4 小時後） |
| `nl_bq_nana_key` 抽屜的鑰匙（`cooldown_days` 10） | 奈奈 | `bq_nana_end_even` | 20% | 近況：「奈奈把抽屜的備用鑰匙也交給主角，說裡面現在只有幾張舊欠條。」不發貼文 |
| `nl_bq_nana_wrist` 錶帶（`cooldown_days` 8） | 奈奈 | `bq_nana_end_owe` | 20% | 近況：「奈奈今天在海棠樓替人跑腿，有人看見她的錶帶底下露出一角紙。」不發貼文 |

**`feed`**：`{ who: nana, as: party, text: "今晚沒有記任何一筆。", delay_hours: 2 }`。

---

### 琥珀「第七張面具」（`bq_amber_`）

琥珀有六張人格面具，每一張貼著名字，客人點哪一張就是哪一張。她替自己取了新的名字之後，下班時被問的是「你想要怎麼樣」。這條線從她被擺放開始，走到她自己寫下第七張面具的劇本。主題是她的人偶，後面揭開角色扮演。

- **一句話**：陪一個戴過六張面具的人，替自己寫第七張。
- **系列 id**：`bq_amber`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_amber_named`；`flags_none` `fx_monroe_lost`（有 `cp_amber_bare` 時不看這一條）；四十二番街・中城段・北（半夢的休息室）或主角的據點，深夜。
- **標籤**：整條 `tendency:人偶`、`female_partner`；第 3 步另帶 `tendency:角色扮演`。

**任務點**

1. **新的名字**｜at `block` 半夢（休息室）或主角的據點｜條件：開頭｜kind `story`。琥珀用她替自己取的名字自我介紹了一次，像第一次認識主角。她問主角：「這個名字，你念得出來嗎？」
   - 念出來（定力 10）：成功，她把眼鏡摘下來放在桌上，親密度 +4，`bq_amber_name`。
   - 念錯了，請她再說一次：親密度 +3，`bq_amber_name`。
   - 完成：`bq_amber_1`。沒有成人場景。
2. **擺放**｜at 同上｜條件：`bq_amber_1`、深夜｜kind `choice`。琥珀下班後把晶片鎖進鐵盒，坐在床沿，說她習慣被擺放，也習慣替別人安排，這一晚她想知道，沒有客人點單的時候，自己會想被擺成什麼樣子。
   - 「我來」（誘惑 10）：由主角擺放她，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,amber]]、`start_position`=跪姿（主角站著或坐著，她照主角的指示跪下，主角每換一個姿勢都問她「這樣可以嗎」）。親密度 +5，`bq_amber_posed`。
   - 「你來」（交涉 10）：由她擺放主角，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（琥珀是 A，她替主角擺好姿勢之後才自己動）。親密度 +5，`bq_amber_posed`。
   - 問她想被擺成什麼樣子（調查 13）：成功，她說了第一個沒有人點過的姿勢，親密度 +4，`bq_amber_ask`，進第 3 步的時候多一個選項。
   - 完成：`bq_amber_2`。
3. **第七張面具**｜at 同上｜條件：`bq_amber_2`、深夜｜kind `choice`。琥珀把冊子最後一頁翻出來，上面寫了一行標題，沒有人物，沒有台詞。她說她想寫一張不是為客人寫的面具。
   - 陪她一起演（表演 13，夜課「換成你喜歡的」用得到）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,amber]]、`start_position`=面對面。主角挑一個角色，她用自己寫的台詞回應。`bq_amber_end_script`。
   - 不演，只陪她把劇本寫完：不進場景，兩個人寫到天亮，`bq_amber_end_script`，親密度 +4。
   - 請她不要寫，什麼都不扮：她把冊子闔上，`bq_amber_end_plain`。
   - 完成：`bq_amber_3`、`bq_amber_life_on`。
   - **退化**（`tendency:角色扮演` 關掉）：劇本只寫她自己的日常，場景改成第 2 步的樣子，不帶 `角色扮演`。

**結局**（互斥）

- **劇本**（`bq_amber_end_script`）：`npc_desc`：`personality` append：「下班之後，她偶爾會在冊子的最後一頁寫下一場戲的開頭，交給主角，由對方決定怎麼演下去。」
- **素顏**（`bq_amber_end_plain`）：`npc_desc`：`appearance` append：「她下班後把頭髮放下來，不再用黑色髮繩綁成低馬尾，髮尾剛好落在背部的中間。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_amber_swim` 游泳的第十二個勾（`cooldown_days` 14） | 琥珀 | `bq_amber_life_on` | 20% | 近況：「琥珀在冊子最後一頁的表上又打了一個勾，這一次是游完一個來回。」貼文：琥珀發「學會了一件沒有任何一張面具會的事。」（5 小時後） |
| `nl_bq_amber_script` 一場戲（`tendency:角色扮演`、`cooldown_days` 8） | 琥珀 | `bq_amber_end_script` | 20% | 近況：「琥珀這個月在冊子裡又多寫了兩場戲，標題都只有一個詞。」不發貼文 |
| `nl_bq_amber_hair` 放下來的頭髮（`cooldown_days` 10） | 琥珀 | `bq_amber_end_plain` | 20% | 近況：「琥珀今天上班前，在休息室的鏡子前停了很久，然後把頭髮綁了起來。」貼文：夢露發「我們家妹妹今天的髮型很好看。」（6 小時後，`audience: { knows: amber }`） |

**`feed`**：`{ who: amber, as: party, text: "今天我自己選了要演誰。", delay_hours: 4 }`。

---

### 燈「安可」（`bq_akari_`）

燈的歌是她最看重的東西，她站上台的時候最放得開，被人喊安可、被人用應援的聲音包住，是她最誠實的反應。這條線的最後一步揭開另一件她沒有想過的事：她唱歌靠嘴和喉嚨，嘴唇與舌頭被碰到的時候，反應比她以為的更大。主題是她的偶像，後面揭開口與吞嚥。

- **一句話**：替地下偶像在空的舞台上喊一次安可，再看她想怎麼收場。
- **系列 id**：`bq_akari`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_akari_end_top`；`flags_none` `cp_akari_end_company`；櫻町・千本通（地下二階的後台），深夜。
- **標籤**：整條 `tendency:偶像`、`female_partner`；第 3 步另帶 `tendency:口與吞嚥`。

**任務點**

1. **空的觀眾席**｜at `site` 地下二階（散場後）｜條件：開頭｜kind `story`。散場之後，燈把觀眾席的燈全部關掉，只留舞台上一盞，站在台中央，說：「你喊一次安可，我就唱一首沒有發表過的。」
   - 大聲喊安可（表演 10）：成功，她笑著唱完一整首，親密度 +4，`bq_akari_encore`。
   - 只拍手：親密度 +3，`bq_akari_encore`。
   - 完成：`bq_akari_1`。沒有成人場景。
2. **應援**｜at `site` 地下二階（後台的休息室）｜條件：`bq_akari_1`、深夜｜kind `choice`。燈回到休息室，說被人用應援的聲音包住的時候，她最沒有辦法說謊。她問主角能不能再喊一次，這一次靠近一點。
   - 在耳邊喊（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=please、circles=[[$pc,akari]]、`start_position`=靠牆（主角是 A，燈背靠著後台的鏡子）。夜課「咬耳朵」用得到。親密度 +5，`bq_akari_cheer`。
   - 讓她帶（交涉 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（燈是 A，她像站在台上一樣，雙手撐在主角的胸口）。親密度 +5，`bq_akari_cheer`。
   - 只幫她倒一杯水：不進場景，親密度 +3，`bq_akari_cheer`。
   - 完成：`bq_akari_2`。
3. **嗓子啞了**｜at 同上｜條件：`bq_akari_2`、一場公演之後的深夜｜kind `choice`。連唱兩場之後燈的嗓子啞了，她把喉糖丟給主角，說自己不想吃，嘴唇卻一直在動。她第一次說：「我喜歡你碰這裡。」她自己也不知道為什麼。
   - 遞一杯溫水，什麼也不做（定力 10）：親密度 +3，`bq_akari_water`，立起 `bq_akari_end_quiet`。
   - 接著她的話（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=please、circles=[[$pc,akari]]、`start_position`=跪姿（燈跪在主角面前，用嘴服侍；主角的手放在她的後腦，她可以隨時停下來）。她揭開了自己喜歡的事。`bq_akari_mouth`。
   - 讓她先決定要不要（交涉 10）：她看了很久，點了頭，進入同一個場景，`bq_akari_mouth`。
   - **退化**（`tendency:口與吞嚥` 關掉）：燈只是請主角替她按摩喉嚨，並且在耳邊聽她唱完一整首沒有發表過的歌，不進場景，旗標照給。
   - 完成：`bq_akari_3`。
4. **安可**｜at `site` 地下二階（正式場次）｜條件：`bq_akari_3`｜kind `story`。燈在地下二階的正式場次上，把那首沒有發表過的歌排進了安可。第一排最右邊的位子，她留給主角。
   - 在場：她唱完看向主角那一桌，`bq_akari_end_encore`；沒有去：她回家之後在門把上掛了一袋喉糖，親密度 −3，`bq_akari_end_quiet`。
   - 完成：`bq_akari_4`、`bq_akari_life_on`。

**結局**（互斥）

- **寫給你的安可**（`bq_akari_end_encore`）：`npc_desc`：`outfit` append：「她背的二手電吉他背面多了一張新的貼紙，上面是主角名字的縮寫，貼得很小。」
- **看向台下**（`bq_akari_end_quiet`）：`npc_desc`：`personality` append：「被人喊安可的時候，她現在會先往台下看主角所在的那一桌，才拿起麥克風。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_akari_newsong` 新歌（`cooldown_days` 7） | 燈 | `bq_akari_life_on` | 25% | 近況：「燈這個月在練團室錄了第五十一遍副歌，錄完把檔案命名為主角的名字。」貼文：燈發「副歌終於定了。」（3 小時後） |
| `nl_bq_akari_lozenge` 喉糖（`tendency:口與吞嚥`、`cooldown_days` 8） | 燈 | `bq_akari_mouth` | 15% | 近況：「燈現在包包裡的喉糖，一半是自己的，一半是準備給主角的。」不發貼文 |
| `nl_bq_akari_guestlist` 招待名單（`cooldown_days` 10） | 燈 | `bq_akari_life_on` | 25% | 近況：「燈在下一場公演的招待名單最上面，寫了主角的名字。」貼文：路人看到後台入口的名單，第一行被畫了星號（8 小時後） |

**`feed`**：`{ who: akari, as: party, text: "今晚的安可，是唱給一個人聽的。", delay_hours: 3 }`。

---

### 真白「口令」（`bq_mashiro_`）

真白從小聽口令長大，「接上去」「放開」「再一次」這類短短的指令一下來，她的身體比腦子先動。這條線讓她在一個平穩的聲音下完成一件事，再第一次自己下指令。主題是她的服從：是成年人之間，她自己要求、自己選擇的關係。

- **一句話**：讓一個只聽口令的機師，第一次說「我想要」。
- **系列 id**：`bq_mashiro`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_mashiro_free`；`flags_none` `cp_mashiro_taken`；舊港・碼頭（真白的車廠後間），夜晚。
- **標籤**：整條 `tendency:服從`、`female_partner`。

**任務點**

1. **順序**｜at `block` 舊港・碼頭（車廠）｜條件：開頭｜kind `story`。真白在睡前做她的伸展、檢查、保養，被主角打斷之後，她從第一步重來。主角請她今晚照主角說的順序做，由主角下口令。
   - 用平穩的聲音下口令（表演 10）：成功，她每一個動作都停在剛好的位置，親密度 +4，`bq_mashiro_order`。
   - 讓她自己做完，只陪著：親密度 +3，`bq_mashiro_watch`。
   - 完成：`bq_mashiro_1`。沒有成人場景。
2. **接上去**｜at `block` 舊港・碼頭（車廠後間）｜條件：`bq_mashiro_1`、夜晚｜kind `choice`。真白站在駕駛座改成的床前，說她希望今晚也由主角來說口令。她先說清楚：「『停下』我會自己說，聽到就停。」
   - 下口令（表演 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,mashiro]]、`start_position`=從後面（主角是 A，口令短而平穩：「接上去」「放開」「再一次」，真白每一句都照做，說「停下」就立刻停）。親密度 +5，`bq_mashiro_ordered`。
   - 不用口令，只用名字叫她（交涉 13）：成功，她在原地站了十秒，不知道下一步是什麼，然後自己走過來，`adult_scene` 同上，`start_position`=面對面。親密度 +5，`bq_mashiro_ordered`。
   - 問她「停下」之外還想不想要別的字（交涉 10）：親密度 +3，`bq_mashiro_word`，第 3 步多一個選項。
   - 完成：`bq_mashiro_2`。
3. **我想要**｜at 同上｜條件：`bq_mashiro_2`、夜晚｜kind `choice`。真白站在主角面前，手垂在身側，她說這一次她想自己下一個指令，說得很慢，說完等著。
   - 照她的指令做：`adult_scene`：when=always、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（真白是 A，指令由她下，主角照做）。夜課「交給你」用得到。立起 `bq_mashiro_end_voice`。
   - 把問題丟回去，問她想要什麼（交涉 10）：她想了很久，說「我想要你抱我」，不進場景，立起 `bq_mashiro_end_voice`。
   - 先答應，再問她要不要換一個字（有 `bq_mashiro_word` 時）：她選了一個字，說「這個字，只有你能用」，立起 `bq_mashiro_end_order`。
   - 完成：`bq_mashiro_3`、`bq_mashiro_life_on`。

**結局**（互斥）

- **我想要**（`bq_mashiro_end_voice`）：`npc_desc`：`personality` append：「她現在會對主角說『我想要』，說完等著對方的回答，手不再停下來。」
- **只有你能用的字**（`bq_mashiro_end_order`）：`npc_desc`：`outfit` append：「她把候補生的舊名牌改成一條細鍊掛在脖子上，名牌背面刻了一個只有主角叫得出來的字。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_mashiro_routine` 睡前的順序（`cooldown_days` 5） | 真白 | `bq_mashiro_life_on` | 25% | 近況：「真白睡前的伸展、檢查、保養最近做到一半，會停下來，等有人說一聲『可以』。」不發貼文 |
| `nl_bq_mashiro_garage` 車廠（`cooldown_days` 8） | 真白 | `bq_mashiro_life_on` | 20% | 近況：「真白在車廠替客人修車的時候，第一次自己說了一句『等我一下』，客人愣了一下才點頭。」貼文：路人拍到她站在車廠門口擦手（5 小時後） |
| `nl_bq_mashiro_chain` 名牌（`cooldown_days` 10） | 真白 | `bq_mashiro_end_order` | 20% | 近況：「真白把那條細鍊從領口裡拉出來看了一次，又塞回去。」不發貼文 |

**`feed`**：`{ who: mashiro, as: party, text: "今天做完保養，自己決定了下一件事。", delay_hours: 4 }`。

---

### 雷「位置」（`bq_ray_`）

雷在酒吧裡看見一對人的位置被第三個人換掉的那一刻，視線會停得比誰都久；他自己的感覺三個月就換一個人，習慣由他帶。這條線把「換位置」放到他自己身上，讓他在彈殼的吧台被換下來一次，再在修船廠那艘舊船上，看三個月之後的感覺有沒有淡。主題是他的奪與被奪，不牽涉第三個人。

- **一句話**：讓一個總是由他帶的人，被換掉一次位置，再看他留不留得下來。
- **系列 id**：`bq_ray`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_ray_end_told`；`flags_none` `cp_ray_sold`；四十二番街或舊港的酒吧，深夜。
- **標籤**：整條 `tendency:奪與被奪`、`male_partner`。

**任務點**

1. **換位置**｜at `block` 酒吧｜條件：開頭｜kind `choice`。打烊之後，雷把兩杯威士忌推到吧台中間，說他看過太多人換位置，今晚想被換一次，問主角敢不敢坐到他的位置上。
   - 「我來」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,ray]]、`start_position`=靠牆（主角是 A，雷背靠著吧台的牆）。夜課「換我在上面」用得到。親密度 +5，`bq_ray_swapped`。
   - 「你來」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=抱起來（雷是 A，一如平常由他帶；他說今晚被換下來的是他的位置，不是他的習慣，所以主角想被帶的話，這一場就由他帶）。親密度 +5，`bq_ray_swapped`。
   - 舉杯，什麼都不換（交涉 10）：成功，雷笑了，說「那就不換」，親密度 +3，`bq_ray_toast`。
   - 完成：`bq_ray_1`。
2. **三個月之後**｜at `block` 舊港・碼頭（修船廠）｜條件：`bq_ray_1`、距離第 1 步遊戲內滿 12 週｜kind `choice`。雷一個人坐在那艘舊船上，說三個月到了。有 `cp_ray_fixed` 時，他的感覺沒有淡，他問主角要不要上船；有 `cp_ray_kept` 或 `cp_ray_his` 時，他的感覺淡了，可是對主角沒有，他說：「你是我唯一一個到第四個月還在的。」
   - 上船（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,ray]]、`start_position`=並躺（船艙的床上）。主角可以說這一晚之後，兩個人在一起（`partner: lover`，由玩家確認一次），立起 `bq_ray_end_stay`；也可以說只此一次，立起 `bq_ray_end_brother`。
   - 不上船，只喝酒：立起 `bq_ray_end_brother`，親密度 +3。
   - 完成：`bq_ray_2`、`bq_ray_life_on`。

**結局**（互斥）

- **留下**（`bq_ray_end_stay`）：`npc_desc`：`outfit` append：「他脖子上的銀鍊多了一枚小小的鑰匙墜子，那是舊船的備用鑰匙。」
- **兄弟**（`bq_ray_end_brother`）：`npc_desc`：`personality` append：「他仍然三句話有一句在調情，只是對主角的那一句，他說完會先笑一下，不再接下一句。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_ray_boat` 船（`cooldown_days` 7） | 雷 | `bq_ray_life_on` | 25% | 近況：「雷這個月每個週末都在修船廠，把那艘舊船的甲板刷了一遍。」貼文：雷發一張甲板的照片，配「還差一塊板子。」（3 小時後） |
| `nl_bq_ray_radio` 收音機（`cooldown_days` 10） | 雷 | `bq_ray_end_stay` | 20% | 近況：「雷這幾晚一個人睡的時候，收音機開著，但沒有聽到最後五分鐘就關了。」不發貼文 |
| `nl_bq_ray_net` 一捲網子（`cooldown_days` 14） | 雷 | `bq_ray_life_on` | 20% | 近況：「雷這個月經過老海的攤子，買了一捲網子，這次老海對他說了一句話。」不發貼文 |

**`feed`**：`{ who: ray, as: party, text: "船廠的夜班結束了，今晚不用算退路。", delay_hours: 6 }`。

---

### 柚「都可以」（`bq_yuzu_`）

柚被叫「他」或「她」都可以回應，對方想要哪一種，他就試著當哪一種。這條線讓他把這件事問清楚，再在他的債處理完之後，揭開一件他不承認的事：那間店面試的「實技」，他早就演練過很多遍。主題是他的性別流動，後面揭開歡場。

- **一句話**：陪一個什麼都可以的後輩，問出他自己想要哪一種。
- **系列 id**：`bq_yuzu`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_yuzu_end_stage`；`flags_none` `cp_yuzu_taken`；蜂巢・四號塔（柚的房間或主角的據點），夜晚。
- **標籤**：整條 `tendency:性別流動`、`femboy_partner`；第 3 步另帶 `tendency:歡場`；有 `cp_yuzu_held` 時第 3 步多一個帶 `contract_dom` 的選項。

**任務點**

1. **他還是她**｜at `block` 四號塔｜條件：開頭｜kind `choice`。柚抱著膝蓋，問：「前輩，你想叫我他，還是她？」他說他都可以。他說他想知道主角的答案，不是因為他需要，是因為他想聽。
   - 說「叫你自己想要的」（交涉 13）：成功，他第一次沒有遮住臉，說「我再想想」，親密度 +5，`bq_yuzu_ask`。
   - 說「他」或「她」：他笑著接受，親密度 +3，`bq_yuzu_pick`。
   - 完成：`bq_yuzu_1`。沒有成人場景。
2. **換一身**｜at `block` 四號塔（柚的房間）｜條件：`bq_yuzu_1`、夜晚｜kind `choice`。柚把衣櫃裡的衣服攤在床上，白襯衫與短百褶裙、剪裁合身的黑色西裝褲、一件沒有性別之分的深灰色連帽衫，說：「前輩幫我選。」
   - 「我來」（誘惑 10）：主角挑一件，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,yuzu]]、`start_position`=膝上（主角是 A，柚穿著主角挑的那一件）。親密度 +5，`bq_yuzu_dress`。
   - 「你來」（誘惑 10）：他自己挑，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（柚是 A）。夜課「交給你」用得到。親密度 +5，`bq_yuzu_dress`。
   - 說「我想看你穿三件都試一次」：不進場景，柚笑得臉紅到耳朵，一件一件試，親密度 +3，`bq_yuzu_dress`。
   - 完成：`bq_yuzu_2`。
3. **實技**｜at `block` 四號塔（柚的房間）或主角的據點｜條件：`bq_yuzu_2`、夜晚｜kind `choice`。債已經處理完了，柚卻把那間店面試通知的「實技」那一行指給主角看，說他演練過很多遍，這件事他不承認，可是想讓主角知道。
   - 陪他演一次（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,yuzu]]、`start_position`=面對面（柚穿黑色緞面的短禮服，在主角面前演出他自己排練好的每一個動作）。`bq_yuzu_show`，立起 `bq_yuzu_end_gown`。
   - 告訴他不用演（交涉 13）：成功，他把手機放在桌上，說「那我想要的是什麼」，不進場景，親密度 +4，`bq_yuzu_noshow`，立起 `bq_yuzu_end_both`。
   - 有 `cp_yuzu_held` 時多一個選項：「把契約書當劇本」，`adult_scene`：when=success、gate=ai、nature=contract、role=holder、goal=none，標 `contract_dom`；主角隨時可以說「到此為止」，柚也可以。關掉 `contract_dom` 時這個選項不出現。立起 `bq_yuzu_end_gown`。
   - 完成：`bq_yuzu_3`。
   - **退化**（`tendency:歡場` 關掉）：柚指的不是面試通知，是他自己錄的那首副歌，主角陪他聽完；不進場景，旗標照給，立起 `bq_yuzu_end_both`。
4. **名字**｜at `block` 櫻町・千本通（地下二階後台）｜條件：`bq_yuzu_3`、柚有固定場次的那一晚｜kind `story`。柚在後台把一張新的名牌貼在鏡子上，他自己選的，主角還沒有看過。
   - 有 `bq_yuzu_end_both`：名牌上只寫一個「柚」字，沒有他，也沒有她，柚說這是他想了一個月的答案，親密度 +4。
   - 有 `bq_yuzu_end_gown`：名牌的右下角多了一個黑色的小蝴蝶結，柚說那是只有主角看得懂的記號，親密度 +4。
   - 完成：`bq_yuzu_4`、`bq_yuzu_life_on`。

**結局**（互斥）

- **都可以**（`bq_yuzu_end_both`）：`npc_desc`：`personality` append：「他現在被叫『他』或『她』都會笑著答應，只有主角開口的時候，他會先看主角一眼，再決定要回哪一種。」
- **黑色的禮服**（`bq_yuzu_end_gown`）：`npc_desc`：`outfit` append：「他的衣櫃裡多了一件黑色緞面的短禮服，領口配一條細細的黑色頸帶，只在主角面前穿。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_yuzu_stage` 固定場次（`cooldown_days` 7） | 柚 | `bq_yuzu_life_on` | 25% | 近況：「柚這個月在地下二階唱了第三場，副歌用的是調校之前的聲音。」貼文：柚發「今天的副歌，有人聽得到。」（3 小時後） |
| `nl_bq_yuzu_name` 兩種稱呼（`cooldown_days` 10） | 柚 | `bq_yuzu_end_both` | 20% | 近況：「柚在四號塔的電梯口被鄰居叫了一聲『她』，笑著揮手，轉身進門之後才摀住嘴。」不發貼文 |
| `nl_bq_yuzu_gown` 黑禮服（`tendency:歡場`、`cooldown_days` 10） | 柚 | `bq_yuzu_end_gown` | 15% | 近況：「柚把黑色的禮服送去燙平，取件單上寫的是主角的名字。」不發貼文 |

**`feed`**：`{ who: yuzu, as: party, text: "今天，我自己選了要被叫什麼。", delay_hours: 4 }`。

---

### 詩織「窗邊」（`bq_shiori_`）

詩織喜歡直播，因為被看著的時候她才覺得自己存在。她的「本台」是她自己還沒察覺的潛在傾向；走完她的線之後，這個傾向已經揭開，卻還沒有被好好地使用。這條線讓她在窗邊、在直播裡、在只有主角一個人的房間裡，分別看著自己被看。主題是她的暴露。

- **一句話**：陪一個喜歡被看著的人，決定她要被誰看。
- **系列 id**：`bq_shiori`（故事）
- **開頭**：`bond`；親密度 ≥ 70；`flags_any` `cp_shiori_end_live`、`cp_shiori_end_deal`；`flags_none` `cp_shiori_left`；四十二番街・旅館坡（詩織住的商務旅館頂樓），夜晚。
- **標籤**：整條 `tendency:暴露`、`female_partner`。

**任務點**

1. **窗簾**｜at `block` 旅館坡（頂樓的房間）｜條件：開頭｜kind `story`。詩織把窗簾拉開一半，樓下是番街的霓虹，對面的大樓有一扇亮著的窗。她說她從前一直把窗簾拉得很緊，現在不想了。
   - 站在她旁邊，一起看（定力 10）：親密度 +4，`bq_shiori_window`。
   - 替她把窗簾再拉開一點（交涉 10）：成功，她輕輕地「啊」了一聲，親密度 +4，`bq_shiori_window`。
   - 完成：`bq_shiori_1`。沒有成人場景。
2. **玻璃**｜at 同上｜條件：`bq_shiori_1`、夜晚｜kind `choice`。詩織把小鳥無人機放在床頭，燈關著。她說她想站在窗前，被看著，可是不想被陌生人看到。
   - 站在她身後，替她擋住（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,shiori]]、`start_position`=靠牆（詩織面對玻璃，主角是 A，窗簾只拉開她身前的一半寬）。親密度 +5，`bq_shiori_glass`。
   - 拉上窗簾，只留一條縫（交涉 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=膝上（詩織是 A，面對那條縫）。親密度 +5，`bq_shiori_glass`。
   - 都不要，兩個人只是坐在窗邊：不進場景，親密度 +3，`bq_shiori_glass`。
   - 完成：`bq_shiori_2`。
3. **本台**｜at 同上｜條件：`bq_shiori_2`、夜晚｜kind `choice`。詩織想開一場直播，主題是「窗邊」：鏡頭對著窗外，她坐在窗前說話。她說她想讓全世界看見「有人在她後面」，只有聲音，沒有臉。
   - 在她身後入鏡，一直待在鏡頭外（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,shiori]]、`start_position`=從後面（成人直播的種類與規則照 [MEDIA](../systems/MEDIA.md)，只留聲音與氛圍）。`bq_shiori_end_open`。
   - 只開麥克風，主角只是在房間裡（定力 13）：她對著麥克風說完一整段，不進場景，`bq_shiori_end_private`。
   - 不開播：她把小鳥放回肩上，說今晚只給一個人看，`bq_shiori_end_private`。
   - 完成：`bq_shiori_3`、`bq_shiori_life_on`。
   - **退化**：整條線帶 `tendency:暴露`，關掉時整條不出現，沒有退化版。

**結局**（互斥）

- **窗邊的直播**（`bq_shiori_end_open`）：`npc_desc`：`outfit` append：「她肩上的白色小鳥無人機，背面貼了一小片貼紙，那是主角替她選的，她直播時會把有貼紙的那一面朝向自己。」
- **只開麥克風**（`bq_shiori_end_private`）：`npc_desc`：`personality` append：「她開播之前會先問主角今晚想不想被看見，主角說不想的那幾天，她只開麥克風，不開鏡頭。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_shiori_window` 窗邊的單元（`tendency:暴露`、`cooldown_days` 7） | 詩織 | `bq_shiori_end_open` | 25% | 近況：「詩織的『夜間散步』多了一個單元叫『窗邊』，每次只講三十分鐘。」貼文：詩織發「今晚窗邊，有一位聽眾比平常多。」（2 小時後） |
| `nl_bq_shiori_curtain` 窗簾（`cooldown_days` 10） | 詩織 | `bq_shiori_life_on` | 20% | 近況：「詩織這幾天把窗簾拉開的寬度，每天多了一個手掌。」不發貼文 |
| `nl_bq_shiori_mic` 只有麥克風（`cooldown_days` 8） | 詩織 | `bq_shiori_end_private` | 25% | 近況：「詩織今晚的直播只有聲音，留言區有人猜她是不是換了房間。」貼文：路人留言「聲音比平常更近。」（3 小時後） |

**`feed`**：`{ who: shiori, as: party, text: "今晚的窗，只開給想看的人。", delay_hours: 3 }`。
