# DOC-perks（文件代理，2026-12-05）

## 做了什麼
- `docs/systems/CHARACTER.md` 新增 4.5「清單」（4.5.1 特質、4.5.2 缺陷、4.5.3 出身特質對照、4.5.4 和引擎 29 筆的差異、4.5.5 還沒做的）；檔頭「來源」那行改成指向 4.5。
- 原則：名字與說明短而乾淨（使用者 2026-12-05 大前提），效果寫成 `perk` 欄位。

## 統計
| 類別 | 特質 |
|---|---|
| 街頭 | 7 |
| 社交 | 8 |
| 身體 | 8 |
| 橋與神經 | 8 |
| 技藝 | 7 |
| 網路 | 7 |
| 媒體 | 7 |
| 慾望（adult） | 9 |
| 出身 | 7（對上 `origins.json` 七個 id） |
| **合計** | **68** |

缺陷 20（身體 6、社交與街頭 8、橋 3、媒體 1、慾望 2）。引擎原有 29 筆（特質 16、出身 7、缺陷 6）id 全沿用；新增 59 筆（特質 46、缺陷 14）。

## 和引擎 29 筆的差異
見 CHARACTER 4.5.4。重點：`origin_oldport` 與 `origin_under` 改效果；`looks_reliable`、`origin_corp`、`holds_liquor`、`afraid_of_pain`、`good_voice`、`weak_to_pink_lace` 補 `checks`／tags；`provisional` 匯入時拿掉。

## 引擎要接的（⚑）
清單裡標 ⚑ 的 `stats` id 引擎目前沒有（`checks` 是引擎已讀的）：`income_pct.black_market`／`.live`／`.pleasure`、`rest_heal_pct`、`sink_gain`、`load_decay`、`net_hit`、`net_dodge`、`opinion_first_edit`、`scene_fit`、`afterglow_cap`（引擎有同名 stat，但單位未對）、`bp_craving`、`scene_load_cap`、`scene_lead`、`rest_load_away_pct`；`owes_a_favor`、`fl_wanted`、`fl_in_debt` 是開場效果，不是 stats。`hit`、`dodge`、`initiative`、`max_hp`、`load_cap`、`ram_max` 是 5.2 節既有的。檢定標籤的詞彙（`target:*`、`scan`、`hurt`、`addiction`……）要和各功能實際發出的標籤對齊；`place:<區>` 照現有寫法。

## 待平衡
- 所有 ⚑ 的數值（全是照 5.2 節預算推的暫定值）。
- `pk_fast_healer`（+50% 回復）、`pk_load_fades`（消退 +2）、`pk_lingering`、`pk_craving`（+5）、`pk_stamina`（+4）、`pk_takes_lead`（+10）：5.2 節沒有對應的一格，要先定這幾格是多少。
- 窄情境特質一律 1 點、寬的 2 點，是我的判斷。缺陷沒有 3 點的。

## 設計書斷點
- QUESTS 出身開場沒有引用特質 id（grep 沒有），無斷引用；D9 的疑慮解除。
- LEWD_SYSTEM 第 4 節「調校的進階效果寫成特質」、CYBERWARE 的「併發症 quirk」「殘響」：不在清單裡，另寫。
- CHARACTER 4.2 例子「刀法」「機械直覺」沒做（以 `pk_brawler`、`deft_hands` 取代）。
- CHARACTER 5.2 的一格表缺：RAM 以外的場景類數字（契合、成人場景感載、主動權）、休息回復、感載消退。
- `ui/src/data/creation.ts` 的 TRAITS 是舊示意清單（本單不碰 ui）。
- `tools/docs/check.py` 目前 3 個問題全在 `docs/systems/PROMPTS.md`（引用 `DATA.md 1.4`，別的代理正在改它的檔案），不是本單造成；CHARACTER 的檢查通過。

## 要使用者決定
- V1：慾望類沒有總開關，所以一律只帶 `adult`，只有和傾向有關的（愛被看、綁得漂亮）才帶 `tendency:*` 篩選標籤；同意嗎？
- V2：缺陷建角最多 2 個、清單的 `fl_in_debt`（C$1,000 債）與 `fl_wanted`（市警敵對 +15）和「那件事」生命軌跡的債與敵對值重疊，要不要只讓它們從生命軌跡來？
- V3：是否把 ⚑ 的 stats id 交給引擎工單接（建議是），還是先全部只寫說明？
- V4：出身特質 `origin_under`、`origin_oldport` 的效果改動是否接受。
