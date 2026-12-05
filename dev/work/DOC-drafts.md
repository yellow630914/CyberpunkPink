# DOC-drafts（文件代理，2026-12-05）

- 依據：[IMP-3b-slice-a-rerun](IMP-3b-slice-a-rerun.md) 第 7 節 S4、S5；[import-plan](import-plan.md) 第 9 節 R4、S1～S5（使用者 2026-12-05：S4 照原文效果擬草稿、標「（擬）」，使用者抽看定案；S5 `branches` 待補的 12 型寫「無」；R4 基本功 id 改齊）。
- 只改 `docs/` 與 `dev/work/`；沒動 `tools/`、`engine/`、`ui/`，沒重跑轉換器，沒 commit。`python3 tools/docs/check.py`：0 個問題。
- 最高準則：照原文，不審核內容；只擬句子與名字，沒擬數字，沒加新設定。

## 1. 做了什麼

| 項 | 檔案 | 內容 |
|---|---|---|
| S4 `brief` | `docs/content/COMMISSION_TEMPLATES.md` 十九型「簡介」 | 19 句，開頭標「（擬）」。只用引擎允許的四個空格 `{faction}`、`{district}`、`{place}`、`{fixer}`（`engine/src/features/fixer/gen.ts` 的 `PLACEHOLDERS`；`{faction}` 是目標勢力）。句子不寫死 `alive`／`no_kill` 之類附帶條件；「哪一種」（挖角或綁架、造勢或洗白、忘記或崩潰或聽話）寫成「簡報另外說」 |
| S4 連動名稱 | 同檔十九型「類型特有的連動」小表的名稱欄 | 81 個，開頭標「（擬）」，四到八個字，名詞片語（引擎會在分支上寫「借助「名稱」」） |
| S5 `branches` | 同檔十九型「路的基本功」 | 12 型的（待補）改寫「無（這一型沒有潛行／交涉分支）」：潛行 9 型（破壞、護送、討債、接待、獵溺、抹除、心智、滅火、造勢）、交涉 3 型（奪取、蜜罐、竊密）；原本附的「原文的分支沒有用…」說明拿掉；共通約定的說明同步改 |
| R4 基本功 id | `docs/systems/DATA.md`（701、709、1650 行）、`EVENTS.md`（840）、`SKILLS.md`（294）、`COMMISSIONS.md`（455）、`docs/content/COMMISSION_MAPS.md`（173、190；114 行的說明改成「已改齊」）、`COMMISSION_TEMPLATES.md`（女僕咖啡廳樣本 2 行） | `performance`→`perform`、`seduction`→`seduce`、`negotiation`→`negotiate`。規則表 `engine/data/rules/skills.json` 的基本功 id 共 18 個：`brawl`、`athletics`、`heavy`、`firearms`、`piloting`、`stealth`、`mechanics`、`cyberware`、`medicine`、`interface`、`investigate`、`streetwise`、`intimidate`、`composure`、`sync`、`negotiate`、`seduce`、`perform`，全 repo docs 其餘寫的基本功 id 都在這份裡。沒改的：`MIGRATION.md`、`TRADE.md` 的 `negotiation`（那是系統／來源檔名，不是基本功）；`docs/book/` 的 HTML 是產物，要重建；`engine/data/world/maps.json` 的舊 id 屬引擎，照 I3 不動 |

## 2. 擬的句子（一覽，給使用者抽看；每一格在文件裡都標「（擬）」）

### 2.1 十九型 `brief`

| 型 | `brief`（擬） |
|---|---|
| 暗殺（`ct_type_assassinate`） | {faction}的一個人今晚會在{place}露面；{fixer}說，委託人要他從此不再出現。 |
| 破壞（`ct_type_sabotage`） | {faction}在{place}有一樣東西，委託人要它毀掉，毀到修不回來。 |
| 奪取（實體）（`ct_type_seize`） | {faction}把一樣東西收在{place}，{fixer}要你把它拿出來、帶出來。 |
| 挖角／綁架（`ct_type_poach`） | 委託人要{faction}的一個人離開{place}；他肯不肯走，簡報另外交代。 |
| 護送（`ct_type_escort`） | {fixer}要你把一個人（或一批貨）平安送過{district}，路上有{faction}的人在等。 |
| 救援（`ct_type_rescue`） | {faction}把一個人關在{place}，{fixer}要你把他帶回來。 |
| 討債／回收（`ct_type_collect`） | {faction}的一個人欠著不還，{fixer}要你去{place}把錢或抵押品收回來。 |
| 蜜罐（`ct_type_honeypot`） | {fixer}想要{faction}一個人的把柄，地點在{place}，要讓他自己開口、自己入鏡。 |
| 接待（`ct_type_entertain`） | {faction}的一位客人在{place}指名要人作陪，{fixer}說：照客人的規矩，讓他滿意就好。 |
| 獵溺（`ct_type_hunt_drowned`） | {district}有個溺感者在散播，{fixer}要你搶在鎮溺隊之前把他帶走。 |
| 竊密（資料）（`ct_type_steal_data`） | {faction}的子網裡有一份檔案，{fixer}要你潛進去，從核心層下載出來。 |
| 抹除（`ct_type_erase`） | {faction}的子網裡有一份不該留著的資料，{fixer}要你潛進去刪掉；離線的備份也要找出來。 |
| 竄改（`ct_type_tamper`） | {faction}的一份紀錄要換個樣子，{fixer}要你潛進去動手，改到沒人看得出來。 |
| 心智（`ct_type_mind`） | {fixer}要你潛進{faction}某人的橋裡動手腳；要他忘記、崩潰還是聽話，簡報另外說。 |
| 網內打撈（`ct_type_salvage`） | {fixer}要的東西沉在內海的沉船底下，是大潮崩之前留下的；你們要潛下去把它帶出來。 |
| 抹黑（`ct_type_smear`） | {fixer}要{faction}在{district}的名聲壞掉，要你用一場輿論戰贏下來。 |
| 爆料（`ct_type_expose`） | 有一件{faction}不想被人知道的事，{fixer}要你在{district}把它燒開。 |
| 滅火（`ct_type_firefight`） | {district}的風向對{faction}不利，{fixer}要你站出來把火滅掉。 |
| 造勢／洗白（`ct_type_promote`） | {fixer}要替{faction}的一個人在{district}拉風向；是造勢還是洗白，簡報另外說。 |

### 2.2 81 個類型特有連動的名稱

| 型 | 連動 id → 名稱（擬） |
|---|---|
| 暗殺 | `lured_public` 引到公開場合；`close_in` 貼近目標；`panic_off` 切斷求救訊號；`press_at_gate` 記者守在大門 |
| 破壞 | `weak_point` 摸清弱點；`safety_off` 停用安全裝置；`demo_kit` 備妥炸藥；`inspection_called` 臨檢清場 |
| 奪取（實體） | `vault_located` 找到保險庫；`vault_code` 拿到保險庫密碼 |
| 挖角／綁架 | `target_willing` 他願意走；`target_routine` 摸清他的作息；`target_doubts` 他心生動搖；`safehouse_ready` 藏身處備妥；`fake_id` 偽造的通行證；`bridge_cleared` 解除橋上遠端鎖 |
| 護送 | `route_planned` 規劃好路線；`route_dark` 避開監視網；`city_watching` 全城都在看；`trail_lost` 甩掉追兵；`decoy_signal` 假訊號引開；`checkpoint_cleared` 關卡打通 |
| 救援 | `cell_found` 找到關押處；`captive_status` 掌握他的狀況 |
| 討債／回收 | `debtor_located` 找到欠債人；`stash_found` 找到藏款；`backer_aside` 靠山被支開；`accounts_frozen` 帳戶被凍結；`cornered` 逼到牆角 |
| 蜜罐 | `noticed` 他主動邀你；`hyped` 場子熱起來；`invited` 受邀入席；`rig_ready` 設備就緒 |
| 接待 | `taste_known` 知道他的喜好；`taste_deep` 摸透他的口味；`hyped` 場子熱起來；`dressed_up` 打扮妥當；`warmed_up` 先熱過身 |
| 獵溺 | `lured_offline` 引到離線處；`flock_scattered` 信徒被打散；`cornered` 逼到牆角；`suppress_delayed` 鎮溺隊被拖住；`wall_muted` 壓低牆的聲音 |
| 竊密（資料） | `deep_layer` 直達核心層；`file_marked` 標出目標檔案 |
| 抹除 | `backup_found` 找到備份；`mirror_cut` 切斷鏡像；`backup_destroyed` 毀掉離線備份；`story_buried` 壓下風聲；`log_wiped` 抹掉紀錄 |
| 竄改 | `original_found` 找到原始紀錄；`version_believed` 新版本被相信；`cross_refs` 對上交叉紀錄；`witness_handled` 擺平證人 |
| 心智 | `target_online` 他正在線上；`panic_off` 他不會斷線；`bridge_entered` 進入他的橋；`memory_marked` 標出目標記憶 |
| 網內打撈 | `wreck_charted` 沉船海圖；`scavenger_deal` 與拾荒者交易；`item_found` 找到目標物；`shortcut_taken` 預留捷徑 |
| 抹黑 | `aide_turned` 副手倒戈；`victim_found` 找到當事人；`ledger` 帳目在手；`verified` 料都查證過；`caught_on_mic` 失言被錄到 |
| 爆料 | `source_safe` 消息來源安全；`source_credible` 來源有公信力；`verified` 料都查證過；`second_source` 第二個消息來源 |
| 滅火 | `leak_located` 找到洩料處；`leak_contents` 掌握他的料；`copy_found` 找到副本；`source_destroyed` 毀掉料的源頭；`leaker_quiet` 洩料的人噤聲；`leaker_discredited` 洩料的人信用破產 |
| 造勢／洗白 | `good_footage` 好畫面；`crowd_shot` 人潮畫面；`endorsement` 圈內背書；`old_dirt_cleared` 舊汙點洗淨 |

同 id 跨型的 4 組（欄位全域，同 id 會互蓋，架構師第 3 節第 4 條已提過）：`hyped`（蜜罐、接待）、`cornered`（討債、獵溺）、`verified`（抹黑、爆料）我擬成同一個名字（「場子熱起來」「逼到牆角」「料都查證過」）；`panic_off`（暗殺「切斷求救訊號」、心智「他不會斷線」）效果不同，名字也不同，會互蓋，要使用者或架構師定。

## 3. 仍待補（沒擬）

1. **連動的 `type` 對不上 `skip`／`ease`／`open` 的 37 筆**（S3，等架構師加列舉值，不擬）：共用表 5 筆（`inside_mail`、`live_footage`、`platform_hacked`、`bought_slot` 原文「→ 輿論」，`op_major` 原文「減壓＋開路」、`op_lost` 原文「麻煩」）與類型特有 32 筆（清單同 [DOC-L-fields](DOC-L-fields.md) 第 2 節第 4 條）；其中沒寫種類詞的 24 筆（接待 5、抹黑 5、爆料 4、滅火 4、造勢 4、蜜罐 `rig_ready`、竄改 `witness_handled`）只是名稱有了，`type` 仍是（待補）。
2. **`from`／`to` 推不出的**：`bought_slot`、`decoy_news` 的 `from`；`escape_route` 的 `to`；`backup_destroyed`、`story_buried`、`witness_handled`、`source_safe`、`copy_found` 的 `to`。
3. **兩面都給的 `from`／`to`**（S2，等架構師改成陣列）：維持原樣。
4. **數字一律沒碰**：權重、`stage` 數字（`vip_visit`、`mech_present`、`double_booked`、`offline_backup`）、`scan`、`cell_priority`、`offer_per_grade`、`district_weight` 等維持（待平衡）。
5. **輿論戰對手**寫不進 `when` 的 49 條條件、`once.squad`（敵人隊伍 id）；**地圖入口 `need` 的 `scouted`** 揭開的情報 id（16 個）與付錢、「有宴會的晚上」等寫不出的條件：維持（待補），等架構師與切片 C。
6. **交通線** `faction`／`scan`／`night`、站的 `block`／`at`：維持，等切片 C。

## 4. 給下一步（cpp-data 重跑切片 A）

- 轉換器要認得：`brief` 與連動名稱開頭的「（擬）」（進包前去掉，或帶著它進包等使用者定案——由總指揮決定；現在轉換器只認「待補」，不去「（擬）」，進包的字串會多這兩個字）。
- `branches` 的「無」：`_branches()` 現在只認反引號的 id，「無」會被當待補；要改成「無」＝空（這一型沒有那個分支，不算待補），`state['branches']` 才不會把這 12 型擋在包外。
- 擬稿使用者定案之後，才把「（擬）」拿掉；之後需要重建 `docs/book/` 的 HTML。
