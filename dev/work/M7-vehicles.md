# M7-vehicles（載具；寫的人 cpp-architect，2026-12-04；同日依使用者 Q11 的裁決改寫）

- 交給：cpp-feature（sonnet）。
- 目標：新功能 `vehicles`，把介面暫留的載具搬進引擎。**使用者 2026-12-04 裁決（DECISIONS「M7 開工前的裁決」Q11）：載具整體簡化，只提供兩件事**：
  1. **快速旅行**：開自己的車到城裡的一個街區。每台車一個參數 `trip_min` 決定一趟幾分鐘。
  2. **後車廂**：臨時的倉庫，可以放東西、拿東西。
  - 預設**隨時叫得到自己的車**：沒有停車位置、沒有叫車、沒有拖車。
  - **沒有「買二手」這個動作**：二手車店只是另一家車店，賣的是比較弱、比較便宜、或改裝過的同款（資料各寫一筆，各寫自己的價）。
- 規格出處：
  - DECISIONS 2026-12-04「M7 開工前的裁決」Q11（**以它為準**；設計書還沒改，由 M7-docs B 段改）。
  - ITEMS 14.3（型號、牌子、價格的基準；欄位只取還用得到的）。
  - DISTRICTS 1.2.1（「自己的車」那一列、城市地圖直接過去、存檔規則可以關掉快速移動）。
  - DOWNTIME 7.7 與 `features/home/stash.ts`（儲物「以種算」的寫法；只讀，不 import）。
  - `features/transit/trip.ts` 的 `taxi`、`taxiArrival`、`taxiBlock`、`taxiQuote`（出發與抵達兩份報告、觸發點、`move` 效果；只讀，不 import）。
  - dev/adr/0024 D8（改寫過）。
  - 介面現在的暫留：`ui/src/data/vehicles.ts`、`ui/src/dialogs/GarageDialog.vue`。只能讀，用來對照型號與文字。
- 前置：**M6 甲二做完**；M7-gaps-core（它照本張的驗收條件寫好 pending 測試）。
- 驗收測試：`engine/tests/pending/M7-vehicles.test.ts`，由 M7-gaps-core 寫好。開工時搬到 `engine/tests/features/M7-vehicles.test.ts`，必須全部通過。
- 可以改的路徑：
  - `engine/src/features/vehicles/**`（新）
  - `engine/src/features/index.ts`：`FEATURES` 加一行，放在 `world`、`home`、`transit` 之後。
  - `engine/tests/features/M7-vehicles.test.ts`、`tests/features/M2-fix-bugs.test.ts`（B022 對照清單）、`dev/invariants.md`。
- 可以用的介面：
  - 內容的讀取：`block`、`district`（world 登記的種類；照 transit 的 `blockInfo`、`districtInfo` 那樣讀名字與所屬的區）。
  - 效果 `move { block }`（world 註冊；用 `k.effects.resolve`）。
  - 條件 `at_facility { type, open }`（world 註冊；用 `k.conditions.test` 問「站在哪一家車店」）。
  - 帳戶的錢：變更 `{ op: 'cred', delta }`；時間：`{ op: 'time', minutes }`。
  - 背包：`state.inventory`，核心的 `addItem`、`removeItem`、`findByUid`（`core/state/inventory.ts`）。
  - 存檔規則 `state.rules.fastTravel`。
  - 活動的白名單：活動進行中，`commit:vehicle.` 本來就被擋；本功能**不放行任何活動**。
  - 規則表的寫法照 M6-plan 第 6 條。
- 不可以做的事：
  - 不改 summons、mech、transit、world、home 的任何檔。
  - **不註冊條件 `has_vehicle`**：mech 的「放上車」靠它，有人註冊就會冒出來，可是機甲已經不能跟車進戰鬥（見「拿掉的」）。本功能的條件改叫 `vehicle_owned`。
  - 不讀 world、home、transit 的 `state.ext`。
  - 不做：養車費、被打爛、修理、拖車、叫進戰鬥、載機甲、授權鎖、追逐、臨檢沒收、偷車、出城（見「拿掉的」）。
  - 不碰 `ui/`。
- 不變式：待甲二重編後分配。

## 留下的與拿掉的

| 項目 | 留不留 | 理由 |
|---|---|---|
| 擁有、買、賣 | 留 | 要有車才能用那兩件事。賣是唯一把錢拿回來的路 |
| 可以有好幾台、選一台開（`active`） | 留 | 不同的車速度與後車廂不同；限一台的話換車要先賣，後車廂的東西也要搬，反而麻煩 |
| **快速旅行**（`vehicle.drive`） | 留 | 裁決 ① |
| **後車廂**（`vehicle.stash`） | 留 | 裁決 ② |
| 效果 `vehicle_grant` | 留 | 事件、任務、示意模式要能給一台車；很便宜 |
| 條件 `vehicle_owned` | 留 | 事件與任務要能寫「有車才能去」；很便宜。名字刻意不用 `has_vehicle`（見上） |
| `traits` | 只存 | 給畫面寫特性的說明；之後臨檢、暗格接得上。引擎不解讀 |
| `seats` | 只存 | 畫面顯示用；沒有乘客的規則 |
| 買二手 | 拿掉 | 裁決：二手車店是另一家店，賣另外幾筆資料 |
| 叫車、拖車 | 拿掉 | 裁決：隨時叫得到 |
| 叫進戰鬥當掩體（`summon_ap`、`cover_hp`） | 拿掉 | 裁決：只剩兩件事。summons 的 `vehicle.call` 照舊沒有人寫 `ext.summons.vehicle`，所以照舊不出現（現在的行為不變） |
| 養車費 | 拿掉 | 沒付的後果原本是「下一場掩體 −10」，掩體拿掉之後只剩一筆稅；車的代價就是買價 |
| 被打爛、送修、自己修 | 拿掉 | 車不進戰鬥，就不會被打爛 |
| 載機甲（`mech_carry`） | 拿掉 | 機甲跟車到戰場要靠叫車；後車廂放的是物品，機甲有自己的機庫。不註冊 `has_vehicle`，mech 的「放上車」照舊沒有 |
| 授權鎖 | 拿掉 | 只管「誰叫得動」與「修理回原廠」，兩件事都沒了 |
| 一段路、追逐（`leg_time_min`、`chase`） | 拿掉 | 沒有逐段開車與追逐；換成一趟的 `trip_min` |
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
  | `seats` | 否 | 正整數，只顯示 |
  | `traits` | 否 | 陣列，每一個是物件；只存 |

  - 舊的欄位（`cover_hp`、`summon_ap`、`leg_time_min`、`chase`）出現時不算錯；`contentWarnings` 提醒一次「載具不再進戰鬥，<欄位> 不用了」。

- **內容種類 `vehicle_shop`**（車店；新，暫定）。一筆對到一種設施：

  | 欄位 | 必填 | 意思 |
  |---|---|---|
  | `id` | 是 | 設施種類的 id（例：`gas_garage`、之後的二手車行）。站在這種設施上就是在這家店 |
  | `sells` | 是 | 這家賣哪幾筆 `vehicle` 的 id，至少一筆。`checkRefs` 檢查都找得到 |

  - 二手車店就是另一筆 `vehicle_shop`，`sells` 列它自己那幾筆比較便宜的型號。
- **規則表 `vehicle_rule`**（`overridable`，id `default`）。程式裡寫一份 `DEFAULT_VEHICLE_RULE`：

  | 鍵 | 預設 | 出處 |
  |---|---|---|
  | `sell_mult` | 0.325 | 賣回價 ＝ 買價 × 0.325（＝ 舊建議的 ×0.65×0.5），**暫定** |
  | `sell_round` | 10 | 賣回價四捨五入到 10 |
  | `district_mult` | `{}` | 目的地所在的區的倍率（例：鏽帶 `{ rustbelt: 2 }`）；沒寫的區是 1。**暫定**，預設空 |
  | `no_drive` | `{ motorcycle: [], car: [], hover: [] }` | 每一類去不了的區的 id（例：浮空車不進舊港與鏽帶深處）。資料寫，預設空 |

- **存檔 `state.ext.vehicles`**：

  ```ts
  {
    seq: number
    active?: string   // 現在開哪一台的 uid；沒有就是第一台資料還在的
    owned: Array<{
      uid: string       // 'v' + seq
      id: string        // vehicle 的 id
      since: number     // 取得的那一天
      cargo: ItemStack[] // 後車廂
    }>
  }
  ```

  讀的時候夾值、丟掉壞的值。`id` 在現在的內容裡找不到時，留著：視圖標「這台車的資料不見了」，不能開、不能賣，**後車廂照樣能拿東西出來**。
- **報告**：
  - `vehicle.buy`、`vehicle.sell`、`vehicle.pick`。
  - `vehicle.drive`：出發與抵達各一份（照 transit 的 `taxi`）。
  - `vehicle.stash`：`kind: 'system'`，摘要一句（照 home 的 `home.stash`）。
- **觸發點 `vehicle_drive`**：`where` 有 `phase`（`depart` 或 `arrive`）、`class`、`district`、`block`。照 `transit_taxi` 的寫法與登記方式。現在沒有事件掛在上面，留給之後的臨檢與路上的事。
- **條件 `vehicle_owned`**：`{ kind: 'vehicle_owned', class?: string }`。成立：至少有一台資料還在的車；寫了 `class` 時要有那一類的。`describe` 照兩種情況寫。
- **效果 `vehicle_grant`**：`{ kind: 'vehicle_grant', id }`，`ai: false`。給事件、任務、示意模式用；同一型號已經有一台時照樣給（多一台）。

## 要做的

1. **內容與規則**：註冊 `vehicle`、`vehicle_shop`、`vehicle_rule`，驗證照上面的表。
2. **在哪一家店**：`shopHere(k, state)` 逐筆 `vehicle_shop` 問 `at_facility { type: <id>, open: true }`，回第一家成立的；沒有人註冊 `at_facility` 時一律不在店裡。
3. **買**：`vehicle.buy { id }`。
   - 不在店裡：「要在車店。」這家不賣：「這家店不賣<車名>。」
   - 帳戶不夠：「帳戶不夠：要 C$N。」
   - 扣 `price`，寫進 `owned`（`cargo` 是空的）；沒有 `active` 時設成這一台。
4. **賣**：`vehicle.sell { uid }`。
   - 要在任何一家車店：「要在車店。」
   - 後車廂還有東西：「後車廂還有東西，先拿出來。」
   - 資料不見的：「這台車的資料不見了，賣不掉。」
   - 錢 ＝ `round(price × sell_mult / sell_round) × sell_round`。賣掉的若是 `active`，就清掉 `active`。
5. **選一台開**：`vehicle.pick { uid }`。不花時間。資料不見的不能選。
6. **快速旅行**：`vehicle.drive { block }`，回出發與抵達兩份報告草稿，照順序提交；另外匯出 `driveArrival(k, state, block)`（出發那一份提交之後，畫面照現在的狀態重做抵達那一份用）、`driveBlock`（只問不做）、`driveQuote`（幾分鐘、街區與區的名字）。
   - 灰掉的原因，照順序檢查，第一個成立的就回：
     1. `state.rules.fastTravel` 是 `false`：「存檔規則關掉了快速移動，不能開車過去。」
     2. 沒有車：「你沒有車。」
     3. 開的那一台資料不見了：「這台車的資料不見了。」
     4. 沒有這個街區：「沒有 <block> 這塊街區。」
     5. 已經在這個街區：「你已經在這裡了。」
     6. 目的地的區在 `no_drive[class]`：「<車名>到不了<區名>。」
     7. 沒有人註冊 `move`：「沒有地圖可以去。」
   - 活動進行中（戰鬥、場景、搭車、副本……）照活動的白名單擋，不另寫。網內或內海叫不到車：如果 `state.location` 有分現實與網內的欄位，加一條原因「在網內叫不到車。」；沒有就只靠白名單，回報寫一句。
   - 時間 ＝ `round(trip_min × (district_mult[目的地的區] ?? 1))`，最少 1。不付錢。
   - 出發：`{ op: 'time', minutes }`，摘要「你開著<車名>往<街區名>。」，觸發點 `vehicle_drive`（`phase: 'depart'`）。
   - 抵達：`move { block }` 的變更（`k.effects.resolve`），摘要「你到了<街區名>。」，觸發點 `vehicle_drive`（`phase: 'arrive'`）。
   - `driveTargets(k, state)`：所有街區照區分組，每一筆有 `block`、名字、區、分鐘數、灰掉的原因。給 CityDialog 用。
7. **後車廂**：`vehicle.stash { uid, put?: { item, stack?, qty }, take?: { key, qty } }`，一次只做一件。
   - 什麼時候能開：和快速旅行的第 1～3 條以外相同（活動的白名單、網內）。資料不見的車只能拿、不能放。
   - 放：從背包拿那一疊（指名了 `stack` 就那一疊；沒指名先拿沒有實例資料的），種數超過 `cargo`：「後車廂滿了（<n>／<cargo> 種）。」數量不夠照實際有的放。穿在身上、拿在手上的不在背包，放不進去（不另寫原因）。
   - 拿：照種的鍵 `key`（物品 id 加實例資料，照 home 的 `kindKey`）拿回背包。
   - 錢不能放。
8. **視圖** `vehiclesView(k, state)`：
   - `shop`：站在車店時列這家賣的，每一筆有 `id`、`name`、`class`、`brand`、`grade`、`price`、`trip_min`、`cargo`、`seats`、`traits`、買的灰掉原因；不在店裡時是 `null`。
   - `owned`：每一台有 `uid`、名字、類、級、`trip_min`、`cargo` 的用量與上限、資料不見了沒有、賣回價與灰掉原因（不在店裡時原因是「要在車店。」）。
   - `active`。
   - `stashView(k, state, uid)`：後車廂裡每一種的 `key`、名字、數量。
   - 畫面要的文字（特性的說明）不在引擎；介面照 `traits` 自己寫字，但不能自己算錢、算分鐘。

## 驗收條件（`engine/tests/features/M7-vehicles.test.ts`，測試自帶三筆假的載具、兩家車店、兩個區三塊街區）

- 買：
  - 在賣這一筆的店裡，帳戶照 `price` 扣，`owned` 多一台，第一台自動成為 `active`。
  - 不在店裡、這家不賣、錢不夠：各自的原因句。
  - 同一型號可以買第二台。
  - 二手車店：另一家店賣另一筆比較便宜的型號，照那一筆的價。
- 賣：賣回價照 ×0.325、捨入到 10；後車廂有東西、不在店裡、資料不見：各自的原因句；賣掉 `active` 之後 `active` 清掉。
- 快速旅行：
  - 時間照 `trip_min`；目的地的區在 `district_mult` 時乘上去。
  - 抵達之後人在目的地的街區（`state.location.block`），兩份報告各有一個 `vehicle_drive` 觸發點。
  - 七個原因各一條（`fastTravel` 關掉、沒車、資料不見、沒有這塊、已經在這裡、`no_drive`、沒有 `move`）。
  - 戰鬥中提交 `vehicle.drive` 被活動的白名單擋下。
  - 不扣錢。
- 後車廂：
  - 放進去、拿出來，背包與後車廂的數量對得上；有實例資料的那一疊整疊原樣搬。
  - 種數到上限時再放新的一種被擋；同一種加數量不受限。
  - 資料不見的車：能拿、不能放。
- `vehicle_owned`：沒車不成立；有車成立；`class` 不符不成立；資料不見的車不算。
- **沒有 `has_vehicle`**：裝了 vehicles 而且有車，mech 的「放上車」照舊不出現（`k.conditions.kinds()` 沒有 `has_vehicle`）。
- `vehicle_grant`：事件給一台車，`owned` 多一台。
- 讀檔：`id` 不見的車不會崩，不能開、不能賣，後車廂能拿。壞掉的 `ext.vehicles`（不是物件、`owned` 不是陣列、`cargo` 有壞的疊）讀得進來並被夾值。
- 舊欄位：資料寫了 `cover_hp` 照樣載入，`contentWarnings` 有一句提醒。
- 拿掉 vehicles 這個功能：其餘照常。
- `npx tsc --noEmit` 0 錯；M1 summons、M6-mech-own、M2 transit 的測試全部通過。

## 完成時回報

- 改了哪些檔、測試的結果。
- 網內叫不到車用了哪個欄位判斷（或只靠白名單）。
- 觸發點 `vehicle_drive` 怎麼登記的。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的（M7-docs B 段已經列了載具的部分，對照那張表補漏的）。
