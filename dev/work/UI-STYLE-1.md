# UI-STYLE-1：買要選風格的東西（cpp-ui）

依據：dev/work/M7-tuning-core.md 下游 B、ADR 0061 第七節。

## 做了什麼

- `ui/src/dialogs/ShopDialog.vue`：架上與今天的優惠那一列帶 `style_pick` 時，「放進車」先開選風格面板（`data-style-pick`）。`count` 為 1 單選，大於 1 複選，選滿 `count` 個才能放進車（確認鍵用 ReasonButton 顯示原因）。清單來自 `trade.styleChoices`，名字查引擎內容。不用選的照舊直接放。購物車那一列名字後面顯示選的風格。
- `ui/src/lib/lifeView.ts`：`CartRow.styles`；`rowKey` 含 styles，所以同一樣東西選不同風格是兩列、同風格才合併；`addRow` 多一個 styles 參數；`toCart` 把 styles 帶進 `CartLine`。
- `ui/src/stores/engine.ts`（小改）：`trade.styleChoices(pick)`（`from` 有寫照它，沒寫是內容裡 `tendency_tag` 且 `axis === 'costume'` 的全部）；`gearLook.styleName`。
- `ui/src/lib/gearView.ts`：`stackStyles`、`styledName`；`bagEntry` 的名字在帶 `data.style`／`data.styles` 時接「（女僕）」「（女僕、護士）」。
- 結帳錯誤照 `planCheckout().problems` 顯示（原有的 `data-problem` 區塊，沒動）。
- 介面沒有寫死風格名單或規則；「選滿 count 個才能按」是面板的操作限制，對錯仍由引擎的 `planCheckout` 判。

## 測試

- 新增 `ui/tests/life/UI-STYLE-1.test.ts`，5 項：架上帶 style_pick 與可選清單（有 from、沒 from）、兩列不合併與 toCart、沒選風格 plan 有原因／選了結帳寫 `data.style` 與背包名字、兩個風格寫 `data.styles`、元件原始碼檢查。全過。
- 相關舊測試 `tests/life`、`tests/fixui`、`tests/gaps` 全過（205 項與 gaps）。
- `vue-tsc --noEmit` 0 錯。

## 問題（交 cpp-architect）

1. 「引擎給的全部風格」目前沒有引擎函式。我暫用內容的 `tendency_tag` 中 `axis === 'costume'`，風格 id 是否就是這些標籤 id（工單寫的 maid、idol…）要確認。希望引擎給一個明確的「風格清單」函式，或確認這個對應；對不上時名字會退成 id。
2. 面板看不到 `count` 個以外的規則（例：`from` 與重複選）；目前複選不允許重複，是否合規請引擎確認。

沒有發現 ui/ 現有規則需要搬。沒碰 engine/、tools/、docs/；沒 commit、stash。

## 總指揮審定（2026-12-05）

- 收下：選風格面板、購物車的 `styles`、背包顯示風格。
- Q2：不能重複，是對的。引擎的 `styles.ts` 規定要「不重複」。
- Q1：查過了，對不上。總包的 `tendency_tag` 沒有任何 `axis: costume` 的條目，風格現在也沒有自己的內容種類（`styles.ts` 註明「風格 id 是 LEWD 第 2 節的風格標籤」），所以介面拿到的清單在正式內容裡會是空的。
  - 開 M7-small-7：引擎給一份正式的風格清單（id 與名字，取自 LEWD 第 2 節），並提供給介面用的函式；`has_outfit`、`style_pick.from` 也照這份清單檢查。
  - 做好之後，介面改讀這個函式（UI-STYLE-2）。
