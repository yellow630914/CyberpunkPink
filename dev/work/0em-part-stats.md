# 0em：零件的數值鍵轉成被動效果（道具盤點 B：第 5～7、15 項）

- 交給：cpp-architect（總指揮派工）
- 狀態：做完（2026-12-11），待總指揮驗收、提交。0en（設計圖）照派工等這張之後做，這張沒有碰。
- 目標：零件的 `check_*`、`skill_*`、`tolerance`、`sensitivity`、`load_max`、`sync_cap`、`echo_cap`、`load_hurt_mult`、`carry`、`initiative`、零件的 `conceal`、不是橋的 `affinity` 照現有的被動效果登錄表生效（不要每個功能各讀一次）；缺的衍生數值照規格補定義；規格沒寫的列出來；疊起來破平衡的照規格夾值並列出。不改價錢與花費。
- 規格出處：ITEMS 2.13 節（屬性的詞對 stats 的鍵）、2.5 節（致動器「用那條肢體的體格類檢定」）、2.12 節（隱匿 +1＝隱匿的檢定）、2.2 節（神經元）；CRAFTING 5.2 節（親和）、5.5 節（強度預算）；CORE_RULES 4.2 節（感載上限、受到的感載）、第 5 節（同步上限）、7.4 節（一格）；LEWD_SYSTEM 第 1 節（橋參數）；EQUIPMENT 第 7 節（重量）。決定見 dev/adr/0114。

## 一、根因

盤點（dev/work/盤點-道具效果落差.md 第 5～7、15 項）：零件的 `stats` 除了武器與護甲的戰鬥數字（gear）、`armor`、`sink`（cyberware）、甲板的 `firewall`、`ram_*` 以外，**沒有任何人讀**；不是橋的零件的 `affinity` 也沒有人讀。正式包裡受影響的：`check_body` 33 個零件、`check_perception` 24、`skill_*` 61 筆（12 種，含代價）、`conceal` 21＋代價 10、`initiative` 5＋代價 2、`tolerance` 12、`sensitivity` 10＋代價 5、`load_max` 15＋代價 17、`sync_cap` 10、`echo_cap` 1、`carry` 8、`load_hurt_mult` 11，以及外皮、纖維、神經元的親和。

## 二、改法

**核心（L4）**

- 新檔 `engine/src/core/rules/partStats.ts`：對照表與 `partStatEffects(src, { label?, affinity? })`。`src` 是 `productOf()` 的結果（`stats` 已經是零件的 stats＋drawback＋怪癖＋精工逐鍵相加，`affinity` 是零件的親和相加）。匯出 `PERCEPTION_CHECK`、`BODY_CHECK`、`CONCEAL_CHECK`、`AFFINITY_CHECK_SKILLS`、`PART_SKILL_PREFIX`、`PART_STAT_CHECKS`、`PART_STAT_STATS`、`PART_STAT_MODS`、`PART_STAT_KEYS`、`PART_STAT_UNREAD`、`partBestKey`。
- `engine/src/core/rules/passive.ts`：被動效果多一個共用欄位 **`best`**（分組的名字）。登錄表 `build()` 的最後一步 `pickBest`：同一個 `best` 的幾筆，正的只留數字最大的那一筆（一樣大留先登記的），負的與 0 都留，不分來源；順序不變。`passiveProblems` 收 `best`（要是文字），`unit_tag` 不能寫。
- `engine/src/core/rules/index.ts` 匯出 partStats；`names.ts`：`sync_cap_bonus`「同步檔位上限」、`carry_level`「負重的級數」，零件鍵的顯示名（`check_body`「體格類檢定」、`check_perception`「感知類檢定」、`tolerance`、`sensitivity`、`load_max`、`sync_cap`、`echo_cap`、`load_hurt_mult`、`carry`、`charge`、`output`、`heat_drive_pct`）；`conceal` 的顯示名從「藏匿」改成「隱匿」（只用在零件 stats 的列；設計圖與飾品的藏匿量 UI 另寫標籤）。

**功能（L6）**

- `features/cyberware/passive.ts`：每一件好了、沒有 `off` 的義體，在 `armor` 那一筆之後交 `partStatEffects(info, { label: 名字, affinity: !isBridge(piece) })`（來源 cyber）。`view.ts`：`cyberView` 每一件的 `effects` 也列（不帶名字、不經 best，列的是那一件自己給的）。
- `features/gear/passive.ts`：穿著的護甲與服裝、攜帶格的武器，零件的 `effects` 之後交 `partStatEffects(info, { label: 設計圖名 })`（來源 gear）。
- `features/gear`：新的衍生數值 **`carry_level`**（`LEVEL_STAT`，「負重的級數」，基礎 0，−10～10）；規則表 `gear_rule` 多 **`carry_per_level`**（暫定 2；`rules.ts`、`data/rules/gear_rules.json`、欄位表 `data/schemas/gear_rule.json` 與完整的例子、`data/index.ts` 的來源註記）；`weight.ts` 的 `carryCapBase`＝`carry_base`＋體格×`carry_per_body`＋級數×`carry_per_level`。

**設計書**：ITEMS 2.13 節「引擎怎麼讀」加一條（讀法、疊法、沒有機制的鍵）；CRAFTING 5.2 節加「引擎的讀法」；EQUIPMENT 第 7 節加負重上限的公式與級數；DATA 7.2 節的 `stats`、`affinity`、`effects`（`best`）與特質的 `effects`。

## 三、對照與疊法

| 零件的鍵 | 換成 | 疊法 |
|---|---|---|
| `check_body` | `{ check: { attrs: ['body'] } }`：用體格的檢定（戰鬥裡的內海體格由意志代替，不算） | 一類一件（`best: part:check_body`） |
| `check_perception` | `{ check: { skills: ['investigate', 'streetwise'], tags: ['perception'] } }`：和沉溺的微醺、藥的「感知類」同一個定義（features/sink） | 一類一件 |
| `skill_<id>` | `{ check: { skills: [<id>] } }` | 每一項基本功一類一件 |
| `conceal` | `{ check: { skills: ['stealth'] } }`：隱匿的檢定 | 一類一件（代價的負值每件都算，例：瓦楞板「走路吱吱響」） |
| `initiative` | `{ mod: 'initiative' }` | 一類一件 |
| `affinity`（不是橋） | 現實→槍械、操縱；內海→介面；社交→交涉、誘惑；媒體→表演；1 點＝檢定 +1 | 每一類一類一件（`part:affinity:<類>`） |
| `tolerance`、`sensitivity` | `bridge_tolerance`、`bridge_sensitivity`（lewd；0～200，超過 100 效力遞減） | 逐件相加 |
| `load_max` | `load_cap`（character） | 逐件相加 |
| `sync_cap` | `sync_cap_bonus`（abilities 定義，−3～3；核心 `syncCapOf` 讀，最高到全檔） | 逐件相加 |
| `echo_cap` | `afterglow_cap`（character） | 逐件相加 |
| `carry` | `carry_level`（gear，新）→ 負重上限 +級×2 | 逐件相加 |
| `load_hurt_mult` | 戰鬥修正 `load_taken_pct`，±0.1 → ±10 | 逐件相加 |

數字取整：檢定、先攻、衍生數值往 0 捨；`load_taken_pct` 四捨五入；0 不列。不在表裡、也沒有別人讀的鍵列在 `PART_STAT_UNREAD`（見第四節）。

## 四、暫定與規格沒寫的（要總指揮或使用者定）

1. **親和對哪幾項基本功**（CRAFTING 5.2 節只舉了兩個例子）：現實→槍械、操縱；內海→介面；社交→交涉、誘惑；媒體→表演。親和 1 點＝檢定 +1（和「一類親和 ±1 是半格、一類檢定 +2 是一格」同價）。
2. **負重一級是多少**：ITEMS 2.13 節只寫「負重 +1 級」，沒寫一級多少負重。暫定 2（`gear_rule.carry_per_level`）。
3. **「一類一件」**：設計書只在致動器寫「那條肢體」、護甲寫「最高的那一件」；這張把所有檢定與先攻都照「一類只算最高的一件」，不分義體或裝備。若要「同一個部位一件、不同部位可以疊」之類的別的讀法，改 `best` 的分組就好。
4. **`load_hurt_mult` 只在戰鬥算**：成人場景的感載（scene/play.ts）本來就不讀 `load_taken_pct`（藥的也一樣）；要不要讓場景也讀，是另一個決定。
5. **「那一類技能的效果略增」**（CRAFTING 5.2 節）沒有做：沒有數字，也沒有「技能的效果」這個修正。
6. **沒有機制的鍵**：`charge`（電量，29 個零件）、`output`（出力，6）、`heat_drive_pct`（熱驅動的效果 %，6）。要補機制、還是改說明拿掉數值，由總指揮決定。
7. **非甲板的 `firewall`、`ram_max`、`ram_regen`**：照舊只有甲板讀；裝在別的義體（例：算盤晶片裝在鏡頭義眼上）與武器上不算。要不要和甲板合計，要定。`ram_regen` 若要接，要走 `{ mod: 'ram_regen' }`（全身合計最多 +1 的夾法），不能寫成 `{ stat }`。
8. **義體外皮的 `style`、`exposure`**：只有 gear 的服裝讀；義體外皮的風格沒有人讀（不在這張的範圍）。
9. **感載上限用的是耐受的原值**，不是超過 100 的遞減效力（character 照 CORE_RULES 4.2 節的「耐受 ÷ 2」；lewd 的承受層數用效力）。全身星旗 M 系時差很多（見第五節），要不要改成效力要定。

## 五、平衡影響（用正式包量的）

- **建角的建議組合幾乎不變**：七個出身裡只有隱匿 ±1（企業套裝 +1；蜂巢、歡場、老港、地下的通用手槍框 初版 −1：框裡的瓦楞板「走路吱吱響」）。耐受 30、敏感度 30、感載上限 35、承受層數 3、同步上限加成 0、負重 22 都沒變（蜂巢通用型-100 的零件沒有數值鍵）。
- **買了義體之後變化大**：
  - 星旗 M 系的「麻木」神經元（N 系鈍感）逐件給耐受 +10～+20、敏感度 −15。M3 義臂一件：耐受 30→50、敏感度 30→15、感載上限 35→45；兩隻：耐受 70、敏感度 0（夾在下限）。全身換到 M3（橋 M4＋兩臂兩腿＋皮下甲）：耐受約 150（上限 200）、敏感度 0、感載上限約 95（原值的一半，見第四節第 9 項）、開不了深同步（敏感度不到 40）、戰鬥受到的感載 ×0.75。設計書寫的是「更耐打但開不了深同步」的雙面效應，照份量定價（耐受 +20＝2 格），**這張沒有另外夾**，列給總指揮看。
  - 生體件（蜜腺的芽、花、果，伊甸園的全糖）很多每件 `load_hurt_mult` +10%，逐件相加；全身換成生體（橋、腦、耳、軀幹、皮膚、兩臂兩腿、私密）可以到 +100% 上下，戰鬥受到的感載約加倍。`load_taken_pct` 在核心沒有上限（只有 `1＋合計÷100` 最少 0），設計書也沒寫上限；代價本來就是這樣寫的，**這張沒有夾**，列給總指揮看。
  - 同步上限：`sync_cap` 的零件 10 個，逐件相加，`sync_cap_bonus` 自己夾在 −3～3，`syncCapOf` 再夾到全檔。
- **檢定加值（有了一類一件之後）**：單件最高是體格類 +6（暴走 極，IV 零件）、感知類 +4（標準感測陣列-400、鏡頭 Final Take）、單一基本功 +4（千眼，V）、社交親和 +4（觸覺皮膚・全糖、蜜月・全糖這類成品，零件相加）。不同的組會疊：調查＝感知類 +4＋`skill_investigate` +4＝+8（V 級）；誘惑＝社交親和 +4＋`skill_seduce` +2＝+6。沒有一類一件的話，兩隻 M3 義臂是體格類 +8、外皮＋私密＋耳朵的社交是 +9。設計書沒有「裝備的檢定合計上限」；BALANCE 2.12 節「專精者的加值」（III 級 +10、V 級 +14）有沒有把裝備算進去也沒寫，所以**沒有再夾**，只用一類一件。
- **沒有改價錢與花費**。

## 六、不變式（3118～3122）

- **3118（A）**：義體的零件數值鍵經核心的 `partStatEffects` 換成被動效果（來源 cyber），只在好了、沒有 `off`、沒在休養的義體上給；`cyberView` 每一件的 `effects` 列出它自己給的。
- **3119（B）**：橋那一件的數值鍵照換，親和不換成檢定（親和是技能容量，bridge.ts 讀）。
- **3120（C）**：壞掉（`off`）、休養中（`ready_at` 未到）的義體不給。
- **3121（D）**：穿著的護甲與服裝、攜帶格的武器的零件數值鍵也換（來源 gear）；只在背包裡的不算；脫下就沒有。
- **3122（E）**：帶同一個 `best` 的被動效果，正的只算數字最大的一筆（一樣大算先登記的），負的每一筆都算，不分來源；`unit_tag` 不能寫 `best`。零件換成的檢定與先攻帶 `best: part:<鍵>`（親和 `part:affinity:<類>`），耐受、敏感度、感載上限、同步上限、承受層數、負重、受到的感載不帶（逐件相加）。

## 七、測試

- 新：`engine/tests/core/0em-part-stats.test.ts`（12 條：對照表、親和、橋、取整、表的形狀、`pickBest`、跨來源的 best、passiveProblems）。
- 新：`engine/tests/features/0em-part-stats.test.ts`（16 條，正式包：盤點每一個 stats／drawback 的鍵都有人讀或列為沒有機制；M3 義臂、兩隻義臂只算一件、標準義眼-300、月見・三分咲、M2 義腿的負重、甲殼背甲・芽的受到的感載、M4 重裝皮下的承受層數、cyberView；星旗 野戰 M3 橋、拼裝橋 再版的同步上限；壞了與休養中；企業套裝、通用手槍框、面具 再版疊在企業套裝上、修女服・女僕長、甜夢・半糖、雪見・五分咲、M3 義臂＋M7 動力甲只算一件）。
- 結果（2026-12-11）：engine `npx tsc --noEmit` 0 個錯誤；`tests/core`＋`tests/smoke` 105 檔 2211 條全過；相關的功能與資料測試 26 檔（0em、0ej、0cc-move-lag-3、0dj-step-queries、M6-fix-carry、M4-cyber 系列、M4-gear-m4、M7-engine-D、M1-gear、M6-gear、M2-lewd、M3-scene-sync、M4-sink、M4-creation-body、0gz、tests/data 的 M4、M7 規則表）746 條全過；tests/data 的 schemas、M7-data-params、M7-data-packs、M7-ts-data、M2／M3／M5 規則表跑過，只紅 1 條 `M2-data-rules`「睡處的回復率」（期待 `sleep_gap_hours` 16，資料是 6：0ht 的 commit 37b9dc9 改的，和這張無關）。`python3 tools/docs/check.py` 0 個問題。
- UI 的驗收測試 `ui/tests/pending/0em-part-stats-info.test.ts（做完搬回 tests/fix）`：照預期 4 條紅（感知類、best 的註記、`withPartStatEffects` 還沒有、說明沒列效果）、2 條綠（沒有數值鍵的照舊、crafted 不套）。

## 八、給下游

- **UI**：`dev/work/0em-ui-part-stats-info.md`（交 cpp-ui），驗收測試 `ui/tests/pending/0em-part-stats-info.test.ts（做完搬回 tests/fix）`（寫好時會失敗）：建角、商店的設計圖說明列出原廠零件換成的效果；效果的一行把「感知類」與「同類只算最高的一件」寫清楚。不用動 `ui/src/stores/engine.ts`。
- 之後要讓別的內容「同一類只算一件」（藥、調校、特質），在 `effects` 寫 `best` 就好，不用改引擎。編輯器的欄位表（`engine/data/schemas/item.json` 的 `passive_attr`、`passive_stat`、`passive_check`、`passive_mod`，`additionalProperties: false`）這張沒有加 `best`：現在沒有內容用它；要開放給內容寫時，四個 def 加一個選填的 `best`（字串），完整的例子也要寫到。
