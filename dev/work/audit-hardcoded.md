# 盤點：寫死在程式裡的遊戲資料（總指揮 2026-12-04，唯讀盤點的整理；只列、不改）

> 使用者 2026-12-04：這份放進低優先的 roadmap（docs/plan/PLAN.md 3.1）；預期大部分做成係數放進設定，不一定每一項都變成內容種類。

分類：(b) 已有 JSON、程式留退路預設；(c) 只在程式裡；(c*) 有種類與欄位表、但內建資料只在程式（engine/data 沒 JSON）。(a) 程式常數約 3,000 個不列。

## 總數
- engine/src 頂層大寫常數約 3,290；`DEFAULT_*` 160 個多半是 (b)。
- 玩家看得到的中文句子約 10,000 句（另有約 4,600 句驗證訊息），都沒有對應種類。
- 有欄位表、但 engine/data 沒 JSON 的種類 48 種，資料只在 `ui/src/data/demo/*.ts`。

## (c) 重點（建議的新種類）
1. 角色建立：`creation/lookBody.ts` BODY_FIELDS 等 14 欄約 70 詞（NPC 重複一份）、`lookPrivate.ts` 私處詞條、五種性別名（三份重複）、GEAR_GROUPS；ui `data/creation.ts` LOOKS／LOOK_GROUPS 約 150 詞、ORIGINS 的技能與錢、BASIC_SKILLS → `look_option`、`gender`。
2. 戰鬥：`enemies/curve.ts` ENEMY_CURVE（約 60 數）、NET_CURVE（約 30 數）；捕捉、掉寶、士氣、解剖等常數；54 個戰鬥行動的名字、說明、花費；無人機表與名字；TORSO_HP_LOSS 等 → `enemy_curve`、`enemy_rule`、`battle_action`、`drone`。
3. NPC：親密 7 段（`npcs/model.ts:661`）、身材與臉抽樣參數、內建 4 模板（c*）、NPC 日子內建 6 列（c*）、五位流竄中間人靠名字認人 → `affinity_stage` 或 npc_rule。
4. 核心：檢定 DC 段（`core/rules/check.ts`）、信譽六階（`grades.ts`）、五種難度（`saveRules.ts`）、存檔規則預設約 25 項（`blank.ts`，和 creation.json 重疊）、時間規則（`time.ts`）、數值與修正顯示名約 65 個、內容標籤說明 → `check_rule`、`rep_tier`、`difficulty`、`time_rule`、`stat_name`。
5. 內海與機甲：機甲快駭 3 支（c*，quickhack 沒 JSON）、甲板 DEFAULT_TREE／GRADE_CHECK、陷阱、管理 DC、機甲特性數值、惡意程式機率。
6. 經濟：成品加價 1.2、二手 0.5、品質倍率（`core/rules/product.ts`）；拍賣常數；fixer 每天 3 單。
7. 住處與地圖：內建 4 張住處版面（c*）、車廂月台兩張圖（c*）、視距、探索警戒數字、敵對與好感段名、掃描強度句（`security/model.ts:231`，和沒接上的 `scan_levels.json` 重複）。
8. 委託：踩點手段 5＋2 種（`fixer/model.ts:707`）→ `scout_method`；規模階段數、借人預設技能。
9. 媒體：時段名（和 core 重複）、各種結算句、直播彈幕句；永晝園標本室與遊行大道兩區只在程式。
10. 場景：單人姿勢 5 個（c*，solo_pose 沒 JSON）。
11. 世界書：引擎沒有內建條目 JSON。

## ui/src 寫死的
- `data/districts.ts`（8 區、約 40 街區）、`data/transit.ts`（5 線、計程車）、`data/shops.ts`、`demo/market.ts`：轉成示意包進引擎（c*）；假存檔還直接讀 DISTRICTS。
- `data/items.ts`、`items2.ts` 約 165 件假物品：假存檔與物品圖示用；**item 欄位表沒有 icon 欄**。
- `data/character.ts`、`profile.ts`、`npcs.ts`、`roster.ts`：舊假存檔與舊畫面在用。
- `data/content.generated.ts`：指南頁面（建議 `guide`）；SKILL_TREES、NIGHT_BRANCHES 是死資料。
- `lib/lorebook.ts`：工坊的世界書與生圖分頁讀的是**另一份假資料**（LORE_DEFAULTS 7 筆、IMAGE_DEFAULTS），不是引擎的 lore_entry 與 engine/data/image。
- `lib/liveView.ts` 直播彈幕約 80 句、`lib/craftView.ts` 16 色票（建議 `dye`）。
- 格子、節點、部位、欄位的名字與說明在各 `lib/*View.ts`（建議 `cell_kind` 或各種類加顯示欄）。

## engine/data 裡不是內容種類的 JSON
- `rules/scan_levels.json`：沒有欄位表、沒人讀（UNWIRED）。
- `image/**`：開發者改 JSON；玩家覆寫靠提示詞組，但工坊生圖分頁讀假資料。
- `prompts/**`：開發者改 JSON；玩家在 AI 工坊覆寫。
- `world/areas.json`：另放在 AREA_PACK（缺街區載不進核心包）。
- `index.ts` 的 SOURCES、PROVISIONAL：TS 裡的元資料。

## (b) 退路預設
約 60 個規則表各有程式退路；已知 JSON 少寫的鍵：creation_rule.look（牌子外殼句、獸化系句只在程式）。
