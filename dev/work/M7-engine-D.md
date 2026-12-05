# M7-engine-D（零件 `fx`／`effects` 合併、無人機物品、`style_tag` 欄位、`item` 效果給零件；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末）
- 目標：轉換器已經寫進包的零件 `fx`、`effects`、`style_tag`，無人機物品，與任務報酬的零件，引擎都讀得到、生效。
- 來由：`dev/work/DOC-items-rewrite.md` 末尾 AG1、AG2（總指揮審定）；`dev/work/IMP-16-items-syntax.md` AI1、AI5；`dev/work/IMP-17-converters.md` AL4；`dev/work/AUDIT-quests.md` AUD-Q1（AJ1）。
- 收束（dev/project.md）：只做這四項，不擴玩法；寫不出來的用**近似**（見各節「近似」）。
- 規格出處：ITEMS 2.13 節（數值鍵與句型）、3.2 節（無人機設計圖）；COMBAT_SYSTEM 9.1 節（放出：從快取格放一台）；EQUIPMENT 4.1 節（快取格）；CORE_RULES 7.4 節（半顆骰 ＝ +2）；DATA 1.2、7.2、7.9、14.6 節；dev/adr/0019 第二節（被動效果）；新的 dev/adr/0039。
- 可以改的路徑：`engine/src/core/**`（只加）、`engine/src/features/{combat,gear,summons,deck,hack,quest}/**`（各改最小）、`engine/data/schemas/{part,item}.json`、`engine/tests/**`、`docs/gear/ITEMS.md`、`docs/systems/DATA.md`、`dev/**`、`docs/log/DECISIONS.md`。
- 不可以做的事：改 `ui/`、`tools/import/`；新的效果名（給零件仍是 `item`）；寫舊存檔的遷移；commit、stash、開 PR。
- 驗收測試：`engine/tests/features/M7-engine-D.test.ts`（不變式 2275～2284）。
- 只跑：這個測試檔、`tests/whitebox/combat-m1b.whitebox.test.ts`、`tests/features/M1b-ordnance.test.ts`、gear／summons／deck／hack／quest 相關的測試檔、`tests/data/schemas.test.ts`、`tests/core/layers.test.ts`、`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 零件的 `fx` 合進武器

### 1.1 鍵表在核心（`core/rules/fx.ts`，L4）

武器附帶效果的格式從 `features/combat/fx.ts` 搬到核心，因為零件（核心的內容種類）要寫它、核心的 `productOf` 要合併它。一個鍵一列：

| 鍵 | 格式 | 兩份合起來 |
|---|---|---|
| `hit`、`dice`、`pierce` | 整數 | 相加 |
| `cover_mult_min` | 0 以上的數字 | 相加 |
| `armor_mult` | 0 以上的數字 | 相乘（倍率） |
| `type` | 傷害類型 | 後面的為準（彈蓋武器、後面的零件蓋前面的） |
| `no_cover`、`silent` | 布林 | 有一份是 true 就是 true |
| `on_hit` | `{ op, ... }` 的陣列（戰鬥的效果） | 接起來 |
| `on_use` | `{ jam?: 'natural1', backfire?: { dice } }` | 卡彈有一份就算；炸膛骰數相加 |

- `WEAPON_FX_KEYS`：每一列 `{ check, merge }`，`merge` 是 `sum`、`mult`、`last`、`any`、`concat` 或一個函式。`mergeWeaponFx(a, b)`（一邊沒有就回傳另一邊本身）、`weaponFxProblems(fx, effectProblems?)`（訊息格式照舊：「不認得的欄位 X（可以寫：…）」「key：原因」「on_hit：…」）、`partsFx(parts)`（照順序合併）都照這張表走。
- **之後加鍵**（DD3 的生命百分比之類）：表裡加一列、`WeaponFx` 加一個欄位、`combat/fx.ts` 的 `applyFx` 加一行讀它。合併與格式檢查不用改。
- `combat/fx.ts` 照舊匯出 `Fx`、`mergeFx`、`fxProblems`（改成包核心的那一份），敵人的武器與特殊彈的讀法不變。

### 1.2 零件與成品

- `part.fx?`：一份武器的附帶效果。載入時查格式（沒有 `on_hit` 的效果名檢查）；`ready` 之後用戰鬥的效果登錄表查 `on_hit`（`part/<id>：fx：on_hit：…`）。
- `productOf(...).fx`：設計圖照零件的順序合併每一個零件的 `fx`（複製）；沒有零件寫就沒有這個鍵。
- 裝備（`gear/numbers.ts` 組武器）：`ext.fx` ＝ 成品的 `fx`。戰鬥的 `attack.before`／`attack.after` 已經讀 `ext.fx`（卡彈、炸膛、無聲、傷害類型、護甲倍率、命中後的效果），再加特殊彈的照舊合併。
- 護甲、義體的成品也算得出 `fx`，但只有武器讀（不新增玩法；問題 GD4）。

### 1.3 零件數值鍵：武器讀的三個（ITEMS 2.13 節的表）

| 鍵 | 讀法 | 近似 |
|---|---|---|
| `damage_dice` | 整數部分加到傷害骰（近距與遠距的骰都加）；小數部分 ×4 四捨五入加到固定傷害 | 半顆骰 ＝ 傷害 +2（CORE_RULES 7.4 節）；骰數加完最少 1 顆 |
| `accuracy` | 和 `hit` 一起加到命中 | ITEMS 2.13 的「命中」寫的是 `accuracy`，DATA 7.2 寫 `hit`，兩個都讀（問題 GD3） |
| `cover_mult` | 加到武器的遮蔽倍率 | 加完最少 0 |

`suppress_dc`、`recoil` 不在這張工單（問題 GD2）。

## 2. 零件的 `effects`：所有零件都讀

- 被動效果（來源 `gear`）多讀**攜帶格裡的武器**：設計圖的 `effects` 與每一個零件的 `effects`（label 是設計圖或零件的名字）。被別的功能佔掉的格（機甲摺起來背著）那一把不算；放在背包裡、不在攜帶格的不算。
- 原本就讀的：穿著的護甲與服裝（設計圖＋零件）、戴著的飾品、裝著的義體（來源 `cyberware`）。設計圖只有武器、護甲、義體三種，所以這樣「每一個零件」都讀到了。
- 格式檢查不變（`passiveContentProblems` 已經查零件的 `effects`）。

## 3. `part.json` 欄位表：`fx`、`style_tag`

- `fx`：物件（`widget: json`，寬鬆），說明寫有哪些鍵、合併的規則、只有武器讀。
- `style_tag`：不空的字串（LEWD_SYSTEM 第 2 節風格表的 id；`gear/look.ts` 讀、`gear/index.ts` 在 ready 查格式）；核心載入時也查（字串）。
- `effects` 的說明改成「所有零件都讀：裝在穿著的護甲與服裝、攜帶格的武器、裝著的義體上時生效」。
- 範例多兩筆：帶 `fx` 的槍管、帶 `style_tag` 的外皮。

## 4. 無人機：`item.drone`

```json
{ "id": "drn_little_bee_200", "name": "小蜂-200", "category": "misc", "drone": { "kind": "scout", "grade": 2 } }
```

| 欄位 | 意思 |
|---|---|
| `kind` | `attack`、`shield`、`scout`、`medic`、`jammer`（核心 `DRONE_KINDS`；summons 的 `DroneKind` 就是它） |
| `grade` | 1～4（I～IV 級；生命與護甲照 `DRONE_STATS`） |
| `net?` | `true`：內海的守衛程式（只在內海列） |
| `ram?` | 0 以上的整數：內海指揮它開火花的 RAM |

- 核心的 `item` 載入時查格式（不認得的欄位擋）。
- 快取格（`gear/quick.ts`）：有 `drone` 的物品放得進去。內海的戰場只帶 `drone.net` 是 true 的（`quickFor`）。
- 開打（`unit.ready`，summons）：有角色的單位，快取格裡每一件有 `drone` 的物品（`qty` 幾件就幾台）變成一台型號 `DroneDef { kind, grade, name: 物品的名字, item: 物品 id, net?, ram? }`，接在 `ext.summons.drones` 原本的後面；同一個單位只做一次。之後照 COMBAT 9.1 節放出、指揮、收回（summons 原本的行動）。
- 無人機不是消耗品：放出不扣快取格，戰後不扣背包（`unit.quick` 沒變）。
- 轉換器：`out/drone_def.json` 的每一筆寫回同 id 的物品的 `drone`（`kind`、`grade`），之後不用旁路檔。
- 近似：ITEMS 3.2 表的「帶在哪裡」（主武器／副武器）不讀；照 COMBAT 9.1 節放快取格（問題 GD1）。

## 5. `item` 效果給零件：背包種類

- 內容種類多一個旗標 `bag: true`：「背包裡照 id 成疊放的種類」。`item`、`part`（核心）、`construct`、`skin`（deck）、`quickhack`（hack）登記。設計圖、甲板（要 `data.uid`）不是。
- 登錄表：`bagKinds()`（登記的順序，`item` 第一）、`bagEntry(id)`（找到的第一個 `{ kind, entry }`）、`bagProblems()`（兩個背包種類有同一個 id → `<後面的種類>/<id>：和 <前面的種類> 的 id 重複（背包裡分不出是哪一種）`）；`ready` 查。
- 效果 `item`：檢查、名字、上限（每種 100 個）、等級（超過那一區的等級拿掉）都查 `bagEntry`。查不到：「引用了不存在的物品：<id>（背包放得下的種類 item、part、…裡都沒有）」。一個背包種類都沒有載入：「物品的目錄還沒有載入，不能給物品」。
- 資料寫 `["item", { "id": "part_floor_twelve", "qty": 1 }]`；**沒有** `part` 效果（任務轉換的參數表 `EFFECT_ARGS` 拿掉 `part`）。
- 條件 `has_item` 的白話：名字照 `bagEntry` 找（再找不到看設計圖）。

## 6. 不變式

| # | 不變式 | 規格出處 |
|---|---|---|
| 2275 | **fx 的鍵表與合併**：`WEAPON_FX_KEYS` 每一鍵一列；`mergeWeaponFx` 一邊沒有回傳另一邊本身；數字相加、`armor_mult` 相乘、`type` 後面的為準、旗標有一個就算、`on_hit` 接起來、卡彈有一個就算、炸膛骰數相加；表外的鍵不合併；`combat` 的 `mergeFx` 是同一個 | ADR 0039 第一節 |
| 2276 | **零件 `fx` 的格式**：載入時不是物件、不認得的鍵、型別不對擋（訊息同戰鬥的 `fxProblems`）；`ready` 用效果登錄表查 `on_hit`（`part/<id>：fx：on_hit：…`）；`style_tag` 不是不空的字串擋 | DATA 7.2 |
| 2277 | **零件的 fx 進武器**：`productOf(...).fx` 照零件順序合併；組好的武器 `ext.fx` 是它；實戰卡彈（自然 1 清空彈匣）、炸膛（自己受傷）、無聲（這一擊帶 `silent`）、傷害類型、護甲倍率、命中後的效果都照零件的；再裝特殊彈時兩份合併 | ITEMS 2.13；COMBAT 第 5 節 |
| 2278 | **數值鍵**：`damage_dice` 整數加骰（遠距的骰也加）、小數 ×4 四捨五入加固定傷害、骰數最少 1；`accuracy` 加命中；`cover_mult` 加遮蔽倍率、最少 0 | ITEMS 2.13；CORE_RULES 7.4 |
| 2279 | **攜帶格武器的被動效果**：設計圖與零件的 `effects` 生效（label 是名字）；被佔的格、只在背包裡的不算 | ADR 0019 第二節；ITEMS 2.13 |
| 2280 | **`item.drone` 的格式**：`kind` 只能是五種、`grade` 1～4、`net` 布林、`ram` 0 以上整數、不認得的鍵擋 | DATA 7.9；ITEMS 3.2 |
| 2281 | **快取格的無人機**：有 `drone` 的物品放得進快取格；開打時每一件變成一台型號（名字、物品 id、`net`、`ram` 照物品），接在原本的後面、只做一次；放得出去；內海只帶 `net` 的；戰後不扣 | COMBAT 9.1；EQUIPMENT 4.1 |
| 2282 | **背包種類**：`bagKinds` 有 `item`、`part`、`construct`、`skin`、`quickhack`（裝了 deck、hack 時），沒有 `blueprint`；`bagEntry` 照登記順序找；兩個背包種類同 id 在 `ready` 擋 | DATA 1.2 |
| 2283 | **`item` 效果給零件**：`["item", { id: <零件 id> }]` 收、背包多一疊、白話用零件的名字、等級超過拿掉、上限 100；查不到的 id 擋；`has_item` 的白話用零件的名字；任務轉換的參數表沒有 `part` | DATA 14.6；AUDIT-quests AUD-Q1 |
| 2284 | **欄位表**：`part.json` 有 `fx`（物件）、`style_tag`（字串）；`item.json` 有 `drone`（`kind` 五種、`grade` 1～4、`net`、`ram`、`additionalProperties: false`）；範例合格 | DATA 1.3 |
