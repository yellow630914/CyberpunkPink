# 0dp-6b：傳奇「白槌之夜」（end_gavel）

來源：dev/work/0dp.md A3（白槌之夜）、第 3 節、第 5 節批 6、第 6 節第 10 項；docs/log/DECISIONS.md 2026-12-16（使用者：㉙白槌之夜的契約人週繳用近似作法替代，改設計書，不做新系統；傳奇流程固定「任務一、任務二、終幕委託副本」，終幕兩版）。
依賴：0dp-4 的 `variants` 轉換（終幕兩版）；0dp-0 的 `lg_*` 旗標盤點。
做的人：總指揮派的 cpp-data 子代理。不提交；總指揮驗證後提交。沒有動引擎程式、`ui/src/stores/engine.ts`、轉換器；沒有新增效果種類與規則。
規格出處：STORY_QUESTS 第 2 節（傳奇規則；白槌之夜的兩種終幕，含使用者 2026-12-16 把契約人上繳改成結局一次給錢）、NPCS 10.5（赤鳶）、10.7（卡門）、LEWD_SYSTEM 6.2（拍賣行白槌）、ENEMY_ROSTER 傳奇人物表、DATA 14.4、14.8、14.9、COMMISSION_TEMPLATES 救援、護送；QUESTS「傳奇的線 / 白槌之夜」（新）。
重建：`python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py && python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`；quest 197→198、commission 69→71、topic 38→40，lore_entry 328、event 812 不變。

## 一、做法

在「傳奇的線」最後（「其他的線」之前）新增「白槌之夜」（`end_gavel`，開頭 `auto`，條件街頭信譽傳說），十點（任務一五點、任務二四點、終幕一點），沒有成人場景、沒有標籤、沒有血腥與懷孕；赤鳶、卡門與被拍賣的契約人都是成年人。傳奇線不寫 `deadline`、`exclusive`、`missable`、`repeatable`。

| # | 任務點（`id`） | 在哪 | kind／檢定 | 立旗標 |
|---|---|---|---|---|
| 1 | 燈塔的梅乾（`plum`） | 舊港・彈坑灣（廢燈塔） | story | `end_gavel_plum`、`lg_akatobi_twelfth` |
| 2 | 轉了三手的錢（`money`） | 舊港・夜市碼頭（酒攤） | check 調查 DC 19（暫定） | `end_gavel_money` |
| 3 | 白槌的預展（`preview`） | 玻璃岸・俱樂部街（白槌） | check 街頭直覺 DC 19（暫定） | `end_gavel_preview` |
| 4 | 橋上的火（`fire`） | 夜市碼頭（酒攤） | story | `end_gavel_fire` |
| 5 | 她要的名單（`list1`） | 夜市碼頭（酒攤） | choice 三個選項：`contract −1`、`contract +1`、不動 | `end_gavel_one` |
| 6 | 最後一排（`lastrow`） | 地下層・轉播站（播音室） | story | `end_gavel_lastrow`、`lg_carmen_clause` |
| 7 | 舊渡船（`ferry`） | 夜市碼頭（舊渡船） | check 表演 DC 19（暫定） | `end_gavel_ferry` |
| 8 | 她唸的名字（`names`） | 同上 | story | `end_gavel_names` |
| 9 | 那一份舊約（`list2`） | 同上 | choice 三個選項：`contract −1`、`contract +1`、不動 | `end_gavel_two` |
| 10 | 開槌（`finale`） | 玻璃岸・俱樂部街（白槌） | 委託副本，`variants` 兩版 | 結局立 `end_gavel_loose`／`end_gavel_buy` |

- **流程**：一點一點接下去，每一點讀前一點的旗標，沒有分支。①～⑤ 是任務一（赤鳶），⑤ 是任務一最後的調整；⑥～⑨ 是任務二（卡門），⑨ 是任務二最後的調整。兩次調整各最多動 `contract` 1 格（DATA 14.8）。
- **終幕兩版**（STORY_QUESTS 第 2 節的表）：`contract` ≤ 0 是鬆綁（委託「劫約」`end_gavel_c_loose`，類型救援，委託人赤鳶，目標勢力伊甸園，輿論面是卡門在台上拖住全場，最後一階段是樂園的白衣守貨運出口）；`contract` ≥ 1 是擴張（委託「買斷」`end_gavel_c_buy`，類型護送，委託人白槌的拍賣師，輿論面是卡門的公關 `pr_guard` 強度 3，最後一階段打赤鳶）。`contract` 範圍 −3～3，兩個版本恰好蓋滿，沒有預設版。兩份都是大型五階段、V 級，現實面的地圖都是現有的（鬆綁：`map_club`、`map_warehouse`、`map_parking` 的 `b1`；擴張：`map_club`、`map_parking`、`map_container_yard`）。
- **結局**：`loose`（鬆綁）與 `buy`（擴張），各由結局自己的 `reward.set_flags` 立世界旗標 `end_gavel_loose`、`end_gavel_buy`（DATA 14.9）。鬆綁之後的「大街上多一組調教的劇情」只寫在敘述，沒有做成事件；歷練點只有委託副本的大型（60），結局不另給。

## 二、近似處理（使用者 2026-12-16：「不想再因為設計書的一句話就一直改系統」「用近似的處理方式就好」）

1. **每週上繳表 → 結局一次給錢**：擴張結局的 `reward.effects` 一次 C$5,000（規格已經是這樣寫的：原本每週五檔 C$10,000／7,500／5,000／2,500／停發裡的中間一檔，不看伊甸園好感）。沒有週繳機制、沒有掛伊甸園好感、沒有抵帳單。金額之後平衡再調。
2. **名冊多三位契約人（II、III、IV 級各一）→ 只寫在敘述**：沒有新增 NPC，不進名冊。npc 筆數不變（146）。
3. **拍賣 → 敘事＋既有的白槌**：預展（③）用 LEWD_SYSTEM 6.2 寫的街頭「白槌的預展」（公開、可以檢定看貨）；開槌那一晚在終幕委託裡寫成階段與敘事；沒有競拍邏輯。推薦函只當敘述（⑤ 的第二個選項），不另立旗標。
4. **輿論面用現有公關**：擴張版第 1 階段的輿論面對手是 `pr_guard`（卡門的公關，NPCS 10.7、ENEMY_ROSTER 傳奇人物表寫「強度 3」）；鬆綁版第 2 階段對手是 `pr_eden`（卡門在那一版站在你這一邊，風向往你這邊壓 1 寫在敘述）。沒有新增公關對手。
5. **不碰秘密**：赤鳶的秘密（NPCS:2502）已接喬的 `cp_jo_secret`，卡門的秘密（NPCS:2549）已接 `os_carmen_done`，dev/work/0dp.md 第 3 節沒有秘密指向白槌之夜，所以 `reveal_gates.json` 這一單沒有新增、沒有改 `basis`；只是 `NPCS:363`（何伯）的 `flag_source.line` 因為 QUESTS 多了 130 行，從 8948 改成 9078。
6. **成人內容**：題材碰到契約人與拍賣，但這條線只寫拍賣廳外與後台的事，沒有成人場景（沒有 `adult_scene`、沒有標籤）；契約人被怎麼使用不寫，結果一律不審查。

## 三、規格缺、看不懂或互相矛盾的地方（照原樣轉寫，不猜；見第 4 節待決）

1. 傳奇各階段的 DC 規格沒有寫。暫定：任務點用 V 級的 19，終幕與其中的檢定照 V 級標準 22（同 0dp-4）。
2. 「卡門那一份也在裡面」：規格沒寫是哪一份。暫定讀成一份舊約的副本（⑧ 的敘述），不碰她的秘密（那一頁被撕下的條款）。
3. 擴張版路上攔人的是誰：規格只寫「赤鳶來燒你的帳」。暫定：沒標到的買家雇的契約機師與巡邏無人機（`en_pilot_contract`、`en_drone_patrol`）、舊港堂口的打仔（`en_rouge_thug`），都是現有敵人；目標勢力寫「無」（`none`）。
4. 擴張版的委託人：規格沒寫。暫定「白槌的拍賣師」（生成 NPC，成年），不新增 NPC 內容。
5. 鬆綁版最後一階段的敵人：傳奇人物（赤鳶、卡門）在這一版都站在你這一邊，規格的「終幕沒碰上傳奇人物時關尾生成一名同等級敵人」暫定用樂園的白衣（`en_ed_white`，首領）。
6. 赤鳶的 `lg_akatobi_twelfth`（聽她說起那個金屬殼）寫在 ①：只寫她的台詞，不寫那個東西是什麼，也不碰她的秘密（NPCS 10.5）；這是「情節對得上」的暫定判斷，可以拿掉（見待決 2）。
7. 卡門的 `lg_carmen_clause`（第一次站到最後一排）寫在 ⑥：街頭事件 `ev_` 已經有寫入者，這一點只是第二個寫入者。
8. 規格的傳奇戰敗事件：赤鳶用 `df_legend_akatobi`（有）；鬆綁版沒有傳奇人物當敵人，戰敗用伊甸園的 `pinned`（`df_pinned_eden`，非成人內容的那一件，沒有選會進成人場景的 `contract`）。
9. 擴張版「卡門在台上」：規格寫「卡門那一份也在裡面」，卡門的輿論對手 `pr_guard` 是 NPCS 10.7 寫的「V 級具名輿論對手、強度 3」；委託的輿論面只有四回合的短戰，公關點 ×2（每回合 12）這一欄委託內容沒有欄位，只寫了強度 3。

## 四、要使用者決定的事

1. **`contract` 的門檻走不走得到**（dev/work/0dp.md 第 6 節第 15 項，原樣記下，不改數值）：現有的小線與伊甸園線約 22 處推 `contract`（−1 與 +1 都有），兩次調整只能動 2 格。鬆綁是 ≤0、擴張是 ≥1，起始值就是 0，所以不做任何事就是鬆綁；是否兩邊都走得到、要走多少件事才到 +1，請平衡 session 驗一次。建議：平衡之前先不用動資料，結局的歸屬現在由計數器決定，不會壞。
2. **`lg_akatobi_twelfth` 要不要由這條線寫**（見三、6）：它的鉤子寫「通往那場爆炸這條線」，B3 還沒寫；寫在 ① 只是讓旗標有寫入者，沒有別的線讀它。建議：先留著，B3 寫的時候直接讀。不要的話拿掉 ① 的那一句旗標，改動很小。
3. **DC 是暫定的**（三、1）：任務點 19、終幕 22。建議平衡 session 一起看。
4. **後果事件**：鬆綁的「伊甸園放低姿態、簽下的人比被劫走的還多、大街上多一組調教的劇情」與擴張的「名冊多三位契約人」，這一單只立旗標 `end_gavel_loose`、`end_gavel_buy` 與一次 C$5,000，沒有讀它們的事件，也沒有新 NPC。建議：另開單寫，規格要先補內容（調教劇情是成人題材，要用現有的 `adult_scene` 與題材開關，不用新規則）。
5. **三位契約人的名冊**：使用者的近似方向是不新增 NPC；若之後想讓他們進名冊，需要先有 NPC 內容與「契約人」這種名冊成員的規則，這不是這一單。建議：維持只寫在敘述。
6. **傳奇的任務序數與 0dp-4、緋夜祭會撞**：quest 總數 197→198 這一單、緋夜祭、0dp-4 都要加一，三單合併時 `0dp-0`～`0dp-5`、`0dp-7` 的「quest」筆數測試與 `0by-quest-text-if` 要一起改，commission 與 topic 的筆數也一樣；`QUESTS.md` 傳奇的線開頭「目前寫好的只有第一條」那一句、第 5 行的總覽、`reveal_gates.json` 的 `NPCS:363` 行號（這一單改成 9078）要合併後重算。

## 五、不變式（3560～3580）

編號要和其他 session 協調後才領，（已編號 3560～3580）。每一條對一個測試，檔案是 `engine/tests/data/0dp-6b.test.ts`，測試標題寫「不變式（待編號）」加一個中文序號。

| 序 | 不變式 | 測試 |
|---|---|---|
| 3560 甲 | `end_gavel` 在正式包裡：line 是 legend、十點、開頭 auto 要信譽傳說、沒有標籤、沒有成人場景、每點有正文 | 「甲」 |
| 3561 乙 | 傳奇線不寫 `deadline`、`exclusive`、`missable`、`repeatable` | 「乙」 |
| 3562 丙 | 流程固定：後一點讀前一點的旗標，第一點沒有條件 | 「丙」 |
| 3563 丁 | 載入檢查與全包任務檢查沒有問題 | 「丁」 |
| 3564 戊 | `lg_akatobi_twelfth`（①）、`lg_carmen_clause`（⑥）由這條線寫入；沒有硬寫 `lg_hale_keys` | 「戊」 |
| 3565 己 | 這條線讀的旗標都有寫入者；串接旗標都在本線立 | 「己」 |
| 3566 庚 | 結局旗標由結局自己的 `reward.set_flags` 立 | 「庚」 |
| 3567 辛 | 只有 ⑤、⑨ 動 `contract`；每個選項 −1、+1 或不動；三個選項立同一個旗標 | 「辛」 |
| 3568 壬 | `contract` 範圍內每個整數恰好落在終幕的一個版本 | 「壬」 |
| 3569 癸 | ⑩ 不寫 `commission`、寫 `variants`（鬆綁 ≤0、擴張 ≥1），各有委託與結局 | 「癸」 |
| 3570 子 | 兩份委託：大型五階段、V 級；類型、目標勢力、戰敗事件照設計 | 「子」 |
| 3571 丑 | 最後一階段只有主面（現實）、有走到出口的目標 | 「丑」 |
| 3572 寅 | 輿論面：鬆綁 `pr_eden`（第 2 階段）、擴張 `pr_guard` 強度 3（第 1 階段）；公關對手沒有新增 | 「寅」 |
| 3573 卯 | 連動與現實面的地圖照設計 | 「卯」 |
| 3574 辰 | 兩個結局：各立自己的世界旗標、沒有另給歷練點；擴張一次 C$5,000、鬆綁沒有現金 | 「辰」 |
| 3575 巳 | 近似處理沒有加系統：沒有新 NPC、新敵人、新計數器，沒有週繳 | 「巳」 |
| 3576 午 | 檢定：暫定 DC 19 | 「午」 |
| 3577 未 | 地點照設計 | 「未」 |
| 3578 申 | 這條線不接新的揭露條目；赤鳶、卡門的 gate 沒變；只剩嵐 off | 「申」 |
| 3579 酉 | 排在白槌之夜後面的 `reveal_gates.json` 條目（何伯）的行號跟著動 | 「酉」 |
| 3580 戌 | 筆數：quest 198、commission 71、lore_entry 328、event 812；npc、counter 不變 | 「戌」 |

### 其他測試的調整

- `engine/tests/data/0dp-0`～`0dp-4.test.ts`、`0dp-7.test.ts`、`engine/tests/features/0dp-5.test.ts`：quest 197→198；`0dp-4.test.ts` 的 commission 69→71。
- `engine/tests/features/0by-quest-text-if.test.ts`：text_if 的盤點 22／45 改成 29／53。這一單沒有加 text_if；那個盤點在 0dp-3、0dp-5、0dp-7 加了之後就沒跟上（`tools/import/tests/test_player_text.py` 早已是 29／53），這次一起補。
- `tools/import/tests/` 沒有要改的（1337 件全過）。

## 六、檢查結果

- 重建：quest 198、commission 71、lore_entry 328、event 812。
- `python3 -I -m unittest discover -s tools/import/tests`：全過。
- 引擎：`npx tsc --noEmit` 無輸出；vitest 跑了 `tests/data`、`tests/features/0dp-5`、`0by-quest-text-if`、`0gu`、`0in-c`、`0cb`、`0is`、`tests/smoke/invariants-doc`、`tests/schemas` 全過。
- `python3 tools/docs/check.py`：0 個問題。
