# 線索

> 上層：[SERIES](../systems/SERIES.md) 第 5 節（線索、線索池、怎麼得知）。資料格式：[DATA](../systems/DATA.md) 第 19 節（`lead`、`lead_rule`）。轉換器：`tools/import/leads.py`（讀這一份，寫進 `lead`；出處寫在 `tools/import/out/lead.src.json`）。L4 的內容。所有登場角色都是成年人。

**資料列由 0cs-2C 填**。這一份現在只有表頭與寫法（0cs-2B）；表上沒有列時轉換器輸出空的 `lead.json`。

## 1. 怎麼讀

- **一列一條線索**。欄位名就是 [DATA](../systems/DATA.md) 19.1 節 `lead` 的欄位；寫了才有，**沒寫（`—`）的欄不補預設**（引擎自己的預設看 DATA 19.1）。
- **種類 `kind`**（必填）收束成三種：`event`（線索事件：不該在那裡的人、小委託、流動攤販都寫成一件事件；`event` 欄寫事件 id，那件事件的 `triggers` 要有 `lead`）、`stash`（藏東西：走到就拿到；`effects` 必填）、`info`（只是知道：得知時就套 `effects`；`effects` 必填）。
- **`hint`**（必填）：玩家得知時看到的一句，最多 60 字。**`name`**（必填）：這一條的名字（編輯器與檢查工具用）。
- **`effects`、`requires`、`on_known`、`on_found`、`on_expire`**：反引號包起來的 JSON（`effects`、`on_*` 是效果的陣列，寫法照 [EVENTS](../systems/EVENTS.md) 2.4 節；`requires` 是一個條件物件，寫法照 EVENTS 2.2 節）。效果 `clue` 的 `lead` 要指到這一份（或系列）寫了的線索。
- **`block`、`cell`**：`where` 的街區 id 與格子 `[x, y]`；區看節。沒寫 `cell` 時引擎在那一區（或那一塊）照固定亂數挑一格。
- **`source`**：預設的得知管道，`board`、`fixer`、`ask`、`informant`、`bridge`、`scout`、`event` 其中一個。**`expires`**：得知後幾天過期（整數）。**`weight`**：隨機池的權重（數字）。**`truth`**：給系列與檢查工具看的一句真相（玩家看不到）。**`tags`**：內容篩選的標籤（反引號、頓號分隔）。
- **隨機線索**（第 2 節）：一區一節，節標題寫區 id（「（`hive`）」）。這一節的每一列轉換器都寫 `where.district` 為節的區、`random: true`（寫在節標題與這一句裡，不重複寫成欄）。
- **系列的線索**（第 3 節）：不進隨機池，所以不寫 `random`；`series` 欄寫系列 id，`district` 欄選填。這一節歸 0cs-3。
- 轉換器的檢查：id 要 `l_` 開頭、不重複；`kind`、`hint`、`name` 必填；`kind: event` 要有 `event` 且那件事件查得到、`triggers` 有 `lead`；`stash`、`info` 要有 `effects`；`block` 查得到而且屬於那一區；`source` 在上面那七個之中。格式錯的整筆放著（`unresolved`，不猜、不補）。轉換器不篩字詞、不改寫（最高準則）。

## 2. 隨機線索

每區 6 條（4 條 `event`、2 條 `stash`；2C 照 [0cs-2 工單](../../dev/work/0cs-2-leads.md)）。

### 蜂巢（`hive`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

### 四十二番街（`kabuki42`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

### 櫻町（`sakuramachi`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

### 冠冕區（`crown`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

### 舊港（`oldport`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

### 玻璃岸（`glass_shore`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

### 鏽帶（`rustbelt`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

### 地下層（`under`）

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `block` | `cell` | `truth` | `source` | `expires` | `weight` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

## 3. 系列的線索

歸 0cs-3（八個委託系列的線索表在 [COMMISSION_TEMPLATES](COMMISSION_TEMPLATES.md) 的「委託系列的範例」，那一份的「線索」表沒有 `kind` 與 `hint` 的欄位，轉進來時由 0cs-3 補寫；2B 不轉）。

| `id` | `name` | `kind` | `hint` | `event` | `effects` | `district` | `block` | `cell` | `truth` | `source` | `expires` | `series` | `requires` | `on_known` | `on_found` | `on_expire` | `tags` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
