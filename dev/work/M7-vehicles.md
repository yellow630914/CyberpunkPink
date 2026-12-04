# M7-vehicles（載具；寫的人 cpp-architect，2026-12-04；同日依使用者 Q11 與第二批裁決改寫兩次）

- 交給：cpp-feature（sonnet）。
- 目標：新功能 `vehicles`，把介面暫留的載具搬進引擎。照使用者 2026-12-04 的兩次裁決，載具做這五件事：
  1. **快速旅行**（Q11）：開自己的車到城裡的一個街區。每台車一個參數 `trip_min` 決定一趟幾分鐘。
  2. **後車廂**（Q11）：臨時的倉庫，可以放東西、拿東西。
  3. **叫進戰鬥當掩體**（第二批第 1 條，**保留**）：機師招牌「編隊」那一句（SKILL_TREES 機師的編隊：2 行動點、每場一次、耐久照車），野薔薇的「橫車」也用到。summons 已經有 `vehicle.call`，本張讓它叫得到玩家自己的車。
  4. **會被打爛、要修**（第二批第 1 條；**打爛之後怎麼辦是暫定**，plan 第 5 節 Q29 等使用者確認）：叫進來的掩體被打成暴露，這台車就打爛了；打爛的車不能開、叫不來，到修車廠付錢修好。
  5. **改裝**（第二批第 2 條，**保留但簡化**）：像詞綴，每台最多 3 個，改速度、後車廂、掩體耐久。野薔薇的「載具改裝折扣」套在這裡。
  - 預設**隨時叫得到自己的車**：沒有停車位置、沒有叫車的費用、沒有拖車。
  - **沒有「買二手」這個動作**：二手車店只是另一家車店，賣的是比較弱、比較便宜、或改裝過的同款（資料各寫一筆，各寫自己的價）。
- 規格出處：
  - DECISIONS 2026-12-04「M7 開工前的裁決」Q11 與「M7 第二批裁決」第 1、2 條（**以它們為準**；設計書還沒改，由 M7-docs B 段改）。
  - ITEMS 14.3（型號、牌子、價格、掩體耐久的基準；欄位只取還用得到的）。
  - SKILL_TREES 機師的「編隊」、COMBAT_SYSTEM 9.2（叫車：2 行動點、每場一次）、9.3（機甲放在載具上）。
  - DISTRICTS 1.2.1（「自己的車」那一列、城市地圖直接過去、存檔規則可以關掉快速移動）。
  - SITES 薔薇驛（加油站、修車廠、載具改裝）；`engine/data/rules/facility_types.json` 的 `gas_garage`（加油站與修車廠）。
  - QUESTS「走一趟」與 STORY_QUESTS 野薔薇「一家人」（載具改裝折扣）。
  - DOWNTIME 7.7 與 `features/home/stash.ts`（儲物「以種算」的寫法；只讀，不 import）。
  - `features/transit/trip.ts` 的 `taxi`、`taxiArrival`、`taxiBlock`、`taxiQuote`（出發與抵達兩份報告、觸發點、`move` 效果；只讀，不 import）。
  - `features/transit/riders.ts`（`declare module` 補掛點的寫法）、`features/mech/loadout.ts` 的 `installLoadout`（`unit.ready` 與 `k.battle.onEnd` 的寫法）。
  - dev/adr/0024 D8（改寫過）。
  - 介面現在的暫留：`ui/src/data/vehicles.ts`、`ui/src/dialogs/GarageDialog.vue`。只能讀，用來對照型號與文字。
- 前置：**M6 甲二做完**；M7-gaps-core（它補核心的 `BattleCover.tag`，並照本張的驗收條件寫好 pending 測試）。
- 驗收測試：`engine/tests/pending/M7-vehicles.test.ts`，由 M7-gaps-core 寫好。開工時搬到 `engine/tests/features/M7-vehicles.test.ts`，必須全部通過。
- 可以改的路徑：
  - `engine/src/features/vehicles/**`（新）
  - `engine/src/features/summons/vehicle.ts`（新）、`engine/src/features/summons/index.ts`、`engine/src/features/summons/drones.ts`：**只改叫車的部分**（見「要做的」第 9 項）。
  - `engine/src/features/index.ts`：`FEATURES` 加一行，放在 `world`、`home`、`transit`、`summons` 之後。
  - `engine/tests/features/M7-vehicles.test.ts`、`tests/features/M2-fix-bugs.test.ts`（B022 對照清單）、`dev/invariants.md`。
- 可以用的介面：
  - 內容的讀取：`block`、`district`（world 登記的種類；照 transit 的 `blockInfo`、`districtInfo` 那樣讀名字與所屬的區）。
  - 效果 `move { block }`（world 註冊；用 `k.effects.resolve`）。
  - 條件 `at_facility { types, open }`（world 註冊；用 `k.conditions.test` 問「站在哪一家車店、是不是修車廠」）。
  - 條件 `ability { id, who }`（有人註冊才問；沒有人註冊時當作學會了，照 mech 的 `hasFormation`）。
  - 帳戶的錢：變更 `{ op: 'cred', delta }`；時間：`{ op: 'time', minutes }`。
  - 背包：`state.inventory`，核心的 `addItem`、`removeItem`、`findByUid`（`core/state/inventory.ts`）。
  - 存檔規則 `state.rules.fastTravel`。
  - 戰鬥：`k.battle.on('unit.ready', …)`、`k.battle.onEnd(…)`、`run.raiseCover(side, slot, levels, max, tag)`（第五個參數 M7-gaps-core 加）。
  - 室內：`indoorHere(k, state)`（M7-gaps-core 加；浮空車只有室外叫得進來，見文末「匯出與視圖的形狀」）。
  - 活動的白名單：活動進行中，`commit:vehicle.` 本來就被擋；本功能**不放行任何活動**。
  - 規則表的寫法照 M6-plan 第 6 條。
- 不可以做的事：
  - 不改 mech、transit、world、home 的任何檔；summons 只改叫車的部分。
  - vehicles 不 import summons，summons 不 import vehicles：兩邊只透過第 9 項的兩個掛點接起來。
  - 不讀 world、home、transit、mech 的 `state.ext`；不讀戰鬥單位上 summons 的 `ext` 與 `uses`。
  - 不做：養車費、拖車、自己修、授權鎖、追逐、臨檢沒收、偷車、出城、沒有編隊的人「開打時停在第 4 格」（見「拿掉的」）。
  - 不碰 `ui/`。
- 不變式：待甲二重編後分配。

## 留下的與拿掉的

| 項目 | 留不留 | 理由 |
|---|---|---|
| 擁有、買、賣 | 留 | 要有車才能用其他幾件事。賣是唯一把錢拿回來的路 |
| 可以有好幾台、選一台開（`active`） | 留 | 不同的車速度、後車廂、掩體不同；限一台的話換車要先賣，後車廂的東西也要搬，反而麻煩 |
| **快速旅行**（`vehicle.drive`） | 留 | Q11 ① |
| **後車廂**（`vehicle.stash`） | 留 | Q11 ② |
| **叫進戰鬥當掩體**（`cover_hp`） | 留 | 第二批第 1 條。行動點照編隊固定 2，不另外存 |
| **被打爛、付錢修**（`wrecked`、`vehicle.repair`） | 留，**暫定** | 第二批第 1 條：車要能被打爛。處理取最小的一版（見第 7 項），Q29 等使用者確認 |
| **改裝**（`vehicle_mod`、`vehicle.mod`） | 留，簡化 | 第二批第 2 條：詞綴式，每台最多 3 個 |
| 效果 `vehicle_grant` | 留 | 事件、任務、示意模式要能給一台車；很便宜 |
| 條件 `vehicle_owned` | 留 | 事件與任務要能寫「有車才能去」；很便宜 |
| 條件 `has_vehicle`（機甲放上車） | **留** | 叫車回來了，COMBAT 9.3「放在載具上，叫車的那一場機甲跟著到」就接得上；mech 已經在等這個條件，本功能只要註冊。見第 8 項 |
| `traits` | 只存 | 給畫面寫特性的說明；之後臨檢、暗格接得上。引擎不解讀 |
| `seats` | 只存 | 畫面顯示用；沒有乘客的規則 |
| 買二手 | 拿掉 | Q11：二手車店是另一家店，賣另外幾筆資料 |
| 叫車的費用、拖車 | 拿掉 | Q11：隨時叫得到 |
| 每台車自己的叫車行動點（`summon_ap`） | 拿掉 | 編隊寫死 2 行動點（第二批第 1 條「照舊」）。ITEMS 14.3 機車寫 1，M7-docs 改 |
| 養車費 | 拿掉 | Q11；第二批沒有改回來。車的代價是買價、改裝、修理 |
| 拖車、自己修、修理的檢定與天數 | 拿掉 | 只留「到修車廠付錢修好」一條路（第 7 項） |
| 授權鎖 | 拿掉 | 只管「誰叫得動」與「修理回原廠」，兩件事都簡化掉了 |
| 一段路、追逐（`leg_time_min`、`chase`） | 拿掉 | 沒有逐段開車與追逐；換成一趟的 `trip_min` |
| 沒有編隊的人「開打時停在第 4 格」 | 拿掉（之後） | ITEMS 14.3 的那一句要另外的開打流程；本張只接編隊的叫車。M7-docs 標「之後」 |
| 臨檢沒收、偷車、出城（改裝車開得出城） | 拿掉 | 原本就不在 M7；設計書標「之後」 |

## 新的格式與鍵

- **內容種類 `vehicle`**（DATA 7.6，M7-docs 改寫）。一個型號一筆；同一款的二手、改裝版是另一筆。

  | 欄位 | 必填 | 型別與意思 |
  |---|---|---|
  | `id` | 是 | 前綴 `vh_` |
  | `name` | 是 | 文字 |
  | `class` | 是 | `motorcycle`、`car`、`hover` 三選一 |
  | `brand` | 是 | 牌子的 id，文字 |
  | `grade` | 是 | 1～3 |
  | `price` | 是 | 買價，正整數（資料直接寫，ITEMS 14.3 的公式是寫資料的人用的） |
  | `trip_min` | 是 | 城裡一趟幾分鐘，1～240 的整數。**暫定**的值：ITEMS 14.3 的「一段路」× 2（M7-data-rules 寫） |
  | `cargo` | 是 | 後車廂能放幾種，0～40 的整數（**以種算**，照家裡的儲物：物品 id 加實例資料不同就算不同種，數量不限） |
  | `cover_hp` | 是 | 叫進戰鬥時那一格掩體的耐久，1～200 的整數（ITEMS 14.3「掩體耐久」那一欄；一般轎車 45） |
  | `mech_carry` | 否 | 布林，載不載得下一具摺起來的機甲。沒寫時：機車 `false`，汽車與浮空車 `true` |
  | `seats` | 否 | 正整數，只顯示 |
  | `traits` | 否 | 陣列，每一個是物件；只存 |

  - 舊的欄位（`summon_ap`、`leg_time_min`、`chase`）出現時不算錯；`contentWarnings` 提醒一次「<欄位> 不用了」（`summon_ap` 那句多寫「叫車一律 2 行動點」）。

- **內容種類 `vehicle_mod`**（改裝；新，**暫定**）。一筆是一種詞綴：

  | 欄位 | 必填 | 意思 |
  |---|---|---|
  | `id` | 是 | 前綴 `vm_` |
  | `name` | 是 | 文字 |
  | `price` | 是 | 裝一次的價，正整數 |
  | `effect` | 是 | 物件，至少一個鍵：`trip_mult`（0.5～1，乘在 `trip_min` 上：開得快）、`cargo_add`（1～20 的整數：後車廂多幾種）、`cover_add`（1～60 的整數：掩體耐久多幾點）。其他鍵 `contentWarnings` 提醒、不算錯 |
  | `classes` | 否 | 裝得上哪幾類（`motorcycle`、`car`、`hover`）；沒寫是全部 |
  | `desc` | 否 | 一句說明，畫面用 |

- **內容種類 `vehicle_shop`**（車店；新，暫定）。一筆對到一種設施：

  | 欄位 | 必填 | 意思 |
  |---|---|---|
  | `id` | 是 | 設施種類的 id（例：`gas_garage`、之後的二手車行）。站在這種設施上就是在這家店 |
  | `sells` | 否 | 這家賣哪幾筆 `vehicle` 的 id |
  | `mods` | 否 | 這家裝哪幾種 `vehicle_mod` 的 id（例：薔薇驛的載具改裝） |

  - `sells` 與 `mods` 至少要有一個不是空的。`checkRefs` 檢查都找得到。
  - 二手車店就是另一筆 `vehicle_shop`，`sells` 列它自己那幾筆比較便宜的型號。
- **規則表 `vehicle_rule`**（`overridable`，id `default`）。程式裡寫一份 `DEFAULT_VEHICLE_RULE`：

  | 鍵 | 預設 | 出處 |
  |---|---|---|
  | `sell_mult` | 0.325 | 賣回價 ＝ 買價 × 0.325（＝ 舊建議的 ×0.65×0.5），**暫定** |
  | `sell_round` | 10 | 賣回價、修理費、改裝費都四捨五入到 10 |
  | `district_mult` | `{}` | 目的地所在的區的倍率（例：鏽帶 `{ rustbelt: 2 }`）；沒寫的區是 1。**暫定**，預設空 |
  | `no_drive` | `{ motorcycle: [], car: [], hover: [] }` | 每一類去不了的區的 id（例：浮空車不進舊港與鏽帶深處）。資料寫，預設空 |
  | `call_ability` | `'sk_pilot_formation'` | 叫得來車要學會的技能（編隊；和 `mech_rule.formation` 同一個） |
  | `repair_at` | `['gas_garage']` | 哪幾種設施修得了車（加油站與修車廠）。**暫定** |
  | `repair_mult` | 0.15 | 修理費 ＝ 買價 × 0.15（舊 CRAFTING 15.6 的修理費）。**暫定** |
  | `mod_slots` | 3 | 每台最多幾個改裝（第二批第 2 條） |
  | `mod_discounts` | `[]` | 改裝的折扣：`Array<{ when: Condition; mult: number }>`，照順序第一條成立的算數（`mult` 0.1～1）。野薔薇的那一條由 M7-data-rules 寫（`mult` **暫定** 0.8；`when` 照「走一趟」結局實際留下的記號） |

- **存檔 `state.ext.vehicles`**：

  ```ts
  {
    seq: number
    active?: string   // 現在開哪一台的 uid；沒有就是第一台資料還在的
    owned: Array<{
      uid: string        // 'v' + seq
      id: string         // vehicle 的 id
      since: number      // 取得的那一天
      cargo: ItemStack[] // 後車廂
      mods: string[]     // 裝了哪幾個 vehicle_mod 的 id，最多 mod_slots 個、不重複
      wrecked?: true     // 打爛了，還沒修
    }>
  }
  ```

  讀的時候夾值、丟掉壞的值（`mods` 不是陣列當空的、重複的去掉、超過上限的截掉；`wrecked` 不是 `true` 就拿掉）。`id` 在現在的內容裡找不到時，留著：視圖標「這台車的資料不見了」，不能開、不能賣、叫不來，**後車廂照樣能拿東西出來**。`mods` 裡找不到的改裝留著、不算效果，可以拆掉。
- **變更**：本功能自己的變更 op 照 home 的寫法登記；其中 `vehicle.wreck { uid }`（標成打爛）要給戰後的報告用，名字固定。
- **報告**：
  - `vehicle.buy`、`vehicle.sell`、`vehicle.pick`、`vehicle.repair`、`vehicle.mod`。
  - `vehicle.drive`：出發與抵達各一份（照 transit 的 `taxi`）。
  - `vehicle.stash`：`kind: 'system'`，摘要一句（照 home 的 `home.stash`）。
  - 打爛：不是一份報告，是戰鬥結束報告裡的一行與一筆 `vehicle.wreck`（第 9 項）。
- **觸發點 `vehicle_drive`**：`where` 有 `phase`（`depart` 或 `arrive`）、`class`、`district`、`block`。照 `transit_taxi` 的寫法與登記方式。現在沒有事件掛在上面，留給之後的臨檢與路上的事。
- **條件 `vehicle_owned`**：`{ kind: 'vehicle_owned', class?: string }`。成立：至少有一台資料還在的車（打爛的也算）；寫了 `class` 時要有那一類的。`describe` 照兩種情況寫。
- **條件 `has_vehicle`**：`{ kind: 'has_vehicle' }`，沒有參數。成立：現在開的那一台資料還在、沒打爛、`mech_carry` 成立。mech 的「放上車」問的就是它（`features/mech/carry.ts` 的 `hasVehicle`）。`describe`：「有一台載得下機甲的車」。
- **效果 `vehicle_grant`**：`{ kind: 'vehicle_grant', id }`，`ai: false`。給事件、任務、示意模式用；同一型號已經有一台時照樣給（多一台，`mods` 空、沒打爛）。

## 要做的

1. **內容與規則**：註冊 `vehicle`、`vehicle_mod`、`vehicle_shop`、`vehicle_rule`，驗證照上面的表。
2. **算出來的數字**（一個函式 `specOf(k, owned)`，畫面、開車、叫車都用它，不各算各的）：
   - `trip`：`trip_min` × 每個改裝的 `trip_mult` 相乘（沒有就是 1）。
   - `cargo`：`cargo` ＋ 每個改裝的 `cargo_add`，最多 60。
   - `cover`：`cover_hp` ＋ 每個改裝的 `cover_add`，最多 200。
   - 只算資料找得到、而且 `classes` 符合這台車的改裝。
3. **在哪一家店**：`shopHere(k, state)` 逐筆 `vehicle_shop` 問 `at_facility { types: [<id>], open: true }`，回第一家成立的；沒有人註冊 `at_facility` 時一律不在店裡。`repairHere(k, state)` 同樣問 `repair_at` 裡的設施種類。
4. **買**：`vehicle.buy { id }`。
   - 不在店裡：「要在車店。」這家不賣：「這家店不賣<車名>。」
   - 帳戶不夠：「帳戶不夠：要 C$N。」
   - 扣 `price`，寫進 `owned`（`cargo` 與 `mods` 是空的）；沒有 `active` 時設成這一台。
5. **賣**：`vehicle.sell { uid }`。
   - 要在任何一家車店：「要在車店。」
   - 後車廂還有東西：「後車廂還有東西，先拿出來。」
   - 資料不見的：「這台車的資料不見了，賣不掉。」
   - 錢 ＝ `round(price × sell_mult / sell_round) × sell_round`；**打爛的再扣掉修理費**（第 7 項的算法），最少 0。改裝不算錢。賣掉的若是 `active`，就清掉 `active`。
6. **選一台開**：`vehicle.pick { uid }`。不花時間。資料不見的不能選；打爛的**可以**選（選了也開不了，畫面看得到原因）。
7. **打爛與修理**（**暫定**；Q29）：
   - 掩體的耐久**不存檔**：每一場叫進來都是滿的。
   - 這一場叫進來的那一格掩體被打成暴露（第 9 項判斷），這台車標成 `wrecked`。
   - 打爛的車：不能快速旅行、叫不進戰鬥（不回答 `summons.vehicle`）、`has_vehicle` 不成立、不能裝改裝；**後車廂照樣能放能拿**；可以選、可以賣（扣修理費）、可以拆改裝。
   - `vehicle.repair { uid }`：
     - 不在修車廠（`repairHere` 是 `null`）：「要在修車廠。」
     - 沒打爛：「<車名>沒有壞。」資料不見的：「這台車的資料不見了。」
     - 帳戶不夠：「帳戶不夠：要 C$N。」
     - 修理費 ＝ `round(price × repair_mult / sell_round) × sell_round`，最少 `sell_round`。扣錢、拿掉 `wrecked`，**不花時間**（暫定）。摘要「<車名>修好了。」
8. **`has_vehicle`**：照「新的格式與鍵」。機甲放在車上、這台車後來被賣掉或打爛，**本功能不管**（mech 的「卸下」不問 `has_vehicle`，照舊卸得下來；叫不來的那一場，mech 照舊灰掉「機甲在車上，要先叫車。」）。回報寫一句。
9. **叫進戰鬥**（改 summons 的叫車部分＋ vehicles 回答）：
   - summons 新檔 `features/summons/vehicle.ts`，用 `declare module '../../core'` 在 `HookMap` 補兩個掛點（照 `transit/riders.ts` 的寫法）：

     ```ts
     /** 問：這個人這一場叫得來哪一台車。第一個有效的回答算數；ref 是回答者自己認得的記號，原樣在 summons.vehicle_end 傳回去。hp 是掩體的耐久。 */
     'summons.vehicle': [{ state: GameState; actor: string }, { ref: string; name: string; hp: number } | void]
     /** 告訴：叫進來過的那一台車，這一場結束時打爛了沒有。回答 { changes?, lines? } 會接在戰鬥結束的報告上；ref 不是自己的就不回答。 */
     'summons.vehicle_end': [{ state: GameState; actor: string; ref: string; wrecked: boolean }, { changes?: Change[]; lines?: string[] } | void]
     ```

   - summons 在 `unit.ready`：我方、有 `actor`、單位上還沒有 `ext.summons.vehicle` 的人，問 `summons.vehicle`；有有效的回答（`ref`、`name` 是非空文字，`hp` 是 1～999 的整數）就寫 `ext.summons.vehicle = { name, hp: [0, hp], ref }`，**保留** `ext.summons` 上原本的其他鍵（無人機）。已經有 `ext.summons.vehicle` 的（測試、敵人自己帶的）不動。
   - `hp: [0, hp]` 的意思：打穿掩體直接變暴露（ITEMS 14.3「打爛了直接變成暴露」）。summons 的檢查改成「第一個數 ≥ 0、第二個數 > 0」；現在測試用的 `[30, 60]` 照舊成立。
   - `vehicle.call` 的 `run`：`run.raiseCover(u.side, slot, 2, hp, 'vehicle:' + u.id)`（第五個參數是 M7-gaps-core 加的 `tag`）。其餘（2 行動點、每場一次、只有現實、灰掉的原因）照舊。
   - summons 註冊 `k.battle.onEnd('summons', …)`：每個 `uses['vehicle.call']` 有值、`ext.summons.vehicle.ref` 有值的單位，`wrecked` ＝ `battle.cover[u.side]` 裡**找不到** `tag === 'vehicle:' + u.id` 而且 `level > 0` 的格子。對每一台問 `summons.vehicle_end`，把回答的 `changes`、`lines` 合起來回傳。
   - vehicles 回答 `summons.vehicle`：`actor` 是 `state.pc`、學會了 `call_ability`（`ability` 條件；沒有人註冊當作學會了）、現在開的那一台資料還在、沒打爛，才回答 `{ ref: uid, name, hp: specOf(...).cover }`。夥伴與名冊成員不回答（車是主角的）。
   - vehicles 回答 `summons.vehicle_end`：`ref` 是自己的某一台、`wrecked` 是 `true` 時回 `{ changes: [{ op: 'vehicle.wreck', uid }], lines: ['<車名>被打爛了，修好之前不能開，也叫不來。'] }`；其他情況不回答。
10. **快速旅行**：`vehicle.drive { block }`，回出發與抵達兩份報告草稿，照順序提交；另外匯出 `driveArrival(k, state, block)`（出發那一份提交之後，畫面照現在的狀態重做抵達那一份用）、`driveBlock`（只問不做）、`driveQuote`（幾分鐘、街區與區的名字）。
    - 灰掉的原因，照順序檢查，第一個成立的就回：
      1. `state.rules.fastTravel` 是 `false`：「存檔規則關掉了快速移動，不能開車過去。」
      2. 沒有車：「你沒有車。」
      3. 開的那一台資料不見了：「這台車的資料不見了。」
      4. 開的那一台打爛了：「<車名>被打爛了，要先修好。」
      5. 沒有這個街區：「沒有 <block> 這塊街區。」
      6. 已經在這個街區：「你已經在這裡了。」
      7. 目的地的區在 `no_drive[class]`：「<車名>到不了<區名>。」
      8. 沒有人註冊 `move`：「沒有地圖可以去。」
    - 活動進行中（戰鬥、場景、搭車、副本……）照活動的白名單擋，不另寫。網內或內海叫不到車：如果 `state.location` 有分現實與網內的欄位，加一條原因「在網內叫不到車。」；沒有就只靠白名單，回報寫一句。
    - 時間 ＝ `round(specOf(...).trip × (district_mult[目的地的區] ?? 1))`，最少 1。不付錢。
    - 出發：`{ op: 'time', minutes }`，摘要「你開著<車名>往<街區名>。」，觸發點 `vehicle_drive`（`phase: 'depart'`）。
    - 抵達：`move { block }` 的變更（`k.effects.resolve`），摘要「你到了<街區名>。」，觸發點 `vehicle_drive`（`phase: 'arrive'`）。
    - `driveTargets(k, state)`：所有街區照區分組，每一筆有 `block`、名字、區、分鐘數、灰掉的原因。給 CityDialog 用。
11. **後車廂**：`vehicle.stash { uid, put?: { item, stack?, qty }, take?: { key, qty } }`，一次只做一件。
    - 什麼時候能開：和快速旅行的第 1～4 條以外相同（活動的白名單、網內）。資料不見的車只能拿、不能放；**打爛的車照樣能放能拿**。
    - 放：從背包拿那一疊（指名了 `stack` 就那一疊；沒指名先拿沒有實例資料的），種數超過 `specOf(...).cargo`：「後車廂滿了（<n>／<上限> 種）。」數量不夠照實際有的放。穿在身上、拿在手上的不在背包，放不進去（不另寫原因）。
    - 拿：照種的鍵 `key`（物品 id 加實例資料，照 home 的 `kindKey`）拿回背包。
    - 錢不能放。
12. **改裝**：`vehicle.mod { uid, add?: string, remove?: string }`，一次只做一件。
    - 裝（`add`），照順序檢查：
      1. 不在店裡：「要在車店。」這家不裝：「這家店不做<改裝名>。」
      2. 資料不見的車：「這台車的資料不見了。」打爛的：「<車名>被打爛了，要先修好。」
      3. `classes` 不符：「<改裝名>裝不上<車名>。」已經裝了：「已經裝了<改裝名>。」
      4. 滿了：「改裝位滿了（<n>／<mod_slots>）。」
      5. 帳戶不夠：「帳戶不夠：要 C$N。」
      - 價 ＝ `round(price × 折扣 / sell_round) × sell_round`，最少 `sell_round`；折扣是 `mod_discounts` 第一條 `when` 成立的 `mult`，沒有就是 1。不花時間（暫定）。
    - 拆（`remove`）：在任何一家車店，免費、不退錢。拆掉 `cargo_add` 之後後車廂的種數超過新的上限：「後車廂放不下，先拿幾種出來。」資料找不到的改裝也拆得掉。
13. **視圖** `vehiclesView(k, state)`：
    - `shop`：站在車店時列這家賣的車與裝的改裝；不在店裡時是 `null`。
      - 車：`id`、`name`、`class`、`brand`、`grade`、`price`、`trip_min`、`cargo`、`cover_hp`、`mech_carry`、`seats`、`traits`、買的灰掉原因。
      - 改裝：`id`、`name`、`desc`、`effect`、`classes`、折扣後的價、有沒有打折。
    - `owned`：每一台有 `uid`、名字、類、級、算出來的 `trip`、`cargo` 的用量與上限、`cover`、`mech_carry`、資料不見了沒有、`wrecked`、修理費、`mods`（每一個的 id、名字、資料找不到沒有）、賣回價與灰掉原因（不在店裡時原因是「要在車店。」）、修理的灰掉原因、能不能再裝（`mods.length < mod_slots`）。
    - `active`。
    - `stashView(k, state, uid)`：後車廂裡每一種的 `key`、名字、數量。
    - 畫面要的文字（特性的說明）不在引擎；介面照 `traits` 自己寫字，但不能自己算錢、算分鐘、算耐久。

## 驗收條件（`engine/tests/features/M7-vehicles.test.ts`，測試自帶三筆假的載具（一筆機車、一筆轎車、一筆便宜的同款轎車）、兩筆改裝、三家店（新車店、二手車店、只做改裝的店）、一種修車廠的設施、兩個區三塊街區）

- 買：
  - 在賣這一筆的店裡，帳戶照 `price` 扣，`owned` 多一台，第一台自動成為 `active`。
  - 不在店裡、這家不賣、錢不夠：各自的原因句。
  - 同一型號可以買第二台。
  - 二手車店：另一家店賣另一筆比較便宜的型號，照那一筆的價。
- 賣：賣回價照 ×0.325、捨入到 10；打爛的再扣修理費、最少 0；後車廂有東西、不在店裡、資料不見：各自的原因句；賣掉 `active` 之後 `active` 清掉。
- 快速旅行：
  - 時間照 `trip_min`；目的地的區在 `district_mult` 時乘上去；裝了 `trip_mult` 0.5 的改裝時減半。
  - 抵達之後人在目的地的街區（`state.location.block`），兩份報告各有一個 `vehicle_drive` 觸發點。
  - 八個原因各一條（`fastTravel` 關掉、沒車、資料不見、打爛、沒有這塊、已經在這裡、`no_drive`、沒有 `move`）。
  - 戰鬥中提交 `vehicle.drive` 被活動的白名單擋下。
  - 不扣錢。
- 後車廂：
  - 放進去、拿出來，背包與後車廂的數量對得上；有實例資料的那一疊整疊原樣搬。
  - 種數到上限時再放新的一種被擋；同一種加數量不受限；裝了 `cargo_add` 的上限照加。
  - 資料不見的車：能拿、不能放。打爛的車：能放能拿。
- 叫進戰鬥（用 combat 與 summons 的現有測試工廠開一場現實的戰鬥）：
  - 主角學會編隊、有車：`vehicle.call` 出現，花 2 行動點；叫進來那一格是掩體，耐久 ＝ `cover_hp` ＋ `cover_add`。
  - 沒學會編隊、沒車、車打爛了、資料不見、夥伴：`vehicle.call` 不出現。
  - 掩體被打穿：直接變成暴露（不經過半掩體）。
  - 戰鬥結束：掩體被打成暴露的那一場，結束報告有「被打爛了」那一行，存檔的那一台 `wrecked: true`；沒被打穿的那一場沒有這一行、沒有變更。
  - 後排連同掩體往前補位之後，判斷照樣對（掩體跟著格子移動，`tag` 跟著走）。
  - 內海沒有 `vehicle.call`（M3 的測試照舊）。
  - 單位上已經有 `ext.summons.vehicle`（M1 的測試的寫法）時照舊用它，不問掛點；`ext.summons.drones` 不被蓋掉。
- 修理：在修車廠付 `price × 0.15`（捨入到 10）之後 `wrecked` 拿掉、又開得了、叫得來；不在修車廠、沒壞、錢不夠、資料不見：各自的原因句。
- 改裝：
  - 在做這種改裝的店裡裝上，扣錢，`mods` 多一個；`specOf` 的三個數字照加。
  - 五類原因各一條（不在店裡或這家不做、資料不見或打爛、裝不上或已經裝了、滿了、錢不夠）；第 4 個被擋。
  - `mod_discounts` 的條件成立時照 `mult` 打折；不成立時原價。
  - 拆：免費；拆掉 `cargo_add` 會放不下時被擋；資料不見的改裝拆得掉。
- `vehicle_owned`：沒車不成立；有車成立（打爛的也算）；`class` 不符不成立；資料不見的車不算。
- `has_vehicle`：開的是轎車（沒寫 `mech_carry`）成立；開的是機車不成立；打爛之後不成立；mech 的「放上車」跟著出現與消失（`stowBlock` 回 `null` 或「沒有載具可以放。」）。
- `vehicle_grant`：事件給一台車，`owned` 多一台。
- 讀檔：`id` 不見的車不會崩，不能開、不能賣、叫不來，後車廂能拿。壞掉的 `ext.vehicles`（不是物件、`owned` 不是陣列、`cargo` 有壞的疊、`mods` 重複或超過 3 個、`wrecked` 是 `'yes'`）讀得進來並被夾值。
- 舊欄位：資料寫了 `summon_ap` 照樣載入，`contentWarnings` 有一句提醒。
- 拿掉 vehicles 這個功能：其餘照常；summons 的 `vehicle.call` 照舊只看單位上的 `ext.summons.vehicle`。
- `npx tsc --noEmit` 0 錯；M1 summons（含 edge、whitebox）、M3 summons-net、M6-mech-own、M2 transit 的測試全部通過。

## 完成時回報

- 改了哪些檔、測試的結果；summons 改了哪幾行。
- 網內叫不到車用了哪個欄位判斷（或只靠白名單）。
- 觸發點 `vehicle_drive` 怎麼登記的；本功能的變更 op 叫什麼。
- 機甲放在車上、車被賣掉或打爛時的實際行為。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的（M7-docs B 段已經列了載具的部分，對照那張表補漏的）。

## 使用者第三批裁決（2026-12-04，docs/DECISIONS.md「M7 第三批裁決」）
- Q29 打爛照本工單的暫定版本；機甲放在打爛的車上啟動不了，照做。
- 沒有編隊能力的人：車不會自己進戰鬥（不做「開打時停在第 4 格」），只有主動呼叫（`vehicle.call`）才進場。有沒有編隊只影響叫不叫得出來，照 SKILL_TREES「編隊」。
- 浮空車只有室外的地圖叫得進來：**照做，不延後**（地圖要有室內／室外的判斷，若內容沒有欄位就在 special_map／地圖定義加選填 `indoor`，預設室外，寫進 DATA 缺口）。
- 野薔薇改裝折扣 ×0.8、`mech_carry` 預設（機車不行，汽車與浮空車可以）照暫定。

## 匯出與視圖的形狀（cpp-architect，2026-12-04，寫 pending 測試時補；測試照這些名字）
- 室內的判斷（第三批第 4 條）：核心已經補了 `SheetDef.indoor`、`SpecialMapEntry.indoor`（選填布林，圖的蓋掉地圖的，都沒寫是室外）與 `indoorHere(k, state)`、`isIndoor(map, sheet)`（`core/grid/walk.ts`，從 `../../core` 匯入）。vehicles 回答 `summons.vehicle` 時，現在開的是 `hover` 而且 `indoorHere(k, state)` 是 `true` 就不回答。掛點的參數不變（`{ state, actor }`；開打時人站的地方就是戰鬥的地方）。不改核心、不讀 world 的 `ext`。
- `features/vehicles/index.ts` 要匯出（名字以這裡為準）：
  ```ts
  export const vehiclesFeature: Feature
  export const DEFAULT_VEHICLE_RULE: VehicleRule
  export function readVehicles(state: GameState): VehicleStore            // 夾過值的（「新的格式與鍵」的存檔形狀）
  export function specOf(k: Kernel, owned: OwnedVehicle): { trip: number; cargo: number; cover: number }
  export function shopHere(k: Kernel, state: GameState): VehicleShopEntry | null   // vehicle_shop 那一筆
  export function repairHere(k: Kernel, state: GameState): string | null          // 設施種類的 id
  // 每個動作一對：xxxBlock 回原因句或 null；xxxDraft 回報告草稿，擋住時丟 ActionBlocked（原因同 xxxBlock）
  export function buyBlock / buyDraft(k, state, input: { id: string })
  export function sellBlock / sellDraft(k, state, input: { uid: string })
  export function pickBlock / pickDraft(k, state, input: { uid: string })
  export function repairBlock / repairDraft(k, state, input: { uid: string })
  export function modBlock / modDraft(k, state, input: { uid: string; add?: string; remove?: string })
  export function stashBlock / stashDraft(k, state, input: { uid: string; put?: { item: string; stack?: string; qty: number }; take?: { key: string; qty: number } })
  export function drive(k, state, block: string): ReportDraft[]          // [出發, 抵達]；擋住丟 ActionBlocked
  export function driveBlock(k, state, block: string): string | null
  export function driveArrival(k, state, block: string): ReportDraft
  export function driveQuote(k, state, block: string): { minutes: number; block: string; blockName: string; district: string; districtName: string } | null
  export function driveTargets(k, state): Array<{ district: string; name: string; blocks: Array<{ block: string; name: string; minutes: number; why: string | null }> }>
  export function vehiclesView(k, state): VehiclesView
  export function stashView(k, state, uid: string): Array<{ key: string; name: string; qty: number }> | null   // 沒有這一台是 null
  ```
- `VehiclesView`：
  ```ts
  {
    shop: null | {
      id: string   // vehicle_shop 的 id
      vehicles: Array<{ id; name; class; brand; grade; price; trip_min; cargo; cover_hp; mech_carry: boolean; seats?; traits?; why: string | null }>   // why：buyBlock 的原因
      mods: Array<{ id; name; desc?; effect; classes?; price: number; discounted: boolean }>   // price 是折扣後的
    }
    owned: Array<{
      uid; id; name: string   // 資料不見的 name 用 id
      class?; grade?; missing: boolean; wrecked: boolean
      trip: number | null; cargo: { used: number; max: number }; cover: number | null; mech_carry: boolean   // 資料不見：trip、cover 是 null，cargo.max 是 0，mech_carry 是 false
      mods: Array<{ id: string; name: string; missing: boolean }>   // 資料找不到的改裝 name 用 id
      sell: { price: number; why: string | null }     // price：賣回價（打爛的已扣修理費，最少 0）；why：sellBlock 的原因
      repair: { price: number; why: string | null }   // price：修理費；why：repairBlock 的原因（沒壞時是「<車名>沒有壞。」）
      canMod: boolean                                 // mods.length < mod_slots
    }>
    active: string | null
  }
  ```
- 帳戶不夠的「C$N」照核心的 `formatMoney`（千分位）。
- pending 測試的讀法與沒寫成測試的條件，見 `engine/tests/pending/M7-vehicles.test.ts` 檔頭。
