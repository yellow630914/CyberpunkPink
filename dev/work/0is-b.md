# 0is-B 清掉玩家看得到的設計說明式選項敘述（cpp-data）

來源：dev/work/0is.md 第四節第 9 點（0is 把 29 個選項的「敘述：」搬進玩家文字，幾句讀起來像設計說明）；使用者 2026-12-16 照建議另開單清掉。範圍是整個正式包 `engine/packs/base/pack.json` 的任務點 `text`、`text_if`、選項與結果的 `text`。資料來源：docs/content/QUESTS.md、docs/content/BOND_QUESTS.md。

## 一、做法

1. 規則性的句子搬進來源文件的「（工單 0is 設計備註：…）」，括號裡沒有括號、沒有反引號效果語法；轉換器（player_text._quest_work_note_pass）把整個括號搬進該節點的 `design_note`。沒有改轉換器，沒有手改 pack（pack 由 quests.py + build_all.py 重建）。
2. 玩家文字改成故事裡的敘述（一句短的，不補新劇情）；結果與機制不動。
3. 備註放在敘述句或選項行的最後面（效果寫完之後）：備註放在「親密度 +5，`旗標`」前面會把後面的效果一起吞進備註，做的時候撞到過，已改。
4. 驗證機制不動：重建前後，整個 quest 種類去掉 `text`、`design_note` 之後逐欄比對相同；其他種類完全相同。quest 193、lore_entry 328 不變。

## 二、清單（改前 → 改後）

玩家文字欄是「改前 → 改後」，規則句全部進 design_note（括號裡原句）。

0is 第 9 點列的八處：
- fc_nectar 2「接受流動體驗」：沉溺不低於下限 → 一週的流動體驗過去，你的身體輕了一些，也比之前安靜。
- fc_chrome 2「接受，加入她們的多人場景」：…歌詞，關掉相關細項時，分享只是一場同步，沉溺與好感照給 → 你在同步裡聽見那首兒歌的歌詞。
- rg_hands 4「留在水裡八個小時」：…全身；另擲 10%：malware 妖精的吻（潛伏，來源好多手） → …全身，水退下去之後你的皮膚還留著一點發麻。
- rg_lock 4「請牠讓你進門」（落在失敗支）：說服她；「禁慾」是深時 DC −3；失敗照「什麼都不說」走，成功時和鎖匠做愛 → 你說服她，她沒有鬆口；牆還是牆，你退後一步，什麼都沒再說。
- rg_onemore 5「把一群人養熟」：排隊口交：照第十四行在蜂巢四號塔辦…（住戶不是具名的人…轉換規則見 AUDIT…） → 你在蜂巢四號塔辦了一場排隊口交…之後蜂巢裡有了一則傳聞：四號塔的住戶都在說想再來一口。
- rg_roam 4「跟著車隊走一趟」：…由事件導演補一則近況 → 這兩天城裡發生了不少事，你是回來之後才聽說的。
- rg_onair 5「自己站進燈裡」：主角所在的區；在看不見的觀眾面前和本台做愛 → 你站進燈裡，在看不見的觀眾面前和本台做愛。
- rg_treat 4 兩個討帳選項：失敗仍算完成（暫定：失敗也立 `rg_treat_end_collect`） → 就算沒討到，這一筆也算收了。（施壓那一個：你把話說得很重，就算沒有討到，這一筆也算收了。）

整包掃出來的同類句子（QUESTS.md）：
- fc_nectar 1a「放她走」失敗：失敗時這條線照走 → 巡邏紀錄上留下了她被放走的那一格，沒有人追問。
- fc_nectar 2c：戰鬥時蜜腺好感 −10，但線照走 → 採樣長柯緹攔住你，這一晚的事不會就這樣算了，但蜜腺沒有把你趕出療養院。
- fc_rouge 1「開槍」：線照走，但 ④ 選紅綃時她會先問你這件事 → 槍聲在包廂裡停了一拍，紅綃看了你一眼，沒有說話。
- rg_excuse 3 失敗：…親密度 −3 並留一則記憶；仍算完成 → 被看到了，那位夥伴看了你很久，把這一晚記了下來。
- fc_festival 2a：這條線結束，歷練點照給 → 小鈴的名字被登進伊甸園的名單，這件事就這樣結束了。
- rg_mommy 1、rg_bigsis 1、rg_tail 1：沒有標籤時「溺愛／御姐／妹系」→ 有（暫定…） → 整句進備註，玩家文字沒有這一句（本來就沒有別的結果文字）。
- cp_mashiro 3：她的緋櫻敵對值下限取消 → 緋櫻對她的追捕停止了，不再有人追著她跑。
- pth_fixer 1：在當週結帳時擲 → 結果要到當週結帳才知道。
- pth_fixer 2b：線照走，但 ③ 換成名冊上的那個人出事 → 後面出事的就是名冊上的那個人。
- pth_idol 3：野良好感夠的話不用擲；G6 前標 pending → 野良們信得過你的話，三毛不會多問；緋夜祭要等那件大事真的發生。
- pth_idol 4：人氣的上限 100（地下是 80）；櫻町的盤查事件權重減半；推薦的權重偏低 → 站得上更大的舞台；盤查你的人少了；平台推薦給你的頻道也比較少。
- pth_streamer 4c：推薦的權重偏低 → 平台推薦給你的頻道會比較少。
- cp_jo_mech 2、3、cp_mashiro_mech 3：她擲的話 DC 13、她擲 → 由她自己動手挑（DC 13）、然後啟動它、她按下啟動（DC 照規格留著，0in-c 的裁決）。
- cp_penny 2：照第 2 階段結束時的選擇 → 整句進備註。
- cp_shiori 1b：她的潛在標籤「本台」揭開（變成「有」）…標籤不變 → 她終於說出口：自己是需要被看著的那種人…
- rg_signet 4、rg_alleyes 4、rg_hush 5、rg_bigsis 4「讓牠替你排好一週」：括號裡的外觀、記憶提示、「排好的一週」狀態等 → 留敘事，括號進備註。
- ntr_kuga 2、3、rg_bigsis 3a、rg_everyone 6、rg_alleyes 4、rg_onemore 5：失敗照「…」走 → 進備註（ntr_kuga 2 的成功句改成「這條線被壓了下來，要等你下一次信譽升階才會再翻開」）。
- rg_tail 4a：冷卻變 30 天 → 小尾巴揮手送你走，之後很久都沒有再來找你。
- fc_tokko 3a：走完時計數器 −1 → 櫻町的巷子不再歸警備局管。
- rg_unfinished 3：失敗時這一次只能從前兩個選 → 牠沒有停，你只能先從前面兩條路裡挑。
- ntr_ray 5：④ 走了參與的分支時…親密度不扣 → 你要是參與過那一晚，奈奈會說「…」。
- fc_nightingale 2：數值照粉蕾絲・管家…先攻與挑目標 → 它出手的方式像你。
- fc_nectar 2：沉溺不低於下限（同上，進備註）。

整包掃出來的同類句子（BOND_QUESTS.md）：
- 「不進場景，」前綴約 80 行（bq_*、os_*）：直接拿掉，不進備註（選項沒有 `adult_scene` 就是不進場景）；選項名字（label）上的「不進場景」不動。
- 「夜課「…」用得到」10 處（bq_jo、cheng、akari、mashiro、ray、yuzu、haruka、debbie、norashin、rosa）：進備註。
- bq_zero 3：零在內海的 RAM 上限這一晚多出一格（只限這個晚上） → 那一晚，零在內海裡寬裕了一些。
- ex_saku 1、ex_saku 3 拒絕、ex_kajiwara 拒絕、ex_kate 拒絕與「有膽」：好處只剩②、第 2 步照走、14 天冷卻（這一版不重開）、好處照給 → 敘事句，規則進備註。
- vl_ezekiel 1、vl_moretti 1：「，沒有場景，」拿掉。

## 三、新不變式（3471～3473）

- 不變式（3471）：任務玩家文字（任務點 text、text_if、選項與結果的 text；不含 design_note、check）不含規則字眼：擲、失敗照「…」、照第 N 行、算完成／仍算、照走／照給、下限／不低於、事件導演、不進場景／沒有場景、用得到、權重／計數器、沒有標籤時／標籤不變、N 天冷卻、數值照、這一版、只給 AI。清單補在 0in-c 的設計字清單（TS 與 Python 兩份相同）。DC、「檢定」、I～V 級照 DECISIONS 2026-12-11 留在玩家文字，不在清單。
  - 測試：engine/tests/features/0in-c-quest-design-note.test.ts「所有任務點的 text …不含選項設計說明等」；tools/import/tests/test_0in_c.py `test_no_design_words_in_player_text`。
- 不變式（3472）：設計字檢查有白名單機制，每一條有理由、而且真的在包裡用到。目前一條：「II 級委託報酬下限」是規格的金額級距（DECISIONS 2026-12-11），先拿掉再檢查。
  - 測試：0in-c-quest-design-note.test.ts「白名單每條都有理由，而且在包裡真的用到」；test_0in_c.py `test_allow_list_is_used`。
- 不變式（3473）：被清掉的規則句在該節點的 design_note，玩家文字是敘事；機制（check、dc、旗標、adult_scene 的 when）不動。
  - 測試：0in-c-quest-design-note.test.ts「被清掉的規則句在 design_note，玩家文字是敘事」（十二處備註、三處敘事、rg_lock 4 的 check／場景／旗標、rg_hands 4 的旗標）；test_0in_c.py `test_0is_b_rule_sentences_moved_to_design_note`。
- 做法的守門（不是不變式）：重建前後 quest 去掉 text／design_note 的欄位逐一相同，這次手動比對過（見上面第一節第 4 點）。

## 四、驗證

- `python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`：quest 193、lore_entry 328，與改前相同。
- `NODE_OPTIONS=--max-old-space-size=8192 npx tsc --noEmit`（engine）過。
- vitest：0gu-quest-player-text、0in-c-quest-design-note、0is-quest-scenes、0cb-quest-text-all、0dp-0／1／2、schemas，共 8 檔全過。
- `python3 -I -m unittest discover -s tools/import/tests`：1327 個全過（test_0in_c 新增 2 個）。
- `python3 tools/docs/check.py`：0 個問題。

## 五、沒處理、留給總指揮決定

- 選項名字（label）裡的「不進場景」（bq_maggie「只畫，不進場景」、bq_min 的一個選項）：label 不在 0in-c／0gu 的範圍，沒動。
- 句中的數值效果與 I～V 級報酬字（「II 級委託報酬下限的一半」「機甲修理費 −10%」「沉溺 +1」「分數 3；對手…強度 2」等）：0in-c 第四節已留給使用者／總指揮決定，沒動；清單用白名單放行「報酬下限」。
- 「失敗可以再試」「三天後再試」約 60 處：是給玩家的資訊（失敗後的結果），不是規則字，沒動。
- 九號塔線（0dp-3 同時新增）沒碰。
