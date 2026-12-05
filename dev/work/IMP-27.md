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

見最終報告的 IN1～IN12。
