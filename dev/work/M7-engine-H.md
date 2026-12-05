# M7-engine-H（事件轉換的引擎缺口：格式檢查不看狀態、觸發點與代號、契約的效果與觸發點、戰鬥的 on_win、雇主；併 DOC-EV2 的 BN 項與 DOC-EV3 的 BO 項；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/` 的轉換器、`docs/content/` 的事件檔**；要改內容的列在第 4 節交總指揮，下游的列在第 5 節，附現在會失敗的驗收測試）
- 來由：`dev/work/DOC-EV2.md` 第 4 節 BN1、BN2、BN10、BN13～BN17；`dev/work/M7-engine-G.md` 的 GG-8；總指揮追加 `dev/work/DOC-EV3.md` 第 4 節 BO4、BO10（做）、BO7、BO8、BO1（回覆，能做就做：三項都做了）。
- 目標：事件轉換卡住的引擎缺口補齊，check-pack 不再因為一件內容整份中斷；契約與街頭、打工的事件寫得出 `$a`、`$faction`、打贏才給、雇主。
- 原則：L6 的功能之間只透過登錄表與掛鉤互相用到（導演不 import 契約、world、work）；新的掛點先想第二、第三個功能接不接得上（`director.bind`：契約、街頭已接，交通、委託要時答同一個）。
- 規格出處：新的 dev/adr/0054；EVENTS 2.1（cast）、2.4（效果與 `fight`）、3.1（觸發點）、4.1、4.5 節；LEWD_SYSTEM 第 4 節（調校的 id）、7.2～7.4 節；DATA 第 4 節。
- 可以改的路徑：`engine/src/core/rules/{effects,grades,coreEffects,meters,buzz}.ts`、`engine/src/core/state/meters.ts`、`engine/src/features/{director,contract,commission,world,work,sites,fixer,cyberware}/`，以及第 1 節列的各功能加防呆的那幾個檔；`engine/data/schemas/{event.json,params/effect/{contract_rule,order_state,contract_relation}.json,params/index}`、`engine/data/rules/event_scopes.json`；文件與 `dev/`；`engine/tests/pending/`、`tools/import/pending/`（只放驗收測試）。
- 可以用的介面：掛點 `director.bind`、`director.cast`、`director.grade`、`director.fight`（director/run.ts 宣告）；`contract.npc_faction`（contract/bind.ts 宣告）；`k.battle.onEnd`、`origin.ext`（核心）；`EffectCtx.formatOnly`、`formatCtx`、`liveProblems`（核心）。
- 不可以做的事：動 `core/battle`、`features/combat`、`features/abilities`（M7-DD4）、`features/npcs`（NPC-GEN-1）、`ui/`（含 `ui/src/stores/engine.ts`）、`tools/import` 的轉換器（IMP-26 之後）、`docs/content/` 的事件檔（DOC-EV3）；寫舊存檔的遷移；commit、stash。
- 驗收測試：`engine/tests/features/M7-engine-H.test.ts`（不變式 2550～2563；原本排的 2536 起被 M7-DD7 用掉，改接在它後面）。
- 只跑：這個測試檔，director、contract、commission、world、work、sites、fixer 與第 1 節動到的功能的 features 測試，`tests/data`、`tests/smoke/invariants-doc.test.ts`；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 格式檢查不看狀態；檢查丟錯只算那一筆（BN10、BO4、BO10；ADR 0054 第一節）

- 核心：`EffectCtx.formatOnly`（core/rules/effects.ts）；`formatCtx(k)`（core/rules/grades.ts：空白狀態、`source: 'builtin'`、grade 1、`formatOnly: true`）；`liveProblems(ctx, () => [...])` 在 `formatOnly` 時不跑。
- 載入檢查一律用 `formatCtx`：導演的事件與內文（director/body.ts 的 fakeCtx）、各功能 ready 時驗效果的地方（actions、drugs、roster、condition、auction、give、malware、work、creation）。
- 跟狀態有關的那一段包進 `liveProblems`：`item` 的扣數量（背包裡夠不夠）、量表的 npc／map 鍵、`buzz` 的 npc、`scout_reveal`、`cyber_lock` 系列的角色、`gear_take`（「沒有 pc」）、`away_trouble`、`deck` 兩種、`perk`、`favor` 系列的 `who`、`contract_sign` 與 `bridge_right` 的持約人。`start_commission` 的 `defaultFixer` 改讀 `state.location?.district`（BO4）。
- 保險：`EffectRegistry.validateOne` 把 `def.validate` 包在 try／catch，丟錯變成一條「`<種類>` 的檢查函式出錯了（…）；這是引擎的問題，不是內容寫錯」；`directorProblems` 一件一件接住，一件事件的檢查丟錯只報 `event/<id>：檢查這一件時出錯了（…）`。
- 新寫的檢查函式：查 `ctx.state` 的那一段一律包 `liveProblems`；每一張參數表的每一個例子在 `formatCtx` 上都要過（不變式 2550 的測試掃全部參數表）。

## 2. 觸發點的鍵與事件的代號（BN1、BN13、BN14、BO7；ADR 0054 第二、三節）

- **BN1**：委託 `stage` 的 where 多 `district`（委託的區）、`map`（這一段這一面的地圖 id），有才帶（commission/run.ts 的 `stageWhere`）。`tokenNames`：`district` 用區名、`map` 用特殊地圖的名字。
- **BN13**：契約的觸發點（`order`、`holder_order`、`overdue`、`rule`、`ask_order`、`negotiate`）的 where 多 `{ holder, relation, faction?, npc? }`（contract/bind.ts 的 `holderWhere`）。個人持約人沒寫勢力時問新掛點 **`contract.npc_faction`**（`{ state, npc } → 勢力 id`；npcs 回答，第 5.1 節；沒有人答再看內容 npc 那一筆的 `faction`）。
- **BN14**：新掛點 **`director.bind`**（`{ state, scope, point, where?, event } → 代號 | 代號[] | void`）。陣列回答是幾組候選、物件回答是底子；每一組 ＝ 底子 → 候選 → where 的代號；`eligibleEvents` 照順序試，`requires` 換過代號過得了的第一組就是（`EligibleOpts.bound`，跟著事件走到 `setup.tokens`）。`$a`～`$d` 綁到在場的角色就是那一位登場角色（cast 沒寫那個角色，或寫 `gen` 而且性別對得上）。
  - contract 答範圍 contract（contract/bind.ts 的 `bindAnswer`）：主角是契約人那一方 `$a` 是個人持約人、`$faction` 是持約人的勢力；主角是持約人那一方每個持有的人一組候選（沒借出去的先、每天從不同的人開始輪）。`daily`、`home` 沒寫 side 時有管理級的契約照契約人那一方。
- **BO7**：world 答底子（world/index.ts 的 `districtBind`）：自己的觸發點（`enter_block`、`enter_bridge`、`walk`、`enter_facility`）where 帶 `district` 時 `{ faction: 那一區 factions 的第一個 }`。「那一家企業」沒有資料來源（GH-7）。

## 3. 契約的效果與觸發點、戰鬥的 on_win、雇主、要地的等級（BN15～BN17、BO8、BO1、GG-8；ADR 0054 第四～八節）

- **BN15**（contract/effects.ts；參數表 `engine/data/schemas/params/effect/{contract_rule,order_state,contract_relation}.json`；都 `ai: false`，做不成的落空寫原因、不擋選項）：
  - `contract_rule { op: add | remove, rule?: { kind, value?, wearing? }, npc? }`
  - `order_state { to: forced | delay | cancel | now, hours?, order?, order_kind?, npc? }`（寫 `npc` 只收 `cancel`）
  - `contract_relation { to: up | <關係>, npc? }`
- **BN17**：調校的 id 寫進 LEWD_SYSTEM 第 4 節的表（`tn_pain_translate`、`tn_spotlight`、`tn_loyal_dog`、`tn_ice_queen`、`tn_resonance`、`tn_craving`、`tn_still_water`）。調校的資料（`tuning` 種類）還沒有任何一筆（GH-13）。
- **BN16**：範圍 contract 多 `overdue`、`rule`、`ask_order`、`negotiate`（`engine/data/rules/event_scopes.json`）。逾期的處置引擎套完才發 `overdue { penalty: lapsed|none|lock|load|expose, order }`；`rule` 有宵禁違規、禁區違規（`at: broken`）與宵禁前一小時、每天 08:00 服裝不合（`at: warn`，新報告 `contract.warn`，不扣滿意）；`ask_order` 掛在 `askOrderDraft`；新的面板動作 `negotiateBlock`／`negotiateDraft`（報告 `contract.negotiate`，同一份契約 7 天一次）。
- **BO8**：`fight` 兩種寫法都可以多寫 `on_win: [效果]`（director/body.ts 驗：至少一筆、只收效果）。選的那一刻換代號（run.ts 的 `fightWithWin`），帶在 `origin.ext.on_win`；戰鬥以 `win` 結束時 director/win.ts 用 `k.battle.onEnd` 結算，併進 `battle.end` 的報告；做不成的那一筆略過寫一行。
- **BO1**：`CAST_TRIGGERS` 多 `employer`（director/cast.ts、`event.json`）；work 答 `director.cast`（work/index.ts 的 `employerCast`）：觸發點 work 的 `where.job` 那份工作的 `employer`，要在 `state.actors` 裡。
- **GG-8**：sites 答 `director.grade`（sites/index.ts 的 `runGrade`）：這一趟開著、人站在它的地圖上，回那一處的 `grade`。

## 4. 內容要改的（交總指揮，給 DOC-EV2／DOC-EV3 的後續或 IMP-26 之後重跑）

引擎已經有寫法，內容還照舊的近似寫。改完重跑 `python3 tools/import/events.py` 與 check-pack。

| 出處 | 現在的寫法 | 改成 |
|---|---|---|
| 逾期三件 `ct_overdue_lock`、`ct_overdue_surge`、`ct_overdue_report` | `daily` ＋ 旗標 `ct:overdue_lock／load／expose`；選項一又鎖義體、加感載、加敵對值、扣滿意 | 觸發點 `overdue`，`where: { penalty: lock｜load｜expose }`；**拿掉**和引擎重複的鎖、感載、敵對值、滿意（引擎已套） |
| 規矩三件 `ct_rule_curfew`、`ct_rule_dress`、`ct_rule_forbidden` | `daily` ＋ 旗標 `ct:rule_curfew／dress／forbidden` | 觸發點 `rule`：宵禁 `{ rule: curfew, at: warn｜broken }`、服裝 `{ rule: dress, at: warn }`、禁區 `{ rule: zone, at: broken }`（違規的滿意 −5 引擎已扣） |
| 主動要求指令、談判（`ct_negotiate` 等） | `daily`／`home` ＋ 近似 | 觸發點 `ask_order`、`negotiate` |
| 加減規矩（`ct:rule_added` ×4、`ct:rule_removed`；`ct_mod_tuning`、`ct_negotiate`、`ct_report_weekly`、`ct_serve_intense`） | 旗標 | `contract_rule { op: add｜remove, rule: { kind, value } }` |
| 指令的狀態（`ct:order_forced`、`ct:order_delay`、`ct:order_now`、`ct:held_order_cancel`；`ct_lend_day`、`ct_mod_tuning`、`ct_serve_come`、`ct_overdue_report`、`ct_h_talkback`） | 旗標 | `order_state { to: forced｜delay｜now }`；持有的人那一面 `order_state { to: cancel, npc: $a }` |
| 主僕關係（`ct:held_relation_up`；`ct_h_release`） | 旗標 | `contract_relation { to: up, npc: $a }` |
| 忠犬（`ct:tuning_loyal_dog`；`ct_mod_tuning`） | 旗標 | `tuning { id: tn_loyal_dog, locked_by: contract }`（調校的資料進包之後；GH-13） |
| 持約人公司的義體（`ct:holder_cyber`；`ct_mod_cyberware`） | 旗標 | `cyber_install { blueprint: <持約人那一家的設計圖>, lock: { kind: contract } }`（設計圖由內容挑，例：緋櫻 `cyb_hizakura_arm_s1` 一類；GH-13） |
| BN1 拿掉的地圖與區的限制（`cm_party_tonight`、`cm_sb_night_engineer`、`cm_hp_early`、`cm_net_echo`；DOC-EV2 第 3 節查「BN1」） | 拿掉了（範圍變寬） | 加回 `where: { map: <地圖 id> }`、`where: { district: <區> }` |
| `ct_h_plead`、`wk_rose_s2_starbelle` | `start_commission { type: rescue }` | `type: ct_type_rescue`（check-pack 報「查不到委託類型 rescue」） |
| BO7 街頭的旗標 `st:creditor_grudge`、`st:council_resold`、`st:hiyosai_spotted`、`st:market_raid_seen`、`st:poacher_grudge`、`st:rel_trouble_stood`、`st:crown_detained`、`st:road_face_noted` | 旗標；戰鬥寫不帶勢力的雜兵 | 「這一區的勢力」寫 `hostility { key: $faction, amount: N }`、`fight { faction: $faction }`（走進街區、橋接區、走動、走上設施的事件才有）。「那一家企業」「對家」維持旗標（GH-7） |
| BO8 `ev_st_sakura_tokko_standoff` 的單挑 | `fight { faction: tokko, ranks: [elite] }`，贏的效果在說明裡 | `fight { faction: tokko, ranks: [elite], on_win: [{ kind: hostility, key: tokko, amount: −10 }, { kind: favor, key: tokko, amount: 2 }] }`（照原文；用反引號寫，白話的「打贏：」轉換器還不會讀，見 5.3 節） |
| BO1 打工段沒有名字的雇主（DOC-EV3 第 3 節查「雇主」） | 生成的 `$a` | 登場角色 `$a: { trigger: employer }`（工作資料寫了 `employer` 的才有人；白話「$a 雇主」轉換器還不會讀，見 5.3 節） |
| BO10 `ev_st_crown_scan_gate` 出示憑證 | 先不扣憑證 | 加回扣憑證（`item { id, qty: −1 }` 不再在 check-pack 報錯） |
| 契約範圍裡持約人是勢力本身（伊甸園、企業、幫派）的事件 | 寫 `$a` 指持約人 | 勢力持約人沒有 `$a`：效果寫 `$faction`；要一個人出面的寫登場角色 `gen` |

### BN2：委託裡的 `cm:*` 旗標（只盤點，不改引擎）

目前的包（`tools/import/out/slice-events.pack.json`）設了 44 個 `cm:*`，**沒有一個被讀**。

| 分類 | 旗標（設的事件） | 建議 |
|---|---|---|
| 換成警戒 `alert` 的效果 | `cm:target_alerted`（`cm_target_moved`）、`cm:face_seen`（`cm_net_body_knock`）、`cm:one_step_slow`（`cm_net_lace_shift`）、`cm:rule_broken`（`cm_civilian_witness`） | 內容改寫成警戒 +N（已有效果） |
| 換成連動 `commission_link` 的開、減、跳 | `cm:access_card`（`cm_party_tonight`、`cm_venue_club_vip`）、`cm:guard_badge`（`cm_shift_change`）、`cm:extra_leverage`（`cm_hp_early`）、`cm:poach_lead`（`cm_ab_cold_feet`）、`cm:doorstep`（`cm_op_doorstep`） | 內容改寫（已有效果） |
| 要引擎讀（GH-11） | `cm:extra_elite`（`cm_er_extra_backup`）、`cm:extra_minion`（`cm_rs_cellmate`）、`cm:suppress_elites`（`cm_hd_suppress_early`）、`cm:last_stage_harder`（`cm_as_double`、`cm_hd_suppress_early`）、`cm:client_upset`（`cm_client_extra`、`cm_pr_skeleton`）、`cm:fit_start`（`cm_ho_plus_one`、`cm_ho_wrong_taste`）、`cm:goal_start`（`cm_hp_early`） | 委託流程在生成下一段與結算時讀，或各開一種效果（GH-11） |
| 只當敘事（留著，之後要用不必改設計書） | 其餘 28 個：`bystander`、`called_cat_woman`、`camera_lost`、`captive_sunk`、`carry_captive`、`client_leverage`、`doorstep_guarded`、`drawer_goods`、`extra_door_locked`、`fake_goods`、`force_take`、`freed_one`、`insider_date`、`knows_taste`、`lost_data_echo`、`mech_disabled`、`mech_waiting`、`no_casualty`、`owe_loot_share`、`pillow_talk`、`rival_on_site`、`silenced`、`target_private`、`threatened_insider`、`threesome`、`took_other`、`witness_left`、`wreck_voice_copied` | 維持 |

### 契約的 `ct:*` 旗標裡沒有效果可換的（GH-12）

`ct:day_off`（`ct_serve_come`，一天不下指令）、`ct:debt_grace`（`ct_serve_partner_talk`，伊甸園那筆債的寬限）、`ct:rule_no_deep`（`ct_report_sink`，規矩種類沒有「不准潛深」）、`ct:rival_hostility`、`ct:rival_owes`（`ct_errand_mole`，對家企業）、`ct:held_dig_more`、`ct:held_tendency_chance`、`ct:buyout_rate`、`ct:lock_short`、`ct:report_told`、`ct:ring_first_ap`、`ct:rough_client_found`、`ct:shop_refuses`、`ct:let_go`、`ct:tuning_faked`、`ct:old_cyber_kept`、`ct:cyber_backdoor`：維持旗標（敘事）。`ct:may_run` 有設有讀，照舊。`ct:majesty_oath`（`ct_majesty_to_pc` 讀）**沒有人設**，那一件永遠不會出現（GH-12）。

## 5. 給下游（驗收測試已寫好、現在會失敗）

### 5.1 npcs 回答 `contract.npc_faction`（NPC-GEN-1 之後；交 cpp-feature）

- 驗收：`engine/tests/pending/M7-engine-H.test.ts`（`cd engine && npx vitest run -c vitest.pending.config.ts tests/pending/M7-engine-H.test.ts`；第一條現在會失敗，第二條守住）。
- 做法：`features/npcs` 的 install 用 onHook 的寫法（contract/bind.ts 開頭有型別）回答 `contract.npc_faction`：`{ state, npc }` → 那個 NPC 的 `faction`（固定的用 `npcOf` 讀內容，生成的讀他的生成資料）；沒有就不答。npcs 不 import contract（掛點名字照字串）。
- 做完把測試檔搬到 `engine/tests/features/`。

### 5.2 介面：契約面板的「談判」（交 cpp-ui；`ui/src/stores/engine.ts` 一次一張單）

- store 的契約那一組（`askBlock`／`askOrder` 旁邊）加 `negotiateBlock: () => ask(() => contractFx.negotiateBlock(game.k, game.state), '現在談不了。')`、`negotiate: () => commitMade(() => contractFx.negotiateDraft(game.k, game.state))`。
- 契約面板（主角是契約人、有管理級的契約）加「談判」按鈕：`negotiateBlock()` 不是 null 時灰掉並顯示那一句（例「再等 N 天」）。
- 驗收：介面自己的測試（按下去之後報告是 `contract.negotiate`、同一天第二次按灰掉）。

### 5.3 給轉換器（`tools/import`，IMP-26 之後）

驗收：`tools/import/pending/test_m7_engine_h.py`（`cd tools/import && python3 -I pending/test_m7_engine_h.py`；放在 `pending/`，不進 `tests/` 的 discover；做完搬到 `tests/`）。九條，現在有三條會失敗：

1. **白話的契約觸發點**（`lib/ev_where.py` 的 TRIGGER_WORDS 或 `dict/events.json`）：「指令逾期」→ `overdue`、「規矩快到時」→ `rule`、「主動要求指令」→ `ask_order`、「提出談判」→ `negotiate`。驗收：`ContractTriggers.test_trigger_words`。反引號的寫法現在就讀得到（範圍表自動），`test_backtick_triggers` 守住。
2. **打贏才給**（`lib/ev_clauses.py`）：「戰鬥（…），打贏：效果」→ 那一筆 `fight` 多 `on_win: [效果]`。**現在會把「打贏：」後面的效果讀成當下就給**（先扣敵對值再開打），比讀不到更糟。驗收：`FightOnWin.test_plain_words`。
3. **雇主**（`lib/ev_cast.py`）：「$a 雇主」→ `{ role: a, trigger: employer }`（不是生成的人）。驗收：`EmployerCast.test_plain_words`。
4. 三個契約效果、`on_win` 與 `{ trigger: employer }` 的反引號與結構寫法現在就讀得到（效果種類從參數表、cast 的 trigger 照寫），`ContractEffects`、`FightOnWin.test_backtick`、`EmployerCast.test_structured` 守住不要退回旗標。注意反引號裡的負數要寫全形「−」（BO5，ASCII 的 `-10` 讀不懂）。

## 跟著改的既有測試

- `engine/tests/features/M2-commission-run.test.ts`（約 388 行）：stage 的 where 多 `district: 'glass_shore', map: 'map_office_small'`。
- `engine/tests/features/M4-contract.test.ts`（677、681、688 行）：指令的 where 多 `npc: 'npc_white'`。
- `engine/tests/data/M4-data-rules.test.ts`（141、154 行）：範圍 contract 的觸發點多 `overdue`、`rule`、`ask_order`、`negotiate`。

## 完成筆記

- **check-pack**（`cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-events.pack.json`）：
  - 改之前（17:39 的包）：32 錯／191 警告＝31 個 `commission_type`（直播目標查不到，包裡沒有 stream_goal，不是這張單的）＋ 1 個導演的檢查丟錯（整份事件沒驗到）。
  - 改之後（同一份包）：57 錯／191 警告＝31 ＋ 26 件事件的內容錯；沒有「檢查函式出錯」。
  - 現在的包（18:42 轉換器重建，事件變多）：95 錯／191 警告＝31 ＋ 64 件事件：缺街區 37、缺要地 13（`st_tower9`）、缺惡意韌體 `mw_heat_worm` 4、缺傾向標籤 `tg_exposure`／`tg_outdoor` 4、物品 4（`arm_mask`、`arm_general_clothes`、`it_coolant`、一件不是藥）、委託類型 `rescue` 2。全是內容與世界資料（GH-6），引擎的錯 0。
- **測試**（從 `engine/` 跑；從子目錄跑不會載 vitest 設定，預設 5 秒逾時）：`tests/features/M7-engine-H.test.ts` 41 條全過；director、contract、commission、world、work、sites、fixer 與 M7-engine-A～H 的 features 測試加 `tests/data`、invariants-doc：73 個檔 1899 條全過；第 1 節加防呆的功能（actions、creation、perks、gear、favors、roster、deck、auction、cyberware、drugs、malware、away）與 `tests/core`：96 個檔 2573 條全過；`npx tsc --noEmit` 0；兩個 pending 檔照預期失敗（引擎 1／2、轉換器 3／9）。

## 問題

### GH-1　到了現場的服裝違規沒做
- **前因後果**：LEWD 7.4 節：回報與侍奉走到那裡時服裝不合算違反（滿意 −5）。這張單只做了早上 08:00 的提醒（`rule { rule: dress, at: warn }`）；`arriveDraft` 沒有查服裝。
- **選項**：(a) `arriveDraft` 在 `report`、`serve` 兩種指令查 `ruleWearingMet`，不合時同一份報告多扣滿意、帶 `rule { rule: dress, at: broken }`；(b) 只留提醒。
- **建議**：(a)，二十行，交 cpp-feature（contract/play.ts）。

### GH-2　生成的 NPC 沒有勢力來源
- **前因後果**：`contract.npc_faction` 沒有人答時看內容 npc 的 `faction`；生成的人不在內容裡，個人持約人是生成的人時 `$faction` 綁不到，那一筆效果略過。
- **選項**：(a) npcs 回答（5.1 節）；(b) contract 自己讀 npcs 的資料（違反分層）。
- **建議**：(a)，NPC-GEN-1 之後。

### GH-3　介面沒有「談判」按鈕
- **前因後果**：`negotiate` 觸發點只從 `negotiateDraft` 發，介面沒有入口，談判的事件不會出現。
- **建議**：照 5.2 節開 ui 單。

### GH-4　`contract_rule` 同名
- **前因後果**：內容種類 `contract_rule`（契約的規則表）與效果種類 `contract_rule`（加減一條規矩）同名。兩個登錄表各自的名字，不衝突，但編輯器的「用到的地方」、讀文件的人會混。
- **選項**：(a) 維持；(b) 效果改名 `contract_term`。
- **建議**：(b) 趁還沒有內容用它時改（一個檔名、一個常數、參數表）。總指揮定。

### GH-5　`order_state` 的兩個暫定
- **前因後果**：`cancel` 把指令了結成 `done`、`outcome.result: cancelled`（沒有新的狀態，畫面照 result 分）；`now` 把期限壓到最多再 2 小時（120 分鐘，寫死）。
- **選項**：(a) 維持；(b) `now` 的時數放進契約的規則表。
- **建議**：(a)，試玩再調。

### GH-6　check-pack 的事件錯誤是世界資料不在包裡
- **前因後果**：64 件事件的錯誤是街區（`b_kabuki42_*`、`b_crown_*`、`b_glass_shore_club_street`、`b_rustbelt_*`、`b_under_*`、`br_under_tunnel`、`b_oldport_*`）、要地 `st_tower9`、惡意韌體、傾向標籤、物品查不到。事件包單獨驗時這些都不在。
- **選項**：(a) check-pack 合併世界資料包一起驗；(b) 世界資料補齊之前，這些列成已知；(c) 事件改用已有的街區。
- **建議**：(a) 量真正的缺口，再照 (b)／(c) 分。

### GH-7　「那一家企業」「對家」沒有來源；交通的觸發點不帶街頭的 `$faction`
- **前因後果**：街區的 `facilities[]` 沒有 `faction`，`enter_facility` 的 `$faction` 只能是那一區的主要勢力；`transit_*` 不是 world 發的，world 不答；`$rival`（對家企業）沒做。
- **選項**：(a) 設施加 `faction`，world 在 `enter_facility` 的底子改看設施；transit 要時自己答同樣的底子；(b) 維持旗標。
- **建議**：(a) 的設施 `faction` 等世界資料那一輪一起加；`$rival` 等契約事件實際用到幾處再說。

### GH-8　轉換器把「打贏：」讀成當下就給
- **前因後果**：見 5.3 節第 2 點。現在的內容若有人寫白話的「打贏：…」，效果會在開打之前就給。
- **選項**：(a) IMP-26 修；(b) 內容一律用反引號寫 `on_win`。
- **建議**：(a)，修之前 (b)；DOC-EV3 在改的事件檔先查有沒有「打贏」。

### GH-9　白話的「雇主」轉換器還不會讀
- **前因後果**：見 5.3 節第 3 點；改寫之前打工段的雇主仍是每次新生成的人。
- **建議**：IMP-26 修；工作資料沒寫 `employer` 的那幾份，內容補上（否則照臨時角色）。

### GH-10　BN3（收尾時點與 `$grade`）沒做
- **前因後果**：這張單沒有排到。
- **建議**：下一張引擎單（委託的 `on_close` 與 `$grade` 代號，可以用 `director.bind` 的底子：commission 答 `{ grade }`）。

### GH-11　委託裡要引擎讀的 `cm:*`
- **前因後果**：第 4 節的表裡七個（多精英、多雜兵、壓精英、下一段變難、雇主不滿、契合起始、目的起始）影響玩法，現在沒有人讀。
- **選項**：(a) commission 在生成下一段與結算時讀這七個旗標；(b) 各加一種效果（`commission_mod { extra_elite: 1 }` 這一類）；(c) 當敘事。
- **建議**：(b)，一個效果 `commission_mod` 收這七個鍵，委託副本內才收；比讀旗標好查、好驗。

### GH-12　契約裡沒有效果可換的旗標；`ct:majesty_oath` 沒有人設
- **前因後果**：見第 4 節。`ct_majesty_to_pc` 讀 `ct:majesty_oath`，但陛下的誓約（LEWD 7.7 節）沒有系統設這個旗標，那一件永遠不會出現。
- **選項**：(a) 誓約做了再接；(b) 先拿掉 requires 的旗標、改成低權重的 `daily`。
- **建議**：(a)，在那之前列為放著的事件。

### GH-13　調校的資料不在任何包裡；持約人的義體由內容挑
- **前因後果**：`tuning { id: tn_loyal_dog }` 要查得到 `tuning` 種類的那一筆，現在一筆都沒有，照第 4 節改寫會多出 check-pack 錯誤；`cyber_install` 的設計圖要照持約人的勢力挑。
- **選項**：(a) 開資料單把 LEWD 第 4 節的七個調校建成資料（id 照那一欄）；(b) 先維持旗標。
- **建議**：(a) 先，再改寫 `ct_mod_tuning`；`ct_mod_cyberware` 照勢力挑設計圖（每一家一件），沒有那一家的設計圖時寫選項分支。

### GH-14　不變式的編號
- **前因後果**：派工時排 2536 起，M7-DD7 同時用掉 2536～2549；這張單改用 2550～2563（dev/invariants.md、測試、ADR 一致）。只是記錄。

### GH-15　街頭的 `$faction` 只在 world 自己的觸發點
- **前因後果**：`sleep_out`、`downed`、`daily` 這類也可能是「在這一區」的事，但 world 不答（避免和契約、家園的 `$faction` 混）；那些事件寫 `$faction` 會綁不到。
- **選項**：(a) 維持，要時由發觸發點的功能答底子；(b) world 對所有帶 `district` 的觸發點都答。
- **建議**：(a)。

## 總指揮審定（2026-12-05）
- GH-1：(a)，併進 M7-engine-I。
- GH-2：(a)，併進 M7-engine-I：npcs 回答 `contract.npc_faction`，pending 測試轉綠。
- GH-3：開 ui 單 UI-CONTRACT-1，照工單 5.2 節做「談判」按鈕。
- GH-4：(b)，效果改名 `contract_term`。趁現在還沒有內容用到它，併進 M7-engine-I。
- GH-5：維持，試玩後再調。
- GH-6：(a)，check-pack 合併世界資料包一起驗，交 IMP-26B。
- GH-7：(a)，等世界資料那一輪（切片 C）。
- GH-8：(a) 交 IMP-26B 修。修好之前內容一律用反引號寫 `on_win`，已轉告 DOC-EV5。
- GH-9：交 IMP-26B；沒寫 `employer` 的工作資料由內容補。
- GH-10：不做。GG-10 已定案，收尾效果改成當下生效的固定值，BN3 不再需要引擎。
- GH-11：(b) `commission_mod` 效果，併進 M7-engine-I。
- GH-12：(a)，`ct_majesty_to_pc` 列為放著的事件。
- GH-13：(a)，開資料單把 LEWD 第 4 節的七個調校建成資料，之後再改寫 `ct_mod_tuning`、`ct_mod_cyberware`。
- GH-14：知悉。
- GH-15：(a)。
- 第 4 節的內容改動：開 DOC-EV6（契約段），排在 DOC-EV5 之後，避免同時改 EVENTS_CITY。
