# M7-context-features（M7-context-design 的第二張；總指揮 2026-12-05）

- 交給：cpp-feature（sonnet）
- 目標：人、區、街區、設施、要地、網內的區登記描述（`k.prompts.desc`）並收新的描述欄位；世界書照新的排序、短版、開關、`keep` 與預算回答；AI 工坊（`engine/src/studio`）的預覽、檢查、用量、表單跟上。
- 規格出處：dev/adr/0036 第二、三、六節；docs/systems/DATA.md 1.4 節；docs/systems/PROMPTS.md 2.2、2.11、3.2（`place_desc`、`person_desc`、`faction_desc` 三列）、3.5 節、9.2、9.3、9.6 節；dev/work/M7-context-core.md（介面）。
- 先決：**M7-context-core 做完**（`k.prompts.desc`、`DescribeDef`、`descFieldProblems`、`gateHolds`、`LoreQuery` 的 `off`／`form`／`keep`、`ComposedPrompt.scene`／`layers`、`AttemptLog.layers`）。開工前讀 core 的回報裡的「介面清單」，型別以實際的程式為準。
- 建議的不變式號碼：2220～2229。

## 可以改的路徑

- `engine/src/features/npcs/`、`engine/src/features/world/`、`engine/src/features/sites/`、`engine/src/features/netrun/`、`engine/src/features/lore/`
- `engine/src/studio/prompts/`（`preview.ts`、`check.ts`、`usage.ts`、`lore.ts`）、`engine/src/studio/schema/form.ts`
- `engine/tests/pending/M7-context-features.test.ts`（新）、做完後搬去的 `engine/tests/features/`；因為這張的行為改變而要跟著改的既有測試（回報裡逐條列）
- `dev/invariants.md`（新的一節「M7-context-features」）

## 可以用的介面

- `k.prompts.desc.define(def: DescribeDef)`（`engine/src/core/action/describe.ts`）；`descFieldProblems`、`secretProblems`、`knowsProblems`、`NPC_DESC_FIELDS`（`engine/src/core/content/desc.ts`）；`gateHolds`（`engine/src/core/rules/reveal.ts`）。
- npcs 自己的：`npcOf`（`model.ts`）、`npcDescOf`（`desc.ts`）、flavor 存的地方（`ai.ts` 的 `FLAVOR_FORM`；flavor 交的 `appearance`、`personality`、`background`、`job`、`quirk`、`hook`）。
- 世界書：`features/lore/answer.ts`、`model.ts`（`CAPS`、`readTaskLore`、`applyOverrides`）。
- 用量：`AttemptLog.layers`（`engine/src/shell/ai/tasks.ts`）、`UsageRecord`（`engine/src/studio/prompts/usage.ts`）。

## 不可以做的事

- 不改 `engine/src/core`、`engine/src/shell`、`engine/data`、`ui/`。少了介面就停下來回報，不自己加。
- 功能之間不互相 import：人的勢力、要地的擁有者都用自己的資料回答 `links`，外殼負責接起來。
- 不登記配方的 `faction` 資料種類（PROMPTS 3.2：之後由管勢力好感的功能登記，只放名字與數字；這張不做）。
- 不篩選、不改寫描述與世界書的字。`note` 永遠不送；`adult_notes` 只在成人路由送（標 `adult` 交給外殼）。

## 範圍

### 1. npcs：人的描述

- 登記 `{ kind: 'npc', role: 'person', rank: 20, fields: NPC_DESC_FIELDS }`（含 `secret` 與 `knows` 兩個 special 欄位，見下）。
- `read(state, actorId, q)`：
  - 固定 NPC（內容裡有這一筆 `npc`）：`appearance`、`outfit`、`personality` 用 `npcDescOf`（`npc_desc` 改過的照改過的），其餘欄位讀內容。`personality` 是空的時改送 `persona.attrs` 一行（「屬性：……」，放在 `personality` 那一欄）。`secret` 有寫而且 `gateHolds(state, secret.gate)` 時，這一欄的字是 `secret.text`；沒達到時這一欄不存在（AI 看不到）。`knows` 有寫時這一欄是「名字（關係）、名字（關係）」（名字讀內容的 `npc.name`，找不到的那一筆略過）。兩欄都照 `NPC_DESC_FIELDS` 的順序排、照配方的 `fields` 勾不勾。
  - 生成的人（`gen_`）：讀 flavor，對到欄位：`appearance`→`appearance`、`personality`→`personality`、`background`→`background`、`job`→`work`、`quirk`→`lines`（一句）、`hook`→`hook`。沒有 flavor 時，`appearance` 一欄由 `persona` 與身體的外觀組一行（照現在 `people.ts` 的寫法）。
  - 不是 npcs 管的人回 `null`。
- `links(state, actorId)`：這個人的勢力 `[{ kind: 'faction', id }]`；沒有就是空陣列。
- validate：`npc` 是核心的種類，核心已經接了 `descFieldProblems`；這裡不重複。npcs 自己的檢查（`ready` 階段）多一條：`knows` 指到的 npc 存在。

### 2. world、sites、netrun：地點的描述

| 功能 | kind | rank | 欄位（照 DATA 1.4） | `here` | `links` |
|---|---|---|---|---|---|
| world | `district` | 10 | `summary`、`look`、`rulers`、`customs`、`street`、`landmarks` | `[location.district]` | `district.factions` 的順序 |
| world | `block` | 20 | `look` | `[location.block]` | 無 |
| sites | `site` | 30 | `summary`、`look` | 主角在要地裡時那一個要地 | 要地的擁有者 |
| world | `facility_type` | 40 | `desc`（已有，照舊） | 主角站的設施的種類 | 無 |
| netrun | `net_region` | 50 | `look` | 在網內時所在的區 | 無 |

- 每一個 kind 的 validate 接 `descFieldProblems(entry, 那個 kind 的欄位)`；欄位常數放在各功能自己的 `model.ts`，數字照 DATA 1.4 節。
- `read` 的 `name` 用內容的 `name`。`here` 沒有就回空陣列（例：不在要地裡）。

### 3. lore：世界書

- **排序**：常駐、依區依層、關鍵字三組都照 `order` 再照 uid（關鍵字不再先照命中次數）。`answer.ts` 檔頭的說明跟著改。
- **預算**：`CAPS` 改成 `{ constant: 2000, region: 1000, keyword: 3000, adult: 2000 }`（PROMPTS 9.6，暫定）。
- **開關**：`q.off` 時每一條都回 `idle`（預覽才會問）。
- **短版**：`extensions.cpp.brief`（字串，建議 150、上限 300）；變體也可以有 `brief`。`q.form === 'brief'` 時：先套變體（9.5），生效的變體有 `brief` 用它，否則用條目的 `brief`，都沒有就送全文。預算照實際送的字算。`model.ts` 的檢查收 `brief`。
- **黏著**：`q.keep` 裡的條目過了 1～6 步（任務、停用、方式、篩選、揭露、成人）就算 `triggered`，不看這一次有沒有命中；在自己那一組的預算裡排在最前面（照 `keep` 的順序），之後才是這一次新命中的。
- **揭露**：改用核心的 `gateHolds`；`flagHolds` 留著當轉接（變體還在用），行為不變。

### 4. studio：AI 工坊的純函式

- `preview.ts`：
  - `PROMPT_BUDGETS` 改成新的數字。
  - 預覽的列多 `layer`（system、adult、tail、scene、request）與 `scene`（`kept`、`new`）；整份多 `sceneRebuilt`。
  - 分組：`worldbook` 換成 `scene`（「場景層」），場景層的塊照 kind 標「地點」「勢力」「人」「世界書」。
  - 每一個快取斷點標第幾個（①②、場景）。
  - 世界書每一條的狀態照舊，開關關著時整組標「這個任務的世界書關著」。
- `lore.ts`：`TaskLoreView` 多 `on`、`onFrom`（寫在提示詞組、預設資料，或都沒寫）、`form`；`budget` 用新的 `LORE_BUDGET`。
- `check.ts`：
  - 多一條警告 `volatile_in_rules`：任務規則的段落（預設資料或提示詞組的差異）用了每次不同的變數。訊息照現在 `volatile_in_pre` 的口吻，建議改用預設資料的 `volatile`。
  - 多一條警告 `scene_fields_unknown`：提示詞組的配方勾了沒登記的欄位。
- `usage.ts`：
  - `UsageRecord.layers` 照 `AttemptLog.layers` 存。
  - `layerHits(record)`：把整份的輸入 token（`input + cacheRead + cacheWrite`）照每一層的字數比例分給每一層；`cacheRead` 從第一層往後蓋，回每一層的命中比例（0～1）。
  - 彙整的每個任務多「每局」（system＋adult＋tail）、「場景」、「每次」三個命中率（照 token 加權的平均）。
  - 沒有 `layers` 的舊紀錄不算進這三欄。
  - `UsageHint.code` 多 `low_system_hit` 與 `low_scene_hit`（門檻照 `CACHE_HINT_RATE`、`CACHE_HINT_MIN_REQUESTS`）：每局偏低時「system 在請求之間變了（看是不是用了每次不同的變數）」；場景偏低時「場景常常重排（場景層太長，或換場景太頻繁）」（PROMPTS 2.11）。只看有標場景斷點的任務的場景欄。
- `schema/form.ts`：`FormField` 多 `desc?: true`、`suggest?: number`、`maxLength?: number`（list 是 `maxItems` 與每一句的 `maxLength`），從欄位表讀。`FormModel` 多一個「描述（給 AI 看的）」的分組資訊：描述欄位照欄位表的順序列在一組，其餘照舊。

## 驗收測試

測試沒有寫成檔（這次派工限定只做設計）。做的代理先照下面的清單寫 `engine/tests/pending/M7-context-features.test.ts`，確認照預期失敗再實作。用 testkit 的狀態工廠，自己寫假的內容（不依賴 `engine/data`）。

1. **npc 的描述**：固定 NPC 有 `personality` 時不出現屬性；`personality` 空的時出現「屬性：」；`npc_desc` 改過 `outfit` 之後送改過的；`note` 永遠不在；`adult_notes` 標 adult。（2220）
2. **秘密**：`gate` 沒達到時沒有「秘密」那一欄；設了旗標之後有；`gateHolds` 用的是沉溺的下限。（2221）
3. **認識的人**：`knows` 組成最後一行；指到不存在的 npc 時那一筆略過，`ready` 檢查回錯。（2222）
4. **生成的人**：有 flavor 時 `job` 對到 `work`、`quirk` 對到 `lines`；沒有 flavor 時有一行外觀；不是 npcs 的人回 null。（2223）
5. **地點**：在要地裡時 `here` 的順序是區、街區、要地、設施；在網內時有網內的區；要地的 `links` 是擁有者；區的 `links` 照 `district.factions` 的順序。（2224）
6. **欄位的格式與硬上限（W10）**：`district.look`、`site.summary` 等描述欄位超過建議與上限（401 字、101 字）照收；4,001 字或格式不對（不是字串）只拿掉那一欄（`validateEntries` 回帶 `field` 的問題）、不丟整筆；任何字詞都不回錯。（2225）
7. **世界書的排序與預算**：兩條關鍵字條目、命中次數多的 `order` 大：送的順序照 `order`；關鍵字組超過 3,000 字的那一條與之後的是 `over_budget`。（2226）
8. **短版、開關、黏著**：`form: 'brief'` 時有 `brief` 的送短版、沒有的送全文，變體的 `brief` 優先；`off` 時每一條 `idle`；`keep` 裡的條目這一次沒命中仍是 `triggered` 而且排在前面；被篩選關掉的題材即使在 `keep` 也是 `filtered`。（2227）
9. **工坊**：預覽的列有 `layer` 與 `scene`；`volatile_in_rules` 在 execution 用了 `{{buzz}}` 時出現；`layerHits` 在 cacheRead 等於前兩層的 token 時，前兩層是 1、場景是 0。（2228）
10. **表單**：欄位表標了 `desc` 的欄位在 `FormField` 有 `desc`、`suggest`、`maxLength`，而且在描述的分組裡；**一致性**：每一個登記的描述（不含 `pc`），欄位表標 `desc` 的欄位 id、`maxLength`、`suggest` 和 `DescribeDef.fields` 一樣（這一條要等 M7-context-data 的欄位表，先用假的欄位表測函式，真的比對寫在 M7-context-data 的測試裡）。（2229）

## 完成時回報

- 改了哪些檔、新的不變式號碼；測試結果（自己的新測試、`npx tsc --noEmit`、`npx vitest run tests/features tests/studio`）；跟著改的既有測試逐條列出。
- 每一個描述的欄位清單與上限（給 M7-context-data 對欄位表）。
- 遇到的規格問題：例如某種地點找不到「主角現在在哪」的資料、flavor 的欄位對不上。

---

## 完成回報（cpp-feature；2026-12-05）

### 改了哪些檔

- npcs：`engine/src/features/npcs/describe.ts`（新；登記 `npc` 描述）、`index.ts`、`model.ts`（`npcsProblems` 多查 `knows` 指到的 npc 存在）。
- world：`features/world/describe.ts`（新；district、block、facility_type）、`model.ts`（`DISTRICT_DESC_FIELDS`、`BLOCK_DESC_FIELDS`、`FACILITY_TYPE_DESC_FIELDS`）、`index.ts`（三個種類接 `fieldProblems`）。
- sites：`features/sites/describe.ts`（新）、`model.ts`（`SITE_DESC_FIELDS`）、`index.ts`。
- netrun：`features/netrun/describe.ts`（新）、`model.ts`（`NET_REGION_DESC_FIELDS`）、`index.ts`。
- lore：`model.ts`（`CAPS`、`brief`、`entryProblems`、`readEntry`）、`answer.ts`（只照 order 再 uid、`off`、`brief`、`keep`、`gateHolds`；`flagHolds` 留當轉接）、`index.ts`。
- studio：`prompts/preview.ts`、`lore.ts`、`ctx.ts`、`check.ts`、`usage.ts`、`index.ts`；`schema/types.ts`、`form.ts`、`index.ts`。
- 測試：`engine/tests/features/M7-context-features.test.ts`（新，41 條，不變式 2220～2229）；`dev/invariants.md`（新的一節「M7-context-features」；1457 的數字跟著改）。

### 測試結果

- 自己的新測試 41 條全過；`npx tsc --noEmit` 乾淨；`python3 tools/docs/check.py` 0 個問題。
- `tests/core/layers.test.ts`、`tests/studio`、lore 兩份、`tests/shell/M7-context-core.test.ts`、`tests/core/M7-context-core.test.ts`、M2-world、M6-sites、M6-npc-rel、M3-netrun：19 個檔、578 條全過。
- npc、world、site、netrun、ai-wiring 相關的 23 個檔：715 過、91 敗（見 CF1，全在 M2-npc-life 與 M6-npc-life，不是這張的改動）。

### 跟著改的既有測試

- `M7-lore.test.ts`、`M7-lore-more.test.ts`：預算的數字（常駐 2,000、依區依層 1,000、關鍵字 3,000）與排序（關鍵字不再先看命中次數）。
- `tests/studio/M7-studio-prompts.test.ts`：預算數字、場景斷點也編號（①②、場景）；1462 的 `check` 暫時濾掉預設資料 sink 任務的 `volatile_in_rules`（`{{sink_kinds}}`、`{{sink_range}}`），等 M7-context-data 把它們列進 sink 的 `volatile` 後拿掉那個濾網（W11）。

### 每個描述的欄位與上限（建議／上限；給 M7-context-data 對欄位表）

- npc（`NPC_DESC_FIELDS`，核心的）：appearance 150/400、outfit 80/200、personality 120/300、background 100/300、work 80/200、wants 60/150、fears 60/150、leanings 80/200、hook 80/200、lines 每句 40/80（句數 4/6）、pitch 80/200、adult_notes 120/300（adult）、secret 120/300（special）、knows 每筆關係 40/40（筆數 8/8，special）。
- district：summary 40/100、look 150/400、rulers 80/200、customs 100/300、street 100/300、landmarks 100/300。
- block：look 100/300。
- site：summary 40/100、look 120/300。
- facility_type：desc 80/200（工單沒給數字，我估的，請 M7-context-data 對 DATA 1.4 確認）。
- net_region：look 120/300。
- 硬上限照 W10：載入只擋格式與 4,000 字，而且只丟那一欄；表單的 `maxLength` 填上面的上限、`suggest` 填建議。

### 規格問題與建議（CF）

- **CF1**：M2-npc-life（53 條）與 M6-npc-life（38 條）共 91 條失敗：夾具的 `faction` 寫 `rivals: ['f_y']`（陣列，生活規則用的結構化欄位），和核心 `FACTION_DESC_FIELDS` 的 `rivals`（仇家與生意，字串）撞名，核心 `faction` 的 `fieldProblems` 回「rivals 要是字串」。不是這張改的。建議：由核心／M7-context-data 把描述欄位改名（例 `rival_notes`），或讓 `rivals` 兩種形狀都收。
- **CF2**：工單第 6 項（401 字回錯）與 W10 衝突。照 W10 實作與測試（4,001 字只丟那一欄、401 字收）。建議工單的測試描述改成 W10 的寫法。
- **CF3**：預設資料 sink 任務的規則段落用了 `{{sink_kinds}}`、`{{sink_range}}`，被新的 `volatile_in_rules` 抓到（現在由測試濾掉）。建議 M7-context-data 把這兩個列進 sink 的 `volatile`（W11），之後拿掉測試的濾網。
- **CF4**：`docs/systems/PROMPTS.md` 9.6 節的預算表還寫「待實作」（常駐 3,500 → 2,000、關鍵字 5,000 → 3,000、只照 order 再 uid）。程式已照新的做，建議文件階段把「待實作」標記拿掉。
- **CF5**：要地的 `here` 以「活動 site（`run.kind === 'site'`）」判斷；`state.location` 在要地裡不動（W95），所以區與街區的描述照樣在場景層。這是工單「找不到主角現在在哪」的答案，不需要新介面。任務區域（`area`）不算要地描述。
- **CF6**：netrun 內建的區（沒有對應的內容）沒有描述欄位，`read` 回 null，`here` 仍會回那個區 id（場景層讀不到就略過）。建議外殼確認讀到 null 時略過，不要報錯。

## 總指揮審定 CF1～CF6（2026-12-05）
- CF1：描述欄位改名 `rival_notes`（不讓 `rivals` 收兩種形狀），本單代理接著改，讓 M2／M6-npc-life 恢復全過。
- CF2：照 W10，工單描述改成 W10 寫法。
- CF3、CF4：交 M7-context-data。
- CF5：認可。
- CF6：照建議，外殼讀到 null 略過；本單代理接著改。
