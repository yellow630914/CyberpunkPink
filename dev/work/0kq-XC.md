# 0kq-XC：C 組（世界）「描述寫了機制但沒生效」的處理

- 來源：`dev/work/0kq-C.md`（34 筆；第 2 筆低血大招 0kq-L 已補）；使用者 2026-12-18 決定剩下的都照表上的建議。做的人：cpp-lead 派的子代理。不提交；沒有改 `ui/src/stores/engine.ts`。
- 最高準則：不因審核處理玩家匯入的東西；這張沒有碰任何匯入處理。
- 每一筆的處理寫在 `dev/work/0kq-C.md` 該筆的「建議」欄末尾（「已處理（0kq-XC）：…」）。

## 一、做了什麼

- 設計書（改寫說明／刪除）：QUESTS（95 處）、EVENTS_CITY、COMMISSION_TEMPLATES、COMMISSION_MAPS、LAYOUTS、DISTRICTS、LIFE、GUIDES、ENEMY_ROSTER（輿論對手）、LURE_EVENTS（媽咪的權重）。「（未生效）」標記在 C 組範圍內一個不剩；沒有機制的半句拿掉，不用「（未生效）」收尾。
- 匯入器：
  - `tools/import/quests.py`：`parse_dc_if` 多收親密度、好感、敵對值條件（帶 cx 時），任務節點的 `檢定：` 括號也讀 `dc_if`。
  - `tools/import/build_all.py`：併入 `out/event_cm.json`（詞條的四件事件）、進包時去掉 `enemy.ai.note`、STEPS 加 `enemy_signature.py`、`enemy_loot.py`。
  - 新增 `tools/import/enemy_signature.py`＋`dict/enemy_signature.json`、`tools/import/enemy_loot.py`＋`dict/enemy_loot.json`。
  - `dict/facility_names.json`：鏡廳那個帶標記的鍵改名。
  - `tools/import/lore/reveal_gates.json`：QUESTS 在第 584 行多了一行（pth_gunner 試槍的失敗效果），之後的 `flag_source.line`（39 處）各加 1。
- 引擎：沒有改（核心、掛點、報告欄位都沒動）。13（天使急救）要改核心，沒做，見下。
- 測試：`engine/tests/features/0kq-XC-signature.test.ts`、`tools/import/tests/test_0kq_xc.py`；同步改了被「event 830 → 834」與 QUESTS 行號位移、句子刪除牽動的舊斷言（tests/data/0dp-2～7、tests/features/0dp-5／5b、tools/import 的 test_0dv、test_imp50）。

## 二、近似與做不到

- 13 天使急救：需要的介面（等使用者決定）：匯入器把 `df_triage_members` 標 `angel: true` 並補設計書的共通 bill（+500）；區域 `mods.angel_bill`；戰敗流程把天使事件的 bill 乘區域倍率。現況是正式包裡沒有任何 `angel: true` 的戰敗事件，加區域倍率也沒有東西可乘。DISTRICTS 先改成氣氛。
- 8 結局長期福利：沒有寫 perk／counters 近似（既有 perk 沒有對應項，新增是新機制），只刪句；一次性報酬（零件、歷練點、物品）照舊。
- 1 敵人招牌：只做最常見的三種；位移、感載／RAM、釘住、追蹤度、召喚、反擊沒做；`who: behind` 的遮蔽 op 不存在（「站穩」留原文）。
- 24 勢力線：敵對值與區域狀態是結局當下生效，不是原句的「發現時」「一週後」。
- 26 fc_nectar 洩密：偏離表上的「刪除」，改成真的 `favor −20`、`hostility +30` 效果（原句就是這兩個數字；要刪的話拿掉 QUESTS 該結局的兩個數字）。
- 34 掉落：只轉 7 隻（藥與炸藥）；這是正式包第一批結構化的敵人掉落（原本全是 `{text}`）。

## 三、新不變式（4004～4008）

1. （不變式 4004）**敵人最常見的招牌行動是 `enemy: true` 的技能：額外傷害骰的攻擊、標記與全隊命中 +1、被攻擊時命中 −N 的反應、遮蔽升一級；敵人的 `signature` 引用它們的 id，AI 用得出來（行動點照扣、記一拍），反應真的讓那一擊的命中少 N。** 同一段原文的敵人共用同一個能力；其餘型態照舊是 `{ name, text }`。字典是 `tools/import/dict/enemy_signature.json`，近似寫在每一組的 `approx`。（`engine/tests/features/0kq-XC-signature.test.ts`）
2. （不變式 4005）**C 組處理過的句子：正式包的 quest、event、commission_modifier、district、pr_opponent、special_map、guide、city_event、enemy 裡沒有「（未生效）」；詞條的四件事件（cm_party_crowd、cm_crowd_shield、cm_drunk_target_fit、cm_reporter_footage）在包裡；`enemy.ai.note` 不進包。**（同一個測試檔）
3. （不變式 4006）**媽咪的蠱惑事件 wa_mommy_dream、wa_mommy_net 的權重在 `rogue_mommy` 計數器 3 以上時 ×1.5；荊棘小姐的不受影響。**（同一個測試檔）
4. （不變式 4007）**條件式 DC：QUESTS 檢定括號裡的「<對象>親密度／好感 N 以上時 DC m」轉成 `dc_if`（`requires` 是 `affinity`／`favor` 的下限）；讀不出來的條件整句不收。**（`tools/import/tests/test_0kq_xc.py`）
5. （不變式 4008）**敵人掉落：蜜腺的抑制劑、冷卻劑、感官藥劑、炸藥四種純文字項目轉成 `{ item, chance }`，物品查得到；「預設」「照預設」不再當掉落項目；轉不了的原樣留 `{ text }`。**（同一個測試檔與 Python 測試）
