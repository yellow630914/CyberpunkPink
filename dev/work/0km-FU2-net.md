# 0km-FU2-net：內海的戰鬥讀道具用法改經核心的 itemUseFor

- 交給：cpp-feature
- 目標：內海的「腳本」行動（features/netcombat）與 gear 帶進內海的快取格改讀核心的 `itemUseFor`，腳本與一般消耗品都能只寫分層的 `use`（`{ meat?, net? }`）；拿掉 deck 的暫時檢查。
- 規格出處：dev/adr/0128 第一節；docs/systems/DATA.md 7.9 節「道具在戰鬥中的用法」的「用法分層」那一條。
- 已經做好、不用再做（0km-FU2）：
  - 核心的 item 收只寫分層的 `use`（`engine/src/core/content/kinds.ts` 的 `itemUseProblems`）；
  - `engine/src/core/battle/itemUse.ts`：`itemUseFor(content, entry, modeId)` 回這個戰場用的那一份 `ItemUseDef`（`{ ap, ap_other?, target, range?, modes?, needs?, tag_required?, effects }`），用不了是 `undefined`；`itemUseLayered(entry)`；
  - combat 的 `useOf`、cyberware 的藥泵、netrun 的 `traceItemsOf` 已經改讀 `itemUseFor`。
- 可以改的路徑：
  - `engine/src/features/netcombat/actions.ts`（只改腳本那一段：`Script` 型別、`scriptsOf`、`scriptAim`、`scriptAimOf`、`net_script` 的 `picks` 與 `run`）；
  - `engine/src/features/gear/battle.ts`（只改 `quickFor`）；
  - `engine/src/features/deck/index.ts`、`engine/src/features/deck/state.ts`（拿掉暫時的檢查 `layeredScriptProblems` 與 ready 裡呼叫它的地方、兩處註解）；
  - `engine/tests/features/0km-FU2.test.ts`（把「腳本（script 標籤）暫時要寫 use 本身」那一條改成「只寫分層的腳本載得進來」）；
  - `engine/tests/pending/0km-FU2-net.test.ts`（做完搬到 `engine/tests/features/`，import 的相對路徑不變）；
  - `docs/systems/DATA.md` 7.9 節：刪掉「腳本暫時要寫 use 本身」那一句。
- 可以用的介面（核心，不要改核心）：`itemUseFor`、`itemUseLayered`、`ItemUseDef`（從 `'../../core'` import）。
- 要做的：
  1. netcombat：`type Script = { slot; entry: ItemEntry; use: ItemUseDef }`；`scriptsOf` 裡 `const use = entry ? itemUseFor(view.k.content, entry, view.battle.mode) : undefined`，沒有就略過（取代原本的 `entry.use` 與 `use.modes` 兩個判斷）；之後讀 `s.use`（`scriptAim` 的 `net.trace` 判斷、`scriptAimOf` 的 target／range、picks 的 `hint.target`、`run` 的 `effects`），不再讀 `entry.use`。
  2. gear 的 `quickFor`：內海（層不是 meat）時，物品要「這個戰場用得了（`itemUseFor` 不是 undefined）」而且「是明寫給這個戰場的」：`use.net` 有寫，或 `use.modes` 含這個戰場；沒寫 modes 的一般道具照舊不帶；腳本標籤照舊不帶（甲板帶）；`drone.net` 照舊帶。現實的分支不動。
  3. deck：拿掉 `layeredScriptProblems`（state.ts）、ready 裡的呼叫與 index.ts 檔頭那一行註解。
  4. 0km-FU2.test.ts 那一條改寫；DATA 7.9 那一句刪掉。
- 不可以做的事：改核心（`engine/src/core/**`）；改 `ui/src/stores/engine.ts`；改 `tools/import/*` 與 `engine/packs/*`（現有資料都還是舊寫法，不必改資料）。
- 驗收測試：`engine/tests/pending/0km-FU2-net.test.ts`（五條，現在全部失敗：前四條卡在 deck 的暫時檢查，拿掉之後 netcombat 讀 `use.effects` 會壞）；必須全部通過。另外跑 `tests/features/0km-FU2.test.ts`、`0km-W12.test.ts`、`0el-consumable-use.test.ts`、`M6-data-seams.test.ts`、`M3-netcombat*.test.ts`、`M3-deck*.test.ts` 與 `npx tsc --noEmit`。
- 完成時回報：改了哪些檔、測試結果；quickFor 的判斷有沒有讓哪一件正式包的物品進出內海的快取格變了（應該沒有：正式包沒有寫 `use.net` 的物品）。
- 之後（不是這張單）：這張做完，核心的 `ItemEntry.use` 型別才能改成老實的「use 本身，或只有分層」聯集（現在型別上 use 本身的欄位還是必填，因為 netcombat 直接讀；由 cpp-architect 改）。
