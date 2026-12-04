# M6-fix-review（M6 收尾修正批・引擎；寫的人 cpp-architect，2026-12-04）

- 交給：分組做。**甲組（核心）在另一張 `dev/work/M6-fix-core.md`**（cpp-architect 角色）；本張是**乙、丙、丁、庚四組 → cpp-feature**（sonnet）。同時最多兩個子代理（dev/project.md）；先後與並行見 `dev/work/M6-plan.md`「收尾」的「修正的排程」。丁組最大，可以拆成丁一（netrun、colony、director 的 `run.ts`）、丁二（deep、wreck、evergleam）先後兩次派。
- 目標：把引擎審查（dev/reviews/2026-12-03-M6.md、2026-12-03-M6-outside.md）的必修、應修全部做完，可選挑便宜的做；使用者 2026-12-04 的 16 題裁決裡屬於功能的部分落地；M6-plan 末尾「留」裡屬於引擎、M6 範圍內、便宜的入口（介面要用的欄位）一起做。每組做完自己的測試全綠；全套清零在甲二。
- 規格出處：上面兩份審查；docs/DECISIONS.md「2026-12-04 M6 收尾裁決」（下面寫「裁決 N」）；**dev/adr/0022**（本批的設計，F1～F14）；dev/adr/0021（M6 的總設計，第十三節接縫一覽）；docs/systems 的 CYBERSPACE（8.1、8.5、8.6、8.9、8.10）、CRAFTING（15.1～15.5）、EQUIPMENT（4.1）、EVENTS（2.4.2、3.1）、NPC_SYSTEM（7.4、9.1）、ITEMS（鵲橋）、SKILL_TREES（機師「整備」）。每一項下面寫了指哪一節。
- 本張負責的裁決：1、2、3、4（只補測試）、5、8、9、11（功能那一半）、15（引擎那一半）。6、7、10、15（資料那一半）、16 在 `M6-fix-data.md`；12、13、14 在 `M6-fix-ui.md`。
- 不可以做的事：不改 `docs/`（設計書由總指揮照每組的回報同步）、不改 `ui/`、不改 `engine/src/core/**`、`shell/**`、`testkit/**`（要核心改的停下來回報，甲組做）；不 commit、不 push；不寫 L6 的內容資料（只改規則表的鍵與預設，下面點名的那幾處）；不 import 別的功能（只走登錄表、條件、效果、掛點）；冒煙檔 `tests/smoke/**` 不改（轉正在甲二）；設計書與程式相反或設計書沒寫的，停下來列在回報，工單寫了「暫定」的照暫定做。
- **前置**：乙、丙、丁組要等甲一（`M6-fix-core.md` 甲一）回來才開工（要用 `claims`、`item.block`、`MeterDef.refuse／ceilAtFloor`、`SaveRules` 的新鍵、條件的 `text`、`hull.hit` 的 `aimed`、`joinSentences`）。庚組沒有前置。丙組另外要等 `M6-fix-data.md`（戊）回來（兩邊都改 `engine/data/world/npc_life.json`）。
- ADR：設計取捨寫進 `dev/adr/0022` 文末「實作補記：M6 收尾修正批・<組>」。不變式（各組先讀檔尾再追加；撞到就重讀）：**乙 1260～1274、丙 1275～1289、丁 1290～1304、庚 1305～1309**（甲 1247～1259、戊 1310～1312 在另外兩張）。甲二最後重編成連續。
- 一覽：乙 14 項（另 M6-fix-bugs 的 B078、B079）、丙 10 項（另 B072、B075、B076、B077、B080、B093、B115）、丁 21 項、庚 7 項。

## 施工分組（檔案範圍；組與組之間不碰對方的檔）

| 組 | 做什麼 | 檔案範圍 | 角色 |
|---|---|---|---|
| 乙 | 機甲的耐久、連結量、被拆；穿著鎖的查法、物品的擋；給介面的入口（機甲、穿著、打工）；M6-fix-bugs 的 B078、B079（B091、B110～B113 在本張第 1、2、8 項） | `engine/src/features/{mech,gear,work,contract,trade,craft}/**`、`features/lewd/index.ts`（只改 `tendency_tag` 那一段 register）；`engine/data/rules/mech_rules.json`（只加 `em_cap`）；測試 `tests/features/M6-mech*`、`M6-gear*`、`M6-dress*`、`M6-partner-work*`、`tests/features/M4-*`（trade、craft 的，只加不改）、`tests/probe/mech-own-trace.probe.test.ts`、`tests/probe/quest-trace.probe.test.ts`（只改 B113 那一條）、`tests/boundary/B091-*`、`M6-mech-*.boundary*`、`M6-dress.boundary*`、`M6-hull.boundary*`（只改「整備」的寫法）、`tests/pending/fixtures/B091.json`（搬走）、`tests/fixtures/repro/B091.json`（新）、新檔 `tests/features/M6-fix-mech-gear.test.ts` | cpp-feature |
| 丙 | 任務線、導演（除 `run.ts`）、NPC、建角、名冊；M6-fix-bugs 的 B072、B075、B076、B077、B080、B093、B115 | `engine/src/features/{quest,npcs,creation,roster}/**`、`features/director/**`（**除 `run.ts`**）；`engine/data/world/npc_life.json`（只改 `nl_poached` 的 `requires`）；測試 `tests/features/M6-quest*`、`M6-legend*`、`M6-npc*`、`M6-npcs*`、`M6-creation*`、`M6-private-fields*`、`M6-body*`、`M6-director*`、`tests/boundary/M6-look*`、`M6-npc*`、`M6-quest*`、`M6-story-later*`（只讀）、新檔 `tests/features/M6-fix-quest-people.test.ts` | cpp-feature |
| 丁 | 牆外：netrun、wreck、deep、colony、evergleam；director 開打的接縫（只動 `director/run.ts`） | `engine/src/features/{netrun,wreck,deep,colony,evergleam}/**`、`features/director/run.ts`；測試 `tests/features/M6-{netrun*,net-maps*,sites*,reef-wreck*,wreck*,deep*,colony*,wall-colony*,evergleam*,trace-*,data-seams*}`、`tests/boundary/{B090*,B092*,M6-deep*,M6-evergleam*,M6-outside-sink*,M6-trace*}`、新檔 `tests/features/M6-fix-outside.test.ts` | cpp-feature |
| 庚 | 畫面欄位：輿論戰、頻道、貞網局、要地與區域的標記 | `engine/src/features/{opinion,channel,security,sites}/**`；`engine/data/rules/opinion_rules.json`（只加 `desk_max`）；測試 `tests/features/M5-opinion*`、`M5-channel*`、`M6-sites*`（只加）、新檔 `tests/features/M6-fix-views.test.ts` | cpp-feature |

規則：
- 功能的 `index.ts` 只由那個功能所屬的組改。`dev/invariants.md`、`dev/adr/0022` 各組都會追加：寫之前重讀檔尾。
- 規則表的新鍵：預設（功能的 `DEFAULT_*`）、格式檢查、`engine/data/rules/*.json` 三處一起改，`tests/data` 裡「規則表逐格對預設」那一條要過（只改那一個鍵的列）。
- 每組的回報寫：做了哪幾項、做法和工單不同的地方、暫定讀法、設計書要跟著改的段落（總指揮同步用）、跑過的測試與紅燈。

## 乙組：機甲、穿著、物品（cpp-feature）

1. **機體耐久：「這一場」的加值與「滿」**（審查必修 1、應修 9；B110、B111、B091；ADR 0022 F2；W83；SKILL_TREES 機師「整備」）
   - mech 定義衍生數值 `mech_hull_battle`（基礎 0；說明「只在這一場有效的機體耐久加值，例：機師『整備』的預備」），照 `mech_hull_bonus` 的定義方式。`mech_hull_bonus` 的說明改成「永久的（共鳴、板材）」。
   - `actions.ts` 的 `mountMech`（約 49～75 行）：`base = 骨架耐久 + (ready.max_cut ?? 0) + mech_hull_bonus`、`battle = mech_hull_battle`；`max = max(1, base + battle)`、`now = min(base, ready.durability_now ?? base) + battle`。單位的 `ext.mech` 記 `base`。
   - `loadout.ts` 的 `hull.mount`（約 121 行）記 `base`；寫回（約 135～136 行）：`durability_now = min(base, 剩的)`、`state = stateFor(durability_now, base)`（損毀照舊另判）。
   - `ownview.ts`（`hullMax` 旁邊）新增並匯出 `mechStateOf(k, state, m)`：損毀與「還沒大修」照存檔，其餘 `stateFor(m.durability_now, hullMax(...))`。`ownView`、修理估價、啟動時「重損」的判斷（`heavy_turns`）改讀它。
   - `upkeep.ts` 的 `upkeepSettled`（約 65 行）：欠費或補付改了上限時，同一筆 `mech.patch` 一起寫 `durability_now: min(現在, 新上限)` 與 `state: mechStateOf(...)`。
   - `grant.ts` 的 `newUnit`（約 34 行）：新機甲耐久是 `hullMax`（骨架＋機師的技能加值；板材空、欠費 0），狀態完好。`hullMax` 要 `k.stats`：在 `installGrant` 的閉包裡拿（`grantChanges` 的簽名照需要改，index 的匯出跟著改）。
   - 測試資料：`tests/features/M6-mech-skills.test.ts:90`、`tests/probe/mech-own-trace.probe.test.ts:34` 的「整備」改寫 `mech_hull_battle`；`M6-mech-skills.test.ts:461-472` 的 `mech_ready` 補 `durability_now`（己方的寫法），斷言跟著規格。
   - 轉正：`mech-own-trace.probe.test.ts` 的 B110、B111；`tests/boundary/B091-mech-owed-state.test.ts` 的三條；`tests/pending/fixtures/B091.json` 搬到 `tests/fixtures/repro/B091.json`（測試裡的路徑一起改）。
   - 新測試：己方機甲帶「整備」打一場不挨打 → 啟動時耐久 +10、戰後完好；挨打 12 點 → 寫回 `min(base, 剩的)`；欠三週再補付，狀態照上限現算；性質測試：任意順序的欠費、補付、修理、戰鬥之後 `durability_now` 在 0～`hullMax`，`state` 等於 `mechStateOf`。不變式一條。
2. **戰敗被拆只拆背著的**（審查應修 5；B112；ADR 0022 F11，**暫定**）：`grant.ts` 的 `stripPick`（約 79～86 行）只拆 `where === 'carried'` 的那一具；車上、車庫、整備坑、扣押的不拆，沒有可拆的就整個效果略過（說明句照「沒有東西可拆」的既有寫法）。轉正 B112。回報列「車上要不要拆」給使用者。
3. **輕連結：骨架的 `links`**（審查應修 7；ADR 0022 F12；ITEMS 鵲橋「輕連結」；dev/adr/0021 第一節）：`mech_frame` 加選填 `links`（1～4 的整數，沒寫是 2）；載入檢查認得它（壞值擋下，問題句 `mech_frame/<id>：links 要是 1～4 的整數`）；`mountMech` 約 74 行 `links: 2` 改讀骨架。測試：`links: 1` 的骨架上場只佔 1 台連結量（和一台無人機能同時在場；照現有連結量測試的寫法）。`engine/data` 目前沒有鵲橋的骨架，不加資料。
4. **電磁升檔的上限開規則**（審查可選 11；W5）：`mech_rule` 加 `em_cap`（0～100 的整數，預設 50；`DEFAULT_MECH_RULES`、`RULE_FIELDS`、格式檢查、`engine/data/rules/mech_rules.json`）；`model.ts` 約 486 行的 `50` 改讀它。順序不變（`mech_backlash_pct` 加在升檔之後、最後由 `backlash_min`～`backlash_max` 夾；ADR 補記寫這個讀法：`em_cap` 只管電磁那一檔）。測試：`em_cap: 40` 時電磁升檔不超過 40。
5. **拿掉 `AIMED` 側狀態**（審查可選 14；要甲一第 8 項）：`hooks.ts:27` 的模組層 `WeakMap` 與 131 行的寫入拿掉，180 行改讀 `hull.hit` payload 的 `aimed`。機甲 AI 現有的測試不改仍過。
6. **穿著鎖改用 gear 的條件與效果查**（審查應修 3；dev/adr/0021 第十三節「共用的資料慣例」最後一列）：
   - gear 註冊條件 `dress_locked { actor?, id?, prefix?, except? }`（`actor` 沒寫是判斷的那個人；`id` 與 `prefix` 擇一；`except` 是不算的鎖 id 清單）：那個人身上有符合的鎖就成立。`describe`：「身上還有被要求穿著的衣物」。
   - gear 的效果 `undress` 加選填 `prefix`（拿掉 id 以它開頭的每一把鎖，和 `id`、`all` 三選一）與 `except`（同上）；validate 的欄位清單、問題句一起改。
   - work：`uniform.ts` 的 `worklocks`（約 104～111 行）改成對每個角色問 `dress_locked { actor, prefix: LOCK_PREFIX }`，換回用 `undress { actor, prefix: LOCK_PREFIX }`；**先讀** 146 行之後，若某處真的要個別的鎖 id，改用更細的前綴，做不到就列回報。
   - contract：`dress.ts` 的 `dressOff`（約 83～98 行）改成對每個角色問 `dress_locked { actor, prefix: RULE_LOCK_PREFIX, except: [還在的規矩的鎖] }`，成立就一筆 `undress { actor, prefix, except }`。
   - 兩個檔都不再讀 `ext.gear`（`grep -n "ext.gear" features/work features/contract` 是空的；甲二的分層檢查會抓）。現有的打工制服、契約規矩的測試不改仍過。
7. **物品的擋**（審查應修 6；M6-dress 留 (a)；ADR 0022 F3；要甲一第 4 項）：
   - gear 回答核心掛點 `item.block`：`uid`（或 `item` 的那幾件）是鎖住的衣物、或收起來的原本衣物 → 回原因句（照 `itemLockBlock` 現在的句子；收起來的：「這件收起來了，鎖解開才拿得回來。」）。`dye` 改用同一個判斷（`itemLockBlock` 留著匯出）。
   - trade：`checkout.ts` 的 `sellBlock`（約 103 行）與 `planCheckout` 賣的那幾列呼叫 `itemBlock(k, state, { actor: state.pc, item, uid, use: 'sell' })`，有原因就擋。
   - craft：`salvage.ts`、`swap.ts`、`assemble.ts` 會消耗或改動背包物品的地方，`use: 'craft'`（`*Block` 函式與 `*Draft` 都擋）。
   - 測試：鎖住的、收起來的原本衣物不能賣、不能拆、不能改；鎖解開之後可以；拿掉 gear 功能時照常可以賣（`removal` 的寫法）。`give`／`drop`／`store` 現在沒有功能呼叫，回報列一句。不變式一條。
8. **`gear.wardrobe` 宣告 `claims`**（審查應修 4；B113；ADR 0022 F1；要甲一第 1 項）：gear 的變更定義 `gear.wardrobe`（`dress.ts` 約 185～215 行）加 `claims: (c) => [\`actor:${c.actor}:gear\`]`（照變更實際的欄位名）；同檔其他整份換掉 `locks`／`stash` 的變更一併宣告。轉正 `tests/probe/quest-trace.probe.test.ts:320` 的 B113。測試：同一份報告裡 node 鎖到期與契約解約同時發生，兩把都換回、身上沒有鎖。
9. **穿著鎖的存檔規則改讀核心**（M6-dress 留 (b)；要甲一第 3 項）：`dress.ts` 的 `dressRules`、`dressLockChange`、變更 `gear.dress_lock`（約 9～42、225 行）改成讀 `state.rules.dressLock`、改用 `{ op: 'rules', ... }`；`ext.gear.dress_lock` 不再寫（舊存檔的搬家在核心）。匯出的函式名照舊（介面在用），只換裡面。測試：關掉之後 `dress` 效果照規格不鎖；存讀之後還在。
10. **條件的說明**（M6-partner-work 留 (c)）：gear 的 `style`（`gear/index.ts` 約 98 行）、lewd 的 `tendency_tag`（`lewd/index.ts` 約 174 行）加 `describe`（「要有『<風格名>』的打扮」「要有『<傾向名>』的傾向」；名字從內容表查，查不到用通用句，**不露 id**）。測試各一條。
11. **機甲給介面的入口**（M6-ui-garage 留 (a)；M6-ui-mech 留「hullPartPick 加 `hint.desc`」；介面審查 S6；B043 的一半）：
    - `refit.ts` 新增並匯出 `refitOptions(k, state, id, slot, index)` → `[{ part, name, block: string | null }]`（背包裡每一件零件，放不進這一格的帶原因）、`refitPreview(k, state, o)`（換上之後的上限、護甲、重量，和 `refitDraft` 同一套算法）；換骨架的候選 `reframeOptions(k, state, id)`（每一具帶 `block`）。
    - `mech/index.ts` 匯出型別 `RepairColumn`、`GarageSlot`、`RouteView`、`BuyOpts`，以及 `AUX_TYPES`、`partInfo`（`parts.ts`；介面現在直接 import 內部檔，B043）。
    - 機甲的部位挑選（`HULL_PARTS` 的 picks，先讀 `hooks.ts` 的定義）每一項加 `hint.desc`（那個部位被打的效果，一句）。
    - 測試：`refitOptions` 的原因句與 `refitBlock` 一致；預覽與實際換上之後的視圖相同。
12. **`mech_grant.pilot` 收 `$pc`**（M6-ui-quest 留 (7)）：效果 `mech_grant` 的 `pilot` 寫 `$pc` 時換成主角（照別的效果 `resolveActor` 的寫法），validate 跟著放行。測試一條。
13. **穿著與打工給介面的入口**（M6-fix-carry-ui 留「dye 染色報價函式」；M6-ui-people 留 (1)(2)）：
    - gear：`dye.ts` 匯出 `dyeQuote(k, state, o)` → `{ price, block }`（和 `dyeDraft` 同一套算法）；`unequipBlock(k, state, actor, slot)` → 原因句或 null（鎖住、收起來、戰鬥中的原因都在這裡；`equip.ts` 的脫下流程用同一個函式）。
    - work：`JobView` 加 `uniform: { mode, text, items } | null`（這份工的制服：模式、一句說明、要換上的物品名；介面現在自己拼）。
    - 測試各一條。
14. **M6-mech-garage 測試資料改成公式值**（dev/status.md 588 行：CRAFTING 15.5 以 15.3 公式為準）：`tests/features/M6-mech-garage.test.ts` 約 5～6、51～53 行的假資料 `repair_base` III 1625 → 1600、`elite_hp` III 175 → 167，斷言照公式重算（每點 89.6；板材連骨架最多 66）；檔頭註解改寫。只改測試。

**乙組也做**：M6-fix-bugs 的 B078（第 1 節）、B079（第 2 節）。

**乙組的測試**：`npx tsc --noEmit`；`npx vitest run tests/features/M6-mech* tests/features/M6-gear* tests/features/M6-dress* tests/features/M6-partner-work* tests/features/M6-fix-mech-gear.test.ts tests/features/M4-trade* tests/features/M4-craft* tests/probe/mech-own-trace.probe.test.ts tests/probe/quest-trace.probe.test.ts tests/boundary/B091-mech-owed-state.test.ts tests/boundary/M6-mech* tests/boundary/M6-hull.boundary.test.ts tests/boundary/M6-dress.boundary.test.ts tests/repro tests/core/layers.test.ts`（檔名對不上的用 `ls` 找同類的）。

## 丙組：任務線、導演、NPC、建角、名冊（cpp-feature）

1. **傳奇選版用真的委託撤退一次**（審查應修 8；dev/adr/0021 第四節「傳奇的選版」）：新測試（`M6-fix-quest-people.test.ts`）：真的委託帶 `variants` 的任務點 → 進入 → 推計數器 → 撤退（委託自己的撤退，不用 `rewindTo`）→ 重進時選到另一版；副本內戰敗重來時不重選。用 testkit 現有的委託情境；沒有合適的就在測試裡組。只加測試；測出 bug 就修 quest 這一邊，修不了列回報。
2. **開場的固定夥伴不會被挖角**（裁決 8；介面審查 U1；ADR 0022 F14）：
   - roster 註冊條件 `roster_fixed { who }`（名冊上而且 `fixed: true`；`who` 收 `$self`、`$pc` 照 `in_roster` 的寫法）；`describe`：「<名字>是固定的夥伴」。
   - `engine/data/world/npc_life.json` 的 `nl_poached`：`requires` 加 `{ "kind": "not", ... roster_fixed $self }`（照 `not` 條件現有的寫法）。
   - `npcs/life.ts` 的 `churnTick`（約 414 行）：同一輪已經推過 `roster.leave` 或 `npcs.life.leave` 的人不再推（M6-plan「收尾提前修」的留；用和 M1 修正同一個「已離開」集合）。
   - 測試：開場夥伴忠誠 30、`nl_poached` 機率 1：一個月都不會被挖走；非固定的夥伴照樣會；同一次補推裡被挖走的人 `churnTick` 不再推。不變式一條。
3. **好感的模板上限在「玩家要求」時照樣套**（裁決 11；要甲一第 2 項）：npcs 的 `affinity` 量表設 `ceilAtFloor: true` 與 `ceilNotice`（「<名字>對你的好感停在 <at>：再往上要先有別的進展。」；門檻語意照 M6-npc-rel 定的「能升到 at」）。測試：玩家要求的加好感被模板上限夾住時，報告多一句提醒；不被夾時沒有。
4. **NPC 的日子三個設定改讀存檔規則**（M6-npc-life 留「核心」；要甲一第 3 項）：`npcs/life.ts` 的 `setLifeSettings` 改成 `{ op: 'rules', ... }`，讀的地方改讀 `state.rules.npcLifeEvery`／`npcLifeCatchup`／`npcLifeIntimate`；變更 `npcs.life.settings` 與 `ext.npcs.life` 拿掉（舊存檔的搬家在核心）。匯出的函式名照舊。測試：`M6-npc-life` 現有的設定測試照新寫法改後全過。
5. **條件說明補名字**（ADR 0022 F10；M6-quest-start 留「原因句露出 story:fx_ok」；M6-ui-quest 留 (5)；要甲一第 5 項）：`quest/convert.ts` 轉 `requires` 時，讀 `story:` 計數器的 `counter` 條件補 `text`（「<計數器名>要在 N 以上」之類，名字從 `counterDef`）；讀任務點旗標的 `flag` 補 `text`（「要先完成『<任務點標題>』」）；認不出的不補（核心的通用句不露鍵名）。`startRequiresWhy`／`requiresWhy` 的輸出不再有 `story:`。測試：示意線的灰掉原因沒有 `story:`、`fd_`、`oth_` 開頭的字。
6. **導演的載入警告**（牆外審查必修 2 的引擎那一半、可選 4；裁決 2、15）：`director/index.ts` 的 ready 檢查加兩種**警告**（不擋載入）：(a) 範圍是 `net` 的事件沒寫 `where`（「任何網內的觸發點都會抽到它」）；(b) 事件的效果裡沉溺的增量（`sink`、`sink_floor`、`actor.track` 類的 amount，先讀 event 效果有哪幾種）大於 6（「沉溺區裡會被夾在單次上限 6」）。測試各一條。
7. **cast 讀觸發點的 `with`**（M6-partner-work 留 (a)）：director 的 cast spec 多一種 `{ trigger: 'with' }`：觸發點的 `where.with`（打工帶的夥伴）。先讀 `director/model.ts` 的 cast 寫法與 `work/shift.ts` 發的觸發點；格式檢查認得它。測試：帶夥伴上班的事件，`$with` 換成那位夥伴。
8. **任務給介面的入口**（M6-ui-quest 留 (1)(2)(4)；介面審查 S11；B043 的一半）：
   - 變更與動作 `quest.seen { quest }`（日誌「看過」，存進 `ext.quest`；`storeChange` 照舊整份換掉，`claims` 由核心的 `ext` 變更宣告）；`questLog` 的每一筆帶 `seen`。
   - `questMarkers` 每一筆加格子座標 `at: { map, x, y }`（任務點在格子圖上時；不在的沒有這個欄位）。
   - 匯出 `questOrphans(state)` → `[{ quest, node, from }]`（介面現在 import `quest/model` 的 `readStore`）。
   - 任務點的視圖（`OpenNodeView`）加 `leaveBlock: string | null`（現在只有 `can_leave`；句子照 run.ts 擋離開的原因）；`BoardPost` 加 `block: string | null`（`startBlock` 的原因）。
   - 測試各一條。
9. **任務點的 `dress`**（M6-dress 留 (c)；M6-ui-quest 留 (8)）：任務點結果的 `dress` 效果在套用時自動帶 `quest`／`node`（現在要資料自己寫才放得開 `until: node`）；載入檢查照 DATA 14.4「until 不用寫」：沒寫 `until` 時預設 `{ node: <這個任務點> }`。先讀 `quest/check.ts` 對 `dress` 的檢查與 gear 的 `dress` 效果收什麼；**只改 quest 這一邊**（gear 那邊要改的列回報）。測試：任務點結果寫 `["dress", { ... }]` 不寫 until，任務點結束時鎖到期。
10. **建角給介面的入口**（B043 的一半；介面審查 S5）：`creation/index.ts` 匯出型別 `LookPrivate`；新增動作（或匯出 draft 函式）`creation.private { actor, private }`：建角之後改私處（照 `privateBlock` 檢查，寫進主角的外觀，和建角同一個欄位）。先讀建角怎麼存 `look.private`。測試：改完之後 `adultLookText` 照新的寫。

**丙組也做**：M6-fix-bugs 的 B072（第 3 節；裁決 9 的一半）、B075、B076、B077、B080、B093、B115。

**丙組的測試**：`npx tsc --noEmit`；`npx vitest run tests/features/M6-quest* tests/features/M6-legend* tests/features/M6-npc* tests/features/M6-npcs* tests/features/M6-creation* tests/features/M6-private-fields* tests/features/M6-body* tests/features/M6-director* tests/features/M6-later* tests/features/M6-fix-quest-people.test.ts tests/boundary/M6-look* tests/boundary/M6-npc* tests/boundary/M6-quest* tests/probe/quest-trace.probe.test.ts tests/repro tests/core/layers.test.ts`。

## 丁組：牆外（cpp-feature；可以拆丁一＝第 6～14、21 項，丁二＝其餘）

1. **深海第二層的首領戰只換首領位**（牆外審查必修 1；CYBERSPACE 8.6；不變式 1161）：`deep/foes.ts:87-89` 的條件加 `p.ref.rank === 'boss'`（照 evergleam/foes.ts:131 的寫法）；其餘位置照海域的生物或碎片。`tests/features/M6-deep.test.ts:330`、`:734` 改成「恰好一隻首領，其餘是海域的生物或碎片」。
2. **重設化身不接假的 deep.end**（牆外審查應修 3；不變式 1162）：`deep/trip.ts:319-328` 的 `afterReport` 要求這份報告之前 `state.ext.deep.run` 存在（run 是這一份清掉的）。測試：去過深海之後在 SKIN 店重設化身，後面沒有 deep.end。
3. **第一層守閘門的是生物**（牆外審查應修 4；W64；不變式 1161）：`foes.ts:90-92`：`p.guard && !p.last` 的首領位只從 `creatures` 挑，挑不到才退回碎片。測試用 `fragment_share: 0.5`（實際資料），種子掃 20 個，閘門的首領位都是生物；`M6-deep.test.ts:318` 那條的假資料改 `fragment_share > 0`。
4. **追蹤度 100 時倒下，沉溺再 +2**（牆外審查應修 5；CYBERSPACE 8.5 拔線表；裁決 2）：netrun 收 defeat 時（`close.ts`），這一區是 trace 區而且追蹤度 ≥ 100，每個倒下的人 `sinkUpChanges(+2)`（不受 `hit_cap` 管；受 `sink_resist` 照通用規則）。沉船帶的 `netrunEnd`（wreck/ship.ts:297-317）若走自己的收尾，同樣補。測試：沉船帶與委託子網各一條。
5. **evergleam 載入檢查的前綴**（牆外審查應修 6）：`evergleam/index.ts:115-121` 的 `${RULE_KIND}：` 改 `${RULE_KIND}/default：`（或規則表的 id）。測試找問題句的那幾條跟著改。
6. **深海戰敗不重複加沉溺**（裁決 1）：`deep/trip.ts` 約 304 行的 `down_sink`：已經因為過載（burnout）被核心加過 +2 的人不再加（照永晝園的寫法；先讀 evergleam 怎麼判斷）。測試：過載倒下的人只 +2，沒過載倒下的人 +`down_sink`。
7. **沉溺區事件的單次上限**（裁決 2；B092；ADR 0022 F6；CYBERSPACE 8.1）：
   - netrun 宣告掛點 `netrun.event_sink`（`declare module` 寫在 netrun；payload `{ state, run, draft }` → `{ plus: number; label: string } | void`）。
   - netrun 的 `report.before`：這一趟在沉溺區、草稿是事件時，每個人把草稿裡正的沉溺加總，加上各回答的 `plus`，目標 `min(總和, hit_cap)`；差值為正用 `sinkUpChanges` 補，為負補一筆負的 `actor.track`，並寫一句「單一來源一次最多 +N，多的 M 點不算。」。不在沉溺區的事件不動；戰敗結算不夾（裁決 2）。
   - deep：拿掉 `trip.ts` 約 351 行 `ownBefore` 對事件另加漲潮 `sinkUpChanges(plus)` 的那段，改成回答 `netrun.event_sink`（漲潮時 `{ plus: 1, label: '漲潮' }`，照現在的數字）。注意不變式 1182（deep 的 `report.before` 是合成處理函式），合成那一段照舊。
   - 轉正 `tests/boundary/B092-deep-event-sink-cap.test.ts`（三組 `it.fails` → `it`）。不變式一條。
8. **沒有安全點的層：拔線的原因句**（裁決 3；CYBERSPACE 8.1、8.9）：`netrun/unplug.ts` 56、58、63、147 行的「只能走到安全點」：這一層（這張圖）沒有安全點時改成「這一層不能再拔線。」，有安全點照舊。永晝園的休息室照舊不是安全點（只確認，補一條測試：站在休息室拔線照常要檢定）。
9. **直播能在哪裡開**（裁決 4；CYBERSPACE 8.6）：只補測試（`M6-fix-outside.test.ts`）：深海、群落、沉船帶裡 `live` 的開播沒有被擋；永晝園裡被擋（原因句照現在的）。測出被擋就列回報，不改 live。
10. **事件從街上開進固定子網：回到出發的那一格**（裁決 5；B074；ADR 0022 F7；CYBERSPACE 8.10）：netrun 開一趟時，人站在一張不是網內的格子圖上，記 `run.from = { map, sheet, x, y }`（存在這一趟的 run 裡）；`dig.ts` 約 390 行收尾時，有 `from` 而且那一張地圖實例還在就放回那一格，否則照舊 `map.at → null`。潛入裡開的不記。測試：照 `tests/smoke/m6-sites.test.ts:155` 的情境寫在 `M6-fix-outside.test.ts`（冒煙那條由甲二轉正）。
11. **群落裡放行任務線**（裁決 9；B073；審查必修 2 的一半）：`colony/index.ts` 約 164～168 行照現有寫法，替自己向潛入（`ACT_DIVE`）登記放行 `quest.start` 與 `commit:quest.`，只在 `readVisit(state) !== null`（人在群落裡）時成立。測試：群落裡敲門與任務點不被潛入擋；不在群落的潛入照舊擋。
12. **沉溺區裡事件給的追蹤度整筆拿掉**（B090；要甲一第 2 項）：netrun 的 trace 量表設 `refuse`（沉溺區回「這裡沒有追蹤度。」，照現在 `accepts` 的判斷，約 97 行）。轉正 `tests/boundary/B090-sink-builtin-trace.test.ts`。
13. **固定子網的觸發點帶 `fixed: true`**（裁決 15 的引擎那一半；牆外審查必修 2）：`netrun/walk.ts` 約 45 行的 `fixedHere` 加 `fixed: true`（現在只有 `net`、`floor`）。測試：固定子網的 `enter_floor` 有 `fixed: true`，路線段與深海、永晝園、委託子網的沒有。資料那一半（環礁四件的 `where`）在 M6-fix-data。
14. **事件開打的網內模式**（M6-plan 留「director 的 fight 一律 meat、永晝園事件開的戰鬥不帶 origin.ext.net」；ADR 0022 F5）：
    - `director/run.ts`（約 404 行）開打時問掛點 `director.fight`（`declare module` 寫在 `run.ts` 現有的那一段；payload `{ state, event, setup }` → `{ setup: Partial<BattleSetup> } | void`），回答照順序疊在預設（`mode: 'meat'`）上。
    - netrun 回答：這一趟進行中、人站在這一趟的網內地圖上 → `mode: 'net'` 與 `origin.ext.net`（照 netrun 自己遭遇戰的形狀，先讀 `netrun/fight.ts`）。
    - 測試：街上的事件開打是現實戰；網內（固定子網、永晝園）的事件開打是網內戰、永晝園的給與取照算。`dev/adr/0021` 第十三節接縫表要補一列（寫在回報，總指揮補）。
15. **觸發點 `wall` 與 `evergleam_rest` 有人發**（牆外審查可選 1；EVENTS 3.1）：`wreck/ship.ts` 的 `crossDraft`（越牆那一份）發 `{ point: 'wall' }`；evergleam 的「留一會兒」（休息室）發 `{ point: 'evergleam_rest' }`。照各自現有發觸發點的寫法；測試各一條（報告的 `triggers` 有它）。
16. **deep 的載入檢查查 `dream_foe`**（牆外審查可選 2；不變式 1160 同類）：`deep/index.ts` 的 ready 檢查 `dream_foe` 的敵人 id 存在，查不到丟 ContentError（照 `bosses`、`creatures` 的寫法）。測試一條。
17. **水道圖不被短的蓋掉**（牆外審查可選 3）：`wreck/chart.ts:36-40` 的 `reef_chart` 效果：已經有一張還有效的，`until` 取兩者較大。測試一條。
18. **歡迎回來廳每一場都補血**（M6-evergleam 審出 (j)；W72；CYBERSPACE 8.9 表）：現在只有第一場 +10%，改成每一場（照規格）。不變式 1207 照規格改寫（號碼不變）。測試：連打兩場，第二場開場也補。
19. **永晝園的畫面欄位**（介面審查 M3、S2；M6-ui-evergleam 留 (a)；M6-evergleam 留 (c)）：`evergleam/view.ts` 的視圖加 `boss_name`（層主傾向的名字，從 `tendency_tag` 內容表查，查不到用通用句，不給 id）、`layers`（總層數，從這一趟的圖數）、`origin: boolean`（現在這一層是不是原點）；`tollBlock`、`stayLine` 已經有，確認句子完整（`stayLine` 含傾向那一句）。網內「往下一層」在帳沒結清時灰掉：netrun 的用途清單裡那一項帶 `tollBlock` 當原因（先讀 evergleam 怎麼接 netrun 的往下一層；接不上就列回報）。測試各一條。
20. **暗礁的成功率**（介面審查 S7、S8）：wreck 的過礁預覽（`wreck/view.ts` 或 `reef.ts` 的預覽函式）：`chance` 固定 0～1 的小數（型別註解寫明）；每一位可以協助的人多一欄 `chance_with`（選了他協助之後的成功率，和實際擲骰同一套算法）。測試：`chance_with` 等於選了他之後再算一次預覽的 `chance`。
21. **網內地圖的標記清單**（M6-ui-sites 留 (2) 的 netrun 那一份）：`netrunView` 加 `markers: [{ id, mark, at: { x, y } }]`（這一層所有標記，含沒看過的；沒看過的只給 `mark: 'unknown'`，不洩漏內容）。照 sites 那一份（庚組第 7 項）同一個形狀。測試一條。

**丁組的測試**：`npx tsc --noEmit`；`npx vitest run tests/features/M6-netrun* tests/features/M6-net-maps* tests/features/M6-sites* tests/features/M6-reef-wreck* tests/features/M6-wreck* tests/features/M6-deep* tests/features/M6-colony* tests/features/M6-wall-colony* tests/features/M6-evergleam* tests/features/M6-trace-* tests/features/M6-data-seams* tests/features/M6-fix-outside.test.ts tests/boundary/B090* tests/boundary/B092* tests/boundary/M6-deep* tests/boundary/M6-evergleam* tests/boundary/M6-outside-sink* tests/boundary/M6-trace* tests/repro tests/core/layers.test.ts`；冒煙 `tests/smoke/m6-sites.test.ts`、`m6-whitelist.test.ts` 跑一次看 B073、B074 那兩條是不是已經會過（不改檔）。`m6-outside` 很慢，丁組不跑（甲二拆段）。

## 庚組：畫面欄位（cpp-feature；沒有前置，可以最先做）

1. **編輯台座位數開規則**（M6-fix-carry-ui 留）：`opinion_rule` 加 `desk_max`（1～6 的整數，預設 2＝現在 `opinion/desk.ts:83` 的常數 `DESK_MAX`）；預設、格式檢查、`engine/data/rules/opinion_rules.json` 一起改；`desk.ts` 讀 `DESK_MAX` 的地方（91、96 行一帶與原因句）改讀規則，常數拿掉或只留作預設。測試：`desk_max: 3` 時可以坐三個人，第四個的原因句是「編輯台最多坐 3 個人。」。
2. **`opinionView` 的牌與被動帶說明**（M6-fix-carry-ui 留）：`reserve`、`passives` 的每一項加 `need`（這張牌要什麼才打得出，一句；沒有是 null）與 `out`（打出去會怎樣，一句）；對手的步驟加 `label`（介面現在自己對照）。句子從牌與動作的內容表組，不寫死數字。測試一條。
3. **通用公關的說明由引擎給**（M6-fix-carry-ui 留「prepOf 的 pr_generic 備用句」）：`opinion/self.ts` 約 56 行的 `pr_generic` 加 `desc`（文字開在 `opinion_rule`，預設「沒有專屬公關的勢力，找一間通用的公關公司上場。」）；介面那邊的備用句由 M6-fix-ui 拿掉。測試一條。
4. **頻道編制的候選人**（M6-fix-carry-ui 留）：channel 匯出 `staffCandidates(k, state, role)` → `[{ id, name, block: string | null }]`（`staff.ts` 的指派檢查同一套；`busyBy` 的原因照用）。測試一條。
5. **一集預覽帶事件**（M6-fix-carry-ui 留）：`episodePreview`（`channel/episode.ts:571`）加 `events: [{ id, name, chance }]`（這一集可能抽到的事件與機率，照實際抽的那一套算）。**做得到才做**：若抽事件的算法要先擲骰才知道候選，就只給候選的名字、不給機率，回報寫明。
6. **貞網局敵意的下限剩幾天**（M6-fix-carry-ui 留）：`hostilityView`（`security/standing.ts:186`）每一列有期限下限時加 `floor_days`（剩幾天到期；永久下限是 null）。測試一條。
7. **要地與區域的標記清單**（M6-ui-sites 留 (2)；介面可選 7）：`siteView`、`areaView` 加 `markers: [{ id, mark, at: { x, y } }]`（這一層所有標記，含沒看過的；沒看過的只給 `mark: 'unknown'`）；形狀與丁組第 21 項相同（兩組各寫一份，型別名 `MarkerView`，各自定義、不互相 import）。測試一條。

**庚組的測試**：`npx tsc --noEmit`；`npx vitest run tests/features/M5-opinion* tests/features/M5-channel* tests/features/M6-sites* tests/features/M6-fix-views.test.ts tests/data tests/repro tests/core/layers.test.ts`。

## 驗收（每一組）

- `npx tsc --noEmit` 0 錯；上面列的測試全綠（紅燈逐條寫是不是這一組造成的）；這一組負責的 `it.fails` 都已改成 `it`。
- 每一項至少一條行為測試（測行為；掃原始碼的測試只留負向檢查，例如「work、contract 不讀 `ext.gear`」）。
- `tests/repro` 的固定檔不重錄就過；行為真的改變而必須重錄的，逐份寫原因（甲二統一處理，這裡只列）。
- 不變式照號段追加；`dev/adr/0022` 文末寫這一組的實作補記。

## 設計書要跟著改的（總指揮照回報同步）

- 乙：CRAFTING 15.1（被拆只拆背著的，暫定）、15.3／15.5（耐久寫回與狀態、`mech_hull_battle`）；SKILL_TREES 機師「整備」（寫 `mech_hull_battle`）；ITEMS 鵲橋（`links: 1`）；DATA 的 `mech_frame.links`、`mech_rule.em_cap`、條件 `dress_locked`、效果 `undress` 的 `prefix`／`except`、效果 `mech_grant.pilot` 收 `$pc`；EQUIPMENT 4.1（快取格同一件的分配，B078）；EVENTS 2.4.2（收起來的衣物不能賣、改、染；`dressLock` 在存檔規則）。
- 丙：NPC_SYSTEM 7.4（模板上限在玩家要求時也套、會提醒）、9.1（三個設定在存檔規則）；DATA 14.3（`start.rogue` 是流竄 AI 的 id）、14.4（任務點 `dress` 的 `until` 預設是這個任務點）、條件 `roster_fixed`、cast 的 `{ trigger: 'with' }`；DOWNTIME 或 ROSTER 段落「開場夥伴不會被挖走」。
- 丁：CYBERSPACE 8.1（`hit_cap` 只管事件與海況、戰敗結算不夾；沒有安全點的層原因句）、8.5（100 倒下 +2 實作了）、8.6（深海、群落、沉船帶可以直播；第一層閘門是生物、第二層一隻首領）、8.9（休息室不是安全點；歡迎回來廳每場補；全本的層 4 出口鈴在 M6 不存在——牆外審查可選 6）、8.10（`run.from`）；W76 的 +2 改成和 8.9 一致；EVENTS 3.1 觸發點表補 `wall`、`evergleam_rest`；dev/adr/0021 第十三節補 `director.fight`、`netrun.event_sink`；DATA 14.x 群落「`deep_rule.colony_sink` 與 `colony_rule.enter_sink` 兩個都留」（M6-deep 留 (d)，本批不合一）。
- 庚：OPINION（`desk_max`）；DATA 的 `opinion_rule.desk_max`。

## 附錄一：M6-plan「留」的去向（逐條）

| 出處 | 條目 | 去向 |
|---|---|---|
| 介面盤點（fix-carry-ui） | opinionView need／out、對手步驟、`desk_max`；channel 候選人；dye 報價；hostilityView 下限天數；episodePreview.events；pr_generic | 庚 1～6、乙 13 |
| 同上（ui-mech） | hullPartPick `hint.desc`；機甲專屬圖示；唯讀 battleView | 乙 11；圖示：美術（不排）；甲一 11 |
| mech-own 補充 | 載具的 `vehicle.call`、`has_vehicle` | M7（裁決 12） |
| mech-own 補充 | 夥伴無人機連結量看哪一階 | 已裁（M6-mech-garage），不排 |
| npc-rel 補充 | shell AI 人物資料用 `npcDescOf`／`npcView` | 甲一 12 |
| npc-rel 補充 | ui-quest 的 `npc_topic`、關係標籤確認、好感被夾標記 | 已在 M6-ui-people／ui-quest 做；被夾提醒是丙 3 |
| npc-rel 補充 | 中間人 `fd_` 旗標、`affinity_gates` 內容 | 內容匯入（不排；M6-fix-data 不寫內容） |
| 已知紅燈 | invariants-doc、repro 漂移、channel_rule、npc_rule、scout 逾時、B022 | 甲二 4、5；甲一 13（時限）；資料不一致已由 M6-data-rules 處理，甲二確認 |
| quest-run 留 | `combat.map` 消費者、`alt`、`closed.why: failed`、`netfight` | **要使用者定**（附錄二） |
| quest-run 留 | DATA 14.4／14.10／14.11 同步 | 總指揮（設計書） |
| npc-life 留 | 核心 SaveRules | 甲一 3、丙 4 |
| npc-life 留 | `nl_poached`／`nl_relation` 資料 | 丙 2（`nl_poached` 的排除）、M6-fix-data（`nl_relation`，裁決 10） |
| npc-life 留 | NPC_SYSTEM 9.2 的 `intimacy` 例子 | **要使用者定**（附錄二；建議改例子） |
| npc-life 留 | 原因句露鍵名；`rogue_door` 型別 | 甲一 5、丙 5；甲一 10 |
| legend 留 | 真的委託撤退 | 丙 1 |
| areas 留 | `hazard`、`alarm_minutes` | `alarm_minutes` 已定 M6 不做；`hazard` **要使用者定**（附錄二） |
| areas 留 | 垃圾滑道搬成正式 area | M6-fix-data（裁決 16） |
| body 留 | 身材帶依勢力／職業加權 | 不排（內容；建議 M7 與勢力資料一起） |
| dress 留 | (a) 賣／改的擋；(b) dress_lock；(c) quest 的 dress；(d) 夥伴離隊帶鎖 | 乙 7；甲一 3＋乙 9；丙 9；(d) M6-partner-work 已做，甲二確認 |
| dress 留 | 契約規矩的服裝抗拒流程 | **要使用者定**（附錄二） |
| ui-garage 留 | (a) 入口；(b) 載具；(c)「出發前」檢查 | 乙 11；M7（裁決 12）；M6-fix-ui |
| ui-garage 設計書同步 | 大修畫面的零件清單、器靈訂閱顯示 | **要使用者定**（附錄二） |
| partner-work 留 | (a) cast `with`；(b) 身分條件；(c) describe；(d) home 店內班；(e) `partner_affinity`；(f) 畫報系 id | 丙 7；**使用者**；乙 10；不排（home 小單，M7）；已有（M6-data-rules）；**使用者** |
| netrun-sink 留 | (a) netcombat 的 `jack_out` 不走拔線檢定 | 不排（要改 netcombat 與核心的戰鬥內拔線；列 M7） |
| netrun-sink 留 | (b) UI 接壓力條、拔線；(c) 全隊拔線讀法；(d) 戰鬥內被抓走 | 已在 M6-ui-outside；**使用者**；照現狀（不加特例） |
| net-maps 留 | (a) 暫定讀法；(b) colony 發 launch；(c) 單向鏈路等；(d) `alarm_minutes` | **使用者**看；已在 M6-colony 做；M6 不做；M6 不做 |
| ui-quest 留 | (1)(2)(4) 入口；(3) 線索牆；(5) 鍵名；(6) 世界旗標宣告；(7) `$pc`；(8) `dress until` | 丙 8；拿掉（裁決 14）；丙 5；不排（設計待定，列給使用者）；乙 12；丙 9 |
| ui-quest UI 留 | 貼文「接」、等待小視窗、`ui/src/lib` 舊檔 | M6-fix-ui |
| evergleam-foes 留 | (a) 灌 ×1.5 加算；(b) 形象 A／B 指向；(c) mark 資料；(e) unbind AI、沉積掉落；(f) ENEMY_ROSTER 數值 | (a) 接受加算（寫進 ADR 0022 補記：本批不改核心乘算）；(b) **使用者**；(c)(f) 內容匯入；(e) 沉積掉落：M6-fix-data（裁決 7），`net.unbind` 的 AI 不排 |
| reef-wreck 留 | (a)～(g) | (a) 已由 trace-scope 處理；(b) M6-fix-data（裁決 7）；(c)(e) 白箱（M6 收尾的白箱沒走到，列 M7 白箱）；(d) 照現狀；(f) 無害；(g) **使用者**看 |
| ui-sites 留 | (1) 圖示；(2) 標記視圖；(3) 示意包沒有任務線指到 site；(4) `dungeonEventMult` 改名 | 美術；丁 21、庚 7；冒煙已補；M6-fix-ui 決定（見那張） |
| trace-scope 留 | (a) 委託內海段不發 `enter_floor`；(b) 死角借 `r`；(c) 漩渦碎片出現點；(d) 雜訊包帶進戰鬥；(f) UI；(g) 警報節點；(i) m2-world 舊紅 | (a) **使用者**；(b) 照現狀；(c)(d) M6-fix-data；(f) 已做；(g) 總指揮（設計書）；(i) 甲二確認 |
| deep-seas 留 | (a) 扣探索回合的入口；(b) 冷卻標籤；(c) `setOut`；(d) 資料；(e) 按鈕；(f) 合成處理函式 | (a)(b)(c) 不排（M7）；(d) 已由 M6-data-rules 做，M6-fix-data 確認；(e) 已在 M6-ui-outside（留 (c) 接在角色內海分頁）；(f) 丁 7 照它 |
| wall-colony 留 | (a) 渡口資料；(b) rogue_ai 中間人欄位；(c) ferry 畫面；(d) 四軸群落拔線；(e) event_scope | (a) M6-fix-data（`ns_wall_ferry` 的 `when`）；(b) 不排（內容匯入時定）；(c) 已在 M6-ui-outside；(d) 照現狀；(e) 已有 |
| trace-trigger 留 | (a)～(d) | 照暫定；(c) `net` 範圍的 `trace` 不登記；(d) 甲二確認 |
| ui-outside 留 | (a)～(f) | (d) 示意包換掉：M6-fix-ui；(e) 美術；(f) 總指揮發布時清；其餘照現狀 |
| evergleam 留 | (a) setup 兩個欄位；(b) lock DC；(c) 帳沒結清不灰；(d) habit id；(e) `spot` 進存檔；(f) M6 不做；(g) 白箱；(i) 慢測試 | (a) 不排（繞法可用，列 M7）；(b) **使用者**；(c) 丁 19；(d) **使用者**；(e) 不排（M7）；(g) 列 M7 白箱；(i) 甲一 13 |
| evergleam 審出 | (j) 每場補血；(k) habit 7／14 | 丁 18；M6-fix-data（裁決 6） |
| ui-evergleam 留 | (a) tollBlock／stayLine；(b) 散場結算頁；(c)(d) | 丁 19＋M6-fix-ui；M6-fix-ui（做得到才做）；照現狀 |
| ui-look-merge 留 | (a) 撞號；(b) `adultLookText`；(c) 舊紅 | 已處理（M6-data-rules），M6-fix-ui 確認；甲一 12；M6-fix-ui |
| data-rules 文件同步 | 雜訊包、橡皮擦 `size`；`nt_wreck_vortex`；環礁效果 | M6-fix-data |
| data-seams | netrun 不發 `open`；fight 一律 meat；永晝園事件戰不帶 net；舊紅 7 條 | M6-fix-data 註記（`open` 的兩件改觸發點或標明不觸發）；丁 14；丁 14；甲二 |
| 介面示意去重 | `ns_wall_ferry` 的 `when`；13 隻敵人；示意蓋掉的規則表與 8 位 NPC；`en_demo_ev_*` | M6-fix-data；M6-fix-data（搬進 world）＋M6-fix-ui（拿掉示意的）；M6-fix-ui |
| 收尾提前修 | `churnTick` 同輪重推；開場夥伴（U1） | 丙 2 |

## 附錄二：本批沒有裁到、要使用者定的（總指揮成批問；本批照現狀或暫定做）

1. 戰敗被拆：車上的機甲要不要拆（本批暫定只拆背著的，乙 2）。
2. 任務點 `combat.map`、`alt` 結果、`closed.why: failed`、`netfight` 的語意（M6-quest-run 留）。
3. 契約規矩指定服裝要不要補抗拒流程（設計書原寫「抗拒成功就不鎖」，實作一律鎖）。
4. 成人打工：job 層的「他的身分」條件；第三階段風格 id「畫報系」（M6-partner-work 留 (b)(f)）。
5. 大修畫面列零件清單、器靈訂閱在哪裡顯示（ui-garage 設計書同步留）。
6. 全隊拔線「各擲各的，任一人沒過就全隊沒拔成」（M6-netrun-sink 留 (c)）。
7. 固定子網的暫定讀法（M6-net-maps 留 (a)）；牆「全隊」與 W60 回程入口（M6-reef-wreck 留 (g)）。
8. 委託的內海段不發 `enter_floor`，`cm_net_trace30/60/90` 怎麼掛（M6-trace-scope 留 (a)）。
9. 永晝園：lock 的 DC 只看第一層等級；中文傾向標籤的 `habit:` id 格式；形象 A／B 的指向（M6-evergleam 留 (b)(d)、evergleam-foes 留 (b)）。
10. NPC_SYSTEM 9.2 的 `intimacy` 例子（NPC 對 NPC）：補條件或改例子（建議改例子）。
11. SITES 15 節的 `hazard`（建議 M7）。
12. 第一次越牆的下限：「設為 10」還是「+10」（牆外審查可選 7；現在是 +10）。
13. 機甲被打爛的按鈕在戰鬥中灰掉的讀法（ui-mech）、`dungeonEventMult` 改名（ui-sites 留 (4)）——介面那張會照現狀。
14. 「由介面／存檔寫入」的世界旗標要不要一個正式宣告（M6-ui-quest 留 (6)）。
15. 「拿掉一個功能」要不要夜跑全套（審查可選 13；本批不做）。

## 總指揮補充（2026-12-04，庚回報後）

- **丙組加一項**：director 宣告並回答唯讀掛點 `director.preview { state, scope, point, where } → { chance, events: [{ id, name, weight_pct }] }`（走和 `collect` 同一條篩選、不擲骰）；做完後由丙組順手把 channel 的 `episodePreview.events` 接上（庚第 5 項，見 ADR 0022 庚組補記）。
- 庚第 2 項 `foe.steps: [{ id, label }]` 是暫定讀法。
- **使用者第二批裁決（DECISIONS 2026-12-04 第二批）要落地的**：丁組——全隊拔線改成「任一人通過就全隊拔成」（取代各擲各的、任一沒過就全隊失敗）、委託的 `cm_net_trace*` 改用 `trace` 觸發點（若已是則確認）、永晝園 lock DC 照當下那一層等級、第一次越牆下限「設為 10」（`max(0, 10 − 現值)`）；乙組——契約指定服裝補抗拒（成功不鎖）、被拆只拆 `carried`（車上不拆）；介面——大修列零件清單、器靈訂閱在車庫；文件——NPC_SYSTEM 9.2 例子、世界旗標清單。第 2、7 題待使用者看說明後再定。
- **使用者第三批裁決（DECISIONS 2026-12-04 第三批）**：丙組——任務點的「移動」與「戰鬥」分開（任務點可先 `move` 到要地／區域／子網，戰鬥在當下所在地開；`combat.map` 保留為選填覆寫並接上開戰）、`alt` 作第三種結局、`closed.why: failed` 的觸發、`netfight` 從任務點開內海戰鬥並回到任務點；丁組——取消 W60 的「登出丟大件」，大件怎麼登出都帶得走（回程照留但不再綁大件；回程 DC 不再因大件 +2）。設計書：DATA 14.4／14.6／14.10、CYBERSPACE 8.4／8.5 跟著改。
