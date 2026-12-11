# 0id：批五複驗沒過的返工（置物箱、打工後事件、成人場景）

- 狀態：做完，待總指揮驗收；不 commit、不 stash。
- 來源：測試分支 `dev/reports/0s-verify/batch5-home-shops.md`（問題 1、3）、`batch5-scene.md`（N1、N2）。
- 最高準則：全程沒有新增任何審核；沒有掃詞、沒有處理玩家匯入或寫的東西。
- 沒有動 `ui/stores/engine.ts`、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`。

## 1. 置物箱（0hs）

原因：
- 自己穿的那一列沒有「穿著中」：`StashPanel.vue` 的 `wearerNames` 只讀名冊上的夥伴，主角自己穿的沒算進去（背包視窗自己穿的靠「卸下」按鈕標示，這裡沒有）。
- 夥伴穿著的「放 1」還能按：引擎 `stash.ts` 的 `wornValues` 只看 `state.party` 與主角；夥伴留在別處（例：賭船）不在 `party` 裡，她身上的衣服就沒被算進去，放進箱子後 `gear/stale.ts`（看全部角色）才把她身上的清掉，「奈奈身上的…已經不在背包裡了，脫下來了」。
- 人在賭船（不在家）：引擎本來就擋（`reachBlock`：「要在家的地圖裡才能存取，先進門。」）；報告裡「人在賭船」的是夥伴，不是主角。這次補了測試鎖住：主角出門之後存不了。

改法：
- `engine/src/features/home/stash.ts`：`wornValues` 改看全部角色（`party`、主角、`state.actors` 所有鍵），和 `gear/stale.ts` 同一個範圍。夥伴在不在身邊都擋；理由句照舊（「…正穿戴在身上，先脫下來才能放進箱子。」「有 N 個穿在身上，能放的只有 M 個」）。
- `ui/src/components/home/StashPanel.vue`：新增 `selfWorn`（讀 `e.gear.dress()` 的主角：格子與帶著的）；`wornBy` 把自己算進去；自己穿的寫「穿著中」，夥伴的寫「穿著中（名字）」，兩者都有寫「穿著中（你、名字）」。

## 2. 打工後跳事件，「剛才的打工」寫事件開場

原因：`WorkDialog.vue` 的 `shift()` 用 `lastReport(r)` 取報告；這一步提交的報告裡，打工之後跟著事件開場的報告，「最後一份」就是事件的，所以 recap 與結果區都寫成事件開場。

改法：`ui/src/dialogs/WorkDialog.vue`：先找這一步裡 `action === 'work.shift'` 的那份報告（沒找到才退回 `lastReport`）；timeline 沒有句子時退回 `outcome.summary`。toast 也用這份。

## 3. 成人場景

- N1 誘惑擲骰沒顯示：原因是 `ui/src/lib/scene/sceneBefore.ts` 只看 `scene.start` 的「前一份報告」。誘惑花 30 分鐘、餘韻在裡面退掉，引擎多一份 `kind: 'system'`（`character.afterglow`）夾在誘惑與場景之間，被當成「前一份」，沒有擲骰就不顯示。誘惑那次真的有擲（日誌有）。改法：往前跳過 kind 是 `system` 的背景報告（不跳 `scene.*`），找到真正的那一次互動。
- N2 ①順序：`AdultSceneScreen.vue` 的 `lines` 刻意 `reverse()`（新的在上）。改成照發生順序：舊的在上、新的在下（同一回合內也是），標題寫「（舊的在上、新的在下）」，新的一句進來捲到最底。
- N2 ②同句連續重複：`lines` 把同一回合、同一個人、文字（與說話原文）一模一樣的連續句子合成一行，後面標「（×N）」。
- N2 ③填充句與系統用語：
  - `engine/src/features/scene/play.ts` 的 `line()`：`end_turn`（「你等著對方。」「某某等著。」）不再進整場的每回合一句（`s.lines`，也就不進整場文字的素材）；這一步的紀錄（beats）照寫。
  - 換體位（一對一與單人兩處）：「換成從後面。連接全部重來。」→「琥珀換成從後面，重新找位置。」（有留下的連接：「…重新找位置；多出來的部位還連著。」），有主詞。
  - 換圈：「…走向…。連接全部重來。」→「…走向…，重新找位置。」；叫人：「你把某某叫了過來，重新找位置。」
  - 「你掌握了節奏。」「琥珀順著你的節奏迎上來。」「琥珀閉上眼，慢了下來。」「…放慢下來，吊著你。」這幾句是敘述句，**沒改**；重複的問題由 ② 合併處理。要不要再改寫成別的說法請總指揮／使用者決定。

## 改了哪些檔
- engine：`src/features/home/stash.ts`、`src/features/scene/play.ts`。
- ui：`src/components/home/StashPanel.vue`、`src/dialogs/WorkDialog.vue`、`src/lib/scene/sceneBefore.ts`、`src/screens/AdultSceneScreen.vue`。
- 測試：`engine/tests/features/M5-home-furnish.test.ts`（新增夥伴不在隊裡、主角出門的一條；沒有動既有的）、`engine/tests/features/0hr-scene.test.ts`（新增「等著」不進每回合一句）、`engine/tests/features/M2-scene.test.ts`（斷言字 `連接全部重來` → `重新找位置`）、`ui/src/lib/scene/sceneBefore.test.ts`（新增夾著餘韻報告）、`ui/tests/home/M5-ui-home.test.ts`（新增原始碼斷言）。

## 新不變式
- 3128：置物箱擋穿著的東西，範圍是全部角色（夥伴不在身邊也擋），和 `gear/stale.ts` 一致。
- 3129：場景確認框的誘惑結果跳過夾在中間的系統報告（餘韻退掉）。

## 驗證
- `engine` `npx tsc --noEmit`、`ui` `npx vue-tsc --noEmit` 無錯誤。
- engine：`tests/core/layers.test.ts`、`M5-home-furnish`、`M2-scene`、`0hr-scene`、`M4-scene-solo／net／circles／close`、`M7-small-1／2`、`shell/M4-scene-ai`、`FIX-scene-log`、`FIX-scene-said` 全綠。
- ui：`src/lib/scene/sceneBefore.test.ts`、`tests/home/M5-ui-home`、`tests/scene`、`tests/fix/{FIX-scene-said,FIX-ui-2,0hd-misc-ui,0gz-0gj-0gg-ui}` 全綠。

## 給測試 session 的重驗步驟
1. 置物箱：舊港開局，擺衣櫃，打開箱子。自己穿的連帽T、工裝褲那列有「穿著中」，「放 1」灰；夥伴（奈奈、雷，即使人在賭船）穿著的那列寫「穿著中（奈奈）」，「放 1」灰、說明寫先脫下來。夥伴脫下之後才放得進去。不在家（出門後）打不開存取，存取寫「要在家的地圖裡才能存取」。
2. 打工後事件：蜂巢糰糧與二手衣攤連做到跳事件。事件視窗上方「剛才的打工」要寫這一班的結果（成功與否、領多少、雇主），不是事件開場。
3. 成人場景：①做完一場、餘韻還在時立刻對同一人誘惑，讓餘韻在那 30 分鐘裡退掉再進場景，確認框最上面要有誘惑的擲骰；②每回合一句：舊的在上、新的在下，自動捲到底；③同一句連續出現會合成一行「（×N）」，沒有「你等著對方」，換體位寫「琥珀換成從後面，重新找位置。」。

## 沒做的與順帶看到的
- 置物箱列出程式代號（`wpn_generic_pistol_frame_v1`、`arm_body_armor_1`…，報告問題 2）：不在本單範圍，沒改；原因看起來是 `nameOf` 用 `e.contentName('item', id)`，這些是零件／設計圖，不是 item 種類。
- `engine/src/features/trade/model.ts` 的 `wornCount`／`wornUid` 也只看 `party`＋主角，夥伴不在隊裡時她身上的東西可以賣掉，同類問題；不在本單範圍。
- 報告 N3（沉溺方向）、N4（來源「-100 5」黏在一起）、N5、N6 不在這張單。
