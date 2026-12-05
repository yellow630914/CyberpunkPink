# IMP-33 rogue_ai 轉換器、世界書行號、IM8、生成的雇主

分支 claude/stoic-gauss-lqlz0t。沒有 commit、沒有 stash。沒碰 engine/、ui/、docs/（engine 只讀）。
來源：IMP-26B 的總指揮審定（問題 1、4、5）、DOC-AI-1 的總指揮審定。

## 一、做了什麼

1. **`rogue_ai` 轉換器**：新 `tools/import/rogue_ai.py`，讀 `docs/content/LURE_EVENTS.md` 的「流竄 AI 資料表」（41 列，欄位順序固定；表頭順序不同就丟錯，不猜），寫 `out/rogue_ai.json`、`.src.json`、`.unresolved.json`；併進 `build_all.py`（STEPS 加 `rogue_ai.py`），`lib/coverage.py` 加 `rogue_ai` 的文件 id（對帳用）。出處：每筆 src 有 doc、section、line，另有 `basis`（表上「出處」欄原文）。照審定：
   - 扮相軸 14 列不寫 `tag`（記 `tag-omitted`，列出 14 個被略過的風格 id）。
   - 選填格寫「文件沒寫」不寫；`whisper` 整欄略過（記 `column-skipped`）。
   - 必填格寫「文件沒寫」的整列 hold：絲（`ai_tether`）、落款（`ai_signet`）、暈（`ai_dose`）、好多手（`ai_reach`），`lore.ties` 是「文件沒寫」。進包 37、hold 4。
2. **世界書的出處行號**：新 `tools/import/lore_reref.py`，用文字對（不手填）：舊切段清單的（文件、章節路徑）→ 現行清單同章節路徑的那一段；不在舊清單的 7 個 FACTIONS ref，用 prose.json `_meta` 記的 sha1 到 git 找回那一版（d9a58e4）取那一行的標題與章節路徑，再到現行清單找（FACTIONS:328 的章節從 8.1 改成 8.3，去掉編號後標題相同才對上）。對不上就不改，列 unmapped；這次 0 個。
   - 結果：220 個有行號的 ref 全對上（213 個依舊清單、7 個依 git）；120 個行號變了。改寫 `lore/prose.json` 的 `ref`、`from`（其餘欄位與順序原樣，`_meta.reref` 記一筆），寫 `lore/reref.json`（舊→新、章節、依據、`text_changed`、`new_segments`）。
   - `lore.py` 照現行文件重轉（`out/lore.todo.json` 等，sha1 現在和文件一致，`docs-changed` 的 unresolved 消失，6→5）；`lore_build.py` 重轉：247 筆，欄位問題 0。**247 筆的內容和上一版逐筆相同**（prose 沒動），只有 src 的行號更新（158 筆）。
   - `lore_build.py` 寫死的 `NPCS:1682`（人物關係表）與 `WORLD:170` 改成讀文件（新增 `rel_table_ref`）；人物關係表現在是 NPCS:1777。
   - `build_all.py` 現在會跑 `lore.py`、`lore_build.py`（之前不跑），讀不到出處時 lore_build 失敗、總包讀 out/ 現有的 lore_entry.json。README 加了流程。
3. **IM8**：`commission_events.py` 不再補句尾「。」，四件 cm_ 選項是 `混在人群裡`、`讓他走在人群裡`、`順著他`、`讓它拍`（設計書原文）。與 `events.py` 影子轉換的差異現在是空的（`cm_*` 的 `diff` 全是 `{}`）。改了 2 個舊測試（`Im8.test_trailing_period_kept`、`Bn11.test_diff_is_listed`）。
4. **生成的雇主**：`world_life._data_table` 讀「角色：X（生成）」成 `employer_role`。**引擎 job 的欄位表沒有可以放它的格式**（見下面第三節），所以 job 不寫 `employer`（和之前一樣），每份記一條 `engine-gap`（hold false，13 條）在 `job.unresolved.json`，src 記 `employer_role`；階段二、三的 `need.affinity` 仍寫 0。13 份：`jb_hive_haul`（賣乾貨的攤主）、`jb_peach_night`（店長）、`jb_pod_cs`（店長）、`jb_overload_bar`（領班）、`jb_studio7`（導演）、`jb_denki_repair`（修理鋪的老闆）、`jb_night_market_dock`（胭脂堂的工頭）、`jb_forge_sparring`（教頭）、`jb_platform_guide`（管帶路生意的老婆婆）、`jb_uso_troupe`（舞台監督）、`jb_graveyard_cheer`（金星的隊長）、`jb_empire_hall`（午夜騎兵的領班）、`jb_blue_moon_motel`（旅館老闆）。
5. 重跑 `build_all.py`、`count_all.py`（第二節）。

## 二、計數（`python3 -I tools/import/count_all.py`）

總包 45 種、4247 筆（IMP-26B：44 種、4210 筆；多 `rogue_ai` 37）。與 IMP-26B 的表相比只有一列不同：

| 種類 | 設計書 | 進包 | 放著 | hold 條數（原因） |
|---|---|---|---|---|
| rogue_ai（新） | 41 | 37 | 4 | 4（missing-required 4：絲、落款、暈、好多手的 `lore.ties`） |
| 合計 | 4278 | 4247 | 38 | |

其餘種類與 IMP-26B 的表完全相同（event 729／放 28、hold 36；stream_goal 40／放 6；lore_entry 247；job 19；其餘 hold 0）。

## 三、生成的雇主查證（只讀 engine）

問題：生成的雇主會不會留在名冊、能不能累計親密度。

- **job 的 `employer` 是固定 NPC 的 id**：`engine/data/schemas/job.json`（`type: string`、`ref: npc`）、`work/model.ts:116,227`（「要是 NPC 的 id」）、`work/index.ts:85`（refs 查 npc）。沒有「角色」或生成的寫法，寫了會被引用檢查擋。
- **打工升階看的親密度**：`work/shift.ts:191` `meterOf(affinity, job.employer)`；沒有 `employer` 時永遠是 0。`work/index.ts:160`：`need.affinity > 0` 而沒有 `employer`，載入時直接報錯。所以這 13 份只能寫 `need.affinity: 0`（轉換器本來就這樣寫）。
- **事件的 `{ trigger: employer }`**（`work/index.ts` `employerCast`）：只在 job 有 `employer` 且他在 `state.actors` 時才答；沒有就由導演給臨時角色（`director/run.ts:365～409`，id `tmp_<uid>_<role>`、`ext.event_temp`、只有名字）。
- **臨時／生成的人會不會留下**（`npcs/index.ts`）：`castGen`（526～542）生成的人 id 是 `tmp_<uid>_<role>`，每次的 uid 都不同；事件結束時 `npcs.sweep`（323～339）檢查：有關係條目（事件裡有 `meet`）才升格、進那一區的名單；沒有就從 `state.actors`、`gen`、名冊全部清掉。
- **結論**：
  1. 生成的雇主**不會**固定留在名冊：只有那一件事件裡 `meet` 了才會留，而且每次打工抽到的是不同的人（id 不同）。
  2. **不能累計親密度**：親密度是照 `job.employer` 這個固定 id 算的；生成的人沒有固定 id，換一個人就歸零。
  3. 所以這 13 份在引擎現況下都等於 `affinity: 0`。其中 5 份（夜市碼頭、熔爐、勞軍團、墳場、藍月）還有勢力好感的 `extra`（`favor`），升階看時數＋勢力好感；其餘 8 份（搬貨、桃子屋、潛艙店、過載、第七棚、電器街、月台市、帝國座）只看時數，DOWNTIME 4.1a 寫的「雇主親密度 20／40」沒有對象。
- 給總指揮決定階段規則：
  - (a) 維持現況：這 13 份當 `affinity: 0`（只看時數與勢力好感），列進總表（近似）。零改動；DOC-AI-1 也建議這個。
  - (b) 補引擎：`job` 加一個「生成雇主」的寫法（例 `employer_role: '店長'`），引擎對同一份工作每次回到同一位生成人（固定 id，綁在存檔裡）並累計親密度。要動 work 與 npcs，違反「收束」的預設，除非要保留親密度玩法。
  - (c) 對這 13 份各指定一位固定 NPC（新設定，違反收束）。
  - 建議 (a)。決定後的 `employer_role` 已經記在 job 的 src 與 `engine-gap` 說明裡，改 (b) 時轉換器只要把它換成引擎的新寫法。

## 四、世界書的差異（上一張單用舊文件還原的 vs 現行文件）

- 切段：舊清單 268 段 → 現行 270 段。多出來的 2 段（prose 沒有對應，本來就不是散文條目）：`NPCS:55`「1.5 資料對照表（匯入用）」、`DISTRICTS:107`「公共交通 / 線的資料」。
- 行號：120 個 ref 變了（NPCS 一批 +95、DISTRICTS 一批 +3～+38、FACTIONS 一批 +2；FACTIONS:328 → 364）。
- **原文有改的 22 段（prose.json 的 content 是舊文件寫的，可能已經不一致，這次沒動，交文件單核對）**：GANGS:87 無宿眾；CULTURE:171 萌的工程學；LIFE:392 5.4 穿的；NPCS 白鷺千早（105→200）、三毛（398→493）、小麥（542→637）、澄（610→705）、柚（771→866）、快一秒（2206→2301）、嵐（2292→2387）、卡門（2410→2505）、8.2 名單（1882→1977）、8.4 台詞與在哪（2083→2178）；DISTRICTS 1.2（25→28）、搭車（95→129）、四十二番街（280→318）、櫻町（314→352）、冠冕區（347→385）、舊港（380→418）、玻璃岸（412→450）、鏽帶（442→480）、地下層（473→511）。完整列表在 `lore/reref.json` 的 `text_changed`。
- 沒進 prose、但原文也改了的（WORLD 7.1、NPCS 1.1、FACTIONS 6.2、FACTIONS 9、DISTRICTS 1.1 等）：不產生條目。WORLD 7.1 與人物關係表、萌的行為直接讀現行文件，所以那幾份（style_block、「認識的人」、cute_behavior）已經是現行文件的版本。
- 輸出：`lore_entry` 247 筆（dist 8、fac 30、rel 3、npc 85、cul 30、net 4、world 19、life 13、legend 13、wild 42）與上一版逐筆相同。

## 五、驗證

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：**547 條全綠**（520＋新 `test_imp33.py` 27，其中改了舊測試 2 條、沒有刪）。中途有一輪 `test_night_skills` 失敗，是同時進行的另一張單在改 `night_skills.py`、`NIGHT_LESSONS.md`，與本單無關；之後那邊改完就綠了。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/all.pack.json`：**24 個錯、222 個警告**（247 → 24，**不是 0**）。
  - 24 個錯全是同一個原因：`event/<id>：…ai：查不到 ai_xxx 這個流竄 AI`，對象是 hold 的那 4 個：
    - `ai_tether`：`wa_silk_net` 3、`wa_silk_dream` 3
    - `ai_signet`：`wa_signet_net` 3、`wa_signet_dream` 3
    - `ai_dose`：`wa_haze_net` 3、`wa_haze_dream` 3
    - `ai_reach`：`wa_hands_net` 3、`wa_hands_dream` 3
  - 沒有別的錯。警告數與 IMP-26B 相同（222），`rogue_ai` 沒有新增警告。
  - 驗證過：把這 4 列的 `lore.ties` 填「文件沒寫」放進一份暫存的包（在 scratchpad，不在 out/），check-pack 是 **0 個錯**（警告 234，多的 12 條是原本載入失敗被擋掉的事件現在檢查到了）。

## 六、問題（附前因後果、選項、建議）

1. **總包還剩 24 個錯：4 個流竄 AI 的 `lore.ties` 設計書沒寫。**
   - 前因：`rogue_ai.lore.ties` 必填；DOC-AI-1 表上絲、落款、暈、好多手寫「文件沒寫」；審定說必填寫「文件沒寫」的 hold，且審定問題 6 說這四列之後由潤色單補。
   - 後果：這 4 個 AI 沒進包，8 件蠱惑事件（兩段結構 `lure { ai }`）引用不到，各 3 處效果，共 24 錯。
   - 選項：(a) 文件單／潤色單先補這 4 句（project.md「原文沒有的玩家可見文字」：寫個大概就好），補完重跑 `rogue_ai.py` 就是 0 錯；(b) 轉換器對必填的 `lore.ties` 寫固定占位（例：`文件沒寫`），總包立刻 0 錯，等潤色單補了再換；(c) 維持現況（24 錯）。
   - 建議 (a)，要趕時間用 (b)；(b) 是總指揮的決定（我沒有用，因為審定寫的是 hold）。補完之後不用改轉換器。
2. **生成雇主的階段規則：見第三節（建議 (a) 維持 `affinity: 0`）。**
3. **世界書有 22 段原文改了，prose.json 的 content 是舊的。** 前因：prose 是舊文件寫的，我只對 ref，不改 content（不改寫）。後果：世界書的這 22 條（人物 8、區 7、其餘 7）和現行設計書可能有出入。選項：(a) 文件單依 `lore/reref.json` 的 `text_changed` 逐段核對改寫；(b) 先不管，等潤色單一起。建議 (b) 或併進潤色單，不需要急。
4. **`lore_reref.py` 的前提**：舊切段清單要在 `lore.py` 重切之前複製走（README 有步驟）；之後設計書行號又動時，再跑一次要加 `--force`。如果希望之後不再手動，可考慮讓 lore_build 改用章節標題對（工程較大，先不做）。
5. **`rogue_ai` 的 `kiss` 都是 `mw_fairy_kiss`、`whisper` 全略過**：照審定；DOC-AI-1 問題 5、6 已說明，這裡不重複。

## 總指揮審定（2026-12-05）

- 收下：`rogue_ai` 轉換器、世界書行號對回（220 個 ref）、IM8 不再補「。」、生成雇主的查證。
- 剩下 24 個錯誤：(a) 的做法，由總指揮直接補。絲、落款、暈、好多手的 `lore.ties` 從 NPCS 8.2／8.4 取近似句，寫進 LURE 的表，出處欄註明近似。重跑之後：
  - rogue_ai 41／41 進包。
  - 總包 `all.pack.json` 4251 筆、45 種，check-pack 0 個錯誤、234 個警告。
  - `test_imp33` 兩條測試照新的件數改了，547 條全綠。
- 生成雇主的階段規則：選 (b)，引擎加 `employer_role`，同一份工作每次都回到同一位生成的雇主，那個人留在名冊、可以累計親密度，「雇主親密度 20／40」才有對象。開 M7-small-6，排在 M7-small-5 之後。做好之前維持 `affinity: 0`。
- 22 段原文改過、prose 沒跟上（`reref.json` 的 `text_changed`），之後交潤色單；列進總表。
- 逐列記錄（總指揮補的近似）：
  - LURE `rogue_ai` 表四列的 `lore.ties`
    - 原本：「文件沒寫」
    - 改成：絲「牠的線先纏上身上有留存條款或契約的人」；落款「牠盯著墨七押在茶樓保險櫃裡的那批圖稿」；暈「牠想要蜜腺那種叫軟著陸的藥的配方」；好多手「牠想在樂園島的那間廢館裡生根」
    - 為什麼：欄位必填；句子取自 NPCS 8.2 的做法與 8.4 的台詞，不新寫設定
