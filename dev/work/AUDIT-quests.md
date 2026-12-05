# 總指揮審定（2026-12-05；原則：收束、用近似做法代替刪除）

- AJ1～AJ12 全部照建議，補充：
  - AJ2：流竄 AI 的好感不是單純刪：數值改成門檻旗標（例：很親 `rogue_<id>_close`、死對頭 `rogue_<id>_foe`），要讀的地方照 E33 寫旗標加 `weight_mods`。LURE_EVENTS 約 60 處同樣改，這一輪一起套。
  - AJ1 併入引擎工單 D；AJ3 併入引擎工單 A。
  - AJ9 的 4 筆住處交 cpp-data，街區 id 標 pending。
  - Q2、Q3、Q8、Q9、Q11 的轉換規則交 cpp-data（任務轉換時）。
- 少量 Q12～Q25（94 處）照逐筆改寫套用；含 AH8 擴大成 13 處、AH9、AH12。

---

# AUDIT-quests：任務轉換前的內容覆蓋稽核

> 工單：AUDIT-quests（cpp-architect，2026-12-05）。流程：[import-plan](import-plan.md) 末段「匯入流程追加」。**只稽核，不改程式，不改設計書。**
> 決定權：使用者 2026-12-05 交給總指揮。每題只給一個建議；少量象限的改寫逐筆寫好「出處｜原文 → 改寫後」，總指揮審定後交文件代理套用。
> 收束原則（dev/project.md）：預設改寫內容，配合引擎現有能力；只有「大量」而且改寫會明顯傷到設計的才補引擎，並寫明為什麼非補不可。改寫優先用現有能力的近似做法，不刪；真的找不到近似才刪，並寫明為什麼、其他地方有沒有在用。
> 事件稽核（[AUDIT-events](AUDIT-events.md)）已決定的題（E1～E34、AH1～AH15）不重提；同一種寫法在任務裡出現時直接引用編號，照它的決定改。AH8、AH9、AH12 照審定併進本稿（AUD-Q18、Q24、Q23）。

## 0. 先看結論

| # | 題目 | 象限 | 件數 | 建議 | 工作量 |
|---|---|---|---|---|---|
| AUD-Q1 | 報酬是零件（獨特零件、外皮、晶片、槍靈） | 塞不進去・大量 | 約 150 處 | **補引擎**：`item` 效果收「背包裡成疊的其他種類」 | 併入工單 D（小） |
| AUD-Q2 | 一個任務點兩個動作 | 塞不進去・大量 | 85 | 拆點（DATA 14.4 已經這樣寫） | 轉換規則 |
| AUD-Q3 | 檢定寫成「A 或 B」 | 塞不進去・大量 | 17 | 拆成兩個選項 | 轉換規則 |
| AUD-Q4 | 流竄 AI 的好感 | 塞不進去・大量 | 約 97 處（LURE 另約 60） | 刪數值，留旗標（沒有讀者） | 文件代理 |
| AUD-Q5 | 奪的線「每位夥伴一份」的旗標 | 塞不進去・大量 | 38 | **補引擎**：旗標名結尾的代號換成 id | 併入工單 A（小） |
| AUD-Q6 | 城市的大事 | 塞不進去・大量 | 41 | 同 E10，等 G6，先標 pending | 已排程 |
| AUD-Q7 | `bond` 開頭沒有人發 | 無法生效・大量 | 63 條線 | 改成 `start.kind: npc`（她身上的話題） | 文件代理＋轉換規則 |
| AUD-Q8 | 「距離前一步 3 天以上」 | 無法生效・大量 | 約 75 步 | `later` 立旗標，下一步讀 | 轉換規則 |
| AUD-Q9 | 失敗後「過幾天再試」 | 無法生效・大量 | BOND 通則 1（約 70 步）＋ QUESTS 18 | BOND 不寫 `fail`；QUESTS 兩點寫法 | 轉換規則 |
| AUD-Q10 | 「之後永遠…」的長期修正 | 無法生效・大量 | 37 | 分四類改寫 | 文件代理 |
| AUD-Q11 | 退化（題材關掉時場景照進） | 無法生效・大量 | 49 | 次要題材只標在選項；替代寫法用 E8 `content_on` | 轉換規則 |
| AUD-Q12～Q19 | 塞不進去・少量（八題） | 少量 | 62 | 逐筆改寫（第 5 節；含 AH8 擴大成 13 處） | 文件代理 |
| AUD-Q20～Q25 | 無法生效・少量（六題） | 少量 | 32 | 逐筆改寫（第 6 節；含 AH9、AH12） | 文件代理 |

要補的引擎只有兩小項，都併進已排的工單（第 7 節）：**D 加「`item` 收零件」**（Q1）、**A 加「旗標名結尾的代號」**（Q5）。退化（Q11）用 A 已經要做的 `content_on`（E8）；暫時狀態沿用 B（E11）；城市的大事沿用 G6（E10）。其餘改內容或轉換規則，不開新工單。

## 1. 範圍、方法、分界

- **範圍**：QUESTS（121 條線、443 個任務點）、BOND_QUESTS（66 條線、137 個編號的步驟；`os_`、`ex_` 的步驟寫成「- **1. 搭上**」，轉換器另外認）、STORY_QUESTS（骨架與索引，讀旗標的只有第 8 節一處）。其他設計書（NPC_SYSTEM 第 10 節、NPCS、EVENTS）只描述線的骨架並指回 QUESTS，沒有另外寫成任務點的鏈；事件裡開任務的 `start_quest` 歸事件稽核。
- **對照**：DATA 第 14 節；`engine/src/features/quest` 的 check.ts（欄位與載入檢查）、convert.ts（requires 與結果）、run.ts（結算、重試、成人場景）、nodes.ts（選項的標籤）、triggers.ts（開頭）；實際登記的條件與效果（本機用 vite 載入 `allFeatures()` 列 `k.conditions.kinds()`、`k.effects.kinds()`）。
- **計數單位是「處」**：一個寫法在設計書裡出現的一個地方（一個任務點、一個選項、一列結局）；整條線的題（Q7）算條線。大量的題用規則式掃描計數，誤差約一成；少量的題逐行看過。
- **分界**：同一種缺口 **15 處以上算大量**，14 處以下算少量。
- **塞不進去**：照原文寫，載入檢查就擋下（欄位不認得、id 查不到、旗標名不合格式、一點兩個動作），或條件寫不出來。
- **無法生效**：寫得進包，但引擎不照做（開頭沒有人發、沒有讀者、只是散文）。
- **不計題的轉換字典與轉換規則**：街區與設施 id（等 G1′；「⚠ 待補設施 id」照留）；NPC 簡稱換全名 id（`mugi` → `npc_xiaomai`，DATA 14.5）；檢定只寫基本功時，屬性由 `attrOfSkill` 補；信譽的階名換數字；任務點裡寫的委託副本拆成 `commission` 內容，`series` 是線的 id；生成的敵人寫成 `foes: [{ en, n }]` 加 `grade`（例 QUESTS:5952「番街的打手 ×3」換成那一種雜兵的 id）；日子的列 `nl_bq_*` 照 `npc_life` 的格式（補 `name`，`who` 換全名 id）；「有 `mascot_head` 時 DC 13」這種看條件的 DC 寫 `dc_if`，引擎有。

## 2. 引擎現在能寫什麼（任務）

- **一條線**：`id`、`title`、`summary`、`line`、`tags`（有一個被關掉，整條停住）、`start`、`nodes`、`endings`、`exclusive`、`missable`（只能寫這條線自己立的旗標）、`repeatable`。
- **開頭 `start.kind`**：`auto`（條件一成立就開）、`npc`（她身上多一個「談那件事」的話題；`where` 限定地點）、`block`、`event`（事件的 `start_quest`）、`board`（設施的布告欄）、`rogue`（站在 `rogue_door` 標記的門前敲門）、`bond`（只回答導演 `bond` 那一點，**沒有人發**，見 Q7）。一條線只開一次（`repeatable` 除外）。
- **任務點**：`kind`（story、check、choice、combat、netfight、opinion、commission；**一點一個動作**）、`at`（block、facility、bridge、npc、net、marker，**只能一處**；沒寫是街區地圖上哪裡都行）、`requires`（鍵值：flags、flags_any、flags_none、counters、rep、immersion、affinity、favor、hostility、tendency、weekday、hours、allies、roster、`all`；其餘的鍵當條件種類）、`allies`、`dress`、`key`、`tags`、`adult_scene`、`deadline`、`feed`、`later`、`text`、`grade`、`success`／`fail`／`alt`／`extra`。
- **選項**：2～4 個；`label`、`requires`、`allies`、`tags`（關掉時選項不出現）、`adult_scene`、`text`、動作（check、combat、netfight、opinion；**沒有 commission**）、結果；**選項沒有 `at`**。
- **檢定**：`attr`、`skill`、`dc`、`dc_if`（條件成立時換 DC）、`alt_on`；寫了 `allies` 時由隊上這一項最好的人擲，另一位 2 級以上協力 +2。**沒寫 `fail` 就留在原點可以再試**（每次 1 小時）；寫了 `fail`，這一點結算就結束。戰鬥、輿論戰、委託輸了而沒寫 `fail`，回到這一點。
- **結果**：`set_flags`（劇情旗標，`[a-z0-9_]+`，不能帶 `:`）、`counters`（一步 ±2 以內）、`effects`（登記的效果）、`xp`、`feed`、`later`、`complete`、`text`；`extra` 成功失敗都套。
- **期限**：一條線一個，`{ kind: days, from: <旗標>, days }` 或 `{ kind: city_event }`；`on_expire` 寫 `wait` 或一個結果（可以只立旗標，所以也能當一次性的計時器）。
- **成人場景**：線、任務點、選項的標籤都開著才開（run.ts）；這是 DATA 14.4 的寫法。
- **戰鬥**：`foes: [{ en, n }]`、`grade`、`map`、`defeat`；netfight 直接開內海戰。
- **`later`**：要 `npc`（認識的人）與 `after_hours` 或 `at`；可以立旗標（不能是 `story:` 開頭）、排一件事件；`effects` 只收帶 `repeat_days` 的親密度。
- **沒有的**：效果裡沒有給零件（`item` 只認物品）、給據點或店面、睡覺、`condition`（等 B）、`city_event`（等 G6）；條件裡沒有出身（用 perk `origin_<id>`）、「距離某件事幾天」、城市的大事、天氣；親密度量表的鍵只收 npc 內容與場上的角色。

## 3. 塞不進去・大量

### AUD-Q1　報酬是零件（約 150 處）

- **原文**：結局表「報酬」欄的「獨特零件「小夜燈」（II）」「獨特外皮「線民證」」「獨特晶片「初版的初版」」「槍靈「小滿」」（QUESTS 144 處；構裝與 V 級報酬另有一部分）。這些在包裡全是 `part` 內容（IMP-15 已進 719 筆，ITEMS 第 12 節 126 件都在；例 `part_floor_twelve`、`part_skin_informant_card`、`part_chip_first_of_first`、`part_gun_spirit_xiaoman`）。
- **缺口**：效果 `item` 只認 `item` 內容（core/rules/coreEffects.ts：「引用了不存在的物品」）；沒有給零件的效果。背包本來就照內容 id 成疊放零件（craft、cyberware 用 `content.has('part', stack.id)` 讀），構裝、快駭、甲板的 SKIN 也是（deck 用 `countItem` 讀背包）。
- **近似**：沒有。給設計圖（`blueprint`）會把報酬變成「自己做」；每件獨特零件再開一筆同名 `item`，資料兩份，製作與義體讀不到。
- **建議：補引擎（小）**：核心加一張「背包能放的內容種類」登錄（`item` 預設在內；`part` 由核心的 product 登記，`construct`、`quickhack`、甲板 SKIN 由 deck 登記）；`item` 效果的檢查、名字、上限改查這張表。資料寫 `item { id: part_floor_twelve, qty: 1 }`，不用新的效果名。
- **非補不可的理由**：約 150 處，全是線的主要報酬，沒有近似。併入工單 D：D 正在動零件的資料與效果，同一個人改。

### AUD-Q2　一個任務點兩個動作（85 處）

- **原文**：「kind：story → check」「choice ✕，接 check 或委託副本」「check（兩步）」「A，接著 B」。
- **引擎**：一點一個動作（DATA 14.4）；選項可以帶 check、combat、netfight、opinion，不能帶 commission。
- **建議（轉換規則，不改設計書）**：① 「story → X」：story 的文字併進 X 那一點的 `text`，一點；② 「X → Y」：拆兩點，X 的結果立 `<點>_1`，Y `requires` 它；③ 「choice → check」：check 掛在選項上（`options[].check`）；④ 選項後面接委託副本的 9 處逐筆寫在 Q13。

### AUD-Q3　檢定寫成「A 或 B」（17 處）

- **原文例**：QUESTS:165、282、320、478、1627、1778、2062、2154、4275（「交涉 DC 16，或威嚇 DC 18」）；其餘在任務點裡寫的委託副本階段。
- **引擎**：`check` 只有 attr、skill、dc、dc_if、alt_on，一個基本功。
- **建議（轉換規則）**：拆成兩個選項（各一個 check，結果相同）；原本是 check 點的改成 choice。選項加起來超過 4 個時留第一種。委託階段裡的照委託的寫法，委託稽核時看。

### AUD-Q4　流竄 AI 的好感（QUESTS 約 97 處）

- **原文**：`affinity 媽咪 +10`、`affinity 借過一下 −30`、oth_return「所有流竄 AI 的好感減半」。
- **引擎**：親密度量表的鍵要是 npc 內容或場上的角色（core/state/meters.ts），流竄 AI 是 `rogue_ai` 內容，載入檢查擋下。
- **刪除前查過**：QUESTS、LURE_EVENTS、EVENTS、NPC_SYSTEM 都只寫加減，沒有任何條件或規則讀流竄 AI 的好感；線的推進全靠旗標（`rg_<id>_origin`、`_want_done`、結局旗標）。
- **建議（改內容）**：刪數值，留旗標（結局旗標已經記下關係的結果）。之後要讀的「很親／死對頭」照 E33 寫成旗標加 `weight_mods`（例 QUESTS:3032「死對頭：之後 30 天牠的蠱惑權重 ×2」）。不補引擎：讓量表收 `rogue_ai` 只是多存一個沒人讀的數。LURE_EVENTS 另有約 60 處同樣的寫法（`affinity 嗷 +2` 之類），事件稽核沒列，建議一起改（AJ2）。

### AUD-Q5　奪的線「每位夥伴一份」的旗標（38 處）

- **原文**：`ntr_kuga_accept_<夥伴>`、`ntr_kuga_veto_<夥伴>`、`ntr_kuga_report_<夥伴>`、`ntr_kuga_cuck_<夥伴>` 到 4、`ntr_kuga_visit_<夥伴>`、`ntr_club_member_<夥伴>`、`ntr_club_veto_<她>`、`ntr_club_mark_<她>`、`ntr_ray_veto_<夥伴>`、「內疚：久我（第 N 次）」、「烏木廳：第 N 次」。寫它們的是固定事件（`$a` 是這一次被帶去的夥伴，`$a2` 是同一晚的第二位）；讀它們的是固定事件與日子的列（`who` 是夥伴列，條件讀「她自己的」旗標）。
- **引擎**：旗標名是固定字串；導演的 `substitute` 只換「整個字串剛好是 `$a`」的值，日子的列的 `$self` 也一樣，所以「這位夥伴的旗標」寫不出來。NPC 對 NPC 的好感（「詩織對西奧 +5」）也沒有量表。
- **改寫的代價**：轉換器把每件固定事件與日子的列照夥伴展開成 12 份（登場角色寫死、權重除以 12）；`$a2` 會變成 12×11 種組合；約 6 件事件、10 列日子變成兩百筆以上，之後改一句要改 12 份。這是改寫會明顯傷到設計的情況。
- **建議：補引擎（小）**：旗標名、計數器名在結尾、接在 `_` 後面的代號（`ntr_kuga_accept_$a`、日子的列的 `_$self`）照登場角色換成 id；導演的 `substitute` 與日子的列共用一個函式。併入工單 A（A 已經在改登場角色與代號：E3 上限 2 → 4，`$a2`、`$b2` 同批改寫成 `$c`、`$d`）。
- **一起改寫的**：「內疚」10 天 → `flag ntr_kuga_guilt_$a` 加 `later { npc: $a, after_hours: 240, flags: { ntr_kuga_guilt_$a: false } }`；「第 N 次」只用到門檻（1、2、3 以上），寫成 `ntr_kuga_n1_$a`、`_n2_`、`_n3_` 三個旗標接力；NPC 對 NPC 的好感刪數值，改成旗標（例 `ntr_ray_shiori_theo`）或 `npc_news` 一句（AJ3）。

### AUD-Q6　城市的大事（41 處：QUESTS 31、BOND 10）

同 E10，等 G6。任務的期限已經有 `deadline { kind: city_event }`（check.ts 在大事的種類沒登記時記成 pending，不報錯）；條件 `city_event`（例 BOND 偶像⑤、祭典③、夜宴③ 的期限與條件）轉換時照 E10 先標 pending。

## 4. 無法生效・大量

### AUD-Q7　`bond` 開頭沒有人發（63 條線）

- **原文**：BOND_QUESTS 1.x：第 1 步的觸發點是 `bond`（在她所在的地方度過一個時段、長休醒來、或一起做完委託回到據點時擲；權重 4，不受 5 天間隔限制，一個存檔只走一次）；澪與蕾諾拉改成進入她所在的內海地點時擲。
- **引擎**：`start.kind: bond` 只在導演問 `director.pool` 的 `bond` 那一點時回答（triggers.ts bondPool），沒有人發 `bond`；E14 已決定不補發的人（ADULT 的 `bond` 事件改成 `rest`／`home`）。
- **建議（改內容＋轉換規則）**：每條線的開頭改成 `start: { kind: npc, npc: <她的 id>, where?: <她的場所>, requires: { 親密度、旗標照原文, hours? } }`：條件成立時，她身上多一個「談那件事」的話題。權重與 5 天間隔拿掉；「一個存檔只走一次」引擎本來就是。澪（`npc_mio`）、蕾諾拉（`npc_lenora`）是 npc 內容，`where` 寫內海地點。差別：從「她出現時自動擲」變成「和她說話時開」，不用找、到她的場所就能開，近似。BOND 1.x 那一段由文件代理改寫，各線的開頭行由轉換規則換。

### AUD-Q8　「距離前一步 3 天以上」（約 75 步）

- **原文**：BOND 各步的條件「距離前一步 3 天以上」，通則「同一天只走一步」。
- **引擎**：任務點沒有「距離某個旗標立起幾天」的條件；期限一條線只有一個，而且是期限不是門檻。
- **建議（轉換規則）**：第 n 步的 `extra`（不帶 requires，每個分支都套）加 `later { npc: <她>, after_hours: 72, flags: [bq_wait_<名>_<n>] }`；第 n+1 步的 `requires` 加 `flag { key: bq_wait_<名>_<n> }`（不是 `story:` 旗標，`later` 才寫得出來）。choice 步的「完成：`bq_<名>_<n>`」也放 `extra`。「同一天只走一步」刪（三天的門檻已經包含）。

### AUD-Q9　失敗後「過幾天再試」（BOND 通則 1 處，套到約 70 個檢定步；QUESTS 18 處）

- **原文**：BOND 1.x「失敗：親密度 +1，三天後再試；失敗兩次走平淡分支」；QUESTS:440、841、1393、2903、2950、3065、3071、3442、3761、3796、4127、4509、4705、4876、4883、4979、6314、6318（「失敗：…，下週再來」「這條線停一週」）。
- **引擎**：沒寫 `fail` 就留在原點可以再試（1 小時）；寫了 `fail` 這一點就結束，沒有「過幾天再開」。
- **建議（轉換規則）**：
  - **BOND**：不寫 `fail`（引擎讓她再試）；「親密度 +1」「三天」刪；「失敗兩次走平淡分支」由每一步本來就有的不擲選項代替（失敗之後玩家可以改選它）。原文明寫了失敗分支的（例 bq_mugi ③ 選項 2）照寫。
  - **QUESTS**：兩點寫法：原點的 `fail` 寫懲罰並立 `<點>_retry`，加計時（線上有當事人時用 `later { npc, after_hours, flags: [<點>_again] }`；當事人不是人時，例流竄 AI 的線，用這條線唯一的 `deadline { kind: days, from: <點>_retry, days, on_expire: { set_flags: [<點>_again] } }`；兩種都不行就不計時）；再開一點 `<點>b`，內容一樣，`requires` `<點>_again`，不寫 `fail`。

### AUD-Q10　「之後永遠…」的長期修正（37 處）

沒有讀者的修正（店的折扣、報酬倍率、事件權重、規則加成）。分四類改寫：

| 類 | 出處（QUESTS） | 改寫 |
|---|---|---|
| a 店與服務的折扣（7） | 605（天使急救週費 −50%）、1749（手術費 −20%）、4945（生體件 −20%）、5146（伊甸園契約 −20%）、5613（薔薇驛 −20%）、5736（二手義體 −20%）、6092（桃子屋 −15%） | 換成那間店的店主親密度或後台勢力好感（`affinity`／`favor`；引擎的折扣就是這兩個來源：店主每點 0.2%、最多 10%，合計夾 30%）：−10% ≈ 店主親密度 +50；−15%～−20% 再加後台勢力好感一段。605 改 `flag angel_member`（E19 的旗標） |
| b 錢的倍率（14） | 489（機甲修理費 −10%，沒有店）、747（抽成 +5%）、1024、1025（房租 ×0.8）、1026（報酬 −10%）、1111（+10%）、1200（+20%）、1201（−15%）、1245（+5%）、1374、1375（+20%）、1862（+5%）、1889（+10%）、2187（訂閱 +30%） | 照 E15：正的改成結局時一次 `cash`（約八週的差額，四捨五入到 100）或中間人欠一份人情（`owed_to_pc`）；2187 改 `subs` 一次；負的不扣錢，只留旗標與正文 |
| c 事件的權重與機率（8） | 885、887（做過頭 ±10%）、2569（上門 ×2）、2921（蠱惑 ×1.5）、3032（×2，30 天）、3537（成癮 ×1.5，一週）、3848（委託 ×0.5）、5259（勢力事件 ×2） | 旗標＋那些事件的 `weight_mods`（E33）；有期限的用 `later` 或線的 `deadline` 清旗標；4615 的「所有區的蠱惑權重 ×1.5」屬 E10 |
| d 規則與檢定的加成（8） | 497（啟動機甲沉溺 +2）、2920（家電修理自動成功）、3798（野良好感 30 以上自動成功）、4070（長休每週 load −10）、4170（港灣長休回復率）、5961、6128（到場時間快一級）、STORY_QUESTS:158（找到小豆時隱匿與運動 +1） | 有檢定的寫 `dc_if`（3798：`dc_if: [{ requires: favor { faction: nora, min: 30 }, dc: 5 }]`）；常駐加成寫 `perk`（perk 有 `checks`、`stats`；2920 → 機械 +2 的 perk；STORY 158 → 隱匿、運動各 +1 的 perk）；沒有讀者的（497、4070、4170、5961、6128）留旗標、寫進正文 |

`later` 的 `effects` 只收帶 `repeat_days` 的親密度，所以「每週一次 load −10」不能用 `later` 做。

### AUD-Q11　退化：題材關掉時場景照進（49 處）

- **原文**：BOND 各步的「退化：<標籤> 關掉時…」：20 處「場景照進」，2 處改地點（BOND:182、908），27 處給替代的寫法。
- **衝突**：DATA 14.4 與引擎（run.ts）是「任務點與選項的標籤都開著才開成人場景」，所以任務點標了的次要題材一關，場景就不開；BOND 寫的是「場景照進，只是不寫那個題材」。
- **建議（轉換規則，不改 DATA）**：① 任務點的 `tags` 只放線的主題材（線的 `tags` 已經管整條）；② 次要題材標在只為它存在的選項上（關掉時選項不出現，nodes.ts）；③ 「場景照進」的不另寫：場景照開，AI 的內容限制（PROMPTS 的 `<content_limits>`）本來就不寫關掉的題材；④ 有替代寫法的，加一個 `requires: not content_on { tag }` 的選項放替代文字（E8 的條件，工單 A）；選項超過 4 個時，把替代文字併進那一步原本不擲的選項；⑤ 改地點的 2 處：那一步拆兩點，各 `requires` `content_on`／`not content_on`，`at` 各寫各的。

## 5. 塞不進去・少量（逐筆改寫）

### AUD-Q12　地點看選項、兩處擇一（10 處）

任務點的 `at` 只能一處，選項沒有 `at`。做法：選擇的那一點不寫 `at`，選項只立 `<線>_pick_<選項>`；每個選項後面接一點，各寫各的 `at`、`requires` 那個旗標，動作照原文。兩處擇一的同一件事：拆成幾點，內容相同、立同一個旗標，每一點都 `flags_none` 那個旗標（走了一點，其他就關）。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:492 | pth_pilot ④ 骨架｜at：看選的那一副；choice ✕，接 check 或委託副本 | ④ 不寫 at，三個選項立 `pth_pilot_pick_senki／starbelle／scrap`；另開 ④a～④c，各 `requires` 那個旗標、`at` 那一副骨架的地點、動作照原文（戰姬的見 Q13）；`pth_pilot_frame_*` 由 ④a～④c 立 |
| QUESTS:595 | pth_ripper ④ 出路｜at：看選的那一條；choice ✕，接 check | 同上：`pth_ripper_pick_<出路>`，每條出路一點（at、check 照原文） |
| QUESTS:639 | pth_netrunner ③ 老師｜at：看選的那一位 | 同上：`pth_netrunner_pick_<老師>`；每位老師一點，`at: { where: npc, npc: <老師> }` |
| QUESTS:842 | pth_streamer ④ 歸屬｜at：看選的那一家 | 同上：`pth_streamer_pick_<那一家>`，每一家一點 |
| QUESTS:889 | pth_idol ③ 屋頂的演唱｜at：看選的那一個舞台；接 combat 與 check | 同上：每個舞台一點；combat 與 check 再照 Q2 拆 |
| QUESTS:903 | pth_idol ⑤ 大舞台｜at：看 ④ 的選擇 | 拆 ⑤a（`requires` `pth_idol_signed`，at 簽約那邊的舞台）、⑤b（`pth_idol_underground`，at 地下的舞台）；兩點都 `key: true`、同一件委託副本 `pth_idol_c_bigstage`；④ 的兩個旗標互斥，只會走到一點 |
| QUESTS:1661～1662 | cp_jo 結局：作證 at 地下層・轉播站（輿論戰）／不作證 at 東側 | 結局的 choice 不寫 at，選項立 `cp_jo_pick_testify`／`cp_jo_pick_paid`；作證一點（at 轉播站、kind `opinion`）、不作證一點（at 東側、kind `story`）；結局旗標由這兩點立 |
| QUESTS:6272 | oth_peach7 ③ 序號｜at：net 織女的維修子網，或 block 四號塔 | 拆 ③a（at net）、③b（at block），內容相同、立同一個旗標，兩點都 `flags_none` 那個旗標 |
| QUESTS:6313 | oth_return ② 手術｜at 縫縫診所，或天使急救總站 | 見 Q17 |
| BOND:1003 | nb_lulu ② 另一半｜at 孤星連車庫、星旗後勤子網，或星旗領事館的窗口 | 同 6272：拆三點，各 `flags_none` 這一步的旗標 |

### AUD-Q13　選項後面接委託副本（9 處）

選項不能帶 commission。做法：選項只立 `<線>_pick_<名>`；下一點 kind `commission`（委託 id 擬 `<線>_c_<名>`，`series` 是線的 id），`requires` 那個旗標，原本「完成設 …」放這一點的 `success`。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:435 | pth_gunner「護送」：委託副本「離職」 | 選項立 `pth_gunner_pick_escort`；新點「離職」（`pth_gunner_c_escort`）；`pth_gunner_escort`、敵對值、名冊、槍靈放 `success` |
| QUESTS:496 | pth_pilot ④「戰姬的」：at 緋櫻映畫本社 1F，委託副本「整備庫」 | 就是 Q12 的 ④a：kind `commission`（`pth_pilot_c_hangar`），at 本社 1F |
| QUESTS:1102 | fx_monroe ✕ 遷走：委託副本（護送） | `fx_monroe_pick_move`；新點（`fx_monroe_c_move`） |
| QUESTS:1130 | fx_chihaya ✕ 接：委託副本（挖角／綁架） | `fx_chihaya_pick_take`；新點（`fx_chihaya_c_take`） |
| QUESTS:1221 | fx_lu ✕ 不借，替他收一筆帳：委託副本（討債） | `fx_lu_pick_collect`；新點（`fx_lu_c_collect`），`success` 立 `fx_lu_collected` |
| QUESTS:1854 | cp_nana ✕ 幫她：委託副本（造勢） | `cp_nana_pick_help`；新點（`cp_nana_c_door`），`success` 立 `cp_nana_own_door` |
| QUESTS:2096 | cp_yuzu ✕ 撕掉：委託副本（竄改） | `cp_yuzu_pick_tear`；新點（`cp_yuzu_c_tear`） |
| QUESTS:3370 | rg_signet 偷：委託副本「奪取（實體）」 | `rg_signet_pick_steal`；新點（`rg_signet_c_steal`） |
| QUESTS:6061 | fc_sweetheart 偷配方（接委託副本「第十四行」） | `fc_sweetheart_pick_recipe`；新點（`fc_sweetheart_c_line14`） |

### AUD-Q14　旗標名帶參數或萬用字元（奪的線以外，11 處）

劇情旗標只能是 `[a-z0-9_]+`。萬用字元改成明列的 `flags_any`；參數拿掉，要分的改成幾個旗標。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:499 | 條件：任一 `pth_pilot_frame_*` | `flags_any: [pth_pilot_frame_senki, pth_pilot_frame_starbelle, pth_pilot_frame_scrap]` |
| QUESTS:888、889 | 任一 `pth_idol_cap_*` | `flags_any: [pth_idol_cap_kei, pth_idol_cap_owada, pth_idol_cap_rin]` |
| QUESTS:3240 | `rg_majesty_oath:<那位契約人>` | `rg_majesty_oath`；那位契約人寫進 `memory` 的文字 |
| QUESTS:3285～3287 | `rg_yours_master:<npc>`（三個選項） | `rg_yours_master`；誰是持約人已由 `rg_yours_to_pc`／`_to_chosen`／`_to_rec` 分開記 |
| QUESTS:3906 | `rg_july_cover_<人>`（新的那一張） | `rg_july_cover`；那一張是誰寫進 `memory` |
| QUESTS:4548 | 女僕長（走完她的線，`rg_headmaid_end_*`） | `flags_any: [rg_headmaid_end_chihaya, rg_headmaid_end_master, rg_headmaid_end_rest]` |
| QUESTS:5435 | `fc_tokko_end_eighth:<霞／你的人>` | 兩個旗標 `fc_tokko_end_eighth_kasumi`、`fc_tokko_end_eighth_yours` |
| BOND:1407、2031 | `fc_tokko_end_eighth:*` | `flags_any: [fc_tokko_end_eighth_kasumi, fc_tokko_end_eighth_yours]` |
| QUESTS:5809 | `fc_guard_end_officer:<椿／阿徹／自己>` | 三個旗標 `fc_guard_end_officer_tsubaki`、`_tetsu`、`_self` |
| BOND:2164 | `fc_guard_end_officer:*` 任一 | `flags_any` 那三個 |
| QUESTS:6312、6313、6323 | `oth_return_hand:<人>`、`oth_return_hand:*`、`oth_return_failed:<次數>` | 見 Q17 |

### AUD-Q15　出身（7 處）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:59、98、155、193、232、270、310 | 開頭：`auto`；新遊戲、出身 `hive`（`corp`、`nomad`、`pleasure`、`oldport`、`sakura`、`under`）；信譽無名 | `start: { kind: auto, requires: { has_perk: { perk: origin_hive } } }`（出身是建角給的 perk `origin_<id>`）；「新遊戲」「信譽無名」不寫（auto 開局第一次檢查就成立，一條線只開一次）；起始住處照建角，不寫在任務裡 |

### AUD-Q16　區域狀態不在表裡（3 處）

表裡有 16 種（blockade、checkpoint、martial_law、gang_war、protest、blackout、flood、sandstorm、festival、shipment、shortage、clearance、worm_tide、throttle、sink_sweep、raid）。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:3492 | `district_state 四十二番街 安靜`（一刻鐘：那一區的街頭事件換成「整條街都在聽」） | `district_state { district: kabuki42, state: blackout, hours: 1 }`（近似：整條街暗下來、安靜）；「整條街都在聽」寫進正文 |
| QUESTS:3537 | `district_state 地下層 粉霧`（一週：藥價 −30%，街頭的成癮事件權重 ×1.5） | `district_state { district: <地下層的 id>, state: clearance, days: 7 }`（清倉＝便宜）；成癮事件 ×1.5 照 E33 寫成旗標 `rg_haze_pinkfog` 加 `weight_mods`，一週後由線的 `deadline` 清 |
| QUESTS:5259 | 四十二番街一週的區域狀態「開戰」（勢力事件 ×2） | `district_state { district: kabuki42, state: gang_war, days: 7 }`；×2 歸 Q10 c 類 |

### AUD-Q17　回頭路（`oth_return_`，6 處）

「拉你的人」是任一位親密度 70 以上的人，任務沒有登場角色，指不到他；所以「他的」東西（at、沉溺）只能拿掉或寫進正文。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:6306 | 開頭：`auto`；沉溺 ≥ 100；有一位個人親密度 ≥ 70 的人，而且他還沒有拉過你。at：`npc` 那個人，他到你的據點來 | `start: { kind: auto, requires: { sunk: {}, any: [ affinity { npc: <夥伴列與固定 NPC 逐一>, min: 70 } … ] } }`；「還沒有拉過你」刪（一條線只開一次） |
| QUESTS:6311～6312 | ① 有人願意拉你｜at：`npc` 拉你的人（你的據點）；✕ 握住他的手（`oth_return_hand:<人>`）／推開（這條線停四週，之後他再來一次；推開兩次之後不再來） | ① 不寫 at，`requires: at_home {}`；握住：`oth_return_hand`；推開：`oth_return_pushed`，線的 `deadline { kind: days, from: oth_return_pushed, days: 28, on_expire: { set_flags: [oth_return_again] } }`；加 ①b「他又來了」（`requires` `oth_return_again`、`at_home`），同兩個選項，推開時線結束（結局「推開了」）；「換另一位可以重開」刪 |
| QUESTS:6313～6315 | ② 手術｜at 縫縫診所，或天使急救總站；✕ 縫縫（II 級手術費，定力 DC 16；失敗時手術中止，下週再來，錢照付）／諾拉·辛（天使急救好感 ≥ 40 或白金會員；帳單 IV 級；病歷流到蜜腺） | ② 改 choice、不寫 at（`requires: oth_return_hand`）：選項立 `oth_return_pick_stitch`／`oth_return_pick_angel`（後者 `requires: any [ favor { faction: angel, min: 40 }, flag angel_member ]`）；②a at 縫縫診所，`bill` 固定值、check 定力 DC 16、不寫 fail（失敗就再試）；②b at 天使急救總站，story、`bill` 固定值（E4 的取法）、`flag nectar_knows_pc`；兩點的 `success` 都立 `oth_return_surgery` |
| QUESTS:6317～6318 | ③ 一週的戒斷：七個晚上每晚定力 DC 16；陪著的晚上 +2（他也可以替你擲）；過五夜成功；不到五夜失敗，四週後從 ② 再來 | 一個定力檢定 DC 18（近似「七夜過五夜」），`allies: true`（隊友替你擲）；`success` 加 `time +168`；`fail`：`counters { oth_return_failed: +1 }`、`time +168`；再開 ③b（`requires` 計數器 `oth_return_failed` ≥ 1，同內容、不寫 fail）；「四週」刪（線的期限給了 ①） |
| QUESTS:6321 | 結局：沉溺回到 80；所有流竄 AI 的好感減半；拉你的人沉溺 +10；鎮溺隊的敵對值下限 40 取消 | `sink −20`；好感減半刪（Q4）；拉你的人沉溺刪，正文留一句；`hostility_floor { key: suppress, amount: −40 }` |
| QUESTS:6323 | 失敗不算結局，旗標 `oth_return_failed:<次數>`，拉你的人沉溺 +5 | 計數器見 ③；沉溺 +5 刪（同上） |

### AUD-Q18　跳段（13 處；AH8 的七處加上 ADULT 另外六處同樣的寫法）

照 E23：段落只往前走、`chain` 不能指定選項。做法：要回到的選項照抄成下一段；只差一個結果的直接寫那個結果。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| DEFEAT:1568 | 熔爐（default）第三段「叫出幹部的名字」失敗：她笑著說那是很久以前的人，回到這一段的另外兩個選項 | 加第四段，內容是第三段的前兩個選項（照抄）；失敗改成「…，進第四段」 |
| DEFEAT:1754 | 第一段「趁換水時跑」失敗：…`load +10`，回到這一段 | 失敗：`load +10`，進第二段（同 E23 的 1886） |
| DEFEAT:2066 | 第二段「拍可以，你要看他的帶子」失敗：回到這一段的其他選項 | 加第三段，第二段的另兩個選項照抄；失敗改「進第三段」 |
| DEFEAT:2487 | 第一段「要他現在拆掉」失敗：…`load +8`，回到這一段的其他選項 | 失敗：`load +8`，進第二段 |
| DEFEAT:2533 | 第二段「問雇主是誰」失敗：回到這一段的其他選項 | 加第三段，第二段的前兩個選項照抄（第二個照原本的條件，只在第一段掙扎失敗時出現）；失敗改「進第三段」 |
| ADULT:138 | 選項 1 失敗：她們跟上來，`chain` 到選項 2 再擲一次 | 改兩段：第一段三個選項（選項 2、3 `ends: true`）；選項 1 失敗進第二段，第二段只有原本的選項 2（威嚇 16） |
| ADULT:258 | 選項 2 失敗：鈴沒有響，`chain` 回選項 1 | 選項 2 失敗進第二段，第二段只有原本的選項 1（表演 16） |
| ADULT:499 | 選項 1 失敗：他壓住你的手腕，`chain` 到選項 3 的處置 | 選項 1 失敗進第二段：原本的選項 3（`need` 有夥伴同行，E21）＋「認了」（他翻走你的錢包就跑了，`cash` −50%，上限 C$300） |
| ADULT:634 | 選項 1 成功：沒事，可以指認他（`chain` 到選項 4） | 選項 4 從第一段拿掉；選項 1 成功進第二段：原本的選項 4（威嚇 13）＋「算了」（`ends: true`） |
| ADULT:815 | 選項 1 成功：找到他，`chain` 到選項 4 | 同上：選項 4「找到他之後」只放第二段，另加「算了」 |
| ADULT:842 | 選項 1 失敗：要你到隔間脫外套檢查，`chain` 到選項 3 | 選項 1 失敗進第二段：原本的選項 3（誘惑 13，帶原本的 `adult_scene`）＋原本的選項 2（照實說） |
| ADULT:1119 | 選項 1 失敗：她不走，`chain` 到選項 2 或 3 | 選項 1 失敗進第二段：原本的選項 2、3 |
| ADULT:1259 | 選項 1 失敗：`chain` 到選項 2 的失敗 | 失敗：直接寫選項 2 失敗的效果（`$a` 的親密度 −15、這一區豔名 +3、旗標 `secret_stream_exposed`） |

### AUD-Q19　任務點的場景要生成的人（3 處）

任務沒有登場角色（`cast`），成人場景的 `circles` 只收 id。做法：那一段改成排一件事件（事件有 `cast` 與 `gen`，E12 的性別篩選由工單 A 補），任務點只立進度旗標。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:211 | 🔞 在半夢代班接待那位編輯：`adult_scene`，客人由程式生成，性別照篩選 | 這個選項的結果改成 `effects: [event_seed { id: ev_q_<線>_editor }]`，立進度旗標；新開一件成人事件（`cast: { a: { gen: { kind: client } } }`，帶原本的 `adult_scene` 與晶片的選擇） |
| QUESTS:4914 | 半夜有人從圍牆翻出來，是一位改造做到一半的受試者（生成 NPC，成年） | 同上：那一段改成 `event_seed` 一件事件，`cast` 用 `gen` |
| QUESTS:5096 | 一位人偶「小雛」（生成 NPC）從琉璃宮後門跑出來 | 她有名字：改成固定 NPC（npc 內容加一筆，cpp-data），任務點直接寫她的 id |

## 6. 無法生效・少量（逐筆改寫）

### AUD-Q20　擲骰、由別人擲、照等級的錢（13 處）

任務的檢定有 `allies`（隊上最好的人擲）與 `dc_if`，比事件好寫；擲的人不在隊上時照 E30（DC −4）。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:734 | 派工照 FIXER 第 7 節的算法（1d20＋相關基本功＋修正，對 10＋等級 × 2，I 級的事是 12）；自然 1：那個人出了事，變成一件要處理的事件，處理完照樣往下走 | kind check，`allies: true`（派出去的人擲）、那件事的基本功、DC 12；`fail`：`event_seed`（那件要處理的事件），並一樣立 `pth_fixer_referral` |
| QUESTS:3659 | 吞精之後自己的感載 −1d3 | −2（E5；以 ITEMS 第 12 節為準，兩處一起改） |
| QUESTS:5973 | 急救時生命回復多 1d6 | +4（E5；同上） |
| QUESTS:524 | 這一場她的同步檢定替你擲（兩個人擲，取高的） | 那一點的 check 加 `allies: true` |
| QUESTS:1883 | 兩次定力 DC 13（第三天、第五天由主角擲）：成功一次以上 | 一次定力 DC 10（近似「兩次裡成功一次」） |
| QUESTS:1999 | 有 `cp_mashiro_flew` 時這一次由真白擲（委託副本的階段） | 委託階段的檢定照委託的規則由隊伍出人，這一句刪，正文留「她說她開得比你好」 |
| QUESTS:2066 | 醫療 DC 16 由縫縫擲 | DC 12（E30；縫縫不在隊上） |
| QUESTS:2099 | 表演 DC 13 由他擲 | DC 9（E30） |
| QUESTS:2160 | 交涉 DC 19 由她擲 | DC 15（E30） |
| QUESTS:6317 | 每晚定力 DC 16；拉你的人陪著 +2（他也可以替你擲） | 見 Q17 |
| QUESTS:5956 | 付一筆 III 級的報酬 | `cash` 固定值：報酬表 III 級的中間值（轉換字典，和 E4 同一個表） |
| QUESTS:6127 | 一筆 II 級的報酬 | 同上，II 級 |
| QUESTS:6314 | II 級的手術費／帳單 IV 級 | `bill` 固定值：手術費表的 II、IV 級（Q17 用同一個數） |

### AUD-Q21　暫時狀態與 NPC 身上的狀態（7 處）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:2525 | 狀態「內疚」（暫時）：持續 10 天 | 照 Q5：`flag ntr_kuga_guilt_$a` 加 10 天後清掉的 `later`（工單 A 的代號補了才寫得出） |
| QUESTS:2907 | 麥太太多一個狀態「離不開」（她的近況事件會提到） | 旗標 `rg_mommy_mai_clings`（近況事件讀它）＋ `npc_desc` 她的描述多一句 |
| QUESTS:2957 | `condition 排好的一週` | 工單 B：表加一列（7 天，沒有數值，只給 AI 看） |
| QUESTS:3164 | `condition 線` | 工單 B：表加一列（時間照 rg_silk 的說明） |
| QUESTS:3434 | `condition 怯場`（四小時：表演 −2） | 工單 B：表加一列（4 小時、表演 −2） |
| QUESTS:3530 | `condition 分神`（兩小時，街頭直覺 −2） | 工單 B（表內已有「分神」，AH15） |
| QUESTS:3651 | 之後四號塔的住戶有一個狀態「被她用嘴服侍過」 | 改成蜂巢的一則傳聞（E16 的轉換規則）＋旗標 `rg_onemore_tower`；住戶不是具名的人，沒有狀態可放 |

### AUD-Q22　據點、店面當報酬（5 處）

沒有「給住處」的效果；住處資料（`residence`）有 `requires`、`rent`、`buy`、`level`、`shop_ok`。做法：cpp-data 加一筆有條件的住處（`rent: 0`、`buy: 0`），結局立的旗標就是它的條件，玩家照一般的「租」入住。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:606 | 無照的診所（`pth_ripper_end_clinic`）：你有了一間三級據點的店面：診所，在蜂巢 | 住處「縫縫隔壁的診所」：蜂巢、`level: 3`、`rent: 0`、`buy: 0`、`shop_ok: [clinic]`、`requires: flag pth_ripper_end_clinic` |
| QUESTS:1442 | 她過去了（`fx_eliza_crossed`）：書店成為主角的三級據點（店面：書店） | 住處「書店」：`level: 3`、`rent: 0`、`requires: flag fx_eliza_crossed` |
| QUESTS:4245 | 客滿（`rg_lounge_end_full`）：之後是你在番街的零級據點（可以過夜、不收錢） | 住處「月見草」：四十二番街、`level: 0`、`rent: 0`、`requires: flag rg_lounge_end_full` |
| QUESTS:1110 | 半夢存續（`fx_monroe_kept`）：半夢在玩家的據點列表裡多一個「可以藏人」的去處；晶片保管櫃 | 住處「半夢的後間」：`level: 0`、`rent: 0`、`conceal` 照藏身處、`requires: flag fx_monroe_kept`；保管櫃寫進正文 |
| QUESTS:4170 | 主角當主人：在內海的港灣長休，回復率照二級據點算 | 內海的港灣不是住處，回復率沒有讀者：留旗標 `rg_headmaid_end_master`，那一句寫進正文 |

### AUD-Q23　吉祥物的目擊（AH12，4 處）

旗標 `mascot_3`、`mascot_6`、`mascot_10` 已在 E28 取消，目擊數改由計數器 `mascot` 記。實際讀它的在 QUESTS（STORY_QUESTS 只是散文）。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:6226 | 條件：旗標 `mascot_3`（目擊數到 3）。…`mascot_6` 接下面的任務點。`mascot_10` 之後的目擊事件照常發生 | 條件：`counter { key: mascot, min: 3 }`（目擊數由計數器 `mascot` 記，E28）。…目擊 6（`counter { key: mascot, min: 6 }`）接下面的任務點。目擊 10 以上的事件照常發生 |
| QUESTS:6231 | ① 條件：`mascot_3` | `counter { key: mascot, min: 3 }` |
| QUESTS:6235 | ② 條件：`oth_balloon_1`；`mascot_6` | `oth_balloon_1`；`counter { key: mascot, min: 6 }` |
| STORY_QUESTS:251 | ① 監視器裡的一格（目擊 3） ② 回來的鄰居（目擊 6） | 括號改成 `counter{key: mascot, min: 3}`、`counter{key: mascot, min: 6}` |

### AUD-Q24　缺的事件 `ev_ad_well_champion`（AH9，1 處）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| ADULT:370（`ev_ad_venue_well_rematch` 之後） | `well_champion` 改由觸發點 `arena_result`（`won: true`）而且有 `well_rematch` 的事件給（事件沒寫） | 新增 `### 井的冠軍（ev_ad_well_champion）`：**在哪、條件**：成人事件；井，夜晚；`arena_result`（`where: { won: true }`）；requires 旗標 `well_rematch`，沒有 `well_champion`。**類型**：機會；權重 10；不重複。**開場**：坑邊欄杆上那個叉被人塗掉，改畫了一頂王冠，觀眾的低頻喊著你的名字。**選項**：收下（不擲）：`flag well_champion`、四十二番街豔名 +4、`flag well_rematch` 清掉 |

### AUD-Q25　睡一覺、被困在室內三天（2 處）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| QUESTS:82 | 成功：設 `org_rules_done`…；睡一覺 | `time +8`（沒有「睡覺」的效果；新手教學這一步只要過一夜） |
| QUESTS:1634 | 主角被捕或據點被封，小麥被困在室內超過 3 天（`cp_mugi_left`） | 被捕與據點被封的那一刻（DEFEAT 的 arrest、據點被封的事件）同一個結果加 `later { npc: npc_xiaomai, after_hours: 72, flags: [cp_mugi_trapped3] }`；離開讀 `all [ flag cp_mugi_trapped3, any [ home_locked, <被捕中的旗標> ] ]`（三天後還困著才走） |

## 7. 大量象限要補的引擎：合併方案與工作量

| 工單 | 加的內容 | 解決 | 工作量 |
|---|---|---|---|
| **D 零件**（已排） | 核心加「背包能放的內容種類」登錄；`item` 效果的檢查、名字、上限查這張表（`part` 由 product 登記；`construct`、`quickhack`、甲板 SKIN 由 deck 登記） | Q1（約 150 處） | 小：一個登錄、一個效果改查表、測試 |
| **A 導演與登場角色**（已排） | ⑥ 旗標名、計數器名結尾的代號（`_$a`、`_$self`）換成 id，導演與日子的列共用一個函式；E8 的 `content_on` 是核心條件，任務點與選項的 `requires` 直接能用，不另做 | Q5（38）、Q11、Q21 的一處 | 小：A 原本五項之外加一項 |
| **B 暫時狀態**（已排） | 表多三個名字（排好的一週、線、怯場） | Q21 | 資料 |
| **G6**（已排程） | 任務的 `city_event` 條件；期限 `kind: city_event` 引擎已經收 | Q6（41） | 照原排程 |

合併的理由：Q1 落在零件與背包，D 正在改同一塊；Q5 落在「代號換成 id」，A 正在改代號與登場角色。兩項都不需要新的 L6 功能，也不開新工單。

**不補引擎、只改內容或轉換規則的**：Q2、Q3、Q8、Q9、Q11 的轉換規則；Q4、Q7、Q10 與第 5、6 節的改寫（文件代理）；Q22 的住處資料、Q19 的小雛（cpp-data）。

## 8. 其他觀察（沒有計數）

- Q7 改寫之後，`start.kind: bond` 與 triggers.ts 的 bondPool 沒有使用者；留著不礙事（和 E14 的決定一致），之後清理時再拿掉。
- quest/nodes.ts 第 24 行的註解說內海戰的任務點「先灰掉」，但 run.ts 已經直接開內海戰（`fightLaunch` 的 mode net）；是過時的註解。
- QUESTS 結局表的獨特零件描述與 ITEMS 第 12 節重複；零件從 ITEMS 進包，改數值（Q20 的 1d3、1d6）以 ITEMS 為準，QUESTS 跟著改。
- 一條線只有一個期限：Q9 的計時、Q16 的粉霧、oth_return 的「停四週」都用它，轉換時先看那條線有沒有用掉；用掉了就用 `later`（要有當事人），兩樣都沒有就不計時。
- 任務點的 `counters` 一步最多 ±2：掃描沒看到超過的，轉換器會再擋一次。
- BOND 的 `os_`、`ex_` 步驟格式（「- **1. 搭上**」）和其他線的「1. **名字**｜at …」不同，轉換器要認兩種。
- 新增要登記進旗標清單的（同 AH14）：`bq_wait_<名>_<n>`（Q8）、`<線>_pick_<選項>`（Q12、Q13）、`<點>_retry`／`<點>_again`（Q9）、`angel_member`（Q10、Q17 沿用 E19）、`nectar_knows_pc`、`rg_haze_pinkfog`、`cp_mugi_trapped3`。

## 9. 問題（AJ，每題一個建議）

- **AJ1（Q1）** 給零件用 `item` 收，還是開新效果 `part`？建議：`item` 收（背包本來就同一套成疊的方式，資料與 AI 都不用學新名字），併工單 D。
- **AJ2（Q4）** 流竄 AI 的好感刪數值；LURE_EVENTS 另約 60 處同樣的寫法要不要一起改？建議：一起改（同一個缺口、同一個理由，事件稽核沒列），文件代理這一輪套。
- **AJ3（Q5）** 奪的線補「旗標名結尾的代號」，還是轉換器照夥伴展開成 12 份？建議：補引擎，併工單 A；NPC 對 NPC 的好感刪數值，改旗標或 `npc_news`。
- **AJ4（Q7）** `bond` 開頭改成 `npc` 的話題，BOND 1.x 的「玩家不用去找」改成「條件成立時，她身上多一個話題」？建議：照做。
- **AJ5（Q8）** 步驟間隔用 `later` 立非劇情旗標 `bq_wait_<名>_<n>`？建議：照做，旗標登記進清單（同 AH14）。
- **AJ6（Q9）** BOND 的失敗不寫 `fail`、刪「親密度 +1、三天後」，平淡分支由不擲的選項代替？建議：照做；QUESTS 的 18 處用兩點寫法。
- **AJ7（Q11）** 退化：DATA 14.4 不改，任務點不標次要題材、次要題材只標在選項、替代寫法用 `content_on`？建議：照做，BOND 1.x 的退化規則補一句「任務點不標次要題材，退化的替代寫法是一個 `not content_on` 的選項」。
- **AJ8（Q10）** 長期修正分四類改寫；b 類的一次現金是估的？建議：照表，金額照 E15 的基準四捨五入到 100，平衡時整批對一遍（同 AH5）。
- **AJ9（Q22）** 據點報酬改成有條件的住處（`rent: 0`）？建議：照做，cpp-data 加 4 筆住處，街區 id 等 G1′，轉換時先標 pending。
- **AJ10（Q18）** AH8 擴大成 13 處（ADULT 另有 6 處 `chain 到選項 N`：138、258、634、815、1119、1259）？建議：照 E23 的做法改，表在 Q18，文件代理這一輪一起套。
- **AJ11（Q17）** 回頭路的「拉你的人」只能寫成任一位親密度 70 的人，他的沉溺 +10／+5 刪、「七夜過五夜」改成一次 DC 18？建議：照做（任務沒有登場角色，Q5 的代號用不上）。
- **AJ12（Q14、Q16、Q19）** 擬的拼法與 id：`kasumi`、`tsubaki`、`tetsu`、`<地下層的 id>`、`ev_q_<線>_editor`、小雛的 npc id、各委託 `<線>_c_<名>`。建議：文件代理照擬的寫；轉換時對 NPC 與街區資料，對不上的照 AH4 保留角括號並標 pending。

---

## 套用紀錄（DOC-quests-apply，文件代理，2026-12-05）

照總指揮審定（檔頭）把「改內容」的部分套進設計書；轉換規則（Q2、Q3、Q8、Q9、Q11）與引擎工單 A、D 的部分（Q1、Q5 的引擎）沒有碰。`python3 tools/docs/check.py`：62 個檔案，0 個問題。

| 題 | 改了幾處 | 改在哪 | 備註 |
|---|---|---|---|
| Q4／AJ2 流竄 AI 好感（AN1 改法） | QUESTS 76 筆 `affinity <流竄 AI>` 改成計數器 `rogue_<id>` 加減（逐筆見下方「Q4 逐筆」）；`close`／`foe` 旗標改成讀計數器門檻（`rogue_<id> +2`／`−2`，媽咪 ×1.5 讀 `counter { key: rogue_mommy, min: 3 }`，借過一下 −30 改 `rogue_excuse −2`＋`rogue_excuse_rival30`）；LURE_EVENTS 92 筆仍刪（含「兩邊 ±N」等 11 處散文） | QUESTS 流竄 AI 兩部、桃桃七號、其他線；LURE_EVENTS 全篇 | 縮放：每步 |Δ|≤2（DATA 14.8），原值 ÷5 四捨五入、最少 1、最多 2；LURE 的事件都是重複事件，14.8 禁止帶 `counters`，只能刪 |
| Q7／AJ4 `bond` 開頭 | BOND_QUESTS 1.1 的說明與 JSON 例各 1、41 條線的開頭行（含澪、蕾諾拉）、一夜情通則 2、個別兩處 | BOND_QUESTS | `start.kind: npc`（她身上的話題），權重與 5 天間隔不寫；「一個存檔只走一次」保留 |
| Q10／AJ8 長期修正 | 37 處：a 店折扣 7、b 錢的倍率 14、c 權重 8、d 規則加成 8（4615 屬 E10，沒動） | QUESTS、STORY_QUESTS:158 | a 換 `favor`／店主親密度；b 換一次 `cash`／`subs`（金額是估的，見 AN2）；c 旗標加 `weight_mods`；d 換 `dc_if`／perk，沒有讀者的留旗標寫進正文 |
| AJ6 失敗不寫 `fail` | BOND_QUESTS 1.1 通則 1、一夜情通則 1 | BOND_QUESTS | 平淡分支由不擲的選項代替 |
| AJ7 退化規則 | BOND_QUESTS 1.4 補 1 條 | BOND_QUESTS | 任務點不標次要題材；替代寫法是 `not content_on` 的選項 |
| Q12 地點看選項 | 9 處 | QUESTS（pth_pilot ④、pth_ripper ④、pth_netrunner ③、pth_streamer ④、pth_idol ③⑤、cp_jo ④、oth_peach7 ③）、BOND（nb_lulu ②） | cp_jo 的 ③ 已經立了 `cp_jo_testify`／`cp_jo_paid`，不另立 `_pick_`；oth_return ② 在 Q17 |
| Q13 選項接委託 | 7 處新寫 + 1 處（pilot 戰姬的，併入 Q12）；gunner 護送本來就是「選項立旗標、下一點委託」，沒動 | QUESTS | 旗標 `<線>_pick_<名>`、委託 id `<線>_c_<名>` |
| Q14 旗標帶參數 | 11 處（含 BOND 2 處） | QUESTS、BOND_QUESTS | 照表；oth_return 的 3 處在 Q17 |
| Q15 出身 | 7 處＋共通規則 1 | QUESTS 七個開場 | `has_perk origin_<id>` |
| Q16 區域狀態 | 3 處 | QUESTS | 地下層的 id 保留角括號（AN6） |
| Q17 回頭路 | 6 處（整節重寫） | QUESTS oth_return | 沉溺 +10／+5 刪、好感減半刪、七夜過五夜改一次 DC 18 |
| Q18 跳段 | 13 處（DEFEAT 5、ADULT 8） | DEFEAT_EVENTS、ADULT_EVENTS | 加段落或直接寫結果；DEFEAT 的 masc／yuri 版加 `inherit` 行 |
| Q19 生成的人 | 3 處 | QUESTS | 兩件事件擬 id `ev_q_org_pleasure_editor`、`ev_q_fc_nectar_runaway`；小雛擬 `npc_xiaochu`（AN5） |
| Q20 擲骰、別人擲、等級的錢 | 13 處（Q17 內 2 處併算） | QUESTS | ITEMS 第 12 節的 1d3、1d6 沒改（不在本單範圍，AN7）；II、III 級的 `cash`／`bill` 固定值待查（AN4） |
| Q21 暫時狀態 | 7 處 | QUESTS | 內疚旗標靠工單 A 的結尾代號 |
| Q22 據點報酬 | 4 處（第 5 處 4170 在 Q10 d） | QUESTS | 住處 4 筆交 cpp-data，街區 id 待補 |
| Q23／AH12 吉祥物 | 4 處 | QUESTS、STORY_QUESTS | `counter { key: mascot, min: N }` |
| Q24／AH9 | 1 處 | ADULT_EVENTS | 新增 `ev_ad_well_champion` |
| Q25 | 2 處 | QUESTS | `time +8`、`cp_mugi_trapped3` |

**沒套成的與原因**

- Q4 的 LURE 小額加減（92 筆）沒有改成計數器：LURE 的事件都是重複事件（`repeat_days`），DATA 14.8 規定重複事件不能帶 `counters`，AI 與 `later` 也不能改；維持刪除（AN1）。
- Q10 的 4615（所有區的蠱惑權重 ×1.5）屬 E10，等 G6，維持原文。
- Q13 的 gunner 本來就是拆好的，沒有改。
- Q20 的兩處 ITEMS 同步：空碗已改（AN7）；白金三號的聽診在 ITEMS 只有一列價格表、沒有效果文字，沒有可改的地方。
- Q9 的 QUESTS 18 處兩點寫法、Q8、Q2、Q3、Q11：轉換規則，沒改文字。

**問題（AN，每題一個建議）**

- **AN1（Q4）**（已依審定處理）QUESTS 改成計數器；LURE 因重複事件不能帶計數器維持刪除。待 cpp-data：在 `counters.json` 補每隻流竄 AI 一個 `rogue_<id>`（建議範圍 −6～＋6、起點 0）。
- **AN2（Q10 b）** 一次 `cash`／`subs` 的金額（房租 200、抽成 800、+20% 的 1,500、訂閱 3,000 等）是估的。建議：平衡時整批對一遍（同 AH5），轉換時不要自己重算。
- **AN3（Q10 a）** 店折扣換成 `favor`／店主親密度後，縫縫診所的後台勢力 id 查不到。建議：cpp-data 轉換時查；查不到就只寫店主親密度 +50（約 −10%）。
- **AN4（Q20）** II、III 級報酬的 `cash` 固定值與 II、IV 級手術費的 `bill` 固定值沒有查到表。建議：照 E4 的三個數取中間那一級，由 cpp-data 轉換字典補。
- **AN5（Q19）** 事件 id（`ev_q_org_pleasure_editor`、`ev_q_fc_nectar_runaway`）與小雛的 npc id（`npc_xiaochu`）是擬的。建議：照擬的寫；事件本體在轉換時由 cpp-data 補進事件資料，npc 補一筆固定 NPC。
- **AN6（Q16、Q22）** 地下層的街區 id、四筆住處的街區 id 待補。建議：等 G1′，轉換時標 pending。
- **AN7（Q20）** ITEMS 第 12 節的兩件零件還寫 1d3、1d6（與 QUESTS 已改的 −2、+4 不一致）。建議：下一批文件代理順手改 ITEMS，不另開工單。
- **AN8（Q18）** DEFEAT 加段落後，masc／yuri 版的 `inherit` 行補了，但各版第三、四段的 `circles` 只寫「同本版上一段」。建議：轉換時照上一段展開，不另寫。

## 總指揮審定 AN1～AN8（2026-12-05）
- AN2～AN6、AN8 照建議。
- AN1 不照建議：被刪的流竄 AI 好感改成計數器 `rogue_<id>` 近似保留（可行時），`close`／`foe` 讀計數器門檻；同一代理接著做。
- AN7：同一代理同步 ITEMS 第 12 節。

**AN1、AN7 的結果（2026-12-05）**：QUESTS 77 筆（含 close／foe 旗標）改成計數器；ITEMS 第 12 節「空碗」吞精後自己的感載 −1d3 → −2；「白金三號的聽診」只有價格列，無可改；`check.py` 0 個問題。

**Q4 逐筆（原文 → 改寫後；行號是原檔 QUESTS.md）**

| 位置 | 原文 | 改寫後 |
|---|---|---|
| QUESTS 2899 | `affinity 媽咪 +5` | `rogue_mommy +1` |
| QUESTS 2908 | `affinity 媽咪 +5` | `rogue_mommy +1` |
| QUESTS 2920 | `affinity 媽咪 +5` | `rogue_mommy +1` |
| QUESTS 2921 | `affinity 媽咪 +10` | `rogue_mommy +2`（原 close 旗標） |
| QUESTS 2943 | `affinity 姐姐大人 +5` | `rogue_bigsis +1` |
| QUESTS 2952 | `affinity 姐姐大人 +5` | `rogue_bigsis +1` |
| QUESTS 2953 | `affinity 姐姐大人 +2` | `rogue_bigsis +1` |
| QUESTS 2956 | `affinity 姐姐大人 −3` | `rogue_bigsis −1` |
| QUESTS 2964 | `affinity 姐姐大人 +5` | `rogue_bigsis +1` |
| QUESTS 2985 | `affinity 小尾巴 +5` | `rogue_tail +1` |
| QUESTS 2990 | `affinity 小尾巴 +3` | `rogue_tail +1` |
| QUESTS 2990 | `affinity 姐姐大人 −2` | `rogue_bigsis −1` |
| QUESTS 2991 | `affinity 姐姐大人 +3` | `rogue_bigsis +1` |
| QUESTS 2991 | `affinity 小尾巴 −2` | `rogue_tail −1` |
| QUESTS 3003 | `affinity 小尾巴 +5` | `rogue_tail +1` |
| QUESTS 3024 | `affinity 借過一下 +5` | `rogue_excuse +1` |
| QUESTS 3032 | `affinity 借過一下 −30` | `rogue_excuse −2`（原 foe 旗標） |
| QUESTS 3040 | `affinity 借過一下 +10` | `rogue_excuse +2`（原 close 旗標） |
| QUESTS 3062 | `affinity 大家 +5` | `rogue_everyone +1` |
| QUESTS 3074 | `affinity 大家 −5` | `rogue_everyone −1` |
| QUESTS 3110 | `affinity 這杯我請 +5` | `rogue_treat +1` |
| QUESTS 3128 | `affinity 這杯我請 +5` | `rogue_treat +1` |
| QUESTS 3154 | `affinity 絲 +5` | `rogue_silk +1` |
| QUESTS 3163 | `affinity 絲 −2` | `rogue_silk −1` |
| QUESTS 3171 | `affinity 絲 +8` | `rogue_silk +2` |
| QUESTS 3197 | `affinity 荊棘小姐 +5` | `rogue_thorn +1` |
| QUESTS 3204 | `affinity 媽咪 −5` | `rogue_mommy −1` |
| QUESTS 3206 | `affinity 媽咪 =0` | `rogue_mommy −2`（歸零＝死對頭） |
| QUESTS 3207 | `affinity 荊棘小姐 =0` | `rogue_thorn −2`（歸零＝死對頭） |
| QUESTS 3208 | `affinity 荊棘小姐 −5` | `rogue_thorn −1` |
| QUESTS 3215 | `affinity 媽咪 +5` | `rogue_mommy +1` |
| QUESTS 3235 | `affinity 陛下 +5` | `rogue_majesty +1` |
| QUESTS 3244 | `affinity 陛下 −5` | `rogue_majesty −1` |
| QUESTS 3253 | `affinity 陛下 +10` | `rogue_majesty +2`（原 close 旗標） |
| QUESTS 3279 | `affinity 您的 +5` | `rogue_yours +1` |
| QUESTS 3287 | `affinity 您的 +5` | `rogue_yours +1` |
| QUESTS 3292 | `affinity 您的 +10` | `rogue_yours +2`（原 close 旗標） |
| QUESTS 3320 | `affinity 鎖匠 +5` | `rogue_lock +1` |
| QUESTS 3328 | `affinity 鎖匠 +5` | `rogue_lock +1` |
| QUESTS 3335 | `affinity 鎖匠 +5` | `rogue_lock +1` |
| QUESTS 3364 | `affinity 落款 +5` | `rogue_signet +1` |
| QUESTS 3381 | `affinity 落款 +5` | `rogue_signet +1` |
| QUESTS 3400 | `affinity @all_eyes +5` | `rogue_alleyes +1` |
| QUESTS 3408 | `affinity @all_eyes −3` | `rogue_alleyes −1` |
| QUESTS 3415 | `affinity @all_eyes +10` | `rogue_alleyes +2`（原 close 旗標） |
| QUESTS 3434 | `affinity 本台 +5` | `rogue_onair +1` |
| QUESTS 3488 | `affinity 噓 +5` | `rogue_hush +1` |
| QUESTS 3502 | `affinity 噓 +8` | `rogue_hush +2` |
| QUESTS 3530 | `affinity 暈 +5` | `rogue_haze +1` |
| QUESTS 3538 | `affinity 暈 −5` | `rogue_haze −1` |
| QUESTS 3565 | `affinity 到哪算哪 +5` | `rogue_roam +1` |
| QUESTS 3574 | `affinity 到哪算哪 −5` | `rogue_roam −1` |
| QUESTS 3607 | `affinity 新刊 +5` | `rogue_newissue +1` |
| QUESTS 3624 | `affinity 新刊 +5` | `rogue_newissue +1` |
| QUESTS 3643 | `affinity 再一口 +5` | `rogue_onemore +1` |
| QUESTS 3652 | `affinity 再一口 −5` | `rogue_onemore −1` |
| QUESTS 3689 | `affinity 好多手 +5` | `rogue_hands +1` |
| QUESTS 3698 | `affinity 好多手 −5` | `rogue_hands −1` |
| QUESTS 3704 | `affinity 好多手 +8` | `rogue_hands +2` |
| QUESTS 3761 | `affinity 典藏室 −3` | `rogue_curio −1` |
| QUESTS 3773 | `affinity 典藏室 +5` | `rogue_curio +1` |
| QUESTS 3774 | `affinity 還沒好 +8` | `rogue_unfinished +2` |
| QUESTS 3774 | `affinity 典藏室 −5` | `rogue_curio −1` |
| QUESTS 3775 | `affinity 典藏室 −3` | `rogue_curio −1` |
| QUESTS 3775 | `affinity 還沒好 −3` | `rogue_unfinished −1` |
| QUESTS 3809 | `affinity 嗷 +5` | `rogue_awoo +1` |
| QUESTS 3848 | `affinity 還沒好 −5` | `rogue_unfinished −1` |
| QUESTS 3883 | `affinity 都可以 +5` | `rogue_either +1` |
| QUESTS 3920 | `affinity Miss 七月 +5` | `rogue_july +1` |
| QUESTS 3921 | `affinity Miss 七月 +3` | `rogue_july +1` |
| QUESTS 3958 | `affinity 零七 −5` | `rogue_unit07 −1` |
| QUESTS 3992 | `affinity 鏘！ −3` | `rogue_hiss −1` |
| QUESTS 4070 | `affinity 下一位 +5` | `rogue_next +1` |
| QUESTS 4138 | `affinity 神父不在 −3` | `rogue_absolve −1` |
| QUESTS 4247 | `affinity 今晚幾位 +5` | `rogue_lounge +1` |
| QUESTS 4391 | `affinity 寧死不屈 +5` | `rogue_paladin +1` |
| QUESTS 4425 | `affinity 請低頭 +5` | `rogue_purify +1` |

## 總指揮審定（AN1 結果，2026-12-05）
- QUESTS 77 筆改計數器保留：認可。
- LURE_EVENTS 92 筆小額好感：重複事件依 DATA 14.8 不能帶計數器（防刷），接受刪除；原因寫進總表。關係進展由任務的計數器承擔。
- cpp-data 待辦：`counters.json` 補各流竄 AI 的 `rogue_<id>`（−6～+6，起點 0）；表格欄位「、」小瑕疵在任務轉換前清掉。
