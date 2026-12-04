# M7-vehicles（載具；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-feature（sonnet）。
- 目標：新功能 `vehicles`，把介面暫留的載具搬進引擎。範圍：
  - 擁有、買、二手、賣、選哪一台出門。
  - 養車費。
  - 叫進戰鬥。
  - 被打爛、拖車、修理（送修與自己修）。
  - 條件 `has_vehicle`、效果 `vehicle_grant`。
  - **自己開車不在這一張**（M7-plan 的可延後：M7-vehicles-drive）。
- 規格出處：
  - ITEMS 14.3（欄位、七款、價格公式、二手 ×0.65、浮空車）。
  - CRAFTING 15.6（養車費 40／100／300、沒付的那一週下一場掩體 −10、拖車 200、修理費目錄價 15%、修車廠一天、自己修半價兩天、機械 DC 10＋級 × 2）。
  - COMBAT_SYSTEM 9.2（叫車當掩體）。
  - DATA 7.6（`vh_yozakura_2` 的樣本）。
  - FIXER 第 4 節（帳單）。
  - DECISIONS 2026-12-04 第一批第 12 條。
  - dev/adr/0024 D8（掛點）。
  - 介面現在的暫留：`ui/src/data/vehicles.ts`、`ui/src/dialogs/GarageDialog.vue`。只能讀，用來對照行為。
- 前置：**M6 甲二做完**；M7-gaps-core（它寫好本張的 pending 測試）；第 5 節 Q11 的裁決。
- 驗收測試：`engine/tests/pending/M7-vehicles.test.ts`，由 M7-gaps-core 寫好。開工時搬到 `engine/tests/features/M7-vehicles.test.ts`，必須全部通過。
- 可以改的路徑：
  - `engine/src/features/vehicles/**`（新）
  - `engine/src/features/summons/`（`index.ts`、`drones.ts`，加一個掛點的宣告與兩處讀寫）
  - `engine/src/features/mech/carry.ts`：**只改一行**，`has_vehicle` 的查詢加 `{ mech: true }`。
  - `engine/src/features/index.ts`：`FEATURES` 加一行，放在 `summons` 之後。
  - `engine/tests/features/M7-vehicles.test.ts`、`tests/features/M2-fix-bugs.test.ts`（B022 對照清單）、`dev/invariants.md`。
- 可以用的介面：
  - 掛點 `bill.collect`、`bill.settled`（照 M6-mech-garage 的整備費）、`game.new`、`save.loaded`。
  - 戰鬥的 `unit.ready`、`k.battle.onEnd`。
  - `rollCheck`；固定亂數 `state.rng.seed`。
  - 時間的變更、帳戶的錢：照 M6-mech-garage 的 `mech.buy` 與 `mech.repair` 怎麼扣錢、怎麼過時間。
  - 條件 `at_home`、`home_use`：home 註冊，有人註冊才問。
  - 規則表的寫法照 M6-plan 第 6 條。
- 不可以做的事：
  - 不改核心、不改 mech 除了上面那一行。
  - 不讀 summons、mech、home 的 `state.ext`。
  - 不做自己開車、臨檢沒收、偷車、「沒有編隊的人開車進副本」。
  - 不碰 `ui/`。
- 不變式：待甲二重編後分配。

## 新的格式與鍵

- **內容種類 `vehicle`**（DATA 7.6）。一個等級一筆，例：`vh_yozakura_2`、`vh_yozakura_3`。

  | 欄位 | 必填 | 型別與意思 |
  |---|---|---|
  | `id` | 是 | 前綴 `vh_` |
  | `name` | 是 | 文字 |
  | `class` | 是 | `motorcycle`、`car`、`hover` 三選一 |
  | `brand` | 是 | 牌子的 id，文字 |
  | `grade` | 是 | 1～3 |
  | `price` | 是 | 目錄價，正整數，資料直接寫（價格公式是寫資料的人用的） |
  | `seats` | 是 | 正整數 |
  | `cargo` | 是 | 0 以上的整數 |
  | `cover_hp` | 是 | 正整數 |
  | `summon_ap` | 是 | 1～3 |
  | `leg_time_min` | 是 | 正整數 |
  | `chase` | 是 | 整數 |
  | `traits` | 否 | 陣列，每一個是物件 |
  | `second_hand` | 否 | `true` 時修車廠也賣二手。**新欄位，暫定**：ITEMS 14.3 只有街車與二手轎車列了二手價 |

- **`traits` 認得的鍵**（其餘的照存、不解讀）：
  - `license_lock: true`：只有主角叫得動。
  - `mech_carry: true`：載得下一具摺起來的機甲。**新鍵，暫定**；騾子與雲梭用它。
  - `district_bonus`、`hidden_cargo`、`unregistered`、`flying`：只存，給之後的「自己開車」與臨檢用。
- **規則表 `vehicle_rule`**（`overridable`，id `default`）。程式裡寫一份 `DEFAULT_VEHICLE_RULE`：

  | 鍵 | 預設 | 出處 |
  |---|---|---|
  | `used_mult` | 0.65 | ITEMS 14.3 |
  | `used_round` | 10 | 二手價四捨五入到 10。3040 × 0.65 = 1976 → 1980，對上 ITEMS 的表 |
  | `sell_mult` | 0.5 | 賣回價 ＝ 二手價 × 0.5。**暫定，Q11** |
  | `upkeep` | `{ motorcycle: 40, car: 100, hover: 300 }` | CRAFTING 15.6 |
  | `unpaid_cover_cut` | 10 | CRAFTING 15.6 |
  | `tow` | 200 | CRAFTING 15.6 |
  | `repair_pct` | 0.15 | CRAFTING 15.6 |
  | `shop_days` | 1 | CRAFTING 15.6 |
  | `self_mult` | 0.5 | CRAFTING 15.6 |
  | `self_days` | 2 | CRAFTING 15.6 |
  | `self_dc` | `{ base: 10, per_grade: 2 }` | CRAFTING 15.6 |
  | `default_summon_ap` | 2 | COMBAT 9.2。資料沒寫 `summon_ap` 時用 |

- **設施種類多一個欄位 `vehicle_service: true`**：修車廠。可以買、賣、送修。資料慣例，照 M6 的 `mech_service`。
- **存檔 `state.ext.vehicles`**：

  ```ts
  {
    seq: number
    active?: string   // 出門帶哪一台的 uid；沒有就是第一台沒被打爛的
    owned: Array<{
      uid: string               // 'v' + seq
      id: string                // vehicle 的 id
      used: boolean             // 二手的
      since: number             // 取得的那一天
      wrecked?: true
      cut?: true                // 有一週沒付養車費：下一次叫來掩體耐久 −10，叫過就拿掉
      retry?: number            // 自己修失敗的那一天：當天不能再試
    }>
  }
  ```

  讀的時候夾值、丟掉壞的值。`id` 在現在的內容裡找不到時，留著但不能用：視圖標「這台車的資料不見了」，不叫、不收養車費。
- **報告**：`vehicle.buy`、`vehicle.sell`、`vehicle.pick`、`vehicle.repair`、`vehicle.wreck`。帳單一行 `vehicle_upkeep:<uid>`。
- **條件 `has_vehicle`**：`{ kind: 'has_vehicle', mech?: true, class?: string }`。成立的條件是：至少有一台沒被打爛、資料還在的車；寫了 `mech` 時要有 `mech_carry`；寫了 `class` 時要是那一類。`describe` 照這三種情況寫。
- **效果 `vehicle_grant`**：`{ op: 'vehicle_grant', id, used?: boolean, wrecked?: boolean }`，`ai: false`。給事件、任務、示意模式用。同一型號已經有一台時照樣給（多一台）。
- **summons 宣告的兩個掛點**。照 `features/transit/riders.ts` 的 `declare module` 寫法；vehicles 回答，兩邊不互相 import。

  ```ts
  'summons.vehicle': [{ state: GameState; actor: string; mode: string }, { id: string; name: string; hp: number; ap?: number } | void]
  'summons.vehicle_end': [{ state: GameState; actor: string; id: string; called: boolean; wrecked: boolean }, Change[] | void]
  ```

## 要做的

1. **內容與規則**：註冊 `vehicle`（驗證照上面的表）、`vehicle_rule`。在設施種類的驗證裡收 `vehicle_service`。如果設施種類的驗證不在 vehicles，就在 `contentWarnings` 提醒「`vehicle_service` 要是 true」，不要去改別的功能。
2. **買**：`vehicle.buy { id, used }`。
   - 要站在 `vehicle_service` 的設施上。不在時，原因是「要在修車廠。」
   - 錢：`used` 時是 `round(price × used_mult / used_round) × used_round`；`used` 要那一筆有 `second_hand`。
   - 帳戶不夠時，原因是「帳戶不夠：要 C$N。」
   - 同一型號已經有一台時，原因是「你已經有一台了。」（照介面現在的行為，暫定）。
   - 寫進 `owned`；沒有 `active` 時設成這一台。
3. **賣**：`vehicle.sell { uid }`。
   - 要在修車廠。被打爛的不能賣，原因是「先修好才能賣。」（暫定）。
   - 錢是二手價 × `sell_mult`。賣掉的若是 `active`，就清掉 `active`。
4. **選哪一台出門**：`vehicle.pick { uid }`。不花時間。
5. **養車費**：
   - `bill.collect`：每一台沒被打爛、資料還在的車各一行，金額照 `upkeep[class]`，標題是「<車名>養車費」。取得那一週與下一個週一不收，之後才收（照 M6-mech-garage 整備費的寫法，暫定）。
   - `bill.settled`：沒付的那一台設 `cut`。
6. **叫進戰鬥**：
   - summons 在 `unit.ready`（我方、有角色的單位）問 `summons.vehicle`，把回答寫進自己的 `unit.ext.summons.vehicle = { id, name, hp: [hp, hp], ap }`。
   - summons 的 `vehicle.call`：`cost` 改成 `ap ?? 2`；叫進來的時候，把格子記在自己的單位資料上，第 8 點要用。
   - vehicles 的回答規則：
     - `mode` 不是現實的戰鬥 → 不回答。
     - 出門的那一台被打爛了，或資料不見了 → 不回答。
     - 只對「開車的人」回答。開車的人是主角（暫定）；`license_lock` 的車也只有主角。
     - `hp` ＝ `cover_hp`，有 `cut` 時再扣 `unpaid_cover_cut`，最少 1。
     - `ap` ＝ `summon_ap`。
   - 這一張不決定誰能叫：summons 現在只看有沒有 `ext.summons.vehicle`。如果發現「編隊」的門檻沒有任何地方在擋，寫進回報，不要自己加。
7. **mech 放上車**：`mech/carry.ts` 的 `has_vehicle` 查詢改成 `{ kind: 'has_vehicle', mech: true }`。只改這一行。
8. **戰後**：
   - summons 用 `k.battle.onEnd` 問 `summons.vehicle_end`：
     - `called`：這一場叫了。
     - `wrecked`：叫進來的那一格，結束時遮蔽是 0 級，或耐久是 0。
   - summons 把回答的變更放進自己的 `BattleEndExtra`。
   - vehicles 的回答：
     - `called` 時拿掉 `cut`。
     - `wrecked` 時設 `wrecked`，並補一份 `vehicle.wreck` 的報告：「<車名>被打爛了，開不走，要拖回修車廠。」
     - 只被打掉一部分的，不必處理（戰後自己回滿）。
9. **修理**：`vehicle.repair { uid, self }`，只修被打爛的車。
   - 送修：要在修車廠。錢 ＝ 拖車 ＋ 目錄價 × `repair_pct`，四捨五入。花 `shop_days` 天。做完拿掉 `wrecked`。
   - 自己修：要在自己的車庫（條件 `home_use { use: 'garage' }`；沒有人註冊這個條件時，原因是「要有自己的車庫。」）。
     - 錢 ＝ 拖車 ＋ 目錄價 × `repair_pct` × `self_mult`。花 `self_days` 天。
     - 機械檢定，DC ＝ `base + per_grade × grade`，用 `rollCheck` 與固定亂數。
     - 失敗：只扣拖車費，時間照花，車還是壞的，記 `retry`，當天不能再試（暫定，照介面現在的行為）。
   - 預覽：`vehicleRepairQuote(k, state, uid)` 回兩欄（送修、自己修），每一欄有錢、天數、DC 與成功率（只有自己修有），以及灰掉的原因。
10. **視圖**：
    - `vehiclesView(k, state)` 回三樣東西：
      - `catalog`：站在修車廠時列，否則是空的。每一筆有 `id`、`name`、`class`、`brand`、`grade`、`price`、`usedPrice`、`seats`、`cargo`、`cover_hp`、`summon_ap`、`leg_time_min`、`chase`、`upkeep`、`traits`，以及「買」與「買二手」各自的灰掉原因。
      - `owned`：每一台有 `uid`、名字、等級、二手、被打爛、`cut`、能不能載機甲、賣回價與灰掉原因、修理的估價。
      - `active`。
    - 畫面要的文字（特性的說明）不在引擎。介面照 `traits` 自己寫字，但不能自己算錢。

## 驗收條件（`engine/tests/features/M7-vehicles.test.ts`，測試自帶七款的假資料與一個修車廠）

- 價格：新車照 `price`；二手照 ×0.65、四捨五入到 10（街車 1,980、二手轎車 7,800）；沒有 `second_hand` 的不能買二手；賣回價。
- 不在修車廠、錢不夠、同型號已經有一台：各自的原因句。
- 養車費：取得那一週與下一個週一不收、之後收；機車、汽車、浮空車各 40、100、300；沒付 → 下一場叫來掩體耐久 −10，叫過一次就恢復。
- 叫車：
  - `summon_ap` 是 1 的機車花 1 點。
  - 掩體耐久照 `cover_hp`。
  - 被打爛的不能叫。
  - `license_lock` 的車，夥伴叫不了。
  - 沒有 vehicles 這個功能時，`vehicle.call` 照舊沒有（現在的行為）。
- 戰後：掩體歸零 → 車被打爛，有一份 `vehicle.wreck`；只被打掉一部分 → 沒事。
- 修理：
  - 送修：錢（拖車＋15%）、一天、修好。
  - 自己修成功：半價、兩天。
  - 自己修失敗：只扣拖車費，當天不能再試。
  - 同一個種子結果一樣。
  - 沒有 home 這個功能時，自己修灰掉。
- `has_vehicle`：有車、`{ mech: true }` 要 `mech_carry`、被打爛的不算。mech 的「放上車」在只有機車時灰掉，有騾子時可以。
- `vehicle_grant`：事件給一台被打爛的街車（示意模式要用）。
- 讀檔：`id` 不見的車不會崩，不收養車費，也不能叫。
- 拿掉 vehicles 這個功能：mech 的「放上車」沒有這一項（現在的行為），其餘照常。
- `npx tsc --noEmit` 0 錯；M1 summons、M6-mech-own、M6-mech-garage 的測試全部通過。

## 完成時回報

- 改了哪些檔、測試的結果。
- summons 改了哪幾行。
- 「編隊」的門檻在哪裡擋（或沒有擋）。
- 賣回價、同型號一台、自己修失敗這三條暫定的讀法。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的。DATA 7.6 要補 `second_hand`、`mech_carry`、`vehicle_rule`、`vehicle_service`。
