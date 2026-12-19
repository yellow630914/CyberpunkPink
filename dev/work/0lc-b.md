# 0lc-B：r42 重驗的三項（大請託算錯人、問做法不呼叫 AI、代名詞）

來源：測試 session 的 r42 報告第 1～3 項（`/tmp/claude-0/s/236196172884/scratchpad/r42.md`）。做的人：cpp-feature（子代理）；不提交；沒有動 `ui/src/stores/engine.ts`、委託／探索（0lc-A）、內海（0lc-C）；核心 L0–L5 沒動。

## 一、逐項：原因 → 修法

| # | 原因 | 修法 | 改在哪 |
|---|---|---|---|
| 1 大請託算到小麥身上（對方還不認識你時） | 0kx-A 只補了算關係的 `report.target`，但條件是「對象已經在 `state.actors`」。不認識但就在這裡的人（固定 NPC 與生成的人）認識之後才是角色：互動的起手變更（`ActionKindDef.prelude` 的 `meetChanges`）才把他變成角色，而算關係與寫正文的請求用的是起手之前的狀態。結果：`cast` 只有隊友（小麥）、`report.target` 與寫正文的 `people`、`target` 都沒有他，AI 只看得到小麥，親密度、記憶、正文都算在小麥身上。冷卻（`npcs.did`）與規則表用 `args.target`，所以是對的；認識的人（阿蓮）已經是角色，所以也是對的。算回報本來就先套起手變更再驗證（`actionPrelude(...).after`），只有算關係與寫正文漏了。 | 新增 `peopleState(ctx)`：對象有而且還不是角色時，用套過起手變更的狀態；其餘情形原樣用現在的狀態（請求逐位元組不變）。`freeCast`、`relateInputOf`（`cast`、`report.target`、驗證用的 `state`）、`narrateInput`（`target`、`people`、`bystanders`）、`cast_present` 都改用它。自由行動與談判兩條鏈共用，所以兩條都好。 | `engine/src/shell/ai/freeAction.ts` |
| 2 對不認識的人「問做法」0 個 AI 請求 | **規格寫的刻意規則，但理由已經不成立，判為錯誤**。`npc_act` 的 `input` 在「不認識」時回 null（M7-ai-wiring-b 4.1 第 5 點、邊界測試寫死），`Game.readForm` 因此不發請求、直接回退路，`problems` 也是空的，所以畫面只寫「預設做法」沒有原因。但後來的互動規則讓不認識的人也能當面請託（起手才認識他：npcs `def.prelude`），做法卻要認識之後才問得到，兩邊對不上。 | 拿掉 `knows` 的條件：只有查不到這個人才回 null。認識前的 `cast` 寫親密度 0；其餘四段照舊。AI 失敗時 0kx-C 加的「失敗原因那一行」（`bigProblems`）本來就會顯示，不必另外補。**若總指揮認為不認識的人就是不該問，反過來做的辦法：還原 `ai.ts` 這一行，並在 `Game.readForm` 的 input 為 null 時回一條 `problems`（改 L7 外殼，不在本單範圍）。** | `engine/src/features/npcs/ai.ts` |
| 3 代名詞 | 名冊派工的標題 `派他去`（`AwayMenu.vue`）、大請託的結果名字 `答應，但要你記他一筆人情`（引擎常數 `DEAL_SUCCESS`，AI 的選項清單與畫面共用，不能依人而異）都是寫死的字；同一個面板上方的「想請{{ he }}」已經照性別（`heOf`）。專案既有的工具：UI 的 `heOf`（`lib/peopleView`，性別不明是「對方」）、引擎的 `pronounOfGender`（director，L6）。L6 功能之間不能互相 import，核心沒有共用的代名詞函式，所以引擎的固定句沒有辦法照性別，只能寫「對方」（0kx-C 的做法）。 | UI：有人的地方照 `heOf(e.people.npc(id))`（他／她／對方）；引擎固定句與沒有人的說明改「對方」。大請託的結果名字引擎寫「對方」，面板顯示時換成這個人的人稱（`outcomeName`）。見下面的清單。 | 見第二節 |

## 二、第 3 項改了哪些句子

UI（照這個人的性別）：
- `components/away/AwayMenu.vue`：標題 `派{{ he }}去`；契約分帳那一行帶人稱（`lib/awayView.ts` 的 `termsText(row, he)`，不給是「對方」）。
- `components/away/AwayLast.vue`：`（{{ 人稱 }}拿 N）`；說明的「加上對方的基本功」。
- `dialogs/TalkDialog.vue`：大請託的做法列「成功：答應，但要你記{{ he }}一筆人情」（`outcomeName`）。
- `dialogs/RosterDialog.vue`：叫回確認「這一週不能再派{{ 人稱 }}」。
- `components/contract/HolderPanel.vue`：持約人那一面所有「他」（事件頁、契約頁、身上被裝了什麼、分帳、解約的提示）。
- `components/TeachPanel.vue`：請教的「（{{ 人稱 }}最多教到 N 級）」「{{ 人稱 }}沒有什麼可以教你的」。
- `dialogs/RelationsDialog.vue`：「{{ 人稱 }}的模樣」「{{ 人稱 }}最近」。
- `dialogs/SocialDialog.vue`：「這件料已經對{{ 人稱 }}算過擅自發布了」。
- `screens/MainScreen.vue`：右欄提示「在上面「附近的人」點{{ 人稱 }}」；找守衛的備用句「現在不能找對方」。

UI（沒有特定的人，改「對方」或拿掉人稱）：`lib/contractView.ts`（對方可能抗命）、`lib/channelView.ts`（3 句）、`components/commission/ScoutTab.vue`、`components/home/ShopPanel.vue`、`ShiftBox.vue`、`channel/SidePanels.vue`、`channel/EpisodePanel.vue`、`opinion/PrepPanel.vue`、`image/PortraitFrame.vue`、`ImageSourceEditor.vue`、`curtain/CurtainRoom.vue`、`dialogs/WorkDialog.vue`、`dialogs/character/NetTab.vue`。

引擎（改「對方」；L6 沒有共用的代名詞函式）：
- `npcs/interact.ts` `DEAL_SUCCESS`；`npcs/nearby.ts` `NO_ACTION_WHY`（NPC_SYSTEM 與 invariants.md 的引用同步）；`npcs/ai.ts` 談判的 `goal` 預設句；`engine/data/prompts/samples/npc_act.json` 同步。
- `npcs/templates.ts` `hintText`：事件類的口氣原本固定「他」，改和另一種一樣照性別。
- `fixer/model.ts` `DISPATCH_HINT`（「到名冊上派人去盯梢」）、`fixer/hire.ts`（9 句）、`fixer/scout.ts`。
- `away/jobs.ts`（2）、`home/shop.ts`、`home/shopInstall.ts`、`home/lowprofile.ts`、`work/shift.ts`、`roster/model.ts`、`roster/ops.ts`、`channel/staff.ts`（2）、`channel/episode.ts`、`abilities/training.ts`（2）、`media/publish.ts`。
- `contract/held.ts`（2）、`contract/holder.ts`（14）、`contract/effects.ts`（5）、`contract/holderView.ts`。

**沒有動**（不是玩家對某個 NPC 的句子，或本單不碰）：戰鬥與內海的單位文字（敵人、守衛、單位沒有性別）、成人場景的句子（scene）、內容資料與 `content.generated.ts`（設計書的說明文字）、給 AI 看的 describe／提示詞、`ui/src/stores/engine.ts` 的三個 toast（`請他住進來`、`請他搬走`、`留他過夜`；0lc-D 在改，交給 0lc-D 或之後處理）、`explore` 的「找他」（探索，0lc-A）、`opinion` 的外包句子、`data/roster.ts` 等假資料。

## 三、需要的介面（給架構師）

引擎固定句想照性別，需要核心 L1 的共用函式（例：`pronounOfGender(gender)`，現在在 director 功能裡，別的功能不能 import）。有了之後把上面「對方」的引擎句改成照性別。不急。

## 新不變式（4292～4294）

1. （不變式 4292）**對不認識但就在這裡的人做大請託或自由行動：算關係與寫正文的請求用「套過起手變更（互動讓人認識他）之後」的狀態，`cast` 有他、`report.target` 是他（不是隊友）、寫正文的 `report.target` 也是他；對象已經是角色或沒有對象時請求和以前一樣**。測試：`engine/tests/features/0lc-b.test.ts`。（補強 4240：原本只在對象已經是角色時成立。）
2. （不變式 4293）**`npc_act`（問做法）的 `input` 只有查不到這個人才是 null；不認識但查得到的人也問 AI（`cast` 寫親密度 0）**。測試：`0lc-b.test.ts`。（**改到既有的 M7-ai-wiring-b 邊界測試**：原寫「不認識的人 input 是 null」，改成不認識也有四段；規格 M7-ai-wiring-b 4.1 第 5 點的「不認識回 null」作廢。）
3. （不變式 4294）**玩家看得到的人稱：UI 有人的句子照 `heOf`（他／她／對方）；大請託的結果名字、派工與踩點的指路、「沒有可以和對方做的事」等引擎固定句不出現「他」**。測試：`engine/tests/features/0lc-b.test.ts`、`ui/tests/fix/0lc-b.test.ts`。

## 受影響的既有不變式／測試

- 1330（附近的人折疊原因）的固定句改「對方」：`dev/invariants.md` 與 `docs/systems/NPC_SYSTEM.md` 的引用已改；測試 `M6-npc-people`、`M6-people-npcs`、`ui/tests/people/M6-people-ui` 的字串跟著改。
- M7-ai-wiring-b「npc_act：不認識的人 input 是 null」改成不認識也有四段（見新不變式 2）。
- 4249（0kx-C：派工、店長、預設做法的固定句不寫「他」）：這張單把同一個規則擴到更多句子。
- 只改字串的既有測試：`M4-training`、`M5-contract-link`、`M5-media-cut`、`M5-home-fix-review`、`M5-channel-shows`、`M5-channel-staff.whitebox`、`M2-roster`、`wb5b-contract`；ui 的 `M4-ui-contract`、`M5-ui-away-shop`、`M2-ui-commission`、`0ek-u-image-ui`、`M5-fix-ui`。
