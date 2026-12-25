# 大量實玩（2026-12-25～12-30，v0.1.7 前）

使用者 2026-12-25「照建議排並放寬到 6 個」。測試 session 執行，同時最多 6 個代理，到 2026-12-30（週三，台灣）為止；最後一天不開新的長局。版本固定用開工時的開發分支，記下 commit，整輪不換。

## 規矩
- 發現先不修，只蒐集；真的卡住、測不下去才問總指揮。總指揮會先分辨是程式問題還是指引不明確。
- 分四類寫：【錯誤】【困惑】【平衡】【正文】。困惑只記，不要求改。
- 每條附：任務或事件的 id、第幾步、做了什麼、看到什麼、該是什麼、存檔或請求的路徑。【正文】先看那一次的請求：請求缺了或寫錯、資訊過多、還是請求對而 AI 寫錯。
- AI 用本機轉接加子代理，不拿登入憑證當 API 用；金鑰與使用者資料不寫進報告。
- 做完一批就推一份報告（`dev/reports/quest-play/<批號>.md`、`dev/reports/long-game/L13.md`、`L14.md`），推了用 send_message 通知一次。

## 甲、任務線從頭玩到尾（202 條）
每條都從玩家接得到的開頭進去，照「下一步」的指引走完，不看內容包找答案；走不下去才看，並記成【困惑】或【錯誤】。
- 前置（信譽、好感、日期、別條線的旗標）可以改存檔擺出來，要寫明擺了什麼；**開頭、中間、結尾不能跳**。
- 有分支的：主要那一條走完；其餘分支讀檔從分岔點走，至少看到各自的結局。
- 每條驗：開頭接得到、每一步的指引對、選項與檢定正常、錢與獎勵真的到手、結束後紀錄與人物關係對、做完不再跳出來、文字和狀態對得上（在不在場、有沒有那件裝備、死活、時間地點）。
- 流程預設 AI 關著走。每條挑開頭與結局各一次開 AI，看正文合不合。
- 報告先放一張表：id、走到哪、過或沒過、擺了什麼；再列發現。沒走到的寫明原因，不要算過。

| 批 | 內容 | 條數 | id |
|---|---|---|---|
| Q1 | bq 前半 | 21 | `bq_mugi`、`bq_jo`、`bq_zero`、`bq_cheng`、`bq_penny`、`bq_nana`、`bq_amber`、`bq_akari`、`bq_mashiro`、`bq_ray`、`bq_yuzu`、`bq_shiori`、`bq_lian`、`bq_monroe`、`bq_chihaya`、`bq_viv`、`bq_mara`、`bq_eliza`、`bq_lulu`、`bq_pudding`、`bq_nagi` |
| Q2 | bq 後半 | 20 | `bq_peach7`、`bq_mio`、`bq_lenora`、`bq_fengfeng`、`bq_haruka`、`bq_debbie`、`bq_maggie`、`bq_sanmao`、`bq_min`、`bq_dandelion`、`bq_k`、`bq_shentang`、`bq_norashin`、`bq_suzuran`、`bq_rosa`、`bq_enya`、`bq_hongxiao`、`bq_rin`、`bq_camilla`、`bq_dolly` |
| Q3 | rg 前半 | 21 | `rg_mommy`、`rg_bigsis`、`rg_tail`、`rg_excuse`、`rg_everyone`、`rg_treat`、`rg_silk`、`rg_thorn`、`rg_majesty`、`rg_yours`、`rg_lock`、`rg_signet`、`rg_alleyes`、`rg_onair`、`rg_hush`、`rg_haze`、`rg_roam`、`rg_newissue`、`rg_onemore`、`rg_hands`、`rg_curio` |
| Q4 | rg 後半 | 21 | `rg_awoo`、`rg_unfinished`、`rg_either`、`rg_july`、`rg_unit07`、`rg_hiss`、`rg_ako`、`rg_next`、`rg_xian`、`rg_absolve`、`rg_headmaid`、`rg_encore`、`rg_lounge`、`rg_outlaw`、`rg_firstsight`、`rg_paladin`、`rg_purify`、`rg_justice`、`rg_sarge`、`rg_atelier`、`rg_queen` |
| Q5 | fc、fd | 35 | `fc_hizakura`、`fc_starbelle`、`fc_kunlun`、`fc_nectar`、`fc_nightingale`、`fc_kaleido`、`fc_eden`、`fc_blackspring`、`fc_honey`、`fc_rouge`、`fc_chrome`、`fc_tokko`、`fc_nora`、`fc_whisper`、`fc_rose`、`fc_festival`、`fc_maids`、`fc_strippers`、`fc_doujin`、`fc_guard`、`fc_lonestar`、`fc_bare`、`fc_banquet`、`fc_angel`、`fc_orihime`、`fc_netvigil`、`fc_sweetheart`、`fc_police`、`fc_suppress`、`fd_lian`、`fd_monroe`、`fd_chihaya`、`fd_viv`、`fd_mara`、`fd_eliza` |
| Q6 | os、cp、vl | 35 | `os_ayame`、`os_tachibana`、`os_hikaru`、`os_touka`、`os_kate`、`os_shimo`、`os_selin`、`os_baiwei`、`os_greta`、`os_echo`、`os_kajiwara`、`os_runa`、`os_odette`、`os_akani`、`os_sumire`、`os_jess`、`os_carmen`、`cp_mugi`、`cp_jo`、`cp_zero`、`cp_cheng`、`cp_penny`、`cp_nana`、`cp_amber`、`cp_akari`、`cp_mashiro`、`cp_ray`、`cp_yuzu`、`cp_rei`、`cp_rei_trust_run`、`cp_shiori`、`cp_jo_mech`、`cp_mashiro_mech`、`vl_ezekiel`、`vl_moretti` |
| Q7 | oth、fx、ntr、nb、ex | 29 | `oth_balloon`、`oth_peach7`、`oth_return`、`oth_unload`、`oth_auction`、`oth_rescue`、`oth_tank`、`oth_ward`、`oth_tower9`、`oth_dolly`、`oth_graduation`、`oth_blast`、`fx_lian`、`fx_monroe`、`fx_chihaya`、`fx_kuga`、`fx_lu`、`fx_viv`、`fx_mara`、`fx_eliza`、`ntr_ray`、`ntr_kuga`、`ntr_club`、`nb_lulu`、`nb_pudding`、`nb_nagi`、`ex_saku`、`ex_kajiwara`、`ex_kate` |
| Q8 | org、pth | 16 | `org_hive`、`org_corp`、`org_nomad`、`org_pleasure`、`org_oldport`、`org_sakura`、`org_under`、`org_week1`、`pth_gunner`、`pth_pilot`、`pth_ripper`、`pth_netrunner`、`pth_performer`、`pth_fixer`、`pth_streamer`、`pth_idol` |
| Q9 | 四條傳奇 | 4 | `end_wall`、`end_fest`、`end_gavel`、`end_tape` |

順序：Q9、Q8、Q1、Q3 先，其餘有空位就接。

## 乙、兩局 30 天長局
- **L13**：普通難度，自由發揮，像一般玩家：委託、任務、夥伴、家都碰。AI 開。
- **L14**：困難難度，以升上高等級為目標：高等委託、機甲、內海深處、勢力敵對。前 10 天 AI 關（快轉到中期），之後 AI 開。
- 重點看**第 11 天之後**（以前沒連續玩過）：每週帳單付不付得起、錢會不會多到沒意義、信譽升到哪、有沒有事可做、高等委託打不打得過、舊紀錄變多後存檔大小與走路速度、AI 的記憶還對不對、事件會不會一直重複。
- 每 5 天記一次：現金、帳戶、信譽、等級、存檔大小、走一格的時間、這 5 天做了什麼。

## 丙、順便驗 v0.1.7 已做的
- 事件裡只差錢的選項灰掉，寫「現金不夠（要 N，現在 M）。」；付得起時寫「付 …」。390、1280 各看一次。
