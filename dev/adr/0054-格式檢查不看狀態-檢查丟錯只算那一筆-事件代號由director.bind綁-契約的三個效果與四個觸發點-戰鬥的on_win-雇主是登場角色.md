# ADR 0054：格式檢查不看狀態、檢查丟錯只算那一筆、事件代號由 director.bind 綁、契約的三個效果與四個觸發點、戰鬥的 on_win、雇主是登場角色

日期：2026-12-05　狀態：**已實作**（[M7-engine-H](../work/M7-engine-H.md)；不變式 2550～2563）。

## 背景

事件的批次轉換（DOC-EV2 契約與委託段、DOC-EV3 打工與街頭段）留下一串引擎缺口，總指揮開 M7-engine-H，接在 M7-engine-G 之後：

- BN10、BO4、BO10：check-pack 的假狀態（空白存檔）上，`scout_reveal`、`cyber_lock`、`start_commission`（`defaultFixer` 讀 `state.location.district`）的檢查函式丟例外，**整份包的載入中斷**；`gear_take`、扣物品等報「沒有 pc」「背包裡不夠」這類只在執行時才有意義的錯。
- BN1：委託 `stage` 的 where 沒有地圖與區。
- BN13、BN14：契約的觸發點不帶持約人的勢力與那個人，事件的 `$a`、`$faction` 不知道綁誰。
- BN15、BN17：改契約本身（規矩、指令、主僕關係）沒有效果種類，寫成一堆 `ct:*` 旗標。
- BN16：規矩、逾期、面板上的動作沒有觸發點；逾期的處置引擎套一次、事件又套一次。
- GG-8（M7-engine-G 留下）：要地與任務區域沒有回答 `director.grade`。
- BO7：街頭事件的「這一區的勢力」沒有來源。BO8：「打贏了才給」寫不出來。BO1：打工的「雇主」沒有登場角色的代號。

原則：L6 的功能之間只透過登錄表與掛鉤互相用到（dev/project.md）；設計介面時先想第二、第三個功能也接得上嗎；能用現有的資料算的不加掛點。

## 一、格式檢查不看狀態；檢查丟錯只算那一筆（BN10、BO4、BO10）

**選項**：
- (a) check-pack 的假狀態放一個主角、幾件物品、一個地點，讓檢查過得去。
- (b) 檢查分兩段：格式（看內容就知道）與狀態（現在有沒有那個人、背包裡夠不夠）。載入檢查只做格式；狀態的那一段在執行時做。
- (c) 每一個丟錯的檢查函式各自防呆，不加共用的作法。

**決定**：(b)，加上一個共用的保險。
- `EffectCtx.formatOnly`（核心，core/rules/effects.ts）：載入檢查（導演的事件、內文、各功能 ready 驗效果的地方）用 `formatCtx(k)`（core/rules/grades.ts：空白狀態、builtin、grade 1、`formatOnly: true`）。檢查函式裡跟狀態有關的那一段包在 `liveProblems(ctx, () => [...])`：`formatOnly` 時不跑。
- 已經改的：`item` 的扣數量、量表的 npc／map 鍵（`meterKeyProblems`）、`buzz` 的 npc、`scout_reveal`、`cyber_lock` 系列的角色、`start_commission`（`defaultFixer` 改讀 `state.location?.district`）、`gear_take`、`away_trouble`、`deck` 兩種、`perk`、`favor` 系列的 `who`、`contract_sign` 與 `bridge_right` 的持約人。
- 保險：`EffectRegistry.validateOne` 把 `def.validate` 包在 try／catch，丟錯變成一條「`<種類>` 的檢查函式出錯了（訊息）；這是引擎的問題，不是內容寫錯」；導演的 `directorProblems` 一件一件接住，一件事件的檢查丟錯只報 `event/<id>：檢查這一件時出錯了（…）`。

**後果**：
- check-pack 不再因為一件內容整份中斷；單一件的錯誤只報那一件。
- 格式錯照報（`qty` 不是整數、物品 id 查不到），只有「現在的狀態」那一段不報。執行時（`formatOnly` 沒有或 false）一切照舊。
- 新寫的檢查函式：要查 `ctx.state` 的那一段一律包 `liveProblems`。參數表的每一個例子在 `formatCtx` 上都要過得了（不變式 2550 的測試掃全部參數表）。

## 二、觸發點多帶的鍵（BN1、BN13）

**決定**：
- 委託 `stage` 的 where 多 `district`（委託的區）與 `map`（這一段這一面的地圖 id），有才帶（commission/run.ts 的 `stageWhere`）。
- 契約的觸發點（`order`、`holder_order`、`overdue`、`rule`、`ask_order`、`negotiate`）的 where 多持約人這一方：`{ holder, relation, faction?, npc? }`（contract/bind.ts 的 `holderWhere`）。`faction`：持約人寫了就是它；個人持約人沒寫時問新掛點 **`contract.npc_faction`**（`{ state, npc } → 勢力 id`；contract 宣告，npcs 回答；沒有人回答再看內容 npc 那一筆的 `faction`）。
- 代號的名字（`tokenNames`）：勢力用勢力名、角色用角色名、`district` 用區名、`map` 用特殊地圖的名字，其餘原樣。

**後果**：npcs 要回答 `contract.npc_faction`（固定的與生成的 NPC 的 `faction`；NPC-GEN-1 在改 npcs，下游驗收在 `engine/tests/pending/M7-engine-H.test.ts`）。在那之前固定 NPC 的內容 `faction` 照樣讀得到，生成的人沒有。

## 三、事件的代號由 director.bind 綁（BN14、BO7）

**選項**：
- (a) 契約範圍的事件，導演讀契約綁 `$a`、`$faction`（導演 import 契約）。
- (b) 觸發點的 where 帶上綁好的鍵，導演照 where 綁。
- (c) 導演開一個掛點問「這件事的代號綁誰」，管那個範圍的功能回答；導演試每一組，`requires` 換過代號過得了的第一組就是。

**決定**：(c)。新掛點 **`director.bind`**（director 宣告；`{ state, scope, point, where?, event } → 代號 | 代號[] | void`）：
1. **候選與底子**：回答是陣列，是幾組候選（管那個範圍的功能答；所有陣列回答照順序接起來）；回答是一個物件，是底子（發那個觸發點的功能答），疊在每一組候選的底下。每一組 ＝ 底子 → 候選 → 觸發點 where 的代號（後面的蓋掉前面同名的）。沒有候選就只有「底子 ＋ where」一組。
2. **挑哪一組**：`eligibleEvents` 照順序試，`requires` 換過代號（`fillPlaceholders`，只在 requires 用到代號時）過得了的第一組就是這件事的代號，跟著事件走（排隊、通知、開事件視窗的 `setup.tokens`）。`weight_mods` 也換過再算。
3. **代號綁到的人當登場角色**：`$a`～`$d` 綁到 `state.actors` 裡的人時，cast 沒寫那個角色就直接是他；cast 寫的是 `gen`（「某個人」）而且性別（寫了的話）對得上也是他；寫 `npc`、`known`、`trigger` 的照原本的來源。
4. **契約（contract 答範圍 contract；contract/bind.ts）**：
   - 主角是契約人那一方（觸發點 `order`、`overdue`、`rule`、`ask_order`、`negotiate`，或 requires 寫 `contract { side: bound }`）：`$a` 是持約人（個人持約人的 `holder.npc`，要在 state.actors 裡），`$faction` 是持約人的勢力。
   - 主角是持約人那一方（`holder_order`、`released` 照 `where.npc`；或 requires 寫 `contract { side: holder }`）：`$a` 是契約人，每一個持有的人各一組候選（沒借出去的先，每天每件事從不同的人開始輪，`deriveRng`，不推進亂數），`$faction` 是他的勢力。
   - 通用的觸發點（`daily`、`home`）而且 requires 沒寫 side：有管理級的契約照契約人那一方，沒有再照持約人那一方。
5. **街頭（world 答底子；BO7）**：world 自己發的觸發點（`enter_block`、`enter_bridge`、`walk`、`enter_facility`）where 帶 `district` 時，底子是 `{ faction: 那一區 district.factions 的第一個 }`（npcs 讀「主場」也是第一個）。觸發點自己帶的 `faction`、範圍給的候選都蓋掉它。

**後果**：
- 導演不 import 任何功能；第三個功能（交通、委託）要綁代號就答同一個掛點。
- 「那一家企業」（設施屬於哪一家）現在沒有資料：block 的 `facilities[]` 沒有 `faction`。要做時 world 在 `enter_facility` 的底子多看設施的 `faction`（GH 項）。交通的觸發點（`transit_*`）where 有 `district` 但 world 不答（不是它發的）；transit 要時自己答一樣的底子。
- 對家企業（`$rival`）沒有做（BN14 的建議是等這一步做完再看）。

## 四、改契約本身的三個效果（BN15、BN17）

**選項**：(a) contract 加幾個效果；(b) 每天結算時讀旗標換成變動。

**決定**：(a)。都 `ai: false`，對象是主角身上的那一份（mine），寫 `npc` 時是主角持有的那個人（held[npc]；效果的對象要是主角）。做不成的（沒有契約、已經有了、找不到）**落空並寫原因**（`clamp` 回 `effect: null` 加 notice），不擋選項。
- **`contract_rule { op: add | remove, rule?, npc? }`**：add 沒寫 rule 是宵禁 22 點（已經有宵禁就落空）；同一條已經在就落空；`rule.dress`（指定的服裝）只能在簽約時給，這裡只收 `wearing`（要求）。remove 寫 `rule.kind`（＋`value`）拿掉第一條對得上的，沒寫 rule 拿掉最後一條。
- **`order_state { to: forced | delay | cancel | now, hours?, order?, order_kind?, npc? }`**：對象是寫的那一條；沒寫是走到了的那一條，沒有就是最早送達的。forced 照 `forceable`（「主角非自願」關著時不強制）；delay 預設 24 小時（最多 720）；cancel 把那一條了結成 `done`、`outcome.result: cancelled`；now 把 sent 改成 doing、拿掉 place、期限最多再 2 小時。寫 `npc` 只收 `cancel`（清掉他的工作安排）。
- **`contract_relation { to: 關係 | up, npc? }`**：up 是 formal → partner、其餘 → lover，戀人之後落空；持有的人那一面照 `relationBlock`（親密度不夠就落空）。
- BN17：調校與義體的 id。調校的 id 定為 `tn_pain_translate`（痛覺轉譯）、`tn_spotlight`（聚光）、`tn_loyal_dog`（忠犬）、`tn_ice_queen`（冰后）、`tn_resonance`（共鳴）、`tn_craving`（渴求）、`tn_still_water`（靜水），寫在 LEWD_SYSTEM 第 4 節；「忠犬上身、鑰匙在持約人手上」寫 `tuning { id: tn_loyal_dog, locked_by: contract }`（效果早就有）。持約人公司的義體寫 `cyber_install { blueprint, lock: { kind: contract } }`，設計圖由內容挑（工單第 4 節）。

**後果**：名字 `contract_rule` 同時是內容種類（契約的規則表）與效果種類：兩個登錄表各自的名字，不衝突，但讀的人要分清楚（GH 項）。cancel 用 `done` 而不是新的狀態，畫面照 `outcome.result` 分。

## 五、規矩、逾期、面板動作發觸發點；處置由引擎套（BN16）

**決定**：範圍 contract 多四個觸發點（engine/data/rules/event_scopes.json）。處置一律由引擎套，事件只寫敘事與選項。
- **`overdue`**：逾期時（`contract.overdue`），where `{ penalty: lapsed | none | lock | load | expose, order: 指令的種類, …持約人 }`。
- **`rule`**：宵禁違規（05:00 查到不在住處）`{ rule: curfew, at: broken }`；禁區 `{ rule: zone, at: broken, zone }`；宵禁前一小時還不在住處 `{ rule: curfew, at: warn }`（新報告 `contract.warn`，不扣滿意；一次跳過提醒的那一小時不補）；每天 08:00 要求的服裝不合 `{ rule: dress, at: warn }`（同一份報告種類）。
- **`ask_order`**：面板「要求一條指令」（`askOrderDraft`）`{ order, …持約人 }`。
- **`negotiate`**：面板新動作「談判」（`negotiateBlock`／`negotiateDraft`，報告 `contract.negotiate`）：有管理級的契約、同一份 7 天一次；談什麼、成不成由事件決定。

**後果**：介面要加「談判」按鈕（ui 另開單）。到了現場的服裝違規（不是提醒）沒做：現在只有早上的提醒（GH 項）。

## 六、戰鬥指示的 on_win（BO8）

**選項**：(a) `fight` 多 `on_win: [效果]`；(b) 打完之後用事件接（`after_fight` 的觸發點）。

**決定**：(a)。兩種寫法（寫 foes 的、簡寫的）都可以多寫 `on_win`：效果的陣列、至少一筆、不收指示（打完要接一件事件用效果 `event_seed`）。選的那一刻代號換好（換不到的那一筆略過，和結果裡的效果同一套），帶在戰鬥的 `origin.ext.on_win`；戰鬥以 `win` 結束時導演（`k.battle.onEnd`，director/win.ts）用結束之前的狀態結算，變更與句子併進 `battle.end`。輸、逃、投降、全員拔線都不給。做不成的那一筆不擋戰鬥的結算：略過，寫一行。

**後果**：導演不改核心的戰鬥（只用 `k.battle.onEnd` 與 `origin.ext`）。內海的戰鬥（netrun 回答 `director.fight`）一樣有效（`origin.ext` 往下一層合併）。

## 七、雇主是登場角色（BO1）

**選項**：(a) cast 多一種來源 `{ trigger: employer }`；(b) 每份工作寫一個固定的雇主 NPC。

**決定**：(a)。`CAST_TRIGGERS` 多 `employer`；work 回答 `director.cast`：cast 寫 `{ trigger: 'employer' }` 的那一位，是觸發點 work 的 `where.job` 那份工作的 `employer`（他要在 state.actors 裡）。工作沒寫 employer、不是從打工來的都不答，導演照臨時角色。work 的 where 不加鍵。

## 八、要地與任務區域回答 director.grade（GG-8）

sites 回答 `director.grade`：這一趟（要地或任務區域）還開著、人站在它的地圖上，回那一處的 `grade`（1～5）。

## 九、沒做的

- BN2（委託裡延到後面的 `cm:*` 旗標）：照總指揮的分配只盤點，不改引擎；盤點與改寫建議在工單第 4 節。
- BN3（收尾時點與 `$grade`）：這張單的清單沒有排，留給下一張。
