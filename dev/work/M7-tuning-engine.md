# M7-tuning-engine 調校寫不出來的機制（DOC-DATA-1 E1～E11、DOC-NL-2 DOC2-2；併 M7-small-3、UI-ENGINE-I-1 Q1、Q2）

- 交給：cpp-architect（引擎這一半，已做完）；下游 A 交轉換器（IMP，第 6 節）、下游 B 交 cpp-feature（netcombat，第 7 節）、下游 C 交 cpp-architect（M7-skill-mech-a 之後，第 8 節）、下游 D 交 cpp-ui（第 9 節）、下游 E 交內容代理（第 10 節）
- 目標：LEWD_SYSTEM 第 4 節七個調校的機制都寫得出來（第 1～10 條）；渴求・Endless 拔不掉、只能換成一般版；事件寫得出 `$a.quest`；事件的正文與選項不露代號；委託結算留下評價明細
- 規格出處：dev/work/DOC-DATA-1.md 第 4 節（E1～E12）與總指揮審定（DD-4 甲、DD-5 甲、DD-6 甲、E12 交 IMP）；docs/systems/LEWD_SYSTEM.md 第 4 節「缺的數字與名單」第 1～11 條；dev/work/DOC-NL-2.md DOC2-2；dev/work/M7-engine-I.md GI-3；dev/work/UI-ENGINE-I-1.md Q1、Q2 與總指揮審定
- 決定：dev/adr/0059；不變式 2609～2626（dev/invariants.md「M7-tuning-engine」一節）
- 範圍外：core/battle/**、features/netcombat/**（M7-skill-mech-a 改動中，第 8 節、第 7 節）；docs/content（DOC-EV7）；ui/、tools/；E12（IMP，已由 IMP-29 加進 dict）

## 1. 各項的狀態

| 項 | 機制 | 狀態 | 寫法（細節見 ADR 0059） | 不變式 |
|---|---|---|---|---|
| E1 | 被注視的場合 | 做完（netcombat 的群眾交下游 B） | 核心掛點 `audience`；live、scene 回答；channel 的舞台在節目檢定自己帶；條件 `watched { min_tier? }` | 2609 |
| E2 | 觀眾越多越高 | 做完 | 累加式標籤 `audience:1`、`audience:2`（不做衍生數值 `audience_tier`，理由見 ADR 第一節） | 2609、2610 |
| E3 | 沒人看定力 −2 | 做完 | `cons` 寫 `if: [not watched]` | 2610 |
| E4 | 豔名加倍 | 做完 | 開關 `fame_double` → 數值 `fame_gain_pct` +100（features/lewd 定義）；社群的每週上限改比點數 | 2611 |
| E5 | 指定的人、協力 +4、擋傷害 | 做完 | `tuning.target`（person｜ally）、`$target`；`assist_vs.$target`、`check: { vs: '$target' }`；開關 `guard_target` | 2612、2613、2614、2622 |
| E6 | 對那個人的馴化 +30 | 做完 | `cons: [{ stat: 'docility_vs.$target', amount: 30 }]`；契約的抗拒、場景的主動權讀它 | 2613、2620 |
| E7 | 冰后的三種抵抗 | 做完（tease 暫放 features/combat，搬回核心交下游 C） | `resist_lure`（tease、persuade）、`resist_lace`（新；對手帶 lace:pink） | 2615 |
| E8 | 親密不降沉溺 | 做完 | 開關 `no_intimacy_anchor`（單位標籤，scene 的 planSink 讀） | 2616 |
| E9 | 餘韻沒有正面 | 做完（先由 tuning 的戰鬥修正抵掉，搬回核心交下游 C） | 開關 `afterglow_none`（單位標籤） | 2617 |
| E10 | 帶潛、機甲、搭檔 | 做完 | `carry`（deck，late 提供者）、`mech`（mech）、條件 `ally_near`；`addCheckTags` 的 `late` | 2618、2623 |
| E11 | 搭檔過載 | 做完 | 開關 `partner_overload`（掛點 overload；DD-4 甲） | 2619 |
| E12 | 靜水的原型版 | IMP（不在本單） | dict 已有 `tn_still_water_proto` | — |
| DOC2-2 | 拔不掉、換成一般版 | 做完 | 效果 `tuning_fuse { id, to?, dc? }`（`ext.tuning.fused`）；動作 `tuning.swap` | 2621 |
| M7-small-3（GI-3） | `$a.quest` | 做完 | npcs 的 `questOfNpc`；`director.role` 答 `quest` | 2624 |
| Q1 | 事件文字的代號 | 做完 | director 的 `fillNames`；eventView、event.choose、通知 | 2625 |
| Q2 | 結算的評價明細 | 做完 | `PayoutRecord.rating_parts`、`client_upset` | 2626 |

**不變式的號碼**：派工給的 2589 起，已被同時進行的 M7-skill-mech-a 用到 2608，所以本單用 2609～2626。

## 2. 介面

核心（`engine/src/core`，從 `src` 匯出）：
- `audienceOf(k, state, actor): { tier, by[] } | null`、`audienceTags(tier)`、`AUDIENCE_TIER_MAX`；掛點 `'audience': [{ state, actor }, { tier, by } | void]`（core/state/hooks.ts）。
- `vsStat(stats, state, actor, prefix, other)`、`assistFrom(stats, state, roller, helpers, skill): { by, value } | null`、`ASSIST_VS_PREFIX`、`DOCILITY_VS_PREFIX`（core/rules/vs.ts）。
- 標籤常數 `WATCHED_TAG`、`AUDIENCE_TAG_PREFIX`、`CARRY_TAG`、`MECH_TAG`、`RESIST_LURE`、`RESIST_LACE`、`LACE_PINK_TAG`、`TEASE_TAG`、`NO_INTIMACY_ANCHOR`、`AFTERGLOW_NONE`（core/rules/tags.ts）。
- `k.stats.addCheckTags(owner, fn, { late: true })`；條件 `watched`、`ally_near`；被動效果 `{ check: { vs } }` 只寫 vs。

功能：
- tuning：`targetChoices(k, state, actor, kind)`（畫面的選人清單）、`targetProblem`、`swapProblems`／`swapBlock`／`swapQuote`／`swapDraft`（報告 `tuning.swap`，outcome `swapped`｜`failed`，timeline 帶 `tuning.roll`）、`InstallOpts.target`；`bridgeView().slots[].target`、`.fused { to?, to_name?, dc?, text }`；`tuningList()[].target`。常數 `TUNING_SWAP_ACTION`、`TUNING_SWAP_DC`、`TUNING_FUSE_EFFECT`、`TUNING_TARGET_KINDS`、`TUNING_FAME_GAIN_STAT`。
- lewd：`FAME_GAIN_STAT`（`fame_gain_pct`，0～300）。
- channel：`STAGE_AUDIENCE`、`stageAudience(size)`。
- deck：`carryTags`（features/deck/lend.ts）。
- director：`fillNames(text, names)`。
- npcs：`questOfNpc(k, actor)`。
- fixer：`ratingPartsOf(raw)`；`PayoutRecord.rating_parts?`、`client_upset?`。

資料：
- `tuning` 多 `target`、`cons`；flags 多 `fame_double`、`guard_target`、`no_intimacy_anchor`、`afterglow_none`、`partner_overload`；`tuning_rule` 多 `swap { price, minutes }`（預設 450、120）。
- 效果 `tuning` 多 `target`；新效果 `tuning_fuse`（AI 不能用）；`social.post` 多 `fame_pts`。
- 參數表：condition/watched、condition/ally_near、effect/tuning_fuse；effect/tuning 多 target（data/schemas/params）。

## 3. 改了哪些檔

- 核心：`engine/src/core/rules/{audience,vs,tags}.ts`（新）、`core/rules/{kernel,stats,passive,index}.ts`、`core/state/hooks.ts`、`core/kernel.ts`（條件 ally_near、豁免的 resist_lace）。
- 功能：`features/tuning/{index,model,install,effects,passive,battle,view}.ts`、`features/lewd/index.ts`、`features/social/{model,post,ops}.ts`、`features/live/{conditions,index}.ts`、`features/scene/{audience(新),index,close,model}.ts`、`features/channel/episode.ts`、`features/contract/draft.ts`、`features/director/{run,flow,seams,tokens,index}.ts`、`features/quest/run.ts`、`features/combat/ops.ts`、`features/deck/{lend,index}.ts`、`features/mech/active.ts`、`features/npcs/index.ts`、`features/fixer/{model,index,pay}.ts`。
- 資料：`engine/data/schemas/params/{condition/watched,condition/ally_near,effect/tuning_fuse}.json`（新）、`params/effect/tuning.json`、`params/index.ts`、`schemas/tuning.json`、`schemas/tuning_rule.json` 的範例。
- 文件：`docs/systems/LEWD_SYSTEM.md` 第 4 節（「引擎的寫法」一段）、`docs/systems/CHARACTER.md` 4.5 節（情境標籤的表、單位標籤與 check 的讀法）。
- dev：`dev/adr/0059-…md`、`dev/invariants.md`、本檔。

## 4. 跟著改的既有測試

- `engine/tests/features/M2-fix-bugs.test.ts`：B022 的 AI 不能用的效果清單多 `tuning_fuse`（字母序，在 tuning 與 tuning_remove 之間）。
- `engine/tests/data/paramWorld.ts`：參數表範例世界多 `tn_x_plain`、`tn_x_target`（tuning_fuse 的 to、tuning 的 target 範例要指得到）。
- M7-perk-stats 的原始碼測試比對 channel 的 `show.venue === 'stage' ? ['stage'] : []` 那一段字面：照原樣保留（舞台級距另外接在後面）。

## 5. 測試結果

- 新測試 `engine/tests/features/M7-tuning-engine.test.ts`：40 條全過。
- 指定的一組（M7-tuning-engine、M4-tuning、M4-tuning-quiet.whitebox、M5-social、M7-perk-stats、M7-engine-I、M2-fix-bugs、tests/data、tests/core/layers、tests/smoke/invariants-doc）：40 個檔、866 條全過。
- 多跑的相關功能（檔名含 scene、live、channel、director、quest、contract、fixer、lend、social、lewd、npc、engine-I、engine-H、perk、crowd、event 的 60 個檔；含 combat、deck、netrun、mech、M7-DD、carry 的 45 個檔）：2413 條、1413 條全過。
- 介面（只跑、沒改）：`ui/tests/engineI/UI-ENGINE-I-1.test.ts` 與檔名含 tuning、body、event、commission、social、director、scene、clinic 的 11 個檔：222 條全過。
- `npx tsc --noEmit`：0 錯。`python3 tools/docs/check.py`：0 個問題。
- 下游的驗收（`npm run test:pending`，照預期失敗）：`M7-tuning-engine-import` 5 紅 3 綠（綠的是格式與「EXPECTED 載得進引擎」）、`M7-tuning-engine-battle` 5 紅 1 綠（現實的餘韻照算，回歸用）、`M7-tuning-engine-crowd` 2 紅 1 綠（不回答的情形，回歸用）。crowd 用一個假的回答者試過三條全綠。

## 6. 下游 A：轉換器（IMP：tools/import/tuning.py、dict/tuning_effects.json）

- 交給：轉換器的負責人
- 目標：聚光、忠犬、冰后、共鳴四筆照 LEWD_SYSTEM 第 4 節第 1～10 條寫成資料，不再是 engine-gap
- 規格出處：docs/systems/LEWD_SYSTEM.md 第 4 節（含「引擎的寫法」一段）；dev/adr/0059
- 可以改的路徑：`tools/import/tuning.py`、`tools/import/dict/tuning_effects.json`、重跑後的 `tools/import/out/tuning.*`
- 可以用的介面：資料欄位 `target`、`cons`、上面五個 flags；被動效果的 `check.vs`、條件 `watched`、`mech_active`、`ally_near`；數值 `assist_vs.$target`、`docility_vs.$target`
- 要做的：
  1. dict 的每一筆多兩個可以寫的欄位 `target`（'person'｜'ally'）與 `cons`（陣列）；tuning.py 有寫才照抄進產出（表上的七列與原型版兩條路都要）。
  2. 四筆照 `engine/tests/pending/M7-tuning-engine-import.test.ts` 的 `EXPECTED` 寫；flags 合併原有的（冰后的 `sink_resist` 留著）。
  3. gaps 拿掉已經寫得出來的句子；忠犬「他死了或背叛時沉溺大漲」是事件的效果，可以留著（unresolved 只剩這一句）。
  4. （可選）渴求的原型 `tn_craving_proto`（QUESTS〈門前〉的「渴求・Endless」）：每 8 點 +1、`afterglow_double`、`no_load_decay` 寫得出；「沉溺每週 +2」「每場第一次過載退 2 點行動點」「裝著時沉溺的下限 +2」寫不出，列 gaps（見問題 TE-5）。
- 不可以做的事：改引擎；猜數字（表上沒有的照 gaps 報）
- 驗收測試：`engine/tests/pending/M7-tuning-engine-import.test.ts` 全綠（`npx vitest run --config vitest.pending.config.ts M7-tuning-engine-import`），之後搬到 `engine/tests/data/`
- 完成時回報：改了哪些檔、check-pack 結果、還剩的 gaps

## 7. 下游 B：cpp-feature（netcombat 的群眾回答 audience）

- 交給：cpp-feature（等 M7-skill-mech-a 交還 features/netcombat 之後）
- 目標：內海戰鬥的「圍觀」與「召集」讓場上的人被看著（LEWD_SYSTEM 第 4 節第 1 條「戰鬥裡場上有圍觀的人」）
- 規格出處：LEWD_SYSTEM 第 4 節第 1 條；CYBERSPACE 6.9 節；dev/adr/0059 第一節
- 可以改的路徑：`engine/src/features/netcombat/`（建議新檔 `audience.ts`，在 `index.ts` 的 install 裡呼叫）
- 可以用的介面：`k.hooks.on('audience', OWNER, ({ state, actor }) => …)`（core/state/hooks.ts，回答 `{ tier: 0, by: 'netcombat' }` 或 undefined）；`modeOf(k.content, battle.mode)?.layer`、`onField`（core）；群眾的鍵 `WATCH`、`RALLY`（features/netcombat/crowdstate.ts）
- 要做的：`state.battle` 存在、戰場是 net、`battle.field` 有 `crowd:watch` 或 `crowd:rally`、問的這個人有一個單位在場上 → 回答級距 0。兩邊都算；讀 `state.battle`（施放的那一個行動之內看不到，下一個行動開始算）。核心會照它發 `watched`，不用另外接檢定。
- 不可以做的事：import 別的 L6 功能；在 netcombat 裡自己發 `watched` 標籤（由核心照掛點發）
- 驗收測試：`engine/tests/pending/M7-tuning-engine-crowd.test.ts` 全綠，之後搬到 `engine/tests/features/`；`tests/features/M5-crowd.test.ts` 照舊綠
- 完成時回報：改了哪些檔、測試結果

## 8. 下游 C：cpp-architect（M7-skill-mech-a 之後，core/battle 收尾）

- 交給：cpp-architect（等 M7-skill-mech-a 交還 core/battle）
- 目標：兩件暫放在功能裡的東西搬回核心
- 要做的：
  1. `core/battle/rules.ts` 的 `RESIST_TAGS` 收 `tease: 'resist_lure'`；拿掉 `features/combat/ops.ts` 的 `RESIST_TAGS_EXTRA`（resistOf 照舊一次問齊）。
  2. `core/battle/run.ts` 的 `afterglowPer`：帶 `afterglow_none` 的正數一律 0（優先於 afterglow_double），負數照舊；拿掉 `features/tuning/battle.ts` 裡 afterglow_none 的那個修正與 `perLayer`（兩邊都在會抵兩次）。
  3. `core/rules/tags.ts` 與 tuning、combat 檔頭的「之後搬」註解改掉；ADR 0059 第四、六節補一句「已搬」。
- 驗收測試：`engine/tests/pending/M7-tuning-engine-battle.test.ts` 全綠後搬到 `tests/features/`；`tests/features/M7-tuning-engine.test.ts`「2615」「2617」搬的前後都要綠
- （問題 TE-1 若審定 (a)，同一張一起做。）

## 9. 下游 D：cpp-ui

- 交給：cpp-ui
- 目標：介面接上指定的人、焊死與換成一般版、結算框的評價明細
- 規格出處：dev/adr/0059 第二節、第八節；dev/work/UI-ENGINE-I-1.md Q2
- 可以改的路徑：`ui/src/stores/engine.ts`（tuning 一段、fixer 或 commission 一段）、`ui/src/components/body/TuningPanel.vue`、`ui/src/dialogs/ClinicDialog.vue`、`ui/src/screens/CommissionScreen.vue`、`ui/src/lib/commissionView.ts`，與對應的 ui/tests
- 可以用的介面（engine/src/features/tuning、fixer）：
  - 裝：`tuningList()[i].target`（'person'｜'ally'；有寫就要先選人）→ 選人清單 `targetChoices(k, state, pc, kind)`（`{ id, name, party }[]`，已經照規則篩過、隊上的在前；畫面只列這份）→ `installQuote`／`installBlock`／`installDraft` 的 opts 帶 `target`。沒選人時 `installBlock` 回「要指定一個人」那一句。
  - 槽：`bridgeView().slots[i].target`（`{ id, name }`：指定的人）、`.fused`（`{ text, to?, to_name?, dc? }`：焊死；`text` 是給玩家看的那一句）。焊死的拆不掉（`removeBlock` 回原因句）。
  - 換成一般版：`fused.to` 有寫才顯示按鈕；`swapQuote(k, state, { actor: pc, id })` 給 `price`、`minutes`、`dc`、`chance`（0～1）、`to_name`、`roller`；`swapBlock` 是灰掉的原因；`swapDraft` 提交（報告 `tuning.swap`，`outcome.result` 是 `swapped`｜`failed`；timeline 有一拍 `tuning.roll` 帶檢定）。
  - 結算框：`PayoutRecord.rating_parts`（`Record<string, number>`，只有整數）與 `client_upset`；`ratingPartRows` 現在吃 `close.parts` 的形狀，要接受這一份（只列不是 0 的項，`client` 是「雇主不滿 −1」）。
  - 事件文字：引擎的 `eventView` 已經把正文、選項、鎖著的原因換成名字（Q1），介面不用另外換。
- 不可以做的事：在介面判斷誰能被指定、焊死能不能換（都問引擎）；改 engine/
- 驗收測試（cpp-ui 自己寫在 ui/tests，本單碰不到 ui/）：
  1. 調校清單裡要指定人的那一個，按「裝」先跳選人，清單等於 `targetChoices`；選了之後裝上，槽上顯示指定的人。
  2. 焊死的槽顯示 `fused.text`，沒有「拆」；寫了 to 的有「換成〈to_name〉」，顯示價錢、時間、DC 與機率；換完（swapped）槽換成 to，failed 時槽不變、錢照扣。
  3. 委託做完的結算框列評價明細，有 `client_upset` 時多「雇主不滿 −1」；沒有明細時不畫。
  4. AI 關閉時，事件正文與選項沒有 `$` 開頭的代號。
- 完成時回報：改了哪些檔、測試結果、`vue-tsc`

## 10. 下游 E：內容（docs/content；本單不能改）

- `LURE_EVENTS.md` `wa_col_welcome`：敲門的 `start_quest { quest: rg_mommy }` 可以改回 `start_quest { quest: $a.quest }`（M7-small-3 完成；登場是 `pick` 的那位，換不到線時那一筆略過）。
- `QUESTS.md`〈門前〉`rg_queen_end_open` 的報酬：渴求・Endless 寫成兩筆效果 `tuning { id: tn_craving_proto }`、`tuning_fuse { id: tn_craving_proto, to: tn_craving, dc: 22 }`。
- 事件正文可以放心寫 `$a`、`$a.faction`、`$a.quest`：AI 關閉時引擎換成名字（屬性查不到時是「名字.屬性」，內容要避免寫查不到的屬性）。

## 11. 問題（TE）

### TE-1　戰鬥裡，被動效果的 check 只看豁免自己的標籤（聚光、共鳴在戰鬥裡吃不到）
- **前因後果**：核心把被動效果的 `{ check }` 接進戰鬥只有一處：豁免（`core/kernel.ts` 的 save 修正），而且只拿豁免自己帶的標籤（`q.tags`，例如 resist_control），不看基本功、屬性，也不看情境標籤（`run.checkTags` 的 net、hurt、watched、carry、mech）。特質（perks）自己的那一套已經看全部的情境。結果：聚光的 `watched` +2、共鳴的 `carry` +2 在戰鬥的豁免裡都不算；共鳴的「開著機甲時操縱與同步 +2」（`check.skills` ＋ `mech_active`）在任何地方都不算（mech_active 只在戰鬥裡成立，戰鬥的豁免又不看 skills）。ModQuery 已經帶 `attr`、`skill`（M7-perk-stats），改的地方在 core/kernel.ts 與 core/rules/passive.ts，不在 core/battle。
- **選項**：(a) save 修正照特質的做法：標籤用 `q.view.checkTags(q.unit, q.tags, q.other, { attr, skill })` 加對手的單位標籤，再帶 `skill`、`attr`、`target`；`checkParts` 多收 tracks，`per` 用單位當下的軌道值（現在讀角色的，戰鬥裡會舊）；(b) 只帶 skill 與情境標籤，不帶 attr（渴求的「所有檢定」寫的是 `check.attrs`，帶了 attr 就會算進每一次豁免）；(c) 維持，共鳴的機甲那一條改寫成戰鬥修正（但「操縱與同步」不是修正種類，寫不出）。
- **建議**：(a)。規格寫的是「所有檢定」「檢定 +2」，戰鬥的豁免也是檢定；(b) 會讓渴求在戰鬥外與戰鬥裡不一致。影響：義體、沉溺分段、調校裡寫 `check` 的被動效果開始在豁免裡算（要先掃一次現有資料估量）。審定後併進下游 C 一起做，附驗收測試。

### TE-2　舞台的節目用定力檢定時，聚光的 +2 與「沒人看 −2」會同時算
- **前因後果**：舞台的節目沒有「正在演」的狀態（一次提交就演完），所以 channel 只在節目檢定自己的標籤裡帶 `watched`，掛點 `audience` 不知道。條件 `watched`（cons 的 `if`）看的是掛點，節目裡看起來還是沒人看。節目的基本功由內容寫（`show.skills`），寫了 composure 才會遇到。
- **選項**：(a) 維持，內容的節目不用定力；(b) channel 在節目結算期間暫時回答掛點（要在提交前後設一個暫時的狀態）；(c) 被動效果的 `if` 也看這次檢定的標籤（條件拿得到 ctx.tags；改動大）。
- **建議**：(a)。現在的節目沒有用定力的；真的需要時再做 (b)。

### TE-3　換成一般版的價錢、時間與擲的人是暫定
- **前因後果**：DOC2-2 只寫「改造師、義體學 DC 22」。價錢 450、時間 120 分鐘（規則表 `tuning_rule.swap`，可以蓋）與「主角擲」是本單定的。
- **選項**：(a) 維持；(b) 照裝的價錢的倍數算；(c) 由診所的改造師（NPC）擲。
- **建議**：(a)，平衡階段再看。

### TE-4　現實裡「門口擠滿圍觀的人」沒有連動
- **前因後果**：LEWD_SYSTEM 第 4 節第 1 條把它算進「人群中」（MEDIA 人氣 60、COMMISSIONS 第 5 節的輿論連動），但引擎的委託連動裡沒有這一種。
- **選項**：(a) 委託的連動多一種，現實的戰鬥開打時在 battle.field 記一個鍵，由 combat 回答掛點；(b) 等委託的輿論連動整批做時再加。
- **建議**：(b)。

### TE-5　原型版的「沉溺下限 +2」與渴求・Endless 的另外兩條沒有引擎
- **前因後果**：QUESTS 的原型版都帶「裝著時沉溺的下限 +2」，渴求・Endless 另有「沉溺每週 +2」「每場第一次過載退還 2 點行動點」。不在 E1～E11，引擎沒有（dict 的 gaps 已經列）。
- **選項**：(a) 開一張小單：核心衍生數值 `sink_floor`（sink 效果夾下限）、`sink_weekly` 改成帶數量、過載退行動點看 mech-a 的過載掛點能不能用資料寫；(b) 內容改寫成寫得出的近似。
- **建議**：(a) 的前兩項（小）；第三項等 mech-a 做完再看。

## 12. 規則確認

- 沒有 commit，沒有 stash；沒碰 ui/、tools/、docs/content、core/battle/**、features/netcombat/**（ui 與 tools 只讀、只跑測試）。
- 所有角色都是成年人；測試裡新增的角色（小白、小葵、旁人、路人）都是成年人。
- 這次沒碰任何玩家匯入的東西。

## 總指揮審定（2026-12-05）

- E1～E11、DOC2-2（焊死、換成一般版）、M7-small-3（`$a.quest`）、Q1（事件文字換代號）、Q2（結算帶評價明細）收下。不變式 2609～2626。
- TE-1：(a)。被動效果的 `check` 照設計書的意思本來就該在豁免裡算：豁免要看全部情境標籤、基本功、屬性、對象，`per` 用單位當下的軌道值。既有義體、沉溺、調校的 `check` 開始在豁免裡生效，算平衡面的變動，列進總表，平衡階段再看數字。併進下游 C（M7-tuning-core，mech-a 之後），附驗收測試。
- TE-2、TE-3、TE-4：照建議維持；TE-3 的暫定數字列總表。
- TE-5：前兩項併進 M7-small-5；第三項等 mech-a 之後再看。
- 下游各段：
  - A（轉換器）交 IMP-26B 追加。
  - B（群眾回答 audience）、C（tease 抵抗標籤、afterglow_none 搬回核心、TE-1）等 mech-a 之後再派。
  - D 開 UI-TUNING-1。
  - E 由總指揮直接改：`wa_col_welcome` 改回 `start_quest { quest: $a.quest }`；〈門前〉牆開的渴求原型寫成 `tuning` 加 `tuning_fuse`。
- 逐列記錄（E）：
  - LURE_EVENTS `wa_col_welcome` 敲門
    - 原本：`start_quest { quest: rg_mommy }`（暫代）
    - 改成：`start_quest { quest: $a.quest }`
    - 為什麼：`$a.quest` 已能寫
  - QUESTS〈門前〉牆開
    - 原本：「拔不掉，只能換成一般的渴求（DC 22）」
    - 改成：同句加上 `tuning_fuse` 的寫法
    - 為什麼：引擎有焊死了
