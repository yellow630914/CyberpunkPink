# 0cs：編輯器裡引擎沒有種類的七項（總覽）

- 來源：使用者 2026-12-10 裁決——現在是收尾階段，除了 roadmap 的新功能，所有內容都要現在可用；「編輯器裡引擎沒有種類的七項」一起做：系列（含生命軌跡的「一條生活系列的開頭」）、線索池與線索事件、城市的大事、動態牆的路人模板、稱呼範例、競技場的場地、指南（含 GUIDES.md 剩下的 49 張內文）。出處：PLAN 3.1 roadmap 那一列、DATA 1.2.1 第 337 行、UI 15.2.2。
- 執行：cpp-architect（只盤點與拆單，不實作程式）。
- 狀態：盤點與拆單做完；**等使用者對第六節「要使用者決定的事」點頭**（或照建議），再由總指揮照第三、四節派工。
- 改動的路徑：只有 `dev/work/0cs-editor-seven.md`（本檔）與七張工單 `dev/work/0cs-1-city-events.md`、`0cs-2-leads.md`、`0cs-3-series.md`、`0cs-4-guides.md`、`0cs-5-arena-fields.md`、`0cs-6-call-examples.md`、`0cs-7-passerby-feed.md`。
- 沒動：`engine/`、`ui/`、`tools/`、`docs/`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。設計書要改的節寫在各工單裡，由實作的單去改。
- 最高準則：不因為審核處理任何玩家匯入的東西；除了已經做好的年齡限制，我們不審核。七項都只碰我們自己的設計書與資料；稱呼範例（0cs-6）特別寫明玩家自己填的稱呼照舊原樣存、原樣用。

## 一、七種的盤點（摘要；細節在各工單的「一、盤點」）

| # | 項目 | 設計書的定義 | DATA 有沒有欄位 | 引擎缺什麼 | 正式包裡在等它的 | 轉換器 | 內容寫了沒 |
|---|---|---|---|---|---|---|---|
| 1 | 城市的大事 | LIFE 8.2（13 件）、EVENTS 165（先預告三天）、OPINION 5.3、DOWNTIME 6.2 | 只有 14.5 的期限與條件；大事本身沒有 | 內容種類、條件、效果、每天的推進、旗標、區域狀態、輿論卡、畫面全沒有（quest 已預留 W30 與期限的時鐘） | **15 件事件開不了**（讀 `city_event:<id>`，沒人立）；`pth_idol` 3 點、`nb_pudding_3`；QUESTS 5 條 `fc_*` 寫「引擎沒有對應條件」；EVENTS_CITY 9 件只用文字寫倍率 | 沒有 | 只有 LIFE 8.2 一段說明；天數、區、狀態、冷卻、怎麼開始都沒數字 |
| 2 | 線索池與線索事件 | SERIES 第 5 節（欄位、池 6 格三成空、每週一換、得知的管道、走到才觸發） | 沒有 | `lead`、`lead_rule`、池、各得知管道、地圖標記與「走到」、視圖都沒有；**效果 `clue` 沒人註冊卻有 4 個功能在用**（店面、外出、偶像） | 店面 4 種、外出 2 種、偶像的 `clue` 現在落空；生命軌跡 2 條的線索變成一句傳聞；53 件 `rumor` 沒寫 text | 沒有 | 隨機線索 0 條；「那件事」六條的線索沒寫 |
| 3 | 系列（含生活系列） | SERIES 第 1～4、8～11 節；CHARACTER 第 3 節 | 只有 14.1、14.7 提到 | `series` 種類、委託成員的發出與結束、成員狀態、生活系列綁人、視圖、資料夾與旗標檢查都沒有 | COMMISSION_TEMPLATES 的 **8 個委託系列**（26 委託、9 事件、8 線索）都沒進包；所有任務線要照系列分組；生命軌跡家人、舊情 6 條 | 沒有（`q_embed.build_commission` 可借） | 委託系列的表寫好了；生活系列 0 |
| 4 | 指南 | UI 3.6（機制與 55 張清單）；GUIDES（寫法＋6 張樣板） | 沒有 | `guide` 種類、引擎自己觸發；紀錄已有（`core/state/guides.ts`、`Game.markGuide`）；內容現在在介面的 build-content | 55 張全部（49 張沒內文，觸發了只收進備忘錄不跳出） | 沒有 | 6／55 |
| 5 | 競技場的場地 | CYBERSPACE 3.3、SITES 13.4（化身對化身、排名、賭盤、報名費 50、固定的幾張場地） | 沒有 | 現有 `features/arena` 是感官擂台（比過載、現實、空場）；沒有場地、KO 制、網內、報名費、排名 | 樂園島的競技場（**樂園島要等 0ct**）；賭盤 `nt_isle_arena_bet` | 沒有 | 0 |
| 6 | 稱呼範例 | NPC_SYSTEM 7.0（兩格、12 字、自由填）；UI 15.2.2 | 沒有 | `call_example` 種類、畫面的範例；稱呼本身已有 | 沒有別的內容讀它 | 沒有 | 0（設計書只有兩個例子） |
| 7 | 動態牆的路人模板 | MEDIA 13.2（路人目擊、當事人分享）；**沒有格式與內容** | 沒有 | `feed_template` 種類；路人的句子寫死在 `social/model.ts` 三列 | 所有沒寫 `feed` 的委託、事件、戰鬥結果（現在路人每則都是同一句） | 沒有 | 0 |

**順帶看到（現有的錯，寫在 0cs-5 的前置修正）**：正式包的設施種類 `arena` 整筆蓋掉了規則包那一筆，沒有 `arena` 欄位；用正式包開一局查證（2026-12-10），歌舞伎 42 番 `b_kabuki42_mid_south` 的**感官擂台報不了名**。這一項不必等 0ct，可以馬上修。

## 二、每張子單共同的規則

1. **新內容種類和它的欄位表同一張單交**：`engine/tests/data/schemas.test.ts` 的 `PENDING` 現在是空的、只能減，沒有欄位表的新種類會紅。編輯器的表單就是欄位表產生的（`x-cpp.category`、`x-cpp.group`），所以「編輯器表單」＝欄位表，另外只有系列的資料夾要寫畫面（0cs-3D）。
2. **正式包只收有欄位表的種類**（`tools/import/build_all.py` 的 `compose()` 用 `schema_kinds()` 篩）：B 單的轉換器可以先寫、在暫存目錄驗，但要等 A 單的欄位表進來，正式包才收得到。
3. **驗收測試**：每張 A 單開工前，先把工單裡「驗收」的描述寫成 `engine/tests/pending/0cs-N-*.test.ts`（目前會失敗；建議總指揮先派 cpp-architect 一次寫好七份，或由 A 單自己先寫）；做完搬到 `engine/tests/features/`。整張的驗收讀正式包，用 `engine/tests/features/0cl-sea-gaps.test.ts` 的 packGame 寫法；重建之前用環境變數 `CPP_0CS_PACK=<暫存包>`。**0cs 第 0 波已經寫好十四份**：每張工單一份 A 單的（`engine/tests/pending/0cs-N-*.test.ts`，測試自帶的假資料）加一份整張的（`engine/tests/pending/0cs-N-*.pack.test.ts`，讀正式包），共用輔助 `engine/tests/pending/fixtures/0cs-pack.ts`（搬進主套件時搬到 `engine/tests/helpers/0cs-pack.ts`）；測試鎖的名稱與語意寫在各工單的「介面（0cs 第 0 波定）」一節。A 單做完只搬自己那一份；`.pack.test.ts` 等整張交回、重建正式包之後由總指揮搬。
4. **白箱基於實際遊戲**（使用者 2026-12-10）：從新遊戲開始，用真的操作（走格子、過時間、接委託、擲骰），不直接改 `state`；不加測試用頁面。
5. **共用檔只用 Edit 改自己那一小段**，不整檔重寫：`engine/data/schemas/index.ts`、`tools/import/build_all.py` 的 STEPS、DATA.md 1.2／1.2.1／第 337 行、UI.md 15.2.2。DATA 的新節號先分配好，免得撞號：**第 18 節 城市的大事、第 19 節 線索、第 20 節 系列、第 21 節 指南、12.2 競技場的場地、第 8 節末小節 稱呼範例、第 11 節末小節 路人模板**。
6. 不變式寫「(待編號)」，總指揮協調後補進 `dev/invariants.md`。
7. 子代理不 commit、不 stash、不跑 `build_all.py`、不改 `engine/packs/`；總指揮驗證、提交、重建正式包。
8. 內容規則：所有角色都是成年人；沒有血腥、沒有懷孕；文字照 NPCS 第 1 節。

## 三、建議的順序（照使用者給的順序，引擎的部分不變；純文件的部分提前並行）

| 順序 | 項目 | 理由 |
|---|---|---|
| 1 | 城市的大事 | 沒有依賴；解開的現成內容最多（15 件事件、4 個任務點、9 件權重）；quest 已經預留好接口 |
| 2 | 線索池 | `clue` 效果有 4 個功能在用卻落空；系列的線索成員要它；它和系列都改 `creation/lifepath.ts`，線索先 |
| 3 | 系列 | 要 2 的 `lead` 條件與 `lead.series`；要改 `features/quest/check.ts` 一處與 QUESTS，**排在 0cr 交回之後** |
| 4 | 指南 | 引擎獨立，只錯開 `features/index.ts`；**49 張內文（4C）是純文件，馬上可以開工**；`g_quest` 那張等 3B 把 SERIES 寫定 |
| 5 | 競技場的場地 | 樂園島要等 0ct；引擎（5A）與場地（5C）可以先做；**前置修正（感官擂台）馬上做** |
| 6 | 稱呼範例 | 小；建議**提前和 1 並行**：它只在 npcs 加一個種類，不碰 `features/index.ts`，內容是純文件 |
| 7 | 路人模板 | 模板要對 1、2 的新報告（`cityevent.start`、`lead.`）寫，放最後；7A 本身不碰 `features/index.ts`，可以提前 |

調整的理由：使用者給的順序是依賴的順序，引擎單照它走；6、7 的引擎單只在現有功能裡加一個種類，不撞 1～4 的 `features/index.ts`，提前做能和 1、2 並行；4C、6C、7C 是純文件，不必等引擎。

## 四、並行與撞檔

**一定要一次一張的檔**

| 檔 | 誰會改 | 做法 |
|---|---|---|
| `engine/src/features/index.ts` | 1A、2A、3A、4A（各加一行新功能） | 一次一張：1A → 2A → 3A；4A 插在任何空檔 |
| `ui/src/stores/engine.ts` | 1D、2D、3D、4D、5D、6D | CLAUDE.md：同一時間只能一張；還要和 0cx、0cy（示意世界退役，獨佔介面）、0df 排隊。建議 1D → 2D → 3D → 4D → 6D，5D 等 0ct |
| `ui/src/dialogs/MemoDialog.vue` | 2D（線索分頁）、3D（任務頁照系列分組）、4D（指南分頁改讀引擎） | 跟著 engine.ts 的隊伍走 |
| `engine/src/features/creation/lifepath.ts` | 2A（`clue.lead`）、3A（`series`） | 2A 先 |
| `engine/src/features/quest/check.ts` | 3A（委託的 `series` 可以是系列 id） | 等 0cr |
| `engine/src/shell/game.ts` | 4A（`markGuideUi`） | 多人共用的檔，開工前問總指揮 |
| `docs/content/QUESTS.md`、`tools/import/quests.py` | 1C、2C、3B／3C | 等 0cr 交回；之後 1C → 2C → 3C |
| `docs/content/EVENTS_CITY.md`、`tools/import/events.py` | 1C（`weight_mods`）、2C（`triggers` 加 `lead`） | 1C 先 |
| `docs/content/LIFEPATH.md`、`tools/import/lifepath.py` | 2B／2C（那件事的線索）、3B／3C（家人、舊情的生活系列） | 2 先 |
| `docs/systems/SERIES.md` | 2B（第 5 節）、3B（第 1～4、8 節） | 2B 先 |
| `tools/import/out/lead.json` | 2B 的 `leads.py`、3B 的 `series.py`（系列的線索） | `series.py` 寫 `out/lead.series.json`，`leads.py` 合併；**不要兩個轉換器寫同一個檔** |

**只用 Edit 改自己那一小段就能並行的檔**：`engine/data/schemas/index.ts`（每張 A 加一行）、`tools/import/build_all.py` 的 STEPS（每張 B 加一行）、`docs/systems/DATA.md` 1.2／1.2.1／第 337 行（每張 B 改自己那一列、拿掉自己那幾個字）、`docs/art/UI.md` 15.2.2、`docs/world/SITES.md`（2C 改 16、5B／5C 改 13.4）。

**各自獨立的功能資料夾**：1A `features/cityevent/`（另改 `opinion/run.ts` 一處）、2A `features/leads/`（另改 `director/rumor.ts` 一處）、3A `features/series/`、4A `features/guides/`、5A `features/arena/`、6A `features/npcs/`、7A `features/social/`。

**建議的派工波次**（同時最多 4 個子代理；和進行中的 0ci、0cn、0cp、0cr 共用名額，總指揮照實際空位調）：

| 波 | 子單 | 說明 |
|---|---|---|
| 0 | cpp-architect 寫七份 pending 測試；0cs-5 前置修正（cpp-data） | 前置修正小，不必等 |
| 1 | 1A、1B、6A、4C 第一批 | 1A、6A 不同資料夾；4C 純文件 |
| 2 | 2A、1C（EVENTS_CITY 先做，QUESTS 等 0cr）、6B＋6C、4C 第二批 | |
| 3 | 2B、2C、1D、4A | 1D 開始用 engine.ts |
| 4 | 3A（0cr 之後）、3B、2D、4C 第三批＋4B | |
| 5 | 3C、3E、3D、7A | |
| 6 | 4D、6D、7B、7C | |
| 等 0ct | 5A、5B、5C 可以提前到任一波的空位；5D 與 0cs-5 整張的驗收等 0ct | |

## 五、每一種拆幾張、交給誰

| 工單 | 子單與代理 |
|---|---|
| `dev/work/0cs-1-city-events.md` | 1A 引擎 cpp-feature；1B 轉換器與設計書 cpp-data；1C 內容 cpp-data（QUESTS 那部分等 0cr）；1D 介面 cpp-ui（4 張） |
| `dev/work/0cs-2-leads.md` | 2A cpp-feature；2B cpp-data；2C cpp-data（文字可交 general-purpose 指定 sonnet）；2D cpp-ui（4 張） |
| `dev/work/0cs-3-series.md` | 3A 引擎 cpp-feature；3E 編輯器與檢查工具（studio）cpp-feature；3B cpp-data；3C cpp-data（生活系列的文字可交 sonnet）；3D cpp-ui（5 張） |
| `dev/work/0cs-4-guides.md` | 4A cpp-feature；4B cpp-data；4C 內文 49 張 general-purpose 指定 sonnet，分三批依序寫同一個檔；4D cpp-ui（6 次派工） |
| `dev/work/0cs-5-arena-fields.md` | 前置修正 cpp-data；5A cpp-feature；5B cpp-data；5C cpp-data；5D cpp-ui（5 張；5D 與整張驗收等 0ct） |
| `dev/work/0cs-6-call-examples.md` | 6A cpp-feature；6B＋6C cpp-data 一個代理；6D cpp-ui（3 張） |
| `dev/work/0cs-7-passerby-feed.md` | 7A cpp-feature；7B cpp-data；7C general-purpose 指定 sonnet 寫、cpp-data 驗（3 張；不用介面單） |

## 六、要使用者決定的事（每項附建議）

1. **故事系列怎麼來**：每條任務線自動是一個故事系列（成員是那條線與 `series` 等於它的委託），**不寫資料**；要加分段、說明時才寫一筆同 id 的 `series` 蓋上去。另一個選項是一百多條線各寫一筆。**建議自動推出**：DATA 14.1 已經寫「任務線的 id 就是它的系列 id」，自動推不必維護、不會漏。
2. **系列旗標的前綴 `s:<系列>:` 誰加**：SERIES 4.1 寫「自動加上」。**建議由轉換器寫全名，引擎只檢查並給警告**：引擎的旗標條件是逐字比對，自動加前綴要改每一個寫旗標、讀旗標的功能，而且會再出現 0cl 那種「寫的和讀的對不上」（`wall_crossed` 對不到 `story:wall_crossed`）。SERIES 4.1 跟著改寫。
3. **線索的種類與線索池**：SERIES 5.2 的五種隨機格（線索事件、藏東西、不該在那裡的人、小委託、流動攤販），**建議收束成三種**：`event`（後三種都寫成一件事件）、`stash`（藏東西）、`info`（只是知道）；隨機線索**指到現有的街頭事件**，不新寫事件（收束規則：先找近似）。線索池**用「存檔種子＋區＋週」算出來、不存檔**，玩家看到的和「第一次進那一區時擲」一樣，存檔不變大、換內容也不壞。
4. **得知的管道裡沒有引擎對應的兩種**：「讀橋」**建議近似成「打贏一個人之後有機率拿到一條」**；「踩點」**建議維持只揭委託的情報**，不揭線索池。「過期的線索記近況」**建議用線索的 `on_expire` 效果由內容自己寫**，不做引擎的自動近況。AI 指引照 SERIES 第 7 節留在 Agent 模式（roadmap），這次不做。
5. **委託系列的發出人是流竄 AI**（`understudy` 的Ａ子）：中間人用板子發、NPC 用互動選單的話題發，這兩種引擎接得上；Ａ子在無燈海，無燈海還沒有地圖（SPEC-0cl 決定 9）。**建議 `understudy` 先由一位中間人代發**（劇情寫成Ａ子託人帶話），等無燈海做好再改回Ａ子；另一個選項是整組延後到 0cl 決定 9 之後。
6. **競技場的規則**：**建議 KO 制**（一方全員退出就輸，不看過載）、網內戰、報名費 50、排名 5 名、週一照名次給獎金；場地 6 張（網內 4、現實的感官擂台 2）。它要等 0ct 的樂園島才進得了遊戲；引擎與場地現在先做。另外現實的感官擂台現在報不了名，**建議馬上修**（0cs-5 前置修正）。
7. **指南**：
   - 示意圖**建議先只顯示「圖：」那一行說明**（現在的做法）；55 張示意圖是另一件工作，之後用截圖或生圖補。
   - 觸發**建議由引擎判斷**（擲骰、報告、條件），介面只留「打開某個畫面」那一種。
   - 這次新做的系統要不要各加一張：**建議加 `g_lead`（線索）、`g_city`（城市的大事），共 57 張**；系列併進 `g_quest`。
8. **城市的大事的數字**：天數、週期、冷卻、哪幾區、哪種區域狀態、輿論卡，**建議照 0cs-1 的 1C 表**；預告的旗標 `city_event:<id>:soon`，緋夜祭與理事會年會照現有內容另外立 `city_event:hiyasai_eve`、`city_event:council`；「勢力好感夠高就開始」的門檻要定（建議好感 ≥ 30 時每天 3%）。近似做法：假面夜認人 −4 用區域狀態的檢定修正；同人攤讀緋夜祭的旗標。
9. **備忘錄的分頁**：SERIES 第 8 節現在的分頁是筆記、任務、指南。**建議「任務」頁照系列分組**（故事系列就是現在的一條線一組，多出委託系列、生活系列），**另加一個「線索」分頁**；不另開「系列」分頁。
10. **內容量**：**建議**生活系列家人、舊情各一組（各 4 件事件、分兩段）；隨機線索每區 6 條（共 48）；路人模板約 40 句；稱呼範例 24 個；競技場場地 6 張、化身對手 4～6 位。先做到這個量，之後再加。

## 七、總指揮要做的

1. 請使用者看第六節；沒有異議就照建議。
2. 派 cpp-architect 把七份 `engine/tests/pending/0cs-N-*.test.ts` 寫好（或在 A 單的派工裡寫明「先寫 pending 測試」）。
3. 照第四節的波次派工；engine.ts 的隊伍和 0cx、0cy、0df 一起排。
4. 每一項的 A、B、C 交回後重建正式包（`python3 tools/import/build_all.py`），跑那一張的整張驗收（讀正式包），再提交。
5. 不變式協調編號。
6. 做完後在 `dev/待修清單.md` 把 0cs 那一列改成完成，DECISIONS 記第六節的裁決。
