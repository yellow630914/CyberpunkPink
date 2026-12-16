# 0ja 四件純資料小修（cpp-data）

來源：使用者 2026-12-16「都照建議」。只改設計書（docs/content）、測試與本工單；不動引擎程式、`ui/src/stores/engine.ts`、轉換器；不新增效果或規則。

## 一、結果一覽

| 件 | 結果 |
|---|---|
| 1 替她帶話接進畢業線 | **沒做**（轉換器寫不出，回報） |
| 2 輿論戰規格句移到設計備註 | **沒做**（轉換器靠正文讀，回報） |
| 3 兩個選項改名 | 做完 |
| 4 母帶 ⑧ 讀緋夜祭嵐的秘密 | 做完 |

## 二、每件改了哪裡

### 件 3（docs/content/BOND_QUESTS.md）
- bq_maggie 第 2 點（約 1562 行）：「只畫，不進場景（定力 10）」→「只畫畫就好（定力 10）」。
- bq_min 第 3 點（約 1654 行）：「不進場景，坐在窗邊陪她看樓下」→「坐在窗邊陪她看樓下」。
- 旗標、檢定、效果、結果的字都沒動；重建後 pack 只有這兩個 label 不同。

### 件 4（docs/content/QUESTS.md「母帶」⑧「被換掉的計畫」）
- 改前：正文一整段講計畫（2046 年、被換成警備局、不知道是誰換的），後接四個爆炸線結局的分支句。
- 改後：共同開頭只留「她拉開抽屜，把一疊紙放在桌上，紙邊已經發軟，頁首寫的是她的機甲小隊。她用手指按住頁首的隊名，按了一下，鬆開。」；之後一句有／沒有分支：
  - 有 `end_fest_arashi_secret` 時：「這份計畫你在機甲墳場的雨裡看過，她沒有再從頭說一遍，只把它推到你面前，讓你再看一眼頁首。」
  - 沒有時：原本的計畫敘述（2046 年、警備局、不知道是誰換的）原字照搬。
  - 後面四個爆炸線結局分支不動。
- 條件、旗標、成功立的 `end_tape_plan` 都沒改；加一則「（工單 0ja 設計備註：…）」，轉換器搬進該點 design_note。緋夜祭 ③ 沒動。
- 寫法照既有的「有 `旗標` 時，…；沒有時，…」（player_text 的 `split_branch_sentence`），重建後成為 `text_if` 的 `flags`／`flags_none` 兩段。text_if 盤點：38 個點、71 段 → 38 個點、73 段（同一個點多兩段）。

### 件 1（總指揮合併時補做，走做法 b）
- 子代理回報：轉換器的 text_if 只認 `[a-z0-9_]+` 並一律讀成 `story:` 旗標，事件原本立的 `hoko:message_carried` 讀不到，停下來。
- 總指揮改用做法（b），不動轉換器：EVENTS_CITY `si_hoko_message`「答應她」改立 `story:hoko_message_carried`；畢業 ④ 加一句「主角有 `hoko_message_carried` 時，…」（句中不能有「；」，否則整句被當設計句搬走）。重建後畢業 ④ 的 text_if 有 `rg_encore_tape`、`hoko_message_carried` 兩段。text_if 盤點 38 個點、74 段。
- 原旗標 `hoko:message_carried` 沒有其他讀者，直接換掉。

### 件 2（沒做）
- 五處（fx_monroe 4a、fx_chihaya 5d、cp_jo 4、rg_onair 4、rg_firstsight 3a）的 `opinion.setup`（議題名、回合、強度、對手、開場格）已經在資料欄位裡，但它們是 `tools/import/lib/q_embed.py` 的 `build_opinion` 從正文那一句讀出來的（`腳本化`／`輿論戰` 起、到「成功：」之前的那一段：類型、回合、對手、強度、議題名、開場格）。
- 規定的位置（設計備註放在效果之後）在「成功：」那一行以後，`build_opinion` 讀不到；就算改放前面，括號裡不能再有括號，而類型寫在「（造勢，6 回合）」的括號裡。重建後 `opinion.setup` 會變，甚至讀不出對手而整點退成 story。依「若只存在正文、轉換器靠正文讀，回報不要動」，沒改。
- 另外：這五個點的 text 幾乎全是規格句，搬走後正文是空的（引擎沒有 text 時自己組「線名：點名。」），要不要補敘事也要決定。
- 建議：先讓轉換器在讀完 opinion 之後，把規格句搬進 design_note（或讓 `build_opinion` 也讀設計備註），再搬。

## 三、不變式（3610～3616；每條附測試）

測試：engine/tests/data/0ja.test.ts

- （3610）件 3-a：bq_maggie_2 的選項叫「只畫畫就好」，檢定、旗標、效果、結果的字不變，選項名字裡沒有「不進場景」。
- （3611）件 3-b：bq_min_3 的選項叫「坐在窗邊陪她看樓下」，仍是立 `bq_min_end_skin`、走結局 skin，三個選項，名字裡沒有「不進場景」。
- （3612）件 4-a：end_tape ⑧ 的 text_if 最前面是 `flags`／`flags_none` 的 `end_fest_arashi_secret`，後面是四個爆炸線結局；requires、success 沒變；旗標有寫入者。
- （3613）件 4-b：有該旗標讀到「看過」那一句且沒有 2046、警備局、不知道是誰換的；沒有該旗標讀到原本的計畫敘述；兩種讀法開頭相同。
- （3614）件 4-c：緋夜祭 ③ 原樣；⑧ 的玩家文字沒有反引號、設計備註、工單、旗標；design_note 有「工單 0ja 設計備註」；全包任務檢查 0 問題。
- （3616）件 1：「答應她」立 `story:hoko_message_carried`，畢業 ④ 的 text_if 有兩段；件 2（沒做）：五處規格句與 opinion.setup 原樣。

同步更新的盤點測試：`tools/import/tests/test_player_text.py`（text_if 盤點 71 → 73 段）、`engine/tests/features/0by-quest-text-if.test.ts`（同）、`engine/tests/data/0dp-6c.test.ts`（⑧ 讀的旗標多一個 `end_fest_arashi_secret`）。

## 四、驗證

- `python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`：quest 202、event 812、lore_entry 328，與改前相同；重建前後 pack 只有 end_tape 點 8、bq_maggie_2、bq_min_3 三處不同。
- engine `tsc --noEmit` 過。
- vitest：tests/data、features/0dp-5、0by-quest-text-if、0gu、0in-c、0cb、0is、0iq-flag-writers、smoke/invariants-doc，共 61 個檔（含新的 0ja 7 個測試）全過。
- `python3 -I -m unittest discover -s tools/import/tests` 全過（text_if 盤點改 73 後）。
- `python3 tools/docs/check.py`：0 個問題。

## 五、拿不準的地方

- （3615）件 4「只補沒說的部分」：緋夜祭 ③ 已經講完計畫的全部內容，⑧ 沒有「沒說的」新事實可補，又不能發明內容，所以「有」那一段只寫「看過了、沒有再講一遍、把紙推過來、讓你再看一眼頁首」。要不要補別的由總指揮決定。
- 為了讓沒走過 ③ 的人讀原本的敘述，我把共同的開頭縮短、把計畫的細節移到「沒有時」那一段；沒有該旗標的玩家讀到的字順序略有不同（「按住隊名」在計畫細節之前），字本身一個沒改。
