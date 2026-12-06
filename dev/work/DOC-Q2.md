# DOC-Q2：QUESTS.md 收束成任務轉換器讀得懂的寫法

> 工單：文件代理。依據：[IMP-38](IMP-38.md)（含總指揮審定）、[AUDIT-quests](AUDIT-quests.md) Q2、Q3、Q11、Q12、DATA 第 14 節、`tools/import/lib/q_parse.py`、`q_lang.py`、`quests.py`。
> 只改 `docs/content/QUESTS.md` 與本檔；轉換器與其他文件沒有動。情節、人物、成人內容照原樣，只改寫法；沒有刪情節。
> 驗證：`python3 tools/import/quests.py --out <暫存目錄>`（不覆寫共用的 `tools/import/out/`），看 QUESTS 的線在 unresolved 裡剩什麼。

## 1. 寫法（這次統一用的封閉寫法）

| 東西 | 寫法 | 轉換器現在讀不讀 |
|---|---|---|
| 開頭 | `- **開頭**：`<kind>`；條件：<條件>；<條件>。` 說明搬到 `- **開頭的說明**：…`（轉換器不讀的欄位） | 讀（`npc` 開頭的人不是標題那一位時見 R3） |
| 任務點標頭 | `N. **名**｜at：…｜條件：a；b｜kind：`story`` 一點一個動作；拆出來的點編 `3a`、`3b` | 讀 |
| 條件 | 旗標 `` `x` ``、`` `a` 或 `b` ``（flags_any）、`` `flags_none: [x]` ``、親密度／好感「X 好感 25 以上」、信譽、沉溺、`hours`、`` `kind { … }` `` | 讀 |
| 檢定 | 本文獨立一行 `檢定：基本功 DC n。` | 讀 |
| 成功／失敗 | 各自獨立一行 `成功：…`、`失敗：…`（同一行的「失敗：」會被併進成功） | 讀 |
| 選項 | `選項：` 一行，底下 `- 名（條件，檢定）：成功：…；失敗：…` 一個選項一行；有選項的點，結果寫在每個選項裡（點的 `成功：` 不讀） | 讀 |
| 「A 或 B」的檢定（Q3） | 拆成兩個選項，各帶一個檢定 | 讀 |
| 「接著」（Q2） | 拆出下一點，`條件` 讀上一點立的旗標 | 讀 |
| 選項接戰鬥（Q12 的做法） | 選項只立 `<線>_pick_<名>`，後面接一點 `kind：combat`，條件讀那個旗標 | 選項讀；戰鬥點見 R2 |
| 戰鬥點 | 本文 `戰鬥：名 ×n（`en_…`）、…。`、`戰敗：`<類>`（不算失敗）。`、`成功：…` | 不讀（R2） |
| 結局 | `**結局**` 底下 `- **名**（`結局旗標`）：報酬（歷練點、C$、親密度、好感、物品「…」、旗標…）。` 一個結局一行；結局旗標要由某一點或選項的結果立起 | 不讀（R1） |
| 結局的說明 | 搬到 `**備註**：` 段落（不是條列，`結局` 底下的非結局條列會被當成壞結局） | — |
| 給零件 | `物品「名字」`（名字查得到 ITEMS／零件） | 讀 |

## 2. 轉換器要補的規則（交總指揮轉 IMP-44）

- **R1 QUESTS 的結局**：`**結局**` 底下的 `- **名**（`旗標`）：…` 照 BOND 的 `bond_endings` 讀，冒號後面整段用 `parse_outcome` 讀成結局的 `reward`；`complete` 照 BOND 接到立那個旗標的選項或任務點。沒有這一條，QUESTS 每一條有結局的線都 hold（q-ending）。
- **R2 戰鬥點**：`kind` 是 `combat`、`netfight` 的點，本文 `戰鬥：` 一行讀成 `foes`（每個 `` `en_…` `` 配前面的 `×n`）；`戰敗：` 讀成 `defeat`（`` `robbed` `` 這類戰敗事件的類，要一張類 → `df_` id 的對照，或文件寫 `df_` 全名）；`等級：` 讀成 `grade`。現在一律 node-shape。
- （其餘見第 4 節，邊做邊補）

## 3. 逐列紀錄

| 出處 | 原本 | 改成 | 為什麼 |
|---|---|---|---|
| org_hive 開頭 | `start: { kind: auto, requires: {…} }`＋括號說明＋起始住處 | `` `auto`；條件：`has_perk { perk: origin_hive }` ``；說明搬到「開頭的說明」 | 開頭欄的散文讀成條件會壞 |
| org_hive ② | 成功、失敗同一行 | 失敗另起一行 | 同一行的失敗被讀成成功的一部分 |
| org_hive ③ | `choice`，接 `combat` 或 `check`；選項「要野良好感 25」；接著機械 DC 13 | ③ choice（講道理帶交涉 DC 10、條件「野良好感 25 以上」）；③a 自己動手 `combat`（讀 `org_hive_pick_fight`）；③b 何伯的電梯 `check`（讀 `org_hive_part`） | Q2、Q12 |
| org_hive ③b | 成功 鄰里 +3、何伯 +5；結局「`org_hive_lift` 時何伯另 +5、鄰里 +3」 | ③b 成功 鄰里 +6、何伯 +10 | 結局的條件式報酬移到立那個旗標的分支，總量不變 |
| org_hive ④ | `story`，選項寫在一行（「／」隔開） | `choice` 兩個選項，完成旗標與 `time +8` 兩邊都寫 | 一行的選項讀不出來；有選項時點的成功不讀 |
| org_hive 結局 | 完成：C$240；阿蓮、小麥 +5；條件式報酬；獨特零件另一列；說明一列 | `- **完成**（`org_hive_done`）：歷練點 20；C$168；…；物品「十二樓」`；說明搬到備註 | R1；C$240 是總額，① 已先付 C$72（共通規則），結局付剩下的 C$168 |
| 出身七條、第一週 開頭 | `start: {…}`＋說明 | 同 org_hive | 同上 |
| 出身六條 結局 | 「完成：`org_x_done`。…計數器：無」＋「獨特零件」一列＋說明 | 一行結局（C$168＋物品「…」）＋備註；「計數器：無」不寫 | R1；同 org_hive |
| org_corp ② | at 四十二番街・萬華鏡街頭棚外 | 四十二番街・上城段（萬華鏡街頭棚外） | 設施在 LAYOUTS 3.1 上城段 F2 |
| org_corp ③ | choice 接 combat 或 check；接著潘妮問錄影 | ③ 三選項（講道理帶交涉 DC 13）；③a 打一場 `combat`（戰敗自訂 → 失敗分支立 `org_corp_item_lost`、`org_corp_recall`）；③b 潘妮的錄影 choice（同意：素材（日常）、潘妮 +3），立 `org_corp_tape`；④ 讀 `org_corp_tape` | Q2、Q12；「東西留著時另設 `org_corp_item_kept`」移到兩個留住東西的分支 |
| org_corp ③b 拒絕 | 「親密度不變」 | 拿掉 | 沒有效果的字讀成效果會擋 |
| org_corp ③「前公司的好感 +3」 | 原樣 | 原樣（hold） | 存檔沒有記是哪一家：Q-1 |
| org_nomad ② | 機械 DC 10，或操縱 DC 10 | 兩個選項各帶一個檢定 | Q3 |
| org_nomad ③ | choice 接 check 或 combat；接著買家（交涉 DC 13 或收九成） | ③ 兩選項（繞進貨櫃城失敗立 `org_nomad_pick_fight`）；③a 橋上的戰鬥；③b 夜市碼頭的買家 choice（收下九成：付 C$24）；結局「少付時 C$216」改成那個選項付 C$24 | Q2、Q12；條件式報酬移到分支 |
| org_nomad ④ | 選項一行 | 兩個選項，完成旗標兩邊寫 | 同 org_hive ④ |
| org_nomad 結局 | 一桶燃料記在瑪拉帳上（下週帳單的燃料免一次） | 搬到備註 | 沒有「免一次帳單」的效果（R 項 R4） |
| org_pleasure ① | at 四十二番街・中城（半夢） | 中城段・北（半夢） | LAYOUTS 3.2 F1 |
| org_pleasure ③ | at 帶子街，或半夢；choice 接 combat、check 或成人場景；接著記憶卡 | ③ 不寫 at，三選項只立 `_pick_`；③a 帶子街 check（隱匿 DC 13，失敗立 `org_pleasure_fight`）；③b 戰鬥；③c 代班 story（`event_seed`，Q19 的原文搬進本文）；③d 陪酒 check（表演 DC 13）；③e 記憶卡 choice（留備份：素材（醜聞））；完成旗標 `org_pleasure_got` 串起來 | Q2、Q12；「關掉成人題材時改成陪酒」：沒有 `content_on` 條件（工單 A 還沒有），陪酒寫成一直都在的第三個選項（近似，不刪） |
| org_pleasure ④ 等「自己的住處」 | at `block` …（自己的隔間）等 | 不寫 at，條件加 `at_home` | 住處照建角，不是固定街區；`at_home` 是已註冊的條件 |
| org_oldport ①② | at 舊港（海棠樓 1F）、舊港（賭船「福星」） | 舊港・碼頭（…） | LAYOUTS 4.1 碼頭 F1、F2 |
| org_oldport ② | check 加一行選項（收不收消息） | ② check；②a 奈奈的消息 choice（立 `org_oldport_asked`） | 一點一個動作 |
| org_oldport ③ | 四個做法；「沒砸攤時胭脂堂好感 +2」在結局 | 三個不動手的選項各帶檢定、胭脂堂好感 +2；動手拆 ③a | 條件式報酬移到分支；「攤子被打翻時陸伯 −5」要看戰鬥的格子，留在 ③a 本文 |
| org_oldport ④ | 「請了奈奈的茶時，小人情消掉」 | 三選項：請喝茶／不請（沒收消息）／人情先欠著（收了消息：`owed 奈奈 small`） | 人情改在 ④ 才記，請了茶就不記；效果一樣 |
| org_sakura ② | 表演 DC 10，或機械 DC 10 | 兩選項 | Q3 |
| org_sakura ③ | 四個做法（含「交涉 DC 13，或威嚇 DC 13」）；`weekday` 日；接著燈唱歌；燈的人氣 +2 | ③ 特攻姬／女僕公會／自己處理；③a 說服、嚇走、打一場；③b 戰鬥；③c 四首歌 story（`popularity { key: npc_akari, amount: 2 }`）；`time { weekday: [6] }` | Q2、Q3（拆兩層，選項不超過四個，不刪）；`weekday` 日的寫法現在讀不到（R5） |
| org_under ① | at 地下層中層（探員的書店） | 地下層・書店街（探員的書店） | LAYOUTS 41.4 F1 |
| org_under ② | 介面 DC 10，或定力 DC 10 | 兩選項 | Q3 |
| org_under ③ | at `net` 舊網節點；choice 接 netfight 或 combat | ③ 在月台市（身體放的售票亭）；③a netfight、③b combat、③c 撈回來的東西 story | 舊網節點是隨機的網內地圖，不能當 at；netfight 在人站的地方開（DATA 14.4） |
| org_under 結局 | C$240（其中 C$40 是兩顆普通的電池） | C$128；物品：標準電池-100 兩個 | 委託錢扣掉先付；「普通的電池」對 ITEMS 的「標準電池-100」 |
| org_week1 | at「最近的潛艙店」「照路數」「自己的住處」；② 沒有檢定卻是 check；③「機械或縫紉那一類」；⑤ 照路數的兩種 | ①②④⑤ 不寫 at；② 改 choice（現金 C$40／帳戶 C$34）；③ 機械 DC 10（CRAFTING：武器與護甲都用機械）、`at_home`；⑤ 兩個選項；⑥ `at_home`、`time { weekday: [0] }`；每點加「歷練點 5」；結局 C$150 | 說明的「每一點的獎勵」寫進每一點；「第一個中間人親密度 +1／+3」照出身，資料寫不出（Q-1） |
| 路數八條 開頭 | `start.kind: npc`（某人在某處）；條件 `a`、b；…；說明接在後面 | `` `npc`（某人在某處）；條件：`a`；b；地點 ``；說明搬到「開頭的說明」 | 開頭的人不是標題那一位（R3）；`block`、`board` 開頭的地點與牆報文字沒有讀法（R8） |
| pth_gunner ①③④⑤⑦ | 「喬在隊上時」寫在成功裡；③ combat 接 choice；④ 失敗同一行；⑦ choice 接 combat | ③ combat＋③a 烙鐵的下場 choice（活的 C$1200／淹死的 C$600）；④ 失敗另起一行（立 `pth_gunner_escort_hard`）；⑤ 選項帶物品「鳴鸞」；⑦ choice＋⑦a combat（物品「柊」）；「喬在隊上時：喬親密度 +3」原樣 | Q2、Q12；隊友在場的附加結果見 R6 |
| pth_pilot ① | `hours` 退潮（6～10）；機械或運動；`fail` 接 combat | `hours` 6～10；兩個選項（失敗立 `pth_pilot_alarm`）；①a 回收無人機 combat | 時段寫法；Q3；Q2 |
| pth_pilot ③ | at `net` 殘骸子網；netfight 接同步 DC 16 接 choice；真白的反應寫成選項 | ③ netfight（at 鏽帶・機甲墳場）；③a 撐住連線 check（真白在隊上時 +5，R6）；③b 雲雀 choice（物品「雲雀」；C$500＋敘述） | 固定子網沒有 at 的字典（R7），netfight 在人站的地方開；真白的那一條「不改選項」，不是選項 |
| pth_pilot ④ | 4a～4c 縮排在 ④ 底下、`requires:` 寫法、行內 kind；4c「打一場，或付 C$15,000」 | 頂層 ④a～④d；④c 拼裝 choice（付 C$15000）＋④d 黑拳場 combat；三副骨架各帶 `mech_grant { frame: mf_mustang_3 / mf_idol_warrior_mech_3 / mf_jury_mech_3 }` | 結局的「機甲一具」看骨架而定，寫在拿到骨架的那一支；III 級照這條線的等級（Q-3）；戰姬的 `hizakura −1`、拼裝的無宿眾好感 +5 從結局表移到那一支 |
| pth_pilot 結局 | 骨架表＋「報酬：機甲一具；設計圖「再開一次」；歷練點 60」 | 一行結局（物品「再開一次」）＋備註（表留著） | R1 |
| pth_ripper ①②③ | 「醫療 DC 13，接著義體學 DC 13」；「調查 DC 13；接著義體學或介面 DC 16，或付 C$300」；check 接 combat | ① 醫療＋①a 義體學；② 調查（95 折寫成敘述）＋②a 三選項；③ 醫療（成功 saved、失敗 lost）＋③a 剪刀 combat（兩種都打，立 `pth_ripper_fought`） | Q2、Q3 |
| pth_ripper ④ | 選項括號寫條件與「或付 C$4,000」；4a～4c 行內 | ④ 四選項（推薦信要 `pth_ripper_platinum_saved`；借器材要縫縫親密度 40 以上；自己買付 C$4000）；④a 筆試、④b 實作、④c 開店、④d 面試 | Q2、Q3；澄的筆記寫成 R6 |
| pth_ripper 結局 | 三個結局各帶說明；住處的 Q22 說明 | 三行結局＋備註 | R1 |
| pth_netrunner ②③④⑤ | at `net` 暗礁／沉船帶／夜鶯子網；③a、③b 行內；④ 成功裡依老師分歧；⑤ 三個檢定串起、失敗接 netfight | ②④⑤ 不寫 at（地名進本文）；③ 兩選項、③a／③b；④ 委託＋④a 伊萊莎 story、④b 回聲 choice（`wall +1`／回聲 −10），都立 `pth_netrunner_lesson`；⑤ 三點各一個檢定、任一失敗立 `pth_netrunner_caught` → ⑤c 點名簿 netfight | 隨機網內地圖不能當 at；Q2 |
| pth_performer ① | 選項帶 `adult_scene`、兩階段檢定寫在一個選項裡；「馴化 +1（`bridge`）」 | 戴晶片（`puppet_amnesia`）／不戴；①a 表演、①b 誘惑或交涉；`bridge { param: docility, amount: 1 }`；收入 ×1.5 寫成敘述 | 選項括號的 `adult_scene` 讀不了（場景沒有寫欄位，對象由程式生成，同 org_pleasure 的 Q19 做法要另開事件，Q-4）；馴化是 `bridge` 效果的 docility |
| pth_performer ②③④ | 兩個檢定串起、失敗接 combat；③ check 接 choice 接 combat | ② 表演 13＋②a 表演 16（失敗 → ②b combat）；③ 審核＋③a 名單＋③b 散場三選項（婉拒拆誘惑／交涉）＋③c 被看穿 combat；④ 定力＋④a 表演 | Q2、Q3；「打過的話」與沒打的兩支都給夢露 +5 與「借來的臉」（原文的成功兩支都算） |
| pth_fixer ① | 派工擲骰：`allies: true`、那件事的基本功、DC 12 | `檢定：派工 DC 12（`allies: true`…）` 原樣（hold） | 基本功沒有定，轉換器也不讀 check 的 `allies`（R11） |
| pth_fixer ②③ | 「街頭直覺 13 接交涉 16，或交涉 19」＋一行選項；③ 三選項接 combat、成功失敗寫在點上 | ② 兩選項＋②a 交涉＋②b 交給誰；③ 三選項；③a 陶三 combat（物品「懷錶」；打輸立 `pth_fixer_lost_fight`）；③b 放走或交給陸伯；③c 打輸之後賠或不賠 | Q2、Q3、Q12；「打輸而且不賠」拆成 ③c |
| pth_fixer ④ | 條件「clean 且搶手，或 messy 且頂尖」；三題寫在一行；過幾題決定報酬；奈奈的位子 | ③d／③e 兩個邀請點（各一組條件，都立 `pth_fixer_invited`）；④～④b 三題（第二題「答應」立 `pth_fixer_betrayed`）；④c 奈奈；④d～④g 依過題數立 `pth_fixer_ninth`／`pth_fixer_ninth_half` | 條件沒有「或」的組合，拆成兩點；過題數用旗標組合判斷 |
| pth_fixer 結局 | 八人各 +10（過兩題 +5）；名冊容量 +1 等 | 兩個結局（全過／過兩題，後者也立 `pth_fixer_ninth`）＋空著的椅子（「八位中間人的親密度歸零」原樣，R10）；名冊與派工 +1 搬到備註 | R1；名冊容量、派工人數、親密度歸零沒有效果（R10）；「千早」寫全名「白鷺千早」才查得到 |
| pth_streamer ②③④ | 兩個檢定串起＋一行選擇；素材沒寫類型；③ 贏輸寫在一行；4a～4c 行內 | ② 隱匿＋②a 街頭直覺（素材（犯罪）、物品「第一則」）＋②b 三選項；③ 成功／失敗兩行；④ 三選項＋④a～④c；公信力照原樣 | 鎮溺隊上銬的現場，類型選犯罪（Q-4）；訂閱、公信力寫成 `subs`、`credibility`（DATA 效果表有）；隊友忠誠見 R10 |
| 中間人八條（fx_） 通則 | 標頭「at `block` X｜條件：…｜kind `story` → 委託副本。本文」；條件「認識 X」「X 親密度 20」；`- ✕` 條列當選項；成功寫成條列「完成：…」；結局是表 | 標頭照第 1 節（本文另起一行）；「認識 X」→ `knows { npc: … }`；「X 親密度 20 以上」；選項放進 `選項：`；成功／失敗兩行；結局改一行一個＋備註（表裡的說明搬到備註） | Q2；條件與結局的封閉寫法；「千早」寫「白鷺千早」才查得到 |
| fx_lian ①～⑤ | ① story → 委託副本（含預付檢定）；② 借款的週帳單與還清寫在選項說明；③ check → netfight、佐伯遙的路、改帳；④ 湊錢「擇一或併用」；⑤ 說服檢定與兩棟塔 | ① 預付檢定＋①a 委託；② 兩選項（還清的規則寫成敘述）＋②a 送帳本＋②b 帳本最後幾頁；③ 兩選項（佐伯遙：`owed 佐伯遙 small`）＋③a 朱筆 netfight（失敗立 `fx_lian_failed`）＋③b 改帳；④ 四選項（付 C$4000／陸伯、夢露的中人情 `has_favor`＋`favor_spend`，size `mid`／竄改 → ④a 委託）；⑤ 三選項（紅格的 DC 16 拆成另一個選項） | Q2、Q13；「擇一或併用」寫成每一個方法都湊得到全部（近似）；八週還清與拖欠是帳單的事，沒有任務點可以掛，`fx_lian_repaid`／`fx_lian_late` 由帳單立（R10） |
| fx_monroe ①～④ | ① 三個做法寫在條列、「一律設」；② 委託的成功失敗寫在條列；④ 守住是輿論戰、遷走接委託、`fx_monroe_burned` 時強度 3、輸了才被收走 | ① 三選項，每一支都立 `fx_monroe_offer3`、歷練點 20；② 成功／失敗兩行；③ 三選項；④ 三選項＋④a 守住（沒燒過）、④b 守住（燒過，失敗立 `fx_monroe_lost`）、④c 遷走委託 | 一點一個動作；沒燒過時輸了原本沒寫結果，不補（備註） |
| fx_chihaya ①～⑤ | ① 接接新點（Q13 說明）；④ 交手是行內戰鬥、橘靜離開後的祕密在條列；⑤ check＋opinion，拉三票、獨立要「贏＋至少一票」 | ①＋①a 委託；④ 三選項（每一支都立 `fx_chihaya_secret`、歷練點 35）＋④a 放水的一番 combat；⑤ 三選項＋⑤a～⑤c 三位金章女僕（交涉或中人情）＋⑤d 輿論戰（至少一票才開）＋⑤e 一票也沒有 → 留下 | Q2；票數用旗標判斷 |
| fx_chihaya ③ | 「槿進名冊候選（`roster_add`，銅章女僕，主職名媛 2 階）」 | 原樣（hold） | 槿不在 NPCS，沒有 id（Q-5） |
| fx_kuga ①～⑤ | ① 委託裡的踩點檢定立旗標；② choice → check；③「玩家選陸伯、薇薇安或瑪拉」；⑤ 升上去「或交涉 DC 19 並花一個中人情」、辭職的 DC 依旗標 | ① 踩點 check（看懂了久我 +5，原本在委託完成時給）＋①a 委託；② 三選項＋②a 盤查；③ 三選項＋③a 告訴誰（三位各一個選項）；⑤ 三選項＋⑤a 升上去兩條路＋⑤b 辭職兩個 DC | Q2、Q3；+5 的時機從完成移到踩點（近似） |
| fx_kuga ③、pth_fixer、fx_eliza ② | 「其他七位中間人的親密度歸零」「伊萊莎親密度歸零」 | 原樣（hold） | 沒有「歸零」的效果（R10） |
| fx_lu ①～④ | ② 查謊、認帳（交涉或威嚇）、失敗接戰鬥、照實判或改判；③「一律設」；④ 奈奈「要 `cp_nana_own_door`，或奈奈親密度 60」、沈克有 `fx_lu_bought` 免檢定 | ② 調查＋②a 兩選項＋②b 阿豹 combat＋②c 判；③ 兩選項都立 `fx_lu_ledger_seen`；④ 四選項（奈奈的「或」拆兩個）＋④a 沈克兩條路；結局的大人情 `owed_to_pc { who: npc_lubo, size: big }`（三個結局都給，原本「同上」） | 條件沒有「旗標或親密度」的組合，拆成兩個選項 |
| fx_viv ②④ | ② 檢定寫在條列；③ 贏／輸寫在條列；④ 依 `fx_viv_mood` 的值決定要不要說服 | ② 兩選項（公信力 `credibility { amount: 2 }`；心情停兩週寫成敘述）；③ 成功／失敗兩行；④ 三選項（被抹黑時回去要說服）；心情的規則留在本文 | 旗標的值（`return`／`destroy`）不能當條件（R14） |
| fx_mara ③～⑤ | ③ 找人與帶回；④ 三段檢定與第三段的戰鬥寫在一點；⑤ 兩個選項都立 `fx_mara_map_rose`；結局「再加 `fx_mara_map_pc`」 | ③ check＋③a 三選項；④～④b 三段各一點＋④c 灰十字 combat；⑤ 選項一另立 `fx_mara_end_rose`；兩個結局（主角也有一份：C$3000） | 兩個選項立同一個旗標時，結局的 `complete` 分不開，加一個結局旗標 |
| fx_eliza ①～⑤ | ① 一週的考題；② 三選項；③ 三個檢定與「淹水結束前沒過完」；④ 委託；⑤ at `net` 粉牆前 | ① check；② 三選項；③～③b 三個檢定（最後一個拆誘惑／罐頭）；「沒找到」的時限寫在本文；⑤ 不寫 at、三選項（告發過的不能一起過去） | 城市大事與它的結束寫不成條件（R13）；舊網節點的地圖 ITEMS 沒有（Q-5） |
| pth_idol | `weekday` 日；人氣 +n；`flags_any`；選項 `requires: favor {…}`；③a～③d 行內；⑤a／⑤b 寫成條列；結局的人氣減半 | `time { weekday: [6] }`；`popularity { key: $pc, amount: n }`；「`a` 或 `b` 或 `c`」；③ 三選項；頂層 ③a～③d；⑤／⑤a 兩點同一件副本；兩個結局（平手或敗：人氣 +7，也立 `pth_idol_bigstage`） | 人氣的條件、城市大事的條件沒有讀法（R12、R13）；④ 的物品與計數器移到兩個選項 |
