# M6／M7 工作量預估（唯讀盤點）

## 先講最重要的發現
1. **引擎裡沒有「任務線」執行器**。features 裡沒有 quest、story、counter 的功能。STORY_QUESTS 1.1 與第 10 節只定了 JSON 格式。DATA 沒有對應的一節。節點執行、start.kind 六種觸發、旗標 `story:`、劇情計數器夾值與傳奇終幕選版，全部要新做。M6 的「主線內容」其實是這座框架，不是寫內容。
2. **牆外的前置也沒做**。M3 計畫明寫排除沉船帶、暗礁通路、深海與海域、粉牆（M3-plan「刻意不做」）。M4 只做了簾後館。`maze/model.ts` 只有迷宮館一種區。`net_region.pressure` 只收 trace／none，深海的壓力條是沉溺，要擴（ADR 0018 待定 1）。永晝園要先蓋在深海上。
3. **世界包格式與提示詞組裝在引擎端都不存在**。DATA 沒有世界包的 manifest 與疊加規則。`shell/ai/tasks.ts` 只有寫死的 `renderPrompt`。M7 的底層也要先蓋。
4. 機甲有基礎。核心 `BattleHull` 接口、`enemies/kinds.ts` 的機體格式、DATA 7.6、ENEMIES 第 11 節的數字與 AI 都已寫好。UI 已有 MechDialog 與 GarageDialog（假資料）。

## 1. 工單拆分

**M6 約 34 張（約 M5 的九成）。砍到核心版約 24 張（約六成）。**

波一，機甲對徒步（敵方優先，照 ENEMIES 11 前言）：
- core-hull：啟動、持續、回灌檔位、部位瞄準、機體歸零、過載開艙。L，architect，無依賴。
- mech-frame：骨架、存檔機甲、掛件、整備費與修理、`garage` 旗標。M，feature。
- mech-enemy：八款敵方機甲、機師 AI（11.3）、主砲充能、招牌特性。L，feature，依賴 hull。
- mech-counter：電磁加倍、推檔、橋權路、逃生艙。M，feature。
- mech-pilot-skills：機師樹的機甲技能與共鳴。M，feature。
- construct：構裝體（M3 留下，和機甲同規則）。M，feature。
- ui-mech：戰鬥畫面的機體條與部位瞄準，車庫接引擎。M，ui。

波二，任務線引擎與待辦：
- core-quest：任務線的 DATA 節、內容種類、計數器、missable 與 exclusive。L，architect。
- quest-run：六種節點接 combat、netfight、opinion、check，`at.where` 六種解析，隊友在場，替身敵人。L，feature。
- quest-start：六種觸發、牆報、完成報酬、`feed`。M，feature。
- legend：傳奇終幕依計數器選版、世界旗標。M，feature。
- ui-quest：日誌與牆報。M，ui。
- 待辦：
  - npc_desc 效果。S。
  - 好感度三套模板與門檻。M。
  - 帶夥伴打工。S。
  - rel 關係標籤與同居、搬走。M。
  - later 鏈與 body_step。M。
  - 建角身體分類 look.body，設計書先行。M，另加 UI。
  - 這幾張全部 feature，不互相依賴。

波三，牆外：
- region-wreck：暗礁通路與沉船帶。L，feature。
- wall：過牆沉溺 50、wall_crossed、貞網局下限、打輸失憶。M。
- deepsea：深海生成、八個海域、壓力條沉溺。L，依賴 core 擴 pressure。
- colonies：四群落手工地圖、居民、`wall_crossed` 事件。L。
- rogue-ai：五個中間人、委託、誓約、溺感者傳播、lure 補觸發點。M。
- ui-outside：群落與深海畫面。M。

波四，永晝園與收尾：
- evergleam-run：五層遊程、四園區給與取、休息室、出口鈴、沉溺漲法、`df_polluted_evergleam`。L。
- evergleam-foes：碎片敵人（資料只放少量假資料）、接待員首領、推薦。M。
- ui-evergleam。M。
- data-rules。S。
- smoke，architect。M。

**M7 約 22 張（約 M5 的六成）。**

世界編輯器：
- core-pack：世界包格式、疊加與覆寫、驗證、年齡擋下、匯入匯出、usage／sources 索引。L，architect。
- schema：由 DATA 欄位表產生各種類 schema，約 50 種。L，data。
- ed-forms：清單、表單與 JSON 雙編輯、⌘K。L，ui。
- ed-check：右欄檢查與用在哪。M，ui。
- ed-ie：匯入匯出畫面。M，ui。
- ed-graph：任務流程圖與可達性。M，ui。
- ed-fields：feed、later、NPC 日子的專用欄位。S，ui。

AI 工坊：
- prompts-core：提示詞組的存取與切換、鎖住區塊、硬規則、配方，改吃組。L，architect。
- worldbook：從 world/ 拆條目、覆寫、gate、注入。L，feature+data。
- compare：三方比較。M。
- trial：試跑不寫存檔、並排、樣本情境。M。
- var-dict、checks（含 prompt_review）、usage-stats。合 M。
- ui-workshop：取代假資料。L，ui。

SillyTavern 相容：
- st-import：條目、prompt_order、巨集、取樣、正則。L。
- st-chat-adapter：對話轉接、輸出清理、思考欄。M。
- st-report：匯入報告與固定提示。S。

收尾：
- data、smoke。

**波次與可砍**
- 可延後到 M6b（M6 範圍內，不是移出 M6）：永晝園（約 4 張）、玩家駕駛機甲、沉船帶與暗礁通路只做最小版。
- 可拆到別階段：TS 系統（PLAN 3.1 已定 roadmap）、傳奇終幕正文。
- M7 可拆：ST 相容與編輯器各自獨立，可平行或各自延後。

## 2. 設計書缺口（依阻擋程度排序）
1. 任務線在 DATA 無一節。格式只在 STORY_QUESTS 第 10 節，沒有存檔形狀、日誌、旗標命名驗證。
2. 世界包的格式沒寫。manifest、疊加順序、版本、基本世界轉包都缺。見 PLAN 第 2 節與 UI 15.2，只有概念。
3. 深海壓力條是沉溺，`net_region.pressure` 不收。ADR 0018 待定 1。
4. CYBERSPACE 8.9「沉溺怎麼漲」整段標暫定。園區「取」的數字沒進 BALANCE。碎片約五十種只有對照表，沒有格式。
5. 傳奇終幕：STORY_QUESTS 2「內容還在討論」。引擎只能做選版框架。
6. ENEMIES 11.4 與 DATA 7.6 範例不一致：野馬寫 IV 級機體 68，範例 `mf_mustang_3` 是 III 級耐久 55。玩家駕駛的取得途徑（機師「再開一次」線）也沒寫清楚。
7. `look.body` 分類與 TS 的接口設計書先定。M5-closeout-notes 已標先寫設計書。
8. M5 留的碎項要先收：`pr_generic`、`later` 是否已在收尾做。
9. PROMPTS 第 12 節的待確認，假設可以照做，不阻擋。

## 3. 要使用者先定的事
1. **主線內容在 M6 做什麼。** A：只做框架，用假資料的最小任務線。B：框架加一條完整示意線。C：寫正式內容。建議 A（符合 project.md 與 PLAN 第 1 節），再加一條示意線當冒煙。
2. **機甲戰鬥放哪。** A：combat 的強化狀態變體，不另開戰場。B：獨立戰場。建議 A，設計書已定「不是佔兩格的大單位」，核心已有 `BattleHull`。
3. **機甲先做誰。** A：只做敵方。B：敵方加玩家。建議波一先敵方，玩家駕駛放 M6b。
4. **永晝園範圍。** A：完整五層。B：前庭加兩園區加原點。C：移出 M6。建議 B，碎片敵人只做少量假資料。
5. **牆外要不要補沉船與暗礁。** 建議做最小版，只保證能到深海。
6. **編輯器完整度。** A：全 10 類約 50 種。B：先做 schema 驅動的通用表單加 JSON。建議 B，個別種類的專用欄位逐步加。
7. **TS 系統。** 建議不進 M6，只做 `look.body` 前置。
8. **M6 待辦要不要全放 M6。** 建議是：帶夥伴打工若未做就併入收尾。`later` 與 body_step 隨波二。
9. **M7 的 ST 相容與 AI 工坊要同批嗎。** 建議同批，但 ST 可最後做。

## 4. 風險
- **任務線引擎被低估**：它接 combat、netfight、opinion、check、npc、feed 等多個活動，條件與效果要新增很多。可能比 M5 的任一波都大。
- **永晝園加深海**：區域生成、壓力條、約五十種敵人，加上成人篩選機制，是最容易爆量與卡住的地方。
- **M7 的 schema**：約 50 種內容各自要 schema 加檢查，可能是 M7 的黑洞。
- **ST 相容**：它的資料格式外部變動快，`dev/fixtures-external` 只有 README，沒有實際預設樣本，需要使用者給。
- **UI 假資料債**：`ui/src/data` 與各 stores 要逐一換引擎，M5 收尾已累積多條紅燈與缺口。
- **ENEMIES 11 與 DATA 7.6 的數值不一致**，平衡階段還要重跑。

### Critical Files for Implementation
- /home/user/CyberpunkPink/docs/world/STORY_QUESTS.md
- /home/user/CyberpunkPink/docs/systems/CYBERSPACE.md
- /home/user/CyberpunkPink/docs/systems/ENEMIES.md
- /home/user/CyberpunkPink/docs/systems/PROMPTS.md
- /home/user/CyberpunkPink/dev/work/M5-closeout-notes.md
