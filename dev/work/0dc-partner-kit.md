# 0dc：踩點線索寫「最多 N 個」（待修 2）、支援型兵種抽得到（待修 19）、開場夥伴補起始裝備（待修 3 的資料那一半；B120 的 B4）

- 交給：cpp-feature（總指揮 2026-12-10 派工）
- 狀態：做完（2026-12-10）。引擎與文件都交了；`npc.kit` 的資料用暫存包驗過，正式包等總指揮重建（重建之前 `0dc-partner-kit.test.ts` 的「資料」那三條在正式包上會紅，用 `CPP_0DC_PACK` 指到暫存包才綠）
- 目標：
  1. 踩點開出來的「守備」線索不再寫成確切人數：隊伍不足四人時遭遇會照人數縮減（ENEMIES 第 13 節），線索寫「最多 N 個」。
  2. 支援型兵種（不攻擊或只用招牌行動的：護盾無人機、小天使、狗仔）現實的挑兵（`enemy_pick`）抽得到。
  3. 開場夥伴（出身名冊上的小麥、潘妮、真白、琥珀、奈奈、燈、零、雷，與其餘四位固定夥伴）進名冊時帶著起始裝備，不再空手：commission-defeat 那種情境下夥伴打得穿護甲 1、分得出勝負。
- 規格出處：ENEMIES 第 13 節（執行時縮減）、4.1 節（打法 `none`）、第 2 節欄位表（`weapons[]`）、ENEMY_ROSTER 護盾無人機、小天使、狗仔；FIXER 第 3 節（踩點的未知）；COMMISSIONS 6.1 節；NPCS 第 4 節（夥伴與穿著）；CORE_RULES 6.3 節（友方的數值、戰鬥中夥伴由玩家操縱）；EQUIPMENT 第 2、3 節（夥伴有自己的一套穿著格與攜帶格）；dev/work/FIX-scale.md 問題 2；dev/work/FIX-reach.md 問題 2；dev/work/0ci-scale-reach-target.md 第二節 B4；dev/bugs/2026-12-06-B120.md。
- 可以改的路徑：`engine/src/features/fixer/gen.ts`（線索文字）、`engine/src/features/enemies/pick.ts`、`engine/src/features/gear/`（新檔 `kit.ts`、`creation.ts` 匯出幾個小函式、`index.ts` 掛 `report.after`）、`engine/src/features/npcs/model.ts`（`kit` 欄位的格式檢查）、`engine/data/schemas/npc.json`、`engine/tests/`（0dc- 開頭的三檔；`FIX-reach.test.ts` 的 2699 因規則放寬而改）、`docs/world/NPCS.md`（第 4 節新表）、`docs/systems/{ENEMIES,FIXER,DATA,CORE_RULES}.md`、`docs/gear/EQUIPMENT.md`、`tools/import/world_people.py` 與它的測試、`dev/work/`。
- 不可以做的事：改 `ui/src/stores/engine.ts`、`engine/src/shell/`、`engine/src/core/`（含 battle）、`features/combat/`、`features/netcombat/`、`features/world/`、`features/quest/`、`docs/content/QUESTS.md`、`tools/import/maps.py`、`engine/packs/`、`tools/import/out/`、`tools/import/build_all.py`（不跑）、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`；為了內容或年齡的理由處理玩家匯入的東西（最高準則：不審核）。不變式寫「(待編號)」。
- 驗收測試（開工時先寫好，改之前會失敗）：
  - `engine/tests/features/0dc-guard-clue-max.test.ts`（第一節）
  - `engine/tests/features/0dc-support-pick.test.ts`（第二節）
  - `engine/tests/features/0dc-partner-kit.test.ts`（第三節；資料的部分讀正式包，或用環境變數 `CPP_0DC_PACK` 指到暫存包）
  - `tools/import/tests/test_0dc.py`（轉換器：NPCS 第 4 節的新表 → `npc.kit`；重跑逐位元相同）

## 一、踩點線索寫「最多 N 個」（待修 2）

### 原因

`fixer/gen.ts` 生成委託時寫死「第 n 階段的守備：N 個人（雜兵 a、精英 b）」，N 是模板那一組遭遇的人數。可是 0ci 之後，現實面（`planMeat`）與內海面（netrun）都照出戰人數縮減遭遇（ENEMIES 第 13 節：不足四人時預算每少一人 −1.5，從尾巴砍、至少留 1 個），生成時不知道出戰人數，所以線索寫的是縮減前的數字。玩家帶三個人會看到比線索少的敵人（線索說謊）。

### 做法

- 現實面：「第 n 階段的守備：最多 N 個人（雜兵 a、精英 b）。」
- 沒有現實面的階段的內海守備：「第 n 階段內海的守備：最多 N 個守衛（…）。」
- 設計書：FIXER 第 3 節的守備那一列寫明「最多幾個人、什麼位階（隊伍不足四人時照人數縮減，ENEMIES 第 13 節）」。
- 其餘不動（揭開的是 `guards: n`，副本裡的遭遇原樣）。

## 二、支援型兵種抽得到（待修 19）

### 原因

`enemies/pick.ts` 的現實挑兵（FIX-reach，2699）為了避開「只寫 constructs 的網內化身」（這種兵種沒有 `weapons` 欄位，現實開戰組不出武器），把「沒有武器」一律排除：`hasWeapons` 要 `weapons` 至少一把。可是支援型兵種的資料本來就明寫 `weapons: []`（不攻擊或只用招牌行動，ENEMY_ROSTER 寫「武器：沒有」），也被一起排除。正式包裡現實的制式兵種中受影響的是：護盾無人機（`en_drone_shield`，打法 `none`）、小天使（`en_angel_cherub`，招牌行動「止血」）、狗仔（`en_kd_paparazzi`，每回合拍攝、不攻擊）。這三個永遠抽不到，萬華鏡雜兵的「先抓狗仔」、天使急救的小天使這些設計都出不來。

### 做法

- 區分兩種「沒有武器」：**沒寫 `weapons`**（只有 constructs 的網內化身）現實照舊不挑；**寫了空陣列 `weapons: []`**（支援型）現實挑得到。
- 單位照 `enemyUnit` 組出來本來就容許沒有武器（`buildWeapons` 回空陣列）；測試要把「含支援型的遭遇」在核心的戰鬥裡打到分出結果、不丟例外。
- 設計書：ENEMIES 第 13 節加一條「挑兵」說明。

## 三、開場夥伴補起始裝備（待修 3 的資料那一半；B120 的 B4）

### 原因

出身名冊上的夥伴（`npc_xiaomai` 等）由 `buildActor` 組成角色，只有屬性、基本功、橋與路數，**沒有任何裝備**；戰鬥單位 `unitFromActor` 沒有武器就退成空手 `1d+0`（打不穿護甲 1）。設計書與引擎都沒有「夥伴的起始裝備」這個東西：EQUIPMENT 說夥伴有自己的一套穿著格與攜帶格，但沒有人給他們東西。

「戰鬥 `ai`」不用另外給：夥伴在戰鬥裡是玩家操縱（`control: 'player'`，CORE_RULES 6.3 節），自動代打（`battleNext({ anyone: true })`）用的是和主角一樣的預設 AI（`ai` 沒寫就是預設權重）；缺的只有武器。

### 做法

- **設計書**：NPCS 第 4 節新表「夥伴的起始裝備」，十二位夥伴各一把 I～II 級的武器（用現有設計圖，不新增物品；全部是現實用的遠程槍，才打得到對方後排），理由照各人的穿著與職能；每一位不論開場在不在名冊上都有（之後招募進來的也一樣）。DATA 第 8 節加欄位 `kit`；EQUIPMENT 與 CORE_RULES 6.3 節各加一條。
- **資料**：`npc.kit`＝`[{ id, qty? }]`（和出身的 `kit_free` 同形）；`tools/import/world_people.py` 讀 NPCS 第 4 節那張表寫進 `npc.kit`。`engine/data/schemas/npc.json` 加欄位；`npcEntryProblems` 查格式。
- **引擎**（`features/gear`，不動核心）：新檔 `gear/kit.ts`，掛 `report.after`：報告裡有 `roster.join`（夥伴進名冊）、這個人的 `npc.kit` 有寫、而且沒給過（旗標 `kit_given:<npc>`）時，回一份 `gear.kit` 報告：東西放進背包（設計圖的成品帶原廠零件、每件各一個 uid），能帶、能穿的放進這個夥伴的攜帶格與穿著格（只放空的格，不蓋掉已經有的），立旗標。重新進名冊不會再給一份。介面看得到：夥伴的裝備畫面有東西，主角可以換掉。
- **不做**：已經存在的存檔不補（沒有遷移掛點，夥伴要重新進名冊才給；開新遊戲就有）；生成的名冊 NPC（行者）沒有 `kit`（生成不在這張單）；護甲不給（這一批只補武器，平衡時再看）；`ai` 不給（見上）。

## 四、預期正式包的差異

重建之後 `engine/packs/base/pack.json` 預期：

- 十二筆 `npc`（`npc_xiaomai`、`npc_jo`、`npc_zero`、`npc_cheng`、`npc_penny`、`npc_nana`、`npc_amber`、`npc_akari`、`npc_mashiro`、`npc_ray`、`npc_yuzu`、`npc_shiori`）多一個 `kit` 欄位，另外它們的 `note` 多一句「kit：NPCS 4「夥伴的起始裝備」表第 N 行（0dc）。」。
- 有出沒表（`haunts`）的那批 `npc`，`note` 裡「NPCS 14.2 出沒表第 N 行起」的行號因為 NPCS 第 4 節多了 23 行而往後移 23；只有文字，沒有資料變動。
- 不是這張單造成的差異：`npc_peachy_7` 的 `occupation` 與 `haunts`（NPCS 的標題被別的工作改過）；`tools/import/out` 本來就落後正式包的部分。
- 支援型的挑兵與線索文字是引擎的改動，不進包。

## 五、驗證

暫存包：複製正式包，只把十二筆 `npc` 換成 `world_people.py`（在 `tools/import/out` 的複本上跑）轉出來的 `kit`，用 `CPP_0DC_PACK` 指過去；`npm run check-pack` 對暫存包 0 個問題。
- 三個驗收檔：27 個測試全過（資料的部分用暫存包）。
- `FIX-reach`、fixer／commission／enemies／gear／roster／npc／creation／origin／pick／0ci 相關 101 個檔、2546 個測試全過；`tests/smoke` 37 檔 460 個全過；`npm run layers` 30 個全過；`tests/data/schemas.test.ts`、`M7-core-schema` 全過。
- `python3 tools/docs/check.py`：0 個問題。`tools/import/tests/test_0dc.py` 4 個全過；整套 import 測試有 6 個紅，都不是這張單造成的（0cr 沒重建 out/ 的 district／block／facility_type／hosts 計數、`test_imp33` 的設計書雜湊在 HEAD 就已經對不上）。
- 沒有核心改動、沒有新的效果種類、掛點或報告欄位：`report.after` 是現有的掛點，`gear.kit` 是 gear 自己的報告。
