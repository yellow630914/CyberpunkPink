# M6-fix-data（cpp-data，sonnet；M6 收尾修正批・資料；寫的人 cpp-architect，2026-12-04）

- 交給：**cpp-data**（戊組）。沒有前置，排在第一步（和甲一同時）；**丙組要等這張回來**（兩邊都改 `world/npc_life.json`），M6-fix-ui 的【先】也等這張（介面的兩條紅燈可能因這張的 `where` 消失）。
- 目標：使用者 2026-12-04 裁決 6、7、10、15（資料那一半）、16 落地；牆外審查應修 8（空表）與必修 2（環礁事件沒有 `where`）的資料那一半；M6-plan「留」裡屬於資料的缺口（份量、漩渦事件、環礁的效果、渡口、13 隻示意補的敵人）。全部是**暫定**資料：每一筆在 `engine/data/index.ts` 的 `SOURCES` 寫出處與「暫定（M6 收尾，裁決 N）」。
- 規格出處：docs/DECISIONS.md「2026-12-04 M6 收尾裁決」；dev/reviews/2026-12-03-M6-outside.md 必修 2、應修 8；docs/systems/CYBERSPACE.md 8.5（沉船帶：殘骸、漩渦）、8.6（深海：沉積、八個海域、戰敗的習慣）、8.9（永晝園：沉積、戰敗）；NPC_SYSTEM 9.1、9.2（NPC 的日子、「有了一段關係」）；docs/gear/ITEMS.md 1341～1342 行（雜訊包、本子橡皮擦）；DATA 第 10 節、SITES 第 15 節（區域條目）；DATA 14.x（事件的 `where`）；ENEMY_ROSTER（牆外的敵人，若有那一節）。
- 可以改的路徑：`engine/data/**`（**除了** `rules/mech_rules.json`〔乙〕、`rules/opinion_rules.json`〔庚〕；`world/npc_life.json` 只加 `nl_relation` 一列，`nl_poached` 那一列不動〔丙〕）；`engine/data/index.ts`（新檔的匯入、`SOURCES`）；測試 `engine/tests/data/**`（新檔 `tests/data/M6-fix-data.test.ts`）。
- 不可以做的事：不改 `engine/src/**`、`ui/`、`docs/`；不 commit；**不新增物品**（裁決 7：用現有物品）；不寫新的文案段落（名字、一兩句說明可以，照現有資料的語氣，寫不出來的留給內容匯入）；遇到格式檢查不收、或要改程式才做得到的，停下來列回報。
- 不變式：1310～1312（資料通常不用；有就寫）。
- 一覽：**共 10 條**。

## 要做的

1. **沉積、掉落、殘骸與八個海域**（裁決 7；牆外審查應修 8；CYBERSPACE 8.5、8.6、8.9）：每一張空表各填一兩筆**現有物品**（`rules/items.json` 裡查得到的 id；挑名字或分類對得上的，例：構裝、SKIN、素材、腳本）：
   - `rules/deep_rules.json` 的 `sediment` 第 3～6 列（牆外的構裝、夢的樣本、牆外的 SKIN、印記或名字）的 `items`。
   - `world/deep_sea.json` 八個海域各加 `sediment`（物品 id 或陣列，「這個海域特有的」）與 `habit`（戰敗帶回的習慣標籤：小寫英數與 `_ . : -`；有對得上的 `tendency_tag` id 就用它，沒有就照 8.6 那個海域的描述取一個；回報列出八個標籤給使用者看）。
   - `rules/evergleam_rules.json` 的 `sediment`：第 1～2 列的 `zone`（照格式：園區 → 物品）、第 3～6 列的 `items`。
   - `rules/wreck_rules.json` 的 `ship.debris` 第 3～6 列的 `give`（照第 1、2 列的寫法；物品用 `{ kind: 'item', ... }`，先讀 wreck 的格式檢查收什麼）與 `ship.drop`（一兩筆）。`ship.big` 不填（大件另有規則，回報列一句）。
   - 測試：載入沒有問題句；固定種子跑一次深海檔案庫、一次永晝園、一次過礁殘骸，至少拿到一件（照現有的 testkit 情境，`tests/data/M6-fix-data.test.ts`）。
2. **永晝園戰敗的習慣 7 天**（裁決 6）：`rules/evergleam_rules.json` 的 `defeat.habit_days` 14 → 7；`rules/deep_rules.json` 的 `habit_days` 已經是 7（確認）。測試：兩個規則表的 `habit_days` 都是 7。
3. **`nl_relation` 一列**（裁決 10；NPC_SYSTEM 9.1、9.2）：`world/npc_life.json` 加 `nl_relation`：`p: 0.05`、`requires`：對主角的好感 60 以上（照 npcs 現有的條件寫法；先讀 `features/npcs/lifeRows.ts` 收什麼 `result`、哪個條件讀好感），`result` 照 9.2「有了一段關係」。`SOURCES` 寫「暫定（裁決 10）」。測試：好感 60 的 NPC、機率改成 1 的測試資料下會發生；59 不會。
4. **環礁四件事件限在網內固定子網、補上效果**（裁決 15；牆外審查必修 2；M6-plan 留「data-rules 文件同步」「data-seams」）：
   - `world/events.json` 的 `nt_atoll_credential`、`nt_atoll_white_lace`、`nt_atoll_pink_lace`、`nt_atoll_archive` 各加 `"where": { "face": "net", "fixed": true }`（`fixed` 由 netrun 在固定子網的觸發點帶，丁組第 13 項；丁組做完之前這四件一件都不會觸發，這是預期）。
   - `nt_atoll_credential`、`nt_atoll_archive` 的觸發點是 `open`，netrun 目前不發 `open`：**觸發點不改**（裁決沒說），`SOURCES` 寫「`open` 目前沒有人發，這兩件不會觸發」，回報列給總指揮。
   - 照設計書的環礁那一段補缺的效果：員工憑證的物品與情報、素材、餘韻、先手（只用現有的效果種類與現有物品；寫不出來的那一項列回報）。
   - 測試：街上、深海、永晝園、委託子網的 `enter_floor` 抽不到這四件（director 的候選函式，帶各自的 where）；`{ face: 'net', fixed: true }` 抽得到 `enter_floor` 那兩件。
5. **垃圾滑道的區域條目**（裁決 16；M6-plan 留「舊介面垃圾滑道照 `chuteMap()` 的轉法搬成正式 area」；DATA 第 10 節、SITES 第 15 節）：照 `engine/tests/features/M6-areas.test.ts:69` 的 `chuteMap()`（與 `ui/src/data/demo/sites.ts:50`）的轉法，把版面加進 `world/maps.json`（`special_map`），區域條目放新檔 `world/areas.json`（內容種類 `area`），在 `index.ts` 匯入並登記、`SOURCES` 寫出處與暫定。先讀 `features/sites/areas.ts` 的格式檢查收什麼。測試：載入沒有問題句；`areaView` 走得進這個區域（照 M6-areas 的測試寫法）。
6. **13 隻牆外的敵人搬進 `world/enemies.json`**（M6-plan 留「介面示意去重」）：`wreck_rule`、`reef_rule` 點名、`engine/data` 沒有的 11 隻（`en_ghost_imprint`、`en_ghost_oldhound`、`en_ghost_shipheart`、`en_ghost_sysop`、`en_ghost_wreck`、`en_lace_wild_lamp`、`en_lace_wild_maid`、`en_lace_wild_nest`、`en_lace_wild_veil`、`en_whisper_navigator`、`en_whisper_salvager`；計畫寫 13，先用程式列一次「規則表點名、資料查不到」的全部 id 再補，數字以實際為準）。形狀照 `ui/src/data/demo/outside.ts:55-67` 的 `lace()`，數值照 ENEMY_ROSTER 牆外那一節（沒有就照同等級現有敵人，標暫定）。介面的示意副本由 M6-fix-ui 己 23 拿掉。測試：每一個規則表點名的敵人 id 都查得到（掃 `wreck_rule`、`reef_rule`、`deep_rule`、`evergleam_rule`）。
7. **渡口不出現在潛網點清單**（M6-plan 留「正式 `ns_wall_ferry` 沒有 `when`」）：**先讀** dive 列潛網點的地方與 wreck 過牆找渡口（`colony.wall`）的地方：若過牆找渡口不看 `when`，給 `world/net_sites.json` 的 `ns_wall_ferry` 加一個永遠不成立的 `when`（照示意包的寫法），`SOURCES` 寫原因；若會看，**不改**，停下來回報（要改 dive，排給總指揮）。測試：潛網點清單沒有渡口；過牆照樣到渡口。
8. **雜訊包與本子橡皮擦的份量**（M6-plan 留「data-rules 文件同步」；ITEMS 1341～1342 行）：`rules/items.json` 的 `it_noise_pack` `size` 0 → 2；`it_script_eraser_1`～`4` 0 → 2／3／4／6。測試：四件的份量等於 ITEMS 那一欄。
9. **漩渦事件補齊**（M6-plan 留「`nt_wreck_vortex` 缺定力檢定的選擇、隊上有潛網者的需要、給物品」；CYBERSPACE 8.5 漩渦）：`world/events.json` 的 `nt_wreck_vortex`：「硬撐著撈起來」那一項照設計書改成定力檢定（`check`）；「叫隊上的潛網者把它隔開」加需要（隊上有潛網者；先讀 director 的選項 `requires` 收什麼條件）；成功的那幾支給物品（現有物品，照設計書）。測試：沒有潛網者時「隔開」那一項灰掉。
10. **確認不用改的**（只跑、不改，回報一句）：`world/deep_sea.json` 八筆的 `terrain` 與 `en_deep_reflection` 已有；`rules/event_scopes.json` 的 `rogue_ai` 已有 `colony_ai`、`colony_stall`；`rules/work_rules.json` 的 `partner_affinity: 40` 已有；`tests/data` 裡 `work_rule`、`npc_rule`、`channel_rule` 資料與預設一致（M6-trace-trigger 留 (d)）。

## 驗收

- `cd engine && npx tsc --noEmit`；`npx vitest run tests/data tests/features/M6-deep* tests/features/M6-evergleam* tests/features/M6-reef-wreck* tests/features/M6-wreck* tests/features/M6-npc-life* tests/features/M6-areas* tests/features/M6-wall-colony* tests/features/M6-data-seams* tests/data/M6-fix-data.test.ts tests/smoke/m6-world.test.ts`：全綠，或紅燈逐條寫原因（例：丁組沒做完之前，`fixed: true` 的事件不會觸發）。
- `tests/repro` 跑一次：因為沉積與殘骸開始給東西，有些固定檔的報告會變；**不重錄**，把變了的固定檔與原因列在回報（甲二統一重錄）。
- 每一筆新資料在 `SOURCES` 有出處與「暫定（裁決 N）」；回報列出要使用者看的（八個習慣標籤、環礁補不出的效果、`open` 的兩件、`ship.big`）。

## 設計書要跟著改的（總指揮同步）

- ITEMS 1341～1342 行的 ⚠（份量已改）；CYBERSPACE 8.6 八個海域的特有沉積與習慣標籤（暫定）、8.9 習慣 7 天（`_plain` 那一段）；NPC_SYSTEM 9.2（`nl_relation` 暫定的數字）；DATA 第 10 節（垃圾滑道的區域條目是暫定的範例）；EVENTS（環礁四件只在網內固定子網）。
