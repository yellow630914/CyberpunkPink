# 0dp-6a：傳奇「緋夜祭」（end_fest）、嵐的秘密

來源：dev/work/0dp.md A2（緋夜祭）、第 3 節（嵐的秘密）、第 5 節批 6、第 6 節第 9 項、第 15 項；docs/log/DECISIONS.md 2026-12-16（使用者照建議：傳奇緋夜祭就是城市大事緋夜祭、終幕專屬版本；嵐接緋夜祭任務一；「不再因為設計書的一句話改系統，缺的用近似處理」）。
依賴：0dp-4 的格式與轉換器（`variants`）；0dp-0 補的目擊事件與 `lg_arashi_seen`、`lg_arashi_met`；0dp-4 對宵、諾瓦秘密的做法（`reveal_gates.json` 改 `basis: line` 加旗標）。
做的人：總指揮派的 cpp-data 子代理。不提交；總指揮驗證後提交。**沒有動引擎程式、沒有動 `ui/src/stores/engine.ts`、沒有動轉換器、沒有新增效果種類或規則、沒有新增敵人。**
規格出處：STORY_QUESTS 第 2 節（傳奇規則、緋夜祭兩種終幕）、NPCS 10.2（嵐）與 10.7b（莫里森）、10.1、DATA 14.4、14.8、14.9、ENEMY_ROSTER 傳奇人物表、COMMISSION_TEMPLATES 護送；QUESTS「傳奇的線 / 緋夜祭（`end_fest_`）」（新）。
重建：`python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py`（改了 reveal_gates），再 `python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`；quest 197→198、commission 69→71，lore_entry 328、event 812 不變。

## 一、做法

在 QUESTS「傳奇的線」裡「牆的另一邊」之後加「緋夜祭」（`end_fest`，開頭 `auto`，條件街頭信譽傳說），十個任務點，沒有標籤、沒有成人場景、沒有血腥與懷孕；嵐、莫里森都是成年人。不寫 `deadline`、`exclusive`、`missable`、`repeatable`。**不接緋夜祭的時間**：沒有任何任務點讀 LIFE 的城市大事旗標或時間條件，「祭典那一晚」只由任務點 ⑦ 起的敘述帶出來（使用者指示）。

| # | 任務點（`id`） | 在哪 | kind／檢定 | 立旗標 |
|---|---|---|---|---|
| 1 | 還亮著的燈（`lamp`） | 機甲墳場・殘骸群（F1） | check 機械 DC 19（暫定） | `end_fest_lamp`、`lg_arashi_tsubaki` |
| 2 | 下雨的下午（`rain`） | 同上 | story | `end_fest_rain` |
| 3 | 抽屜裡的計畫（`plan`） | 同上 | story（嵐的秘密） | `end_fest_arashi_secret` |
| 4 | 站在塔前的人（`route1`） | 同上 | choice 三個選項：`hizakura +1`、`hizakura −1`、不動 | `end_fest_one` |
| 5 | 雷鳥和白椿那一夜（`rumor`） | 機甲墳場・星旗前進基地外圍（F7） | check 街頭直覺 DC 19（暫定） | `end_fest_rumor`、`lg_thunderbird_rematch` |
| 6 | 賭注（`bet`） | 同上 | story（莫里森登場） | `end_fest_bet` |
| 7 | 貨櫃場的後門（`yard`） | 舊港・貨櫃城・貨櫃場（F3） | check 調查 DC 19（暫定） | `end_fest_yard` |
| 8 | 後門的車隊（`gate`） | 同上 | combat 傭兵步兵 ×3、重火力手 ×1，V 級，戰敗 `pow` | `end_fest_gate` |
| 9 | 賭注的另一半（`route2`） | 同上 | choice 三個選項：`hizakura +1`、`hizakura −1`、不動 | `end_fest_two` |
| 10 | 祭典那一晚（`finale`） | 同上 | 委託副本，`variants` 兩版 | 結局立 `end_fest_loosen`／`end_fest_hold` |

- **流程**：一點一點接下去，每一點讀前一點的旗標，沒有分支（DECISIONS 2026-12-16）。①～④ 是任務一（嵐），④ 是任務一最後的調整；⑤～⑨ 是任務二（莫里森），⑨ 是任務二最後的調整。兩次調整各最多動 `hizakura` 1 格（DATA 14.8）。
- **終幕兩版**（STORY_QUESTS 第 2 節的表）：`hizakura` ≤ 0 是鬆動（委託「散場」`end_fest_c_loosen`，委託人同人眾的社團長們，目標勢力緋櫻，最後一階段打嵐）；`hizakura` ≥ 1 是鞏固（委託「並肩」`end_fest_c_hold`，委託人嵐，目標勢力星旗，最後一階段打雷鳥，嵐的白椿在隊上）。`hizakura` 範圍 −3～3，兩版恰好蓋滿，沒有預設版。兩份都是護送型、大型五階段、V 級，三個面（現實、內海、輿論）都用到，最後一階段只有現實（機甲首領戰）；六個連動 `route_planned`、`route_dark`、`city_watching`、`trail_lost`、`decoy_signal`、`checkpoint_cleared` 照護送型。現實面的地圖都是現有的：散場用 `map_container_yard`、`map_shop_street`、`map_checkpoint`、`map_rooftop`、`map_container_yard`；並肩用 `map_container_yard`、`map_shop_street`、`map_checkpoint`、`map_container_yard`、`map_container_yard`。
- **機甲戰**：用現有的敵人，不新增。嵐用 `en_nm_legend_arashi`（ENEMY_ROSTER 已有，base `en_pilot_ace`）；雷鳥 ROSTER 沒有她那一行、也沒有替身敵人，用 `en_pilot_ace`（星旗塗裝，寫在文字裡）。委託裡的決定性一步照轉換器的做法讀成首領位階（`encounter: ["boss"]`），目標是走到終點格；首領替身的 id 只留在文字與設計備註。
- **結局**：`loosen` 與 `hold`，各由結局自己的 `reward.set_flags` 立世界旗標 `end_fest_loosen`、`end_fest_hold`（DATA 14.9）。規格寫的後果（鬆動：少一個地標、緋櫻市場份額下滑、萌文化被質疑、多一組美式公路文化的事件；鞏固：緋櫻在新聞上抨擊星旗、多一組萌文化的事件）這一單只寫在結局敘述，沒有做成事件；歷練點只有委託副本的大型（60），結局不另給。
- **秘密**：③ 立 `end_fest_arashi_secret`；`tools/import/lore/reveal_gates.json` 的 `NPCS:2431`（嵐，`lore_secret_075`）改 `basis: line`、`tentative: true`、`quest: end_fest`，加 `flag_source`（docs/content/QUESTS.md，第 8527 行）。重建後 gate 讀 `story:end_fest_arashi_secret`；**世界書的秘密現在沒有仍 off 的了**（81 條全接上，mapped 81、off 0）。秘密內容照 NPCS 10.2，一條不加不減。`NPCS:363`（何伯）的 `flag_source.line` 因為 QUESTS 多了 116 行，從 8948 改成 9064。
- **補寫入者**：`lg_arashi_tsubaki`（①，NPCS 10.2 鉤子「在機甲墳場第一次看見白椿亮著的同步燈」）、`lg_thunderbird_rematch`（⑤，NPCS 10.7b 鉤子「在前進基地聽到雷鳥和白椿那一夜」）原本沒有寫入者，這一單補上，情節對得上，沒有硬寫。其他 `lg_arashi_*`（`_seen`、`_met`）0dp-0 已有寫入者，不動；雷鳥只有鉤子那一個旗標，沒有 `_seen`、`_met`。
- **設計備註**：規則句與暫定的說明都放在效果後面的「（工單 0dp6a 設計備註：…）」，括號裡沒有再套括號，沒有反引號的效果語法；正文只有敘述。
- **小改動**：QUESTS 第 5 行總覽與「傳奇的線」開頭兩處（寫了兩條）；STORY_QUESTS 1.2 的 `lg_` 備註加一句（嵐、雷鳥的鉤子由本單寫）。

## 二、規格缺、看不懂或互相矛盾的地方（照原樣轉寫，不猜；見第 3 節）

1. 傳奇各階段的 DC 規格沒有寫。暫定：任務點用 V 級的 19，終幕與其中的檢定照 V 級標準 22。
2. 「祭典當晚的暴動」的起因與雷鳥「趁亂出手」的方式，規格沒寫。暫定讀成：緋櫻警備局以安全為由清場、攤主與社團不肯走，人群聚起來；星旗用打著勞軍旗的補給卡車載傭兵堵住後門。
3. 「鬆動」「鞏固」兩邊玩家站的位置規格沒寫明。暫定：鬆動＝你站在人群一邊，護送社團長與攤主出場，嵐奉命守門是最後一關（嵐輸了退出，不會死）；鞏固＝你和嵐並肩，護送留到最後的攤主與觀眾，雷鳥是最後一關。這個讀法由「鬆動：暴動成功、雷鳥趁亂、嵐奉命鎮壓」「鞏固：和嵐並肩擋雷鳥」推出來。
4. 白椿「最後一次出場」之後同步燈熄不熄，規格沒寫（NPCS 只寫她怕燈熄掉）。暫定：兩版結局都寫燈還亮著；鞏固版白椿最後一次出場之後沒有再動、也沒有人再坐進去，鬆動版嵐輸了退出，燈一樣亮著。
5. 莫里森的外觀、行程、台詞 NPCS 10.7b 寫「留到潤色」，這一單只用改裝車、賭注與她的想要與怕當記號，不寫外觀。
6. 莫里森沒有具名替身敵人（ENEMY_ROSTER 傳奇人物表沒有她那一行），也沒有戰敗事件的規格；終幕「並肩」的戰敗用星旗的預設 `pow`，決定性一步用 `en_pilot_ace`。嵐的戰敗事件 ROSTER 寫 `tuning`，轉換器對到緋櫻的 `df_tuning_hokouka`。
7. 護送型的決定性一步在範本裡是「把被護送的人送到終點格並撐到敵人倒下或撤走」，沒有「打倒首領」的欄位；終幕兩版的最後一階段因此寫成首領位階加走到終點格，不是打倒。這和 0dp-4 的竄改型（目標是打倒）不同。
8. 結局旗標的命名：DECISIONS 與 0dp.md 寫 `end_<計數器>_<版本>`，這條線的計數器是 `hizakura`，但線 id 是 `end_fest`，結局旗標照 0dp-4 的做法用線 id 加版本：`end_fest_loosen`、`end_fest_hold`。
9. 傳奇的敵人是 V 級首領，COMMISSION_TEMPLATES 的首領戰預算上限是 8 點，這一單沒有為它改預算（同 0dp-4）。
10. 同人眾的好感與緋夜祭本身（LIFE 8.2 的三天城市大事）：這條線不依賴它們（使用者指示與 0dp.md 第 6 節第 9 項建議）；城市大事「緋夜祭」進行中的街頭事件（`ev_st_port_hiyosai`、布丁的決賽）仍照原本的旗標，與這條線互不相干。

## 三、要使用者決定的事

1. **`hizakura` 的門檻走不走得到**（dev/work/0dp.md 第 6 節第 15 項，原樣記下，不改數值）：計數器範圍 −3～3，現有的小線約 22 處推 `hizakura`，兩次調整只能動 2 格。鬆動是 ≤0、鞏固是 ≥1，兩邊是否都走得到，請平衡 session 驗一次；這一單沒有改任何門檻。建議：平衡之前先不用動資料，結局的歸屬現在由計數器決定，不會壞。
2. **DC 是暫定的**（見二、1）：任務點 19、終幕 22。建議平衡 session 一起看。
3. **兩邊玩家站的位置與「護送」型**（見二、3、7）：請確認讀法。建議：照現狀；如果要讓終幕是「打倒首領」，可以把兩版的類型改成別的有首領決定性一步的型，但那是改範本與轉換器，不在這一單。
4. **後果事件**：鬆動的「少一個地標、緋櫻市場份額下滑、萌文化被質疑、美式公路文化事件組」與鞏固的「新聞抨擊星旗、萌文化事件組」，這一單只立旗標 `end_fest_loosen`、`end_fest_hold`，沒有讀它們的事件（`end_` 立了沒人讀不會警告）。建議：另開一單寫，規格要先補內容（尤其是少哪個地標）。
5. **母帶要不要讀 `end_fest_arashi_secret`**（0dp.md 第 6 節第 2 項建議「A4 公開時讀同一個旗標」）：這一單只立旗標，母帶那一條寫的時候直接讀，不用再改這條線。
6. **傳奇的任務序數會和其他單撞**：quest 總數 197→198、commission 69→71。這一單與白槌之夜（另一個子代理）、0dp-7 都要加，合併時 `0dp-0`～`0dp-7` 的「quest 198」「commission 71」測試要一起改。

## 四、不變式（3540～3559）

編號要和其他 session 協調後才領，下面先寫（待編號）。每一條對一個測試，檔案是 `engine/tests/data/0dp-6a.test.ts`，測試標題寫「不變式（待編號）0dp6a：…」。

| 編號 | 不變式 | 測試 |
|---|---|---|
| 3540 | `end_fest` 在正式包裡：line 是 legend、十點、開頭 auto 要信譽傳說、沒有標籤、每點有正文 | 「end_fest 在包裡…」 |
| 3541 | 不寫日期：沒有任何點讀時間或城市大事旗標 | 「不寫日期…」 |
| 3542 | 傳奇線不寫 `deadline`、`exclusive`、`missable`、`repeatable` | 「傳奇線不寫…」 |
| 3543 | 流程固定：後一點讀前一點的旗標，第一點沒有條件 | 「流程固定…」 |
| 3544 | 載入檢查與全包任務檢查沒有問題 | 「載入檢查…」 |
| 3545 | 嵐的秘密旗標立在 ③，沒有分支 | 「嵐的秘密旗標…」 |
| 3546 | `lg_arashi_tsubaki`、`lg_thunderbird_rematch` 有寫入者 | 「補上 0dp-0 留下的缺口…」 |
| 3547 | 這條線讀的旗標都有寫入者；串接旗標都在本線立 | 「這條線讀的旗標…」 |
| 3548 | 結局旗標由結局自己的 `reward.set_flags` 立 | 「結局旗標…」 |
| 3549 | 只有 ④、⑨ 動 `hizakura`；每個選項 −1、+1 或不動；三個選項立同一個旗標 | 「只有 ④、⑨ 動 hizakura…」 |
| 3550 | `hizakura` 範圍內每個整數恰好落在終幕的一個版本 | 「hizakura 的範圍…」 |
| 3551 | ⑩ 不寫 `commission`、寫 `variants`（鬆動 ≤0、鞏固 ≥1），各有委託與結局 | 「⑩ 是 commission 點…」 |
| 3552 | 兩份委託：護送、主面現實、大型五階段、V 級、目標勢力與戰敗事件照規格 | 「兩份委託…」 |
| 3553 | 五階段用到三個面，最後一階段只有現實、首領戰、走到終點格 | 「五個階段用到三個面…」 |
| 3554 | 六個連動都在，現實面的地圖照規格 | 「六個連動都在…」 |
| 3555 | 兩個結局的 id 查得到、各立自己的世界旗標、不另給歷練點 | 「兩個結局…」 |
| 3556 | 嵐的替身敵人與戰敗事件在包裡，雷鳥沒有替身 | 「具名敵人…」 |
| 3557 | 檢定與地點照規格（暫定 DC 19、⑧ 是戰鬥） | 「檢定…」「地點…」 |
| 3558 | 世界書 `lore_secret_075` 讀 `story:end_fest_arashi_secret`，沒有仍 off 的秘密；`reveal_gates.json` 的 `flag_source.line` 指到立旗標的那一行 | 「lore_secret_075…」「reveal_gates.json…」 |
| 3559 | 筆數：quest 198、commission 71、lore_entry 328、event 812 | 「筆數」 |

### 其他測試的調整

- `engine/tests/data/0dp-0`～`0dp-4`、`0dp-7.test.ts`、`engine/tests/features/0dp-5.test.ts`：quest 197→198（0dp-4 另 commission 69→71）；仍 off 的秘密由一條（嵐）改成沒有。
- `tools/import/tests/test_0db.py`（`STILL_OFF` 改空集合、gates 檔裡沒旗標的筆數 1→0）、`test_imp51.py`（`(mapped, off)` 改 `(81, 0)`、reveal-no-flag 與 `reveal_stats.off` 改 0）。
- `engine/tests/features/0by-quest-text-if.test.ts`：text_if 的盤點數字 22 個點、45 段，更新成實際的 29 個點、53 段。這兩個數字在這一單之前就已經不對（0dp-3、0dp-5、0dp-7 的小線加了 7 個點、8 段，當時沒有改），緋夜祭沒有加 text_if；`test_player_text.py` 沒有盤點數字，不用改。

## 五、檢查結果

- `python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`：quest 198、commission 71、lore_entry 328、event 812。
- `python3 -I -m unittest discover -s tools/import/tests`：1337 件全過。
- 引擎：`npx tsc --noEmit` 無輸出；vitest 跑了 `tests/data`（含 `0dp-*`、`schemas`）、`tests/features/0dp-5`、`0by-quest-text-if`、`0gu`、`0in-c`、`0cb`、`0is`、`tests/smoke/invariants-doc`，56 個檔案、945 件全過。
- `python3 tools/docs/check.py`：0 個問題。
