# 0ef：回來的鄰居（`ev_ms_returned_neighbor`）開場正文的 `$a` 沒有 cast

- 來源：待修 0ef（`dev/待修清單.md`）；`dev/work/0e4-event-role-check.md` 第三節（引擎 roleCheck 報的那一條警告）。
- 執行：cpp-data（2026-12-10）。
- 不變式：2943　事件開場正文用了 `$a`～`$d`，就要有人（cast，或 chain 帶來的）：轉換器在登場一行沒寫時，照「沒寫的照當下的區生成」補 `{ role, gen: {} }`；`ev_roles.scan` 也掃事件（與各版本）開頭的 `text`。
- 規格出處：`docs/content/EVENTS_CITY.md` 開頭第 18 行（「`$a`、`$b` 是事件的登場角色，沒寫的照當下的區生成」）與「回來的鄰居」一節（開場三次 `$a`、設計書原文「一位失蹤鄰居」意指名單上失蹤過的那個人）。

## 一、判斷

- 補 cast，不改白話。這件事的重點就是「某個認識的人」失蹤，開場要有名字；改白話會把這個人變成沒名字的泛稱。
- 設計書沒有為它寫登場一行。要在設計書補一行 `- **登場**：…`，就得多一行，違反「原地改行、不增減行數」，所以設計書**沒改**，改由轉換器處理。EVENTS_CITY 開頭已經寫明「沒寫的照當下的區生成」，轉換器照這句處理，是規格內的寫法，不是新規則。
- 之後若要讓設計書自己寫明（例如 `$a: { gen: {} }`），可以另外加一行；轉換器讀到登場一行就不會再補。

## 二、改了什麼

- `tools/import/events.py`：原本只為選項、階段裡用到的 `$角色` 補 cast（`used`）；現在開場正文（`e['text']`）裡用到、而且登場一行沒寫也不是「沿用前一件」的角色，也補 `{ role, gen: {} }`，並在 `event.unresolved.json` 的 `derived` 記一筆（寫明 0ef 與出處）。
- `tools/import/lib/ev_roles.py`：`uses()` 多掃事件（那一版）開頭的 `text`，標成「只在正文」（`text_only: True`）。`scan()`、`carry_back()` 都經過它。chain 帶得到、有 cast 的不報；和引擎 `roleCheck.ts`（正文警告、其他用法報錯）的分法一致。
- `tools/import/tests/test_0ef.py`（新，7 條）：正文只用 `$a` 沒 cast 被報（且標 `text_only`）、有 cast 不報、chain 帶得到不報、版本正文、效果裡的 `$a` 仍是錯誤；實際轉換結果 `ev_ms_returned_neighbor` 有 `cast: [{ role: a, gen: {} }]` 並有 derived 記錄；實際轉換結果的 `scan` 為空。
- `test_0dx.py`「實際轉換結果 scan 為空」那兩條沒改：文字類也要求為空（正式資料修好後確實為空）。

## 三、驗證（scratchpad，沒有動主工作區的 `out/`、`pack.json`）

- `…/scratchpad/0ef/old`（HEAD 的 `events.py`、`ev_roles.py`）與 `…/new` 各完整跑 `build_all.py`：`all.pack.json` 與正式包只差 `ev_ms_returned_neighbor` 一件（多了 `cast: [{ role: a, gen: {} }]`）；其他 `out/*.json` 只有事件相關檔不同，`event.unresolved.json` 多一筆 derived。
- `check-pack`：`ok: true`；`ev_ms_returned_neighbor` 的警告消失（舊包 2 行提到它，新包 0 行）。
- `python3 -m unittest discover -s tests`（在 new 副本）：1118 條，只剩 `test_npc_gen.test_committed_outputs_are_current` 一條錯，原因是副本沒有複製 `ui/`（找不到 `ui/src/data/demo/people.gen.json`），不是本單；old 副本跑 test_0ef 有 4 條失敗，證明測試抓得到問題。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。

## 四、還沒做（要總指揮排）

- 主工作區的 `tools/import/out/*.json` 與 `engine/packs/base/pack.json` 沒重建（規則不准）；合併後要重跑 `build_all.py` 才會進正式包，建置結果預期只差這一件事件。
- 另一個測試在主工作區的 `out/` 比對時可能因別張單的設計書改動（0e8、0e2）而失敗，與本單無關。

## 五、改了哪些檔

- 改：`tools/import/events.py`、`tools/import/lib/ev_roles.py`。
- 新：`tools/import/tests/test_0ef.py`、本檔。
