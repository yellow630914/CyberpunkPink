# 生活系列

> 上層：[SERIES](../systems/SERIES.md) 第 3 節（生活系列）。資料格式：[DATA](../systems/DATA.md) 第 20 節（`series`）。轉換器：`tools/import/series.py`（讀這一份，寫進 `series`，連同它的 `commission`、`event`；出處寫在 `tools/import/out/series.src.json`）。L4 的內容。所有登場角色都是成年人；沒有血腥、沒有懷孕。

**資料列由 0cs-3C 填**（家人一組 `life_family`、舊情一組 `life_ex`，各 4 件事件、分「近況」「後來」兩段）。出處：CHARACTER 第 3 節（家人、舊情「可能是一條生活系列的開頭」）、`dev/work/0cs-3-series.md` 3C 一節的建議（每組 4 件事件、分兩段、`bind: { role: a }`、事件在 `home` 與 `street` 範圍、用 `npc_life` 的近況接續）；文字、選項與數字是 0cs-3C 擬的簡短版，數字暫定、平衡另做。事件的 `requires` 都有 `series { bound: true }`、前一件的旗標與「自己還沒走過」；`cast` 寫 `{ role: a, gen: {} }`（導演檢查要有人可以代入 `$a`；有綁人時 `director.bind` 把 `$a` 換成綁的那一位）；`npc_life` 的 `where.npc` 是建角時生成的那一位（`gen_lp_family`、`gen_lp_ex`）。結局旗標：家人 `s:life_family:closer`、`apart`；舊情 `s:life_ex:rekindled`、`moved_on`。

## 1. 怎麼讀

- **生活系列**是模板生成的小事：一位家人或舊情的近況接續（CHARACTER 第 3 節）。種類 `life`；生命軌跡有 `npc` 的條目寫結果 `series`（[LIFEPATH](LIFEPATH.md) 第 1 節），建角時綁定那一位，系列 `bind: { "role": "a" }` 把這組事件的 `$a` 綁到他（DATA 20.5 節）。
- **四種表**，寫法和 [COMMISSION_TEMPLATES](COMMISSION_TEMPLATES.md)「給轉換器讀的資料表」一樣（靠表頭認；DATA 20.7 節）：系列表、成員表、委託表、事件表。生活系列通常只有事件（沒有委託表的列）。
- **量**（總覽第 10 項，建議）：家人一組、舊情一組，每組 4 件事件、分兩段；事件放在 `home` 與 `street` 範圍；事件的 `requires` 寫條件 `series { id, bound: true }`（沒綁的不出現），旗標寫全名 `s:<系列>:…`。
- 沒寫（`—`）的欄不補預設；格式錯的整筆（整個系列）放著；轉換器不篩字詞、不改寫（最高準則）。

## 2. 系列表

| `id` | `name` | `kind` | `sections` | `journal` | `visible_when` | `done_when` | `tags` | `bind` |
|---|---|---|---|---|---|---|---|---|
| `life_family` | 家人 | life | `[{"title": "近況", "members": ["ev_lf_msg", "ev_lf_meet"]}, {"title": "後來", "members": ["ev_lf_help", "ev_lf_end"]}]` | `{"title": "家人", "summary": "一位家人的近況：訊息、碰面、手頭緊的那通電話，最後是老地方的一次談話。"}` | — | `{"kind": "any", "of": [{"kind": "flag", "key": "s:life_family:closer"}, {"kind": "flag", "key": "s:life_family:apart"}]}` | — | `{"role": "a"}` |
| `life_ex` | 舊情 | life | `[{"title": "近況", "members": ["ev_lx_msg", "ev_lx_bump"]}, {"title": "後來", "members": ["ev_lx_news", "ev_lx_end"]}]` | `{"title": "舊情", "summary": "一位舊情人的近況：深夜的訊息、街上的碰面，最後是一次當面把話說開的機會。"}` | — | `{"kind": "any", "of": [{"kind": "flag", "key": "s:life_ex:rekindled"}, {"kind": "flag", "key": "s:life_ex:moved_on"}]}` | — | `{"role": "a"}` |

## 3. 成員表

| `series` | `type` | `id` | `issuer` | `requires` | `on_done` | `on_fail` | `ai_hook` |
|---|---|---|---|---|---|---|---|
| life_family | event | `ev_lf_msg` | — | — | — | — | — |
| life_family | event | `ev_lf_meet` | — | — | — | — | — |
| life_family | event | `ev_lf_help` | — | — | — | — | — |
| life_family | event | `ev_lf_end` | — | — | — | — | — |
| life_ex | event | `ev_lx_msg` | — | — | — | — | — |
| life_ex | event | `ev_lx_bump` | — | — | — | — | — |
| life_ex | event | `ev_lx_news` | — | — | — | — | — |
| life_ex | event | `ev_lx_end` | — | — | — | — | — |

## 4. 事件表

| `id` | `name` | `scope` | `triggers` | `where` | `when` | `requires` | `weight` | `weight_mods` | `category` | `blocking` | `chain_only` | `guarantee_once` | `repeat_days` | `tags` | `adult` | `cast` | `fallback` | `text` | `options` | `stages` | `versions` | `effects` | `feed` | `later` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `ev_lf_msg` | 家裡的訊息 | home | `["home"]` | — | `{"time": ["prime", "late"]}` | `{"kind": "all", "of": [{"kind": "series", "id": "life_family", "bound": true}, {"kind": "not", "of": {"kind": "flag", "key": "s:life_family:msg_done"}}]}` | — | — | — | — | — | — | — | — | — | `[{"role": "a", "gen": {}}]` | — | $a 傳來一則訊息，問你最近有沒有好好吃飯，說家裡都還好。 | `[{"id": "o1", "text": "回訊息，聊幾句", "outcomes": {"any": [{"kind": "affinity", "key": "$a", "amount": 2}, {"kind": "flag", "key": "s:life_family:msg_done", "value": true}]}}, {"id": "o2", "text": "晚點再說", "outcomes": {"any": [{"kind": "flag", "key": "s:life_family:msg_done", "value": true}]}}]` | — | — | — | — | — |
| `ev_lf_meet` | 街角碰面 | street | `["enter_block", "walk"]` | — | `{"time": ["dawn", "morning", "noon", "afternoon"]}` | `{"kind": "all", "of": [{"kind": "series", "id": "life_family", "bound": true}, {"kind": "flag", "key": "s:life_family:msg_done"}, {"kind": "not", "of": {"kind": "flag", "key": "s:life_family:meet_done"}}]}` | — | — | — | — | — | — | — | — | — | `[{"role": "a", "gen": {}}]` | — | 你在街上碰到 $a。對方提著一袋東西，說剛好順路，想和你走一段。 | `[{"id": "o1", "text": "陪對方走一段", "outcomes": {"any": [{"kind": "time", "hours": 1}, {"kind": "affinity", "key": "$a", "amount": 2}, {"kind": "flag", "key": "s:life_family:meet_done", "value": true}]}}, {"id": "o2", "text": "說今天趕時間", "outcomes": {"any": [{"kind": "flag", "key": "s:life_family:meet_done", "value": true}]}}]` | — | — | — | — | — |
| `ev_lf_help` | 手頭緊 | home | `["npc_life"]` | `{"npc": "gen_lp_family"}` | — | `{"kind": "all", "of": [{"kind": "series", "id": "life_family", "bound": true}, {"kind": "flag", "key": "s:life_family:meet_done"}, {"kind": "not", "of": {"kind": "any", "of": [{"kind": "flag", "key": "s:life_family:help_given"}, {"kind": "flag", "key": "s:life_family:help_refused"}]}}]}` | — | — | — | — | — | — | — | — | — | `[{"role": "a", "gen": {}}]` | — | $a 來電話，說這陣子手頭有點緊，不好意思開口，問你方不方便幫一點。 | `[{"id": "o1", "text": "轉一點錢過去", "need": {"kind": "money", "wallet": "total", "min": 100}, "outcomes": {"any": [{"kind": "cash", "amount": -100}, {"kind": "affinity", "key": "$a", "amount": 3}, {"kind": "flag", "key": "s:life_family:help_given", "value": true}]}}, {"id": "o2", "text": "說自己也不寬裕", "outcomes": {"any": [{"kind": "flag", "key": "s:life_family:help_refused", "value": true}]}}]` | — | — | — | — | — |
| `ev_lf_end` | 老地方 | street | `["enter_block", "walk"]` | — | `{"time": ["prime", "late"]}` | `{"kind": "all", "of": [{"kind": "series", "id": "life_family", "bound": true}, {"kind": "any", "of": [{"kind": "flag", "key": "s:life_family:help_given"}, {"kind": "flag", "key": "s:life_family:help_refused"}]}, {"kind": "not", "of": {"kind": "any", "of": [{"kind": "flag", "key": "s:life_family:closer"}, {"kind": "flag", "key": "s:life_family:apart"}]}}]}` | — | — | — | — | — | — | — | — | — | `[{"role": "a", "gen": {}}]` | — | $a 在以前常去的地方等你，沒有提錢的事，只說想看看你現在過得怎麼樣。 | `[{"id": "o1", "text": "坐下來好好聊聊", "outcomes": {"any": [{"kind": "affinity", "key": "$a", "amount": 3}, {"kind": "flag", "key": "s:life_family:closer", "value": true}]}}, {"id": "o2", "text": "打個招呼就走", "outcomes": {"any": [{"kind": "flag", "key": "s:life_family:apart", "value": true}]}}]` | — | — | — | — | — |
| `ev_lx_msg` | 深夜的訊息 | home | `["home"]` | — | `{"time": ["late"]}` | `{"kind": "all", "of": [{"kind": "series", "id": "life_ex", "bound": true}, {"kind": "not", "of": {"kind": "flag", "key": "s:life_ex:msg_done"}}]}` | — | — | — | — | — | — | — | — | — | `[{"role": "a", "gen": {}}]` | — | 深夜，$a 傳來一則訊息，只有一句：「你還好嗎？」 | `[{"id": "o1", "text": "回覆，說還好", "outcomes": {"any": [{"kind": "affinity", "key": "$a", "amount": 2}, {"kind": "flag", "key": "s:life_ex:msg_done", "value": true}]}}, {"id": "o2", "text": "看過就放著", "outcomes": {"any": [{"kind": "flag", "key": "s:life_ex:msg_done", "value": true}]}}]` | — | — | — | — | — |
| `ev_lx_bump` | 街上的碰面 | street | `["enter_block", "walk"]` | — | `{"time": ["dawn", "morning", "noon", "afternoon"]}` | `{"kind": "all", "of": [{"kind": "series", "id": "life_ex", "bound": true}, {"kind": "flag", "key": "s:life_ex:msg_done"}, {"kind": "not", "of": {"kind": "flag", "key": "s:life_ex:bump_done"}}]}` | — | — | — | — | — | — | — | — | — | `[{"role": "a", "gen": {}}]` | — | 你在街上遠遠看到 $a，對方也看見了你，兩個人都停了一下。 | `[{"id": "o1", "text": "走過去打招呼", "outcomes": {"any": [{"kind": "time", "hours": 1}, {"kind": "affinity", "key": "$a", "amount": 2}, {"kind": "flag", "key": "s:life_ex:bump_done", "value": true}]}}, {"id": "o2", "text": "點個頭，各走各的", "outcomes": {"any": [{"kind": "flag", "key": "s:life_ex:bump_done", "value": true}]}}]` | — | — | — | — | — |
| `ev_lx_news` | 聽來的近況 | home | `["npc_life"]` | `{"npc": "gen_lp_ex"}` | — | `{"kind": "all", "of": [{"kind": "series", "id": "life_ex", "bound": true}, {"kind": "flag", "key": "s:life_ex:bump_done"}, {"kind": "not", "of": {"kind": "any", "of": [{"kind": "flag", "key": "s:life_ex:news_asked"}, {"kind": "flag", "key": "s:life_ex:news_ignored"}]}}]}` | — | — | — | — | — | — | — | — | — | `[{"role": "a", "gen": {}}]` | — | 有人跟你提起 $a 最近的日子，說對方換了工作，也搬了家。你想起一些舊事。 | `[{"id": "o1", "text": "傳訊息問候一聲", "outcomes": {"any": [{"kind": "affinity", "key": "$a", "amount": 2}, {"kind": "flag", "key": "s:life_ex:news_asked", "value": true}]}}, {"id": "o2", "text": "當作沒聽見", "outcomes": {"any": [{"kind": "flag", "key": "s:life_ex:news_ignored", "value": true}]}}]` | — | — | — | — | — |
| `ev_lx_end` | 最後一次見面 | street | `["enter_block", "walk"]` | — | `{"time": ["prime", "late"]}` | `{"kind": "all", "of": [{"kind": "series", "id": "life_ex", "bound": true}, {"kind": "any", "of": [{"kind": "flag", "key": "s:life_ex:news_asked"}, {"kind": "flag", "key": "s:life_ex:news_ignored"}]}, {"kind": "not", "of": {"kind": "any", "of": [{"kind": "flag", "key": "s:life_ex:rekindled"}, {"kind": "flag", "key": "s:life_ex:moved_on"}]}}]}` | — | — | — | — | — | — | — | — | — | `[{"role": "a", "gen": {}}]` | — | $a 約你在一間還開著的店碰面，說有些話想當面講清楚。 | `[{"id": "o1", "text": "好好把話說開", "outcomes": {"any": [{"kind": "affinity", "key": "$a", "amount": 3}, {"kind": "flag", "key": "s:life_ex:rekindled", "value": true}]}}, {"id": "o2", "text": "說都過去了，各自往前走", "outcomes": {"any": [{"kind": "flag", "key": "s:life_ex:moved_on", "value": true}]}}]` | — | — | — | — | — |

## 5. 委託表

生活系列一般沒有委託；要寫時表頭照 [COMMISSION_TEMPLATES](COMMISSION_TEMPLATES.md) 的委託表。
