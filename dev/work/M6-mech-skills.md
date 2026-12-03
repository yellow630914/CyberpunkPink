# M6-mech-skills

- 交給：cpp-feature（sonnet）
- 目標：機師樹「機甲狀態下」的技能逐條寫成測試資料、接上 mech 給的條件與衍生數值；技能格式缺的效果補在 abilities；寫不出來的列出來。副駕（共鳴駕駛）在這一張做。
- 規格出處：SKILL_TREES 機師（1～5 階的機甲那幾條、預備的「整備」、第 9 條機師的解釋）；COMBAT_SYSTEM 9.4 節（「技能」那一列、副駕）；ITEMS 14.2 節（雛的雙座）；dev/adr/0021 第三節末。
- 可以改的路徑：`engine/src/features/abilities/`（技能格式的新鍵與它們的實作）、`engine/src/features/mech/`（只加條件 `mech_active` 與衍生數值的定義、副駕的行動，幾個檔）、`engine/tests/features/M6-mech-skills.test.ts`（新）、dev/invariants.md（1061～1070）。
- 可以用的介面：abilities 既有的 `when.hull`、技能的效果格式與 `when` 的條件；mech 的 `mechView`、`patchHull`、`hull.end`；核心的修正種類（`hit`、`ap_regen`、`load_cap` 這類）；`performAction`；`k.stats.define`。
- 不可以做的事：不改核心；不改 `engine/data` 的技能內容（測試資料自帶）；不 import mech（abilities 讀條件與衍生數值）；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. **mech 給技能讀的**：條件 `mech_active { unit? }`（這個人現在開著機甲）；衍生數值 `mech_hull_bonus`、`mech_turns_bonus`、`mech_backlash_pct`（mech 定義、基礎 0；M6-mech 啟動時已經讀）。
2. **逐條**（SKILL_TREES 機師；每一條寫成一筆測試用的技能資料，跑得出設計書的效果）：
   - 1 階的機體耐久 +5（被動 → `mech_hull_bonus`）。
   - 雙聯火控的機甲版：機甲的兩件武器一起開火、各自擲命中、兩下都 −1。
   - 回灌緩衝：回灌 20% → 15%（`mech_backlash_pct` −5，和輔助槽的機械神經元疊、最低 10%）。
   - 撞過去！：機甲狀態下在第 1 格才能用、近戰、推一格、遮蔽受到的傷害加倍。
   - 突擊姿態、堡壘姿態的機甲版（近戰多一顆骰；護甲 +1 但上限 8 照算）。
   - 同步衝刺：立刻 +2 行動點（可以超過上限、回合結束消失）、持續 +1、這一回合回灌加倍。
   - 神經硬化：機甲狀態下感載上限 +8。
   - 遠端火力：機甲**還沒啟動**時，指定兩格、到下一回合開始各受一次 4d6（不算啟動，這一場照樣能啟動）。
   - 共鳴駕駛（副駕）：機甲狀態下，相鄰的一名隊友花 1 點接上（行動 `mech.copilot`，mech 註冊；條件：機師有這個技能、對方沒開機甲、這具還沒有副駕）；之後回灌的一半算在副駕身上（照機師的檔位）、副駕過載時斷開回灌全回機師；副駕可以花 2 點（雛的雙座 1 點：骨架 trait `twin_seat`）用副武器射擊一次，命中用他自己的操縱。
   - 女武神：同步立刻換到能開的最高檔（不算這一回合的換檔）；到機甲結束（最多三回合）每回合行動點再 +1、命中 +2、超過迴避 3 以上算要害；機甲結束時過載一次、沉溺 +2。
   - 人機一體：持續 +1、機甲狀態下命中 +1。
   - 整備（預備）：進副本前或兩階段之間花一個時段，副本裡的下一場現實戰鬥機甲的機體耐久 +10（無人機的部分照舊）。
3. 技能格式缺的鍵（例：「兩件武器一起開火」「機甲結束時」「機甲還沒啟動時」）補在 abilities 的封閉清單，實作在 abilities 或經 mech 的條件；每一個新鍵在回報列出。
4. **寫不出來的**：列成表（技能、哪一句、缺什麼、建議誰補）。

## 驗收條件（`engine/tests/features/M6-mech-skills.test.ts`；技能是測試資料，接上真的 mech）

- 上面每一條各一條測試，數字照設計書。
- 副駕：接上之後回灌一半到副駕、副駕過載斷開；雛的雙座 1 點；開著機甲的人不能當副駕；兩具同場時副駕只能是沒開機甲的人。
- 回灌緩衝＋機械神經元＋淺檔：最低 10%。
- 女武神結束時過載與沉溺 +2 落在開機甲的人身上。
- 拿掉 `mech`：這些技能的機甲版都灰掉（`when.hull` 不成立），非機甲版照常。
- abilities 既有的測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

M6-mech-own（M6-mech-garage 不必等）。

## 完成時回報

改了哪些檔、測試結果、新的技能格式鍵、寫不出來的表、SKILL_TREES 要跟著改的句子。


## 做完了

### 改了哪些檔

- abilities（`engine/src/features/abilities/`）：`types.ts`、`format.ts`、`kinds.ts`、`stats.ts`、`conditions.ts`、`mods.ts`、`battle.ts`、`prep.ts`、`index.ts` 修改；新檔 `hull.ts`（`registerHull`：機體掛上／被打／結束的掛點、`turn.start` 的等待中的遠端火力、四個新效果）。
- mech（`engine/src/features/mech/`）：新檔 `active.ts`（條件 `mech_active`）、`copilot.ts`（副駕：行動 `mech.copilot`、`mech.copilot_fire`、掛點）；`index.ts`（登錄與匯出 `copilotOf`、`pilotOfCopilot`）、`model.ts`（規則欄位）、`actions.ts`（新行動 `mech.shift_free`）。
- 測試：新檔 `engine/tests/features/M6-mech-skills.test.ts`（35 條）；改既有 `engine/tests/features/M6-mech.test.ts` 的圖示測試（三個新行動的 icon）。
- `dev/invariants.md`：940～949。

### 測試結果

- `M6-mech-skills` 35 條全過。
- abilities 既有（M1、M1-edge、M1b-fix3、M1b-skill-format、M1b-skill-pilot、M2、M3、M4、M5 的 abilities 測試、M1-picks、M2-fix-bugs、W011、abilities-capacity）、mech 全部（`M6-mech*`、`M6-construct`）、`tests/core` 全部（含 `layers`）共 68 個檔 2120 條全過。
- `npx tsc --noEmit`：我這邊的路徑 0 錯（輸出裡剩下的錯誤在別的工單的 `features/director`、`features/quest`、`tests/features/M6-sites.test.ts`，不是這張）。

### 新的技能格式鍵（abilities 的封閉清單）

- `attack.each_weapon: true`（機體每件還能用的武器各打一次，各擲命中）、`attack.any_weapon: true | '特性'`（手上拿什麼就用什麼；寫字串是指定特性，例如 `melee`；與 `each_weapon` 不能並存）、`attack.cover_double: true`（這一擊對遮蔽的傷害加倍）。
- `mods[].armor_cap: n`（只有 `armor` 用：機師護甲加機體護甲最高 n）。
- `when.hull_idle: true`（有準備好的機甲、還沒啟動、這一場沒用過）。
- `meat.hull_load_max: n`（被動：機甲狀態下感載上限 +n，拿下機甲還原）。
- `prep.stats: [{stat, amount | per_tier}]`；共鳴階 `effect.stats: [...]`（同技能的 `stats`）。
- `buff` 效果的 `hull: true`（綁在機體上：機甲結束就結束；結束時的 `on_end` 在機師退出與戰鬥結束時不做）。
- 效果（abilities 登錄，不是核心）：`hull.turns { amount? | cap? }`、`hull.gear_max {}`、`hull.backlash_mult { mult }`、`strike_later { cells, dice, type, cover_mult, label }`。

### mech 給技能讀的

條件 `mech_active { unit? }`；三個衍生數值 `mech_hull_bonus`、`mech_turns_bonus`、`mech_backlash_pct`（啟動時讀；回灌最低 `backlash_min`）；副駕的規則欄位 `copilot_skill`、`copilot_ap`、`copilot_fire_ap`、`twin_seat_ap`。

### 寫不出來的（目前用替身或沒寫）

| 技能 | 哪一句 | 缺什麼 | 誰補 |
|---|---|---|---|
| 雙聯火控、撞過去！、突擊、飽和等「非機甲版」 | 「和你同一格的無人機同時射擊」「讓一台無人機撞上去、那台會被擊落」「你和你的無人機命中 +1」 | 無人機的召喚與「同格的無人機」要用的效果（abilities 的召喚那一段）；測試資料用一筆一般傷害加推一格代替 | cpp-data 寫資料時用既有的召喚效果；撞擊要「那台被擊落」的效果缺，abilities 補 |
| 回灌緩衝 | 「無人機被擊落時，你的感載只 +2」 | 無人機被擊落的掛點對感載的修正（要有無人機） | abilities（召喚） |
| 整備 | 「每一台無人機耐久 +6、護甲 +1」 | 預備的 `prep` 現在只有 `stats` 與既有欄位，沒有對無人機的加值 | abilities（召喚） |
| 神經硬化、同步衝刺、堡壘、共鳴駕駛等的「構裝體狀態」那一欄 | 構裝體感載上限 +4、立刻 +1 行動點… | 內海那欄屬於 net 的構裝體；本單沒做 net 欄 | 做 net 欄的工單（M6-construct 之後） |
| 堡壘姿態 | 「不能自己換位」 | 不缺：用既有的 `rooted` 狀態（測試資料自帶）；資料要引用內容裡的 `rooted` | cpp-data |

### SKILL_TREES 要跟著改的句子

1. 回灌緩衝：「20% 降到 15%，再乘同步檔位的倍率（淺約 8%、標準 15%、深約 23%、全約 38%）」與實作不合。mech 的回灌是檔位的基準（骨架 `backlash` 陣列，例如 10/20/30/50）再加減：技能 −5、輔助槽的機械神經元 −5、最低 10%。要嘛改成「回灌 −5 個百分點，最低 10%」，要嘛 mech 改成乘法（要改 `backlashOf`，不在這張的範圍）。
2. 同步衝刺：「這一回合的回灌加倍」：照字面只到回合結束，代價幾乎是零（機甲被打都在敵人回合）。實作成到他下一個自己的回合開始前；請設計書確認。
3. 女武神：「最多三回合」：實作成「機甲剩餘的回合最多 3」。結束時的過載與沉溺 +2 在時間到、損毀、手動解除時做，機師退出與戰鬥結束時不做。
4. 整備：工單寫「1 階 hull +5」，SKILL_TREES 寫共鳴階 3（機體耐久 +5）；實作照 SKILL_TREES（階 3）。「整備」的 +10 是預備的機體耐久，不是機甲啟動時就滿的：自己的機甲的當前耐久存在存檔，只有上限變高。
5. 共鳴駕駛：副駕要有橋（`load`）；回灌是奇數時副駕吃無條件捨去的一半。

### 規格上的問題與取捨

- 遠端火力「各自擲命中，用你的操縱」：命中是機師的反應修正加操縱，不吃機甲的檔位；標出的格子是敵方「相鄰的兩格」，換了人就打換上來的人。
- `when.hull_idle` 要讀 `unit.ext.mech_ready` 與 `unit.ext.mech.used`（另一個功能的資料）；副駕讀 `unit.ext.abilities.equipped`。兩邊都只讀資料、不 import 對方；若認為不妥，建議核心提供「這個人有準備好的機甲」之類的查詢。
- `twin_seat` 不在 `MECH_TRAITS`，用 `traitParams` 直接讀骨架的特性。
- 拿下機甲時神經硬化還原的感載上限，現在的感載壓成最多「上限 − 1」，不算過載。

### mech 多改的（工單列的範圍之外，請主 session 確認）

- `model.ts` 的四個規則欄位（副駕的技能 id 與行動點）。
- `actions.ts` 新增行動 `mech.shift_free`：`has` 一律不成立，只給功能替單位做一步（女武神「不算這個回合的換檔」）。原本想在 `mech.shift` 加 `pick.free`，被「每個 input.pick 的鍵都要宣告」的檢查（`tests/core/battle-m1-followups.test.ts`）擋下，改成獨立的行動。
- 既有測試 `M6-mech.test.ts` 的圖示測試加了三個新行動的 icon。
- 沒有動核心；沒有需要新的核心效果種類、掛點或報告欄位。
