# IMP-32 戰敗事件的效果改用事件轉換器同一套讀法

來源：dev/work/IMP-31.md 的總指揮審定（決定 1 的轉換器那一半）。分支 claude/stoic-gauss-lqlz0t；沒有 commit、沒有 stash；沒碰 engine/、ui/、docs/。

## 一、做了什麼

- `tools/import/defeat.py` 的 `_effects` 現在只做一件事：每個小句交給 `lib/ev_clauses.parse_clause`。原本 defeat 自己讀的 `move <區名>`、`chain <id>`、`owed $x 大小`、`fame <區名> N` 四段刪掉。
- 這四種簡寫，加上事件轉換器原本讀不了的 `roster_add $a`、`tendency <名> +1`、`item <名>`、`memory [$a] 文字`，搬進共用層 `lib/ev_clauses.py`（`_SHORT`、`_fame_short`）。兩邊對同一句得到同樣的效果或同樣的 hold 原因。
- `lib/ev_names.py` 新增 `Names.tendency`（傾向標籤中文名 → `tg_` id，讀 dict/tendency_tags.json）。
- `bill`／`cash`／`load`／`sink` 的金額：兩邊本來就走同一條（`parse_dsl` 要整數，否則 field-mismatch hold），不用改；占位金額（`cash −（一半）`、`bill 賠償 +`）兩邊都 hold，同一個原因。
- 事件轉換結果不變：`events.py` 重跑前後 727 件進包、26 件放著，727 件內容逐件相同。

共用層的讀法（暫定，請確認）：
- `move <名>`：只收街區名或街區 id（`Names.block`）。區名（鏽帶）、占位（`（這一區）`）、沒寫，hold。
- `owed <對象> <大小>`：大小收 small／mid／big，另收 小／中／大（和事件的白話「人情：X欠你（中）」同一張對照）；`medium` 照舊不收別名，hold。對象收 `$a`~`$d`、人名、人物 id。產出 `kind: owed`。
- `chain <id>`：id 要是 `df_`／`ev_` 開頭。
- `roster_add <對象>`：對象同 owed。
- `tendency <名> [+1]`：名要在傾向標籤表；`+1` 當作「累積一次」（欄位只有 tag、to，沒有次數）。`+2` 以上、負數：hold（not-expressible），不拆成多筆。
- `item <名>`：名查得到才寫，qty 1。`item +1`、`item −1～2（…）` 這類沒寫是哪一件的：hold。
- `memory <文字>`；`memory $a 文字` 把 `$a` 當 `who`（誰的記憶）。這個讀法是我定的，見問題 1。
- `fame <區名> N`、`fame （這一區） N`：同原本 defeat 的寫法，搬到共用層。

## 二、兩邊還有差的地方（不能或不該在共用層統一）

1. 人情的方向：事件的白話「人情：X欠你（小）」產出 `owed_to_pc`；簡寫 `owed $a small` 與 `owed { … }` 產出 `owed`。兩個 kind 的語意是設計書決定的，轉換器不替它選；目前文件各寫各的，沒有混用。
2. 組內重複的狀態：`events.py` 的 `_dedupe` 會合併「白話與反引號寫了同一個 condition」，defeat 沒有這一步（戰敗事件文件目前沒有這種寫法）。要統一得把 `_dedupe` 搬進共用層，我沒動。
3. 選項層的寫法（檢定、`need`、`show_locked`、`cost`、`adult_scene`、階段的 `inherit`／patch／more）是兩邊各自的，不在效果範圍。
4. 純敘述句的計數：事件記 `narrative` 件數，戰敗不記。不影響輸出。
5. problem 的 `hold` 旗標：共用層有的 problem 標 `hold=False`（例：`part` 零件），事件與戰敗兩邊的呼叫端都一律當 hold。兩邊一致，沒改。

## 三、件數（戰敗轉換，重跑）

| | IMP-31 | 現在 |
|---|---|---|
| 進包 | 0 | 3（df_tuning_seat、df_debtwork_rouge_stake、df_lesson_tokko） |
| 放著 | 64 | 61 |
| unresolved 總數 | 824 | 763 |
| 其中 hold | 378 | 317（涉及 61 件） |
| 其中不 hold 的註記 | 446 | 446 |

hold 317 條，照原因分類（件＝涉及幾件放著的事件，一件可能同時在多類）：

| 類 | 條 | 件 | 歸誰 |
|---|---|---|---|
| A 散文效果，讀不出效果 | 78 | 38 | DOC-EV8 |
| B `move` 到區名或占位（鏽帶、玻璃岸、地下層、（這一區）、（擲到的區））| 61 | 35 | DOC-EV8（改街區 id） |
| C 簡寫沒寫內容（只有 `item`、`memory`、`move`、`chain`、`roster_add`，或 `item +1`、`item −（一半）`）| 44 | 19 | DOC-EV8（補名字、id、文字） |
| D 占位金額（`cash −（一半）`、`bill 賠償 +`、`sink`、`load`、`hostility （這一場的目標勢力） +3`…）| 44 | 21 | DOC-EV8（寫成整數或指名） |
| E 物品名查不到 | 9 | 8 | DOC-EV8（對 ITEMS 現有 id） |
| F 名字查不到（傾向 `溺愛 (一點)`、`<…的標籤>`、人、勢力、區、基本功） | 10 | 8 | DOC-EV8 |
| G 其他簡寫讀不懂：bridge 7、footage 6、malware 5、start_commission 4、record_leak 2、order、contract_sign、grace、start_quest、district_state 各 1 | 29 | 19 | DOC-EV8，或轉換器另開一張補讀法 |
| H 散文條件沒有 `need` | 15 | 12 | DOC-EV8 |
| I 階段開頭的段落（被拆、拔橋、共融） | 10 | 10 | DOC-EV8（IMP-31 決定 2：併進每個選項的 `any`） |
| J `fails_commission` 帶條件 | 9 | 9 | DOC-EV8 |
| K 雙檢定 | 6 | 5 | DOC-EV8 |
| L `df_pow_lonestar` 的 more 條件散文；`df_lab_field` 指示與 adult_scene 同選項 | 2 | 2 | DOC-EV8 |

各類的事件 id 清單可以重跑 `python3 tools/import/defeat.py` 後從 `tools/import/out/defeat_event.unresolved.json` 取（每條有 id、line、text、reason）。B、C、D 三類修完文件，轉換器不用再改就會進包（共用層已經讀得懂）；A、G 要先看改寫後的寫法。

給 DOC-EV8 的順序建議：先處理 B、C（讀法已就緒，改完直接進包），再 H、I、J、K，最後 A、G。

## 四、驗證

- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：483 條全綠（462 + `tests/test_imp32.py` 21 條）。沒改任何既有測試。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- check-pack `--fill-legacy slice-defeat.pack.json`：進包的 3 件戰敗事件 0 錯；剩下 31 個 `stream_goal`（commission_type 的舊 out/ 檔，不是這張單的）。診斷包 `slice-defeat.all.pack.json`（含 61 件放著的）有 15 個 defeat_event 錯，全是 IMP-31 已記的內容缺口（`bill` 沒名稱、`satisfaction` 帶對象、`commission_gen`、契約 `holder` 占位）；這次新讀進來的 `owed`、`move`、`tendency`、`roster_add`、`item` 沒有造成錯。

## 五、問題（附選項與建議）

1. `memory $a 文字` 的 `$a` 是「$a 的記憶」還是「關於 $a 的記憶」？設計書沒寫。選項：(a) 當 `who`（現在的做法）；(b) 不認，整句當文字、不寫 `who`（記在主角身上）；(c) hold。建議 (a)，因為 memory 的 `who` 欄位意思是「是誰的記憶」，而範例（`memory $a 講價講得漂亮`）像是在記 $a 的看法；若 DOC-EV8 認為不是，請改成 `memory { who: …, text: … }`。
2. `tendency 服從 +1` 的 `+1`：欄位沒有次數。選項：(a) 當一次累積（現在的做法），`+2` 以上與負數 hold；(b) 設計書改成不寫數字；(c) 引擎補次數。建議 (a)；目前文件裡全是 `+1`，沒有 hold 的例子。
3. `tendency` 仍 hold 的 4 條：`tendency 溺愛 (一點)`（`(一點)` 沒有對應的寫法）、`<習慣的標籤>`、`<印記的標籤>`、`<群落的標籤>`（占位，要看是哪個標籤）。`標記`、`野外` 都在標籤表裡，已可轉。選項：(a) 文件改成 `tendency 溺愛`、占位換成表裡的名字；(b) 占位事件拆成每個標籤一個選項。建議 (a)，列給 DOC-EV8。
4. `move` 到區名：共用層只認街區。若 DOC-EV8 不想逐一改街區 id，另一個選項是 `dict/events.json` 的 `block_alias` 加「鏽帶 → 某街區」；但這會替設計書決定去哪一個街區，不是轉換器能猜的。建議照 IMP-31 決定 1 由設計書改成街區 id。

## 總指揮審定（2026-12-05）

- 收下。戰敗事件的效果全交共用的 `parse_clause`；進包 3 件，hold 317 條全屬內容缺口，A～L 交 DOC-EV8。
- 解讀 1～4 確認：`memory $a` 的 `$a` 是誰的記憶；`tendency +1` 是累積一次，+2 以上 hold；`owed` 收小、中、大；`move` 只認街區。
- 人情方向（`owed_to_pc` 和 `owed`）照設計書語意，不統一。
