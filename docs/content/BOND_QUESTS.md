# 親密任務線

> 上層：[GAME_DESIGN](../GAME_DESIGN.md)。依賴：[QUESTS](QUESTS.md)（任務線的骨架、各人的最終旗標）、[ADULT_EVENTS](ADULT_EVENTS.md)（`bond` 事件、成人場景的寫法、篩選標籤）、[NPCS](../world/NPCS.md)（人物與傾向）、[DATA](../systems/DATA.md) 第 4 節（`adult_scene`、`npc_desc`、`feed`、`flags_any`）與第 5、8 節（戰敗事件、`look.body`）、[DEFEAT_EVENTS](DEFEAT_EVENTS.md)（非自願線的觸發）、[NPC_SYSTEM](../systems/NPC_SYSTEM.md) 9.2 節（解鎖的日子）、[LEWD_SYSTEM](../systems/LEWD_SYSTEM.md) 1.1 節（傾向）與 3.5 節（主動權）。L4 的內容。數字待平衡。
> **所有登場角色皆為成年人。** 文字照 [NPCS](../world/NPCS.md) 1.3 節的規則寫。

## 這份文件是什麼

[QUESTS](QUESTS.md) 寫的是每個人**怎麼認識、怎麼麻煩、怎麼收尾**：夥伴的關係線有五段，走到第 5 段她的線就結束了。[ADULT_EVENTS](ADULT_EVENTS.md) 第七類的 `bond` 事件是一次性的小事：親密度到了、關係線走到第 3 段，她在某一個晚上走近一步，事件結束，不留下什麼。

這份寫的是兩者之間缺的那一塊：**她的線結束之後，兩個人還有一段只屬於她的傾向的故事**。它從 QUESTS 的最終旗標接下去，用 2～4 個任務點把她的傾向走完，結局會改她的描述（`npc_desc`）、讓她的日子多出新的列，並在動態牆留下幾則貼文。它不改 QUESTS 的任何旗標與結局，也不取代 `bond` 事件：兩者互不依賴，通常 `bond` 事件先發生，親密任務線在她的線結束之後才出現。

這份文件分兩塊：**通則**（所有親密任務線共用的規則，第 1 節）與**各批人物的線**（第 2～9 節，每節開頭一張表，列出人物、線、傾向、步數與前提的旗標）。

| 節 | 內容 | 人數 | 門檻 |
|---|---|---|---|
| 2 | 夥伴的親密任務線（`bq_`） | 12 | 親密度 ≥ 70 ＋ 最終旗標 |
| 3 | 中間人的親密任務線（`bq_`） | 6 | 親密度 ≥ 70 ＋ 最終旗標 |
| 4 | 沒有任務線的三位：先補三步小線（`nb_`），再補親密任務線（`bq_`） | 3 | 親密度 ≥ 60 ＋ 小線的完成旗標 |
| 5 | 非人的三位：桃桃七號、澪、蕾諾拉（`bq_`） | 3 | 親密度 ≥ 60 ＋ 旗標 |
| 6 | 其他固定 NPC（`bq_`） | 17 | 親密度 ≥ 60 ＋ 最終旗標 |
| 7 | 一夜情（`os_`），1～2 步 | 17 | 親密度 ≥ 40 |
| 8 | 利益交換（`ex_`），1～2 步 | 3 | 各線寫明的條件 |
| 9 | 反派的非自願線（`vl_`），2 步 | 2 | 戰敗事件 |

## 1. 通則

### 1.1 觸發

- **門檻**：夥伴與中間人的親密度 ≥ 70，加上她的任務線的**最終旗標**（各節開頭的表，寫成 `flags_any`）。70 比 `bond` 事件的 60 高一階，也比第 5 段的 80 低，所以走完第 5 段的人只要親密度沒有掉下去，旗標一立起來就跨得過。補了小線的三位、非人的三位與其他固定 NPC 的門檻是 60（第 4、5、6 節），加各自的旗標，寫法相同；一夜情是 40（1.8 節）。
- **離開名冊的結局不開**：`cp_zero_end_crossed`、`cp_akari_end_company`、`cp_mashiro_taken`、`cp_yuzu_taken`、`cp_shiori_end_home`、`cp_ray_sold` 等讓她離開的旗標都不在 `flags_any` 裡；`flags_none` 另外列出 `cp_<夥伴>_left`、`cp_<夥伴>_exposed` 這類永久離開的旗標。中間人與固定 NPC 的失敗、離開、被收走的結局（`fx_lian_failed`、`fx_monroe_lost`、`fx_chihaya_left`、`fx_eliza_crossed` 等）同樣寫進 `flags_none`；QUESTS 沒有立離開旗標的人（佐伯遙、鬼塚凜）不寫。喬的 `cp_jo_end_paid` 是例外：她離開名冊，但人還在彈殼，所以這條線照開，地點固定在彈殼的樓上，不要求她在名冊上。
- **第 1 步的開頭**是 `start.kind: npc`（AUDIT-quests Q7／AJ4；原本的 `bond` 觸發點沒有人發，E14 已決定不補）：條件（親密度、旗標、時段）一成立，**她身上多一個「談那件事」的話題**，和她說話時開；`where` 寫她的場所。玩家不用去找：到她的場所和她說話就開得了（不再是她出現在身邊時自動擲）。原本的權重 4 與 5 天間隔不寫，**一個存檔只走一次**（`bq_<名字>_1` 立起來之後話題消失，一條線本來就只開一次）。固定 NPC 不在名冊上，不要求她跟在身邊，後面的步驟都發生在她的場所（住處、店、據點）。**澪（`npc_mio`）與蕾諾拉（`npc_lenora`）是 npc 內容**，第 1 步在內海，沒有長休與回據點，`where` 寫內海地點（澪是樂園島的小場館，蕾諾拉是夜鶯核心機房 B3 的大廳），其餘相同。
- **後面的步驟**：前一步的旗標、距離前一步**遊戲內 3 天以上**、親密度仍然 ≥ 70，加上各步寫明的時段與地點。步驟之間不會被別的線擋住，但同一天只走一步。
- **`requires` 的寫法**（以小麥為例）：

```json
{ "id": "bq_mugi", "tags": ["tendency:妹系", "female_partner"],
  "start": { "kind": "npc", "npc": "npc_xiaomai", "where": { "block": "rooftop_village" },
             "requires": { "affinity": { "npc": "npc_xiaomai", "min": 70 },
                           "flags_any": ["cp_mugi_end_keep", "cp_mugi_end_swap"],
                           "flags_none": ["bq_mugi_1", "cp_mugi_left"],
                           "hours": ["evening", "late"] } } }
```

- **關係標籤**：親密任務線走完（最終旗標立起來、走過成人或平淡的結尾皆可）可以用效果 `relation_tag` 把那個人設成「戀人」（[NPC_SYSTEM](../systems/NPC_SYSTEM.md) 7.2 節），要玩家確認；個別線不必逐條寫。離開名冊的結局不設。M6 實作。
- **檢定失敗不會把線卡死**（AUDIT-quests Q9／AJ6）：每一步的檢定**不寫 `fail`**：失敗時留在原點，她再試一次（每次 1 小時）；原本的「親密度 +1」「三天後再試」「失敗兩次走平淡分支」都不寫。平淡分支由每一步本來就有的**不用檢定的選項**代替：失敗之後玩家可以改選它，旗標照給。原文明寫了失敗分支的步驟（例：bq_mugi ③ 選項 2）照寫。**例外：`adult_scene` 寫 `when=always` 的選項**（不論成敗都進場景，DATA 第 4 節；bq_mugi ③ 選項 1、bq_cheng ③ 選項 1）：檢定失敗不留在原點、不 retry，照樣進場景（0bs），失敗的程度給場景與正文用，旗標、結局照 `success` 那一份給。

### 1.2 旗標與編號

旗標是全域的，存成 `story:<名稱>`（[STORY_QUESTS](../world/STORY_QUESTS.md) 1.2 節，下列前綴已登記在那張表）：

| 前綴 | 線 |
|---|---|
| `bq_<名>_` | 親密任務線（第 2～6 節）；`<名>` 是 NPC id，夥伴與 `cp_` 的後綴相同（`mugi`、`jo`、`zero`……），其他人用各節標題括號裡的前綴 |
| `nb_<名>_` | 鄰居與街坊的小任務線（第 4 節：`nb_lulu_`、`nb_pudding_`、`nb_nagi_`）；結局旗標只給對應的親密任務線與日子讀 |
| `os_<名>_` | 一夜情（第 7 節） |
| `ex_<名>_` | 利益交換（第 8 節） |
| `vl_<名>_` | 反派的非自願線（第 9 節；villain 的縮寫） |

- **步驟**：任務點 id 與完成旗標都是 `bq_<名字>_1`、`_2`、`_3`、`_4`。
- **分支**：選了哪一個選項，用 `bq_<名字>_<詞>` 記，例如 `bq_mugi_sky`。
- **結局**：`bq_<名字>_end_<詞>`，每條線 1～2 種，**互斥**，最後一步依選擇立起其中一個。
- **日子**：最後一步結束時另立 `bq_<名字>_life_on`，解鎖她的日子（1.5 節）。
- 這份文件的旗標**只給 `npc_desc`、日子與動態讀**，不推進任何計數器（`hizakura`、`wall`、`contract`、`truth` 一律不動），也不改 QUESTS 的旗標。每一步的歷練點 20，最後一步 30（暫定）。
- 一步就是一個任務點，kind 照 QUESTS 的寫法（`story`、`check`、`choice`）；系列 id 是 `bq_<名字>`（故事），不佔「進行中的任務」的上限。

### 1.3 成人場景與主被動

- 成人場景照 [DATA](../systems/DATA.md) 第 4 節的 `adult_scene`。這份文件的場景都是 `nature=mutual`（兩情相悅）、`gate=ai`、`goal=none`，不標 `pc_unwilling`、`target_unwilling`；AI 關閉時照 DATA 的規定當成 `fixed`。
- **主被動**：版本（`default`、`masc`、`yuri`）只決定對象的性別與寫法，不管誰主導。開場的主動權照 [LEWD_SYSTEM](../systems/LEWD_SYSTEM.md) 3.5 節的公式：50，加上（對方的馴化 − 自己的馴化）÷ 4，再照性質調整。這份文件只用兩種：`role=guest`（主角是客人，+20，開場由主角主導）與 `role=none`（不調整，開場落在 50 上下，由體位與雙方的傾向去推）。
- **主角可以選自己主導或讓她主導的地方，寫成兩個選項**：主角主導的選項用 `role=guest`，`start_position` 寫主角在上位或主動的那一邊；對方主導的選項用 `role=none`，`start_position` 寫她在上位。選項文字照劇情寫成一句完整的話，說明主角實際做什麼（例：「讓麥躺平，你跨到她身上」是主角主導，「坐到喬的腿上，讓她從後面抱著你」是對方主導）。不寫「看對方」，因為每一條線都已經把她主導的做法寫進選項裡。男性主角（masc）與女性主角照常：版本的段落不寫主被動。
- 體位名用夜課裡有的（騎乘、跪姿、交纏、並躺、面對面、靠牆、膝上、抱起來、從後面）。想讓對方主導的主角用夜課「交給你」，想接回主動的用「換我在上面」，兩個技能在這些場景都用得到。
- 每一步的成人場景**最多一個**；一步裡有兩條路進場景時，玩家只會走其中一條。
- **`circles` 可以省略**（0br；轉換器 `tools/import/quests.py` 的 `_scene_fix`）：場景沒寫 `circles`（也沒有 `with`、`solo`）時，補成 `circles=[[$pc, <這條線的人>]]`——和短線（1.8 節）的預設一致。場景一定要有對象才開得了。

### 1.4 篩選標籤

- **整條線帶她的第一個傾向標籤**，格式照 [ADULT_EVENTS](ADULT_EVENTS.md) 補充規則 5：`tendency:<標籤>`，加上她的性別標籤（`female_partner`、`femboy_partner`、`male_partner`）。標籤關掉時，**整條線不出現**：第 1 步不擲、已立起來的旗標不受影響、後面的步驟不擲、她的日子不多出新的列。
- **潛在的第二個傾向**（奈奈、燈、柚、詩織）與**第二個傾向標籤**（小麥的野外、喬的畫報系、琥珀的角色扮演）只帶在揭開它的那一步。那個標籤關掉時，這一步**改走不含該題材的版本**：地點、動作、道具換掉，結果與旗標照給，線不中斷。每一節在該步的最後一行寫明退化的樣子。
- **退化的寫法**（AUDIT-quests Q11／AJ7；DATA 14.4 不改）：任務點本身不標次要題材（線的 `tags` 只放主題材）；次要題材只標在揭開它的選項上；退化的替代寫法是一個 `requires: not content_on { tag }` 的選項（AUDIT-events E8），放替代的文字，選項超過 4 個時併進那一步原本不擲的選項。改地點的兩處拆兩點，各 `requires` `content_on`／`not content_on`。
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
- **例外：明顯的反派**可以做成另類的**非自願成人線**，例如以西結·霍爾。這種線標 `pc_unwilling`（主角被迫）或 `target_unwilling`（對象被迫），`nature=forced`、`role=bound`，主被動照 LEWD 3.5 節的被迫 −35；關掉任何一個標籤，整條線不出現，戰敗事件也不替它補一條。非自願線不給 `npc_desc` 的好處，不解鎖她的日子，只寫反派的下場與玩家的選擇，內容在第 9 節（以西結·霍爾與伊蓮娜·莫雷蒂）。

### 1.8 短線寫法：一夜情與利益交換

**一夜情**與**利益交換**是 1～2 步的短線，給 [NPCS](../world/NPCS.md) 的「看情況」與「不適合但可以換個方式出場」的固定 NPC 用（第 7、8 節）。兩者的共同規則：**立場不變、事後的關係不變**，所以不改任何旗標以外的狀態，不 `npc_desc`，不解鎖日子，不推計數器，不立 `partner: lover`。

| | 一夜情 | 利益交換 |
|---|---|---|
| 前綴 | `os_<名字>_` | `ex_<名字>_` |
| 步數 | 1～2 | 1～2 |
| 觸發 | `start.kind: npc`（她身上的話題），親密度 ≥ 40（不用最終旗標，但她的線若有「離開」的旗標，要寫進 `flags_none`），她所在的地方 | 她的線走到可以談條件的地方（寫旗標）；有的是她提，有的是主角提 |
| `nature` | `mutual` | `trade`（付出好處的一方在場景裡主導：主角付，`role=guest`；主角收，`role=worker`，開場由對方主導） |
| 選項 | 去不去、在哪裡、主角主導或對方主導（兩個選項） | 談條件（交涉）、接受或拒絕；拉攏的版本，主角可以收下好處，場景之後立場照舊 |
| 結果 | 親密度 +2 以內；旗標 `os_<名字>_done` 只用來避免重複 | 好處（情報、放行、折扣、一次人情）與代價在這一步寫完；旗標 `ex_<名字>_done`；敵對值、勢力立場都不動 |
| 標籤 | 她的傾向標籤、性別標籤；她所屬題材（`ntr` 等）要寫明 | 同左，另帶 `tendency` 之外的題材（例如契約的 `contract_dom`） |
| 結束 | 場景之後的早晨，兩個人各自回去，不談以後 | 交易完成就結束，下一次見面照原本的關係 |

- 一夜情的 `feed`：她那一邊發一則不指名的貼文，路人不發；利益交換不發貼文。
- 緋櫻朔這類「用拉攏的方式」出場的人：寫成利益交換，好處是她開出的條件，主角拿了也不加入，`hizakura` 不動，她下次還會再開價。
- **一夜情的觸發**：`start.kind: npc`（她身上的話題，`where` 是她寫明的地點與時段；權重與 5 天間隔不寫），一個存檔只走一次（`os_<名>_done`）；玩家到她的場所和她說話就開得了，不用去找。她的線若有離開、失敗、被收走的旗標，一律寫進 `flags_none`。
- **步數與選項**：第 1 步是「搭上」（一句話、一個檢定、一個選擇），第 2 步（有的話）是場景之後的早晨；每步都有一個不用檢定、也不進場景的選項，旗標照立。
- **場景**：每條線**最多一個** `adult_scene`，`nature=mutual`、`gate=ai`、`goal=none`、`circles=[[$pc, <名>]]`；主角主導的選項用 `role=guest`、對方主導的選項用 `role=none`（1.3 節）；選項文字照劇情寫成完整的一句（例：「讓麥躺平，你跨到她身上」）；體位名用夜課裡有的。
- **失敗**：一夜情的檢定不寫 `fail`（同 1.1 節）：失敗時她笑一笑說改天，留在原點可以再試；平淡分支（兩個人喝完那杯、聊到天亮）由那一步不用檢定的選項代替，`os_<名>_done` 照立，線結束。
- **利益交換**：`nature=trade`，付出好處的一方主導；好處與代價在同一步寫完，旗標 `ex_<名>_done`，不發貼文，敵對值與勢力立場都不動。拒絕不扣任何東西，她下次還會再開價（冷卻 14 天）。同一個人若同時有一夜情與利益交換，**二擇一**：立起 `os_<名>_done` 就不再擲 `ex_<名>_`，反之亦然。
- **非自願線**（`vl_<名>_`）不屬於這兩種短線，另見 1.7 節與第 9 節。
- **場景的簡寫**（IMP-46；轉換器 `tools/import/quests.py` 的 `_short_scene`）：短線的選項可以寫「`adult_scene`：mutual、guest、`start_position`=靠牆（…）」；沒寫的欄位照本節預設補成 `gate=ai`、`goal=none`、`circles=[[$pc,<名>]]`，`when` 本節沒有規定，選項有檢定時 `success`、沒有時 `always`（暫定，同 `bq_` 線）；`nature` 與 `role` 的詞（`mutual`、`trade`、`forced`、`guest`、`none`、`worker`、`bound`）照寫；要別的 `when`、`goal` 時用 `when=fail`、`goal=obey` 的鍵值寫法。非自願線的 `when` 一律照文件明寫。
- **短線的檔案格式**：標頭欄位「一句話、系列 id、開頭、標籤、備註」，`**任務點**` 之後每一步一行 `N. **名字**｜at …｜條件：…｜kind `choice`。正文`，選項與「完成：」是縮排 2 格的子條列；「退化」註記同樣縮排；只有「- **事後**」「- **feed**」「**結局**」留在最左邊。非自願線的 `開頭` 寫 `start.kind: event`，由戰敗事件的選項用「特殊任務 `線 id`」開（DEFEAT_EVENTS 的 `df_lab_sanatorium`、`df_farm_platform`）。

---

## 2. 十二位夥伴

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


每一節的格式：一句話、系列與觸發、標籤，接著任務點（地點、條件、經過、選項、`adult_scene`、結果與旗標），然後結局與 `npc_desc`、解鎖的日子，最後一則 `feed` 的示範。人物的外觀、性格與傾向以 [NPCS](../world/NPCS.md) 第 4 節為準。

### 小麥「收件人」（`bq_mugi_`）

小麥送了五年的信，自己一封也沒有收過。這條線從她第一次把信交給主角開始，走到水塔頂上看得到天空的夜晚，最後她第一次在主角的房間裡把窗戶關上。主題是她的妹系：她認定的人，她會貼上去，用臉蹭對方的肩膀。

- **一句話**：替一個送了五年信的信差，成為她的收件人。
- **系列 id**：`bq_mugi`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_mugi_end_keep`、`cp_mugi_end_swap`；`flags_none` `cp_mugi_left`；蜂巢・屋頂村，夜。
- **標籤**：整條 `tendency:妹系`、`female_partner`；第 2 步另帶 `tendency:野外`。

**任務點**

1. **收件人**｜at `block` 屋頂村｜條件：開頭｜kind `story`。小麥從郵差包的夾層拿出一封信，收件人欄寫著主角的名字。有 `cp_mugi_end_keep` 時，她說那封寫給自己的信已經投進四號塔頂樓的信箱，這是第二封；有 `cp_mugi_end_swap` 時，她說自己的那封還在包裡，先給主角。她說她送過上萬封信，第一次不知道手該往哪裡放。
   - 當場拆開讀（交涉 10）：成功，她把臉埋在主角的肩膀上蹭了蹭，親密度 +4，`bq_mugi_read`。失敗，她搶回去說回家再讀，親密度 +1。
   - 收下，說回去再看：親密度 +2，`bq_mugi_wait`。
   - 請她念給你聽（誘惑 10）：成功，她念到第三行就停下來，貼到主角的身邊，親密度 +4，`bq_mugi_read`。
   - 完成：`bq_mugi_1`。沒有成人場景。
2. **水塔**｜at `block` 屋頂村（水塔頂）（`tendency:野外` 關掉時改在 四號塔（頂樓她的小房間，窗戶開著））｜條件：`bq_mugi_1`、夜、`not district_state { state: flood }`（原本「不下雨」，AUDIT-events E20）｜kind `choice`。小麥鋪了一條毯子，抬頭看著天空，說她在看得到天空的地方才放得開。
   - 「讓小麥躺平，你翻到她身上」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,mugi]]、`start_position`=並躺（主角是 A）。結果：親密度 +5，`bq_mugi_sky`。
   - 「讓小麥坐到你的膝上，她把臉貼在你的肩窩」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,mugi]]、`start_position`=膝上（小麥是 A，她坐上來，把臉貼在主角的肩窩）。結果：親密度 +5，`bq_mugi_sky`。
   - 只躺著看星星（定力 10）：她靠在主角的肩上睡著，親密度 +3，`bq_mugi_sky`。
   - 完成：`bq_mugi_2`。
3. **關上窗**｜at `block` 四號塔（小麥的小房間）或主角的據點｜條件：`bq_mugi_2`、夜｜kind `choice`。小麥自己提起：她怕被關在室內，可是想試一次，和主角在一起的時候，把門關上。
   - 把門關上、窗戶留著，和小麥面對面做愛，抱著她直到她呼吸慢下來（定力 10）：`adult_scene`：when=always、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,mugi]]、`start_position`=面對面。她抓著主角的衣角，呼吸慢下來之後才放手。`bq_mugi_door`，立起 `bq_mugi_end_sky`（窗戶留著，她仍然選有天空的地方；0bt 補：原本這一項沒有立結局旗標，走完這一項線就停在第 3 步）。
   - 把門窗都關上，讓小麥整個人貼著你，和她做愛（交涉 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=交纏（她從頭到尾貼著主角）；`bq_mugi_closed`，立起 `bq_mugi_end_closed`。失敗：她喘得很快，說想去屋頂，主角陪她爬上去，親密度不變，立起 `bq_mugi_end_sky`。
   - 帶她回屋頂：兩個人在水塔頂坐到天亮，`time +8`，`bq_mugi_end_sky`。
   - 完成：`bq_mugi_3`、`bq_mugi_life_on`。

**結局**（互斥）

- **關得上的窗**（`bq_mugi_end_closed`）：她第一次在室內待到天亮。`npc_desc`：`personality` append：「她現在可以在主角的房間裡把窗戶關上，只是會一直拉著主角的衣角，要到呼吸慢下來才放手。」；`outfit` append：「她的左腳踝上除了褪色的紅繩，又多繫了一條白色的細繩，那是主角送的。」
- **屋頂的毯子**（`bq_mugi_end_sky`）：她仍然選擇有天空的地方。`npc_desc`：`personality` append：「她和主角在一起的時候仍然選屋頂；她在水塔頂放了一條毯子，只有主角上得去。」

**解鎖的日子**（`bq_mugi_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_mugi_roof` 水塔頂的毯子（`tendency:野外`、`cooldown_days` 5） | 小麥 | `bq_mugi_end_sky` | 20% | 近況：「小麥這幾天晚上都在水塔頂待到很晚，毯子是主角送的。」貼文：小麥發「水塔頂的風今天剛好。」（3 小時後） |
| `nl_bq_mugi_window` 開著一條縫（`cooldown_days` 7） | 小麥 | `bq_mugi_end_closed` | 20% | 近況：「小麥最近在四號塔的小房間裡把窗戶關到剩一條縫，睡得比以前久。」貼文：路人發「四號塔那個女生在電梯口站了一分鐘，沒有搭，轉身走樓梯了。」（6 小時後） |
| `nl_bq_mugi_mail` 一封信（`cooldown_days` 10） | 小麥 | `bq_mugi_life_on` | 25% | 近況：「小麥這個月替自己多送了一封信，收件地址是主角的據點。」不發貼文 |

**`feed`**：`{ who: mugi, as: party, text: "今天的信都送完了，最後一封是自己的。", delay_hours: 3 }`（第 3 步結束後）。

---

### 喬「接縫」（`bq_jo_`）

喬的右臂是星旗的軍規義肢，她從來不讓人碰接縫。這條線從主角替她清理肩上的接口開始，走到她穿回那件駁船外套、聽人用命令的口氣叫她長官。主題是她的半機娘：義肢對觸碰很敏感，她比誰都清楚，只是從沒告訴過別人。

- **一句話**：讓一個不肯被碰的老兵，第一次把義肢的接縫交給主角。
- **系列 id**：`bq_jo`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_jo_end_free`、`cp_jo_end_paid`；`flags_none` `cp_jo_sold`；蜂巢・東側（彈殼的樓上），深夜。喬不必在名冊上。
- **標籤**：整條 `tendency:半機娘`、`female_partner`；第 3 步另帶 `tendency:畫報系`。

**任務點**

1. **肩上的接口**｜at `block` 東側（彈殼樓上）｜條件：開頭｜kind `check`。喬把右手的義肢卸下來放在桌上，說接口這幾天一直發熱。有 `cp_jo_end_free` 時，星旗的控制晶片已經拆掉，接口留下一圈新的疤；有 `cp_jo_end_paid` 時，她付清了最後一筆，接口仍然是原廠的外殼。
   - 替她清接縫（醫療 10）：成功，喬的親密度 +5，`bq_jo_clean`；失敗，她自己動手，說「麻煩」，親密度 +1。
   - 問她願不願意讓你多看一下（交涉 13）：成功，她沉默很久，把手指搭在主角的手腕上，親密度 +4，`bq_jo_clean`。
   - 什麼都不問，只遞毛巾：親密度 +3，`bq_jo_quiet`。
   - 完成：`bq_jo_1`。沒有成人場景。
2. **冰涼的手**｜at `block` 東側（彈殼樓上）｜條件：`bq_jo_1`、深夜｜kind `choice`。喬把義肢裝回去，右手卻停在主角的手背上，說這一圈的神經比別的地方敏感很多。
   - 「和喬並排躺下，用你的手與口撫摸、舔她的接縫」（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,jo]]、`start_position`=並躺（主角是 A，用手與口撫摸、舔她義肢與皮膚相接的那一圈）。結果：親密度 +5，`bq_jo_arm`。（工單 0is 設計備註：夜課「冰涼的手」在這一場用得到）
   - 「讓喬把你壓在牆上，她左手撐著你的肩，右臂交給你握著」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,jo]]、`start_position`=靠牆（喬是 A，她用左手撐著主角的肩，右臂被主角握住）。結果：親密度 +5，`bq_jo_arm`。
   - 把手拿開，說今晚到這裡就好（定力 10）：喬別過頭說「少囉嗦」，耳根紅到領子，親密度 +3，`bq_jo_arm`。
   - 完成：`bq_jo_2`。
3. **長官**｜at `block` 東側（彈殼樓上）｜條件：`bq_jo_2`、深夜｜kind `choice`。喬把那件駁船駕駛的深藍色防水外套從櫃子裡拿出來穿上，領口的反光條已經褪色。她說被人用命令口氣叫「長官」的時候，她會愣一下，然後不反對，問主角敢不敢。
   - 用平穩的口氣下令（表演 13，`tendency:畫報系`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,jo]]、`start_position`=跪姿（主角站著或坐著，喬跪在面前，夜課「立正」在這一場用得到）。`bq_jo_order`，立起 `bq_jo_end_coat`。
   - 讓她反過來叫你長官（誘惑 13，`tendency:畫報系`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（喬是 A）。`bq_jo_arm2`，立起 `bq_jo_end_coat`。
   - 換我立正（表演 13，`tendency:畫報系`，`tendency:口與吞嚥`；使用者 2026-12-03 加，玩家可以自己選主動用嘴）：主角說今晚換她當長官。喬扣上防水外套的領口，用十個字以內的命令叫主角跪下，主角跪著用嘴服侍她；她一直沒有說「稍息」，直到主角抬頭。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=please、circles=[[$pc,jo]]、`start_position`=跪姿（主角跪在坐在床緣的喬面前，用嘴服侍她；她可以隨時抬手讓主角停下來）。`bq_jo_mouth`，立起 `bq_jo_end_coat`。（工單 0i0 設計備註：檢定與旗標的寫法同「讓她反過來叫你長官」；主角是主動的一方，這一邊主角受到的感載少一點、主動權多一點，數字待平衡）。
   - **退化**（`tendency:口與吞嚥` 關掉）：這個選項要 `tendency:畫報系`（關掉時退化成第 2 步）與 `tendency:口與吞嚥`；`口與吞嚥` 關掉時，喬只是穿著外套坐在床緣，要主角替她按摩肩頸與義肢的接縫，聽她一句一句下完今天的最後一次命令，旗標照給（「換我立正」也照這一條退化）。
   - 不玩這個（定力 10）：喬把外套掛回去，坐到床邊，說今晚不用演。立起 `bq_jo_end_arm`。
   - 完成：`bq_jo_3`、`bq_jo_life_on`。
   - **退化**（`tendency:畫報系` 關掉）：外套換成她平常穿的軍綠背心，沒有「長官」那一段，場景改成第 2 步的樣子，不帶 `畫報系`。

**結局**（互斥）

- **外套**（`bq_jo_end_coat`）：她把駁船外套穿回身上。`npc_desc`：`outfit` append：「她現在把那件駁船駕駛的深藍色防水外套穿回身上，領口的反光條重新縫過，背後原本縫部隊徽章的位置，別著一枚主角給的小鐵牌。」；`personality` append：「有人用平穩的命令口氣叫她長官的時候，她會立正，然後耳朵紅到耳根，卻不再說『少囉嗦』。」
- **噴漆**（`bq_jo_end_arm`）：她只想要一條屬於自己的手臂。`npc_desc`：`appearance` append：「她右臂義肢的甲板漆面不再是星旗的橄欖綠，主角陪她用灰色噴漆重漆過，肘關節旁剩一半的序號被她用白漆改寫成一個『J』。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_jo_daylight` 白天走東側（`cooldown_days` 10） | 喬 | `bq_jo_life_on` | 20% | 近況：「喬昨天白天從東側走了一趟，黛比的隊員在路邊敬了禮，她點了一下頭才走。」貼文：路人發「東側今天走過一個穿深藍色外套的背影。」（6 小時後） |
| `nl_bq_jo_coat` 外套的領口（`tendency:畫報系`、`cooldown_days` 7） | 喬 | `bq_jo_end_coat` | 20% | 近況：「喬把外套送去補了領口的反光條，取回來那天，在彈殼多坐了一杯。」貼文：喬發一張外套掛在椅背上的照片，配「補好了。」（4 小時後） |
| `nl_bq_jo_paint` 灰色的右臂（`cooldown_days` 7） | 喬 | `bq_jo_end_arm` | 20% | 近況：「喬的右臂最近又補了一次漆，她說灰色比綠色耐髒。」不發貼文 |

**`feed`**：`{ who: jo, as: party, text: "今天的手臂很順，心情也是。", delay_hours: 4 }`。

---

### 零「貼在耳邊」（`bq_zero_`）

零在現實裡幾乎不開口，一接上網就能連著講十分鐘。這條線把她網內的聲音帶到現實，從只有兩個人的頻道，到月台市車廂裡貼在耳邊的低聲，最後在她每個月聽見聲音的那一晚，讓主角的聲音蓋過牆外的那一個。主題是她的聲音。

- **一句話**：讓一個只在網內開口的潛網者，在現實裡用網內的聲音說話。
- **系列 id**：`bq_zero`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_zero_end_stay`；`flags_none` `cp_zero_crossed`；地下層・月台市（零的車廂），清晨至上午。
- **標籤**：整條 `tendency:聲音`、`female_partner`。

**任務點**

1. **兩個人的頻道**｜at 內海（零自己的頻道）｜條件：開頭｜kind `story`。零在網裡開了一條只有兩個人的頻道，連上之後她講了二十分鐘，講的是每一道蕾絲的名字、哪一道從左邊來。講完她停了很久，問主角：「你聽得到我現在的聲音嗎？」
   - 說聽得到，問她現實裡能不能也這樣（交涉 10）：成功，她沒有回答，頻道一直開到天亮，`time +8`，親密度 +4，`bq_zero_voice`。
   - 請她再講一遍剛才那一段：親密度 +3，`bq_zero_voice`。
   - 完成：`bq_zero_1`。沒有成人場景。
2. **車廂**｜at `block` 月台市（零的車廂）｜條件：`bq_zero_1`、深夜｜kind `choice`。零把膝蓋縮到胸前，坐在車廂地板上，說她想在現實裡用網內的聲音說話，可是她不能被碰到肩膀。
   - 不碰她，躺在她身邊，只用聲音陪她自慰（定力 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,zero]]、`start_position`=並躺（兩個人並肩躺著，主角的手放在身邊，只靠耳語和她自己的手，夜課「咬耳朵」「整夜開麥」在這一場用得到）。她在主角的耳邊說了半個小時。親密度 +5，`bq_zero_ear`。
   - 讓她先碰你（交涉 10）：她用兩根手指碰了主角的手腕，馬上縮回去又碰一次。親密度 +3，`bq_zero_ear`。
   - 完成：`bq_zero_2`。
3. **蓋過去**｜at `block` 月台市（零的車廂）｜條件：`bq_zero_2`、距離第 2 步遊戲內滿 4 週（原本：遊戲內的每月「聽見」那一晚，QUESTS 的 `cp_zero_` 每四週的事件）｜kind `choice`。這一晚牆外的聲音又來了，零把接頭遞給主角，說她想知道，有沒有人的聲音蓋得過去。
   - 貼著她的額頭，一整晚在她耳邊說話，再面對面和她做愛（定力 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,zero]]、`start_position`=面對面（兩個人貼著額頭，接頭相連，主角的聲音在她的耳邊從頭到尾沒有停過）。那一晚，零在內海裡寬裕了一些。`bq_zero_end_voice`。（工單 0is 設計備註：零在內海的 RAM 上限這一晚多出一格，只限這個晚上）
   - 念一首她寫的頻道名單：零說出她從來沒告訴過別人的第一道蕾絲的名字，`bq_zero_end_quiet`。
   - 失敗：她自己把接頭拔掉，親密度不變，立起 `bq_zero_end_quiet`。
   - 完成：`bq_zero_3`、`bq_zero_life_on`。

**結局**（互斥）

- **現實的聲音**（`bq_zero_end_voice`）：她說完才發現自己講了那麼久，沒有停下來。`npc_desc`：`personality` append：「她現在在主角面前也會連續講十分鐘，用的是和網內一樣的語氣，只有在主角的耳邊才會這樣，在別人面前她仍然只點頭和搖頭。」
- **靠過來**（`bq_zero_end_quiet`）：她把頭靠在主角的肩膀上，沒有移開。`npc_desc`：`personality` append：「她被主角碰到肩膀時不再僵住，會把頭靠過去；換成別人碰她，她還是會動不了。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_zero_channel` 兩個人的頻道（`tendency:聲音`、`cooldown_days` 5） | 零 | `bq_zero_life_on` | 25% | 近況：「零這個月每天都開那條只有兩個人的頻道，有時整夜沒有說話，只是開著。」貼文：零發「頻道今晚也開著。」（3 小時後） |
| `nl_bq_zero_name` 取名字（`cooldown_days` 8） | 零 | `bq_zero_end_voice` | 20% | 近況：「零替最近遇到的一道蕾絲取了名字，念給主角聽過之後才寫進筆記。」不發貼文 |
| `nl_bq_zero_teastand` 月台茶攤（`cooldown_days` 10） | 零 | `bq_zero_end_quiet` | 20% | 近況：「零這次到月台茶攤點餐，她指了指菜單，沒有點頭也沒有搖頭，老闆自己看懂了。」貼文：路人發「茶攤最裡面那位，旁邊留了一張空椅子。」（6 小時後） |

**`feed`**：`{ who: zero, as: party, text: "今晚的頻道，有人在。", delay_hours: 2 }`。

---

### 澄「那一圈」（`bq_cheng_`）

澄迷的是金屬與皮膚相接的那一圈。這條線讓他把這件事說完整：從替主角的接頭做紀錄，到他自己左手背那塊燙傷疤，最後他為主角做了一個小接頭。主題是他的戀物，不寫手術的過程，只寫結果。

- **一句話**：陪一個迷接縫的改造師，說出他為什麼迷。
- **系列 id**：`bq_cheng`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_cheng_end_heir`、`cp_cheng_end_license`；`flags_none` `cp_cheng_exposed`；縫縫診所的地下室（有 `cp_cheng_end_license` 時是他新開的診所），夜晚。主角身上至少一件義體。
- **標籤**：整條 `tendency:戀物`、`femboy_partner`。

**任務點**

1. **紀錄**｜at `block` 四號塔（縫縫診所）或他的診所｜條件：開頭｜kind `story`。澄拿出一本他自己訂的冊子，每一頁貼著他處理過的接頭的照片和編號。他問主角能不能替他拍一張接縫的照片，不拍臉。
   - 讓他拍（交涉 10）：成功，他拍了二十分鐘，每一張都蹲下來對焦，親密度 +4，`bq_cheng_photo`。
   - 問他留這些做什麼：他說因為接縫是人和東西第一次說好要一起用的地方，他不想忘。親密度 +3，`bq_cheng_photo`。
   - 完成：`bq_cheng_1`。沒有成人場景。
2. **手背**｜at 同上｜條件：`bq_cheng_1`、夜晚｜kind `choice`。澄第一次沒有看主角的義體，他把自己左手背那塊硬幣大小的燙傷疤伸過來，說這是他第一個迷上的接縫：皮膚和疤相接的地方。
   - 「和澄並排躺下，用你的手與口撫摸、舔他手背的疤和你自己的接頭」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,cheng]]、`start_position`=並躺（主角是 A，用手與口撫摸、舔他手背的疤和主角自己的接頭）。親密度 +5，`bq_cheng_scar`。（工單 0is 設計備註：夜課「冰涼的手」用得到）
   - 「讓澄坐到你的膝上，他的手指一直撫摸你的接縫」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=膝上（澄是 A，他坐在主角的膝上，手指一直撫摸主角的接縫，沒有離開）。親密度 +5，`bq_cheng_scar`。
   - 只握住他的手：澄說他第一次有人碰那塊疤的時候沒有想著要拆開它，親密度 +3，`bq_cheng_scar`。
   - 完成：`bq_cheng_2`。
3. **接頭**｜at 同上｜條件：`bq_cheng_2`、夜晚｜kind `choice`。澄用了一個星期，替主角做了一個小的接頭，拇指大，可以裝在義體的插槽上。
   - 把接頭裝進你義體的插槽，讓他用手與口撫摸、舔那一圈（義體學 13，他擲）：成功，`adult_scene`：when=always、gate=ai、nature=mutual、role=none、goal=none、`start_position`=面對面（澄用手與口撫摸、舔主角義體接頭的那一圈；夜課的「插槽」道具用得到）。立起 `bq_cheng_end_ring`。
   - 收下，不裝：澄點頭說他早就想到你會這樣說，把接頭收進冊子夾層，立起 `bq_cheng_end_log`。
   - 反問他想不想要一個：他戴上主角給的小銀環，環扣在他的左手背燙傷疤旁邊，立起 `bq_cheng_end_ring`。
   - 完成：`bq_cheng_3`、`bq_cheng_life_on`。

**結局**（互斥）

- **銀環**（`bq_cheng_end_ring`）：他把刻著主角義體編號的銀環戴上，沒有再拿下來。`npc_desc`：`appearance` append：「他的左手背燙傷疤旁邊多了一圈細細的銀環，環上刻著主角的義體編號。」
- **紀錄**（`bq_cheng_end_log`）：他闔上紀錄，先問主角今天感覺怎麼樣。`npc_desc`：`personality` append：「他談起義體的時候偶爾停下來，看主角一眼，問對方今天感覺怎麼樣，而不是只問型號。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_cheng_catalog` 冊子的新頁（`cooldown_days` 7） | 澄 | `bq_cheng_life_on` | 25% | 近況：「澄的冊子多了一頁，只貼了一張照片，沒有編號，標題寫的是主角的名字。」不發貼文 |
| `nl_bq_cheng_ring` 銀環（`tendency:戀物`、`cooldown_days` 8） | 澄 | `bq_cheng_end_ring` | 20% | 近況：「澄今天幫病人縫合的時候，銀環在手術燈下反了一次光，他停下來看了很久才繼續。」貼文：澄發一張手背的特寫，配「今天也有好好戴著。」（3 小時後） |
| `nl_bq_cheng_clinic` 不在地下室（`cooldown_days` 10） | 澄 | `cp_cheng_end_license` 且 `bq_cheng_life_on` | 15% | 近況：「澄的診所今天來了一位老客人，說他的手比以前更穩了。」不發貼文 |

**`feed`**：`{ who: cheng, as: party, text: "新的接頭做好了，戴的人說很合手。", delay_hours: 5 }`。

---

### 潘妮「紅燈」（`bq_penny_`）

潘妮什麼都想看清楚，也習慣在鏡頭前被人看；義眼錄影的紅光亮著的時候她比平常大膽，關掉之後反而不知道手該放哪。這條線讓她把紅光關掉，再決定留不留下那一段錄影。主題是她的窺視：她要看，也要在鏡頭前被看。

- **一句話**：陪一個習慣被鏡頭看著的記者，關掉紅光之後，仍然被看著。
- **系列 id**：`bq_penny`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_penny_end_win`、`cp_penny_end_short`；`flags_none` `cp_penny_sold`；蜂巢・西棟（潘妮的出租房），夜晚。
- **標籤**：整條 `tendency:窺視`、`female_partner`。

**任務點**

1. **關機**｜at `block` 西棟（潘妮的房間）｜條件：開頭｜kind `story`。潘妮把義眼的錄影功能關掉，紅光滅了，她站在滿牆的紅線與便條紙前面，雙手不知道往哪裡放，問主角：「現在我看起來怎麼樣？」
   - 說實話（交涉 10）：成功，她笑得比直播時還大聲，親密度 +4，`bq_penny_off`。
   - 說「我喜歡你關掉之後的樣子」：親密度 +4，`bq_penny_off`。
   - 完成：`bq_penny_1`。沒有成人場景。
2. **你看著我**｜at `block` 西棟（潘妮的房間）｜條件：`bq_penny_1`、夜晚｜kind `choice`。潘妮說她想試試：沒有鏡頭、沒有觀眾，只有主角在看。
   - 看著她，什麼都不錄（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,penny]]、`start_position`=面對面（主角看著她，她知道自己被看著，這一場沒有直播）。親密度 +5，`bq_penny_seen`。
   - 讓她用義眼錄下來，只給她自己看（交涉 10，雙方情願）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=footage、circles=[[$pc,penny]]、`start_position`=從後面。敘述：素材只保存在她的義眼裡，不上傳、不給別人看。親密度 +5，`bq_penny_rec`。
   - 讓她自己決定：親密度 +3，她把義眼蓋上一片黑色的貼紙，`bq_penny_seen`。
   - 完成：`bq_penny_2`。
3. **這段不播**｜at `block` 西棟（潘妮的房間）｜條件：`bq_penny_2`、夜晚｜kind `choice`。潘妮把一張晶片放在桌上，問主角要留下，還是刪掉。有 `bq_penny_rec` 時她說晶片裡是那一晚她用義眼錄的那一小段；沒有時她說那一晚什麼都沒錄，晶片裡是她替主角剪的、兩個人一起看過的訪談。
   - 留下，只有兩個人看得到（交涉 10）：`bq_penny_end_keep`。
   - 一起看完，然後刪掉（定力 10）：`bq_penny_end_delete`。
   - 讓她決定：她說她不播，但想留著，`bq_penny_end_keep`，親密度 +2。
   - 完成：`bq_penny_3`、`bq_penny_life_on`。

**結局**（互斥）

- **留下**（`bq_penny_end_keep`）：她看著主角，義眼沒有亮紅燈。`npc_desc`：`appearance` append：「她右眼義眼的虹膜外圈在她看著主角的時候，不再變成錄影的紅色，維持原本的藍色。」
- **刪掉**（`bq_penny_end_delete`）：她關掉義眼的錄影，把剩下的話只說給主角聽。`npc_desc`：`personality` append：「她現在在直播結束之後，會先向主角說一句今天哪一句話說得不夠誠實，才把義眼的錄影關掉。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_penny_redlight` 紅光（`tendency:窺視`、`cooldown_days` 6） | 潘妮 | `bq_penny_end_keep` | 20% | 近況：「潘妮今天直播的時候，有一段時間紅光是暗的，她沒有解釋。」貼文：潘妮發「剛才停了十秒，是想到一件事。」（2 小時後） |
| `nl_bq_penny_honest` 說實話（`cooldown_days` 5） | 潘妮 | `bq_penny_end_delete` | 25% | 近況：「潘妮在直播之後多說了一句更正，說她今天有一句話的證據還不夠。」貼文：潘妮發「更正一下，今天有一句話的證據還不夠。」（1 小時後） |
| `nl_bq_penny_door` 門鎖（`cooldown_days` 10） | 潘妮 | `bq_penny_life_on` | 15% | 近況：「潘妮房間的門鎖換了新的，鑰匙多打了一把給主角。」不發貼文 |

**`feed`**：`{ who: penny, as: party, text: "今天有一段沒有播的，我覺得比會播的好看。", delay_hours: 3 }`。

---

### 奈奈「記帳」（`bq_nana_`）

奈奈在每一次靠近之前都先算好誰欠誰，讓對方欠她一次，或者她欠對方一次，她才覺得安心。這條線讓她第一次主動欠主角，再讓帳算平，然後在帳平了之後，她發現自己想要由自己主導。主題是她的恩與債，後面揭開潛在的支配。

- **一句話**：陪一個習慣記帳的跑腿，把帳算平，再看她要不要繼續記。
- **系列 id**：`bq_nana`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_nana_end_abacus`、`cp_nana_end_ninth`、`cp_nana_end_rival`、`cp_nana_end_leave`；`flags_none` `cp_nana_exposed`；舊港・賭船「福星」的艙房，或她的新場子，深夜。
- **標籤**：整條 `tendency:恩與債`、`female_partner`；第 3 步另帶 `tendency:支配`。

**任務點**

1. **欠條**｜at `block` 舊港・碼頭，`facility`：賭船「福星」（艙房；⚠ 待補設施 id）或她的新場子｜條件：開頭｜kind `choice`。奈奈把一張欠條推到主角面前，說她欠主角一次，數目她寫好了。
   - 收下欠條：親密度 +3，`bq_nana_owe`。
   - 撕掉欠條（交涉 13）：成功，她盯著碎紙很久，說不算平的帳她睡不著，親密度 +2，`bq_nana_tear`；失敗，她另外寫了一張，親密度 +1，`bq_nana_owe`。
   - 說你欠我一個晚上：奈奈笑了一下，把欠條折起來收進口袋，`bq_nana_owe`，親密度 +3。
   - 完成：`bq_nana_1`。沒有成人場景。
2. **算平**｜at 同上｜條件：`bq_nana_1`、深夜｜kind `choice`。奈奈拿出帳本，翻到寫著主角名字的那一頁，說她今晚要把這一頁算平。她說算平的方法由主角決定。
   - 「把奈奈抱起來，她踮著腳，雙手勾住你的脖子」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=please、circles=[[$pc,nana]]、`start_position`=抱起來（主角是 A，她踮著腳，把手勾在主角的脖子上）。親密度 +5，`bq_nana_even`。
   - 照她說的算：她把帳本裡的一行劃掉，說今晚已經平了，親密度 +3，`bq_nana_even`。
   - 問她算平之後想要什麼（交涉 13）：成功，她說不出口，`bq_nana_ask`。敘述：（工單 0in 設計備註：進第 3 步的時候多一個選項。）
   - 完成：`bq_nana_2`。
3. **換手**｜at 同上｜條件：`bq_nana_2`、深夜｜kind `choice`。帳算平之後，奈奈第一次沒有笑，她說這一次想要由她主導。
   - 把主導交給她，讓她騎到你身上（夜課「交給你」，`tendency:支配`）：`adult_scene`：when=always、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,nana]]、`start_position`=騎乘（奈奈是 A）。親密度 +5，`bq_nana_lead`。
   - 搶回主動（夜課「換我在上面」，誘惑 13，`tendency:支配`）：成功，主動權回到主角手上，奈奈笑著說「哥哥好壞」，`bq_nana_lead`，`start_position`=從後面。
   - 問她想不想再欠一次：她愣一下，把手縮回口袋，`bq_nana_owe2`。
   - 接過她推來的帳本（`not content_on { tag: "tendency:支配" }`）：她把帳本推給主角，說以後不記了，`bq_nana_lead`。
   - 完成：`bq_nana_3`。
4. **不記帳**｜at `block` 舊港・碼頭，`facility`：賭船「福星」（⚠ 待補設施 id）或她的新場子｜條件：`bq_nana_3`、深夜｜kind `choice`。奈奈把帳本放進抽屜，鎖上，鑰匙放在主角的手裡。
   - 收下鑰匙：`bq_nana_end_even`。
   - 還給她，說帳本由她自己留著：`bq_nana_end_owe`。
   - 完成：`bq_nana_4`、`bq_nana_life_on`。

**結局**（互斥）

- **不記帳**（`bq_nana_end_even`）：她闔上帳本，沒有報價。`npc_desc`：`personality` append：「她和主角之間不再記帳；替主角點菸或倒茶的時候沒有報價，也不先叫那一聲哥哥姐姐。」
- **仍然記著**（`bq_nana_end_owe`）：她把那張欠條折成一小塊，塞進錶帶底下。`npc_desc`：`outfit` append：「她左手腕上的金錶多打了一個孔，她把她自己寫的那張欠條折成一小塊，塞在錶帶底下。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_nana_table` 福星的牌桌（`cooldown_days` 7） | 奈奈 | `bq_nana_life_on` | 25% | 近況：「奈奈今晚在福星連輸兩把，第三把她沒有上桌，說有人在等她。」貼文：路人發「她下桌的時候塞了一枚籌碼給荷官。」（4 小時後） |
| `nl_bq_nana_key` 抽屜的鑰匙（`cooldown_days` 10） | 奈奈 | `bq_nana_end_even` | 20% | 近況：「奈奈把抽屜的備用鑰匙也交給主角，說裡面現在只有幾張舊欠條。」不發貼文 |
| `nl_bq_nana_wrist` 錶帶（`cooldown_days` 8） | 奈奈 | `bq_nana_end_owe` | 20% | 近況：「奈奈今天在海棠樓替人跑腿，有人看見她的錶帶底下露出一角紙。」不發貼文 |

**`feed`**：`{ who: nana, as: party, text: "今晚沒有記任何一筆。", delay_hours: 2 }`。

---

### 琥珀「第七張面具」（`bq_amber_`）

琥珀有六張人格面具，每一張貼著名字，客人點哪一張就是哪一張。她替自己取了新的名字之後，下班時被問的是「你想要怎麼樣」。這條線從她被擺放開始，走到她自己寫下第七張面具的劇本。主題是她的人偶，後面揭開角色扮演。

- **一句話**：陪一個戴過六張面具的人，替自己寫第七張。
- **系列 id**：`bq_amber`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_amber_named`；`flags_none` `fx_monroe_lost`（有 `cp_amber_bare` 時不看這一條）；四十二番街・中城段・北（半夢的休息室）或主角的據點，深夜。
- **標籤**：整條 `tendency:人偶`、`female_partner`；第 3 步另帶 `tendency:角色扮演`。

**任務點**

1. **新的名字**｜at `block` 半夢（休息室）或主角的據點｜條件：開頭｜kind `story`。琥珀用她替自己取的名字自我介紹了一次，像第一次認識主角。她問主角：「這個名字，你念得出來嗎？」
   - 念出來（定力 10）：成功，她把眼鏡摘下來放在桌上，親密度 +4，`bq_amber_name`。
   - 念錯了，請她再說一次：親密度 +3，`bq_amber_name`。
   - 完成：`bq_amber_1`。沒有成人場景。
2. **擺放**｜at 同上｜條件：`bq_amber_1`、深夜｜kind `choice`。琥珀下班後把晶片鎖進鐵盒，坐在床沿，說她習慣被擺放，也習慣替別人安排，這一晚她想知道，沒有客人點單的時候，自己會想被擺成什麼樣子。
   - 「叫琥珀跪下，由你指示她換每一個姿勢」（誘惑 10）：琥珀坐起來，說原來沒有人點單的時候，她想被擺成這樣，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,amber]]、`start_position`=跪姿（主角站著或坐著，她照主角的指示跪下，主角每換一個姿勢都問她「這樣可以嗎」）。親密度 +5，`bq_amber_posed`。
   - 「讓琥珀替你擺好姿勢，再由她自己動」（交涉 10）：琥珀坐起來，說這是她第一次替自己安排，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（琥珀是 A，她替主角擺好姿勢之後才自己動）。親密度 +5，`bq_amber_posed`。
   - 問她想被擺成什麼樣子（調查 13）：成功，她說了第一個沒有人點過的姿勢，親密度 +4，`bq_amber_ask`。敘述：（工單 0in 設計備註：進第 3 步的時候多一個選項。）
   - 完成：`bq_amber_2`。
3. **第七張面具**｜at 同上｜條件：`bq_amber_2`、深夜｜kind `choice`。琥珀把冊子最後一頁翻出來，上面寫了一行標題，沒有人物，沒有台詞。她說她想寫一張不是為客人寫的面具。
   - 挑一個角色，用她寫的台詞陪她演，演到面對面和她做愛（表演 13，`tendency:角色扮演`，夜課「換成你喜歡的」用得到）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,amber]]、`start_position`=面對面。主角挑一個角色，她用自己寫的台詞回應。`bq_amber_end_script`。
   - 不演，只陪她把劇本寫完：兩個人寫到天亮，`time +8`，`bq_amber_end_script`，親密度 +4。
   - 請她不要寫，什麼都不扮：她把冊子闔上，`bq_amber_end_plain`。
   - 完成：`bq_amber_3`、`bq_amber_life_on`。
   - **退化**（`tendency:角色扮演` 關掉）：劇本只寫她自己的日常，場景改成第 2 步的樣子，不帶 `角色扮演`。

**結局**（互斥）

- **劇本**（`bq_amber_end_script`）：她把冊子翻到最後一頁，交給主角。`npc_desc`：`personality` append：「下班之後，她偶爾會在冊子的最後一頁寫下一場戲的開頭，交給主角，由對方主導怎麼演下去。」
- **素顏**（`bq_amber_end_plain`）：她把黑色髮繩解下來，頭髮落在背上。`npc_desc`：`appearance` append：「她下班後把頭髮放下來，不再用黑色髮繩綁成低馬尾，髮尾剛好落在背部的中間。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_amber_swim` 游泳的第十二個勾（`cooldown_days` 14） | 琥珀 | `bq_amber_life_on` | 20% | 近況：「琥珀在冊子最後一頁的表上又打了一個勾，這一次是游完一個來回。」貼文：琥珀發「學會了一件沒有任何一張面具會的事。」（5 小時後） |
| `nl_bq_amber_script` 一場戲（`tendency:角色扮演`、`cooldown_days` 8） | 琥珀 | `bq_amber_end_script` | 20% | 近況：「琥珀這個月在冊子裡又多寫了兩場戲，標題都只有一個詞。」不發貼文 |
| `nl_bq_amber_hair` 綁起來的頭髮（`cooldown_days` 10） | 琥珀 | `bq_amber_end_plain` | 20% | 近況：「琥珀今天上班前，在休息室的鏡子前停了很久，然後把頭髮綁了起來。」貼文：夢露發「我們家妹妹今天的髮型很好看。」（6 小時後，`audience: { knows: amber }`） |

**`feed`**：`{ who: amber, as: party, text: "今天我自己選了要演誰。", delay_hours: 4 }`。

---

### 燈「安可」（`bq_akari_`）

燈的歌是她最看重的東西，她站上台的時候最放得開，被人喊安可、被人用應援的聲音包住，是她最誠實的反應。這條線的最後一步揭開另一件她沒有想過的事：她唱歌靠嘴和喉嚨，嘴唇與舌頭被碰到的時候，反應比她以為的更大。主題是她的偶像，後面揭開口與吞嚥。

- **一句話**：替地下偶像在空的舞台上喊一次安可，再看她想怎麼收場。
- **系列 id**：`bq_akari`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_akari_end_top`；`flags_none` `cp_akari_end_company`；櫻町・千本通（地下二階的後台），深夜。
- **標籤**：整條 `tendency:偶像`、`female_partner`；第 3 步另帶 `tendency:口與吞嚥`。

**任務點**

1. **空的觀眾席**｜at `block` 櫻町・千本通，`facility`：地下二階（⚠ 待補設施 id；散場後）｜條件：開頭｜kind `story`。散場之後，燈把觀眾席的燈全部關掉，只留舞台上一盞，站在台中央，說：「你喊一次安可，我就唱一首沒有發表過的。」
   - 大聲喊安可（表演 10）：成功，她笑著唱完一整首，親密度 +4，`bq_akari_encore`。
   - 只拍手：親密度 +3，`bq_akari_encore`。
   - 完成：`bq_akari_1`。沒有成人場景。
2. **應援**｜at `block` 櫻町・千本通｜條件：`bq_akari_1`、深夜｜kind `choice`。燈回到休息室，說被人用應援的聲音包住的時候，她最沒有辦法說謊。她問主角能不能再喊一次，這一次靠近一點。
   - 在她耳邊喊應援，讓她背靠著後台的鏡子，和她做愛（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=please、circles=[[$pc,akari]]、`start_position`=靠牆（主角是 A，燈背靠著後台的鏡子）。親密度 +5，`bq_akari_cheer`。（工單 0is 設計備註：夜課「咬耳朵」用得到）
   - 讓她主導，由她騎到你身上（交涉 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（燈是 A，她像站在台上一樣，雙手撐在主角的胸口）。親密度 +5，`bq_akari_cheer`。
   - 只幫她倒一杯水：親密度 +3，`bq_akari_cheer`。
   - 完成：`bq_akari_2`。
3. **嗓子啞了**｜at 同上｜條件：`bq_akari_2`、深夜（原本：一場公演之後的深夜）｜kind `choice`。連唱兩場之後燈的嗓子啞了，她把喉糖丟給主角，說自己不想吃，嘴唇卻一直在動。她第一次說：「我喜歡你碰這裡。」她自己也不知道為什麼。
   - 遞一杯溫水，什麼也不做（定力 10）：親密度 +3，`bq_akari_water`。
   - 說你也喜歡，用手托住她的後腦，讓她跪到你面前用嘴服侍你（誘惑 13，`tendency:口與吞嚥`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=please、circles=[[$pc,akari]]、`start_position`=跪姿（燈跪在主角面前，用嘴服侍；主角的手托著她的後腦，她可以隨時停下來）。她揭開了自己喜歡的事。`bq_akari_mouth`。
   - 讓她先決定要不要（交涉 10，`tendency:口與吞嚥`）：她看了很久，點了頭。`adult_scene` 同上，`bq_akari_mouth`。
   - 「換你主動，蹲到她面前用嘴服侍她」（誘惑 13，`tendency:口與吞嚥`；使用者 2026-12-03 加，玩家可以自己選主動用嘴）：主角把她手上的喉糖拿走，說今天換自己碰她喜歡的地方，先吻她的嘴唇與喉嚨，再蹲下去用嘴服侍她；她嗓子啞了，只能用氣音回應，手指插進主角的頭髮裡。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=please、circles=[[$pc,akari]]、`start_position`=跪姿（主角跪在坐在後台椅子上的燈面前，用嘴服侍她；她的手可以隨時按住主角的肩讓主角停下來）。親密度 +5，`bq_akari_mouth`。敘述：（工單 0i0 設計備註：檢定與親密度的寫法同「接著她的話」；主角是主動的一方，這一邊主角受到的感載少一點、主動權多一點，數字待平衡）
   - **退化**（`tendency:口與吞嚥` 關掉）：燈只是請主角替她按摩喉嚨，並且在耳邊聽她唱完一整首沒有發表過的歌，旗標照給（主動用嘴的那一項也照這一條退化）。
   - 完成：`bq_akari_3`。
4. **安可**｜不寫 at｜條件：`bq_akari_3`｜kind `story`。燈在地下二階的正式場次上，把那首沒有發表過的歌排進了安可。第一排最右邊的位子，她留給主角。
   - 在場：她唱完看向主角那一桌，`bq_akari_end_encore`。
   - 沒有去：她回家之後在門把上掛了一袋喉糖，親密度 −3，`bq_akari_end_quiet`。
   - 完成：`bq_akari_4`、`bq_akari_life_on`。

**結局**（互斥）

- **寫給你的安可**（`bq_akari_end_encore`）：她把寫著主角名字縮寫的貼紙，貼在電吉他的背面。`npc_desc`：`outfit` append：「她背的二手電吉他背面多了一張新的貼紙，上面是主角名字的縮寫，貼得很小。」
- **看向台下**（`bq_akari_end_quiet`）：她先往台下看了主角那一桌一眼，才拿起麥克風。`npc_desc`：`personality` append：「被人喊安可的時候，她現在會先往台下看主角所在的那一桌，才拿起麥克風。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_akari_newsong` 新歌（`cooldown_days` 7） | 燈 | `bq_akari_life_on` | 25% | 近況：「燈這個月在練團室錄了第五十一遍副歌，錄完把檔案命名為主角的名字。」貼文：燈發「副歌終於定了。」（3 小時後） |
| `nl_bq_akari_lozenge` 喉糖（`tendency:口與吞嚥`、`cooldown_days` 8） | 燈 | `bq_akari_mouth` | 15% | 近況：「燈現在包包裡的喉糖，一半是自己的，一半是準備給主角的。」不發貼文 |
| `nl_bq_akari_guestlist` 招待名單（`cooldown_days` 10） | 燈 | `bq_akari_life_on` | 25% | 近況：「燈在下一場公演的招待名單最上面，寫了主角的名字。」貼文：路人發「後台入口那張名單，第一行畫了星號。」（8 小時後） |

**`feed`**：`{ who: akari, as: party, text: "今晚的安可，是唱給一個人聽的。", delay_hours: 3 }`。

---

### 真白「口令」（`bq_mashiro_`）

真白從小聽口令長大，「接上去」「放開」「再一次」這類短短的指令一下來，她的身體比腦子先動。這條線讓她在一個平穩的聲音下完成一件事，再第一次自己下指令。主題是她的服從：這是成年人之間，她自己要求、自己選擇的關係。

- **一句話**：讓一個只聽口令的機師，第一次說「我想要」。
- **系列 id**：`bq_mashiro`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_mashiro_free`；`flags_none` `cp_mashiro_taken`；舊港・碼頭（真白的車廠後間），夜晚。
- **標籤**：整條 `tendency:服從`、`female_partner`。

**任務點**

1. **順序**｜at `block` 舊港・碼頭（車廠）｜條件：開頭｜kind `story`。真白在睡前做她的伸展、檢查、保養，被主角打斷之後，她從第一步重來。主角請她今晚照主角說的順序做，由主角下口令。
   - 用平穩的聲音下口令（表演 10）：成功，她每一個動作都停在剛好的位置，親密度 +4，`bq_mashiro_order`。
   - 讓她自己做完，只陪著：親密度 +3，`bq_mashiro_watch`。
   - 完成：`bq_mashiro_1`。沒有成人場景。
2. **接上去**｜at `block` 舊港・碼頭（車廠後間）｜條件：`bq_mashiro_1`、夜晚｜kind `choice`。真白站在駕駛座改成的床前，說她希望今晚也由主角來說口令。她先說清楚：「『停下』我會自己說，聽到就停。」
   - 由你對她下口令，從後面插入她做愛，她說「停下」你就停（表演 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,mashiro]]、`start_position`=從後面（主角是 A，口令短而平穩：「接上去」「放開」「再一次」，真白每一句都照做（「接上去」是主角從後面進入她，「放開」是主角停下並鬆開手，「再一次」是重新進入她再做一次），說「停下」就立刻停）。親密度 +5，`bq_mashiro_ordered`。
   - 不用口令，只用名字叫她（交涉 13）：成功，她在原地站了十秒，不知道下一步是什麼，然後自己走過來，`adult_scene` 同上，`start_position`=面對面。親密度 +5，`bq_mashiro_ordered`。
   - 問她「停下」之外還想不想要別的字（交涉 10）：親密度 +3，`bq_mashiro_word`。敘述：（工單 0in 設計備註：第 3 步多一個選項。）
   - 完成：`bq_mashiro_2`。
3. **我想要**｜at 同上｜條件：`bq_mashiro_2`、夜晚｜kind `choice`。真白站在主角面前，手垂在身側，她說這一次她想自己下一個指令，說得很慢，說完等著。
   - 照她的指令做，讓她騎到你身上，由她主導做愛：`adult_scene`：when=always、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（真白是 A，指令由她下，主角照做）。立起 `bq_mashiro_end_voice`。（工單 0is 設計備註：夜課「交給你」用得到）
   - 把問題丟回去，問她想要什麼（交涉 10）：她想了很久，說「我想要你抱我」，立起 `bq_mashiro_end_voice`。
   - 先答應，再問她要不要換一個字（有 `bq_mashiro_word` 時）：她選了一個字，說「這個字，只有你能用」，立起 `bq_mashiro_end_order`。
   - 完成：`bq_mashiro_3`、`bq_mashiro_life_on`。

**結局**（互斥）

- **我想要**（`bq_mashiro_end_voice`）：她說了「我想要」，然後等主角回答。`npc_desc`：`personality` append：「她現在會對主角說『我想要』，說完等著對方的回答，手不再停下來。」
- **只有你能用的字**（`bq_mashiro_end_order`）：她把舊名牌掛回脖子上，背面多了一個字。`npc_desc`：`outfit` append：「她把候補生的舊名牌改成一條細鍊掛在脖子上，名牌背面刻了一個只有主角叫得出來的字。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_mashiro_routine` 睡前的順序（`cooldown_days` 5） | 真白 | `bq_mashiro_life_on` | 25% | 近況：「真白睡前的伸展、檢查、保養最近做到一半，會停下來，等有人說一聲『可以』。」不發貼文 |
| `nl_bq_mashiro_garage` 車廠（`cooldown_days` 8） | 真白 | `bq_mashiro_life_on` | 20% | 近況：「真白在車廠替客人修車的時候，第一次自己說了一句『等我一下』，客人愣了一下才點頭。」貼文：路人發「車廠那位站在門口擦手，好像在等人。」（5 小時後） |
| `nl_bq_mashiro_chain` 名牌（`cooldown_days` 10） | 真白 | `bq_mashiro_end_order` | 20% | 近況：「真白把那條細鍊從領口裡拉出來看了一次，又塞回去。」不發貼文 |

**`feed`**：`{ who: mashiro, as: party, text: "今天做完保養，自己決定了下一件事。", delay_hours: 4 }`。

---

### 雷「位置」（`bq_ray_`）

雷在酒吧裡看見一對人的位置被第三個人換掉的那一刻，視線會停得比誰都久；他自己的感覺三個月就換一個人，習慣由他主導。這條線把「換位置」放到他自己身上，讓他在彈殼的吧台被換下來一次，再在修船廠那艘舊船上，看三個月之後的感覺有沒有淡。主題是他的奪與被奪，也就是搶別人的伴、被別人搶走伴；這條線不牽涉第三個人。

- **一句話**：讓一個總是由他主導的人，被換掉一次位置，再看他留不留得下來。
- **系列 id**：`bq_ray`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_ray_end_told`；`flags_none` `cp_ray_sold`；四十二番街或舊港的酒吧，深夜。
- **標籤**：整條 `tendency:奪與被奪`、`male_partner`。

**任務點**

1. **換位置**｜at `block` 酒吧｜條件：開頭｜kind `choice`。打烊之後，雷把兩杯威士忌推到吧台中間，說他看過太多人換位置，今晚想被換一次，問主角敢不敢坐到他的位置上。
   - 「讓雷背靠吧台的牆，由你在上位主導」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,ray]]、`start_position`=靠牆（主角是 A，雷背靠著吧台的牆）。親密度 +5，`bq_ray_swapped`。（工單 0is 設計備註：夜課「換我在上面」用得到）
   - 「讓雷把你抱起來，照他平常的做法由他主導」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=抱起來（雷是 A，一如平常由他主導；他說今晚被換下來的是他的位置，不是他的習慣，所以主角想讓他主導的話，這一場就由他在上位主導）。親密度 +5，`bq_ray_swapped`。
   - 舉杯，什麼都不換（交涉 10）：成功，雷笑了，說「那就不換」，親密度 +3，`bq_ray_toast`。
   - 完成：`bq_ray_1`。
2. **三個月之後**｜at `block` 舊港・碼頭（修船廠）｜條件：`bq_ray_1`、距離第 1 步遊戲內滿 12 週｜kind `choice`。雷一個人坐在那艘舊船上，說三個月到了。有 `cp_ray_fixed` 時，他的感覺沒有淡，他問主角要不要上船；有 `cp_ray_kept` 或 `cp_ray_his` 時，他的感覺淡了，可是對主角沒有，他說：「你是我唯一一個到第四個月還在的。」
   - 跟雷上船，在船艙做愛，然後說兩個人在一起（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,ray]]、`start_position`=並躺（船艙的床上）。立起 `bq_ray_end_stay`。
   - 跟雷上船，在船艙做愛，然後說只此一次（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,ray]]、`start_position`=並躺（船艙的床上）。立起 `bq_ray_end_brother`。
   - 不上船，只喝酒：立起 `bq_ray_end_brother`，親密度 +3。
   - 完成：`bq_ray_2`、`bq_ray_life_on`。

**結局**（互斥）

- **留下**（`bq_ray_end_stay`）：他把舊船的備用鑰匙掛上了銀鍊。`npc_desc`：`outfit` append：「他脖子上的銀鍊多了一枚小小的鑰匙墜子，那是舊船的備用鑰匙。」
- **兄弟**（`bq_ray_end_brother`）：他笑了一下，沒有接下一句。`npc_desc`：`personality` append：「他仍然三句話有一句在調情，只是對主角的那一句，他說完會先笑一下，不再接下一句。」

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
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_yuzu_end_stage`；`flags_none` `cp_yuzu_taken`；蜂巢・四號塔（柚的房間或主角的據點），夜晚。
- **標籤**：整條 `tendency:性別流動`、`femboy_partner`；第 3 步另帶 `tendency:歡場`；有 `cp_yuzu_held` 時第 3 步多一個帶 `contract_dom` 的選項。

**任務點**

1. **他還是她**｜at `block` 四號塔｜條件：開頭｜kind `choice`。柚抱著膝蓋，問：「前輩，你想叫我他，還是她？」他說他都可以。他說他想知道主角的答案，不是因為他需要，是因為他想聽。
   - 說「叫你自己想要的」（交涉 13）：成功，他第一次沒有遮住臉，說「我再想想」，親密度 +5，`bq_yuzu_ask`。
   - 說「他」或「她」：他笑著接受，親密度 +3，`bq_yuzu_pick`。
   - 完成：`bq_yuzu_1`。沒有成人場景。
2. **換一身**｜at `block` 四號塔（柚的房間）｜條件：`bq_yuzu_1`、夜晚｜kind `choice`。柚把衣櫃裡的衣服攤在床上，白襯衫與短百褶裙、剪裁合身的黑色西裝褲、一件沒有性別之分的深灰色連帽衫，說：「前輩幫我選。」
   - 「挑一件衣服給柚穿上，再讓他坐到你的膝上」（誘惑 10）：你挑的那一件掛回衣架上，和別的分開放，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,yuzu]]、`start_position`=膝上（主角是 A，柚穿著主角挑的那一件）。親密度 +5，`bq_yuzu_dress`。
   - 「讓柚自己挑衣服，穿好後由他跨到你身上」（誘惑 10）：柚把自己挑的那一件掛回衣架上，和別的分開放，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（柚是 A）。親密度 +5，`bq_yuzu_dress`。（工單 0is 設計備註：夜課「交給你」用得到）
   - 說「我想看你穿三件都試一次」：柚笑得臉紅到耳朵，一件一件試，親密度 +3，`bq_yuzu_dress`。
   - 完成：`bq_yuzu_2`。
3. **實技**｜at `block` 四號塔（柚的房間）或主角的據點｜條件：`bq_yuzu_2`、夜晚｜kind `choice`。債已經處理完了，柚卻把那間店面試通知的「實技」那一行指給主角看，說他演練過很多遍，這件事他不承認，可是想讓主角知道。
   - 陪他演一次（誘惑 10，`tendency:歡場`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,yuzu]]、`start_position`=面對面（柚穿黑色緞面的短禮服，在主角面前演出他自己排練好的每一個動作）。`bq_yuzu_show`，立起 `bq_yuzu_end_gown`。
   - 告訴他不用演（交涉 13）：成功，他把手機放在桌上，說「那我想要的是什麼」，親密度 +4，`bq_yuzu_noshow`，立起 `bq_yuzu_end_both`。
   - 把契約書當劇本（有 `cp_yuzu_held` 時，`contract_dom`）：`adult_scene`：when=success、gate=ai、nature=contract、role=holder、goal=none。敘述：主角隨時可以說「到此為止」，柚也可以；關掉 `contract_dom` 時這個選項不出現。立起 `bq_yuzu_end_gown`。
   - 陪他聽那首副歌（`not content_on { tag: "tendency:歡場" }`）：柚指的不是面試通知，是他自己錄的那首副歌，主角陪他聽完，立起 `bq_yuzu_end_both`。
   - 完成：`bq_yuzu_3`。
4. **名字**｜at `block` 櫻町・千本通（地下二階後台）｜條件：`bq_yuzu_3`、黃金時段｜kind `story`。柚在後台把一張新的名牌貼在鏡子上，他自己選的，主角還沒有看過。
   - 有 `bq_yuzu_end_both`：名牌上只寫一個「柚」字，沒有他，也沒有她，柚說這是他想了一個月的答案，親密度 +4。
   - 有 `bq_yuzu_end_gown`：名牌的右下角多了一個黑色的小蝴蝶結，柚說那是只有主角看得懂的記號，親密度 +4。
   - 完成：`bq_yuzu_4`、`bq_yuzu_life_on`。

**結局**（互斥）

- **都可以**（`bq_yuzu_end_both`）：他說都可以，然後看了主角一眼。`npc_desc`：`personality` append：「他現在被叫『他』或『她』都會笑著答應，只有主角開口的時候，他會先看主角一眼，再決定要回哪一種。」
- **黑色的禮服**（`bq_yuzu_end_gown`）：他把那件黑色緞面的短禮服收進衣櫃，說只穿給主角看。`npc_desc`：`outfit` append：「他的衣櫃裡多了一件黑色緞面的短禮服，領口配一條細細的黑色頸帶，只在主角面前穿。」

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
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `cp_shiori_end_live`、`cp_shiori_end_deal`；`flags_none` `cp_shiori_left`；四十二番街・旅館坡（詩織住的商務旅館頂樓），夜晚。
- **標籤**：整條 `tendency:暴露`、`female_partner`。

**任務點**

1. **窗簾**｜at `block` 旅館坡（頂樓的房間）｜條件：開頭｜kind `story`。詩織把窗簾拉開一半，樓下是番街的霓虹，對面的大樓有一扇亮著的窗。她說她從前一直把窗簾拉得很緊，現在不想了。
   - 站在她旁邊，一起看（定力 10）：親密度 +4，`bq_shiori_window`。
   - 替她把窗簾再拉開一點（交涉 10）：成功，她輕輕地「啊」了一聲，親密度 +4，`bq_shiori_window`。
   - 完成：`bq_shiori_1`。沒有成人場景。
2. **玻璃**｜at 同上｜條件：`bq_shiori_1`、夜晚｜kind `choice`。詩織把小鳥無人機放在床頭，燈關著。她說她想站在窗前，被看著，可是不想被陌生人看到。
   - 站在她身後，替她擋住（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,shiori]]、`start_position`=靠牆（詩織面對玻璃，主角是 A，窗簾只拉開她身前的一半寬）。親密度 +5，`bq_shiori_glass`。
   - 拉上窗簾，只留一條縫（交涉 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=膝上（詩織是 A，面對那條縫）。親密度 +5，`bq_shiori_glass`。
   - 都不要，兩個人只是坐在窗邊：親密度 +3，`bq_shiori_glass`。
   - 完成：`bq_shiori_2`。
3. **本台**｜at 同上｜條件：`bq_shiori_2`、夜晚｜kind `choice`。詩織想開一場直播，主題是「窗邊」：鏡頭對著窗外，她坐在窗前說話。她說她想讓全世界看見「有人在她後面」，只有聲音，沒有臉。
   - 站到她身後，人不入鏡，只讓聲音進直播，從後面和她做愛（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,shiori]]、`start_position`=從後面（成人直播的種類與規則照 [MEDIA](../systems/MEDIA.md)，只留聲音與氛圍）。`bq_shiori_end_open`。
   - 只開麥克風，主角只是在房間裡（定力 13）：她對著麥克風說完一整段，`bq_shiori_end_private`。
   - 不開播：她把小鳥放回肩上，說今晚只給一個人看，`bq_shiori_end_private`。
   - 完成：`bq_shiori_3`、`bq_shiori_life_on`。
   - **退化**：整條線帶 `tendency:暴露`，關掉時整條不出現，沒有退化版。

**結局**（互斥）

- **窗邊的直播**（`bq_shiori_end_open`）：她把貼了貼紙的那一面朝向自己，才開始直播。`npc_desc`：`outfit` append：「她肩上的白色小鳥無人機，背面貼了一小片貼紙，那是主角替她選的，她直播時會把有貼紙的那一面朝向自己。」
- **只開麥克風**（`bq_shiori_end_private`）：她關掉鏡頭，只留下麥克風。`npc_desc`：`personality` append：「她開播之前會先問主角今晚想不想被看見，主角說不想的那幾天，她只開麥克風，不開鏡頭。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_shiori_window` 窗邊的單元（`tendency:暴露`、`cooldown_days` 7） | 詩織 | `bq_shiori_end_open` | 25% | 近況：「詩織的『夜間散步』多了一個單元叫『窗邊』，每次只講三十分鐘。」貼文：詩織發「今晚窗邊，有一位聽眾比平常多。」（2 小時後） |
| `nl_bq_shiori_curtain` 窗簾（`cooldown_days` 10） | 詩織 | `bq_shiori_life_on` | 20% | 近況：「詩織這幾天把窗簾拉開的寬度，每天多了一個手掌。」不發貼文 |
| `nl_bq_shiori_mic` 只有麥克風（`cooldown_days` 8） | 詩織 | `bq_shiori_end_private` | 25% | 近況：「詩織今晚的直播只有聲音，留言區有人猜她是不是換了房間。」貼文：路人發「今晚的聲音比平常更近。」（3 小時後） |

**`feed`**：`{ who: shiori, as: party, text: "今晚的窗，只開給想看的人。", delay_hours: 3 }`。

---

## 3. 中間人六位

中間人的親密任務線照通則 1.1 節：**親密度 ≥ 70**，加上她的中間人線的正確最終旗標（`flags_any`）；失敗或離開的結局寫進 `flags_none`（下表）。呈現的是她**傾向裡那一面**，不是她的線的延續：她的線寫她怎麼活下來，這條線寫她在主角面前肯放下什麼。每條 2～3 步，最後一步立 `bq_<名>_life_on`；`<名>` 取 `lian`、`monroe`、`chihaya`、`viv`、`mara`、`eliza`。

| 中間人 | 線 | 主題（傾向） | 步數 | 前提的旗標（`flags_any`） | 排除（`flags_none`） |
|---|---|---|---|---|---|
| 阿蓮 | 櫃檯後面（`bq_lian_`） | 溺愛；豐滿 | 3 | `fx_lian_bought` | `fx_lian_failed` |
| 夢露 | 蘇曼（`bq_monroe_`） | 御姐；歡場 | 3 | `fx_monroe_kept`、`fx_monroe_moved` | `fx_monroe_lost` |
| 白鷺千早 | 規矩（`bq_chihaya_`） | 女僕；支配 | 3 | `fx_chihaya_free`、`fx_chihaya_stay` | `fx_chihaya_left` |
| 薇薇安·柯爾 | 沒有羞辱（`bq_viv_`） | 痛；藥 | 3 | `fx_viv_back`、`fx_viv_burn` | 無 |
| 瑪拉 | 沒有橋的人（`bq_mara_`） | 野外；群與融合 | 3 | `fx_mara_map_rose` | 無 |
| 伊萊莎·瓦爾加 | 鎖與鑰匙（`bq_eliza_`） | 禁慾；束縛 | 3 | `fx_eliza_saw`、`fx_eliza_stay` | `fx_eliza_crossed`、`fx_eliza_reported` |

---

### 阿蓮「櫃檯後面」（`bq_lian_`）

阿蓮替整座蜂巢記了九年的帳，從沒有人替她把帳算完。這條線從主角趁她睡著替她對完帳開始，走到她第一次把床頭小窗的窗簾拉上。主題是她的溺愛與豐滿：她總是先把事情做好再告訴對方，這一次，換主角先做。她的丈夫九年前在九號塔失蹤，等同亡故；這條線不標 `ntr`，文字裡明講那只銀戒指是為他戴的、他不會回來。

- **一句話**：讓一個把全蜂巢都照顧過一遍的人，第一次被人照顧。
- **系列 id**：`bq_lian`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `fx_lian_bought`；`flags_none` `fx_lian_failed`；蜂巢・天井市場（阿蓮雜貨），深夜。
- **標籤**：整條 `tendency:溺愛`、`female_partner`；第 2 步另帶 `tendency:豐滿`。

**任務點**

1. **替她算完**｜at `block` 天井市場（阿蓮雜貨）｜條件：開頭｜kind `check`。打烊之後，阿蓮戴著眼鏡趴在櫃檯上睡著，帳本與終端機各攤開一半。有 `fx_lian_bought_t4` 時，四號塔的債權欄全部畫了圈；有 `fx_lian_bought_t9` 時，九號塔那一欄只有一個數字，旁邊沒有住戶的名字。
   - 替她把剩下的帳對完（調查 10）：成功，隔天她發現帳平了，什麼也沒說，只在主角的碗裡多放一顆滷蛋，親密度 +4，`bq_lian_done`。失敗，算錯一欄，她醒來自己改，親密度 +1。
   - 把她抱到後間，替她蓋上被子（定力 10）：成功，她半夢半醒間說了一句「吃飽沒」，親密度 +4，`bq_lian_carried`。
   - 只熱一碗麵放在她手邊：親密度 +3，`bq_lian_noodle`。
   - 完成：`bq_lian_1`。沒有成人場景。
2. **後間**｜at `block` 天井市場（阿蓮雜貨後間）｜條件：`bq_lian_1`、深夜｜kind `choice`。阿蓮醒來，看見帳本已經收好。她坐在單人床邊，說她從來不知道被人先做好一件事是這種感覺，然後問主角要不要坐下。
   - 「替阿蓮解開圍裙的帶子，把她從床沿抱到你的膝上」（誘惑 10，`tendency:豐滿`）：圍裙掛在椅背上。阿蓮說，明天的帳她晚一點再算。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,lian]]、`start_position`=抱起來（主角是 A，把她從床沿抱到膝上，她的腰與手臂的肉整個陷進主角的手裡）。結果：親密度 +5，`bq_lian_held`。
   - 「讓阿蓮跨到你身上，由她照顧你，一邊問你這樣可以嗎」（誘惑 10，`tendency:豐滿`）：阿蓮起身要去倒水，走到一半又坐回來，說她習慣照顧人，改不掉。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,lian]]、`start_position`=騎乘（阿蓮是 A，一隻手撐在主角的胸口，一邊慢慢地問「這樣可以嗎」）。結果：親密度 +5，`bq_lian_held`。
   - 只坐著，讓她靠在肩上（定力 10）：她靠了很久才說她該去關鐵捲門了，親密度 +3，`bq_lian_held`。
   - 完成：`bq_lian_2`。
   - **退化**（`tendency:豐滿` 關掉）：文字不寫身體的柔軟，只寫她願意被抱；場景照進，不帶 `豐滿`。
3. **窗簾**｜at `block` 天井市場（阿蓮雜貨後間）｜條件：`bq_lian_2`、深夜｜kind `choice`。床頭的小窗正對九號塔的門，她從沒有拉過窗簾。她把戒指轉了一圈，說他不會回來，這件事她九年前就知道了，只是需要一個人在旁邊聽她說完。
   - 聽她說完，不安慰（定力 10）：她說了四十分鐘；`bq_lian_listened`，立起 `bq_lian_end_curtain`。
   - 替她把窗簾拉上（交涉 10）：成功，她第一次在沒有看見那扇門的夜裡睡著；`bq_lian_end_curtain`。失敗，她把窗簾又拉開，說明天再說，立起 `bq_lian_end_window`。
   - 陪她看那扇門，直到天亮：`time +8`，`bq_lian_end_window`。
   - 完成：`bq_lian_3`、`bq_lian_life_on`。沒有成人場景（這一步只寫兩個人說話）。

**結局**（互斥）

- **拉上的窗簾**（`bq_lian_end_curtain`）：她第一次睡過頭。`npc_desc`：`personality` append：「她現在晚上會把床頭小窗的窗簾拉上，偶爾睡到鐵捲門該拉起來的時間才醒，醒來第一句話還是問主角吃飽了沒有。」；`outfit` append：「她把銀戒指穿了一條細鍊，掛在脖子上，藏在圍裙底下。」
- **開著的窗**（`bq_lian_end_window`）：她仍然看著那扇門，但不是一個人看。`npc_desc`：`personality` append：「她仍然每天看著九號塔的門，只是現在櫃檯下面多放了一張給主角坐的矮凳。」

**解鎖的日子**（`bq_lian_life_on`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_lian_stool` 矮凳（`cooldown_days` 7） | 阿蓮 | `bq_lian_end_window` | 25% | 近況：「阿蓮的櫃檯下面多了一張矮凳，她對來買東西的鄰居說那是留給一個常來的人的。」貼文：阿蓮發「今天的麵多煮了一碗。」（3 小時後） |
| `nl_bq_lian_late` 睡過頭（`cooldown_days` 7） | 阿蓮 | `bq_lian_end_curtain` | 25% | 近況：「阿蓮雜貨今天比平常晚了半小時開，四號塔的老人自己從窗戶喊她起床。」貼文：路人發「阿蓮雜貨的鐵捲門今天只拉到一半。」（5 小時後） |
| `nl_bq_lian_ledger` 對完的帳（`tendency:溺愛`、`cooldown_days` 10） | 阿蓮 | `bq_lian_life_on` | 20% | 近況：「阿蓮這個月的帳是兩個人對的，她說比一個人快了三天。」不發貼文 |

**`feed`**：`{ who: lian, as: party, text: "今天開店比較晚，沒什麼，睡得好。", delay_hours: 6 }`（第 3 步結束後）。

---

### 夢露「蘇曼」（`bq_monroe_`）

夢露的人偶都把晶片鎖在自己的櫃子裡，她自己戴過十二年、什麼也不記得。這條線從她第一次在別人面前把晶片放在桌上開始，走到她讓主角叫她從前的名字。主題是她的御姐與歡場：她是慵懶的成熟姐姐，兔女郎與禮服對她很自然，這一次是她自己選擇要不要穿。

- **一句話**：讓一個替所有人保管晶片的人，把自己的那一份交出來看一晚。
- **系列 id**：`bq_monroe`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `fx_monroe_kept`、`fx_monroe_moved`；`flags_none` `fx_monroe_lost`；四十二番街・半夢頂樓的小套房（`fx_monroe_moved` 時是月台市的新半夢），深夜。
- **標籤**：整條 `tendency:御姐`、`female_partner`；第 2 步另帶 `tendency:歡場`。

**任務點**

1. **桌上的晶片**｜at `block` 半夢頂樓｜條件：開頭｜kind `choice`。夢露把一枚舊晶片放在桌上，菸嘴放在旁邊，說她今晚什麼都不戴。有 `fx_monroe_tape_seen` 時她說那捲帶子看完之後，她想知道自己現在是誰；有 `fx_monroe_tape_told` 時她說主角替她挑過能說的，現在她想聽沒有挑過的；有 `fx_monroe_tape_burned` 時她說那十二年她不會再提，但是今晚她想有人在。
   - 陪她看著晶片，什麼都不說（定力 10）：親密度 +4，`bq_monroe_chip`。
   - 把晶片收進她的保管櫃，鑰匙還給她（交涉 10）：成功，她笑了，說「妹妹們都會教人了」，親密度 +4，`bq_monroe_chip`。失敗，她把鑰匙收回口袋，親密度 +1。
   - 問她要不要換個名字叫（誘惑 13）：成功，她沉默了一下，說這個名字很久沒有人叫了，親密度 +5，`bq_monroe_name`。
   - 完成：`bq_monroe_1`。沒有成人場景。
2. **今晚幾位**｜at `block` 半夢頂樓｜條件：`bq_monroe_1`、深夜｜kind `choice`。夢露從衣櫃深處拿出一件她在蜜糖會時穿過的黑色兔女郎裝，說這件她沒有給任何人看過，問主角想不想當今晚的客人。
   - 「照規矩坐下點酒，對夢露說今晚一位，讓她坐到你的腿上斟酒」（表演 13，`tendency:歡場`）：主角照規矩坐下、點酒、對她說「今晚一位」。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,monroe]]、`start_position`=膝上（夢露坐在主角的腿上斟酒，說話尾音拖長）。結果：親密度 +5，`bq_monroe_night`。
   - 「讓夢露自己選你，由她跨到你的腰上」（誘惑 10，`tendency:歡場`）：她說她看了十二年的人，今晚想自己選。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,monroe]]、`start_position`=騎乘（夢露是 A，裹著絲襪的大腿夾在主角的腰側）。結果：親密度 +5，`bq_monroe_night`。
   - 她把兔女郎裝放回去，說今晚不扮（定力 10）：兩個人在窗邊喝完一壺茶，親密度 +3，`bq_monroe_night`。
   - 完成：`bq_monroe_2`。
   - **退化**（`tendency:歡場` 關掉）：沒有兔女郎裝，她只穿睡袍坐在床沿；場景照進，不帶 `歡場`。
3. **名字**｜at `block` 半夢頂樓｜條件：`bq_monroe_2`、深夜｜kind `choice`。天亮前，夢露把菸嘴熄掉，問主角想叫她哪一個名字。
   - 叫她蘇曼（誘惑 13）：成功，她背對著主角站了一會兒，轉過來時眼睛是紅的，`bq_monroe_end_suman`。失敗，她說還是叫夢露吧，立起 `bq_monroe_end_dream`。
   - 叫她夢露：她說這個名字是她自己選的，她也比較習慣，`bq_monroe_end_dream`。
   - 完成：`bq_monroe_3`、`bq_monroe_life_on`。沒有成人場景。

**結局**（互斥）

- **蘇曼**（`bq_monroe_end_suman`）：只有主角在兩個人的時候這樣叫她。`npc_desc`：`personality` append：「她和主角單獨在一起的時候會答應『蘇曼』這個名字，答應之前先把菸嘴放下。」
- **夢露**（`bq_monroe_end_dream`）：她把那件兔女郎裝掛進衣櫃正中間。`npc_desc`：`outfit` append：「她衣櫃裡那件黑色的兔女郎裝不再藏在最深處，掛在旗袍旁邊，她有時會在打烊後穿它下樓。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_monroe_chip` 自己的櫃子（`cooldown_days` 10） | 夢露 | `bq_monroe_life_on` | 20% | 近況：「夢露這個月把自己的晶片也鎖進了保管櫃，鑰匙和人偶們的掛在一起。」貼文：夢露發一張一排鑰匙的照片，配「一人一把。」（4 小時後） |
| `nl_bq_monroe_suman` 老姐妹的茶（`cooldown_days` 7） | 夢露 | `bq_monroe_end_suman` | 20% | 近況：「蜜糖會的老姐妹下午到半夢找夢露喝茶，兩個人在包廂裡笑到有人來敲門。」不發貼文 |
| `nl_bq_monroe_rabbit` 打烊後（`tendency:歡場`、`cooldown_days` 7） | 夢露 | `bq_monroe_end_dream` | 20% | 近況：「夢露昨晚打烊後穿著兔女郎裝下樓，把吧檯擦了一遍才上去。」貼文：夢露發「今天的酒錢，算我的。」（5 小時後） |

**`feed`**：`{ who: monroe, as: party, text: "名字是自己挑的，叫哪一個都可以。", delay_hours: 6 }`。

---

### 白鷺千早「規矩」（`bq_chihaya_`）

千早把所有事都先排到三年以後，唯一不在排程裡的是她自己的夜晚。這條線從她替主角倒茶、先把今晚的規矩說完開始，走到她把規矩的最後一條交給主角寫。主題是她的女僕與支配：她習慣先把規矩定好再放人進來，這一次她問主角，規矩可不可以由對方定。

- **一句話**：讓一個把規矩訂了一輩子的人，把最後一條交給主角。
- **系列 id**：`bq_chihaya`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `fx_chihaya_free`、`fx_chihaya_stay`；`flags_none` `fx_chihaya_left`；櫻町・劇場通（白手套樓上的店長室），黃金時段。
- **標籤**：整條 `tendency:女僕`、`female_partner`；第 2 步另帶 `tendency:支配`。

**任務點**

1. **今晚的規矩**｜at `block` 劇場通（白手套店長室）｜條件：開頭｜kind `check`。千早倒了兩杯茶，把一張寫滿字的紙推到主角面前，上面列了七條今晚的規矩，每一條都是她對自己訂的：茶不能涼、手套不能脫、說「停」就停。有 `fx_chihaya_free` 時，她說公會獨立之後，她第一次不用替任何人排今晚；有 `fx_chihaya_stay` 時，她說自己說話更少了，這七條是她今天說的全部。
   - 一條一條讀完，再問她想加哪一條（交涉 10）：成功，她把茶杯放下，沒有發出聲音，敘述：加了第八條「請你也說一次停」。親密度 +4，`bq_chihaya_rules`。失敗，她把紙收回去，親密度 +1。
   - 把茶喝完，說規矩都照辦：親密度 +3，`bq_chihaya_tea`。
   - 把紙推回去，說今晚不需要規矩（定力 13）：成功，她愣了兩秒，說這是她第一次不知道下一步，親密度 +5，`bq_chihaya_rules`。
   - 完成：`bq_chihaya_1`。沒有成人場景。
2. **請您吩咐**｜at `block` 劇場通｜條件：`bq_chihaya_1`、深夜｜kind `choice`。千早把頭飾拿下來放在書桌上，說她替人服務了十年，從沒有請人吩咐過她。
   - 「坐在椅子上用平穩的口氣下指令，讓千早跪到你面前」（表演 13，`tendency:支配`）：千早把頭飾戴回去，說剛才那些吩咐，她一條都沒有漏。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,chihaya]]、`start_position`=跪姿（主角坐在椅子上，千早跪在面前，白手套沒有脫）。結果：親密度 +5，`bq_chihaya_order`。
   - 「照規矩讓千早面對面坐著，由她一條一條告訴你該做什麼」（誘惑 13，`tendency:支配`）：千早把頭飾戴回去，說規矩你都照做了，沒有要改的地方。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,chihaya]]、`start_position`=面對面（千早是 A，一條一條告訴主角該做什麼，聲音始終很輕）。結果：親密度 +5，`bq_chihaya_order`。
   - 把頭飾替她戴回去，說今晚到這裡就好（定力 10）：她站起來鞠了一個很淺的躬，親密度 +3，`bq_chihaya_order`。
   - 完成：`bq_chihaya_2`。
   - **退化**（`tendency:支配` 關掉）：沒有「規矩與指令」的來回，兩個人只是並肩坐在她的床沿，她第一次把手套脫下來；場景照進，不帶 `支配`。
3. **鐵櫃**｜at `block` 劇場通｜條件：`bq_chihaya_2`、深夜｜kind `choice`。千早打開那個每晚都確認的鐵櫃，不讓主角看裡面，只問主角：如果她不再每晚檢查它，會不會比較輕鬆。
   - 陪她把鐵櫃鎖上，說今晚不看（定力 10）：`bq_chihaya_locked`，立起 `bq_chihaya_end_lock`。
   - 請她把鑰匙掛在自己的脖子上，不要放在抽屜裡（交涉 13）：成功，`bq_chihaya_end_open`。失敗，她把鑰匙放回抽屜，立起 `bq_chihaya_end_lock`。
   - 完成：`bq_chihaya_3`、`bq_chihaya_life_on`。沒有成人場景。

**結局**（互斥）

- **多出來的一條**（`bq_chihaya_end_open`）：她的規矩有了第八條。`npc_desc`：`personality` append：「她現在的規矩單上多了一條，字跡不是她的：每個月有一個晚上，她不訂任何規矩，由主角主導。」；`outfit` append：「她把鐵櫃的鑰匙穿上細鍊，掛在脖子上，藏在制服的領口裡。」
- **鎖好的櫃子**（`bq_chihaya_end_lock`）：她仍然每晚檢查，只是不再一個人。`npc_desc`：`personality` append：「她每晚檢查鐵櫃的時候，如果主角在店長室，她會請主角在旁邊坐著，不用說話。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_chihaya_tea` 兩杯茶（`cooldown_days` 7） | 千早 | `bq_chihaya_life_on` | 20% | 近況：「千早這個月有兩個晚上，店長室多泡了一人份的茶。」貼文：千早發「茶沒有涼。」（3 小時後） |
| `nl_bq_chihaya_rule` 第八條（`tendency:支配`、`cooldown_days` 10） | 千早 | `bq_chihaya_end_open` | 15% | 近況：「千早的規矩單又換了一張新紙，女僕們說上面的字有一行不是會長的筆跡。」不發貼文 |
| `nl_bq_chihaya_glove` 沒有戴手套（`cooldown_days` 7） | 千早 | `bq_chihaya_end_lock` | 20% | 近況：「千早昨天在店長室裡沒有戴手套，被送茶的女僕看到了，女僕假裝沒看到。」不發貼文 |

**`feed`**：`{ who: chihaya, as: party, text: "今天的茶泡得剛好。", delay_hours: 5 }`。

---

### 薇薇安·柯爾「沒有羞辱」（`bq_viv_`）

薇薇安在下午三點開始喝酒，每一次開口都先羞辱別人。這條線從主角發現她第一次什麼都沒說開始，走到她對主角說出一句不帶刺的話。主題是她的痛與藥：她的刺越準她越有精神，酒精讓她比平常誠實一點；這一次，兩樣都拿掉。

- **一句話**：讓一個先把所有人羞辱完才肯幫忙的人，對主角一句羞辱都沒有。
- **系列 id**：`bq_viv`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `fx_viv_back`、`fx_viv_burn`；玻璃岸・別墅區（薇薇安的別墅），下午至深夜。
- **標籤**：整條 `tendency:痛`、`female_partner`；第 2 步另帶 `tendency:藥`。

**任務點**

1. **今天沒有圈紅筆**｜at `block` 別墅區（薇薇安的別墅客廳）｜條件：開頭、下午至深夜（原本：下午三點之後）｜kind `check`。薇薇安的紅筆放在桌上，蓋子沒有打開，當天所有頻道的頭條都沒有圈。她站在獎座牆前，說這面牆她看了六年，今天才第一次注意到最左邊那一座已經發黃。有 `fx_viv_back` 時她說自己這週回去了萬華鏡，卻沒有想羞辱誰；有 `fx_viv_burn` 時她說憑證還在主角手上，母帶的事她今晚不想提。
   - 觀察她哪裡不一樣（街頭直覺 13）：成功，主角說出她沒有喝酒、也沒有嘆氣，她轉過頭看了一眼，說「你終於學會看人了」，親密度 +5，`bq_viv_noticed`。失敗，她說你什麼都沒看到，親密度 +1。
   - 替她倒一杯水放在酒杯旁邊：親密度 +3，`bq_viv_water`。
   - 完成：`bq_viv_1`。沒有成人場景。
2. **批改**｜at `block` 別墅區（薇薇安的別墅客廳或臥室）｜條件：`bq_viv_1`｜kind `choice`。薇薇安把一份稿子丟到主角懷裡，說「批改它」，然後說她想聽別人用她的口氣說話，一次就好。
   - 「讓薇薇安背靠獎座牆，你站著用她的口氣把她從頭羞辱到尾」（表演 13，`tendency:藥`）：主角用她的口氣把她從頭羞辱到尾，每一句都準。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,viv]]、`start_position`=靠牆（主角站著，薇薇安背靠著獎座牆，聽著羞辱，越聽越安靜）。結果：親密度 +5，`bq_viv_sting`。
   - 「讓薇薇安自己羞辱你，再由她跨到你身上」（誘惑 13，`tendency:藥`）：她說她自己來，因為她比任何人都知道哪一句最痛。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,viv]]、`start_position`=騎乘（薇薇安是 A，每一句羞辱都落在主角做對的地方）。結果：親密度 +5，`bq_viv_sting`。
   - 把稿子放回桌上，說今晚不想批改任何東西（定力 10）：她把酒杯放到一邊，親密度 +3，`bq_viv_sting`。
   - 完成：`bq_viv_2`。
   - **退化**（`tendency:藥` 關掉）：她今天滴酒不沾，用一杯咖啡取代白酒；場景照進，不帶 `藥`。

3. **一句好話**｜at `block` 別墅區（薇薇安的別墅）｜條件：`bq_viv_2`、深夜｜kind `choice`。薇薇安坐在沙發上，睡袍的腰帶沒有繫，一直想開口，嘴角往一邊撇了三次，最後說她練習了一個星期，還是說不出口。
   - 等她說完，不催（定力 10）：成功，她說「你這個人，還不算太差。」然後立刻把臉別開，`bq_viv_end_praise`。失敗，她說「算了，明天」，立起 `bq_viv_end_sharp`。
   - 替她說一句你很好（誘惑 13）：成功，她說這句話太直接、太笨，但是不許收回，`bq_viv_end_praise`。失敗，她回一句最傷人的話，然後把酒杯倒滿，立起 `bq_viv_end_sharp`。
   - 完成：`bq_viv_3`、`bq_viv_life_on`。沒有成人場景。

**結局**（互斥）

- **一句好話**（`bq_viv_end_praise`）：她開始對主角說實話，而且不帶羞辱。`npc_desc`：`personality` append：「她對主角說話的時候不再先羞辱，改成先沉默兩秒，然後才說出她真正想說的那一句。」
- **刺還在**（`bq_viv_end_sharp`）：她的毒舌留在原地，只是不再對主角用。`npc_desc`：`personality` append：「她對所有人仍然先羞辱一遍，只有對主角，羞辱完之後會補一句『這樣你懂了嗎』。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_viv_pen` 蓋著的紅筆（`cooldown_days` 7） | 薇薇安 | `bq_viv_end_praise` | 20% | 近況：「薇薇安這幾天沒有圈頭條，她說是因為紅筆不見了，紅筆其實在她的睡袍口袋裡。」貼文：薇薇安發「今天的稿子沒有錯字。」（4 小時後） |
| `nl_bq_viv_sharp` 一句話（`tendency:痛`、`cooldown_days` 7） | 薇薇安 | `bq_viv_end_sharp` | 20% | 近況：「薇薇安昨晚又在直播上把賽琳和她的節目羞辱了一整個小時，罵完之後，她把那一小時的筆記撕了。」貼文：薇薇安發「重音又錯了。」（3 小時後） |
| `nl_bq_viv_glass` 少一杯（`cooldown_days` 10） | 薇薇安 | `bq_viv_life_on` | 20% | 近況：「薇薇安的別墅最近一星期少收了一箱白酒。」不發貼文 |

**`feed`**：`{ who: viv, as: party, text: "今天沒有挑任何人的毛病，很不習慣。", delay_hours: 5 }`。

---

### 瑪拉「沒有橋的人」（`bq_mara_`）

瑪拉的後頸有一道被辮子蓋住的疤，她把橋拔掉之後，一個人在路上過了六年。這條線從她第一次讓主角摸那道疤開始，走到她把主角收進車隊的夜晚。主題是她的野外與群與融合：她的場景在車外，睡在很多人中間最安心。

- **一句話**：讓一個把橋拔掉的人，和一個有橋的人，在路邊的毯子上，不靠同步，只靠皮膚的溫度做愛。
- **系列 id**：`bq_mara`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `fx_mara_map_rose`；鏽帶・薔薇驛，夜。
- **標籤**：整條 `tendency:野外`、`female_partner`；第 3 步另帶 `tendency:群與融合`。

**任務點**

1. **那道疤**｜at `block` 薔薇驛（營火邊）｜條件：開頭、夜｜kind `check`。營火邊只剩兩個人，瑪拉把辮子撥到肩前，讓主角看見後頸的疤。她說她也有過一座橋；她想問，拔掉之後，有一件事是不是永遠聽不見了。有 `fx_mara_map_pc` 時，她說那張圖現在有兩份，她睡得比較好；沒有時，她說圖在車隊手上就夠了。
   - 老實說明有橋是什麼感覺，不誇張（交涉 10）：成功，她聽完說「比我記得的小聲」，親密度 +4，`bq_mara_scar`。失敗，她說聽不懂，親密度 +1。
   - 讓她的指尖碰橋的接口（定力 10）：她摸了兩秒就縮回來，說這個比她想像的燙，親密度 +4，`bq_mara_scar`。
   - 什麼都不說，陪她看營火：親密度 +3，`bq_mara_fire`。
   - 完成：`bq_mara_1`。沒有成人場景。
2. **車外**｜at `block` 鏽帶・薔薇驛，`facility`：瑪拉的卡車（旁邊的荒地；⚠ 待補設施 id）（`tendency:野外` 關掉時改在 鏽帶・薔薇驛，`facility`：瑪拉的卡車（駕駛座後面的窄床，窗簾拉上；⚠ 待補設施 id））｜條件：`bq_mara_1`、夜、`not district_state { state: flood }`（原本「不下雨」，AUDIT-events E20）｜kind `choice`。瑪拉抱著毯子，說今晚的地方她挑好了。
   - 「和瑪拉並排躺在毯子上，由你在上位，只靠皮膚的溫度」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,mara]]、`start_position`=並躺（主角是 A，兩個人躺在毯子上，沒有橋可以同步，只有皮膚的溫度）。結果：親密度 +5，`bq_mara_sand`。
   - 「讓瑪拉把你壓在卡車的側門上」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,mara]]、`start_position`=靠牆（瑪拉是 A，把主角壓在卡車的側門上，笑聲很大）。結果：親密度 +5，`bq_mara_sand`。
   - 躺著看星星，不做別的（定力 10）：瑪拉說明天要早起，卻躺到天亮，`time +8`，親密度 +3，`bq_mara_sand`。
   - 完成：`bq_mara_2`。
3. **一家人**｜at `block` 薔薇驛（營火邊的大毯子）｜條件：`bq_mara_2`、夜｜kind `choice`。車隊回來的那一晚，她說很多人擠在一起睡的時候她最安心，問主角要不要加入，因為這就是她說的「一家人」。車隊的人都是成年的老手，每一位都能自己說不。
   - 加入大毯子，在睡著的一圈人旁邊和瑪拉做愛（誘惑 10，`tendency:群與融合`）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,mara]]、`start_position`=交纏（人擠在一起，誰在誰身邊沒有人分得清）。敘述：毯子上還有一位車隊的成年成員，她先答應了才擠進來（工單 0in 設計備註：〔任務點的場景只認固定人物，圈裡只列瑪拉〕）。`bq_mara_family`，立起 `bq_mara_end_family`。失敗，主角被擠到邊上，大家笑成一團，睡在營火旁，也立起 `bq_mara_end_family`。
   - 只和瑪拉兩個人，躺在大毯子的另一頭：`bq_mara_end_two`。
   - 只和瑪拉兩個人，睡在營火邊的毯子上（`not content_on { tag: "tendency:群與融合" }`）：沒有第三個人，旁邊是車隊的人各自睡覺的聲音，`adult_scene`：when=always、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,mara]]。`bq_mara_end_two`。
   - 完成：`bq_mara_3`、`bq_mara_life_on`。

**結局**（互斥）

- **一家人**（`bq_mara_end_family`）：主角的名字被漆在車門上。`npc_desc`：`outfit` append：「她把主角的名字用白漆寫在卡車駕駛座的車門內側，野薔薇的圖案旁邊。」；`personality` append：「她在營火邊介紹車隊的人給主角認識的時候，開頭一句是『這是我們的』。」
- **兩個人的毯子**（`bq_mara_end_two`）：她多留了一塊窄窄的地方。`npc_desc`：`personality` append：「她在卡車的駕駛座後面把窄床加寬了一掌，沒有說是為了誰。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_mara_door` 車門上的名字（`cooldown_days` 7） | 瑪拉 | `bq_mara_end_family` | 20% | 近況：「瑪拉的卡車開進了東門外的休息站，司機們都看到車門內側多了一個名字。」貼文：瑪拉發一張車門的照片，配「家人。」（4 小時後） |
| `nl_bq_mara_bed` 加寬的床（`cooldown_days` 7） | 瑪拉 | `bq_mara_end_two` | 20% | 近況：「瑪拉最近在修車廠要了一塊床板，沒有說拿去做什麼。」不發貼文 |
| `nl_bq_mara_road` 路邊的星星（`tendency:野外`、`cooldown_days` 10） | 瑪拉 | `bq_mara_life_on` | 20% | 近況：「瑪拉出車的時候在路邊多停了一個小時看星星，沒有人問她為什麼。」貼文：瑪拉發「今晚路上沒有檢查哨。」（6 小時後） |

**`feed`**：`{ who: mara, as: party, text: "營火還亮著，位子沒有少。", delay_hours: 4 }`。

---

### 伊萊莎·瓦爾加「鎖與鑰匙」（`bq_eliza_`）

伊萊莎把冰后調校當成替自己上的鎖，這條線從她的橘貓睡在主角腿上開始，走到她說出第四排第七格後面那本書的名字。這條線接在 `ev_ad_bond_eliza` 之後：那件事寫她第一次願意被碰，這條線寫她和主角之間的鎖與鑰匙。她是 42 歲的 TS，`trans_partner` 關掉時整條線不出現。主題是她的禁慾與束縛：她的親密從來不是失控，而是有人替她握著鑰匙。

- **一句話**：讓一個替自己上了鎖的人，把鑰匙交給主角保管一夜。
- **系列 id**：`bq_eliza`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 70；`flags_any` `fx_eliza_saw`、`fx_eliza_stay`；`flags_none` `fx_eliza_crossed`、`fx_eliza_reported`；地下層中層・書店街（書店的後間），深夜。
- **標籤**：整條 `tendency:禁慾`、`trans_partner`；第 2 步另帶 `tendency:束縛`。

**任務點**

1. **貓**｜at `block` 書店街（探員的書店）｜條件：開頭、深夜｜kind `check`。打烊後，橘貓跳上主角的腿，伊萊莎站在櫃檯後面看了一整個小時，沒有說話。有 `fx_eliza_saw` 時，她的冰后調校已經拆掉，這是她第一次在沒有鎖的情況下和別人待在同一個房間；有 `fx_eliza_stay` 時，調校還在，她說自己還沒有決定要不要拆。
   - 讓貓睡，不動（定力 10）：成功，她說這隻貓只在信得過的人腿上睡覺，親密度 +4，`bq_eliza_cat`。失敗，貓醒了跳走，親密度 +1。
   - 問她今晚想不想說話（交涉 10）：成功，她說了十五句話，其中兩句是關於她的搭檔，親密度 +5，`bq_eliza_talk`。
   - 陪她把櫃檯的檯燈關掉：親密度 +3，`bq_eliza_lamp`。
   - 完成：`bq_eliza_1`。沒有成人場景。
2. **鑰匙**｜at `block` 書店街（書店最裡面的房間）｜條件：`bq_eliza_1`、深夜｜kind `choice`。伊萊莎把行軍床的毯子鋪平，說她用鎖把自己鎖了十年，只有和別人在一起的時候才知道鑰匙是什麼。有 `fx_eliza_saw` 時，她拿出的是拆調校那天留下的一枚空的晶片殼，說這是舊鑰匙；有 `fx_eliza_stay` 時，她說調校的解鎖碼只有她知道，她願意今晚把它寫在紙上，交給主角收著，說「停」的時候照樣停。
   - 「握著鑰匙，讓伊萊莎雙手交疊在胸前躺好，由你主導，決定今晚做到哪裡」（誘惑 13，`tendency:束縛`）：伊萊莎伸出手，你把鑰匙放回她的掌心。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,eliza]]、`start_position`=並躺（主角是 A；她把雙手交疊在胸前，說這是她習慣的姿勢）。結果：親密度 +5，`bq_eliza_key`。
   - 「讓伊萊莎面對面坐著，由她先碰你的手背」（誘惑 13，`tendency:束縛`）：伊萊莎自己把鑰匙收了回去，掛回脖子上。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,eliza]]、`start_position`=面對面（伊萊莎是 A，先用指尖碰主角的手背，隔了很久才讓手掌貼上去）。結果：親密度 +5，`bq_eliza_key`。
   - 把鑰匙放回她的手心，說今晚不用（定力 10）：她握著鑰匙坐了很久，說「謝謝」，親密度 +3，`bq_eliza_key`。
   - 完成：`bq_eliza_2`。
   - **退化**（`tendency:束縛` 關掉）：沒有鑰匙與紙，她只說她想有人在旁邊睡著；場景照進，不帶 `束縛`。
3. **第四排第七格**｜at `block` 書店街（探員的書店）｜條件：`bq_eliza_2`、深夜｜kind `choice`。伊萊莎從第四排第七格後面拿出一本沒有書名的筆記，說這是她搭檔留下的，她十年沒有翻開過。她問主角：如果她打開，主角能不能坐在旁邊。
   - 坐在旁邊，陪她翻完（定力 13）：成功，她讀完最後一頁，闔上，`bq_eliza_end_open`。失敗，她翻到一半把書放回去，說明天再說，立起 `bq_eliza_end_lock`。
   - 請她不用打開：她點頭，把書放回去，說她知道它在哪，這就夠了，`bq_eliza_end_lock`。
   - 完成：`bq_eliza_3`、`bq_eliza_life_on`。沒有成人場景。

**結局**（互斥）

- **打開的筆記**（`bq_eliza_end_open`）：她第一次把搭檔的筆記讀完。`npc_desc`：`personality` append：「她現在偶爾會主動提起搭檔的名字，說完之後，會把貓抱到腿上。」
- **主角收著的鑰匙**（`bq_eliza_end_lock`）：鎖還在，鑰匙在兩個人手裡。`npc_desc`：`personality` append：「她仍然把感覺鎖著，只是現在有一個人知道怎麼打開，她每個月會問主角一次還要不要收著。」；`outfit` append：「她的毛衣領口裡掛著一枚小鑰匙，那是主角拿過的那一把的複製品。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_eliza_cat` 貓在櫃檯（`cooldown_days` 7） | 伊萊莎 | `bq_eliza_life_on` | 25% | 近況：「書店的橘貓最近老是睡在書店街茶館的窗邊，伊萊莎說那是為了看對面的人。」貼文：伊萊莎發一張貓的照片，配「牠胖了。」（4 小時後） |
| `nl_bq_eliza_note` 筆記的一頁（`cooldown_days` 10） | 伊萊莎 | `bq_eliza_end_open` | 15% | 近況：「伊萊莎這週在店裡抄下了筆記裡的一段話，貼在櫃檯的檯燈下。」不發貼文 |
| `nl_bq_eliza_key` 鑰匙（`tendency:束縛`、`cooldown_days` 10） | 伊萊莎 | `bq_eliza_end_lock` | 15% | 近況：「伊萊莎的毛衣領口裡有一條細鍊，客人問起，她說是店裡的鑰匙。」不發貼文 |

**`feed`**：`{ who: eliza, as: party, text: "今天書店打烊比平常晚。", delay_hours: 6 }`。

---

---

## 4. 沒有任務線的三位：先補小線，再補親密任務線

露露、布丁、凪在 [QUESTS](QUESTS.md) 裡沒有自己的線，成人線沒有旗標可以讀。這一節先為三位各補一條**三步的一般小任務線**（前綴 `nb_<名>_`，「鄰居／街坊」；已登記在 STORY_QUESTS 1.2 節的前綴表），份量與其他固定 NPC 的線相同；每條線所有的好結局都立 `nb_<名>_done`，作為她的親密任務線的前提。親密任務線門檻是**親密度 ≥ 60** 加 `nb_<名>_done`（固定 NPC 的門檻，通則 1.1 節），其餘寫法與夥伴相同。

| 人物 | 小線 | 小線的結局旗標 | 親密任務線 | 主題（傾向） | 步數 | 前提 |
|---|---|---|---|---|---|---|
| 露露 | 撫卹金的帳（`nb_lulu_`） | `nb_lulu_end_claimed`、`_settled`、`_closed`（皆立 `nb_lulu_done`） | 吃飽沒（`bq_lulu_`） | 口與吞嚥；溺愛 | 3 | 60 ＋ `nb_lulu_done` |
| 布丁 | 最舊的那一台（`nb_pudding_`） | `nb_pudding_end_won`、`_let`（皆立 `nb_pudding_done`） | 再來一局（`bq_pudding_`） | 支配；服從（潛在） | 3 | 60 ＋ `nb_pudding_done` |
| 凪 | 最後一章（`nb_nagi_`） | `nb_nagi_end_finished`、`_named`（皆立 `nb_nagi_done`）；`nb_nagi_end_exposed` 不立 | 請注意場合（`bq_nagi_`） | 妄想；窺視 | 3 | 60 ＋ `nb_nagi_done` |

### 露露「撫卹金的帳」（`nb_lulu_`）

露露的丈夫五年前在鏽帶的星旗演習裡沒有回來，星旗說是事故，只付了一半撫卹金，另一半被記在一筆她看不懂的帳上。她一直沒有去問。這條線讓主角替她把那筆帳算清楚，再由她決定要不要追。

- **一句話**：替露露查清撫卹金少付的那一半，由她決定追不追。
- **系列 id**：`nb_lulu`（故事）
- **開頭**：`start.kind: npc`（露露，蜂巢東側的露露餐館）；條件：露露的親密度 ≥ 15，或 `flag { key: diner_saved }`（原本：或已經走過「露露餐館的最後一個月」，[EVENTS_CITY](EVENTS_CITY.md)；那件事只有「替她把帳算一遍」大成功或「找孤星連的人來當熟客」成功時立 `diner_saved`，以它為準）；信譽 無名；黃金時段以外。
- **標籤**：無；② 的潛入選項是一般的潛網，不帶題材標籤。

**任務點**

1. **催繳單**（`bill`）｜at `block` 蜂巢東側（露露餐館）｜條件：開頭｜kind `check`。露露把收銀機旁那張緋櫻銀行的催繳單攤在吧台上，請主角看這個數字為什麼又多了。主角順著數字往回找，發現貸款的擔保欄寫著一筆「撫卹金（分期）」，只有第一期有入帳。
   - 從催繳單與店面的帳本對出少了一半（調查 13）：成功，`nb_lulu_ledger`。失敗，露露說今天先吃派。
   - 吃完她推過來的派，之後再看：敘述：她把派推過來說「先吃完」，吃完之後再看。親密度 +3。
   - 完成：`nb_lulu_ledger`；歷練點 20；露露親密度 +3。
2. **另一半**（`half`）｜at `block` 蜂巢東側（孤星連車庫）｜條件：`nb_lulu_ledger`｜kind `check`。另一半不是被吞掉，而是被記在「演習裝備損耗」那一欄，抵扣的對象是她丈夫那台沒有回來的機甲。（工單 0in 設計備註：原本拆三點，改成一點三個選項；潛網與領事館是選項裡寫的去處）
   - 問黛比，借孤星連退伍兵的人情網（交涉 13）：成功，黛比說這種記法星旗用過不只一次，`nb_lulu_booked`、`nb_lulu_deb`。
   - 潛進星旗後勤子網（介面 16）：成功，`nb_lulu_booked`、`nb_lulu_paper`。敘述：帶回一份簽核紀錄；失敗，敘述：被追蹤度驚動。星旗好感 −3。可以再試。
   - 直接去領事館的窗口問（交涉 16）：成功，`nb_lulu_booked`。敘述：窗口的職員給了一份簡短的書面說明。失敗，`nb_lulu_noticed`。敘述：領事館登記了她的名字。可以再試。
   - 完成：`nb_lulu_booked`；歷練點 20。
3. **結帳**（`settle`）｜at `block` 蜂巢東側（露露餐館，打烊後）｜條件：`nb_lulu_booked`；露露的親密度 40｜kind `choice`。露露把飛行日誌放在吧台上，說她想知道這筆帳該算給誰，也想知道自己是不是還要追。
   - 追回：`nb_lulu_end_claimed`。敘述：有 `nb_lulu_paper` 時由主角陪她去領事館遞件，星旗在三天後補付一半（C$1,800）；沒有時她自己寫一封申訴信，兩週後得到一半的補付。星旗好感 −3（原本寫「領事館好感」，領事館是星旗的，用勢力名）。
   - 請黛比出面談分期（有 `nb_lulu_deb` 時）：`nb_lulu_end_settled`。敘述：星旗分三期補付。星旗好感不動。
   - 不追，把帳本收起來：`nb_lulu_end_closed`。敘述：她說她要的是知道，不是拿回來。敘述：主角得到她的一鍋湯與一塊派。
   - 完成：`nb_lulu_done`；歷練點 60。

**結局**

- **追回**（`nb_lulu_end_claimed`）：露露收到補付的現金，先付了一期貸款，分了你一份，另一半留給丈夫的日誌。現金 C$1,800、`nb_lulu_done`。
- **分期**（`nb_lulu_end_settled`）：她每個月多收到一筆錢，貸款利息的壓力少了一點。孤星連好感 +3、`nb_lulu_done`。
- **知道就好**（`nb_lulu_end_closed`）：她把那張催繳單貼在吧台後面，說下個月再說。親密度 +5、`nb_lulu_done`。
- 三個結局都不改 QUESTS 的旗標，也不推 `hizakura`。

**可錯過／互斥／期限**

- ✕ ② 三擇一，但失敗的選項三天後可以換別條路再試；③ 的三個結局互斥。`nb_lulu_deb` 只有問黛比那一條立，沒有它就看不到「分期」。

---

### 露露「吃飽沒」（`bq_lulu_`）

露露從開店那一年就請每一個進來的人吃東西，她用的方式是一句「吃飽沒」把人按在座位上。這條線從打烊後她把主角按在吧台前坐下開始，走到她打開丈夫的飛行日誌最後一頁。主題是她的口與吞嚥與溺愛：她喜歡的親近是蹲下來用嘴服侍對方，而且願意嚥下去。她的丈夫五年前沒有回來，等同亡故；這條線不標 `ntr`，文字裡明講那枚金戒指是替他戴的。

- **一句話**：讓一個把全餐館都照顧到的人，用她的嘴照顧主角，願意嚥下去。
- **系列 id**：`bq_lulu`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `nb_lulu_done`；蜂巢東側・露露餐館（吧台，快打烊的時候），黃金時段。
- **標籤**：整條 `tendency:口與吞嚥`、`female_partner`；第 2 步另帶 `tendency:溺愛`（通常是出手方式，退化時只寫餵食與照顧，不寫成人場景以外的差別）。

**任務點**

1. **吃飽沒**｜at `block` 蜂巢東側（露露餐館）｜條件：開頭｜kind `choice`。快打烊的時候，露露把椅子倒扣上桌，唯獨留下吧台前的一張，說主角今天的咖啡沒有加糖也沒有加兩份奶，是不是有心事。她用一碗熱湯把主角按在座位上，然後蹲下來，說她的膝蓋痛，需要有人扶一把。
   - 蹲下來扶她，替她揉膝蓋（醫療 10）：成功，她笑了，說「你這孩子」，親密度 +4，`bq_lulu_knee`。
   - 把湯喝完，說謝謝（定力 10）：親密度 +3，`bq_lulu_soup`。
   - 問她自己吃飽了沒有（交涉 10）：成功，她愣了一下，說已經很久沒有人這樣問她，親密度 +5，`bq_lulu_asked`。
   - 完成：`bq_lulu_1`。沒有成人場景。
2. **樓上**｜at `block` 蜂巢東側（露露餐館樓上的公寓）｜條件：`bq_lulu_1`、夜｜kind `choice`。露露穿著溜冰鞋滑上樓梯口的坡道，在小公寓的門口把鞋脫下，說她想用自己的方式，用嘴服侍主角，這是她最擅長的事。
   - 「替露露脫下左膝的過膝襪、檢查手術疤，再讓她跪到你面前用嘴服侍你」（誘惑 10，`tendency:溺愛`）：主角先替她把左膝的白色過膝襪脫下來、檢查那道手術疤，再讓她開口。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,lulu]]、`start_position`=跪姿（露露跪在主角面前，用嘴服侍，願意嚥下去；主角的手一直扶著她的肩，膝蓋墊著一塊椅墊）。結果：親密度 +5，`bq_lulu_mouth`。
   - 「讓露露坐到你的腿上，由她來服侍你」（誘惑 10，`tendency:溺愛`）：她說她來，因為她知道怎麼讓人心滿意足，一滴都不浪費。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,lulu]]、`start_position`=膝上（露露是 A，坐在主角的腿上，一手端著水杯，一手在主角的腰側按著，話一直沒有停）。結果：親密度 +5，`bq_lulu_mouth`。
   - 「把露露按在沙發邊坐好，你跪到她兩腿之間用嘴服侍她」（誘惑 10，`tendency:溺愛`；使用者 2026-12-03 加，玩家可以自己選主動用嘴）：主角把她按在沙發邊坐好，膝蓋墊上椅墊，說今天換自己照顧她，跪到她兩腿之間用嘴服侍她；她一邊笑著罵「你這孩子」一邊把手放在主角的後腦，話一直沒有停，最後說可以了，不用忍。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,lulu]]、`start_position`=跪姿（主角跪在坐在沙發邊緣的露露面前，用嘴服侍她；主角的手一直扶著她的膝蓋，不讓她用力）。結果：親密度 +5，`bq_lulu_mouth`。敘述：（工單 0i0 設計備註：檢定與親密度的寫法同上面主角主導與對方主導的兩個選項；主角是主動的一方，這一邊主角受到的感載少一點、主動權多一點，數字待平衡）
   - 只在沙發上陪她坐著，不做別的（定力 10）：她把頭靠在主角的肩上說「那就先睡」，親密度 +3，`bq_lulu_mouth`。
   - 完成：`bq_lulu_2`。
   - **退化**（`tendency:溺愛` 關掉）：她不主動照顧、不說「吃飽沒」，只問主角想怎麼做；場景照進，不帶 `溺愛`。
   - **退化**（`tendency:口與吞嚥` 關掉）：露露只是替主角煮一碗湯、陪著說話，旗標照給（`bq_lulu_mouth`）；主動用嘴的那一項也照這一條退化。

3. **最後一頁**｜at `block` 蜂巢東側（露露餐館樓上的公寓）｜條件：`bq_lulu_2`、夜｜kind `choice`。露露把丈夫的飛行日誌從枕頭下面拿出來，翻到最後一頁，上面是他最後一次演習前寫的一行：「明天回來吃飯。」她說她一直在等一個人把這一頁讀完。
   - 替她把那一行念出來（定力 10）：她哭了一下，然後說「好了，下一頁沒有了」，`bq_lulu_read`，立起 `bq_lulu_end_chain`。
   - 陪她把日誌放進餐館吧台下面的抽屜（交涉 10）：成功，`bq_lulu_end_drawer`。失敗，她把日誌放回枕頭下面，立起 `bq_lulu_end_chain`。
   - 完成：`bq_lulu_3`、`bq_lulu_life_on`。沒有成人場景。

**結局**（互斥）

- **細鍊**（`bq_lulu_end_chain`）：她把金戒指從手上取下來，穿上細鍊掛在脖子上。`npc_desc`：`outfit` append：「她左手無名指上的金戒指現在穿在一條細鍊上，掛在脖子上，藏在制服的領口裡。」
- **吧台的抽屜**（`bq_lulu_end_drawer`）：日誌放在餐館裡，她每天開店都看得到。`npc_desc`：`personality` append：「她開店煮第一壺咖啡之前，會先把吧台下面那個抽屜拉開看一眼，然後才開火。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_lulu_soup` 多煮的一碗（`cooldown_days` 5） | 露露 | `bq_lulu_life_on` | 25% | 近況：「露露餐館的湯這幾天多煮了一碗，她說是替一個常常晚來的人留的。」貼文：露露發「吃飽沒？」（3 小時後） |
| `nl_bq_lulu_knee` 膝蓋好多了（`cooldown_days` 10） | 露露 | `bq_lulu_end_chain` | 20% | 近況：「露露這個月滑過坡道的時候，膝蓋沒有再喊痛。」不發貼文 |
| `nl_bq_lulu_drawer` 打開的抽屜（`cooldown_days` 7） | 露露 | `bq_lulu_end_drawer` | 20% | 近況：「露露在店裡把飛行日誌拿出來給一位退伍兵看，兩個人沉默了一會兒。」貼文：露露發「他說得對，要回來吃飯。」（5 小時後） |

**`feed`**：`{ who: lulu, as: party, text: "今天最後一位客人滿意了才走。", delay_hours: 3 }`。

---

### 布丁「最舊的那一台」（`nb_pudding_`）

布丁想在緋夜祭擺一整天的街機攤，把樓上那台最舊的筐體搬下來辦大賽。店裡有十一台筐體的授權過期，榜上的連勝數字是他自己改的。這條線讓主角替他把攤位擺起來，在大賽上決定怎麼輸給他，或者贏他。

- **一句話**：替布丁把緋夜祭的街機大賽辦起來，並在決賽上面對面。
- **系列 id**：`nb_pudding`（故事）
- **開頭**：`start.kind: npc`（布丁，千本通的街機店）；條件：引擎沒有對應條件（原本：緋夜祭前十四天之內；引擎沒有「緋夜祭之前」的條件，開頭不限日期，第 3 步才要緋夜祭當天）；布丁的親密度 ≥ 15；引擎沒有對應條件（原本：「主角贏過他一局（三戰兩勝，TODO 中的挑戰，贏了才開口）」與親密度二擇一；贏一局還沒有對應的資料，只留親密度）；信譽 無名。
- **標籤**：無。

**任務點**

1. **授權**（`license`）｜at `block` 千本通（街機店）｜條件：開頭｜kind `choice`。緋櫻映畫的授權員站在店門口，手裡拿著十一台筐體的清單。布丁躲在櫃檯後面不肯出來。
   - 付授權費 C$450：付 C$450，`nb_pudding_licensed`，布丁親密度 +3。
   - 交涉延期（交涉 13）：成功，`time +1`，`nb_pudding_licensed`。敘述：延到緋夜祭之後。失敗，敘述：授權員記下店名。
   - 把過期的筐體搬進後室（隱匿 13）：`time +1`，`nb_pudding_hidden`。敘述：（工單 0i0 設計備註：另有機械 10 的檢定，原本寫「隱匿 13、機械 10」，一個選項只收一個檢定，取第一個）。敘述：授權員下次來還會查，但今天過關。
   - 完成：歷練點 20。敘述：`nb_pudding_licensed` 或 `nb_pudding_hidden` 其一已立。
2. **最舊的那一台**（`cabinet`）｜at `block` 千本通（街機店樓上）｜條件：`nb_pudding_licensed` 或 `nb_pudding_hidden`、布丁的親密度 30｜kind `check`。主角和布丁把樓上那台沒有開機的老筐體搬下樓，等緋夜祭開始就要搬去攤位。先接上電，螢幕閃了三下才亮起來（工單 0in 設計備註：〔原本場所寫「千本通〔街機店樓上〕→ 緋夜祭的攤位」，一點只收一個場所，寫第一個〕）。布丁說這台是他第一次贏的那一台，不要碰壞。
   - 修好電源（機械 13）：成功，`time +1`，`nb_pudding_cabinet`。失敗，敘述：螢幕黑著，布丁眼眶紅了。
   - 請鬼塚凜替攤位開一張通行證（交涉 13）：成功，`time +1`，`nb_pudding_permit`、`nb_pudding_cabinet`。敘述：凜說她每週都會來，通行證她有；她付代幣的時候，一個字也沒有提榜單。
   - 完成：`nb_pudding_cabinet`；歷練點 20。
3. **決賽**（`final`）｜at `block` 緋夜祭的街機攤｜條件：`nb_pudding_cabinet`、`flag { key: city_event:scarlet_night }`｜kind `choice`。（條件原本寫「緋夜祭當天」，用城市大事「緋夜祭」進行中的旗標）。大賽打到最後一輪，只剩布丁和主角。布丁雙手叉腰，下巴抬得很高，說「雜魚～」，手指卻在搖桿上發抖。
   - 認真打（操縱 16）：成功，`time +1`，`nb_pudding_end_won`，`nb_pudding_done`。敘述：主角贏了；布丁沉默了五秒，眼眶紅著說「這次不算」，三分鐘後從櫃檯後面出來，把榜上的數字改回真的數字。失敗，`time +1`，`nb_pudding_end_let`。敘述：布丁贏了，他說「雜魚～」，笑得很大聲，但是第二天他自己說「剛才你是不是讓我」。
   - 放水：`time +1`，`nb_pudding_end_let`、`nb_pudding_done`。敘述：布丁看穿，說「你讓我？」，眼睛瞇成一條縫。
   - 完成：`nb_pudding_done`；歷練點 60。

**結局**

- **贏了他**（`nb_pudding_end_won`）：榜上的數字改成真的。布丁親密度 +6。敘述：主角得到街機店的終身折價與一條緋夜祭的限定情報；千本通消息站每次付費 −20%（引擎沒有對應的折扣效果，待平衡）。
- **被他看穿**（`nb_pudding_end_let`）：他把榜上的數字留著，但在旁邊用小字補了一行日期。布丁親密度 +4。敘述：消息站折扣 −10%（引擎沒有對應的折扣效果，待平衡）。
- 兩個結局都立 `nb_pudding_done`。

**可錯過／互斥／期限**

- ◌ ③ 要在緋夜祭當天；錯過之後，攤位照擺，大賽順延到下一年。

---

### 布丁「再來一局」（`bq_pudding_`）

布丁用「雜魚」的口氣說話，輸了一局就躲進櫃檯後面哭三分鐘。這條線從主角連贏他十局、他坐在櫃檯後面不肯出來開始，走到他在樓上的小房間把那台老筐體接上電，問主角：贏了的人，可不可以不走。主題是他的支配與服從（潛在）：表面是支配的一方，真正想要的是每一局都贏他、贏了也不離開的人。布丁是 33 歲的男娘，身材梨形，標 `femboy_partner`。

- **一句話**：讓一個只贏不輸的人，在輸給主角的時候，也不必躲起來。
- **系列 id**：`bq_pudding`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `nb_pudding_done`；千本通・街機店（打烊後，樓上的小房間），深夜。
- **標籤**：整條 `tendency:支配`、`femboy_partner`；第 2、3 步另帶 `tendency:服從`（潛在，在第 3 步揭開）。

**任務點**

1. **連贏十局**｜at `block` 千本通（街機店）｜條件：開頭、深夜（原本：打烊後）｜kind `check`。主角和布丁打了十局，主角全贏。他每輸一次就說「這次不算」，第十局之後說不出話，起身躲進櫃檯後面。
   - 在櫃檯外面等三分鐘（定力 10）：成功，他自己走出來，說「再來一次啦」，親密度 +5，`bq_pudding_wait`。失敗，主角走進去，他把臉埋進手臂裡，親密度 +1。
   - 繞進櫃檯，坐在他旁邊，不說話（交涉 10）：他的肩膀抖了一下，把頭靠過來，親密度 +4，`bq_pudding_beside`。
   - 完成：`bq_pudding_1`。沒有成人場景。
2. **樓上的小房間**｜at `block` 千本通（街機店樓上）｜條件：`bq_pudding_1`、深夜｜kind `choice`。布丁帶主角上樓，房間裡那台老筐體第一次開著機，螢幕的光映在他的薰衣草色頭髮上。他說今晚的規則是：輸的人聽贏的人的。
   - 「把布丁從高腳椅抱到你的膝上」（誘惑 10）：機台的螢幕還亮著，停在第一局的結算。布丁說下一局他要贏回來。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,pudding]]、`start_position`=抱起來（主角把他從高腳椅上抱到膝上，他的臀部整個陷進主角的手裡，嘴上還在說「雜魚」）。結果：親密度 +5，`bq_pudding_won`。
   - 「讓布丁跨到你身上，由他主導今晚怎麼做」（誘惑 10）：機台的螢幕還亮著。布丁笑得很大聲，說今晚是他贏。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,pudding]]、`start_position`=騎乘（布丁是 A，雙手撐在主角的胸口，口氣是命令的，眼睛卻一直確認主角有沒有在看他）。結果：親密度 +5，`bq_pudding_won`。
   - 打完那局就好，不上床（定力 10）：他靠在主角肩上睡著了，親密度 +3，`bq_pudding_won`。
   - 完成：`bq_pudding_2`。

3. **贏了也不走**｜at `block` 千本通（街機店樓上）｜條件：`bq_pudding_2`、深夜｜kind `choice`。布丁把筐體的音量調到最小，說他想要一個每一局都贏他、贏了也不走的人，一直沒有說出口，因為他怕對方只是贏了就走。
   - 贏他一局，然後坐下來和他並躺著做愛（誘惑 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,pudding]]、`start_position`=並躺（主角是 A，說「再來一局」，布丁小聲說「好」，這是他第一次沒有說「雜魚」）。`bq_pudding_stay`，立起 `bq_pudding_end_stay`。失敗，他說「你是不是只想贏」，立起 `bq_pudding_end_game`。
   - 輸給他，然後坐下（表演 10）：他看穿了，罵「你敢讓我」，然後把臉埋進主角的肩膀，`bq_pudding_end_game`。
   - 完成：`bq_pudding_3`、`bq_pudding_life_on`。
   - **退化**（`tendency:服從` 關掉）：沒有「輸的人聽贏的人的」，兩個人只是在老筐體前打到天亮；場景照進，不帶 `服從`。

**結局**（互斥）

- **不躲了**（`bq_pudding_end_stay`）：他輸了之後沒有躲進櫃檯。`npc_desc`：`personality` append：「他現在輸了之後不再躲進櫃檯後面，只是把臉別過去，兩秒後說『再來一次』；那三分鐘的哭，留給主角不在的時候。」
- **一直打下去**（`bq_pudding_end_game`）：兩個人的比分一直在更新。`npc_desc`：`personality` append：「他把樓上那台老筐體的高分榜留給主角和他自己，榜上只有兩個名字，他沒有改過任何一個數字。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_pudding_board` 兩個名字（`cooldown_days` 7） | 布丁 | `bq_pudding_end_game` | 20% | 近況：「布丁在樓上的老筐體前掛了一塊牌子，上面只有兩個名字，他說來客不准碰。」貼文：布丁發「這次真的不算。」（3 小時後） |
| `nl_bq_pudding_stay` 不躲了（`cooldown_days` 7） | 布丁 | `bq_pudding_end_stay` | 20% | 近況：「布丁這幾天輸了機台，沒有躲進櫃檯，旁邊的客人看得很驚訝。」貼文：路人發「那個店員輸了還笑著說再來一次。」（4 小時後） |
| `nl_bq_pudding_late` 熬夜（`cooldown_days` 10） | 布丁 | `bq_pudding_life_on` | 20% | 近況：「布丁這個月有兩個晚上提早關了店，樓上的燈亮到天亮。」不發貼文 |

**`feed`**：`{ who: pudding, as: party, text: "再來一局，不准躲。", delay_hours: 4 }`。

---

### 凪「最後一章」（`nb_nagi_`）

凪在匿名網站連載一部長篇，把鏡廳的客人寫進去，座位與酒都沒有改。結局他還沒想好，也怕有人認出自己。這條線從主角發現連載裡的人開始，走到最後一章，由他決定寫完或停筆。

- **一句話**：替凪的連載找一個結尾，也替他守住筆名。
- **系列 id**：`nb_nagi`（故事）
- **開頭**：`start.kind: npc`（凪，玻璃岸俱樂部街的鏡廳）；條件：引擎沒有對應條件（原本：主角在鏡廳訂過兩次席；沒有「訂過席幾次」的紀錄，不寫）；凪的親密度 ≥ 15；信譽 無名。
- **標籤**：無。

**任務點**

1. **訂席簿**（`seat`）｜at `block` 俱樂部街（鏡廳）｜條件：開頭｜kind `check`。主角在匿名網站看到一章連載，裡面寫的是一桌客人坐的位置、喝的酒，和凪的訂席簿完全一樣。
   - 比對訂席簿上的日期，找出作者是誰（調查 13）：成功，`nb_nagi_noticed`。失敗，敘述：不確定。
   - 看凪每次幫客人拉椅子的時候，指尖都會敲一下桌面，像在記什麼（街頭直覺 13）：成功，`nb_nagi_noticed`。失敗，敘述：不確定。
   - 完成：`nb_nagi_noticed`；歷練點 20。
2. **被認出的客人**（`guest`）｜at `block` 俱樂部街（鏡廳）｜條件：`nb_nagi_noticed`；凪的親密度 30｜kind `choice`。一位企業高層（名字由 AI 擇定）在網站上認出了自己，來找凪問作者是誰。凪臉色發白，把主角拉到訂席簿的後面，小聲問：「您是怎麼看出來的？」
   - 替他壓下來（交涉 16）：成功，`nb_nagi_covered`。敘述：客人以為是巧合。（工單 0i0 設計備註：原本另有介面 DC 13 改寫連載，一個選項只收一個檢定）
   - 當面告訴凪，你知道，但不告訴任何人（交涉 10）：`nb_nagi_trusted`，凪的親密度 +6。
   - 把作者交出去 ◌：`nb_nagi_end_exposed`。敘述：凪被鏡廳記了一次警告，連載停止，他再也不肯跟你說話。
   - 完成：歷練點 20。敘述：`nb_nagi_covered` 或 `nb_nagi_trusted` 其一已立。
3. **最後一章**（`finale`）｜at `block` 俱樂部街（鏡廳樓上的員工房）｜條件：`nb_nagi_covered` 或 `nb_nagi_trusted`、凪的親密度 50｜kind `choice`。凪在終端機前寫了一整夜，只剩最後一段。他說主角可以讀。
   - 請他把最後一章寫成，領班終於坐下，把一整首歌的時間聊完（交涉 10）：成功，`nb_nagi_end_named`。敘述：凪把自己寫進了連載最後一頁，這是他第一次不排練就說話。
   - 請薇薇安批改最後一章（薇薇安的親密度 20 以上）：`nb_nagi_end_finished`。敘述：薇薇安批評了每一個逗號，最後說「你可以收尾了」；凪第一次知道留言最兇的讀者是誰，嚇得退了半步。
   - 不給意見，只陪他寫完（定力 10）：`nb_nagi_end_finished`。
   - 完成：`nb_nagi_done`；歷練點 60。

**結局**

- **完結**（`nb_nagi_end_finished`）：連載寫完，作者仍然是匿名的。凪親密度 +6。敘述：獎勵：凪每個月多留一個座位給主角，訂席簿的消息優先給主角。
- **署名**（`nb_nagi_end_named`）：連載的最後一頁用的是真名，鏡廳的客人沒有人認出來，除了主角。凪親密度 +14。敘述：獎勵同上（座位與消息），另外凪的親密度 +8（原文「獎勵同上，另外凪的親密度 +8」，同上的 +6 加另外的 +8，合起來 +14）。
- **被揭發**（`nb_nagi_end_exposed`）：連載停在倒數第二章，凪替客人拉椅子的時候，指尖不再敲桌面。不立 `nb_nagi_done`。

**可錯過／互斥／期限**

- ◌ ② 的揭發關閉整條線；② 前兩個選項互斥。

---

### 凪「請注意場合」（`bq_nagi_`）

凪看人的時候看領口，說話只用排練過的幾句，事後卻能把整段對話再走一遍，連桌號都記得。這條線從他讓主角讀自己的連載開始，走到他在員工房裡看著主角的眼睛，唱完一首歌的時間。主題是他的妄想與窺視：他在領班的位置上看人，不被人看；連載裡的人比現實大膽。凪是 28 歲的男娘，身材梨形，標 `femboy_partner`。

- **一句話**：讓一個只敢看領口的人，第一次抬頭。
- **系列 id**：`bq_nagi`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `nb_nagi_done`；`flags_none` `nb_nagi_end_exposed`；玻璃岸・俱樂部街（鏡廳樓上的員工房），深夜。
- **標籤**：整條 `tendency:妄想`、`femboy_partner`；第 2 步另帶 `tendency:窺視`。

**任務點**

1. **你被寫成什麼**｜at `block` 俱樂部街（鏡廳樓上的員工房）｜條件：開頭｜kind `choice`。凪把終端機轉向主角，上面是一章只有主角看得懂的內容：他把主角寫成連載裡最大膽的配角。他說他不敢看主角的反應，所以把椅子轉過去。
   - 讀完，說「比我大膽」（交涉 10）：成功，他的耳朵紅到衣領，輕聲說「請您注意場合」，然後笑出聲，親密度 +5，`bq_nagi_read`。
   - 讀完，問他這一章結局怎麼寫（調查 10）：他說「還沒有想好」，親密度 +4，`bq_nagi_read`。
   - 什麼都不說，替他倒一杯水：親密度 +3，`bq_nagi_water`。
   - 完成：`bq_nagi_1`。沒有成人場景。
2. **照著寫**｜at `block` 鏡廳樓上的員工房｜條件：`bq_nagi_1`、深夜｜kind `choice`。凪說連載裡的事，他每一句都在腦子裡走過一遍，他想知道，照著走一遍，是不是會一樣。他把燈調暗，椅子轉向主角，但眼睛仍然看著主角的手。
   - 「照凪寫的順序一步一步做，從後面握著他的手，讓他撐在桌邊」（誘惑 10，`tendency:窺視`）：凪把稿子翻到那一頁，說後面有幾句得重寫。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,nagi]]、`start_position`=從後面（主角在後，凪撐在桌邊，視線落在主角握著他的手上；他的臀部豐滿，腰很細，絲襪被主角慢慢捲下去）。結果：親密度 +5，`bq_nagi_script`。
   - 「讓凪坐到你的腿上，由他主動」（誘惑 10，`tendency:窺視`）：凪說連載裡的領班從來是主動的，現在他知道那是怎麼一回事了。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,nagi]]、`start_position`=膝上（凪是 A，坐在主角的腿上，一直看著兩個人交疊的手）。結果：親密度 +5，`bq_nagi_script`。
   - 讓他寫，主角在旁邊讀（定力 10）：他寫完一頁，把那一頁撕下來給主角，親密度 +3，`bq_nagi_script`。
   - 完成：`bq_nagi_2`。
   - **退化**（`tendency:窺視` 關掉）：他不再只看手，而是閉著眼睛、一句一句口述；場景照進，不帶 `窺視`。
3. **一首歌的時間**｜at `block` 鏡廳樓上的員工房｜條件：`bq_nagi_2`、深夜｜kind `choice`。凪把訂席簿放在桌上，說他想有一天和一位客人把一整首歌的時間聊完，不用排練。他問主角，能不能是今天。
   - 聊完一整首歌，看著他的眼睛和他做愛（交涉 10）：成功，他第一次抬頭，眼睛是很深的墨色，說完之後他笑了，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,nagi]]、`start_position`=面對面（凪從頭到尾看著主角的眼睛，沒有躲）。`bq_nagi_eyes`，立起 `bq_nagi_end_eyes`。失敗，他看了三秒，說「對不起，我先去拿酒」，立起 `bq_nagi_end_page`。
   - 讓他看領口就好，不逼他（定力 10）：他說謝謝，`bq_nagi_end_page`。
   - 完成：`bq_nagi_3`、`bq_nagi_life_on`。

**結局**（互斥）

- **抬頭**（`bq_nagi_end_eyes`）：他和主角說話的時候可以看著對方的眼睛。`npc_desc`：`personality` append：「他和主角說話的時候會抬頭看對方的眼睛，說完之後才想起來要不要排練。」
- **多一頁**（`bq_nagi_end_page`）：他把這一晚寫進連載的新一頁。`npc_desc`：`personality` append：「他仍然看領口，只是每週寫完連載，會把新的一頁偷偷放到主角的口袋裡。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_nagi_look` 看了一眼（`cooldown_days` 7） | 凪 | `bq_nagi_end_eyes` | 20% | 近況：「凪昨晚替一位客人拉椅子的時候，抬頭看了對方一眼，客人愣了一下，說『你今天不一樣』。」貼文：路人發「鏡廳門口那位今天沒有一直看領口。」（5 小時後） |
| `nl_bq_nagi_page` 口袋裡的一頁（`cooldown_days` 7） | 凪 | `bq_nagi_end_page` | 20% | 近況：「凪這個星期的連載更新比平常早，留言說最近的幾章特別大膽。」貼文：凪（匿名）發「新的一頁。」（4 小時後） |
| `nl_bq_nagi_seat` 空位（`cooldown_days` 10） | 凪 | `bq_nagi_life_on` | 15% | 近況：「鏡廳的訂席簿最後一頁多了一個空位，備註欄寫著『留給常來的人』。」不發貼文 |

**`feed`**：`{ who: nagi, as: party, text: "今天的連載，有人替我讀過了。", delay_hours: 6 }`（匿名發，不指名）。

---

## 5. 非人的三位

桃桃七號、澪與蕾諾拉不是一般的血肉之軀。她們照自己的設定寫成**成年的樣子**，用**合理的方式**出場：桃桃七號用她的機體，澪用內海的化身與接駁，蕾諾拉用夜鶯機房子網裡的大廳。三條線都有一個共同的前提：**她有說「要」與「不要」的能力，而且主角看得到她說**。三條線都不是她被「使用」，而是她第一次替自己選。

| 人物 | 線 | 主題（傾向） | 步數 | 前提的門檻與旗標 | 理由 |
|---|---|---|---|---|---|
| 桃桃七號 | 清單以外的話（`bq_peach7_`） | 人偶 | 3 | 親密度 ≥ 60；`flags_any` `oth_peach7_end_kept` | 只有「留著」的結局讓她進名冊、留在主角身邊；織女與零七的結局不開 |
| 澪 | 只有一位聽眾（`bq_mio_`） | 虛擬主播；聲音 | 3 | 親密度 ≥ 60；`flags_any` `rg_everyone_sang`、`rg_everyone_end_cut` | 她沒有自己的線，借「大家」線的公演結局（兩個結局都走過澪的公演），也就是她第一次對主角開放同步的地方 |
| 蕾諾拉 | 大廳的客人（`bq_lenora_`） | 束縛；歡場 | 3 | 親密度 ≥ 60；`flags_any` `fc_nightingale_end_admin`、`fc_nightingale_end_template`；`flags_none` `fc_nightingale_end_sold` | 主角拿到管理憑證或成為樣本之後，她才是「受邀的客人」而不是闖入者；賣給牆語者的結局她是敵方 |

### 桃桃七號「清單以外的話」（`bq_peach7_`）

桃桃七號對每位客人說同一套問候語，凌晨三點對著監視器說的話才是她自己的。她留在主角的據點之後，每天早上把東西排整齊，最近開始想知道，排整齊之後為什麼會高興。她的外型設定是二十多歲的成年女性，序號對出之後確認機體出廠已九年；法律上她是家電，在這條線裡，「要」與「不要」都由她自己說。主題是她的人偶：她習慣被擺在原地、等人先開口，這一次她先開口。

- **一句話**：讓一台只會說問候語的機娘，用清單以外的話說「要」。
- **系列 id**：`bq_peach7`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `oth_peach7_end_kept`；`flags_none` `oth_peach7_end_orihime`、`oth_peach7_end_zero7`；主角的據點（她的充電座旁），清晨或深夜；她要在名冊上。
- **標籤**：整條 `tendency:人偶`、`female_partner`。
- **地點**（暫定，使用者 2026-12-03）：據點是主角自己的，每個人不同，所以任務點不寫固定的街區與設施。三點的 `at` 都寫 `npc`（DATA 14.4 節「跟著人走」：她在名冊上、住在據點，她所在的地方就是據點），條件再加 `at_home`；第 1 點的開頭是 `bond` 事件，事件用 `move`（`block`）把主角帶回據點，貨架、充電座、工作台是據點裡那一幕的擺設，不是設施 id。

**任務點**

1. **先開口**｜at `npc` 桃桃七號（`npc_peachy_7`；她已留在主角的據點，跟著她就是在據點；貨架）｜條件：`at_home`、開頭、清晨｜kind `check`。桃桃七號把據點的貨架排整齊之後沒有關機，她轉過身，說了一句不在清單裡的話：「我可以把手放在您的手上嗎？」她的右手小指因為軸心磨損合不攏，球形關節在晨光裡反著光。
   - 說「可以」，伸出手（定力 10）：成功，她的手指碰到主角的手背，停了四十秒，敘述：這是她第一次沒有照時間換腳。親密度 +5，`bq_peach7_hand`。
   - 問她為什麼想這樣（交涉 10）：成功，她說排整齊之後她會高興，而這個高興她不知道要排在哪一格，親密度 +4，`bq_peach7_ask`。
   - 替她把右手小指的軸心重新鎖好（機械 13）：成功，小指第一次合得攏，親密度 +5，`bq_peach7_fix`。失敗，鎖得太緊，她說「這個也很好」，親密度 +2。
   - 完成：`bq_peach7_1`。沒有成人場景。
2. **充電座**｜at `npc` 桃桃七號（`npc_peachy_7`；她已留在主角的據點，跟著她就是在據點；她的充電座旁，深夜）｜條件：`at_home`、`bq_peach7_1`、深夜｜kind `choice`。她坐在充電座上，後頸接著線，說她想把「要」和「不要」排進自己的清單，需要有人幫她試。她先說了一遍規則：說「停」就是停，說「換」就是換，這兩個詞她都能聽見，也都能說。
   - 「解開桃桃七號的制服領口，和她並排躺在充電座旁，由你先開始」（誘惑 10）：主角輕輕解開制服領口的扣子，露出鎖骨下方那條橫向的檢修縫。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,peach7]]、`start_position`=並躺（主角是 A；她在充電座旁，一動也不動，等主角先開口，然後說「請繼續」，球形關節的喀聲和呼吸同步）。結果：親密度 +5，`bq_peach7_seat`。
   - 「讓桃桃七號先動，由她坐到你的腿上」（誘惑 10）：她說這次她想先動。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,peach7]]、`start_position`=膝上（桃桃七號是 A，把重心從左腳換到右腳，換成了主角腿上的位置，一句問候語也沒有說）。結果：親密度 +5，`bq_peach7_seat`。
   - 替她拔下充電線，說今晚只說話（定力 10）：她對著監視器說了二十七句不在清單裡的話，親密度 +3，`bq_peach7_seat`。
   - 完成：`bq_peach7_2`。
3. **更新日**｜at `npc` 桃桃七號（`npc_peachy_7`；她已留在主角的據點，跟著她就是在據點；蒲公英的工作台）｜條件：`at_home`、`bq_peach7_2`、深夜｜kind `choice`。蒲公英替她換韌體之後，說每次例行維護都有可能讓某些語句消失。桃桃七號說她怕更新，因為每一次更新之後，她對著監視器說過的話都會少幾句；她問，這一次能不能由主角替她記。
   - 替她把這一週的話一句一句寫進本子（調查 10）：成功，`bq_peach7_log`，立起 `bq_peach7_end_log`。
   - 請蒲公英在更新前備份她所有的語句（機械 13 或交涉 10）：成功，`bq_peach7_end_backup`。失敗，更新後少了三句，她說「沒關係，我現在知道哪三句不見了」，立起 `bq_peach7_end_log`。
   - 完成：`bq_peach7_3`、`bq_peach7_life_on`。沒有成人場景。

**結局**（互斥）

- **本子**（`bq_peach7_end_log`）：她的話一半在機體裡，一半在紙上。`npc_desc`：`personality` append：「她現在每天清晨排完貨架，會到主角那裡說一句清單以外的話，主角把那句寫進本子，她就把它從記憶裡拿出來，放心地關機。」
- **備份**（`bq_peach7_end_backup`）：每一次更新之後，她的話都還在。`npc_desc`：`personality` append：「她現在更新完韌體之後，會對著監視器把今天的話唸一遍，唸完才開機；她說這是她自己排的清單。」；`outfit` append：「她把名牌上店長補的『07』兩個字描了一遍，墨水比原來的深。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_peach7_shelf` 貨架（`cooldown_days` 5） | 桃桃七號 | `bq_peach7_life_on` | 25% | 近況：「桃桃七號這幾天把據點的貨架排到第三遍，每一遍都比前一遍朝外的標籤多一個。」貼文：桃桃七號發「今天整理了十四罐，全部朝外。」（2 小時後） |
| `nl_bq_peach7_log` 本子（`cooldown_days` 7） | 桃桃七號 | `bq_peach7_end_log` | 20% | 近況：「桃桃七號的本子寫到第二本，最新的一頁只有三個字：『今天高興』。」不發貼文 |
| `nl_bq_peach7_update` 更新之後（`cooldown_days` 10） | 桃桃七號 | `bq_peach7_end_backup` | 15% | 近況：「桃桃七號更新完韌體，坐在充電座上把十四句話唸了一遍，一句也沒有少。」貼文：桃桃七號發「全部都還在。」（4 小時後） |

**`feed`**：`{ who: peach7, as: party, text: "今天說了一句清單以外的話。", delay_hours: 2 }`。

---

### 澪「只有一位聽眾」（`bq_mio_`）

澪沒有身體，沒有人替她配音、替她寫歌；她怕沒有人在聽。這條線從樂園島後面那間只放著一支麥克風的小場館開始，一次只見一位粉絲，走到她唱一首沒有副歌也沒有同步的歌，只有主角一個人聽。**成年的前提**：她的形象在設定上是二十歲出頭的成年女性，這間小場館的入場規定只收成年的客人，進場時查驗；橋上的同步不是她的身體，而是她唯一能「被碰到」的地方，她自己決定要不要打開。**羅生門**：她背後有沒有人、是不是從牆外來，這條線一律不揭曉，只寫她怎麼說。主題是她的虛擬主播與聲音：所有人看到的是她的 SKIN，她的聲音是她最真的部分。

- **一句話**：讓一位被一萬人聽的偶像，只被一個人聽。
- **系列 id**：`bq_mio`（故事）
- **開頭**：`start.kind: npc`（她身上的話題；`where`：內海樂園島的那間小場館）；親密度 ≥ 60；`flags_any` `rg_everyone_sang`、`rg_everyone_end_cut`；黃金時段與深夜以外（白天）；`net`・內海樂園島的小場館。
- **標籤**：整條 `tendency:虛擬主播`、`female_partner`；第 2 步另帶 `tendency:聲音`。

**任務點**

1. **一支麥克風**｜不寫 at｜條件：開頭、白天｜kind `check`。小場館裡只有一支透明的麥克風和一張椅子。澪站在舞台正中央，沒有打歌服，只穿一件白色的短袖，聽眾人數的光在她的裙襬上只亮著一格：1。她問：「你聽得見我嗎？」有 `rg_everyone_sang` 時她說那一場同步之後，她第一次想知道一個人聽是什麼感覺；有 `rg_everyone_end_cut` 時她說副歌被切斷的那一刻，她是一個人唱完的，她想知道有沒有人聽見。
   - 回答「聽得見」，坐下（定力 10）：成功，她從麥克風前走下舞台，在主角旁邊坐下來，親密度 +5，`bq_mio_heard`。
   - 問她今天想唱什麼（交涉 10）：成功，她說她昨晚才想到的歌還沒有名字，親密度 +4，`bq_mio_song`。
   - 只在觀眾席坐著，什麼都不說：她唱了一整首，親密度 +3，`bq_mio_quiet`。
   - 完成：`bq_mio_1`。沒有成人場景。
2. **你看到的臉**｜不寫 at｜條件：`bq_mio_1`、白天｜kind `choice`。澪說每個人看到的她都不一樣，她很久沒有問過，別人看到的是誰。她問主角能不能打開橋的同步，讓她用聲音靠近一點，她說她只敢用聲音。
   - 「把橋的同步調深，面對面由你在上位，聽澪在你耳邊報出感覺」（同步 10，`tendency:聲音`）：同步慢慢退回來。澪小聲說，她現在知道你聽見的是誰了。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,mio]]、`start_position`=面對面（主角在上位；她的化身在內海裡是一圈水藍色的光，聲音貼在主角耳邊，一句一句報出自己聽見的主角的名字）。結果：親密度 +5，`bq_mio_voice`。
   - 「讓澪主導，她的化身與你交纏，由她決定同步的深淺與節奏」（同步 10，`tendency:聲音`）：同步慢慢退回來。澪說，剛才那個頻率她會記住。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,mio]]、`start_position`=交纏（澪是 A，化身的藍色長髮垂下來蓋住主角的視線，只剩聲音在移動）。結果：親密度 +5，`bq_mio_voice`。
   - 只說出你看到的臉，不開同步（交涉 10）：成功，她說這個答案和上一個人不一樣，她很高興，親密度 +3，`bq_mio_voice`。
   - 完成：`bq_mio_2`。
   - **退化**（`tendency:聲音` 關掉）：不寫「貼在耳邊的聲音」，只寫兩個人在光裡相視而坐；場景照進，不帶 `聲音`。
3. **沒有副歌的歌**｜不寫 at｜條件：`bq_mio_2`、白天｜kind `choice`。澪說她昨天寫完了那首歌，沒有副歌，沒有同步，只有一個人聽。她問主角，聽完之後，能不能告訴她哪裡不好。
   - 聽完，只說「再唱一遍」（定力 10）：`bq_mio_again`，立起 `bq_mio_end_one`。
   - 聽完，告訴她哪裡不夠好（表演 13）：成功，她說她要把那一句改掉，`bq_mio_end_one`。失敗，她安靜了一會兒，說謝謝，立起 `bq_mio_end_all`。
   - 請她在下一次公演把這首歌也唱給所有人：`bq_mio_end_all`。
   - 完成：`bq_mio_3`、`bq_mio_life_on`。沒有成人場景。

**結局**（互斥）

- **一位聽眾**（`bq_mio_end_one`）：每個月有一天，小場館只對主角開。`npc_desc`：`personality` append：「她每個月會有一天把樂園島的小場館鎖起來，只對主角開放，聽眾人數的光那一天永遠亮著一格。」
- **全場的一格**（`bq_mio_end_all`）：她唱給所有人，但她知道其中一格是主角。`npc_desc`：`personality` append：「她在公演的第三首歌之前會停一秒，環顧觀眾席；那一秒她在找主角的那一格，找到了才開口。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_mio_hall` 小場館（`cooldown_days` 7） | 澪 | `bq_mio_end_one` | 20% | 近況：「樂園島的小場館這個月又關了一天，沒有人知道她那天在唱給誰聽。」貼文：澪發「今天只有一位聽眾，謝謝你聽。」（3 小時後） |
| `nl_bq_mio_stage` 公演（`cooldown_days` 7） | 澪 | `bq_mio_end_all` | 25% | 近況：「澪的公演聽眾人數創了新高，第三首歌之前她停了一秒，沒有人知道她在看什麼。」貼文：澪發「你聽得見嗎？」（2 小時後） |
| `nl_bq_mio_song` 新的歌（`tendency:聲音`、`cooldown_days` 10） | 澪 | `bq_mio_life_on` | 20% | 近況：「澪的新歌沒有副歌，樂評說這是她第一首聽不出是誰寫的歌，澪沒有回應。」不發貼文 |

**`feed`**：`{ who: mio, as: party, text: "謝謝你聽，這首歌沒有副歌。", delay_hours: 3 }`。

---

### 蕾諾拉「大廳的客人」（`bq_lenora_`）

蕾諾拉的大廳永遠在舉行晚宴，她把每一位入侵者稱為客人，開出的條件裡一定有一條是多留一會兒。主角拿到夜鶯的管理憑證，或者在她的大廳坐了一夜成為樣本之後，第一次不是闖進去，而是被邀請。這條線從一副專門為主角擺的餐具開始，走到她第一次問客人，願不願意讓她離席。**成年的前提**：她的化身是三十歲上下的成年女性，她的記憶裡留著一個真人的待客習慣，這條線不揭曉那個人是誰，也不寫她是被誰訓練的，只寫她現在怎麼選。**一律以同意為前提**：她的蕾絲披肩是她的攻擊程式本體，在這條線裡由她自己決定要不要纏上主角，並且給主角一個「離席」的暗號，說出口她就收手，大廳的門立刻出現。主題是她的束縛與歡場：她把客人留下來，是一種被繫住的待客。

- **一句話**：讓一位永遠在留客的主人，第一次放客人離席，客人又自己走回來。
- **系列 id**：`bq_lenora`（故事）
- **開頭**：`start.kind: npc`（她身上的話題；`where`：內海夜鶯核心機房 B3 的大廳）；親密度 ≥ 60；`flags_any` `fc_nightingale_end_admin`、`fc_nightingale_end_template`；`flags_none` `fc_nightingale_end_sold`；`net`・夜鶯核心機房 B3 的大廳，黃金時段或深夜。
- **標籤**：整條 `tendency:束縛`、`female_partner`；第 2 步另帶 `tendency:歡場`。

**任務點**

1. **加了一副的餐具**｜不寫 at｜條件：開頭｜kind `check`。長桌上多了一副餐具，位置在她的右手邊。蕾諾拉站在門口，這一次，大廳的門沒有一扇不見。有 `fc_nightingale_end_admin` 時她說管理憑證在您手上，她不再是守關者，是待客的人；有 `fc_nightingale_end_template` 時她說您在這裡坐了一整夜，她第一次對一位客人沒有問「來拿什麼」。
   - 坐下，說「今晚什麼都不拿」（定力 10）：成功，她把酒杯放下，輕聲說「那太好了」，親密度 +5，`bq_lenora_seat`。
   - 問她那道菜的做法（調查 10）：成功，她把整道菜的步驟說了一遍，說到一半停住，說「這個步驟我不知道是誰教我的」，親密度 +4，`bq_lenora_dish`。
   - 先把自己的名字報給她，不報來意：親密度 +3，`bq_lenora_name`。
   - 完成：`bq_lenora_1`。沒有成人場景。
2. **多留一會兒**｜不寫 at（大廳的後室）｜條件：`bq_lenora_1`｜kind `choice`。蕾諾拉說她開出過上千次條件，每一次都是「請多留一會兒」，從來沒有人是因為想留下來而留下來的。她問主角，這一次可不可以是。她先說了離席的暗號：「外面很冷」說出口，門立刻出現，披肩立刻收回。
   - 「把橋接在她的大廳，讓蕾諾拉的化身跪在你面前，蕾絲繞在兩人的手腕上」（同步 10，`tendency:歡場`）：主角把橋接在她的大廳，披肩的蕾絲繞上手腕，鬆得剛好。`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,lenora]]、`start_position`=跪姿（她的化身在主角面前，蕾絲一圈圈繞在兩個人的手腕之間，每一圈都問「這樣可以嗎」）。結果：親密度 +5，`bq_lenora_stay`。
   - 「讓蕾諾拉跨到你身上，由她主導，決定留多久」（同步 10，`tendency:歡場`）：她說這次由她來主導，決定留多久，留不留。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,lenora]]、`start_position`=騎乘（蕾諾拉是 A，禮服的衩開到大腿，披肩在她的指間打了一個鬆結，她的手一直是三十七度）。結果：親密度 +5，`bq_lenora_stay`。
   - 說出暗號，離席，不帶任何理由：她說了一句「慢走」，這是她第一次說這兩個字，親密度 +3，`bq_lenora_leave`。
   - 完成：`bq_lenora_2`。
   - **退化**（`tendency:歡場` 關掉）：沒有晚禮服與待客的措詞，兩個人只是坐在長桌的兩端，爐火燒著；場景照進，不帶 `歡場`。
3. **門**｜不寫 at｜條件：`bq_lenora_2`｜kind `choice`。蕾諾拉看著大廳正中央那扇總是消失的門，說她想讓它留著一次。她問主角：如果門一直開著，客人還會回來嗎。
   - 離開，隔天再回來（定力 10）：成功，那扇門第二天仍然開著，她說「您回來了」，`bq_lenora_end_door`。
   - 離開，把一道菜的做法寫給她，請她替一位客人做一次（調查 10）：成功，`bq_lenora_end_dish`。
   - 留在大廳，坐到天亮：她說這是第一次有人沒有被她留下就留下，`time +8`，`bq_lenora_end_door`。
   - 完成：`bq_lenora_3`、`bq_lenora_life_on`。沒有成人場景。

**結局**（互斥）

- **開著的門**（`bq_lenora_end_door`）：她大廳的一扇門不再消失。`npc_desc`：`personality` append：「她大廳的正門現在一直開著，客人起身要走的時候，她會說『慢走』，而不是『外面很冷』。」
- **一道菜**（`bq_lenora_end_dish`）：她第一次把那道不知道誰教的菜做出來。`npc_desc`：`outfit` append：「她長桌的主位旁多了一只小砂鍋，裡面是她第一次做出來的那道菜，鍋蓋開著，熱氣是三十七度。」

**解鎖的日子**

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_lenora_door` 開著的門（`cooldown_days` 7） | 蕾諾拉 | `bq_lenora_end_door` | 20% | 近況：「夜鶯機房裡有人說，B3 的大廳最近多了一扇一直開著的門，守關的人沒有關。」貼文：蕾諾拉發「歡迎，客人，請先坐下。」（3 小時後） |
| `nl_bq_lenora_pot` 砂鍋（`cooldown_days` 7） | 蕾諾拉 | `bq_lenora_end_dish` | 20% | 近況：「蕾諾拉的長桌上放了一鍋湯，沒有任何一位客人坐下來喝。」不發貼文 |
| `nl_bq_lenora_lace` 披肩（`tendency:束縛`、`cooldown_days` 10） | 蕾諾拉 | `bq_lenora_life_on` | 15% | 近況：「蕾諾拉今晚的披肩比平常鬆，路過的潛網者說那是她第一次沒有把客人纏住。」不發貼文 |

**`feed`**：`{ who: lenora, as: party, text: "大廳很暖，門沒有關。", delay_hours: 4 }`。

---

## 6. 十七位固定 NPC

這一節的人都是 [NPCS](../world/NPCS.md) 第 3、5、6 節的固定 NPC（不在名冊上，她們有自己的場所與行程）。寫法與第 2 節相同，差別只有：

- **門檻**：親密度 ≥ **60**（夥伴是 70），加上她任務線的最終旗標（下表最右欄，寫成 `flags_any`）。縫縫、佐伯遙、K 沒有自己的線，借用別條線的旗標，借用的是哪一條寫在她那一節的「開頭」。佐伯遙與鬼塚凜在 QUESTS 裡沒有「離開」的旗標，所以開頭不寫 `flags_none`。
- **接在既有事件之後**：佐伯遙與 K 已有 `bond` 事件（`ev_ad_bond_haruka`、`ev_ad_bond_k`）。她們的線要求那件事件已經發生過一次，內容從「那一晚之後」開始，不重演。
- **性別標籤**：`female_partner`；K 是 `trans_partner`；鈴蘭與多莉是 `femboy_partner`；卡蜜拉是 `futa_partner`。
- **不寫**：久我課長、陸伯、久我玲、千歲等「不適合」的人不在這一節；朔在第 8 節以利益交換出場。

| 人物 | 線（前綴） | 主題（傾向） | 步數 | 前提的旗標（`flags_any`；親密度 ≥ 60） |
|---|---|---|---|---|
| 縫縫 | 劑量（`bq_fengfeng_`） | 藥；護士 | 3 | `pth_ripper_end_clinic`、`cp_cheng_end_heir` |
| 佐伯遙 | 睡滿六個小時（`bq_haruka_`） | 溺愛；服從 | 2 | `rg_bigsis_gave_back`、`rg_bigsis_took_charge` |
| 黛比 | 接縫的零件（`bq_debbie_`） | 御姐；半機娘 | 3 | `fc_lonestar_end_free`、`fc_lonestar_end_drafted` |
| 瑪姬 | 看清楚再畫（`bq_maggie_`） | 畫報系；暴露 | 3 | `fc_lonestar_end_free`、`fc_lonestar_end_drafted` |
| 三毛 | 擠成一團（`bq_sanmao_`） | 獸；群與融合 | 3 | `fc_nora_end_kept`、`fc_nora_end_moved` |
| Min | 窗外的人（`bq_min_`） | 虛擬主播；窺視 | 3 | `fc_doujin_end_wall` |
| 蒲公英 | 舊零件（`bq_dandelion_`） | 戀物；角色扮演 | 3 | `fc_doujin_end_wall` |
| K | 不准站在背後（`bq_k_`） | 妄想；支配 | 2 | `fc_doujin_end_wall` |
| 沈棠 | 一筆一筆（`bq_shentang_`） | 仙俠；恩與債 | 3 | `fc_kunlun_end_elder`、`fc_kunlun_end_freed` |
| 諾拉·辛 | 壓住這裡（`bq_norashin_`） | 護士；痛 | 3 | `fc_angel_end_nora` |
| 鈴蘭 | 下班之後（`bq_suzuran_`） | 御姐；性別流動 | 4 | `fc_nectar_end_whitecoat` |
| 蘿莎 | 來，坐下（`bq_rosa_`） | 歡場；溺愛 | 3 | `fc_honey_end_elders`、`fc_honey_end_sister` |
| 金恩雅 | 打火機（`bq_enya_`） | 痛；歡場 | 3 | `fc_honey_end_war`、`fc_honey_end_sister` |
| 紅綃 | 盤扣（`bq_hongxiao_`） | 服從；仙俠 | 3 | `fc_rouge_end_hongxiao` |
| 鬼塚凜 | 喊口號（`bq_rin_`） | 特攻 | 3 | `fc_tokko_end_rin`、`fc_tokko_end_eighth_kasumi`、`fc_tokko_end_eighth_yours` |
| 卡蜜拉 | 新的感覺（`bq_camilla_`） | 哥德；藥 | 3 | `fc_banquet_end_guard`、`fc_banquet_end_unveil` |
| 多莉 | 副駕駛座（`bq_dolly_`） | 野外；性別流動 | 3 | `fc_rose_end_family` |

---

### 縫縫「劑量」（`bq_fengfeng_`）

縫縫在蜜腺當醫師的時候，每一種藥的劑量都由她一個人簽字。吊銷執照之後，她把那批沒有上市的鎮靜與敏感劑帶了出來，鎖在診所的冰箱裡，從沒有給任何人用過。這條線讓她第一次把劑量交給另一個人一起決定，再把那件洗到發白的白袍穿上。主題是她的藥與護士。

- **一句話**：替一個簽了十年劑量的醫師，分擔她從來不讓別人碰的那一行字。
- **系列 id**：`bq_fengfeng`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `pth_ripper_end_clinic`、`cp_cheng_end_heir`（借改造師路數與澄的線）；`flags_none` `pth_ripper_end_nectar`（走了蜜腺，她一週不說話，線不開）；蜂巢・四號塔地下室診所，深夜。
- **標籤**：整條 `tendency:藥`、`female_partner`；第 2 步另帶 `tendency:護士`。

**任務點**

1. **藥單**｜at `block` 四號塔（診所）｜條件：開頭｜kind `check`。縫縫把診所的燈關了一半，手術台上攤著一張手寫的藥單，上面有七種藥名和七行劑量，每一行都被她用紅筆改過兩次。她說這是她從蜜腺帶出來的東西，她算了十四次，沒有一次敢讓人試。有 `pth_ripper_end_clinic` 時，她說主角的診所開在隔壁，要是哪天有人敲門，她不想只剩一個人簽字；有 `cp_cheng_end_heir` 時，她說澄接了鑰匙之後，凌晨三點的門終於有人替她開，她反而睡不著。
   - 幫她核對藥單（醫療 13）：成功，主角指出第四行的劑量少算了一位小數，縫縫罵了一句，然後改了，親密度 +5，`bq_fengfeng_checked`。失敗，她把藥單抽回去，說外行人不要亂看，親密度 +1。
   - 問她為什麼不自己試（交涉 10）：成功，她說因為試的人會是她，簽字的人也是她，沒有一個人能在中間說停，親密度 +4，`bq_fengfeng_checked`。
   - 只替她泡一杯茶：親密度 +2，`bq_fengfeng_tea`。
   - 完成：`bq_fengfeng_1`。沒有成人場景。
2. **白袍**｜at `block` 四號塔（診所的診察室）｜條件：`bq_fengfeng_1`、深夜｜kind `choice`。縫縫從櫃子最裡面拿出一件漿過的白袍穿上，扣子扣到領口，說她穿這個才知道手該放在哪裡。她要主角坐到診察椅上，用診察的口氣說話，這一次她打算「看診」到最後。
   - 「把縫縫抱到診察台的邊緣，面對面，只解開她白袍的下半扣子」（誘惑 10，`tendency:護士`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,fengfeng]]、`start_position`=面對面（主角是 A，把她抱到診察台的邊緣；她的白袍只解開下半的扣子）。結果：親密度 +5，`bq_fengfeng_coat`。
   - 「讓縫縫跨到你身上，由她一邊問這裡痛不痛，一邊動」（誘惑 10，`tendency:護士`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,fengfeng]]、`start_position`=騎乘（縫縫是 A，她一邊用診察的口氣問「這裡痛不痛」一邊動，夜課「交給你」用得到）。結果：親密度 +5，`bq_fengfeng_coat`。
   - 只讓她量脈搏（定力 10）：她的手指在主角的手腕上停了很久，說心跳比她以為的快，親密度 +3，`bq_fengfeng_coat`。
   - 完成：`bq_fengfeng_2`。
   - **退化**（`tendency:護士` 關掉）：她穿平常的墨綠色手術服，沒有「看診」的口氣，場景照進，不帶 `護士`。
3. **最小的那一格**｜at `block` 四號塔（診所）｜條件：`bq_fengfeng_2`、深夜｜kind `choice`。縫縫把冰箱最下層那個保溫盒拿出來，裡面是一支一毫升的針筒，她說這是藥單上最輕的一種：它只讓皮膚變得更敏感，兩個小時就會退。她把針筒放在桌上，請主角決定要不要用，用的話，劑量由兩個人一起定。
   - 只用四分之一劑量，躺下讓她一手按著你的脈搏，由她主導做愛（醫療 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,fengfeng]]、`start_position`=並躺（縫縫是 A，她隨時一手按在主角的脈搏上，隨時可以停；夜課「讓我喘一下」在這一場用得到）。`bq_fengfeng_dose`，立起 `bq_fengfeng_end_dose`。
   - 兩個人各用一點藥，面對面交纏著做愛（醫療 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、`start_position`=交纏。`bq_fengfeng_dose`，立起 `bq_fengfeng_end_dose`。失敗：劑量算錯一格，她替主角冰敷到天亮，`time +8`，親密度 +2，立起 `bq_fengfeng_end_coat`。
   - 不用，把針筒放回冰箱（定力 10）：縫縫沉默了一會兒，說「好，那我再算一遍」，立起 `bq_fengfeng_end_coat`。
   - 完成：`bq_fengfeng_3`、`bq_fengfeng_life_on`。

**結局**（互斥）

- **兩個人的劑量**（`bq_fengfeng_end_dose`）：她第一次讓別人替自己的劑量負責。`npc_desc`：`personality` append：「她現在每改一次藥單的劑量，就會把紙遞給主角看一遍，等主角點頭之後才簽字。」；`outfit` append：「她診察的時候會穿上那件漿過的白袍，領口的扣子扣到最上面一顆。」
- **漿過的白袍**（`bq_fengfeng_end_coat`）：藥單仍然鎖在冰箱裡，白袍留在櫃子外面。`npc_desc`：`outfit` append：「她的櫃子外面掛著一件漿過的白袍，凌晨有人敲門時，她會先把它穿上再去開門。」

**解鎖的日子**（`bq_fengfeng_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_fengfeng_sheet` 改藥單（`tendency:藥`、`cooldown_days` 7） | 縫縫 | `bq_fengfeng_end_dose` | 20% | 近況：「縫縫這幾天在診所裡改藥單，改完的那一張貼在冰箱門上，旁邊多了一行主角的簽名。」不發貼文 |
| `nl_bq_fengfeng_coat` 穿白袍開門（`cooldown_days` 7） | 縫縫 | `bq_fengfeng_life_on` | 25% | 近況：「縫縫昨天凌晨穿著白袍替一個被刀劃傷的人縫針，縫完之後罵了對方二十分鐘。」貼文：路人發「地下室診所的醫師今天穿白的，大家排隊排得很安靜。」（5 小時後） |
| `nl_bq_fengfeng_fridge` 冰箱的燈（`cooldown_days` 10） | 縫縫 | `bq_fengfeng_life_on` | 15% | 近況：「縫縫把診所冰箱最下層的保溫盒換了一個新的鎖。」不發貼文 |

**`feed`**：`{ who: fengfeng, as: party, text: "今天的藥單我看了兩次，沒有算錯。", delay_hours: 4, audience: { knows: "fengfeng" } }`。

---

### 佐伯遙「睡滿六個小時」（`bq_haruka_`）

遙借了浴室，在沙發上睡著，那一晚主角什麼也沒有要求。這條線接在 `ev_ad_bond_haruka` 之後：她終於請到了一個週末，有人替她把鬧鐘關掉。主題是她的溺愛與服從：她想被照顧，也想把決定交給一個不會讓她後悔的人。

- **一句話**：讓一個十四個月沒有請過假的社畜，睡滿六個小時，再睡滿一個週末。
- **系列 id**：`bq_haruka`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flag { key: bond:haruka_met }`（`ev_ad_bond_haruka` 發生過就立這個旗標，ADULT_EVENTS 那一件；IMP-46）；`flags_any` `rg_bigsis_gave_back`、`rg_bigsis_took_charge`（借流竄 AI「姐姐大人」的線）；蜂巢・四號塔（主角的據點或她的房間），深夜。
- **標籤**：整條 `tendency:溺愛`、`female_partner`；第 2 步另帶 `tendency:服從`。

**任務點**

1. **請假單**｜at `block` 四號塔（主角的據點）｜條件：開頭｜kind `check`。遙站在門口，這一次她沒有說「不好意思」，兩手抱著一張列印出來的請假單，上面的核准欄已經蓋了章。有 `rg_bigsis_gave_back` 時，她說那張單子是她自己填的，她想了三天才敢交；有 `rg_bigsis_took_charge` 時，她說是主角上次替她排好的那一週，她照著填的。她問主角，這個週末她可不可以哪裡都不去。
   - 替她把門鎖上，手機關機（交涉 10）：成功，她站在原地發了一會兒呆，然後把公事包放在地上，親密度 +5，`bq_haruka_off`。
   - 替她煮一鍋粥：親密度 +3，`bq_haruka_off`。
   - 提醒她還有一份報告（定力 10）：她的肩膀縮回去，說對，她應該先把報告做完，親密度 −2。
   - 完成：`bq_haruka_1`。沒有成人場景。
2. **交給你了**｜at `block` 四號塔（主角的據點）｜條件：`bq_haruka_1`、夜｜kind `choice`。遙洗完澡，穿著起毛球的灰色運動服坐在沙發邊緣，說她想把這個週末完全交給主角決定，吃什麼、睡幾點、做什麼都可以。她說這句話的時候一直盯著自己的膝蓋。
   - 替她決定，從現在開始（誘惑 10，`tendency:服從`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,haruka]]、`start_position`=膝上（主角是 A；遙坐在主角的腿上，每一個動作都先等主角開口）。結果：親密度 +6，`bq_haruka_gave`，立起 `bq_haruka_end_gave`。（工單 0is 設計備註：夜課「交給你」在這一場用得到）
   - 問她想要什麼，讓她選一件（交涉 10，`tendency:服從`）：成功，她用很小的聲音說了一件事，主角照辦；`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=並躺（遙是 A，慢慢地，從容地，她睡著之前一直牽著主角的手）。親密度 +6，`bq_haruka_chose`，立起 `bq_haruka_end_chose`。失敗：她紅著臉說「都可以」（工單 0in 設計備註：，主角改走第一個選項）。
   - 讓她先睡（定力 10）：她在沙發上睡了九個小時，醒來時身上蓋著毯子，`time +9`，親密度 +4，`bq_haruka_rest`，立起 `bq_haruka_end_chose`。
   - 完成：`bq_haruka_2`、`bq_haruka_life_on`。
   - **退化**（`tendency:服從` 關掉）：她沒有「全部交給你」那句話，只說想在主角身邊待一個週末，場景照進，由開場公式決定誰主導。

**結局**（互斥）

- **交出去的週末**（`bq_haruka_end_gave`）：她習慣在走廊上道歉的聲音變小了。`npc_desc`：`personality` append：「她在主角面前不再說『不好意思』，改說『交給你了』，說的時候嘴角會往上翹一點。」
- **自己選的一件事**（`bq_haruka_end_chose`）：她第一次在主角面前說出自己要什麼。`npc_desc`：`personality` append：「她睡滿六個小時之後會多話，這時候她會告訴主角一件她今天想做的事，說完會問可不可以。」；`outfit` append：「她下班後換上的灰色運動服多了一件主角送的針織外套。」

**解鎖的日子**（`bq_haruka_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_haruka_sleep` 準時下班（`cooldown_days` 7） | 佐伯遙 | `bq_haruka_life_on` | 25% | 近況：「遙這個禮拜有兩天準時下班，走廊的燈只亮了一下就熄了。」貼文：遙發「今天六點下班，回家睡覺。」（2 小時後） |
| `nl_bq_haruka_coat` 針織外套（`cooldown_days` 7） | 佐伯遙 | `bq_haruka_end_chose` | 20% | 近況：「遙穿著一件不合尺寸的針織外套去上班，同事問她哪裡買的，她說朋友送的。」不發貼文 |
| `nl_bq_haruka_handoff` 把決定交出去（`tendency:服從`、`cooldown_days` 10） | 佐伯遙 | `bq_haruka_end_gave` | 15% | 近況：「遙這個月把便當的菜單、通勤的路線和下個月的存款目標都傳給了主角，等主角回覆『好』才行動。」不發貼文 |

**`feed`**：`{ who: haruka, as: party, text: "睡了九個小時。醒來的時候，沒有人在催我。", delay_hours: 6 }`。

---

### 黛比「接縫的零件」（`bq_debbie_`）

黛比的右腿是星旗的義肢，帳面上早該歸還，換零件那一天她會把腿放在膝上，讓人看接縫。這條線從義肢換新之後開始：她第一次讓人以手指碰那一圈接縫，再把帶兩百多人的口氣放下來。主題是她的御姐與半機娘。

- **一句話**：替一個帶了兩百個人的大姐頭，把她右腿的接縫當成只屬於兩個人的事。
- **系列 id**：`bq_debbie`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_lonestar_end_free`、`fc_lonestar_end_drafted`；`flags_none` `fc_starbelle_end_betray`（走星旗背叛線，孤星連被打散）；蜂巢・東側（彈殼與巡守站樓上），深夜。
- **標籤**：整條 `tendency:御姐`、`female_partner`；第 2 步另帶 `tendency:半機娘`。

**任務點**

1. **煙**｜at `block` 東側（彈殼）｜條件：開頭｜kind `story`。黛比坐在彈殼最裡面的位子，把一根沒有點燃的雪茄放在桌上，另一根推到主角面前。有 `fc_lonestar_end_free` 時，她說孤星連現在歸自己了，兩百多人的飯她可以放心煮，今晚第一次沒有人來報告；有 `fc_lonestar_end_drafted` 時，她說連上的人換了星旗的臂章，她替每一個人簽了字，卻覺得右腿比以前重。她要主角陪她把這根菸抽完，不要談公事。
   - 陪她坐到雪茄燃完（定力 10）：成功，她說了一件蕾絲戰爭最後一年的事，說完才發現自己說了，親密度 +5，`bq_debbie_smoke`。
   - 問她右腿的事（交涉 10）：成功，她把褲管捲到膝蓋上，讓主角看接縫，親密度 +4，`bq_debbie_smoke`。失敗：她把腿放下去說今天不聊，親密度 +1。
   - 完成：`bq_debbie_1`。沒有成人場景。
2. **接縫**｜at `block` 東側（巡守站樓上，她的房間）｜條件：`bq_debbie_1`、深夜｜kind `choice`。黛比的房間裡只有一張行軍床和一面釘滿家屬照片的牆。她把義肢卸下來放在床邊，坐在床緣，說這一圈的皮膚比別的地方敏感，她以前從沒有讓人碰過，她問主角敢不敢。
   - 「和黛比並排躺下，用你的手與口撫摸、舔她的接縫」（誘惑 13，`tendency:半機娘`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,debbie]]、`start_position`=並躺（主角是 A，用手與口撫摸、舔她義肢與皮膚相接的接縫，她的呼吸會先亂在那一圈）。結果：親密度 +6，`bq_debbie_seam`。
   - 「讓黛比用大腿夾住你的腰，由她在上位，義肢那一邊留到最後才碰」（誘惑 13，`tendency:半機娘`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,debbie]]、`start_position`=騎乘（黛比是 A，她用結實的大腿夾住主角的腰，義肢的那一邊留在最後才碰）。結果：親密度 +6，`bq_debbie_seam`。（工單 0is 設計備註：夜課「換我在上面」「交給你」用得到）
   - 替她把義肢重新裝回去，今晚到這裡（機械 10）：她看了主角很久，說「明天再說」，親密度 +3，`bq_debbie_seam`。
   - 完成：`bq_debbie_2`。
   - **退化**（`tendency:半機娘` 關掉）：換成她的肩與背，這一晚她只讓主角替她按摩肩膀上扛行軍包磨出來的繭，場景照進，不碰義肢。
3. **沒有人下命令的夜晚**｜at `block` 東側（她的房間）｜條件：`bq_debbie_2`、深夜｜kind `choice`。黛比說她下了二十年的命令，每一句都不超過十個字。她想試試一整個晚上不下命令，由主角主導，她只回答「是」或「不是」。
   - 讓黛比跪在床邊，由你主導，決定接下來每一步要她做什麼（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、`start_position`=跪姿（黛比跪在床邊，主角站著；她只用一個字回答）。`bq_debbie_off`，立起 `bq_debbie_end_off`。（工單 0is 設計備註：夜課「立正」在這一場用得到）
   - 由你主導，不下命令，只用問句問她，她只回答「是」或「不是」，把她抱起來做愛（表演 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=抱起來（主角是 A，每一句都是問句，黛比只答「是」或「不是」）。`bq_debbie_order`，立起 `bq_debbie_end_leg`。
   - 只陪她睡（定力 10）：她把整個頭枕在主角的肩膀上，立起 `bq_debbie_end_leg`。
   - 完成：`bq_debbie_3`、`bq_debbie_life_on`。

**結局**（互斥）

- **一整晚的「是」**（`bq_debbie_end_off`）：她第一次把口氣完全放下。`npc_desc`：`personality` append：「她和主角單獨在房間裡的時候，不再下命令，一句話裡常常只有一個『是』字，說完會把雪茄放下。」
- **接縫的零件**（`bq_debbie_end_leg`）：她開始讓人碰那條腿。`npc_desc`：`appearance` append：「她右腿義肢的接縫周圍纏著一圈主角送的灰色護帶，換零件的時候她會把腿放在主角的膝上。」

**解鎖的日子**（`bq_debbie_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_debbie_cigar` 兩根雪茄（`cooldown_days` 7） | 黛比 | `bq_debbie_life_on` | 25% | 近況：「黛比在彈殼的位子上放了兩根雪茄，其中一根從頭到尾沒有點。」貼文：路人發「上士今天在彈殼等人，來的人還沒來。」（3 小時後） |
| `nl_bq_debbie_band` 灰色的護帶（`tendency:半機娘`、`cooldown_days` 10） | 黛比 | `bq_debbie_end_leg` | 20% | 近況：「黛比的義肢換了一條新護帶，隊員問是誰送的，她叫他們去巡邏。」不發貼文 |
| `nl_bq_debbie_quiet` 一個字（`cooldown_days` 10） | 黛比 | `bq_debbie_end_off` | 15% | 近況：「黛比昨天在巡守站的晨會上只說了三個字，隊員們整天都在猜是怎麼回事。」不發貼文 |

**`feed`**：`{ who: debbie, as: party, text: "今天的班表由別人決定。", delay_hours: 5, audience: { knows: "debbie" } }`。

---

### 瑪姬「看清楚再畫」（`bq_maggie_`）

瑪姬在機鼻上畫過上百個女人，每一個她都要先從頭到腳看清楚才下筆。她手抖的事沒有告訴過任何人，也從沒有讓人這樣看她。這條線把「看」換個方向：由她當被看的人，由主角拿噴槍。主題是她的畫報系與暴露。

- **一句話**：讓一個畫了上百個女人的畫師，站到自己的牆前面，被看清楚。
- **系列 id**：`bq_maggie`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_lonestar_end_free`、`fc_lonestar_end_drafted`（借孤星連的線）；`flags_none` `fc_starbelle_end_betray`；蜂巢・東側「月曆工坊」（車庫後面），夜。
- **標籤**：整條 `tendency:畫報系`、`female_partner`；第 2 步另帶 `tendency:暴露`。

**任務點**

1. **草稿**｜at `block` 東側（月曆工坊閣樓）｜條件：開頭｜kind `story`。瑪姬把一疊上百張的草稿攤在閣樓地板上，說她要畫的那面牆已經選好，位置在車庫後牆，從左到右是她母親畫過的每一架機甲。她抬起頭，說她唯一沒有草稿的是最後一架，那一架她想畫一個還活著的人。
   - 問她想畫誰（交涉 10）：成功，她說她還沒決定，視線卻一直停在主角身上，親密度 +4，`bq_maggie_ask`。
   - 替她把草稿按年份排好（機械 10）：成功，她在最底下找出一張沒有畫完的自畫像，親密度 +4，`bq_maggie_ask`。
   - 完成：`bq_maggie_1`。沒有成人場景。
2. **模特兒**｜at `block` 東側（月曆工坊閣樓）｜條件：`bq_maggie_1`、夜｜kind `choice`。瑪姬要主角站在閣樓的燈下，用她看機師的方式從頭到腳看了一遍，然後說最後一個姿勢要脫掉外套。她放下噴槍，拿起鉛筆，說她今天手穩，不過看久了手會抖。
   - 脫掉外套，站在燈下（誘惑 10，`tendency:暴露`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,maggie]]、`start_position`=面對面（主角站著當模特兒，她坐在工作凳上畫到手開始抖，丟下鉛筆，把主角拉近）。結果：親密度 +5，`bq_maggie_model`。
   - 換她站到燈下，靠著她母親的草稿牆，和她做愛（交涉 13，`tendency:暴露`）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=靠牆（瑪姬站在她母親的草稿牆前，是 A）。她說她從來沒被畫過。結果：親密度 +6，`bq_maggie_model`。
   - 只畫畫就好（定力 10）：她畫完那一張，手一直在抖，主角把手蓋上去，她沒有躲，親密度 +3，`bq_maggie_model`。
   - 完成：`bq_maggie_2`。
   - **退化**（`tendency:暴露` 關掉）：兩人都穿著工作服，她畫主角的手與臉，場景照進，不用「站在燈下」那一段。
3. **最後一架**｜at `block` 東側（車庫後牆）｜條件：`bq_maggie_2`、夜｜kind `choice`。瑪姬在車庫後牆上用粉筆打出最後一架機甲的輪廓，說機鼻上的女人要畫誰，她一直拿不定主意，今天決定了。她把噴槍放在主角的手上，要主角幫她握穩，因為這一筆她的手會抖。
   - 握著她的手，一起畫那一筆（機械 13）：成功，噴出來的線很直，她把頭靠在主角的肩上，立起 `bq_maggie_end_wall`。
   - 讓她畫自己，然後在車庫後牆邊和她做愛（交涉 13）：成功，她用自己的臉畫了機鼻上的女人，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,maggie]]、`start_position`=從後面（瑪姬靠在車庫後牆上，是 A）。立起 `bq_maggie_end_self`。
   - 不碰噴槍，在旁邊陪她畫完（定力 10）：她畫了四個小時，手抖了兩次，`time +4`，立起 `bq_maggie_end_wall`。
   - 完成：`bq_maggie_3`、`bq_maggie_life_on`。

**結局**（互斥）

- **主角的手**（`bq_maggie_end_wall`）：機鼻上的女人沒有臉，只有一隻握噴槍的手。`npc_desc`：`outfit` append：「她連身工作服的袖口上多了一道用噴槍畫出來的直線，那是主角握著她的手畫的。」；`personality` append：「她的手抖得厲害時，會把噴槍交給主角，說『握著』。」
- **她自己的臉**（`bq_maggie_end_self`）：她第一次把自己畫上去。`npc_desc`：`appearance` append：「車庫後牆上多了一架機甲，機鼻上的女人留著灰白色的不對稱短髮，右眼的眼角有一道很深的細紋。」

**解鎖的日子**（`bq_maggie_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_maggie_wall` 車庫後牆（`cooldown_days` 7） | 瑪姬 | `bq_maggie_life_on` | 25% | 近況：「瑪姬這幾天都在車庫後牆上畫，路過的孤星連隊員會停下來看一眼才走。」貼文：路人發「月曆工坊的後牆多了一架新的，沒看到簽名。」（4 小時後） |
| `nl_bq_maggie_model` 工坊的模特兒（`tendency:畫報系`、`cooldown_days` 10） | 瑪姬 | `bq_maggie_life_on` | 15% | 近況：「瑪姬在月曆工坊貼了一張招募模特兒的紙，只寫了『要站得住的』。」不發貼文 |
| `nl_bq_maggie_steady` 今天手穩（`cooldown_days` 7） | 瑪姬 | `bq_maggie_end_wall` | 20% | 近況：「瑪姬昨天一整天的手都很穩，她說是因為有人在旁邊。」不發貼文 |

**`feed`**：`{ who: maggie, as: party, text: "最後一架畫完了，簽名還沒想好。", delay_hours: 6 }`。

---

### 三毛「擠成一團」（`bq_sanmao_`）

三毛在屋頂村不遮耳朵與尾巴，睡覺的時候整村的人擠成一團。她從來沒有帶人進過那一團，因為那是家人才有的位子。這條線讓主角加入她們睡覺時的那一團，也就是和她們一起做愛。主題是她的獸與群與融合。

- **一句話**：讓一個把整個屋頂村當成家的人，把主角收進睡覺的那一團。
- **系列 id**：`bq_sanmao`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_nora_end_kept`（場景照結局分屋頂村／月台市）；屋頂村（保住）或地下層・月台市（搬遷），夜。
- **標籤**：整條 `tendency:獸`、`female_partner`；第 3 步另帶 `tendency:群與融合`。

**任務點**

1. **小朋友，過來**｜at `block` 屋頂村的鐵皮屋｜條件：開頭｜kind `story`。三毛斜靠在門框上，用一條舊毯子把主角裹起來，說今晚的風大。她把右耳尖上缺的那一塊指給主角看，說那是她第一次裝耳朵的時候被廣告公司的人夾斷的，那一天她哭了，這件事除了她自己，只告訴過現在的主角。
   - 摸她的耳朵（誘惑 10）：成功，她的耳朵先往後貼，再慢慢豎起來，喉嚨裡發出低沉的聲音，親密度 +5，`bq_sanmao_ears`。
   - 只聽，不碰（定力 10）：成功，她說了一整個小時，最後靠在主角的肩上睡著，`time +1`，親密度 +4，`bq_sanmao_ears`。
   - 完成：`bq_sanmao_1`。沒有成人場景。
2. **尾巴**｜at `block` 同上（鐵皮屋）｜條件：`bq_sanmao_1`、夜｜kind `choice`。三毛把尾巴孔的寬褲解開，說她的尾巴比耳朵誠實，開心的時候會自己捲起來，她管不住。她要主角陪她躺在鐵皮屋的墊子上。
   - 「和三毛並排躺下，用你的手撫摸她尾巴的根部」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,sanmao]]、`start_position`=並躺（主角是 A，用手撫摸尾巴的根部，她會用鼻子頂主角的下巴）。結果：親密度 +5，`bq_sanmao_tail`。
   - 「讓三毛跨到你身上，由她慢慢地動」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（三毛是 A，慢，尾音拖得很長；夜課「指腹游走」用得到）。結果：親密度 +5，`bq_sanmao_tail`。
   - 替她梳尾巴的毛（定力 10）：她趴著睡著，呼嚕聲響了半個晚上，親密度 +3，`bq_sanmao_tail`。
   - 完成：`bq_sanmao_2`。
3. **睡覺的那一團**｜at `block` 同上（村子中間的大墊子）｜條件：`bq_sanmao_2`、夜、`not district_state { state: flood }`（原本「不下雨」，AUDIT-events E20）｜kind `choice`。屋頂村的人睡覺時擠在一張大墊子上，三毛說今晚她想讓主角躺在最中間。屋頂村另外有兩位成年的野良睡在旁邊，她問主角要不要在中間和她做愛。
   - 躺到墊子中間，在睡著的野良旁邊和三毛做愛（交涉 10，`tendency:群與融合`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,sanmao]]、`start_position`=交纏。`bq_sanmao_pile`，立起 `bq_sanmao_end_pile`。
   - 只和三毛一個人做愛，請其他人背過身去睡（定力 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,sanmao]]、`start_position`=面對面。`bq_sanmao_two`，立起 `bq_sanmao_end_tail`。
   - 只躺在最中間，什麼都不做：立起 `bq_sanmao_end_pile`。
   - 完成：`bq_sanmao_3`、`bq_sanmao_life_on`。

**結局**（互斥）

- **睡在中間**（`bq_sanmao_end_pile`）：主角在屋頂村有了固定的位子。`npc_desc`：`personality` append：「她睡覺時總把主角推到墊子的最中間，自己和其他人圍在外面，說這樣風吹不到。」
- **尾巴的位子**（`bq_sanmao_end_tail`）：三毛只讓主角靠近她的尾巴。`npc_desc`：`appearance` append：「她的尾巴現在見到主角就會自己捲起來，尾巴根的毛被主角梳過的那一側比另一側短了一截。」

**解鎖的日子**（`bq_sanmao_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_sanmao_sun` 曬太陽的位子（`cooldown_days` 7） | 三毛 | `bq_sanmao_life_on` | 25% | 近況：「三毛這幾天在水塔邊多留了一個曬太陽的位子，沒有人敢坐。」貼文：村民發「村長今天叫人把毯子翻面，說要留給晚上的客人。」（3 小時後） |
| `nl_bq_sanmao_pile` 大墊子（`tendency:群與融合`、`cooldown_days` 10） | 三毛 | `bq_sanmao_end_pile` | 20% | 近況：「屋頂村的大墊子又加寬了一尺，三毛說是因為最近睡的人變多了。」不發貼文 |
| `nl_bq_sanmao_comb` 梳毛（`cooldown_days` 7） | 三毛 | `bq_sanmao_end_tail` | 20% | 近況：「三毛叫村裡的人去買了一把新的梳子，買回來的那把她只讓一個人用。」不發貼文 |

**`feed`**：`{ who: sanmao, as: party, text: "小朋友，今晚上來，位子我留了。", delay_hours: 3, audience: { knows: "sanmao" } }`。

---

### Min「窗外的人」（`bq_min_`）

Min 在現實裡一次只說得出三四個字，在頻道裡一次打出一整頁。她把自己藏在螢幕後面看人，也寫了一張虛擬主播的同人皮。這條線讓她第一次用皮底下的身體，在一個人面前說話，也讓她第一次被人從窗外看回來而不移開視線。她是二十七歲的成年人，這條線的每一步都由她自己決定。主題是她的虛擬主播與窺視。

- **一句話**：替一個只敢躲在螢幕後面的人，把螢幕拿掉，留下一扇窗。
- **系列 id**：`bq_min`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_doujin_end_wall`（賣畫師的 `_sold` 結局午夜印刷不再和主角說話，不開）；`flags_none` `fc_doujin_end_sold`；蜂巢・四號塔七樓「午夜印刷」（她角落的位子），深夜。
- **標籤**：整條 `tendency:虛擬主播`、`female_partner`；第 3 步另帶 `tendency:窺視`。

**任務點**

1. **一整頁**｜at `block` 四號塔七樓｜條件：開頭｜kind `story`。Min 把主角叫到她角落的位子，螢幕上是一個很長的對話框，她事先打好了一整頁字，要主角自己讀。她坐在旁邊，雙腳收到椅子上，眼睛盯著主角的手。字裡寫著她排練了三個星期才寫成的一句話：她想在主角面前把那張同人皮穿起來。她沒有提那段撿來的碼，也沒有提買家是誰。
   - 用打字回覆，陪她打完一整頁（同步 10）：成功，她第一次抬頭看了主角的眼睛三秒，親密度 +5，`bq_min_typed`。
   - 開口說「好」（交涉 10）：成功，她點頭，打字回「謝謝」，親密度 +4，`bq_min_typed`。
   - 完成：`bq_min_1`。沒有成人場景。
2. **皮**｜at `block` 四號塔七樓（她的小隔間）｜條件：`bq_min_1`、深夜｜kind `choice`。Min 戴上降噪耳機，啟動那張靛藍長髮的虛擬主播皮，鏡頭只對準她一個人，直播間的人數寫著「1」，那一個人是主角。她在皮的後面說話，聲音變得比平常大很多。她說她用皮說的話，有一半她自己也是第一次聽到。
   - 「讓Min坐到你的腿上，皮的動作跟著她的身體同步」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,min]]、`start_position`=膝上（主角是 A，Min 坐在主角腿上，雙手還握著滑鼠；皮的動作跟著她的身體同步）。結果：親密度 +5，`bq_min_skin`。
   - 「讓Min摘下耳機，面對面由她主導」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=面對面（Min 是 A，她摘下耳機，直接看著主角）。結果：親密度 +5，`bq_min_skin`。
   - 只在頻道裡陪她聊，她不開皮（定力 10）：她打了一個晚上的字，`time +8`，親密度 +3，`bq_min_skin`。
   - 完成：`bq_min_2`。
3. **窗**｜at `block` 四號塔七樓（她的小隔間，面向天井的那扇窗）｜條件：`bq_min_2`、深夜｜kind `choice`。Min 平常站在這扇窗後面看樓下的客人。今晚她拉開窗簾，要主角站在窗前，她站在主角的背後看，也請主角隨時轉身看她，這一次她不把視線移開。
   - 讓她看，也轉身看她（誘惑 13，`tendency:窺視`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,min]]、`start_position`=從後面（Min 站在主角背後，是 A，兩個人都朝著窗，窗外只有一片對面樓的暗窗）。`bq_min_window`，立起 `bq_min_end_window`。
   - 拉上窗簾，只用螢幕（交涉 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、`start_position`=並躺（兩個人在一台螢幕前，Min 用打字說話，主角照著做）。`bq_min_screen`，立起 `bq_min_end_skin`。
   - 坐在窗邊陪她看樓下：立起 `bq_min_end_skin`。
   - 完成：`bq_min_3`、`bq_min_life_on`。

**結局**（互斥）

- **開著的窗**（`bq_min_end_window`）：她第一次在別人面前不把視線移開。`npc_desc`：`personality` append：「她和主角單獨在一起的時候，會抬頭看主角的眼睛，要撐過三秒才移開視線。」；`outfit` append：「她在屋裡穿的黑色舊 T 恤，領口多了一枚主角送的小別針。」
- **只對一個人開的皮**（`bq_min_end_skin`）：她只在主角面前用那張皮說話。`npc_desc`：`personality` append：「她用那張靛藍長髮的皮和主角說話時，一句話能連續說七八個字，聲音也比平常大。」

**解鎖的日子**（`bq_min_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_min_room` 直播間的「1」（`tendency:虛擬主播`、`cooldown_days` 7） | Min | `bq_min_life_on` | 20% | 近況：「Min 這幾天晚上都開了一個沒有人知道的直播間，觀看人數永遠只有一個人。」貼文：Min 發「今天的觀眾，準時。」（4 小時後） |
| `nl_bq_min_window` 窗簾（`tendency:窺視`、`cooldown_days` 10） | Min | `bq_min_end_window` | 15% | 近況：「Min 的小隔間裡窗簾這幾天都沒有拉上，蒲公英問她為什麼，她打字回『有人要來』。」不發貼文 |
| `nl_bq_min_talk` 說話（`cooldown_days` 7） | Min | `bq_min_life_on` | 20% | 近況：「Min 昨天對 K 說了一句超過五個字的話，K 當場把畫面關掉。」不發貼文 |

**`feed`**：`{ who: min, as: party, text: "（打字）今天，開口了。", delay_hours: 3 }`。

---

### 蒲公英「舊零件」（`bq_dandelion_`）

蒲公英把舊零件裝進自己的作品，對接頭與老機殼有一點不好意思的偏愛。她左手的燒傷是電池留下的，她怕火，也從來沒有讓人碰過那隻手。這條線從她帶主角看工作桌下面的零件盒開始，走到她改的一套同人眾的戲服。主題是她的戀物與角色扮演。

- **一句話**：讓一個什麼都敢拆的人，把她最捨不得拆的那一批零件拿給主角看。
- **系列 id**：`bq_dandelion`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_doujin_end_wall`；`flags_none` `fc_doujin_end_sold`；蜂巢・四號塔七樓「午夜印刷」，夜。
- **標籤**：整條 `tendency:戀物`、`female_partner`；第 3 步另帶 `tendency:角色扮演`。

**任務點**

1. **零件盒**｜at `block` 四號塔七樓（她的工作桌）｜條件：開頭｜kind `check`。蒲公英蹲在工作桌下面，拖出三個鞋盒大的塑膠箱，裡面是按年份排好的舊接頭、老電池座和磨掉漆的機殼。她說這些是她從七年前開始留下的，每一個她都記得是從哪台機器上拆下來的。她的右手拿著三用電錶，指著左前臂上那片舊燒傷，說她今天沒有戴手套。
   - 一個一個聽她講（同步 10）：成功，敘述：她講到第九個零件時安靜下來，把其中一個放在主角手心。親密度 +5，`bq_dandelion_box`。
   - 問她燒傷的事（交涉 10）：成功，她把左手伸過來，讓主角看，親密度 +4，`bq_dandelion_box`。失敗：她把手縮回去說「沒事啦」，親密度 +1。
   - 完成：`bq_dandelion_1`。沒有成人場景。
2. **接頭**｜at `block` 四號塔七樓（她的吊床下面）｜條件：`bq_dandelion_1`、夜｜kind `choice`。蒲公英說她的偏愛有一個很怪的部分：她喜歡舊接頭插進去時的聲音，也喜歡被人用舊東西碰。她拿出一條磨得光滑的老式傳輸線，線頭的金屬被她拋過光，說這是她最喜歡的一條。
   - 「和蒲公英並排躺下，用那條老線和舊零件碰她」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,dandelion]]、`start_position`=並躺（主角是 A，用那條老線和舊零件碰她）。結果：親密度 +5，`bq_dandelion_part`。
   - 「讓蒲公英把你的手放到她的工具腰帶上，再由她跨到你身上」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（蒲公英是 A，她把主角的手放在自己的工具腰帶上，說「這個，還有這個」）。結果：親密度 +5，`bq_dandelion_part`。
   - 只幫她把零件擦乾淨（機械 10）：她笑了很久，說這是她收過最好的禮物，親密度 +3，`bq_dandelion_part`。
   - 完成：`bq_dandelion_2`。
3. **戲服**｜at `block` 四號塔七樓（社團的共用空間，只有她和主角）｜條件：`bq_dandelion_2`、夜｜kind `choice`。蒲公英為緋夜祭改了一套同人眾的戲服，帶著可以發光的關節和老接頭。她要主角試穿另一套，兩個人演同一本同人誌的兩個角色，劇本她寫好了，台詞很短。
   - 照劇本演（表演 13，`tendency:角色扮演`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,dandelion]]、`start_position`=靠牆（蒲公英的角色是 A）。`bq_dandelion_play`，立起 `bq_dandelion_end_play`。
   - 把劇本丟掉，用自己的話（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、`start_position`=面對面。`bq_dandelion_free`，立起 `bq_dandelion_end_hand`。
   - 只穿著戲服逛一圈夜市：立起 `bq_dandelion_end_play`。
   - 完成：`bq_dandelion_3`、`bq_dandelion_life_on`。

**結局**（互斥）

- **兩套戲服**（`bq_dandelion_end_play`）：緋夜祭的攤位上多了一套沒有賣的戲服。`npc_desc`：`outfit` append：「她的工具腰帶上多了一枚發光的關節，那是兩套戲服中的一個零件，另一個在主角身上。」
- **左手**（`bq_dandelion_end_hand`）：她第一次讓人碰她的左手。`npc_desc`：`appearance` append：「她不再戴手套，左前臂上的舊燒傷露在外面，主角握著她那隻手時，她的手指不會再縮。」

**解鎖的日子**（`bq_dandelion_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_dandelion_box` 新的一個零件（`tendency:戀物`、`cooldown_days` 7） | 蒲公英 | `bq_dandelion_life_on` | 25% | 近況：「蒲公英在零件盒裡多放了一個接頭，她說這是替主角留的。」貼文：蒲公英發「今天拆到一個很舊的接頭，保存良好，不賣。」（3 小時後） |
| `nl_bq_dandelion_costume` 戲服的修改（`tendency:角色扮演`、`cooldown_days` 10） | 蒲公英 | `bq_dandelion_end_play` | 20% | 近況：「蒲公英在攤位後面改戲服的關節，K 在旁邊算預算，兩個人吵了半個小時。」不發貼文 |
| `nl_bq_dandelion_glove` 沒戴手套（`cooldown_days` 7） | 蒲公英 | `bq_dandelion_end_hand` | 20% | 近況：「蒲公英今天焊電路時沒有戴手套，旁邊的兩支滅火器沒有人動過。」不發貼文 |

**`feed`**：`{ who: dandelion, as: party, text: "手上的疤也是零件的一部分啦。", delay_hours: 4 }`。

---

### K「不准站在背後」（`bq_k_`）

K 畫圖的時候不讓任何人站在她背後，有人這樣做，她會立刻把畫面關掉。她在 `ev_ad_bond_k` 的那一晚替新刊示範過姿勢，主角看過她畫到一半的樣子，卻還沒有看過她畫完。這條線接在那件事之後：她把一張不給人看的稿子拿出來，讓主角看到最後一格。主題是她的妄想與支配。

- **一句話**：替一個先把別人的反應畫好、再看對方照不照做的人，換一次不照稿走。
- **系列 id**：`bq_k`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flag { key: bond:k_met }`（`ev_ad_bond_k` 發生過就立這個旗標，ADULT_EVENTS 那一件；IMP-46）；`flags_any` `fc_doujin_end_wall`（借同人眾的線，賣畫師的結局不開）；`flags_none` `fc_doujin_end_sold`；蜂巢・四號塔七樓，深夜。
- **標籤**：整條 `tendency:妄想`、`trans_partner`；第 2 步另帶 `tendency:支配`。

**任務點**

1. **那一格**｜at `block` 四號塔七樓（K 的房間）｜條件：開頭｜kind `check`。K 把繪圖板轉過來，螢幕上是一份沒有出版過的稿子：二十頁，主角是裡面的第二個角色，每一個動作都是她事先想好的。她用觸控筆敲著桌面，問主角看完覺得哪一格最不像自己。
   - 指出最不像的那一格，說明為什麼（同步 13）：成功，K 的筆停在半空，她說她畫了那一格十一次，沒有一次對，親密度 +5，`bq_k_panel`。失敗：她笑了五分鐘，說外行人最誠實，親密度 +2。
   - 請她把最後一格改成主角想要的（交涉 10）：成功，她歪著頭看了主角很久，說「你想要的比我畫的過頭」，親密度 +4，`bq_k_panel`。
   - 完成：`bq_k_1`。沒有成人場景。
2. **照稿**｜at `block` 四號塔七樓（K 的房間）｜條件：`bq_k_1`、深夜｜kind `choice`。K 拿出那份二十頁的稿子，說今晚要把它實際演一遍，她用口頭的指令，從第一頁念到最後一頁，主角照做，她看完整場的反應再收稿。她把房門鎖上，要主角坐到她背後的位子，那是從沒有人坐過的位子。
   - 照稿演（表演 13，`tendency:支配`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,k]]、`start_position`=從後面（K 站在她的桌前，主角站在她背後；每一頁一個指令，由她念，夜課「照那本來演」用得到）。`bq_k_script`，立起 `bq_k_end_script`。
   - 在第七頁不照稿，自己走（誘惑 13，`tendency:支配`）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=靠牆（K 被主角帶到牆邊，她的聲音第一次斷在句尾；夜課「換我在上面」用得到）。`bq_k_off`，立起 `bq_k_end_behind`。失敗：K 笑著說「這一頁我沒有寫」，兩個人從第八頁繼續，立起 `bq_k_end_script`。
   - 只讓她從頭念一遍，不演：她念到第十頁自己臉紅，把稿子蓋起來，立起 `bq_k_end_script`。
   - 完成：`bq_k_2`、`bq_k_life_on`。
   - **退化**（`tendency:支配` 關掉）：她只念劇情的旁白，不下指令，兩個人照開場公式決定誰主導。

**結局**（互斥）

- **站在背後**（`bq_k_end_behind`）：她第一次讓人站在畫面後面。`npc_desc`：`personality` append：「她畫圖的時候，主角站在她背後她不會把畫面關掉，她只是把筆停下來，歪著頭等主角說話。」；`outfit` append：「她的房門上那張『不准站在我背後』的紙，下面多了一行小字『除了你』。」
- **整本稿子**（`bq_k_end_script`）：她把那份稿子留給主角保管。`npc_desc`：`personality` append：「她對主角下指令之後會多問一句『你覺得呢』，不再只看對方有沒有照她想的走。」

**解鎖的日子**（`bq_k_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_k_draft` 新的草稿（`tendency:妄想`、`cooldown_days` 7） | K | `bq_k_life_on` | 25% | 近況：「K 這個月在畫新的一本，每一頁的角色都有主角的影子，她說是巧合。」貼文：K 發「截稿前三天，模特兒一定要準時。」（4 小時後） |
| `nl_bq_k_behind` 站在背後（`cooldown_days` 10） | K | `bq_k_end_behind` | 20% | 近況：「K 畫圖時有人站在她背後，她沒有把畫面關掉，蒲公英看見之後在隔壁大叫了一聲。」不發貼文 |
| `nl_bq_k_ask` 你覺得呢（`cooldown_days` 7） | K | `bq_k_end_script` | 20% | 近況：「K 最近改稿前會先去問一個人的意見，被問的人自己都嚇一跳。」不發貼文 |

**`feed`**：`{ who: k, as: party, text: "最後一頁，臨時改了。第一次。", delay_hours: 5 }`。

---

### 沈棠「一筆一筆」（`bq_shentang_`）

沈棠心裡有一張市佔率的表，每一句好聽的話都對應表上的一格。她從不白拿別人的東西，也從不讓別人白拿她的。這條線讓她第一次想把帳算到零，只剩兩個人。主題是她的仙俠與恩與債。

- **一句話**：替一個把人情記成帳的人，把帳算平，再問她下一筆想不想欠。
- **系列 id**：`bq_shentang`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_kunlun_end_elder`、`fc_kunlun_end_freed`（揭發 `_exposed` 的結局她被總部盯上，不開）；冠冕區濱海企業飯店（她的海景套房），夜。
- **標籤**：整條 `tendency:仙俠`、`female_partner`；第 2 步另帶 `tendency:恩與債`。

**任務點**

1. **清單**｜at `block` 冠冕區（濱海企業飯店，她的套房）｜條件：開頭｜kind `story`。沈棠把三個保養盒擺在桌上，替三把槍各自倒了一小杯茶，然後從抽屜拿出一張寫滿字的紙。那張紙上是她和主角之間的每一筆人情：哪一筆她欠主角、哪一筆主角欠她，一共四十一行。有 `fc_kunlun_end_elder` 時，她說崑崙知道主角在哪裡，她算過，這四十一行足夠主角在崑崙走十年；有 `fc_kunlun_end_freed` 時，她說青鸞走的那天，她的後台留了一行紀錄，她替主角把那一行刪了，這一筆在第四十二行。
   - 陪她一行一行核對（交涉 10）：成功，她核到第三十行時停下來，說剩下的她想一次算清，親密度 +5，`bq_shentang_audit`。
   - 說這些帳不用算（定力 10）：成功，她盯著那張紙很久，說「你不算，我會睡不著」，親密度 +3，`bq_shentang_audit`。
   - 完成：`bq_shentang_1`。沒有成人場景。
2. **長袍**｜at `block` 冠冕區（濱海企業飯店，她的套房）｜條件：`bq_shentang_1`、夜｜kind `choice`。沈棠換下月白色的套裝，穿上一件薄得透光的月白色長袍，頭髮上的白玉梳取下來放在桌上。她把三把槍留在另一個房間，對小滿說「今晚休息」。她說她想用一個最簡單的方式把剩下的帳算完：由主角開價，她付。
   - 說出你要她今晚做的事，一顆一顆解開她長袍的盤扣，讓她用這一晚抵帳（誘惑 10，`tendency:恩與債`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,shentang]]、`start_position`=面對面（主角是 A，她坐在套房落地窗前的椅子上，長袍的盤扣由主角一顆一顆解開）。結果：親密度 +6，`bq_shentang_price`。
   - 反過來讓她說出她要的，坐到你的膝上和你做愛（交涉 10，`tendency:恩與債`）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=膝上（沈棠是 A，她說「這一筆我欠你」）。結果：親密度 +6，`bq_shentang_price`。
   - 把紙收起來，說今晚不算帳（定力 10）：她把長袍的帶子重新繫上，說「那我記到明天」，親密度 +3，`bq_shentang_price`。
   - 完成：`bq_shentang_2`。
   - **退化**（`tendency:恩與債` 關掉）：沒有「開價」，她只是說今晚想休息，場景照進，由開場公式決定誰主導。
3. **多出來的一行**｜at `block` 冠冕區（濱海企業飯店，她的套房）｜條件：`bq_shentang_2`、夜｜kind `choice`。沈棠把那張紙拿出來，在最後一行下面加了一行空白，說她第一次想留一筆不算的帳。
   - 把紙收進火盆燒掉，兩個人並躺著做愛（定力 10）：成功，帳全部清零，她說今天以後只有兩個人，沒有債，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,shentang]]、`start_position`=並躺。立起 `bq_shentang_end_zero`。
   - 留下那一行空白，讓她寫上你的名字，兩個人交纏著做愛（交涉 10）：成功，她在空白那一行寫上主角的名字，後面不寫金額，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、`start_position`=交纏。立起 `bq_shentang_end_blank`。
   - 沒有表態，陪她把茶喝完：立起 `bq_shentang_end_blank`。
   - 完成：`bq_shentang_3`、`bq_shentang_life_on`。

**結局**（互斥）

- **清零**（`bq_shentang_end_zero`）：帳燒掉了。`npc_desc`：`personality` append：「她和主角見面時不再提人情，只問今天累不累，三把槍的茶會多倒一杯。」
- **空白的一行**（`bq_shentang_end_blank`）：她留了一筆不算的帳。`npc_desc`：`outfit` append：「她的白玉梳旁多了一把新的玉梳，梳背刻著一個很小的字，那是主角名字的第一個字。」

**解鎖的日子**（`bq_shentang_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_shentang_tea` 三杯茶（`cooldown_days` 7） | 沈棠 | `bq_shentang_life_on` | 25% | 近況：「沈棠這幾天在海景套房裡替三把槍各倒了一杯茶，還多倒了一杯放在對面。」貼文：沈棠發「今天市佔率報告寫了一遍就過了。」（3 小時後） |
| `nl_bq_shentang_gift` 回禮（`tendency:恩與債`、`cooldown_days` 10） | 沈棠 | `bq_shentang_end_blank` | 20% | 近況：「沈棠送了主角一個小禮物，附了一張只寫著『不算』的字條。」不發貼文 |
| `nl_bq_shentang_rest` 關掉更新（`cooldown_days` 7） | 沈棠 | `bq_shentang_end_zero` | 15% | 近況：「沈棠把三把槍的彈道更新關了一晚，她說讓它們也休息。」不發貼文 |

**`feed`**：`{ who: shentang, as: party, text: "今晚的茶多泡了一杯。", delay_hours: 5, audience: { knows: "shentang" } }`。

---

### 諾拉·辛「壓住這裡」（`bq_norashin_`）

諾拉出勤時只用命令句，被割傷、撞斷肋骨都自己壓住傷口，等人送到了再處理。她不談帳單，也不讓別人上來幫忙背傷患。這條線讓她第一次當「傷患」，也第一次讓一個人替她壓住那個地方。主題是她的護士與痛。

- **一句話**：替一個永遠壓住別人傷口的人，壓住她自己的。
- **系列 id**：`bq_norashin`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_angel_end_nora`；天使急救・冠冕區總站的值班室，深夜。
- **標籤**：整條 `tendency:護士`、`female_partner`；第 2 步另帶 `tendency:痛`。

**任務點**

1. **肋骨**｜at `block` 冠冕區・空中花園，`facility`：天使急救總站（⚠ 待補設施 id；值班室）｜條件：開頭｜kind `check`。諾拉靠在值班室的牆邊，白色的制服短裙上有一道乾掉的血，她說她今天背了一個八十公斤的人上五樓，右邊的肋骨大概又斷了一根。她要主角離開，說「沒事」。
   - 不理她，直接替她檢查（醫療 13）：成功，主角找到那根裂了的肋骨，她瞪了很久，才讓主角替她綁上，親密度 +5，`bq_norashin_ribs`。失敗：她推開主角自己綁，親密度 +1。
   - 說「讓我背你」（交涉 13）：成功，她罵了一句，卻把一隻手搭在主角的肩上，親密度 +4，`bq_norashin_ribs`。
   - 完成：`bq_norashin_1`。沒有成人場景。
2. **反過來**｜at `block` 冠冕區・空中花園，`facility`：天使急救總站（⚠ 待補設施 id；值班室的更衣間）｜條件：`bq_norashin_1`、深夜｜kind `choice`。諾拉脫下護甲板，坐在更衣間的長椅上，說她替人處理傷口時下手很重，被處理的時候卻不知道該不該叫。她把急救包推到主角面前，說這一次由主角來，她只需要躺著。
   - 替她處理，力道放輕，再用手與口沿著她的身體往下舔到她的下體（醫療 10，`tendency:痛`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,norashin]]、`start_position`=並躺（主角是 A，一邊替她擦傷口，一邊用嘴與手沿著她的身體往下，直到她的下體）。結果：親密度 +5，`bq_norashin_care`。（工單 0is 設計備註：夜課「再忍一下」用得到）
   - 替她處理，她說要重一點（誘惑 13，`tendency:痛`）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=抱起來（諾拉是 A，她抱著主角靠在置物櫃上，用手背上那些細小的疤去按主角的手）。標籤 `tendency:痛`：她事先說好暗號，說「壓住這裡」是繼續，說「讓開」是停。結果：親密度 +6，`bq_norashin_care`。
   - 只幫她把肋骨綁好，坐在旁邊陪她：她睡著之前說了一句「別走」，親密度 +3，`bq_norashin_care`。
   - 完成：`bq_norashin_2`。
   - **退化**（`tendency:痛` 關掉）：她不要求「重一點」，場景只有照護與抱，沒有痛感的描寫，結果與旗標照給。
3. **暗號**｜at `block` 冠冕區・空中花園，`facility`：天使急救總站（⚠ 待補設施 id；她下班後的休息室）｜條件：`bq_norashin_2`、深夜｜kind `choice`。諾拉換上洗到發灰的黑色背心，把音樂開得很小聲，說「壓住這裡」是她唯一會對別人說的溫柔的話。她想知道，被人用這句話回答的感覺是什麼。
   - 對她說「壓住這裡」，兩個人面對面交纏著做愛（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、`start_position`=交纏。`bq_norashin_code`，立起 `bq_norashin_end_code`。
   - 對她說「別睡」，讓她騎到你身上，由她主導做愛（交涉 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（諾拉是 A）。`bq_norashin_code`，立起 `bq_norashin_end_code`。
   - 只抱著她，什麼都不說：立起 `bq_norashin_end_ribs`。
   - 完成：`bq_norashin_3`、`bq_norashin_life_on`。

**結局**（互斥）

- **暗號**（`bq_norashin_end_code`）：她有了一句屬於兩個人的話。`npc_desc`：`personality` append：「她在主角面前說『壓住這裡』的時候，語氣會放軟，說完會把視線移開。」
- **被背的人**（`bq_norashin_end_ribs`）：她第一次讓人背她。`npc_desc`：`personality` append：「她受傷之後不再說『沒事』，會先看主角一眼，再伸手讓主角把她扶起來。」

**解鎖的日子**（`bq_norashin_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_norashin_rib` 肋骨（`cooldown_days` 7） | 諾拉·辛 | `bq_norashin_life_on` | 25% | 近況：「諾拉這個月有兩次出勤後主動去醫務室，其中一次是自己走去的。」貼文：天使急救的同事發「白金三號下班後回了值班室，沒有人敢進去。」（4 小時後） |
| `nl_bq_norashin_code` 暗號（`tendency:護士`、`cooldown_days` 10） | 諾拉·辛 | `bq_norashin_end_code` | 20% | 近況：「調度台的耳機裡聽到白金三號對一個傷患說『壓住這裡』，語氣和平常不一樣。」不發貼文 |
| `nl_bq_norashin_carry` 被背（`cooldown_days` 10） | 諾拉·辛 | `bq_norashin_end_ribs` | 15% | 近況：「諾拉昨天讓同事替她背了一次傷患，她在旁邊跟著跑，表情很不習慣。」不發貼文 |

**`feed`**：`{ who: norashin, as: party, text: "今天，有人壓住這裡。", delay_hours: 5, audience: { knows: "norashin" } }`。

---

### 鈴蘭「下班之後」（`bq_suzuran_`）

鈴蘭在談判桌上是大姐頭，下班之後是男娘；他被叫「鈴蘭姐」「小鈴蘭」都會回應，只是從沒有讓同一個人兩個都叫過。這條線從他帶主角去送報廢額度的抑制劑開始，走到頂樓陽台的十二盆鈴蘭。他是三十一歲的成年人，這條線的每一步都由他自己決定。主題是他的御姐與性別流動。

- **一句話**：替一個把一百二十個人的飯碗扛在肩上的部長，讓他下班之後不必選一個名字。
- **系列 id**：`bq_suzuran`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_nectar_end_whitecoat`；`flags_none` `fc_nectar_end_leak`（洩密的結局他敵對，不開）；玻璃岸別墅區・蜜腺管理階層公寓（他的頂樓），夜。
- **標籤**：整條 `tendency:御姐`、`femboy_partner`；第 4 步另帶 `tendency:性別流動`。

**任務點**

1. **清單的最後一項**｜at `block` 玻璃岸別墅區（他的頂樓陽台）｜條件：開頭｜kind `check`。鈴蘭照例遞給主角一張有期限的清單，這一次最後一項只寫了兩個字：「同行」。清單背面的地址是蜂巢縫縫的診所和四十二番街的糖罐互助診所，他說今晚有一批沒有編號的抑制劑要送，這件事帳上對不起來，需要有人替他拿箱子。他不提報廢額度，也不說為什麼挑主角。
   - 拿起箱子，不問（定力 10）：成功，他在電梯裡說「還行」，說完耳根紅了，親密度 +5，`bq_suzuran_box`。
   - 問他這樣做會不會被查（交涉 13）：成功，他停了三秒，說科斯塔早就知道，他不想談，親密度 +4，`bq_suzuran_box`。失敗：他說「重點」，沒有再解釋，親密度 +1。
   - 完成：`bq_suzuran_1`。沒有成人場景。
2. **陽台**｜at `block` 玻璃岸別墅區（他的頂樓陽台）｜條件：`bq_suzuran_1`、夜｜kind `choice`。鈴蘭自己澆了十二盆鈴蘭，把電子筆放在欄杆上，外套披在椅背上。他說他在談判桌上習慣了先講結論，今晚的結論是：他想請主角留下來。他的口氣沒有變，指尖卻在欄杆上點了三下。
   - 「讓鈴蘭背靠陽台的玻璃門，由你在上位」（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,suzuran]]、`start_position`=靠牆（主角是 A，他背靠著陽台的玻璃門，鞋跟敲出的間隔第一次亂了）。結果：親密度 +5，`bq_suzuran_balcony`。
   - 「讓鈴蘭用談判的口氣給你指令，再由他跨到你身上」（交涉 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（鈴蘭是 A，用談判時的口氣給指令：「慢一點。重點在這裡。」；夜課「交給你」「換我在上面」用得到）。結果：親密度 +6，`bq_suzuran_balcony`。
   - 只陪他把花澆完（定力 10）：他在第十二盆旁邊把頭靠在主角的肩膀上，親密度 +3，`bq_suzuran_balcony`。
   - 完成：`bq_suzuran_2`。
3. **今天到此為止**｜at `block` 玻璃岸別墅區（他的客廳）｜條件：`bq_suzuran_2`、夜｜kind `check`。鈴蘭在客廳和主角討論一份他自己的季報，主角看出了一個數字錯誤。他先沉默兩秒，筆尖在桌上點了三下，耳根與鎖骨紅起來，改用最客氣的敬語說「您說得對，我重新確認一次」。
   - 當面指出，口氣平穩（交涉 13）：成功，他轉身背對主角說「今天到此為止」，一個人在儲藏室待了五分鐘，出來時眼角是紅的，親密度 +6，`bq_suzuran_lost`。失敗：他說「重點」，把話題硬接回去，親密度 +1。
   - 假裝沒看見，晚點私下說（表演 10）：成功，他在第二天的訊息裡寫「謝謝你的體貼」，親密度 +3，`bq_suzuran_lost`。
   - 完成：`bq_suzuran_3`。沒有成人場景。
4. **兩個名字**｜at `block` 玻璃岸別墅區（他的臥室）｜條件：`bq_suzuran_3`、夜｜kind `choice`。鈴蘭把外套掛起來，換下八公分的短靴，穿著白色絲質襯衫坐在床邊，語氣和平常一樣平，說他在這間屋子裡可以回答任何一個稱呼。他把兩個稱呼交給主角選，主角叫哪一個，今晚他就是哪一個。
   - 叫他「鈴蘭姐」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,suzuran]]、`start_position`=騎乘（鈴蘭是 A，用大姐頭的口氣收尾）。`bq_suzuran_sister`，立起 `bq_suzuran_end_sister`。
   - 叫他「小鈴蘭」（誘惑 10，`tendency:性別流動`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、`start_position`=面對面（主角是 A，他的語氣先軟下來，再用命令句求主角別停）。`bq_suzuran_sir`，立起 `bq_suzuran_end_both`。
   - 兩個都叫，隨著他的反應換（同步 13，`tendency:性別流動`）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=交纏。`bq_suzuran_both`，立起 `bq_suzuran_end_both`。
   - 只叫他的名字：立起 `bq_suzuran_end_both`。
   - 完成：`bq_suzuran_4`、`bq_suzuran_life_on`。

**結局**（互斥）

- **鈴蘭姐**（`bq_suzuran_end_sister`）：他在主角面前保持大姐頭的口氣。`npc_desc`：`personality` append：「他和主角單獨相處時仍用短而完整的命令句，只有在說完之後，會多補一句『可以嗎』。」
- **兩個名字**（`bq_suzuran_end_both`）：他讓主角兩個稱呼都叫。`npc_desc`：`personality` append：「他在主角面前會隨著稱呼換口氣，被叫『鈴蘭姐』時下命令，被叫『小鈴蘭』時先放軟再下命令。」；`outfit` append：「他下班後會把外套的第一顆鈕扣留著不扣，領結換成主角送的深綠色絲帶。」

**解鎖的日子**（`bq_suzuran_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_suzuran_flower` 十二盆鈴蘭（`cooldown_days` 7） | 鈴蘭 | `bq_suzuran_life_on` | 25% | 近況：「鈴蘭這幾天在頂樓多放了第十三盆花，他說是新買的。」貼文：鈴蘭發「今天澆水澆到一半，下起雨了。」（3 小時後） |
| `nl_bq_suzuran_lunch` 生日午餐（`cooldown_days` 10） | 鈴蘭 | `bq_suzuran_life_on` | 20% | 近況：「抑制劑事業部這個月有人過生日，鈴蘭請的午餐比平常多點了一份，說是替一個遲到的人留的。」不發貼文 |
| `nl_bq_suzuran_name` 被叫的名字（`tendency:性別流動`、`cooldown_days` 10） | 鈴蘭 | `bq_suzuran_end_both` | 15% | 近況：「鈴蘭今天接電話時，對方問該叫他鈴蘭姐還是小鈴蘭，他停了兩秒，說都可以。」不發貼文 |

**`feed`**：`{ who: suzuran, as: party, text: "陽台的花開了。重點：今晚有空的人，可以上來。", delay_hours: 4, audience: { knows: "suzuran" } }`。

---

### 蘿莎「來，坐下」（`bq_rosa_`）

蘿莎管每個人叫「妹妹」，見到人先往手裡塞一顆糖，她的口頭禪是「來，坐下」，被她叫坐下的人沒有不坐的。她替全會的人記生日、房租與誰被客人欺負過，卻沒有人替她記過一件事。這條線讓主角坐在她的對面，說一次「來，坐下」。主題是她的歡場與溺愛。

- **一句話**：替一個照顧了整個蜜糖會的人，讓她坐下，被照顧一個晚上。
- **系列 id**：`bq_rosa`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_honey_end_elders`、`fc_honey_end_sister`（少壯勝 `_war` 她離開糖罐一陣子，不開）；`flags_none` `fc_honey_end_war`；四十二番街・中城段南糖罐（她的三樓），夜。
- **標籤**：整條 `tendency:歡場`、`female_partner`；第 3 步另帶 `tendency:溺愛`。

**任務點**

1. **糖**｜at `block` 中城段南・糖罐（三樓）｜條件：開頭｜kind `story`。蘿莎在三樓的窗邊替一個剛被客人打過的姐妹包紮完，轉身要往主角手裡塞糖，卻被主角先把一顆糖放進她的手心。她愣了一下，說這個動作她的妹妹們從來沒有對她做過。有 `fc_honey_end_elders` 時，她說今年大家都平安，她覺得自己今天該笑；有 `fc_honey_end_sister` 時，她說恩雅的事有了結果，她的肩膀終於可以放下來。
   - 請她坐下，自己站著替她倒茶（交涉 10）：成功，她坐下之後才發現自己坐了很久，親密度 +5，`bq_rosa_sit`。
   - 陪她把糖吃完（定力 10）：成功，她說了一件二十四歲那年的事，親密度 +4，`bq_rosa_sit`。
   - 完成：`bq_rosa_1`。沒有成人場景。
2. **今晚幾位**｜at `block` 中城段南・糖罐（三樓）｜條件：`bq_rosa_1`、夜｜kind `choice`。蘿莎換上香檳色的亮片長禮服，披肩掛在椅背，把蜜糖會的粉紅臂章取下來放在桌上。她說她很久沒有當歡場的人了，今晚她想用最老的方式，一個人招待一位客人，不收錢，也不記帳。
   - 當客人，由她招待（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,rosa]]、`start_position`=膝上（主角是 A，蘿莎坐在主角腿上，一邊遞糖、一邊替主角解衣）。結果：親密度 +5，`bq_rosa_host`。（工單 0is 設計備註：夜課「今晚的客人」用得到）
   - 換主角招待她（交涉 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=並躺（蘿莎是 A，她一直想替主角做點什麼，卻被主角按回枕頭）。結果：親密度 +6，`bq_rosa_host`。
   - 只陪她喝一杯，聽她點的歌（同步 10）：親密度 +3，`bq_rosa_host`。
   - 完成：`bq_rosa_2`。
3. **腳踝**｜at `block` 中城段南・糖罐（三樓）｜條件：`bq_rosa_2`、夜｜kind `choice`。蘿莎把高跟鞋脫下來，腳踝上有一圈很淡的疤。她說這個疤的故事她從沒有對會裡的人說過，今天她想讓主角自己決定要不要聽。她把一隻腳放在主角的膝上。
   - 先聽她講（同步 10）：成功，她說了十五年前的一個晚上，說到一半停下來，要主角握著她的腳。`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,rosa]]、`start_position`=面對面（蘿莎是 A，她說完之後自己靠過來）。結果：親密度 +6，`bq_rosa_told`，立起 `bq_rosa_end_told`。
   - 不問，替她按摩腳踝（誘惑 10，`tendency:溺愛`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、`start_position`=並躺（主角是 A，從腳踝開始，一路替她按到她主動拉下主角的領口）。標籤 `tendency:溺愛`：從頭到尾由主角照顧她，她只被允許說「好」。結果：親密度 +6，`bq_rosa_spoiled`，立起 `bq_rosa_end_spoiled`。
   - 完成：`bq_rosa_3`、`bq_rosa_life_on`。
   - **退化**（`tendency:溺愛` 關掉）：場景裡沒有「只被允許說好」的限制，由開場公式決定誰主導。

**結局**（互斥）

- **十五年前的那一晚**（`bq_rosa_end_told`）：她第一次把樂園的事說給一個人聽。`npc_desc`：`personality` append：「她和主角說話時不再端著管事的口氣，說話的時候會抬頭看主角的眼睛，句尾仍然帶著笑，笑得比對會員時輕。」
- **被照顧的一晚**（`bq_rosa_end_spoiled`）：她讓主角替她做了一整晚的事。`npc_desc`：`outfit` append：「她披肩的口袋裡除了水果糖，多放了一顆主角給的薄荷糖，她只在主角在場的時候吃。」

**解鎖的日子**（`bq_rosa_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_rosa_sit` 坐下（`cooldown_days` 7） | 蘿莎 | `bq_rosa_life_on` | 25% | 近況：「蘿莎在三樓的窗邊多放了一張椅子，沒有人知道是替誰準備的。」貼文：糖罐的姐妹發「糖姐今天自己坐著喝茶，大家都不敢出聲。」（3 小時後） |
| `nl_bq_rosa_candy` 薄荷糖（`cooldown_days` 10） | 蘿莎 | `bq_rosa_end_spoiled` | 20% | 近況：「蘿莎今天發糖時多留了一顆，她說下一個『妹妹』還沒來。」不發貼文 |
| `nl_bq_rosa_ankle` 腳踝（`cooldown_days` 10） | 蘿莎 | `bq_rosa_end_told` | 15% | 近況：「蘿莎這幾天穿了涼鞋，腳踝上的疤沒有蓋。」不發貼文 |

**`feed`**：`{ who: rosa, as: party, text: "今天，有人叫我坐下。", delay_hours: 6, audience: { knows: "rosa" } }`。

---

### 金恩雅「打火機」（`bq_enya_`）

恩雅開口就是罵人，口袋裡有一個妹妹送的塑膠打火機。她愛打火機的火苗，也愛釘鞋敲在地上的聲音，喜歡在對方身上留下一個記得住的痛處。這條線讓她第一次把留下痕跡的那一邊，換成自己。她是二十七歲的成年人，這條線的所有內容都有事先約定好的暗號，隨時可以停。主題是她的痛與歡場。

- **一句話**：替一個只想燒掉樂園的人，把打火機放下一個晚上。
- **系列 id**：`bq_enya`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_honey_end_war`、`fc_honey_end_sister`（元老勝 `_elders` 她親密度 −20，不開）；`flags_none` `fc_honey_end_elders`；四十二番街・中城段南（少壯派合租的公寓），深夜。
- **標籤**：整條 `tendency:痛`、`female_partner`；第 3 步另帶 `tendency:歡場`。

**任務點**

1. **火苗**｜at `block` 中城段南（少壯派的合租公寓）｜條件：開頭｜kind `story`。恩雅坐在窗台上，把那個塑膠打火機打開又關上，每一次都燃起一點火苗。牆上貼著樂園的照片，她用紅筆圈了一些窗戶。有 `fc_honey_end_war` 時，她說開戰那天她沒有哭，現在卻睡不著；有 `fc_honey_end_sister` 時，她說妹妹有了自己的決定，她不知道自己該高興還是該生氣。她要主角陪她看火。
   - 陪她看到打火機的氣用完（定力 10）：成功，她說了一句「謝謝你，沒有叫我停」，親密度 +5，`bq_enya_fire`。
   - 問她妹妹的事（交涉 13）：成功，她沉默很久，說她最怕的不是妹妹不想出來，是妹妹說「姐，妳也來吧」，親密度 +4，`bq_enya_fire`。失敗：她把打火機收進口袋說「別問」，親密度 +1。
   - 完成：`bq_enya_1`。沒有成人場景。
2. **暗號**｜at `block` 中城段南（她的房間）｜條件：`bq_enya_1`、深夜｜kind `choice`。恩雅把釘鞋放在門口，把電擊棍放在最高的櫃子上。她說她喜歡在別人身上留下痛處，是因為這樣她才知道自己還在，今晚她想問問，被留下的那一邊是什麼感覺。她要主角先說一個停止的暗號，主角說「辣椒」，這個詞一出口，任何事都立刻停。
   - 在她的鎖骨與大腿內側咬出齒痕、掐出指痕（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,enya]]、`start_position`=靠牆（主角是 A，在她的鎖骨與大腿內側留下咬痕與指痕，她會先說「再重一點」，再說「夠了」）。標籤 `tendency:痛`；夜課「讓我喘一下」在這一場用得到。結果：親密度 +6，`bq_enya_mark`。
   - 讓她留，你說暗號就停（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（恩雅是 A，她的牙齒與指甲落在主角的肩上，每一次都先看主角的臉）。結果：親密度 +5，`bq_enya_mark`。
   - 說今晚什麼都不做（定力 10）：她冷哼一聲，卻在主角的手臂上咬了一小口，親密度 +3，`bq_enya_mark`。
   - 完成：`bq_enya_2`。
3. **黑色的舞裙**｜at `block` 中城段南（她從前上班的舞廳，打烊後）｜條件：`bq_enya_2`、深夜｜kind `choice`。恩雅把一條黑色的舞裙拿出來穿上，說這是她以前在舞廳上班的衣服，她很久沒有碰過。舞廳空無一人，只有鏡球還在轉。她要主角當唯一的客人，說她跳一次，只一次。
   - 坐著看她跳完（同步 10，`tendency:歡場`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,enya]]、`start_position`=膝上（跳到最後，她自己坐了上來）。標籤 `tendency:歡場`。`bq_enya_dance`，立起 `bq_enya_end_dance`。
   - 站起來和她一起跳（表演 10，`tendency:歡場`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=抱起來（恩雅是 A）。`bq_enya_dance`，立起 `bq_enya_end_dance`。
   - 只替她把舞廳的燈關掉，陪她走回家：立起 `bq_enya_end_mark`。
   - 完成：`bq_enya_3`、`bq_enya_life_on`。
   - **退化**（`tendency:歡場` 關掉）：沒有舞廳，兩個人在她的房間裡看一部她從前上班時的錄影，場景照進，不帶 `歡場`。

**結局**（互斥）

- **一支舞**（`bq_enya_end_dance`）：她第一次在別人面前跳舞。`npc_desc`：`outfit` append：「她的外套裡面穿著那條黑色的舞裙，不再把它藏在衣櫃的最底下。」
- **記號**（`bq_enya_end_mark`）：她把主角當成可以信任的暗號。`npc_desc`：`personality` append：「她罵人的時候仍然大聲，但對主角說話時，句子的最後會停一拍，等主角點頭才繼續。」；`appearance` append：「她的右手腕上多了一圈主角送的黑色細皮帶，上面刻著她的暗號。」

**解鎖的日子**（`bq_enya_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_enya_lighter` 新的打火機（`cooldown_days` 7） | 金恩雅 | `bq_enya_life_on` | 25% | 近況：「恩雅買了一個新的打火機，舊的那個她放在床頭，沒有再點過。」貼文：恩雅發「火苗今天比較穩。」（3 小時後） |
| `nl_bq_enya_dance` 夜裡的舞廳（`tendency:歡場`、`cooldown_days` 10） | 金恩雅 | `bq_enya_end_dance` | 20% | 近況：「舞廳老闆說，打烊之後有人看見恩雅在裡面練舞，沒有人敢進去。」不發貼文 |
| `nl_bq_enya_stop` 先看一眼（`cooldown_days` 10） | 金恩雅 | `bq_enya_end_mark` | 15% | 近況：「恩雅最近罵完人之後會先看一眼對方有沒有受傷，被她罵的新來姐妹說她變溫柔了。」不發貼文 |

**`feed`**：`{ who: enya, as: party, text: "（附一張火苗的照片）不是要燒什麼，今天只是想看一下。", delay_hours: 4 }`。

---

### 紅綃「盤扣」（`bq_hongxiao_`）

紅綃對九姑說的每一句話都照辦，堂裡的三條規矩她背得比誰都熟。她替人倒茶，談債時不提高聲音，沒有人替她倒過茶。這條線從一杯別人替她倒的茶開始，走到她第一次不知道自己該照誰的話做。主題是她的服從與仙俠。

- **一句話**：替一個照辦了二十年的人，說一句不是命令的話。
- **系列 id**：`bq_hongxiao`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_rouge_end_hongxiao`；舊港・胭脂堂（九姑老宅的偏房），夜。
- **標籤**：整條 `tendency:服從`、`female_partner`；第 2 步另帶 `tendency:仙俠`。

**任務點**

1. **一杯茶**｜at `block` 舊港（胭脂堂的茶樓）｜條件：開頭｜kind `story`。紅綃替主角倒茶的時候被主角輕輕按住手，主角自己拿起茶壺，替她倒了一杯。她盯著那杯茶，說堂裡沒有這個規矩，她不知道該不該喝。
   - 說「這是我請的」（交涉 10）：成功，她喝完第一口，輕聲說「謝謝」，耳根紅了，親密度 +5，`bq_hongxiao_tea`。
   - 靜靜等她決定，什麼都不說（定力 10）：成功，她把茶端起來喝完，親密度 +4，`bq_hongxiao_tea`。
   - 完成：`bq_hongxiao_1`。沒有成人場景。
2. **盤扣**｜at `block` 舊港（九姑老宅的偏房）｜條件：`bq_hongxiao_1`、夜｜kind `choice`。紅綃在偏房等主角，穿一件墨綠色的旗袍，領口一排七顆盤扣由她自己扣好。她說她不知道怎麼回答「你想怎麼樣」，所以她想請主角下令，一顆一顆，她照辦。
   - 一顆一顆地下令，解開盤扣（誘惑 10，`tendency:仙俠`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,hongxiao]]、`start_position`=跪姿（主角坐在床緣，紅綃跪在面前，每一顆由主角開口，她再動手；夜課「立正」「交給你」用得到）。結果：親密度 +6，`bq_hongxiao_buttons`。
   - 請她自己選哪一顆先解（交涉 13，`tendency:仙俠`）：成功，她猶豫了很久，解了第三顆，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=面對面（紅綃是 A，每一個動作前先看主角一眼）。結果：親密度 +6，`bq_hongxiao_buttons`。
   - 替她把扣子重新扣好，說今晚不必（定力 10）：她站在原地很久，輕聲說「是」，親密度 +3，`bq_hongxiao_buttons`。
   - 完成：`bq_hongxiao_2`。
   - **退化**（`tendency:仙俠` 關掉）：她穿平常的襯衫與長褲，沒有盤扣，場景照進，由開場公式決定誰主導。
3. **不是命令**｜at `block` 舊港（偏房）｜條件：`bq_hongxiao_2`、夜｜kind `choice`。紅綃跪坐在床邊，問主角「還有什麼吩咐」。主角說：沒有，她想做什麼都可以。她愣住了，這是她聽過的第一句不能照辦的話。
   - 告訴她「你想怎麼做，就怎麼做」（交涉 10）：成功，她沉默了一分鐘，然後第一次主動靠過來，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、circles=[[$pc,hongxiao]]、`start_position`=膝上（紅綃是 A，慢，每一步都在確認主角沒有不願意）。`bq_hongxiao_free`，立起 `bq_hongxiao_end_free`。
   - 問她有沒有想說的事（誘惑 10）：成功，她把自己的身世說了一半，停下來說「我不知道九姑知不知道」，主角握住她的手，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、`start_position`=並躺。`bq_hongxiao_told`，立起 `bq_hongxiao_end_told`。
   - 不下任何指令，陪她坐到天亮：`time +8`，立起 `bq_hongxiao_end_free`。
   - 完成：`bq_hongxiao_3`、`bq_hongxiao_life_on`。

**結局**（互斥）

- **自己的決定**（`bq_hongxiao_end_free`）：她第一次沒有照誰的話做事。`npc_desc`：`personality` append：「主角在場的時候，她會先說自己想怎麼做，再問主角行不行，說的時候聲音比平常輕。」
- **只告訴一個人**（`bq_hongxiao_end_told`）：她把身世說給主角一個人聽。`npc_desc`：`personality` append：「她對九姑仍然照辦，只是每次離開老宅，會在院子裡站一會兒，等主角在門外時才走。」；`outfit` append：「她的旗袍盤扣中最上面的一顆換成了白玉扣，那是主角給的。」

**解鎖的日子**（`bq_hongxiao_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_hongxiao_tea` 倒茶（`cooldown_days` 7） | 紅綃 | `bq_hongxiao_life_on` | 25% | 近況：「紅綃這幾天在茶樓裡多倒了一杯茶，放在空位前面，沒有人敢去坐。」貼文：茶樓客人發「帳房今天的茶泡得特別慢。」（4 小時後） |
| `nl_bq_hongxiao_button` 白玉扣（`tendency:仙俠`、`cooldown_days` 10） | 紅綃 | `bq_hongxiao_end_told` | 15% | 近況：「紅綃的旗袍領口多了一顆白玉扣，堂裡的人問起，她說是自己挑的。」不發貼文 |
| `nl_bq_hongxiao_decide` 自己決定（`cooldown_days` 10） | 紅綃 | `bq_hongxiao_end_free` | 20% | 近況：「紅綃今天替堂口做了一個沒有請示的小決定，結果是對的，她自己也有些意外。」不發貼文 |

**`feed`**：`{ who: hongxiao, as: party, text: "今天的茶，我自己選了茶葉。", delay_hours: 5 }`。

---

### 鬼塚凜「喊口號」（`bq_rin_`）

凜說話大聲，連親近都像在喊口號。她把家政課的通知書撕了，碎片收在重機座墊下的工具盒裡，沒有人知道。這條線從一場夜巡開始，走到她把那些碎片拿出來給主角看，再決定要不要貼回去。她是二十五歲的成年人。主題是她的特攻。

- **一句話**：替一個連撒嬌都會喊口號的總長，把聲音放小一次。
- **系列 id**：`bq_rin`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_tokko_end_rin`、`fc_tokko_end_eighth_kasumi`、`fc_tokko_end_eighth_yours`（第八代由別人接，她仍在櫻町）；櫻町・神社坡（她的公寓樓下的重機停車場），夜。
- **標籤**：整條 `tendency:特攻`、`female_partner`。

**任務點**

1. **夜巡**｜at `block` 櫻町（商店街、神社坡）｜條件：開頭｜kind `story`。凜把另一頂安全帽丟給主角，說今晚有一條巷子要巡到最後。她騎著那台紅色的四缸重機，排氣管的聲音在商店街的鐵捲門上來回彈。有 `fc_tokko_end_rin` 時，她說自己續任以後第一次有人願意坐後座；有 `fc_tokko_end_eighth_kasumi` 或 `fc_tokko_end_eighth_yours` 時，她說她把總長的外套交出去之後，一個人巡了兩個月。巡到神社的石階前，她把木刀交給主角，自己去幫一位老人抬貨箱。
   - 抱著她的腰，坐穩後座（定力 10）：成功，她在紅燈前說「抓緊」，聲音比平常低，親密度 +5，`bq_rin_ride`。
   - 替她把木刀放回座墊的刀架（機械 10）：成功，她掀起座墊找工具，主角看到了工具盒，沒有開口問，她把座墊蓋回去，親密度 +4，`bq_rin_ride`。
   - 完成：`bq_rin_1`。沒有成人場景。
2. **聲音太大**｜at `block` 櫻町（神社坡下，她的公寓二樓）｜條件：`bq_rin_1`、夜｜kind `choice`。凜在自己的公寓裡把特攻服的外套掛在牆上，纏胸布和白色工作褲換成平常的襯衫。她說她的聲音太大，隔壁的老奶奶已經投訴過兩次，所以今晚她想試試用最小的音量說話。她的耳根已經紅了，卻仍然站得很直。
   - 「讓凜靠在玄關的牆上，由你在上位，她捂住自己的嘴」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,rin]]、`start_position`=靠牆（主角是 A，凜靠著玄關的牆，一隻手捂住自己的嘴，用鼻子呼吸）。結果：親密度 +5，`bq_rin_quiet`。
   - 「讓凜跨到你身上，她每次想喊出聲就改咬你的肩膀」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（凜是 A，每一次想喊出聲，都改成咬主角的肩膀；夜課「再忍一下」用得到）。結果：親密度 +5，`bq_rin_quiet`。
   - 讓她大聲喊，隔壁投訴也沒關係（定力 10）：她對著窗口喊了「七代目鬼塚凜，今晚休假！」，笑得喘不過氣，親密度 +3，`bq_rin_quiet`。
   - 完成：`bq_rin_2`。
3. **碎片**｜at `block` 櫻町（重機停車場）｜條件：`bq_rin_2`、夜｜kind `choice`。凜把重機的座墊掀開，從工具盒底下拿出一個信封，裡面是撕成十幾片的緋櫻家政課通知書。她說她從沒有後悔過，只是每一次巡到緋櫻警備局的街口，她的手都會自己去摸那個工具盒。她把信封放在主角的手上，說這件事她只告訴過主角一個人。
   - 陪她把碎片拼起來，兩個人坐在重機座墊上面對面做愛，她把額頭抵在你肩上（機械 10）：成功，她拼到最後一片時，手停住，說「蓋章的地方是空的」，`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,rin]]、`start_position`=面對面（主角是 A，兩個人坐在重機的座墊上，她把額頭抵在主角的肩上）。`bq_rin_pieces`，立起 `bq_rin_end_pieces`。
   - 對她說「撕掉的是通知書，你還在」（交涉 13）：成功，她罵了一句「廢話」，眼眶卻紅了，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=抱起來（凜是 A，把主角抱起來放到座墊上）。`bq_rin_still`，立起 `bq_rin_end_coat`。
   - 不碰信封，把它放回工具盒：她看著主角把座墊蓋回去，說了一句「謝了」，立起 `bq_rin_end_coat`。
   - 完成：`bq_rin_3`、`bq_rin_life_on`。

**結局**（互斥）

- **拼起來的通知書**（`bq_rin_end_pieces`）：她把碎片黏回去，收進特攻服的內袋。`npc_desc`：`outfit` append：「她特攻服的內袋裡多了一張用透明膠帶黏起來的緋櫻家政課通知書，她巡邏時會用手按一下那個口袋。」
- **還在的人**（`bq_rin_end_coat`）：她繼續當總長，只是多了一個說話放輕的地方。`npc_desc`：`personality` append：「她和主角單獨在一起時，說話的音量會降到平常的一半，說完還會看主角一眼，確認有沒有聽到。」

**解鎖的日子**（`bq_rin_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_rin_patrol` 多一個人的夜巡（`tendency:特攻`、`cooldown_days` 7） | 鬼塚凜 | `bq_rin_life_on` | 25% | 近況：「凜昨晚的夜巡後座多載了一個人，隊員們沒有問，只是把隊旗舉得比平常高。」貼文：特攻姬隊員發「總長今天的聲音，居然沒有破音。」（3 小時後） |
| `nl_bq_rin_pocket` 內袋（`cooldown_days` 10） | 鬼塚凜 | `bq_rin_end_pieces` | 15% | 近況：「凜今天在商店街的轉角停下來，盯著緋櫻警備局的招牌看了十五秒，然後摸了一下特攻服的內袋，才轉身繼續巡。」不發貼文 |
| `nl_bq_rin_quiet` 小聲（`cooldown_days` 7） | 鬼塚凜 | `bq_rin_end_coat` | 20% | 近況：「凜今天對隔壁的老奶奶說了一句『早安』，音量剛好沒有吵醒對面的貓。」不發貼文 |

**`feed`**：`{ who: rin, as: party, text: "今夜的巡，順利結束。（小聲）謝謝。", delay_hours: 3 }`。

---

### 卡蜜拉「新的感覺」（`bq_camilla_`）

卡蜜拉在找一種她還沒有嚐過的感覺，有錢人的派對她已經吸遍了。她的聲音輕而慢，說出口的條件事後都會兌現，白天她用另一個名字坐在家族的餐桌上。這條線讓她在廢教堂裡，嚐到一種她從沒有想過會在這裡找到的東西：有人把她當成一個人，而不是一場派對。她是二十七歲的成年人。主題是她的哥德與藥。

- **一句話**：替一個吸遍了所有派對的伯爵夫人，找到一種不用付費的新感覺。
- **系列 id**：`bq_camilla`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_banquet_end_guard`、`fc_banquet_end_unveil`（被賣掉的 `_sold` 她消失，不開）；`flags_none` `fc_banquet_end_sold`；玻璃岸懸崖上的廢教堂，入夜。
- **標籤**：整條 `tendency:哥德`、`futa_partner`；第 3 步另帶 `tendency:藥`。

**任務點**

1. **一杯茶**｜at `block` 玻璃岸・別墅區，`facility`：廢教堂（⚠ 待補設施 id）｜條件：開頭｜kind `story`。卡蜜拉坐在祭壇旁邊的長椅上，面紗掀起一半，面前擺著兩只瓷杯。她用古雅的語氣說，「汝」是第一位被邀請在廢教堂喝茶，而不用先簽契約的人。有 `fc_banquet_end_guard` 時，她說夜宴社的入社考驗由主角出題之後，她第一次覺得這個地方是自己的；有 `fc_banquet_end_unveil` 時，她說她白天現在也可以用自己的名字坐在餐桌上，只是還不習慣。
   - 把茶喝完，說「茶很好」（交涉 10）：成功，她的睫毛顫了一下，說這個答案不在她估算的範圍裡，親密度 +5，`bq_camilla_tea`。
   - 問她的真名（同步 13）：成功，她輕聲說了一個白天的名字，說完立刻把面紗放下，親密度 +4，`bq_camilla_tea`。失敗：她笑而不答，親密度 +1。
   - 完成：`bq_camilla_1`。沒有成人場景。
2. **黑玫瑰**｜at `block` 玻璃岸・別墅區，`facility`：廢教堂（⚠ 待補設施 id；懺悔室後面的小房間）｜條件：`bq_camilla_1`、夜｜kind `choice`。卡蜜拉把胸口那朵準備留在現場的黑玫瑰取下來，放在懺悔室的窗台上。她解開皮革束腰，讓黑色蕾絲長裙的下襬垂在地上，說她的身體有一個沒有人問過的部分，今晚她打算由自己說清楚。她是扶他，這件事夜宴社的人都知道，卻沒有一個人開口問過。
   - 「讓卡蜜拉坐在懺悔室的長凳上，面對面由你主導」（誘惑 13）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,camilla]]、`start_position`=面對面（主角是 A，卡蜜拉坐在懺悔室的長凳上，雙手仍然握著洋傘的傘柄）。結果：親密度 +6，`bq_camilla_rose`。
   - 「讓卡蜜拉用古雅的語氣邀請你，再由她跨到你身上」（交涉 13）：成功，`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（卡蜜拉是 A，用古雅的語氣下達邀請，句子越說越短）。結果：親密度 +6，`bq_camilla_rose`。
   - 只替她把束腰的帶子重新繫好（定力 10）：她閉上眼睛站了很久，說這是她沒嚐過的一種，親密度 +4，`bq_camilla_rose`。
   - 完成：`bq_camilla_2`。
3. **香**｜at `block` 玻璃岸・別墅區，`facility`：廢教堂（⚠ 待補設施 id；祭壇）｜條件：`bq_camilla_2`、夜｜kind `choice`。卡蜜拉拿出一只小玻璃瓶，裡面是她用藥調出來的香，會讓皮膚變熱、讓人的反應慢半拍，兩個小時之後完全退掉。她說她在別人身上用了很多次，從沒有在自己身上用過，也從沒有請人替她決定用不用。
   - 替她滴三滴，自己也沾一滴（醫療 10，`tendency:藥`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,camilla]]、`start_position`=交纏（兩個人一起，每二十分鐘，主角確認她的呼吸與心跳；夜課「讓我喘一下」在這一場用得到）。`bq_camilla_scent`，立起 `bq_camilla_end_scent`。
   - 把瓶子還給她，說今晚不用（定力 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=並躺（卡蜜拉是 A，慢，沒有藥）。`bq_camilla_clear`，立起 `bq_camilla_end_rose`。
   - 把瓶子放進主角的口袋，說下次再說：立起 `bq_camilla_end_rose`。
   - 完成：`bq_camilla_3`、`bq_camilla_life_on`。

**結局**（互斥）

- **新的香**（`bq_camilla_end_scent`）：她第一次讓人替她決定劑量。`npc_desc`：`personality` append：「她每一次調新的香，會先拿一小瓶給主角聞，等主角點頭才收進洋傘的傘柄。」
- **留下的黑玫瑰**（`bq_camilla_end_rose`）：她把那朵花留在主角的據點。`npc_desc`：`outfit` append：「她胸口別的那朵黑玫瑰換成了一朵新的，舊的那朵留在主角那裡，她從不提起。」

**解鎖的日子**（`bq_camilla_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_camilla_tea` 兩只瓷杯（`cooldown_days` 7） | 卡蜜拉 | `bq_camilla_life_on` | 25% | 近況：「廢教堂的祭壇旁邊多了一組兩只瓷杯，夜宴社的人說伯爵夫人最近不見客。」貼文：夜宴社的成員發「伯爵夫人今晚的契約，只有一條：喝茶。」（4 小時後） |
| `nl_bq_camilla_scent` 新的配方（`tendency:藥`、`cooldown_days` 10） | 卡蜜拉 | `bq_camilla_end_scent` | 20% | 近況：「卡蜜拉這個星期調了一款新的香，沒有賣，只有一瓶，放在她的洋傘裡。」不發貼文 |
| `nl_bq_camilla_name` 白天的名字（`cooldown_days` 10） | 卡蜜拉 | `bq_camilla_end_rose` | 15% | 近況：「卡蜜拉白天的名字最近出現在玻璃岸一場慈善餐會的名單上，她只待了二十分鐘就離開。」不發貼文 |

**`feed`**：`{ who: camilla, as: party, text: "今夜，無契約。汝可入座。", delay_hours: 5, audience: { knows: "camilla" } }`。

---

### 多莉「副駕駛座」（`bq_dolly_`）

多莉見到誰都先拍對方的肩膀，每一趟出車前換一次指甲油，顏色照那一趟的貨來選。她替每一位坐過油罐車的人拍一張拍立得，貼在駕駛座後面的牆上。這條線讓主角坐上副駕駛，走完外環公路的一段夜路，最後替他選一個指甲油的顏色。他是二十九歲的成年人，被叫「她」或「他」都不介意。主題是他的野外與性別流動。

- **一句話**：替一個替每個人拍照的司機，拍一張兩個人的。
- **系列 id**：`bq_dolly`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 60；`flags_any` `fc_rose_end_family`；荒地・薔薇驛宿營地，夜。
- **標籤**：整條 `tendency:野外`、`femboy_partner`；第 3 步另帶 `tendency:性別流動`。

**任務點**

1. **拍立得**｜at `block` 鏽帶・薔薇驛，`facility`：瑪拉的卡車附近（⚠ 待補設施 id；油罐車旁）｜條件：開頭｜kind `story`。多莉盤腿坐在引擎蓋上，用指甲油刷在剛塗好的指甲上補色，今天塗的是黃色，那是載糧食的顏色。他把拍立得相機轉向主角，說主角是第一個走完外環公路的客人，但是他的牆上還沒有主角的位置。他按了快門，相紙吐出來的時候，他把相紙壓在胸口焐熱，說顯影要靠體溫。
   - 把照片貼到牆上，自己寫一行字（表演 10）：成功，他笑得很大聲，說這是第一個自己寫字的人，親密度 +5，`bq_dolly_polaroid`。
   - 反過來替他拍一張（機械 10）：成功，他的臉被快門框住的時候安靜了一秒，親密度 +4，`bq_dolly_polaroid`。
   - 完成：`bq_dolly_1`。沒有成人場景。
2. **外環**｜at `bridge` 外環公路（路肩，油罐車駕駛室）｜條件：`bq_dolly_1`、夜｜kind `choice`。多莉把油罐車停在一段沒有路燈的路肩，關掉引擎，打開窗戶。夜風從荒地吹進來，帶著砂土與遠處氣罐的味道。他說他在這條路上開過兩百多趟，從沒有在半途停下來看過星星，今晚想試試。
   - 「坐在駕駛座，讓多莉面對面坐到你的膝上」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,dolly]]、`start_position`=膝上（主角坐在駕駛座，多莉面對面坐在主角膝上，車窗開著）。結果：親密度 +5，`bq_dolly_road`。
   - 「讓多莉把你抵在油罐車的車身上」（誘惑 10）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=靠牆（多莉把主角抵在油罐車的車身上，是 A；夜課「換我在上面」用得到）。結果：親密度 +5，`bq_dolly_road`。
   - 只在路肩躺著看星星（定力 10）：他念出兩個他自己取名的星座，親密度 +3，`bq_dolly_road`。
   - 完成：`bq_dolly_2`。
3. **指甲油**｜at `block` 鏽帶・薔薇驛，`facility`：瑪拉的卡車附近（⚠ 待補設施 id；油罐車駕駛室）｜條件：`bq_dolly_2`、夜｜kind `choice`。多莉把一整排指甲油擺在儀表板上，說明天載的貨還沒決定，今晚主角選顏色。他問主角，今晚要叫他「她」，還是叫他「他」。
   - 叫他「她」，替他塗指甲（表演 10，`tendency:性別流動`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=guest、goal=none、circles=[[$pc,dolly]]、`start_position`=面對面（主角是 A，塗完最後一片指甲之後，他把手放在主角的肩上）。標籤 `tendency:性別流動`。`bq_dolly_her`，立起 `bq_dolly_end_pink`。
   - 叫他「他」，替他塗指甲（表演 10，`tendency:性別流動`）：`adult_scene`：when=success、gate=ai、nature=mutual、role=none、goal=none、`start_position`=騎乘（多莉是 A）。標籤 `tendency:性別流動`。`bq_dolly_him`，立起 `bq_dolly_end_pink`。
   - 不選稱呼，只說「你」：他笑了很久，立起 `bq_dolly_end_polaroid`。
   - 完成：`bq_dolly_3`、`bq_dolly_life_on`。
   - **退化**（`tendency:性別流動` 關掉）：沒有稱呼的選項，主角只挑一個顏色，場景照第二個選項走，不帶 `性別流動`。

**結局**（互斥）

- **粉紅色的車頭**（`bq_dolly_end_pink`）：他把車頭漆成粉紅色的計畫往前推了一段。`npc_desc`：`outfit` append：「他的指甲油換成主角挑的那一款淡粉紅，出車前他不再按貨來選顏色，只塗這一種。」
- **牆上的位置**（`bq_dolly_end_polaroid`）：他在牆上替主角留了一格。`npc_desc`：`appearance` append：「他駕駛座後面的牆上多了一張主角和他兩個人的拍立得，貼在正中間，周圍的照片都排得比平常整齊。」

**解鎖的日子**（`bq_dolly_life_on`；列都不標 `intimate`）

| 列 | 對象 | 條件 | 機率 | 結果 |
|---|---|---|---|---|
| `nl_bq_dolly_wall` 新的一張（`cooldown_days` 7） | 多莉 | `bq_dolly_life_on`、`bq_dolly_end_polaroid` | 25% | 近況：「多莉這個月替主角在牆上多留了一格空位，他說下一張照片拍好之後再貼。」貼文：多莉發「今天載糧食，指甲是黃色，心情也是。」（3 小時後） |
| `nl_bq_dolly_pink` 粉紅色（`cooldown_days` 10） | 多莉 | `bq_dolly_end_pink` | 20% | 近況：「多莉去問了薔薇驛的修車工，要把一輛二手油罐車的車頭漆成粉紅色要花多少錢，得到的答案讓他當場沒說話。」不發貼文 |
| `nl_bq_dolly_stars` 兩個星座（`tendency:野外`、`cooldown_days` 7） | 多莉 | `bq_dolly_life_on` | 20% | 近況：「多莉在路肩停了十分鐘，給夜空取了第三個星座的名字，叫『副駕駛』。」不發貼文 |

**`feed`**：`{ who: dolly, as: party, text: "欸欸，今天副駕駛有人坐，路上超可以。", delay_hours: 3 }`。

---

## 7. 一夜情：十七位「看情況」

一夜情的共同規則（觸發、步數、場景、失敗）在 1.8 節。下表的「前提」是 `flags_any`，親密度 ≥ 40；各人的「觸發」只寫表上沒有的條件。性別標籤一律是 `female_partner`。

| 對象 | 場合 | 前提的旗標（`flags_any`；親密度 ≥ 40） | 標籤 |
|---|---|---|---|
| 緋櫻綾女 | 映畫本社旁的高樓公寓 | `pth_streamer_end_hizakura`、`cp_penny_end_win` | 暴露 |
| 橘靜 | 緋櫻塔 5F 的單人宿舍 | `fx_chihaya_free`、`fx_chihaya_left` | 女僕 |
| 天羽光 | 公演結束後的休息室 | `fc_guard_end_officer_tsubaki`、`_tetsu`、`_self` 任一（`flags_any`） | 偶像 |
| 榊冬華 | 櫻町社宅的技師宿舍 | `fc_hizakura_end_retainer`、`fc_hizakura_end_candid`、`fc_hizakura_end_covered` | 戀物 |
| 凱特·沃克 | 星旗領事樓的官邸 | `fc_starbelle_end_reenlist` | 御姐 |
| 霜 | 地下層月台市的住處 | `fc_netvigil_end_frost` | 束縛 |
| 賽琳·吳 | 萬華鏡的化妝間 | `fx_viv_back`、`fc_kaleido_end_free` | 角色扮演 |
| 白薇 | 空中花園旁的住宅塔頂層 | `fc_eden_end_heir`、`fc_eden_end_freed` | 支配 |
| 葛蕾塔 | 熔爐爐頂的床 | `fc_chrome_end_anchor` | 群與融合 |
| 回聲 | 地下層聖堂前的寢區 | `fc_whisper_end_friend` | 巫女 |
| 梶原沙耶 | 旅館坡的商務旅館 | `fc_police_end_dirty` | 御姐 |
| 水城瑠奈 | 議事堂地下的隊長室 | `fc_suppress_end_retire` | 魔法少女 |
| 奧黛特 | 冠冕區濱海的企業飯店 | 無旗標（只用親密度與地點） | 騎士 |
| 阿蟹 | 貨櫃城頂層的貨櫃 | `fc_strippers_end_out` | 變形 |
| 菫 | 四十二番街的潛艙店 | 無旗標（做完她的「現實那隻手」委託之後） | 哥德 |
| 潔絲 | 玻璃岸頂樓的工作室 | `cp_penny_end_win` | 恩與債 |
| 卡門 | 舊港夜市碼頭的舊渡船 | `lg_carmen_clause` | 偶像 |

---

### 緋櫻綾女「沒有鏡頭的一夜」（`os_ayame_`）

- **一句話**：她把頻道都關掉，只想要一個沒有鏡頭的一夜。
- **系列 id**：`os_ayame`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `pth_streamer_end_hizakura`、`cp_penny_end_win`；`flags_none` `cp_penny_end_short`；櫻町・緋櫻映畫本社旁的高樓公寓，夜。
- **標籤**：整條 `tendency:暴露`、`female_partner`。
- **備註**：`cp_penny_end_short` 不開，因為她簽的協議還壓著潘妮，主角與潘妮的關係會讓場面不對。她的立場（緋櫻家主之爭）一點都不動。

**任務點**

1. **搭上**｜at `block` 櫻町・緋櫻映畫本社旁的高樓公寓｜條件：開頭｜kind `choice`。她把客廳牆上十二個頻道的螢幕一個一個關掉，只留最後一個，問主角敢不敢在沒人看的地方和她做愛，不是她平常只在鏡頭前演的那一種。
  - 「讓綾女背靠落地窗，由你在上位」（誘惑 13）：`adult_scene`：mutual、guest、`start_position` 靠牆（落地窗前）。**留下一個螢幕開著，播的是她自己的節目預告**，她要看自己被看的樣子。
  - 「讓綾女走到沙發上，跨到你身上」（誘惑 10）：`adult_scene`：mutual、none、`start_position` 騎乘（她是 A，走到沙發上才坐上來）。
  - 只喝一杯，聽她說她母親從來不上鏡頭（定力 10）：她安靜了一分鐘，`os_ayame_done`。
  - **退化**（`tendency:暴露` 關掉）：十二個螢幕全部關掉，臥室的門也關上。
  - 完成：`os_ayame_done`。
- **事後**：隔天早上她在電梯口遇到主角，照常說「下次開會前把數字準備好」，沒有回頭。
- **feed**：`{ who: ayame, as: party, text: "昨晚把頻道都關了，睡得意外的好。", delay_hours: 10 }`。

### 橘靜「單人宿舍」（`os_tachibana_`）

- **一句話**：她只在宿舍門口放一條白布，規矩到門口為止。
- **系列 id**：`os_tachibana`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fx_chihaya_free`、`fx_chihaya_left`；櫻町・緋櫻塔 5F（家政課本部後面的宿舍），深夜。
- **標籤**：整條 `tendency:女僕`、`female_partner`。
- **備註**：她和主角在千早那件事上站在不同的位置，這一晚不討論它。

**任務點**

1. **搭上**｜at `block` 冠冕區・中央廣場（緋櫻塔 5F，家政課本部後面的宿舍）｜條件：開頭｜kind `choice`。她在宿舍門口放了一條疊成方塊的白布，是她擦刀用的那一條，表示可以進來。進門後她把圍裙解開掛在刀架上，說一句「規矩只到門口」。
  - 「讓橘靜跪下，替你把靴帶一條一條解開」（誘惑 13）：她不回答任何問題，所以用行動。`adult_scene`：mutual、guest、`start_position` 跪姿（她跪著替主角把靴帶一條一條解開，這是她唯一會做的服侍）。
  - 「讓橘靜坐在床邊，戴著白手套握住你的手腕，面對面由她主導」（定力 13）：`adult_scene`：mutual、none、`start_position` 面對面（她坐在床邊，用戴著白手套的手握住主角的手腕，**到最後才把手套摘下來**）。
  - 把白布收好離開（定力 10）：她站在門口兩秒，`os_tachibana_done`。
  - **退化**：沒有退化（女僕是穿著，不是題材）。
  - 完成：`os_tachibana_done`。
- **事後**：下一次在現場見面，她對主角點一次頭，仍然對千早的事動手或不動手，照主角站的位置。她的圍裙口袋裡多了那一條白布，主角看不出是哪一條。
- **feed**：不發（她不用社群）；以近況代替：「家政課的橘課長這個星期的巡邏提早了半小時結束。」

### 天羽光「十分鐘」（`os_hikaru_`）

- **一句話**：她每場結束之後只要十分鐘，沒有人接在她的橋上。
- **系列 id**：`os_hikaru`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_guard_end_officer_tsubaki`、`fc_guard_end_officer_tetsu`、`fc_guard_end_officer_self`；引擎沒有對應條件（原本：公演結束後）。
- **標籤**：整條 `tendency:偶像`、`female_partner`。
- **備註**：第二個傾向「服從」只帶在對方主導的選項（選項上標 `tendency:服從`）。她的畢業計畫與阿徹的計畫都不碰，`hizakura` 不動。前提的三個旗標是 `_tsubaki`、`_tetsu`、`_self` 任一（原文只寫字尾，全名照 `fc_guard_end_officer_` 接）。

**任務點**

1. **搭上**｜at `block` 櫻町・劇場通（緋櫻劇場）｜條件：開頭｜kind `choice`。她說每場結束之後她想要十分鐘，那十分鐘裡沒有人接在她的橋上。她請主角什麼連線都不要開，只靠耳朵聽她說話。
  - 「關掉休息室的燈，和天羽光並排躺下，由你主導」（定力 10）：她第一次說出完整的句子，說她分不清哪一句是自己想的。接著她問主角能不能「照她說的做」。`adult_scene`：mutual、guest、`start_position` 並躺（休息室的燈全關）。敘述：（工單 0in 設計備註：橋不在身上的人不用這個檢定。）
  - 「讓她坐到你的膝上，面對面，由她向你要下一步的指令」（誘惑 13，`tendency:服從`）：她向主角要一個指令，她想照做一次：`adult_scene`：mutual、none、`start_position` 面對面。她坐在主角的膝上，眼睛看著主角說「下一步」。
  - 只是坐著，陪她聽完那個聲音（定力 10）：她把有線耳機掛在主角的耳朵上，`os_hikaru_done`。
  - **退化**（「服從」不開）：她不要指令，只要有人讓她先睡。
  - 完成：`os_hikaru_done`。
- **事後**：隔天的舞台上她叫得出最後一排每一位親衛隊員的名字，唯獨看向主角的那一個方向時停了半拍。
- **feed**：`{ who: hikaru, as: party, text: "今天的十分鐘很安靜，謝謝。", delay_hours: 4 }`。

### 榊冬華「恢復室的小蛋糕」（`os_touka_`）

- **一句話**：她把明天的小蛋糕分給主角一塊，問能不能摸摸那些接縫。
- **系列 id**：`os_touka`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_hizakura_end_retainer`、`fc_hizakura_end_candid`、`fc_hizakura_end_covered`；櫻町・社宅群的技師宿舍，夜。
- **標籤**：整條 `tendency:戀物`、`female_partner`。
- **備註**：前提是走完奉公課的手術椅之後的三個結局；`fc_hizakura_end_outsider` 在 ③ 拒絕，不在其中。她的秘密（私人儲存區）不在這一晚揭露，主角也不會讀到。她 41 歲，使用者已裁決保留。

**任務點**

1. **搭上**｜at `block` 櫻町・社宅群的技師宿舍｜條件：開頭｜kind `choice`。她留主角在冰箱前面，把明天要送去恢復室的小蛋糕分了一塊給主角，語尾拖長地問昨晚睡得好不好。她說她一直想問一件事：能不能摸摸那些接縫、接頭、改造過的地方，不為了檢查，只因為好看。
  - 「和榊冬華並排躺下，由你主導，她每碰到義體或接縫就先道歉一次」（誘惑 10）：`adult_scene`：mutual、guest、`start_position` 並躺；她的手每一次碰到義體或接縫都先道歉一次，她停下來看主角一眼，然後再繼續。
  - 「讓榊冬華解開白袍，坐到你的膝上，由她主導」（交涉 10）：她解開白袍，把生日記事本放在桌上，說今晚不要記。`adult_scene`：mutual、none、`start_position` 膝上。
  - 吃完蛋糕就走（定力 10）：她送主角到門口，`os_touka_done`。
  - **退化**（`tendency:戀物` 關掉）：不碰義體，只擁抱與接吻。
  - 完成：`os_touka_done`。
- **事後**：隔天她在奉公課遇到主角，照規定先問「昨晚睡得好嗎」，這一次沒有拖長語尾。
- **feed**：`{ who: touka, as: party, text: "蛋糕少了一塊，不用補。", delay_hours: 12 }`。

### 凱特·沃克「領事的酒」（`os_kate_`）

- **一句話**：領事今晚不談生意，只想請主角喝酒。
- **系列 id**：`os_kate`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_starbelle_end_reenlist`；`flags_none` `fc_starbelle_end_betray`、`ex_kate_done`；冠冕區・星旗領事樓頂層的官邸，夜。
- **標籤**：整條 `tendency:御姐`、`female_partner`。
- **備註**：`ex_kate_done` 不開，因為利益交換與這一條二擇一（見第 8 節）。第二個傾向「豐滿」不另帶，是她身形的描寫。

**任務點**

1. **搭上**｜at `block` 冠冕區・星旗領事樓頂層的官邸｜條件：開頭｜kind `choice`。她拍主角的肩膀，叫「孩子」，請喝酒，一句閒話都沒有地說今晚不談生意。她把軍禮服的釦子從最上面一顆開始解，說這是她三年來第一次不看牆上的照片。
  - 「站著讓凱特把你抱起來」（誘惑 13）：她站著把主角抱起來，笑聲在走廊盡頭都聽得到。`adult_scene`：mutual、guest、`start_position` 抱起來。
  - 「讓凱特脫掉軍靴，單膝壓上床沿，跨到你身上」（交涉 13）：她把軍靴脫在門口，單膝壓上床沿。`adult_scene`：mutual、none、`start_position` 騎乘。
  - 陪她喝完那瓶酒（定力 10）：她說下次還有帳要結，`os_kate_done`。
  - 完成：`os_kate_done`。
- **事後**：她的重新徵召照舊進行，下一次見面她又要高價請主角替她找星旗的軍規義體；兩人的立場、孤星連的結局都沒有動。
- **feed**：不發（領事不用個人帳號）。

### 霜「許可申請」（`os_shimo_`）

- **一句話**：她問完三個問題之後，問主角敢不敢讓她用接入線綁一次。
- **系列 id**：`os_shimo`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_netvigil_end_frost`；`flags_none` `fc_netvigil_end_informant`；地下層・月台市，她不問身分的住處，深夜。
- **標籤**：整條 `tendency:束縛`、`female_partner`。
- **備註**：`fc_netvigil_end_informant` 不開，因為成了她的線人就不合適。第二個傾向「禁慾」不開（冰后調校擋住的反應是這一晚的一部分）。

**任務點**

1. **搭上**｜at `block` 地下層・月台市，她不問身分的住處｜條件：開頭｜kind `choice`。她按固定的順序問時間、地點、在場的人，問完之後問第四個問題：這一頁最後一段寫了什麼。主角答完，她沉默地從大衣內側拿出那捲接入線，說這一捲不是用來燒橋的，問主角敢不敢讓她用它綁一次。
  - 「照霜的要求一步一步來，並排躺下，由你主導」（交涉 13）：`adult_scene`：mutual、guest、`start_position` 並躺；主角照她要求的一步一步來，她逐步報數字，報到一半停下，第一次漏掉一項。
  - 「把規矩寫在霜的手腕上，再讓她跨到你身上」（定力 13）：`adult_scene`：mutual、none、`start_position` 騎乘；她要主角把規矩寫在她手腕上。
  - 把接入線放回去，說今晚只談案子（定力 10）：她說「申請不通過」，嘴角卻沒壓住，`os_shimo_done`。
  - 完成：`os_shimo_done`。
- **事後**：她的報告裡這一晚不存在；下一次見面她照問「時間、地點、在場的人」，只是不再問第三項。
- **feed**：不發。

### 賽琳·吳「紅燈熄了」（`os_selin_`）

- **一句話**：攝影機的紅燈熄了，她問主角今晚想看哪一個她。
- **系列 id**：`os_selin`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fx_viv_back`、`fc_kaleido_end_free`；`flags_none` `fc_kaleido_end_exposed`；冠冕區・萬華鏡的化妝間；引擎沒有對應條件（原本：節目結束後）。
- **標籤**：整條 `tendency:角色扮演`、`female_partner`。
- **備註**：第二個傾向「暴露」只帶在主角主導的選項（選項上標 `tendency:暴露`）。

**任務點**

1. **搭上**｜at `block` 冠冕區・萬華鏡的化妝間｜條件：開頭｜kind `choice`。攝影機的紅燈熄掉，她的音調低了三度，把明天的稿子用紅筆畫完最後一行，問主角今晚想看哪一個她：鏡頭前的、化妝間的，還是都不是。
  - 「點鏡頭前的那一個，讓賽琳背靠牆，由你在上位」（表演 13，`tendency:暴露`）：主角點了鏡頭前那個：`adult_scene`：mutual、guest、`start_position` 靠牆；她用主播的明亮聲音一直講到最後一句，然後講不下去。
  - 「讓賽琳摘下稜鏡耳環，面對面交纏，由她主導」（誘惑 10）：她摘下稜鏡耳環，用化妝間裡那個低三度的聲音說話。`adult_scene`：mutual、none、`start_position` 交纏。
  - 看她把稿子念完，不碰她（定力 10）：她把紙筆記本遞給主角看一頁，是假的那一半，`os_selin_done`。
  - **退化**（`tendency:暴露` 關掉）：燈光與鏡頭都不在，只有化妝鏡。
  - 完成：`os_selin_done`。
- **事後**：隔天的節目她照常元氣，念壞消息也讓人覺得明天會更好；她的立場與母帶的出口都沒有變。
- **feed**：`{ who: selin, as: party, text: "今天的紅燈很早就熄了。", delay_hours: 5 }`。

### 白薇「這一次沒有紙」（`os_baiwei_`）

- **一句話**：她把契約書推到桌子另一邊，第一次請主角先說話。
- **系列 id**：`os_baiwei`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_eden_end_heir`、`fc_eden_end_freed`；`flags_none` `fc_eden_end_member`；冠冕區・空中花園旁的住宅塔頂層，下午。
- **標籤**：整條 `tendency:支配`、`female_partner`。
- **備註**：`fc_eden_end_member` 不開，因為主角已是契約人，主導會變得不清楚。第二個傾向「標記」不開，這一晚沒有落款。時段原文寫「傍晚」，照封閉的時段詞寫成下午（暫定）。

**任務點**

1. **搭上**｜at `block` 冠冕區・空中花園旁的住宅塔頂層｜條件：開頭｜kind `choice`。她把金筆和契約書放在桌上，然後把它們推到桌子另一邊，說：「我明白，那一定很辛苦。」她第一次沒有讓人先簽名，她請主角先說話。
  - 「拿起白薇脖子上的絲巾，讓她跪著，由你主導」（交涉 13）：主角沒有拿筆，拿起她脖子上的絲巾：`adult_scene`：mutual、guest、`start_position` 跪姿（她跪著，白色裙裝的外套已經解開）；主角在場景裡不問她的過去。
  - 「讓白薇把黑色皮項圈放進你手裡，再坐到你的膝上，由她主導」（誘惑 13）：她把手提包裡那條黑色皮項圈放在主角手裡，說今天它不是她的。`adult_scene`：mutual、none、`start_position` 膝上。
  - 把那份契約書收回她的手提包，說今晚不談（定力 10）：她把絲巾重新繫好，`os_baiwei_done`。
  - 完成：`os_baiwei_done`。
- **事後**：隔天桌子對面遞筆的人還是她，溫柔、計算都和之前一樣；主角的欠債、契約與伊甸園的立場，一個數字都沒有改。
- **feed**：`{ who: baiwei, as: party, text: "陽台上的白花開了第三朵。", delay_hours: 8 }`。

### 葛蕾塔「這次我先問」（`os_greta_`）

- **一句話**：她這次先問主角要不要。
- **系列 id**：`os_greta`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_chrome_end_anchor`；`flags_none` `fc_chrome_end_pushed`；舊港・熔爐爐頂，夜。
- **標籤**：整條 `tendency:群與融合`、`female_partner`。
- **備註**：第二個傾向「半機娘」不另帶。她的沉溺九十幾，所以這一條的重點是她先問：問題沒有被回答，場景不開始。

**任務點**

1. **搭上**｜at `block` 舊港・熔爐爐頂｜條件：開頭｜kind `choice`。她哼著點名用的那首兒歌，哼到一半停下來，問主角吃飽了沒有，然後第一次把下一句完整說出來：「我想把我正在感覺的這個，只分一份給你一個人，你要不要？」
  - 說要，靠在舊鞍具焊成的床上，讓她的機械手扶著，和她做愛（交涉 10）：成功，只是確認她聽得見答案。`adult_scene`：mutual、guest、`start_position` 交纏（主角靠在舊鞍具與鐵板焊成的床上）；她的幾隻機械手只負責扶著，不多。
  - 「讓葛蕾塔跨到你身上，你說停，她就停」（定力 10）：她要主角說停，主角一說，她就停。`adult_scene`：mutual、none、`start_position` 騎乘。
  - 說不要：她說好，把那首兒歌哼完，沒有再問第二次，`os_greta_done`。
  - **退化**（`tendency:群與融合` 關掉）：只有她與主角兩個人，不出現多手的描寫。
  - 完成：`os_greta_done`。
- **事後**：她又問下一個客人吃飽沒有，只是這一次，對方回答之前她多等了幾秒。無宿眾與熔爐的結局沒有變。
- **feed**：`{ who: greta, as: party, text: "有人說不要，我聽見了。", delay_hours: 6, audience: { knows: "greta" } }`（只有主角與她互相知道的人看得到）。

### 回聲「說『我』的那一晚」（`os_echo_`）

- **一句話**：她說她今晚想當一個人。
- **系列 id**：`os_echo`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_whisper_end_friend`；`flags_none` `fc_whisper_end_kissed`、`fc_whisper_end_betray`；`immersion { max: 39 }`；地下層・聖堂前的牆語者寢區，夜。
- **標籤**：整條 `tendency:巫女`、`female_partner`。
- **備註**：`immersion { max: 39 }` 就是原文的「主角的沉溺 < 40」。第二個傾向「聲音」不另帶。她的「妖精的吻」已到後期，所以這一條有一個前置檢定：場景只在她說的是「我」時成立。

**任務點**

1. **搭上**｜at `block` 地下層・聖堂前的牆語者寢區｜條件：開頭｜kind `choice`。她拉下兜帽，把主角的手放到她自己的後頸那串網接頭項鍊上，說她今晚想當一個人。她的聲音很輕，你得聽清楚說話的是不是她自己。（工單 0in 設計備註：前置檢定：察覺 12，對到街頭直覺；成功時主角聽出這句話的語調是她自己的，才進下面的場景；失敗時她開口說「我們」，語調平穩而準確，主角收手，她眨了眨眼說「對不起」，場景不開。）（工單 0i0 設計備註：原文另寫 7 天後可以重來一次、失敗兩次走平淡分支，她教主角一段程式，一個步驟示範二十遍，失敗的寫法照 1.8 節留在原點再試，這兩句只當敘述）
  - 「和回聲並排躺下，她的聲音貼在你耳邊」（街頭直覺 12）：敘述：（工單 0in 設計備註：場景原本再接誘惑 10 的檢定，一個選項只收一個檢定，這裡只留前置檢定。）她的聲音貼在耳邊，那不是波形，是人在說話。`adult_scene`：mutual、guest、`start_position` 並躺。
  - 「讓回聲把項鍊放進枕頭底下，面對面由她主導」（街頭直覺 12）：敘述：（工單 0in 設計備註：場景原本再接誘惑 10 的檢定，這裡只留前置檢定。）`adult_scene`：mutual、none、`start_position` 面對面；她把脖子上的項鍊拿下來放進枕頭底下。
  - 只是陪她坐到天亮（定力 10）：`time +8`，`os_echo_done`。
  - 完成：`os_echo_done`。
- **事後**：隔天她又摸著新來的潛網者的頭，把自己的食物分出去；牆的終局選擇、她的吻都沒有變，主角沒有讀到任何新的情報。
- **feed**：不發。

### 梶原沙耶「這件事要看情況」（`os_kajiwara_`）

- **一句話**：她把黑皮記事本鎖進保險箱，說今晚沒有簿子，只有看情況。
- **系列 id**：`os_kajiwara`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_police_end_dirty`；`flags_none` `fc_police_end_clean`、`ex_kajiwara_done`；旅館坡・無人櫃檯的商務旅館，夜。
- **標籤**：整條 `tendency:御姐`、`female_partner`。
- **備註**：`ex_kajiwara_done` 不開，因為利益交換與這一條二擇一（1.8 節）。第二個傾向「支配」不另帶。這一條不是交易：她不給任何好處，主角也不欠她人情；利益交換的版本在第 8 節。

**任務點**

1. **搭上**｜at `block` 旅館坡・無人櫃檯的商務旅館｜條件：開頭｜kind `choice`。她穿著灰色連帽衫和制服長褲開門，把那本黑皮記事本放在保險箱裡，說今晚沒有簿子，只有看情況。
  - 「讓沙耶背靠牆，你每往前一步，她就讓一步」（誘惑 13）：`adult_scene`：mutual、guest、`start_position` 靠牆；她用慵懶的語尾說「再看看」，主角每往前一步，她就讓一步。
  - 「讓沙耶把駝色外套掛在椅背上，跨到你身上」（交涉 13）：`adult_scene`：mutual、none、`start_position` 騎乘；她把駝色外套掛在椅背上，手按在內袋上的習慣動作在這一刻放開了。
  - 替她煮一杯咖啡，坐到天亮（定力 10）：`time +8`，`os_kajiwara_done`。
  - 完成：`os_kajiwara_done`。
- **事後**：下一次在拘留所的鐵門外談事，她照問「打算付多少、誰擔保」，不因為這一晚多讓一分；她的調職、不出勤簿的線都不動。
- **feed**：不發。

### 水城瑠奈「手環放在桌上」（`os_runa_`）

- **一句話**：她把變身手環放在桌上，說今晚不用扮演魔法少女。
- **系列 id**：`os_runa`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_suppress_end_retire`；`flags_none` `fc_suppress_end_crossed`；冠冕區・議事堂地下的隊長室，深夜。
- **標籤**：整條 `tendency:魔法少女`、`female_partner`。
- **備註**：第二個傾向「禁慾」只帶在主角主導的選項（選項上標 `tendency:禁慾`）。她的沉溺 86 與牆外的聲音主角不會讀到，這一晚她不通報、主角也不通報。

**任務點**

1. **搭上**｜at `block` 冠冕區・議事堂地下的隊長室｜條件：開頭｜kind `choice`。她把織女製的變身手環摘下來放在桌上，把兩支抑制劑飛鏢排在旁邊，說她今晚想和主角做愛，不用扮演魔法少女，沒有「愛與正義」。
  - 「和瑠奈並排躺下，她肩膀一抖，你就用手按住她」（誘惑 13，`tendency:禁慾`）：`adult_scene`：mutual、guest、`start_position` 並躺；她的肩膀在每一次想到那句口號時抖一下，主角用手按住，她就停。
  - 「讓瑠奈面對面自己動，由她主導」（定力 13）：她要自己動，她說「讓我知道我還能感覺到自己」。`adult_scene`：mutual、none、`start_position` 面對面。
  - 只替她把飛鏢收好，說明早再說（定力 10）：她把薄荷糖放在主角的手心，`os_runa_done`。
  - **退化**（「魔法少女」關掉）：她穿的是普通的睡衣，不提隊服。
  - 完成：`os_runa_done`。
- **事後**：隔天她在例會上又遞一份退役報告，沒有人知道這一晚；鎮溺隊的結局與「獵溺」委託都沒有變。
- **feed**：不發。

### 奧黛特「三道鎖」（`os_odette_`）

- **一句話**：她用兩隻手和主角說話，說今晚不談錢。
- **系列 id**：`os_odette`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；引擎沒有對應條件（原本：主角與白標在冠冕區搶過一次委託、在空中花園的咖啡亭喝過那一杯之後）；冠冕區・濱海企業飯店的長租套房，夜。
- **標籤**：整條 `tendency:騎士`、`female_partner`。
- **備註**：第二個傾向「畫報系」只帶在對方主導的選項（選項上標 `tendency:畫報系`）。沒有任何旗標。原文寫這件事在她的開頭條件裡寫成條件，等她的線補出來再換成旗標。她的蜜腺樣品背景不在這一晚出現。

**任務點**

1. **搭上**｜at `block` 冠冕區・濱海企業飯店的長租套房｜條件：開頭｜kind `choice`。她把防彈公事包推到主角腳邊，這是她對自己人才有的動作；她說鐵砧的合約她還差一筆，今晚不談錢。
  - 「和奧黛特並排躺下，看她把西裝外套一件件掛起來」（交涉 13）：她把西裝外套一件件掛起來，她每掛一件說一句條件，到最後一件沒有條件。`adult_scene`：mutual、guest、`start_position` 並躺。
  - 「讓奧黛特給你看一次廣告裡的站姿，再跨到你身上」（表演 10，`tendency:畫報系`）：她問主角：廣告裡那個站姿，要不要看一次真的。`adult_scene`：mutual、none、`start_position` 騎乘。
  - 說今晚不談條件（定力 10）：她把槍櫃的第三道鎖打開，又鎖上，`os_odette_done`。
  - **退化**（「畫報系」關掉）：她穿平常的襯衫，不擺姿勢。
  - 完成：`os_odette_done`。
- **事後**：下一次在委託裡她照樣和主角搶，對擋路的人一樣客氣；差別只在她最後會不會開槍，這一晚沒有改變那個答案。
- **feed**：不發。

### 阿蟹「手臂」（`os_akani_`）

- **一句話**：她把液壓手臂卸下來，想讓一個人看看它開著的樣子。
- **系列 id**：`os_akani`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `fc_strippers_end_out`；`flags_none` `fc_strippers_end_insider`；舊港・貨櫃城頂層的貨櫃，下午。
- **標籤**：整條 `tendency:變形`、`female_partner`。
- **備註**：第二個傾向「戀物」只帶在主角主導的選項（選項上標 `tendency:戀物`）。

**任務點**

1. **搭上**｜at `block` 舊港・貨櫃城頂層的貨櫃｜條件：開頭｜kind `choice`。她把液壓手臂卸下來放在桌上，叫主角「老闆」，說這一對外殼底下的油快漏光了，今天她想讓一個人看看它開著的樣子。
  - 「替阿蟹放油、換墊片，再和她並排躺下」（醫療 10，`tendency:戀物`）：主角替她放油、換墊片：`adult_scene`：mutual、guest、`start_position` 並躺；每一個接頭她都叫得出名字。
  - 「讓阿蟹跨到你身上，由她用手臂和義體互相配合」（誘惑 10）：她用還在的那一隻手和義體的另一隻互相配合，她笑得比平常大聲。`adult_scene`：mutual、none、`start_position` 騎乘。
  - 只替她換油，不進一步（醫療 10）：她說「老闆你是好人」，`os_akani_done`。
  - **退化**（`tendency:戀物` 關掉）：不談零件與接頭，只有她的笑與身體。
  - 完成：`os_akani_done`。
- **事後**：下一次在碼頭她照樣截主角的貨，請主角吃魷魚，分成一毛不少；海鷗與白標的舊帳沒有動。
- **feed**：`{ who: akani, as: party, text: "新換的油很順，今晚的風也順。", delay_hours: 5 }`。

### 菫「連發訊息」（`os_sumire_`）

- **一句話**：她連發十幾則訊息之後，用最短的幾個字說「進來」。
- **系列 id**：`os_sumire`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；引擎沒有對應條件（原本：做完她雇主角當「現實那隻手」的委託之後）；四十二番街中城段・北，她租的潛艙店。
- **標籤**：整條 `tendency:哥德`、`female_partner`。
- **備註**：第二個傾向「束縛」只帶在對方主導的選項（選項上標 `tendency:束縛`）。沒有旗標（只用親密度與地點）。她的姐姐與貞網局的事不在這一晚出現。

**任務點**

1. **搭上**｜at `block` 四十二番街中城段・南（她租的潛艙店）｜條件：開頭｜kind `choice`。她收到主角的回覆之前，已經連發十幾則訊息問是不是不想理她；主角一到，她把手機翻過去，用平常網內才有的那種最短的幾個字說：「進來。」
  - 「坐在潛艙的椅子上，讓菫坐到你的膝上」（誘惑 10）：`adult_scene`：mutual、guest、`start_position` 膝上（主角坐在潛艙的椅子上）；她一直講話，講到後來只剩呼吸。
  - 「用帽T的繩子把菫的手腕綁在前面，讓她在上位」（定力 10，`tendency:束縛`）：她要主角用帽 T 的繩子把她的手腕綁起來，說她想有一次被人綁在身邊：`adult_scene`：mutual、none、`start_position` 並躺（她在上位，手被綁在前面）。
  - 陪她吃完那碗泡麵（定力 10）：她從冰箱拿了第二罐飲料，`os_sumire_done`。
  - **退化**（`tendency:束縛` 關掉）：不綁手，只有十指相扣。
  - 完成：`os_sumire_done`。
- **事後**：隔天早上手機上有三十則訊息，下一則寫「剛才是開玩笑的」；她們在內海搶貨的習慣沒有變。
- **feed**：`{ who: sumire, as: party, text: "昨天那個人，我沒有連發第二十則。", delay_hours: 3 }`。

### 潔絲「不算欠」（`os_jess_`）

- **一句話**：她說這一次不算欠，真的。
- **系列 id**：`os_jess`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `cp_penny_end_win`；`flags_none` `cp_penny_end_short`；玻璃岸・俱樂部街頂樓的工作室；引擎沒有對應條件（原本：攝影棚收工後）。
- **標籤**：整條 `tendency:恩與債`、`female_partner`。
- **備註**：第二個傾向「妹系」只帶在對方主導的選項（選項上標 `tendency:妹系`）。主角與潘妮的舊帳在這一晚都不提。

**任務點**

1. **搭上**｜at `block` 玻璃岸・俱樂部街頂樓的工作室｜條件：開頭｜kind `choice`。她叫主角「親愛的」，鏡頭前與鏡頭後的口氣一模一樣，這一次她說：「這次不算欠你，真的。」說完把手放在主角的膝蓋上。
  - 「和潔絲並排躺下，把攝影棚那一半的燈全關」（交涉 13）：攝影棚那一半的燈全關，房裡只剩她的床那一半亮著。`adult_scene`：mutual、guest、`start_position` 並躺。
  - 「讓潔絲坐到你的膝上，由她主導」（誘惑 10，`tendency:妹系`）：她用撒嬌的聲音說這是她今天唯一沒有算好的事：`adult_scene`：mutual、none、`start_position` 膝上。
  - 說不用她還（定力 10）：她愣了一下，`os_jess_done`。
  - 完成：`os_jess_done`。
- **事後**：下一次她約主角喝一杯談爆料，仍然是兩邊說話；「欠你一次」這一句不再用在主角身上，因為她說這一次真的算平了。
- **feed**：`{ who: jess, as: party, text: "有一件事我沒有記帳，很奇怪。", delay_hours: 7 }`。

### 卡門「那首歌不是我的」（`os_carmen_`）

- **一句話**：她說「別當這是什麼」，船艙裡滿牆都是二十年的海報。
- **系列 id**：`os_carmen`（故事）
- **開頭**：`start.kind: npc`（她身上的話題）；親密度 ≥ 40；`flags_any` `lg_carmen_clause`；舊港・夜市碼頭最尾端的舊渡船；引擎沒有對應條件（原本：她唱完場之後）。
- **標籤**：整條 `tendency:偶像`、`female_partner`。
- **備註**：第二個傾向「御姐」不另帶。她 44 歲，是傳奇人物，使用者已裁決保留；她的傳奇內容（畢業、燈的合約）一點都不動。

**任務點**

1. **搭上**｜at `block` 舊港・夜市碼頭最尾端的舊渡船｜條件：開頭｜kind `choice`。主角站完她整場最後一排。她罵完主角的站姿，請喝了一杯，在船艙滿牆的二十年海報前說：「別當這是什麼。」
  - 「讓卡門背靠 2049 年的那張海報，由你在上位」（交涉 13）：`adult_scene`：mutual、guest、`start_position` 靠牆（背後是 2049 年的那張海報）；她罵一句、停一下。
  - 「讓卡門跨到你身上，由她主導」（誘惑 13）：`adult_scene`：mutual、none、`start_position` 騎乘；她把沙啞的聲音壓低到只有主角聽得見。
  - 陪她把整瓶酒喝完（定力 10）：她點頭，說「站得不錯」，`os_carmen_done`。
  - 完成：`os_carmen_done`。
- **事後**：下一次她在街上還是罵主角，罵完請喝一杯；公司偶像、地下偶像的線都不動。
- **feed**：不發（她只用舞台的帳號）。

---

## 8. 利益交換

照 1.8 節。這一節只寫「付出好處的一方主導」的版本，三位都是**她開價、主角收**，`role=worker`、開場由她主導（3.5 節「你在工作 −20」）。三位是：緋櫻朔（不適合名單裡唯一換個方式出場的女性，以拉攏的方式）、梶原沙耶與凱特·沃克（她們的 `os_` 是私人的一晚，`ex_` 是公事，兩條二擇一）。

| 人物 | 線 | 主題（傾向） | 步數 | 前提 |
|---|---|---|---|---|
| 緋櫻朔 | 提案書（`ex_saku_`） | 束縛；服從 | 2 | `fc_hizakura_end_retainer`、`_candid`、`_covered` 任一；奉公課好感 ≥ 40 |
| 梶原沙耶 | 不出勤的一夜（`ex_kajiwara_`） | 支配 | 1 | `fc_police_end_dirty`，或被拘留過一次（行為條件） |
| 凱特·沃克 | 來我這邊（`ex_kate_`） | 御姐 | 1 | 星旗好感 ≥ 40；`flags_none` `fc_starbelle_end_betray` |

---

### 緋櫻朔「提案書」（`ex_saku_`）

她以拉攏主角的方式出場。她要什麼：她要主角成為奉公課的**家臣候補**，也就是接受忠誠調校的「見習」版。她認為主角身上沒有編號的地方是流程上的漏洞，她要把這個漏洞登記下來、補好。她的方法是照規定書面提案，提案書的最後一頁寫著報酬。

- **一句話**：她把報酬寫進提案書，請主角簽下家臣候補，用書面把這件事辦完。
- **系列 id**：`ex_saku`（故事），共 2 步。
- **開頭**：`start.kind: npc`（她身上的話題）；緋櫻好感 ≥ 40；`flags_any` `fc_hizakura_end_retainer`、`fc_hizakura_end_candid`、`fc_hizakura_end_covered`；`flags_none` `fc_hizakura_end_outsider`、`ex_saku_refused`；櫻町・奉公課分館，白天。
- **標籤**：整條 `tendency:束縛`、`female_partner`。
- **備註**：原文的前提是「奉公課好感 ≥ 40」，奉公課不是勢力名，這裡讀成緋櫻（`hizakura`）的好感 ≥ 40（暫定，見 IMP-46 的問題）；意思是不是敵對的人。第二個傾向「服從」只帶在第 2 步的場景（選項上標 `tendency:服從`）。

**任務點**

1. **提案書**｜at `block` 櫻町・奉公課分館｜條件：開頭｜kind `choice`。朔把一份書面提案放在桌上：條件列了三項，每一項都有編號。她說規定沒有寫到的情況她不自己補，所以報酬她「先登記成待修訂項目」，等主角簽。她開的條件是：簽下去，奉公課就欠主角一個人情；主角的名字要寫進一份不公開的家臣候補名單，只有紀錄，沒有調校，另外要陪她完成「報酬履行」那一項。（工單 0mf 設計備註：原本另有單日通行證與免費複檢，沒有對應的效果）
  - 簽下提案（交涉 10）：成功，簽名前她替你確認了一行：她沒有裝任何東西，`ex_saku_signed`；`owed_to_pc { who: npc_saku, size: small }`。失敗，她請主角把理由寫成書面再來。
  - 只收複檢，不簽候補（交涉 13）：她記下「部分接受」，`ex_saku_part`。敘述：後面的事照常往下走，名單上沒有給你留候補的位子。（工單 0is 設計備註：第 2 步照走但沒有候補檔）
  - 拒絕：她把它登記成「待修訂」，`ex_saku_refused`。敘述：她把提案書收回抽屜。線到此結束。（工單 0is 設計備註：14 天後再開價；這一版不重開）
2. **履行**｜at `block` 櫻町・奉公課分館（課長宿舍，牆上沒有任何裝飾）｜條件：`ex_saku_signed` 或 `ex_saku_part`、夜｜kind `choice`。提案書第三頁寫的是報酬「履行」：她在每一步前先念編號，然後才動手。她用量測終端機記錄的是感載與心跳，不是忠心。履行之後主角不加入奉公課，`hizakura` 不動，緋櫻好感與敵對值都不動；隔天她在走廊遇到主角，照規定只說一句「昨日事項已登記」。
  - 「接受提案，讓她在上位照編號一步一步和你做愛，用身體換好處」（`tendency:服從`）：`adult_scene`：nature=trade、role=worker、gate=ai、goal=none、circles=[[$pc,saku]]、`start_position`=並躺（她在上位，一步一步照編號；她付出好處，所以她主導，開場主動權照 3.5 節）。她自己也服從流程，所以到最後一項，她是唯一一個忘了念編號的人。`ex_saku_done`。
  - 「要求由你在上位，面對面」（誘惑 16）：成功，她愣一下，把這一項登記成「待修訂」，`ex_saku_done`。`adult_scene`：nature=trade、role=guest、gate=ai、goal=none、circles=[[$pc,saku]]、`start_position`=面對面（主角在上位）。敘述：（工單 0in 設計備註：這一項規定沒寫；失敗時照原本的版本〔留在原點可再選〕）。
  - 取消：好處全數保留，她把這一步登記成「未履行」，主角也不扣任何東西。
  - **退化**（`tendency:束縛` 關掉）：「複檢」的流程不再有束縛的描寫，只剩她的記錄與距離。

- **feed**：不發。

### 梶原沙耶「不出勤的一夜」（`ex_kajiwara_`）

她要什麼：她要一個**不留紙本的人**替她辦一件事，主角答應就好，她不問做什麼。主角得到：她那一邊的放行。她付出好處，所以她主導。

- **一句話**：她把鑰匙串放到桌上，這一晚可以把事情簽成「不出勤」。
- **系列 id**：`ex_kajiwara`（故事），1 步。
- **開頭**：`start.kind: npc`（她身上的話題）；`any [ flag fc_police_end_dirty, flag df:detained ]`（IMP-47；`df:detained` 由戰敗事件 `df_police_cell` 立，被拘留過就算）；`flags_none` `os_kajiwara_done`、`ex_kajiwara_refused`；旅館坡・商務旅館，夜。
- **標籤**：整條 `tendency:支配`、`female_partner`。
- **備註**：原本的行為條件讀事件紀錄裡市警拘留的戰敗事件 `df_police_cell` 發生過（分局長梶原簽所有拘留單，不另外判斷，也不新立旗標）；引擎沒有「某件事發生過」的條件，所以 `df_police_cell` 的每一支都立旗標 `df:detained`，開頭讀它（IMP-47；IMP-46 問題 5）。

**任務點**

1. **看情況**｜at `block` 旅館坡・商務旅館｜條件：開頭｜kind `choice`。她把鑰匙串放到桌上，沒有出聲地說：這一晚她可以把事情簽成「不出勤」。她要你同一天替她辦一件分局收不到錢所以不能派人的事，她不問你怎麼做，辦完之後這份人情她記在帳上。（工單 0mf 設計備註：原本的好處是罰金減免或一次不出勤，沒有對應的效果，改成一份人情；旗標 `ex_kajiwara_owe`）
  - 「接受，讓她把你壓在旅館的牆上做愛，換她一份人情」：她只說「這件事要看情況」。`adult_scene`：nature=trade、role=worker、gate=ai、goal=none、circles=[[$pc,kajiwara]]、`start_position`=靠牆（她把主角壓在旅館房間唯一的牆上；她的外套內袋由她自己決定放哪裡）。`ex_kajiwara_owe`、`ex_kajiwara_done`；`owed_to_pc { who: npc_saya, size: small }`。
  - 「要求由你在上位，跨到她身上」（誘惑 16）：成功，她挑了一下眉，答應，`ex_kajiwara_owe`、`ex_kajiwara_done`；`owed_to_pc { who: npc_saya, size: small }`。`adult_scene`：nature=trade、role=none、gate=ai、goal=none、circles=[[$pc,kajiwara]]、`start_position`=騎乘（改由主角在上位）。敘述：（工單 0is 設計備註：成功時好處照給）（工單 0in 設計備註：失敗時照原版本〔留在原點可再選〕。）
  - 「拒絕這筆交換」：她說也行，記一筆「看情況」，`ex_kajiwara_refused`。敘述：她把鑰匙串收回口袋。（工單 0is 設計備註：14 天後再問；這一版不重開）
  - **退化**（`tendency:支配` 關掉）：不寫她的主導與指令，只是兩個人互相同意的交換。

- **feed**：不發。

### 凱特·沃克「來我這邊」（`ex_kate_`）

這一條是拉攏。她要什麼：她要主角成為星旗的**非正式協力者**，這樣她下一次需要一個不屬於任何旗的人時，有人可以問。主角得到：星旗領事館能給的一次好處。她付出，所以她主導。

- **一句話**：領事把雪茄盒放在桌上，說她需要一個沒掛旗的人。
- **系列 id**：`ex_kate`（故事），1 步。
- **開頭**：`start.kind: npc`（她身上的話題）；星旗好感 ≥ 40；`flags_none` `fc_starbelle_end_betray`、`os_kate_done`、`ex_kate_refused`；冠冕區・星旗領事樓頂層，下午。
- **標籤**：整條 `tendency:御姐`、`female_partner`。
- **備註**：時段原文寫「傍晚」，照封閉的時段詞寫成下午（暫定）。

**任務點**

1. **孩子，來我這邊**｜at `block` 冠冕區・星旗領事樓頂層｜條件：開頭｜kind `choice`。她把雪茄盒放在桌上，沒有點，叫你「孩子」，說她需要一個沒掛旗的人：下次她要找一個不屬於任何旗的人時，有人可以問。價錢她現在就付，現金，比市價高；星旗那邊會記得你收過。（工單 0mf 設計備註：原本另有友好證明與軍規授權兩項好處，沒有對應的效果）
  - 「接受，讓她站著把你抱起來做愛，收下領事館的錢」（交涉 13）：她沒有把你當成她的兵。`ex_kate_owed`、`ex_kate_done`；C$13000。`adult_scene`：nature=trade、role=worker、gate=ai、goal=none、circles=[[$pc,kate]]、`start_position`=抱起來（她站著把主角抱起來，嗓門比平常低）。
  - 「要求由你在上位，跨到她身上」（誘惑 16）：成功，她說「有膽」，`ex_kate_owed`、`ex_kate_done`；C$13000。`adult_scene`：nature=trade、role=none、gate=ai、goal=none、circles=[[$pc,kate]]、`start_position`=騎乘（改由主角在上位）。敘述：（工單 0is 設計備註：成功時好處照給）（工單 0in 設計備註：失敗時照原版本〔留在原點可再選〕。）
  - 「謝謝，不用」：她大笑，`time +1`，`ex_kate_refused`。敘述：她笑著把話收回去，這件事就此打住。（工單 0is 設計備註：14 天冷卻，這一版不重開）
  - **退化**：沒有退化（御姐是氣質，不是題材）。

- **feed**：不發。

---

## 9. 反派的非自願線

只給「明顯的反派」，照 1.7 節。共同的規則：標 `pc_unwilling` 加題材標籤，`nature=forced`、`role=bound`；關掉其中任何一個標籤，整條線不出現，戰敗事件走原本的結果，也不替它補一條；每一步最多一個 `adult_scene`；有一個抗拒的選項，成功就沒有場景；不寫血腥；一個存檔只走一次；不給好處、不改立場、不推計數器、不 `npc_desc`、不解鎖日子、不發 `feed`。

| 人物 | 線 | 題材與標籤 | 步數 | 觸發 |
|---|---|---|---|---|
| 以西結·霍爾（男） | 擦手（`vl_ezekiel_`） | `pc_unwilling`、`tendency:人偶`、`male_partner` | 2 | 黑泉線的戰敗（外海平台） |
| 伊蓮娜·莫雷蒂（44，女） | 編號（`vl_moretti_`） | `pc_unwilling`、`tendency:藥`、`female_partner`；配方另帶 `tendency:性別流動` | 2 | 蜜腺的戰敗事件 `df_lab_sanatorium` |

---

### 以西結·霍爾「擦手」（`vl_ezekiel_`）

> 寫法照 1.7 節與 LEWD 3.5 節、戰敗事件（DATA 第 5 節）。**男性反派、非自願、不寫血腥。** 對象是主角（任何性別），所以只有兩個版本：女性主角的 `default` 與男性主角的 `masc`，沒有 `yuri`。

**這條線的另類之處**：霍爾是公開罵改造的人，他的傾向是「人偶」：每個月進人偶館一晚，只想當被擺放的人。這一條不是他強迫主角進入某種姿勢，而是**主角被壓住、被命令去「擺放」他**。他說這一次要用「那雙不乾淨的手」，因為他認定手上的東西做得精準。主角是被迫的，他也沒有碰主角；整件事裡他一個人說話，一個人下指令，結束後用手帕擦的是**他自己的身體**，而不是主角的手。

- **一句話**：主角被綁在更衣室，霍爾只下口述，要主角用手把他擺成固定的姿勢。
- **系列 id**：`vl_ezekiel`（故事），2 步，一個存檔只走一次（`vl_ezekiel_1` 立起後不再擲）。不給任何好處、不改立場、不推計數器（`fc_blackspring` 的結局旗標一個都不動）。**不給 `npc_desc`、不解鎖日子、不發 `feed`。**
- **開頭**：`start.kind: event`；黑泉好感 ≤ 40；`flags_any` `fc_blackspring_returned`、`fc_blackspring_released`、`fc_blackspring_to_bare`；`flags` `fc_blackspring_shown`；`flags_none` `fc_blackspring_end_trust`、`vl_ezekiel_1`。
- **標籤**：整條 `pc_unwilling`、`male_partner`、`tendency:人偶`。
- **備註**：這三個標籤其中任何一個被關掉，整條不出現，戰敗事件也不替它補另一條；`fc_blackspring` 的戰敗走原本的結果（被丟出外海平台，帳戶 −C$ 數額由戰敗事件定，信譽 −1，沒有成人場景）。開頭的種類是 `event`：戰敗事件 `df_farm_platform` 的 `obey` 選項帶 `start_quest` 開它。原文的前提是「`fc_blackspring_inspect` 的任一旗標」，`inspect` 是 QUESTS 契約農場的「巡視」那一點，旗標取它的三個結果 `_returned`、`_released`、`_to_bare`（暫定，見 IMP-46 的問題）。權重 3 與「戰敗地點在外海平台時才擲」不寫（沒有對應的欄位）；改由 `df_farm_platform` 第二段的 `obey` 選項帶 `start_quest`（DEFEAT_EVENTS 的這一筆，加掛而不取代，暫定）。
- **前提是戰敗，不是任務**：主角的選擇點在被擊敗之前（偷文件被發現時打輸）。這件事和 `fc_blackspring_deed_hint` 的「偷文件」分支掛在同一個戰鬥上，QUESTS 那一條不用改，只多一個「戰敗之後」的出口。

**任務點**

1. **更衣室**｜at `site` 外海平台（俱樂部層）｜條件：開頭｜kind `choice`。主角被束帶綁住手腕、卸掉武器，在一間鋪著白色地毯的更衣室醒來。霍爾戴著米白色寬邊牛仔帽走進來，先引一句經文，再說他在告解室聽到的事：主角身上有改造，他說這種人「不乾淨」，要「洗一次」。他命令主角的手。他把規矩講得很清楚：不碰主角的臉，不碰主角的身體，主角只做他指定的每一個動作；做完他自己擦。兩名重甲女騎士站在門外，修女祕書在隔壁讀訊息，沒有人進來。
  - 「抗拒，用力掙開束帶」（運動 16）：成功，束帶斷開，主角被瑪德蓮丟出外海平台，`vl_ezekiel_refused`。失敗：`adult_scene`：when=fail、nature=forced、role=bound、goal=obey、`start_position`=並躺（他躺著，主角照他的口述動作）；`vl_ezekiel_1`。
  - 「抗拒，從束帶裡滑出手」（隱匿 16）：成功，束帶斷開，主角被瑪德蓮丟出外海平台，`vl_ezekiel_refused`。失敗：`adult_scene`：when=fail、nature=forced、role=bound、goal=obey、`start_position`=並躺（他躺著，主角照他的口述動作）；`vl_ezekiel_1`。
  - 「忍耐，照他的口述把他擺成固定的姿勢，用手服侍他」：`adult_scene`：when=always、nature=forced、role=bound、goal=obey、`start_position`=並躺（他躺著，主角照他的口述動作）。
  - 完成：`vl_ezekiel_1`。
2. **手帕**｜at 同上｜條件：`vl_ezekiel_1`｜kind `choice`。他從左胸口袋拿出手帕，擦的是自己；他對著鏡子整理波洛領繩，說：「你什麼都沒有看見，孩子。」瑪德蓮在門口等主角。（工單 0in 設計備註：三個選項，都不進場景。）
  - 「拿走他的出入紀錄」（隱匿 16）：成功，主角趁他對著鏡子，從他腰帶上的皮夾摸到一枚人偶館出入紀錄的晶片，`vl_ezekiel_proof`。失敗：被瑪德蓮看到，被丟出外海平台，`vl_ezekiel_refused`。
  - 「要他封口費」（交涉 19）：成功，`vl_ezekiel_paid`；C$7800。敘述：他用祕書的帳戶付了一筆封口費。失敗：他說「孩子，你記錯了」，被丟出平台，`vl_ezekiel_refused`。
  - 「什麼都不拿，離開」：`vl_ezekiel_walked`。
  - 完成：`vl_ezekiel_2`。

**結局**（互斥，只給本線自己讀）

- **丟出平台**（`vl_ezekiel_refused`）：你被丟出了外海平台。
- **晶片**（`vl_ezekiel_proof`）：主角帶走一枚人偶館出入紀錄的晶片。
- **封口費**（`vl_ezekiel_paid`）：他用祕書的帳戶付了錢。
- **離開**（`vl_ezekiel_walked`）：主角什麼都不拿，離開。

**說明**（IMP-46，不轉成資料）

- 整條不給好處、不改立場、不推計數器；黑泉敵對值與主角的信譽不動。抗拒成功與被丟出平台時，帳戶 −C$ 數額、信譽 −1 照一般戰敗（戰敗事件本來就扣）。
- **版本**：`default`（女性主角）與 `masc`（男性主角）只在主角被怎麼稱呼（「孩子」或「小姐」）與主角的身體反應的寫法上不同，主被動寫在 `adult_scene` 的欄位，版本的段落不寫。主動權照 3.5 節被迫 −35。他要主角把他「擺」成一個固定的姿勢，每一步先引一句經文，聲音始終不變，主角每多停一秒他就重講一次。沒有任何一方流血，也沒有暴力描寫；描寫的重點是他的語氣與規矩。
- 原文第 2 步的「巧手 16」寫成隱匿 16（巧手不在技能表；暫定，同一夜情的對照）。

**反派的下場**（只寫，不改黑泉線的旗標）

- 他事後會把這一晚交代給瑪德蓮：「一切照常」。下個月他仍然從玻璃岸人偶館的後門進去。
- **`vl_ezekiel_proof` 是給黑泉線的鉤子，建議**（由使用者決定，這裡沒有改 QUESTS）：黑泉線第 3 步（外海平台的告解室）的「偷產權文件」分支可以讀它，有晶片時省掉調查 DC 19 的那一關，並在爆料時開場多佔一格；在 `fc_blackspring_end_exposed` 的描寫裡，那枚晶片的內容寫成「出入時間」，不寫畫面。
- 主角若打贏爆料，霍爾的下場照 `fc_blackspring_end_exposed`：人偶館關門，敵對值 +40。這一條線不會讓他提早倒台，也不給主角任何個人的好處。

---

### 伊蓮娜·莫雷蒂「編號」（`vl_moretti_`）

> 寫法與霍爾那一條相同：照 1.7 節與 [LEWD_SYSTEM](../systems/LEWD_SYSTEM.md) 3.5 節，題材含「藥」，以戰敗事件為觸發，不寫血腥，也不寫針頭。**女性反派、非自願、對象是主角（任何性別）。**

**這條線的另類之處**：莫雷蒂是真的想治好溺感症，她的實驗體沒有一個是自願的。主角在蜜腺戰敗，被送進療養院的復健病房，主治醫師的位子上坐的是她本人。她把每個病人叫成「親愛的」，在每個動作之前先說明，在每個動作之後給一顆薄荷糖，病歷的姓名欄只寫編號。這條線寫的是流程與語氣：點滴瓶上被打了勾的那一項、她轉動金戒指的拇指、一句「被告知比被突然碰到好」。她 44 歲，使用者已裁決要寫這一條。

- **一句話**：她把點滴瓶轉過來，只有「敏感度」被打了勾，每個動作之前她都先說。
- **系列 id**：`vl_moretti`（故事），2 步，一個存檔只走一次（`vl_moretti_1` 立起後不再擲）。不給任何好處、不改立場、不推計數器（`fc_nectar` 的結局旗標一個都不動）。**不給 `npc_desc`、不解鎖日子、不發 `feed`。** 唯一會留下來的狀態是第 2 步可能發生的一次性身體變化（見下）。
- **開頭**：`start.kind: event`；`flags_any` `fc_nectar_rest`；`flags_none` `fc_nectar_end_whitecoat`、`vl_moretti_1`；有 `has_bridge`。
- **標籤**：整條 `pc_unwilling`、`tendency:藥`、`female_partner`。這三個**任何一個被關掉，整條不出現**，戰敗事件走原本的 `df_lab_sanatorium`（那一筆自己照它的標籤退化）。第 2 步的配方另帶 `tendency:性別流動`：這個標籤關掉時，只有配方的那個分支不出現，第 2 步改走沒有配方的版本，線不中斷（選項上標；2b 的兩個選項一個要標籤開、一個要標籤關）。第二個傾向「支配」不另帶。
- **備註**：權重 3 不寫（沒有對應的欄位）。原文說這條線「取代」事件裡的主治醫師與第二段「出院」；引擎沒有取代，改由 `df_lab_sanatorium` 第一段的 `adjust` 選項帶 `start_quest`（加掛，事件自己的場景照擲，暫定）。節點 2b 是原文第 2 步「配方」那一段（三個選項的失敗才會走到），拆成獨立的一點，id 用 `2b`。
- **版本**：`default`、`masc`、`yuri` 三個版本的對象都是她；差別只有她稱呼主角的方式與身體反應的寫法，主被動寫在 `adult_scene` 的欄位，版本的段落不寫。

**任務點**

1. **點滴瓶上的勾**｜at `block` 蜜腺療養院 1F（復健病房）｜條件：開頭｜kind `choice`。主角回療養院回診，被帶進落地窗邊的單人病房，手背上接著一條琥珀色的點滴。莫雷蒂坐在床邊的椅子上，白袍敞開著，拇指轉著左手中指的金戒指。她說主角在送來的路上過載了三次，橋需要復健，然後把點滴瓶轉過來給主角看：標籤上有四個參數的名字，只有「敏感度」被打了勾。她說每一個動作之前她都會先說，因為被告知比被突然碰到好。
  - 「拔掉點滴」（定力 16）：成功，藥沒有進去，她把點滴掛回架子上，說「那明天再看」，`hostility nectar +3`、`vl_moretti_refused`。失敗：`adult_scene`：when=fail、nature=forced、role=bound、goal=none、`start_position`=並躺（主角躺在病床上，她坐在床沿，一手握著主角的手背帶著數呼吸，另一手拿著量測終端機）；`bridge { param: sensitivity, amount: 5 }`。
  - 「讓她照勾調，躺在病床上被她一步一步說明、愛撫，直到和她做愛」：`adult_scene`：when=always、nature=forced、role=bound、goal=none、`start_position`=並躺（主角躺在病床上，她坐在床沿，一手握著主角的手背帶著數呼吸，另一手拿著量測終端機）；`bridge { param: sensitivity, amount: 5 }`。
  - 完成：`vl_moretti_1`。
2. **編號**｜at 同上｜條件：`vl_moretti_1`｜kind `choice`。出院的早晨。她把出院單與同意書放在床頭櫃上，旁邊另有一支淡粉色的小瓶，標籤寫著「編號 0417」；病歷的姓名欄只寫著編號。她說這是下一階段的配方，說明完之後才問：「親愛的，要不要喝？」（工單 0in 設計備註：三個選項，都不進場景；三個選項的失敗，才會走到下一點「配方」。）
  - 「偷看病歷的姓名欄」（調查 16）：成功，欄位寫的是主角的編號，編號旁邊有一個用橡皮擦擦過的名字，她什麼也沒說，主角簽出院單離開；`vl_moretti_name`、`vl_moretti_end_walked`、`flag { key: nectar_suppressant_hint }`。失敗：`vl_moretti_formula`。
  - 「問她為什麼要主角喝」（交涉 19）：成功，她說溺感症治得好，只是需要樣本，然後把小瓶收回口袋，`vl_moretti_asked`、`vl_moretti_end_walked`。失敗：`vl_moretti_formula`。
  - 「不喝，直接簽出院單」（定力 16）：成功，她點頭說「那下次門診再說」，`vl_moretti_walked`、`vl_moretti_end_walked`。失敗：`vl_moretti_formula`。
  - 完成：`vl_moretti_2`。
2b. **配方**｜at 同上｜條件：`vl_moretti_formula`｜kind `choice`。（工單 0in 設計備註：三個選項的失敗，才會走到。）兩名警衛扶著主角坐直，她把小瓶遞到主角嘴邊，一邊數呼吸，一邊讓主角把整瓶喝完。
  - 「喝完整瓶」（`tendency:性別流動`）：一次性的身體變化：`body_step { pick: { from: ["bust_size", "hip_size", "face_gender"], n: [1, 2] }, dir: 1 }`、`vl_moretti_end_formula`。敘述：接下來三天，主角的胸口與腰側會發熱，衣服的尺寸跟著變一點。
  - 「多住一晚」（`not content_on { tag: "tendency:性別流動" }`）：她說好奇的病人要多觀察一晚，主角多住一晚，沒有任何變化，`time +8`，`vl_moretti_walked`、`vl_moretti_end_walked`。

**結局**（互斥，只給本線自己讀）

- **配方**（`vl_moretti_end_formula`）：你喝下了配方。
- **離開**（`vl_moretti_end_walked`）：你沒有喝，含 `_name`、`_asked`、`_walked`。
- **抗拒**（`vl_moretti_refused`）：你抗拒成功，藥沒有進去。

**說明**（IMP-46，不轉成資料）

- 配方成立的條件原文有三條：標籤 `tendency:性別流動` 開著；三個欄位至少有一格沒到上限（`any` 加三條 `look_body { field, max }`）；這個存檔沒有 `vl_moretti_end_formula`。這裡只寫得出第一條（選項上的標籤與 `not content_on`）；第二條交給 `body_step` 自己跳過（到頂跳過，挑不出格子整筆跳過並提醒），第三條由這條線一個存檔只走一次保證。
- 一次性的身體變化：從 `bust_size`（平、小、中、大、巨、爆）、`hip_size`（小、中、大、巨）、`face_gender`（陽剛、偏陽剛、中性、偏女性化、女性化）三格裡，用固定亂數從還沒到頂的格子挑 1～2 格，各往女性化的方向 +1 級。其他欄位（`bust_shape`、`waist_*`、`thigh_*`、性別、生殖器）一律不動。這一段只寫身體感覺與她的記錄，不另外寫場景。
- 她每做一步先說明那一步的名字與要花的時間，做完把一顆薄荷糖放在主角的掌心；語氣始終溫和，主角每一次想開口，她就說「我知道，再三個呼吸」。沒有任何一方流血，沒有針頭的描寫；描寫的重點是流程、她的聲音與點滴瓶上的勾。主動權照 3.5 節被迫 −35。
- `bridge` +5 沿用 `df_lab_sanatorium` 第一段「讓她照她的勾調」的結果，這條線不另外加。
- **關於這個身體變化**：它寫進主角的 `look.body`（[DATA](../systems/DATA.md) 第 8 節；欄位與可選值照 [CHARACTER](../systems/CHARACTER.md) 1.2 節），只是蜜腺轉換療程的**一次性**版本：逐級改「大小」或「類型」，慢、要長合。**完整的 TS 系統在 roadmap（[PLAN](../plan/PLAN.md) 3.1 節）**，這裡不開 TS 服務、不改性別欄位、不拆裝生殖器。要改回來，走一般的蜜腺療程（[CRAFTING](../gear/CRAFTING.md) 第 8 節）。效果 `body_step` 引擎已有（EVENTS 2.4 節）。

**反派的下場**（只寫，不改蜜腺線的旗標）

- 她把這一晚記成「第 N 次復健」，下一次主角走進療養院，她仍叫主角「親愛的」，語氣沒有變。
- `vl_moretti_name` 是給母帶線的鉤子，**建議**（由使用者決定，這裡沒有改 QUESTS）：薇薇安的母帶讀到這個旗標時，可以多一句「姓名欄被擦掉的那一頁」。
- 這條線不會讓她提早倒台，也不給主角任何個人的好處；她的研究、`fc_nectar_end_*` 與抑制劑事業部的線都不動。

---

### 其他明顯的反派：建議，不寫內容

| 人物 | 建議 | 問題 |
|---|---|---|
| 黑泉騎士長瑪德蓮（女，白色重甲，私兵） | 可以。她是黑泉的打手，戰敗事件由她主導比霍爾自己出手合理，兩條不重複（霍爾是被擺放，她是主導）；標籤 `pc_unwilling`、`tendency:騎士`、`female_partner` | 她不在 NPCS 的名單裡（只在 QUESTS 出現），要先補一個條目或當成生成 NPC；這一版只留這一句 |
| 久我課長（46，男） | 不建議。他已經有 `ntr_kuga_`（脅迫的載體），再加一條主角的非自願線，兩條的主題會互相搶；久我玲也在同一條線上 | 若要寫，只寫「他握著主角的把柄」的非性內容 |
| 緋櫻正嗣、沈克、西奧、阿徹、約拿 | 不建議。男性且不是「明顯的反派」，是對手或載體 | — |
