# 動態牆的路人模板

> 上層：[MEDIA](../systems/MEDIA.md) 13.2 節（動態牆；路人模板）。資料格式：[DATA](../systems/DATA.md) 11.1 節（`feed_template`）。轉換器：`tools/import/feed_templates.py`（讀這一份，寫進 `feed_template`；出處寫在 `tools/import/out/feed_template.src.json`）。工單：[0cs-7](../../dev/work/0cs-7-passerby-feed.md)。

**資料列由 0cs-7C 填**。這一份現在只有表頭與寫法（0cs-7B）；表上沒有列時轉換器輸出空的 `feed_template.json`。

## 1. 怎麼讀

- **一列一個模板**。欄位名就是 [DATA](../systems/DATA.md) 11.1 節 `feed_template` 的欄位；寫了才有，**沒寫（`—`）的欄不補預設**（引擎自己的預設看 DATA 11.1）。`name` 沒寫時轉換器用 `text`。
- **`on`**：報告的 `action`（例 `commission.finish`）；`xxx.` 結尾是前綴。**`as`**：`witness`（路人目擊）、`party`（當事人分享）、`rumor`（城市傳聞）。
- **`text`**：底稿，最多 60 字；可以用 `{summary}`（報告摘要的第一句）、`{who}`（路人的名字）、`{place}`（報告所在的區名；報告沒有區時，用了 `{place}` 的模板對不上）。
- **`where`**：反引號包起來的 JSON 物件，對報告觸發點的 `where` 逐鍵比（例 `{ "won": "true" }`）；值是字串、數字、布林，或這些的陣列。**`requires`**：反引號包起來的一個條件物件（寫法照 [EVENTS](../systems/EVENTS.md) 2.2 節）。**`weight`**：大於 0、不超過 1000。**`tags`**：反引號包起來、用頓號分開。
- 轉換器的檢查：id 要 `ft_` 開頭、不重複；`on`、`as`、`text` 必填；`as` 在上面三個之中；`text` 最多 60 字；JSON 欄讀得出來、型別對。格式錯的整筆放著（hold，記進 unresolved，不猜）。
- 路人的名字表是規則表 `social_rule.feed.passerby`（1～100 個名字），不在這一份。
- 文字規則：社群的口氣，短；成年人；沒有血腥、沒有懷孕。成人的報告本來就只留固定那一句，模板不寫成人細節。

## 2. 委託

### 2.1 做完（`commission.finish`）

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|

### 2.2 失敗（`commission.failed`）

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|

## 3. 事件結束（`event.close`）

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|

## 4. 戰鬥與擂台

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|

## 5. 直播與公演

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|

## 6. 城市的大事與線索

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|

## 7. 其他

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|
