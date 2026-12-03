# M6-dress

- 交給：cpp-feature（sonnet）
- 目標：穿著當條件（`wearing`）與固定穿著（`dress`／`undress`）：鎖住格位、收納原本的、疊鎖、期限到自動換回；對象可以是主角、夥伴與契約人；打工的制服（`own`／`issue`）；契約規矩的「要求」與「指定」。
- 規格出處（**派工之前總指揮確認設計書已經照使用者 2026-12-03 的更新改完：`dress` 也涉及夥伴與契約人**）：EVENTS 2.2.1 節（`wearing`）、2.4.2 節（`dress`／`undress`、期限、疊鎖、互動的表、資料檢查、AI）；EQUIPMENT 第 10 節（格位 id、鎖住的格）、第 2、5 節（穿脫的規則、看得到的規則）；DATA 第 4 節（效果的欄位、載入檢查）與 14.4、14.5 節；DOWNTIME 4.1c 節（制服）；LEWD_SYSTEM 7.4 節（契約的服裝）、7.8 節（`pc_unwilling`）；UI 8.2、3.12 節；dev/adr/0021 第八節、W53、W54、W87～W89、W92。
- 可以改的路徑：`engine/src/features/gear/`（新檔 `dress.ts`、`wearing.ts`，`equip.ts`、`take.ts`、`dye.ts` 的擋、`model.ts` 的狀態、`index.ts`）、`engine/src/features/work/`（只有制服：`uniform` 的格式與上班前後兩處）、`engine/src/features/contract/`（只有規矩的資料多 `dress`／`wearing` 與解約時發 `undress`，幾行）、`engine/tests/features/M6-dress.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `dress`、`undress`）、dev/invariants.md（1060～1071）。
- 可以用的介面：gear 既有的 `gearOf`（每個角色一份 `actor.ext.gear`）、`setSlot`、`equip`／`unequip`、`coveredSlots`、`styleOf`、`styleTagValue`、`pieceLook`、`gear_take`、`gear.dye`；`k.effects.register`、`k.conditions.register`；`time.passed`、`activity.end`、`report.after`（拍子 `quest.node`、`quest.end`：0021 第十三節的資料慣例）、`k.activity.active`；work 的 `work.shift`、`activity.end`（升階事件那一處的做法）；contract 的規矩資料與解約的入口；`tagsAllowed`（`pc_unwilling`）；存檔規則 `state.rules`。
- 不可以做的事：不改核心；gear 不 import quest、work、contract（期限只認拍子與活動的種類；work 與 contract 各自發 `undress`）；`dress`、`undress` 是 `ai: false`；不改戰鬥的穿脫規則；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- **格位與風格 id 的對照**（W87）：設計書的格位 id `head`、`face`、`upper`、`lower`、`outer`、`armor`、`hands`、`shoes`、`underwear_top`、`underwear_bottom`、`neck`、`legs`、`misc`，與風格 id（`sakuramachi` 這類），**引擎現在沒有 `neck`、`legs`、`misc` 與 `sakuramachi`**：先讀 gear 的 `WEAR_SLOTS`、`ACCESSORY_SLOTS` 與風格標籤，做一張「設計書 id → 引擎的格位與標籤」對照（`misc` 是通用飾品三格任一）；條件與效果收設計書的 id。對不上又沒法對照的，停下來回報。
- gear 的狀態（每個角色的 `actor.ext.gear` 多兩欄）：`locks: Array<{ id, slots: string[], by, reason?, until: Until[], after: 'return' | 'keep', lent: string[], since, seq }>`（同一格的疊鎖照 `seq`，最新的管）、`stash: Array<{ slot, item, dye?, wear?, lock }>`（原本穿的：重量照算、不佔背包、不能賣、不能用）。
- 條件 `wearing`（`ai: true`）：EVENTS 2.2.1 的子句、陣列（全部）、`{ any: [...] }`、巢狀；鍵 `item`、`style`（字串或 `{ tag, value_min }`）、`tag`、`slot`、`empty`、`min`、`max`、`layer`（`visible` 預設、`worn`）、`actor`。
- 效果 `dress`（`ai: false`）：`{ id?, actor?, items?, pick?, fallback_items?, strip?, by, reason?, until, after?, lock? }`；`undress`（`ai: false`）：`{ id }` 或 `{ all: true }`（可以帶 `actor`）。`until` 的種類：`scene`、`shift`、`node`、`quest`、`{ node: id }`、`{ hours: N }`、`contract`、`manual`，或陣列（先到的先算）。
- 存檔規則 `dress_lock`（預設開）。
- 報告：`gear.dress`、`gear.undress`（kind `action`；換上與換回各一句「（要求者）要你穿著這一身（期限）。」「……時間到了，換回……」）。
- work 的工作資料：`uniform { mode: 'own' | 'issue', require?: wearing 子句, items?: [{ item, slot? }] }`（DOWNTIME 4.1c）。
- contract 的規矩資料：`dress?`（指定：`dress` 的參數，`until` 固定 `contract`、`id` 是 `ct_<規矩>`）、`wearing?`（要求：條件）。

## 要做的

1. **`wearing`**：照 EVENTS 2.2.1 與 EQUIPMENT 第 5 節的看得到的規則（外套扣上蓋住上身、護甲與 `under_coat` 的飾品；長外套的 `covers` 蓋下身；內衣褲平常看不到）；`visible` 層被蓋住的格不算有也不算空；同一件佔兩格只算一件；`actor` 是 NPC：在 `state.actors` 裡就讀他的 gear；只在 npcs 名單裡的讀外觀的覆寫（W92）與生成的風格，其餘寫法回「這個條件現在還判斷不了」（不成立）。被 `dress` 鎖住的照樣算；收納裡的不算。
2. **`dress`**：對象（`actor`，預設主角；W92）在 `state.actors` 裡：要被取代的格（`items` 佔的、`strip` 的、規則逼出來的：連身類兩格、重甲不能穿外套）原本穿的收進 `stash`（只收一次，收在最底）；`items` 是借來的（`lent`，不進背包、不佔重量的背包格）；`pick` 讓玩家從背包挑（入口 `dressPick`；沒有符合的落空並記一行，或用 `fallback_items`）；護甲格被換掉時快取格的上限跟著降、超出的回背包。對象只在 npcs 名單裡：只記一筆外觀的覆寫（`style`、`text`）與期限。`lock: false` 或 `dress_lock` 關掉或（事件帶 `pc_unwilling` 而那個標籤被關掉）：只換上、不鎖。
3. **鎖住的格**：`equip`、`unequip`、染色、改造、賣掉都擋下，原因句是 `reason` 或預設句；外套敞開與扣上不鎖；攜帶格與快取格不受影響。`gear_take` 與 `item` 負數（W53）：收納裡的拿不到；鎖著的借來衣物那一筆略過並記一行；自己的照常可以拿。
4. **疊鎖與到期**：同一格多道鎖時最新的管；上面那道到期換成下面那道還在的；全部沒了才換回 `stash` 最底的；中間那道先到期就抽掉。原本那件不在了就留空、記一行；給的衣物照 `after`（`return` 收回、`keep` 進背包）。
5. **期限**（W88）：`{ hours }` 看 `time.passed`；`scene` 記下套用那一刻進行中的最外層活動，等它的 `activity.end` 而且那一刻沒有同一串的活動接著開；`node`／`{ node }`／`quest` 聽 `report.after` 的拍子 `quest.node`、`quest.end`（`node` 是套用那一刻「開著的那一點」：由效果的呼叫者在 `dress` 裡寫明 `quest`、`node`——quest 的任務點 `dress` 欄位會帶）；`shift`、`contract`、`manual` 只能由 `undress` 解除（work、contract 各自發）。到期時人在獨佔的活動裡（`k.activity.active` 有委託副本、潛入、成人場景、網內行程這幾種）等活動結束才換，換的時候記一行。
6. **制服**（DOWNTIME 4.1c、W54）：`own`：上班前 `uniform.require` 不成立就那一份灰掉，原因是條件的句子（例「要穿櫻町系的衣服。」）；`issue`：`work.shift` 那一份報告開頭 `dress { id: 'work:<打工>', by: 雇主, until: 'shift', after: 'return', items }`；這一班的觸發點 `work` 帶出來的事件（含它開的戰鬥、場景、戰敗）全部走完時 work 發 `undress { id: 'work:<打工>' }`；沒有事件就在同一份報告的最後換回（同一份報告裡相抵，不留鎖）。**帶夥伴打工**（M6-partner-work 接）時對夥伴也發同一套（`actor` 是夥伴）——這一張先讓 `dress`／`undress` 收 `actor`，work 那一半由 M6-partner-work 做。
7. **契約**（W89）：規矩寫 `dress` 的，規矩生效時發 `dress { actor: 契約人或主角（照規矩的對象）, until: 'contract', id: 'ct_<規矩>' }`；解約或撤掉那條規矩時發 `undress`。規矩寫 `wearing` 的只是條件（「要求」），不鎖。抗拒成功就不鎖（照 LEWD_SYSTEM 7.4：contract 現有的抗拒流程，有就接，沒有就回報）。
8. **資料檢查**：`items` 的物品 id 查不到、`slot` 不在格位表、`until` 的任務點 id 查不到（只有寫 `{ node: id }` 而且同一個資料包有那條線時查）整筆拒絕；`until: manual` 或 `contract` 查不到對應的 `undress` 或解約路徑時警告（`Feature.warnings`）。
9. 對外：`locksOf(state, actor)`、`stashOf(state, actor)`、`dressView(k, state, actor)`（每一格：鎖住沒有、誰要求的、到什麼時候、下面疊著什麼、收納了什麼）。

## 驗收條件（`engine/tests/features/M6-dress.test.ts`；測試自帶衣物、飾品、一份 `issue` 一份 `own` 的打工、一條帶 `dress` 的契約規矩）

- `wearing`：EVENTS 2.2.1 的四個例子；外套扣上時上身看不到、`empty` 不成立、`layer: 'worn'` 成立；連身類算一件；`max: 0`；`actor: '$a'` 是 NPC 角色時讀他的 gear。
- `dress`：換上、原本的進收納、鎖住的格穿脫染改賣都擋、原因句對；`strip` 鎖成空的；`pick` 有與沒有符合的；護甲格被換、快取格降、超出的回背包；借來的不進背包。
- 疊鎖三層：上面先到期、中間先到期、最底的到期，各自換回的東西對；原本那件被拿走時留空。
- 期限：`hours`（睡覺、快轉照算）、`scene`（事件→戰鬥→戰敗事件全部走完才到期）、`node`／`quest`（用假的 `quest.node`、`quest.end` 拍子）、`manual` 只能 `undress`；在獨佔的活動裡到期延到活動結束。
- 對象是夥伴（`state.actors` 裡的角色）：同一套鎖與收納；對象只在名單裡：外觀的覆寫，`wearing { actor, style }` 讀得到。
- `pc_unwilling` 關掉時不鎖；`dress_lock` 關掉時不鎖、期限到照樣換回。
- 制服：`own` 不符灰掉；`issue` 上班換上、這一班的事件結束後換回、沒有事件同一份報告換回不留鎖；提早收班也換回。
- 契約：指定的鎖到解約；要求的只是條件。
- 存讀之後鎖與收納都在；回退一步回去。
- AI 的來源給 `dress`、`undress` 整批驗證不過；AI 的事件 `requires` 可以寫 `wearing`。
- gear、work、contract 既有的測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

M6-quest-run（拍子 `quest.node`／`quest.end`；沒有也能用假報告先測）。M6-partner-work 要這一張先做完（夥伴換制服）。這一步不要有改 `features/gear`、`features/work`、`features/contract` 的工單同時在跑。

## 完成時回報

改了哪些檔、測試結果、格位與風格 id 的對照表（給總指揮同步進 EQUIPMENT 第 10 節）、contract 的抗拒流程有沒有可以接的、work 與 contract 各改了哪幾行、設計書與實作不一致的地方。

## 做完了（cpp-feature，2026-12-03）

**改的檔**
- `engine/src/features/gear/`：`model.ts`（`locks`、`stash`、`dress_seq`、借來的衣物 uid）、`wardrobe.ts`（新：格位對照、鎖與收納的算法、疊鎖、`dressView`、`itemLockBlock`）、`wearing.ts`（新：條件 `wearing`）、`dress.ts`（新：效果 `dress`／`undress`、變更 `gear.wardrobe`、`gear.dress_lock`、期限 `report.after`、載入警告）、`equip.ts`、`take.ts`、`dye.ts`、`weight.ts`（鎖與收納的擋與重量）、`index.ts`。
- `engine/src/features/work/`：`uniform.ts`（新）、`model.ts`（`uniformProblems`，22 行）、`shift.ts`（`jobBlock` 結尾接 `uniformBlock`、`shift()` 開頭接 `issueDress`，約 6 行）、`index.ts`（`turn.end`、`report.after` 兩個掛點與載入檢查，8 行）。
- `engine/src/features/contract/`：`dress.ts`（新）、`model.ts`（`ContractRule` 多 `dress`、`wearing`，`ruleExtras`，約 14 行）、`plans.ts`（簽約接指定，約 9 行）、`effects.ts`（sign 驗證多 2 行）、`holder.ts`（加規矩接指定、`ruleProblem`，約 16 行）、`index.ts`（`report.after` 多接 `dressOff`，6 行）。
- 測試與文件：`engine/tests/features/M6-dress.test.ts`（57 條）、`engine/tests/features/M2-fix-bugs.test.ts`（B022 的清單加 `dress`、`undress`）、`dev/invariants.md`（1060～1071）。

**測試**：M6-dress 57/57；gear、work、contract 既有（M1-gear*、M4-gear*、M2-work*、M4-contract*、M5-contract-link、M2-fix-bugs、M4-venues、M4-followups）加分層檢查共 15 檔 473 條全過；`tests/core` 全過（50 檔 1371 條）；`npx tsc --noEmit` 0 錯。

**格位與風格 id 對照（給 EQUIPMENT 第 10 節）**
| 設計書 id | 引擎的格 |
|---|---|
| `head` `face` `upper` `lower` `outer` `armor` `hands` `shoes` `underwear_top` `underwear_bottom` | 同名（`WEAR_SLOTS`） |
| `neck` | 飾品 `neck` |
| `legs` | 飾品 `leg`（也收 `leg`） |
| `misc` | 通用三格 `any1`、`any2`、`any3`（條件是任一、效果是第一格沒鎖的空格） |
| 風格 id（`sakuramachi` 等） | 沒有風格表；就是設計圖與飾品 `style.tag` 的字串，條件直接比字串（`{ tag, value_min }` 比 `style.value`） |

**contract 的抗拒流程**：只有指令有（`contract.choose`），規矩沒有抗拒的入口，所以指定的服裝一律鎖（主角被約時帶 `pc_unwilling`，被關掉只換不鎖）。要讓規矩可以抗拒，要在 contract 加一條規矩的抗拒流程（需要新的設計，不在這張工單）。

**規格與實作的差異、暫定的讀法**
1. 外觀的覆寫（W92）：對象只在名單裡（沒有穿著格位）時，依設計書 EVENTS 2.4.2 `dress` 落空記一行；`wearing` 不成立並說判斷不了。工單驗收條件寫的「外觀的覆寫、`wearing { actor, style }` 讀得到」沒有做；兩邊衝突，照設計書。
2. `dress_lock`：存在 `state.ext.gear.dress_lock`（預設開），用 `dressLockChange` 或變更 `gear.dress_lock` 改；核心的 `SaveRules` 沒動。要進存檔規則得由核心工單搬。
3. 場景鎖在沒有活動時套用就當場到期；導演在 `turn.end` 才開的接續事件不會延長場景鎖，只有 `report.launch` 串起來的（事件、戰鬥、戰敗）算同一串。
4. 制服的換回：導演在回合結束才開事件，所以 work 在 `turn.end` 接一份標記報告 `work.shift_end`，事件走完（或沒有事件）再接 `work.uniform_off` 換回。工單寫的「沒有事件在同一份報告換回」只在沒人登記事件活動時才相抵；其餘是同一個回合的第三份報告。順序依賴 work 排在 director 後面安裝。多的可選欄位 `uniform.text`（灰掉時的一句話，例「要穿櫻町系的衣服。」）。
5. 契約的換回不是在 `endPlan` 一條一條接，而是每份報告之後對帳（`dressOff`）：身上有 `ct_` 的鎖而規矩已經不在了就發 `contract.undress`（涵蓋解約、期滿、還清、撤掉規矩）。
6. 收納的東西實體還在 `state.inventory`，用 `ext.gear.stash` 標記；借來的衣物用合成 uid `lent#<seq>#<n>#<設計圖>`，借來的飾品寫在 `lock.lent` 的 `acc#<格>#<物品>`。

**工單沒寫但做了**：`itemLockBlock`（收納或鎖住的東西不能染、賣、改，gear 匯出）、`dressView`/`dressPickOptions`/`dressDraft`/`dressPick`/`undressDraft`（給 UI 與玩家挑）、載入警告 `dressWarnings`、`uniform.text`、變更 `gear.wardrobe`、`gear.dress_lock`。

**留給別人接的**
- trade／craft 要在賣、改造前呼叫 `itemLockBlock`（gear index 已匯出）；核心的 `item` 負數效果（W53）擋不到收納。
- quest-run 的 outcome 裡 `dress` 要帶 `quest`、`node`（或 id 寫 `quest:<線>:<點>`）；陣列的 `wearing` 要包成 `{ all: [...] }`。沒有拍子的已關閉任務點不會放開 `until: node`。
- 導演開事件時要把事件的 tags 複製到效果（才有 `pc_unwilling`）。
- 夥伴離隊時他的 gear 紀錄跟著角色走，鎖不會自動處理（M6-partner-work 要考慮）。
- 拿走的自己衣物若同時在收納，uid 會懸空（換回時留空並記一行，已處理，但沒有主動清）。

**設計書要跟著改**：EQUIPMENT 第 10 節（上面的對照表）；EVENTS 2.4.2（效果多 `tags`、`quest`、`node`、`asked`；`undress` 帶 `actor`）；DOWNTIME 4.1c（`uniform.text`、報告 `work.shift_end`、`work.uniform_off`）；LEWD_SYSTEM 7.4（規矩欄位 `dress`、`wearing`，鎖 id `ct_<value>`，規矩沒有抗拒流程）。
