# IMP-27 夜課技能完整轉進包（id 欄、連接技能轉換器）

分支：claude/stoic-gauss-lqlz0t。範圍：tools/import/、docs/content/NIGHT_LESSONS.md（只加 id 欄與表頭說明）、本檔，加 docs/log/DECISIONS.md 一行。照規格原樣轉寫，不改數值、不補沒寫的；平衡另做。最高準則：不因審核處理任何玩家匯入的東西；這張單沒有碰任何審核或年齡的東西。

## 各批出處

| 批 | 出處 | 程式 |
|---|---|---|
| 技能 id（IM1） | docs/content/NIGHT_LESSONS.md 技能表最後一欄 `id`；規則在「寫法的約定」的「技能的 id」 | night_skills.py `_rows` |
| 非連接三十筆（AUD-S3） | dev/work/M7-night-skills.md 第 12 節；確切的鍵值 dict/night_skill_scenes.json `skills` | night_skills.py |
| 連接技能的部位、當下、持續值、深、體位、單人、次數（IM2） | NIGHT_LESSONS 技能表的「部位」「效果」「深」「體位」「單人」「用法」欄 | night_skills.py `convert_link` |
| 連接技能多的那一句（AUD-S7 十一筆） | M7-night-skills 第 12 節 AUD-S7；dict `link_extras`（`covers` 是這一句對應的效果欄片段） | night_skills.py |
| 開放體位的十個技能 | NIGHT_LESSONS 技能表（用法「體位」）；id 同「體位一覽」的「解鎖的技能 id」 | night_skills.py |
| 體位 `per_round`、`requires`（第 4 項） | NIGHT_LESSONS 體位一覽、M7-night-skills 第 12、13 節 | items.py `position_rows`（IMP-26A 已做，本張只驗） |
| 風格標籤的 id（扮相的「掛在」） | LEWD_SYSTEM 第 2 節風格表 | items.load_style_tags |

## 技能 id 的規則（也寫在 NIGHT_LESSONS 寫法的約定）

- 格式 `nt_<分支>_<英文名>_<階>`：分支簡寫 `common`、`rel`、`sense`、`body`、`costume`；英文名是技能名的意思譯成一個短詞（小寫英文與底線，不用拼音）；同分支同階不重複；階是技能所在的那一階。DATA 3.1 的範例 `nt_rel_leash_3` 就是這個格式。
- 開放體位的十個技能：照「體位一覽」已寫的 id。
- 「延伸」表裡的技能用同名技能的 id（不另取）。
- 例外：驗收測試（`engine/tests/features/M7-night-skills.test.ts`）已經在用、IMP-26A 已轉出的 22 個沿用它的短 id（`nt_gaze` 這類）。26A 的 dict 裡沒轉出的另外 8 個（原本也是測試用的短 id：`nt_nun`、`nt_guest`…）改走規則（`nt_costume_not_allowed_2` 這類）；引擎測試用自己的內容，不受影響（IN1）。
- id 欄放在表的最後一欄（舊的讀表程式有的按欄位位置讀，放最後不會動到它們；ui/scripts/build-content.mjs 與 tools/art/icon_manifest.py 都按表頭名讀）。

## 件數

NIGHT_LESSONS 技能表 64 筆（第 12 節的「45」是 AUD-S3 30＋S7 11＋S9 3＋S8 1，不是技能表的筆數）：

| 類 | 筆數 | 轉出 | 沒轉 |
|---|---|---|---|
| 開放體位的技能 | 10 | 10（只有頭） | 0 |
| 非連接（被動 16、反應 3、說話 4、主動 5、姿態 1、道具 1） | 30 | 30（26A 22＋這張補 8：扮相的風格標籤有 id 了） | 0 |
| 連接 | 24（23 筆用法欄寫連接＋借過一下） | 13 | 11：兩種骰相加 10（`engine-gap`）、兩條連接兩組部位 1（`no-key`） |
| 合計 | 64 | **53** | 11 |

check-pack（`cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/night-skill.pack.json`）：night_skill 53、position 14、tendency_tag 27，0 個錯、0 個警告。包是 `python3 -I tools/import/night_skills.py` 一起寫的（night_skill＋out/ 裡已有的 position、tendency_tag）。

用引擎的 scene 開一場（scratch 測試，沒放進 repo）：落款、抱進懷裡、聽診、借過一下、咬耳朵（都需要掛的標籤是「有」）`blocks` 回空、`perform` 出一拍 `skill`；你說哪裡就哪裡在主動權 50 時被 `needs`（`scene_init max 49`）擋下，是預期的。

## 問題（IN）

- **IN1 id 的例外範圍**：只有 26A 轉出的 22 個沿用短 id，另外 8 個（扮相的 nt_nun 等）改走規則。選項：(a) 照現在；(b) 30 個都保留短 id；(c) 22 個也改成規則 id（引擎測試自帶內容，不受影響，只是改 dict 與表）。建議 (a)。
- **IN2 兩種骰相加（10 筆沒轉）**：效果欄的「+1d6＋1d3」（半顆骰）在連接技能的 `on_use`／`link` 要寫兩種骰，引擎 `readSceneDef` 的 `parseDie` 只收一顆；欄位表收陣列，所以包進引擎會報「scene.on_use.their_load 要是骰」。指腹游走、交給你、我來教你、一手一個、再一口、纏身、抱緊、歡迎回來主人、揪領子、吻走。選項：(a) 引擎讓連接技能的 `on_use`／`link` 收骰的陣列（被動、主動的 `SceneFx` 已經有現成的讀法）；(b) 內容改成一顆骰（改數值，平衡階段決定）；(c) 先不進包。建議 (a)；轉換器已備好：`night_skills.py --dice-array` 寫成陣列（欄位表驗過），引擎改好後預設改成開。
- **IN3 兩邊都要（1 筆沒轉）**：「一次對同一個人建立兩條連接」，兩組部位配對（前與加裝，或前與後）。`double` 是同一個部位再接一條、`targets: 2` 是接兩個人，都不是。選項：(a) 引擎讓 `double` 也能用在不同的 `my_part`（第二條用另一個部位）；(b) 寫成單一條連接、部位列全（丟掉「兩條」）；(c) 先不進包。建議 (a)。
- **IN4 共通與軸的技能不寫 `tag`**：`play.ts` 的 `blocks` 看到 `info.tag` 就要求人有那個標籤，「common」「body」不是標籤，技能用不出來（scratch 場景測過）；nightclass 與 night.ts 都把共通與軸當沒有標籤。26A 轉出的 22 個原本寫 `tag: 'common'`／軸 id，這張改成不寫。選項：(a) 轉換器不寫（現在）；(b) 引擎 play.ts 跟 night.ts 一樣略過 `AXIS_TAGS`（欄位表的說明寫了可以寫 common 與軸）。建議 (a) 先頂著，(b) 排進 NS-FOLLOW 一併修。
- **IN5 扮相技能的 `tag` 是風格 id**：照 LEWD 1.1「扮相直接用服裝風格的 id」，寫 `nurse`、`nun`、`magical_girl` 這類（LEWD 第 2 節風格表）；它們不是 `tendency_tag` 的筆，欄位表的 `ref: tendency_tag` 在編輯器會找不到，場景擋下的訊息顯示 id 而不是中文名。選項：(a) 照現在；(b) 補十四個扮相的 `tendency_tag`（改 IMP-19 的「扮相不開標籤」）。建議 (a)。
- **IN6 變身的風格**：dict 原本寫驗收測試用的 `tg_magical`，不存在於任何設計書；第 12 節寫 `<風格>`。改成 `magical_girl`（LEWD 第 2 節）。
- **IN7 「深」沒轉的**：連接技能的 deep 只收 `on_use`（感載、契合、主動權）與 `link` 的一顆骰。留個手印（對方有「痛」時契合再 +3，要條件）、一手一個（連著不只一個人時少一顆骰的規則不算）、落款（開場契合改成 +8，deep 沒有 `mark`）、纏身（一次三條）、聽診（對方再 +1d3，deep 只收一顆骰）沒轉，各記一條 `residual`。非連接技能的「深」除了聽你擺佈，26A 沒轉、這張也沒轉（要逐筆寫 `deep.scene`，第 12 節沒給）。選項：(a) 排一張小單補引擎的鍵與第 12 節的逐筆；(b) 平衡階段一起看。建議 (b)。
- **IN8 學習條件與體悟沒轉（64 筆都沒有）**：技能表的「學習條件」欄（慾求 30、馴化 60 以下、對象 3 人、穿著女僕風格、外觀有豐滿詞條…）應該寫 `requires`（`bridge`、`experience`、`conditions`）；26A 的 22 筆也沒有。不寫時引擎照階開階、體悟是階 × 10，沒有額外的學習條件。選項：(a) 另開 IMP-28 做學習條件轉換；(b) 內容端先不管。建議 (a)。
- **IN9 「延伸」沒轉**：10 個延伸技能（NIGHT_LESSONS 各分支的「延伸」表）與 AUD-S8 的說悄悄話（日常）要寫 `outside`；`night_skill.json` 欄位表現在沒有這個鍵（DATA 3.1 與 abilities/outside.ts 在讀它）。選項：(a) 欄位表加 `outside`（cpp-data 小單）後再轉；(b) 照 GNS-1 排在 DD7 之後。建議 (a)，一起做。
- **IN10 部位與體位欄讀不成 id 的，轉出時略過並記 `residual`**：指腹游走「手碰得到的任何體位」、交給你「對方是上位的體位」、一手一個「三人以上的體位」是描述，不寫 `positions`（等於每個體位都能用）；冰涼的手的「對方的義體部位」沒有固定 id，不寫；纏身的「對方任兩個部位」寫體位一覽的八個部位 id、`double: true`；聽診原文沒有持續值，寫 `link: {}`（要有連接 `part_bonus` 才用得上）。選項：(a) 照現在；(b) 描述類的由人逐筆列體位 id。建議 (a)。
- **IN11 合成包還沒放夜課技能**：`build_slice_b.py` 還把 `position` 排除在合成包外（它的 `unlocked_by` 引用 night_skill）；night_skill 與 position 現在可以一起進包（check-pack 0 錯），要不要併進切片的合成包由 IMP-26B 計數時定。建議併。
- **IN12 英文名是我譯的、件數**：32 個新 id 的英文名（`cutin`、`each_hand`…）是照意思取的短詞，沒有設計書依據，請總指揮掃一眼；第 12 節的「45／45」是 AUD-S3、S7、S9、S8 的合計，技能表實際 64 筆（轉出 53）。

## 總指揮審定（2026-12-05）
- IN1：(a) 照現在。
- IN2：(a) 引擎讓連接技能的 `on_use`、`link` 收骰的陣列。交 M7-small-1；做完後轉換器打開 `--dice-array`。
- IN3：(a) 引擎讓 `double` 也能用在不同的 `my_part`。交 M7-small-1。
- IN4：先照 (a)，轉換器不寫 tag；另外 (b) 讓 play.ts 和 night.ts 一樣略過 `AXIS_TAGS`，交 M7-small-1。
- IN5：(a) 照現在。
- IN6：`magical_girl` 確認，照 LEWD 第 2 節風格表。
- IN7：(b) 平衡階段一起看，列進總表。
- IN8：(a) 開 IMP-28 轉學習條件與體悟。
- IN9：(a) `night_skill.json` 加 `outside`，引擎交 M7-small-1；轉換延到 IMP-28。
- IN10：照現在，列進總表。
- IN11：併進切片合成包，交 IMP-26B。
- IN12：英文名照現在，列進總表給使用者掃。
