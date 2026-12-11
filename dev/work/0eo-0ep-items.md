# 0eo＋0ep：成人道具的 scene、飾品的 style／effects、護甲設計圖的快取格與藏匿量（道具盤點 D、E）

- 交給：cpp-data（總指揮派工）
- 狀態：做完（2026-12-11），待總指揮驗收。工作區改動，沒有 commit。
- 背景：`dev/work/盤點-道具效果落差.md` 第 9、11、12、13、22 項。資料改在匯入來源（匯入器的對照表），`engine/packs/base/pack.json` 由 `build_all.py` 重建；沒有手改 pack.json，沒有改任何價錢。

## 一、出處（每一批資料註明文件與節）

| 範圍 | 檔案（匯入器） | 出處 | 記在哪裡 |
|---|---|---|---|
| 109 件成人道具的 `scene` | `tools/import/toys.py`（`ENTRIES`） | `docs/gear/ITEMS.md` 7.3 節各表的「用法」「效果」欄、「怎麼讀這張表」的基準與規則 1～10、資料範例；`DATA.md` 3.3 節；引擎 `features/scene/model.ts` `readSceneDef` | 每筆的 `basis`；`item.src.json` 的 `scene_mechanics` |
| 73 件飾品的 `style`、`effects`、`conceal` | `tools/import/accessories.py`（`ENTRIES`）；風格標籤取表上「風格」欄第一個 | `ITEMS.md` 7.2 節（「效果」「風格」欄、「寫法的約定」）；`CORE_RULES.md` 7.4 節（一格的尺）；`ITEMS.md` 2.13 節（被動效果寫法） | 每筆的 `basis`；`item.src.json` 的 `accessory_mechanics` |
| 護甲設計圖的 `quick`、`conceal`、`conceal_add`、`long`、免疫 `effects` | `tools/import/armor_extra.py`（照 3.3 節表「另外」欄的原句解析＋免疫表） | `ITEMS.md` 3.3 節「另外」欄 | `blueprint.src.json` 的 `armor_mechanics` |

`tools/import/items.py` 只動：三個 `import`、`do_item` 的飾品與玩具各一小段、`item_tags` 加頸腿標籤、`do_blueprint` 護甲分支加一小段、各自記出處。

## 二、寫了什麼

**0eo：109 件成人道具都有 `scene`**（`it_toy_*`，沒有例外）。寫法照引擎真正讀的鍵：
- 基準＝`on_use: { their_load: '1d6', fit: 2 }`；表上「基準，契合 +N」＝再加 N（真空繭 4，和 ITEMS 7.3 節的資料範例一致）；「對方再 +1d3」＝`their_load: ['1d6', '1d3']`。連接基準 `link: { their_load: '1d3' }`，其他照表（例：脈衝環 `link` 1d6，和 DATA 3.3 節的範例逐字相同）。
- 「玩具 → X」＝`as_part: 'toy'`、`their_part: [X]`；「手 →」`my_part: ['hand_l','hand_r']`；「口 →」`['mouth']`；「觸手 →」`['tentacle']`。效果欄沒有「連接」或用法欄寫「不建立連接」的：只有 `ap` 與 `on_use`（和示意世界的冷靜貼片同寫法）。
- 行動點：「N 行」→ N；「被動」「預裝：」→ 0；「可以預裝」照 N 行。
- ITEMS 7.3 節資料範例多出的五個欄位 `state`、`preinstall`、`remote`、`adds_parts`、`part_sense`：照寫（引擎 `readSceneDef` 目前收下不讀，不會出錯）。
- 兩件有雙狀態（零）：`state` 寫成陣列；女王蔓 `double: true`、`adds_parts` 兩個觸手。

**0ep：飾品**（73 件）：
- `style: { tag, value }`：64 件。tag＝「風格」欄第一個（換成風格 id）；value＝效果欄沒有條件的「風格 +N」（沒寫 0；和 7.1 節服裝同做法）。**9 件「風格」欄寫「—」，不寫 style**（`acc_barcode_cover_choker`、`acc_masterless_collar`、`acc_port_cover_choker`、`acc_holster_leg_strap`、`acc_brooch_camera`、`acc_shield_arm_band`、`acc_clockwork_key`、`acc_couple_ring`、`acc_intimate_piercing`）。
- `effects`：7 件，只寫沒有條件、五種被動寫得出的句子：先攻 +3（疾風）、誘惑 +1（費洛蒙項圈）、表演 +1（抬頭）、威嚇 +1（刺頭）、同步 +1（發條鑰匙）、會響的隱匿 −1（叮叮、叮噹步）。
- `conceal: 1`：槍套腿帶（「藏匿量 +1」）。
- **加了標籤 `acc:neck`（頸 22 件）、`acc:leg`（腿 13 件）**：7.2 節「頸（22）」「腿（13）」是頸格與腿格；引擎看這兩個標籤決定放哪一格，而風格（`styleOf`）只算頸格與腿格。沒有它們，頸、腿的飾品全進通用格，風格不算。（工單沒明列，是照小節標題的轉寫；要拿掉只要刪 `items.py` `item_tags` 那兩行。）

**0ep：護甲設計圖**（96 張）：
- `quick`：戰術背心 2（M2、M3）、獵兵背心 3（M3、M4）、槍靈背心 2（參、肆），共 6 張。
- `conceal`（20 張）：夾克 3、長外套 5、特攻服 5、軍裝外套 3、荒地斗篷 5、天上天下 5、修女服 3、巫女 2、哥德洋裝 2。`conceal_add`（12 張）：裝甲女僕服、女僕長禮服（4）、執事燕尾服、裝甲西裝、旗袍（各 +2）。`long: true`：長外套 2 張。
- 免疫 `effects: [{ unit_tag: 'immune:<狀態>' }]`：濾毒面罩（poison、suffocation）、密封服與蛛絲密封服（poison_gas、dust、cold、heat、radiation），共 6 張。

## 三、暫定與列給總指揮的事（規格沒寫、看不懂或引擎寫不出，沒有猜）

先說數量：`item.unresolved` 新增 186 筆（成人道具 104、飾品 82，class 全是 engine-gap）、`blueprint.unresolved` 新增 12 筆。

**暫定（我擬的，要審）**
1. 免疫的狀態 id：引擎的 `battle_statuses.json` **沒有**毒、窒息、毒氣、粉塵、低溫、高溫、輻射這些狀態，ITEMS 也沒給 id。我用英文名當 id（`poison`、`suffocation`、`poison_gas`、`dust`、`cold`、`heat`、`radiation`），標籤現在不擋任何東西，等狀態做出來同 id 才生效。要使用者或總指揮定：補狀態（補引擎）還是這幾件改說明。
2. 「任一個部位」＝七個基本部位（口、左右手、胸、私處、後庭、腿足），不含加裝、尾、觸手。
3. 預裝的道具 `ap: 0`、其餘照「N 行」；被動項圈（乖孩子、回家）只有 `{ ap: 0, preinstall: true }`，沒有效果（見下面 5）。
4. 義體插槽（`it_toy_cyber_connector`）的對方部位：DATA 3.4 節要看對方的義體，這裡暫用任一個基本部位。
5. 費洛蒙香水、遊戲骰、感官共享網：「這一圈的每個人契合各 +N」scene 只有一個對象，暫寫成對方契合 +N。

**規格互相對不上或缺（要裁決）**
6. ITEMS 7.3 節說「DATA 3.3 節的 `scene` 多五個欄位（state、preinstall、remote、adds_parts、part_sense）」，但 DATA 3.3 節沒有寫這五個欄位，引擎也沒有讀。我照 ITEMS 的資料範例寫進資料，但它們現在是死欄位。建議：DATA 3.3 節補欄位說明，並決定引擎要不要接（狀態 +10% 感載、預裝、遙控、加裝部位、部位敏感都靠它們）。
7. 成人道具「篩選記號」（〔對象非自願〕〔契約支配〕〔NTR〕，規則 9）：`item` 欄位表沒有 `filter_marks`、`satisfies`（ITEMS 資料範例有），我沒有寫；依賴這兩個欄位的篩選與「滿足夜課需求」現在由標籤接（`bondage_gear`、`collar`、`chastity`、傾向標籤）。
8. 7.2 節飾品的資料範例寫成人向效果進 `scene`（開場契合 +2 等），但引擎沒有飾品的 `scene` 讀法，0ep 的範圍也只有 style、effects。這些句子都進 unresolved（約 20 筆）。
9. 通用格的飾品（功能 13、風格與身分 17、穿孔 8）：引擎 `styleOf` 只算頸格與腿格的飾品，通用格的 `style` 現在不進風格值。要不要改引擎（或表上風格也讓通用格算）要定。
10. 成人道具大多數「不能寫進 scene」的句子（條件、群體效果、每回合的加減、代價、一次兩個對象 `targets`、換體位的限制 `positions` 要體位 id 而表上是名字）都在 unresolved；例：貞操類每回合感載、吊縛架每回合契合、`it_toy_double_ended` 一次接兩個人（道具不收 `targets`）、`it_toy_thrusting_machine` 的體位限制。
11. 有條件的句子沒有放寬（ITEMS 2.13 節）：荒地斗篷的環境免疫（要裝電源）、公會銅章與換臉戒的條件風格、天使環的醫療 +1、各種地區與對象的交涉 +1、喉當的要害門檻（`crit_margin` 的方向沒寫定）。
12. 護士服「醫療包不佔快取格」盤點建議近似成 `quick` +1；工單沒列，**沒有寫**（寫了等於給所有穿護士服的人多一格）。動力甲「電源開著不算重」仍只在說明。
13. 「一瓶三次」「一盒五次」這類用量：不知道 `consumable` 怎麼表達多次，沒有掛 `consumable`（道具現在用不完）。

## 四、驗證

- 重建：`python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py` 成功；`npm run check-pack -- packs/base/pack.json`：0 錯誤、警告 1045（和之前同一批，沒有和這三種東西有關的新警告）。
- `python3 -I -m unittest discover -s tools/import/tests`：1216 全過（新檔 `tools/import/tests/test_0eo0ep.py`：109 件都有 scene、範例逐字對、飾品 64 件有 style、頸腿標籤、護甲欄位、出處記錄）。
- 引擎新測試（走真正的 kernel）：
  - `engine/tests/features/0eo-toy-scene.test.ts`（5 條）：109 件 `readSceneDef` 無問題、`sceneDefOf` 查得到、成人場景的「道具」行動列出全部 109 件、用眼罩與跳蛋真的算感載與建立連接。
  - `engine/tests/features/0ep-gear-data.test.ts`（8 條）：飾品 style／effects 的件數與數字；戴上疾風、刺頭、槍套腿帶之後被動效果、風格、藏匿量照算；戰術背心快取格 +2、長外套敞開與扣上的藏匿量、面罩的免疫標籤進被動效果。
  - `npx tsc --noEmit`：0 錯誤。順手跑了 `0el-consumable-use`、`FIX-wear`、`0fu-no-weapon-hint`、`probe/formal-block`：138 全過。`python3 tools/docs/check.py`：0 個問題。
- 不變式 3113（成人道具 scene）、3114（飾品 style 與護甲設計圖欄位）：正式包每一件成人道具都有 scene；規格有風格標籤的飾品都有 style；背心的快取格、外套的藏匿量穿上就算數。
