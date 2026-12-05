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

（做完後補）
