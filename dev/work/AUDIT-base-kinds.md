# AUDIT-base-kinds：九種還在用暫定資料的內容，進正式基本世界前的核對

> 工單：AUDIT-base-kinds（資料代理，2026-12-06）。**只稽核，不改程式與資料**；本檔是唯一產出。
> 對象：`engine/data` 暫定基本世界（`BASE_PACK`）有、總包（`tools/import/out/all.pack.json`，45 種、4255 筆）沒有的九種：ability 216、path 8、origin 7、encounter 10、arena_foe 12、deep_sea 8、maze_table 2、net_site 1、npc_life 2；另看 perk（暫定 29，總包 86）。quest 歸 IMP-38，不在這裡。
> 讀過：`dev/project.md`、`dev/work/import-plan.md`（第 12 步、D1、D10、I7）、`dev/work/IMP-8-check-pack.md`、`dev/work/M7-skill-net-data.md`、`dev/work/AUDIT-skills.md`、`docs/content/SKILL_TREES.md`、`docs/systems/{CHARACTER,ENEMIES,LEWD_SYSTEM,CYBERSPACE,NPC_SYSTEM,DATA}.md`。
> 工作樹有別人未提交的改動（`SKILL_TREES.md` 傀儡一格、`netrunner.ts` 夾具、`legal.ts`、`provisional.ts` 等）；下面對照用的是當下工作樹，這些改動動到的欄位會讓件數差 1～2。

## 0. 先看結論

| 種類 | 筆數 | 來歷 | 和設計書 | 建議 |
|---|---|---|---|---|
| ability | 216 | M7-skill-net-data：把 M3／M5 測試夾具逐筆翻好的技能欄搬進 `abilities.json`，原文是 SKILL_TREES；**完整**，不是示意 | 名稱、階、層、種類、容量、份量、前置 216／216 全對；共鳴字句 38／40 逐字相同 | (b) 搬 |
| path | 8 | 同上 | 8 棵、40 個共鳴；字句同上 | (b) 搬 |
| origin | 7 | M0 依 CHARACTER 2 節表轉寫 | 7 列、基本功、身分、住處、好感、名冊全對；缺 `kit_free`、`suggested`、歡場／櫻町的傾向與豔名 | (b) 搬；缺的欄見題 U2 |
| encounter | 10 | M1，依 ENEMIES 13「基準遭遇（暫定）」 | 10 場的級別與種類對；設計書自己寫「M2 之後換掉」；總包沒有任何東西引用它 | (c) 不進正式世界，留給測試；題 U1 |
| arena_foe | 12 | M7-arena-foes，**設計書就是這份名單**（LEWD_SYSTEM 6.3「現在的名單（暫定，十二位）」） | 一致，但沒有獨立的設計表可對 | (b) 搬，標暫定 |
| deep_sea | 8 | M6-deep-seas 先寫 `axis`、`terrain`、`creatures`，M6-fix-data（戊）再補 `sediment`、`habit` | 名稱、軸、生物對 CYBERSPACE 8.6；`sediment`、`habit` 是設計書寫「未定」之後補的暫定猜測 | (b) 搬；`sediment`、`habit` 見題 U3 |
| maze_table | 2 | M3 規則資料，只寫得出籌碼與「再擲獎品表」的列 | 缺物品、構裝、SKIN 的列（設計書這幾列是內容，沒寫 id） | (b) 搬，標不完整；題 U3 |
| net_site | 1 | M6-wall-colony，渡口 | 設計書只有渡口這一個固定潛網點，一致 | (b) 搬 |
| npc_life | 2 | M6-npc-life；`nl_poached` 照 NPC_SYSTEM 9.1，`nl_relation` 設計書寫明是暫定 | 一致 | (b) 搬 |

- **九種都不需要寫「從設計書轉」的轉換器**：ability、path、origin、npc_life、net_site 本來就是設計書的轉寫；arena_foe、encounter 的設計書就是這份暫定名單；deep_sea、maze_table 的設計書欄位不夠、暫定資料比設計書多一點或少一點。
- **做法**：寫一支小轉換器 `tools/import/legacy_copy.py` 從 engine/data 的九個 JSON 原樣複製，進 `build_all.py` 的最後一步。我實測過：把九種原樣併進總包（encounter 有無都試）後，**不加 `--fill-legacy`，`check-pack` 0 錯**（第 5 節）。
- **要使用者決定** 3 題（第 6 節）：U1 encounter 進不進、U2 origin 的 `kit_free`／`suggested` 誰供、U3 設計書「未定」而資料補了值的欄位留不留。
- **第 12 步還缺**：規則包指名的 14 個 id 總包都有；介面改載與示範資料去留見第 4 節；另有一批暫定世界的 id（npc 44、event 42、enemy 12 等）總包沒有，要決定要不要補（第 4.4 節）。

## 1. 每一種的來歷與差距

### 1.1 ability（216）與 path（8）

- **來歷**：`engine/data/rules/abilities.json`、`paths.json`。git 歷史：2026-11-22 M1 槍手與掮客各 27（bdad608）→ M1b 其餘各樹 → 2026-12-05 M7-skill-net-data 擴大到八棵樹（f58b93d、307f312）→ M7-skill-netrunner-meat（潛網者現實欄）→ M7-skill-keys、M7-skill-mech-a 補鍵。出處寫在 `engine/data/index.ts` 的 SOURCES（ability、path）。M7-skill-net-data 工單第 3 行：「照原樣轉寫，不改數值、不補沒寫的」，內海、輿論欄取自 `engine/tests/fixtures/skills/*.ts`（M3-skill-net-a/b、M5-skill-opinion-a/b 逐筆翻好的），現實欄取自 M1b 與 M7-drone-tree 的測試資料。**所以是照設計書完整生成、有些欄是近似翻法的資料，不是示意。**
- **件數**：SKILL_TREES 八棵 × 27 = 216，資料 216，`doc 有、資料無` 0、`資料有、doc 無` 0。每棵 27 筆。
- **逐欄對照（216 筆全查，腳本 `scratchpad/ak_abil.mjs`）**：階、層（招牌／前／後）、種類（被動／主動／反應／姿態／預備）、容量、份量（`cells`）、前置（`after`）216 筆 0 差。id 是 `sk_<樹>_<名字>`（D2 (a)，使用者同意）；ability 的 `net`、`opinion` 欄資料是 `null` 的對應設計書「—」。
- **共鳴**：40 個，38 個的字句與份量逐字相同；2 個只差說明字：medic 1 階（資料少了「（急救凝膠、冷卻劑）」）、pilot 3 階（資料「機體耐久 +5」，設計書多一句「只提高上限，不會讓已有的機甲一啟動就滿」）。
- **抽樣 15 筆**（每 14 筆取 1）：連射控制、獵殺節奏、再來一輪、攔截、止痛針、還不准睡、頻寬、群播、留下來、千面、擋、總攻令、洗版、定調、安撫。現實文字（`text`）與設計書「現實」欄逐字相同的 138／216；其餘 78 筆差在：連結的 markdown 括號拿掉（例：`[NETRUNNING](…)` → `NETRUNNING`）、設計書現實欄是「—」時資料 `text` 放的是別欄的敘述（千面、現場連線、爆料王、直擊、聲援；這是資料自己的慣例，不是漏）、`sk_gunner_instinct` 的 `text` 少了「**隨機**」與「自己」兩個詞。**`sk_gunner_instinct` 的「隨機」是唯一一處我認為是實質差異**：規則寫隨機分配，資料的 `meat.instinct: true` 與測試是否真的隨機我沒有跑，要由實作端確認（題 N1）。
- **保留 pending 的**：7 筆有 `pending: true` 的欄（pilot 共鳴駕駛、socialite 讀人／偽裝／演技派／人人……），都是 M7-skill-net-data 與 AUDIT-skills 已列的已知缺口（AQ6、AQ9／AQ10，歸 M7-skill-mech、M7-night-skills）。進正式世界時原樣帶著，不是新問題。
- **有人同時在改**：`SKILL_TREES.md` 傀儡一格（未提交）；一旦合進去，要同步 `abilities.json`（不然 drift）。建議合進後把我這支比對腳本改成測試（第 7 節 T2）。

### 1.2 origin（7）

- **來歷**：`engine/data/rules/origins.json`，2026-11-21 M0 資料（73aef96）起，之後只有 M7-names 補名稱。SOURCES：「CHARACTER 第 2 節」。
- **對照 CHARACTER 2 節表**：七個出身的一句話、基本功 +1（街頭直覺、交涉、操縱、誘惑、隱匿、表演、機械）、起始身分（市民／無籍）、住處、好感 25 的勢力（含「十二家選一」的 12 家、孤星連或野良、胭脂堂等）、開場名冊（各一位固定夥伴＋雷）**全部一致**。
- **設計書有、資料沒有的**：(1) `kit_free`（出身白給的東西，CHARACTER 2.1 節「寫在出身資料的 `kit_free`」）；(2) `suggested`（建議組合，CHARACTER 5.4）；(3) `lifepath_extra`（建角多幾個生命軌跡選項）；(4) 歡場與櫻町的固定傾向（扮相軸 1 級、風格標籤）與豔名（四十二番街 +10、櫻町 +5）。欄位表 `schemas/origin.json` 有 (1)(2)(3)，沒有 (4) 的欄位。
- **現狀的補法**：介面的 `withDemoOrigins(CORE_PACK)`（`ui/src/data/demo/creation.ts` 第 130 行）在載入時替每個出身補 `kit_free`（`KIT_FREE`）與 `suggested`（`SUGGESTED_GEAR`，用示範用的雜湊 id 如 `it_f0db7d`）。也就是**正式世界上線後，這些出身的白給與建議組合沒有來源**。
- **特質**：出身特質 `origin_hive` 等七個在總包的 perk 裡（總包 perk 86 筆含七個出身特質）；origin 的 `perk` 欄指到它們，載入通過。

### 1.3 perk（29，總包 86）——順帶

- 總包 86 筆涵蓋暫定 29 筆的全部 id（缺 0）；但**內容逐筆相同的只有 1 筆**（28 筆總包改寫過，例：`well_connected`）。perk 不在九種，進正式世界不用補，但舊測試與夾具讀 `CORE_PACK` 的 perk 時內容和正式世界不一樣；只影響「新測試改用正式包」的遷移（D1）。

### 1.4 encounter（10）

- **來歷**：`engine/data/world/encounters.json`，M1（d694049，2026-11-22）。ENEMIES 13「基準遭遇（暫定，委託模板的遭遇在 M2 寫好之後換掉）」：I～V 級各一場一般（4 點）＋II～V 級各一場首領戰（8 點）＋I 級一場小衝突（2 點）= 10 場，兵種從 ENEMY_ROSTER 挑，遮蔽都是「中」。資料的 id、級別、種類 `normal`／`boss`／`light` 正是這 10 場；敵人 id 都在總包 enemy 裡。
- **性質**：是**平衡與測試用的夾具**，設計書自己說會被換掉。總包沒有任何一筆引用 `enc_base_*`（grep 總包 0 筆）；引用處只有測試（`engine/tests/features/M1b-enemy-units.test.ts`、`M1b-enemy-moves.test.ts`、`ui/tests/media/M5-ui-media.test.ts`）與引擎讀 `encounter` 種類的功能（enemies/stats、media/record），它們在沒有 encounter 資料時照樣跑。
- **實測**：總包併入九種（不含 encounter）也 0 錯。

### 1.5 arena_foe（12）

- **來歷**：`world/arena_foes.json`，M7-arena-foes（d0fcf57，2026-12-04）。LEWD_SYSTEM 6.3「現在的名單（暫定，十二位）」逐一列了名字與級別，資料與它一致（12 位、每級各四位、後兩位招牌權重 0.5）。**設計書的名單是照資料寫的**，沒有獨立的設計表可以反向對。
- **差**：名字與介紹寫著「之後潤色」；`tags` 照敵人 `desc` 的「他」「她」判斷（設計書寫明）。敵人 id 都在總包。
- 介面示範包另有 5 筆 `af_demo_*`（`ui/src/data/demo/world.ts` 第 225 行），id 不同、不衝突。

### 1.6 deep_sea（8）

- **來歷**：`world/deep_sea.json`，M6-deep-seas（c495f44，2026-12-03）寫八筆，M6-fix-data（戊）（efaa719，2026-12-04）補 `sediment`、`habit`。DATA 10 節與 CYBERSPACE 8.6 節仍寫「⚠ 每筆都沒寫 `sediment` 與 `habit`（規格只有中文敘述、傾向標籤 id 未定）」，**文件沒跟上資料**。
- **對照 CYBERSPACE 8.6 表**：八海域的名字（繫泊林、回聲廳、溫水灣、無聲帶、軟珊瑚原、溫室、千衣迴廊、鏡潮）、軸（關係×2、感官×2、身體×2、扮相×2）、地形與住著的生物（每筆加浮游的殘夢）一致，敵人 id 都在總包（`en_deep_*`）。
- **差**：設計書「這裡特有的沉積」、「戰敗時帶回的習慣」是中文敘述；資料給了物品 id（`it_zip_tie`、`it_noise_pack`、`it_coolant_2`、`it_script_eraser_1`、`it_medgel_2`、`it_medgel_3`、`it_smoke_2`、`it_script_eraser_2`，總包都有）與習慣 id（`text_someone`、`turn_at_call`、`flinch_at_cold`、`close_eyes_in_quiet`、`miss_something_in_mirror`、`warm_spot`、`uneasy_in_own_clothes`、`seek_self_in_others`）。**8 個習慣 id 在總包的 `tendency_tag` 裡一個都不存在**（總包 tendency_tag 27 筆）；載入檢查沒查所以 0 錯。沉積的物品是資料代理挑的近似品，不是設計書指名的。這是「補沒寫的東西」，屬題 U3。

### 1.7 maze_table（2）

- **來歷**：`rules/maze_tables.json`，M3（26ceaa2，2026-11-24）。SOURCES：「CYBERSPACE 8.2 節『寶箱』與『獎品表』d6：只寫得出籌碼與『再擲獎品表』的列……權重只是示意（暫定）」。
- **差**：設計書寶箱 d6 六列（籌碼 3～8×2、回復腳本、比賽版構裝、籌碼 10～15、再擲獎品表）、獎品表六列；資料只有籌碼與獎品表的三列（權重 2／1／1），回復腳本、構裝、SKIN 列沒有。另外介面示範包有自己的 `maze_table` 2 筆（id 與總包不重疊，第 4.3 節）。

### 1.8 net_site（1）、npc_life（2）

- `net_site` 只有 `ns_wall_ferry`（渡口），M6-wall-colony；DATA 2536 行描述的固定子網只有渡口一筆，其他固定子網（四個群落）設計書是**手工地圖**、不是資料。引用的 `map_wall_ferry` 在總包 special_map 裡。**注意**：渡口的攤子事件 `nt_colony_stall` 在暫定的 events.json、不在總包（第 4.4 節）。
- `npc_life`：`nl_poached` 與 NPC_SYSTEM 9.1 節一致（p 0.1、忠誠 30 以下、不是開場固定夥伴、離開名冊）；`nl_relation` 設計書寫「⚠ 暫定做成：每次 5%、標 intimate」，一致。設計書另有「`nl_ray_nana_meet` 一組三列」（9.2 節範例）不是內建資料。

## 2. 建議的做法

| 種類 | 做法 | 工作量 | 備註 |
|---|---|---|---|
| ability、path | (b) 原樣複製 | 各 0.1 天（併在同一支轉換器） | 內容已經是設計書的完整翻法；要「從設計書轉」得重做 M3／M5 夾具的 59 欄效果碼翻譯（AUDIT-skills 第 2 節），幾天到幾週，而且結果只會是同一份 |
| origin | (b) 原樣複製；`kit_free`、`suggested` 見題 U2 | 0.1 天 | |
| arena_foe、npc_life、net_site | (b) 原樣複製，記「暫定」 | 各 0.05 天 | |
| deep_sea、maze_table | (b) 原樣複製，記「設計書未定處為暫定」，保留現狀等 U3 | 各 0.05 天 | |
| encounter | (c) 不進正式世界 | 0 | 題 U1；要進就 (b) 0.05 天 |
| 轉換器本身 | `tools/import/legacy_copy.py`：讀 `engine/data/{rules,world}` 的九個 JSON，寫 `out/<種類>.json`（含 `source` 說明）；`build_all.py` 的 STEPS 最後加一步；總包的種類表加九種 | 0.5 天（含單元測試與出處記法） | 出處記法：沿用 import-plan 3.6 的做法；每個種類的出處寫進 out 檔的說明欄與 `tools/import/README.md` |
| 防漂移 | 把第 1 節的比對做成測試（T2） | 0.5 天 | |

「(a) 從設計書轉」不建議：ability 要重做效果碼翻譯；其他種類設計書沒有可轉的表。

## 3. 實測：不加 `--fill-legacy` 時，缺口的實際樣子

指令（工作目錄 `engine/`）：`npm run check-pack -- --out <報告> ../tools/import/out/all.pack.json`；分類腳本 `scratchpad/ak_classify.mjs`。

- 結果：**errorCount 40、warningCount 222**，退出碼 1。
- **40 個錯全是同一類**：`load｜npc｜npc/<id>：路數 <X> 不存在`。npc 引用的路數 id 在總包的 `path`（0 筆）裡找不到：fixer 5、socialite 6、gunner 8、pilot 4、netrunner 7、medic 3、streamer 3、idol 4（共 40 條，涉及 npc 的 `skills` 欄）。
- **但這只是第一道擋**：載入先在 npc 這一關停下，後面九種的引用錯還沒顯示。補上 path 之後的連鎖（我用「只補九種進暫定包」推）：origin 沒有就是建角沒有出身（`creation_rule` 與 `perk` 的引用看得到）；ability 沒有就是路數的 `signature` 指不到；deep_sea、net_site、maze_table 沒有是對應功能缺資料（載入不會錯，運行時缺）。
- 222 個警告：part「數值沒有填」178、stream_goal「沒有名稱」40、blueprint「價錢沒有填」4，都是欄位表的選填提醒，與九種無關；其餘 12 條是事件範圍 net 沒寫 `where`、要地 `st_tower9` 沒寫 `reinforce`、`st_wreck` 只有一個入口（和補九種前後相同）。
- **對照**：加 `--fill-legacy`：0 錯、234 警告，`filled` 是九個種類（ability、arena_foe、deep_sea、encounter、maze_table、net_site、npc_life、origin、path）。
- **方案 (b) 試做**（腳本 `scratchpad/ak_merge.mjs`，輸出在 scratchpad，沒動 repo）：把九種原樣併進總包，**不加 `--fill-legacy`**：有 encounter 0 錯、無 encounter 也 0 錯。可行。

## 4. 第 12 步整合還缺什麼

### 4.1 規則包指名的 14 個 id

空殼包不補時 `check-pack` 報 27 條（IMP-8 的表）。涉及的 14 個不同 id 逐個查總包：faction `bare`、`doujin`、`honey`、`nectar`（4）；item `it_script_eraser_3`、`it_script_eraser_4`、`it_wake_up`、`it_coolant_2`、`it_smoke_1`、`it_smoke_2`、`it_bridge_lock`（7）；enemy `en_deep_whalefall`、`en_deep_vortex`、`en_deep_drift`（3）。**14 個全部在總包裡**（I7 (b) 條件已滿足）。

### 4.2 介面怎麼改載（只讀，沒動）

`ui/src/stores/engine.ts`：
- 第 13 行 `import { CORE_PACK, … } from '@engine/data'`。
- 第 338 行 `build(extra, demo, features, provider, packs)`：`content: [...(demo ? [withDemoOrigins(CORE_PACK), demoPack()] : [CORE_PACK]), ...extra]`；玩家的包走 `packs`。
- 第 368 行 `previewPacks` 用同樣的 `content: [withDemoOrigins(CORE_PACK), demoPack()]`。
- 另外 `ui/src/stores/editor.ts` 第 11 行用 `BASE_PACK、CORE_PACK、RULES_PACK` 當編輯器的「內建」；`ui/src/stores/game.ts`、`ui/src/screens/NewGameScreen.vue`、`ui/src/data/{npcs,districts,roster,creation}.ts`、`ui/src/data/demo/*.ts` 共 12 個檔直接 import `CORE_PACK`。

改法（依 D1：正式包另開，`engine/data` 留給測試）：
1. 在 `engine/data` 或 `ui` 新增一個「正式世界」模組：`import base from '../packs/base/pack.json'`（約 6 MB，要確認 vite 打包與載入時間；`resolveJsonModule` 已開），匯出 `FORMAL_CONTENT = [RULES_PACK, BASE]`。
2. `build`：`demo` 為假時 `content: [...FORMAL_CONTENT, ...extra]`，取代 `[CORE_PACK]`；`demo` 為真見 4.3。
3. `previewPacks`、`editor.ts` 的內建包同步改（兩處列「內建」要一致，不然編輯器顯示的「內建」不是遊戲疊的）。
4. 12 個 import `CORE_PACK` 的檔分兩類：只為了取暫定資料給示範用的（`ui/src/data/demo/*`）隨 4.3 處理；其餘（stores、畫面）逐一換成正式包。`engine.ts` 一次只給一張單改（project.md）。
5. 測試：UI 測試多半用示範包／`CORE_PACK`，D1 說「舊測試隨匯入逐批改到正式包」；第 12 步不要求全改，但要定一條「哪些測試改」的清單。

### 4.3 示範資料（`ui/src/data/demo`）上線後的去留

- 規模：33 個檔、約 3400 行、572 筆內容；其中 **37 筆和總包同 id**（district 8/8、fixer 2/2、npc 8/12、name_pool 10/10、position 2/6、night_skill 2/11、tendency_tag 3/9、area 1/1、deep_rule 1/1；實測腳本 `scratchpad/ak_demo.mjs`）。示範包沒有 `maze_table` 與總包重疊的問題（總包沒有；暫定的 `mzt_*` 兩邊各一份）。
- **風險**：示範包與正式包同為內建的內容包；同 id 的非「可蓋」種類（district、fixer、npc 等）疊在一起，依 import-plan 3.3「內建包之間同 id 整批擋下」會讓載入整批失敗。所以**不能把示範包原樣疊在正式包上**。
- 選項：
  - (A) 示範包整份退役：正式世界已經有區、街區、商店、打工、住處、事件、NPC。但示範包同時供的有「開局位置」（`demoStartFeature`）、`withDemoOrigins` 的出身白給與建議組合、各種「示意開局」的變更（`demoNetChanges`、`demoQuestChanges`……）、32 個 UI 測試與畫面截圖用的資料；全退役要重寫開局與這些測試，工作量大。
  - (B) 示範包保留成「示意模式」的可選疊層，**只留正式世界沒有的部分**，同 id 的筆全部刪掉（37 筆）；預設（`demo` 為假）載正式包，示意模式才疊示範包。
  - (C) 先保持現狀：預設世界仍是 `CORE_PACK＋示範包`，正式包只給「世界」頁與編輯器選用，等正式世界跑穩再切預設。
- **建議 (B)**，順序：先 (C) 讓正式包能被選（零風險），再 (B) 去重、切預設；(A) 不做。

### 4.4 九種之外的缺口

1. **quest**：總包 0 筆（IMP-38）。
2. **暫定世界有、總包沒有的 id**（`scratchpad/ak_legacy.mjs`；這些種類總包有，但不含暫定那幾筆）：npc 44（`npc_crow`、`npc_mentor`、`npc_zenith`……，設計書 QUESTS／DATA 提到，總包 NPCS 轉換器沒收）、event 42（`nt_colony_stall` 渡口攤子、`ev_shop_*` 六件店面事件、`ev_bw_*` 三十六件義體改造事件）、enemy 12（`en_ev_*` 永晝園十二個住客，ENEMY_ROSTER 4752 行「M6-data-rules 先放的碎片，品名都是暫定」）、defeat_event `df_generic`（ENEMIES 6 節 29 種戰敗事件之前的通用一筆）、special_map `map_chute`（垃圾滑道；SITES 12 節有）、lore_entry 6（`lore_demo_*` 示範用）。**這些要不要進正式世界要決定**（題 U4）；特別是 `nt_colony_stall`（渡口的攤子，渡口有了、攤子沒有）與 `ev_bw_*`（義體改造的外觀事件；DATA 與 CHARACTER 提到，總包沒有）有引擎功能依賴。我只確認它們不在 `tools/import/out` 任何檔裡，沒有逐筆查哪個引擎功能缺了它會失效。
3. **perk**：進正式世界 86 筆，不用補；舊測試遷移見 1.3。
4. 暫定資料與正式資料並存後 `engine/data` 的九種**不要再改**（改了不會反映到正式包；`legacy_copy.py` 是單向複製）。要改就改正式包（轉換器的來源）。
5. `check-pack` 的 `--fill-legacy` 與 `build_all.py` docstring、README 的驗證指令要改成「不加 `--fill-legacy`」。

## 5. 做過什麼（可重跑）

| 檔 | 用途 |
|---|---|
| `scratchpad/ak_classify.mjs` | 把 check-pack 報告依來源、種類、訊息分類統計 |
| `scratchpad/ak_abil.mjs` | ability／path 對 SKILL_TREES 全欄對照 |
| `scratchpad/ak_legacy.mjs` | 暫定世界每種類的 id 在總包有沒有（vite 載入 `engine/data`） |
| `scratchpad/ak_merge.mjs` | 方案 (b) 試做：併九種進總包，寫到 scratchpad |
| `scratchpad/ak_demo.mjs` | 示範包與總包 id 重疊 |
| `scratchpad/ak_report*.json`、`ak_merged_*.json` | 報告與試做的包 |

scratchpad 路徑：`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/`。

## 6. 要使用者決定的題

**U1. encounter 十場要不要進正式世界**
- 背景：ENEMIES 13 說這十場是平衡與引擎測試用的「基準遭遇」，委託模板的遭遇寫好後換掉；總包沒有任何東西引用它，不帶它載入也 0 錯；只有測試與平衡工具用。
- 選項：(1) 不進，正式世界沒有 `encounter` 種類，測試留用 `CORE_PACK`；(2) 進，標暫定，之後被換掉。
- 建議：(1)。正式世界不放「為了平衡寫的假遭遇」；遇到工具需要時再補。

**U2. 出身的白給與建議組合（`kit_free`、`suggested`）誰供**
- 背景：CHARACTER 2.1 說出身白給寫在出身資料的 `kit_free`；設計書沒有逐出身的清單。暫定 origin 沒這兩欄，現在由介面 `withDemoOrigins` 用示範物品 id 補。正式世界不載示範包後，建角沒有出身的白給與建議。
- 選項：(1) 設計書補一張逐出身的白給與建議清單，再由轉換器轉；(2) 正式 origin 不帶，白給改成介面的功能（維持 `withDemoOrigins`，但要改成指到正式物品 id）；(3) 兩欄都不給，出身只給基本功與特質。
- 建議：(3) 先上線，(1) 之後補。理由：project.md「不補設計書沒寫的」；介面現在的清單用的是示範物品 id，正式世界裡不一定存在。歡場與櫻町的傾向與豔名（欄位表沒有欄）同樣先不給。

**U3. 設計書寫「未定」、資料已補了暫定值的欄位怎麼辦**
- 背景：deep_sea 的 `sediment`（8 個物品）與 `habit`（8 個習慣 id，總包 `tendency_tag` 一個都沒有）、maze_table 的列（只有籌碼與獎品表）、arena_foe 的藝名與介紹，設計書自己標暫定或未定；資料是資料代理補的近似值。DATA 10 節還寫「沒寫 sediment 與 habit」，與資料不符。
- 選項：(1) 照搬並標暫定（資料現狀；習慣 id 找不到對應是已知風險：戰敗習慣可能不生效）；(2) 搬時把設計書沒寫的欄位（`sediment`、`habit`）拿掉，等設計書補；(3) 先由設計書補成表，再轉。
- 建議：(1) 搬，文件代理同時更新 DATA 10 節與 CYBERSPACE 8.6 節的「⚠」；`habit` 的 8 個 id 補進 `tendency_tag`（或確認這個欄位不查）列為小單。理由：它們被引擎功能當資料用，拿掉等於功能退步；值是暫定的，標清楚就好。

**U4. 暫定世界有、總包沒有的 id（4.4 第 2 點）要不要進**
- 背景：npc 44、event 42（含渡口攤子與 36 件義體改造事件）、enemy 12（永晝園住客）、`df_generic`、`map_chute`、`lore_demo_*` 6。設計書有些提到、有些是引擎測試用的暫定。
- 選項：(1) 全不進，正式世界以設計書轉換的為準，缺的功能顯示「沒有資料」；(2) 挑功能需要的進（`nt_colony_stall`、`ev_bw_*`、`map_chute`、`df_generic`、`en_ev_*`）用 `legacy_copy.py` 一併複製；(3) 全進。
- 建議：(2)，但要先查每一項缺了會讓哪個功能失效（我沒查）。派一張稽核小單先查，再定。

## 7. 建議的工單

### IMP-39-legacy-copy（九種原樣複製進總包）
- 範圍：新增 `tools/import/legacy_copy.py`（讀 `engine/data` 九個 JSON：ability、path、origin、arena_foe、deep_sea、maze_table、net_site、npc_life，encounter 看 U1）；`build_all.py` 的 STEPS 與總包種類表加進去；出處（文件與節）寫進 out 檔與 README；`build_all.py` docstring 驗證指令改成不加 `--fill-legacy`；單元測試（件數、id 不重複、出處欄在）。
- 交給：cpp-data（sonnet）。
- 前置：U1 定；U3 定（影響要不要拿掉欄位）；U2 不阻擋（先不帶）。
- 驗收：`python3 -I tools/import/build_all.py` 後 `npm run check-pack -- ../tools/import/out/all.pack.json`（**不加** `--fill-legacy`）0 錯；總包種類 54（有 encounter）或 53；ability 216、path 8、origin 7、arena_foe 12、deep_sea 8、maze_table 2、net_site 1、npc_life 2；單元測試過。
- 工作量：0.5～1 天。

### T2-legacy-drift（防漂移測試）
- 範圍：把本稿第 1.1 節的比對（SKILL_TREES 216 筆的階、層、種類、容量、份量、前置、共鳴字句）寫成 `tools/import/tests/test_legacy_audit.py`；CHARACTER 2 節表對 origin 七列。
- 交給：cpp-data（sonnet）；審查 cpp-reviewer。
- 前置：IMP-39；傀儡一格的未提交改動先合。
- 驗收：測試過；故意改一筆 `abilities.json` 的 `tier` 會紅。
- 工作量：0.5 天。

### IMP-40-formal-base（合成正式基本世界）
- 範圍：`build_all.py` 增加把總包寫成 `engine/packs/base/pack.json`（`id: base`、`role: base`、`needs`）的步驟（第 12 步前半）；`check-pack` 對 `packs/base/pack.json`（不加 `--fill-legacy`）0 錯；規則包＋正式包一起看（IMP-8 已做）。要處理 6 MB 檔案進 git 的做法（是否提交、壓縮、行格式）。
- 交給：cpp-data。
- 前置：IMP-39、IMP-38（quest；沒做完先不阻擋，之後重跑）。
- 驗收：`npm run check-pack -- packs/base/pack.json` 0 錯；`engine` 全部測試不受影響（暫定資料沒動）。
- 工作量：0.5 天。

### UI-formal-load（介面改載正式世界，依 4.2、4.3）
- 範圍：`engine.ts` 的 `build`、`previewPacks`、`editor.ts` 內建包；先做 4.3 (C)（正式包可選），再 (B)（示範包去重、切預設）。
- 交給：cpp-ui（sonnet）；`engine.ts` 一次只給一張單。
- 前置：IMP-40；U2 決定（出身白給）；和進行中改 `engine.ts` 的單不並行。
- 驗收：開新局預設載正式世界；示意模式仍可用；`ui` 全部測試與 vue-tsc 過；載入報告 0 錯；示範包與正式包同 id 筆為 0。
- 工作量：2～3 天（含 12 個 `CORE_PACK` import 的處理與測試遷移清單）。

### AUDIT-legacy-ids（暫定 id 缺口稽核，題 U4）
- 範圍：對 4.4 第 2 點每一項，查引擎哪個功能引用它、缺了什麼會失效、設計書有沒有對應表；產出「進／不進」建議表。
- 交給：cpp-architect（只稽核）。
- 前置：無。
- 驗收：報告逐項寫引用處與影響；不改程式。
- 工作量：0.5 天。

### DOC-deep-sea-sync（文件跟上資料）
- 範圍：DATA 10 節與 CYBERSPACE 8.6 節把「沒寫 `sediment` 與 `habit`」改成現況（暫定值）；DATA 15.x 補「九種來自 engine/data 的複製」；若 U3 選 (1)，`habit` id 補進傾向標籤表。
- 交給：general-purpose（sonnet）。
- 前置：U3。
- 驗收：文件與資料一致，`grep` 沒有過期的「⚠ 沒寫」。
- 工作量：0.25 天。

## 8. 附：我沒有確認的

- N1：`sk_gunner_instinct` 的「隨機」是否在引擎的 `meat.instinct` 實作裡真的隨機分配（`text` 少了這個詞）。
- ability 的 `meat`／`net`／`opinion` 效果碼是否與設計書文字等價，我沒有逐欄驗（AUDIT-skills 與 M7-skill-mech 在管）；本稿只核對結構欄與文字。
- encounter 的預算點數（4／8／2）是否與敵人數字合；只確認了級別與種類。
- `nt_colony_stall` 等引擎功能的實際依賴（U4）。

## 總指揮審定（2026-12-06）

- 收下結論：九種都不寫從設計書轉的轉換器，改用 legacy_copy 從 engine/data 複製。
- 先開兩張不卡使用者決定的單：
  - IMP-39-legacy-copy：搬 ability、path、origin（照現在，不含 kit_free／suggested）、arena_foe、deep_sea、maze_table、net_site、npc_life。encounter 先不搬，等 U1。
  - AUDIT-legacy-ids：查依賴，U4 照建議先稽核。
- T2-legacy-drift 是測試單，使用者說先不做白箱，暫緩。
- U1～U4 交給使用者決定。
- IMP-40-formal-base、UI-formal-load 等 IMP-38、IMP-39 做完再開。
