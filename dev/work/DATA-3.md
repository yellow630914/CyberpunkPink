# DATA-3 接 M7-skill-mech-a：轉換器、夜課三列、設計書改寫（cpp-data）

- 出處：dev/work/M7-skill-mech-a.md 第 6～8 節與總指揮審定；dev/adr/0058；dev/project.md（收束、用近似代替刪除、技能保留機制）
- 狀態：第 7、8 節做完；**第 6 節的 27 列沒做**（原因與選項見「問題」DT1）

## 做了什麼

### 轉換器（tools/import/night_skills.py、dict/night_skill_scenes.json）
- 延伸三列從 `outside_gaps` 搬到 `outside`，cells 讀延伸表份量欄開頭的數字（T9）：
  - 牽著走（nt_rel_leash_3）：cap 2、active、cells 2、`use { ap 2, per_fight 1 }`、`meat { target enemy, range [1,1], needs { overloaded battle }, do [subdue +4] }`。
  - 咬牙忍住（nt_grit）：cap 3、reaction、cells 3.5、`net { trigger { on checked, who self, if persuade }, react { dc 6 } }`。只寫戰鬥內的勸降；蠱惑那半在 dict 的 `gap` 欄，轉換器記一條 `engine-gap`（不 hold，MA7）。
  - 開震動（nt_vibe）：cap 2、reaction、cells 2、`net { trigger { on damaged, who self, type pleasure }, react { damage -8 } }`；舊的「標籤對不上」原因刪掉。
- `outside` 的接法抽成 `attach_outside()`，連接技能（牽著走）也能接 outside（原本只有非連接的分支會接）。
- 看對象寫 `scene.needs`（dict `link_extras`，covers 蓋掉原句）：借過一下 `any[scene_vs_favorite not_me, scene_vs_contracted]`；抱緊 `any[look build 豐滿, scene_vs_look build 豐滿]`；蹭蹭 `any[beast, scene_vs_beast]`。冰涼的手照舊是部位，記 residual。
- 學習條件（`_atom`）：「背包裡另外帶著一件服裝」→ `has_outfit min 2`（MA10，原本是 no-key）；「（身上帶著）X風格的服裝」→ `has_outfit style X`。變身 → `any[has_item magical_girl, has_outfit magical_girl]`。
- dict 的 `_meta.sources` 補了兩條出處（`outside_mech_a`、`needs`），每筆 outside 的 `src` 寫了文件與節。

### 測試
- 新增 tools/import/tests/test_m7_skill_mech_a.py（第 7 節全文，4 條）。
- 改了 test_night_skills.py 裡跟著動的斷言（延伸的 outside 清單、gap 數 9 → 7、link_extras 11 → 13、requires 42 → 43、no-key 1 → 0、換成你喜歡的的 requires、看對象不再是 residual）。
- engine/tests/pending/M7-skill-mech-a-import.test.ts 11 條全綠，已 `git mv` 到 engine/tests/features/M7-skill-mech-a-import.test.ts（工單第 7 節寫 tests/data/，依這張單的指示放 features/；兩處深度相同，檔不用改）。

### 件數
- night_skill 64 筆（不變）；outside 1 → 4 筆；`scene.needs` 0 → 3 筆；requires 42 → 43；unresolved 28 → 22 條（hold 0）。engine-gap 延伸剩 7 條：抱進懷裡、對著鏡頭笑、整夜開麥、只看這裡、今晚的客人、要看好喔，加上咬牙忍住的蠱惑那半。
- 沒動 build_all.py、rogue_ai、lore、commission_events.py、job。

## 設計書改寫紀錄（出處｜原本｜改成什麼｜為什麼）

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| NIGHT_LESSONS 補充規則 6（約 374 行） | 「現在**沒有**對應前三個的種類：缺……四種，轉換器先不寫 `needs`（只記 residual），等引擎補了再寫」 | 「四種場景條件已經有了：`scene_vs_favorite`、`scene_vs_contracted`、`scene_vs_look`、`scene_vs_beast`……借過一下、抱緊、蹭蹭由轉換器寫成 `needs`（冰涼的手是部位，照舊）」 | 第 8 節；引擎已補（ADR 0058 NL1-3） |
| NIGHT_LESSONS 扮相 3 階 變身的學習條件（約 310 行） | 「身上帶著一件帶 `magical_girl` 標籤的道具（閃亮亮）」 | 「身上帶著一件帶 `magical_girl` 標籤的道具（閃亮亮），或魔法少女風格的服裝」 | 第 8 節、NL1-6 (b)。句子順序照轉換器驗收（has_item 在前、has_outfit 在後），意思和指示的「魔法少女風格的服裝，或帶標籤的道具」一樣 |
| NIGHT_LESSONS 換成你喜歡的的學習條件 | 「背包裡另外帶著一件服裝」 | 不改（照舊） | 第 8 節；轉換器讀成 `has_outfit min 2`（MA10） |
| ENEMIES 第 9 節粉蕾絲列（431 行；工單寫「4.5 節」，實際在第 9 節「蕾絲與網內的敵人」，4.5 是首領的規則） | 「**勸降**：定力對 DC（10 ＋ 階 × 2），失敗同步檔被拉回淺檔並失去 2 點行動點」 | 「**勸降**：粉蕾絲對你擲定力（DC 10 ＋ 階 × 2；你的抵抗加在 DC 上），過了，同步檔被拉回淺檔並失去 2 點行動點」 | MA6 (a)：方向改成粉蕾絲擲，讓我很清醒、咬牙忍住的 `resist`／`react.dc` 生效；數字沒動 |
| SKILL_TREES 灌流（493 行）內海欄 | 「命中時那個節點被干擾一回合。」 | 後面補「（引擎的寫法：那一格的遮蔽降 2 級，持續一輪）」 | MA1 (a)，數字留平衡 |
| SKILL_TREES 改寫地形（268 行）內海欄 | 「或斷路持續到對方的下一回合結束。」 | 後面補「（引擎的寫法：照輪數，持續到下一輪結束）」 | MA2 (a)，近似說明 |
| SKILL_TREES 合唱（573 行；K18） | 「開著時，同步中的隊友互相協力不需要相同的基本功，協力的加值從 +2 變成 +3。深檔以上，同步中的隊友打同一個敵人時，從第二個人起傷害骰多半顆（無條件進位成 1 點）。」 | 「開著時，同步中的隊友打同一個敵人時，從第二個人起傷害 +1。」 | MA4 (b)：引擎沒有協力；原本深檔那句「半顆骰進位成 1 點」就是 +1，整句併成一句，不分檔 |

## 驗證
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：547 條全過（開工時有 2 條紅，test_imp26b 的 trailing_period 與 test_ev_26a 的 Bn11，疑似 IMP-33 進行中；後來自己轉綠）。
- `npx vitest run --config vitest.pending.config.ts M7-skill-mech-a`（搬之前）與 `npx vitest run tests/features/M7-skill-mech-a-import.test.ts`（搬之後）：11 條全過，含 scene.needs／學習條件的條件登記格式檢查、check-pack 0 錯 0 警告。
- `npm run check-pack -- @base`：0 錯 0 警告；`--fill-legacy tools/import/out/night-skill.pack.json`：0 錯 0 警告。
- `python3 tools/docs/check.py`：63 個檔，0 個問題。

## 問題

### DT1 第 6 節的 27 列沒做：資料不是轉換器產出的
- 事實：八棵樹的技能（engine/data/rules/abilities.json，216 筆）是 M7-skill-net-data 手工搬進去的，沒有轉換器寫它；`ui/scripts/build-content.mjs` 只給介面讀文字。而且 tests/data/M7-skill-net-data 要求正式資料和 engine/tests/fixtures/skills/*.ts「一字不差」。要改 27 列得動 engine/data（abilities.json、schemas/battle_status.json 的狀態）、engine/tests/fixtures、tests/data 新斷言，與這張單「除了 git mv 不碰 engine/」衝突。第 6 節原本寫的可改路徑正是這些。
- 選項：(a) 另派一張 cpp-data 單，照第 6 節原樣做（改 abilities.json、夾具、加每技能一條斷言），解除 engine/ 限制；(b) 這張單放寬，讓我直接改 engine/data 與 engine/tests/{fixtures,data}；(c) 做轉換器，從 SKILL_TREES 抽技能產出 abilities.json（大工程，違反「收束」）。
- 建議：(a) 或 (b)，擇一；(c) 不建議。27 列的鍵與對應表已在第 6 節寫好，是機械工作。

### DT2 變身學習條件的句子順序
- 指示寫「魔法少女風格的服裝，或帶標籤的道具」，但第 7 節的兩份驗收測試都鎖 `has_item` 在前、`has_outfit` 在後。
- 選項：(a) 設計書照驗收的順序（現在的做法）；(b) 設計書照指示的順序，改兩份測試。建議 (a)，意思相同。

### DT3 工單寫的章節對不上
- 「ENEMIES 4.5」實際是第 9 節（粉蕾絲列在 431 行）。已改對的位置，沒有別的影響。

### DT4 pending 測試搬去哪
- 第 7 節寫 tests/data/，這張單的指示寫 tests/features/。照指示放 features/。無需決定。

## 總指揮審定（2026-12-05）

- 第 2、3 項收下：夜課的 outside 1 → 4，needs 0 → 3，unresolved 28 → 22；設計書改了七處。DT2、DT4 的偏離收下。
- DT1：(b)，放寬限制，由同一張單直接改 `engine/data/rules/abilities.json`、`engine/tests/fixtures/skills/*.ts`、tests/data。
  - M7-tuning-core 的 MA17 正在改 abilities 的 `cover_temp`，同一批檔案會撞，所以等 M7-tuning-core 交還之後再做。到時由總指揮叫醒這張單接著做。

## 接續（M7-tuning-core 交還之後）

### 做了什麼
- **第 6 節的 27 列**：24 個技能的內海欄改成新的鍵，1 列（全員同步）不用改，1 列（粉蕾絲勸降）資料端沒有東西（見 DT5），1 列（看這邊♡）寫不出（見 DT6）。做法：先改夾具（engine/tests/fixtures/skills/{netrunner,medic,socialite,pilot,idol,broker,streamer}.ts），再把 `net` 與 `use.net` 同步進 engine/data/rules/abilities.json（兩邊一字不差，M7-skill-net-data 照檢）。
- 新增兩個戰鬥狀態（engine/data/rules/battle_statuses.json）：`mirror`（鏡像：hit_adv_against −1、on_missed 反擊、until next_attacked）、`puppet`（傀儡：hijack、until next_attack），照 battle_status 的範例。
- 五筆原本是 pending 的內海欄寫上了（還不准睡、主刀、傀儡、看錯人囉、我很清醒）；NET_PENDING 10 → 5（剩合唱、共鳴機師、偽裝、大家、聚光燈）。
- 每個技能一條斷言：engine/tests/data/M7-skill-mech-a-data.test.ts（24 條）。
- **M7-tuning-core 下游 A**：tools/import/items.py 加 `style_pick_of()`，從 ITEMS 第 9 節讀：一夜限定（標籤欄「買的時候選一個風格」）→ `{ count: 1, from: 十四款表的風格 id }`，快速換裝（效果欄「存三套風格」）→ `{ count: 3 }`；牽著走的 `subdue` 加 `waive: ['lose_turn']`（dict）。pending 測試 M7-tuning-core-import 4 條全綠，已 `git mv` 到 engine/tests/features/。
- 跟著改的既有測試：M3-data-rules、M1b-data-rules（狀態多 2 個）、M7-skill-net-data（pending 清單）、tools/import 的 test_m7_skill_mech_a.py（牽著走多 waive）。
- 沒動 ui/、work、npcs、director、build_all.py 以外的 IMP-33 檔（build_all.py 只重跑沒改）。

### 改寫表（出處｜原本｜改成什麼｜為什麼）

| 技能 | 原本 | 改成 | 為什麼 |
|---|---|---|---|
| 破冰 | `attack { pierce 2, cover_mult_min 1 }` | `attack { pierce 2, cover_mult 2 }` | K2：遮蔽倍率再乘，取代近似 |
| 非請勿看 | `react { damage −4 }`，沒打中回打沒寫 | 加 `react.on_miss [{ load, who attacker, 1d6+mod:charm }]` | K3 |
| 看錯人囉 | pending | 狀態 `mirror`；目標 `ally_or_self`（原文含自己，和現實欄同種）；`status { status: mirror }` | K3、K4；第 6 節寫 ally，原文是含自己，所以用 ally_or_self |
| 傀儡 | pending | `needs.status_kind mark`、`picks to`（kind foe）、`status { puppet, aim pick:to }` | K5。「下一回合的第一次攻擊」寫成下一次攻擊（until next_attack） |
| 改寫地形 | 只做拆牆一次兩格 | 三選一（目標 any_slot）：拆牆、造牆都 `cover { also }`，斷路 `net.cut { rounds 1 }`；檢定標籤 admin:breach／wall／cut | K1；MA2：到對方下一回合結束照輪數近似成一輪 |
| 封鎖 | `cover { who foes, −1 }`（沒有斷路） | 加 `net.cut { who foes, row, rounds 1 }`，cover 加 `rounds 1` | K1、K2；MA2 |
| 值機 | 只有檢定 +2 | 加 `cover_taken_pct −50` | K2 |
| 灌頂 | branch needs.status flash（近似） | branch needs.overloaded round，是的話 4d6＋1d6，else 4d6 | K10 |
| 黑冰 | branch needs.status flash（近似） | 兩個 status 效果各帶 `if: overloaded` | K10 |
| 備份 | 只有排 8 點感載 | 加 `net.untether { who allies, pin true }` | K6 |
| 還不准睡 | pending | `trigger out_before／ally`、`react.jack_out`、`do [net.untether]` | K7；MA5 (a) |
| 主刀 | pending | `wound_grade −1`，標籤 net_break，who adjacent | K8 |
| 縫合手 | `vent_dealt 2`，標籤 skill | 標籤改 sk_medic_scalpel | K20 |
| 解鎖匠 | `hit +1`，when first_round、wield melee | when 加 `other_tag: lace:`（wield melee 保留，原文是近身構裝攻擊） | K11 |
| 我很清醒 | pending | `resist +1`，tags_any persuade、pin | K9；MA6 |
| 媚態 | `tease_bonus 1d6`（只算誘惑攻擊） | `dealt_bonus 1d6`，標籤 pleasure | K21：所有快感傷害 |
| 繞指柔 | 只有 `turn_extra` | 加 `dealt_bonus 1d6*-1`（pleasure），when.turn_use { group tease, min 2 } | K14。值寫 `1d6*-1`：公式文法不收 `-1d6`；用 dealt_bonus 而非 damage，因為誘惑攻擊的傷害是快感傷害，damage 修正不一定吃得到 |
| 護航編隊 | 開得了的條件是第一回合，開了一直有效 | 加 `stance_rounds 1`（use.net.first_round 保留） | K15 |
| 煙幕護航 | `drone.smoke rounds 2` | `cover { levels 1, rounds 2 }` | K2；ADR 0061 之後暫時遮蔽只有核心這一種 |
| 安可 | do_on 用 pick_random 挑人、沒有每場一次 | `stance_picks.on`（mate）、`branch { when sync_min deep, once encore }` 包 `ap { who pick:mate, over_cap }` | K16 |
| 絕唱 | do_off 用 pick_random 挑人 | `stance_picks.off`（foe，required）、`branch { once swan_song }` 包 `link.dump` | K16 |
| 我來擋！ | out_before 直接擋下釘住（比 −5 強） | `checked`／linked／if pin、`react.dc 5` | K9 |
| 代理 | 買情報的 buff：turns 1、到自己回合結束 | `until next_attack`、`shared true` | K13 |
| 灌流 | 只能打化身 | choose 二選一：打化身、打節點（`attack damage 0` 加 `cover { −2, rounds 1, if hit }`） | MA1 (a)，數字留平衡 |
| 全員同步 | — | 不用改 | 引擎照 link 的檔位做 |

### 測試結果
- tests/data：32 檔全過（含 M7-skill-net-data 的一字不差）。
- tools/import：548 條全過。`build_all.py` 重跑，總包 check-pack 0 錯（234 個警告是敵人的，這張單前就有）。`tools/docs/check.py` 0 個問題。
- engine：`vitest run tests/features tests/data tests/smoke tests/core` 14650 條，2 條紅：M6-dress（「內容種類重複註冊：style_tag」）是 M7-tuning-core 的 `style_tag` 重複註冊造成，不是這張單；M5-crowd 的灌流（要加 `pick.way`）是這張單造成，已修，單獨跑過。
- `npx tsc --noEmit`：1 個錯，`src/index.ts(8,1) TS2308 StyleRow 重複匯出`，和上一條同一個來源（M7-tuning-core 的 core/content/styles.ts 與另一處都匯出 StyleRow），不是這張單。
- 跟著改的 features 測試（斷言鎖的是舊的近似）：M3-skill-net-a（傀儡、主刀不再 pending；黑冰、灌頂、改寫地形、封鎖、解鎖匠的斷言照新的鍵）、M3-skill-net-b（灌流要選 `way`、絕唱關掉要選敵人、我來擋改成 DC +5）、M7-skill-netrunner-meat（改寫地形內海也是 any_slot）、M5-crowd（灌流選 `way`）。

### 問題
- **DT5 粉蕾絲的勸降沒有資料可改。** 資料端沒有一筆「勸降」的敵人行動（ENEMIES 第 9 節的粉蕾絲是一類的說明，enemies.json 的 en_lace_wild_maid 等只有灌流與釘住）。設計書已改成粉蕾絲對你擲；要不要給粉蕾絲加一個 `check { tags: [persuade] } → net.sync` 的行動是新增內容，不在這張單。選項：(a) 不加；(b) 另開單給高階粉蕾絲加。建議 (a)，等平衡。
- **DT6 看這邊♡ 寫不出「目標這一回合攻擊過你再 +1」。** `when.other_attacked_me` 只能放在修正（mods）的 when 裡，而修正只有被動與姿態生效；看這邊是主動技能（lure），lure 的 hit 只收公式，沒有條件。維持原本的 `lure { hit 1 }`（近似），沒改。選項：(a) 維持；(b) 做成 do（buff 帶 tease_hit 修正 when.other_attacked_me，再 tease），但內海的 tease 與 lure 是兩條路，要先確認；(c) lure 多一個 `hit_if_attacked`（補引擎，小）。建議 (c)。
- **DT7 合唱（K18）資料仍是 pending。** 設計書已改成「第二個人起傷害 +1」，但 `when` 沒有「這個敵人這一輪已經被同步中的隊友打過」的條件。選項：(a) 維持 pending；(b) 補一個條件（引擎）。建議 (a)，等平衡再決定值不值得。
- **DT9 動了一行 engine/src（超出放寬的範圍，請總指揮確認）。** 花掉全部 RAM 的技能（黑冰）在 `action.done` 掛點裡做的攻擊，結果沒有交給後面的效果（`attacked` 沒傳進 `skillEffects`），所以 `if: overloaded`（K10 的 `last.overloaded`）永遠讀不到。改了 engine/src/features/abilities/battle.ts 的該掛點：`const attacked = doAttack(...)`，再傳 `skillEffects(..., spent, attacked)`。M3-skill-net-a 的黑冰測試（過載的那一擊失去回合、閃斷兩回合）因此轉綠。若不想讓資料單改 src，退回這一行並把黑冰改回 `branch needs.overloaded: round`（近似成這一輪已經過載過）。
- **DT8 灌流「改打節點」的 `attack damage 0`、傀儡的 `picks to` kind `foe`** 是依參數表寫的，格式檢查過了，沒有跑戰鬥測試；到平衡時要看一遍行為（打節點的那一下算不算攻擊、傀儡能不能改打我方）。

## 總指揮審定・接續（2026-12-05）

- 收下第 6 節：24 個技能的內海欄改寫、mirror／puppet 狀態、5 筆 pending 寫上、煙幕護航改用 cover.rounds，24 條斷言。
- 收下 battle.ts 的一行改動：把 `attacked` 傳給 `skillEffects`。這是真的錯誤，花掉全部 RAM 的技能讀不到 `if: overloaded`，接受。
- 收下跟著改的既有測試，它們原本鎖的是舊的近似。
- 繞指柔寫 `1d6*-1`：接受。
- 看這邊♡：維持原樣，列進引擎候補（主動技能的 lure 要能帶條件）。總表記一筆。
- 粉蕾絲勸降：只改設計書，接受。
- DT6：合唱缺「這個敵人已被同步中的隊友打過」的條件，列進引擎候補。
- DT7、DT8：灌流改打節點、傀儡的 picks to 只過了格式檢查，列進白箱和平衡項目。
- M6-dress 的紅燈：測試自己掛了 style_tag 種類，現在核心已經登記，撞名。總指揮已把測試裡的假種類拿掉，69 項全綠。
