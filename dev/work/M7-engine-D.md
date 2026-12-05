# M7-engine-D（零件 `fx`／`effects` 合併、無人機物品、`style_tag` 欄位、`item` 效果給零件；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末）
- 目標：轉換器已經寫進包的零件 `fx`、`effects`、`style_tag`，無人機物品，與任務報酬的零件，引擎都讀得到、生效。
- 來由：`dev/work/DOC-items-rewrite.md` 末尾 AG1、AG2（總指揮審定）；`dev/work/IMP-16-items-syntax.md` AI1、AI5；`dev/work/IMP-17-converters.md` AL4；`dev/work/AUDIT-quests.md` AUD-Q1（AJ1）。
- 收束（dev/project.md）：只做這四項，不擴玩法；寫不出來的用**近似**（見各節「近似」）。
- 規格出處：ITEMS 2.13 節（數值鍵與句型）、3.2 節（無人機設計圖）；COMBAT_SYSTEM 9.1 節（放出：從快取格放一台）；EQUIPMENT 4.1 節（快取格）；CORE_RULES 7.4 節（半顆骰 ＝ +2）；DATA 1.2、7.2、7.9、14.6 節；dev/adr/0019 第二節（被動效果）；新的 dev/adr/0039。
- 可以改的路徑：`engine/src/core/**`（只加）、`engine/src/features/{combat,gear,summons,deck,hack,quest}/**`（各改最小）、`engine/data/schemas/{part,item}.json` 與參數表 `params/effect/item.json`、`params/condition/has_item.json`、`engine/tests/**`、`docs/gear/ITEMS.md`、`docs/gear/EQUIPMENT.md`（4.1 節一句）、`docs/systems/DATA.md`、`dev/**`、`docs/log/DECISIONS.md`。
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
| `accuracy` | 和 `hit` 一起加到命中 | ITEMS 2.13 的「命中」寫的是 `accuracy`，DATA 7.2 寫 `hit`，兩個都讀（問題 GD5） |
| `cover_mult` | 加到武器的遮蔽倍率 | 加完最少 0 |

`suppress_dc`、`recoil` 不在這張工單（問題 GD2、GD3）。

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

## 7. 完成筆記（cpp-architect，2026-12-05）

- 狀態：**完成**。驗收 `engine/tests/features/M7-engine-D.test.ts` 25 條全過；相關的 25 個測試檔 979 條全過（combat 白箱、M1b-ordnance、gear 五檔、summons 三檔、deck 四檔、hack 兩檔、quest 兩檔、craft、cyberware、M4-followups 兩檔、layers、schemas、M0-character）。`python3 tools/docs/check.py` 0 個問題。`npx tsc --noEmit`：我動的檔 0 錯；目前樹上有一個別人進行中的錯（`features/scene/index.ts` 的 `watchedNow`，不是這張）。
- `check-pack --fill-legacy`：`slice-b`（物品）0 錯（零件的 `fx` 全部過格式與 `on_hit` 檢查，背包種類沒有同 id）；`slice-a`、`slice-ab-lore`、`net-batch` 的錯都是原本的（委託類型、深海），沒有新的。
- 跟著改的既有測試：`tests/features/M4-gear-m4.test.ts` 一條（「攜帶的武器不是穿戴物：effects 不算」→ 照 AG2 改成算）。
- 跑相關測試時看到、**不是這張**的紅：`tests/core/M4-core-passive.test.ts`（被動來源變 13 種，別張加的）、`tests/core/M4-names.test.ts`（已知）、`tests/whitebox/core-battle-m1b.whitebox.test.ts` 的 revive（別人正在改 `core/battle/run.ts`）、`tests/whitebox/features.whitebox.test.ts` 的建角特質（`over`）、`tests/features/M3-lace.test.ts` 的構裝 `ram 要是 1～6`、`tests/data/M7-data-params*`（`content_on` 沒參數表、`requiredWhen`，A 與已知）。
- 設計與工單不同的地方：
  - 鍵表放在 `core/content/fx.ts`（L2）而不是 `core/rules`：零件的格式在載入時（L2 的 `partProblems`）就要查。`partFxContentProblems`（ready 查 `on_hit`）在 `core/rules/product.ts`，由 **combat 的 ready** 呼叫（沒裝 combat 時效果登錄表是空的，查了會全錯；沒裝也不會生效）。
  - 背包種類同 id：前面是**同名的 `item`** 不擋（舊的 deck 測試給構裝、SKIN 配同名物品；正式資料沒有同 id）。
  - 參數表 `effect/item` 的 `ref` 改成五個背包種類、`condition/has_item` 加設計圖（編輯器的選單選得到零件）。
- 動的程式：核心 `content/fx.ts`（新）、`content/index.ts`、`content/product.ts`（`PartEntry.fx`、`style_tag`，`bag`）、`content/kinds.ts`（`DRONE_KINDS`、`ItemDrone`、`item.drone`、`bag`）、`content/registry.ts`（`bag`、`bagKinds`、`bagEntry`、`bagProblems`）、`rules/product.ts`（`ProductInfo.fx`、`partFxContentProblems`）、`rules/coreEffects.ts`（效果 `item`）、`rules/conditions.ts`（`has_item` 的白話）、`kernel.ts`（ready 查 `bagProblems`）；功能 `combat/fx.ts`、`combat/items.ts`、`gear/numbers.ts`、`gear/passive.ts`、`gear/quick.ts`、`gear/battle.ts`、`gear/index.ts`（註解）、`summons/quick.ts`（新）、`summons/drones.ts`、`summons/index.ts`、`deck/kinds.ts`、`hack/kinds.ts`、`quest/convert.ts`。
- 設計書：ITEMS 2.13（數值鍵的讀法、「引擎怎麼讀」一段）、3.2（無人機的 `drone` 欄與快取格）；EQUIPMENT 4.1（快取格放無人機）；DATA 1.2（背包種類）、7.2（`effects`、`fx`、`style_tag` 三列、數值鍵與樣本）、7.9（`drone`）、14.6（零件寫 `item`、沒有 `part`）。ADR 0039；不變式 2275～2284；DECISIONS 一筆。

## 8. 轉換器與介面要接的

| 給誰 | 要做的 |
|---|---|
| cpp-data（轉換器） | `out/drone_def.json` 的每一筆把 `kind`、`grade` 寫回同 id 物品（`drn_…`）的 `drone`；之後不用旁路檔。`_raw` 的生命、護甲不寫（引擎照等級算） |
| cpp-data（任務轉換） | 報酬是獨特零件、外皮、晶片、槍靈的寫 `["item", "<零件 id>"]`（`qty` 少寫為 1）；**不要寫 `part`**（參數表已經拿掉，寫了在 ready 被擋） |
| cpp-data | 零件的 `fx`、`effects`、`style_tag` 照現在的寫法就好（`slice-b` 0 錯）；GD2、GD3 定了之後再改 `suppress_dc`、`recoil` |
| cpp-ui | 快取格的選單：有 `drone` 的物品現在放得進（照 `quickBlock`，不用自己判斷）；背包、報酬、條件裡的名字用 `content.bagEntry(id)`（零件、構裝、SKIN、快駭都查得到），不要只查 `item` |
| cpp-ui | 武器的說明可以讀 `weaponOf(...).ext.fx`（卡彈、炸膛、無聲、傷害類型、命中後）列出來；戰鬥中無人機照舊讀 `ext.summons.drones`（現在玩家也有） |

## 9. 問題（GD1 起）

| 編號 | 前因 → 後果 | 建議 |
|---|---|---|
| GD1 | ITEMS 3.2 無人機表有「帶在哪裡」（主武器／副武器），COMBAT 9.1 的行動表寫「放出：從快取格放一台」。引擎照 9.1 放快取格；表上那一欄現在沒人讀，玩家看設計書會以為無人機佔攜帶格。 | 文件代理刪掉 3.2 表的「帶在哪裡」欄（轉換器那一欄本來就只進 `_raw`）；快取格的格數本來就有限，等於「帶一台就少一個道具」，平衡上已經有代價 |
| GD2 | `suppress_dc`（27 個零件，「壓制 DC +N」）COMBAT 第 5 節寫「加在這把槍造成的每一次壓制檢定上」，引擎沒人讀（連射、掃射的壓制 DC 是固定公式）。 | 開一張小的引擎單：`WEAPON_FX_KEYS` 加一列 `suppress_dc`（相加），gear 把 `stats.suppress_dc` 放進 `ext.fx`，combat 的壓制檢定加上它——正好照本張的加鍵方式走一次 |
| GD3 | `recoil`（7 個致動器，「後座力 +1（連射的命中）」）沒人讀。引擎沒有「連射」的攻擊標籤可以掛修正（被動的 `mod` 只認這一擊帶的標籤），寫成無條件的命中 +N 又違反 ITEMS 2.13「條件不能放寬成無條件」。 | 和 GD2 同一張小單：combat 讓花 2 格以上彈匣的一擊（連射、掃射）帶標籤 `burst`；轉換器把 `recoil` 改寫成 `effects: [{ "mod": "hit", "amount": N, "tags": ["burst"] }]`（義體的零件 effects 已經會讀） |
| GD4 | 零件的 `fx` 只有武器讀。現在寫了 `fx` 的 31 個零件裡，5 個是電源（`part_overclock_battery_*`、`part_firework_*` 的炸膛），電源也裝在義體上；裝在義體上時炸膛不會發生。 | 接受（ITEMS 2.13 已寫「只有武器讀」）；義體武器（臂刃之類）之後要讀時，cyberware 組戰鬥武器那一處照 gear 一樣讀 `productOf(...).fx` 一行就接上 |
| GD5 | 命中的鍵有兩個：ITEMS 2.13 寫 `accuracy`（轉換器照寫，14 個零件、11 個代價），DATA 7.2 的樣本與舊資料寫 `hit`。現在兩個都讀、相加。 | 維持兩個都讀（不改 719 筆資料）；ITEMS 2.13 已註明。新的資料照 2.13 寫 `accuracy` |
| GD6 | 內嵌的未登錄零件（`InlinePart`）不帶 `fx`、`style_tag`：拆下來的零件、AI 給的未登錄零件沒有卡彈、風格這些。 | 接受（未登錄零件是 AI 與拍賣生的，現在不寫這兩欄）；之後要讓未登錄零件有機制，在 `INLINE_KEYS` 加這兩個鍵並讓 `partOf` 帶過去即可 |


## 總指揮審定 GD1～GD6（2026-12-05）
- 全部照建議。GD2（`suppress_dc` 成為 fx 鍵）、GD3（`burst` 標籤）併入 DD3。GD1 文件代理刪 ITEMS 3.2「帶在哪裡」欄。
- 跑測試看到的別張的紅（M4-core-passive 13 種被動來源、core-battle-m1b revive、M3-lace 構裝 ram、M7-data-params content_on 參數表）：本批工單都收完後，派一次紅燈清查。
