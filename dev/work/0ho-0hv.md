# 0ho-0hv：內海戰鬥的構裝顯示、內海的去處與說明
- 交給：cpp-feature＋cpp-ui（合併工單，一個代理做完）
- 目標：①（0ho，原 0ex ①②③）內海戰鬥紀錄的構裝名只包一層、帶潛開戰說誰帶誰潛、行動圓環看得出哪格是換構裝、攻擊因破損灰掉時說可以換；②（0hv，原 0fo C5～C9）找得到潛艙店、潛入後畫面說清楚在網內、簾後館不再每項都叫你登出、迷宮館說明不矛盾、網內可以染 SKIN。
- 規格出處：CYBERSPACE 2.2～2.4 節（接入點、潛入）、2.3 節（被帶潛）、4.3 節（SKIN）、8.2 節（迷宮館）、8.8 節（簾後館）；docs/log/DECISIONS.md 2026-12-10（網內可以染 SKIN 的顏色）；dev/reports/review-old-queue.md 的 0ex、0fo 兩節；原始報告 0s-feature/net-event-free.md（C5～C9）。
- 可以改的路徑：`engine/src/features/netcombat/`、`engine/src/features/deck/`（構裝體名字）、`engine/src/features/dive/`、`engine/src/features/maze/ops.ts`、`ui/src/components/combat/`、`ui/src/dialogs/DiveDialog.vue`、`ui/src/dialogs/character/NetTab.vue`、`ui/src/lib/`（新增 netEscort、ringLabel，改 diveView、worldView）、新元件 `ui/src/components/NetBanner.vue`、對應的測試與 docs。
- 不可以做的事：改 `ui/src/stores/engine.ts`（另一張單獨佔）、改 `ui/src/screens/MainScreen.vue`（0hd／0hg 在改，下面附 patch 由總指揮接）、動核心 L0～L5、為審核處理玩家匯入的東西、為人稱加提示詞規則。
- 驗收測試：`engine/tests/features/0ho-0hv-net-display.test.ts`、`ui/tests/fix/0ho-0hv-net-ui.test.ts`（新增）；更新的舊測試見下。
- 新不變式（編號 3088，沒有動 `dev/invariants.md` 的編號表）：
  1. 內海戰鬥與修理報告給玩家看的句子，構裝名（資料裡已帶「構裝「…」」「程式「…」」「構裝體「…」」的框）不被再包一層。測試：engine 0ho-0hv-net-display 前四條。
  2. 武器構裝破損、身上還有沒破損的別把武器構裝時，灰掉的原因同一句帶「可以用「換構裝」換一把」；沒有別把就不帶。測試：同檔第四條。
  3. 潛入中放行 `commit:gear.dye`（網內可以染 SKIN 的顏色）；染一般衣物的條件在網內照舊不成立。測試：同檔 C9 兩條。
  4. 「這裡沒有接入點」的原因句列出全城有接入艙的店（同一區的排前面）。測試：同檔 C5。
  5. 迷宮館的擋下原因不把構裝名包兩層、不說「館方發的」。測試：同檔 C8。
  6. 行動圓環每格底下寫短名（去框、最多 4 字）；帶潛開戰的內海戰鬥畫面寫誰帶誰潛；潛入中提示條與簾後館按鈕、內海分頁的說明。測試：ui 0ho-0hv-net-ui。

## 工作紀錄

### 0ho（構裝顯示）
- ① 構裝名兩層：`netcombat/jam.ts`（破損、修好、帶著上一場沒修好的重創三句）、`actions.ts`（換構裝）、`tools.ts`（使用構裝）、`repair.ts`（付錢修理的摘要）全改用 `constructLabel`。連帶的同類：`deck/battle.ts`（構裝體打爛了）、`deck/body.ts`（構裝體修理的摘要與選項名）改用新的 `deck/model.ts bodyLabel`（正式包構裝體名字也帶「構裝體「…」」；功能之間不能互相 import，所以各寫一份同規則）；`maze/ops.ts` 的擋下原因也改（見 0hv C8）。repair 的「破損的構裝」（沒記是哪一件）照舊寫「「破損的構裝」」。
- ② 帶潛說明：引擎已有的那句只進主畫面日誌，內海戰鬥畫面讀 `battle.origin.ext.escort`（核心的 `battleEscortOf`）在行動區上方加一行「{帶的人}帶{誰}潛：借來的構裝槽只在這一場算數，打完就還。」（`lib/netEscort.ts`、`BattleBoard.vue` 的 `data-escort-note`）。沒有動引擎的報告或掛點。
- ③ 圓環：`ActionRing.vue` 每格底下畫短名（`lib/ringLabel.ts`，去框、最多 4 字；完整名稱還在泡泡與 aria-label），圖示縮到 25px、行動點字 11.5px 讓出一行。用 chrome headless 畫了 6／5／3 格的示意圖確認放得下。破損擋下的原因句改成「…戰鬥結束前用不了；身上還有別的武器構裝，可以用「換構裝」換一把。」（`netcombat/actions.ts weaponBlocks`；不寫按鍵號，按鍵號會變）。

### 0hv（去處與說明）
- C5：`dive/options.ts` 新 `diveSpots`（匯出）：讀內容的街區設施表與設施種類（functions 有 dive），列「區・街區的「店名」」，現在站的同一區排前面，最多列 4 處。「這裡沒有接入點」那句後面接「有接入艙的店：…」。注意這不是路網上的「最近」，只是同區優先（dive 不能 import world）。
- C6：沒有動主畫面（見下面 patch）。新 `components/NetBanner.vue`（讀 `e.dive.view()`、`e.world.view()`，句子在 `lib/diveView.ts diveHere`）、`diveExitLock`、`lib/worldView.ts exitList(world, lock)`。實情：正式包的內海去處只有「鯨落」與條件式的「渡口」，沒有大街或港灣，潛入後人還站在身體躺的實體街區，所以報告看到的「內海的大街」是 AI 自己編的；提示條就是把「你在網內、這張街區圖是現實的、不能走、去處在『去處與登出』」說清楚，出口灰掉並寫原因。
- C7：`DiveDialog.vue` 簾後館按鈕：沒有有效會員證（沒會員、被停權）時用 ReasonButton 灰掉，原因「入會的面談與口味單要在現實辦，先登出再去簾後館」；有會員照舊開（引擎本來就放行報名、加演、落幕）。
- C8：迷宮館。原因是前後矛盾：說「館方發的比賽版」，卻要玩家自己登出裝好。引擎實際要求的是隊上先裝好比賽版構裝，所以改文字去配合引擎：`maze/ops.ts` 兩句擋下原因拿掉「館方發的」並說明構裝是什麼、要先登出裝好；`DiveDialog.vue` 說明與 `lib/diveView.ts bracketRule` 同步；擋下原因的構裝名不包兩層。
- C9：`dive/index.ts DIVE_ALLOW` 加 `commit:gear.dye`。`NetTab.vue` 潛入中提示加「SKIN 可以換，顏色也可以染。」（原本只寫甲板、構裝與腳本唯讀）。
- 設計書：CYBERSPACE 4.3 節補「潛入中也可以染 SKIN 的顏色」；DECISIONS 加一筆。

### 更新的舊測試（只改字句的期望）
- `engine/tests/features/0e0-suggested-kit-deck-slots.test.ts`：破損原因句多了換構裝提示。
- `engine/tests/features/M3-maze.test.ts`、`M3-maze.whitebox.test.ts`：「館方發的／館方的比賽版」改成「比賽版」。

## 測試結果
見交回報告。

## 給總指揮的 patch（MainScreen.vue；`ui/src/stores/engine.ts` 沒有需要改）
`MainScreen.vue` 目前 0hd／0hg 在改，所以沒動。要接的兩處（不需要 store 新讀法，`e.blockOf` 已匯出）：

1. script：
```ts
import NetBanner from '../components/NetBanner.vue'
import { diveExitLock } from '../lib/diveView'
// exits 那行改成：
const exits = computed(() => exitList(w.value, diveExitLock(e.dive.view(), w.value.block?.id, e.blockOf('grid.move'))))
```
2. template：在左欄街區圖那一段（`<GridMap v-if="grid" … data-block-map>` 之前，即 `qstrip` 那一行之後）放 `<NetBanner v-if="diving && !netOn" />`（`diving`、`netOn` 主畫面已有）。出口的灰掉原因 0hd 已經會直接寫在按鈕下面（`exit-why`），所以這個 lock 會自動顯示。

## 要總指揮決定／注意的事
1. **迷宮館新手組在正式包裡進不去**：`maze/model.ts` 預設 rookie `own: false, kit: []`，正式包沒有 `maze_rule`，也沒有任何「比賽版」構裝，所以新手組永遠報不了名（每件構裝都算 bad）。規格（CYBERSPACE 8.2、ITEMS 11.1）寫「館方發的比賽版」，引擎沒有「報名時發給你」這一步。我只改了文字去配合引擎。要不要補（規則表加 kit 與比賽版構裝內容，或引擎在報名時發）請決定；這是 0hv C8 的根。
2. **潛入中改化身（`commit:deck.avatar`）也不在 DIVE_ALLOW**：CYBERSPACE 4.1／4.3 寫化身的詞條「在網內街區的 SKIN 店改」、外觀描述「隨時可以改」，但活動擋下一切。沒有照辦（工單只說染色，使用者裁決也只說染 SKIN 顏色），請決定要不要一併放行。
3. C5 的「最近」只是同區優先。若要真的依路網距離排，要 world 的功能提供，dive 不能 import。
4. 圓環圖示縮小（.0586 → .0488）影響現實戰鬥的圓環，只做了示意圖確認，沒有在真遊戲裡截圖看。
