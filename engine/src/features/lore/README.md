# features/lore：世界書（M7-lore）

回答掛點 `ai.lore`；登記內容種類 `lore_entry`。規格：PROMPTS 9.1～9.6、13.1～13.3；DATA 第 15 節。組裝（常駐進 system 的 `<lore>`、觸發進 `<worldbook>`）是外殼的事（`shell/ai/compose.ts`）。

- `model.ts`：條目的格式與檢查（`entryProblems`）、讀成 `LoreEntry`（`readEntry`）、提示詞組的覆寫（`LoreOverrides`、`applyOverrides`）與任務設定（`TaskLore`、`readTaskLore`）。
- `answer.ts`：`answerLore`：判斷順序、比對、預算、變體（檔頭有完整的順序）。
- `zh.ts`：比對用的繁簡折疊（只收常見字的對照，要補字加在 `PAIRS`）。

## 對象與隊友（v0.1.7）

`LoreQuery.cast`（這場的對象，重要的在前）自己的條目一定進、最先拿預算、送全文；`LoreQuery.mates`（隊友）與只被提到名字的人送短版（`brief`，沒寫取第一段：`autoBrief`）。詳細在 PROMPTS 9.6 與 `answer.ts` 檔頭。

## 提示詞組的 lore（`Promptset.lore`，外殼原樣轉交 `LoreQuery.overrides`）

```json
{ "overrides": [ { "uid": 2001, "content": "（玩家改過的內容）", "extensions": { "cpp": { "mode": "off" } } } ],
  "added":     [ { "uid": 9001, "key": ["雨"], "content": "…" } ] }
```

`overrides` 用 `uid` 或 `id` 指到一筆，欄位一欄一欄蓋掉（`extensions.cpp` 也是）；`added` 是完整的條目（`uid` 必填，`id` 沒寫是 `user_<uid>`，id 相同整筆取代）。格式不對的項目整項略過。

## 任務頁的世界書設定（`Promptset.tasks[鍵].lore`，轉交 `LoreQuery.taskLore`）

```json
{ "modes": ["constant", "keyword"], "match": ["brand"], "maxChars": 2000 }
```

`modes`：這個任務收哪幾種方式（沒寫是全部；不在清單的回 `idle`）；`match`：任務頁顯示用，比對的文字由外殼組好放在 `LoreQuery.scan`；`maxChars`：這個任務的合計預算（和 `LoreQuery.budget` 取較小的）。

## 暫定讀法（和規格沒寫清楚的地方）

- 次關鍵字：`keysecondary` 有寫時，要再命中其中一個（酒館的 AND_ANY）。
- `world:` 開頭的變體旗標就是 `state.flags` 的同名鍵；`filter:no_<題材>` 是內容篩選關掉該題材。
- 依層：有子網（`state.location.subnet`）算網內。
- 超出預算：一組裡第一條放不下，後面的都不塞。
