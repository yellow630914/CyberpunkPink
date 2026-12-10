# 0dn：第一週 ④ 沒有甲板的出身由導師帶潛（netfight 的 escort，借來的位置只在這一場），沒有橋的在旁邊看；地下層 ③ 用條件 has_deck

- 交給：cpp-architect（本單自己實作：核心的入場查詢、quest、deck、schema、轉換器與設計書一起改；總指揮 2026-12-10 派工）
- 狀態：做完（2026-12-10），待總指揮驗收與重建正式包
- 使用者裁決（2026-12-10，照總指揮建議）：`org_week1` ④「第一場內海的仗」沒有甲板的出身（歡場、企業、流浪）由導師帶潛，「借來的位置只在這一場算有甲板」；`org_under` ③ 同樣判斷有沒有甲板（docs/log/DECISIONS.md 2026-12-10 那一筆）。追加（同日，照本單第五節原本的建議）：④ 改成兩個選項，有橋的「下去打」沿用帶潛，沒有橋的「在旁邊看中間人打」直接成功（第八節）。
- 目標：
  1. 資料語法：任務點的 `netfight` 可以寫 `escort`（帶的人、借來的位置的等級、防火牆、構裝），沒有甲板的主角由帶的人帶潛這一場；開戰那一則寫誰帶。
  2. 引擎：入場規則放在核心的查詢（`battleEntrants` 的 `opts.escort`），借來的位置寫進開戰設定的 `origin.ext.escort`，甲板的功能在單位就位時裝上；不改核心的開戰（`startBattle`）。角色身上的甲板不動。
  3. 條件 `has_deck`（自己的、租的、借的都算），讓 `org_under` ③「跟她下去」能分支。
  4. 設計書 QUESTS.md：`org_week1` ④ 寫帶潛、`org_under` ③ 寫 `` `has_deck` ``；轉換器讀得出來。
  5. 追加：`org_week1` ④ 分成「下去打」（`has_bridge`，接 ④a 的內海戰鬥與帶潛）與「在旁邊看中間人打」（沒有橋，直接成功）。
- 規格出處：CYBERSPACE 2.3 節（「被帶潛：借用對方的構裝槽。用在護送委託人、帶沒有甲板的隊友」「任務開的內海戰鬥」「沒有橋的人進不來」）；DATA 14.4 節 `netfight` 列、14.5 節條件表；EVENTS 2.2 節「角色」列；QUESTS `org_week1`、`org_under`；dev/adr/0097（0dk）、dev/adr/0099（本單）。
- 可以改的路徑：`engine/src/core/battle/entry.ts`、`engine/src/core/types/battle.ts`（說明）、`engine/src/features/quest/{nodes,run,check}.ts`、`engine/src/features/deck/{escort,index}.ts`、`engine/data/schemas/quest.json`、`engine/data/schemas/params/`（`condition/has_deck.json`、`index.ts`）、`engine/tests/features/0dn-week1-escort-dive.test.ts`、`engine/tests/features/M6-quest-check.whitebox.test.ts`（允許的鍵多一個 `escort`）、`tools/import/{quests.py,lib/q_node.py,lib/q_lang.py,tests/test_0dn.py}`、`docs/content/QUESTS.md`（只改需要的行）、`docs/systems/{CYBERSPACE,DATA,EVENTS}.md`（只加字、標暫定）、`dev/work/`、`dev/adr/`。
- 不可以做的事：改 `ui/src/stores/engine.ts`（0dl）、`engine/data/prompts`、`engine/src/shell/ai`（0cv）、`engine/packs/base/pack.json`、`tools/import/out/`（正式重建由總指揮做）、`dev/invariants.md`、DECISIONS、待修清單；讓核心的開戰自己過濾我方；為了內容或年齡的理由處理玩家匯入的東西。不變式寫「(待編號)」。
- 驗收測試：`engine/tests/features/0dn-week1-escort-dive.test.ts`（引擎）、`tools/import/tests/test_0dn.py`（轉換器）。正式包與正式世界的幾條在正式包重建前跳過，可以用 `CPP_0DN_PACK=<包>` 指到建在 scratchpad 的包先跑。
- 完成時回報：改了哪些檔、測試結果、QUESTS.md 的行數變化、要總指揮做的事、請測試 session 重驗的點。

## 一、查證

- 0dk 之後，任務的 `netfight` 只帶 `battleEntrants(k, state, state.party, 'net').in`。歡場、企業、流浪出身起始沒有甲板（CYBERSPACE 2.3 節潛艙店那一段：「是設計，不改出身」），單人時 `org_week1` ④ 灰掉「你沒有甲板，不能在內海戰鬥。」。
- 現有的帶潛（`actor.ext.deck.lend = { to, ids }`，`deck_rule.carry_slots` 預設 2）要帶的人**在隊上、有甲板**。第一週的導師是第一個中間人（不是隊員）；起始夥伴 `npc_amber`、`npc_penny`、`npc_mashiro`、`npc_ray`、`npc_zero` 都沒有甲板。所以要一種「這一場的帶潛」，不經角色身上的甲板。
- 出身的中間人：`$pc.fixer_npc`（creation 的 `origin.ts` 替主角答導演的 `director.role`；歡場 `fx_monroe` → `npc_monroe`）。
- 第一週的任務點沒有先後（`availability` 不看前一點），⑥ 完成整條線；④ 灰掉不會卡住線，只是少一點。
- **沒有橋**：（更正，測試 session N2、使用者 2026-12-10 裁決維持現狀）歡場、企業、流浪的建議配置其實**有橋**：出身的 `suggested` 沒寫 `bridge`，建角補預設的橋參數，所以照建議建角走「下去打」、由中間人帶潛。只有建角明寫不要橋（`bridge: null`）的主角沒有橋，0dk 的第一條規則照舊擋（「你沒有橋，不能在內海戰鬥。」）；帶潛借的是構裝槽，不是橋（CYBERSPACE 2.3 節「沒有橋的人進不來」）。追加的做法見第八節。

## 二、做法

### 資料（`netfight.escort`；schema `engine/data/schemas/quest.json` 的 `$defs.escort`）

```json
"netfight": {
  "foes": [{ "en": "en_lace_white_lamp", "n": 1 }, { "en": "en_lace_pink_maid", "n": 1 }],
  "escort": { "by": "$pc.fixer_npc", "grade": 1, "firewall": 10, "constructs": ["cs_starter_pistol_1", "cs_support_window_1"] }
}
```

| 欄位 | 內容 |
|---|---|
| `by` | 帶的人：`$pc.<屬性>`（開戰時換成那個人；換不到時帶潛不成立，照 0dk 灰掉）或 NPC 的 id。給玩家看的名字：角色名 → NPC 內容名 → id |
| `grade` | 借來的位置的等級 1～5，預設 1 |
| `firewall` | 防火牆，0 以上的整數，預設 10 |
| `constructs` | 1～8 個構裝的 id，照槽的順序。快駭類（`hack`）與構裝體（`body`）是載入錯誤；件數照 `carry_slots` 由 deck 在開戰時截（尺寸加總超過的後面不裝） |

載入檢查（`quest/check.ts` 的 `escortProblems`）：鍵只收這四個；`by` 格式；`$` 開頭只收 `$pc.<屬性>`；NPC 查得到；`grade`、`firewall`、`constructs` 範圍；構裝查得到、不是快駭類與構裝體。`combat` 不收 `escort`。

### 核心（`engine/src/core/battle/entry.ts`，L5）

| 介面 | 說明 |
|---|---|
| `battleEntrants(k, state, ids, modeId, opts?)` | `opts.escort`：被帶的人。缺的只是戰場的 `entry`（甲板）時照樣上場，回傳多一欄 `escorted`（照 `in` 的順序）；明寫沒有橋的照舊在 `out`。沒給 `opts.escort` 時回傳和 0dk 一樣 |
| `ESCORT_EXT` | `'escort'`：`BattleOrigin.ext` 裡帶潛那一筆的鍵 |
| `BattleEscort` | `{ by: string; to: ActorId[]; grade: number; firewall: number; constructs: string[] }` |
| `battleEscortOf(origin)` | 讀 `origin.ext.escort`；`to` 空、`grade` 不是 1～5 的整數、`firewall` 不是 0 以上的整數都回 `null` |

`battleEntryBlock` 不看帶潛，輸出不變。

### quest（`features/quest/nodes.ts`、`run.ts`）

- `escortOf(k, state, raw)`：讀 `raw.netfight.escort`，換 `by`（`$pc.<屬性>` 用 `pcIds`）、補預設；換不到是 `null`。
- `escortEntryOpts(state, escort)`：有 escort 時 `{ escort: [state.pc] }`（只帶主角）。
- `playBlock(k, state, kind, raw?)`：`netfight` 帶 escort 的入場選項問 `battleEntrants`；「這裡」、視窗、選項接的 `netfight` 都傳 raw。
- `fightLaunch`：`escorted` 不是空的時，開戰設定的 `origin.ext.escort` 寫 `BattleEscort`（`to` 是 `escorted`）；`launchDraft` 在「留在外面」那幾句之前接「{帶的人}帶{你}潛，借來的構裝槽只在這一場算數。」。

### deck（`features/deck/escort.ts`，新）

- `unit.ready`（優先序 -11，在 deck 自己的 -10 之前）：被帶的人（`escort.to` 裡、我方、有角色、在內海、單位還沒有 `ext.deck`、`deckOf(...).has` 是 false）拿到：武器構裝變成武器（`constructWeapon`）、防護構裝的防護取最好的一件加進護甲、`unit.ext.deck = { grade, firewall, slots: [], constructs }`（RAM 那一池、快駭的防火牆照有甲板算）。角色與狀態不動。
- 條件 `has_deck`（`ctx.actor ?? state.pc`，`deckOf(...).has`）：自己的、租的、別人借的都算；一場的帶潛不算（只在戰鬥的單位上）。參數表 `engine/data/schemas/params/condition/has_deck.json`。

### 轉換器（`tools/import/`）

- 設計書寫法：任務點底下一行「帶潛：…」，帶的人寫反引號的 `$pc.<屬性>` 或 `npc_…`，構裝寫反引號的 `cs_…`（照順序、去重）；「I 級」「防火牆 10」選填。只收在 `netfight` 的點，寫在別的點是 `node-shape`；帶的人或構裝讀不出來是 `field-mismatch`（不擋）。
- `` `has_deck` `` 是沒有參數的條件（`q_lang._BARE_KINDS`），選項括號裡寫就轉 `requires: { has_deck: true }`。
- 追加：沒有參數的條件種類前面寫「有」「沒有」（「沒有 `` `has_bridge` ``」）是那個條件成立、不成立（`{ has_bridge: false }`，引擎轉成 `not`）；以前這種寫法會被讀成旗標 `flags_none`。別的反引號照舊是旗標；設計書以前沒有這種寫法，別的線轉出來不變。

### 設計書（`docs/content/QUESTS.md`）

| 行（改後） | 改了什麼 |
|---|---|
| 470 | `org_under` ③ 選項「跟她下去（`has_deck`）」（同一行改字） |
| 493 | `org_under` 備註接一句 `has_deck`（同一行） |
| 528～534 | `org_week1` ④ 改成 `choice`：標題那一行 kind 改字；本文接「有橋的話你下去打……你在旁邊看。」；**新增** 3 行「選項：」「下去打（`has_bridge`）」「在旁邊看中間人打（沒有 `has_bridge`）……」；**新增** ④a 的標題行（533）與本文（534，原本 ④ 的本文改寫，含「沒有甲板的話，中間人帶你潛……」） |
| 535 | ④a 的「戰鬥：」（原本 ④ 的那一行，內容不變） |
| 536 | **新增**「帶潛：第一個中間人（`$pc.fixer_npc`）……只在這一場算有甲板。」 |
| 537～538 | ④a 的「戰敗：」「成功：」（原本 ④ 的兩行，內容不變） |
| 552 | `org_week1` 備註接 ④ 帶潛與兩個選項的說明（同一行） |

全檔多 6 行（8466 → 8472 行）。和提交的版本比：原本第 530 行（④ 的「戰鬥：」）變成 535（+5）；原本第 531 行以後全部 +6（例：⑤ 從 533 到 539、第一週備註從 546 到 552）。世界書 `tools/import/lore/prose.json` 沒有指到 QUESTS.md 的 ref，不必跑 `lore_reref.py`。

## 三、結果

- 引擎驗收測試 `engine/tests/features/0dn-week1-escort-dive.test.ts` 29 條：核心 4、任務 7、載入檢查 3、deck 4、`has_deck` 3、④ 的形狀 3（追加）、正式包 3、正式世界 2。用現在的正式包：24 過、5 條跳過（正式包還沒有 ④a 的 `escort`，`describe.skipIf`）；用建到 scratchpad 的包（`CPP_0DN_PACK=<包>`，base 包換上轉換器轉出的 ④、④a 與 ③ 的條件）：29 條全過。
- 轉換器 `tools/import/tests/test_0dn.py` 10 條全過；`test_0da`、`test_0ay`、`test_0bt`、`test_0cg`、`test_0co`、`test_0cw`、`test_imp38`～`test_imp58`、`test_player_text` 都過（`test_world` 兩條數目不合是 `out/` 的區與街區數，和本單無關）。轉到 scratchpad：188 條線、0 條 hold，未解 689 條，和 `out/` 比沒有新的。
- 相關測試：quest（M6-quest*、0br～0cb、M7-chains-a*、M6-fix-quest-people）、deck（M3-deck*、M4-cyber-deck、B027）、內海戰鬥（M3-netcombat*、0ci-net-scale、0dd）、0dk、本單共 29 個檔 753 條（5 條跳過）全過；`M6-quest-check.whitebox` 一條訊息改成「netfight 只有 foes、defeat、region、grade、escort」。`tests/data` 的 schemas 與 M7-data-params 兩檔 186 條過；`tests/smoke` 37 個檔 460 條過；`npm run layers` 過；`npx tsc --noEmit` 的 `src/` 沒有錯；`python3 tools/docs/check.py` 0 個問題。
- scratchpad 的包跑 `npm run check-pack -- --mode base`：ok、0 個錯；警告 1017 條，和現在的正式包一條不差。

## 四、不變式（2918～2921）

1. 2918 任務點 `netfight` 寫了 `escort`：主角缺的只是甲板（有橋、`deck_grade` 不大於 0）而且 `by` 換得到時，主角照樣上場，開戰設定的 `origin.ext.escort` 是 `{ by: 名字, to: [主角], grade, firewall, constructs }`，開戰那一拍寫「{帶的人}帶你潛，借來的構裝槽只在這一場算數。」；主角有甲板（自己的、租的、借的）、明寫沒有橋、`by` 換不到時照 0dk（不帶潛）。隊友照 0dk。`battleEntryBlock` 不看帶潛。——`tests/features/0dn-week1-escort-dive.test.ts`
2. 2919 開戰設定帶 `origin.ext.escort` 時，被帶的人（我方、在內海、沒有自己的甲板）的單位在就位時拿到借來的武器構裝、防護、`ext.deck`（等級、防火牆）與 RAM；件數照 `carry_slots`；快駭類與構裝體載入時擋。角色身上的甲板與狀態不動，戰後照舊沒有甲板。——同上
3. 2920 條件 `has_deck`：主角（或 `ctx.actor`）有自己的、租的或別人借的甲板時成立；一場的帶潛不算。任務的選項寫 `requires: { has_deck: true }` 時，沒有甲板看不到那個選項。——同上；轉換器 `tools/import/tests/test_0dn.py`
4. 2921 正式包的 `org_week1` ④ 是 `choice`，兩個選項互斥：「下去打」`requires: { has_bridge: true }` 設 `org_week1_pick_net`，接 ④a（`netfight`，`escort` 由 `$pc.fixer_npc` 帶，成功設 `org_week1_net`、歷練點 5）；「在旁邊看中間人打」`requires: { has_bridge: false }` 直接成功，設 `org_week1_net`、歷練點 5，不開戰。轉換器把「有／沒有 `` `<沒有參數的條件種類>` ``」讀成 `{ kind: true／false }`，不是旗標。——同上（④ 的形狀、正式包、正式世界）；`tools/import/tests/test_0dn.py`

## 五、要總指揮確認的讀法與後果

1. ~~沒有橋的主角照舊不能做 ④~~：已由追加解決（第八節）。沒有橋的主角在 ④ 只看得到「在旁邊看中間人打」，直接成功。
2. 只帶主角：隊上沒有甲板的隊友照 0dk 留在外面（例：起始夥伴同行時開戰那一則寫「{名字}沒有甲板，這一場留在外面。」）。要帶隊友的線再加欄位（例 `to`）。
3. `org_under` ③：沒有甲板時看不到「跟她下去」（選項的 `requires` 不成立就不列出來）。地下層出身起始有甲板，影響只在後來把甲板賣掉的存檔。0 號（`npc_zero`）沒有甲板，③a 時在隊上也會留在外面（0dk 的行為，不是本單改的）。
4. 帶的人寫第一個中間人（`$pc.fixer_npc`），不是起始夥伴：第一週每一點都是中間人給的事，起始夥伴沒有照出身換人的代號，也沒有甲板。

## 六、要總指揮做的事

1. 重建正式包（`python3 tools/import/build_all.py`）。重建後 `0dn-week1-escort-dive.test.ts` 的正式包與正式世界那 3 條會自己跑起來，要全過。
2. 不變式四條編號、寫進 `dev/invariants.md`；DECISIONS 記一筆（`netfight.escort`、`has_deck`、④ 分兩個選項與「有橋的主角只看得到下去打」的讀法、轉換器的「沒有 `` `kind` ``」）；待修清單 0dn 改成做完。

## 七、請測試 session 重驗的點

1. 歡場出身新開局，建角時選一座橋、不買甲板（或企業、流浪出身同樣做）：第一週 ④「第一場內海的仗」只看得到「下去打」，選了之後 ④a「第一場內海的仗：下去打」出現、不灰；開戰那一則寫「夢露帶你潛，借來的構裝槽只在這一場算數。」（企業、流浪是各自出身的中間人）；內海戰鬥裡主角手上有入門手槍、護甲多了客服窗的防護（2）、有 RAM；打完回到任務點照常結算；之後甲板畫面、`has_deck` 照舊是沒有甲板，潛艙店照舊要租。
2. 建角明寫不要橋（`bridge: null`；更正：照建議配置是有橋的）：第一週 ④ 只看得到「在旁邊看中間人打」，選了直接成功（歷練點 5），敘述是中間人邊打邊講感載與餘韻、閃斷、同步檔位、追蹤度、拔線；不開內海戰鬥、狀態沒有甲板與橋的變化；之後 ④a「下去打」不出現；⑤、⑥ 照常，⑥ 完成整條線。
3. 有甲板的主角（巢區、老港、櫻、地下層出身）：④ 只看得到「下去打」，④a 照自己的甲板上，開戰那一則沒有「帶你潛」。
4. 起始夥伴同行、主角沒有甲板：主角被帶上場，夥伴留在外面（開戰那一則寫他留在外面）。
5. `org_under` ③：主角沒有甲板（把甲板賣掉的存檔）時只看得到「守著身體」；有甲板（自己的或潛艙店租的）時兩個選項都在。
6. 後期 pleasure 存檔（`dev/reports/0s-saves/late-pleasure.json`）的其他 `netfight`（例 `fc_netvigil` 1）照 0dk 灰掉：沒寫 `escort` 的任務點行為不變。

## 八、追加：④ 分兩個選項（使用者 2026-12-10 裁決）

- **為什麼**：帶潛借的是構裝槽，不是橋；建角明寫不要橋的主角照 0dk 在 ④ 灰掉。使用者裁決給沒有橋的主角一個做法。（更正：原本寫「歡場、企業、流浪照建議配置是沒有橋」不對，照建議配置有橋；見第一節。）
- **寫法照設計書的慣例**（`org_under` ③／③a、`fc_nectar` 2c／2d）：④ 是 `choice`，選項設 `_pick_` 旗標，戰鬥寫成另一個條件是那個旗標的點 ④a。設計書沒有「選項底下接戰鬥」的寫法（轉換器的 `read_combat` 只讀任務點），所以不用選項直接帶 `netfight`。

| 點 | 寫法 |
|---|---|
| ④ 第一場內海的仗（`choice`，不寫 at） | 「下去打（`` `has_bridge` ``）」：設 `org_week1_pick_net`。「在旁邊看中間人打（沒有 `` `has_bridge` ``）」：設 `org_week1_net`；歷練點 5；敘述是中間人邊打邊解說（感載與餘韻、閃斷、同步檔位、追蹤度、拔線），一整句、用分號隔開（轉換器把「敘述：」那一句原樣留下，句號之後的會被拆成小句再用逗號接） |
| ④a 第一場內海的仗：下去打（`netfight`，不寫 at，條件 `org_week1_pick_net`） | 原本 ④ 的戰鬥、帶潛、戰敗；成功設 `org_week1_net`、歷練點 5 |

- **有橋的主角只看得到「下去打」**（兩個選項互斥）：「在旁邊看」是給下不去的人的替代，照篩選標籤「退化的寫法」那一條（BOND_QUESTS 1.4 節：替代的選項寫相反的條件，原本的選項看得到時替代的不出現）；④ 是教內海戰鬥的那一點，有橋的人應該下去打，不想打照第一週的規則不理這一點就好。`org_under` ③ 的「守著身體」不一樣：那是另一條路（③b 有自己的戰鬥），所以不加條件、兩個都看得到。
- **條件**：`has_bridge` 已經有（features/lewd 註冊：`ext.bridge` 是一筆橋參數才算有）。建角沒選第 6 步的主角，lewd 在建角時補預設的橋參數，所以和 0dk 的入場規則（只有明寫 `null` 才算沒有橋）一致。
- **轉換器**：「沒有 `` `has_bridge` ``」以前會被讀成旗標 `flags_none: [has_bridge]`（名字剛好符合旗標的格式）；改成沒有參數的條件種類前面寫「有」「沒有」時是 `{ kind: true／false }`（`q_lang.parse_requires`）。
- **邊角**：有橋、沒有甲板、出身沒有中間人（`$pc.fixer_npc` 換不到）的主角選了「下去打」之後，④a 照 0dk 灰掉；正式的七種出身都有中間人，不會發生。選了「下去打」之後 ④ 就做完了，不能回頭改選「在旁邊看」。
- **設計書**：`docs/content/QUESTS.md` 第 528～538 行（第二節的表）、第一週備註（552）；規格 DATA 14.5 節條件表（`has_deck`、`has_bridge` 的 `true`／`false`）、14.4 節的 IMP-47 讀法 ⑥（「沒有 `` `kind` ``」）、CYBERSPACE 2.3 節任務帶潛那一段多一句。ADR 0099 第五節。

