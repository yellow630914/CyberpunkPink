# 0da：`cp_shiori` 4a 的判定難度進 `check.dc_if`、`bq_rin_1` 的頓號分支句改寫（cpp-data）

- 來源：`docs/log/DECISIONS.md` 2026-12-10（使用者裁決，照總指揮建議）「`cp_shiori` 4a 的判定難度加減進資料的 `check.dc_if`，設計書把台詞與機制分開寫」；`dev/work/0by-quest-flag-branches.md` 第一節 B／C／G 類（4a 夾 DC、`bq_rin_1` 的頓號並列）。
- 規格出處：`docs/content/QUESTS.md` 「詩織『樓下的黑色轎車』」第 4a 點（3012、3014 行）；`docs/content/BOND_QUESTS.md` 「鬼塚凜『喊口號』」任務點 1（2033 行）；`docs/systems/DATA.md` 14.4（`check.dc_if`：由上而下第一個成立的取代 `dc`）、14.4 `text_if`。
- 不變式：2913
- 狀態：完成（待總指揮重建正式包與驗收）。沒有碰 `engine/packs/base/pack.json`、`tools/import/out/`。

## 一、改了什麼

### 設計書（兩處，行數都沒變，世界書的行號引用不受影響）

- `QUESTS.md` 3012 行（4a 的節點敘述）：只留敘事與「交涉（魅力）DC 19」；DC 加減、開場風向、流程說明各寫成獨立的設計句（句裡有旗標反引號，轉換時整句進 `design_note`）。談成與談不成的台詞搬到選項的成功／失敗結果。
- `QUESTS.md` 3014 行（選項「談條件」）：檢定括號寫 `交涉 DC 19；有 \`a\` 且 \`b\` 時 DC n；…`，共 11 條 `dc_if`（寫法見下）；成功、失敗兩支各寫自己的敘述；失敗的敘述寫成 `有 \`cp_shiori_onair\` 時，…；沒有時，…`（兩個分支都有台詞）。
- `BOND_QUESTS.md` 2033 行（`bq_rin_1`）：`有 \`…_kasumi\`、\`…_yours\` 時` 改 `有 \`…_kasumi\` 或 \`…_yours\` 時`。

### 轉換器（`tools/import/quests.py`）

- 新函式 `parse_dc_if(piece)`：選項檢定括號裡的 `有／沒有 \`旗標\`（且 …） 時 DC n` → `{ requires: { flags／flags_none: […] }, dc: n }`，掛在這個選項的 `check.dc_if`（順序照原文）。只認旗標；頓號並列不收；沒有檢定可掛時記 `field-mismatch`。`convert_option` 在讀檢定之前先試它。
- 沒有動 `player_text.py`、`q_lang.py`、引擎。

## 二、轉換結果（暫存目錄看過，沒寫 out/）

全 188 條線，與改前（同一份轉換器跑 HEAD 的設計書）逐點比對：只有 `cp_shiori` 4a 與 `bq_rin` `bq_rin_1` 變了。

- 4a「談條件」：`check = { charm, negotiate, dc 19, dc_if × 11 }`；`success.text`＝簽名那一段；`fail` 只有 `set_flags` 與 `text_if`（`cp_shiori_onair` 成立／沒有，各一句台詞）；節點 `text` 只剩敘事與「交涉（魅力）DC 19」；`design_note` 有 DC 加減原文、開場風向 −1、走「跟車回去」的流程句。
- `bq_rin_1`：`text_if` 兩段（`flags`＝`fc_tokko_end_rin`；`flags_any`＝`kasumi`、`yours`），`design_note` 不再有。
- 把這兩點換進正式包的複本跑 `npm run check-pack`：0 個錯（`dc_if` 讀的旗標算「有人讀」，`cp_shiori_policy`、`_reads`、`_fought`、`_voice_lost` 不再是沒人讀的警告）。

### `dc_if` 的 11 條（引擎是第一個成立的取代，不是加減，所以同時成立的照原文加減算好；V＝`voice_lost`、P＝`policy`、R＝`reads`、F＝`fought`）

V+P+R+F 19、V+P+R 17、V+P+F 21、V+P 19、P+R+F 16、P+R 14、P+F 18、R+F 19、P 16、R 17、F 21；都不成立＝19。公式 19 + (P −3) + (R −2) + (F +2) + (V +3)，單元測試逐一檢查所有走得到的組合（V 必有 P）。

## 三、規格裡不清楚或我替它定的（請總指揮或使用者看）

1. **加減是否疊加**：原文逐條寫「有 X 時 DC −3」，沒有明說疊加；我照疊加算（最自然的讀法）。如果其實是只取最優或只取第一條，11 條要改。
2. **`voice_lost` 的 +3**：寫在第 4 點失敗的敘述裡（「交涉的 DC +3，因為他已經不想談了」），不在 4a 的本文；它影響的是 4a 這個檢定，所以我併進 `dc_if`（V 必有 P，4 條）。第 4 點本文沒動（那句仍在它的 `design_note` 裡，是重複說明）。
3. **`bq_rin_1` 的頓號當「或」**：原文沒寫且／或。依據：同一條線的開頭 `flags_any` 就是這兩個旗標加 `fc_tokko_end_rin`，而 `eighth_kasumi` 與 `eighth_yours` 是兩種互斥的結局，寫成「且」永遠不會成立。若使用者要的是別的意思，改一個字。
4. **成功的敘述沒有分支**：原文只有談不成那一支有條件（`onair`），所以只有失敗結果有 `text_if`，成功結果是單一敘述（原文搬過來，把一段拆成兩句）。「各分支的成功／失敗台詞」我只用原文已有的字，沒有補新台詞。
5. 失敗的兩條台詞（`onair`、沒有）都以「他請主角下車」開頭，是為了讓轉換器能拆（結果文字裡的「。」會被讀成逗號，句首敘事＋分支的寫法在結果欄拆不出來，所以寫成「有…時，A；沒有時，B」）；若之後要共用句首敘事，需要改 `player_text.split_branch_sentence` 讓它認「；」結尾的句首（目前不認）。
6. 「「或」與「且」混用寫不出來」（接在公開直播失敗之後只有有 `policy` 才走 4a）仍是原文的暫定備註，沒動，在 `design_note`。
7. 節點層的 `check:`（kind `check` 的「檢定：」行）還不讀 `dc_if`；只有選項括號。這張單用不到，沒做。

## 四、測試

- 新：`tools/import/tests/test_0da.py`（7 個：`parse_dc_if` 的形狀與不猜的寫法、4a 的 `dc_if` 11 條結構、所有走得到的旗標組合的 DC 與加減公式一致、成功／失敗／收錢各自的台詞、節點本文沒有機制字、`bq_rin_1` 的 `flags_any`）：通過。直接讀設計書轉換，不依賴正式包。
- 改：`tools/import/tests/test_player_text.py`（正式包盤點 20 個點／41 段 → 22／45；4a 與 `bq_rin_1` 的正式包例子）、`engine/tests/features/0by-quest-text-if.test.ts` 最後一條（4a 的斷言換成新形狀）。**這兩處讀正式包，重建 `pack.json` 之前會失敗**（引擎那條我跑過：22 過、1 個等重建）；我拿換進兩點的複本驗過 Python 那邊的數字。
- `python3 tools/docs/check.py`：見回報。

## 五、總指揮要做的

1. 重建正式包：`python3 -I tools/import/build_all.py`（會重寫 `out/` 與 `engine/packs/base/pack.json`）；預期只有 `cp_shiori` 4a 與 `bq_rin_1` 變，`quest_split.json` 的 `branches` 筆數多 2（`bq_rin_1` 的節點、`cp_shiori` 4a 的選項失敗結果）。
2. 重建後跑 `test_player_text.py`、`test_0da.py`、`engine/tests/features/0by-quest-text-if.test.ts`、`npm run check-pack`。
3. 不變式編號。
4. 請測試 session 重驗：4a 的 DC（有／沒有 `policy`、`reads`、`fought`，從公開直播失敗過來與從「我去跟他談」過來各一次）、談不成時詩織有／沒有 `onair` 的下樓台詞、`bq_rin_1` 的兩個結局組合。
