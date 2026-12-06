# M7-small-11：使用者 2026-12-06 的三項裁決落地（cpp-architect 自己做）

- 交給：cpp-architect（小單，設計與實作一起）
- 目標：S10-1（帶防掃描的外皮 II 級自由，外皮那一節改成一致）、S10-2（服裝一律自由）、D1（傀儡只能選敵方，說明改掉）。
- 規格出處：docs/log/DECISIONS.md 2026-12-06（使用者）；dev/review/改寫總表.md 第四部分；dev/work/M7-small-10.md 問題 S10-1、S10-2；dev/review/白箱與邊界測試規劃.md D1；ITEMS 1.1、2.8、3.3、7.1 節；CRAFTING 第 4 節；SKILL_TREES 潛網者「傀儡」；dev/adr/0065。
- 可以改的路徑：engine/src/core/content/、engine/data/schemas/（item、blueprint、part 的 `legal` 說明）、engine/tests/features/、engine/tests/fixtures/skills/netrunner.ts、docs/gear/ITEMS.md、docs/systems/DATA.md、docs/content/SKILL_TREES.md、dev/。
- 不可以做的事：不碰 ui/、tools/；不 commit、不 stash；寫了的 `legal` 不動（總包照舊）。
- 決定：dev/adr/0066（ADR 0065 加一節後記）。不變式 2663～2665（dev/invariants.md「M7-small-11」）。

## 服裝怎麼認（先查的結果）

| 要認的 | 欄位 | 備註 |
|---|---|---|
| 服裝的物品 | `category: 'clothing'`（`CLOTHING_ITEM_CATEGORY`） | 物品沒有 slot、wear、穿著格之類的欄；`style_pick` 飾品也有，`tags` 自由寫。飾品 `accessory`、成人道具 `toy`、物品的 `armor` 類不算 |
| 服裝的設計圖 | `kind: 'armor'` 而且基礎護甲 `armor === 0` | ITEMS 3.3 節「護甲 0 的衣服、面具、手環、帽子是日用品，每一級都自由」。`armor` 是 armor 設計圖的必填欄、只收 0 或 1（`product.ts` 的格式檢查）。不看 `covers`（裝甲制服佔上身下身、護甲 1、寫許可違禁）也不看 `weight_class`（戰術頭盔是中、護甲 0、寫自由） |

核對總包：護甲設計圖 96 張，照這條加等級推出來的和寫的**全部一樣**（護甲 0 的 58 張全自由，含 III、IV 級 18 張；護甲 1 的 38 張照等級）。服裝的物品 214 件，III 級以上 11 件全寫自由；寫了登記的兩件（`wear_broker_long_trench`、`wear_skin_goodnight`）照寫的。

## 做了什麼

- **S10-2 服裝一律自由**
  - 規格：ITEMS 1.1 節合法欄加「**服裝一律自由**（7.1 節的服裝，與 3.3 節護甲 0 的衣服、面具、帽子；護甲 1 的照等級）。成品照舊看最高的那個零件」，和外皮、生體件並列。
  - 引擎 `engine/src/core/content/legal.ts`：新的 `CLOTHING_ITEM_CATEGORY`、`itemIsClothing(e)`、`blueprintIsClothing(bp)`；`itemDefaultLegal` 服裝 `free`；`blueprintDefaultLegal` 槽全是生體的、服裝的 `free`，其餘照等級。寫了的照舊優先（只在 fill 補沒寫的鍵時呼叫）。成品照舊是設計圖與零件裡最嚴（`productOf` 沒動）。
  - 註解與說明：`provisional.ts` 的註解；欄位表 `item.json`、`blueprint.json`、`part.json` 的 `legal` help；DATA 7.9 節暫定值表「合法性」那一列。
- **S10-1 帶防掃描的外皮 II 級自由**
  - 引擎本來就照 1.1 節做（`partDefaultLegal` → `gradeLegal`，II 級 `free`），只改了註解，補測試鎖住。
  - ITEMS 2.8 節：「照等級：I 自由、II 登記……」改成「照等級，和 1.1 節同一張表：I 自由、II 自由、III 許可、IV 違禁。表裡寫了合法的照寫的（消光 M2 與屏蔽襯裡-200 寫登記）」。表裡的值不動。
- **D1 傀儡只能選敵方**
  - 資料不動（`net.picks` 是 `to`、kind `foe`）。`engine/data/rules/abilities.json` 沒有內海欄的說明文字（`text` 是現實欄），不用改；`net` 和夾具照舊一字不差。
  - 夾具 `engine/tests/fixtures/skills/netrunner.ts`：說明「目標是玩家選的人（敵方或我方都可以選）」→「目標是玩家選的人，只能選敵方（picks to 的 kind foe；使用者 2026-12-06 D1）」；原文同步 SKILL_TREES。
  - SKILL_TREES 傀儡的內海欄：「由你指定目標，可以是他自己的隊友」→「由你指定目標，只能指定你的敵方，例如他自己的隊友」（原本的「可以是」讀起來像我方也能選）。
  - 戰鬥的 hijack 狀態（`run.ts`、`rules.ts`、`battle_status.json`）註解「可以是他自己的隊友」講被劫持的人打自己人，是對的，不動。

改的檔：
- 核心：`engine/src/core/content/legal.ts`、`engine/src/core/content/provisional.ts`（只有註解）。
- 資料：`engine/data/schemas/item.json`、`blueprint.json`、`part.json`（只有 `legal` 的 help）。
- 測試：`engine/tests/features/M7-small-11.test.ts`（新，10 條）、`engine/tests/fixtures/skills/netrunner.ts`（傀儡的原文與說明）。
- 文件：`docs/gear/ITEMS.md`（1.1、2.8 節）、`docs/systems/DATA.md`（7.9 節）、`docs/content/SKILL_TREES.md`（傀儡的內海欄）、`dev/adr/0066-…`（新）、`dev/adr/0065-…`（後記）、`dev/invariants.md`（2663～2665，2661 加一句指到 2663）。
- 沒碰：ui/、tools/、engine/src/features/、改寫總表。

## 總包的統計

腳本照 M7-small-10 的（`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/s10/legal-stats.mjs`，用引擎自己的 fill；結果 `…/scratchpad/s11/stats.json`）。對象 `tools/import/out/all.pack.json`。

- 物品、設計圖、零件每一筆都寫了合法，**這次沒有一件改變**（沒寫的 0 筆）。
- 「寫了的和照規則推的不同」（參考，不改）：物品 103 → 92、設計圖 69 → 51、零件 70（不變）。少掉的 11 件、18 張就是 S10-2 列的 III、IV 級服裝與護甲 0 的設計圖。
- 剩下「寫自由、照規則較嚴」的：飾品 1（`acc_couple_ring`，III）、成人道具 3（活體的三件，S10-3）、義體設計圖 4（`cyb_*_bloom`）。

## 測試結果

- `engine/tests/features/M7-small-11.test.ts`：10 條全綠（不變式 2663：怎麼認、直接呼叫、載入的物品與設計圖、成品取最嚴、stackLegal／has_item／trade；2664：帶防掃描外皮 I、II 級 free，三種寫法，寫了的照寫的；2665：傀儡的 picks、正式資料與夾具一字不差、夾具與 SKILL_TREES 的說明）。改之前 2663 的服裝斷言會紅（III 級以上的服裝補成 permit／banned）。
- 相關的：`M7-small-9`、`M7-small-10`、`M7-engine-followups-4`、`tests/data`（含 `M7-skill-net-data` 的一字不差）、`tests/smoke/invariants-doc`、`tests/features` 裡 skill-net／netrunner／mech-a／trade／market／auction／dress／gear／home／npc／scan／creation 的檔、`tests/boundary/M6-dress.boundary`、讀文件的五檔（decisions-1122、W011、W012-W013、M5-idol、M6-mech-skills）：全綠（86 檔 2,206 條＋後補的 9 檔）。沒有跑全套。
- `npx tsc --noEmit`：0 錯。`python3 tools/docs/check.py`：63 個檔案，0 個問題。
- `npm run check-pack -- --fill-legacy ../tools/import/out/all.pack.json`：`ok: true`，0 錯（警告 234，和之前一樣）。

## 下游

- **介面（cpp-ui，一行指令）**：`ui/src/data/content.generated.ts` 還是 SKILL_TREES 傀儡內海欄的舊句子（第 1921 行附近）。在 ui/ 跑 `npm run content` 重產（`npm run build` 也會跑）。沒有驗收測試：產出就是 SKILL_TREES 的原文。
- 引擎功能：不用改（讀合法性的地方都讀登錄表裡補過的值，ADR 0065）。

## 問題（交總指揮）

- **S11-1 飾品「沒有許可以上」**：ITEMS 7.2 節寫「飾品多半自由。會定位、會放電、會擋掃描的登記；沒有許可以上的飾品」，但通則照等級，III 級以上沒寫合法的飾品會補成許可或違禁。總包只有 `acc_couple_ring`（III，寫自由）一件，寫了不受影響。要一致就在 1.1 節再加「飾品最多登記」，引擎 `itemDefaultLegal` 對 `category: accessory` 取 `free`（或把等級的結果壓到 register）；使用者這次只裁決服裝，所以沒做。
- **改寫總表第四部分**：S10-1、S10-2、D1 已落地，總表那三題可以標成「使用者 2026-12-06 照建議，M7-small-11」。我沒改總表（不是這張單的範圍）。
- 編號：ADR 0066、不變式 2663～2665。

## 總指揮審定（2026-12-06）

- 收下。ADR 0066，不變式 2663～2665。服裝一律自由，認法是物品 `category: clothing`、設計圖 `kind: armor` 而且 `armor: 0`。傀儡只能選敵方。
- S11-1：規格 ITEMS 7.2 節寫明「沒有許可以上的飾品」。總指揮直接照規格改：沒寫合法性的飾品一律自由，寫在 legal.ts 的 `itemDefaultLegal`。測試已跟上，34 條全過。
- 介面的 content.generated.ts 已用 `npm run content` 重新產生。
