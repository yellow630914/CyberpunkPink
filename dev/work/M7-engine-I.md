# M7-engine-I（事件轉換要的引擎功能之二：版本物件繼承 default 與照 role 蓋 cast、段落的 patch／more、cast 的 pick、chain 沿用同名的人並先驗條件、`$a.faction`、追他的勢力、後頸的光紋、到了現場的服裝檢查、`contract_term`、`commission_mod`、逾期的指令拉得回來；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/` 的轉換器、`docs/content/` 的事件檔、`core/battle`、`features/abilities`、`features/combat`**；要改內容的列在第 4 節交總指揮，下游的列在第 5 節，附現在會失敗的驗收測試）
- 來由：`dev/work/IMP-26A.md` 的 IM4、IM5、IM6；`dev/work/DOC-EV4.md` 的 BP3、BP8、BP13、Q9／DN7；`dev/work/DOC-EV5.md` 的 BQ16；`dev/work/M7-engine-G.md` 的 GG-6、GG-9；`dev/work/M7-engine-H.md` 的 GH-1、GH-2、GH-4、GH-11。總指揮追加：B022 的封閉清單、DEFEAT_EVENTS 的版本寫法（「請在 ADR 寫清楚版本物件怎麼繼承 default、怎麼覆寫，之後內容會照這個格式改寫」）、`dev/work/DOC-EV6.md` 第 4 節 BR3。
- 目標：事件轉換卡住的第二批引擎缺口補齊：只換人的版本、改一兩個選項的版本寫得出來；挑得出「名冊上的人」「關係軸最高的那一位」；chain 接下去是同一個人；委託裡的 `cm:*` 旗標有效果可換。
- 原則：L6 的功能之間只透過登錄表與掛鉤互相用到（導演不 import npcs、契約、委託）；新的掛點先想第二、第三個功能接不接得上（`director.role`：npcs 答 faction，之後要別的屬性多回一個鍵）。
- 規格出處：新的 [dev/adr/0056](../adr/0056-版本物件繼承default-cast照role蓋-pick挑人同分照種子-chain沿用同名的人並先驗條件-角色屬性代號-commission_mod-逾期的指令拉得回來.md)；EVENTS 2.1、2.4、3.1、第 5 節；DATA 1.1、第 4、5 節；NPC_SYSTEM 第 9 節、13.11 節；LEWD_SYSTEM 7.4 節；COMMISSIONS 第 5 節。
- 可以改的路徑：`engine/src/core/{rules/versions,util/placeholders}.ts`；`engine/src/features/{director,npcs,contract,commission,scene}/`；`engine/data/schemas/{event,npc_life_rule}.json`、`engine/data/schemas/params/effect/{commission_mod,order_state,contract_term}.json`、`engine/data/schemas/params/index.ts`；`engine/data/rules/{npc_life_rules,npc_rules}.json`；文件與 `dev/`；`engine/tests/pending/`、`tools/import/pending/`（只放驗收測試）。
- 可以用的介面：掛點 `director.cast`、`director.bind`（director/run.ts）、新的 `director.role`（director/roles.ts）、`contract.npc_faction`（contract/bind.ts）；核心的 `castForVersion`、`openVersions`（core/rules/versions.ts）、`fillPlaceholders`（core/util/placeholders.ts）；條件 `in_roster`、`gate_waiting`、`tendency_tag`；效果登錄表的 `clamp` 回縮減之後的效果與 notice。
- 不可以做的事：動 `core/battle`、`features/combat`、`features/abilities`（M7-DD7）、`ui/`、`tools/import` 的轉換器（IMP-27）、`docs/content/` 的事件檔（DOC-EV5）；寫舊存檔的遷移；commit、stash。
- 驗收測試：`engine/tests/features/M7-engine-I.test.ts`（不變式 2571～2583，另有「2556（續）」）。
- 只跑：這個測試檔，director、npcs、contract、commission、scene 的 features 測試，`tests/data`、`tests/smoke/invariants-doc.test.ts`；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 版本物件與段落的覆寫（IM5；ADR 0056 第一節）

- `versions.<版本>` 多 `cast`、`requires`；default 以外的版本可以不寫 `text`、`stages`／`options`（照 default）。核心 `castForVersion(entry, version)`：版本的 cast 照 role 蓋（同一個 role 整筆換掉、新的接在後面）；`openVersions` 看合併之後的 cast。導演 `versionsOpen`：篩選開得了而且這一版的 `requires` 成立；`eligibleEvents` 至少一版成立才是候選。
- 段落多 `patch`（`{ 選項 id: OptionPatch }`）與 `more`（新選項），只和 `inherit` 一起寫、不和 `options` 一起寫（director/body.ts 的 `patchOptions`；`PATCH_KEYS`）。
- 欄位表 `event.json`：`$defs.version` 多 `cast`、`requires`；新的 `$defs.version_over`（masc、yuri 用：text 選填、stages／options 不必寫）；`$defs.stage` 多 `patch`、`more`；例子多一筆 `ev_demo_versions_patch`。
- 匯出：`castForVersion`、`versionCastProblems`、`requiresOk`、`versionsOpen`、`PATCH_KEYS`、型別 `OptionPatch`、`VersionDef`（director/index.ts）。

## 2. cast 的 pick 與 carry；chain（IM4／GG-9、BQ16、BP3、BP13；ADR 0056 第二～四節）

- cast 的一位多 `pick: { roster?, gate_waiting?, relation_step?, top_tag?, otherwise? }`（director/cast.ts 的 `pickProblems`、`PICK_KEYS`；欄位表 `$defs.cast.pick`）與 `carry: false`。npcs 的 `castPick` 回答（`topTagPool`：流竄 AI 的傾向標籤排名；同分照種子抽）；templates.ts 多 `lineWaiting`（停在關係線的哪一步）。
- chain 的 launch 多帶 `setup.cast`、`prefer_version`；導演的 `resolveCast` 先看 `carryable`。
- chain 的下一件先驗（director/run.ts 的 `gateChains`）：照套上效果之後的狀態看 `requires`、篩選；開不成的不開，正文多一句、時間軸多一拍 `event.chain_skip`。

## 3. 其餘（BP8、GH-2、GG-6、Q9／DN7、GH-1、GH-4、GH-11、IM6、B022、BR3；ADR 0056 第五～十節）

- **BP8**：核心的代號鍵可以帶屬性（`$a.faction` → 鍵 `a.faction`）；導演宣告 `director.role`（director/roles.ts：`roleAttrs`、`usesRoleAttr`、`withRoleAttrs`），換代號的表用到才問；npcs 答 `faction`。
- **GH-2**：npcs 答 `contract.npc_faction`（`npcFaction`）。M7-engine-H 留下的 `tests/pending/M7-engine-H-npcs.test.ts` 轉綠，搬到 `tests/features/`。
- **GG-6**：規則表 `npc_life_rule.life.chasers`（npc_life_rules.json：injured、arrested → rival；debt → eden；near_sink → suppress）；`npc_life` 觸發點的 where 帶 `chaser`（npcs/life.ts 的 `chaserOf`，npcs/index.ts 匯出）；欄位表 `npc_life_rule.json` 跟上。
- **Q9／DN7**：npcs/genRules.ts 的 `LookContract`、genLook.ts 的 `drawBridgeLevel`、`bridgeMarkLine`；generate.ts 在外貌的句子之後抽，存 `look.bridge_level`、`look.mark_covered`；文字與比例在 `npc_rules.json` 的 `looks.contract`。
- **GH-1**：contract/play.ts 的 `arriveDraft`：回報、侍奉走到那裡時查 dress 規矩的 `wearing`（`DRESS_CHECKED`）；不合：扣滿意、多帶 `rule { rule: dress, at: broken }`、結果 `arrived_dress`。
- **GH-4**：效果 `contract_rule` 改名 `contract_term`（參數表、contract/effects.ts、文件）。
- **GH-11**：新效果 `commission_mod`（commission/mod.ts；參數表 `params/effect/commission_mod.json`）；副本 `Run.event_mods`、`client_upset`；`effectsFor` 加總，`planMeat`、`faceLaunch`、`playScene`、`rate`、`settleDone` 讀；場景 `setup.fit_plus`、`setup.goal_start`（scene/index.ts）。
- **IM6**：DATA 1.1 寫明 `rogue_ai` 的 id 是 `ai_<產品>`。
- **B022**：M2-fix-bugs 的封閉清單對照表多 `contract_relation`、`contract_term`、`order_state`、`commission_mod`。
- **BR3**：contract/effects.ts 的 `recallTarget`、`RECALL_HOURS`（24）：`order_state { to: now }` 先找剛逾期的那一條，拉回照做中、種類照原本的；參數表 `order_state.json` 的說明跟上。

## 4. 內容要改的（交總指揮，給 DOC-EV5 之後的內容單或 IMP-27 之後重跑）

| 哪裡 | 現在 | 改成 | 依據 |
|---|---|---|---|
| LURE_EVENTS.md `wa_col_welcome` | `$a: { gen: {} }`（先固定媽咪）、`start_quest { quest: rg_mommy }` | 登場 `$a: { pick: { top_tag: relation, otherwise: npc_hearthside } }`；敲門的 `start_quest` 先維持 `rg_mommy`（`rg_$a` 還寫不出，GI-3） | BQ16；ADR 0056 第二節 |
| EVENTS_CITY.md 委託副本內的事件 `cm_er_extra_backup` | `flag { key: cm:extra_elite, value: true }` | `commission_mod { extra_elite: 1 }` | GH-11；ADR 0056 第八節的對照表 |
| `cm_rs_cellmate` | `flag { key: cm:extra_minion, value: true }` | `commission_mod { extra_minion: 1 }` | 同上 |
| `cm_hd_suppress_early` | `cm:suppress_elites`、`cm:last_stage_harder` | `commission_mod { suppress_elites: 2 }`、`commission_mod { harder: true }` | 同上（原文「多兩個鎮溺隊的精英」） |
| `cm_as_double` | `cm:last_stage_harder` | `commission_mod { harder: true }` | 同上 |
| `cm_client_extra`、`cm_pr_skeleton` | `cm:client_upset` | `commission_mod { client_upset: true }` | 同上 |
| `cm_ho_plus_one`、`cm_ho_wrong_taste` | `flag { key: cm:fit_start, value: N }` | `commission_mod { fit_start: N }` | 同上 |
| `cm_hp_early` | `flag { key: cm:goal_start, value: 20 }` | `commission_mod { goal_start: 20 }` | 同上 |
| 其餘有 `cm:extra_elite` 意思的旗標（`cm:mech_waiting`「最後一個階段多一個精英：機甲」、`cm:rival_on_site`「最後一個階段多一個精英」、`cm:one_step_slow`「下一個階段多一個雜兵」） | 旗標 | 可以改成 `commission_mod { extra_elite: 1 }`、`commission_mod { extra_minion: 1, stage: next }`（看內容要不要真的影響玩法） | 同上 |
| DOC-EV4 的後續事件（`ev_ad_downed_lantern_after`、`ev_ad_drug_spiked_honey`、`ev_ad_mw_worm_spread_pick`、`ev_ad_out_chastity_pick` 等只由 chain 帶出的） | 照原事件的登場再寫一次 cast | 可以拿掉重複的 cast（chain 帶過來的同名角色沿用；要重抽的寫 `carry: false`） | BP3；ADR 0056 第三節 |
| DOC-EV4 挑定勢力的效果（冠冕區禮儀官的敵對值「hizakura 或 kaleido」寫成緋櫻；竊聽花「那家企業」寫夜鶯） | 寫死的勢力 | 那個人是登場角色、而且有勢力時寫 `key: $a.faction`；沒有登場角色的（竊聽花）維持 | BP8；ADR 0056 第五節 |
| `ct_overdue_report` | `order_state { to: now }` | 不用改（引擎已經拉回剛逾期的那一條）；「篩選」那一句「`pc_unwilling` 關掉時，立刻進行的只會是差事或工作」可以拿掉（拉回的是照做中、不是強制） | BR3；ADR 0056 第十節 |
| DEFEAT_EVENTS 的版本（140 處「同 default」） | 「選項同 default 第一段；……改成……」 | 照 ADR 0056 第一節 1.3 的對照表（DOC-EV7）；default 的選項補 id | IM5；ADR 0056 第一節 |
| 分版本、各版本換成另一個人的事件（IMP-26A IM5 的 68 件） | cast-swap 放著 | 版本物件寫 `cast` | IM5 |

## 5. 給下游（驗收測試已寫好、現在會失敗）

### 5.1 defeat 收版本物件（交 cpp-feature）

- 驗收測試：`engine/tests/pending/M7-engine-I-defeat.test.ts`（4 條，現在都失敗）。跑法：`cd engine && npx vitest run --config vitest.pending.config.ts tests/pending/M7-engine-I-defeat.test.ts`。做完搬到 `engine/tests/features/M7-engine-I-defeat.test.ts`（import 的相對路徑不變）。
- 規格：ADR 0056 第一節；`engine/src/features/director/body.ts` 的 `rawVersion`、`resolveStage`、`patchOptions`（照它的語意，**不 import**：功能之間不能互相 import，defeat/body.ts 檔頭有說明）。
- 可以改的路徑：`engine/src/features/defeat/{model,body,flow,choose}.ts`、`engine/data/schemas/defeat_event.json`（欄位表跟上：版本的 `cast`、`requires`，default 以外不必寫 text，段落的 `patch`、`more`；例子至少一筆用到）。
- 要做的：
  1. `entryProblems`（model.ts）：default 照舊要 `text` 與 effects／stages／options 之一；masc、yuri 可以只寫 `cast`、`requires`（`text`、段落都不寫）；`cast` 要是物件的陣列；段落的 `patch` 是物件、`more` 是物件的陣列（細的格式交給事件視窗的檢查）。
  2. `normalVersion`、`inlineEvent`（body.ts）：沒寫段落的版本**不補**「接受這個結果」，`stages` 不帶（事件視窗照 default）；`cast`、`requires` 原樣帶過去；`text` 沒寫就不帶。
  3. 扣錢上限（`rewriteStages`）也套在 `patch` 每一個選項的 `outcomes`、`add` 與 `more` 的選項上。
  4. 「不演」（`playSkipped` 的 `resolveStage`、`flatten`）：沒寫段落的版本走 default 的；`inherit` 之後照 `patch`、`more` 改（同 director 的順序：swap → patch → more）。
  5. `openPending`（flow.ts）：版本沒寫 `text` 時用 default 的（現在是 `v?.text ?? '你輸了。'`）。
  6. `pick`（choose.ts）：版本的 cast 照 role 合併之後再看篩選（核心 `openVersions` 已經看 `castForVersion`，只要確認 `entry.versions` 帶 cast 時結果對）。版本的 `requires` 戰敗這邊不看（事件視窗開的時候也不擋指定的版本），見 GI-7。
- 完成時回報：改了哪些檔、這 4 條與 `tests/features/*defeat*` 的結果。

### 5.2 給轉換器（`tools/import`，IMP-27 之後）

- 驗收測試：`tools/import/pending/test_m7_engine_i.py`（13 條，8 條現在會失敗）。跑法：`cd tools/import && python3 -I pending/test_m7_engine_i.py`；做完搬到 `tests/`。
- 要做的：
  1. `lib/ev_cast.py`：`CAST_KEYS` 多 `pick`、`carry`；`PICK_ONLY` 的簡寫（`roster`、`gate_waiting`、`relation_step`；舊說法 `relation_next` → `relation_step: true`）收進 `pick`，不再記 not-expressible；只寫 `pick` 的那一位不補 `gen: {}`；`pick` 和 npc、gen、trigger 一起寫照舊記 field-mismatch；`carry` 只收 `false`。
  2. `lib/ev_cast.py` 新函式 `merge_versions_over(per) -> (cast, overrides, bad)`：只差性別的照舊合成 `gen.gender` 物件；**換成另一個人**的角色寫進 `overrides[版本]`（只列不一樣的那一位，default 的放事件 cast），不再是 `bad`。`events.py`、`defeat.py` 改用它：有 overrides 的事件寫成 `versions: { default: { text, stages|options }, <版本>: { cast: [...] } }`（版本物件只帶 cast，段落照 default）。
  3. `lib/ev_clauses.py`：舊旗標 `flag { key: cm:<鍵>, value }` 照 ADR 0056 第八節的對照表換成 `commission_mod`（value true 的遭遇類是 1、數字照抄、`last_stage_harder` → `harder`）；其餘 `cm:*` 旗標照舊。內容改寫完之後這張對照表可以拿掉。
  4. （不在測試裡，DOC-EV7 用）`defeat.py` 讀「選項同 default 第 N 段」時，照 ADR 0056 第一節 1.3 的對照表輸出 `inherit` ＋ `patch`／`more`（現在的做法是把繼承來的選項抄下來改字寫成 `options`，引擎照樣收；改成 patch 比較不怕 default 改順序）。
- 已經會的（測試守住）：反引號的 `commission_mod { … }`、`hostility { key: $a.faction, … }`。

### 5.3 npcs、契約、委託之後的功能（不必另外做）

- 要別的角色屬性（`$a.district` 之類）：答 `director.role` 的功能多回一個鍵，導演不用改。
- 別的功能要挑人規則：在 npcs 的 `castPick` 加一個鍵、`PICK_KEYS` 與欄位表跟上。

### 5.4 介面（交 cpp-ui；`ui/src/stores/engine.ts` 一次一張單）

- 時間軸的 `event.chain_skip` 那一拍（`data: { event, chain, reason }`）：事件視窗的結果裡顯示「（…沒有發生：原因）」（正文已經有這一句，畫面要不要另外標記由介面決定）。
- NPC 的外貌欄：`look.bridge_level`（`none`、`read`、`limit`、`manage`）、`look.mark_covered`；句子已經在外貌的文字裡，人物卡可以另外標一個小圖示（掃橋的結果）。
- 契約：`contract.arrive` 的結果多一種 `arrived_dress`（穿著不合規矩），報告的觸發點多 `rule { rule: dress, at: broken }`。
- `npc_life` 事件的 `$chaser`（追他的勢力）：事件正文的勢力名照代號換，畫面不用改；記錄頁要列「誰在追他」的話讀觸發點的 `where.chaser`。
- 委託的收尾：`rating_parts.client`（−1）、結果的 `client_upset: true`；評價的明細多一行「雇主不滿」。副本面板可以列 `event_mods`（後面幾段多了什麼）。

## 跟著改的既有測試

- `engine/tests/features/M2-fix-bugs.test.ts`（B022）：封閉清單對照表多 `contract_term`、`order_state`、`contract_relation`、`commission_mod`。
- `engine/tests/features/M6-npc-life.test.ts`：受傷的 `npc_life` 觸發點 where 多 `chaser: 'f_y'`（測試的勢力有對頭）。
- `engine/tests/features/M7-engine-H.test.ts`：`contract_rule` 改 `contract_term`。
- `engine/tests/pending/M7-engine-H-npcs.test.ts` 轉綠，搬到 `engine/tests/features/M7-engine-H-npcs.test.ts`。
- 欄位表的例子：`event.json`（examples[1] 的 cast 多 `pick`、`carry`；examples[2] 多一段 inherit／patch／more；examples[3] 的版本寫 `cast`、`requires`、yuri 不寫 text；新的 examples[5] `ev_demo_versions_patch`）、`npc_life_rule.json`（examples[1] 多 `chasers`）。

## 完成筆記

- `npx vitest run tests/features/M7-engine-I.test.ts`：48 條全過。
- 相關的 features 測試（director、event、npc、contract、commission、scene、defeat、M7-engine-G／H／I、M2-fix-bugs、NPC-GEN-1，共 45 個檔）、`tests/data`、`tests/smoke/invariants-doc.test.ts`：77 個檔、2161 條，2 條紅：`tests/data/M7-data-params.test.ts` 的「涵蓋」與「索引」，原因是戰鬥效果 `net.untether`、`net.cut`（`features/netcombat`，別的工單新加的）還沒有參數表，不是這一張。這一張自己讓 `tests/data` 轉紅的三條（event 的 examples[3]、npc_life_rule 的 examples[1] 兩處）已經改好。
- `npx tsc --noEmit` 0 個錯；`python3 tools/docs/check.py` 0 個問題。
- pending：`tests/pending/M7-engine-I-defeat.test.ts` 4 條照預期失敗；`tools/import/pending/test_m7_engine_i.py` 13 條、8 條照預期失敗。

## 問題

### GI-1　追他的勢力是暫定值
- **前因後果**：NPC_SYSTEM 第 9 節只寫「出事時有人追他」，沒寫是誰。規則表先寫：受傷、被捕 → 他勢力的對頭裡敵對值最高的（`rival`）；欠債 → 伊甸（`eden`）；快沉下去 → 鎮溺隊（`suppress`）。
- **選項**：(a) 照暫定；(b) 每一種事改成內容寫（事件自己決定）；(c) 規則表多寫幾種（例：被捕看他所在區的警備）。
- **建議**：(a)，試玩再調；規則表可蓋，世界包可以改。

### GI-2　雇主不滿只扣評價
- **前因後果**：COMMISSIONS 的「雇主不滿」原文還連到收尾的背刺檢查與中間人的態度；背刺檢查現在不讀 `client_upset`（結果有帶這個旗標）。
- **選項**：(a) 只扣評價（現在）；(b) 背刺檢查的機率加一級；(c) 中間人的好感也扣。
- **建議**：(a) 先，背刺檢查做到時讀 `client_upset`（另開小單）。

### GI-3　任務線寫不出 `rg_$a`
- **前因後果**：`wa_col_welcome` 的敲門原本是「開 `$a` 的任務線」。`$a` 換成的是 NPC id（`npc_hearthside`），任務線的 id 是 `rg_mommy`（QUESTS 的系列名），兩者沒有固定的對應。
- **選項**：(a) `director.role` 多答 `quest`（流竄 AI 的 `rogue_ai.quest` 欄位或 quest 內容反查 `start.rogue`），事件寫 `start_quest { quest: $a.quest }`；(b) 拆成每位一件；(c) 維持固定媽咪的線。
- **建議**：(a)，和 BP8 同一套（屬性代號），一張小單就能做；在那之前內容維持 `rg_mommy`。

### GI-4　chain 照所在地挑一件（`chain { pool }`）沒做
- **前因後果**：BP13 原文「不在四十二番街時照當地的倒在路上」；現在 chain 的下一件條件不成立就不開（ADR 0056 第四節），不會改挑別的。
- **選項**：(a) 加 `chain { pool: <事件的標籤或一組 id> }`，照條件挑第一件開得了的；(b) 內容寫成選項分支（`need`）；(c) 維持。
- **建議**：(b) 先，真的常見再做 (a)。

### GI-5　逾期拉回的時間窗與優先順序
- **前因後果**：BR3 的「剛逾期」定成 24 小時內、最晚了結的那一條，而且 `to: now` 一律先找它（不用另外寫）。如果將來有事件想要「叫下一條立刻做」而剛好有一條剛逾期，會拉到逾期的那一條。
- **選項**：(a) 維持隱含的優先；(b) 改成明寫 `order_state { to: now, order: overdue }` 才找逾期的；(c) 時間窗改成「同一天」。
- **建議**：(a)。現在只有 `ct_overdue_report` 用 `now`，語意就是那一條；有第二件需要時再加 (b)。

### GI-6　`relation_step` 的語意
- **前因後果**：「停在關係線的下一步」照夥伴式模板讀 `$line_N` 旗標的那一道門檻；沒有用夥伴式模板的人永遠不會被挑中。寫數字 N 是只收「下一步是 `$line_N`」的人（N 照模板裡旗標的編號，不是門檻的順序）。
- **選項**：(a) 維持；(b) 所有模板都算（任何一道還沒過的門檻）。
- **建議**：(a)；(b) 和 `gate_waiting` 重疊。

### GI-7　戰敗事件的版本 `requires` 不看
- **前因後果**：戰敗抽版本在 defeat（choose.ts 的 `pick`，只有內容篩選）；事件視窗開指定的版本時也不擋。版本物件的 `requires` 在戰敗事件裡等於沒寫。
- **選項**：(a) 戰敗事件不收版本 `requires`（格式檢查擋）；(b) defeat 的 `pick` 改用核心的條件看 `requires`。
- **建議**：(a)，戰敗的版本只照主角的性別與篩選；5.1 的 `entryProblems` 可以順手擋（測試沒要求）。

### GI-8　`commission_mod` 只給內建內容
- **前因後果**：AI 寫的事件（AI_TASKS 2.5）也可能想讓「下一段多一個守衛」；效果現在 ai: false（B022 的清單）。
- **選項**：(a) 維持；(b) 開給 AI、夾到 1 個（`extra_*` 最多 1、不收 `harder`、`client_upset`）。
- **建議**：(a)，委託的難度不給 AI 動。

### GI-9　其他工單造成的紅燈
- `tests/data/M7-data-params.test.ts` 兩條：戰鬥效果 `net.untether`、`net.cut`（`features/netcombat`）沒有參數表，要補 `engine/data/schemas/params/battle/` 兩張並加進 `params/index.ts`（給動 netcombat 的那一張）。
- 開工時 `tests/features/M4-scene-net.test.ts` 的化身部位紅燈是 M7-small-2 造成的，M7-small-2 已經改了那個測試，現在是綠的。

## 總指揮審定（2026-12-05）

- IM4、IM5、BP3、BP8、BP13、GG-6、GH-1、GH-2、GH-4、GH-11、IM6、B022、BR3、Q9／DN7 收下。
- GI-1：照暫定，規則表可以蓋，試玩再調。
- GI-2：照建議，背刺檢查實作時再讀 `client_upset`。
- GI-3：照建議，`director.role` 多答 `quest`，事件寫 `$a.quest`。開小單 M7-small-3；做完前維持 `rg_mommy`。
- GI-4：確認「看條件」。chain 開不成就不開，不會讓整份報告丟錯，比較安全。`chain { pool }` 不做，內容寫成選項分支。
- GI-5～GI-8：照建議。GI-7 交 defeat 版本物件那張單（M7-defeat-versions），在格式檢查裡擋掉。
- tests/data 的 2 條紅燈是 M7-skill-mech-a 進行中的 `net.untether`、`net.cut` 缺參數表造成的，已通知 mech-a。
- 內容改寫（第 4 節）交 DOC-EV7；defeat 收版本物件（5.1）交 M7-defeat-versions；轉換器（5.2）等 IMP-30 做完後開；介面（5.4）之後開。
