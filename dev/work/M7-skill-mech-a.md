# M7-skill-mech-a 技能的戰鬥判定（AUDIT-skills K1～K21、K26、K31；IMP-28 IP2～IP4；DOC-NL-1 NL1-3、NL1-6）

- 交給：cpp-architect（引擎這一半，已做完）；下游 A 交 cpp-data（第 6 節），下游 B 交轉換器的負責人（第 7 節），下游 C 交文件代理（第 8 節）
- 目標：補齊八棵樹與夜課延伸要用的戰鬥判定能力，讓 AUDIT-skills 第 7 節列的技能照原文寫得出來
- 規格出處：dev/work/AUDIT-skills.md 第 7 節（K 清單）；dev/work/IMP-28.md IP2～IP4 與總指揮審定；dev/work/DOC-NL-1.md NL1-3、NL1-6、第 4 節 T8～T10；docs/content/SKILL_TREES.md、NIGHT_LESSONS.md（只讀）
- 決定：dev/adr/0058；不變式 2589～2608（dev/invariants.md）；DATA.md 3.1、5.x 的鍵已經寫進去（「M7-skill-mech-a 加的」一段）
- 範圍外：features/director、contract、commission、npcs（M7-engine-I）；features/scene 裡部位 id 相關的地方（M7-small-2）；tools/、ui/、docs/content/

## 1. 各項的狀態

| K | 能力 | 狀態 | 寫法（細節見 ADR 0058、DATA.md） | 不變式 |
|---|---|---|---|---|
| K1 | 技能叫內海的管理行動，目標是格子 | 新做 | 效果 `net.cut { rounds?, row? }`（斷路；row 是整排）；造牆、拆牆照既有的 `cover`，加 `also` 一次兩格 | 2591、2589 |
| K2 | 遮蔽的倍率、帶回合數的升降、自己造的牆受傷減半 | 新做 | `attack.cover_mult`（再乘）；`cover.rounds`（核心 `run.shiftCover`，`BattleCover.shift`）；`BattleCover.by` 加修正 `cover_taken_pct` | 2589、2590 |
| K3 | 一個反應兩個時機（被攻擊時＋沒打中之後） | 新做 | 狀態 `on_missed`；`until: next_attacked`；反應 `react.on_miss` | 2593 |
| K4 | 命中的劣勢：擲兩次取低 | 新做 | 修正 `hit_adv`、`hit_adv_against`；`attack.adv`；`react.adv`；只看正負，命中那一拍帶 `rolls`、`adv` | 2592 |
| K5 | 改寫敵人下一次攻擊的目標；標記能當 needs | 新做（標記用既有的 `needs.status_kind: mark`） | 狀態 `hijack: true`；效果 `status.aim`（user、attacker、pick:<鍵>） | 2594 |
| K6 | 整場不會被釘住、不會被扣線 | 新做 | 效果 `net.untether { pin? }`（`pin: true` 也不會被釘住：釘住的條件多一條）；修正 `no_tether` | 2595 |
| K7 | 強制拔線退出 | 新做 | 反應 `out_before` 的 `react.jack_out: true`（核心 `out.as: 'jacked_out'`；只在內海） | 2596 |
| K8 | 破損輕重的修正 | 新做 | 核心修正 `wound_grade` 帶標籤 `net_break`（netcombat 的破損問它） | 2597 |
| K9 | 被釘的一方的檢定；勸降要有檢定 | 新做 | `run.save` 帶 other 時加 other 的修正 `resist`（照這次檢定的標籤）；釘住、制伏、效果 `check` 對人擲都帶 other；反應 `checked` 的 `react.dc` 照舊 | 2598 |
| K10 | 這一擊、這一輪、這一場讓目標過載的紀錄 | 新做 | `uses.overloads`、`uses.overload_round`；`AttackResult.overloaded`、`last.overloaded`；`needs.overloaded: round｜battle`；`when.other_overloaded`；效果 `subdue { bonus? }` | 2599 |
| K11 | 修正的 when 讀對手的標籤 | 新做 | `when.other_tag`（字串或陣列；結尾冒號比開頭） | 2600 |
| K12 | 這一輪誰攻擊過我 | 新做 | `when.other_attacked_me: true`（social 的 `mask_hit:<id>` 記號共用） | 2600 |
| K13 | 「下一次」用掉就沒有的 buff | 已有（M7-DD3 的 `until: next_attack`；本單加 `buff.shared`） | 同一個人給的同 id 一份，一個人用掉大家的都結束 | 2601 |
| K14 | 同一組攻擊的第二次另算 | 新做 | `when.turn_use { group, min }`；`use.per_turn` 才計數（`turn:<id>`、`turn:group:<組>`） | 2600 |
| K15 | 姿態只在第一回合 | 新做 | `stance_rounds: N`（到期自動收、做 do_off、不花行動點）；也可以用既有的 `when.first_round` | 2602 |
| K16 | 姿態開關時選人、每場一次 | 新做 | `stance_picks { on?, off? }`；效果 `branch.once` | 2602 |
| K17 | 分擔在那一擊裡 | 新做 | 核心掛點 `load.before`（只能降）；link 的分擔改在那裡算 | 2603 |
| K18 | 協力的加值與基本功、半顆骰（合唱） | 做不了（MA4） | 引擎沒有「協力」 | — |
| K19 | 全員同步：過載沉溺、不能自己換檔、不看自己的敏感度 | (a)(b) 新做，(c) 已有 | 沉溺照 link 的差額（MA11）；`sync_shifts` −9（`LINK_GEAR_NO_SHIFT`）不能自己換；(c) 偶像的檔位差已經蓋掉自己的敏感度 | 2603 |
| K20 | 修正限定某一個技能 | 新做 | 技能的 heal、vent 帶標籤 `[skill, 技能 id]` | 2604 |
| K21 | 快感傷害的加值給所有快感傷害 | 新做 | 核心掛點 `damage.before`（`out.add`）；修正 `dealt_bonus`（可以是骰）帶標籤 pleasure | 2604 |
| K26 | 名冊上的人的甲板（人面） | 做不了（MA3） | 跨 roster 與 deck，不是戰鬥判定 | — |
| K31 | 構裝體的啟動 | 已有（M6-construct） | `net_body` 由條件 `ability` 擋；本單加核對的測試 | 2608 |
| 開震動 | 反應比對傷害類型 | 新做 | `trigger.on: damaged`、`trigger.type`；`react.damage` | 2605 |
| IP2／NL1-6 | 背包裡的服裝、某風格的服裝 | 新做 | 條件 `has_outfit { style?, min? }`（features/gear） | 2606 |
| NL1-3 | 場景看對象 | 新做 | 場景條件 `scene_vs_favorite { is }`、`scene_vs_contracted`、`scene_vs_look { field, value?, min?, max? }`、`scene_vs_beast`（vs 自動填） | 2607 |
| IP4 | DATA 3.1 的牽著走範例 | 改了 | `meat { target, range [1,1], needs { overloaded: battle }, do [{ op: subdue, bonus: 4 }] }` | — |

## 2. 介面

只列 L6 會用到的；欄位與格式見 DATA.md 3.1、5.x 的「M7-skill-mech-a 加的」與 ADR 0058。

- 核心（engine/src/core/battle）：`AttackOpts.coverMultX`、`AttackOpts.adv`；修正 `hit_adv`、`hit_adv_against`、`resist`、`cover_taken_pct`、`no_tether`；`run.shiftCover(side, slot, levels, rounds, by)`、`coverBaseLevel`；`run.raiseCover(..., by)`；`overloadedIn(u, round, 'round'|'battle')`；掛點 `damage.before`（`out.add`）、`load.before`（`out.amount` 只能降）；`OUT_AS_ALLOWED`；狀態 `on_missed`、`hijack`、`aim`，until `next_attacked`，`STATUS_TRIGGERS` 加 `missed`；`run.save(..., other)`。
- 效果：`net.cut`、`net.untether { pin? }`（netcombat）；`subdue`（combat）；`attack.cover_mult`、`attack.adv`；`cover.rounds`、`cover.also`；`status.aim`；`buff.shared`；`branch.once`。
- 技能（abilities）：`when.other_tag`、`other_attacked_me`、`other_overloaded`、`turn_use`；`needs.overloaded`；`react.adv`、`on_miss`、`jack_out`；`trigger.on: damaged`、`trigger.type`；`stance_rounds`、`stance_picks`；修正 `dealt_bonus`。
- 條件：`has_outfit`（gear）；`scene_vs_favorite`、`scene_vs_contracted`、`scene_vs_look`、`scene_vs_beast`（scene，登記在 VS_CONDS）。
- 參數表（engine/data/schemas/params/）都補了，`tests/data/M7-data-params` 不再有本單的種類；五種新修正在 `MOD_NAMES` 有名字。
- `last.overloaded`：攻擊只在灌滿時寫 true，沒有就拿掉（不寫 false；`noteAttack` 的形狀照既有的 S11 測試，enemies 的 `overload_extra` 把 undefined 讀成「前面沒有會寫過載的效果」）。`load`、誘惑攻擊照舊寫 true／false。

## 3. 改了哪些檔

- 核心：engine/src/core/battle/{run,rules,registry,field,turn,effects}.ts、engine/src/core/types/battle.ts、engine/src/core/rules/names.ts（五種新修正的名字）
- combat：engine/src/features/combat/{ops,tactics,index}.ts
- abilities：engine/src/features/abilities/{types,format,conditions,social,reactions,mods,ops,battle,link}.ts
- netcombat：engine/src/features/netcombat/{out,effects,model,admin,jam}.ts（out.ts 的 `pinBlocks` 多一條「這一場釘不住」）
- gear：engine/src/features/gear/outfit.ts（新）、index.ts
- scene：engine/src/features/scene/{skills,index}.ts（只動場景條件的登記；沒碰部位 id）
- 欄位表與參數表：engine/data/schemas/ability.json、battle_status.json；params/battle/{net.untether,net.cut,subdue}.json（新）、{attack,status,cover,buff,branch}.json；params/condition/{scene_vs_favorite,scene_vs_contracted,scene_vs_look,scene_vs_beast,has_outfit}.json（新）；params/index.ts
- 測試：engine/tests/features/M7-skill-mech-a.test.ts（新，54 條）；engine/tests/pending/M7-skill-mech-a-import.test.ts（新，給轉換器的驗收）；跟著改的三個（第 4 節）
- 文件：docs/systems/DATA.md（3.1 範例、場景條件、until、needs、when、修正、「M7-skill-mech-a 加的」一段）、dev/adr/0058、dev/invariants.md（2589～2608）、本檔

## 4. 跟著改的既有測試

| 檔 | 改了什麼 | 理由 |
|---|---|---|
| engine/tests/features/M1b-ops.test.ts | 效果清單多 `subdue` | combat 註冊了新效果（K10）；清單是全列的快照 |
| engine/tests/features/M3-skill-net-b.test.ts（約 897 行） | 隊友的感載在那一擊就是 5（原本等到分擔結算後） | K17：分擔改在 `load.before` 算，同一擊裡就分掉，原本的斷言鎖的是舊的時間點 |
| engine/tests/features/M7-DD2.test.ts | `STATUS_UNTILS_ONCE` 加 `next_attacked`；`STATUS_TRIGGERS` 加 `missed` | K3 新的 until 與觸發；這兩個常數是全列的快照 |

## 5. 測試結果

- `npx vitest run tests/features/M7-skill-mech-a.test.ts`：54 條全過。
- 相關的：M7-DD*、M3-skill-net-b、M1b-ops、M7-night-skills、tests/smoke/invariants-doc、tests/data，scene、gear、nightclass 的 18 個檔（656 條），netcombat 的 M3-netcombat*、M3-net.boundary、M3-skill-net*、M3-abilities-net、M3-defeat-net、ENEMY-NET-1、M7-net-gaps*、M7-skill-netrunner-meat：全過。
- 整套（`npx vitest run`，657 個檔、17353 條）：3 條紅燈，都不是本單：`tests/whitebox/defeat.whitebox.test.ts`（defeat_event 的 versions 訊息，戰敗事件版本那張單）、`tests/features/M7-tuning-engine.test.ts`（不變式 2612，M7-tuning-engine 進行中）、`tests/boundary/ai-tasks-2.5-effects.boundary.test.ts`（性質測試，單獨跑會過）。第一次整套跑時另有本單造成的兩條，已修：`tests/core/M4-names.test.ts`（五種新修正沒有名字 → names.ts 補上）、`tests/core/battle-m1b-review-core.test.ts` S11（`noteAttack` 多寫了 `overloaded: false` → 改成只在灌滿時寫）。
- `npx tsc --noEmit`：0。`python3 tools/docs/check.py`：63 個檔，0 個問題。
- tests/data 中途有 5 條別張單的紅燈（M7-tuning-engine 的 `tuning_fuse`、`watched`、`ally_near` 缺參數表，tuning 欄位表的例子），最後一次整套跑時已經綠了。
- `npx vitest run --config vitest.pending.config.ts M7-skill-mech-a`：11 條，9 條照預期失敗（等轉換器），2 條（格式檢查、check-pack）現在就過、做完也要過。拿第 7 節的形狀試寫一份包，除了 dict 那條全過。

## 6. 下游 A：cpp-data（八棵樹的技能資料改寫）

- 交給：cpp-data
- 目標：把下表的技能從近似寫法改成本單的鍵（照設計書原文）
- 規格出處：docs/content/SKILL_TREES.md 各列；DATA.md 3.1、5.x「M7-skill-mech-a 加的」；dev/adr/0058
- 可以改的路徑：engine/data/rules/abilities.json、engine/data/schemas/battle_status.json 裡用到的狀態（或資料的 battle_status）、粉蕾絲的資料
- 可以用的介面：第 2 節
- 不可以做的事：改引擎；改設計書的數字
- 驗收測試：`npm run check-pack -- @base` 0 錯；`npx vitest run tests/features/M7-skill-mech-a.test.ts tests/data` 照樣過；每改一個技能在 tests/data 加一條「這個技能寫了這個鍵」的斷言（照 M7-skill-net-data 的寫法）
- 完成時回報：改寫表（原文｜原本的寫法｜改成）、測試結果

| 技能（id） | 欄 | 原文要點 | 改寫用的鍵 |
|---|---|---|---|
| 破冰（sk_netrunner_break_ice） | net | 打防火牆節點時遮蔽倍率 ×2 | `attack` 加 `cover_mult: 2`（取代 `cover_mult_min`） |
| 非請勿看（sk_netrunner_no_peeking） | net | 被攻擊時感載 −4；沒打中就回打 1d6＋魅力 | 反應 attacked：`react { damage: -4, on_miss: [{ op: load, who: attacker, … }] }` |
| 看錯人囉（sk_netrunner_wrong_person） | net | 鏡像：下一次被攻擊對方取低；沒打中立刻反擊 | 狀態照 battle_status 的範例 `mirror_demo`（`mods.hit_adv_against: -1`、`on_missed: [{ op: attack, who: attacker }]`、`until: next_attacked`），技能給 ally |
| 傀儡（sk_netrunner_puppet） | net | 有標記的目標，下一次攻擊由你指定目標 | `needs.status_kind: mark`；`status { status: <hijack 狀態>, aim: 'pick:to' }`；狀態照範例 `puppet_demo` |
| 改寫地形（sk_netrunner_rewrite_terrain） | net | 造牆拆牆一次相鄰兩格；或斷路到對方下一回合結束 | `cover.also: <pick 鍵>`；斷路 `net.cut { rounds: 1 }`（MA2） |
| 封鎖（sk_netrunner_lockdown） | net | 敵方整排不能換位、補位，遮蔽降一級 | `net.cut { row: true, rounds: 1 }` 加 `cover { levels: -1, rounds: 1 }` 對整排 |
| 值機（sk_netrunner_watch_duty） | net | 你造的牆受到的傷害減半 | 姿態的修正 `{ kind: cover_taken_pct, value: -50 }` |
| 灌頂（sk_netrunner_inject） | net | 目標這一回合已經過載過的話再 +1d6 | `branch { needs: { overloaded: round }, do: [多 1d6 的 attack], else: [原本的 attack] }` |
| 黑冰（sk_netrunner_black_ice） | net | 因為這一擊過載的話，他失去下一個回合，閃斷兩回合 | `attack` 後面的效果寫 `if: overloaded`（看這一擊的 `last.overloaded`） |
| 備份（sk_netrunner_backup） | net | 到戰鬥結束不會被釘、倒下不被扣線 | `net.untether { who: allies, pin: true }`（我方整排） |
| 還不准睡（sk_medic_not_sleep_yet） | net | 隊友在網內倒下時一定斷線回到現實，不被扣線 | 反應 out_before：`react.jack_out: true`（另加 `net.untether` 才清得掉已經扣上的線，MA5） |
| 主刀（sk_medic_chief_surgeon） | net | 相鄰隊友的破損一律算輕的 | 修正 `{ kind: wound_grade, value: -1, tags: [net_break], who: adjacent }` |
| 縫合手（sk_medic_suture） | net | 除錯排感載多排 2 點 | 修正 `{ kind: vent_dealt, value: 2, tags: [sk_medic_scalpel] }`（除錯是手術刀的內海欄） |
| 解鎖匠（sk_medic_locksmith） | net | 第一回合對蕾絲的近身構裝攻擊命中 +1 | 修正 `hit` 帶 `when { first_round: true, other_tag: 'lace:' }` |
| 看這邊♡（sk_socialite_look_here） | net | 目標這一回合攻擊過你，命中再 +1 | 修正 `hit` 帶 `when.other_attacked_me: true` |
| 我很清醒（sk_socialite_sober） | net | 抵抗粉蕾絲的勸降與釘住 +1 | 修正 `{ kind: resist, value: 1, tags_any: [persuade, pin] }`（MA6） |
| 媚態（sk_socialite_charm_pose） | net | 你造成的快感傷害多 1d6 | 姿態的修正 `{ kind: dealt_bonus, value: '1d6', tags: [pleasure] }` |
| 繞指柔（sk_socialite_silk） | net | 誘惑攻擊每回合 2 次；第二次傷害少 1d6 | `use.per_turn: 2`（加組名）；修正 `damage` 帶 `when.turn_use { group, min: 2 }` |
| 護航編隊（sk_pilot_escort） | net | 只在第一回合 | `stance_rounds: 1`，或改成被動修正帶 `when.first_round` |
| 煙幕護航（sk_pilot_smoke_cover） | net | 防火牆節點升一級，持續 2 回合 | `cover { levels: 1, rounds: 2 }`（目標可以是掛著的一台） |
| 安可（sk_idol_encore） | net | 換上的那一刻給一名隊友 1 點行動點（每場 1） | `stance_picks.on`；`do_on` 用 `branch { once }` 包 `ap { over_cap: true, who: 'pick:<鍵>' }` |
| 絕唱（sk_idol_swan_song） | net | 關掉時把感載灌給一個敵人（每場一次） | `stance_picks.off`（required）；`do_off` 用 `branch { once }` |
| 我來擋！（sk_idol_ill_take_it） | net | 同步中的隊友要被釘住時，那一次釘住的檢定 −5 | 反應 checked：`trigger { who: linked, if: pin }`、`react.dc: 5` |
| 代理（sk_fixer_proxy） | net | 敵方下一次攻擊的命中 −2 | `buff { who: foes, until: next_attack, shared: true }` |
| 灌流（sk_streamer_flood） | net | 改打節點：命中時那個節點被干擾一回合 | `cover { levels: -2, rounds: 1 }`（MA1） |
| 全員同步（sk_idol_all_sync） | net | 不能自己換檔、過載沉溺 | 不用改資料（引擎照 link 的檔位做） |
| 粉蕾絲的勸降（ENEMIES 4.5 節） | 敵人 | 定力對 DC，失敗拉回淺檔、失去 2 行動點 | 改成粉蕾絲對你擲的效果 `check`（`tags: [persuade]`、對人；`vs` 照 will），過了才做 `net.sync` 與扣行動點（MA6） |

## 7. 下游 B：轉換器（夜課延伸、場景看對象、服裝的學習條件）

- 交給：轉換器的負責人（tools/import/night_skills.py）
- 目標：IMP-28 IP3 的三列延伸寫成 `outside`；DOC-NL-1 T8 的三句寫成 `scene.needs`；變身、換成你喜歡的學習條件寫 `has_outfit`
- 規格出處：docs/content/NIGHT_LESSONS.md（延伸表、補充規則 6、7）；dev/work/IMP-28.md；dev/work/DOC-NL-1.md 第 4 節 T8～T10；本檔
- 可以改的路徑：tools/import/night_skills.py、tools/import/dict/night_skill_scenes.json、tools/import/tests/、tools/import/out/（重跑）
- 不可以做的事：改引擎；改設計書
- 驗收測試：**engine/tests/pending/M7-skill-mech-a-import.test.ts**（已經寫好，現在 9 條紅）；轉換器自己的單元測試照下面的 Python 存成 tools/import/tests/test_m7_skill_mech_a.py（本單不能寫進 tools/）。做完後把 pending 的檔搬到 engine/tests/data/。
- 完成時回報：改了哪些檔、轉出的件數、unresolved 的變化、測試結果

要寫成的樣子（pending 測試鎖的就是這些；`text` 不鎖）：

```json
{
  "nt_rel_leash_3": { "outside": { "cap": 2, "kind": "active", "cells": 2, "use": { "ap": 2, "per_fight": 1 },
    "meat": { "target": "enemy", "range": [1, 1], "needs": { "overloaded": "battle" }, "do": [{ "op": "subdue", "bonus": 4 }] } } },
  "nt_grit": { "outside": { "cap": 3, "kind": "reaction", "cells": 3.5, "use": { "ap": 0, "per_fight": 1 },
    "net": { "trigger": { "on": "checked", "who": "self", "if": "persuade" }, "react": { "dc": 6 } } } },
  "nt_vibe": { "outside": { "cap": 2, "kind": "reaction", "cells": 2, "use": { "ap": 0, "per_fight": 1 },
    "net": { "trigger": { "on": "damaged", "who": "self", "type": "pleasure" }, "react": { "damage": -8 } } } },
  "nt_rel_cutin_5": { "scene": { "needs": [{ "kind": "any", "of": [{ "kind": "scene_vs_favorite", "is": "not_me" }, { "kind": "scene_vs_contracted" }] }] } },
  "nt_body_clasp_1": { "scene": { "needs": [{ "kind": "any", "of": [{ "kind": "look", "field": "build", "value": "豐滿" }, { "kind": "scene_vs_look", "field": "build", "value": "豐滿" }] }] } },
  "nt_body_nuzzle_2": { "scene": { "needs": [{ "kind": "any", "of": [{ "kind": "beast" }, { "kind": "scene_vs_beast" }] }] } },
  "nt_costume_transform_3": { "requires": { "conditions": [{ "kind": "any", "of": [{ "kind": "has_item", "tag": "magical_girl" }, { "kind": "has_outfit", "style": "magical_girl" }] }] } },
  "nt_costume_your_style_4": { "requires": { "conditions": [{ "kind": "has_outfit", "min": 2 }] } }
}
```

- 咬牙忍住只寫勸降（戰鬥內）；「流竄 AI 的蠱惑」是戰鬥外的事件檢定，這一半寫不出（MA7），unresolved 留一條 engine-gap。
- dict：三列從 `outside_gaps` 搬到 `outside`；cells 讀份量欄開頭的數字（DOC-NL-1 T9）。開震動的舊原因（標籤對不上）刪掉。
- 變身與換成你喜歡的：學習條件的句子要文件代理先改（第 8 節）；改好之前可以先用 dict 覆寫，句型照第 8 節。
- 場景的 `needs` 載入時不查條件的細節（MA16），pending 測試的第一條補查；轉換器的單元測試也照樣查。

```python
"""M7-skill-mech-a：夜課延伸三列、看對象的 needs、服裝的學習條件（dev/work/M7-skill-mech-a.md 第 7 節）。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import night_skills as ns  # noqa: E402


def _bare(c):
    c = {k: v for k, v in c.items() if k != 'text'}
    if isinstance(c.get('of'), list):
        c['of'] = [_bare(x) for x in c['of']]
    return c


class MechA(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def test_outside_three_rows(self):
        o = self.by['nt_rel_leash_3']['outside']
        self.assertEqual((o['cap'], o['kind'], o['cells'], o['use']), (2, 'active', 2, {'ap': 2, 'per_fight': 1}))
        self.assertEqual(o['meat'], {'target': 'enemy', 'range': [1, 1], 'needs': {'overloaded': 'battle'}, 'do': [{'op': 'subdue', 'bonus': 4}]})
        o = self.by['nt_grit']['outside']
        self.assertEqual((o['cap'], o['kind'], o['cells'], o['use']), (3, 'reaction', 3.5, {'ap': 0, 'per_fight': 1}))
        self.assertEqual(o['net'], {'trigger': {'on': 'checked', 'who': 'self', 'if': 'persuade'}, 'react': {'dc': 6}})
        o = self.by['nt_vibe']['outside']
        self.assertEqual((o['cap'], o['kind'], o['cells'], o['use']), (2, 'reaction', 2, {'ap': 0, 'per_fight': 1}))
        self.assertEqual(o['net'], {'trigger': {'on': 'damaged', 'who': 'self', 'type': 'pleasure'}, 'react': {'damage': -8}})

    def test_gaps_left(self):
        gaps = {u['id'] for u in self.r['unresolved'] if u['class'] == 'engine-gap'}
        self.assertNotIn('nt_rel_leash_3', gaps)
        self.assertNotIn('nt_vibe', gaps)
        # 咬牙忍住的「蠱惑」一半寫不出（MA7），留一條
        self.assertIn('nt_grit', gaps)

    def test_scene_needs(self):
        self.assertEqual(self.by['nt_rel_cutin_5']['scene']['needs'],
                         [{'kind': 'any', 'of': [{'kind': 'scene_vs_favorite', 'is': 'not_me'}, {'kind': 'scene_vs_contracted'}]}])
        self.assertEqual(self.by['nt_body_clasp_1']['scene']['needs'],
                         [{'kind': 'any', 'of': [{'kind': 'look', 'field': 'build', 'value': '豐滿'}, {'kind': 'scene_vs_look', 'field': 'build', 'value': '豐滿'}]}])
        self.assertEqual(self.by['nt_body_nuzzle_2']['scene']['needs'],
                         [{'kind': 'any', 'of': [{'kind': 'beast'}, {'kind': 'scene_vs_beast'}]}])

    def test_outfit_requires(self):
        req = [_bare(c) for c in self.by['nt_costume_transform_3']['requires']['conditions']]
        self.assertEqual(req, [{'kind': 'any', 'of': [{'kind': 'has_item', 'tag': 'magical_girl'}, {'kind': 'has_outfit', 'style': 'magical_girl'}]}])
        req = [_bare(c) for c in self.by['nt_costume_your_style_4']['requires']['conditions']]
        self.assertEqual(req, [{'kind': 'has_outfit', 'min': 2}])


if __name__ == '__main__':
    unittest.main()
```

## 8. 下游 C：文件代理（docs/content；本單不能改）

- NIGHT_LESSONS 補充規則 6：「引擎沒有對應前三個的種類……轉換器先不寫」改成四種場景條件已經有了（`scene_vs_favorite`、`scene_vs_contracted`、`scene_vs_look`、`scene_vs_beast`），轉換器寫成 `needs`。
- NIGHT_LESSONS 變身的學習條件：「身上帶著魔法少女風格的服裝，或一件帶 `magical_girl` 標籤的道具（閃亮亮）」（NL1-6 (b)）；換成你喜歡的「背包裡另外帶著一件服裝」照舊（轉換器讀成 `has_outfit min 2`，MA10）。
- ENEMIES 4.5 節粉蕾絲的勸降：「定力對 DC」改成「粉蕾絲對你的定力擲」，或保留原句並註明引擎的方向（MA6）。
- SKILL_TREES：灌流「節點被干擾一回合」、改寫地形「到對方的下一回合結束」的近似（MA1、MA2），總指揮定了之後補一句。

## 9. 問題（MA）

- **MA1 灌流「那個節點被干擾一回合」怎麼讀。** 背景：內海的節點就是遮蔽格；「干擾」沒有定義。後果：讀成遮蔽 −2、1 輪，等於把半掩體打成暴露一輪。選項：(a) `cover { levels: -2, rounds: 1 }`；(b) −1；(c) 只讓那一格不能補位（`net.cut`）。建議 (a)，數字待平衡。
- **MA2 「到對方的下一回合結束」用 rounds 近似。** 背景：`cover.rounds`、`net.cut.rounds` 都以輪計，到第 N 輪結束拿掉。後果：在對方之後行動時多撐一點、之前行動時少一點。選項：(a) 照輪；(b) 另做「到某人的回合結束」的計時。建議 (a)；(b) 要另一套生命週期，等有第三個技能要再做。
- **MA3 K26 人面的名冊甲板做不了。** 背景：要 roster 的人帶自己的甲板進內海，跨 roster、deck、netcombat，不是戰鬥判定。後果：人面的叫支援仍照 `remote_call` 三選一。選項：(a) 開一張 roster＋deck 的單；(b) 改寫成固定的三選一（現在）。建議 (b)，照「收束」。
- **MA4 K18 合唱的協力做不了。** 背景：引擎沒有「協力」（兩人一起擲、加值與基本功的規則）。後果：合唱只剩深檔的半顆骰也寫不出。選項：(a) 核心做協力；(b) 改寫成「同步中的隊友打同一個敵人時，第二個人起傷害 +1」（修正 `damage` 帶 when）。建議 (b)；協力要另做一章規則。
- **MA5 還不准睡的拔線不清掉身上已經有的扣線旗標。** 背景：`jack_out` 只改這一次倒下的方式；打輸時對面沒有 tether 的話，核心改看「身上已經有 `ext.net.tethered` 的人」（效果 `net.tether` 給的），這一條不看他是不是拔線走的。後果：被粉蕾絲的釘線（`net.tether`）扣住的隊友，拔線離開照樣算扣線。選項：(a) 資料另加 `net.untether`；(b) jack_out 一併清掉 tethered。建議 (a)，兩件事分開。
- **MA6 我很清醒、咬牙忍住的方向與兩種抵抗。** 背景：本單的 `resist` 加在「別人對你擲」的 DC 上；RESIST_TAGS（`resist_lure`）是「你自己擲」或「對你的防守值擲」時的被動效果。粉蕾絲的勸降在 ENEMIES 是「你擲定力」，要讓這兩個技能生效得改成「粉蕾絲對你擲」（效果 `check`）。後果：方向反過來，擲骰的期望近似但不完全相同；冰后的 `resist_lure` 在防守值那一邊照樣讀得到。選項：(a) 勸降改成粉蕾絲擲（現在的設計）；(b) 加一種「你擲的時候」的反應觸發。建議 (a)；兩種抵抗的名字之後在 CORE_RULES 4.3 節統一。
- **MA7 咬牙忍住的戰鬥外蠱惑。** 背景：蠱惑是導演的事件檢定，沒有「每場一次」的計次，反應也進不去。後果：延伸只對戰鬥內的勸降生效。選項：(a) 只寫勸降（現在）；(b) 蠱惑事件加一個「技能給的加值」的入口（features/lure）。建議 (a)，(b) 等 K28 的日常讀者一起做。
- **MA8 scene_vs_favorite 把「沒有最喜歡的人」算 not_me。** 背景：借過一下「他最喜歡的人不是你」。後果：對沒有最喜歡的人的對象也用得出來。選項：(a) 照現在；(b) 加 `is: none`。建議 (a)，和原句的字面一致。
- **MA9 牽著走要不要放寬「失去回合」的條件。** 背景：效果 `subdue` 的條件照制伏行動（有束帶或鎖橋器、對方過載失去回合、雙方第 1 格、精英與首領餘韻疊滿）；牽著走的原文只寫「近身、這一場已經過載過的敵人」。後果：過載的那一回合之外用不到，「這一場過載過」幾乎是多餘的條件。選項：(a) 照制伏的規矩；(b) `subdue` 加一個鍵放掉「失去回合」那一條。建議 (b)，鍵名與平衡由總指揮定；做的話是 features/combat 的小改。
- **MA10 has_outfit 的「服裝」範圍。** 背景：護甲與服裝同一種設計圖（kind armor），穿著的也算。後果：防彈衣也算一件服裝；「另外帶著一件」寫成 min 2（穿著的那件＋另一件），沒穿任何東西的人要帶兩件。選項：(a) 照現在；(b) 設計圖分出 outfit 的旗標；(c) 加 `worn: false` 只數沒穿的。建議 (a)；(c) 等有第二個技能要再做。
- **MA11 全員同步的沉溺只取正的差額。** 背景：隊友照你的檔位過載時，沉溺照檔位差加，比自己的檔位低時不減。後果：淺檔的偶像不會幫隊友少疊沉溺。選項：(a) 只加不減；(b) 也減。建議 (a)，原文只寫加。
- **MA12 damaged 觸發不在反應的那一擊裡發。** 背景：反應裡的攻擊（反擊）不再觸發其他反應，避免連鎖。後果：反擊造成的快感傷害不吃開震動。選項：(a) 照現在；(b) 放開一層。建議 (a)。
- **MA13 誰寫 `data.style`、`data.styles`。** 背景：一夜限定的換裝包、快速換裝的風格是買的時候或當場選的；has_outfit 讀實例資料。後果：賣它、用它的功能沒寫之前，這兩種道具不算那個風格。選項：(a) trade／gear 的道具效果寫進實例資料（開小單）；(b) 轉換器給它們固定的標籤。建議 (a)，NL1-6 的原意。
- **MA14 次數訊息沒有提 on_missed。** 背景：狀態的 `charges` 的那一句是既有測試鎖住的。後果：玩家看到的句子沒說「沒打中也算一次」。選項：(a) 照現在；(b) 改句子並改測試。建議 (b) 交介面單一起改。
- **MA15 tease 搬進 RESIST_TAGS。** 背景：core/rules/tags.ts（M7-tuning-engine）寫「誘惑攻擊 tease 先由 features/combat 對，mech-a 做完後搬進 RESIST_TAGS」。後果：本單沒搬，兩邊各對一次的寫法還在。選項：(a) M7-tuning-engine 收尾時搬；(b) 本單搬。建議 (a)，那張還在改 tags.ts。
- **MA16 場景的 needs 載入時不查條件的細節。** 背景：夜課的 `scene.needs` 只查是不是條件的陣列，種類不存在或欄位多寫都過得了 check-pack（試過：`{ kind: no_such_kind }` 0 錯）。後果：寫錯的 needs 到用的時候才當成不成立。選項：(a) scene 的 ready 檢查補 `k.conditions.validate`；(b) 照現在、靠轉換器與 pending 測試。建議 (a)，小改，但 scene/index.ts 正在給 M7-small-2 改，等它合了再做。
- **MA17 兩種暫時的遮蔽升降並存。** 背景：abilities 既有的 `cover_temp`（自己那一格，到自己的下一回合開始拿回，真的改級數）與本單的 `cover.rounds`（核心的 shift，不動本身的級數）。後果：寫資料的人要選一種。選項：(a) 並存；(b) `cover_temp` 改成走 shift。建議 (b)，排在平衡之前的小單。

## 總指揮審定（2026-12-05）

- K1～K17、K19～K21、開震動、IP2、IP4、NL1-3、NL1-6 收下；K13、K19(c)、K31 的核對收下。ADR 0058，不變式 2589～2608。
- MA1：(a) 遮蔽 −2、一輪，數字留平衡。MA2：(a)。
- MA3：(b) 照現在的三選一。MA4：(b) 改寫成「第二個人起傷害 +1」，交 DATA-3 文件部分。
- MA5：(a)。MA6：(a) 勸降改成粉蕾絲對你擲，ENEMIES 4.5 交 DATA-3；兩種抵抗的名字留到 CORE_RULES 4.3 統一（M7-tuning-core）。
- MA7：(a)；(b) 等 K28。MA8：照現在。
- MA9：(b)。`subdue` 加一個鍵，放掉「失去回合」那一條，鍵名由 M7-tuning-core 定。
- MA10：(a)。MA11、MA12：照現在。
- MA13：(a)，併進 M7-tuning-core（換裝道具的實例寫入 style）。
- MA14：之後的介面單改句子並改測試。
- MA15、MA17：併進 M7-tuning-core。MA16：等 M7-small-5 交還 scene 後，併進下一張。
- 下游：
  - 資料、轉換器、文件第 6～8 節開 DATA-3（cpp-data）。
  - 引擎收尾開 M7-tuning-core（cpp-architect），合併 M7-tuning-engine 的下游 B、C、TE-1。
- 列進總表的近似：MA1、MA2、MA4、MA6、MA7、MA10、MA11、MA12。
