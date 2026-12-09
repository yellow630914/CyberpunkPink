# ADR 0079：成人場景說的話記在那一句（`SceneLine.said`）；整場結束的報告 `input` 收整場說過的話；寫正文的 `<report>` 帶 `input`

- 工單：dev/work/FIX-scene-said.md（dev/待修清單.md 0ab；dev/work/FIX-ui-2.md 的 0t 引擎部分）
- 日期：2026-12-09
- 不變式：2732～2736（dev/invariants.md「FIX-scene-said」）
- 要改的：
  - 外殼（架構師已改）：`engine/src/shell/narrated.ts` 的 `narrateInputOf`、`engine/src/shell/game.ts` 的 `reportNarrateInput`。
  - 場景功能（cpp-feature）：`engine/src/features/scene/` 的 model.ts、play.ts、end.ts、view.ts；`engine/data/prompts/shared/blocks.json` 的 `adult_scene` 一行。
  - 介面（cpp-ui）：`ui/src/stores/engine.ts` 的 `scene.lines()`。
  - 不動：核心、存檔格式的版本、讀檔修復、變更種類。

## 背景（根本原因）

1. **說的原文只活在一步裡**。`play.ts` 的 `talk()` 把主角說話的原文放進 `Play.said`（前 200 個 UTF-16 單位），那一步的報告 `input` 是它（`stepDraft`）。整場紀錄（`ext.scene.lines`）與那一拍都只寫「你對安說了幾句話。」。
2. **整場的正文讀不到原文**。成人路由的寫正文在場景結束時寫一次（AI_TASKS 3.8 第 6 步），讀的是 `logBeats`（整場紀錄的每一句）。紀錄裡沒有原文，所以讀不到。
   - `endDraft` 的 `if (p.said) d.input = p.said` 只收**結束那一步**說的話。預設的 `closing` 路由結束那一步通常是「停下」或對方的回合，沒有說話。
3. **就算有 input，寫正文也看不到**。外殼的 `narrateInputOf` 做 `<report>` 時只放 kind、action、actor、outcome 等，**沒有放 `draft.input`**。
   - 自由行動的寫正文自己的 build 放了，所以不受影響。
   - 走外殼的鏈都受影響：場景收尾、`sceneAi: 'off'` 的 text 路由、事件的結果。
   - 續寫與重寫（`reportNarrateInput`）也一樣沒放。
4. **只有 `sceneAi: 'full'` 收得到**：每一步的 `scene_talk` 把原文送給 AI 回應。但整場的正文照樣讀不到。
5. **介面在配對文字**。FIX-ui-2 為了在「這一場」把原文寫在說話那一行底下，拿 `scene.act` 報告的 `input` 去對那一步 timeline 的 talk 拍的文字。這是 0t 的權宜做法。

戰鬥：沒有同樣的洞。戰鬥沒有說話這種行動（COMBAT_SYSTEM 1.3 節；`BattleInput` 只有 `action`、`target`、`pick`）。玩家唯一寫的字是結束時的導演意圖（`finishBattle` 的 `direction`），已經送進寫正文的 `<direction>`。

## 決定

### 一、說話的那一句帶原文（`SceneLine.said`）

- `SceneLine` 多一個選填的 `said?: string`。只在**主角說話而且寫了字**的那一句才有。
- 收下的樣子是 `saidText(text)`：
  - 沒寫或全是空白的是 `undefined`。
  - 超過 `SAID_LEN = 200` 字只留前面。照字算（`Array.from`），不切開一個字。這是 scene_turn 一句、寫法指令的同一個上限。
  - 其餘原樣：不去頭尾空白、不篩選。
- `Play.line()` 多一個參數 `said`。有的話：
  - 寫進那一句；
  - 寫進那一拍的 `data.said`（和原本的 data 合併）。
- `text` 不變，照舊是中性的一句。原文不放進 `text`，因為顯示、圖片提示詞、別的鏈都讀 `text`。
- 那一步報告的 `input` 照舊（現在是 `saidText` 收下的樣子，原本是 `slice(0, 200)`）。
- 不收原文的：
  - 對方的說話行動（AI 或程式替對方選的，沒有玩家寫的字；就算行動帶了 `text` 也不收）。AI 給對方的台詞是 scene_turn 的 `line`，本來就以 `text` 進紀錄（`index.ts` 的 `addEnvLines`），不需要 `said`；
  - 主角用說話的夜課技能、沒寫字的（那一句是「你對安說了「技能名」。」）。寫了字的照樣收，和以前那一步報告的 `input` 一樣；
  - 舊存檔裡的紀錄。
- `upgradeScene`（第一版轉第二版）的 lines 保留 `said`：同一份狀態讀兩次不會掉。
- `sceneView` 的 `lines`（`LineView`）多 `said`，介面直接讀。

### 二、整場結束的報告 `input` ＝ 整場說過的話（`sceneSaid`）

- `endDraft` 與 `soloEndDraft` 的 `input` 改成 `sceneSaid(p.s)`。紀錄裡帶 `said` 的那幾句照順序排，一句一行。一句都沒有就不寫 `input`。
- 超過 `SAID_KEEP = { head: 5, tail: 10 }` 句（⚠ 暫定）時：
  - 留頭 5 句、尾 10 句；
  - 中間一行「（中間略過 n 句）」。
  - 這和寫正文的 timeline 留頭尾（`clipBeats`）是同一種做法。
  - 最壞 15 × 200 字加一行，不會撐爆寫正文的請求。
- `stepDraft` 不變：每一步只帶這一步說的那一句。
- `logBeats`（`scene.end` 的 timeline）：說話那一句的 `data` 帶 `said`，字照舊。
- 所有結束方式都一樣：
  - 玩家停下、契合太低、主角失神、步數用完；
  - 被外面的事打斷（`sceneInterrupt`）；
  - 單人場景（`soloEndDraft`）。
- 三條路由都一樣：`closing`、`full`、`off`（text 路由走 `commitNarrated`）。
- 整場紀錄本來就只留最近 `MAX_LINES = 300` 句。超過的話最早說的話跟著那一句一起掉。這和整場正文本來就只看得到這 300 句一致，不另外存。

### 三、寫正文的 `<report>` 帶 `input`（外殼）

- `narrateInputOf(draft)` 的 report 加 `input: draft.input`（有才有）。
  - 和自由行動寫正文的 `<report>` 同一個鍵。
  - 寫正文的提示詞照舊把 report 放進 `<report>` 與 `<input>`。
  - 草稿沒有 input 時請求逐位元組不變。
- `reportNarrateInput(report)`（續寫、重寫）也帶 `report.input`，這一步的 user 和第一次寫的一樣。
  - 順帶補上自由行動的續寫與重寫：以前也沒帶原話。
- 酒館預設的 `{{lastUserMessage}}`（`stChatOf`）原本就先讀 `report.input`。場景收尾有原話時，user 是整場說過的話；沒有時照舊是寫法指令或行動摘要。PROMPTS 2.6 的「沒有玩家原話的鏈」改寫成這樣。
- 對話紀錄的那一樓（`reportUserLine`）原本就讀報告的 `input`。場景結束那一樓的 user 從此是整場說過的話。

### 四、提示詞：`adult_scene` 一句

`engine/data/prompts/shared/blocks.json` 的 `adult_scene` 在「整場寫一次」之後加一行（PROMPTS 7.4 第 2 點同步）：

> report 裡有 input 時，那是主角這一場說出口的話（玩家寫的原文，照說的順序，一行一句）：照原文寫進經過，放在紀錄裡主角「說了幾句話」的那幾拍；不改它的意思，也不替主角多說別的。

這一行在可改的範圍，使用者可以改、可以恢復預設。資料夾是 `engine/data`，所以列進工單，請總指揮確認。

### 五、存檔相容

- `said` 是選填的。舊存檔的紀錄沒有它，當成那一句沒說原文。
- 結束的 `input` 只收有的那幾句，全沒有就不寫。
- 不加讀檔修復、不升版本、不從舊報告的 `input` 回填。舊的 `scene.act` 報告可能已經封存或被收回，回填會配錯句子。
- 存讀一輪之後 `said` 照樣在：它是 `ext.scene` 的一般欄位。

### 六、介面

`scene.lines()` 改讀引擎那一句的 `said`。不再拿 `scene.act` 報告的 `input` 去配 timeline 的字。

- 原本的配對在兩步說同一句中性的話（同一位對象）時要靠順序配。
- 報告封存、收回後也配不到。

## 沒選的做法

1. **把原文寫進那一句的 `text`**（「你對安說：『……』」）。
   - 好處：整場正文、介面不用改就看得到。
   - 不選的原因：
     - `text` 是程式寫的中性句子。圖片提示詞、場景面板、各種鏈（sex_record、relate 的 `<settle>`）都讀它，玩家的原文會流進它們。
     - 介面已經把原文另外寫在那一行底下（FIX-ui-2），會重複。
     - 舊存檔的紀錄也不會有。
2. **只在結束時把結束那一步的 Play 的 `said` 改成「整場最後一句」**：只解決一半，前面說的話一樣丟掉。
3. **新開一個 `<said>` 標籤或報告欄位**（不用 `input`）。
   - 不選的原因：要動寫正文的 build、PROMPTS 的標籤表、酒館的 user 規則。
   - `input` 在報告裡的意思本來就是「玩家這一回合的輸入原文」。場景結束這一步的「這一回合」就是整場，自由行動也走這一個鍵。
4. **不截頭尾、整場全收**。最壞是 MAX_LINES 300 句 × 200 字，寫正文的請求會被說話撐大。頭尾截取和 timeline 的做法一致。
5. **讀檔時從舊的 `scene.act` 報告回填 `said`**。報告會封存、收回、被重寫取代，配對不可靠（第六節）。舊存檔少的只是當時那一場的原文。
6. **戰鬥也加說話**：戰鬥沒有這種行動，不是這張單的範圍。

## 後果

- 預設 `closing` 模式下，整場正文收得到玩家整場說的話。`full` 與 `off` 也一樣。
- 外殼所有走 `narrateInputOf` 的寫正文，只要草稿帶 `input`，AI 都看得到。今天只有場景的 step、end 帶。事件的結果、戰鬥結束不帶，請求不變。
- 封存的日誌列（`LogArchiveRow`）原本就顯示報告的 `input`。場景結束那一列會出現整場說過的話。
  - 那裡的 `.said` 沒有 `white-space: pre-line`，換行會擠成空白。
  - 不在這張單的範圍（介面另一處），交回給總指揮決定要不要補。
- `SAID_KEEP` 的數字是暫定。實際玩過說話很多的場景再調，改的是 `model.ts` 的常數。
- 結果任務（reward、relate、sex_record、sink、tendency）沒有改，照舊只讀程式的結算與場景紀錄的字。H14 說的「玩家的原話」在場景收尾仍拿不到。要不要也送給它們留給總指揮決定，會動 `sceneTasks.ts` 的 prompt 與 PROMPTS 的表。
- `said` 只給主角。哪天要讓玩家替對方寫台詞（多人場景操控隊友），照同一個欄位收，`sceneSaid` 要改成只收主角的或標出是誰說的。
