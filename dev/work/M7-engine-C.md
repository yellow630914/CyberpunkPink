# M7-engine-C（委託的連動與階段：`stage` 觸發點的 `where.stage`／`where.last`、事件效果 `commission_link`、詞條與連動共用的「輿論開場一列」；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末）
- 目標：委託副本內的事件讀得到第幾階段與最後一個階段、給得了連動與「這一趟」的輿論加減；委託詞條的 `effect.opinion` 生效，輿論面的七個詞條拿掉「待工單 C」改成正式寫法。
- 來由：`dev/work/AUDIT-events.md` 的 AUD-E9（25 件）、AUD-E13（67 件）；`dev/work/M7-engine-followups-5.md` 的 GQ6 (a)、AM3。
- 收束（dev/project.md）：只做上列；寫不出來的用近似，不刪。DOC-opinion-mods 刪掉的詞條效果只列近似的建議（第 8 節），不實作。
- 規格出處：EVENTS 2.4 節（效果表）、3.1 節（觸發點表的 `stage`）、4.4 節（委託副本內）；COMMISSIONS 第 4、5 節（代勞、減壓、開路）；OPINION 4.5 節（開場在開戰前結算）；DATA 9.1 節（`opinion_setup.from_links`）、9.1b 節（詞條的效果）；COMMISSION_TEMPLATES「詞條」四、輿論面；新的 dev/adr/0044。
- 可以改的路徑：
  `engine/src/core/content/opinionOpen.ts`（新）、`engine/src/core/content/index.ts`（加一行 export）；
  `engine/src/features/commission/{model,run,index}.ts`、`engine/src/features/commission/link.ts`（新）；
  `engine/src/features/fixer/{gen,opinion}.ts`；
  `engine/src/features/opinion/{faceopen,start,foe,ai,hooks,model,index}.ts`（`index.ts`、`run.ts`、`desk.ts` 另有工單在改：只加不動別人的行）；
  `engine/data/schemas/{commission,commission_type,commission_modifier}.json`、`engine/data/schemas/params/effect/commission_link.json`（新）、`engine/data/schemas/params/index.ts`（加一行）；
  `engine/tests/**`；`docs/systems/{EVENTS,COMMISSIONS,DATA}.md`、`docs/content/COMMISSION_TEMPLATES.md`；`dev/**`、`docs/log/DECISIONS.md`。
  （做的時候多改了 `engine/src/features/quest/convert.ts` 一個字：效果陣列寫法表的 `link` → `commission_link`；見第 9 節。）
- 可以用的介面：效果登錄表 `k.effects.register`（`engine/src/core/rules/effects.ts`）；`readRun`、`runChange`、`stagesOf`、`effectsFor`（`engine/src/features/commission/model.ts`）；導演的 `matchesWhere`（`engine/src/features/director/model.ts`，只讀）。
- 不可以做的事：改 `ui/`、`tools/import/`；寫舊存檔的遷移；commit、stash、開 PR；動 M7-perk-stats、M7-DD3、工單 D 改到的行。
- 驗收測試：`engine/tests/features/M7-engine-C.test.ts`（不變式 2410～2425；2405～2409 留給同時進行的工單）。
- 只跑：這個測試檔、`tests/features/M7-engine-followups-5.test.ts`、`M2-commission-run`、`M2-commission-aux`、`M5-commission-opinion`、`M5-opinion-face`、`M5-fixer-opinion`、`M2-commission-gen`、`M3-commission-net`、`M7-engine-followups-4`、`tests/data/schemas.test.ts`、`tests/data/M7-data-params.test.ts`、分層檢查；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. E9：`stage` 觸發點的 `where` 多兩個鍵

`commission/run.ts` 的 `stageWhere` 回傳 `{ kind, face, faction, stage, last, tags? }`：

| 鍵 | 意思 |
|---|---|
| `stage` | 第幾階段（1 起算，數字） |
| `last` | 這是不是最後一個階段（`true`／`false`） |

- 用到 `stageWhere` 的四處一起帶：選面那一份的觸發點 `stage`、壓力條那一份的 `pressure`、內海面 `setup.where`、輿論面 `setup.where`。
- 導演的 `matchesWhere` 不用改：數字與布林換成字串比，陣列是任一個。事件寫 `where: { stage: [2, 3, 4] }`（第二階段以後）、`where: { last: true }`、`where: { stage: [1, 2] }`。

## 2. 共用的格式：「輿論開場的一列」（核心 `core/content/opinionOpen.ts`）

寫這一列的有四處：委託的 `opinion_setup.from_links`（拿到那個連動才算）、模板的 `opinion.from_links`、詞條的 `effect.opinion`（生成時寫進副本的 `mod_fx[].opinion`）、事件效果 `commission_link` 的 `opinion`。四處各自在功能裡，所以格式與檢查放在核心（照 `core/content/fx.ts` 的先例），三個功能都讀它。

| 鍵 | 範圍 | 意思 |
|---|---|---|
| `voice` | −10～10 | 你的開場聲量 |
| `wind` | −5～5 | 開場風向（正的偏你） |
| `cells` | 格子 id 的陣列 | 你開場就佔著（沒人的才佔） |
| `add_card` | 牌的 id | 牌庫多一張 |
| `opponent_pr_first_round` | −6～6 | 對手第一回合的公關點加減（正的是多） |
| `strength` | −2～2 | **新**：對手強度加減（加完夾在 1～3） |
| `opponent_pr_per_round` | −3～3 | **新**：對手每回合的公關點加減（正的是多；加完每回合最少 1） |
| `opponent_voice` | −10～10 | **新**：對手的開場聲量 |
| `opponent_cells` | 格子 id 的陣列 | **新**：對手開場就佔著（沒人的才佔；排在前面的你的格子先佔） |
| `opponent_cost` | `{ 行動 id: 0～10 }` | **新**：對手那一種行動花幾點（蓋掉行動表與招牌的；例：`{ "lawyer": 1 }`） |

- 至少寫一個鍵；不認得的鍵擋下（`from_links` 另收 `link`，副本的 `from_links` 再收 `stage`）。
- 格子 id 收九格與 `murmur`（`whisper` 的別名）；行動 id 收 `ACTION_IDS`（15 種）。核心的兩張表與 opinion 的 `CELLS`、`ACTION_IDS` 一樣（測試比對）。
- 舊的 `from_links` 只收五個鍵、數字不限範圍；現在四處同一套（範圍見表；現有資料都在範圍內）。

## 3. GQ6 (a)、AM3：詞條的 `effect.opinion`

- fixer：`ModParts` 多 `opinion`（一列，格式見第 2 節）。**寫 `opinion` 的那一筆只能有 `opinion`**（別的鍵寫進 `also`）：作用的面不同，放在同一筆會挑錯階段。
- 放在哪個階段：`stage` 沒寫 → 每個階段（只有輿論面讀，沒有輿論面的委託沒有效果）；`pick`、`decisive` → 要那個階段有輿論面（`faceNeeded` 回 `opinion`），放不下照舊不用這個詞條。
- 生成時照舊寫進副本的 `mod_fx`：`{ id, stage?, opinion }`。commission 的 `MOD_FX_KEYS` 與 `modFxProblems` 收 `opinion`。
- 副本：`effectsFor(run, n).opinion` 收那一段生效的詞條列（`[{ mod, …一列 }]`；不記進 `from`：選了現實面時它不生效）。開輿論面時放進 `setup.opinion.mods`。
- opinion：開場表多一種來源 `mod`（排在 `from_links` 之後、分支的 `open` 之前），那一句寫「委託的狀況：…」。

## 4. 輿論戰怎麼讀新鍵（opinion）

| 鍵 | 開場表的一項（`FaceOpenItem`） | 交給開戰的（`OpOpen`／`OpinionSetup`） | 生效 |
|---|---|---|---|
| `strength` | `strength` | `OpinionSetup.strength_mod`（每一項加總） | `skeleton`：強度照舊算完再加，夾在 1～3 |
| `opponent_pr_per_round` | `foe_pr_round`（**正的是對手少**，同 `foe_pr_first`） | `OpOpen.foe_pr_round` | 開戰時寫進 `foe_state.pr_round`（正的是對手多）；`prPoints` ＝ max(0, max(1, 強度×2＋難度＋`pr_round`)＋`pr_mod`)：第一回合的照舊可以扣到 0，每回合的最少留 1 |
| `opponent_voice` | `foe_voice` | `OpOpen.foe_voice` | 開場對手聲量加減（夾在 0～上限） |
| `opponent_cells` | `foe_cells` | `OpOpen.foe_cells` | 開場那一格沒人才給對手；和你的格子同一個迴圈，照開場表的順序 |
| `opponent_cost` | `foe_cost` | `OpOpen.foe_cost` | 開戰時併進 `foe_state.cost`（後面的蓋前面的）；對手回合、AI 的合法行動、`foePreview` 都照 `actionCost` ＝ `foe_state.cost` → 招牌的 `cost` → 行動表 |

- `foe_state.pr_round`、`foe_state.cost` 在開場表的迴圈之前先掃，「輿論戰開始」那一句的「每回合 N 點」已經算進去。
- `openProblems`（技能的 `opinion.open` 回答）多驗 `foe_pr_round`（−3～3）、`foe_voice`（−10～10）、`foe_cells`、`foe_cost`；`warProblems` 驗 `foe_state.pr_round`、`foe_state.cost`。
- `faceStartPreview().total` 多 `strength`、`foe_pr_round`、`foe_voice`、`foe_cells`、`foe_cost`。

## 5. E13：事件效果 `commission_link`

```json
["commission_link", { "link": "ease" }]
["commission_link", { "link": "open", "stage": "last" }]
["commission_link", { "link": "lk_tw_keycard" }]
["commission_link", { "opinion": { "voice": 2 } }]
["commission_link", { "opinion": { "wind": -1 }, "stage": "last", "name": "對方先定了調" }]
```

| 欄位 | 意思 |
|---|---|
| `link` | `skip`（代勞）、`ease`（減壓）、`open`（開路），或這件委託的連動 id |
| `opinion` | 一列輿論的開場加減（第 2 節） |
| `stage?` | `next`（預設：後面最近的）或 `last`（最後一個階段）；只和種類、`opinion` 一起寫 |
| `name?` | 新做出來的連動的名字（種類沒有現成的、`opinion`）；沒寫用預設 |

`link` 與 `opinion` 只寫一個。只在委託副本裡（`state.ext.commission` 有、還沒做完）；不在副本裡整筆拿掉並提醒。

**寫種類**：從副本的 `links` 挑一個這一種、還沒拿到、不是結果連動（`op_*`）、而且對得上的：

- 一個連動作用在哪幾個階段：寫了 `effect.stage` 就是它；不然是「有分支要它（`need.link`）的階段」「面寫了 `locked_by` 它的階段」「`opinion_setup.from_links` 寫了它 → 有輿論面的階段」，有效果（`effect` 有別的鍵）再加「下一個階段」。
- `next`：作用的階段在這一段之後；`last`：作用在最後一個階段。挑作用得最早的，一樣早照 id 排。
- 挑不到：做一個新的連動寫進這一趟的副本（`run.def.links`）：id `ev_<種類>_s<階段>`、名字照 `name` 或「事件給的代勞／減壓／開路」、效果照下表、`effect.stage` 是那個階段（`next` 是下一段、`last` 是最後一段）。

| 種類 | 新做的連動的效果（近似 COMMISSIONS 第 4 節那一列） |
|---|---|
| `skip` 代勞 | `skip_explore`（不必探索，直接到遭遇；內海面同樣讀 `skip`） |
| `ease` 減壓 | `foes_minus: 1`、`trace_half` |
| `open` 開路 | `gate_open`、`alert_start: −10`（加不出分支，用「閘門不用破解」與「警戒起始 −10」近似） |

- 拿不到：已經是最後一個階段（`next` 與 `last` 都沒有後面了）、那個新連動已經拿過（同一段同一種只給一次），整筆拿掉並提醒。

**寫 id**：副本的 `links` 要有它、還沒拿到；不看階段（作者知道它作用在哪）。

**寫 `opinion`**：要有 `opinion_setup`、後面還有輿論戰：

- 作用的那一場：「開場」講的是這一場還沒開打的輿論戰，所以這一段有輿論面、還在選面（或選了輿論面、還沒選分支）也算；`next` 是最近的一場、`last` 要最後一個階段有輿論面。
- 做一個連動 `ev_op_<n>`（`n` 從 1 起；種類：有幫你的鍵是 `ease`，否則 `trouble`；名字照 `name` 或「事件給的輿論加成」／「事件留下的輿論麻煩」；`effect: { stage }`），並在這一趟的 `opinion_setup.from_links` 加一列 `{ link, stage, …一列 }`。
- 副本的 `from_links` 收 `stage`（**新**）：寫了的那一列只在那個階段的輿論面算。開輿論面時 commission 把別的階段的那幾列拿掉、把 `stage` 刪掉再交給 opinion。

共通：

- 拿到的連動照一般的連動進 `run.links`（`{ id, from: 這一段, face: 這一面（還沒選面時是主面） }`），委託的畫面、評價（拿到幾個連動）都看得到。
- 夾值：AI 生成的與要夾的玩家只能寫種類（id 與 `opinion` 整筆拿掉）；一件事最多一筆（`budget` 組 `commission_link`）。內建的照寫的。
- 白話：「拿到連動「門禁卡」（對第 3 階段）」「拿到連動「事件給的輿論加成」（第 3 階段的輿論戰開場）」；不露 id。
- 參數表 `engine/data/schemas/params/effect/commission_link.json`。

## 6. 文件

- EVENTS：2.4 節的 `link` 那一列改成 `commission_link`（寫法、近似的表、夾值）；3.1 節 `stage` 那一列寫 `where` 的鍵（含新的 `stage`、`last`）；4.4 節加一句。
- COMMISSIONS 第 5 節：事件也給連動（挑現成的、沒有就做一個近似的）。
- DATA 9.1：`from_links` 的鍵改成「一列」的十個鍵加 `link`、副本的另收 `stage`；刪掉「引擎還沒接」那一句。9.1b：詞條的 `opinion`（一筆只寫它）。
- COMMISSION_TEMPLATES：1349 那一段改寫；輿論面七個詞條拿掉「待工單 C」、近似改成正式的鍵；1243 的 `opponent_strength` 改 `strength`。

## 7. 不變式（2410～2425）

| # | 不變式 |
|---|---|
| 2410 | `stage` 與 `pressure` 觸發點、內海與輿論面的 `setup.where` 有 `stage`（第幾階段）與 `last`（是不是最後一個）；導演照它篩：`{ stage: [2, 3] }`、`{ last: true }` |
| 2411 | 核心 `opinionOpenProblems`：十個鍵、範圍、格子與行動 id、不認得的鍵、至少一個鍵；`OPINION_CELL_IDS`、`OPINION_ACTION_IDS` 和 opinion 的 `CELLS`、`ACTION_IDS` 一樣 |
| 2412 | 四處收同一列：副本的 `from_links`（另收 `link`、`stage`）、模板的 `from_links`（另收 `link`）、詞條的 `effect.opinion`、副本的 `mod_fx[].opinion`；詞條寫 `opinion` 的那一筆只能有它 |
| 2413 | 生成：`effect.opinion` 寫進 `mod_fx`；`decisive`、`pick` 落在有輿論面的階段，沒寫 `stage` 的不寫 `stage` |
| 2414 | 開輿論面時 `setup.opinion.mods` 是這一段生效的詞條列；`effectsFor().from` 不記它 |
| 2415 | 開場表的 `mod` 項（在 `from_links` 之後、分支之前）、`faceStartPreview().total` 的新欄位 |
| 2416 | `strength`：強度加減後夾在 1～3，開場紀錄與預覽的強度一樣 |
| 2417 | `opponent_pr_per_round`：每一回合都算、每回合最少 1；第一回合的照舊只算一次 |
| 2418 | `opponent_cost`：對手回合、`foePreview` 的花費照它（蓋掉招牌） |
| 2419 | `opponent_cells`、`opponent_voice`：沒人的格子才給對手、你的先佔；對手的開場聲量 |
| 2420 | `openProblems` 驗 `foe_pr_round`、`foe_voice`、`foe_cells`、`foe_cost`；`warProblems` 驗 `foe_state.pr_round`、`foe_state.cost` |
| 2421 | `commission_link` 的格式（validate）：`link`／`opinion` 只寫一個、`stage` 只和種類或 `opinion`、`name` 是文字、`opinion` 照第 2 節 |
| 2422 | 寫種類：挑作用得最早、還沒拿到、對得上 `next`／`last` 的現成連動；挑不到做 `ev_<種類>_s<階段>`（效果照表）；`effectsFor` 在那一段讀得到 |
| 2423 | 拿不到的整筆拿掉並提醒：不在副本裡、最後一個階段、已經拿過、id 查不到；AI 只能寫種類、一件事最多一筆 |
| 2424 | 寫 `opinion`：`ev_op_<n>` 進 `run.links` 與 `def.links`，`from_links` 加一列（帶 `stage`）；只在那一段的輿論戰算（還沒開打的這一段也算），別的階段不算 |
| 2425 | 參數表 `effect/commission_link.json` 的例子在有內容的世界裡過得了格式檢查；欄位表 `commission_modifier.json`、`commission.json`、`commission_type.json` 收新鍵 |

## 8. DOC-opinion-mods 刪掉的詞條效果：現在的近似建議（交文件代理，不實作）

見 `dev/work/M7-engine-followups-5.md` 末尾「M7-engine-C 的近似建議」。

## 9. 完成筆記

### 改了的檔

- 核心：`engine/src/core/content/opinionOpen.ts`（新：鍵表、範圍、格子與行動 id、`opinionOpenProblems`、`opinionOpenHelps`）、`core/content/index.ts`（一行 export）。
- commission：`model.ts`（`from_links` 的一列與 `stage`、`mod_fx[].opinion`、`effectsFor().opinion`）、`run.ts`（`stageWhere` 多 `stage`、`last`；`opinionOf` 照階段篩 `from_links`、交 `mods`）、`link.ts`（新：`commission_link`）、`index.ts`（登記與匯出）。
- fixer：`gen.ts`（`opinion` 進 `ModParts`、一筆只寫它、`faceNeeded` 回 `opinion`）、`opinion.ts`（模板的 `from_links` 改用核心的檢查）。
- opinion：`hooks.ts`（`OpOpen` 多 `foe_pr_round`、`foe_voice`、`foe_cells`、`foe_cost`）、`model.ts`（`foe_state.pr_round`、`cost`）、`foe.ts`（`prPoints` 加每回合、`actionCost`）、`ai.ts`（`foePreview` 用 `actionCost`）、`start.ts`（`strength_mod`、開場套新欄位）、`faceopen.ts`（`mod` 項、新欄位、預覽合計）、`index.ts`（只加匯出）。
- quest：`convert.ts` 的陣列寫法表 `link: 'object'` 改 `commission_link: 'object'`（原本的 `link` 沒有人註冊；第 5 節的 `["commission_link", {…}]` 要靠它。**不在第 0 節列的路徑裡**，一個字，記在這裡）。
- 欄位表與參數表：`engine/data/schemas/{commission,commission_type,commission_modifier}.json`、`params/effect/commission_link.json`（新）、`params/index.ts`（一行）。`from_links` 的那一格寫了 `x-cpp.lenient`（十個鍵「至少一個」寫成 `requiredWhen` 要十筆例子，由 `opinionOpenProblems` 擋）。
- 測試：`engine/tests/features/M7-engine-C.test.ts`（30 個）；跟著改：`M2-commission-run`（`where` 多兩個鍵）、`M5-opinion-face`（`total` 多五欄）。中途試做的 `engine/tests/tmpc/` 已刪（總指揮先前的 commit 帶進了 `proto2.test.ts`，工作區是刪除的狀態）。
- 文件：EVENTS 2.4（`commission_link`）、3.1（`stage` 的 `where`）、4.4；COMMISSIONS 第 5 節；DATA 9.1（一列的表）、9.1b（`opinion`）、效果的陣列寫法表與新效果那一行（`link` → `commission_link`）；COMMISSION_TEMPLATES（1349 段、七個詞條、`opponent_strength` → `strength`）；`dev/invariants.md`（2410～2425）；`dev/adr/0044`；`dev/work/M7-engine-followups-5.md` 末尾的近似建議。

### 行為改變

- `stage`、`pressure` 觸發點與內海、輿論面的 `setup.where` 多 `stage`、`last`。寫 `where` 沒用到這兩個鍵的事件不受影響。
- `from_links`（副本與模板）**不認得的鍵與超出範圍的數字現在是載入錯誤**（以前副本不查鍵、模板查舊的五個鍵）。現有的資料與測試都在範圍內；COMMISSION_TEMPLATES 還有 `deny_first_null`、`opponent_fuel`、`reveal_opponent` 三種（GC5）。
- 對手每回合的公關點多加 `foe_state.pr_round`；行動的花費多一層 `foe_state.cost`（蓋掉招牌與行動表）。沒寫的戰役一樣。
- `faceStartPreview().total` 多五欄（介面讀它要跟著加，見下面）。

### 檢查

- `npx tsc --noEmit` 無錯；`python3 tools/docs/check.py` 62 個檔案 0 個問題；分層檢查（`tests/core/layers.test.ts`）過。
- 這個測試檔與 M2-commission-aux／close／gen／order、M2-run、M2-fixer、M3-commission-net、M3-fixer-net／boundary、M5-ai-media、M5-commission-opinion、M5-fixer-opinion、M5-opinion／desk／face／walk、M7-engine-followups-4／5、M6-quest、`tests/data/schemas.test.ts` 都過。
- 已知、不是這張工單的失敗：`tests/data/M7-data-params.test.ts` 兩個（`condition:in_scene` 沒有參數表，M7-perk-stats）；`M7-data-params-2` 的「至少寫一個」剩 6 格（followups-5 的 `reinforce`、`checks`；本工單的兩格已補 `lenient`）；`tests/core/M4-core-passive`、`battle-m1b-effects` 各一個（M7-perk-stats 的來源 `perk`、標籤 `provoked`）。

### 轉換器要接的（`tools/import`，本工單不動）

- 事件的「連動」改寫照 EVENTS 2.4：AUD-E13 的表寫 `commission_link { link: <那件委託的連動 id> }`，**改成寫種類**（`{ link: 'skip' | 'ease' | 'open' }`，「最後一個階段」的加 `stage: 'last'`）；事件是通用的，不知道那件委託的 id。輿論面的「開場風向、聲量、對手公關點」寫 `{ opinion: { … } }`。
- 「第二階段以後」「最後一個階段」「第一或第二階段」寫 `where.stage` 的陣列與 `where.last: true`（AUD-E9）。
- 詞條 `effect.opinion`：IMP-18 的「`opinion` 待工單 C 略過」拿掉，照 DATA 9.1 的十個鍵轉；`opponent_strength` 讀成 `strength`；寫 `opinion` 的那一筆只能有它（`idol_involved` 的親衛隊進 `also`）。
- 模板與副本的 `from_links`：不認得的鍵現在擋載入，轉換時照 GC5 處理那三種。

### 介面要接的（`ui/`，本工單不動）

- 輿論面開場的預覽（`faceStartPreview`）：`items` 多 `source: 'mod'`（帶 `mod`，開頭「委託的狀況」）；`total` 多 `strength`、`foe_pr_round`（正的是對手少）、`foe_voice`、`foe_cells`、`foe_cost`，要列出來（「對手強度 +1」「對手每回合多 1 點公關點」「對手開場就佔著萬華鏡」「對手的律師函花 1 點」，`describe` 已經有現成的句子在每一項的 `line`）。
- 委託的畫面：事件給的連動（`ev_<種類>_s<n>`、`ev_op_<n>`）和一般的連動一樣出現在 `commissionView().links`，名字是中文；不用另外處理，但 `ev_op_*` 的「作用在」是那一場輿論戰。
- 對手的預覽（`foePreview`）的花費已經照 `actionCost`。

### 問題（GC）

**GC1：`opponent_strength` 改名 `strength`**
- 前因後果：GQ6 (a) 寫「另加 `strength`」，COMMISSION_TEMPLATES 1243 寫的是 `opponent_strength`；同一列裡別的對手鍵都是 `opponent_` 開頭，只有它不是。
- 選項：(a) 用 `strength`（GQ6 的字）；(b) 用 `opponent_strength`（和其他對手鍵一致）；(c) 兩個都收。
- 建議：(a)，已經照 (a) 做、文件也改了。選 (b) 要改核心的鍵表、四張欄位表與 COMMISSION_TEMPLATES 的七處，引擎沒有別的影響。

**GC2：事件新做的連動，效果是程式裡的小表**
- 前因後果：`EVENT_LINK_EFFECT`（代勞：不必探索；減壓：遭遇少 1、追蹤度上升減半；開路：閘門不用破解、警戒起始 −10）寫在 `commission/link.ts`，規則表 `commission_rule` 沒有這一欄；平衡時要改程式。
- 選項：(a) 留在程式；(b) 搬進 `commission_rule`（欄位表與 DATA 跟著加）。
- 建議：(a)，等平衡真的要調再搬（搬的時候只有 `planLink` 讀它）。

**GC3：開路的近似**
- 前因後果：COMMISSIONS 的開路是「目標階段多一條借助它的分支」；事件新做的連動沒有寫好的分支，加不出來，所以用「閘門不用破解＋警戒起始 −10」（現實與內海都有一點用）。這件委託有現成的開路連動（`need.link` 的分支）時會先挑它，分支照常開。
- 選項：(a) 照現在；(b) 新做的開路在目標階段複製第一條分支、改成不用檢定（`via_<id>`）。
- 建議：(a)。(b) 要動副本的階段資料與畫面的分支列，等內容真的需要。

**GC4：AI 只能寫種類、一件事最多一筆**
- 前因後果：EVENTS 2.4 原本 `link` 沒寫上限。指定 id 要知道這一件的連動（AI 不知道）；`opinion` 的數字範圍比 2.4 其他效果大（聲量 ±10）。
- 選項：(a) 照現在；(b) AI 也可以寫 `opinion`，數字夾小（例：聲量、風向 ±2）。
- 建議：(a)。AI 給輿論加成的需求出現時再開 (b)。

**GC5：`from_links` 現在擋不認得的鍵；COMMISSION_TEMPLATES 還有三種**
- 前因後果：核心的格式不收 `deny_first_null`（1102、1173）、`opponent_fuel`（1244）、`reveal_opponent`（1245）；轉換時那幾列會載入失敗。
- 選項：(a) 文件代理照近似改寫：`deny_first_null` → `opponent_cost: { deny: 10 }`（整場否認實際上用不了，比「第一次否認無效」強）或 `opponent_pr_first_round: -1`（較弱）；`opponent_fuel: -1` → `opponent_cost: { fuel: 2 }`（料貴 1 點）；`reveal_opponent` → 沒有對應，改 `wind: 1`（看穿對手的路數）；(b) 加這三個鍵（另開工單）；(c) 轉換時略過那幾列。
- 建議：(a)，`deny_first_null` 用 `opponent_pr_first_round: -1`（不改變整場的打法）。

**GC6：事件給的輿論加成綁在一場**
- 前因後果：輿論面的事件寫「開場聲量 +2」，指的是這一場；副本的 `from_links` 原本是整趟。現在事件給的列帶 `stage`，只在那一場算（dev/adr/0044 第三節）。作者想要「後面每一場都算」只能寫 id 的形式（委託本身要有那一列）。
- 選項：(a) 照現在；(b) `commission_link` 多 `stage: 'all'`（不帶 `stage` 的列）。
- 建議：(a)，等第一件要「整趟」的事件。

**GC7：開場表的詞條項不寫詞條名**
- 前因後果：`mod` 項的開頭是「委託的狀況」，沒寫哪一個詞條（opinion 讀不到詞條的名字，只有 id；名字在 fixer 的內容裡）。
- 選項：(a) 照現在；(b) 生成時把詞條名寫進 `mod_fx[].name`，開場表用它。
- 建議：(a)；畫面已經另外列出這件委託的詞條。

**GC8：格子與行動的 id 在核心與 opinion 各一份**
- 前因後果：核心的 `OPINION_CELL_IDS`、`OPINION_ACTION_IDS` 和 opinion 的 `CELLS`、`ACTION_IDS` 由測試比對（2411），沒有把 opinion 的表改成讀核心的（避免動到別的工單正在改的 opinion 檔）。
- 選項：(a) 照現在；(b) 之後 opinion 的 `CELLS`、`ACTION_IDS` 改成 re-export 核心的。
- 建議：(b)，等 opinion 沒有別的工單在改的時候做（一行換掉，測試照舊）。


## 總指揮審定 GC1～GC8（2026-12-05）
- 全部照建議。GC5 的三種鍵（`deny_first_null`、`opponent_fuel`、`reveal_opponent`）與 followups-5 末尾的近似建議，轉給文件代理 DOC-followups 套用。介面要接的併入介面小改單。
