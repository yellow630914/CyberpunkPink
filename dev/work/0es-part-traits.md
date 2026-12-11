# 0es：零件特性的機制——授權鎖的三種買法、保養費進每週帳單（道具盤點 H）

- 交給：cpp-feature（cyberware、trade）＋ cpp-ui（商店、帳單視窗；沒改 store）
- 狀態：做完（2026-12-11），待總指揮驗收。工作區改動，沒有 commit。
- 背景：`dev/work/盤點-道具效果落差.md` 第 16～20 節；使用者 2026-12-11（`docs/log/DECISIONS.md` 末尾，0es）：授權鎖與保養費都照設計加進每週帳單，金額放規則資料表，之後照長局測試再調。
- 規格：CYBERWARE 第 5 節（授權鎖三種買法）；CRAFTING 8.1 節（生體件要養）；DOWNTIME 5.1 節（帳單順序：第 2 項義體訂閱、第 4 項生體件營養劑）。

## 一、做了什麼

### 1. 授權鎖 `license_lock`：買的時候選買法

| 買法 | 先付 | 之後 | 成品上的 lock |
|---|---|---|---|
| 買斷 | 全額 | 沒有 | 不寫 |
| 訂閱 | 0 | 每週付成品價的 3%（帳單第 2 項，引擎原有的 `cyber_sub.<uid>`）；沒付成就鎖、欠的記進 `lock.owed` | `{ kind: 'subscription', holder, owed: 0 }` |
| 契約 | 0 | 沒有每週費用 | `{ kind: 'contract', holder, owed: 0 }` |

- `holder` 是帶 `license_lock` 的零件的牌子，查得到同名勢力才寫（破解失敗時那個勢力的敵對值加 `crack_hostility`，原有機制）。
- 做法：trade 宣告掛點 `trade.license`（`engine/src/features/trade/license.ts`），cyberware 回答（`engine/src/features/cyberware/license.ts`）。兩個功能互不 import；沒有人回答就只有買斷、照原價。
- 購物車的列多選填 `license`（`CartLine.license`：`buyout`／`subscription`／`contract`）；貨架的列多 `ShelfRow.license`（每一種的名字、價錢、每週費用、一句說明）；價格拆解多一步「授權：訂閱」。沒有這種買法的成品寫 `license` 會被擋下（「X沒有「訂閱」這種買法。」）。今天的優惠只能買斷。
- 安裝不用改：`installDraft` 本來就把背包那件的 `lock` 帶進身上的義體，所以「購買時掛上」就夠，裝上之後每週帳單自然多一項。
- 契約：先做成「有標記與說明」。`lockView` 每一件多 `note`（兩種鎖各一段說明）；掃橋看得到、有授權鎖的東西要先解鎖才能改（原有）、破解可以拿掉（原有）。**企業遠端讀取、限制、接管沒有做**（見第三節）。
- 範圍：**只有義體**（設計圖 kind 是 cyberware）、**不含橋**的成品有三種買法。理由見第三節。

### 2. 保養費 `upkeep`

- 身上每一件有要保養的零件（特性 `upkeep`）的義體，每週帳單一行（`cyber_upkeep.<uid>`、名字「<義體名>保養」、帳單第 4 項、扣帳戶，「?」寫式子）。
- 金額 ＝ 每個要保養的零件依材質各收規則表 `upkeep_weekly`（生體 40）的合計，加設計圖自己寫的 `upkeep_weekly`（現在沒有設計圖寫）。例：一個生體獸耳（一個要保養的生體零件）每週 40；雙層活皮（兩個）80。
- 沒付成：只記在那一件的 `upkeep: { owed, missed }`（沒付的金額合計、連續幾週沒養），付清就清掉；玩家停掉這一項不算欠、只記 `missed`；寬限中的不動。**沒有任何後果**（見第三節）。
- 訂閱與保養的結算接在一起一次寫（`upkeep.ts` 的 `bill.settled` 處理）：兩邊各自寫整份義體清單，分開寫後面的會蓋掉前面的。

### 3. 金額比例在規則資料表（`engine/data/rules/cyber_rules.json`，欄位表 `engine/data/schemas/cyber_rule.json`）

| 欄位 | 預設 | 意思 |
|---|---|---|
| `subscription_rate` | 0.03（原有） | 訂閱每週付成品價的幾成 |
| `license_upfront` | `{ buyout: 1, subscription: 0, contract: 0 }`（新） | 三種買法先付的比例（乘在店裡算好的價錢最後一步） |
| `upkeep_weekly` | `{ bio: 40, mech: 0 }`（新） | 每個要保養的零件每週收多少，依材質 |

欄位表的 `examples` 完整例子已經寫到兩個新欄位。

### 4. 畫面

- `ui/src/dialogs/ShopDialog.vue`：貨架上帶授權鎖的義體按「放進車」先開「選買法」面板（三個按鈕：名字、價錢、之後每週多少、說明，全是引擎的 `ShelfRow.license`），選了才放進車；車裡的列寫「（訂閱）」「（契約）」；買法不同是不同的列。
- `ui/src/dialogs/BillsDialog.vue`：下一週與剛結算的每一項，訂閱的標「訂閱」、保養的標「保養」（看引擎帳單項目 id 的前綴；`ui/src/lib/lifeView.ts` 的 `billKindOf`）。
- **沒有改 `ui/src/stores/engine.ts`**：`e.trade.view`、`e.trade.plan`、`e.trade.checkout` 本來就整包傳引擎的型別，`ShelfRow.license` 與 `CartLine.license` 自己會通，不用加 store 函式。

## 二、改了哪些檔

引擎
- 新：`engine/src/features/trade/license.ts`、`engine/src/features/cyberware/license.ts`、`engine/src/features/cyberware/upkeep.ts`
- 改：`engine/src/features/trade/{checkout,model,view,index}.ts`、`engine/src/features/cyberware/{model,lock,crack,index}.ts`、`engine/src/features/bills/settle.ts`（見第四節）、`engine/data/rules/cyber_rules.json`、`engine/data/schemas/cyber_rule.json`
- 沒碰 `engine/src/core`；沒碰零件數值轉被動（0em）的任何東西。
- 測試：新 `engine/tests/features/0es-license-upkeep.test.ts`（18 筆）；改 `engine/tests/features/M4-cyber-lock.test.ts` 一行（`lockView` 多了 `note`）。

畫面
- `ui/src/dialogs/ShopDialog.vue`、`ui/src/dialogs/BillsDialog.vue`、`ui/src/lib/lifeView.ts`；測試新 `ui/tests/life/0es-license-ui.test.ts`。

## 三、規格沒寫、沒做、要總指揮或使用者決定的事

1. **契約的接管後果**（規格只寫「企業可以遠端讀取、限制、或在指定情況下接管這件義體」，沒有觸發的時機也沒有效果）。可能的做法，等使用者選：
   - 讀取：契約件在身上時，持有的企業對你的位置／行動多一點資訊（例如那家的追蹤度、警戒起始值上升，像竊聽花）。
   - 限制：某些情況（敵對值過高、欠該企業的錢、進該企業的場所）時，那一件被企業遠端鎖住（引擎已有 `cyber_lock` 效果與 `hours`）。
   - 接管：戰鬥中企業讓那一件被控制一回合（像傀儡絲）。
   - 現況：只有標記、說明、掃橋看得到、破解可拿掉。
2. **訂閱的鎖被債務下坡蓋成 `debt`**（原有行為，不是這次造成）：欠繳第 1 週，bills 的下坡會再發 `cyber_lock { why: 'debt' }`，所以實際被鎖的那件 `off.why` 常是 `debt` 不是 `lock`；補繳（`payLockDraft`）只拿掉 `why: lock` 的 off，`debt` 的要等帳單補齊（欠繳歸零）才解開。規格 DOWNTIME 5.2 寫「訂閱件全部鎖住」，引擎的 bare `cyber_lock` 只鎖「照槽順序第一件非橋、還沒停著的」。要不要改成「訂閱的件都鎖」由總指揮定。
3. **保養沒付的後果**：DOWNTIME 5.1 寫「成熟度 −1；連兩週沒付，降一級」、CRAFTING 8.1 寫「斷了會萎縮」，但引擎沒有生體件的成熟度（grep 沒有）。先只記 `upkeep.owed`／`missed`；等生體件成熟度做了再接（連兩週＝`missed >= 2`）。
4. **機械件的 `upkeep`**：正式包 63 件零件裡有 33 件是機械件，說明寫「每場之後要保養，沒保養的下一場這一件的數值都不算」（ITEMS 武器零件表）或單寫「要保養」，是**戰鬥後的保養**，不是每週的營養劑。所以 `upkeep_weekly.mech` 預設 0（機械件不進每週帳單）。若使用者要機械件也每週收，改規則表這一格就好；若要做「每場之後保養」要另開單（需要戰鬥結束的掛點與「數值不算」的機制）。實際進每週帳單的：正式包 15 件生體義體成品（每件 40）。
5. **範圍之外的授權鎖與保養**（現在只有買斷，不給選）：
   - 武器（雪見、朧月、藤、散華等 15 件帶 `license_lock` 零件的成品）與護甲（4 件）：gear 沒有讀 `lock` 的地方（「功能停止」要在 gear 做），每週帳單也只掃身上的義體。給選了訂閱或契約只會變成不用付錢。要做的話：gear 讀成品的 `lock`、帳單掃背包與裝備、鎖住時武器不能用。
   - 橋（6 件帶授權鎖的橋，例：緋櫻 奉公）：橋鎖住會讓全部能力停止，先不給選。要不要給、鎖橋的後果由總指揮定。
   - 帶 `upkeep` 的生體護甲（6 件，例：晨露、繭、蜘蛛絲）：不是身上的義體，不進每週帳單。
   - 隊友身上的義體：帳單只算主角（和訂閱原本一樣）。
6. **不是用買的拿到的義體**（掉落、獎勵、拆下來又裝回去的）：沒有 `lock`，等於買斷。工單只要求購買時掛上。
7. **訂閱先付 0、連手術費都照成品價收**：手術費是成品價 × 診所比例，和買法無關，所以「訂閱」或「契約」的人還是要付全額的手術費。要不要連手術費也比照，由總指揮定。
8. 契約與訂閱的買價都是 0，所以大量白拿義體的風險靠「每週 3%」與「手術費」擋。長局測試時看要不要調 `license_upfront`（例如契約先付一點）。

## 四、動到別的功能的地方（一處，請總指揮看）

`engine/src/features/bills/settle.ts`：下坡的效果（`cyber_lock`、`contract_sign`）原本照結算前的狀態解，義體的效果是整份 `ext.cyber` 一起寫，所以會把同一份報告裡前面訂閱記下的 `owed`（以及這次的保養紀錄）蓋掉。改成照「這一週的變更都套上去之後」的狀態解（複製狀態、套 `changes`；欠繳週數的「之前」仍讀結算前）。`M2-bills`、`M2-bills.boundary`、`M5-curtain-board-bills`、`M4-cyber-lock` 都過。

## 五、不做的（照工單）：`data_return`、`hackable`——現況

- `data_return`（60 件零件，例：`part_abacus_1`）：引擎**完全沒有**對應機制，沒有人讀。後果要先定。可能的做法（盤點的建議）：裝著的期間，在那家勢力的子網追蹤度多漲；或 `data_return` 的件在潛入時被該勢力讀取。
- `hackable`（7 件槍靈，`part_gun_spirit_1` 等）：引擎的快駭「鎖槍」對任何人都有效，沒有看目標有沒有 `hackable`；說明寫「不會被駭」的 M1～M3 手槍、M3／M4 衝鋒槍也沒有被擋。要先定「不會被駭」是整件擋掉快駭，還是只擋鎖槍與致盲。
- `quirk`（27 件）、`recording`（14 件）不在這張單（`quirk` 正式局 0 筆內容；`recording` 是 0ej）。

## 六、新不變式（3125～3127）

- 3125：帶授權鎖的義體成品有三種買法：買斷先付全額且不寫 `lock`；訂閱與契約先付的比例照規則表 `license_upfront`（預設 0），成品帶 `lock { kind, holder?, owed: 0 }`；沒有這種買法的成品選訂閱或契約會被擋下。
- 3126：訂閱的每週費用是成品價 × `subscription_rate`，帳單第 2 項；沒付成就鎖、欠的記進 `lock.owed`；買斷與契約沒有每週費用。
- 3127：身上每件有要保養零件（特性 `upkeep`）的義體，每週帳單第 4 項收「零件數 × `upkeep_weekly` 該材質的金額」；沒付成只記 `upkeep.owed`、`upkeep.missed`，付清清掉；沒有其他後果。

## 七、驗收

- `engine`：`npx tsc --noEmit` 乾淨；`0es-license-upkeep`（18）、`M4-cyber-lock`、`M2-bills`、`M2-bills.boundary`、`M2-trade`、`M4-craft`、`M5-curtain-board-bills`、`M4-cyberware`、`tests/core/layers`、`tests/data/schemas`、`M7-data-params`、`M7-names-data`、`tests/smoke/invariants-doc`、`tests/studio`，以及用到 bills 或 trade 的另外 28 個測試檔都過。
- `ui`：`vue-tsc --noEmit` 乾淨；`0es-license-ui`（5）、`M2-ui-life` 與另外 7 個商店、帳單相關的測試檔都過。
