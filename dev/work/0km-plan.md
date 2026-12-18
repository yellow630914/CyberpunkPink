# 0km-plan：說明有寫、引擎沒做的效果——依效果類型的補做提案

- 交給：總指揮（拿給使用者一類一類決定；決定之後再拆成第 5 節的工單）
- 目標：把構裝、快駭、載具、武器設計圖、調校、道具、能力裡「說明寫了、資料或引擎沒做」的效果，依效果類型分組，每一類寫出近似做法、要新增的通用機制與狀態、和說明差在哪、難度。
- 規格出處：ITEMS 第 11 節（構裝 11.1～11.6）、第 13 節（V 級構裝）、11.9 節（快駭，第 2997～3041 行）、武器設計圖表（第 1177～1260 行）、第 14 節（載具）；CYBERSPACE 4.2、第 6 節；COMBAT_SYSTEM 第 4、5 節與第 240 行；`tools/import/out/item.unresolved.json`、`tools/import/out/tuning.unresolved.json`；`engine/data/rules/abilities.json`（pending 7 個）；`dev/work/盤點-道具效果落差.md`（第 20、21、27 項和本單重疊）。
- 範圍與查法：pack 的 construct 139 筆（武器 47、防護 21、工具 35、駭入程式 26、構裝體 10，含比賽版 4 筆與 V 級 4 筆）、quickhack 10 筆、vehicle 9 筆、武器設計圖 11 筆、調校 6 條、item.unresolved 360 條（279 件）、能力 7 個。每一件讀說明、對資料與引擎的讀法；引擎已經做到的標「已做」或「要核對」。
- 本單只寫提案：沒有改程式與資料。

## 怎麼讀

- 第 1 節是總表，一類一行，給使用者勾「做／近似／不做／改說明」。
- 第 3 節是主體：每一類寫筆數、涵蓋哪些物品、建議做法（近似法、新狀態、新欄位）、和說明差在哪、難度。
- **筆數**是件數；同一件物品有好幾條效果時，每一類各算一次。同系列寫成 `_1～4`。比賽版（`cs_maze_*`）由 `tools/import/sea_fixed.py` 照 I 級抄，I 級補好就自動有，列在括號裡。
- **難度**：低＝只改資料（匯入器或它讀的來源）；中＝一個功能裡的小改；高＝核心新機制，或跨好幾個功能。
- 通用機制編號 G1～G13 在第 2 節；新狀態編號 S1～S43 在第 4 節；工單 W1～W18 在第 5 節。
- 逐筆明細在附錄 A～D。

---

## 0. 現況：已經有、可以直接用的東西

**構裝的資料與讀法**
- `features/deck/model.ts` 的 ConstructEntry 已有 `do`、`mods`、`target`、`passive`、`traits`、`advanced`／`ultimate`（各收 `do`、`mods`）；構裝體有 `BodyWeaponDef`（可寫 traits）與五款特性。
- **但匯入器 `tools/import/items.py` 的 `do_construct`（約第 1174 行）一筆 do、target、mods、advanced、ultimate 都沒寫**：說明是 `construct_desc` 從「特性、進階、終極」三欄接起來的文字。所以工具構裝按了只扣行動點與 RAM，武器構裝只有原型的數字。
- `features/netcombat/tools.ts`：不是被動的工具註冊成行動 `net_tool:<id>`；效果是 `do`，深檔以上加 `advanced.do`，全檔再加 `ultimate.do`；`installTiers` 照檔位給 advanced／ultimate 的 mods。
- `features/deck/battle.ts` 的 modifier **只給 `class === 'tool' && passive` 的 mods**；武器與防護構裝寫了 mods 也不會生效。
- `features/netcombat/jam.ts`：武器構裝的 `do` 在 `attack.after`、命中時做；`last` 只帶 `{ hit: true, crit }`，沒有 downed。
- 駭入程式的 `admin`（破城槌、泥瓦匠、拆遷隊、斷路器、王座、拖把、紅點）已經照「管理動作」欄做好；構裝體的五款特性（`gate_trace_5`、`lasting_plus_1`、`deep_only`、`no_move`、`backlash_plus_10`）已做。

**核心（L5）**
- 推、拉：武器帶 `push`、`pull` 特性時，`run.attack` 命中後自動推拉（`core/battle/run.ts` 第 702 行）。霰彈槍原型帶 push、鞭帶 pull，所以懺悔、服務中斷的「推一格」、網線的「拉近一格」**應該已經生效，要核對**。
- 戰鬥狀態的欄位：`mods`、`no_move`、`hold_slot`、`lose_turn`、`turn_start {ap, hp, load}`、`once`、`until`、`turns`、`stacks_max`、`per_stack`、`on_end`（自然到期才做）、`opposite`、`on_turn_start`、`on_attacked`、`on_hit_taken`、`on_missed`、`guard`、`charges`、`taunt`、`stealth`、`breaks_on`（`attack` 或行動標籤，例 `group:item`）。
- until：`own_turn_end`、`own_turn_start`、`source_turn_start`、`source_turn_end`、`battle_end`、`next_overload`、`next_attack`、`next_hit_taken`、`next_attacked`。「到下次過載」配 `on_end` 就是「每場一次、過載時觸發」。
- 修正（MOD_KINDS）已有：`hit`、`hit_against`、`evade`、`dice`、`damage`、`pierce`、`armor`、`crit_margin`、`move_ap`、`action_ap`（最少 0）、`action_ram`（最少 1，不能減到 0）、`ap_regen`、`ram_regen`、`load_taken_pct`、`refill`、`trace_round`、`trace_admin`、`trace_hack`、`sync_cap`、`resist`、`firewall`、`cover_level`、`hit_adv_against`……
- 效果的 who：`target`、`self`、`allies`、`adjacent`、`near`、`foes`、`slot`、`area`（目標格加 `pick.also`）、`attacker`、`victim`、`pick:<鍵>`；if：`hit`、`miss`、`crit`、`downed`、`overloaded`、`ok`、`fail`、`first_round`、`not_first_round`。
- 現成的效果：`status`（可蓋 until、turns、stacks）、`unstatus`、`load`、`vent`、`afterglow`、`shift`（push／pull，n）、`swap`、`cover`、`ap`、`pool`（ram）、`strike`（臨時武器，hit 可寫公式）、`throw`、`decoy`、`one_of`、`pick_random`、`branch`、`reveal`（整邊攤開）；內海的 `net.jam`、`net.pin`、`net.unpin`、`net.untether`、`net.trace`、`net.ram`、`net.crack`。
- 掛點：`battle.start`、`unit.ready`、`turn.start`、`attack.before`、`attack.hit`（`out.negate` 讓這一擊不算）、`attack.after`、`damage.before`（`out.add`）、`load.before`、`sink.before`、`overload`（帶 `flash {pool, before}`，在閃斷之後）、`out`、`moved`、`check.before`。
- 計數：`unit.uses`；`turn:` 開頭的鍵每回合開始清掉；`action.done` 掛點專門給「每回合第一次才便宜」記次數（`core/battle/registry.ts` 第 500 行）。
- 公式：整數、NdM、tier、grade、spent、hp_max、load_max、`skill:<基本功>`、`mod:<屬性>`，可以 `*整數`、用 `+` 接。
- 熔斷器的單位標籤 `breaker_first` 吸收第一次過載（`run.ts` 的 BREAKER_FIRST）。

**被動效果與其他功能**
- 被動效果五種：attr、stat、check、mod（可帶 tags）、unit_tag，各自可帶 if 條件（例 watched）；來源是封閉清單。gear 來源已經讀穿著的設計圖 effects、零件 effects、戴著的飾品 effects、背包裡的工具 effects（`features/gear/passive.ts`）。
- 開場掛狀態的前例：`condition_def.battle_status`，由 `features/condition/time.ts` 在 `battle.start` 掛上。
- 直播：`features/live` 的事件是封閉清單 EVENTS，熱度由事件換算；沒有「熱度 +N」的效果。核心的 `audienceOf` 與條件 `watched` 已有；內海的群眾由 `netcombat/audience.ts` 回答。
- 現實的掃射在 `features/combat/attack.ts`（彈匣 2 格、定力 DC 13＋`fx.suppress_dc`、沒過給 suppressed）；**內海的 `net_attack` 沒有掃射**。
- 設計圖（BlueprintEntry）**沒有 fx**；`features/combat/fx.ts` 的 misfire 只讀零件的 `on_use.jam`、`on_use.backfire`（自然 1 時）。
- 叫車（`vehicle.call`）只在現實；車叫進來變成一格的掩體。**沒有任何行動能駭載具**。
- 敵人資料沒有 tags；`enemies/stats.ts` 轉出單位標籤 `lace:<顏色>`；遺魂（`en_ghost_wreck`，kind program）沒有專屬標籤。
- 內海地圖 `net_map` 有 `faction`（hizakura、starbelle、nectar……），可以推出「這是誰的子網」；目前沒有人讀。

---

## 1. 總表（一類一行）

| 類 | 名稱 | 筆數 | 主要做法 | 新狀態 | 難度 | 建議 |
|---|---|---|---|---|---|---|
| 3.1 | 範圍攻擊（打相鄰多格） | 13 | G3 核心的 area | 0 | 高 | 做 |
| 3.2 | 內海掃射 | 4 | G4 掃射共用 | 1 | 中 | 做 |
| 3.3 | 命中附帶的控制 | 11 | 構裝 do＋狀態 | 2 | 中 | 做 |
| 3.4 | 推拉與換位 | 10 | 原型特性（核對）＋shift、swap | 1 | 低 | 做 |
| 3.5 | 每回合效果 | 11 | 構裝 on_turn_start、整場帶著的狀態 | 6 | 中 | 近似 |
| 3.6 | 次數計數（每場一次、每回合第一次） | 14 | count 效果、開場狀態＋until | 7 | 中 | 近似 |
| 3.7 | 過載、閃斷與倒下的掛點 | 7 | 構裝 on_overload、breaker_first、調校新掛點 | 1 | 中 | 做 |
| 3.8 | 檔位限制與檔位條件 | 16 | G5 min_gear、gear_mods；sync_cap | 0 | 中 | 做 |
| 3.9 | 數值修正（拿在手上、裝著就有） | 15 | 構裝 mods | 0 | 低 | 做 |
| 3.10 | 工具構裝的基本效果（只缺資料） | 15 | 現成效果 | 2 | 低 | 做 |
| 3.11 | 追蹤度事件與子網的牌子 | 33 | net.trace、trace_round、G7 子網 | 2 | 中 | 做 |
| 3.12 | 行動點與 RAM 花費 | 10 | 先扣再退、action_ap | 2 | 中 | 近似 |
| 3.13 | 沉溺與餘韻 | 10 | 公式加餘韻層數、sink.before | 0 | 中 | 做 |
| 3.14 | 直播與觀看數 | 7 | G8 live.heat、條件 watched | 0 | 中 | 近似 |
| 3.15 | 對特定敵人與目標 | 9 | G9 vs 標籤、敵人 tags | 0 | 中 | 做（靜電改說明） |
| 3.16 | 新的管理行動 | 3 | admin 加兩個鍵 | 1 | 中 | 近似 |
| 3.17 | 載具 | 9 | G13 on_call；條件檢定；駭不了不用做 | 0 | 中 | 做 |
| 3.18 | 隱形、看穿與目標規則 | 14 | cloaked 改 until、單一目標看穿 | 6 | 中 | 做 |
| 3.19 | 釘住 | 7 | net.pin auto、resist pin、no_pin | 0 | 低 | 做 |
| 3.20 | 防護與受傷的倍率 | 8 | 傷害類型當修正標籤 | 1 | 中 | 做 |
| 3.21 | 自然 1：炸膛與怪癖 | 9 | G12 設計圖 fx、if fumble | 0 | 低 | 做 |
| 3.22 | 免疫：不會被駭、不卡彈、不受壓制 | 10 | immune 標籤、unhackable、jam_immune | 0 | 中 | 做 |
| 3.23 | 快駭的分級與失效狀態 | 13 | by_grade＋新狀態 | 7 | 低 | 做 |
| 3.24 | 腳本的現實一半 | 14 | G11 use 分層 | 1 | 中 | 做 |
| 3.25 | 有條件的檢定、親和與曝露 | 27 | G10 被動條件、檢定標籤 | 0 | 中 | 部分做 |
| 3.26 | 藥的副作用與時效 | 22 | G10 battle_status、藥的時效 | 4 | 中 | 部分做 |
| 3.27 | 工具與場外功能 | 39 | 旗標型被動數值，各功能讀 | 1 | 中 | 挑著做 |
| 3.28 | 數字缺值（要使用者定數字） | 24 | 補數字 | 0 | 低 | 決定數字 |
| 3.29 | 能力 7 個 pending | 7 | 各自 | 1 | 中～高 | 挑著做 |
| 3.30 | 成人場景道具（scene 缺口） | 100 | 另開 scene 擴充設計 | 0 | 高 | 另案 |
| 3.31 | 不做、維持或改說明 | 77 | 維持；少數改說明 | 0 | 低 | 維持 |

新狀態合計 43 個（第 4 節）。

---

## 2. 通用機制

### G1 構裝的資料管線（ITEMS → items.py → construct）
- ITEMS 11.2～11.6 與第 13 節 V 級的表各加三個 JSON 欄：「效果碼」「進階碼」「終極碼」，寫法同 11.5 的「管理動作」欄（陣列就是一級一格，照「級」欄的順序）。欄內是構裝資料的鍵：`do`、`mods`、`target`、`start_status`、`on_attack`、`on_turn_start`、`on_overload`、`on_activate`、`min_gear`、`gear_mods`、`vs`、`area`、`jam_immune`、`unit_tags`。
- `tools/import/items.py` 的 `do_construct` 照欄寫進資料；比賽版照舊由 `sea_fixed.py` 抄 I 級。
- `features/deck/model.ts`：ConstructEntry 收新鍵；advanced／ultimate 放寬成收和基本相同的鍵（現在 tierProblems 只收 do、mods）。
- `features/deck/battle.ts` 的 modifier：武器構裝的 mods 只在「拿在手上、而且用這一把」時算（看 `q.weapon`）；防護構裝的 mods 在開著時算；被動工具照舊。

### G2 構裝的事件掛點（netcombat）
- `do`（命中時，現有）：`last` 補 `downed`（這一擊打倒他）與 `natural`。
- `on_attack`：每次用這一把攻擊之後都做（命中與否），可以用 if（hit、miss、crit、downed、fumble），也可以寫 `when_tags`（這一擊帶的標籤，例 `sweep`）。
- `on_turn_start`：裝著的人每回合開始時做（防護、工具；武器要拿在手上才算）。用 `core` 的 `turn.start` 掛點。
- `on_overload`：裝著的人過載之後做，掛核心的 `overload` 掛點（在閃斷把 RAM 歸零之後，payload 有 flash）；寫 `once: true` 就每場一次。
  不能用「until next_overload＋on_end」做的原因：`on_end` 在 `run.overload` 裡比閃斷早（run.ts 約第 1163 行對第 1190～1194 行），留 RAM 的效果會被閃斷蓋掉。
- `start_status`：開打時掛上的戰鬥狀態（`unit.ready` 或 `battle.start`）。
- `on_activate`：構裝體啟動時做（`netcombat/body.ts`）。
- 構裝體武器（BodyWeaponDef）也收 `do`、`area`。

### G3 範圍攻擊 `area`（核心 L5；現實、內海、機甲共用）
- BattleWeapon 加 `area?: { cells: 2 | 3 }`；`weapon_class`、設計圖的 battle、武器構裝、構裝體武器都可以寫。
- 核心給一個 `areaPick(battle, attacker, target, weapon)`：cells 2 要選 `also`（目標格的左或右一格；在邊上自動挑，沿用 `features/combat/schema.ts` 的 adjacentPick 做法，搬到核心）；cells 3 不用選（兩邊都打）。
- `run.attack` 收 `opts.area { slots }`：擲一顆 d20、照每個人自己的迴避比；傷害骰擲一次，各自扣各自的防護；被波及的帶 AREA_TAG（護衛不轉、潛行照打，同投擲）；每個命中的人各算一次 `attack.after`（武器構裝的 do 每人做一次）。
- 行動接上：現實 shoot（`features/combat/attack.ts`）、內海 net_attack（`netcombat/actions.ts`）、構裝體武器（`netcombat/body.ts`）、快駭（`features/hack`）各自把 area 的 pick 列出來。`who: 'area'` 的效果照舊讀 `pick.also`。
- 機甲的 blast（`mech/traits.ts` 打後面一格）之後可以改用 `pick: 'behind'`；本批不動。
- **要使用者決定**：COMBAT_SYSTEM 第 240 行「重武器打相鄰的兩格」要不要整個原型套用（`weapon_classes.json` 的 heavy 加 `area: { cells: 2 }`；榴彈、煙花就自動有）。建議套用，照設計書。

### G4 掃射共用
- 現實掃射的「擲定力、給壓制」抽成核心的 helper（例 `run.sweepSave(target, dc, by)`），現實與內海都呼叫；DC 13＋fx 的 suppress_dc 照舊。
- 內海：`net_attack` 對帶 `sweep` 特性的武器（輕機槍原型帶 sweep）列 pick `sweep`，多花 1 RAM，不管命中與否都擲。
- 洗版機進階「壓制同時打到相鄰的一格」：掃射時再列 G3 的 `also`，那一格的人也擲豁免。

### G5 檔位：`min_gear` 與 `gear_mods`
- `min_gear: 'deep' | 'full'`：武器的攻擊行動與工具的 `net_tool` 加 blocks「淺檔不能用」；防護與被動的 mods 在檔位不夠時不給。檔位讀 `gearOf`（`ext.net.sync`）。
- `gear_mods: { deep?: mods, full?: mods }`：不看等級、只看現在的檔位。
- 修正是查詢時算，換檔自動跟上。

### G6 核心小擴充（一張核心單）
- a. EFFECT_IF 加 `fumble`（命中骰自然 1）。
- b. STATUS_UNTILS 加 `next_hit`：被命中一次就結束，傷害被擋到 0 也算（現有 `next_hit_taken` 在 0 傷害時不結束，所以「把一次傷害降到 0」的狀態會一直留著）。
- c. 狀態欄位 `no_tags: string[]`：帶著的人不能做有這些標籤的行動（blocks 寫狀態名）。
- d. 狀態免疫：單位標籤 `immune:<狀態 id>` 時 `status` 效果不掛（被動 unit_tag 就給得出來）。
- e. 公式加兩個名字：`layers`（落點那個人的餘韻層數）、`my_layers`（做的人的）。
- f. MOD 加 `damage_taken`（被打的人受到的傷害固定 +N）、`crit_margin_against`（打他的要害門檻加減，可帶標籤 melee）。
- g. 算防護、`load_taken_pct`、`hp_taken_pct`、`damage` 時，把傷害類型當標籤（`type:<id>`）帶進修正查詢，修正就能只對快感或只對神經。
- h. 效果 `count { key, at, do }`：`unit.uses[key]` +1，等於 at 時做 do；key 用 `turn:` 開頭就每回合清。「每場一次」「每回合第二次」都用它。
- i. 單一目標看穿：帶有標籤 `revealed` 的狀態，核心的 revealed 也算他攤開（探針、掃描器）。
- j. 狀態欄位 `cannot_target_source: true`：帶著的人不能選給他狀態的那個人當目標（迴圈攝影機）。
- k. 效果 `negate`：在狀態的 `on_attacked` 裡讓這一擊不算（誘餌）。要先核對 on_attacked 是否在命中判定之前跑；不是的話改用 `attack.hit` 掛點的 `out.negate`。

### G7 子網的牌子（netcombat）
- 內海戰鬥開打時，照起點的 `net_map.faction` 在 `battle.field` 記 `subnet:<faction>`；效果的 `branch` needs 加 `subnet`，修正加條件 `subnet`。
- 用在「回報後門」：客服專線、客服窗、探針（夜鶯），藥白澤（崑崙）、靜默（夜鶯）。
- **要使用者決定**：夜鶯、崑崙各對到哪個 faction id（現有 net_map 只看到 hizakura、starbelle、nectar 等）。

### G8 直播熱度效果（live）
- live 註冊戰鬥效果 `live.heat { amount }`：在 timeline 留一拍（標籤 live_heat），live 結算戰鬥事件時把熱度 +amount；沒開直播就什麼都不做。
- 構裝修正的條件加 `watched`（有人在看或直播中；核心 audienceOf 已有）。

### G9 對特定目標
- 構裝的修正與效果加 `vs: [單位標籤]`：對方有其中一個才算。
- 敵人資料加 `tags`，`enemies/stats.ts` 轉成單位標籤；黑蕾絲與遺魂寫 `pleasure_foe`（快感型）。
- 打和人重疊的東西（牆、節點）：武器構裝加 `vs_overlay: { kinds, cover_mult }`，net_attack 打 overlay 時讀（只在 netcombat）。

### G10 被動效果的第六種 `battle_status`，與檢定的新條件（core/rules/passive.ts）
- `{ battle_status: <id>, turns? }`：開打時掛上（照 condition_def.battle_status 的前例，改由核心在 battle.start 收）。給藥、飾品、設計圖（gear 已讀設計圖 effects）、調校用。
- check 的條件加 `at`（地區 id）、`vs`（對方的標籤或陣營）、`style`（穿著的風格）。
- **要使用者決定**：要不要加第七種 `affinity { domain, amount }`（親和；現在只有橋與零件讀）。

### G11 物品的用法分層與飾品的戰鬥行動
- `item.use` 可以寫成 `{ net: …, meat: … }`；`features/combat/items.ts` 照戰場的層選。
- 飾品加 `battle_use { ap, per_battle, do }`：戴著就多一個戰鬥行動。

### G12 設計圖 fx
- BlueprintEntry 加 `fx`（和零件同一種 WeaponFx）；`features/combat/fx.ts` 的 fxOf 合併設計圖與零件（backfire 骰數相加，jam 取有寫的）。炸膛照 misfire（自然 1）。

### G13 載具叫進場的效果（summons）
- 載具資料加 `on_call`（效果清單）；`summons.vehicle` 的回答帶上；`vehicle.call` 叫進來之後，對敵方第 1 格的人做（目標由 summons 選）。

---

## 3. 依效果類型（主體）

### 3.1 範圍攻擊（打相鄰多格）——13 筆
- **涵蓋**：`cs_judgment_3`、`_4`；`cs_body_angel_statue_3`、`_4`（號角）；`cs_spam_flooder_3`、`_4`（進階：壓制打到相鄰一格）；`wpn_m3_grenade_launcher`、`wpn_m4_grenade_launcher`；`wpn_fireworks_shell_mod3`、`wpn_fireworks_shell_max`；`cs_reveal`（IV）；`it_script_reveal_2`（II）；規則 `weapon_classes` heavy（COMBAT_SYSTEM 第 240 行）。
- **做法**：G3。審判 `area 2`，終極碼 `area 3`；天使像的號角 `area 2`；榴彈、煙花吃 heavy 原型的 `area 2`（或設計圖 battle 寫）；洗版機見 3.2；現形 IV 與腳本 II 用 `who: 'area'`＋`pick.also`（快駭與道具行動要列 also 的 pick）。
- **差**：一顆 d20 打全部、傷害擲一次；說明沒寫這些細節，算一致。
- **難度**：高（核心），各行動接上中。

### 3.2 內海掃射——4 筆
- **涵蓋**：`cs_spam_flooder_1～4`。
- **做法**：G4。怪癖「每次掃射追蹤度 +2」寫 `on_attack: [{ op: 'net.trace', amount: 2 }]`、`when_tags: ['sweep']`。進階：掃射多列 also。終極：掃射後給自己 S20（下一回合 RAM 回復 +2）。
- **差**：無。
- **難度**：中。

### 3.3 命中附帶的控制——11 筆
- **涵蓋**：`cs_light_blade_3`、`_4`（進階：目標下一回合換位多 1 行動點；終極：防護構裝停用一回合）；`cs_barrage_3`、`_4`（進階：到他下一回合結束不能換位）；`cs_hymn_4`（終極：命中黑蕾絲或遺魂時牠這一回合不能攻擊）；`cs_service_down`（每場一次：命中的目標下一回合不能用工具構裝）；`cs_static_3`、`_4`（停用兩回合；IV 一次停兩個）；`cs_net_cable_3`（拉近之後同一回合打他 +2）；`cs_night_patrol_4`（命中時標記，全隊 +2，到他下次過載）；`cs_confession_4`（推出第 4 格的目標這一回合不能回來）。
- **做法**：G1 進階碼、終極碼的 do（命中時）：
  - 光刃 III：`status S1`；IV 加 `net.jam { slot: 'defense', turns: 1 }`。
  - 彈幕 III：`status S2`。
  - 聖歌 IV：`net.jam { slot: 'weapon', turns: 1 }`＋`vs: ['pleasure_foe']`（武器構裝停用＝不能用武器攻擊）。
  - 服務中斷：`count { key: 'service_down', at: 1, do: [net.jam tool] }`（G6-h）。
  - 靜電 III：干擾停用的回合數讀構裝（jam.ts 現在寫死一回合，改讀 `jam_turns`）；IV：多列一個 pick 選第二類。
  - 網線 III：`status S3`。
  - 夜巡 IV：`status marked`、until 蓋成 `next_overload`（現成狀態，「全隊打他 +2」一樣）。
  - 懺悔 IV：`status S2`（不能換位到他下一回合結束）。
- **差**：聖歌 IV 只擋武器攻擊，敵人的技能行動照用；懺悔 IV 不看是不是被推到第 4 格，命中就給（比說明寬）；靜電 IV 的第二類由玩家多選一次。
- **難度**：中。

### 3.4 推拉與換位——10 筆
- **涵蓋**：`cs_net_cable_1～3`（拉近一格）；`cs_confession_2～4`（推一格；進階推兩格）；`cs_service_down`（推一格）；`cs_grapple_line_1～3`（和相鄰的敵人或隊友交換位置；怪癖：交換之後兩個人都暴露一回合）。
- **做法**：網線、懺悔、服務中斷的基本推拉由原型特性做（核心第 702 行），**要核對**構裝的武器有沒有帶到原型的 push／pull。懺悔進階加 `shift { dir: 'push', n: 1, if: 'hit' }`。鉤索：`target` 相鄰的人，`do: [swap, status S19 給兩個人]`。
- **差**：無。
- **難度**：低。

### 3.5 每回合效果——11 筆
- **涵蓋**：`cs_heat_shroud_1～3`（＋`cs_maze_heat_shroud`）（每回合開始感載 −1，III −2，只要沒閃斷）；`cs_holy_shield_3`、`_4`（進階：同一格的隊友吃一半防護；終極：這一回合可以替相鄰隊友挨打）；`cs_decoy_1～4`（每回合第一次打你的攻擊，d6 出 1～2 打到誘餌，III 1～3；IV 誘餌被打中時對攻擊的人 2d6）；`drug_sea_cucumber`（每回合開始回 2 點生命，到戰鬥結束）。
- **做法**（照使用者的提示，每回合的效果用「每回合掛一個短狀態」）：
  - 散熱罩：`on_turn_start: [{ op: 'vent', amount: 1 }]`（III 2）；不看閃斷。
  - 聖盾 III：`on_turn_start: [{ op: 'status', status: S7 或 S8, who: 'adjacent' }]`；IV 再加 `status bodyguard`（現成護衛狀態）給相鄰隊友。
  - 誘餌：`on_turn_start: [{ op: 'status', status: S9／S10／S11 }]`，狀態到下一次被攻擊，`on_attacked` 裡用 `one_of` 抽 d6，抽中就 `negate`（G6-k）；IV 抽中時再 `load 2d6 who: attacker`。
  - 海參：藥給開場狀態 S32（G10）。
- **差**：散熱罩在閃斷中也照排；聖盾「同一格」改成「相鄰一格」（戰場一格一個人，同一格的隊友不存在），一半防護 III 是 +2、IV 是 +3，護衛最多擋兩次。
- **難度**：中。

### 3.6 次數計數（每場一次、每回合第一次）——14 筆
- **涵蓋**：`cs_starter_pistol_3`（每場第一次攻擊不花 RAM）；`cs_support_hotline_3`、`_4`（每回合第一次攻擊命中 +2）；`cs_barrage_4`（一回合第二次攻擊不花 RAM）；`cs_support_window_3`、`_4`（每場一次把一次攻擊的感載降到 0；IV 每場一次防護 +2 一回合）；`cs_service_down`（每場一次）；`wpn_last_shot`（每場第一發命中 +1）；`tn_loyal_dog_proto`（和他同一場時每回合第一次換位不花行動點）；`acc_injector_leg_band`（每場一次用藥不花行動點）；`acc_jammer_earring`（每場第一個打你的快駭，防火牆 +2）；`acc_pheromone_collar`、`acc_shock_ring`（每場一次、1 行動點的近身行動）；`acc_sheath_leg_band`（拔刀不花行動點）。
- **做法**：
  - 「先扣再退」用 `count`（G6-h）：入門手槍 III `on_attack: count { key: 'starter_free', at: 1, do: [pool ram +1] }`；彈幕 IV `count { key: 'turn:barrage', at: 2, do: [pool ram +1] }`。
  - 「在擲骰之前要算」用狀態：客服專線 III 每回合開始掛 S4（命中 +2，到下一次攻擊）；客服窗 III 開場掛 S5（until next_hit）；IV 開場掛 S6（第一回合防護 +2）；最後一發開場掛 S38（G10，設計圖 effects）；忠犬開場掛 S35，每回合掛 S34（breaks_on 換位）；藥腿環開場掛 S36；刀腿環開場掛 S37。
  - 干擾耳環：近似成「整場防火牆 +1」（被動 mod，不用狀態）。
  - 費洛蒙項圈、電擊戒指：G11 的飾品戰鬥行動 `battle_use { ap: 1, per_battle: 1, do: [load 1d6 neural／damage 1d6 em] }`。
- **差**：入門手槍與彈幕是攻擊之後退 RAM（RAM 剛好不夠時還是打不出來）；客服窗 IV 固定在第一回合；干擾耳環平均攤到整場；藥腿環對任何道具都有效（不只放在腿環的那一支）；刀腿環是「每場第一次換武器不花行動點」，不管是不是那一把刀。
- **難度**：中。

### 3.7 過載、閃斷與倒下的掛點——7 筆
- **涵蓋**：`cs_judgment_3`、`_4`（自己因為它過載時沉溺 +1）；`cs_fuse_breaker_3`、`_4`（每場第一次閃斷 RAM 留一半，IV 留滿；那一回合受到的感載 +2）；`cs_last_train`（每場一次過載時不閃斷）；`tn_craving_proto`（每場第一次過載退 2 行動點）；`tn_loyal_dog_proto` 的反面（他倒下時你下一回合 −1 行動點）。
- **做法**：
  - 審判：`on_overload: [{ op: 'sink', amount: 1 }]`，只在拿著它的時候（G2）。
  - 熔斷保險：`on_overload: { once: true, do: [pool ram 回到閃斷前的一半／全部（讀 flash.before）, load 2] }`。
  - 最後一班：`unit_tags: ['breaker_first']`（現成的熔斷器標籤）。
  - 渴求：調校給開場狀態 S39（until next_overload，on_end `ap +2`）。行動點不受閃斷影響，所以 on_end 的時序沒問題。
  - 忠犬反面：tuning 功能照 `partner_overload` 加一個 `partner_down` 掛點（讀核心的 `out`），給自己 `ap_minus_1`（現成狀態）。
- **差**：審判的「因為它」近似成「拿著它時過載」；熔斷保險的「那一回合受到的感載 +2」近似成馬上 +2。
- **難度**：中。

### 3.8 檔位限制與檔位條件——16 筆
- **涵蓋**：`cs_prayer_blade_2～4`、`cs_confession_2～4`、`cs_judgment_3`、`_4`（淺檔不能用）；`cs_confessional_2～4`（淺檔不能用；深檔以上防護 +2；進階深檔時受到的感載 ×1.25；終極全檔 ×2）；`it_coolant_1～4`（之後一小時深檔與全檔可能開不了）；`tn_still_water_proto`（同步檔位上限 −1 級）。
- **做法**：G5。懺悔室：`min_gear: 'deep'`、`gear_mods.deep: { armor: 2 }`、進階碼 `mods: { load_taken_pct: 25 }`（進階本來就只在深檔以上給）、終極碼 `mods: { load_taken_pct: 75 }`（全檔合計 +100＝×2）。冷卻劑：藥的副作用加 `{ mod: 'sync_cap', amount: -1 }`（60 分鐘）。靜水：調校的 cons 寫 `{ mod: 'sync_cap', amount: -1 }`（MOD 已有）。
- **差**：冷卻劑「可能開不了」近似成上限 −1 級（一定）。
- **難度**：中（G5），資料低。

### 3.9 數值修正（拿在手上、裝著就有）——15 筆
- **涵蓋**：`cs_starter_pistol_1～3`（穩：命中比同級少 1）；`cs_night_patrol_1～4`（穿透防護 2）；`cs_long_night_2～4`（穿透 4；進階只花 2 行動點；終極破損門檻降到 19）；`cs_prayer_blade_3`、`_4`（進階傷害骰 +1）；`cs_backfiller_2～4`（被動：回填多回 1 RAM，IV 2）。
- **做法**：G1 的 mods：入門手槍 `hit −1`；夜巡 `pierce 2`；長夜 `pierce 4`、進階 `action_ap −1`（帶 weapon_attack 標籤）、終極 `crit_margin −1`；祈禱刃進階 `dice +1`；回填器 `passive`＋`mods: { refill: 1 }`（IV 2）。**要核對**原型本身有沒有帶穿透（有的話不重複加）。
- **差**：無。
- **難度**：低（G1 做好之後）。

### 3.10 工具構裝的基本效果（只缺資料）——15 筆
- **涵蓋**：`cs_backdoor_key_1～3`（戰鬥中等於「破解」，不必主控）；`cs_cooling_fan_1～4`（相鄰隊友感載 −4／−6／−8／−12，不能用在自己）；`cs_mirror_image_1～4`（到下一回合開始迴避 +2，III 起 +3）；`cs_restore_point`（自己或相鄰隊友感載 −15；那一格的遮蔽還原；被動拔線 +2）；`cs_noise_generator_1～4` 的「同時只能開一個」（狀態本來就不疊）。
- **做法**：後門鑰匙 `do: [net.crack]`；冷卻扇 `target` 相鄰隊友、`do: [vent N]`；鏡像 `do: [status S13／S14]`；還原點 `do: [vent 15]`＋`cover` 效果加 `reset: true`（遮蔽回到開場）＋被動 check（拔線的標籤，要核對 `netcombat/out.ts` 的拔線檢定帶什麼標籤）。
- **差**：無。
- **難度**：低（還原點的 cover reset 中）。

### 3.11 追蹤度事件與子網的牌子——33 筆
- **涵蓋**：`cs_light_blade_1～4`（＋比賽版）（打倒敵人時追蹤度 −3）；`cs_support_hotline_1～4`（在夜鶯的子網裡每次攻擊 +1）；`cs_support_window_1～4`（回報後門）；`cs_probe_1～4`（＋比賽版）（夜鶯子網 +1）；`cs_holy_shield_2～4`（戰鬥每回合追蹤度多 +1）；`cs_spam_flooder_1～4`（每次掃射 +2，見 3.2）；`cs_noise_generator_1～4`（每回合 +3 降到 +2，III 起 +1，三回合）；`cs_last_train`（沉船帶與深海裡追蹤度上升減半）；`drug_baize`、`drug_silence`（在崑崙／夜鶯的子網裡追蹤度從 +10 開始）；`tool_jumper_cable`（從實體資料埠潛入：起始 −5，每次快駭少 1）。
- **做法**：
  - 光刃：`do: [{ op: 'net.trace', amount: -3, if: 'downed' }]`（G2 補 downed）。
  - 客服專線、探針：`on_attack`／`do` 加 `net.trace +1`，條件 `subnet: nightingale`（G7）。客服窗：近似成「在夜鶯的子網裡 trace_round +1」（mods 加 subnet 條件）。
  - 聖盾：`mods: { trace_round: 1 }`。雜訊：`do: [status S17／S18]`。
  - 最後一班：近似成 `trace_round −1`、`trace_admin −1`、`trace_hack −1`，條件「在沉船帶與深海」（地區條件，同 G10 的 at）。
  - 藥與跳線：被動 stat `trace_start`（潛入的起始追蹤度）與 `trace_hack`，由 netrun 讀（現在只讀義體設計圖的 trace_mod，改成也讀被動 stat）；藥加 subnet 條件。
- **差**：客服窗的「回報後門同上」近似成每回合 +1（防護沒有「攻擊」可以算）；最後一班的「減半」近似成每種少 1。
- **難度**：中（G7、netrun 的 trace_start），其他低。

### 3.12 行動點與 RAM 花費——10 筆
- **涵蓋**：`cs_starter_pistol_3`（每場第一次攻擊不花 RAM，見 3.6）；`cs_support_hotline_4`（一回合可以打兩次，第二次不花行動點）；`cs_barrage_4`（見 3.6）；`cs_long_night_3`、`_4`（只花 2 行動點，見 3.9）；`cs_spam_flooder_4`（掃射之後下一回合 RAM 回復 +2）；`drug_rush_beat`（第一回合行動點從上限 +1 開始）；`tool_medkit_1～3`（戰鬥中急救花 2 行動點、手術刀 1 點）。
- **做法**：客服專線 IV `on_attack: count { key: 'turn:hotline', at: 2, do: [ap +攻擊的行動點] }`（先扣再退）；洗版機 IV 狀態 S20；急拍開場狀態 S33；醫療包：被動 mod `action_ap`（帶急救行動的標籤；手術刀那一件 −1）。
- **差**：客服專線 IV 第二次攻擊要先付得起行動點才打得出去。
- **難度**：中。
- **另一條路（要使用者決定）**：核心讓 `action_ram` 可以減到 0（只限狀態寫明「免費」時），就不必先扣再退。建議先用先扣再退。

### 3.13 沉溺與餘韻——10 筆
- **涵蓋**：`cs_prayer_blade_4`（命中時你的餘韻每有一層，目標多受 1 點感載）；`cs_judgment_3`、`_4`（進階：兩格都中時兩個目標各疊一層餘韻）；`cs_resonance`（目標每有一層餘韻 +2，III +3；怪癖：目標沒有餘韻時你自己受 2）；`it_script_resonance_1`、`_2`（同）；`cs_chastity_lock_3`、`_4`（快感不加沉溺）；`tn_still_water_proto`（安靜的地方短休一次排掉一層餘韻）；`drug_spark`（帶著餘韻時再多半顆骰，見 3.26）。
- **做法**：G6-e 公式。祈禱刃 IV `load { amount: 'my_layers' }`；共振 `load { amount: '1d6+layers*2' }`（by_grade 3：`*3`；4：`2d6+layers*3`），怪癖 `branch { needs: { layers: 0 }, do: [load 2 who self] }`（branch 的 needs 加 layers）；審判進階 `do: [afterglow 1]`（每個命中的人）；貞潔鎖由 deck／netcombat 掛 `sink.before`，快感來的沉溺不加；靜水：調校讀短休的掛點（rest 功能的短休），沒有「安靜的地方」的判定，近似成「短休就排一層」。
- **差**：審判進階「兩格都中」近似成「每個命中的人各一層」；靜水不看地方安不安靜。
- **難度**：中。

### 3.14 直播與觀看數——7 筆
- **涵蓋**：`cs_barrage_1～4`（怪癖：命中時場上的觀看數 +1；有人在直播時傷害 +2）；`cs_body_giant_girl_1～3`（啟動時觀看數 +3）。
- **做法**：G8。彈幕 `do: [live.heat 1]`、`mods: { damage: 2 }` 加條件 `watched`；巨大少女 `on_activate: [live.heat 3]`。
- **差**：「觀看數」近似成直播熱度；沒開直播時沒有作用（說明本來就是氣氛）。
- **難度**：中。

### 3.15 對特定敵人與目標——9 筆
- **涵蓋**：`cs_hymn_2～4`（對快感型的敵人〔黑蕾絲、遺魂〕傷害骰 +1；IV 見 3.3）；`cs_night_patrol_3`、`_4`（打防火牆節點時耐久傷害 ×2）；`cs_static_1～4`（打防火牆節點時遮蔽倍率 ×2）。
- **做法**：G9。聖歌 `mods: { dice: 1 }`、`vs: ['pleasure_foe']`；敵人資料給黑蕾絲、遺魂加 tags。夜巡進階 `vs_overlay: { kinds: ['wall', 'node'], cover_mult: 2 }`。
- **靜電：建議改說明**。靜電不加感載、遮蔽倍率 ×0，「×2」沒有東西可以乘。新說明（大概）：刪掉「打防火牆節點時遮蔽倍率 ×2」這一句。
- **差**：無。
- **難度**：中（敵人 tags 要動 enemies 匯入），夜巡低。

### 3.16 新的管理行動——3 筆
- **涵蓋**：`cs_rewrite_3`、`_4`（改寫地形：3 RAM，把一格變成訊號泥沼，站在那裡的人每回合感載 +4、換位多 1；IV 一次兩格）；`cs_loading`（2 RAM：把一個敵人換到隨機的一格，他那一格的遮蔽降成暴露）。
- **做法**：`netcombat/admin.ts` 加兩個管理行動鍵：
  - `rewrite { ram: 3, slots: [1, 2] }`：選一格（IV 兩格），對站在那裡的人掛 S22（三回合）。
  - `scramble { ram: 2 }`：目標和他那一邊隨機一格交換（`swap`＋隨機），再把新的那一格 `cover` 降成暴露。
  - 構裝的 `admin` 欄填這兩個鍵（ITEMS 11.5 的「管理動作」欄從「—」改成 JSON）。
- **差**：訊號泥沼是「站在那裡的人身上的狀態」：之後走進那一格的人不受影響，走出去的人還帶著，三回合是暫定。
- **難度**：中。

### 3.17 載具——9 筆
- **涵蓋**：`vh_howl_2`、`_3`、`_used`（叫進場的那一回合撞敵方第 1 格的人：3d6 物理、推一格、用操縱擲命中）；`vh_yozakura_2`、`_3`、`_used`（進櫻町表演與威嚇 +1）；`vh_mule_2`、`_3`、`_used`（沒有電子零件，駭不了）。
- **做法**：
  - 嚎叫：G13，`on_call: [{ op: 'strike', dice: '3d6', type: 'physical', hit: 'mod:reflex+skill:piloting' }, { op: 'shift', dir: 'push', n: 1, if: 'hit' }]`。
  - 夜櫻：G10 的 check 條件 `at: <櫻町的地區 id>`，標籤 perform、intimidate；載具要當被動來源（擁有就算，或停在附近才算——**要使用者決定**；建議擁有就算）。
  - 騾子：現在沒有任何行動能駭載具，說明自然成立；資料加 `hackable: false` 備用，不寫程式。
- **差**：無。
- **難度**：中（嚎叫、夜櫻），騾子低。

### 3.18 隱形、看穿與目標規則——14 筆
- **涵蓋**：`cs_optical_camo_2～4`（到下一回合開始敵人不能選你；攻擊就解除；III 起換位不解除；IV 持續到攻擊為止）；`cs_reveal`（光學迷彩與聲紋偽裝失效到他下一回合結束，躲起來的人被看見；III 兩回合；IV 見 3.1）；`it_script_reveal_1`、`_2`（同，且到你的下一回合結束不能再隱形）；`it_script_loop_camera_1`、`_2`（一個敵人到他的下一回合結束看不到你，II 兩個）；`cs_probe_1～4`（＋比賽版）（看一個敵人的感載、層數、檔位與構裝；下一次打他 +2，IV +3）；`tool_handheld_scanner`（戰鬥中每回合一次、不花行動點，看一個目標的狀態）。
- **做法**：
  - 光學迷彩：II 掛 S12（換位也解除）；III 掛現成 `cloaked`、until 蓋成 `own_turn_start`；IV 掛 `cloaked`、until 蓋成 `battle_end`（breaks_on attack 照舊）。
  - 現形（快駭與腳本）：`unstatus cloaked`＋`status S23`（opposite cloaked）；III 加 turns 2。
  - 迴圈攝影機：S24（G6-j）；II 用 `pick_random` 再挑一個敵人。
  - 探針：S15／S16（G6-i 標籤 revealed，加 hit_against）。
  - 掃描器：G11 的道具戰鬥行動（每回合一次、0 行動點），給目標一個只帶 revealed 標籤的狀態（併 S15 的寫法，不加命中）。
- **差**：探針的「你下一次打他 +2」近似成「全隊下一次打他 +2」（hit_against 不分是誰打）；迴圈攝影機 II 的第二個敵人是隨機的。
- **難度**：中（核心兩條），資料低。

### 3.19 釘住——7 筆
- **涵蓋**：`cs_body_iron_maiden_3`、`_4`（命中時目標被釘住的檢定改成你自動成功，他的餘韻要疊滿）；`cs_chastity_lock_3`、`_4`（進階：被釘住的檢定 DC +4；終極：不會被釘住）；`cs_stud_remover_1～3`（把相鄰隊友身上的釘子拆掉，被拆的人感載 +5；III 不加）。
- **做法**：`net.pin` 加 `auto: true`（不擲檢定，餘韻要滿的條件照舊）；鐵處女的武器 `do: [net.pin auto]`。貞潔鎖進階 `mods: { resist: 4 }`（帶 pin 標籤，要核對 pinUnit 的檢定帶什麼標籤）；終極 `unit_tags: ['no_pin']`，pinUnit 讀到就不能釘。拆釘鉗 `target` 相鄰隊友、`do: [net.unpin, load 5]`（III 只有 unpin）。
- **差**：無。
- **難度**：低。

### 3.20 防護與受傷的倍率——8 筆
- **涵蓋**：`cs_chastity_lock_3`、`_4`（快感傷害也照扣防護）；`cs_hymn_3`、`_4`（進階：命中時自己這一回合受到的快感傷害減半）；`cs_confessional_2～4`（沒有保護：快感傷害不扣防護）；`acc_cutproof_collar`（近戰打你時要害的門檻 +2）。
- **做法**：G6-g 傷害類型標籤。貞潔鎖：核心算防護時問一個修正（例 `armor_mult`，帶 type 標籤），快感寫成照神經的比例扣；聖歌進階：命中時給自己 S21；懺悔室：**要核對**快感本來就不扣防護（傷害類型表 pleasure 的 armor 是 0），是的話說明自然成立；防割項圈：G6-f 的 `crit_margin_against +2`（標籤 melee）。
- **差**：聖歌的「這一回合」近似成到自己的下一回合開始。
- **難度**：中。

### 3.21 自然 1：炸膛與怪癖——9 筆
- **涵蓋**：`wpn_short_barrel_mod3`、`_max`（自然 1 炸膛，自己受 1d6）；`wpn_sky_blaster_mod3`、`_max`（掃射或連射後擲 1d6，出 1 炸膛 1d6）；`wpn_fireworks_shell_mod3`、`_max`（自然 1 炸膛，自己那一格受一半傷害）；`cs_net_cable_1～3`（怪癖：自然 1 時纏住自己，下一回合不能換位）。
- **做法**：G12。短管 `fx.on_use.backfire { dice: 1 }`；轟天同（近似成自然 1）；煙花 `backfire { dice: 4 }`（7d6 的一半約 3.5 顆）。網線：`on_attack: [{ op: 'status', status: S2, who: 'self', if: 'fumble' }]`（G6-a）。
- **差**：轟天的「掃射或連射後 1/6」變成「自然 1（1/20）」；煙花的炸膛是物理 4d6，不是熱能的一半。
- **難度**：低。

### 3.22 免疫：不會被駭、不卡彈、不受壓制——10 筆
- **涵蓋**：`wpn_m1_issue_pistol`、`wpn_m2_issue_pistol`、`wpn_m3_issue_pistol`（沒有晶片的槽，不能被駭；全套星旗不卡彈）；`wpn_m3_smg`、`wpn_m4_smg`（沒有電子，不能被駭）；`cs_starter_pistol_1～3`（＋比賽版）（從不卡彈：不受怪癖與破損以外的停用）；`drug_redline`（不受連射的壓制）。
- **做法**：
  - 設計圖 traits 加 `unhackable`；鎖槍（3.23）的 needs 加「目標手上的武器不是 unhackable」。
  - 「全套星旗不卡彈」：卡彈只來自零件 fx 的 `jam: 'natural1'`；**要核對**星旗的零件都沒有 jam，是的話說明自然成立。
  - 入門手槍：構裝 `jam_immune: true`，jam.ts 停用「武器」那一類時跳過這一把（破損照舊）。
  - 紅線：G6-d，被動 unit_tag `immune:suppressed`。
- **差**：紅線連掃射的壓制也擋（說明只寫連射）。
- **難度**：中。

### 3.23 快駭的分級與失效狀態——13 筆
- **涵蓋**：`cs_blind`、`cs_lock_gun`、`cs_joint_jam`、`cs_downclock`、`cs_shed_shell`、`cs_cut_dose`、`cs_mark`、`cs_push_gear_mech_edition`（分級細節見附錄 B）；`ammo_em_round`、`it_em_grenade_eg1_1～4`（命中後義體與智慧武器一起失效一回合）。
- **做法**：ITEMS 11.9 的「效果碼」「各級蓋掉」欄改寫（`do_quickhack` 已經讀這兩欄，不用改匯入器）：
  - 致盲：S25（命中 −3）；III、IV `turns: 2`。
  - 鎖槍：S26（不能射擊，G6-c）；III `turns: 2`；IV 換 S27（再加換武器多 1）。needs 加「手上是智慧武器、不是 unhackable」（hack 功能的 needs 清單加一種）。
  - 卡關節：I～III 掛 S2（義腿：不能換位）；III `turns: 2`；IV 再掛 S28（義臂）。
  - 降頻：III `turns: 2`；IV 再掛 `pump_jam`（冷卻迴路也停）。
  - 脫殼：S29，II `stacks: 2`、III 3、IV 4 且 `turns: 3`。
  - 斷藥：III `turns: 3`；IV **要核對** pump_jam 的讀法已經擋隊友的冷卻與除錯（說明寫「除錯與回復都沒有效果」）。
  - 標記：換 S30（防火牆 −1，到他過載）；III 換 S31；IV 加 `pick_random` 再標一個敵人。
  - 推檔機甲版：每一級的 do 後面加 `status mech_link_jam`（這一回合不能換檔）。
  - 電磁彈與手榴彈：fx 加 `status S26`（智慧武器那一半）；義體那一半維持 implant off 一件。
- **差**：致盲沒做「瞄準沒有效果、夜視不算」；卡關節不看目標實際裝的是義腿還是義臂（I～III 一律當義腿）；鎖槍連非智慧的槍也不能射（帶著狀態時）；標記 IV 的第二個是隨機的；電磁只停一件義體。
- **難度**：低（資料），needs 一種中。

### 3.24 腳本的現實一半（一件物品內海、現實兩份效果）——14 筆
- **涵蓋**：`it_script_jammer_1～4`、`it_script_loop_camera_1`、`_2`、`it_script_false_alarm_1`、`_2`、`it_script_cut_dose_1`、`_2`、`it_script_reveal_1`、`_2`、`it_script_resonance_1`、`_2`。
- **做法**：G11 的 `use: { net, meat }`；現實那一半照同名快駭的效果（off_*、pump_jam、S23、S24、共振的公式）寫。假警報（增援晚一回合／兩回合到）：`battle.field` 加一個核心鍵 `reinforce_delay`，netcombat 的追蹤度增援與 `call_in` 到場時讀它延後；效果 `delay_reinforce { rounds }`。
- **改說明**：腳本現形的「照出一個隱藏的節點」——引擎沒有隱藏的節點，建議刪掉這一句。
- **差**：無（假警報的延後一次對全部增援）。
- **難度**：中。

### 3.25 有條件的檢定、親和與曝露——27 筆
- **涵蓋**：
  - 檢定還不存在的：`tool_lockpick_set_1`、`_2`（機械鎖）、`tool_remote_console_2`、`_3`（指揮無人機）、`tool_grapple_gun`（攀爬）、`acc_coin_waist_chain`（跳舞）、`tool_voice_bowtie`（模仿聲音，只學得會聽過十分鐘的）、`tool_backstage_chest`（偽裝時表演 +2）。
  - 有地點或對象條件的：`acc_masterless_collar`（在蜂巢屋頂與地下層對野良交涉 +1）、`acc_tokkou_armband`（特攻姬的地盤交涉 +1）、`acc_guild_bronze_badge`（穿女僕風格時風格 +1；在公會的店與緋櫻家政課面前交涉 +1）、`acc_hologram_ring`（穿虛擬主播風格時風格 +1）、`acc_translator_ear_clip`（和說另一種話的人交涉不吃虧；崑崙存一份）、`tn_ice_queen_proto`（制伏溺感者的格鬥 +2）、`drug_rust_water`（面對恐懼與威嚇時定力 +2）。
  - 親和：`acc_oldport_pearl`、`acc_kunlun_yingluo`、`acc_couture_garter_belt`、`acc_gold_cufflinks`（社交 +1）、`acc_hologram_bowtie`、`acc_collab_thigh_highs`、`acc_streamer_bracelet`、`acc_idol_hairpin`（媒體 +1）。
  - 曝露度：`acc_garter_stockings`、`acc_glow_fishnets`、`acc_couture_garter_belt`、`acc_body_chain`。
- **做法**：G10 的條件 `at`、`vs`、`style`；冰后寫 check 標籤 `subdue`＋`vs: ['sunk']`（溺感者的單位標籤，要核對名稱）；鏽水寫 check 標籤 intimidate（**要核對**威嚇的豁免帶不帶標籤）。檢定還不存在的：照樣寫資料（帶標籤），等那個檢定做出來自動生效。親和：G10 第七種（要使用者決定）。曝露度：`item.exposure` 收飾品（gear 讀全身曝露度時加上）。
- **差**：翻譯耳夾近似成「交涉 +1，對方是外地人時」或改說明（**要使用者決定**）；檢定還不存在的那幾件目前寫了也沒作用。
- **難度**：中（G10），資料低。

### 3.26 藥的副作用與時效——22 筆
- **涵蓋**：`drug_all_nighter_max`、`drug_allegro`、`drug_armadillo`、`drug_baize`、`drug_big_cotton`、`drug_black_coffee`、`drug_blank_slate`、`drug_cotton`、`drug_honey`、`drug_listener`、`drug_meow_tab`、`drug_pilot_candy`、`drug_redline`、`drug_rush_beat`、`drug_rust_water`、`drug_sea_cucumber`、`drug_silence`、`drug_soft_landing_sample`、`drug_spark`、`drug_sugar_cube`、`drug_wall_ash`、`drug_water_lily`。
- **做法**（分小類，明細見附錄 D）：
  - 戰鬥中的效果 → G10 開場狀態：海參 S32、急拍 S33、火花 S40、紅線 `immune:suppressed`。
  - 「一場戰鬥，或一次潛入」（領航糖、方糖、壁灰、白澤、靜默）：藥的時效加 `until: 'battle_or_dive'`，藥功能在戰鬥結束或潛入結束時收掉。
  - 「不退」的沉溺（紅線、壁灰）：`sink_floor` 不寫天數＝永久；白板的「24 小時退回」維持現在的近似。
  - 消退（蜂蜜減半、海參戰後 4 小時不消退、犰狳變慢）：被動 stat `decay_pct`，場外的感載消退讀它。
  - 時效不是分鐘的（快板「到喘口氣」、鏽水「隔天第一個時段」、黑咖啡「下一次睡一覺」）：近似成固定分鐘數（例 60、720、480），**要使用者確認**。
  - 起始追蹤度（白澤、靜默）：3.11 的 `trace_start`＋子網條件。
  - 對別人用（諦聽、睡蓮）：諦聽做成戰鬥道具（G11，對失去回合或被制伏的人，`status` 定力 −4）；睡蓮是戰鬥外下藥，交給 AI 敘事，資料不做。
  - 其他：大棉花「藥效結束收回上限」要藥功能加結束掛點；「忽略重創」加 check 標籤；壁灰「10% 妖精之吻」藥的立即效果加 `chance`；通宵 MAX 的輿論戰加成要 opinion 功能讀藥；成癮的每天週期（壁灰、紅線的衝動事件）是事件資料；棉花的「生命只看得到四段」是畫面，維持不做；喵錠的「說話帶尾音」是敘事，不做；黑咖啡「解除疲勞」——引擎沒有疲勞，**建議改說明**（刪掉這一句）。
- **差**：見各小類。
- **難度**：中；挑著做。

### 3.27 工具與場外功能——39 筆
- **涵蓋**：`tool_medkit_1～3`（一包 5 次、補充）；`tool_cyber_toolkit_2`、`_3`（不用工作台拆戰利品義體）；`tool_cracker_2`、`_3`（要走到鎖旁；失敗留記號）；`tool_mech_toolkit_1～3`、`tool_portable_workbench`（工作台以外換零件）；`tool_board`（查東西不留橋的紀錄）；`tool_relay`（放在現場；快駭只要中繼器看得到就打得到）；`tool_drone_repair_kit`（戰後修無人機）；`tool_shield_bag`、`acc_port_cover_choker`、`acc_shield_arm_band`（防掃描）；`tool_follow_bee_2`、`_3`（不算進連線台數）；`tool_camera_arm`、`_2`、`_3`（夾在定點、留在現場）；`acc_hair_clip_mic`、`acc_brooch_camera`、`acc_anti_rec_ear_stud`（素材）；`it_medgel_1～4`（傷口算處理過）；`it_bridge_lock`（制伏時關掉對方的橋）；`it_scout_drone_paper_crane_2`（同一格的人不受黑暗影響）；`acc_medical_bracelet`（自動呼叫天使、急救 +1）；`acc_barcode_cover_choker`（蓋住光紋）；`tool_appraiser_2`、`_3`（看出後門與追蹤器）；`acc_hologram_leg_tattoo`、`acc_light_pattern_patch`（一週後褪掉）；`acc_beads`、`acc_big_gold_beads`（一次性換取）；`cs_backdoor_key_1～3` 的戰鬥外用法（過閘門不必檢定、用一次燒掉）也在這裡。
- **做法**：統一成「旗標型的被動數值」：工具與飾品寫被動 `stat`（例 `bench_anywhere`、`cyber_strip_anywhere`、`scan_block`、`no_bridge_log`、`drone_slot_free`），擁有那個流程的功能讀；每一件是那個功能的小改。另外：急救凝膠——medical 功能註冊戰鬥效果 `treat`（寫 treated）；鎖橋器——S43；紙鶴——`who: 'slot'`（和放的人同一格）；醫療包次數——消耗品的 `uses` 讓一般道具也讀；褪掉的期限——物品加 `expires_days`；後門鑰匙——netrun 的閘門檢定讀構裝 `gate_pass: <級>`，用掉就從甲板拿掉。
- **不做（交給 AI 敘事）**：鑑定儀的「崑崙也知道」、珠串與金珠的換取、醫療手環的自動呼叫。
- **差**：各自。
- **難度**：每件中；**建議挑著做**（醫療包次數、凝膠、鎖橋器、後門鑰匙、防掃描優先；素材與攝影臂等 media 延伸單）。

### 3.28 數字缺值（要使用者定數字）——24 筆
- **涵蓋**：`ammo_honey_round`、`it_pleasure_smoke_communion_1～4`（定力擋沉溺，沒有 DC）；`it_incendiary_zhurong_1～4`、`it_em_grenade_eg1_1～4`、`it_dynamite_bundle`（熱能、電磁會再少一顆骰，表上是擲出的還是基礎的）；`it_stop_bleed`、`it_wake_up`（沒寫行動點）；`it_smoke_1～3`（煙霧彈行動點）；`it_script_jammer_3`（III 的檢定加值）；`it_script_enlighten_1～4`（破解 DC 讀不到地圖自己的 DC）。
- **建議值**：沉溺的定力 DC 13；骰數讀成「擲出的數字」，資料各 +1 顆；止血、醒腦 1 點（對隊友 2 點）；煙霧彈 1 點；干擾腳本 III 檢定 +2；啟蒙腳本讀 `origin.ext.net.dc`（小改）。
- **難度**：低。

### 3.29 能力 7 個 pending——7 筆
- **涵蓋**：`sk_pilot_resonant_pilot`、`sk_socialite_read_people`、`sk_socialite_disguise`、`sk_socialite_good_actor`、`sk_socialite_everyone`、`sk_streamer_spotlight`、`sk_idol_chorus`（明細附錄 C）。
- **做法**：
  - 合唱：同步中的隊友命中一個敵人時給他 S41（受到的傷害 +1，到偶像下一回合開始）；第一個人不吃、之後的人吃。
  - 共鳴機師：構裝體被打穿時，溢出的感載一半給相鄰一個隊友（`netcombat/body.ts` 現在把溢出丟掉）。ADR 0028 第九節第 3 題還沒裁決，**要使用者決定**方向（是分擔還是懲罰）。
  - 讀人、偽裝、好演員、千面、導流的入場券：要一套「偽裝身分」與「導流」的機制，**建議另開設計單**，本批不做。
- **難度**：合唱中；共鳴機師中；其餘高。

### 3.30 成人場景道具（scene 缺口）——100 筆
- **涵蓋**：`it_toy_*` 約 83 件、飾品 17 件（清單附錄 D）；116 條原因。
- **缺的鍵大致有**：連接沒有部位、一次對多人、開場效果、用出的條件、計時與定時、高潮與中斷時的效果、對方的反向行動、穿出門、契約與鑰匙、成癮與馴化、素材與直播、回報後門。
- **建議**：不在本批；另開一張「scene 擴充」設計單，先讓使用者挑最常用的三四種鍵。
- **難度**：高。

### 3.31 不做、維持或改說明——77 筆
- 多風格標籤只取第一個：71 件（服裝 41、飾品 30）——不是效果，維持。
- 標籤不在表上：`it_toy_costume_swap_pack`、`it_toy_hologram_wardrobe`——維持（扮相由購買時選）。
- 敘事、不做：`drug_meow_tab`、`tool_appraiser_2`、`_3`（崑崙知道的那一半）、`acc_beads`、`acc_big_gold_beads`——說明留著給 AI 讀。
- 改說明（第 6 節）：靜電、腳本現形、黑咖啡。

---

## 4. 新狀態清單（43 個）

全部加在 `engine/data/rules/battle_statuses.json`（來源檔）。持續欄的 until 名稱見第 0 節；「新」表示用到 G6 的新欄位。

| 編號 | id | 效果 | 持續 | 給誰用 |
|---|---|---|---|---|
| S1 | `slow_move` | 換位多花 1 行動點（move_ap +1） | 到他下一回合結束 | 光刃 III、IV |
| S2 | `no_move_1` | 不能換位（no_move） | 到他下一回合結束 | 彈幕 III、IV；懺悔 IV；網線怪癖（自己）；卡關節（義腿） |
| S3 | `pulled_open` | 打他命中 +2（hit_against +2） | 到做的人這一回合結束 | 網線 III |
| S4 | `aim_first` | 命中 +2 | 到下一次攻擊 | 客服專線 III、IV（每回合開始掛） |
| S5 | `zero_once` | 受到的感載 −100% | 被命中一次（新 next_hit） | 客服窗 III、IV（開場） |
| S6 | `guard_up_2` | 防護 +2 | 到他第一回合結束 | 客服窗 IV（開場） |
| S7 | `shield_share_2` | 防護 +2 | 到給的人下一回合開始 | 聖盾 III |
| S8 | `shield_share_3` | 防護 +3 | 同上 | 聖盾 IV |
| S9 | `decoy_ready_2` | 下一次被攻擊時 1/3 機會這一擊不算（新 negate） | 到下一次被攻擊 | 誘餌 I、II |
| S10 | `decoy_ready_3` | 同上，1/2 | 同上 | 誘餌 III |
| S11 | `decoy_ready_4` | 1/2；落空時攻擊的人受 2d6 感載 | 同上 | 誘餌 IV |
| S12 | `cloak_light` | 同光學迷彩，但換位也解除 | 到他下一回合開始 | 光學迷彩 II |
| S13 | `evade_2` | 迴避 +2 | 到他下一回合開始 | 鏡像 I、II |
| S14 | `evade_3` | 迴避 +3 | 同上 | 鏡像 III、IV |
| S15 | `probed_2` | 打他命中 +2；狀態攤開（標籤 revealed，新） | 到下一次被攻擊 | 探針 I～III、比賽版；掃描器（不加命中的版本另寫） |
| S16 | `probed_3` | 打他命中 +3；攤開 | 同上 | 探針 IV |
| S17 | `trace_quiet_1` | 戰鬥每回合追蹤度 −1（trace_round） | 三回合 | 雜訊產生器 I、II |
| S18 | `trace_quiet_2` | 戰鬥每回合追蹤度 −2 | 三回合 | 雜訊產生器 III、IV |
| S19 | `exposed_1` | 遮蔽當成暴露（cover_level，數字方向要核對） | 到他下一回合結束 | 鉤索怪癖（兩個人） |
| S20 | `sweep_ram_2` | RAM 回復 +2（ram_regen） | 到他下一回合結束 | 洗版機 IV |
| S21 | `hymn_ward` | 受到的快感傷害 −50%（load_taken_pct，type:pleasure，新） | 到他下一回合開始 | 聖歌 III、IV |
| S22 | `signal_bog` | 每回合開始感載 +4、換位多 1 行動點 | 三回合（暫定） | 改寫 |
| S23 | `no_stealth` | 隱形失效、不能再隱形（opposite cloaked） | 到他下一回合結束（III 兩回合） | 現形（快駭、腳本） |
| S24 | `lost_track` | 不能選給他狀態的人當目標（新 cannot_target_source） | 到他下一回合結束 | 迴圈攝影機腳本 |
| S25 | `eye_dark` | 命中 −3 | 到他下一回合結束（III、IV 兩回合） | 致盲 |
| S26 | `gun_locked` | 不能射擊（新 no_tags，射擊類行動的標籤要核對） | 到他下一回合結束（III 兩回合） | 鎖槍；電磁彈、電磁手榴彈 |
| S27 | `gun_locked_4` | 同 S26，再加換武器多 1 行動點 | 兩回合 | 鎖槍 IV |
| S28 | `limb_jam_arm` | 射擊、近戰、換彈各多 1 行動點（action_ap，帶標籤） | 到他下一回合結束（III 起兩回合） | 卡關節 IV |
| S29 | `shell_off` | 每層護甲 −1（per_stack，最多 4 層） | 兩回合（IV 三回合） | 脫殼（II 2 層、III 3 層、IV 4 層） |
| S30 | `hack_mark` | 防火牆 −1；kind mark（控制類程式可以打） | 到他下次過載 | 標記 I、II |
| S31 | `hack_mark_3` | 防火牆 −1、打他命中 +1；kind mark | 同上 | 標記 III、IV |
| S32 | `regen_hp_2` | 每回合開始回 2 點生命（turn_start hp） | 到戰鬥結束 | 藥 海參 |
| S33 | `rush_ap_1` | 行動點 +1（turn_start ap，once） | 第一回合 | 藥 急拍 |
| S34 | `free_move_first` | 換位不花行動點（breaks_on 換位） | 到他這一回合結束 | 調校 忠犬 |
| S35 | `loyal_carrier` | 每回合開始掛 S34 | 到戰鬥結束 | 調校 忠犬 |
| S36 | `free_item_once` | 下一次用道具不花行動點（breaks_on group:item） | 到戰鬥結束 | 飾品 藥腿環 |
| S37 | `free_draw_once` | 下一次換武器不花行動點（breaks_on 換武器） | 到戰鬥結束 | 飾品 刀腿環 |
| S38 | `last_shot_aim` | 命中 +1 | 到下一次攻擊 | 設計圖 最後一發 |
| S39 | `craving_refund` | 過載時退 2 行動點（on_end ap +2） | 到下次過載 | 調校 渴求 |
| S40 | `spark_edge` | 造成的神經與快感傷害 +2（type 標籤，新） | 到戰鬥結束 | 藥 火花 |
| S41 | `chorus_focus` | 受到的傷害 +1（新 damage_taken） | 到偶像下一回合開始 | 能力 合唱 |
| S42 | `chaste` | 不能用快感型技能與誘惑（新 no_tags） | 到戰鬥結束 | 貞潔鎖（開場） |
| S43 | `bridge_off` | 橋被關掉：不能被快駭、不能耳語（hack 的 needs bridged 讀它） | 到戰鬥結束 | 鎖橋器 |

---

## 5. 分批建議

### 5.1 工單

| 工單 | 內容 | 交給 | 碰的檔 | 前置 |
|---|---|---|---|---|
| W1 | 核心：G3 的核心部分、G4 的 helper、G6 全部、G10（被動第六種與條件）、G12 的型別（BlueprintEntry.fx） | cpp-architect | `engine/src/core/battle/run.ts`、`effects.ts`、`rules.ts`、`registry.ts`、`core/rules/passive.ts`、`core/content/fx.ts` 與型別 | 無 |
| W2 | 構裝管線：G1 的引擎部分、G2、G5、G7、G9 的構裝修正、net.pin auto、no_pin、jam_turns、jam_immune、貞潔鎖的 sink.before | cpp-feature | `features/deck/model.ts`、`battle.ts`；`features/netcombat/jam.ts`、`tools.ts`、`body.ts`、`out.ts`、`model.ts`、新檔 | W1 |
| W3 | 內海攻擊：net_attack 的 area pick、掃射、vs_overlay | cpp-feature | `features/netcombat/actions.ts` | W1；可和 W2 並行 |
| W4 | 新的管理行動 rewrite、scramble | cpp-feature | `features/netcombat/admin.ts` | W2（admin 鍵的型別在 deck/model.ts，請 W2 先加） |
| W5 | 構裝資料：ITEMS 第 11 節、第 13 節加 JSON 欄；items.py 的 do_construct；sea_fixed.py | cpp-data | `docs/gear/ITEMS.md`、`tools/import/items.py`、`tools/import/sea_fixed.py` | W2、W7 |
| W6 | 快駭資料與 needs：11.9 的效果碼、各級蓋掉；hack 的 needs 加智慧武器；快駭的 area pick | cpp-data＋cpp-feature | `docs/gear/ITEMS.md`、`features/hack/*` | W1、W7；**ITEMS.md 和 W5 不能並行** |
| W7 | 新狀態 S1～S43 | cpp-architect（W1 收尾一起做） | `engine/data/rules/battle_statuses.json` | W1 |
| W8a | 現實戰鬥：shoot 的 area pick、掃射改用核心 helper、設計圖 fx 的讀法、heavy 原型 area | cpp-feature | `features/combat/attack.ts`、`fx.ts`、`engine/data/rules/weapon_classes.json` | W1 |
| W8b | 設計圖資料：設計圖表加 fx、traits unhackable | cpp-data | `docs/gear/ITEMS.md`、`tools/import/items.py` | W8a；**排進 ITEMS 佇列** |
| W9 | 直播：live.heat 效果、修正條件 watched | cpp-feature | `features/live/*` | 無（可第一波） |
| W10 | 載具：on_call、夜櫻的條件檢定 | cpp-feature＋cpp-data | `features/summons/*`；載具資料（ITEMS 第 14 節、items.py） | W1（夜櫻要 G10）；資料排進 ITEMS 佇列 |
| W11 | 調校：partner_down、渴求、冰后、靜水 | cpp-feature＋cpp-data | `features/tuning/*`、`tools/import/tuning.py`、`tools/import/dict/tuning_effects.json` | 渴求要 W7；其餘可第一波 |
| W12 | 道具：G11（use 分層、飾品戰鬥行動）、急救凝膠 treat、鎖橋器、紙鶴、假警報的延後、腳本資料 | cpp-feature＋cpp-data | `features/combat/items.ts`、`features/medical/*`、`features/gear/*`、道具的匯入器（consumables.py 或 items.py） | W1、W7；資料排進 ITEMS 佇列 |
| W13 | 藥：battle_or_dive、永久 sink_floor、decay_pct、chance、結束掛點 | cpp-feature＋cpp-data | `features/drug/*`、藥的匯入來源 | W1（G10） |
| W14 | 飾品與工具的被動：條件檢定、親和（如果做）、曝露、旗標型 stat 與各功能的讀法 | cpp-feature＋cpp-data | `features/gear/*`、`tools/import/accessories.py`、各功能 | W1；拆小單 |
| W15 | 能力：合唱、共鳴機師 | cpp-feature | `engine/data/rules/abilities.json`、`features/abilities/*`、`features/netcombat/body.ts` | W1、W7；body.ts **和 W2 不能並行** |
| W16 | 敵人 tags（pleasure_foe） | cpp-data | `tools/import/enemies.py`、`enemies_net.py`、`features/enemies/stats.ts` | 無（可第一波） |
| W17 | scene 擴充 | 另開設計 | — | 使用者決定 |
| W18 | 說明文字修正（第 6 節） | cpp-data | `docs/gear/ITEMS.md` | 排進 ITEMS 佇列 |

### 5.2 不能並行的檔

- `docs/gear/ITEMS.md` 與 `tools/import/items.py`：W5、W6、W8b、W10 的資料、W12 的資料、W18 都要改，**排成一條佇列，一次一張**（建議順序 W5 → W6 → W8b → W10 → W12 → W18，或交給同一個 cpp-data 依序做）。
- `engine/data/rules/battle_statuses.json`：只有 W7 改；之後的單只讀。
- `features/netcombat/body.ts`：W2 與 W15 不能並行。
- `features/deck/model.ts`：W2 先做，W4 等它。
- 核心（`engine/src/core/battle/*`、`core/rules/passive.ts`）：只有 W1 改。
- `ui/src/stores/engine.ts`：**預計都不用改**（area 的 also 用現有的 pick 介面，丟擲物已經這樣用；單一目標看穿走核心的 revealed）。如果 W1 或 W3 發現 UI 要配合，另開一張單，同一時間只有那一張。

### 5.3 建議的波次（同時最多 4 個子代理）

1. 第一波：W1（核心）、W9（直播）、W11 的 partner_down 與冰后、靜水、W16（敵人 tags）。
2. 第二波（W1 之後）：W7（狀態）→ W2（構裝管線）、W8a（現實戰鬥）、W13（藥）。
3. 第三波：W3、W4、W6 的 hack needs、W15。
4. ITEMS 佇列：W5 → W6 資料 → W8b → W10 → W12 → W18。
5. 之後：W14 拆小單挑著做；W17 等使用者。

每張單照 project.md 的工單格式寫，附**已經寫好、目前會失敗**的驗收測試（例：審判打相鄰兩格兩個人都擲到；客服窗 III 第一次被命中感載 0、第二次照算；散熱罩每回合開始感載 −1；鎖槍 IV 兩回合不能射擊）。

---

## 6. 建議改說明（附新說明的大概）

| 物品 | 原句 | 建議 | 理由 |
|---|---|---|---|
| `cs_static_1～4` | 「打防火牆節點時遮蔽倍率 ×2」 | 刪掉這一句 | 靜電不加感載、遮蔽倍率 ×0，沒有東西可以乘 |
| `it_script_reveal_1`、`_2` | 「照出一個隱藏的節點」 | 刪掉這一句 | 引擎沒有隱藏的節點 |
| `drug_black_coffee` | 「解除疲勞」 | 刪掉這一句 | 引擎沒有疲勞這個狀況 |
| `cs_holy_shield_3`、`_4`（如果採近似） | 「同一格的隊友也吃一半的防護」 | 改成「相鄰一格的隊友也吃一半的防護」 | 戰場一格一個人 |
| `wpn_sky_blaster_mod3`、`_max`（如果採近似） | 「掃射或連射後擲 1d6，擲出 1 時炸膛」 | 改成「擲出自然 1 時炸膛」 | 和其他無宿改的炸膛同一套 |

其他近似的差別都在說明的容許範圍內，不必改字；要不要改，照使用者的決定。

---

## 附錄 A：構裝逐筆

欄位：id｜名字｜說明的效果（缺的那幾條）｜提案做法｜近似？（差在哪）｜難度。同一系列合成一列。

### A.1 武器構裝

| id | 名字 | 說明的效果 | 提案做法 | 近似？ | 難度 |
|---|---|---|---|---|---|
| `cs_light_blade_1～4`、`cs_maze_light_blade` | 光刃 | 打倒敵人時追蹤度 −3；III 命中的目標下一回合換位多 1；IV 命中時目標的防護構裝停用一回合 | do `net.trace −3 if downed`；進階 S1；終極 `net.jam defense 1` | 否 | 中 |
| `cs_prayer_blade_2～4` | 祈禱刃 | 淺檔不能用；III 傷害骰 +1；IV 命中時你的餘韻每層目標多 1 | `min_gear: deep`；進階 `dice +1`；終極 `load my_layers` | 否 | 中 |
| `cs_net_cable_1～3` | 網線 | 拉近一格；自然 1 纏住自己下一回合不能換位；III 拉近之後同一回合打他 +2 | 原型 pull（核對）；`on_attack S2 self if fumble`；進階 S3 | 否 | 低 |
| `cs_support_hotline_1～4` | 客服專線 | 夜鶯子網每次攻擊追蹤度 +1；III 每回合第一次攻擊 +2；IV 第二次不花行動點 | `on_attack net.trace 1`＋subnet；進階 `on_turn_start S4`；終極 `count turn:hotline at 2 → ap 退回` | 是：IV 先扣再退 | 中 |
| `cs_starter_pistol_1～3`、`cs_maze_starter_pistol` | 入門手槍 | 命中比同級少 1；從不卡彈；III 每場第一次攻擊不花 RAM | `mods hit −1`；`jam_immune`；進階 `count starter_free at 1 → pool ram +1` | 是：III 先扣再退 | 中 |
| `cs_barrage_1～4` | 彈幕 | 命中觀看數 +1；有人直播時傷害 +2；III 命中的目標到他下一回合結束不能換位；IV 一回合第二次攻擊不花 RAM | do `live.heat 1`；`mods damage 2 if watched`；進階 S2；終極 `count turn:barrage at 2 → pool ram +1` | 是：觀看數＝熱度；IV 先扣再退 | 中 |
| `cs_confession_2～4` | 懺悔 | 推一格；淺檔不能用；III 推兩格；IV 推出第 4 格的目標這一回合不能回來 | 原型 push（核對）；`min_gear deep`；進階 `shift push 1 if hit`；終極 S2 | 是：IV 不看第 4 格 | 低 |
| `cs_night_patrol_1～4` | 夜巡 | 穿透 2；近身 −4；III 打防火牆節點耐久傷害 ×2；IV 標記到他下次過載 | `mods pierce 2`（核對原型）；近身由 long 特性（已做）；進階 `vs_overlay ×2`；終極 `status marked until next_overload` | 否 | 低 |
| `cs_long_night_2～4` | 長夜 | 穿透 4；III 只花 2 行動點；IV 破損門檻 19 | `mods pierce 4`；進階 `action_ap −1`；終極 `crit_margin −1` | 否 | 低 |
| `cs_spam_flooder_1～4` | 洗版機 | 掃射（多 1 RAM，定力 DC 13）；每次掃射追蹤度 +2；III 壓制同時打相鄰一格；IV 掃射後下一回合 RAM 回復 +2 | G4；`on_attack net.trace 2 when_tags sweep`；進階 also；終極 S20 | 否 | 中 |
| `cs_judgment_3`、`_4` | 審判 | 打相鄰兩格；淺檔不能用；因為它過載時沉溺 +1；III 兩格都中各疊一層餘韻；IV 打三格 | `area 2`；`min_gear deep`；`on_overload sink 1`；進階 `afterglow 1`；終極 `area 3` | 是：過載時拿著它就算；每個命中的人各一層 | 高 |
| `cs_static_1～4` | 靜電 | （停用一回合已做）打防火牆節點遮蔽倍率 ×2；III 停用兩回合；IV 一次停兩個 | `jam_turns 2`（III）；IV 多選一類；×2 改說明 | 改說明 | 中 |
| `cs_hymn_2～4` | 聖歌 | 對黑蕾絲、遺魂傷害骰 +1；III 命中時自己這一回合快感傷害減半；IV 命中黑蕾絲或遺魂時牠這一回合不能攻擊 | `mods dice 1 vs pleasure_foe`；進階 S21 self；終極 `net.jam weapon 1 vs pleasure_foe` | 是：IV 只擋武器攻擊 | 中 |
| `cs_service_down` | 服務中斷（V） | 傷害骰 +1（核對已做）；推一格（原型）；每場一次命中的目標下一回合不能用工具構裝 | `count service_down at 1 → net.jam tool 1` | 否 | 中 |

### A.2 防護構裝

| id | 名字 | 說明的效果 | 提案做法 | 近似？ | 難度 |
|---|---|---|---|---|---|
| `cs_support_window_1～4` | 客服窗 | 回報後門；III 每場一次把一次攻擊感載降 0；IV 防護 +2 一回合，每場一次 | `mods trace_round 1 if subnet nightingale`；進階 `start_status S5`；終極 `start_status S6` | 是：回報後門改每回合 +1；IV 固定第一回合 | 中 |
| `cs_heat_shroud_1～3`、`cs_maze_heat_shroud` | 散熱罩 | 每回合開始感載 −1（沒閃斷時）；III −2 | `on_turn_start vent 1`；進階改 2 | 是：閃斷中也排 | 低 |
| `cs_holy_shield_2～4` | 聖盾 | 風格值 −1（核對已做）；每回合追蹤度 +1；III 同一格隊友一半防護；IV 替相鄰隊友挨打 | `mods trace_round 1`；進階 `on_turn_start S7／S8 who adjacent`；終極 `on_turn_start bodyguard who adjacent` | 是：同一格改相鄰；護衛最多兩次 | 中 |
| `cs_decoy_1～4` | 誘餌 | 每回合第一次打你的攻擊 d6 1～2 打到誘餌；III 1～3；IV 誘餌被打中時對攻擊的人 2d6 | `on_turn_start S9／S10／S11` | 否（要 G6-k） | 中 |
| `cs_confessional_2～4` | 懺悔室 | 深檔以上防護 +2；淺檔不能用；快感不扣防護；III 深檔受到的感載 ×1.25；IV 全檔 ×2 | `min_gear deep`；`gear_mods.deep armor 2`；進階 `load_taken_pct 25`；終極 `+75` | 否；快感那一句要核對 | 中 |
| `cs_chastity_lock_3`、`_4` | 貞潔鎖 | 快感照扣防護、快感不加沉溺；快感型技能與誘惑在網內無效；III 被釘住的 DC +4；IV 不會被釘住 | armor_mult（type 標籤）；sink.before；`start_status S42`；進階 `resist 4 (pin)`；終極 `unit_tags no_pin` | 否 | 中 |
| `cs_last_train` | 最後一班（V） | 每場一次過載時不閃斷；沉船帶與深海裡追蹤度上升減半 | `unit_tags breaker_first`；`trace_round／admin／hack −1 if at 沉船帶、深海` | 是：減半改每種 −1 | 中 |

### A.3 工具構裝

| id | 名字 | 說明的效果 | 提案做法 | 近似？ | 難度 |
|---|---|---|---|---|---|
| `cs_optical_camo_2～4` | 光學迷彩 | 到下一回合開始不能被選；攻擊解除；III 換位不解除；IV 到攻擊為止 | II `status S12`；III `cloaked until own_turn_start`；IV `cloaked until battle_end` | 否 | 低 |
| `cs_probe_1～4`、`cs_maze_probe` | 探針 | 看一個敵人的感載、層數、檔位與構裝；下一次打他 +2（IV +3）；夜鶯子網追蹤度 +1 | `status S15／S16`；`net.trace 1 if subnet nightingale` | 是：全隊都吃 +2 | 中 |
| `cs_backdoor_key_1～3` | 後門鑰匙 | 戰鬥中等於破解；戰鬥外過閘門不必檢定、用一次燒掉 | do `net.crack`；戰鬥外見 3.27 | 否 | 低／中 |
| `cs_noise_generator_1～4` | 雜訊產生器 | 每回合追蹤度 +3 降到 +2（III 起 +1），三回合；同時只能開一個 | `status S17／S18` | 否 | 低 |
| `cs_cooling_fan_1～4` | 冷卻扇 | 相鄰隊友感載 −4／−6／−8／−12；不能用在自己 | `target` 相鄰隊友；`vent N` | 否 | 低 |
| `cs_mirror_image_1～4` | 鏡像 | 到下一回合開始迴避 +2（III 起 +3） | `status S13／S14` | 否 | 低 |
| `cs_stud_remover_1～3` | 拆釘鉗 | 拆相鄰隊友的釘子；被拆的人感載 +5；III 不加 | `net.unpin`＋`load 5`（III 不加） | 否 | 低 |
| `cs_backfiller_2～4` | 回填器 | 被動：回填多回 1 RAM（IV 2） | `passive`、`mods refill 1／2` | 否 | 低 |
| `cs_fuse_breaker_3`、`_4` | 熔斷保險 | 每場第一次閃斷 RAM 留一半（IV 留滿）；那一回合受到的感載 +2 | `on_overload once: pool ram 回到 flash.before 的一半／全部，load 2` | 是：感載 +2 改成馬上 | 中 |
| `cs_grapple_line_1～3` | 鉤索 | 和相鄰的敵人或隊友交換位置；交換後兩人暴露一回合 | `swap`＋`status S19` 兩人 | 否 | 低 |
| `cs_restore_point` | 還原點（V） | 自己或相鄰隊友感載 −15；那一格的遮蔽還原；被動拔線 +2 | `vent 15`；`cover reset`；被動 check（拔線標籤） | 否 | 中 |

### A.4 駭入程式

| id | 名字 | 說明的效果 | 提案做法 | 近似？ | 難度 |
|---|---|---|---|---|---|
| `cs_rewrite_3`、`_4` | 改寫 | 新管理行動「改寫地形」（3 RAM）：訊號泥沼，每回合感載 +4、換位多 1；IV 兩格 | admin `rewrite { ram: 3, slots: [1,2] }`，掛 S22 | 是：狀態跟著人、三回合 | 中 |
| `cs_loading` | 讀取中（V） | （破解 +6、接管 +2 已做）新管理行動（2 RAM）：把一個敵人換到隨機一格，那一格遮蔽降成暴露 | admin `scramble { ram: 2 }` | 否 | 中 |
| 其他（破城槌、泥瓦匠、拆遷隊、斷路器、王座、拖把、紅點） | — | 已照「管理動作」欄做好 | 不在本單 | — | — |

### A.5 構裝體

| id | 名字 | 說明的效果 | 提案做法 | 近似？ | 難度 |
|---|---|---|---|---|---|
| `cs_body_giant_girl_1～3` | 巨大少女 | 啟動時觀看數 +3 | `on_activate live.heat 3` | 是：觀看數＝熱度 | 中 |
| `cs_body_angel_statue_3`、`_4` | 天使像 | 號角打相鄰兩格 | 構裝體武器 `area 2` | 否 | 中 |
| `cs_body_iron_maiden_3`、`_4` | 鐵處女 | 命中時釘住自動成功（餘韻要滿） | 構裝體武器 `do: net.pin auto` | 否 | 低 |
| `cs_body_gatekeeper_2～4` | 守門人 | 已做（gate_trace_5） | 不在本單 | — | — |

## 附錄 B：快駭逐筆

| id | 名字 | 說明的效果 | 提案做法 | 近似？ | 難度 |
|---|---|---|---|---|---|
| `cs_blind` | 致盲 | 攻擊 −3、瞄準無效、夜視不算；III 兩回合；IV 加瞄具 | S25；III、IV turns 2 | 是：沒做瞄準與夜視 | 低 |
| `cs_lock_gun` | 鎖槍 | 不能用智慧武器射擊一回合；III 兩回合；IV 換武器多 1 | S26；III turns 2；IV S27；needs 智慧武器 | 是：帶著時所有射擊都不行 | 中 |
| `cs_joint_jam` | 卡關節 | 義腿不能換位、義臂攻擊與換彈多 1；III 兩回合；IV 兩件 | S2；III turns 2；IV 加 S28 | 是：I～III 一律當義腿 | 低 |
| `cs_downclock` | 降頻 | III 兩回合；IV 冷卻迴路也停 | III turns 2；IV 加 pump_jam | 否 | 低 |
| `cs_shed_shell` | 脫殼 | 護甲 −2 兩回合；III −3；IV −4、三回合 | S29 stacks 2／3／4；IV turns 3 | 否 | 低 |
| `cs_cut_dose` | 斷藥 | III 三回合；IV 隊友對他的冷卻與除錯無效 | III turns 3；IV 核對 pump_jam | 否 | 低 |
| `cs_reveal` | 現形 | 迷彩失效、躲起來的人被看見；III 兩回合；IV 相鄰兩格的所有人 | `unstatus cloaked`＋S23；III turns 2；IV who area | 否 | 中 |
| `cs_resonance` | 共振 | 每層餘韻 +2（III +3）；IV 2d6；怪癖：沒有餘韻時自己受 2 | 公式 `1d6+layers*2`；怪癖 branch | 否 | 中 |
| `cs_mark` | 標記 | 到戰鬥結束或過載；隊友快駭 +1；III 攻擊 +1；IV 標兩個 | S30；III S31；IV pick_random 再標一個 | 是：快駭 +1 改成防火牆 −1；第二個隨機 | 低 |
| `cs_push_gear_mech_edition` | 推檔（機甲版） | 推完這一回合不能換檔 | 每級加 `status mech_link_jam` | 否 | 低 |

## 附錄 C：載具、設計圖、調校、能力

| id | 名字 | 說明的效果 | 提案做法 | 近似？ | 難度 |
|---|---|---|---|---|---|
| `vh_howl_2`、`_3`、`_used` | 嚎叫 | 叫進場撞敵方第 1 格：3d6 物理、推一格、操縱擲命中 | G13 on_call（strike＋shift） | 否 | 中 |
| `vh_yozakura_2`、`_3`、`_used` | 夜櫻 | 進櫻町表演與威嚇 +1 | G10 check `at` 櫻町，標籤 perform、intimidate | 否 | 中 |
| `vh_mule_2`、`_3`、`_used` | 騾子 | 駭不了 | 沒有駭載具的行動，說明自然成立；資料 `hackable: false` | 否 | 低 |
| `wpn_m3_grenade_launcher`、`wpn_m4_grenade_launcher` | 榴彈發射器 | 打相鄰兩格 | heavy 原型 `area 2` | 否 | 中 |
| `wpn_fireworks_shell_mod3`、`_max` | 煙花 | 打相鄰兩格；自然 1 炸膛，自己那一格受一半 | `area 2`；fx `backfire 4` | 是：物理 4d6 | 中 |
| `wpn_short_barrel_mod3`、`_max` | 短管 | 自然 1 炸膛 1d6 | fx `backfire 1` | 否 | 低 |
| `wpn_sky_blaster_mod3`、`_max` | 轟天 | 掃射或連射後 1d6 出 1 炸膛 1d6 | fx `backfire 1`（自然 1） | 是：機率不同 | 低 |
| `wpn_m1～m3_issue_pistol` | 星旗制式手槍 | 不能被駭；全套不卡彈 | traits `unhackable`；卡彈核對 | 否 | 低 |
| `wpn_m3_smg`、`wpn_m4_smg` | 星旗衝鋒槍 | 不能被駭 | traits `unhackable` | 否 | 低 |
| `wpn_last_shot` | 最後一發 | 每場第一發命中 +1 | 設計圖 effects `battle_status S38` | 否 | 低 |
| `tn_still_water_proto`（兩條） | 靜水 | 安靜的地方短休排一層餘韻；同步上限 −1 級 | 短休掛點排一層；cons `sync_cap −1` | 是：不看安靜 | 中／低 |
| `tn_loyal_dog_proto`（兩條） | 忠犬 | 每回合第一次換位不花行動點；他倒下時你下一回合 −1 行動點 | 開場 S35；partner_down → ap_minus_1 | 否 | 中 |
| `tn_ice_queen_proto` | 冰后 | 制伏溺感者的格鬥 +2 | check 標籤 subdue＋vs 溺感者 | 否 | 低 |
| `tn_craving_proto` | 渴求 | 每場第一次過載退 2 行動點 | 開場 S39 | 否 | 低 |
| `sk_pilot_resonant_pilot` | 共鳴機師 | 構裝體受攻擊時溢出的感載分一半給相鄰隊友 | body.ts 溢出時 load 一半給相鄰一個隊友 | 要使用者決定方向 | 中 |
| `sk_socialite_read_people` | 讀人 | 預備技能（現實、輿論戰） | 維持 pending，等設計 | — | 高 |
| `sk_socialite_disguise` | 偽裝 | 網內冒充身分；被看穿：調查對 10＋表演＋入戲階 | 另開「偽裝身分」設計 | — | 高 |
| `sk_socialite_good_actor` | 好演員 | 開打前被識破的難度 +2 | 同上 | — | 高 |
| `sk_socialite_everyone` | 千面 | 被看穿時自動換身分，最多兩次 | 同上 | — | 高 |
| `sk_streamer_spotlight` | 聚光 | 導流技能的入場券與導流階 | 等導流器的設計 | — | 高 |
| `sk_idol_chorus` | 合唱 | 同步中的隊友打同一個敵人時，第二個人起傷害 +1 | 命中時給 S41 | 否 | 中 |

## 附錄 D：道具（item.unresolved）分組明細

（成人場景與多風格標籤只列件數與 id，不逐條。原因原文在 `tools/import/out/item.unresolved.json`。）

| 組 | id | 說明的效果 | 提案做法 | 近似？ | 難度 |
|---|---|---|---|---|---|
| 電磁一起失效 | `ammo_em_round`、`it_em_grenade_eg1_1～4` | 義體與智慧武器一起失效一回合 | fx 加 S26 | 是：義體只停一件 | 低 |
| 沉溺 DC | `ammo_honey_round`、`it_pleasure_smoke_communion_1～4` | 定力擋得掉沉溺 | 補 DC 13 | 數字待定 | 低 |
| 骰數 | `it_incendiary_zhurong_1～4`、`it_em_grenade_eg1_1～4`、`it_dynamite_bundle` | 熱能、電磁再少一顆 | 讀成擲出的數字，各 +1 顆 | 數字待定 | 低 |
| 行動點 | `it_stop_bleed`、`it_wake_up`、`it_smoke_1～3` | 表上沒寫行動點 | 1 點（對隊友 2 點） | 數字待定 | 低 |
| 處理過 | `it_medgel_1～4` | 傷口算處理過 | medical 的 `treat` 效果 | 否 | 中 |
| 冷卻劑 | `it_coolant_1～4` | 一小時深檔、全檔可能開不了 | 副作用 `sync_cap −1`（60 分鐘） | 是：一定降一級 | 低 |
| 鎖橋器 | `it_bridge_lock` | 制伏時關掉對方的橋 | S43 | 否 | 中 |
| 紙鶴 | `it_scout_drone_paper_crane_2` | 同一格的人不受黑暗影響 | `who: slot` | 否 | 低 |
| 啟蒙 | `it_script_enlighten_1～4` | 破解 DC 照地圖 | 讀 `origin.ext.net.dc` | 否 | 低 |
| 干擾 III | `it_script_jammer_3` | III 加值沒寫 | 檢定 +2、停用兩回合 | 數字待定 | 低 |
| 腳本現實一半 | `it_script_jammer_1～4`、`it_script_loop_camera_1`、`_2`、`it_script_false_alarm_1`、`_2`、`it_script_cut_dose_1`、`_2`、`it_script_reveal_1`、`_2`、`it_script_resonance_1`、`_2` | 現實當快駭用的效果 | G11 use 分層 | 否 | 中 |
| 迴圈攝影機 | `it_script_loop_camera_1`、`_2` | 一個（II 兩個）敵人看不到你 | S24；II pick_random | 是：第二個隨機 | 中 |
| 假警報 | `it_script_false_alarm_1`、`_2` | 增援晚一回合（II 兩回合）到 | `delay_reinforce` | 否 | 中 |
| 現形腳本 | `it_script_reveal_1`、`_2` | 不能再隱形；隱藏的節點；II 相鄰兩格 | S23；節點改說明；II who area | 改說明 | 中 |
| 共振腳本 | `it_script_resonance_1`、`_2` | 每層餘韻 +2／+3；怪癖 | 公式 layers；branch | 否 | 中 |
| 藥 | `drug_*` 22 件 | 見 3.26 | 見 3.26 | 部分 | 中 |
| 醫療包 | `tool_medkit_1～3` | 一包 5 次；急救 2 行動點（手術刀 1） | uses；action_ap 修正 | 否 | 中 |
| 場外工具 | `tool_cyber_toolkit_2`、`_3`、`tool_cracker_2`、`_3`、`tool_mech_toolkit_1～3`、`tool_portable_workbench`、`tool_board`、`tool_relay`、`tool_drone_repair_kit`、`tool_shield_bag`、`tool_follow_bee_2`、`_3`、`tool_camera_arm`、`_2`、`_3`、`tool_jumper_cable`、`tool_handheld_scanner` | 見 3.27、3.11、3.18 | 旗標型 stat，各功能讀 | 各自 | 中 |
| 檢定還不存在 | `tool_lockpick_set_1`、`_2`、`tool_remote_console_2`、`_3`、`tool_grapple_gun`、`tool_backstage_chest`、`tool_voice_bowtie`、`acc_coin_waist_chain` | 特定檢定 +N | 寫資料帶標籤，等檢定 | 暫不生效 | 低 |
| 條件檢定 | `acc_masterless_collar`、`acc_tokkou_armband`、`acc_guild_bronze_badge`、`acc_hologram_ring`、`acc_translator_ear_clip` | 地點、對象、風格的條件 | G10 at、vs、style | 翻譯耳夾待定 | 中 |
| 親和 | `acc_oldport_pearl`、`acc_kunlun_yingluo`、`acc_hologram_bowtie`、`acc_collab_thigh_highs`、`acc_couture_garter_belt`、`acc_streamer_bracelet`、`acc_gold_cufflinks`、`acc_idol_hairpin` | 社交或媒體的親和 +1 | G10 第七種 affinity（待定） | — | 中 |
| 曝露度 | `acc_garter_stockings`、`acc_glow_fishnets`、`acc_couture_garter_belt`、`acc_body_chain` | 曝露度 +0～1 | item.exposure 收飾品 | 否 | 低 |
| 每場一次 | `acc_pheromone_collar`、`acc_shock_ring`、`acc_injector_leg_band`、`acc_jammer_earring`、`acc_sheath_leg_band` | 見 3.6 | 見 3.6 | 部分 | 中 |
| 期限 | `acc_hologram_leg_tattoo`、`acc_light_pattern_patch` | 一週後褪掉 | `expires_days` | 否 | 低 |
| 敘事 | `acc_beads`、`acc_big_gold_beads`、`tool_appraiser_2`、`_3`、`acc_medical_bracelet`（自動呼叫）、`drug_meow_tab` | 換取、鑑定、口癖 | 交給 AI 敘事，不做 | — | — |
| 其他 | `acc_cutproof_collar`、`acc_barcode_cover_choker`、`acc_port_cover_choker`、`acc_shield_arm_band`、`acc_hair_clip_mic`、`acc_brooch_camera`、`acc_anti_rec_ear_stud` | 要害門檻；光紋；防掃描；素材 | crit_margin_against；旗標 stat | 否 | 中 |
| 成人場景（100 件） | `acc_animated_beast_ear_hairband`、`acc_ankle_bell_chain`、`acc_bell_choker`、`acc_bell_nipple_ring`、`acc_body_chain`、`acc_contract_collar`、`acc_cowbell_collar`、`acc_heart_lock_necklace`、`acc_hologram_ring`、`acc_intimate_piercing`、`acc_magnetic_nipple_chain`、`acc_monitor_choker`、`acc_nipple_ring`、`acc_posture_collar`、`acc_smart_piercing`、`acc_thigh_chain`、`acc_tongue_stud`，以及 `it_toy_*` 83 件 | scene 沒有地方放 | 另開 scene 擴充（3.30） | — | 高 |
| 多風格標籤（71 件） | 服裝 41、飾品 30 | 只取第一個標籤 | 維持 | — | — |
| 標籤不在表 | `it_toy_costume_swap_pack`、`it_toy_hologram_wardrobe` | 扮相 | 維持 | — | — |
