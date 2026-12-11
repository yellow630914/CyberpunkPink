# 0g8：誘惑成功之後，引擎先判斷「可能」才問 scene_gate

- 交給：cpp-feature
- 來源：使用者 2026-12-10 裁決「照規格補上」；0g4 發現的欠帳（dev/work/0g4-adult-scene-path.md「還沒做」、dev/adr/0087 第五節）
- 規格出處：NPC_SYSTEM 6.5 節、LEWD_SYSTEM 3.1 節、AI_TASKS 3.5 節
- 驗收測試：`engine/tests/features/0g8-seduce-gate.test.ts`
- 不變式：3006

## 規格怎麼說

誘惑成功時，引擎判斷「可能」——雙方都在可以發生的地方、對方的親密度 20 以上或對方的傾向與情境相合、內容篩選允許——才送 `scene_gate`；不可能就不問、不進場景（NPC_SYSTEM 6.5）。AI 關閉時不進，只有親密度的變化。

## 怎麼判斷（做了什麼）

判斷在 L6（`engine/src/features/npcs/seduce.ts`，從 `features/npcs` 匯出 `seduceGate`、`sharedTendency`、`SCENE_AFFINITY`、`SEDUCE_KINDS`）：純函式，不改狀態，不 import 別的功能（別人的資料只經條件 `tendency_tag`、`style` 讀）。外殼只照結果：

- `engine/src/shell/ai/sceneChains.ts`：新增 `seduceGateOf(ctx)`（取 `sceneStateOf` 的狀態，也就是起手「認識」套完、行動還沒結算的那一份）與 `impossibleNotice(ctx)`；`gate_possible` 多一個條件 `seduceGateOf(ctx)?.possible !== false`；`apply` 在沒進場景時，scene_gate 是 `skipped`（沒問）就試 `impossibleNotice`。`AdultActionInput.maybe` 的註解改寫（沒給時誘惑由引擎判斷）。
- 沒改核心（L0～L5）、沒改提示詞資料（所以沒有版本號變動）、沒改 `ui/src/stores/engine.ts`、沒重建 pack.json。

可能 ＝ 下面任一：

1. **親密度**：對方對主角的親密度 ≥ 20。看這一次行動開始之前的值（誘惑成功自己加的 +3 不算進來）。
2. **傾向相合**：對方「有」或「深」的傾向標籤（心底的「潛在」不算）至少一個，也是主角的傾向標籤（有或深）或主角現在穿著的風格。

不可能時：不問 scene_gate（鏈上 gate 步驟是 `skipped`）、不進場景、日誌（報告 `clamps`，path `chain.gate`）寫「這一次沒有進場景：<名字>和你還不夠熟（親密度 N，要到 20 以上），你們也沒有對得上的傾向。」。句子不寫出對方有哪些傾向。

不經過這一步的：不是誘惑的行動；`maybe` 由呼叫端給的；行動帶明寫的場景設定（`scene`：性交易、場所的工作、寫好的事件）；多人 `with`；對象查不到、不是 npcs 的人；沒載入 npcs 功能。歡場出身的代班（事件 `gate: fixed`）本來就不走 `adult_action`，不受影響（0g4 路 A 全綠）。

AI 關著（總開關關、或場景 AI 設成 off）：行為不變，不問、不進、也不多寫那一行（日誌那一行只在「AI 開著、本來會問」時寫）。

## 暫定（規格沒寫清楚的）

- 「情境」讀成主角自己的傾向與穿著（LEWD_SYSTEM 1.1 節：NPC 的反應「標籤相合的人更容易親近」、服裝「穿著對方有的風格」；場景契合也是數雙方共有的標籤）。沒有別的「情境」資料可讀。
- 「潛在」的傾向不算（本人還沒察覺）。
- 看行動開始之前的親密度；若要把這一次的 +3 算進去，門檻實際變成 17。
- 20 寫成常數 `SCENE_AFFINITY`，沒放進規則表 `npc_interact_rule`（要放要動 data 與 schema，沒有必要先做）。
- 「雙方都在可以發生的地方」：互動本來就要相鄰（`interactBlock`）；沒有「哪裡不能發生」的資料，這一步不另外檢查。
- 「內容篩選允許」：誘惑按鈕與 scene_gate 的清單本來就會刪，這一步不重複。
- 規格表（NPC_SYSTEM 6.5、AI_TASKS 3.5）沒有寫「傾向相合」的精確定義與日誌那一句，設計書要跟著補（由總指揮同步）。

## 測試

- 新：`engine/tests/features/0g8-seduce-gate.test.ts`（20 條）：親密度 19／20 邊界（npc_seduce 與 flirt）、20 且 AI 說不進（日誌是 AI 的理由）、傾向相合（有、深、潛在不算、不相合三種、穿著風格）、判定沒成功不寫、AI 關（總開關、場景 AI off × 親密度 0／19／20／40）不變、`seduceGate` 純函式（null 的情形、不改狀態）。
- 調整：誘惑之前先把親密度設到 20（`meter` set；街上生的人先 `meetNpc`）——`0g4-adult-scene-path.test.ts` 路 B 的兩條、`0aq`、`0aw`、`0bi`、`0ca`（這幾條要驗的是 scene_gate 之後的事）。
- 後果：新角色親密度 0，誘惑成功也不會進場景；測試 session 的 B 路要先養關係（聊天、送禮到 20）或找傾向相合的人。
