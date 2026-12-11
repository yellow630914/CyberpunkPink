# 0ik A 半：引擎與資料的 batch8 返工

來源：dev/待修清單.md 0ik。做的人：cpp-feature（兼 cpp-data）。不提交；總指揮驗證後提交。

## 1. 各項做法

| 項 | 根因 | 做法 |
|---|---|---|
| ① | 接案頁寫死「S +20%、A +10%、C −10%」，規則表任務線的 rating_bonus 全是 0 | 引擎預覽（quest.pay_preview）只在規則真有加減時帶 rating_bonus；畫面照它寫；結算說明改「這件是任務線的委託」 |
| ② | 使用者裁決：自由行動的結果不審查 | 不修；確認 item 效果有欄位與提示詞說明、請求帶貨架與價錢 |
| ③ | patchProblems 把 patch 當單獨的選項試驗，沒有繼承來的 check，被「沒有 check 的選項只寫 any」擋下 | 繼承來的選項不再查這一條；玩家看到的字改成有出路的一行 |
| ④ | 銀行分行是 cash_exchange 卻沒有貨也沒有功能 | 分行成為兌換窗口（launder 據點 avenue_bank，exchange: true）；地標設施照設計沒有服務，改由 facility_type.desc 寫說明 |
| ⑦ | 鎖畫面寫 id；診所報價不含授權與保養 | holder_name；報價多每週授權費與保養費 |
| ⑨ | 見回報 | 沒有武器的甲板擋內海面；值班工程師過期的net 觸發不再排隊；網內路人換成網內樣式；前台出口寫搭接駁船；老攤說明；結算分開寫打倒與逃走 |
| ⑩ | 見回報 | 命中擲骰標「命中」；世界包錯誤不重複；戰敗頁的「最多被拿」看事件真的會拿什麼；結算頁地點用剛打完那一段的圖名 |
| ⑪ | 牆報線貼在單一街區 | dict/quest_boards.json，轉換器改寫 start.block 為 start.district |
| ⑬ | 設計圖的 price、legal 只是基準 | stockFacts.product 從零件算，畫面用它 |
| ⑭ | transit_rules.km 是空的 | 照區的相鄰關係補表 |
| 追加 | 場景結算沉溺方向、監視器最後一步、建角授權費接口、道具剩餘次數 | close.ts 白話、walk.ts 最後一步、store creation.licenseFee、scene toyUses |

## 2. 需要的介面（沒做）

- 日誌抬頭的地點：事件報告的 location 都是 state.location 的複製，只有 netrun 的草稿帶 subnet；沉船裡的事件與副本裡的戰鬥日誌抬頭因此寫成鯨落或阿蓮雜貨。需要核心提供「功能補報告地點」的掛點（例：report.location）或導演草稿帶 subnet。屬核心改動，交 cpp-architect。
- 時間停在同一刻：事件視窗本身不花時間，不是 bug；若要看出前進，需要事件的 minutes。

## 3. 不變式（3235～3246）

- 3235：任務線委託的報酬預覽，規則沒有評價加減時不帶 rating_bonus；有加減時帶非 0 的項（0ik-a.test.ts、0i8-a-ui.test.ts）。
- 3236：正式包每一件戰敗事件的每一個版本，內嵌後格式檢查沒有「沒有 check 的選項」（0ik-a.test.ts）；patch 的 add 沿用繼承來的 check。
- 3237：戰敗頁的「最多被拿」「會被拿走」只看事件真的有的結果，再以規則上限為頂（M5-defeat-entry.test.ts）。
- 3238：世界包一筆有 N 個欄位錯就是 N 個錯，不重複算（0ik-world-errors.test.ts）。
- 3239：網內只有 net: true 的路人樣式，現實的街上沒有（M7-npc-gaps.test.ts）。
- 3240：大街到企業環礁的出口寫搭接駁船，同區出口照舊（0ik-a.test.ts）。
- 3241：netrun 結算有人逃走、有人被打倒時兩種都寫（0ik-a.test.ts）。
- 3242：戰鬥結算頁的地點在階段結算之後仍寫剛打完那一段的圖名（0hm-ai-facts.test.ts）。
- 3243：taxi km 表由區的相鄰關係補成，相鄰 5 公里（test_0ik.py）。
- 3244：牆報線 pth_streamer、fc_nectar 的 start 是 district，沒有 block（test_0ik.py）。
- 3245：戰鬥命中擲骰的日誌標籤寫「命中」（engineView.test.ts）。
- 3246：銀行網內分行是兌換窗口，launder 據點 exchange: true（0ct-net-shops.test.ts、test_0ct.py）。


沒有專屬回歸測試、未編號（測試債）：選內海面時擋下沒有武器的甲板、行程收掉後作廢排隊的事件、診所報價的每週授權費。
