# 總指揮審定（2026-12-05；收束、用近似代替刪除）

- AS1～AS8 全部照建議。AS1 開小單 M7-engine-E（區與街區的常駐修正），引擎名額空出時派。
- 塞不進去・大量 9 題與少量 73 處：照報告改寫（文件代理 DOC-sliceC-apply），轉換規則交 cpp-data。
- 另：DISTRICTS 1.3「每處要地有自己的子網」改成與 SITES 1.3 一致；AS8 的內海固定地點延後。

---

# AUDIT-sliceC：切片 C（世界與人）轉換前的內容覆蓋稽核

> 工單：AUDIT-sliceC（cpp-architect，2026-12-05）。流程：[import-plan](import-plan.md) 末段「匯入流程追加」（順序：事件 → 任務 → 技能 → **切片 C** → 街區版面）。**只稽核，不改程式，不改設計書。**
> 決定權：使用者 2026-12-05 交給總指揮。每題只給一個建議；少量象限逐筆寫「出處｜原文 → 改寫後」，審定後交文件代理或 cpp-data。
> 收束原則（dev/project.md）：預設改寫內容配合引擎；只有大量而且改寫會明顯傷到設計的才補引擎。用近似做法代替刪除。切片 C 沒有技能類內容，不套 AUDIT-skills 的例外。
> 已決定的題直接引用：D4（區的曝露度容忍、獸化態度、增援、子網色先寫文字）、D5（版面先用佔位）、G1′、G4、G6′、I1（八個區 id）、R1、R3、R5／R6、E5（擲骰改固定值）、E6／AH10（等街區 id）、E10（城市的大事沿用 G6）、E22、AJ9／Q22（四筆條件住處等街區 id）、FACTIONS 6.2（區的敵對值倍率，GP7）。

**切片 C 的範圍**（import-plan 第 5 節第 7 步）：`district`、`block`、`site`、`area`、`job`、`residence`、`shop`、`fixer`，加上 `npc` 的骨架（id、名字、年齡、性別、勢力、職業、住處、`note`；結構欄位逐項列「文件沒寫」，G6′）。
出處：DISTRICTS 1～12、SITES 1～11 與 16、LIFE 2.4、DOWNTIME 4 與 7.2、TRADE 2 與 4.2、FIXER 1、NPCS 2～7、9、10。
不重做的：物品、事件、任務、技能、輿論對手與詞條、敵人。格子版面（`map`、F／E／G／M／P／L 標記）另有「街區版面」稽核，這裡只在需要時提一句。

## 0. 先看結論

| # | 題目 | 象限 | 件數 | 建議 | 工作量 |
|---|---|---|---|---|---|
| AUD-S1 | id 沒寫（街區、橋接區、要地、任務區域、打工、住處、15 位 NPC） | 塞不進去・大量 | 140 | 文件加 id 欄（照 SITES 16 的做法），別的文件等的 id 一起填 | 文件小單 |
| AUD-S2 | 街區的設施只有名字 | 塞不進去・大量 | 375 項 | 名字 → `facility_type` 的字典；沒有功能的裝飾加一個通用種類 `landmark`（資料） | 轉換規則＋字典 |
| AUD-S3 | 出口「→」指到車站、要地、任務區域 | 塞不進去・大量 | 約 25 | 改成設施（`transit_stop`、要地入口、任務區域入口）；只有指到街區的寫 `exits` | 轉換規則 |
| AUD-S4 | 街區的事件傾向（主題權重、白天／夜晚） | 塞不進去・大量 | 39 塊＋外環公路 | **補引擎（小）**：區與街區的常駐修正 `mods` | 新小工單 M7-engine-E |
| AUD-S5 | 街區的「人」 | 塞不進去・大量 | 39 塊 | 併進該區 `npc_gen` 的職業權重；具名的人進他自己的住處與行程 | 轉換規則 |
| AUD-S6 | NPC 骨架的欄位散在散文裡（`kind`、性別、勢力、住處街區、行者的路數階數） | 塞不進去・大量 | 80 位 | NPCS 加一張資料對照表 | 文件代理 |
| AUD-S7 | 要地入口的條件是散文 | 塞不進去・大量 | 56 個入口 | 對到現有條件；旗標名由文件補 | 轉換規則＋文件小單 |
| AUD-S8 | 打工的各階段沒寫 | 塞不進去・大量 | 19 份 | 文件補各打工的階段表；轉換器照 4.1a 通則給預設 | 文件代理 |
| AUD-S9 | 打工沒有雇主，但升階要雇主的親密度 | 塞不進去・大量 | 16 份 | 能從 DISTRICTS 12 找到雇主的寫雇主；其餘 `affinity: 0`，用附帶欄那個勢力的好感當 `extra` | 轉換規則 |
| AUD-S10～S16 | 塞不進去・少量（七題） | 少量 | 57 | 逐筆改寫（第 5 節） | 文件代理／cpp-data |
| AUD-S17～S18 | 無法生效・少量（兩題） | 少量 | 16 | 逐筆改寫（第 6 節；7 條搭 AUD-S4 的工單） | 文件代理 |

無法生效・大量：**沒有**。要地各層的權限層（75 層）照 SITES 1.3 是「只存、不讀」的設計，不算缺口。

**要補的引擎只有一項**：AUD-S4 的「區與街區的常駐修正」（第 7 節）。它把區域狀態現有的修正鍵（`events`、`fame_mult`、`live_audience`、`scan`、`checks` 等）開放給 `district` 與 `block` 常駐地寫，讀者一個都不用改。AUD-S18 有 7 條區域規則也搭這一項。工單 C（委託連動）與 DD 系列（戰鬥）**都碰不到**切片 C 的缺口，所以不併入，另開小單。其餘的題都改內容或寫轉換規則。

## 1. 範圍、方法、分界

- **對照**：`engine/data/schemas/{district,block,site,area,job,residence,shop,fixer,npc}.json`；各功能的載入檢查（`features/world/model.ts`、`features/sites`、`features/work/model.ts` 與 `index.ts`、`features/home/model.ts`、`features/trade/model.ts`、`features/fixer`、`features/npcs/model.ts` 的 `npcEntryProblems`）；`core/rules/district.ts`（`districtStatesAt`、`districtMods`、`districtEventMult`、`districtCheckParts`）；`features/security/index.ts` 的 `districtMult`。條件與效果用 `createKernel(allFeatures())` 實際列出：條件 124 種、效果 129 種。
- **計數單位**：一筆內容（一塊街區、一份打工、一位 NPC），或一個寫法出現的一處（一個入口、一項設施）。街區、設施、出口與入口用腳本掃 SITES 的表，誤差約一成；少量的題逐行看過。
- **分界**：同一種缺口 15 處以上算大量。
- **塞不進去**：照原文寫會被載入檢查擋下（必填欄沒有、id 查不到、`kind` 沒寫），或者沒有欄位可以放。**無法生效**：有欄位可以寫，但沒有人讀，或者讀了也不會照原文發生。
- **現況**：`engine/data` 沒有任何區、街區、要地、打工、住處、店或中間人（示意包在 `ui/src/data/demo`）。NPC 有 109 筆，其中 67 筆是只有 id 與名字的佔位，42 筆是流竄 AI。

## 2. 引擎現在能寫什麼

| 種類 | 寫得進去的（不用改） |
|---|---|
| `district` | `grade`（單一整數）、`price_mult`、`step_minutes`、`blocks`、`factions`、七個文字欄；功能多讀的 `hostility_mult`（FACTIONS 6.2 已寫；冠冕 ×2、番街 ×0.5、伊甸園與蜜糖會照常、市警在舊港 0）、`market`（TRADE 4.2 的行情，例：鏽帶燃料 0.5） |
| `block` | `kind`（街區／橋接區）、`exits {to, arrive}`、`facilities {type, name, npc?, open {time, weekday}}`、`look`。觸發點 `enter_block`／`enter_bridge` 帶 `where.block`；區域狀態可以只封幾座橋 |
| `site` | 樓層（`access` 只存）、`hazard`（九號塔的「每過一個階段感載 +10，定力 DC 13，失敗沉溺 +2」照寫）、入口 `{from: 街上的設施 | 另一處要地的一格, land, requires, fight, alarm_minutes}`、`guards`、`reinforce`、`memory`。打輸照戰敗事件（贏的那方勢力的預設），緋櫻塔「打輸是被捕」走這條 |
| `area` | 全部，含 `flood.tide`、`rotate`、`regen`、`refresh.state` |
| `job` | `modes`（人偶館的晶片與清醒）、`wage_formula`（第七棚）、`cut`、`uniform`（白手套的 `own` 加 `wearing { style }`）、`days {weekday, time}`（帝國座週四深夜）、`stages` |
| `residence` | `pay`（cred／cash／either／favor 擇一）、`requires`（屋頂村的野良好感、別墅的風格）、`shop_ok`、`garage`、`comfort`、`conceal`、`layouts`（沒寫用內建版面） |
| `shop` | `type`、`owner`、`backer`、`fixed`、`launder` |
| `fixer` | `kinds`、`cut`、`min_rep`、`backer` |
| `npc` 骨架 | `age`（18 以上或不寫）、`gender`（五種）、`faction`、`occupation`、`home {district, block?}`。**寫了其中任何一欄，`kind` 就是必填**；`kind: runner` 另外要 `paths [{path, slot, tier 1～5}]` 而且要有主職 |

## 3. 塞不進去・大量

### AUD-S1　id 沒寫（140 筆）

- **前因後果**：引擎每一筆都要 id，文件只有名字。別的地方已經在等這些 id：事件的醒來街區、井與熔爐的街區（E6／AH10）、四筆條件住處（AJ9／Q22）、交通線的站（R5／R6，DISTRICTS 1.2.1「站待街區」）、NPC 的 `home.block`、打工的 `facility: 街區/標記`、店的 `block`。
- **件數**：街區 39、橋接區 31、要地 18（17 處加布丁的遊樂場）、任務區域 9（只有垃圾滑道有 `ar_chute`）、打工 19、住處 9、NPC 15。另外 65 位 NPC 照名字對得上引擎現有的 id，其中鈴蘭、布丁、凪、多莉 4 位在 DATA 的範例裡已經有 id（`npc_suzuran` 等）。真正要新取的是第 9 節 4 位小隊長與第 10 節 7 位傳奇人物。
- **建議**：文件代理照 SITES 16「`id` 欄」的做法，在 SITES 2～11、DOWNTIME 4.1 與 7.2 的表各加一欄 id，在 NPCS 加到 AUD-S6 的對照表裡。前綴照引擎範例：`b_`、`st_`、`ar_`、`jb_`、`rs_`。填好之後同一張單把 E6／AH10、AJ9 的 pending 換掉。轉換器不自己生成 id，因為別的文件要引用它們。

### AUD-S2　街區的設施只有名字（375 項）

- **前因後果**：`facilities` 每一項要 `type`（`facility_type` 的 id）與一個 F 標記。SITES 的表只寫名字：39 塊共 375 項，其中粗體地標 66、出口「→」91、其餘 218。SITES 16 已經寫了「每一種設施出現在哪些區」，大部分能對上 46 種現有的種類。菜園、水塔、鴿舍、神龕、壞掉的電梯這類**沒有功能的地方**沒有種類可用。
- **建議**：cpp-data 建一份字典（名字 → 種類 id），先用 SITES 16 的「出現在哪些區」那一欄。沒有功能的地方新增**一種**通用的 `landmark`（只顯示名字，不開任何功能）。`facility_type` 是可以蓋掉的資料，不碰引擎（AS6）。F 標記等街區版面稽核。開門時間照「白天／夜晚」那一欄寫 `open.time`；只在城市的大事時開的（緋夜祭的同人攤）照 E10 標 pending。

### AUD-S3　出口「→」指到的不是街區（約 25 處）

- **前因後果**：`exits.to` 只能是街區。91 個箭頭裡約 66 個指到街區或橋接區，其他約 25 個指到地鐵或輕軌的站（13）、要地的入口（約 6，例：「→ 機電層的檢修門」「→ 水下殘骸的入水點」）、任務區域的入口（6，例：「→ 貨櫃迷宮」）。
- **建議**：轉換規則。指到站的寫成 `transit_stop` 設施，站 id 照 R5／R6。指到要地的寫成一個設施，再由要地的 `entries[].from {block, facility}` 指回來。指到任務區域的寫成設施，由 `area.entrance` 指回來。「通勤巴士站」「外環巴士」要先查 DISTRICTS 1.2.1 有沒有這兩條線；沒有就寫成一般的 `transit_stop`，名字照原文。

### AUD-S4　街區的事件傾向（39 塊＋外環公路）

- **前因後果**：SITES 1.2 要每一塊街區給九個主題各一個權重（1～3），白天與夜晚各一份（例：天井市場「生活³ 交易² 衝突¹」，夜晚「衝突²」）。`block` 沒有欄位可以放；導演的權重只乘區域狀態的 `events`。沒有這一項的話，同一區的每一塊街區抽到的街頭事件都一樣，而街區之間的差別本來主要就靠它。
- **件數**：39 塊，其中幾乎每塊都有夜晚的變化；DISTRICTS 1.2 的外環公路另寫一份。橋接區只寫「事件的種子」，那是事件內容，不在這裡算。
- **建議**：**補引擎（小）**，見第 7 節與 AS1。內容照 SITES 1.2 的對照表把主題換成六類（生活 → favor；衝突、盤查、勢力 → trouble；交易 → trade；媒體 → opportunity；網路、怪談 → rumor；誘惑 → desire）。兩個主題落在同一類時取高的那個。寫成 `block.mods.events: [{ when?, categories, mult }]`，`when: night` 那一筆只寫和白天不一樣的。
- **為什麼非補不可**：改寫的路只有「寫進 `look` 給 AI 看」，那樣主題權重完全不生效，39 塊街區的差別也沒了。引擎端只要讓 `districtStatesAt` 多吐一筆常駐的狀態，所有讀者（`districtEventMult` 等）都不用改。

### AUD-S5　街區的「人」（39 塊）

- **前因後果**：每一塊街區的「人」欄寫了生成居民的類型（例：天井市場「攤販、主婦主夫、下工的社畜、野良信差、收租無人機」）。生成的規則 `npc_gen` 一區只有一筆，不分街區。NPC_SYSTEM 5.1 的出沒表是引擎照住處、工作與勢力自己填的。
- **建議**：轉換規則，不補引擎。把同一區每塊街區的「人」併成該區 `npc_gen` 的職業權重：每出現一次加 1；勢力詞（孤星連、野良）加到勢力權重。具名的人（「；阿蓮」）寫進那位 NPC 的 `home` 或之後的 `haunts`。白天與夜晚「人換成誰」的部分寫進街區的 `look`。代價是生成的人不會照街區分布，只照區分布；NPC_SYSTEM 5.1 的作息模板會照設施種類把人帶到對的地方，近似得過去。

### AUD-S6　NPC 骨架的欄位散在散文裡（80 位）

- **前因後果**：骨架要 `age`、`gender`、`faction`、`occupation`、`home`。只要寫了其中任何一欄，引擎就要求 `kind`（citizen、runner、staff），runner 另外要路數與階數。NPCS 的狀況如下：
  - 年齡在標題的括號裡。沒有年齡的 5 位（桃桃七號、蕾諾拉、兔子、狐面、澪）照 import-plan 不填。
  - 性別只有 1.1 節「外觀裡要寫明」的規則。
  - 勢力寫在標題的頭銜裡，要對 id。
  - 住處是一段散文，要對到區與街區。
  - `kind` 沒寫。
  - 路數寫在標題「｜槍手／機師」，約 25 位（夥伴 12、小隊長 4、傳奇 7 等），但都沒有階數。
- **建議**：文件代理在 NPCS 第 1 節後面加「資料對照表」，一人一列：id、`kind`、性別、勢力 id、住處（區／街區 id）、路數與階數。判法寫在表頭，給使用者抽看（AS3）：
  - 標題有路數的是 runner。
  - 中間人與固定站在設施的店主是 staff（NPC_SYSTEM 第 1 節）。
  - 其餘是 citizen。
  - 階數照 NPC_SYSTEM 4.7 住處那一區難度的下限，傳奇人物主職 5，全部標「暫定」。
  - 住在要地裡的人（蕾諾拉、白薇等）`home.block` 寫那處要地在街上的入口那一塊。
- 結構欄位（`bridge`、`sink`、`tendencies`、`haunts`、`affinity_gates`、`secret.gate`）不在骨架裡，照 G6′ 逐項列「文件沒寫」，見第 8 節。

### AUD-S7　要地入口的條件是散文（56 個入口）

- **前因後果**：18 處要地共 56 個入口（例：九號塔「屋頂的門（野良帶路）；機電層的管線（何伯的圖）；破壞正門（警備局 10 分鐘到）」）。`requires` 要寫成條件，而散文多半沒有旗標名。落在哪一格（`land`）等版面。
- **建議**：
  - 轉換規則對到現有的條件：好感用 `favor`；沉溺 60 用 `sink`；要錢用 `money`；時段用 `time`；契約人用 `contract`；有車用 `has_vehicle`。
  - 「破壞」「硬闖」的寫 `alarm_minutes`，分鐘照原文。
  - 散文裡的「野良帶路」「何伯的圖」「社員證（緋櫻線 ④）」由文件代理補旗標名：QUESTS 已有的照用，沒有的照 `site:<id>:<事>`。
  - 寫不出來的 8 處列在第 5 節 AUD-S14。

### AUD-S8　打工的各階段沒寫（19 份）

- **前因後果**：`stages` 必填，要有每一階的名字、倍率、`need`，第三階另外有 `extra`、`adult`、`tags`。DOWNTIME 4.1a 只有通則：
  - 倍率 1／1.5／2.5；第二階 30 小時、親密度 20；第三階 72 小時、親密度 40，另加一個條件。
  - 前十三份「至少七份」三階段，只列了八個名字，最後一個帶「等」。
- **建議**：
  - 文件代理在 4.1a 後面補一張「各打工的階段表」：每份寫幾階、各階的名字、多的附帶效果、第三階的 `extra`（豔名、標籤或事件旗標），以及從哪一階起是成人。
  - 補好之前，轉換器先給預設：名字寫「第一階段／第二階段／第三階段」，`need` 照通則，`extra` 不寫，標「暫定」。
  - 前十三份哪幾份是三階段，由文件把「等」寫明。

### AUD-S9　打工沒有雇主，但升階要雇主的親密度（16 份）

- **前因後果**：`need.affinity` 大於 0 而沒有 `employer`，載入檢查會擋（`features/work/index.ts`）。DOWNTIME 4.1 只有縫縫診所、露露餐館、月曆工坊三份看得出雇主。
- **建議**：轉換規則（AS4），逐筆見下表。DISTRICTS 12 的中間人就在那間店的，雇主寫中間人。其餘寫 `affinity: 0`；附帶欄寫了某個勢力的好感時，第二、三階的 `extra` 寫那個勢力的好感 ≥ 20／40；沒寫勢力的只看時數。

| 出處 | 原文（地點） | 改寫後 |
|---|---|---|
| DOWNTIME:100 | 天井市場 搬貨 | `affinity: 0`，只看時數 |
| DOWNTIME:101 | 桃子屋蜂巢店 夜班 | `affinity: 0`；第三階的 `extra` 照 AUD-S8 的表 |
| DOWNTIME:103 | 潛艙店（各區） | `affinity: 0` |
| DOWNTIME:104 | 過載 吧台、舞台 | `affinity: 0`；第三階 `extra` 用番街豔名（照 AUD-S8） |
| DOWNTIME:105 | 半夢 人偶館 | `employer: npc_monroe`（DISTRICTS 12：半夢的媽媽桑） |
| DOWNTIME:106 | 第七棚 感官帶拍攝 | `affinity: 0` |
| DOWNTIME:107 | 白手套 女僕咖啡（女僕公會好感） | `employer: npc_chihaya`（DISTRICTS 12：白手套的店長） |
| DOWNTIME:108 | 電器街 修理鋪 | `affinity: 0` |
| DOWNTIME:109 | 夜市碼頭 卸貨（胭脂堂好感） | `affinity: 0`；`extra: favor rouge ≥ 20／40` |
| DOWNTIME:110 | 熔爐 陪練（無宿眾好感） | `affinity: 0`；`extra: favor chrome ≥ 20／40` |
| DOWNTIME:111 | 薔薇驛 修車（野薔薇好感） | `employer: npc_mara`（DISTRICTS 12：薔薇驛的車隊長） |
| DOWNTIME:112 | 月台市 帶路 | `affinity: 0` |
| DOWNTIME:115 | 自由鐘勞軍團（星旗好感） | `affinity: 0`；`extra: favor starbelle ≥ 20／40` |
| DOWNTIME:116 | 墳場表演場（星旗好感） | `affinity: 0`；`extra: favor starbelle ≥ 20／40` |
| DOWNTIME:117 | 帝國座 午夜騎兵 | `affinity: 0`；第三階 `extra` 用上城段豔名（照 AUD-S8） |
| DOWNTIME:118 | 藍月汽車旅館（野薔薇好感） | `affinity: 0`；`extra: favor rose ≥ 20／40` |

## 4. 無法生效・大量

沒有。

## 5. 塞不進去・少量（逐筆改寫）

### AUD-S10　區的欄位（7）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| DISTRICTS:231 | 舊港 等級「I～II」 | `grade: 1`（AS2：取下限）；II 級的部分由委託與遭遇的敵人等級帶 |
| DISTRICTS:234 | 鏽帶「II～III」 | `grade: 2` |
| DISTRICTS:235 | 地下層「淺層 II，中層與深層 III」 | `grade: 2`；中深層的難度由要地與任務區域自己的等級帶（廢棄資料中心 III、聖堂 III～IV、貓道迷宮、排水道） |
| DISTRICTS:250 | 地下層 物價「人情與現金晶片」 | 照 TRADE 4.2 寫 `price_mult: 1.5`；付法交月台市集的規則（`shop_type.platform`，TRADE 4.4，AX）。AX 的規則如果已經乘了 1.5，這裡就不寫，免得乘兩次 |
| DISTRICTS:243 | 蜂巢 主要勢力「孤星連、野良、緋櫻銀行（房東）」 | `factions: [lonestar, nora, hizakura]` |
| DISTRICTS:246 | 冠冕區「理事會各家」 | `factions: [hizakura, starbelle, nectar, kaleido, nightingale, eden]`（CORPORATIONS 第 1 節的七席，緋櫻兩席） |
| DISTRICTS:248 | 玻璃岸「富人、夜宴社、黑泉」 | `factions: [banquet, blackspring]`；「富人」寫進 `rulers` |

### AUD-S11　打工的附帶效果與營業日（9）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| DOWNTIME:109 | 夜市碼頭「10% 碰上掃蕩」 | 打工範圍的事件（觸發點 `work`、`requires: job_stage { job: <夜市碼頭> }`，機率交範圍表），掃蕩照事件寫（AS5） |
| DOWNTIME:112 | 月台市「每 8 小時 30% 得一個小人情」 | 同上的打工事件，效果 `owed_to_pc`（小人情） |
| DOWNTIME:118 | 藍月「每班 20% 記下一則『誰和誰來過』的傳聞」 | 同上的打工事件，效果 `rumor` |
| DOWNTIME:113 | 露露餐館「每班另有小費 1d6×5」 | `perks: [cash +20]`（E5：1d6 → 4） |
| DOWNTIME:110 | 熔爐「生命值 −2d6」 | `perks: [hp −7]`（E5：2d6 → 7） |
| DOWNTIME:108 | 電器街「那間店的零件 −5%」 | `perks: [affinity <那間店的店主> +1]`（TRADE 9 的好感折扣近似）；店主照 AUD-S1 的店表 |
| DOWNTIME:114 | 月曆工坊「畫好的機鼻會開出城，星旗的人認得那張臉」 | `perks: [flag nose_art_model]`，星旗的事件之後讀它 |
| DOWNTIME:115 | 勞軍團「只在勞軍團巡演的那幾天開」 | `days: { weekday: [5, 6] }`，設施 `open` 同；巡演改成城市的大事之後照 E10 換成條件 |
| DOWNTIME:116 | 墳場表演場「只在有表演賽的週日」 | `days: { weekday: [6] }`（每個週日都當成有表演賽） |

### AUD-S12　住處（3）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| DOWNTIME:398 | 防空室 週租「300，或每月一個中人情」、收「現金、人情」 | `rent: 300, pay: cash`；人情那一條寫進 `look`（`pay` 只收一種） |
| DOWNTIME:392 | 四號塔的單位 收現金「樓長收」 | `pay: either`（何伯收現金） |
| DOWNTIME:394 | 高樓層的打通戶「樓長收」 | `pay: either` |

### AUD-S13　店（6）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| TRADE:19～35 | 十七種店的表；引擎資料的 `shop_type` 只有 4 種 | 轉換器照表出其餘 13 種 `shop_type`：`catalog`、`buys`、`grade_max`、`cash`、`scan_registered`；`shop_mult: 1`、`temper` 不寫（暫定） |
| TRADE:23 | 槍店 收現金「熔爐收」 | 拆成 `gun_shop`（不收）與 `gun_shop_cash`（收），熔爐那間用後者 |
| TRADE:24 | 義體店「刀巷裡黑的那幾間收」 | 同上拆兩種，刀巷的黑店用 `_cash` |
| TRADE:25 | 電器街「一半的店收」 | 同上拆兩種，各店照 AUD-S1 的店表選 |
| TRADE:26 | 服飾店「依區」 | 同上拆兩種，舊港、四十二番街、天井市場的用 `_cash` |
| TRADE:34 | 家具行「天井市場收」 | 同上拆兩種，天井市場那間用 `_cash` |

### AUD-S14　要地（16；六種小缺口，最多的一種是等級範圍 6）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| SITES:424 | 機電層「I～II 級」 | `grade: 1`（AS2） |
| SITES:425 | 琉璃宮「II～IV 級」 | `grade: 2`；3F 以上的守衛用 III～IV 級的敵人 |
| SITES:426 | 井「I～II 級」 | `grade: 1` |
| SITES:433 | 水下殘骸「III～IV 級」 | `grade: 3` |
| SITES:434 | 蜜腺療養院「III～IV 級」 | `grade: 3` |
| SITES:439 | 聖堂「III～IV 級」 | `grade: 3` |
| SITES:122 | 琉璃宮「正門（1F～2F 誰都進得去，往上要會員等級）」 | 兩個入口：正門落 1F、不設條件；會員入口落 3F，`requires` 會員旗標。2F 往 3F 的樓梯口放一個 G 守衛（沒有會員要硬上就得打）。樓層 `access` 只存不讀 |
| SITES:234 | 夜鶯核心機房「從內海正面打穿企業環礁的夜鶯島」 | 入口從服務層的設施進，`requires: flag nightingale_island_open`；內海那一段的任務或事件寫這個旗標（入口不能從內海來） |
| SITES:374 | 星旗前進基地「荒地那側的圍牆缺口」 | 入口從機甲墳場那塊街區的設施進（和荒地邊緣同一處），`requires: flag starbase_gap_known`（入口不能從任務區域來） |
| SITES:162 | 緋櫻映畫本社「屋頂（浮空車）」 | `requires: vehicle_owned`（浮空車那一型）；從冠冕區或櫻町有停機坪的設施進 |
| SITES:329 | 外海平台「自己的船」 | `requires: vehicle_owned`（船）；從遊艇碼頭的設施進 |
| SITES:274 | 熔爐「交過路費從大門進」 | `requires: money`；扣錢由第 1 層的 `enter_floor` 事件做（入口本身不扣錢） |
| SITES:313 | 蜜腺療養院「掛號（要錢）」 | 同上：`requires: money`，掛號費由 `enter_floor` 事件扣 |
| SITES:287 | 水下殘骸「要潛水裝備；氧氣每走一格消耗 1；只能用近戰與魚叉類；槍械命中 −4」 | 入口 `requires: has_item`（潛水裝備）；氧氣改成各層的 `hazard.resist`（體格＋運動，失敗加感載）近似；武器限制寫進 `look`（戰鬥不讀場地的武器限制） |
| SITES:92 | 機電層「蒸氣與漏電是陷阱」 | 各層 `hazard.resist`（反應＋運動 DC 13，失敗加感載）；要地沒有 P 陷阱格。「動了配電整個蜂巢停電」由事件加區域狀態 `power_out` |
| SITES:135 | 井「坑裡的規矩是不准帶槍」 | 「報名當選手」那個入口加 `requires: not has_item`（槍類），`blocked_text` 寫規矩；壞了規矩的後果由事件寫 |

### AUD-S15　任務區域與中間人（10）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| SITES:500 | 懸崖下的走私洞 入口「廢教堂的地下、遊艇碼頭的海蝕洞」 | `entrance` 寫廢教堂的地下；海蝕洞寫成漲潮會淹的下層，在 `look` 裡交代（`entrance` 只能一個） |
| SITES:503 | 貓道迷宮「要野良好感才讀得懂記號」 | `requires: favor nora ≥ 20`（讀不懂記號就走不進去；近似） |
| NPCS:67 | 阿蓮「討債、找人和護送」 | `kinds: [ct_type_collect, ct_type_rescue, ct_type_escort]`；不寫 `backer`；`cut: 0.1`（AS7，下同） |
| NPCS:90 | 夢露「蜜罐、挖角，以及幫人偶逃出契約」 | `kinds: [ct_type_honeypot, ct_type_poach, ct_type_rescue]`；`backer: honey` |
| NPCS:113 | 千早「保鑣、滲透、和偶像有關」 | `kinds: [ct_type_escort, ct_type_steal_data, ct_type_promote]`；`backer: maids` |
| NPCS:136 | 久我「緋櫻不方便自己做的事」（DISTRICTS 12「背刺率也高」） | `kinds: [ct_type_assassinate, ct_type_sabotage, ct_type_seize, ct_type_steal_data]`；`backer: hizakura`；背刺率寫進 `pitch` |
| NPCS:159 | 陸伯「幫派糾紛、走私、仲裁和借錢」 | `kinds: [ct_type_collect, ct_type_escort, ct_type_sabotage]`；`backer: rouge` |
| NPCS:182 | 薇薇安「醜聞、偷拍和公關滅火」 | `kinds: [ct_type_expose, ct_type_smear, ct_type_firefight]`；不寫 `backer`（已離職） |
| NPCS:205 | 瑪拉「走私、護送和載具」 | `kinds: [ct_type_escort, ct_type_seize]`；`backer: rose` |
| NPCS:228 | 伊萊莎「竄網的委託，以及所有和牆有關的事」 | `kinds: [ct_type_steal_data, ct_type_erase, ct_type_tamper, ct_type_mind, ct_type_salvage]`；不寫 `backer` |

`min_rep` 八位都沒寫，就不寫（人人都見）。

### AUD-S16　橋接區的通行限制（6）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| DISTRICTS:50 | 冠冕門・南「沒有憑證會被攔」 | 橋接區的 `enter_bridge` 事件「閘門」：`requires: not flag crown_pass`。選項：假身分（表演檢定）、掉頭（`move` 回來處）、硬闖（`hostility hizakura +10`）。坐地鐵的閘門照常掃橋 |
| DISTRICTS:51 | 櫻門「同上」 | 同上 |
| DISTRICTS:52 | 海岸公路「車才順；走路的人會被問」 | `enter_bridge` 事件：`requires: not has_vehicle`，私人保全問話 |
| DISTRICTS:61 | 外環公路「車才走得了」 | 同上；走路要很久的部分交給版面（橋接區畫長） |
| DISTRICTS:59 | 東門「查貨不查人」 | `enter_bridge` 事件：`requires: has_item`（違禁標籤）。選項：交出（`gear_take`）、賄賂（`cash −`）、跑（反應檢定） |
| DISTRICTS:60 | 南門「無宿眾收過路費」 | `enter_bridge` 事件：付錢（`cash −20`）或打（`fight`，無宿眾） |

這六件寫進 EVENTS_CITY 街頭的橋接區那一段。那裡已經有同類事件的，只改它的條件，不另寫。

## 6. 無法生效・少量（逐筆改寫）

### AUD-S17　區域規則沒人讀（13）

前 7 條搭 AUD-S4 的常駐修正（AS1）。後 6 條沒有讀者，改寫或寫成文字。28 條區域規則裡另外 15 條不用處理，見第 8 節。

| 出處 | 原文 | 改寫後 |
|---|---|---|
| DISTRICTS:330 | 番街「不查身分、不問來歷」 | `district.mods: { scan: -1 }`；敵對值減半那一半已在 FACTIONS 6.2 |
| DISTRICTS:331 | 番街「豔名漲得快」 | `mods: { fame_mult: 1.5 }`（數字暫定） |
| DISTRICTS:396 | 冠冕「全程掃描」 | `mods: { scan: 2 }`；曝露度與風格那一半照 D4 |
| DISTRICTS:398 | 冠冕「直播無效：訊號被擋，除非先拿下一個控制節點」 | `mods: { live_audience: 0.01, reach_mult: 0.01 }`；控制節點那一半由要地裡的委託自己寫 |
| DISTRICTS:429 | 舊港「過載倒在路邊很危險：拆體客的事件機率大幅提高」 | `mods: { events: [{ ids: [拆體客的街頭事件], mult: 2 }] }`；「倒在路邊」由事件自己的條件管 |
| DISTRICTS:489 | 鏽帶「訊號差：網路時有時無；快駭的距離縮短；直播斷斷續續；天使急救不保證到」 | `mods: { live_audience: 0.5, checks: [{ tags: [快駭的檢定標籤], amount: -2 }] }`（距離縮短改成難度近似；標籤由工單確認）；急救那一半寫進 `customs` |
| DISTRICTS:491 | 鏽帶「豔名與風格的效果大減」 | `mods: { fame_mult: 0.5 }`；風格那一半寫進 `customs`，列入 D4 (b) |
| DISTRICTS:365 | 櫻町「觀光客稅：風格不是櫻町系時，物價再 ×1.2」 | 寫進 `customs`；交易不讀主角的風格，列入 D4 (b)（和曝露度容忍同一類：區對主角外表的反應） |
| DISTRICTS:428 | 舊港「天使急救加收費：到場時間加倍，帳單加倍」 | 寫進 `customs`；引擎的天使急救只有會員旗標與戰敗事件，沒有時間與帳單，列入 D4 (b) |
| DISTRICTS:526 | 地下層「沒有治安，也沒有急救」 | 治安：`district.hostility_mult: { police: 0 }`（照舊港市警的寫法）；急救寫進 `customs` |
| DISTRICTS:460 | 玻璃岸「打倒一個住戶，就開始倒數：他們幾乎都有白金會員」 | 寫進 `customs`；玻璃岸街頭打架的事件結局加一則「天使急救的白金隊趕到」的後續 |
| DISTRICTS:362 | 櫻町「兩套治安：大街來警備局，巷子來特攻姬」 | 櫻町的盤查事件分兩組：大街那幾塊（劇場通、電器街）寫 `requires: in_block`，用警備局；巷子那幾塊（千本通、神社坡）用特攻姬 |
| DISTRICTS:528 | 地下層「越深越怪：深層的舊網節點會主動連上你的橋」 | 深層幾塊街區寫 `block.mods: { events: [{ tags: [舊網], mult: 2 }] }`（搭 AS1） |

### AUD-S18　住處的特色沒人讀（3）

| 出處 | 原文 | 改寫後 |
|---|---|---|
| DOWNTIME:396 | 貨櫃屋「拆體客事件 +」 | 居家事件裡拆體客的那幾件加 `weight_mods`：`all [at_home, in_district oldport]` ×2（`has_home` 不分是哪一處；舊港只有這一處住處） |
| DOWNTIME:398 | 防空室「自帶獨立電源；沒有天使急救」 | 寫進 `look`；停電（`power_out`）照常影響這裡（近似）；急救照地下層的 `customs` |
| DOWNTIME:395 | 千本通的老公寓「特攻姬的町費含在房租裡」 | 寫進 `look`；引擎沒有町費，GANGS 的町費本來就只是設定 |

## 7. 大量象限要補的引擎：合併方案與工作量

**只有一項：區與街區的常駐修正**（AUD-S4，加上 AUD-S17 的 7 條）。

- **能力**：
  - `district` 與 `block` 多一個選填的 `mods`。形狀是區域狀態修正鍵的子集：`events`、`checks`、`fame_mult`、`live_audience`、`reach_mult`、`work_mult`、`travel_mult`、`scan`、`trade`、`goods`。`hostility_mult` 不收，因為區已經有自己的那一欄。
  - `events` 的 `when: night／day` 照區域狀態的寫法。
- **讀法**：`core/rules/district.ts` 的 `districtStatesAt` 多放兩筆**常駐**的項目：那一區的、主角所在街區的。讀者全部經過這個函式，所以都不用改：豔名的 `adjust`、直播、交通的閘門掃描、`districtEventMult`、`districtCheckParts`、行情。條件 `district_state` 與區資訊畫面上「進行中的狀態」不列常駐的項目。
- **載入檢查**：重用區域狀態的修正檢查（同一個函式），掛在 world 功能的 `districtProblems`、`blockProblems`。
- **併入哪裡**：工單 C（委託連動與階段）與 DD 系列（戰鬥）的檔案和規格都不同，併不進去。建議**另開小單 M7-engine-E**（L4 一個函式、兩個載入檢查、測試），或者和 D4 (b) 的待辦（區的常駐欄位：曝露度容忍、獸化態度、增援時間）排在同一張。工作量小，不擋切片 C 的其他轉換：街區先不寫 `mods`，工單做完再補。

## 8. 其他觀察

- **AS 以外不用處理的區域規則**（15 條）：
  - 已經能寫的：蜂巢的鄰里（`neighborhood`）、房租（帳單）、冠冕的敵對值加倍（番街「不問」的敵對值那一半也在這裡，另一半算在 AUD-S17）、舊港的「沒人會來」（FACTIONS 6.2、R3）、鏽帶的距離（`step_minutes`）、無橋的人多（`npc_gen` 與敵人的 `bridge`）、地下層的人情（月台市集）、玻璃岸僕人的門（要地入口）。
  - D4 已經決定寫文字的：櫻町的耳朵、冠冕的增援、玻璃岸的風格。
  - 只是事件題材，寫進 `customs` 就夠的：番街的店規、櫻町推誰、舊港的規矩、地下層的光線。地下層的光線交給街區版面的 `dark`，等版面稽核確認。
- **NPC 結構欄位**（G6′，不在骨架裡，之後逐項列）：
  - 79 個秘密的 `secret.gate` 都沒有旗標，和世界書 81 條 `reveal` 等的是同一批任務旗標。
  - 傳奇人物 4 位的行程在要地裡（嵐在緋櫻塔 4F、宵在核心機房 B1、黑爾與莫里森在星旗前進基地），`haunts` 只能寫到街區與設施，要寫成「入口那一塊街區」。
  - 夥伴的路數階數另見 NPC_SYSTEM 10.3 的關係線。
- **文件互相矛盾**：DISTRICTS 1.3 說「每處要地有自己的子網」，SITES 1.3 說要地沒有子網（使用者 2026-12-05 拿掉 `subnet`）。要地一覽的「蕾絲」欄因此只剩文字。建議文件代理把 DISTRICTS 1.3 那一句改掉。
- **SITES 13 的內海固定地點**（大街、樂園島、暗礁、前台，約 10 塊網內街區、約 40 間店）：import-plan 的 `block` 列只寫 SITES 2～9，`shop` 列卻寫了 SITES 13。網內街區要用 `block` 加上 `net_site(kind: block)`，而 `block.district` 必填，八個區 id 裡沒有內海。見 AS8。
- 已寫好、只等 id 的：AJ9 的四筆條件住處、E6／AH10 的醒來街區、R5／R6 的站。AUD-S1 填好之後一起換掉 pending。

## 9. 問題（AS，每題一個建議）

**AS1. 要不要補「區與街區的常駐修正」**
- 前因：39 塊街區與外環公路的事件傾向，以及 7 條區域規則（豔名、掃描、直播、事件權重），都沒有欄位可放。區域狀態已經有一模一樣的修正鍵，只是只有臨時發生的狀態能用。
- 建議：**補**，另開小單 M7-engine-E（第 7 節）。
- 後果：補了以後，街區之間的事件有差別，番街、冠冕、鏽帶的規則也會生效，L6 的讀者一個都不用改。不補的話，這 47 處只能寫成文字，同一區的每一塊街區抽到一樣的街頭事件。

**AS2. 等級寫成範圍（區 3、要地 6）取哪一級**
- 前因：`district.grade` 與 `site.grade` 都是單一整數，文件寫「I～II」「III～IV」。
- 建議：**取下限**，高的那一段由守衛、遭遇與委託的敵人等級帶。
- 後果：剛進得去的時候 DC 與報酬照下限，所以前期玩家走得進去；深處照樣危險，因為守衛的等級各自寫。缺點是同一處要地裡事件給的錢照下限算。

**AS3. NPC 的 `kind` 與行者的階數怎麼定**
- 前因：骨架只要寫了年齡、性別、勢力、職業、住處其中一欄，引擎就要 `kind`；行者還要路數與階數。80 位都沒寫。
- 建議：文件代理在 NPCS 加資料對照表（AUD-S6），判法如下，全部標暫定，使用者抽看：
  - 標題有路數的是 runner。
  - 中間人與店主是 staff。
  - 其餘是 citizen。
  - 階數照 NPC_SYSTEM 4.7 住處那一區的下限，傳奇 5。
- 後果：骨架馬上載得進去，生成、互動、名冊照 `kind` 走。階數偏低的人之後要逐位調高，但不會擋任何事。

**AS4. 打工沒有雇主時，升階的條件寫什麼**
- 前因：16 份打工看不出雇主；`need.affinity` 大於 0 又沒有雇主，載入時會擋。
- 建議：照 AUD-S9 的表。DISTRICTS 12 的中間人就在那間店的，雇主寫中間人；其餘 `affinity: 0`，附帶欄有勢力的，用那個勢力的好感 ≥ 20／40 當 `extra`。
- 後果：升階不再是「和老闆變熟」，而是「做滿時數」或「和那個勢力變熟」。勢力好感本來就是這幾份打工的附帶效果，所以升階和做這份工作本身連得上。

**AS5. 機率型的附帶效果怎麼寫**
- 前因：`perks` 每班必給，沒有機率。有三份打工寫了機率（10% 掃蕩、30% 小人情、20% 傳聞）。
- 建議：改成打工範圍的事件（觸發點 `work`，條件 `job_stage`），機率交範圍表，和桃子屋的「深夜事件」同一個做法。
- 後果：機率與冷卻照導演統一管，掃蕩也能有選項。這三件要寫進 EVENTS_CITY 的打工一段，事件數 +3。

**AS6. 沒有功能的地方新增 `landmark` 設施種類**
- 前因：375 項設施裡，菜園、水塔、鴿舍、神龕這類沒有種類可用。
- 建議：在 SITES 16 加一列 `landmark`（只顯示名字，不開功能），資料加一筆 `facility_type`，不碰引擎。
- 後果：街區上的地標都留得住，AI 與畫面看得到名字；點進去沒有選項。不加的話只能刪掉，街區會變得只有店。

**AS7. 中間人的抽成**
- 前因：`fixer.cut` 必填，FIXER 與 NPCS 都沒有寫每一位抽幾成；示意包用 0.1 與 0.15。
- 建議：八位一律 `cut: 0.1`（暫定，待平衡），`kinds` 照 AUD-S15 的對照。
- 後果：委託的到手數字八位一樣。久我「報酬全城最高」由他發的委託等級帶，不靠抽成。之後要做出差別，只改這一個數字。

**AS8. SITES 13 的內海固定地點算不算切片 C**
- 前因：網內街區與店要掛在一個區底下（`block.district` 必填），八個區 id 裡沒有內海；import-plan 的 `block` 列本來就只寫 SITES 2～9。
- 建議：**延後到內海那一批**（和 `net_site` 一起），切片 C 的 `shop` 只做現實的店。
- 後果：切片 C 不必決定「內海要不要是第九個區」。大街的構裝店、皮店要等內海那一批進包，修構裝與改化身的設施在那之前只在示意包裡有。


## 套用紀錄（DOC-sliceC-apply，2026-12-05，文件代理）

審定的「改內容」部分套到設計書：共 142 筆改動，按題分組如下，每筆都是「出處｜原文 → 改寫後」。純轉換規則（AS4 的轉換方式、AS5 的機率寫法等）沒有寫進文件，只把結果落在資料欄與表。`python3 tools/docs/check.py`：0 個問題。

動到的檔：`docs/world/SITES.md`、`docs/world/DISTRICTS.md`、`docs/world/NPCS.md`、`docs/systems/DOWNTIME.md`、`docs/systems/TRADE.md`、`docs/systems/DATA.md`、`docs/content/EVENTS_CITY.md`、`docs/content/ADULT_EVENTS.md`、`docs/content/QUESTS.md`、`docs/log/DECISIONS.md`、`dev/work/import-plan.md`、本檔。


### S1（18）

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 2～9 街區表 | 39 塊街區只有名字 → 加 id 欄：蜂巢 b_hive_atrium、b_hive_tower4、b_hive_west、b_hive_east、b_hive_rooftop；四十二番街 b_kabuki42_upper、_mid_north、_mid_south、_knife_alley、_lower、_hotel_slope；櫻町 b_sakuramachi_theater、_senbon、_denki、_dorms、_shrine_hill；冠冕區 b_crown_plaza、_garden、_shore、_service；舊港 b_oldport_pier、_night_market、_container_city、_warehouse、_crater_bay；玻璃岸 b_glass_shore_villas、_club_street、_marina；鏽帶 b_rustbelt_east_gate、_factory_town、_rose_station、_mech_graveyard、_boneyard；地下層 b_under_platform_market、_drain_hall、_relay、_bookstreet、_backbone、_sanctum_front |
| SITES 2.1～9.2 要地小節的資訊行 | 17 處要地（加 4.3 布丁的遊樂場）沒有 id → 資訊行開頭加「id：…｜旗標前綴：…」：st_tower9／t9、st_mech_layer／mech、st_ruri／ruri、st_well／well、st_hizakura_hq／hzk、st_service_annex／annex、st_pudding_arcade／pudding_arcade、st_hizakura_tower／tower、st_night_core／ngc、st_paradise／eden、st_forge／forge、st_wreck／wreck、st_sanatorium／nectar、st_platform／platform、st_refinery／refinery、st_starbase／star、st_datacenter／dc、st_cathedral／cathedral（旗標前綴沿用 EVENTS_CITY 已用的 t9、mech、ruri、well、hzk、tower、ngc、eden、star、refinery、dc；新取 annex、forge、wreck、nectar、platform、cathedral） |
| SITES 10 要地一覽 | 17 處要地沒有 id → 加 id 欄（同第 2～9 節資訊行的 id） |
| SITES 11 任務區域表 | 9 個任務區域沒有 id（只有垃圾滑道有 `ar_chute`） → 加 id 欄：ar_chute（已有）、ar_empire_basement（帝國座的地下）、ar_shrine_bunker（神社坡的防空洞）、ar_service_shaft（維修井）、ar_container_maze（貨櫃迷宮）、ar_smuggler_cave（懸崖下的走私洞）、ar_boneyard_deep（骨場深處）、ar_wasteland_edge（荒地邊緣）、ar_cat_maze（貓道迷宮）、ar_rain_drain（雨季的排水道） |
| SITES 15 資料範例 | id 寫 `hive_atrium`、`hive_tower9`、`hive_mech_layer`、`hive_rooftop`，屋頂入口條件 `favor nora 20` → 範例換成 `b_hive_atrium`、`st_tower9`、`st_mech_layer`、`b_hive_rooftop`（橋接區 `br_hive_outer_stairs`），屋頂入口條件 `flag site:t9:nora_guide`，與正文一致 |
| DISTRICTS 1.2、1.3 橋接區兩張表 | 12 處大區之間的橋接區、19 處區內的橋接區沒有 id（共 31） → 加 id 欄（前綴 `br_`，`kind: bridge`）：冠冕門・南 br_crown_gate_south、櫻門 br_sakura_gate、海岸公路 br_coast_road、燈籠巷 br_lantern_alley、鏽梯 br_rust_stairs、下城口 br_lower_gate、高架橋下 br_overpass、運河橋 br_canal_bridge、千本通南口 br_senbon_south、東門 br_east_gate、南門 br_south_gate、外環公路 br_ring_road；外牆樓梯 br_hive_outer_stairs、暗巷 br_kabuki42_back_alley、坡道 br_kabuki42_slope、拱廊 br_sakuramachi_arcade、石階 br_sakuramachi_stone_steps、空橋電梯 br_crown_sky_lift、貨梯 br_crown_freight_lift、棧橋 br_oldport_boardwalk、林蔭道 br_glass_shore_avenue、接駁船 br_glass_shore_shuttle、公路 ×3 br_rustbelt_road_factory／_rose／_graveyard、貓道 br_under_catways、豎井 ×4 br_under_shaft_relay／_books／_backbone／_sanctum、隧道 br_under_tunnel |
| DISTRICTS 12 中間人一覽 | 八位中間人沒有 `fixer` id → 加資料欄：fx_alian、fx_monroe、fx_chihaya、fx_kuga、fx_lubo、fx_vivian、fx_mara、fx_bookshop（前 7 個沿用示意包與 QUESTS 的寫法，伊萊莎照欄位表範例 `fx_bookshop`） |
| DOWNTIME 7.2 四號塔的單位 | 沒有 id → `rs_hive_tower4` |
| DOWNTIME 7.2 屋頂村的鐵皮屋 | 沒有 id → `rs_hive_roof_shack` |
| DOWNTIME 7.2 高樓層的打通戶 | 沒有 id → `rs_hive_high_unit` |
| DOWNTIME 7.2 千本通的老公寓 | 沒有 id → `rs_sakura_senbon_flat` |
| DOWNTIME 7.2 貨櫃屋 | 沒有 id → `rs_oldport_container` |
| DOWNTIME 7.2 下城的臨街公寓 | 沒有 id → `rs_kabuki42_lower_flat` |
| DOWNTIME 7.2 防空室 | 沒有 id → `rs_under_bunker` |
| DOWNTIME 7.2 薔薇驛的車庫 | 沒有 id → `rs_rustbelt_garage` |
| DOWNTIME 7.2 臨海的別墅 | 沒有 id → `rs_glass_shore_villa` |
| DATA.md 範例 | `job_stitch_assistant` → `jb_stitch_assistant`（與 jb_ 前綴一致） |
| DATA 1.1 NPC id 表 | 缺 11 位（奧黛特、阿蟹、菫、潔絲、嵐、黑爾、宵、赤鳶、諾瓦、卡門、莫里森） → 補 npc_odette、npc_axie、npc_sumire、npc_jess、npc_arashi、npc_hale、npc_yoi、npc_akatobi、npc_nova、npc_carmen、npc_morrison |

### S4/AS1（1）

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 1.2 | 事件傾向「生活³ 交易² 衝突¹」只有寫法，沒有資料欄 → 補「資料寫法（待工單 E）」：`block.mods.events: [{ when?, categories, mult }]`；九個主題換六類（生活→favor；衝突、盤查、勢力→trouble；交易→trade；媒體→opportunity；網路、怪談→rumor；誘惑→desire），同類取高；權重 2、3 寫 mult 1.5、2（暫定）；夜晚用 `when: night`；街區先不寫，等工單 E |

### S14/AS2（1）

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES:424、425、426、433、434、439 | 機電層「I～II 級」、琉璃宮「II～IV 級」、井「I～II 級」、水下殘骸「III～IV 級」、蜜腺療養院「III～IV 級」、聖堂「III～IV 級」 → 要地一覽加「資料的 `grade`」欄取下限：機電層 1、琉璃宮 2、井 1、水下殘骸 3、蜜腺療養院 3、聖堂 3（其餘單一級照原文：九號塔 2、緋櫻映畫 3、奉公課 4、緋櫻塔 5、夜鶯 4、樂園 4、熔爐 3、外海 4、精煉廠 3、星旗 4、資料中心 3）；琉璃宮 3F 以上的守衛用 III～IV 級的敵人 |

### S7（7）

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES:87 九號塔 | 屋頂的門（野良帶路）；機電層的管線（何伯的圖）；破壞正門（警備局 10 分鐘到） → 屋頂的門 `requires: flag site:t9:nora_guide`；機電層的管線 `requires: flag site:t9:hebo_map`；破壞正門 `alarm_minutes: 10` |
| SITES:101 機電層 | 四號塔的檢修門、九號塔地下、地下層月台市的豎井 → 三個入口不設條件；`from` 指到 b_hive_tower4 的檢修門、st_tower9 的地下通道、b_under_platform_market 的豎井 |
| SITES:185 奉公課分館 | 預約一次卸載（要假的社員身分）；說服榊帶你下去 → 預約 `site:annex:booked`；說服榊 `site:annex:toka_guide` |
| SITES:227 緋櫻塔 | 社員證（緋櫻線 ④）；被邀請（緋櫻線 ⑤） → `fc_hizakura_member`；`site:tower:invited`；`site:tower:fake_id` |
| SITES:257 樂園 | 會員資格（伊甸園好感，或白槌的推薦）；被拍賣 → `favor eden` 門檻或旗標 `site:eden:member`；`site:eden:auctioned` 加 `contract` |
| SITES:367 精煉廠 | 跟著野薔薇的油罐車；契約工的班車；管線 → `site:refinery:tanker_ride`、`site:refinery:shift_bus`、`site:refinery:pipe` |
| SITES:424 聖堂 | 牆語者的好感；零帶你來；沉溺 60 以上 → `favor whisper` ≥ 20（暫定）；`site:cathedral:zero_guide`；沉溺 ≥ 60 |

### S14（10）

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES:122 琉璃宮 | 正門（1F～2F 誰都進得去，往上要會員等級） → 兩個入口：正門落 1F、不設條件；會員入口落 3F，`requires` 會員旗標 `site:ruri:member`；2F 往 3F 的樓梯口放一個 G 守衛。員工門 `site:ruri:as_doll`、後門 `site:ruri:escape_route`（S7） |
| SITES:135 井 | 坑裡的規矩是不准帶槍 → 「報名當選手」入口加 `requires: not has_item`（槍類）、`blocked_text` 寫規矩；壞了規矩的後果由事件寫；報名旗標 `site:well:registered`（S7） |
| SITES:162 緋櫻映畫本社 | 屋頂（浮空車） → `requires: vehicle_owned`（浮空車那一型）；從冠冕區或櫻町有停機坪的設施進。正門 `site:hzk:audition`、服務口 favor maids ≥ 20（S7） |
| SITES:234 夜鶯核心機房 | 從內海正面打穿企業環礁的夜鶯島 → 入口從服務層的設施進，`requires: flag nightingale_island_open`；內海那一段的任務或事件寫這個旗標。工程師的憑證 `site:ngc:engineer_pass`（S7） |
| SITES:274 熔爐 | 交過路費從大門進 → `requires: money`；扣錢由第 1 層的 `enter_floor` 事件做（入口本身不扣錢） |
| SITES:287 水下殘骸 | 要潛水裝備；氧氣每走一格消耗 1；只能用近戰與魚叉類；槍械命中 −4 → 入口 `requires: has_item`（潛水裝備）；氧氣改成各層 `hazard.resist`（體格＋運動，失敗加感載）近似；武器限制寫進 `look` |
| SITES:313 蜜腺療養院 | 掛號（要錢） → `requires: money`；掛號費由 `enter_floor` 事件扣。送醫材 `site:nectar:delivery`、轉送車 `site:nectar:transfer`、舊門禁 `site:nectar:old_pass`（S7） |
| SITES:329 外海平台 | 自己的船 → `requires: vehicle_owned`（船）；從遊艇碼頭的設施進。邀請 `site:platform:invited`（S7） |
| SITES:374 星旗前進基地 | 荒地那側的圍牆缺口 → 入口從機甲墳場那塊街區的設施進（和荒地邊緣同一處），`requires: flag starbase_gap_known`（入口不能從任務區域來）。舊識別證、招募、補給車 `site:star:…`（S7） |
| SITES:92 機電層 | 蒸氣與漏電是陷阱 → 各層 `hazard.resist`（反應＋運動 DC 13，失敗加感載）；動了配電由事件加區域狀態 `power_out` |

### S15（10）

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES:500 懸崖下的走私洞 入口 | 廢教堂的地下、遊艇碼頭的海蝕洞 → `entrance` 寫廢教堂的地下；海蝕洞寫成漲潮會淹的下層，在 `look` 裡交代（`entrance` 只能一個） |
| SITES:503 貓道迷宮 | 要野良好感才讀得懂記號 → `requires: favor nora ≥ 20`（近似） |
| NPCS:67 阿蓮 | 討債、找人和護送 → `kinds: [ct_type_collect, ct_type_rescue, ct_type_escort]`；不寫 `backer`；`cut: 0.1`（AS7） |
| NPCS:90 夢露 | 蜜罐、挖角，以及幫人偶逃出契約 → `kinds: [ct_type_honeypot, ct_type_poach, ct_type_rescue]`；`backer: honey` |
| NPCS:113 千早 | 保鑣、滲透、和偶像有關 → `kinds: [ct_type_escort, ct_type_steal_data, ct_type_promote]`；`backer: maids` |
| NPCS:136 久我 | 緋櫻不方便自己做的事（DISTRICTS 12「背刺率也高」） → `kinds: [ct_type_assassinate, ct_type_sabotage, ct_type_seize, ct_type_steal_data]`；`backer: hizakura`；背刺率寫進 `pitch` |
| NPCS:159 陸伯 | 幫派糾紛、走私、仲裁和借錢 → `kinds: [ct_type_collect, ct_type_escort, ct_type_sabotage]`；`backer: rouge` |
| NPCS:182 薇薇安 | 醜聞、偷拍和公關滅火 → `kinds: [ct_type_expose, ct_type_smear, ct_type_firefight]`；不寫 `backer`（已離職） |
| NPCS:205 瑪拉 | 走私、護送和載具 → `kinds: [ct_type_escort, ct_type_seize]`；`backer: rose` |
| NPCS:228 伊萊莎 | 竄網的委託，以及所有和牆有關的事 → `kinds: [ct_type_steal_data, ct_type_erase, ct_type_tamper, ct_type_mind, ct_type_salvage]`；不寫 `backer` |

### S2/AS6（4）

| 出處 | 原文 → 改寫後 |
|---|---|
| SITES 16（新增 16.5） | 菜園、水塔、鴿舍、神龕、壞掉的電梯這類沒有功能的地方，`facility_type` 沒有種類可用 → 新增 `landmark`（只顯示名字，`functions: []`），資料新增一筆 `facility_type`，不碰引擎；名字 → 種類字典由 cpp-data 建 |
| ADULT_EVENTS.md <井的街區> | <井的街區> → `b_kabuki42_mid_south`（2 處） |
| EVENTS_CITY.md <井的街區> | <井的街區> → `b_kabuki42_mid_south`（3 處） |
| EVENTS_CITY.md <熔爐的街區> | <熔爐的街區> → `b_oldport_warehouse`（1 處） |

### S1/R5·R6（1）

| 出處 | 原文 → 改寫後 |
|---|---|
| DISTRICTS 1.2.1 站表 | 站「（待街區）」×21（5 條線的站位） → 填 15 個站位的 `block`：冠冕中央 b_crown_plaza（紅線、櫻線共用）、番街上城 b_kabuki42_upper、番街中城 b_kabuki42_mid_north（紅線與輕軌共用）、番街下城 b_kabuki42_lower、蜂巢天井 b_hive_atrium、櫻町劇場前 b_sakuramachi_theater、千本通 b_sakuramachi_senbon、舊港碼頭 b_oldport_pier（地鐵與渡輪）、輕軌「蜂巢」b_hive_west、外環巴士「東門」b_rustbelt_east_gate、冠冕區濱海 b_crown_shore、玻璃岸遊艇碼頭 b_glass_shore_marina。查不到的仍寫（待街區）：地鐵紅線「東門」、輕軌「櫻町」、外環巴士的精煉廠、薔薇驛、骨場、玻璃岸；`at` 改寫（待版面） |

### AS1（1）

| 出處 | 原文 → 改寫後 |
|---|---|
| DISTRICTS 1.1 | 區的欄位表沒有常駐修正 → 加一列「常駐修正 `mods`」與說明段（待工單 E；`hostility_mult` 不收；讀者不用改） |

### 矛盾（1）

| 出處 | 原文 → 改寫後 |
|---|---|
| DISTRICTS 1.3「要地的設計規則」第二條 | 每一處都有對應的子網，樓層與子網的權限層對應，控制節點連著各層的門、攝影機、砲塔 → 要地沒有子網（與 SITES 1.3 一致）：權限層只存不讀、控制節點不連到要地的門與監視器、沒有 `subnet` 欄位；SITES 10 節的「蕾絲」欄只剩文字 |

### S10/AS2（3）

| 出處 | 原文 → 改寫後 |
|---|---|
| DISTRICTS:231 舊港 等級 | I～II → `grade: 1`（取下限）；II 級的部分由委託與遭遇的敵人等級帶 |
| DISTRICTS:234 鏽帶 等級 | II～III → `grade: 2` |
| DISTRICTS:235 地下層 等級 | 淺層 II，中層與深層 III → `grade: 2`；中深層的難度由要地與任務區域自己的等級帶（廢棄資料中心 III、聖堂 III～IV、貓道迷宮、排水道） |

### S10（7）

| 出處 | 原文 → 改寫後 |
|---|---|
| DISTRICTS:243 蜂巢 主要勢力 | 孤星連、野良、緋櫻銀行（房東） → `factions: [lonestar, nora, hizakura]` |
| DISTRICTS:246 冠冕區 主要勢力 | 理事會各家 → `factions: [hizakura, starbelle, nectar, kaleido, nightingale, eden]`（CORPORATIONS 第 1 節的七席，緋櫻兩席） |
| DISTRICTS:248 玻璃岸 主要勢力 | 富人、夜宴社、黑泉 → `factions: [banquet, blackspring]`；「富人」寫進 `rulers` |
| DISTRICTS:250 地下層 物價 | 人情與現金晶片 → 不寫 `price_mult`：月台市集的付法（`shop_type.platform`，TRADE 4.4）付現金晶片已乘 `cash_mult` 1.5，寫了會乘兩次 |
| TRADE:113 地下層物價 | 人情與現金晶片 ×1.5 → 區的 `price_mult` 不寫（`platform.cash_mult` 1.5 已涵蓋），TRADE 4.2 註明 |
| EVENTS_CITY `ev_st_sakura_checkpoint` | 街頭；櫻町劇場通；白天 → 櫻町劇場通、電器街（大街那幾塊，`requires: in_block`） |
| EVENTS_CITY 玻璃岸・白天 | （沒有天使急救白金隊的後續） → 加一段說明：打鬥後白金隊到場，`after_fight` 多抽一件 |

### S10（連帶）（1）

| 出處 | 原文 → 改寫後 |
|---|---|
| DISTRICTS 各區的等級表 | 其餘五區的 `factions`、`price_mult` 沒有資料欄 → 同一張表加「資料的 `grade`／`price_mult`／`factions`」三欄；`factions` 其餘五區照 2 節「主要勢力」對 id（舊港 [rouge, chrome, strippers]、四十二番街 [honey, eden, kaleido]、櫻町 [hizakura, tokko, guard]、鏽帶 [blackspring, starbelle, bare, rose]、地下層 [whisper, nora]；稽核只指定了蜂巢、冠冕區、玻璃岸三區） |

### S17（13）

| 出處 | 原文 → 改寫後 |
|---|---|
| DISTRICTS:330 番街 | 不查身分、不問來歷 → `district.mods: { scan: -1 }`；敵對值減半那一半已在 FACTIONS 6.2 |
| DISTRICTS:331 番街 | 豔名漲得快 → `mods: { fame_mult: 1.5 }`（數字暫定） |
| DISTRICTS:396 冠冕 | 全程掃描 → `mods: { scan: 2 }`；曝露度與風格那一半照 D4 |
| DISTRICTS:398 冠冕 | 直播無效：訊號被擋，除非先拿下一個控制節點 → `mods: { live_audience: 0.01, reach_mult: 0.01 }`；控制節點那一半由要地裡的委託自己寫 |
| DISTRICTS:429 舊港 | 過載倒在路邊很危險：拆體客的事件機率大幅提高 → `mods: { events: [{ ids: [拆體客的街頭事件], mult: 2 }] }`；拆體客的街頭事件 id 查到三件（EVENTS_CITY：ev_st_port_stripper_van、ev_st_transit_oldport_platform、ev_st_sleep_strippers）；「倒在路邊」由事件自己的條件管 |
| DISTRICTS:489 鏽帶 | 訊號差：網路時有時無；快駭的距離縮短；直播斷斷續續；天使急救不保證到 → `mods: { live_audience: 0.5, checks: [{ tags: [快駭的檢定標籤], amount: -2 }] }`（距離縮短改成難度近似；標籤由工單確認）；急救那一半寫進 `customs` |
| DISTRICTS:491 鏽帶 | 豔名與風格的效果大減 → `mods: { fame_mult: 0.5 }`；風格那一半寫進 `customs`，列入 D4 (b) |
| DISTRICTS:365 櫻町 | 觀光客稅：風格不是櫻町系時，物價再 ×1.2 → 寫進 `customs`；交易不讀主角的風格，列入 D4 (b) |
| DISTRICTS:428 舊港 | 天使急救加收費：到場時間加倍，帳單加倍 → 寫進 `customs`；引擎沒有急救時間與帳單，列入 D4 (b) |
| DISTRICTS:526 地下層 | 沒有治安，也沒有急救 → 治安：`district.hostility_mult: { police: 0 }`；急救寫進 `customs` |
| DISTRICTS:460 玻璃岸 | 打倒一個住戶，就開始倒數：他們幾乎都有白金會員 → 寫進 `customs`；街頭打架的事件結局加一則「天使急救的白金隊趕到」的後續（EVENTS_CITY 玻璃岸・白天開頭補一段） |
| DISTRICTS:362 櫻町 | 兩套治安：大街來警備局，巷子來特攻姬 → 盤查事件分兩組：大街（劇場通、電器街）`in_block`、警備局；巷子（千本通、神社坡）特攻姬。EVENTS_CITY `ev_st_sakura_checkpoint` 的地點補上電器街，特攻姬的事件本來就在千本通、神社坡 |
| DISTRICTS:528 地下層 | 越深越怪：深層的舊網節點會主動連上你的橋 → 深層幾塊街區寫 `block.mods: { events: [{ tags: [舊網], mult: 2 }] }`（搭 AS1） |

### S16（10）

| 出處 | 原文 → 改寫後 |
|---|---|
| DISTRICTS:50 冠冕門・南 | 沒有憑證會被攔 → 橋接區的 `enter_bridge` 事件「閘門」（`ev_st_bridge_crown_gate`）：`requires: not flag crown_pass`；選項：假身分（表演檢定）、掉頭（`move` 回來處）、硬闖（`hostility hizakura +10`）；坐地鐵的閘門照常掃橋 |
| DISTRICTS:51 櫻門 | 同上 → 同上 |
| DISTRICTS:52 海岸公路 | 車才順；走路的人會被問 → `ev_st_bridge_road_walker`：`requires: not has_vehicle`，私人保全問話 |
| DISTRICTS:61 外環公路 | 車才走得了 → 同上；走路要很久的部分交給版面（橋接區畫長） |
| DISTRICTS:59 東門 | 查貨不查人 → `ev_st_bridge_east_inspect`：`requires: has_item`（違禁標籤）；選項：交出（`gear_take`）、賄賂（`cash −`）、跑（反應檢定） |
| DISTRICTS:60 南門 | 無宿眾收過路費 → `ev_st_bridge_south_toll`：付錢（`cash −20`）或打（`fight`，無宿眾） |
| DISTRICTS:50~51 冠冕門・南、櫻門 | 沒有憑證會被攔 → 新增 `ev_st_bridge_crown_gate` |
| DISTRICTS:52,61 海岸公路、外環公路 | 車才順／車才走得了 → 新增 `ev_st_bridge_road_walker` |
| DISTRICTS:59 東門 | 查貨不查人 → 新增 `ev_st_bridge_east_inspect` |
| DISTRICTS:60 南門 | 無宿眾收過路費 → 新增 `ev_st_bridge_south_toll` |

### AS7（1）

| 出處 | 原文 → 改寫後 |
|---|---|
| FIXER／NPCS 中間人的抽成 | `fixer.cut` 必填，文件沒寫每一位抽幾成 → 八位一律 `cut: 0.1`（暫定，待平衡），寫在 DISTRICTS 12 說明；`min_rep` 八位都沒寫，不寫 |

### S9/AS4（20）

| 出處 | 原文 → 改寫後 |
|---|---|
| DOWNTIME:139 4.1a 暫用 id | 勢力暫用 f_star／f_rose、區 d_hive／d_rust → 勢力 starbelle／rose、區 hive／rustbelt（tg_voyeur 引擎沒有，保留並列問題） |
| DOWNTIME:100 | 天井市場 搬貨 → `jb_hive_haul`；`affinity: 0`，兩階段只看時數 |
| DOWNTIME:101 | 桃子屋 夜班 → `jb_peach_night`；`affinity: 0`；三階段 |
| DOWNTIME:102 | 縫縫診所 助手 → `jb_stitch_assistant`；`employer: npc_fengfeng` |
| DOWNTIME:103 | 潛艙店 → `jb_pod_cs`；`affinity: 0` |
| DOWNTIME:104 | 過載 → `jb_overload_bar`；`affinity: 0`；第三階 `extra` 用番街豔名 |
| DOWNTIME:105 | 半夢 人偶館 → `jb_hanmu_doll`；`employer: npc_monroe` |
| DOWNTIME:106 | 第七棚 → `jb_studio7`；`affinity: 0` |
| DOWNTIME:107 | 白手套（女僕公會好感） → `jb_white_gloves`；`employer: npc_chihaya` |
| DOWNTIME:108 | 電器街 修理鋪 → `jb_denki_repair`；`affinity: 0` |
| DOWNTIME:109 | 夜市碼頭（胭脂堂好感） → `jb_night_market_dock`；`affinity: 0`；`extra: favor rouge ≥ 20`（兩階段只有階段二） |
| DOWNTIME:110 | 熔爐（無宿眾好感） → `jb_forge_sparring`；`affinity: 0`；`extra: favor chrome ≥ 20／40` |
| DOWNTIME:111 | 薔薇驛 → `jb_rose_garage`；`employer: npc_mara` |
| DOWNTIME:112 | 月台市 帶路 → `jb_platform_guide`；`affinity: 0` |
| DOWNTIME:113 | 露露餐館 → `jb_lulu_diner`；`employer: npc_lulu`（原本就看得出雇主） |
| DOWNTIME:114 | 月曆工坊 → `jb_calendar_studio`；`employer: npc_maggie` |
| DOWNTIME:115 | 自由鐘勞軍團（星旗好感） → `jb_uso_troupe`；`affinity: 0`；`extra: favor starbelle ≥ 20／40` |
| DOWNTIME:116 | 墳場表演場（星旗好感） → `jb_graveyard_cheer`；`affinity: 0`；`extra: favor starbelle ≥ 20／40` |
| DOWNTIME:117 | 帝國座 → `jb_empire_hall`；`affinity: 0`；第三階 `extra` 用番街豔名 |
| DOWNTIME:118 | 藍月汽車旅館（野薔薇好感） → `jb_blue_moon_motel`；`affinity: 0`；`extra: favor rose ≥ 20／40` |

### S11（9）

| 出處 | 原文 → 改寫後 |
|---|---|
| DOWNTIME:113 露露餐館 | 每班另有小費 1d6×5 → `perks: [cash +20]`（4×5） |
| DOWNTIME:110 熔爐 | 生命值 −2d6 → `perks: [hp −7]` |
| DOWNTIME:108 電器街 | 那間店的零件 −5% → `perks: [affinity <店主> +1]`；店主待店表（問題） |
| DOWNTIME:114 月曆工坊 | 畫好的機鼻會開出城 → `perks: [flag nose_art_model]` |
| DOWNTIME:115 勞軍團 | 只在勞軍團巡演的那幾天開 → `days: { weekday: [5, 6] }`；巡演改成城市大事後換條件（E10） |
| DOWNTIME:116 墳場 | 只在有表演賽的週日 → `days: { weekday: [6] }` |
| DOWNTIME:117 帝國座 | 只在週四深夜 → `days: { weekday: [3] }`、`time: late`（週四深夜原文，本批順手寫進資料表） |
| DOWNTIME:112 月台市「每 8 小時 30% 得一個小人情」 | 只寫在打工表的附帶欄 → 新增打工事件 `wk_platform_favor`（`work`、`job_stage { job: jb_platform_guide }`、機率 30%，效果 `owed_to_pc`） |
| DOWNTIME:118 藍月「每班 20% 記下一則傳聞」 | 只寫在打工表的附帶欄 → 新增打工事件 `wk_motel_rumor`（`work`、`job_stage { job: jb_blue_moon_motel }`、機率 20%，效果 `rumor`） |

### AS4（5）

| 出處 | 原文 → 改寫後 |
|---|---|
| EVENTS_CITY 各工作的階段：熔爐・陪練 | 無宿眾好感 20 → 無宿眾好感 40（階段三 = 親密度 40，與升階門檻一致） |
| EVENTS_CITY 各工作的階段：月曆工坊・機鼻畫報的模特兒 | 星旗好感 20 → 星旗好感 40（階段三 = 親密度 40，與升階門檻一致） |
| EVENTS_CITY 各工作的階段：自由鐘勞軍團・舞者與歌手 | 星旗好感 20 → 星旗好感 40（階段三 = 親密度 40，與升階門檻一致） |
| EVENTS_CITY 各工作的階段：墳場表演場・啦啦隊 | 星旗好感 20 → 星旗好感 40（階段三 = 親密度 40，與升階門檻一致） |
| EVENTS_CITY 各工作的階段：藍月汽車旅館・夜班櫃檯 | 野薔薇好感 20 → 野薔薇好感 40（階段三 = 親密度 40，與升階門檻一致） |

### S12（3）

| 出處 | 原文 → 改寫後 |
|---|---|
| DOWNTIME:398 防空室 | 週租「300，或每月一個中人情」、收「現金、人情」 → `rent: 300, pay: cash`；人情那一條寫進 `look` |
| DOWNTIME:392 四號塔的單位 | 樓長收 → `pay: either`（何伯收現金） |
| DOWNTIME:394 高樓層的打通戶 | 樓長收 → `pay: either` |

### S18（3）

| 出處 | 原文 → 改寫後 |
|---|---|
| DOWNTIME:396 貨櫃屋 | 拆體客事件 + → 居家事件拆體客幾件加 `weight_mods` `all [at_home, in_district oldport]` ×2 |
| DOWNTIME:398 防空室 | 自帶獨立電源；沒有天使急救 → 寫進 `look`；停電照常影響，急救照地下層 `customs` |
| DOWNTIME:395 千本通的老公寓 | 特攻姬的町費含在房租裡 → 寫進 `look`；引擎沒有町費 |

### S13（6）

| 出處 | 原文 → 改寫後 |
|---|---|
| TRADE:19～35 十七種店 | 引擎只有 4 種 shop_type → 轉換器照表出其餘 13 種（欄位 catalog／buys／grade_max／cash／scan_registered；shop_mult 1、temper 不寫），寫進 TRADE 2 節 |
| TRADE:23 槍店 | 收現金「熔爐收」 → 拆成 `gun_shop` 與 `gun_shop_cash`，熔爐用後者 |
| TRADE:24 義體店 | 刀巷裡黑的那幾間收 → 拆 `cyber_shop`／`cyber_shop_cash`，刀巷黑店用後者 |
| TRADE:25 電器街 | 一半的店收 → 拆 `electronics_row`／`electronics_row_cash`，各店照店表選（店表仍缺，問題） |
| TRADE:26 服飾店 | 依區 → 拆 `apparel_shop`／`apparel_shop_cash`，舊港、四十二番街、天井市場用後者 |
| TRADE:28 家具行 | 天井市場收 → 拆 `furniture_store`／`furniture_store_cash`，天井市場用後者 |

### S1/S15/AS3（1）

| 出處 | 原文 → 改寫後 |
|---|---|
| NPCS 1.5（新增） | NPC 沒有 kind、gender、faction、home、paths 的對照；沒有 id 的 11 位 → 新增 1.5 資料對照表 80 列：id、kind、gender、age、faction、home、paths（階為暫定）；結構欄位（bridge、sink、tendencies、haunts、affinity_gates、secret.gate）註明文件沒寫 |

### AS5（1）

| 出處 | 原文 → 改寫後 |
|---|---|
| DOWNTIME:109／EVENTS_CITY `wk_dock_s1_raid` | 打工；夜市碼頭；階段一；這一班擲到 10% 的掃蕩。 → 打工；`work`；`requires: job_stage { job: jb_night_market_dock }`；機率 10% |

### S2（5）

| 出處 | 原文 → 改寫後 |
|---|---|
| QUESTS <地下層的 id> | <地下層的 id> → `under`（1 處） |
| QUESTS 住處「縫縫隔壁的診所」 | 街區 id 待補（沒有街區） → `b_hive_tower4` |
| QUESTS 住處「半夢的後間」 | 街區 id 待補（沒有街區） → `b_kabuki42_mid_north` |
| QUESTS 住處「月見草」 | 街區 id 待補（沒有街區） → `b_kabuki42_mid_south` |
| QUESTS 住處「書店」 | 街區 id 待補（沒有街區） → `b_under_bookstreet` |

### 沒有套用的項目與原因

| 項目 | 原因 |
|---|---|
| AS1 常駐修正的引擎部分 | 屬工單 E（M7-engine-E）；文件只照建議的寫法寫了 `mods` 的格式與各條規則的「（資料：…）」，並標「待工單 E」 |
| AS8 內海固定地點 | 總指揮審定：延後到內海那一批，這批不動 |
| 所有純轉換規則（AS4 的 `employer`／`extra` 推導、AS5 的機率、AS2 取下限等） | 工單明定只落結果、不把規則寫進文件 |
| `<另一區的醒來街區>`（EVENTS_CITY 約 1375） | E6 的區與醒來街區的字典沒定，查不到；保留尖括號，列為問題 AT4 |
| 設施 id 待補（QUESTS 的「⚠ 待補設施 id」十幾處） | 不在 S1～S18 的範圍（那是設施 id，不是街區 id），保留 |
| DOWNTIME 4.1 的設施種類 | 十九份打工沒有一份能一對一對上現有 46 種設施，不編；列為問題 AT6 |
| 結構欄位（NPC 的 `bridge`、`sink`、`tendencies`、`haunts`、`affinity_gates`、`secret.gate`） | 文件本來就沒寫；NPCS 1.5 註明「文件沒寫」，不編 |

### 問題（AT1 起，每條一個建議）

- **AT1　橋接區用 `br_` 前綴。** 引擎的 `block.kind` 只有 `block`、`bridge`，沒有規定前綴。建議：照現在寫，`br_<名>`，並在 DATA 12 加一行說明。
- **AT2　十二座跨區橋的 `block.district`。** 橋連兩個區，`district` 必填只能放一個。建議：放來路較窮的那一區（地價低的），另用 `link` 寫出對岸；由工單 E 順便定。
- **AT3　車站有六格沒有街區（DISTRICTS 1.2.1）。** 外環巴士的幾站落在沒有畫出來的路段。建議：整理版面時補街區，補不出的站拿掉，不為站編街區。
- **AT4　`<另一區的醒來街區>`。** 醒來街區的字典（E6）沒定。建議：每區選一個「睡得著的街區」（蜂巢 `b_hive_tower4`、舊港 `b_oldport_container_city`、……），寫進 DISTRICTS 一張表。
- **AT5　`tg_voyeur` 與其他傾向標籤引擎資料沒有。** DOWNTIME 4.1a 的三階段條件與 NPC 的 `tendencies` 都用到。建議：匯入傾向標籤時一併建立，id 沿用設計書的 `tg_` 前綴。
- **AT6　打工的設施種類。** 現有 46 種沒有「打工的場所」。建議：新增一種 `workplace`（沒有功能，像 `landmark`），打工的設施用它，雇主與營業日寫在工作上。
- **AT7　新加的 `site:*` 旗標沒人設。** SITES 的進入條件讀旗標，設旗標的事件部分還沒寫。建議：旗標的設定交各要地的任務線，規定任務寫完才算進入條件有效，先不編。
- **AT8　電器街的店主。** 打工 `perks` 的 `affinity <店主> +1` 要一份店表（AUDIT-sliceC S1 的店表）。建議：店表補進 SHOPS 後再補，先用「電器街的店長」佔位。
- **AT9　20 與 40 的好感衝突。** AS4 把階段三好感型 `extra` 定為 40，原 EVENTS_CITY 寫 20，已改為 40；但月曆工坊、墳場的「風格」那一條 OR 仍是原樣。建議：維持，若平衡覺得太難只改這一個數字。
- **AT10　五個區的 `factions` 對應是我推導的。** 蜂巢、舊港、櫻町、鏽帶、冠冕區的清單來自「主要勢力」欄與審定。建議：總指揮抽看一次 DISTRICTS 的「各區的等級」表。
- **AT11　`mods` 的倍率換算（權重 2／3 → 1.5／2）。** 暫定值。建議：待工單 E 做完，由平衡統一調。
- **AT12　外環巴士的站不在街區的設施清單。** 站與街區對不上。建議：站用 `transit_stop`，街區清單不重複列。
- **AT13　勞軍團、墳場、帝國座的營業日換成 `weekday`。** 巡演與「表演賽」的概念暫時沒有了。建議：之後有城市大事再換成條件（E10）。
- **AT14　NPCS 1.5 的傳奇人物路數與階（暫定）。** 文件沒寫七位傳奇人物的路數，我依職稱填。建議：總指揮抽看一次。
- **AT15　`price_mult` 不寫地下層。** 月台市集的 `platform.cash_mult` 已 1.5。建議：保持。


## 總指揮審定 AT1～AT15（2026-12-05）
- 全部照建議。AT5（`tg_voyeur`）、AT6（設施種類 `workplace`）交 cpp-data 加規則資料；AT4 醒來街區字典與 E6 字典一起定（轉換器單）；AT10、AT14 標暫定，平衡時再看。
