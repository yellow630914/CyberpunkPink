# 0jb：五件資料／文件小修

日期：2026-12-16。依據：`docs/log/DECISIONS.md` 最後一條 ④～⑧（使用者逐項定案）。只改資料與設計書文字，不動引擎程式、`ui/src/stores/engine.ts`、轉換器；不新增效果或規則。另一張單 0ja 同時在改 QUESTS 的畢業 ④、母帶 ⑧、BOND_QUESTS 兩個選項名、五句輿論戰規格句，這一單沒有碰那幾處。

重建：`python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py && python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`。quest 202、event 812、lore_entry 328 不變。

## 一、光、冬華的秘密改掛畢業線

- 改的檔：`tools/import/lore/reveal_gates.json`（`NPCS:1100`、`NPCS:1122` 兩條）。
- 改前：`basis: os`，光讀 `os_hikaru_done`、冬華讀 `os_touka_done`（一夜情完成旗標）。
- 改後：`basis: line`，`quest: oth_graduation`；光讀 `oth_graduation_echo`（畢業 ⑤「機甲裡的人」），冬華讀 `oth_graduation_toka`（畢業 ⑥「昨晚睡得好嗎」）。`flag_source` 指到 `docs/content/QUESTS.md`、section「畢業（`oth_graduation_`）」，`line` 是「成功：設 `旗標`」那一行（9514、9517，和其他 basis line 條目的寫法一樣）。`note` 寫明出處。
- 世界書：`lore_secret_039` 的 `gate` 現為 `{ flags: ['story:oth_graduation_echo'] }`，`lore_secret_040` 為 `{ flags: ['story:oth_graduation_toka'] }`。
- 測試跟著改：`engine/tests/features/0dp-5.test.ts` 兩處（「光與冬華仍讀一夜情」的期望、「畢業線沒有被當成任何秘密的來源」改成「只當光與冬華兩條的來源」）。`tools/import/tests/test_0db.py`、`test_imp51.py` 沒有寫死這兩個旗標，不用改。
- 不變式（3617）：光與冬華的世界書秘密只在讀到畢業線 ⑤、⑥ 的旗標時才送給 AI，不再讀一夜情線的完成旗標。測試：`engine/tests/data/0jb.test.ts`「0jb 1」三條、`0dp-5.test.ts`。

## 二、三毛的野良線接九號塔

- 改的檔：`docs/content/QUESTS.md`（`fc_nora` 3a「屋頂村保住」、3b「被拆」兩個結局點的正文後面各加一句）。
- 改前：兩個結局點的正文只寫合約與拆遷的結果，沒有九號塔。
- 改後：每點多一句「主角有 `oth_tower9_relay` 時，三毛說（搬了家，）她還是每個星期帶著野良把食物送進九號塔，你替那座塔接回了真的中繼，她沒有多問，只說下個星期的那一趟，你可以跟著走。」轉出來是各一段 `text_if { requires: { flags: ['oth_tower9_relay'] } }`。沒有那個旗標時正文照舊；沒加任務點，沒改條件與效果。
- 旗標選 `oth_tower9_relay`（九號塔 ⑨「真的中繼」）：三毛每週送食物進塔是 NPCS 的原文，接回中繼之後她的一句話最自然。選結局點兩個（保住、被拆）是因為「結局那一點」在這條線有兩個，只加一個會漏掉另一條路。
- text_if 盤點：全包 38 個點 71 段 → 40 個點 73 段；`tools/import/tests/test_player_text.py`、`engine/tests/features/0by-quest-text-if.test.ts` 的數字已更新。
- 不變式（3618）：`fc_nora` 兩個結局點在讀得到 `oth_tower9_relay` 時多一段三毛與九號塔的敘述，沒有旗標時正文不變。測試：`0jb.test.ts`「0jb 2」三條；`0by-quest-text-if.test.ts` 盤點。

## 三、`nightingale_island_open` 的寫入者

- 改的檔：`docs/content/QUESTS.md`（夜鶯線 `fc_nightingale` ③「核心機房的門禁」的成功行）。
- 先查：要地 `st_night_core` 夜鶯島的切入口 `requires` 讀的是不帶前綴的 `flag { key: nightingale_island_open }`（LAYOUTS 第 24 節 E1、`tools/import/dict/site_entries.json`）；任務結果的 `設` 只會寫 `story:` 前綴，所以要寫不帶前綴的鍵，只能走 `later { flags }`（DATA 14.7：FIX-Q8、`fx_lian_repaid` 同款）。
- 改前：③ 成功只設 `fc_nightingale_gate_done`，沒有人寫 `nightingale_island_open`（0iq-c 第四節 3 擱著的缺口）。
- 改後：③ 成功加 `later { npc: npc_lenora, after_hours: 1, flags: [nightingale_island_open] }`，旗標一小時後立。委託副本的階段沒有可以掛效果的地方，所以沒掛在第 1 階段，改掛在 ③ 完成時（工單要求的退路）。`npc_lenora`（蕾諾拉，夜鶯核心機房的粉蕾絲）只是 `later` 必填的 npc。設計備註已寫在那一行。
- 不變式（3619）：夜鶯島的切入口讀的 `nightingale_island_open` 有寫入者（夜鶯線 ③ 完成）。測試：`0jb.test.ts`「0jb 3」三條（寫入者、入口讀同一個鍵、載入檢查）；`0iq-flag-writers.test.ts` 照舊過。

## 四、衛隊三位隊長

- 找到的位置：工單說是 NPCS，其實 NPCS 裡沒有這一句（`dev/work/0dp.md` D6 指的是 `QUESTS:1259`，pth_idol ②）。改的是 `docs/content/QUESTS.md` pth_idol ② 的設計備註。
- 改前：「（工單 0in 設計備註：，他們都是生成的行者，這裡定下他們的個性；選中的那一位成為固定 NPC，有自己的關係線〔之後寫〕）」
- 改後：「（工單 0in 設計備註：，他們都是生成的行者，這裡定下他們的個性）」。沒寫新內容；三個選項與旗標沒動。
- 不變式（3620）：設計書沒有留親衛隊三位隊長關係線的 TODO。測試：`0jb.test.ts`「0jb 4」。

## 五、NPCS 鉤子統一成「小線」

改的檔：`docs/world/NPCS.md`，只動鉤子裡的詞，行數不變（`reveal_gates` 用行號當鍵，沒位移）。

| 人 | 行 | 改前 | 改後 |
|---|---|---|---|
| 阿蓮 | 188 | 她的關係線通往九號塔的任務線。 | 她的關係線通往九號塔小線。 |
| 何伯 | 375 | 也是九號塔這條線的起點。 | 也是九號塔小線的入口之一。 |
| 黛比 | 460 | 通往那場爆炸的舊帳。 | 通往那場爆炸小線的舊帳。 |
| 三毛 | 526 | 這條線最後會接上九號塔。 | 這條線最後會接上九號塔小線。 |
| 喬 | 717 | 也是「那場爆炸」這條線裡還活著的目擊者。 | 也是「那場爆炸」小線裡還活著的目擊者。 |
| 燈 | 854 | 也是「畢業」這條線裡還沒有簽約的那一個人。 | 也是「畢業」小線裡還沒有簽約的那一個人。 |
| 真白 | 877 | 她是「畢業」這條線的起點。 | 她是「畢業」小線的入口之一。 |
| 凱特·沃克 | 1156 | 順著那場爆炸的線查下去 | 順著那場爆炸小線查下去 |
| 赤鳶 | 2515 | 通往「那場爆炸」這條線、喬 | 通往「那場爆炸」小線、喬 |

看過沒改（沒有把三條線寫成主線）：久我課長（419）「想查畢業和九號塔的事」、阿徹（1569）「畢業這件事在街頭的那一端」、嵐（2444）、諾瓦（2539）、卡門（2562）。人設一個字都沒動。

「入口之一」對齊 QUESTS：畢業開頭是 `flags_any` 真白、燈、阿徹三條線的秘密旗標；九號塔開頭是 `site:t9:nora_guide`（野良帶路）或 `site:t9:hebo_map`（何伯的圖）任一個。

- 不變式（3621）：NPCS 鉤子不把畢業、九號塔、那場爆炸寫成主線（「這條線」「任務線」「起點」），統一說小線。測試：`0jb.test.ts`「0jb 5」兩條。

## 驗證

- `tools/docs/check.py`：0 個問題。
- engine `tsc --noEmit` 過。
- vitest：`tests/data`（含新的 `0jb`、`0iq-flag-writers`）、`tests/features/0dp-5`、`0by-quest-text-if`、`0gu`、`0in-c`、`0cb`、`0is`、`tests/smoke/invariants-doc` 全過。
- `python3 -I -m unittest discover -s tools/import/tests`：1337 全過（改了 `test_player_text.py` 的 text_if 盤點數字）。
- 重建後 quest 202、event 812、lore_entry 328 不變。

## 拿不準的

1. 隊長 TODO 的位置在 QUESTS 不在 NPCS（見第四節）。
2. 三毛的 text_if 加在 3a、3b 兩個點；如果只要一個，拿掉 3b 即可。旗標選 `oth_tower9_relay`，也可以換成九號塔的結局旗標（要先走完九號塔線）。
3. `nightingale_island_open` 掛在 ③ 完成（不是第 1 階段），`later` 延遲 1 小時（`after_hours` 要大於 0）。
4. `fc_nora` 兩段 text_if 的盤點數字（40／73）和 0ja 若也加 text_if 會相撞，合併時重算。
5. 光、冬華的秘密現在要走完畢業 ⑤、⑥ 才揭露，比一夜情晚很多；這是使用者定案的結果，只是提一下。
