# M6：批次計畫

- 寫的人：cpp-architect（2026-12-03）。設計在 dev/adr/0021；這一份是工單的清單、相依、順序、收尾與要使用者先定的事。
- 範圍（MIGRATION 第 6 節 M6 那一列，dev/work/M6-M7-scope.md 第 1 節的草案，dev/status.md 2026-12-03 的各筆裁決，dev/work/M5-closeout-notes.md「## M6」與末節「M5 收尾之後留下的」，總指揮 2026-12-03 追加的穿著）：
  - **第一波**：M5 第二輪的欠帳；機甲對徒步（核心的機體、兩邊共用的機甲規則、敵方的八款與 AI、反制、內海的構裝體、戰鬥畫面）。
  - **第二波**：己方機甲（駕駛、存檔、夥伴、整備、備援路線、機師樹的機甲技能、車庫畫面）開頭；任務線的框架（核心的計數器保護、內容與狀態、執行器、七種開頭、傳奇選版）；延遲的世界結果與動態牆的貼文；NPC 的描述、關係標籤、好感度模板、日子資料化；`look.body` 與 `body_step`；穿著（`wearing`、`dress`）；帶夥伴打工；介面（日誌、牆報、地圖標記、示意線、人與建角）。
  - **第三波**：牆外（沉溺的壓力條、貼牆最小版的暗礁與沉船帶、牆、深海與八個海域、群落）。
  - **第四波**：永晝園（前庭＋歡迎回來廳＋湯屋＋原點、碎片的假資料與記號）、規則資料、冒煙。
- 和 M2～M5 一樣：**只做機制，不匯入內容**；工單**沒有預先寫好的驗收測試**，每一張列的是驗收條件，做的人自己寫成測試（測試自帶最小假資料）。0021 的解讀編號是 **W**（W1～W92；使用者 2026-12-03 要地裁決之後補的 W93～W113 在 0021 文末「M6-sites 的讀法」）。
- **使用者 2026-12-03 第五步後的裁決**（dev/status.md）補七張（38～44）：任務點的 `site`（要地 23 個）、`area`（任務區域 6 個）、`net` 的固定子網引擎都沒有 → 要地＝多層地圖、任務區域＝地下城地圖（舊介面的地下城搬進引擎）、新的內容種類「固定子網」；順便補 M6-mech-own 回報的兩個缺口（殘響接手的核心出口、臨檢沒收機甲的接縫）。
- 三份成人打工（露露餐館、啦啦隊、藍月汽車旅館）的三階段是內容：引擎的 `work` 已經支援三階段與 `need.extra`，**不另開工單**；M6-partner-work 的驗收多一條「三種第三階段的條件寫得出來」（用假資料）。

## 每一張都適用的規定

1. 不 commit、不 push（總指揮統一做）。做完跑自己工單的測試與 `engine/` 的 `npx tsc --noEmit`（介面的跑自己的測試與 `vue-tsc`）；全套留到收尾（dev/project.md「測試準則」）。紅燈照實回報，不擋進度。
2. 內容資料一律用測試自帶的最小假資料，不讀也不改 `engine/data` 的內容類。測試放工單指定的路徑，直接進主套件。
3. 新功能放 `engine/src/features/<功能>/`，只 import `'../../core'`；做完在 `engine/src/features/index.ts` 的 `FEATURES` 加一行（順序有要求的寫在工單裡）。
4. 讀別的功能的東西只經由 `meterOf`、`k.stats`、`k.conditions`、`k.content`、核心的狀態，與 0021 第十三節的掛點和「共用的資料慣例」；寫只經由變更與效果；**不讀別的功能的 `state.ext`**。「有人註冊才…」的地方，那個功能沒裝時要照樣跑：效果先問 `k.effects.has`、衍生數值先問 `k.stats.hasStat`、條件先看 `k.conditions.kinds()`、掛點沒有人答就當沒有。
5. 報告的 `action` 用自己的前綴（0021 第十三節）；改狀態的入口都是「匯出一個純函式，回傳報告草稿」，不成立時丟 `ActionBlocked` 或回傳原因，原因寫成給玩家看的完整句子、一條一個條件。條件都寫 `describe`（`requires` 不成立用 `k.conditions.explain` 接成原因）。
6. 規則的數字在功能裡寫一份照設計書的預設（`DEFAULT_…`），並開一種規則的內容種類（`overridable: true`）讓資料蓋掉；資料檔最後由 M6-data-rules 補。設計書沒寫或對不上的照 0021 第十四節（W1～W92），**做的時候看到設計書有相反的寫法就停下來回報**。
7. 新的效果都是 `ai: false`（只有 `relation_tag` 例外，W46）；`tests/features/M2-fix-bugs.test.ts` 的 B022 對照清單跟著補。
8. 註冊戰鬥行動照 dev/adr/0014：`icon`、`picks`（`run` 讀的每一個 `input.pick` 的鍵）、用武器攻擊一次的加 `tags: ['weapon_attack']`；`tests/features/M1-picks.test.ts` 的「還沒有圖的鍵」清單跟著補新的圖示鍵。
9. 不變式照 0021 第十五節的號碼範圍往後加（先讀檔尾）；每一條都指到一個存在的測試。
10. 核心的五張（M6-core-hull、M6-core-seams、M6-core-gaps、M6-sites-core、M6-smoke）改的是 `coreDirs`：派 cpp-architect 角色（使用者 2026-12-03：至少 opus、xhigh），派工時明說可以改哪些核心路徑。它們回報「ADR 做不到」的地方，先回到 cpp-architect 改設計，再往下。其餘照 dev/project.md：改程式派 cpp-feature／cpp-ui（sonnet），資料派 cpp-data。
11. **示意模式**（介面的工單）：開局就有的東西是開新局的選項，只有示意模式開著才出現；世界上的東西放 `ui/src/data/demo/`；示意包不整筆蓋掉 `engine/data` 的規則表。
12. 設計書同步（dev/project.md「實作與設計書同步」）：每張工單的回報都要分開列「暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的」，總指揮當下同步進 docs/。

## 工單

| # | 工單 | 交給 | 做什麼 | 主要動到 |
|---|---|---|---|---|
| 1 | M6-fix-carry | cpp-feature | M5 第二輪的引擎欠帳：攝影臂與針孔留在現場、化身外觀只在特定設施換、opinion 的 `seatsOf` 原因、fixer 的 `opinion_reward`、預算的規則欄位、寄放處與店長互斥的測試 | `features/media`、`deck`、`opinion`、`fixer`、`channel`、`home`（只加測試） |
| 2 | M6-fix-carry-ui | cpp-ui | M5 第二輪的介面欠帳：家園與輿論戰沒接的欄位、`ui/src/lib` 與 `stores/engine.ts` 的規則判斷盤點與換掉、LiveGoals 夾回 | `ui/` |
| 3 | M6-core-hull | cpp-architect | 核心的機體：欄位、掛上與拿下、溢出、停機、開艙、機甲的武器、部位的 pick、回合的行動點與倒數、`hull.hit`／`hull.end`／`hull.mount`、畫面的欄位 | `core/types/battle.ts`、`core/battle/*` |
| 4 | M6-mech | cpp-feature | 新功能 `mech`：骨架與武器的內容、啟動、換檔、手動解除、主砲、開艙、部位、停機、損毀、電磁；combat 的瞄準宣告部位 | `features/mech`（新）、`features/combat`（幾行） |
| 5 | M6-mech-enemy | cpp-feature | 敵方的機甲：enemies 的 `kind: 'mech'` 寫 `mech_ready`、AI（啟動時機、換檔、主砲的分數、逃生艙）、八款的招牌、墳場的殘骸、掉落的殘件 | `features/enemies`、`features/mech` |
| 6 | M6-mech-counter | cpp-feature | 反制：駭同步鏈路、鎖槍、推檔、橋權、外接鏈路；commission 把連動放進戰鬥的 origin | `features/hack`、`features/mech`（幾行）、`features/commission`（一處） |
| 7 | M6-construct | cpp-feature | 內海的構裝體：啟動、吃感載的機體、駕駛艙、打爛與修復 | `features/netcombat`、`features/deck` |
| 8 | M6-ui-mech | cpp-ui | 戰鬥畫面：機體條、啟動與換檔與解除、部位的選擇、主砲的預警格、停機與開艙、構裝體 | `ui/` |
| 9 | M6-core-seams | cpp-architect | 劇情計數器的保護與 `story_counter`、`placeMatch`、`sink.before` 的 `mult`／`cap`、`NET_MAP_KINDS` 加 `evergleam` | `core/state`、`core/battle/run.ts`、`core/grid/model.ts` |
| 10 | M6-mech-own | cpp-feature | 己方的機甲：存檔、`mech_grant`、帶進戰鬥、佔主武器格、臨檢、兩具的名額、夥伴由玩家下令、寫回、連結量 | `features/mech`、`features/gear`（幾行）、`features/summons`（一處） |
| 11 | M6-mech-garage | cpp-feature | 整備費、修理、大修、換裝、升級、換骨架、緊急處理、領走與車庫、殘件；備援路線（墳場、標售、黑市一次出價） | `features/mech` |
| 12 | M6-mech-skills | cpp-feature | 機師樹的機甲技能逐條寫成測試資料、回報寫不出來的；副駕 | `features/abilities`、`tests/` |
| 13 | M6-quest | cpp-feature | 新功能 `quest`：內容種類、條件與效果的轉換、計數器、旗標、`start_quest`、存檔、讀檔的孤兒、三個視圖、載入檢查與警告 | `features/quest`（新） |
| 14 | M6-quest-run | cpp-feature | 執行器：活動 `quest`、七種動作、`at`、隊友、`extra`、互斥與可錯過、期限、結局、`adult_scene`、任務點的 `dress` | `features/quest` |
| 15 | M6-quest-start | cpp-feature | 七種開頭；牆報；回答 `npcs.topics`、`director.pool` | `features/quest` |
| 16 | M6-legend | cpp-feature | 傳奇終幕的選版、入口的預告、撤退重選、載入檢查 | `features/quest` |
| 17 | M6-director-seams | cpp-feature | 事件的 `feed`／`later` 換成效果、`event_seed`、`director.pool` | `features/director` |
| 18 | M6-later | cpp-feature | 新功能 `later`：`later`、`feed` 兩個效果、排程與生效、重複、回答 `social.feed`、文字槽 `feed_text` | `features/later`（新） |
| 19 | M6-npc-rel | cpp-feature | `npc_desc`、`rel` 與 `relation_tag`、`lover`、好感度的模板機制、`npcs.topics`；home 的同居與搬走、contract 回答 `npcs.lover` | `features/npcs`、`features/home`、`features/contract`（各幾行） |
| 20 | M6-npc-life | cpp-feature | 日子改成資料、存檔規則三項、`nl:` 旗標、`feed`／`spawn`、`npc_news`、`npc_state` | `features/npcs` |
| 21 | M6-body | cpp-feature | `look.body`：建角收、NPC 生成時抽、條件 `look_body`、效果 `body_step` | `features/creation`、`features/npcs`（生成） |
| 22 | M6-dress | cpp-feature | 穿著：條件 `wearing`、效果 `dress`／`undress`、鎖與收納、疊鎖、期限、對象可以是夥伴與契約人（W92）；打工制服 `own`／`issue`；契約的「要求」與「指定」 | `features/gear`、`features/work`、`features/contract`（幾行） |
| 23 | M6-partner-work | cpp-feature | 帶夥伴打工（夥伴也換制服，要 22）；三種第三階段的條件寫得出來 | `features/work` |
| 24 | M6-ui-garage | cpp-ui | 車庫與整備換成引擎；備援路線；出發前的機甲 | `ui/` |
| 25 | M6-ui-quest | cpp-ui | 日誌、牆報、任務視窗、對話選單的話題、地圖標記與優先度、示意線 | `ui/` |
| 26 | M6-ui-people | cpp-ui | 關係標籤與描述、帶夥伴打工、建角的身體欄位、穿著的鎖與收納 | `ui/` |
| 27 | M6-netrun-sink | cpp-feature | netrun 認 `pressure: 'sink'`、`pursuit`、沉溺的各項、拔線的 DC 與表、`lock` | `features/netrun` |
| 28 | M6-reef-wreck | cpp-feature | 新功能 `wreck`：暗礁的通路（貼牆）、水道圖、過礁事件、沉船帶（無名的船）、大件與回程、牆 | `features/wreck`（新） |
| 29 | M6-deep | cpp-feature | 新功能 `deep`：一趟潛水、海域與海況、敵人的抽法、沉積、浮點、海流、溫和、戰敗、過牆的標記 | `features/deep`（新） |
| 30 | M6-deep-seas | cpp-feature | 八個海域的地形 | `features/deep` |
| 31 | M6-colony | cpp-feature | 新功能 `colony`：群落、從深海走過去、園門、居民的門、觸發點 | `features/colony`（新） |
| 32 | M6-ui-outside | cpp-ui | 暗礁的通路、沉船帶與深海的地圖、沉溺條、海流的選擇、群落 | `ui/` |
| 33 | M6-evergleam-foes | cpp-feature | 碎片的格式與正規化、六個記號 | `features/enemies`、`features/netcombat` |
| 34 | M6-evergleam | cpp-feature | 新功能 `evergleam`：四層、兩個園區的給與取、休息室與留一會兒、出口鈴、原點、戰敗、不能直播 | `features/evergleam`（新）、`features/live`（一處） |
| 35 | M6-ui-evergleam | cpp-ui | 永晝園的畫面 | `ui/` |
| 36 | M6-data-rules | cpp-data | M6 的規則表（不含內容） | `engine/data/rules/` |
| 37 | M6-smoke | cpp-architect | 具名的情境、M6 的冒煙主幹、種子重播、test-harness 與不變式重編 | `testkit/`、`tests/smoke` |
| 38 | M6-core-gaps | cpp-architect | `turn.control` 的 `auto`（AI 替己方打一回合、敵我不變；殘響接手要的核心出口）。臨檢沒收機甲不是核心，寫在 11 的補充二 | `core/battle/turn.ts`、`registry.ts`、`types/battle.ts` |
| 39 | M6-sites-core | cpp-architect | 地圖實例的 `place`、`placeOf`；`placeMatch`／`placeProblems` 認 `site`（含 `floor`）、`area`、`net` 的固定子網與群落；`site`／`area` 地圖種類；四種新格子；`onSheet`、`lightOf` 兩個掛點；手畫網內圖導出節點圖 | `core/state/place.ts`、`core/grid/*`、`core/types/grid.ts` |
| 40 | M6-sites | cpp-feature | 新功能 `sites` 的要地：內容 `site`、活動 `site`（進、換層、出、地下通道、戰敗丟回門外）、`enter_floor`；事件 `move` 到要地／區域／固定子網（掛點 `director.move`）；quest 認三種任務點 | `features/sites`（新）、`features/director`、`features/quest`（各幾行） |
| 41 | M6-areas | cpp-feature | 任務區域：內容 `area`、`area_rule`、遭遇／陷阱／藏貨／安全點、光線、刷新（舊介面的洗牌搬進引擎） | `features/sites` |
| 42 | M6-net-maps | cpp-feature | 固定子網 `net_map`：netrun 的 `setup.fixed`、前面接生成的深海路線、三個入口（事件、潛網點、群落） | `features/netrun` |
| 43 | M6-ui-sites | cpp-ui | 通用的地點畫面（要地與任務區域）、固定子網的標頭、任務標記；拿掉舊的地下城 | `ui/` |
| 44 | M6-mech-gaps | cpp-feature | 己方殘響接手（回答 38 的 `auto`）；臨檢沒收機甲（security 的 `scan.carried` 多 `seize`，mech 寫成扣押） | `features/mech`、`features/security`（幾行） |

**每一波幾張**：第一波 8 張（1～8）、第二波 18 張（9～26）、第三波 6 張（27～32）、第四波 5 張（33～37）。合計 37 張（草案約 34 張，多的三張是穿著〔使用者追加〕、M5 第二輪的介面那一張、己方機甲拆成三張）；**使用者 2026-12-03 第五步後的裁決再補 7 張（38～44），共 44 張**：38、39 是核心（第七步），40、41、43、44 算第二波，42 算第三波。

dev/work/M5-closeout-notes.md 標 M6 的待辦各落在哪一張：`npc_desc`（19）；好感度模板（19 只做機制，數字等使用者，W45）；帶夥伴打工（23，W55）；`look.body`（21，畫面 26）；`rel` 與 `lover`、同居與搬走（19）；`later`（18，事件那一半 17）；`body_step`（21）；NPC 日子資料化與 `feed`（20、18）。末節「M5 收尾之後留下的」：介面沒接的與盤點（2）、引擎缺的三項（1）、測試沒驗到的（1 的寄放處與店長；2 的 LiveGoals）、攝影臂與針孔留在現場、化身外觀（1）、NPC 日子（20）。**放在第一步當 M6-fix-carry，不併進對應工單**：理由是它們分散在 media、deck、opinion、fixer、channel、home 六個功能，和 M6 的新工單沒有共用的檔，第一步讓 M6-core-hull 獨佔核心時正好有一個不衝突的位子。

## 相依

```
第一波
3 core-hull ─ 4 mech ─┬─ 5 mech-enemy ─ 6 mech-counter
                      └─ 8 ui-mech（要 4、5、7）
3 core-hull ─ 7 construct
1 fix-carry、2 fix-carry-ui：不依賴 M6 的任何一張

第二波
4 mech ─ 10 mech-own ─┬─ 11 mech-garage ─ 24 ui-garage
                      └─ 12 mech-skills
9 core-seams ─ 13 quest ─ 14 quest-run ─┬─ 15 quest-start（要 17 的 director.pool、19 的 npcs.topics）
                                        └─ 16 legend
38 core-gaps、11 mech-garage ─ 44 mech-gaps（殘響接手、臨檢沒收）─ 12 mech-skills（都改 features/mech 或接著讀，依序）
39 sites-core ─ 40 sites（也要 17：都改 director；要 15：都改 quest）─┬─ 41 areas
                                                                     └─ 42 net-maps（也要 27：都改 netrun）─ 31 colony（補充：往固定子網的路）
43 ui-sites（要 40、41、42）
17 director-seams ─ 18 later（要 20 的 npc_news、npc_state 才完整；沒有也跑得起來）
19 npc-rel ─ 20 npc-life ─ 21 body（都改 features/npcs，依序）
22 dress（要 14 的拍子 quest.node／quest.end 才測得到 node 的期限；沒有也能先用假報告測）
23 partner-work（**要 22**：一起打工時夥伴也照制服 `dress`〔使用者 2026-12-03〕；也都改 features/work）
介面：25 ui-quest（要 13～16、22）；26 ui-people（要 19～23）

第三波
9 core-seams ─ 27 netrun-sink ─┬─ 28 reef-wreck
                               ├─ 33 evergleam-foes（碎片的格式；深海與永晝園都用）
                               └─ 29 deep（要 33）─┬─ 30 deep-seas
                                                   └─ 31 colony
32 ui-outside（要 27～31）

第四波
33 evergleam-foes（排在第十六步）─ 34 evergleam（要 31 的園門、27、33）─ 35 ui-evergleam
36 data-rules：引擎的功能都做完之後；37 smoke：最後
```

**不要同時做的**（改同一批檔）：
- `features/mech`：4、5、6（只讀狀態的幾行）、10、11、44 依序，彼此不同時。
- `features/quest`：13、14、15、40（幾行）、16 依序。`features/sites`：40、41 依序。`features/netrun`：27、42 依序。
- `features/npcs`：19、20、21 依序（21 只動生成）；19 也改 `features/home`、`features/contract` 幾行，那時候不要有 22（也改 contract）在跑。
- `features/work`：22、23 依序。`features/gear`：10（`gear.slots_taken`）與 22 不同時。
- `features/director`：17、40（`move` 的指示，幾行）依序，都不和任何改 director 的一起。`features/security`：只有 44（`seize` 的接縫，幾行）。`features/enemies`：5 與 33 不同時（兩張隔得遠，自然不會）。`features/netcombat`：7 與 33 不同時。`features/hack`：只有 6。`features/commission`：6 改一處（origin 的連動），那時候不要有 14、16（只 `launch`，不改 commission，但會跑它的測試）以外的 commission 改動。`features/abilities`：只有 12。
- **介面的八張彼此不同時**（都改 `ui/src/stores/engine.ts`）；21 會改建角的引擎格式，26 在 21 之後。
- 核心的四張（3、9、38、39）不和別的改核心的同時；3 在第一步、9 在第五步、38 與 39 在第七步（同一位 cpp-architect 依序做，先 38）。

`FEATURES` 的順序：`mechFeature` 排在 `enemiesFeature`、`summonsFeature` 之後、`abilitiesFeature` 之前（`mech_active` 讓技能讀）；`questFeature` 排在 `directorFeature`、`npcsFeature`、`commissionFeature`、`opinionFeature` 之後；`laterFeature` 排在 `npcsFeature`、`socialFeature`、`directorFeature` 之後；`wreckFeature`、`deepFeature`、`colonyFeature`、`evergleamFeature` 排在 `netrunFeature`、`diveFeature` 之後（照這個順序）；`sitesFeature` 排在 `worldFeature`、`exploreFeature`、`directorFeature` 之後。

## 建議的順序（同時最多兩張）

| 步 | 甲 | 乙 |
|---|---|---|
| 一 | 3 core-hull（cpp-architect） | 1 fix-carry |
| 二 | 4 mech | 2 fix-carry-ui |
| 三 | 5 mech-enemy | 7 construct |
| 四 | 6 mech-counter | 8 ui-mech |
| 五 | 9 core-seams（cpp-architect） | 10 mech-own |
| 六 | 13 quest | 19 npc-rel → 11 mech-garage（npc-rel 做完接著派，已在做） |
| 七 | 38 core-gaps → 39 sites-core（cpp-architect，同一位依序） | 14 quest-run |
| 八 | 17 director-seams | 44 mech-gaps |
| 九 | 15 quest-start | 20 npc-life |
| 十 | 40 sites | 12 mech-skills |
| 十一 | 16 legend | 18 later |
| 十二 | 41 areas | 22 dress |
| 十三 | 21 body | 24 ui-garage |
| 十四 | 23 partner-work | 27 netrun-sink |
| 十五 | 42 net-maps | 25 ui-quest |
| 十六 | 28 reef-wreck | 33 evergleam-foes（第四波的，提早：深海也要碎片的格式） |
| 十七 | 29 deep | 26 ui-people |
| 十八 | 30 deep-seas | 31 colony（含補充） |
| 十九 | 34 evergleam | 44 wall-colony（等 trace-scope 與 deep-seas 合併；使用者 2026-12-03 新增） |
| 二十 | 36 data-rules | 32 ui-outside |
| 二十一 | 35 ui-evergleam | — |
| 二十二 | 37 smoke（cpp-architect） | — |

- **第一步派**：M6-core-hull（cpp-architect 角色）與 M6-fix-carry（cpp-feature）。核心那張獨佔 `core/battle`；fix-carry 只碰 media、deck、opinion、fixer、channel 與 home 的測試，不碰核心。
- 第四步做完是**第一波**：一場徒步小隊對一具敵方女武神（精英）與一具戰姬機「咲」（首領）的戰鬥走得完：它們照時機啟動、換檔、充能主砲；玩家用電磁、駭鏈路、瞄準部位、開艙、撐時間解掉；機體歸零與時間到兩種下來；畫面看得到。內海的構裝體也走得通。
- 第七步做完時**核心的介面就定了**（M6 不再改核心，冒煙除外；第五步之後使用者的要地裁決多了 38、39 兩張核心，排在第七步）。第 3、9、38、39 張回報「ADR 做不到」的地方，先回到 cpp-architect 改設計，再往下。
- **第七步的排法**：14 quest-run 先做、只呼叫 `placeMatch`（不寫死 `site`／`area` 到不了；見它的總指揮補充）；39 同一步把 `placeMatch` 補上三種地點；`site`／`area`／固定子網的任務點由 40（第十步）補 quest 的幾行。這樣 quest 的工單不必等要地，要地也不必擠進 quest 的那一串。
- 第十四步做完（加上第十三、十五、十七步的三張介面）是**第二波**（要地與任務區域：第十二步做完；它們的畫面 43 在第十九步）：主角用 `mech_grant` 拿到一具、帶進戰鬥啟動、和喬的老七同場（第三位灰掉）、戰後寫回、週一付整備費、送修；示意線從 NPC 的話題開頭、走完三個任務點、結局寫旗標與計數器、動態牆隔幾小時出貼文、`later` 隔天寫一則近況；穿著被任務點鎖住、任務點結束換回；畫面看得到日誌、牆報、地圖標記（壓在別的圖示上）；從街上進一處三層的要地、換層、任務點在第 2 層成立、出來；進垃圾滑道踩陷阱、翻藏貨、短休、再進去重擺；殘響接手一回合；臨檢扣押背著的機甲。
- 第二十步的 32 做完是**第三波**（第四波的 33 提早在第十六步做，深海要碎片的格式）：買水道圖、過三段暗礁、沉船帶走到船心、沉溺 50 過牆、深海兩個海域、去一次群落、從群落走隨機的深海路到一張固定子網（`rg_<id>_origin` 的假資料）再回到群落、浮點上浮；沉溺不會自己漲。
- 第二十一步做完是**第四波**：從門町進永晝園走完四層或在出口鈴離開。
- 每一步兩張都回來就開下一步，不等主套件全綠；每張只跑自己工單的測試與 `tsc`，紅燈記在提交訊息或 dev/status.md；全套集中在 M6 收尾。
- 第三、四波使用者不要的話整段跳過（`netrun` 不改、沒有 `wreck`／`deep`／`colony`／`evergleam`）；36 不寫那幾張表、37 不寫那幾條冒煙。42 net-maps 仍要做（任務點的固定子網，事件與潛網點兩個入口），只是不接群落的路線、不等 27（排在 40 之後任一步）。

## 收尾（照 M5 的做法）

| 步 | 誰 | 做什麼 | 產出 |
|---|---|---|---|
| 甲 | M6-smoke（第 37 張） | 具名的情境、冒煙主幹、種子重播、分層檢查、test-harness 與不變式對一次（M6 的不變式重編成連續） | `engine/tests/smoke/m6*.test.ts`、斷掉的寫 bug 報告 |
| 乙 | cpp-reviewer（引擎一份、介面一份，可以同時） | 審查這一批的引擎與介面 | dev/reviews/<日期>-M6.md、<日期>-M6-ui.md |
| 丙 | cpp-tester-whitebox、cpp-tester-boundary（可以同時）；cpp-tester-probe 一支 | 白箱補分支、邊界找數值與對抗性的 AI 回應；探針追「一具機甲從啟動到損毀到大修」與「一條任務線從開頭到結局（含 later 與 feed）」的每一份報告與掛鉤 | 測試、dev/bugs/<日期>-<id>.md、dev/probes/mech-<日期>.md、quest-<日期>.md |
| 丁 | 總指揮 → 使用者 | 審查與 bug 報告裡要定的事成批問，每題附建議 | 裁決記進 dev/status.md |
| 戊 | cpp-architect 開修正的工單，sonnet 實作（核心派 cpp-architect 角色，其餘 cpp-feature／cpp-ui） | 三批：`M6-fix-review`（引擎審查的必修與應修）、`M6-fix-bugs`（白箱與邊界的 bug）、`M6-fix-ui`（介面審查與引擎改動帶來的跟改） | 修正、回歸測試、0021 的實作補記、不變式（從 1246 起：M6-smoke 重編之後 M6 是 814～1231、M6-smoke 自己的 1232～1245，見 dev/adr/0021 第十五節「M6-smoke 重編之後的號碼」；原本寫的 1250 是重編前的佔位） |
| 己 | 總指揮 | 介面重建：重新建置並發布介面成品（下一版）；設計書跟著這一批的裁決改完之後跑 `python3 tools/docs/check.py`、重建並發布設計書成品（dev/project.md「設計書成品同步」），回報新的版本號；dev/status.md 記收尾、commit 與 push | 介面成品、設計書的新版 |

### 修正的排程（戊的產出；cpp-architect 2026-12-04）

工單：`dev/work/M6-fix-core.md`（甲一 13 項、甲二 5 項，cpp-architect 角色）、`M6-fix-review.md`（乙 14、丙 10、丁 21、庚 7 項，cpp-feature）、`M6-fix-bugs.md`（22 條 bug 的歸屬；細節 9 條：乙 B078、B079，丙 B072、B075、B076、B077、B080、B093、B115）、`M6-fix-ui.md`（【先】12、【後】12，cpp-ui）、`M6-fix-data.md`（10 條，cpp-data）。設計：`dev/adr/0022`（F1～F14）。不變式從 **1247** 起（1246 已被「收尾提前修」的 npc_life 用掉）：甲 1247～1259、乙 1260～1274、丙 1275～1289、丁 1290～1304、庚 1305～1309、戊 1310～1312、己 1313～1315；甲二最後重編成連續。

同時最多兩張實作。兩條線：

| 步 | 線 A | 線 B | 為什麼可以並行 |
|---|---|---|---|
| 1 | **甲一**（核心介面） | **戊**（資料）→ 回來接 **庚**（畫面欄位）→ 回來接 **己【先】**（只動 ui/） | 甲一只動 `core`／`shell`／`testkit`／設定；戊只動 `engine/data`（不碰乙、庚的兩個規則檔與丙的 `nl_poached`）；庚只動 opinion、channel、security、sites；己【先】只動 `ui/` |
| 2 | **乙**（mech、gear、work、contract、trade、craft） | **丁**（netrun、wreck、deep、colony、evergleam、`director/run.ts`；太大可拆丁一→丁二） | 兩組的功能資料夾不重疊；都要甲一的介面 |
| 3 | **丙**（quest、director 除 `run.ts`、npcs、creation、roster） | 丁（續） | director 拆檔：丙不碰 `run.ts`、丁只碰 `run.ts`；丙要等戊（`npc_life.json`） |
| 4 | **己【後】**（介面跟改、B043） | — | 要乙、丙、丁、庚、戊、甲一都回來 |
| 5 | **甲二**（分層檢查加 `actor.ext`、牆外長冒煙拆段、冒煙的 `it.fails` 轉正、不變式重編、全套清零） | — | 要所有組回來（B043 的檢查掃 ui/） |
| 6 | 總指揮的「己」（發布介面與設計書） | — | |

- 硬前置：乙、丙、丁 ← 甲一；丙 ← 戊；己【先】← 戊（介面的兩條紅燈可能因戊的 `where` 消失）；己【後】← 乙、丙、丁、庚（每一條寫了等誰）；甲二 ← 全部。
- 共用的檔：`dev/invariants.md`、`dev/adr/0022` 各組都追加（先讀檔尾、撞到重讀）；`tests/smoke/**` 只有甲二改；`tests/repro` 的固定檔不重錄，要重錄的列給甲二。
- 全套逾時（21 條負載逾時、m6-outside 187 秒）：甲一第 13 項把主套件時限改 30 秒、加 `tests/long/` 與 `vitest.long.config.ts`、`test:smoke` 一起跑長冒煙；甲二第 2 項把 m6-outside 拆三段留在主套件、從頭到尾那一趟搬進 `tests/long/`。每組只跑自己的測試；全套只在甲二跑。
- 要使用者定、本批照現狀或暫定做的 15 項，列在 `M6-fix-review.md` 附錄二（總指揮成批問）；M6-plan 末尾「留」逐條的去向在同檔附錄一。
- 線 B 的步 1 是三張接著做；甲一回來時線 B 還沒輪完，丁就排在線 B 正在做的那一張後面（線 A 先開乙），不要同時開第三張。

審查與測試的重點（寫給乙、丙）：

- **機體的生命週期**：`dropHull` 的六種原因（`time`、`break`、`manual`、`eject`、`out`、`battle_end`）每一種都發一次 `hull.end`、武器換回原本的、剩的耐久記對；溢出不打機師（W1）；停機的那一輪不倒數、恢復時還有原本的回合；開艙只在停機中；電磁只對機體加倍、神經與快感不打機體；回灌的 % 在 10～75 之間（W5）；護甲合計不超過 8；機甲的行動點加值不算進全身 +1 的上限，但仍受 `ap.max` 管。
- **名額與每場一次**：己方同時最多兩具（第三位灰掉的原因句對）、一具解除之後名額釋放但它這一場不能再啟動；敵我各算各的；手動解除不算損毀。
- **寫回與帳**：戰後的 `durability_now` 與狀態（W83）、損毀要大修才能再啟動、整備費從取得的下一個週一之後起算（W84）、欠一週上限 −5 最多 −15、補付回來、夥伴的機甲由主角付（W85）、夥伴離隊不付。性質測試：任意順序的修理、大修、換裝之後，耐久在 0～上限、板材件數只減不增。
- **任務線**：DATA 14.12 的每一條錯誤與警告都有一個壞資料的測試；計數器只經效果改（一般的 `counter` 變更碰 `story:` 整筆不收）、夾值與 `applied`、`counter_log` 最多 50 筆；AI 的來源寫不出 `counters`、`start_quest`、`story:` 旗標；互斥與可錯過（W29）；期限到期兩種寫法；一條線只開頭一次；撤退回到入口重選傳奇的版本、副本內重來不重選；讀檔時引用不存在的線進 `orphans`、不崩；`questMarkers` 不給還沒成立的開啟點、沒開著的任務點、`closed` 的線。
- **later 與 feed**：到時間生效一次（快轉、睡覺、讀檔補算都一次）；回退、重讀結果一樣；`requires` 到時不成立整筆作廢；重複的 `later` 只帶 `affinity`；動態牆仍是純函式（呼叫前後狀態逐位元組相同）。
- **穿著**：鎖住的格位不能脫、換、染、改、賣；疊鎖三層的到期順序；原本那件被拿走時留空；期限在獨佔的活動裡延到活動結束；`pc_unwilling` 被關掉時不鎖；存檔規則 `dress_lock` 關掉；存讀之後鎖與收納都還在。
- **牆外**：深海走一整趟不碰誘惑、不被快感打到的人沉溺一點不動（使用者裁決）；單一來源一次最多 +6；`sink` 區沒有追蹤度（效果與管理行動被拒、原因句對）；沉船帶追蹤度照漲但不發增援；拔線的 DC 最高 25；永晝園的四層加總和 CYBERSPACE 8.9「估一趟」對得上（不算快感與取約 +30）。
- **地點**（38～44）：`placeMatch` 仍是純函式、`block`／`bridge`／網內街區的結果和 M6-core-seams 一樣；離開或被丟出要地之後沒有殘留的地圖實例；`refreshSheet` 只動 `M`、`L`；照明只能調遠；固定子網的 `place.sheets` 不含路線；`move` 的指示沒有人接時載入擋下；殘響接手只一回合、敵我不變；扣押的機甲帶不進戰鬥、不收整備費。
- **拿掉一個功能照樣跑**：八個新功能（多 `sites`）各自拿掉一次，主套件的其餘測試全過。
- **AI 的對抗**：AI 給的 `counters`、`start_quest`、`mech_grant`、`dress`、`npc_desc`、`later`、`feed` 整批驗證不過；AI 的 `relation_tag` 只進待確認；AI 給的追蹤度在 `sink` 區整筆拿掉。


### NPC 站在格子上（使用者 2026-12-04 裁決；cpp-architect 2026-12-04 排入）

工單：`dev/work/M6-people-core.md`（**格甲一** 10 項、**格甲二** 4 項，cpp-architect 角色）、`M6-people.md`（**子** 11 項：npcs、quest 三處、abilities 的請教；**丑** 9 項：transit、home、explore 的守門；**寅** 5 項：netrun、colony；cpp-feature）、`M6-people-ui.md`（**人介面** 10 項，cpp-ui）。設計：`dev/adr/0023`（P1～P13）。不另開資料工單：車廂與家的預設版面寫在功能的程式裡（`transit/rideMap.ts`、`home/defaults.ts`），規則表的兩個新鍵（`transit_rule.passengers`、`npc_interact_rule.far_kinds`）由丑、子組照前例自己改。不變式：格甲 1317～1326、子 1327～1336、丑 1337～1341、寅 1342～1346、人介面 1347～1349；**甲二第 4 項的重編連這一段一起編**（已重編：這一行的號碼是重編之後的；原本是格甲 1320～1329、子 1330～1339、丑 1340～1349、寅 1350～1354、人介面 1355～1357）。

插進上面那張表之後的先後（同時最多兩張；原本的步 4、5、6 改照這張）：

| 步 | 線 A | 線 B | 為什麼可以並行 |
|---|---|---|---|
| 3 | 丙 | 丁 | 照原表 |
| 3a | **格甲一**：丙、丁先回來的那一條線接 | 另一條照舊（丙或丁續） | 格甲一只動 `core`／`shell`／`testkit`，而且**行為不變**（沒有功能回答時 `gridPeople` 是空的、`action.target` 沒人答），不會讓丙、丁的測試變紅 |
| 3b | **丑**（接格甲一那一條線） | 同上 | 丑只動 transit、home、explore 的兩個守門與 `transit_rules.json`；乙丙丁庚都不碰這些 |
| 4 | **子**（等丙、格甲一、丑） | **寅**（等丁、格甲一） | 子只動 npcs、quest 三處、`abilities/training.ts`、`npc_interact_rules.json`；寅只動 netrun、colony |
| 4b | **己【後】**（等乙丙丁庚；只動 `ui/`）：子、寅哪一條先空出來就接 | 子或寅（續） | 己【後】只動介面，和引擎的組不重疊 |
| 4c | **人介面**（等子、丑、寅、己【後】） | — | 和己【後】改同一批畫面，排在它後面 |
| 5 | **格甲二 → 甲二**（同一次派給 cpp-architect：先格甲二再甲二） | — | 格甲二要子丑寅都回來（冒煙、重播、分層檢查）；甲二要全部回來 |
| 6 | 總指揮的「己」（發布介面與設計書） | — | 設計書另照 `dev/adr/0023` 文末「設計書要跟著改的」與各組回報同步 |

- 硬前置：格甲一 ← 甲一（已回來）；丑 ← 格甲一；子 ← 丙、格甲一、丑（子回答丑宣告的掛點 `transit.passengers`）；寅 ← 丁、格甲一；人介面 ← 子、丑、寅、己【後】；格甲二 ← 子、丑、寅；甲二 ← 全部（含人介面）。
- 衝突排開：npcs、quest 的檔丙改完才給子；netrun、colony 丁改完才給寅；`MainScreen.vue`、`HomeScreen.vue`、`SubnetScreen.vue` 己【後】改完才給人介面；`tests/smoke/**` 與重播固定檔只有格甲二、甲二改（各組列「因為要相鄰而紅」的清單）。
- 行為改變（要預期的紅）：只寫區的出沒變成一塊街區（NPC_SYSTEM 5.2 原文）、在格子圖上互動要相鄰、家都進得去、搭車在一張圖上。舊測試的改法只有「互動之前加 `meet(game, id)`」，不改預期；改了預期的逐條寫理由。
- 要使用者確認、本批照建議先做的：設施外相鄰也算（ADR 0023 P3）；遠端與管理的操作不受相鄰限制（P6）；不在格子圖上時照出沒表、全算在旁邊（P7）。

## 這一批刻意不做的

- **機甲**：以機代酬（ITEMS 14.6「之後補」）；黑市拍賣的競價（W19 只做一次出價）；載具的叫來以外的駕駛；機甲在城裡與探索中；敵方主動指定部位；機師線「再開一次」的五步、喬與真白的機甲線的任務內容（內容；只有 `mech_grant` 這個效果與假的任務點）；器靈的訂閱帳單（CRAFTING 15.2 的崑崙另算）。
- **任務線**：正式的主線內容與傳奇終幕的正文（使用者 2026-12-03：只做框架＋假資料＋一條示意線）；載入時逐筆剔除與載入報告（W21，留給 M7 的世界包）；系列頁（SERIES 第 8 節的委託與線索成員）只給任務線那一半；放棄任務的操作（設計書明寫沒有）。
- **later 與 feed**：AI 改寫貼文以外的文字（`feed_text` 只改措辭）；`passerby` 以外的路人生成。
- **NPC**：好感度模板的數字（W45，等使用者）；`rel` 給 AI 當寫法；NPC 的 `body_step`。
- **NPC 站在格子上**（ADR 0023）：住戶白天「在家」與他的出沒表「在街上」的矛盾（兩張圖不會同時看到，先不處理）；街上、車上的無名路人（只放具名的人）；NPC_SYSTEM 5.3 的活動小字（`activities`）；暗礁的通路（沒有地圖、也沒有人）；深海、永晝園、沉船帶的具名的人（之後有了照 `k.grid.peopleOn` 接）；人在格子上自己走動（走路時人不動，時段換了整批換位置）。
- **身體**：TS 系統（PLAN 3.1：療程、生殖器拆裝）；`look.body` 的英文 id（W51）。
- **穿著**：AI 用 `dress` 的確認卡（EVENTS 2.4.2 的替代方案，等 M6 之後看）；名冊上的人的格位（照風格）。
- **牆外**：暗礁的近岸與中段、牆語者的前哨與嚮導、自己找水道；沉船帶的八種船、詞條、守礁人、具名的 V 級構裝；深海的「更深的地方」（沉溺 100 的中間人與他們的委託）；流竄 AI 的誓約、溺感者的傳播、群落的居民的任務線內容；群落的四張手工地圖（只用假資料）。
- **永晝園**：標本室、遊行大道、標本館與後台的門、第五層、詞條表、休息室的流竄 AI 路過、前庭的舊客人任務線、舊母帶與具名構裝、成人場景版的戰敗事件 `df_polluted_evergleam`、約五十種碎片（只做 10～12 筆假資料）。
- **要地、任務區域、固定子網**（38～43）：要地的權限層與子網的控制節點、`hazard`、`alarm_minutes` 與增援、要地裡的警戒漲幅（W100）；事件「每深一層 DC +1」（W102）；任務區域的長休與營地（W109）、「每週輪替的幾張小圖」與「淹水」的刷新、開關燈（W105、W108）；固定子網的單向鏈路、巡邏、看不到的陷阱、控制節點連到現實（W110、W112）；要地、任務區域、`rg_<id>_origin` 的地圖內容（只用假資料與示意包）。
- **TS 系統**、**世界包與編輯器**、**AI 工坊**、**SillyTavern 相容**：M7 或之後。

## 要使用者先定的事（每一項附建議；第 11～16 項 2026-12-03 使用者全照建議，見 dev/status.md）

1. **好感度的模板（W45）**：設計書沒有。使用者 2026-12-02 第 5 點只說了方向。
   建議：機制照 0021 第六節（門檻＋上限），M6 只做機制、內建的模板都沒有門檻（行為不變）。數字的建議：中間人在 40、60、80 各要一件他的線的旗標（`fx_<名>_1`～`_3`）；生成的行者到 60 要「一起出過三件委託」、普通人到 40 要「幫過他一次」（兩個都寫成計數器條件）；其他固定 NPC 套通用的（沒有門檻）；「夥伴式」＝ NPC_SYSTEM 10.3 的關係線門檻（40、60、80 各要線任務一、二、三的旗標）。定了之後寫進 NPC_SYSTEM 7.3 與資料。
2. **帶夥伴打工（W55）**：設計書沒有。
   建議：同意＝親密度 40 以上、沒有在忙、那份工作那一階段的題材他的資料沒有拒絕；一起上一班他自己擲、自己拿錢（不分主角的）、每天第一班親密度 +1、那一班他算在忙；打工事件可以把他寫成 `$b`。定了寫進 DOWNTIME 4.1 一小節。
3. **深海的八種地形要不要全做（W66）**：「繫線」「呼名」兩種原本的寫法會讓隊伍在探索中拆開，netrun 的隊伍是一個棋子。
   建議：八種都做，這兩種用 W66 的簡化讀法（繫線只管戰鬥裡的協助與一起換位；呼名讓失敗的人缺席這一層的第一場戰鬥）。另一個選項是 M6 只做和兩個園區同軸的四個海域（繫泊林、回聲廳、溫水灣、無聲帶），其餘擲到重擲。
4. **任務線的錯誤怎麼收（W21）**：DATA 14.12 寫「錯誤＝這一條線整筆不收、列在載入報告」，但引擎所有內容的慣例是整批擋下。
   建議：M6 照引擎的慣例，另給 `questProblems` 與警告；逐筆剔除與載入報告做進 M7 的世界包載入，DATA 14.12 那一句改成「M7 起」。
5. **貞網局的過牆標記（W63）**：NETRUNNING 第 7 節只說「敵對值永久有一個下限」。
   建議：+10（和戰敗與契約事件的有期限版同一級）；第一次過牆立 `story:wall_crossed`。
6. **機甲的幾處讀法（W2～W5、W7、W16～W19）**：部位要打出要害才算打中、開艙的時機與持續、主砲充能、現實的檔位、逃生艙 50%、機甲放在車上要先叫車、修理的地方看設施欄位、標售的擔保、黑市只做一次出價。
   建議：都照表；交給平衡的 session 之後再看數字。
7. **`look.body` 的值（W51）**：DATA 寫「詞條 id」，CHARACTER 1.2 只有中文。
   建議：M6 先存中文詞、順序就是級數；設計書補一份英文 id（例：`bust_size: flat, small, medium, large, huge, massive`），補了之後一張小工單換掉（存檔遷移）。
8. **群落與海流（W80）**：CYBERSPACE 8.6 寫「隨時可以走過去、不算進層數、回來接著原本那一層」。
   建議：只在海域第二層的最後（海流的選擇那一步）多一個「去群落」，不在層的中途去：netrun 的一趟沒有「暫停去別的地圖再回來」的機制，加這個要改 netrun 的存檔。
9. **其餘的暫定**（W1、W6、W8～W15、W20、W22～W44、W46～W50、W52～W54、W56～W62、W64、W65、W67～W92）。
   建議：都先照表。
10. **文件要補的幾處**（裁決之後交文件代理）：EVENTS 2.4 的新效果（`counters`、`later`、`feed`、`event_seed`、`npc_news`、`npc_state`、`body_step`、`mech_grant`、`mech_auction`、`reef_chart`）與 3.1 的新觸發點（`colony`、`deep_sea`、`evergleam_rest`、`wall`）；DATA 14.4 的選填 `text`（W36）、第 4 節 `later.repeat_days`（W43）、7.6 的 `where: 'vehicle'`（W16）、第 6.2 節的碎片轉成 `forms`（W78）、14.12 的錯誤收法（W21）；ITEMS 14.6 的擔保與黑市（W18、W19）；CRAFTING 15.3 的設施欄位 `mech_service`（W17）；NETRUNNING 第 7 節的數字（W63）；CYBERSPACE 8.6 的地形讀法（W66）與群落（W80）、8.7 的記號數字（W79）；NPC_SYSTEM 7.2 的待確認（W46）、7.3 的模板（第 1 題）、9.1 的存檔規則放哪（W50）；DOWNTIME 4.1 的帶夥伴打工（第 2 題）。

11. **樓層的寫法（W93）**：DATA 14.4 的 `floor` 是整數；QUESTS 寫的是層名與範圍（`5F`、`B1～B2`、`營區`、`3F（帳房）`）。
   建議：兩種都收：整數是第幾層（從 1 起），字串是那一層的 id（＝地圖那一張的 id，例 `5F`、`camp`）；範圍寫成陣列（`["B1", "B2"]`）；「3F（帳房）」這種寫成 `floor` 加選填的 `marker`（W94）。DATA 14.4 跟著改。
12. **臨檢沒收的機甲（W107）**【已處理（2026-12-03）：照建議做成扣押，M6-mech-gaps 實作，ITEMS 14.6、COMBAT 9.4、DATA 7.6 已同步；贖回是之後的內容】：ITEMS 14.6 與 COMBAT 9.4 原本寫「待補」。
   建議：扣押（`where: 'seized'`，記哪個勢力、哪一天），核心從骨架上拆回機師身上（「核心不會壞、不會卡死」），那位機師可以再走備援路線拿新的一具；贖回是之後的內容。另一個選項是整筆刪掉（同樣把機師空出來，但沒有贖回的餘地）。
13. **任務區域的刷新與休息（W108、W109）**：SITES 第 11 節有「每天整張重新生成」「每週輪替幾張小圖」「記號每四週重排」「每次淹水」，與「長休要在入口或營地」。
   建議：M6 只做三種：不會、每次進去重擺遭遇與藏貨、每 N 天重擺（「每天重新生成」讀成每天重擺、「四週」讀成 28 天）；輪替、淹水、長休與營地之後補。
14. **固定子網從哪裡進、走完回到哪（W111）**：
   建議：三個入口（事件的 `move`、潛網點、群落的路線）；從群落去的先走 1～3 層生成的深海路、走完或退出都回到群落入口；事件與潛網點進的照 netrun 原本的結束。
15. **在要地裡打輸（W103）**：COMBAT 第 8 節沒寫要地。
   建議：戰敗被接受之後被丟回這一次入口的外面；戰敗事件自己把人帶走（被捕、關進哪裡）的照事件。
16. **QUESTS 要改的幾處**（裁決之後交文件代理）：流竄 AI 線的個別節點還寫 `zone: rg_<id>_origin`（改成 `net: rg_<id>_origin`）；媽咪的 ① 寫「沉船帶」（統一成固定子網之後是深海路線的終點）；`at: site` 有八處不在 SITES 第 10 節的要地表裡（海棠樓、賭船「福星」、烏木廳、糖罐、甜心中央廚房、天使急救總站、萬華鏡球體、崑崙宴會廳）——要嘛補進要地表，要嘛改成 `block`＋`facility`；有一個任務點寫「`area` 骨場深處（3 層）→ `site` 熔爐 4F」，一個點兩個地點，要拆成兩點。
   建議：八處地點改成 `block`＋`facility`（它們多半是一間店或一個場館，不是多層的要地），只有真的要打進去的補進要地表；其餘照上面改。文件另外要補：EVENTS 2.4 的 `move` 收 `site`／`area`／`net`；DATA 14.4 的 `floor`、`marker` 與 `net` 的三種 id；DATA 的內容種類 `site`、`area`、`net_map` 與規則表 `area_rule`；SITES 15 節的樣本（`entries` 的新寫法）；CYBERSPACE 的固定子網；ITEMS 14.6、COMBAT 9.4 的兩項待補改成已做。

## 總指揮記：介面盤點出的引擎缺口（M6-fix-carry-ui 回報，排進合適的工單或 M6 收尾）
- opinionView 的 reserve／passives 帶 need／out 的描述句；對手步驟標籤欄位；opinion_rule 加編輯台座位數（目前常數 DESK_MAX）。
- channel 編制候選人清單（ui 自己組 candidates）；dye 染色報價函式；hostilityView 有期限下限的剩餘天數；episodePreview.events。
- prepOf 的 pr_generic 備用句改由引擎給。
- （M6-ui-mech 回報）hullPartPick 的選項加 `hint.desc` 效果說明；機甲行動專屬圖示（目前借圖）；Game 給唯讀 battleView 入口（ui 自建 BattleRun 呼叫 mechView）。

### 總指揮補充（M6-mech-own 回報後，2026-12-03）
- 核心缺口一：己方殘響接手要 `turn.control` 多一個「AI 替他打一般敵我」的出口；現在 `echo` 只存檔、不加 `echo_takeover`。排給架構師（可併進 M6-director-seams 或 M6-smoke 前的核心小單）。
- 核心缺口二：臨檢沒收機甲要有接縫改寫 `mech.patch`（現在開 `item -1` 套不上，機甲維持 `carried`）。同上排給架構師。
- 載具：summons 叫車記號 `u.uses['vehicle.call']`、條件 `has_vehicle` 目前沒有寫入者／註冊者，載具功能做時接上。
- 待設計定奪：夥伴的無人機連結量上限是否改看機師路數的階（現在看 `skills.sync`）。
- （cpp-architect 2026-12-03）核心缺口一 → **M6-core-gaps**（第七步，`turn.control` 的 `auto`）＋ **M6-mech-gaps** 第 1 項（mech 的回答，第八步）。核心缺口二不是核心：沒收的變更寫死在 `features/security/scan.ts`，接縫開在 security 的 `scan.carried`（`seize`），寫在 M6-mech-gaps 第 2 項。M6-mech-garage 已經在做，兩項都不加給它（它的工單末尾有註記）。夥伴的連結量上限已由使用者定（M6-mech-garage 的總指揮補充）。

### 總指揮補充（M6-npc-rel 回報後，2026-12-03）
- shell 組 AI 人物資料要改用 `npcDescOf`／`npcView`（現在只有 shell/ai/people.ts 的稱呼與頭像），排給架構師（併 M6-director-seams）。
- M6-ui-quest：對話選單認 `npc_topic` 列；關係標籤的確認／丟掉入口；好感被門檻夾住的標記。
- M6-data-rules／內容：中間人 `fd_` 旗標與 `affinity_gates`、門檻語意「能升到 at」（不是 at−1）、模板鍵是身分類（citizen／staff／runner）。

### 已知紅燈（M6-quest 回報時的全套，2026-12-03；收尾或對應工單處理）
- invariants-doc 編號連續（M6 各工單保留號段，M6-smoke 重編）。
- repro m5-commission／m5-media／m5-opinion：`ext.media` 的 `cams: []` 對 `placed: []` 欄位漂移（fix-carry 改名後沒重錄），收尾重錄。
- M5-data-rules：`channel_rule.overdraw` 缺資料（M6-data-rules）。
- M2-data-rules：`npc_rule` 資料與預設不一致（npc-rel 改了預設，M6-data-rules 補資料）。
- M2-scout.boundary：踩點性質測試 10 秒逾時（長測試）。
- M6-mech-own「耐久到狀態（W83）與欠整備費的削減」、B022 缺 `mech_auction`：M6-mech-garage 進行中，由它收。
- M6-quest-run 注意：`counters` 效果的白話是空字串，列結果時要略過。

### M6-quest-run 留下的事（2026-12-03）
- ~~已修（M6-quest-start）~~：`features/quest/check.ts` 約 171 行 `combat.defeat` 查的是 `event` 種類，戰敗那邊讀 `defeat_event`；兩種都裝時載入失敗。併進 M6-quest-start 修。
- `combat.map` 沒有戰鬥開場的消費者；`alt` 結果與 `closed.why: 'failed'` 沒有語意；`netfight` 沒有內海戰入口（灰掉）——收尾前要定。
- 設計書同步待做：DATA 14.4／14.10／14.11（欄位、委託 `def`、報告 action／tag、停住的原因、重試規則、tick 取代 `time.passed`）、內容書任務點 `text`／`combat.grade`。

### M6-npc-life 留下的事（2026-12-03）
- 核心（cpp-architect）：`SaveRules` 收 `npcLifeEvery`（3，0～14）、`npcLifeCatchup`（10，0～30）、`npcLifeIntimate`（60，null 或 0～100），同步 `DEFAULT_RULES`、`sanitizeRules`；之後 `setLifeSettings` 改回 `{ op: 'rules' }`，拿掉 `npcs.life.settings` 與 `ext.npcs.life`，舊存檔搬值。排在下一個核心空檔。
- 內容（M6-data-rules）：補 `nl_poached`、`nl_relation` 兩列 `npc_life`；`roster.leave` 要不要帶旗標由 roster 定。
- NPC_SYSTEM 9.2 例子的 `intimacy`（NPC 對 NPC）沒有條件可用：補條件或改例子——收尾前定。
- M6-quest-start 留：灰掉／失敗的原因句會露出內部旗標鍵名（「還沒有發生過「story:fx_ok」那件事」，來自核心條件說明）——交 M6-ui-quest 或核心收尾時處理。`rogue_door` 不在核心 `MarkerDef` 型別裡（當額外欄位讀，M6-colony 照寫）。

### 奪的動態改寫留下的事（2026-12-03）
- ~~`$mark` 模板槽~~：使用者裁決不需要（動態只寫有黑桃Q印記，不寫位置）。印記本身用 `npc_desc` + 旗標 `ntr_club_mark_<夥伴>`，不需新效果。
- M6-legend 留：真的 commission 撤退／失敗路徑清 `picked` 只用玩具活動驗過，M6-smoke 走一次真的。
- M6-areas 留：SITES 15 節的 `hazard`、`alarm_minutes` 沒有工單接（M6-sites 說留給 areas／net-maps，areas 工單沒列）——M6-net-maps 接 `alarm_minutes`／`subnet`，`hazard` 收尾前定。舊介面垃圾滑道（ui/src/data/dungeon.ts）照測試 `chuteMap()` 的轉法搬成正式 area 內容——併進 M6-data-rules。長休、營地、週輪換、淹水、開關燈沒做（設計書已寫不做的照舊）。
- M6-body 留：身材帶依勢力／職業加權（星旗豐腴 ×2 等）沒做——併進 M6-data-rules 或收尾定。
- M6-dress 留：(a) trade、craft 賣／改造前要呼叫 `itemLockBlock`（收納與鎖住的衣物擋不到）——併進 M6-data-rules 前的小修或收尾；(b) `dress_lock` 暫存 `ext.gear.dress_lock`，和 npcLife 三鍵一起搬進核心 `SaveRules`（cpp-architect）；(c) quest 的 outcome `dress` 要帶 `quest`／`node` 才放得開 `until: node`；(d) 夥伴離隊時衣物鎖跟著角色走——M6-partner-work 處理。
- 收尾要使用者定：契約規矩指定服裝要不要補抗拒流程（設計書原寫「抗拒成功就不鎖、強制才鎖」，實作一律鎖）。
- M6-ui-garage 留：(a) mech 給 UI 的入口：`refitPreview`、`refitChoices`、換骨架候選、匯出 `RepairColumn`／`GarageSlot`／`RouteView`／`BuyOpts` 型別——小工單（cpp-feature，features/mech）；(b) 載具沒有引擎功能，買賣價、二手 ×0.65、拖車與修理費、`Math.random` 擲骰全在 ui（舊系統搬來）——收尾前由 cpp-architect 開載具工單或定為 M7；(c)「出發前」檢查沒接進委託召集／戰鬥前準備畫面。
- M6-partner-work 留：(a) director 的 cast 讀觸發點 `where.with`（多一種 spec `{trigger:'with'}`）——建議做，收尾前 cpp-architect 小單；(b) job 層的「他的身分」條件（性別、need）現無欄位，未發明 `requires`——使用者裁決；(c) `style`／`tendency_tag` 沒有 `describe`；(d) home 的店內班帶夥伴（`workShift` 的 `with`）與「店長／派工不能同時陪班」——home 小單；(e) `engine/data/rules` 補 `partner_affinity: 40`——併 M6-data-rules；(f) 成人打工第三階段風格 id「畫報系」未定，測試暫用 `pictorial`。
- ui-garage 設計書同步留 ⚠（使用者裁決）：(1) 大修／升級畫面原規格要列零件清單（背包有的打勾），實作只列錢、時間、DC、殘件數；(2) 器靈訂閱與下週一應付額，整備畫面不顯示，文件改成「帳單裡逐項列」，帳單對話框是否顯示待查。
- M6-netrun-sink 留：(a) `netcombat` 戰鬥內的 `jack_out` 不走沉溺區拔線檢定、t3 定位在 `pursuit:false` 區仍可能發生——要核心或 netcombat 讀 `ext.net.pursuit` 與拔線檢定，cpp-architect 小單；(b) UI 接 `netrunView.pressure`／`sink[]`（`over100` 顯示「100＋N」）／`unplug`——併 ui-sites 或另開；(c) 全隊拔線暫定「各擲各的，任一人沒過就全隊沒拔成」——使用者裁決；(d)「戰鬥內被抓走」不加 battle 沉溺，未做特例。
- M6-net-maps 留：(a) 暫定讀法待使用者看：版面畫的 `w`／`o` 當看得到的陷阱且有效果；路線段壓力條照路線的區，進固定第一張才換 `net_map.region`；`site.subnet` 暫讀成 net_map id（只發載入警告，不是入口）；(b) colony 要發 `launch {kind:'netrun', setup:{fixed, route:true}, origin}` 並自己接 `activity.end`／戰敗丟回入口——M6-colony 帶走；(c) 固定子網的單向鏈路、巡邏、隱藏陷阱、控制節點連現實未做；(d) `alarm_minutes` 照 DECISIONS 2026-12-03「M6 不做」維持 ⚠。
- M6-ui-quest 留（引擎入口，收尾前開 cpp-architect 小單「M6-quest-ui-gaps」）：(1) 日誌「看過」沒有變更／動作（`quest.seen`），UI 暫記在 store、不隨存檔；(2) `questMarkers` 沒有格子座標，UI 問 1＋N 次——要街區層級或每格版本；(3) 線索牆報視圖不存在；(4) 沒有 `orphans` 視圖，UI 直接讀 `state.ext.quest.orphans`；(5) `startRequiresWhy` 原因句漏出旗標鍵名「story:oth_demo_on」——改友善句或隱藏；(6) 沒有「由介面／存檔寫入」的世界旗標宣告，示意線用機率 0 的開關事件繞過；(7) `mech_grant.pilot` 不收 `$pc`；(8) 任務點 `dress` 載入檢查要 `until`／`quest`／`node`，DATA 14.4 寫「until 不用寫」——改一邊。UI 留：委託貼文「接」只開中間人店；等待小視窗蓋在委託編輯台／輿論戰頁；`ui/src/lib` 舊檔（odds、price、dungeon…）規則嫌疑未掃——併收尾審查。
- M6-evergleam-foes 留：(a) 「灌 ×1.5」用加算 `load_dealt_pct` +50，與餘韻相加非連乘——要精確需核心乘算修正（cpp-architect，可定為可接受）；(b) 形象 A 指向女性、B 指向男性（可選 `points_at`／`neutral`）——使用者確認；(c) `mark_rule`／`mark_bind`／`mark_tease` 正式資料——併 M6-data-rules；(d) 深海與永晝園呼叫 `fragmentsFor`、原點首領升 boss（`netrun.foe_ref`）——M6-deep／evergleam 帶走；(e) `net.unbind` 的 AI、`sediment` 掉落擲出未做；(f) ENEMY_ROSTER 永晝園住客需補數值欄位（見工單回報第五節）——M6-data-rules 或內容匯入。
- M6-ui-people 留（引擎入口，併 M6-quest-ui-gaps 小單）：(1) `JobView` 加 `uniform {mode,text,items}`，UI 現由 store 拼；(2) `unequipBlock` 不存在，脫下原因只看 `dressView` 的鎖；(3) 夥伴換／脫／染的 UI 入口（引擎 equip/unequip 已收 actor）；(4) 夥伴自己的角色卡沒有，只有關係詳情的唯讀穿著區。待 architect 決定：建角第 1 步舊外觀下拉（chest/waist/hips/legs/feet/hands）與新身體 14 欄語意重疊，要不要拿掉。
- M6-reef-wreck 留：(a) 戰鬥回合 +2 追蹤度、漩渦 +10、白蕾絲 +5 沉船帶專屬未做（netcombat `trace.round` 全域 3）——要改 netcombat；(b) 殘骸 d6 第 3～5 列、`ship.drop` 預設空，`engine/data` 無 `reef_rule`／`wreck_rule`——併 M6-data-rules；(c) 背包原有同 id 物品與大件追蹤可能互擾；(d) 去程最後一段開 netrun／deep 被擋時整份報告 ActionBlocked；(e) 回程戰敗 `abortPassage`、定位或倒下丟大件——測試沒走到，收尾白箱補；(f) wreck 替 dive 放行 `deep.start`，M6-deep 自己也放行無害；(g) 牆定為「全隊」、W60 回程入口為錨點與第一層 E——使用者看。
- M6-ui-sites 留：(1) 四種新格子 lurk/snare/cache/rest_spot 借用現有圖標，ART_STYLE 5 需另畫專屬圖；(2) 引擎沒有「這一層所有標記（含沒看過的）」視圖，UI 直接讀 Sheet——併 M6-quest-ui-gaps：`siteView`／`areaView`／`netrunView` 補 `markers [{id,mark,at}]`；(3) 示意包沒有任務線指到 site／area／net、沒有沉溺區與路線——真引擎局的畫面測試待 smoke；(4) UI 13.x 的 `dungeonEventMult`／`adultDungeonMult` 若指任務區域要改名——收尾決定。
- **新工單 M6-trace-scope**（使用者 2026-12-03）：追蹤度只留在沉船帶與委託；排在 deep／colony 之後（都改 netrun）。reef-wreck 留 (a) 改由此單處理（+2 作廢、漩渦 +10）。
- M6-colony 留：(a) 真 deep 與 colony 串接（深海三選一 launch colony、接 activity.end）待 M6-deep 完成後整合測試；(b) evergleam 的「走進去」與 colony 灰色「推門」互斥待 M6-evergleam 驗；colony 判斷永晝園看內容種類 `evergleam_zone`／`evergleam_rule`（名稱不同要改 colony/model.ts `EVERGLEAM_KINDS`）；(c) quest 的「敲門」是否用 `rogue_door` 的 usesOf 待真流程驗；(d) look 軸 M6 沒有群落。
- M6-deep 留：(a) 溫和只驗 mods，沒跑「AI 真的不選他」統計——收尾 probe；(b)「更深的地方」與八種地形——M6-deep-seas；(c) deep↔colony 真串接整合測試——smoke；(d) 去群落門檻 `deep_rule.colony_sink` 與 colony `enter_sink` 重複（都 50）——收尾決定要不要合一。
- deep／colony 設計書同步留：(a) 深海戰敗被接受每人沉溺 +`down_sink`(2)，與核心戰鬥結算對 burnout 的 +2 疊加（倒下的人 +4）——收尾審查確認是否本意；(b) 全隊沉溺 50 在過牆、去群落（`deep_rule.colony_sink`）、進群落（`colony_rule.enter_sink`）各查一次——收尾決定是否合一；(c)「流竄 AI 路過」觸發點 `deep_sea {passing_ai:true}` 沒有事件資料回應——M6-data-rules；(d) CYBERSPACE 8.9「沉溺 60 以上深海生物第一回合不攻擊」是永晝園溫和，待 M6-evergleam 同步。
- **新工單 M6-wall-colony**（第 44 張，使用者 2026-12-03）：過牆後先到牆邊的群落「渡口」（隨機三位流竄 AI、長休格、攤子），從渡口潛入深海，深海三選一多「回渡口」。動 wreck、colony、deep；排在 trace-scope 與 deep-seas 之後，與 34 evergleam 並行（evergleam 不碰這三個功能）。攤子事件 `nt_colony_stall` 的內容併 M6-data-rules。工單 dev/work/M6-wall-colony.md。
- M6-trace-scope 留：(a) **委託的內海段不發 `enter_floor`**，但 `cm_net_trace30/60/90` 寫的觸發是 `enter_floor`——要嘛委託子網發 `enter_floor`（會改委託報告的 triggers），要嘛三件改掛在跨門檻的觸發——待使用者／cpp-architect 決定；(b) 訊號死角借用休息點 `r` 格（核心沒有這種格子），標記 id 可能前移；有放的那幾趟委託報告會變（預期）；(c) 漩渦碎片只做了效果 `wreck_vortex`，沒有任何內建出現點，交 M6-data-rules（殘骸表或事件）；(d) 雜訊包戰鬥端沿用 `net_script`、只讀快取格，沒有甲板的人怎麼帶進戰鬥交 M6-data-rules；(e) 沒有追蹤度的一趟，警報節點改叫兩個雜兵的巡邏；(f) UI：`netrunView.trace.value === null` 時不畫追蹤度條——M6-ui-outside；(g) CYBERSPACE 8.1 警報節點「船上叫醒一個遺魂」與沉船帶實作 +10 追蹤度不一致（舊差異）——收尾；(h) `data/rules/netrun_rules.json` 已加三個 `blind_spot_*` 鍵；(i) smoke `m2-world` 5 條紅（`reef_rule events[0] hostility 沒有人登記`）是基線舊紅。
- M6-deep-seas 留：(a) netrun 沒有給別的功能扣探索回合的入口，千衣迴廊換回不扣回合——cpp-architect 或 netrun 小單；(b) 冷卻劑等一次性回復沒有「冷卻」標籤，溫水只減半自然消退；(c) 回聲廳用 `setOut('removed')`，核心若有「開戰時留在場外」的正式 API 再換；(d) 資料：八筆 `deep_sea` 的 `terrain`、敵人 `en_deep_reflection`——M6-data-rules；(e) `deep.reset_shape`（SKIN 店）、`deep.change_back` 的按鈕——UI；(f) 核心 `report.before` 同掛點的回答彼此看不到，deep 已改成合成處理函式（不變式 1182，重編前 1124），之後動 `state.ext.deep` 的都要接進去。
- M6-wall-colony 留：(a) 真資料：渡口 net_site（建議 `ns_wall_ferry`）與地圖、`nt_colony_stall`——M6-data-rules；沒有渡口內容時過牆照舊進深海；(b) `rogue_ai` 沒有中間人欄位，靠自稱／`npc_` id 比對——收尾或 data-rules 加欄位；(c) `colonyView().ferry` 畫面未接——M6-ui-outside；(d) 拔線讀 `net_region.sink.unplug`，四軸群落仍沒有拔線；(e) `event_scope` 的 `rogue_ai` 要收 `colony_ai`／`colony_stall`——M6-data-rules。
- M6-trace-trigger 留：(a) `commission` 範圍 `trace` 機率 1（暫定）；(b) 同一份報告壓力條先於 `trace`，壓力條中了會擠掉 trace60 那件（暫定，要反過來改 close.ts 順序）；(c) 沉船帶起點 40 開趟就發一次 30；`net` 範圍沒登記 `trace`；(d) 已知舊紅：tests/data 的 `work_rule`、`npc_rule`、`channel_rule` 資料與預設不一致——M6-data-rules 一併同步。
- M6-ui-outside 留：(a) 測試用 `map.at` 直接放到接縫、直接寫三選一的狀態，過礁事件分支沒有端到端；(b) 訊號死角 `hide` 與 `item:` 走通用動作列，沒有專門測試；(c) 重設塑形接在角色內海分頁，不在 SKIN 店；(d) 示意包的渡口與群落用永不成立的 `when` 藏起來，真資料匯入時整包換；(e) 渡口／群落／深海專屬圖示待畫（ART_STYLE）；(f) UI 預覽的發布清單已累積約 450 個檔（上限 511），下次發布要整批清掉舊的雜湊檔（清單在 scratchpad 的 preview-v24-current.txt）。
- M6-evergleam 留：(a) netrun `setup` 缺「探索時感載不消退」與「倒下丟東西的機率」兩個欄位，evergleam 用 stat provider 與 `netrun.close` 補丟繞過（補丟的上限是從實際丟掉件數推回的）——cpp-architect／netrun 小單；(b) lock 的 DC 只用第一層等級（V 層偏低）；(c) 網內「往下一層」在帳沒結清時沒灰掉，只在執行時擋；(d) 中文傾向標籤的 `habit:` id 格式未定；(e) `spot` 沒進存檔；(f) 原點首領沒有命名構裝、舊母帶交易、標本室與遊行大道、區 C 未做（M6 不做）；(g) 物品篩選、`foes.boss` 退回路徑沒測——白箱；(h) 程式碼在進行中提交 dbed78f 一起收進去了，沒有另外的正式提交；(i) 並行時 M6-deep 的慢測試可能逾時（10 秒上限）。
- M6-evergleam 審出：(j) **歡迎回來廳補血只在第一場**，規格（W72、工單、8.9 表）是每場 +10%——收尾修正（cpp-feature）；不變式 1207（重編前 1148）也要照規格改；(k) 8.9 篩選表的 `_plain` 習慣七天 vs `habit_days` 14——使用者決定。
- M6-ui-evergleam 留：(a) `evergleamView` 要補 `tollBlock`（往下一層灰掉的原因）與 `stayLine`（留一會兒的完整說明），現在 UI 照抄／自排——收尾小單（cpp-feature）；(b) 沒有散場結算頁；(c) 示意包只有門町的歡迎回來廳門；(d) 測試用 `map.at` 跳位、沒真打接待員。
- M6-ui-look-merge 留：(a) **ui 示意包與 engine/data 撞號**：`ui/src/data/demo/outside.ts` 的 `en_deep_reflection` 與 `site_ferry`（`colony.wall` 只能一個）和 M6-data-rules 新加的資料衝突，ui 測試大多紅——data-rules 合併後修 outside.ts（拿掉示意的那兩筆或改 id）；(b) 成人場景／AI 正文改用 `adultLookText`——收尾；(c) 隔離跑的 12 條舊紅：打工夥伴與制服、穿著鎖、`npc_ray 不在名冊上`、示意包資料檢查——收尾確認。

- 留（M6-data-rules 文件同步發現的資料缺口，收尾時一起處理）：雜訊包、本子橡皮擦 1～4 的 `size` 是 0（設計書份量 2／3／4／6）；`nt_wreck_vortex` 缺定力檢定的選擇、「隊上有潛網者」的需要、給物品；環礁事件缺員工憑證的物品與情報、素材、餘韻、先手等效果。
- 留（M6-data-seams，收尾批決定）：netrun 不發 `open` 觸發點（nt_atoll_credential／archive 永不觸發）；director 的 fight 一律 `mode:'meat'`（網內事件開打變成現實戰）；永晝園事件開的戰鬥不帶 `origin.ext.net`（沒有區的給與取）；換不到的登場代號改成略過那筆效果。舊紅 7 條：m5-layers B043、battle-m1b-review-core、invariants-doc 空號、replay m5-commission／media／opinion、M2-scout.boundary 逾時。
- 留（介面示意去重，收尾批）：正式 `ns_wall_ferry` 沒有 `when`，會出現在潛網點清單（要加 `when` 或 dive 清單略過 `colony.wall`）；`wreck_rule`／`reef_rule` 點名 13 隻 engine/data 沒有的敵人（`en_ghost_*`、`en_lace_wild_*`、`en_whisper_*`，示意暫補），要搬進 world/enemies.json；示意仍整筆蓋掉 `transit_rule`、`event_scope`（street、transit）、`net_region` subnet、`maze_rule`、`unreg_rule`、`mech_rule` 與 8 位核心 NPC（`npc_ray` 那筆可能就是 54 條 `npc_ray 不在名冊上` 舊紅的原因）；示意的 `en_demo_ev_welcome`／`_bath` 與正式碎片重疊。介面全套 65 紅：62 舊紅（54 條 npc_ray、8 條 M6-ui-people）＋3 條不在舊清單（M5-ui-away-shop「上一週的結果」、M5-ui-live-houses 兩條「眼前有一件事要先回應」）。
- 收尾提前修：npc_life 一次補推多天時重複 `roster.leave`（審查 M6-ui M1，不變式 1246）。修後介面全套剩 5 紅：M5-ui-away-shop「上一週的結果」、M4-ui-creation 快速開始（`catalog.ts:194` draft undefined）、M5-ui-live-houses 兩條（`眼前有一件事要先回應`，卡在 netUse）等；M6-ui-people 的 8 紅已不在。留：`churnTick` 對同一輪剛被挖走的人可能再推 `npcs.life.leave`（規格未明）；開場夥伴能否被挖走待使用者（U1）。
- 戊（M6-fix-data）回報的留：永晝園沉積填了會被 testkit 前綴過濾擋（請甲一修過濾後補填）；`it_script_eraser_4` size 0（規格 6 超過核心上限 4，待定）；`ar_chute` 匯出為 `AREA_PACK`（hive 沒有 district／block 資料，無法併入 CORE_PACK）；`M6-data-seams.test.ts` 的 npc_life id 斷言要改成含 `nl_relation`；`M6-npc-life.test.ts` 的 `npcLifeEvery` 2→3 是甲一改的 saveRules 造成。
- 資料小修後 `tests/smoke/m2-world.test.ts`「不放規則表…資料的規則表疊在前面也載得進來」紅：`wreck_rule/default：ship.drop 的物品 it_script_eraser_3/4 不在內容裡`（假世界沒有 data 的物品；交甲二或測試改疊物品）。
- **新工單（使用者 2026-12-04，收尾一起做）**：NPC 站在格子上、相鄰才能互動；「附近的人」；車廂、家裡、網內也改格子制。見 DECISIONS 同日。
- 乙（M6-fix-review）完成：機體耐久 `mech_hull_battle`（B110/B111/B091）、只拆 carried（B112）、links、em_cap、aimed、dress_locked 與 undress prefix/except（work/contract 不再讀 ext.gear）、item.block（賣、拆、換零件、染）、claims、dressLock、describe、介面入口、B078、B079、契約服裝抗拒（暫定：每條擲定力，成功完全不穿）。留：部位 `hint.desc` 要戰鬥那邊接 `hullPartDesc`；`StatDef` 沒有 desc；家裡箱子的零件不問 item.block。全套 14 紅（12 檔）：`M2-ext-corrupt.whitebox` 的「item.block 的掛鉤直接改了狀態」（嚴格模式前後比對對壞值誤判；總指揮已讓 deepEqual 認 NaN，仍有 45 條，交甲二／核心）、invariants-doc 空號、M4-followups 兩條（HookAnswer 多 index）、m2-world 的 eraser 物品、其餘屬丙丁甲二與介面。
- 丁（M6-fix-review）完成：B090、B092（`netrun.event_sink`）、B073、B074（`run.from`）、追蹤度 100 倒下 +2、深海過載不重複加、一人過全隊拔、無安全點原因句、lock DC 照層（`layer_grades`）、大件不限制、越牆下限設為 10、`director.fight`（網內事件開內海戰）、首領只換一隻、假 deep.end、colony 放行 quest、evergleam 問題句前綴、dream_foe 檢查、水道圖取較晚、reefView 與 netrunView 與 EvergleamView 欄位。留：`netrun.descend_block`、`big_dc` 移除（都排寅）；冒煙 B072～B074 的 it.fails 與 m6-whitelist 放行清單加 quest（甲二）。
- 丙（M6-fix-review）完成：審查 10 項、B072、B075～B077、B080、B093、B115、`director.preview` 與 `episodePreview.events`、`roster_fixed`（開場夥伴不被挖走）、親密度 ceilNotice、任務點 combat.map 接開戰（`battle { cover, field }` 暫定）、`alt`（`goes:'alt'`／`check.alt_on` 暫定）、結局 `failed`、`netfight` 直接開 net 戰鬥。留：`BoardPost.block` 新義、舊的改 `pinned`（介面跟改）；資料 `npc_life_rules.json` 的 `every_days`／`max_catchup` 可刪；SaveRules `npcLife*` 改必填（甲二）；冒煙 6 條轉正（甲二）；director/run.ts 的 tokens 與 joinSentences（寅）。
- 格甲一（M6-people-core）完成：ride 地圖、pickCell/standCells、peopleOn、gridPeople、approachOf、GridView.kind/people、isBlockMapHere、action.target、bystanders、testkit meet/standOn、不變式 1317～1324、三個 pending 檔。設計書要改：AI_TASKS 2／PROMPTS 439（bystanders，名字身分各 20 字暫定）、DATA special_map kind ride、UI 3（gridView kind/people）、ADR 0023 P11 乘客 payload。M6-sites 一紅（questMarkers 多 `at`，丙造成，測試要跟）。
- 己【後】（M6-fix-ui）完成：13～24 項含 B043；ui 1283 綠、vue-tsc 淨、m5-layers 23 綠。沒做：大修畫面列零件清單、器靈訂閱顯示在車庫（乙裁決）、永夜深淵結算頁（引擎 evergleam.end 只有一行，缺取得層數與沉沒）。引擎缺口給核心：MarkerView 缺 name/used/kind、GridUse 缺自動行動欄、questMarkers 要 place.facility 才給設施標記、hullPartPick 不自己設 hint.desc。ui 留的規則：lib/difficulty.ts 沒人呼叫的函式、data/vehicles.ts 與 GarageDialog.vue 的車輛邏輯與 Math.random（暫留到 M7 車輛工單）。UI.md 要改：深淵標頭、礁區機率、日誌無線索欄、存檔設定兩列、標記位置。
- 寅（M6-people）完成：網內人節點與渡口流竄 AI 上格（相鄰才能交涉／搭話）、`netrun.descend_block`（永晝園通行費改掛點）、拿掉 `big_dc`、`director.cast` 帶 tokens、joinSentences；不變式 1342～1346。設計書：CYBERSPACE 8.1／8.4／8.6／8.9、DATA reef_rule、ADR 0021 §13 掛點表、EVENTS cast.trigger with。舊紅給甲二：M6-sites questMarkers 多 `at`、smoke m6-sites B074 `it.fails` 轉 `it`。
- 丑（M6-people）完成：內建車廂地圖（platform／car）、transit_line.map、上車開 ride 實例、乘客掛點 `transit.passengers`（peak4/day2/night1 暫定、多於上限用雜湊挑）、家 0～3 級內建版面、家裡的人站格子（晚上在床格）；不變式 1337～1341。留：事件在車上用 move 帶人走不關 ride 實例（要動 director 或 activity.end，給格甲二看）。設計書：DISTRICTS 1.2.1、DATA、DOWNTIME 7.1／7.4／7.8／7.9、UI 12／3.14。
- 介面補做：大修畫面「要換的零件」清單（讀 overhaulQuote，沒有逐件單價）。器靈訂閱引擎沒做（CRAFTING 643／648 寫了：崑崙器靈每週骨架價 3%）→ 補一張引擎小工單（mech 帳單行＋視圖），之後由 M6-people-ui 一併在機庫頁加一列。UI.md 約 869 行要改成車庫顯示器靈訂閱；9.x 大修補零件清單。
- 器靈訂閱（引擎）完成：崑崙骨架帶器靈招牌的每架每週 round(框架價×3%)，帳單行 `mech_spirit:<id>`；沒付→器靈不說話（spirit 招牌失效，暫定，照 ITEMS 14.2 御劍）；`spirit_sub` 視圖；不變式 1313～1316。使用者已確認：只收帶器靈的型號、後果照暫定。設計書：CRAFTING 15.2、ITEMS 14.2、UI.md 15.7。另：引擎沒實作「器靈：每回合第一次換彈不花行動點」→ 文件 ⚠ 或補；data 沒有崑崙骨架資料。介面一列由 M6-people-ui 一併做。
- 子（M6-people）完成：街上的人站格子、npc_near、nearBlock、action.target、nearbyPeople {near, folded}、任務標記指向人、乘客回答、遠端傳訊 `npcs.msg.chat/news/meet`＋話題（交件回報「這要當面說。」）；不變式 1327～1336。給格甲二：smoke/m4-market 學工藝加 meet、repro/replay m4-market.json 重錄、m6-sites B074 與 m6-whitelist 3 條 it.fails 轉 it、boundary M6-ai-adversarial A3（好感夾值 63→60，查是不是 ceilNotice 造成）。給核心決定：約見面借 npcs.life.state（要不要正式欄位）、far_kinds 註冊入口。暫定：msg 預設（50%、6 小時、10／30 分）。設計書：NPC_SYSTEM 5.3＋遠端傳訊一節、DATA npc_interact_rule、QUESTS、DISTRICTS 1.2.1、UI。
- M6-people-ui 完成：附近的人（near／folded、走過去、折疊記在 localStorage）、地圖畫人（同格角標、相鄰外圈）、任務標記蓋在人身上、家／車廂／子網格子畫面、關係頁「傳訊」、機庫器靈訂閱列；ui 81 檔 1307 綠；不變式 1347～1349。沒有開瀏覽器看畫面（發布前截圖確認）。UI.md 要改（見回報）。ui/README 資料夾表沒補。ui/src/lib/grid.ts 仍有規則（給核心看）。
