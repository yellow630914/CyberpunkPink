# 0bv：成人場景的開場體位沒照資料開（Q9）

來源：測試 session 的真 AI 測試（分支 claude/0s-real-ai 的 `dev/待修清單.md`，Q9）。執行：cpp-feature。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收）
- 改動的路徑：
  - `engine/src/features/scene/model.ts`（新增 `startPositionOf`：把資料寫的起始體位對到體位）、`engine/src/features/scene/index.ts`（開場處改用它；單人姿勢也認名字）。沒有改核心（L0～L5）。
  - `tools/import/lib/start_position.py`（新）、`tools/import/build_all.py`（`compose` 呼叫）、`engine/packs/base/pack.json`（由 `python3 -I tools/import/build_all.py --pack-only` 重新合成；只有 `start_position` 的值變成體位 id）、`tools/import/tests/test_0bv.py`（新）。
  - 設計書：`docs/systems/DATA.md`（第 4 節 `start_position` 一列）、`docs/systems/LEWD_SYSTEM.md`（3.5 節第三點「體位」一條）。
  - 測試：`engine/tests/features/0bv-start-position.test.ts`（新）；`engine/tests/features/M2-scene.test.ts` 的「起始的體位」一條照新規則改；`engine/tests/features/M4-scene-solo.test.ts` 加單人姿勢認名字一條。
- 不可以做的事：不改核心；不動 `ui/`（含 `engine.ts`）、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不變式寫「(待編號)」。
- 最高準則：不審核、不改寫玩家匯入或寫的任何東西。轉換器只把「體位名」換成 id（格式轉換）；引擎不替任何內容擋、不改。內容篩選（玩家自己關掉的標籤）照舊：關掉的體位不開。

## 一、現象

bq_jo_3「用平穩的口氣下令」（資料 `start_position: 跪姿`）6 場都開成 `pos_face_to_face`；os_selin「靠牆」同樣。

## 二、查證（根因有兩層）

1. **資料有寫，沒被丟掉**：`adult_scene.start_position` 在正式包裡是有的（bq_jo_3 兩個選項是「跪姿」、「騎乘」；os_selin 是「靠牆；她用主播的明亮聲音一直講到最後一句」）。`sceneSetupOf`（0br）、gate 的 `applyGate`（0bu；`{ ...spec, nature, gate, goal?, circles? }`，沒碰 `start_position`）、`curtain/fall.ts`、`director/body.ts` 都原樣帶著，**不是它們蓋掉的**；gate 的 AI 也沒有交體位的欄位。
2. **層一：值是體位「名」，引擎只對 id**。整個正式包 250 處 `start_position`（任務 190、事件 60）全部是中文名（「並躺」「面對面」「跪姿」……，其中 20 幾處後面還接「；她……」的說明文字），體位的 id 是 `pos_kneel`、`pos_wall`……。開場是 `knownAll(...).find((x) => x.id === o.start)`，名字永遠對不上，一律退回第一個基本體位（`pos_face_to_face`）。設計書（ADULT_EVENTS 第 6 點、BOND_QUESTS 1.1）要求資料寫夜課的體位名，所以資料沒錯、也不該要求內容作者去查 id；轉換器沒轉，引擎也沒認名字。
3. **層二：開場只收「全圈都會」的體位**。`knownAll` 是基本體位加上夜課技能開放的；正式包 14 個體位只有 3 個是基本的（面對面、從後面、並躺），其餘（跪姿、騎乘、靠牆、膝上、交纏、抱起來……）要先學夜課技能。剛開局的主角一個都沒學，就算名字對上了，寫「跪姿」還是會退回面對面。250 處裡寫基本體位的只有 98 處（並躺 50、面對面 41、從後面 7），其餘 152 處（騎乘 36、靠牆 30、膝上 30、交纏 20、跪姿 14、抱起來 12、夾在中間 8、綁縛 1、三王一后・騎乘 1）剛開局的玩家都沒學過。
   - 設計書沒有說開場體位要玩家先學過：DATA 只寫「起始的體位」；LEWD_SYSTEM 3.5 節「體位靠技能開放」講的是「換得出來」（切換）。「寫了而且全圈都會才用」是 M2-scene、M4-scene-circles 工單自己定的，寫在程式與一條測試的標題裡，不是設計書。

## 三、做法

- 引擎（`startPositionOf`）：資料寫的起始體位依序對：id；體位名；名字後面接「；」「（」「，」等說明時取前面那段名字。對上的那筆體位只要人數對得上這一圈、玩家的內容篩選沒關掉它，就用它開場，**不要求主角與對象學過**（開場體位是資料寫好的場景設定；學過與否只管之後「換得出來」的清單，換走之後想換回來照舊要會）。對不上（沒寫、查不到、人數不符、被內容篩選關掉）才退回第一個全圈都會的基本體位，和以前一樣。單人姿勢（`solo_pose`）也認名字。
- 轉換器（`lib/start_position.py`）：合成總包時，所有種類裡的 `start_position` 若是體位名（含後面接說明），換成體位 id；說明文字不進欄位（欄位本來就沒有地方讀它），逐筆原值與新值寫進 `out/start_position.records.json`。對不上任何體位的原樣留著、記進同一份紀錄的 `unresolved`。引擎認名字，所以玩家寫的包照舊可以寫名字。
- gate：不動。`GATE_RULES` 與 scene_gate 的輸出欄位沒有體位；`applyGate` 的 `{ ...spec, ... }` 本來就保留。測試鎖住。
- 設計書：DATA 第 4 節的 `start_position` 一列寫明「體位 id 或體位名；寫了就照它開場，不要求學過；人數對不上或被內容篩選關掉才改挑基本的」；LEWD_SYSTEM 3.5 節三、體位 加一條。

## 規格問題（請總指揮裁決）

「開場體位不要求學過」改了 M2-scene 工單與測試定的舊行為（「對方不會就改挑基本的」）。理由：不改的話，正式包 250 處裡約 6 成（152 處）對剛開局的玩家沒有效果，Q9 等於沒修。要退回舊規則只要把 `startPositionOf` 的候選改回 `knownAll` 一行；請決定後記進 DECISIONS。

## 測試

- `engine/tests/features/0bv-start-position.test.ts`：整包掃描（正式包所有 `start_position` 都對得上體位、人數與第一圈一致、值是 id）；`startPositionOf` 的單元（id、名、帶說明、查不到、人數不符、內容篩選關掉）；正式世界 bq_jo_3「用平穩的口氣下令」成功開場是 `pos_kneel`、「讓她反過來叫你長官」是 `pos_ride`；os_selin 的選項開場是 `pos_wall`；gate 的 AI 交 nature／circles 之後 `applyGate` 出來的 setup 仍帶 `start_position`；AI 關閉（fixed）同樣；單人姿勢認名字。
- `tools/import/tests/test_0bv.py`：換 id、帶說明的取前段、對不上的留著並記錄、整包沒有剩下的名字。

## 請測試 session 重驗

1. bq_jo_3「用平穩的口氣下令」：場景開局體位應是跪姿（`pos_kneel`），開場那句交代寫「跪姿」；「換我立正」同樣；「讓她反過來叫你長官」是騎乘。
2. os_selin「點鏡頭前的那一個，讓賽琳背靠牆」：靠牆（`pos_wall`）；另一個選項交纏。
3. 玩家把「服從」之類標籤關掉再開 bq_jo_3：這一場退回基本體位（內容篩選照舊生效）。
4. 開場之後切換體位的清單仍只列主角學過的；換走之後想換回「跪姿」要先學對應夜課。
