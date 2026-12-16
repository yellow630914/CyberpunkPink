# 生活系列

> 上層：[SERIES](../systems/SERIES.md) 第 3 節（生活系列）。資料格式：[DATA](../systems/DATA.md) 第 20 節（`series`）。轉換器：`tools/import/series.py`（讀這一份，寫進 `series`，連同它的 `commission`、`event`；出處寫在 `tools/import/out/series.src.json`）。L4 的內容。所有登場角色都是成年人；沒有血腥、沒有懷孕。

**資料列由 0cs-3C 填**。這一份現在只有表頭與寫法（0cs-3B）；表上沒有列時轉換器不輸出這一份的系列。

## 1. 怎麼讀

- **生活系列**是模板生成的小事：一位家人或舊情的近況接續（CHARACTER 第 3 節）。種類 `life`；生命軌跡有 `npc` 的條目寫結果 `series`（[LIFEPATH](LIFEPATH.md) 第 1 節），建角時綁定那一位，系列 `bind: { "role": "a" }` 把這組事件的 `$a` 綁到他（DATA 20.5 節）。
- **四種表**，寫法和 [COMMISSION_TEMPLATES](COMMISSION_TEMPLATES.md)「給轉換器讀的資料表」一樣（靠表頭認；DATA 20.7 節）：系列表、成員表、委託表、事件表。生活系列通常只有事件（沒有委託表的列）。
- **量**（總覽第 10 項，建議）：家人一組、舊情一組，每組 4 件事件、分兩段；事件放在 `home` 與 `street` 範圍；事件的 `requires` 寫條件 `series { id, bound: true }`（沒綁的不出現），旗標寫全名 `s:<系列>:…`。
- 沒寫（`—`）的欄不補預設；格式錯的整筆（整個系列）放著；轉換器不篩字詞、不改寫（最高準則）。

## 2. 系列表

| `id` | `name` | `kind` | `sections` | `journal` | `visible_when` | `done_when` | `tags` | `bind` |
|---|---|---|---|---|---|---|---|---|

## 3. 成員表

| `series` | `type` | `id` | `issuer` | `requires` | `on_done` | `on_fail` | `ai_hook` |
|---|---|---|---|---|---|---|---|

## 4. 事件表

| `id` | `name` | `scope` | `triggers` | `where` | `when` | `requires` | `weight` | `weight_mods` | `category` | `blocking` | `chain_only` | `guarantee_once` | `repeat_days` | `tags` | `adult` | `cast` | `fallback` | `text` | `options` | `stages` | `versions` | `effects` | `feed` | `later` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

## 5. 委託表

生活系列一般沒有委託；要寫時表頭照 [COMMISSION_TEMPLATES](COMMISSION_TEMPLATES.md) 的委託表。
