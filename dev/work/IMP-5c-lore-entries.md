# IMP-5c-lore-entries（匯入計畫第 5 節第 5 步，最後一段：世界書條目的正式欄位；cpp-data，2026-12-05）

- 交給：cpp-data
- 狀態：**完成（2026-12-05）**。`tools/import/out/lore_entry.json` 247 筆，過欄位表與引擎 `entryProblems` 的規則；合成包 `check-pack --fill-legacy` 層 0～3 過；預算試跑做完。揭露條目（`reveal`，81 條）這次不出，留在 `prose.json`，等第 9 步旗標。
- 目標：把 `lore/prose.json`（散文）與 `out/lore.skeleton.json`（機械欄位）合成 `lore_entry`，補 id、uid、content、key、keysecondary、mode、gate；做 K1～K11 的拆分；試跑 PROMPTS 9.6 的預算。
- 規格出處：`dev/work/import-plan.md` 3.4、第 9 節 J1～J6 與 K1～K11（使用者 2026-12-05 全照建議）；`dev/work/IMP-5-lore.md`、`IMP-5-lore-prose.md`、`IMP-7-dicts.md`；`docs/systems/PROMPTS.md` 9.1～9.6；DATA 的 `lore_entry` 欄位表（`engine/data/schemas/lore_entry.json`）；`engine/src/features/lore/`（`entryProblems`、`answerLore`、`CAPS`）。
- 每一批資料的出處：`out/lore_entry.src.json`（每個 id：doc、section、line、`from`＝併進來的段、`ref`）；散文本身的出處在 `lore/prose.json` 的 `from`。
- 最高準則（使用者原話）：「不要因為審核，處理任何玩家匯入的東西。除了已經做好的幾個年齡限制，我們自己不進行審核。」沒有加 `adult`、`topics`、`tasks`、警語；沒有因為內容刪或淡化任何句子；拿掉的只有 3.4／9.1 規定不進世界書的東西（表格、規則數字、語言規定），都是上一張單與這張單逐項記錄的。

## 一、做了什麼

| 檔 | 內容 |
|---|---|
| `tools/import/lore_build.py`（新） | 讀 prose.json＋骨架＋切段清單，做 K 題的拆分，補 id、uid，過欄位表與引擎規則，寫 `out/lore_entry.json`、`.src.json`、`.unresolved.json`、`lore.style_block.json`、`slice-a-lore.pack.json` |
| `tools/import/lore/prose.json`（改） | 補八個區條目（第三節）、`_meta.not_used` 拿掉那 8 段與 DISTRICTS:232、`_meta.decisions`／`_meta.imp5c` 記這次的改動；其他 224 條一個字沒動 |
| `tools/import/lore_budget/run.mjs`、`budget.ts`（新） | 預算試跑：用 vite 載入 TypeScript，呼叫引擎 `features/lore` 的 `answerLore`；結果 `out/lore.budget.json` |
| `tools/import/tests/test_lore_build.py`（新） | 21 個測試（第五節） |
| `tools/import/README.md`、`dev/work/import-plan.md` | 第 5 步狀態、第 8 節進度 |

### 條數（247）

| 類（id 前綴） | 條 | 說明 |
|---|---|---|
| dist | 8 | 八個區，`mode: district`，`districts: [區 id]`，key 空；四十二番街一條含上中下城（J5 (a)） |
| fac | 30 | 企業 12、街頭 15（含吉祥物）、市警、鎮溺隊；id `lore_fac_<勢力 id>` |
| rel | 3 | 勢力關係：企業之間、街頭之間、企業與街頭（K8） |
| npc | 85 | 人物 80、群組 5；其中 79 條末一句「認識的人：……」（K1） |
| cul | 30 | 文化 29＋萌的行為（K3） |
| net | 4 | 粉牆與牆外的流竄 AI、內海、蕾絲、AI 的種類 |
| world | 19 | WORLD 與 DISTRICTS 的世界描述（橋、大潮崩、……、橋接區、公共交通、周邊） |
| life | 13 | LIFE（錢、身分、……、藥、行規、一般人的一天） |
| legend | 13 | 傳奇人物導言＋12 個地方的傳聞（K9） |
| wild | 42 | 流竄 AI 公開條目，`gate.minSink: 50`（K11；其中 6 條也有「認識的人」） |

uid 1001～1247，依類的順序（`CLASS_ORDER`）、類內依 prose.json 的順序。全部 `keyword` 或 `district`；沒有 `constant`、`layer`、`off`。公開字數合計約 171,800 字；單條最長 3,408（萌的工程學），沒有一條超過它那一組的上限。

## 二、K 題怎麼做的

- **J1～J3**：照裁決。**K4、K7**：不動（藥照散文；共用 key 27 個，列在 `lore_entry.unresolved.json` 的 `key_overlap`）。
- **K1**：NPCS「人物關係表」7 張表 143 列，每一列兩邊的人各加一項：`認識的人：對方（關係）、……。`（條目最後一行）。只放「關係」欄；「一句話」欄沒放（P1）。簡稱「朔」「綾女」對到緋櫻朔、緋櫻綾女；最後一張表的流竄 AI 一欄對到流竄 AI 條目（零七、嗷、您的、姐姐大人、長官、新刊）。鉤子不放（上一張單已拿掉）。測試用不經 `lib/md.py` 的方式重數表格，143 列每一列兩邊都找得到。
- **K2**：引擎沒有能放「共用文風區塊」的世界包內容種類（`shared/blocks.json` 是引擎資料，`city`、`adult_scene`、`defeat` 三個鍵；改它屬於 `engine/`），所以輸出 `out/lore.style_block.json`：WORLD 7「用語對照」（通用概念→叫法）與 7.1「容易混的詞」（只指／不要用來指）照表原文，860 字；「本質有沒有變」欄與「新造詞的原則」沒放。**現有 `blocks.json` 的 `city` 已經有一份節錄版**（M7-prompt-data 寫的，含用語對照與固定用法），所以這份是完整版，要不要接見 P3。
- **K3**：CULTURE 5 第二張表只取「屬性」「行為」兩欄，另出「萌的行為」一條（key：萌的行為、人格面具）；基本功、型號、面具販售處境沒放。前面加一句銜接的導言（原文表前說明改寫，不帶規則）。
- **K5**：內海一條總述（`keyword`）已出。各層（大街、樂園島、暗礁、企業環礁）要 `layer` 模式，但引擎的 `layer` 只有 `net`、`meat`，沒有分區的層 id，所以沒拆；列在 unresolved（P2）。
- **K6**：「一般人的一天」世界書版本保留（`keyword`，備援）。**要附到生成 NPC 的任務上（交架構師）**：原文自己說這五段是給 AI 寫路人與生成 NPC 的素材，路人場景不會出現「社畜」「路人」這些字。需要的是 `npc_gen` 任務頁（PROMPTS 第 5 節）的附帶資料或「世界書的範圍」直接指到 `lore_life_*` 那一條（`ordinary_day`，key 社畜、攤販……）。
- **K8**：勢力關係原 8 行依主題分三條（`REL_LINES`）：企業之間＝三條主要的對立＋企業之間；街頭之間＝幫派的造型導言＋街頭之間＋吉祥物；企業與街頭＝二十九個勢力與主從＋企業與街頭＋市警與鎮溺隊。key 沿用原來的六個分開放（勢力關係三條都有；死對頭、冷戰在企業之間；誰罩著誰、主從、金主在企業與街頭）。一行不多一行不少（測試比對）。CULTURE:508（魔法少女）的 key 沒有「鎮溺隊」（上一張單已拿掉），全條目只有 `lore_fac_suppress` 用它（P4）。
- **K9**：傳聞 12 則依 NPCS 10.8 表的「在哪」欄拆成 12 條，各自 key 只有那個地方（機甲墳場、緋櫻劇場、東門、星旗前進基地／蜂巢東側、粉牆、內海大街、彈坑灣、夜市碼頭、地下轉播站／轉播站、內海、千本通、地下偶像）；導言一條（key 傳奇人物、傳奇）。每條單獨成條，補了一行「街上關於城裡傳奇人物的傳聞：」（原文「他們」指前面的導言）。
- **K10**：橋接區維持一條；DISTRICTS:232「各區怎麼談論身體」拆進各區條目末尾（誇、損、不碰的話題，句子照原文，連結括號拿掉）。
- **K11**：42 條流竄 AI 公開條目 `extensions.cpp.gate: { minSink: 50 }`；其餘條目沒有 gate。

## 三、八個區條目（本張單寫的；寫在 `prose.json`，ref `DISTRICTS:<行>`）

規則同上一張單：照原文，只拿掉表格、規則數字與語言規定。保留：一句話、名字（四十二番街）、樣子、誰管、進出與結構（冠冕區、地下層）、地標的「是什麼」欄（改寫成逐項散文，地標表的「玩法」欄拿掉）、區域規則裡的世界描述、街頭事件舉例、2.1 的誇／損／不碰。拿掉：鄰里量表的數值、敵對值（減半、加倍）、觀光客稅 ×1.2、價格、「玩家」改「主角」、與任務／事件／系統文件的連結、一處「沿用 ElondiaRPG」的說明（改成「城裡唯一真的黑的地方」）。蜂巢 745、四十二番街 986、櫻町 827、冠冕區 798、舊港 775、玻璃岸 759、鏽帶 654、地下層 863 字，都低於依區組的上限 2,000。

## 四、驗證

- 欄位表（`lib/schema.py`）與引擎 `entryProblems` 的額外規則（keyword 要有 key、district 要有區、區 id 在字典、勢力 id 在 faction、空 content、空 key）：0 個問題。
- `cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-a-lore.pack.json`：`lore_entry` 247 筆，0 錯、0 警告；整份的 21 條錯和只有切片 A 時**逐條相同**（網內敵人 12 個深海 id、`map_wall_ferry`，其他批還沒轉），沒有一條和世界書有關。額外用 `--mode player`（走編輯器匯入的路）只放這 247 筆疊在規則包＋暫定基本世界上：`ok: true`，0 錯 0 警告。
- 測試：`tools/import/tests` 103 個，其中 `test_lore_build.py` 21 個全過；其餘有 6 個失敗，**不是這張單造成的**（第六節 U2）。

## 五、測試（`test_lore_build.py`，21 個）

條數與各類數、id 格式與 uid 連續、欄位表 0 問題、沒有 `adult`／`topics`／`tasks`／`order`／`constant`／`disable`、未拆的條目 content＝prose.json 的字（只多一行「認識的人」）、`reveal` 的原文不在任何條目裡（81 條）、K11 gate、八個區（區 id、district 模式、≤2,000 字、含談身體與三段）、K1（獨立重數 143 列，兩邊都在尾句）、K3（行數＝表的列數、沒有基本功）、K8（行集合相同、鎮溺隊 key 只有一條）、K9（12 則各出現在一條、key 只有地方）、K5／K6／K2 的 unresolved 與文風區塊、出處、輸出檔與合成包、重跑結果相同。

## 六、預算試跑（PROMPTS 9.6；`lore_budget/`，結果在 `out/lore.budget.json`）

用引擎的 `answerLore`（`explain: true`，預算 12,000，任務 narrate，比對文字照 9.4 手組：地點名、出場的人與勢力的名字），主角在各區、沉溺預設 0。依區組上限 2,000、關鍵字組 5,000；本批沒有常駐與成人條目（城市常駐在 `blocks.json` 的 `city`，成人路由沒有差別）。

| 情境 | 送出 | 依區字 | 關鍵字字 | 合計 | `over_budget` |
|---|---|---|---|---|---|
| 蜂巢：阿蓮、何伯在場 | 6 | 745 | 4,709 | 5,454 | 0 |
| 四十二番街：夢露、琥珀 | 6 | 986 | 3,540 | 4,526 | 0 |
| 冠冕區：緋櫻與星旗的人 | 6 | 798 | 4,417 | 5,215 | 1（緋櫻正嗣 1,059 字） |
| 櫻町：特攻姬、親衛隊 | 8 | 827 | 2,978 | 3,805 | 0 |
| 舊港：胭脂堂、無宿眾 | 9 | 775 | 3,914 | 4,689 | 0 |
| 地下層：牆語者、野良 | 7 | 863 | 2,270 | 3,133 | 0 |
| 網內：內海大街 | 6 | 745 | 1,665 | 2,410 | 0 |
| 成人路由：四十二番街 | 6 | 986 | 3,540 | 4,526 | 0（和非成人路由完全一樣：本批沒有 adult 條目） |
| 沉溺 60：蜂巢、牆外的事 | 6 | 745 | 3,008 | 3,753 | 0；流竄 AI 的 gate 開了（沉溺 0 時 42 條 `gated`） |
| 壞情況：一句話提到二十幾個名字 | 9 | 986 | 4,950 | 5,936 | 18 |

讀法：
- 一般情境合計 2,400～5,500 字，遠低於 12,000；真正的限制是**關鍵字組的 5,000**。人物平均約 1,270 字（含尾句 44 字），所以一次最多放 3～4 位，加一兩個勢力就滿；蜂巢那一格只有三位 NPC＋兩個勢力就到 4,709。
- 區條目最大 986 字，依區組（2,000）很寬；沒有單條超過它那一組的上限（單條放不下會整組後面全標 `over_budget`，這種情況沒有）。
- 壞情況的 18 條 over_budget 是排序問題（按命中次數、再 `order`），不是刪字的理由（3.4 第 5 點）；本批沒有設 `order`（P5）。
- 流竄 AI 42 條在沉溺不到 50 時對 AI 不存在，到 50 才可能出現；關鍵字「AI」（`ai_kinds`）會中任何含 `ai` 的英文字，見 P6。

## 七、不是這張單造成的問題與提醒（U 類，供總指揮與其他代理）

- **U1　設計書在這張單進行時被別的工作階段改了。** `lore.todo.json` 產生時的文件 sha1 和現在不同的有 WORLD、CORPORATIONS、NPCS（改 FACTIONS 8.1 → 8.3 的指向）、FACTIONS（加「簡稱」欄、補市警 8.1／鎮溺隊 8.2 兩節）、DISTRICTS（1.2.1「搭車」改成交通線的兩張表、多 22 行）。`ref` 是「文件:行號」，DISTRICTS 的八個區標題後移 22 行，FACTIONS 的段也後移。`lore_build.py` 讀既有的 `out/lore.todo.json`／骨架，所以這次的輸出和 prose.json 那一版一致，但**現在重跑 `lore.py` 會讓 prose.json 的 ref 對不上**。`lore_entry.unresolved.json` 有一筆 `docs-changed` 列出差異的文件。這是 P7。
- **U2　現有 6 個測試失敗**（加我的測試之前就是這 6 個）：`test_lore.test_three_entries_verbatim`（寫死 `DISTRICTS:250`，已後移）、`test_slice_a` 的 `CoverageSliceATest`、`FactionsTest`×2、`FacilityTest.test_sites_16`、`PrOpponentTest.test_partial_only`（FACTIONS 加了欄、SITES／DISTRICTS 改了）。都是設計書改了而測試寫死「目前的現況」，不是轉換器或這張單的問題。
- **U3　`new:transit`（公共交通）依 DISTRICTS 1.2.1 舊的散文寫的**，那一節現在是 `transit_line` 的欄位表；散文裡的世界描述（地鐵、輕軌、巴士、渡輪的樣子）是否還對，要等文件定了再核。
- **U4　FACTIONS 現在有市警 8.1、鎮溺隊 8.2 的介紹節**（上一張單的建議被採用了）。文件穩定後 `new:faction_police`、`new:faction_suppress` 可以改由 `lore.py` 從文件出，id 不變（`lore_fac_police`、`lore_fac_suppress`）。

## 八、要使用者決定的

- **P1　人物「認識的人」只放關係欄，不放「一句話」欄。**
  前因：K1 說「拆成各人物條目末一句」。關係欄很短（「老鄰居」「債戶與銀行」），一句話欄每列一句，部分涉及秘密（例：「約拿是回收員，夢露是他的誘餌」）。
  選項：(a) 只放關係欄（現在，79 位人物＋6 個流竄 AI 共約 3,500 字）；(b) 兩欄都放（約再多 13,000 字，平均每位人物 +150 字，會更常擠掉關鍵字組）；(c) 關係欄＋只放「一句話」不涉及秘密的列（要逐列判斷，等於審核，不建議）。
  建議：(a)。要 (b) 只改 `relation_tail`。
- **P2　內海的「各層」條目。**
  前因：K5 (c) 要總述＋各層 `layer`；引擎的 `layer` 只有 `net`（網內）、`meat`（現實），沒有「大街、樂園島、暗礁、企業環礁」這樣的層 id。
  選項：(a) 只出總述（現在）；(b) 把四塊各拆成 `layer: net` 的條目（在網內時四條一起送，沒有分區的效果，只是把一條拆成四條）；(c) 請架構師讓 `lore_entry` 能指到 `net_region`（或內海子網）的 id，再按區拆。
  建議：(a)，等 (c) 有決定再拆；總述已經涵蓋四塊的名字與樣子。
- **P3　用語規定的共用文風區塊怎麼接。**
  前因：K2 要放共用文風區塊。引擎沒有世界包內容種類能放；`blocks.json` 的 `city` 已有節錄版（上限 1,500 字，已幾乎滿）；完整版 860 字放不進。
  選項：(a) 維持 `city` 的節錄版，`lore.style_block.json` 只當對照（現在）；(b) 請架構師在 `blocks.json` 加 `style` 區塊並在任務頁的 system 清單加 `shared:style`（PROMPTS 6.1），內容用 `lore.style_block.json`；(c) 把 `city` 節錄版換成完整版（會超過 1,500，檢查警告）。
  建議：(b)（小單，屬架構師）；急的話先 (a)。
- **P4　（已照 K8 做完，只問一件事）勢力關係三條裡「主從」那一行放企業與街頭。**
  前因：原文「二十九個勢力、主從」那一行同時講企業與街頭，市警與鎮溺隊那行也跨兩邊，沒有哪一條天然屬於它們。選項：(a) 放企業與街頭（現在）；(b) 另出第四條「勢力關係：總說」；(c) 每條各帶一份導言。建議：(a)。
- **P5　預算與排序。**
  前因：關鍵字組 5,000 字大約放 3～4 位人物；本批沒設 `order`（預設 100，同分按命中次數與 uid）。選項：(a) 先不動，等實際遊玩看哪些條目被擠掉；(b) 現在替條目排優先（例：區的熟人、夥伴、勢力在前，傳聞、文化在後）；(c) 調高預設的 `LORE_BUDGET`／關鍵字組（玩家可調，PROMPTS 9.6）。建議：(a)，遊玩回饋再收進修正批。
- **P6　太容易誤中的 key（文件代理選的，J6 (a)）。**
  `ai_kinds` 的 key「AI」：比對前轉小寫，任何含 `ai` 的英文單字（例：`wait`、`maid`）都會命中，一條 1,443 字的條目因此常被送出。其他單字或常用詞：`牆外`、`妖精`（粉牆條）、`內海`（總述與傳聞各一）、`海鷗`／`白標`（人物與行規共用，K7）。選項：(a) 不動；(b) 把 `ai_kinds` 的「AI」拿掉（槍靈、機娘、遺魂、印記、殘響四個詞留著）；(c) 逐條審。建議：(b)；其他照 K7 不動。
- **P7　設計書還在動，prose.json 的 ref 要不要現在對回去。**
  前因：見第七節 U1。選項：(a) 等文件代理改完 DISTRICTS、FACTIONS，再派一張小單（IMP-5d）：重跑 `lore.py`、把 prose.json 的 `ref`／`from` 依標題對回新行號、核 `new:transit` 與市警／鎮溺隊的條目、重出本批；(b) 現在不管，之後要重跑時再處理。建議：(a)。
- **P8　吉祥物的 id。** J1 的規則是「勢力 `lore_fac_<勢力 id>`」，吉祥物不是勢力（沒有 faction id）。暫用 `lore_fac_mascot`；要改成 `lore_cul_…` 或別的前綴，改 `assign_ids` 一處。建議：不動。
