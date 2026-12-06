# AUDIT-legacy-ids：暫定世界有、總包沒有的 id，進正式世界前的依賴與去留

> 工單：AUDIT-legacy-ids（資料代理，2026-12-06）。**只稽核，不改程式與資料**；本檔是唯一產出。
> 背景：`dev/work/AUDIT-base-kinds.md` 4.4 節與 U4。對象是 `engine/data`（`CORE_PACK`）有、`tools/import/out/all.pack.json` 沒有的 id：npc 44、event 42、enemy 12、`df_generic`、`map_chute`、`lore_demo_*` 6，共 105 筆。
> 讀過：`dev/project.md`、`AUDIT-base-kinds.md`、`docs/systems/DATA.md`（1.1、6.2、12 節）、`docs/content/ENEMY_ROSTER.md`（永晝園的住客）、`docs/content/EVENTS_CITY.md`（渡口攤子）、`docs/systems/{EVENTS,CHARACTER,DOWNTIME,ENEMIES}.md` 相關節、`tools/import/events.py`、`tools/import/legacy_copy.py`。
> 工作樹有別人未提交的改動（`tools/import/quests.py`、`lib/q_lang.py`、`dev/work/M7-small-11.md`），與本稿無關。

## 0. 先看結論

> **使用者裁決（2026-12-06）：總包沒有的暫定 id 原則上全部放進正式世界，不要漏。**本稿以此為目標；下面每一組都寫了怎麼放（轉換器補轉、legacy_copy 搬、或合併換引用）。**只有 2 組不照搬**，原因見 0.1。以下舊的「可以丟」「不要」字樣，一律以 0.1 為準。

### 0.1 不能或不必照搬的（只有這兩組）

| 組 | 為什麼不搬 | 怎麼處理 |
|---|---|---|
| `map_chute` | 總包已有同一個東西、只是改了 id：`map_ar_chute`（special_map）與 `ar_chute`（area，`map: map_ar_chute`）。照搬會出現兩張垃圾滑道的版面 | **合併**：以 `map_ar_chute` 為準；引用 `map_chute` 的只有 `engine/tests/features/M6-areas.test.ts`（86、122 行）與 engine/data 的註解，測試繼續用 CORE_PACK 裡的 `map_chute`，不用改 |
| `lore_demo_*` 6 | 純粹是示範夾具（`engine/data/index.ts` 577 行：「六筆示範條目，只示範每一種注入方式與變體」），沒有任何東西引用；總包 `lore_entry` 247 筆是正式條目 | 與總包不衝突，**要搬也可以**用 legacy_copy 原樣搬（題 Q6 請使用者定）；預設不搬 |

其餘 103 筆全部放進去（方式見第 1、2 節）。

- **105 筆裡，`map_chute`（總包已有 `map_ar_chute`）和 `lore_demo_*` 6（示範夾具）不照搬；其餘 98 筆全放進去**（它們都有引擎或設計書的依賴）。
- **最要緊的是 npc 的 41 個流竄 AI 殼（`npc_hearthside` 等）。** 設計書 DATA 1.1 節明講流竄 AI 同時是 `rogue_ai`（`ai_<產品>`）和具名 NPC（`npc_<產品>`），引擎靠 `ai_` 換成 `npc_` 去找好感、cast 與任務線。總包有 41 個 `rogue_ai`、沒有任何一個對應的 `npc_`，所以正式世界裡流竄 AI 抽不到人（見 1.1）。這是**總包漏轉**，不是改 id。
- **多數是「設計書有，轉換器沒收」**：`nt_colony_stall`（設計書有完整一節，轉換器因觸發點格式讀不懂而擱置）、`npc_crow`／`npc_shirayuri`（DATA 12 節 NPC 表有列）、流竄 AI 殼（DATA 1.1 節表）。這些補轉換器就好，不必動設計書。
- **另一批是「設計書只描述機制或清單、內容在引擎資料裡」**：`ev_bw_*` 36（CHARACTER 1.4、DATA 1805 行）、`ev_shop_*` 5（DOWNTIME 702 行）、`en_ev_*` 12（ENEMY_ROSTER 4752 行、DATA 6.2 節）。建議用 legacy_copy 搬、標暫定。
- **實測**：把 44 npc、42 event、12 enemy、`df_generic` 全部併進總包（scratchpad `merged.pack.json`），`check-pack --mode base` **0 錯，警告數 234 與原總包相同**（沒有新增）。所以搬沒有載入風險。
- **要使用者決定**：5 題，見第 3 節。

## 1. 逐組表

引用位置縮寫：`src` = `engine/src`；`rules` = `engine/data/rules`；`tests` = `engine/tests`；`ui` = `ui/src`、`ui/tests`。

**所有組共通的查證結果**：`engine/data/rules`、`ui/src`、`ui/tests` 對這 105 個 id **零引用**（grep 全字串；唯一的 `ui` 相關是示範包用的 `ar_chute`，它在總包有，見 `map_chute`）。引擎沒有靠字首拼出這些 id 的程式（查過 `ev_bw_`、`en_ev_`、`ev_shop_`、`lore_demo`）。**舊測試用的是 `CORE_PACK`（engine/data），不受總包影響**，所以（c）的意思就是「留在 engine/data」。

| id 或組 | 誰引用 | 設計書有沒有 | 建議 | 理由 |
|---|---|---|---|---|
| **npc 流竄 AI 殼 41 個**：`npc_absolve`、`abstain`、`atelier`、`avatar`、`cling`、`comply`、`contour`、`curio`、`dose`、`fanworks`、`fluid`、`hearthside`、`homemaker`、`lens`、`lounge`、`mentor`、`morph`、`murmur`、`oath`、`outlaw`、`paladin`、`persona`、`purify`、`reach`、`rival`、`roam`、`sentinel`、`servo`、`signet`、`sovereign`、`spotlight`、`tether`、`threshold`、`treat`、`triage`、`unison`、`unit`、`veteran`、`wildcard`、`zenith` | src：`features/npcs/index.ts` 470～474 行（`topTagPool`：`ai_<x>` → `npc_<x>`，`npcOf` 查不到就略過）與 572 行（`questOfNpc`：流竄 AI 的任務線）；`features/colony/model.ts` 58 行（`MIDDLEMEN_IDS` 五位中間人）；12 個 `en_ev_*` 的 `fragment.source` 指向其中 7 個；`tools/import/events.py` 349 行（從 DATA.md 讀名字）；tests 多支（`M6-evergleam`、`M7-engine-*` 等，用 CORE_PACK） | **有**：DATA 1.1 節流竄 AI 表（42 列，id、名字、原本的產品）；同節寫明「`rogue_ai` 的 id 是 `ai_<產品>`，好感、登場（cast）、`$a` 用的是 `npc_` 那一個」（IMP-26A IM6、adr/0056）。總包 `rogue_ai` 41 個、`npc_` 對應 0 個 → **漏轉** | **(a) 補轉換器** | 引擎的對應是寫死的：沒有 `npc_<x>`，cast 的 `top_tag` 抽不到、好感沒有地方記、`quest.start.rogue` 的任務線找不到起點人、永晝園碎片的 `source` 指向不存在的人。資料只要 `id`、`name`、`rogue_ai: true`、`product` 四欄（和暫定資料一樣；欄位表 `schemas/npc.json` 601、608 行有這兩欄）。轉換器在 `tools/import/` 讀 DATA.md 1.1 節的表即可，`events.py::ai_id` 已經有現成的剖析。不用 legacy_copy，因為設計書本來就是來源。 |
| `npc_endless`（夜后） | src：`colony/model.ts` 58 行 `MIDDLEMEN_IDS`；tests 2 支；`tools/import/events.py` 349、363 行（當表的結束行） | **半有**：DATA 1.1 節表有（第 42 列）；NPCS 8.2 節夜后是五位中間人之一；但 LURE_EVENTS 的 `rogue_ai` 表只有 41 列，沒有夜后，所以總包沒有 `ai_endless` | **(a) 補轉換器**，和另外 41 個同法（不建 `ai_endless`；題 Q1 已照全放原則定案） | 其他 41 個殼的建議是 (a)；夜后是唯一「有 npc 表列、沒有 rogue_ai 列」的。進了只多一個沒人抽得到的 npc（它不是蠱惑的 AI，是中間人，NPCS 8.4 節寫「M6 不做」）。 |
| `npc_crow`（老鴉）、`npc_shirayuri`（白百合） | tests：`npc_crow` 10 處；docs：QUESTS 535、6199 行的 `involves.people`；`dev/work` 1 處 | **有**：DATA 12 節 NPC 表（`npc_crow`、`npc_shirayuri`，來源 QUESTS，✓）；QUESTS 的任務引用它們 | **(a) 補轉換器** | 任務（IMP-38）轉進來時，`involves.people` 會指到查不到的 npc，引用檢查會擋。DATA 表就是來源，漏轉。暫定資料只有 `id`、`name`、`note`。 |
| `nt_colony_stall`（渡口攤子） | src：`colony/model.ts` 觸發點 `colony_stall`、`ferry.ts`（攤子標記站上去發觸發點，問有沒有事件回應）；tests 3 支（`M6-wall-colony`）；dev/work 10 處 | **有**：`EVENTS_CITY.md` 2380 行「攤子上的東西（`nt_colony_stall`）」整節；CYBERSPACE 8.6 節；DATA 2536 行 | **(a) 補轉換器（或改文字）** | 擱置原因在 `out/event.unresolved.json`：「設計書沒有寫觸發點」（`colony_stall`（渡口的攤子，…；範圍 rogue_ai）那行格式讀不懂）、`triggers` 空、選項裡「先問牠要什麼」的 `deep:knows_price` 旗標。轉出來要 `scope: net`、`triggers: [colony_stall]`、`where` 範圍 rogue_ai。不補，渡口的攤子站上去沒有事件，渡口缺了功能。 |
| `ev_shop_bar_tab`、`ev_shop_clinic_inspect`、`ev_shop_doll_return`、`ev_shop_relay_drop`、`ev_shop_workshop_order`（店面事件 5） | tests：`M7-economy-gaps.test.ts` 510～536 行（直接讀 `world/events.json`，不走總包）；觸發點 `shop_trouble`（EVENTS 3.1 節、DOWNTIME 702 行） | **半有**：設計書只寫機制與「M7-economy-gaps 補了五件（`engine/data/world/events.json`），每種店一件、三個選項、至少一個不擲骰」，沒有逐件的內容節；`docs/content` 沒有 | **(a) legacy_copy**，標暫定 | 大失敗那一週的店面事件，沒有這五件就只有帳單、沒有事件（功能不壞，但缺一塊）。內容是代理依機制寫的暫定稿，設計書沒有對應的小節可轉；又不是舊測試專用（是正式機制）。題 Q2。 |
| `ev_bw_*` 36（身體療程：`bust_*`、`face_*`、`finger_*`、`foot_*`、`hand_*`、`hip_*`、`organs_*`、`thigh_*`、`waist_*` 與 `day_1_3`…`day_22_35` 六段） | src：`features/bodywork`（`body_change`、`bodywork_day` 觸發點，`BODY_CHANGE_POINT` 等）靠 `where` 查事件，**不指名這些 id**；tests 沒有直接引用 | **半有**：CHARACTER 1.4 節（173 行）、EVENTS 415～416、448 行、DATA 1805 行寫了機制、範圍 `bodywork`、機率、每欄寫兩筆（up、down）、「內容另寫」；`engine/data/index.ts` 596 行：「`ev_bw_` 開頭 36 筆是這個專案自己寫的短句」 | **(a) legacy_copy**，標暫定 | 設計書要求每欄有事件，總包的事件沒有任何一件聽 `body_change`／`bodywork_day`（實測 0 件）。療程會跑，但玩家看不到身體的感覺。句子是暫定短句（`PROVISIONAL_M7_TS`）、設計書 CHARACTER 1.4 節寫「句子與機率都暫定，等潤色」，搬時標暫定即可。 |
| `en_ev_*` 12（永晝園的住客：`blanket`、`steward`、`spot`、`mic`、`concierge`、`shawl`、`coach`、`hem`、`ious`、`eyelet`、`cloak`、`breath`） | src：`features/evergleam/foes.ts` 36～52 行（`fragmentsAll` 只認有 `fragment` 欄的敵人）；tests 約 240 處（`M6-evergleam*`、`M6-net-enemies` 等，用 CORE_PACK）；`tools/import/tests/test_schema_refs.py` | **有清單、沒有小標**：ENEMY_ROSTER 4752 行逐個列了 id 與名字（「十二個，M6-data-rules 先放的碎片，品名都是暫定」）；DATA 6.2 節給 5 筆完整的格式與數字；IMP-12 記「12 個 `en_ev_*` 在文件只是清單、沒有小標，未轉」 | **(a) legacy_copy**，標暫定 | 總包 234 個敵人**沒有任何一個有 `fragment` 欄**，所以永晝園的 `fragmentsAll` 回空，園區與前庭抽不到怪、原點首領（接待員）也沒有。12 個的 `fragment.tag`（溺愛、恩與債、暴露、窺視、聲音、御姐、妹系）在總包 `tendency_tag` 都有同名項，`loot` 的物品 id 全在總包 `item`，載入無斷引用。設計書自己寫「約五十種仍是預定」，12 個是現有最小骨架。**依賴上一列的 npc 殼**（`fragment.source` 指 `npc_hearthside` 等）。 |
| `df_generic`（通用戰敗） | src：`features/defeat/choose.ts` 11、61 行：選事件的最後一段是「通用的那一件（標 `default: true`）」；tests 約 65 處、19 支；schemas 的範例字 | **有**：ENEMIES 6 節「在那之前所有敵人走一筆通用的 `df_generic`，沒有損失」；DATA 記 `default` 欄；總包 64 筆戰敗事件**沒有一筆 `default: true`**（也不是設計書 29 種之一） | **(a) 進正式世界** | 骨架型功能：總包 64 筆是按勢力與種類的，選不到時引擎要有一筆通用的墊底，否則 `chooseEntry` 回 undefined、戰敗流程沒東西可走（`flow.ts` 207 行有 `'你輸了。'` 的硬字當最後防線，但不是事件）。只要一筆、`versions.default.text` 一句、`effects: []`。設計書「M2 之後」這一句已經過期（29 種已寫），但墊底的需求還在。題 Q3。 |
| `map_chute` | tests：`M6-areas.test.ts` 86、122 行；`engine/data/index.ts` 537 行（註解）；schemas `area.json` 的範例字；docs：LAYOUTS 6565 行說明「照引擎暫定資料畫成正式版面」 | **有，換了 id**：總包有 `map_ar_chute`（special_map）與 `ar_chute`（area，`map: map_ar_chute`），設計書 SITES 15 節、LAYOUTS 的正式版面 | **(b) 合併**：以 `map_ar_chute` 為準，不搬（引用 `map_chute` 的只有測試，留在 engine/data） | 正式世界已經有垃圾滑道的版面與區域；`ui` 示範用的是 `ar_chute`，查得到。不需要動任何引用，只要不把 `map_chute` 帶進去。 |
| `lore_demo_ave42`、`lore_demo_bridge`、`lore_demo_city`、`lore_demo_innersea`、`lore_demo_rustbelt`、`lore_demo_vehicles` | `engine/data/world/lore_entries.json`；tests 沒有直接引用；dev/work 1 處（IMP-11 記不是區引用） | **沒有**對應：`engine/data/index.ts` 577 行：「六筆示範條目……只示範每一種注入方式與變體」；總包 `lore_entry` 247 筆是正式的 | **(c) 預設不搬；使用者要的話用 legacy_copy 原樣搬（題 Q6）** | 是示範用的假條目，總包 247 筆已經取代；沒有任何地方引用。 |

### 1.1 流竄 AI 殼為什麼是 (a)（程式依據）

`features/npcs/index.ts` 470～474 行：

- 迴圈走 `rogue_ai` 內容，把 `ai_<x>` 換成 `npc_<x>`，`npcOf(k, state, npc)` 查不到就 `continue`。
- 結果：總包有 41 個 `rogue_ai`、0 個對應的 `npc_`，`topTagPool` 永遠回空陣列，cast 的 `pick.top_tag`（EVENTS 2.1 節）抽不到人。

另外：

- `questOfNpc`（572 行）也用同一個 `npc_` ↔ `ai_` 對應。
- 永晝園碎片的 `source` 是 `npc_*`（`foes.ts` 52 行 `sourceAllowed`，查內容篩選）。

DATA 1.1 節 237 行是這個設計的原文：「好感、登場（`cast`）、`$a` 換成的是 `npc_` 那一個」。所以這不是可選的。

### 1.2 附帶發現（不在清單內，列出供總指揮派單）

1. **`MIDDLEMEN_IDS` 對不上總包**。`features/colony/model.ts` 58 行寫死 `['npc_sovereign', 'npc_lens', 'npc_morph', 'npc_persona', 'npc_endless']`，但 `isMiddleman`（`ferry.ts` 47 行）拿來比的是 **`rogue_ai` 的 id**，總包裡是 `ai_sovereign` 等，**一個都比不中**。現在靠名字後備（`MIDDLEMEN_NAMES`：陛下、@all_eyes、還沒好、Ａ子、夜后）撐住：總包的 `ai_sovereign`、`ai_lens`、`ai_morph`、`ai_persona` 名字正是這四個，所以四位仍會被排除；夜后因為總包沒有 `ai_endless`，沒有東西要排除。功能上沒壞，但 id 清單是死的、與 DATA 1.1 節「`rogue_ai` 用 `ai_`」不一致。小單：改成 `ai_*`（引擎改動，歸 cpp-feature）。
2. **`npc_xiaochu`** 出現在 QUESTS.md，但暫定資料和總包**兩邊都沒有**（DATA 12 節 NPC 表也沒列？沒有逐列確認，只確認總包 npc 查不到、不在本單 105 筆內）。任務（IMP-38）轉進來時會斷引用；另外 `npc_desc`、`npc_here`、`npc_life` 是文中的占位字，不是 id。
3. **`LURE_EVENTS.md` 出現 `npc_hearthside`**，轉換器靠 DATA.md 表轉成 `ai_hearthside`，這一條沒問題，只是再次說明表是來源。

## 2. 建議的做法（排序）

1. **轉換器補轉**（設計書就是來源，不用動設計書）：
   - DATA 1.1 節流竄 AI 表 → npc 42（含 `npc_endless`）；欄位 `id`、`name`、`rogue_ai: true`、`product`。
   - DATA 12 節 NPC 表的 `npc_crow`、`npc_shirayuri` 兩列。
   - `nt_colony_stall`：修 `events.py` 讀 `colony_stall`（範圍 rogue_ai）那一行的觸發點，或把設計書那行改成轉換器讀得懂的寫法（改文字比較小）。
2. **legacy_copy 擴充**（`tools/import/legacy_copy.py` 現在整種類原樣複製，這幾種總包已經有、只缺幾筆，需要「只補指定 id」）：
   - event：`ev_bw_*` 36（來源 `world/bodywork_events.json`）＋ `ev_shop_*` 5（`world/events.json`）。
   - enemy：`en_ev_*` 12。
   - defeat_event：`df_generic`。
   - 出處欄各填：`ev_bw_*`：CHARACTER 1.4 節、DATA 1805 行（暫定）；`ev_shop_*`：DOWNTIME 702 行、EVENTS 693 行（暫定）；`en_ev_*`：ENEMY_ROSTER「永晝園的住客」、DATA 6.2 節（暫定）；`df_generic`：ENEMIES 6 節（暫定）。
3. **不照搬**（見 0.1）：`map_chute`（合併到 `map_ar_chute`）、`lore_demo_*` 6（Q6）。
   - 另外：`npc_endless` 併入第 1 項，轉換器同法轉。
4. 暫定資料的這 105 筆之後**不要再改**（與 AUDIT-base-kinds 4.4 第 4 點相同：改了不會反映到總包）。

## 3. 要使用者決定的題

（照「全部放進去」的裁決，Q1 已不是去留題，只剩做法；真正還要決定的是 Q6。）

**Q1. `npc_endless`（夜后）要不要進**
- 背景：DATA 1.1 節表有 42 列，夜后是第 42 列；LURE_EVENTS 的 `rogue_ai` 表只有 41 列（夜后不是蠱惑的 AI，是五位中間人之一）。NPCS 8.4 節寫夜后「M6 不做」。引擎只在 `MIDDLEMEN_IDS` 提到它。
- 選項：(1) 進 npc（和另外 41 個一致、設計書有列），不建 `ai_endless`；(2) 不進（只轉有 `rogue_ai` 的 41 個）。
- 建議：(1)，且已照使用者「全放」的裁決定案。設計書表上有，進了沒有副作用（沒有 `ai_endless`，不會被抽到）；等「更深的地方」做的時候不用再補。

**Q2. 店面事件 5 與身體療程事件 36 怎麼進**
- 背景：兩批都是「設計書描述機制、內容是資料代理寫的暫定短句」，設計書沒有逐件的小節。
- 選項：(1) legacy_copy 原樣搬、標暫定；(2) 先由文件代理在 `docs/content`（EVENTS_CITY 或 CHARACTER）補成逐件的設計，再由轉換器轉；(3) 不進，等潤色。
- 建議：(1)。依 project.md「原文沒有的玩家可見文字，只寫個大概，交給玩家的 AI 潤色」與「不補設計書沒寫的」，先搬；(2) 之後有空再補。不進（3）的後果是療程與店面大失敗沒有事件，功能看起來是空的。

**Q3. `df_generic` 和永晝園 12 個住客要不要進**
- 背景：`df_generic` 是戰敗選擇的最後墊底（`default: true`），總包沒有任何一筆標 `default`。永晝園 12 個是現有唯一帶 `fragment` 的敵人；設計書說約五十種仍是預定。
- 選項：(1) 都進（暫定）；(2) 只進 `df_generic`，永晝園等五十種寫好一起進；(3) 都不進。
- 建議：(1)。兩者都是功能骨架：沒有 `df_generic` 戰敗選不到事件；沒有 12 個碎片永晝園是空的。12 個的數字是暫定值，平衡時再調。

**Q4. 引擎的 `MIDDLEMEN_IDS` 要不要改成 `ai_*`**
- 背景：1.2 節第 1 點。名字後備讓它現在不壞。
- 選項：(1) 改引擎的清單成 `ai_sovereign` 等（小單）；(2) 不動，靠名字。
- 建議：(1)，順手；也可以讓 `isMiddleman` 只看名字，刪掉 id 清單。屬引擎改動，歸 cpp-feature，總指揮決定（project.md「改引擎、改內容由總指揮決定」）。

**Q6. `lore_demo_*` 6 筆示範條目要不要也搬**
- 背景：純示範夾具，無引用，與總包 247 筆不衝突。
- 選項：(1) 不搬（留在 engine/data 給測試）；(2) 用 legacy_copy 搬（標示範）。
- 建議：(1)。正式世界放「示範用」的條目會被玩家在世界書裡看到；使用者若要「一個不漏」再選 (2)，沒有技術障礙。

**Q5. `npc_xiaochu` 要不要補**
- 背景：QUESTS.md 提到，暫定資料與總包都沒有；任務轉進來會斷引用。
- 選項：(1) 先由 IMP-38 轉任務時一起列出（它會在引用檢查報出）；(2) 現在查 NPCS 設計書有沒有，有就補轉換器，沒有就改任務文字。
- 建議：(1)，IMP-38 時處理；現在只先列出。

## 4. 做過什麼（可重跑）

scratchpad：`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/`

| 檔 | 用途 |
|---|---|
| `dump/d.ts`、`dump/d.mjs`、`dump/core.json` | 用 esbuild 把 `engine/data` 的 `CORE_PACK` 倒成 JSON（讓 python 比 id） |
| `missing.json` | 105 筆缺的 id（依種類） |
| `ids.txt`、`refs.json` | 全 repo 對這 105 個 id 的字串引用（排除 node_modules、out） |
| `merged.pack.json`、`merged.report.json`、`base.report.json` | 把缺的 id 併進總包後的 `check-pack --mode base`：0 錯、警告數 234（與原總包相同） |

件數：npc 109 筆（總包 80，缺 44）、event 51 筆（缺 42）、enemy 170 筆（缺 12）、defeat_event 1（缺 1）、special_map 4（缺 1）、lore_entry 6（缺 6）。事件 42 筆 = `ev_bw_*` 36 + `ev_shop_*` 5 + `nt_colony_stall` 1。npc 44 筆 = 流竄 AI 殼 42（含 `npc_endless`）+ `npc_crow`、`npc_shirayuri`。

## 總指揮審定（2026-12-06）

使用者原話：「id 只要有規則我就不在意，功能正常就好」。各題照「功能正常」為準：
- Q1：`npc_endless` 進，不建 `ai_endless`。
- Q2：`ev_shop_*`、`ev_bw_*` 先用 legacy_copy 搬，標暫定，讓療程通知有東西。
- Q3：`df_generic` 和永晝園 12 個住客（`en_ev_*`）都進。
- Q4：`MIDDLEMEN_IDS` 由總指揮直接修，`ai_*` 和 `npc_*` 兩種都認，測試已補。
- Q5：`npc_xiaochu` 交給 IMP-38，轉任務時處理。
- Q6：`lore_demo_*` 不搬，純示範夾具，沒有任何地方引用。
- `map_chute`：照建議，以總包的 `map_ar_chute` 為準。
- 開 IMP-42 做轉換與搬運。
