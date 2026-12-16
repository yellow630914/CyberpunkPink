# 0iu-A：遊戲中改內容篩選沒效果；藝廊預約按鈕

做的人：cpp-ui。不提交。

## 一、內容篩選

### 原因
- 引擎的篩選存在 `state.rules.contentOff`（核心的存檔規則，字串陣列；讀它的有事件、任務、生命軌跡、傾向、打工、流竄 AI 等所有 `contentOff.includes` 的地方）。建角時 `rulesFromUi(設定 store 的 s)` 把 `filterXxx === false` 的列轉成標籤寫進去。
- 設定頁「內容篩選」分頁（`SettingsDialog.vue`）的開關改的是 `s[r.k]`（設定 store，存 localStorage，只是**下一局建角的預設**），**從來沒有寫進當局的 `state.rules.contentOff`**。所以遊戲中切換對進行中的局沒有任何效果，重新整理也一樣；而且改過的值變成下一局建角的預設。
- 提示文字寫「內容篩選存在存檔裡」與實際行為不符。
- 引擎本來就有入口：核心的 `{ op: 'rules', patch }`（穿著鎖就是這樣改的）。不用補引擎接口。
- 順帶發現：`rules` 變更的驗證會拿「送進去的值」和 `sanitizeRules` 清過的值比，`contentOff` 清過是排序加去重，所以送沒排序的陣列會被拒（「存檔規則的值超出範圍或格式不對：contentOff」）。介面端送出前自己排序去重。

### 做法
- `ui/src/lib/engineView.ts`：`filterIsOn(contentOff, 列)`、`contentOffWith(contentOff, 列, 開或關)`。一列對到 `FILTER_TAGS` 的一組標籤；只增減那一組、別的標籤原樣留著；輸出排序去重。沒有任何規則判斷（能不能出現仍是引擎的 contentOff 比對）。
- `ui/src/stores/engine.ts`：新增 `contentFilter`：`off()`、`isOn(列)`（沒局是 null）、`set(列, 開或關)`（提交 `rules.content_off` 報告，內含 `{ op:'rules', patch:{ contentOff } }`，`turn:false` 不跑回合結束，可回退；被擋下回傳原因，例如戰鬥中）。
- `SettingsDialog.vue`：
  - 有局：顯示與點擊都走 `eng.contentFilter`（當局的篩選），不碰設定 store。
  - 沒局（標題畫面開設定）：照舊改設定 store 的 `s`，也就是「下一局建角的預設」；分頁上方一行寫「下一局建角的預設（還沒有進行中的局）」。有局時寫「目前這一局的篩選（只影響這一局）」。
  - 「題材」提示文字依狀態說明改的是哪一個、存在哪裡、戰鬥中改不了。
- 預設：設計書（LEWD_SYSTEM 第 9 節、GAME_DESIGN）沒有規定「下一局預設」的來源。我的選擇：維持原本的來源（設定 store 的 `s`，建角畫面的內容篩選那一步改它），遊戲中改的完全不回寫它。建角畫面（`NewGameScreen.vue`）沒有改。

### 不變式（3393～3399）
1.（3393）一局進行中改內容篩選，寫進這一局的 `state.rules.contentOff` 並立刻生效（關掉的標籤事件與選項馬上不出現，打開就回來）。測試：`ui/tests/fixui/0iu-a.test.ts`（不變式 1）、`engine/tests/features/0iu-a.test.ts`（不變式 1）。
2.（3394）當局的篩選跟著存檔：存、開新局、讀回來之後還在。測試：兩邊的不變式 2。
3.（3395）當局的篩選與下一局建角的預設分開：遊戲中改不動設定 store 的值，`rulesFromUi` 的輸出不變；設定頁有局時顯示的是當局的值。測試：`ui` 不變式 3。
4.（3396）沒有進行中的局時，設定頁的篩選改的是下一局建角的預設，store 的 `contentFilter.set` 回「還沒有主角。」；說明文字與實際行為一致。測試：`ui` 不變式 4。
5.（3397）設定頁一列對到引擎 contentOff 的一組標籤，轉換只增減那一組、不動別的。測試：`ui` 不變式 5。
7.（3399）送給引擎 `rules` 變更的 `contentOff` 要是清過的形狀（排序、去重），否則被拒且狀態不變。測試：`engine` 不變式 7。

### 回報給 cpp-architect（不是這張單的範圍）
- 引擎的 `rules` 變更驗證要求呼叫端先把 `contentOff` 排序去重，否則報一句不好懂的「超出範圍或格式不對」。可以考慮讓驗證先正規化再比（只影響陣列欄位），這樣其他呼叫端不會踩到。
- `ui/src/lib/engineView.ts` 的 `FILTER_TAGS` 是「開關對到哪些標籤」的表，屬於介面字樣與引擎題材表（`features/lure/themes.ts`）的對應；沒有新增規則，但之後可以考慮由引擎給。

## 二、藝廊預約按鈕
- `stores/engine.ts` 的 `trade.reserve(shopId)`：`commitDrafts(() => reserveDraft(game.k, game.state, id), '預約')`。
- `ShopDialog.vue`：`view.perks.reserve` 有值時顯示「預約（魅力＋交涉 DC n）」（`data-reserve-btn`）。不能預約（店沒開、這週已約過、鎖住）時用 `ReasonButton` 的 `aria-disabled` 並 toast 原因，旁邊寫 `ask_block`（`data-reserve-why`），不用 `disabled`。約過之後顯示「這一週約上了／沒約上」標籤。
- 貨架的「放進車」原因本來就是引擎 `buyBlock` 的（含預約），預約成功後 view 重算，擋就解開（不用介面另外處理）。
- 不變式 6（3398）：預約是引擎的 `trade.reserve` 報告、結果記在這一週、貨架擋依 `buy_block` 更新、這一週不能再約、按鈕不用 `disabled`。測試：`ui/tests/fixui/0iu-a.test.ts`（不變式 6，三個測試）。

## 檢查
- engine `tsc --noEmit`、ui `vue-tsc --noEmit`：0 錯。
- vitest：`ui/tests/fixui/0iu-a.test.ts`、`ui/tests/fix/sfc-styles.test.ts`、`ui/tests/fixui/UI-FIX-1.test.ts`、`engine/tests/features/0iu-a.test.ts` 全過。
