# NPC-GEN-1（生成 NPC 的名字、性別比例與外貌；cpp-architect 2026-12-05）

- 派工：總指揮 2026-12-05（DECISIONS「NAMES-1 擴大為 NPC-GEN-1」）。架構師自己做（設計＋實作＋資料＋測試），不另拆工單；畫面的部分是之後的 UI-NPC-LOOK-1。
- 目標：生成的 NPC 照 NPC_SYSTEM 第 13 節取名（依性別、勢力先於區、各區比例、綽號）、照各區的性別比例生成、照 13.9～13.11 組外貌的句子；示意包換成第 13 節的真資料。
- 規格出處：NPC_SYSTEM 4.1、4.2、4.3、4.6、第 12 節、13.1～13.11；DISTRICTS 第 2 節（對獸化的態度、主場風格）；LIFE 5.4 節（風格的代表單品）；GANGS 1.2、第 4 節，CORPORATIONS 1.2 節（文化分支）；CYBERWARE 第 1 節（部位）。
- 總指揮暫定：櫻町、玻璃岸、四十二番街的男娘＋TS＋扶他合計 30%，其他區 20%，女男各半；內容篩選關掉的性別照比例重新分配。

## 範圍

1. **資料**：13.1～13.7 → `name_pool`（女名、男名、中性名分開；勢力先於區）；13.8 → 每區的 `npc_gen`（職業列帶類、勢力、義體列、身分）；13.7、13.10、13.11 → 規則表 `npc_rule` 的 `names`、`looks`、`cyber`（DATA 的 `npc_gen.json` 就是這張規則表）。
   - 轉換器 `tools/import/npc_gen.py`（讀設計書，不手抄）；`--write` 寫回 `engine/data/rules/npc_rules.json` 的文字表與 `ui/src/data/demo/people.gen.json`。
2. **引擎**（`engine/src/features/npcs/`）：取名依性別；勢力有自己的池時 80% 先用勢力的池，否則照區的比例；綽號（行者與幫派的人 50%）、阿＋名（舊港與蜂巢的街坊 30%）、只叫姓（星旗與孤星連 40%）；各區性別比例；13.8 先抽職業、再照職業的勢力欄抽勢力；4.6 的義體件數、牌子與沉溺；外貌的句子（部位句、年紀、鬍子、外露的義體、獸化）、風格與每週的穿著。
3. **各區性別比例**：`npc_gen.gender`；篩選關掉的權重歸零，加權抽自然重新分配。
4. **外貌**：13.10 的部位句子照身材帶；13.11 的年紀、鬍子、外露義體、獸化（依區態度 30／12／4%，野良 100%）、風格。句子要過現有的禁字掃描（測試掃內建的詞庫與生成的句子；**不在執行時掃**，理由見問題 Q1）。
5. **介面**：只改 `ui/src/data/demo/`（`people.ts`、新的 `people.gen.json`）；不碰 `ui/src/stores/engine.ts`。
6. **測試**：固定種子抽 1000 個，比例在誤差內；性別與名字對得上；篩選後不出現被關掉的性別；外貌句子不含禁字；年紀全 ≥18。
7. 規格沒寫或衝突的列成問題（本檔最後），ADR 0053。

## 不做

- 畫面（名冊詳情與說話視窗的外觀）：UI-NPC-LOOK-1。
- 人偶與機娘的型號名（4.2、13.1）、契約人的後頸光紋（13.11）、地下層淺層與深層分開抽（13.8）、穿著照區的曝露度容忍往下抽（13.11）：規格的資料不夠或引擎沒有對應的欄位，列在問題。
- 不改 `engine/src/core/battle/`、`features/live`、`commission`、`netrun`、`opinion`；不 commit、不 stash。

## 不變式

- 2526～2535（本工單；原本預計的 2500～2509 已被 M7-night-skills 用掉，2518～2525 是 NS-FOLLOW-1）。

---

## 回報（2026-12-05，cpp-architect）

### 做了什麼

1. **轉換器** `tools/import/npc_gen.py`：讀 NPC_SYSTEM 13.1～13.11，出名字池（13.2～13.6，女名、男名、中性名分開；勢力的池 `factions`；華的 `call_ah`；歐美的 `call_family`）、每區的名單（13.8 的職業列帶類、勢力欄、義體列、身分；「理事會各家」照分配展開；DISTRICTS 第 2 節的獸化態度與主場風格；總指揮暫定的性別比例）、規則表的文字表（13.7 綽號詞、13.10 部位句子、13.11 年紀、鬍子、牌子的外觀）。讀不懂的列進 `unresolved`（現在是 0），標了個數的清單數不對就丟錯。`--write` 寫回 `engine/data/rules/npc_rules.json` 的文字表與 `ui/src/data/demo/people.gen.json`；`test_npc_gen.py` 對兩份是不是最新的。
2. **引擎**（`engine/src/features/npcs/`，只從 core 取東西）：
   - `genRules.ts`（新）：`npc_rule` 的 `names`、`cyber`、`looks` 三段的型別、內建預設（只有數字，文字表空的）與檢查；`NPC_TEXT_TABLES`。
   - `genName.ts`（新）：名字照性別從三份抽（`names.gender` 的比例）、勢力先於區（`faction_chance` 80%）、保留名、重名重抽後加編號；綽號（行者與街頭勢力的人 50%，同人眾、女僕公會不算；職業對得上 ×3）；叫法（「阿」＋名、只叫姓）。
   - `genLook.ts`（新）：義體（4.6 的列：件數、牌子、等級，部位照剩下的槽數加權；`$faction`）、獸化（先抽派別，照區對那一派的態度擲 30／12／4%，野良一律）、風格（職業 → 勢力 → 區的主場 → 工裝）、部位句子（身高、代名詞、胸的〔乳〕〔平〕與男娘做過的那一句、年紀、鬍子、外露的義體、獸耳獸尾、疤刺青痣不重複）、每週的穿著。
   - `generate.ts`：`isStructured`（職業列有物件才用 13.8 的抽法）；先抽職業再照職業的勢力欄抽勢力、事件指定勢力時只抽對得上的列；身分；橋與沉溺照義體列（「無橋」與 `bridge.bridgeless`）；`genderWeights` 吃 `npc_gen.gender`；新東西用 `npcs/gen/cyber`、`npcs/gen/look` 兩條亂數；`npcOutfit`、`npcLookText`。
   - `model.ts`：`Look.parts`／`beast`／`style`、`Npc.cyberware`／`status`、名字池與名單的新欄位、載入時的引用檢查；預設 `bridge.bridgeless` 改成 `['rose', 'bare']`（4.6）。
   - `describe.ts` 的外觀那一列用部位句子＋穿著；`view.ts` 的 `NpcView.look { body, outfit }`（給 UI-NPC-LOOK-1）。
   - 舊的寫法（`[名字, 權重]`、只有 `given` 的池）生成的人和改版前逐字相同（用改版前的引擎算的 sha256 對）。
3. **資料**：`engine/data/rules/npc_rules.json` 多 `names`、`cyber`、`looks`（轉換器的文字表＋人維護的對照：代名詞、身高、外露義體的部位名、獸化的系與顏色、LIFE 5.4 的風格單品、勢力與職業對風格、隨身的東西、綽號的職業對照）；schemas `name_pool.json`、`npc_gen.json`、`npc_rule.json` 跟著改。
4. **示意包**：`ui/src/data/demo/people.ts` 改讀 `people.gen.json`（八區都是 13.8 的寫法、十個名字池），自己只補出沒表與路數。沒動 `ui/src/stores/engine.ts`。
5. **文件**：ADR 0053；不變式 2526～2535；`tools/import/README.md` 加轉換器；設計書的小補充見下面「規格的文字改動」。

### 規格的文字改動（小補充，列出來）

- `docs/systems/NPC_SYSTEM.md` 第 13 節開頭：原文「資料檔是 `data/rules/npc_gen.json` 的 `names`、`looks`、`districts` 三段」和引擎不一樣，改寫成實際的位置（`name_pool`、每區的 `npc_gen`、`npc_rule` 的 `names`／`looks`／`cyber`，`data/rules/npc_rules.json`），並指到 DATA。
- `docs/systems/DATA.md`（`npc_rule.figure` 那一條後面）多一條「生成的素材」：三份名、名單的物件職業列與新欄位、規則表的三段、牌子 id、暫定的數字。

### 測試結果

- 引擎 `npx tsc --noEmit`：0 個錯。介面 `npx vue-tsc --noEmit`：0 個錯。
- `engine/tests/features/NPC-GEN-1.test.ts` 30 個全過（每區固定種子 1000 人的性別比例、性別與名字、篩選、禁字、年紀 ≥18、13.8、義體、外貌、風格、格式）。
- 相關的引擎測試 24 個檔 918 個全過（M2-npcs、M2-npc-interact、M2-npc-life、M2-roster、M6-body、M6-data-seams、M6-npc-people、M6-npc-rel、M6-npcs.whitebox、M6-people-npcs、M6-npc-life、M7-context-features、M7-district-street、M7-engine-A、M7-npc-gaps、M7-ts-body、NPC-GEN-1；data 的 M2-data-rules、schemas、M7-data-packs、M7-names-data、M7-data-rules、M6-data-rules；smoke 的 invariants-doc）。
- 介面 `tests/people`、`tests/life`、`tests/world` 8 個檔 160 個全過（含 `NPC-GEN-1-demo.test.ts` 5 個：八區各 1000 人，櫻町、玻璃岸、四十二番街約 30%、其他約 20%）。
- `python3 -I -m unittest … test_npc_gen.py` 6 個全過；`test_coverage.py` 過。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- 沒跑全套（照指示）。

### 問題清單

- **Q1 禁字掃描放哪裡**。(a) 只在測試掃內建詞庫與固定種子生成的句子（現況）；(b) 執行時掃生成的句子、掃到換一句。**建議 (a)**：執行時掃會套到世界包與玩家匯入的詞庫，違反最高準則；年齡照舊由年齡限制擋。
- **Q2 13.5 車族的單名沒標性別**。轉換器照位置分：前 20 個女名、接著 16 個男名、最後 4 個中性（`ROVER_SPLIT`）。(a) 維持；(b) 設計書每個名字標（女）（男）（中性），轉換器照標記讀（和 13.6 一樣）。**建議 (b)**：文件補標記後拿掉 `ROVER_SPLIT`。
- **Q3 30% 怎麼分給三種**。現在照 20% 那幾區的比例放大：女 35、男 35、男娘 10.5、TS 10.5、扶他 9（7：7：6）。(a) 維持；(b) 另定比例。**建議 (a)**，請在 DISTRICTS 第 2 節或 13.1 寫一行定案（現在只在轉換器的 `G30`）。
- **Q4 綽號的「職業對得上」**。13.7 只說權重 ×3，沒給對照表；`names.nick.match` 是我寫的暫定表（35 個職業詞）。(a) 留著由人維護；(b) 13.7 補對照表、轉換器讀。**建議現在 (a)**，(b) 低優先。
- **Q5 規格沒寫的數字（暫定，都在 `npc_rules.json`）**：身高（女 150～175、男 165～190、男娘 158～180、TS 155～180、扶他 155～182 公分）、機械耳裝抑制器 20%、義體等級 1～2、外露的義體最多一句、二手的外觀 15%。(a) 留暫定；(b) 13.9／13.11 寫定。**建議 (b)**，定案後只改資料。
- **Q6 兩件風格單品沒放進隨機的穿著**：「夜宴哥德羅莉塔」（名字裡的「羅莉」容易讀成年齡的暗示，生成的句子不放）、「海岸小姐綬帶泳裝」（選美的獎品，DOWNTIME 月曆工坊發的；街上隨機的人不會穿）。勢力對風格、職業對風格的對照也是暫定。(a) 維持；(b) 放回。**建議 (a)**。
- **Q7 穿著照區的曝露度容忍往下抽（13.11）沒做**：風格的單品是片語，沒有曝露度的數字。(a) 單品改成 ITEMS 的物品 id，照 `exposure` 篩；(b) 片語加曝露度欄；(c) 不篩（現況，風格本來就照區的主場挑）。**建議 (a)**，和 UI-NPC-LOOK-1 之後的立繪一起做。
- **Q8 生成的人的義體只寫外觀**：`npc.cyberware` 是 [部位, 牌子, 等級]，不是裝上去的義體物品，不影響戰鬥與數值。(a) 維持；(b) 對到設計圖，打起來照義體算。**建議 (a)**，戰鬥要用時另開工單。
- **Q9 契約人的後頸光紋（13.11）沒做**：要契約的級別，生成的人只有身分「契約人」。(a) 身分是契約人的照固定比例抽一個級別、寫光紋；(b) 等契約系統給 NPC 級別。**建議 (a)**，小工單（比例要設計給）。
- **Q10 人偶、機娘的型號名（4.2、13.1）沒做**：設計書只有一個例子（「桃桃七號」），沒有表。(a) 補一張型號名的表（前綴＋編號），職業是人偶的改抽型號名；(b) 維持一般名字。**建議 (a)**，先請文件補表。
- **Q11 地下層淺層與深層分開抽（13.8）沒做**：名單是一區一份。(a) 名單多「這幾個街區只抽這幾列」的欄位；(b) 深層另成一區的名單。**建議 (a)**，等地下層的街區資料有了再做。
- **Q12 DISTRICTS 第 2 節的主場風格不全是 LIFE 5.4 的風格名**：蜂巢「街頭」當工裝、舊港「特攻、披風與羽織、旗袍」只取特攻、玻璃岸「高級訂製」當高訂、地下層沒有主場。(a) 維持轉換器的對照；(b) DISTRICTS 改寫成 LIFE 5.4 的名字。**建議 (b)**，文件小改後轉換器拿掉對照。
- **Q13 `bridge.bridgeless` 的預設改成野薔薇、素體教（4.6）**，新舊寫法都套用；舊寫法又用到這兩個勢力的世界包，那幾個人會變沒有橋（repo 裡沒有這種資料）。(a) 維持；(b) 只在新寫法套。**建議 (a)**：4.6 本來就這麼寫。
- **Q14 M7-engine-G 的 GG-6（`npc_life` 帶「追他的勢力」）**等 NPC-GEN-1 做完。**建議現在開那張小工單**（`npc_life` 的 `where` 多 `chaser`）；這張單沒碰 `npc_life`。

### 改了哪些檔案

- 引擎：`engine/src/features/npcs/genRules.ts`（新）、`genName.ts`（新）、`genLook.ts`（新）、`generate.ts`、`model.ts`、`index.ts`、`describe.ts`、`view.ts`；`engine/data/rules/npc_rules.json`；`engine/data/schemas/name_pool.json`、`npc_gen.json`、`npc_rule.json`；`engine/tests/features/NPC-GEN-1.test.ts`（新）、`engine/tests/data/M2-data-rules.test.ts`。
- 介面：`ui/src/data/demo/people.ts`、`ui/src/data/demo/people.gen.json`（新，轉換器產生）、`ui/tests/people/NPC-GEN-1-demo.test.ts`（新）。
- 工具：`tools/import/npc_gen.py`、`tools/import/tests/test_npc_gen.py`、`tools/import/README.md`。
- 文件：`dev/work/NPC-GEN-1.md`、`dev/adr/0053-NPC生成照第13節-職業列是物件才用新抽法-牌子用勢力id-文字表放規則包-外貌另開亂數-不在執行時掃字.md`（新）、`dev/invariants.md`（2526～2535）、`docs/systems/NPC_SYSTEM.md`（第 13 節開頭）、`docs/systems/DATA.md`（一條）。


## 總指揮審定（2026-12-05）
- Q1：(a) 只在測試掃。符合最高準則，執行時不掃玩家匯入的詞庫。
- Q2：(b) 設計書 13.5 每個名字標性別，轉換器照標記讀。交 DOC-NPC-1。
- Q3：維持女 35／男 35／男娘 10.5／TS 10.5／扶他 9（7：7：6）。定案寫進 NPC_SYSTEM 13.1，交 DOC-NPC-1。
- Q4：暫定表留著，由人維護；13.7 補表列為低優先。
- Q5：身高範圍、抑制器 20%、義體等級 1～2、二手外觀 15% 照暫定值定案，寫進 13.9／13.11。交 DOC-NPC-1。
- Q6：維持兩件不進街頭隨機穿著。物品本身保留，不刪。
- Q7：UI-NPC-LOOK-1 之後做，單品改成 ITEMS 的 id，照曝露度篩。
- Q8：維持。
- Q9：開小單。級別比例由 DOC-NPC-1 先提案，再交引擎。
- Q10：DOC-NPC-1 補型號名表。
- Q11：併進切片 C，等地下層的街區資料有了再做。
- Q12：DISTRICTS 第 2 節改用 LIFE 5.4 的名字。交 DOC-NPC-1。
- Q13：維持。
- Q14：開 NPC-FOLLOW-1：GG-6 的 `chaser`，加上 GG-9 的 `cast[].pick`。等有空位再派。
