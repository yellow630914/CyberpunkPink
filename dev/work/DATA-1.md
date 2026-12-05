# DATA-1：引擎已支援、資料還沒有的幾批內容

> 指派：資料代理。分支 `claude/stoic-gauss-lqlz0t`。
> 依據：dev/project.md；M7-DD7、M7-DD4、M7-engine-H（GH-13）、DOC-NPC-2（DN2-1）、DOC-EV4（BP6）、UI-BATTLE-TOKEN-2 的「之後要接的」與總指揮審定；ADR 0051、0054、0055。
> 原則：照規格原樣轉寫，不改數值、不補沒寫的東西；平衡另一個工作階段做。每一批在檔案或欄位裡註明出處。看不懂、互相矛盾或缺的值列在第 4 節，不猜。

## 1. 做了什麼

### 1.1 戰鬥狀態：護衛、嘲諷、潛行（`engine/data/rules/battle_statuses.json`）

- 新增三筆：`bodyguard`（guard、charges 2、到來源的回合開始、1 回合）、`taunting`（taunt、opposite cloaked、到自己的回合結束、1 回合）、`cloaked`（stealth、`breaks_on` attack 與 group:item、到自己的回合結束、2 回合）。數值照 ADR 0055 與 battle_status 欄位表的範例原樣抄（沒有別的來源，見 DA2）。
- 出處寫在 `engine/data/index.ts` 的 `SOURCES_DATA1`（`battle_status/bodyguard`、`battle_status/taunting`、`battle_status/cloaked`、`ability/sk_streamer_expose`）。
- 首領 `immune:taunt`：ENEMIES 4.5 的「不受嘲諷牽著走」。新增特徵 `et_boss_no_taunt`（tags `immune:taunt`），由 `tools/import/enemies.py` 的 `add_boss_trait` 加到每一筆 rank 為 boss 的敵人（48 筆），並寫出 `enemy_trait.json`（`build_slice_a.py` 的 KINDS 多了 `enemy_trait`）。`--compare` 用加特徵之前的複本比，和舊暫定資料 0 差異。
- 引用這些狀態的技能：只有 `sk_streamer_expose`（曝光）的內海欄。技能文字「隱形的敵人被標記之後，也可以被選為目標」→ `do` 前面加 `unstatus cloaked`（標記的同時解除潛行）。對應夾具 `engine/tests/fixtures/skills/streamer.ts` 同步改。
- 偷、翻面、引爆：abilities.json 沒有任何技能提到，所以沒接（grep 偷、steal 都是 0）。
- `abilities.json` 沒有技能文字出現「嘲諷」「護衛」「潛行」，所以沒有別的技能要改指向。

### 1.2 夜課 90「說悄悄話（日常）」

- `tools/import/dict/night_skill_scenes.json` 加 `outside` 一節（id `nt_whisper`，doc_line 91，cap 2，`daily` 照 M7-DD7 第 10 節：`on: scene_end`、`do: condition cd_whisper vs $with`、`fit_min 60`、`fit_do: npc_news tell`），`_meta.sources.outside` 寫出處。`night_skills.py` 把 `outside` 掛到同名那一筆，檢 id，並把出處接進 src。
- cap 取 NIGHT_LESSONS 表的社交容量 2；M7-DD7 範例寫 1（DA1）。

### 1.3 GH-13：七個調校（LEWD_SYSTEM 4 節）

- 新增 `tools/import/tuning.py` 與 `tools/import/dict/tuning_effects.json`；讀 4 節表的 id 欄（BN17 加的），desc 寫成「正：…。反：…。」，原文一字不改。
- 輸出 `out/tuning.json`（七筆）、`.src.json`、`.unresolved.json`、`tuning.pack.json`。機制取自 dict（ADR 0019 P49／P65 的暫定寫法，dict 的 `_meta.sources` 逐筆寫依據）；表上有、引擎資料表達不出的部分列為 engine-gap，不猜（共 10 條，見 DA5）。
- 七筆：痛覺轉譯（hp_to_load）、聚光、忠犬、冰后（sink_resist）、共鳴、渴求（no_load_decay、sink_weekly、afterglow_double）、靜水（no_full_sync）。

### 1.4 BP6：物品 tags

- 引擎讀的欄位：`wearing { tag }` 對穿著的衣物讀**設計圖（blueprint）的 `tags`**，對頸、腿與通用格的飾品讀 **`item.tags`**；`equip` 只收 accessory 類。
- `tools/import/items.py`：toy、accessory、clothing 都經 `item_tags`。標籤來源是「標籤」欄（`tg_*`、風格 id）與道具名單（項圈 `collar`、遙控 `remote`、束具 `bondage_gear`、貞操 `chastity`；名單來自 `load_tendency_names()`，傾向表的名字）。轉出：collar 9、remote 5、bondage_gear 13、chastity 6。
- 問題「預裝的成人道具算不算穿著」：**不算**。引擎沒有預裝（preinstall）狀態；`wearing` 只看穿著格與飾品格，道具要先 `equip` 進飾品格才被看到。不改引擎；若要算，要引擎加一個狀態（DA6）。

### 1.5 DN2-1：半機娘

- LEWD_SYSTEM 第 2 節風格表加一列「半機娘｜`ronin`｜無宿眾｜鏘！」（id 與流竄 AI 的出處見 DA7）。
- ITEMS 7.1：外套加舊羽織、舊披風；鞋加鉚釘靴；成套的穿搭加半機娘一列。7.2「通用：風格與身分」加斗笠、馬具鏈條腰帶（14 → 16）。件數 211 → 214。
- LIFE 5.4 備註改為指向 ITEMS 與 LEWD_SYSTEM；`engine/data/rules/npc_rules.json` 的 `looks.styles.半機娘` 換成商品名。`python3 tools/import/npc_gen.py --write` 跑過，沒有再改動 npc_rules。

#### 設計書改動紀錄（出處｜原文｜改寫後｜為什麼）

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| LEWD_SYSTEM 2 節風格表 | （沒有這一列） | `半機娘（無宿眾的浪人：斗笠、舊披風、鉚釘靴）｜ronin｜無宿眾｜鏘！` | DN2-1：LIFE 5.4 已用這個標籤，風格表沒有 |
| ITEMS 7.1 外套 | （沒有） | 舊羽織 `wear_worn_haori`：組法照巷口機能夾克（夾克・巷＋街布・巷＋印花・巷）、580、風格 +2 | DN2-1 要成套的單品；數字抄類比件，沒重算（DA3） |
| ITEMS 7.1 外套 | （沒有） | 舊披風 `wear_worn_cloak`：荒地斗篷・巷＋街布・巷＋防塵布・巷（不裝電池）、580、風格 +2、藏匿量 5 | 同上；價錢取荒地斗篷・巷的成品參考價（DA3） |
| ITEMS 7.1 鞋 | （沒有） | 鉚釘靴 `wear_rivet_boots`：I 級、無宿改、60、靴：重量 1 | 同上；抄鋼頭工作靴 |
| ITEMS 7.2 通用：風格與身分 | （14 件） | 加斗笠 `acc_straw_hat`、馬具鏈條腰帶 `acc_harness_chain_belt`（各 0.5 格、風格 +1、無宿改、80；標題改（16）） | LIFE 5.4 把這兩件放在「飾品」欄；價錢照 7.2 的公式 0.5 格 80 |
| ITEMS 7.1 成套的穿搭 | （沒有半機娘） | 半機娘｜舊羽織；舊披風；斗笠、馬具鏈條腰帶｜鉚釘靴｜—（底下的甲板是義體，不算穿的）｜— | LIFE 5.4 原文：「底下的甲板是義體，不算穿的」 |
| ITEMS 7.1 概述 | 一共 211 件 | 一共 214 件 | 多了三件衣服 |
| LIFE 5.4 備註 | 「半機娘那一列還不是商品名……ITEMS 補上之後照它改寫」 | 「半機娘那一列照 ITEMS 7.1 節……寫（DOC-NPC-2 補上）：風格標籤是半機娘，id `ronin`」 | 條件已達成 |
| LIFE 5.4 代表單品表 | 舊羽織、舊披風、鉚釘靴、斗笠、馬具鏈條腰帶 | 沒改（上一輪已經是這些名字） | 與 ITEMS 一致 |
| npc_rules.json looks.styles.半機娘 | 一件褪色的舊羽織／一件洗得發白的舊披風／釘著鉚釘的靴子／背上掛著一頂斗笠／腰間繫著一條馬具鏈條串成的腰帶 | 舊羽織／舊披風／鉚釘靴／背上掛著斗笠／腰間繫著馬具鏈條腰帶 | 換成商品名（照特攻、任俠兩列的寫法）；手維護的規則檔 |

## 2. 驗證結果

- `cd engine && npm run check-pack -- --fill-legacy` 對 slice-b、night-skill、tuning 三個包：0 errors（slice-a 包原本就有 commission_type 與 stream_goal 的錯，和這張無關；enemy 與 enemy_trait 另用濾過的包驗，0 errors）。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：372 項全過（新增 `tests/test_data1.py`：首領特徵、七個調校、三個狀態）。
- `cd engine && npx vitest run tests/data`：585 過、3 失敗。三個失敗**不是這張造成的**：`schemas.test.ts` 的 event（examples[3] 的 masc／yuri 版本）與 npc_life_rule（examples[1] 沒寫到 chasers）、`M7-data-params-2` 同一個 npc_life_rule 問題；來自 DOC-EV6 與 npc_life_rule 欄位表的改動。這張改到而壞掉的三處（狀態筆數 M1b、M3 的位置、曝光夾具）已經照新資料更新。
- 相關 features 測試（M4-tuning、M7-DD4、M7-DD7、M7-night-skills、M4-night*、M1b／M3 skill、M7-small-1、M7-engine*）：32 檔 1123 項全過。
- `python3 tools/docs/check.py`：0 個問題。

## 3. 改到的檔案

- 規則與資料：`engine/data/rules/battle_statuses.json`、`engine/data/rules/abilities.json`、`engine/data/rules/npc_rules.json`、`engine/data/index.ts`
- 轉換器：`tools/import/enemies.py`、`build_slice_a.py`、`night_skills.py`、`items.py`、`tuning.py`（新）、`dict/night_skill_scenes.json`、`dict/tuning_effects.json`（新）
- 測試：`tools/import/tests/test_data1.py`（新）、`engine/tests/data/M1b-data-rules.test.ts`、`engine/tests/data/M3-data-rules.test.ts`、`engine/tests/fixtures/skills/streamer.ts`
- 設計書：`docs/systems/LEWD_SYSTEM.md`、`docs/gear/ITEMS.md`、`docs/world/LIFE.md`
- 沒碰：engine/src、ui/、docs/content。

## 4. 問題（請總指揮定）

- **DA1 說悄悄話的容量。** M7-DD7 範例寫 cap 1，NIGHT_LESSONS 表寫社交容量 2。選項：甲，取表（2，現況）；乙，取範例（1）。建議甲：表是設計書本文，範例是示意。
- **DA2 三個狀態的數值。** 護衛 charges 2／持續、嘲諷的 opposite、潛行的 breaks_on 與回合數，只有 ADR 0055 與欄位表範例有寫，GAME 規格沒有逐項定。現在照範例原樣抄。選項：甲，維持（現況）；乙，等平衡階段改。建議甲。
- **DA3 半機娘單品的數字。** 沒有規格給數字，價錢、風格值、藏匿量都抄類比件（巷口機能夾克、荒地斗篷・巷、鋼頭工作靴、飾品公式 0.5 格 80），舊披風不裝電池所以價錢取設計圖成品參考價 580 而不是長途防砂斗篷的 670（沒有重算）。選項：甲，維持，平衡階段重算；乙，現在重算。建議甲。
- **DA4 半機娘的外皮。** 組裝類的「風格」欄照外皮，但沒有半機娘的外皮（2.8 節），舊羽織與舊披風的外皮是街頭與荒地的，風格欄卻寫半機娘。選項：甲，先這樣（現況）；乙，2.8 節補一塊「半機娘」外皮。建議乙，下一張文件工單。
- **DA5 調校的 engine-gap（10 條）。** 聚光（被注視的場合與人數沒數字、沒人看時定力 −2、豔名加倍）、忠犬（指定的人）、冰后（三種檢定的標籤名單、親密不降沉溺、餘韻沒有正面效果）、共鳴（協同動作的數字、搭檔過載的一半）、靜水（原型版 +4 沒有 id）。這些只轉出 desc，機制欄沒有。選項：甲，列給引擎工單（需要條件與指定對象）；乙，文件補數字再轉。建議兩邊都做：文件補缺的數字，引擎補條件。
  - 更新（IMP-26B，M7-tuning-engine 做完後）：聚光、冰后、共鳴、忠犬的機制已照 LEWD_SYSTEM 第 4 節第 1～10 條寫成資料（target、cons、新 flags），現況 engine-gap 共 4 條：靜水原型版 3、忠犬的事件效果 1（他死了或背叛時沉溺大漲）。
- **DA6 預裝的成人道具算不算穿著。** 目前不算（見 1.4）。選項：甲，不算，道具要裝進飾品格才算（現況）；乙，引擎加預裝狀態。建議甲，等玩法上真有需要再說。
- **DA7 半機娘風格的 id 與流竄 AI。** `ronin` 是我取的（LEWD_SYSTEM 的規則：英文小寫加底線、簡短）；流竄 AI「鏘！」取自 LEWD_SYSTEM 1.1 節身體傾向那一行的擬聲。「來自」寫無宿眾。選項：甲，照現況；乙，另取 id。建議甲。
- **DA8 首領不受嘲諷的特徵名。** `et_boss_no_taunt` 與 desc 是我取的；ENEMIES 4.5 沒有特徵 id。ENEMIES 4.5 尚未補一句指向它。選項：甲，維持；乙，ENEMIES 補註。建議乙（下一張文件工單）。
- **DA9 既有失敗。** `tests/data` 的三個失敗（event 與 npc_life_rule 的欄位表範例）來自其他工單，請該工單的人修。

## 總指揮審定（2026-12-05）
- DA1：維持，取表的 2。
- DA2、DA3：維持，到平衡階段再改。
- DA4：交 DOC-DATA-1，補一塊半機娘外皮。
- DA5：兩邊都做。文件補數字與名單交 DOC-DATA-1；引擎補條件等文件寫好後開小單。
- DA6：先不改。
- DA7：`ronin` 和「鏘！」確認。
- DA8：交 DOC-DATA-1，ENEMIES 4.5 補一句指向 `et_boss_no_taunt`。
- DA9：三個失敗都是 M7-engine-I 進行中的改動（版本範例、`chasers`），已請它收尾時修。
