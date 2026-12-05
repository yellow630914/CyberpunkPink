# DOC-FIX-1：總表核對時發現的兩件「說要改但沒改」

日期：2026-12-05　範圍：docs/content/EVENTS_CITY.md、docs/content/ADULT_EVENTS.md。沒有動 engine/src、ui/、轉換器。
依據：DOC-EV6 BR12 與審定、DOC-EV5 BQ7、DOC-EV8 Q6、ADR 0059、0060、0061。

## 改動（出處｜原本｜改成什麼｜為什麼）

| 出處 | 原本 | 改成 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY.md `ct_mod_tuning` 選項「照裝」 | `flag { key: ct:tuning_loyal_dog }` | `tuning { id: tn_loyal_dog, locked_by: $a }` | 調校資料已有 `tn_loyal_dog`（all.pack.json）；引擎 `tuning` 效果收 `locked_by`（features/tuning/effects.ts），契約的強制安裝寫 `locked_by: $a`，持約人就是指定的人（ADR 0059）。BR12 寫的 `locked_by: contract` 字面寫法沒有對象時對人的那幾項不算，所以不用。`ct:tuning_faked`（動手腳不生效）照舊保留，沒有「裝了但不生效」的效果 |
| EVENTS_CITY.md `ct_mod_cyberware` 選項「照換」 | `flag { key: ct:holder_cyber }` | 拆成兩個選項（上限 4 個選項，所以只拆兩支）：持約人是企業（`need: contract { side: bound, holder_kind: corp }`，`show_locked: false`）→ `cyber_install { blueprint: cyb_m2_prosthetic_arm, lock: { kind: contract } }`；不是企業（`need: not contract { ... corp }`）→ `cyber_install { blueprint: cyb_cat_paw_mod2, lock: { kind: contract } }` | 引擎有 `cyber_install`（features/cyberware/lock.ts），收 `blueprint`、`lock`。`ct:old_cyber_kept`、`ct:cyber_backdoor` 兩個旗標照舊 |
| ADULT_EVENTS.md `ev_ad_recog_fan` 選項 3 大失敗 | `event_seed { id: ev_ad_recog_honey_sister }` | `chain { event: ev_ad_recog_honey_sister }` | ADR 0060：chain 可以和 `adult_scene` 同一個選項；場景沒開（`when: success` 沒對上）時馬上接。`ev_ad_recog_honey_sister` 自己沒有 chain，符合只連一層 |

## 沒改的（原因）

- `ev_ad_venue_ruri_regular` 失敗的 `event_seed { id: ev_ad_venue_hanmu_chip_glitch }`、`ev_ad_recog_eden_scout` 選項 3 失敗的同一個 `event_seed`：維持。ADR 0060 只放寬「chain 與場景同寫」，沒有放寬層數。`director/body.ts` 的內文檢查（約 698 行）與 `run.ts`（約 526 行）仍然擋「chain 指到的事件自己也有 chain」，而 `ev_ad_venue_hanmu_chip_glitch` 選項 2 失敗有 `chain { event: ev_ad_venue_hanmu_chip_glitch_after }`。要改回 chain 得先拿掉 glitch 自己的 chain（改設計）或改引擎放寬層數，兩者都不在本單範圍。這兩處仍列在總表的「近似」。

## 需要回報、沒有猜的值

1. `ct_mod_cyberware` 的設計圖是我挑的，規格沒寫哪一家給哪一件：原文只說「持約人公司的一件義體，不超過這一區的等級」。現在企業用星旗 M2 義臂（grade 2），其他用無宿眾貓之手 改二（grade 2）。理由：契約持有方種類只有 eden、gang、corp、person；伊甸園的設計圖沒有義臂，胭脂堂沒有任何設計圖，所以非企業一律給手臂類設計圖。請平衡階段或內容審定時換掉。
2. 「不超過這一區的等級」寫不出來：`cyber_install` 只收固定設計圖，沒有「依區等級挑」。目前固定 grade 2。
3. 選項上限 4：照 BR12 的「一家一個選項分支」要四個勢力種類各一支，放不下（還有兩個旗標選項），所以只拆企業與非企業兩支。要拆四支得把兩個旗標選項併掉或另開事件。
4. 勢力持約人時 `$a` 沒綁到人，照臨時角色（DOC-EV6 5.2）：`tn_loyal_dog` 的對象與鑰匙就會是那位臨時角色。個人持約人時是真人。這是引擎既有行為，列為試玩觀察。
5. `ct_mod_cyberware` 開場還寫「一條新的手臂」「標籤寫著持約人的公司」，與非企業分支的貓之手略有出入，沒有改（原文照轉寫；文字待潤色）。

## 引擎候選

- 無新增。`ct_mod_cyberware` 要做到「依區等級、依持約人那一家挑設計圖」需要 `cyber_install` 帶篩選（例：`{ faction: $faction, grade_max: <區等級>, slot: arm }`），目前不列為必補，列為候選。

## 轉換器與驗證

- 轉換器沒改。注意：事件文件裡寫在反引號裡的旗標名會被轉換器當成效果解析，說明「原本寫旗標」時不要加反引號（我第一版因此多出一個 `ct:holder_cyber` 旗標，已修）。
- `python3 tools/import/build_all.py`、`count_all.py`：成功，全包 4255 筆、event 729。
- `check-pack --fill-legacy`：0 個 error（只有既有的 warning）。
- 轉換器 unittest：552 個，OK。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。

## 總指揮審定（2026-12-05）

- 收下三處改寫：
  - ct_mod_tuning 改成真的上調校，locked_by: $a。
  - ct_mod_cyberware 改用 cyber_install，分成企業／非企業兩支，帶契約鎖。
  - ev_ad_recog_fan 改回 chain。
- 兩處維持 event_seed：ruri_regular、eden_scout。原因是引擎只允許連一層，收下這個近似；放寬層數列進引擎候補。
- 挑的設計圖先收下：企業給義臂，非企業給貓掌。「不超過這一區的等級」暫時固定 grade 2。這兩項列進總表的近似，平衡時再看。
- 四種持約人各一支放不下，先維持兩支，列進總表。
- 勢力當持約人時 $a 是臨時角色：列進白箱測試與試玩觀察。
