# 動態牆的路人模板

> 上層：[MEDIA](../systems/MEDIA.md) 13.2 節（動態牆；路人模板）。資料格式：[DATA](../systems/DATA.md) 11.1 節（`feed_template`）。轉換器：`tools/import/feed_templates.py`（讀這一份，寫進 `feed_template`；出處寫在 `tools/import/out/feed_template.src.json`）。工單：[0cs-7](../../dev/work/0cs-7-passerby-feed.md)。

**資料列由 0cs-7C 填**（出處：工單 `dev/work/0cs-7-passerby-feed.md` 的「7C 內容」與 [DATA](../systems/DATA.md) 11.1 節；`on` 照引擎實際會出的報告 action 查過）。這一輪沒有 `result` 欄，句子都是通用的，不依結果寫；`where` 只用報告真的帶的鍵（`arena.result` 的 `won`、`vehicle.drive` 的 `phase`）。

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
| `ft_cm_done_w1` | 做完，路人看到 | `commission.finish` | `witness` | {place}看到有人從一棟樓裡走出來，神情很輕鬆，像剛做完一件事。 | — | — | — | — |
| `ft_cm_done_w2` | 做完，拍到背影 | `commission.finish` | `witness` | {who}：剛剛在{place}拍到一個背影，聽說是接了案子的人。 | — | — | — | — |
| `ft_cm_done_w3` | 做完，通用 | `commission.finish` | `witness` | {who}說，今天有個接案的人把事情辦完了，一路走得很穩。 | — | — | — | — |
| `ft_cm_done_w4` | 做完，轉述摘要 | `commission.finish` | `witness` | 路人轉述：{summary} | — | — | — | — |
| `ft_cm_done_w5` | 做完，小地方 | `commission.finish` | `witness` | 有人在{place}看到接案的回來了，沒受什麼傷的樣子。 | — | — | — | — |
| `ft_cm_done_p1` | 做完，自己發 | `commission.finish` | `party` | 剛收工，事情辦完了。回去先睡一覺。 | — | — | — | — |
| `ft_cm_done_p2` | 做完，自己發二 | `commission.finish` | `party` | 這一單跑完了，{place}今晚看起來還算安靜。 | — | — | — | — |

### 2.2 失敗（`commission.failed`）

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|
| `ft_cm_fail_w1` | 失敗，路人看到 | `commission.failed` | `witness` | {who}說{place}那邊有個接案的人垂頭喪氣地走出來，看來沒成。 | — | — | — | — |
| `ft_cm_fail_w2` | 失敗，聽說 | `commission.failed` | `witness` | 聽說有人的案子搞砸了，回來的時候一句話都沒說。 | — | — | — | — |
| `ft_cm_fail_w3` | 失敗，通用 | `commission.failed` | `witness` | {who}：剛看到一個接案的人灰頭土臉地出來，大概是出了狀況。 | — | — | — | — |
| `ft_cm_fail_p1` | 失敗，自己發 | `commission.failed` | `party` | 這一單沒做成。下次再來。 | — | — | — | — |
| `ft_cm_fail_p2` | 失敗，自己發二 | `commission.failed` | `party` | 搞砸了一件案子，今天先不出門了。 | — | — | — | — |

## 3. 事件結束（`event.close`）

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|
| `ft_ev_close_p1` | 事件，自己說 | `event.close` | `party` | 剛才碰上一件事，總算處理完了。 | — | — | — | — |
| `ft_ev_close_p2` | 事件，在這區 | `event.close` | `party` | 今天在{place}遇到點事，不過都過去了。 | — | — | — | — |
| `ft_ev_close_p3` | 事件，轉述摘要 | `event.close` | `party` | {summary} | — | — | — | — |
| `ft_ev_close_p4` | 事件，累了 | `event.close` | `party` | 走了一趟，有點累，不過還好。 | — | — | — | — |
| `ft_ev_close_p5` | 事件，想不到 | `event.close` | `party` | 真沒想到在{place}會遇上這種事。 | — | — | — | — |
| `ft_ev_close_p6` | 事件，晚點說 | `event.close` | `party` | 剛才的事先不細說，人沒事就好。 | — | — | — | — |
| `ft_ev_close_p7` | 事件，小插曲 | `event.close` | `party` | 城裡每天都有小插曲，今天輪到我。 | — | — | — | — |
| `ft_ev_close_w1` | 事件，路人看到 | `event.close` | `witness` | {who}說{place}剛才有人在處理什麼事，圍了幾個人看。 | — | — | — | — |
| `ft_ev_close_w2` | 事件，路人看熱鬧 | `event.close` | `witness` | 路過{place}，看到一小群人在說剛發生的事。 | — | — | — | — |
| `ft_ev_close_w3` | 事件，拍到一角 | `event.close` | `witness` | {who}：拍到一點畫面，不過什麼都看不太清楚。 | — | — | — | — |
| `ft_ev_close_w4` | 事件，聽到 | `event.close` | `witness` | 聽到旁邊的人在談剛才的事，好像已經解決了。 | — | — | — | — |
| `ft_ev_close_w5` | 事件，通用 | `event.close` | `witness` | 剛才街上有人遇到事，現在已經散了。 | — | — | — | — |

## 4. 戰鬥與擂台

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|
| `ft_bt_end_w1` | 打架，街上 | `battle.end` | `witness` | {who}說{place}剛才有人動手，現在已經散了。 | — | — | — | — |
| `ft_bt_end_w2` | 打架，吵 | `battle.end` | `witness` | 剛剛一陣吵鬧，有人打起來了，等我回頭只剩地上的痕跡。 | — | — | — | — |
| `ft_bt_end_w3` | 打架，通用 | `battle.end` | `witness` | {who}：街上剛打完一場，大家都躲得遠遠的。 | — | — | — | — |
| `ft_ar_won_p1` | 擂台，贏 | `arena.result` | `party` | 今天在擂台上贏了一場，台下的聲音我還記得。 | `{"won":"true"}` | — | — | — |
| `ft_ar_won_w1` | 擂台，路人看贏 | `arena.result` | `witness` | {who}說{place}的擂台有人贏了，觀眾叫得很大聲。 | `{"won":"true"}` | — | — | — |
| `ft_ar_lost_p1` | 擂台，輸 | `arena.result` | `party` | 擂台上輸了，下次再來。 | `{"won":"false"}` | — | — | — |
| `ft_ar_lost_w1` | 擂台，路人看輸 | `arena.result` | `witness` | {who}：擂台那邊有人輸了，被扶下台的時候還在笑。 | `{"won":"false"}` | — | — | — |

## 5. 直播與公演

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|
| `ft_lv_end_w1` | 收播，路人 | `live.end` | `witness` | {who}說{place}有人剛收了直播，留言還在刷。 | — | — | — | — |
| `ft_lv_end_p1` | 收播，自己 | `live.end` | `party` | 直播收了，謝謝今天來看的每一位。 | — | — | — | — |
| `ft_ep_end_w1` | 公演，路人 | `channel.episode` | `witness` | {place}有一場公演剛結束，出口擠滿了人。 | — | — | — | — |
| `ft_ep_end_p1` | 公演，自己 | `channel.episode` | `party` | 今天的節目錄完了，辛苦大家。 | — | — | — | — |

## 6. 城市的大事與線索

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|
| `ft_ce_start_r1` | 大事，開始 | `cityevent.start` | `rumor` | 聽說{summary}整座城都在講這件事。 | — | — | — | — |
| `ft_ce_start_r2` | 大事，開始二 | `cityevent.start` | `rumor` | {summary}{place}那邊已經開始熱鬧了。 | — | — | — | — |
| `ft_ce_start_r3` | 大事，開始三 | `cityevent.start` | `rumor` | {who}：{summary}大家出門小心點。 | — | — | — | — |
| `ft_ce_soon_r1` | 大事，預告 | `cityevent.soon` | `rumor` | {summary} | — | — | — | — |
| `ft_ld_read_r1` | 線索，牆報 | `lead.read` | `rumor` | {place}的牆報前站了好幾個人，邊看邊小聲討論。 | — | — | — | — |

## 7. 其他

| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |
|---|---|---|---|---|---|---|---|---|
| `ft_vh_drive_w1` | 開車，路人看到 | `vehicle.drive` | `witness` | {who}說剛才有輛車開到{place}，停得很漂亮。 | `{"phase":"arrive"}` | — | — | — |
| `ft_tr_buy_w1` | 買東西，被看到 | `trade.checkout` | `witness` | {who}在{place}看到有人提著一大袋東西從店裡出來。 | — | — | — | — |
