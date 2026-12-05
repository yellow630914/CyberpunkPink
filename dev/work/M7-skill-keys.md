# M7-skill-keys
- 交給：cpp-architect（使用者 2026-12-05 指定：架構師自己做，先寫這張單再做）
- 目標：補技能資料寫不出來的小鍵（skill-gaps.md 的 B 類、M7-plan 的 DJ、DL、潛網者現實欄 6 筆近似裡便宜的），讓還標 pending 的技能欄寫得上；鍵補好之後自己把資料寫進正式資料。
- 規格出處：docs/content/SKILL_TREES.md（槍手、掮客、改造師、潛網者、機師、名媛六節的原文與消耗欄）；docs/systems/FIXER.md 第 7 節（派工和輔助面同一套算法）；docs/systems/COMMISSIONS.md 6.4 節（派工）；docs/systems/NETRUNNING.md 第 2 節（快駭的類別）；docs/systems/DATA.md 第 2 節（技能的鍵表：這張單把它改成和 engine/src/features/abilities/format.ts 一致）；dev/work/skill-gaps.md（B、C 的分法與使用者 2026-12-05 對擋、代理、全城欠我的改設計）；dev/work/M7-plan.md 的 DJ、DL。
- 可以改的路徑：engine/src/core/battle（registry、step、ai、act、run、rules、field）、engine/src/features/（abilities、combat、hack、summons、netcombat、roster、commission、away）、engine/data/rules/（abilities.json、paths.json、battle_statuses.json）、engine/data/index.ts、engine/tests/、dev/、docs/systems/DATA.md；ui 只改 ui/tests/net/M7-ui-net.test.ts 第七節的 `SHOWN`。
- 不可以做的事：不改 ui/src（cpp-ui 正在做 M7-engine-followups-ui）；不 commit、不 stash；不跑全套；不做「技能碰不到潛網探索」那一類、戰鬥核心的改寫攻擊目標、破損輕重、被釘住的檢定、強制拔線、共鳴駕駛（skill-gaps.md 的 C）。
- 驗收測試：engine/tests/features/M7-skill-keys.test.ts（新）；engine/tests/data/M7-skill-net-data.test.ts（FORMAT_BLOCKED 拿掉、pending 清單同步）；engine/tests/features/M7-skill-netrunner-meat.test.ts（APPROX 同步、兩欄同目標種類那條改寫）；ui/tests/net/M7-ui-net.test.ts 第七節（`SHOWN` 加回「撞過去！」）；不變式 1880～1899。
- 完成時回報：每項做了什麼、新鍵與格式、哪些 pending 因此寫上了（剩幾筆、原因）、改了哪些檔、測試結果、需要使用者決定的題。
- ADR：dev/adr/0031。
- 狀態：做完（2026-12-05，cpp-architect）：K1～K14；不變式 1880～1897（1898、1899 保留）；`engine/tests/features/M7-skill-keys.test.ts` 23 條全過。

## 要做的

每一項：出處 → 做法 → 驗收。

### K1（DJ）同一個主動技能的現實欄與內海欄可以選不同的目標種類

- 出處：M7-plan DJ；被擋下的 6 筆：槍手「看我的！」「掩護撤退」、機師「撞過去！」「蜂群」、名媛「傾城」「謝幕」（夾具 engine/tests/fixtures/skills/*.ts 已經寫好）。
- 做法：
  - 核心 `BattleActionDef` 加選填的 `targetIn?(view): BattleTargetKind`（照這一場的戰場回答目標種類），核心匯出 `actionTarget(def, view)` = `def.targetIn?.(view) ?? def.target`。
  - 讀目標種類的三處改問它：step.ts 的 `optionOf`（`BattleActionOption.target` 照這一場的戰場）與 `battleAct`、ai.ts 的 `usable`。介面讀的是 `BattleActionOption.target`，跟著對。
  - abilities 的 `skillAction` 設 `targetIn`：照 `layerOf(view)` 選欄，查那一欄的 target（tease、lure 算 enemy）。技能 AI（aiDefsOf）本來就照戰場讀欄。
  - 刪掉 kinds.ts 的「兩欄目標種類要一樣」檢查。
- 驗收：6 筆從夾具搬進正式資料（`use` 照戰場分）；現實與內海各開一場，`battleOptions` 的 target 不同；AI 在內海用得到現實是 none 的技能的目標。

### K2（DL）`choose[]` 每一項可以寫自己的花費

- 出處：SKILL_TREES 掮客「代理」（×300、×400、×200）；skill-gaps.md 使用者裁決。
- 做法：`choose[i].use: { ap?, ram?, cash?, favor? }`，蓋過技能這一欄 use 的同名鍵。`costOf` 收這一步選的那一項；行動的 cost 看 input（核心 `performAction` 本來就照 input 算）；用法的選項標上算好的價錢（「買情報（900 C$）」），付不起的灰掉並寫原因。核心 `performAction` 付不起時列出哪一池不夠（以前只說行動點）。
- 驗收：代理三選一各扣各的錢；錢不夠的那一項灰掉、做下去被擋並說出缺多少。

### K3（DL）代理「買情報」：這一場敵方全部單位的狀態攤開

- 做法：核心的 `battle.field` 加約定 `reveal:<side>`（那一方的狀態對另一方攤開），核心匯出 `revealed(battle, side)`；combat 註冊效果 `reveal { side? }`（預設做的人的對手那一方），記一拍「敵方全部單位的狀態攤開了」。介面平常要藏哪些（使用者題 U1）不在這張單；現在畫面全部看得到，這個旗標是給藏的那一天用的。
- 驗收：用了之後 `revealed(battle, 'foe')` 是 true、有那一拍；重複用不再記。

### K4（DL）掮客共鳴 1：名冊容量 +1

- 做法：roster 的 `recruitBlock`、`joinBlock`、`rosterView` 改讀衍生數值 `roster_cap`（有人定義時；沒有就照舊算）；路數 fixer 共鳴 1 寫 `effect.stats: [{ stat: 'roster_cap', amount: 1 }]`。
- 驗收：裝著人面、樹階 1 的主角，名冊容量比不裝多 1；名冊滿了的判斷跟著。

### K5（DL）掮客共鳴 5：輔助面與派工的擲骰 +2

- 做法：commission 定義衍生數值 `aux_roll`、away 定義 `away_roll`（基礎 0，問主角）；輔助面的算式（auxSum）與派工的算式（sumOf）各加上主角的那一個數值（有加才多一個 `pc` 欄位）。共鳴 5 寫 `effect.stats: [{ stat: 'aux_roll', amount: 2 }, { stat: 'away_roll', amount: 2 }]`。
- 驗收：樹階 5 的掮客主角，輔助面與派工的加值合計多 2；不是掮客的不變。

### K6（B）獵眼：`hit` 修正能寫 `per_fight`

- 做法：`mods[].per_fight`、`per_turn` 放寬到 `hit`；次數在攻擊做完（attack.after，沒被取消）時記一次。獵眼內海欄改成 `{ kind: 'hit', value: 1, tags: ['aimed'], per_fight: 1 }`（夾具同步）。
- 驗收：第一次瞄準過的攻擊 +1，第二次沒有；沒瞄準的攻擊不用掉次數。

### K7（B）黑市門路：花錢的百分比修正、alter 改得到陣列裡的值

- 做法：功能的修正 `cash_pct`（tags 寫技能的 id）：`costOf` 算完現金之後乘 (100＋合計)／100，四捨五入，最少 0。`applySet` 的路徑支援陣列：數字是索引，其餘的段在物件的陣列裡找 `key` 相同的那一項（`choose.guard.do.0.turns`）；路徑指到不存在的項目時不做（不補出陣列）。黑市門路內海欄：`mods: [{ kind: 'cash_pct', value: -20, tags: ['sk_fixer_proxy'] }]`、`alter: [{ ability: 'sk_fixer_proxy', set: { 'choose.guard.do.0.turns': 4 } }]`。
- 驗收：裝著黑市門路時，代理每一項的價錢 −20%；租守衛程式的 buff 是 4 回合。

### K8（B）收買：守衛程式（掛在格子上的一台）失去下一次行動

- 做法：新目標 `foe_any`（敵方的人或敵方沒被擊落的一台，核心種類 mixed；needs 只看人）。summons 註冊效果 `drone.stun { text? }`：落在一台上，停機一次（和電磁一樣的 ext.stun，原因句記在 ext.stun_why，跳過那一輪時說那一句）。收買內海欄：target `foe_any`、needs 同前、do `[status lose_turn, drone.stun]`（落在人身上的只有前者生效，落在一台上的只有後者）。
- 驗收：收買打敵方的守衛程式，那一台下一次不動、說出原因；打雜兵蕾絲照舊失去回合。

### K9（B）增援：`call_in` 加 `turns`

- 做法：`call_in { turns: n }`：叫來的人自己的回合結束 n 次之後離場（核心新的退出方式 `dismissed`：「支援的時間到了，離開了戰場」，紀錄標籤 leave）。增援內海欄寫 `turns: 3`。
- 驗收：叫來的人打完第 3 個回合就離場；沒寫 turns 的打到戰鬥結束。

### K10（B）輿論：條件 `roster_has`

- 做法：roster 註冊條件 `roster_has { paths?: string[], min?: n }`：名冊上（不含主角）帶其中一條路數的人至少 min 個（預設 1；沒寫 paths 是任何人）。掮客增援的輿論欄 `need: { kind: 'roster_has', paths: ['streamer', 'idol'] }`（記者或主播：媒體型的兩條路數，同外包的權重，暫定 U3），總攻令 `need: { kind: 'roster_has' }`。
- 驗收：名冊上沒有人時兩招灰掉，有人之後可以用。

### K11（B）拉回來（內海）：`net.unpin`

- 做法：核心 `run.rejoin(u, from, { hp? })`（把以 from 退出的人拉回場上，revive 是它的包裝），revive 掛點多帶 `from`。netcombat 註冊效果 `net.unpin`：落在被釘住的人身上就拉回來。新目標 `pinned_near`（相鄰一格被釘住的隊友，核心種類 unit）。拉回來內海欄：target `pinned_near`、do `net.unpin`；use 照戰場分。
- 驗收：釘住的隊友被拉回來、回到場上、戰後不算被釘住。

### K12（B）極限超頻（內海）：RAM 回復修正

- 做法：不加新鍵（核心已經有修正 `ram_regen`，buff 可以掛）。內海欄：target ally、buff 2 回合（到他的回合結束）、mods `ram_regen +1`。
- 驗收：隊友接下來兩個回合各多回 1 RAM，第三個回合沒有。

### K13 潛網者現實欄的近似（M7-skill-netrunner-meat 的 APPROX）

| 技能 | 做法 | 結果 |
|---|---|---|
| 靜默 | 核心修正 `trace_hack`（問做快駭的人；hack 的追蹤度加上它，最少 0）；現實欄加 `{ kind: 'trace_hack', value: -1 }` | 補完 |
| 改寫地形 | 新目標 `any_slot`（任何一方的一格，種類 mixed）；`choose[].side: 'ally' \| 'foe'`（這一項只對那一方的格子適用：選項的 for、做的時候查）；防爆門的 cover 落在選的那一格 | 防爆門選得到我方任一格；場景的油桶與電源箱仍然沒有（C） |
| 封鎖 | `picks[].for_choice: '<用法的 key>'`（選了那個用法才要選這一項；核心的 pick 宣告多 `when`，畫面的「還缺什麼」照它）；combat 的 cover 加 `at: '<pick 鍵>'`、`side` | 防爆門選得到我方任一格；「有節點自動加做」仍寫成兩種用法 |
| 灌頂 | sink 的 save 加 `reduce: n`（成功時少 n 點，不是整筆擋掉）；快感版寫定力 DC 13（暫定 U2） | 補完（DC 暫定） |
| 謝謝招待 | 核心記「正在做的行動的標籤」（`run.acting`，performAction 包住 def.run 與 action.done）；overload 掛點帶 tags；hack 的持續型快駭記住施放時的標籤、每回合跳的時候帶上；反應的 `trigger.tag` 放寬到 overload | 補完（`tag: 'hack:neural'`） |
| 傀儡 | 戰鬥狀態的旗標 `hold_slot`：帶著的人不補位（補位跳過那一排）、隊友不能和他換位（moveBlock 多問、run.move、run.place 也擋）；held_still 加 `hold_slot: true` | 補完 |

- 驗收：每一筆在現實戰鬥裡用一次，行為照原文；APPROX 只剩改寫地形（場景爆裂物）與封鎖（兩種用法）。

### K14 文件與清單

- DATA 第 2 節的技能鍵表改成和 format.ts 一致（欄位、use 的鍵、目標、條件、picks、choose、反應、修正、alter）。
- skill-gaps.md：B 類逐列標做完；C 類不動。
- dev/invariants.md：1880～1899（用到的寫、其餘保留列）。
- ui/tests/net/M7-ui-net.test.ts 第七節 `SHOWN` 加回「撞過去！」。

## 保留 pending 的（做完之後）

| 技能 | 欄 | 原因 |
|---|---|---|
| 改造師・還不准睡 | 內海 | C：強制拔線退出 |
| 改造師・主刀 | 內海 | C：破損的輕重 |
| 潛網者・傀儡 | 內海 | C：改寫攻擊目標 |
| 潛網者・看錯人囉 | 內海 | 不在這張單：命中擲兩次取低、被攻擊之後的反擊 |
| 機師・共鳴駕駛 | 內海 | C：共鳴駕駛（已裁決暫不做） |
| 名媛・我很清醒 | 內海 | C：被釘住的一方的檢定 |
| 名媛・偽裝、眾生相 | 內海 | C：潛網探索的身分、戰鬥裡沒有識破 |
| 主播・聚光燈 | 內海 | 導流階的來源（M5 的頻道），不在這張單 |
| 偶像・合唱 | 內海 | 戰鬥裡沒有協力規則，不在這張單 |
| 名媛・讀人 | 輿論 | 開場資料沒有揭開對手資訊（同情報網），不在這張單 |
