# IMP-50：具名敵人轉成 enemy 內容、pth_idol 5／5a 拆成兩份委託

- 做的人：cpp-data
- 規格出處：docs/content/ENEMY_ROSTER.md「七、具名敵人」（名單與表）、docs/content/QUESTS.md 各條線的「具名敵人」段（樣子、招牌行動、AI）、docs/systems/ENEMIES.md 2.1、docs/systems/DATA.md 6.1（`named`、`base`）；IMP-47 Q1（選 B）、IMP-49 Q4（要拆）。
- 照規格原樣轉寫，沒有改數值；設計書沒寫的沿用 base，記「暫定」。

## 結果

| 項目 | 改之前 | 改之後 |
|---|---|---|
| enemy 件數（總包） | 246 | **325**（+79 筆具名敵人，id 前綴 `en_nm_`） |
| 任務戰鬥點裡用 base 或家族名代替的處數（quest.unresolved 的「暫以…代替」） | **22**（19 處具名敵人以 base 代替、3 處家族名近似） | **1**（cp_mugi 的「小一號的玩偶」別名，見問題 1；原 22 處裡 org_week1 的 2 處是 DOC-Q6 改文件才消掉的，其餘 20 處是本單） |
| 戰鬥點引用具名敵人 id 的 foe 數 | 0 | 21（戰鬥點共 108 個） |
| commission（總包） | 64（pth_idol 只有 1 份 `pth_idol_c_bigstage`） | 67（含 pth_idol 拆成的 2 份；另外 DOC-Q6 補的線也進包） |
| check-pack（`packs/base/pack.json`） | — | 錯誤 0；enemy、commission、quest 沒有警告（警告 1050 條都是 part 的「數值」「價錢」沒填與 pth_idol 的旗標沒人讀，與本單無關） |
| `tools/import` 單元測試 | — | test_imp50 35 個全綠；全部 749 個裡 14 個紅燈不是本單造成（見下） |
| `python3 tools/docs/check.py` | — | 0 個問題 |

## 改了哪些檔

- 新增 `tools/import/named_enemies.py`：讀 ENEMY_ROSTER 七的表（名字、base、等級與位階、戰場、戰敗事件、掉落、打法、係數）＋ QUESTS 各線「具名敵人」段（三種寫法：一行 `名｜base｜等級｜本文`、`**具名敵人：名**` 標題加條列、`**具名敵人**` 加 `- **名**：`）→ 接在 `out/enemy.json` 後面；另寫 `out/enemy.named.json`（任務線 → 名字 → id，給 quests 用）、`out/enemy.named.unresolved.json`。
- 新增 `tools/import/dict/enemy_named.json`：傳奇與隊長的 id、名單與任務段都沒列的 1 筆（fc_nightingale 的「照你的打法訓練出來的蕾絲」）、別名（小一號的玩偶）；每筆註明出處。
- `tools/import/build_all.py`：STEPS 加 `named_enemies.py`（在 `build_net_batch.py` 之後、`quests.py` 之前）。輸出路徑沒動。
- `tools/import/lib/q_node.py`：戰鬥點的敵人先找「這條線的具名敵人」，再找制式全名、別名，最後才是舊的「用 base 代替」（只在 enemy 內容沒有它時走到）。
- `tools/import/lib/q_embed.py`、`tools/import/quests.py`：兩種寫法並列的委託可以拆成兩份（`variant_lines`、`EMBED_VARIANTS`）。
- `docs/content/ENEMY_ROSTER.md`：七、中間人、夥伴與奪的線，氣球熊的 base 欄由「自寫（`mascot`）」改成「`en_masc_bear`（吉祥物；武器與站位沿用熊，招牌行動與 AI 另寫）」。
- 新增 `tools/import/tests/test_imp50.py`。
- 沒有動 engine/、ui/、QUESTS.md、IMP-52 的轉換器。

## 寫法（具名敵人一筆長什麼樣）

`{ id, name, base, named: true, rank, grades: [g, g], faction?, kind?, desc?, signature?, ai?, mods?, defeat?, loot?, mode?, strength? }`，只寫和 base 不同的欄位。

- 強度係數：引擎對 `named` 的精英與首領預設 ×1.3、少於四人照對決的修正（`engine/src/features/enemies/stats.ts`），所以**不寫** `strength`；只有六位傳奇人物寫 `strength: 2`（ROSTER 七「六位傳奇人物是例外」）。對決的 ×0.35、×0.8 也不寫（`mods.hp` 最低 0.5，放不下，而且引擎自己算）。
- 招牌行動：寫 `{ name, text }` 的敘述（`signature` 本來就接受）。「沿用 base」「照 base」的帶 base 的原句、「拿掉號令」去掉那一筆；寫不成「名字加說明」的句子收進一筆「（原文備註）」，不丟。
- AI：以 base 的為底、蓋上原文寫的。`prefer` 寫的是某個人（小麥、喬、零…）時，不是列舉值：拿掉 base 的 `prefer`、原句放 `note`（`ai.note` 既有資料就在用）。
- 戰敗：名單寫 `kind`、`"inherit"`、`"disconnect"` 的照寫；寫「自訂」「考核」「織女的預設」的沒有對應的戰敗事件，不寫、沿用 base（問題 3）。
- 掉落：名單的表寫了的才寫（`{text}`），沒寫的沿用 base。
- 所有具名敵人都沿用 base 的成人欄（成人或非人）；沒有任何一筆寫 `age`。
- 輿論戰的具名對手（首頁值班、九十秒、晚間頭條、瑪歌、潔絲、卡門）不在這裡，它們是 pr_opponent 的內容（IMP-14、IMP-49）。

## 逐項的表

### A. 具名敵人（出處｜原本｜改成什麼｜為什麼）

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| ROSTER 七 / 出身與路數的線 / 迷路的遺魂；細節 QUESTS 行 502（org_under）（行 4610） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_org_under_1`：迷路的遺魂，base `en_ghost_wreck`，1 級雜兵；defeat polluted、招牌 1 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 出身與路數的線 / 烙鐵；細節 QUESTS 行 634（pth_gunner）（行 4611） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_pth_gunner_1`：烙鐵，base `en_chrome_roadhunter`，2 級精英；defeat chrome、faction chrome、招牌 2 筆、掉落 槍管「烙鐵」 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 出身與路數的線 / 柊（家政課第二席）；細節 QUESTS 行 635（pth_gunner）（行 4612） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_pth_gunner_2`：柊（家政課第二席），base `en_hz_hk_seat`，2 級首領；faction hizakura、招牌 4 筆、掉落 刃「柊」 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 出身與路數的線 / 老鴉；細節 QUESTS 行 767（pth_pilot）（行 4613） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_pth_pilot_1`：老鴉，base `en_pilot_contract`，3 級精英；defeat stripped、faction none、招牌 2 筆、掉落 致動器「老鴉的腿」 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 出身與路數的線 / 剪刀；細節 QUESTS 行 849（pth_ripper）（行 4614） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_pth_ripper_1`：剪刀，base `en_strp_cutter`，2 級精英；defeat stripped、faction strippers、招牌 2 筆、掉落 刃「剪刀」 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 出身與路數的線 / 點名簿；細節 QUESTS 行 930（pth_netrunner）（行 4615） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_pth_netrunner_1`：點名簿，base `en_ng_netrunner`，3 級精英；defeat pinned、faction nightingale、招牌 2 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 出身與路數的線 / 陶三；細節 QUESTS 行 1114（pth_fixer）（行 4616） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_pth_fixer_1`：陶三，base `en_police_marksman`，2 級精英；defeat ransom、faction none、招牌 2 筆、掉落 機構「懷錶」 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 出身與路數的線 / 鐵板；細節 QUESTS 行 1351（pth_idol）（行 4618） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_pth_idol_1`：鐵板，base `en_grd_undercap`，1～2 級首領；defeat lesson、faction guard、招牌 4 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 稽核蕾絲「朱筆」；細節 QUESTS 行 1435（fx_lian）（行 4624） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fx_lian_1`：稽核蕾絲「朱筆」，base `en_hz_lace_maid`，1 級精英；defeat pinned、招牌 2 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 回收組長「白線」；細節 QUESTS 行 1536（fx_monroe）（行 4625） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fx_monroe_1`：回收組長「白線」，base `en_ed_collector`，2 級精英；defeat contract、招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 放水的一番（橘靜的替身）；細節 QUESTS 行 1611（fx_chihaya）（行 4626） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fx_chihaya_1`：放水的一番（橘靜的替身），base `en_hz_hk_seat`，2 級首領；defeat tuning、招牌 3 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 紅棍「阿豹」；細節 QUESTS 行 1751（fx_lu）（行 4627） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fx_lu_1`：紅棍「阿豹」，base `en_rouge_redpole`，2 級精英；defeat debt_work、招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 騎士長「灰十字」；細節 QUESTS 行 1907（fx_mara）（行 4629） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fx_mara_1`：騎士長「灰十字」，base `en_bs_knight_captain`，3 級首領；defeat farm、招牌 3 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 閘門守衛「門房」；細節 QUESTS 行 1989（fx_eliza）（行 4630） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fx_eliza_1`：閘門守衛「門房」，base `en_lace_gatekeeper`，3 級首領；defeat polluted、招牌 3 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 玩偶熊「氣球熊」；細節 QUESTS 行 2263（cp_mugi）（行 4631） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_cp_mugi_1`：玩偶熊「氣球熊」，base `en_masc_bear`，2 級精英；defeat taken、招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 回收官「哈洛威」；細節 QUESTS 行 2313（cp_jo）（行 4632） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_cp_jo_1`：回收官「哈洛威」，base `en_sb_sergeant`，1 級精英；defeat pow、招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 回聲的化身（替身）；細節 QUESTS 行 2361（cp_zero）（行 4633） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_cp_zero_1`：回聲的化身（替身），base `en_whisper_hearer`，3 級首領；defeat communion、招牌 3 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 拆件師傅「老溫」；細節 QUESTS 行 2431（cp_cheng）（行 4634） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_cp_cheng_1`：拆件師傅「老溫」，base `en_strp_cutter`，2 級精英；defeat stripped、招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 家政課第七席；細節 QUESTS 行 2789（cp_mashiro）（行 4635） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_cp_mashiro_1`：家政課第七席，base `en_hz_hk_seat`，2 級首領；defeat tuning、招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 採樣主任「沃斯」；細節 QUESTS 行 2831（cp_ray）（行 4636） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_cp_ray_1`：採樣主任「沃斯」，base `en_nc_physician`，3 級精英；defeat lab、招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 樓面經理「蜜價」；細節 QUESTS 行 2873（cp_yuzu）（行 4637） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_cp_yuzu_1`：樓面經理「蜜價」，base `en_ed_floor_manager`，2 級精英；defeat contract、招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 中間人、夥伴與奪的線 / 安全顧問「柏木」；細節 QUESTS 行 3002（cp_shiori）（行 4638） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_cp_shiori_1`：安全顧問「柏木」，base `en_hz_patrol`，2 級精英；defeat arrest、招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（關係與感官） / 封網令；細節 QUESTS 行 4007（rg_everyone）（行 4644） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_everyone_1`：封網令，base `en_netvigil_censor`，2 級首領；defeat bridge_lock、招牌 4 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（關係與感官） / 六指琴；細節 QUESTS 行 4065（rg_treat）（行 4645） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_treat_1`：六指琴，base `en_rouge_collector`，2 級精英；defeat debt_work、招牌 2 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（關係與感官） / 收線的薇拉；細節 QUESTS 行 4120（rg_silk）（行 4646） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_silk_1`：收線的薇拉，base `en_ed_collector`，2 級精英；defeat contract、招牌 2 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（關係與感官） / 登記簿；細節 QUESTS 行 4226（rg_majesty）（行 4647） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_majesty_1`：登記簿，base `en_ed_lace_concierge`，4 級首領；defeat pinned、招牌 5 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（關係與感官） / 第三號鎖；細節 QUESTS 行 4339（rg_lock）（行 4648） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_lock_1`：第三號鎖，base `en_netvigil_agent`，2 級精英；defeat bridge_lock、招牌 3 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（關係與感官） / 啞鐘；細節 QUESTS 行 4534（rg_hush）（行 4650） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_hush_1`：啞鐘，base `en_ng_silencer`，2 級精英；defeat pinned、招牌 3 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（關係與感官） / 回頭彎；細節 QUESTS 行 4622（rg_roam）（行 4651） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_roam_1`：回頭彎，base `en_chrome_roadhunter`，3 級精英；defeat stranded、招牌 3 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（關係與感官） / 第二料理長；細節 QUESTS 行 4719（rg_onemore）（行 4652） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_onemore_1`：第二料理長，base `en_sweetheart_chef`，2 級首領；defeat fed、招牌 5 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（關係與感官） / 館方的濾鏡；細節 QUESTS 行 4774（rg_hands）（行 4653） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_hands_1`：館方的濾鏡，base `en_kd_lace_filter`，2 級精英；defeat polluted、招牌 2 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 灰爪；細節 QUESTS 行 4937（rg_awoo）（行 4662） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_awoo_1`：灰爪，base `en_nora_packleader`，2 級首領；defeat robbed | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 柊；細節 QUESTS 行 4983（rg_unfinished）（行 4663） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_unfinished_1`：柊，base `en_nc_shifter`，3 級精英；defeat lab | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 葛蘿莉亞中士；細節 QUESTS 行 5078（rg_july）（行 4664） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_july_1`：葛蘿莉亞中士，base `en_sb_sergeant`，3 級精英；defeat pow | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 鐵蘭；細節 QUESTS 行 5174（rg_hiss）（行 4665） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_hiss_1`：鐵蘭，base `en_chrome_brawler`，2 級精英；defeat chrome | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 莉莉絲；細節 QUESTS 行 5220（rg_ako）（行 4666） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_ako_1`：莉莉絲，base `en_kd_double`，3 級精英；defeat exposed | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 凌霄；細節 QUESTS 行 5331（rg_xian）（行 4667） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_xian_1`：凌霄，base `en_kl_senior`，4 級首領；defeat arrest | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 朝霧；細節 QUESTS 行 5420（rg_headmaid）（行 4668） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_headmaid_1`：朝霧，base `en_hz_hk_seat`，2 級精英；defeat tuning | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 黑鐵・薇拉；細節 QUESTS 行 5578（rg_outlaw）（行 4669） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_outlaw_1`：黑鐵・薇拉，base `en_chrome_roadhunter`，3 級精英；defeat chrome | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 鐵門・葛瑞絲；細節 QUESTS 行 5709（rg_paladin）（行 4670） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_paladin_1`：鐵門・葛瑞絲，base `en_suppress_leader`，2 級首領；defeat quarantine | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 註解的守門人；細節 QUESTS 行 6014（rg_queen）（行 4671） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_queen_1`：註解的守門人，base `en_lace_gatekeeper`，3 級首領；defeat polluted | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 流竄 AI 的線（身體、扮相與夜后） / 霜（替身）；細節 QUESTS 行 6015（rg_queen）（行 4672） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_rg_queen_2`：霜（替身），base `en_netvigil_agent`，3 級首領；defeat bridge_lock | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 第五席「椿」；細節 QUESTS 行 6151（fc_hizakura）（行 4678） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_hizakura_1`：第五席「椿」，base `en_hz_hk_seat`，3 級首領；招牌 5 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 軍需官「鐵帳」布魯克少校；細節 QUESTS 行 6263（fc_starbelle）（行 4679） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_starbelle_1`：軍需官「鐵帳」布魯克少校，base `en_sb_sergeant`，3 級首領；defeat pow、招牌 6 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 師姐蘇凝；細節 QUESTS 行 6351（fc_kunlun）（行 4680） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_kunlun_1`：師姐蘇凝，base `en_kl_senior`，4 級首領；招牌 6 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 採樣長柯緹；細節 QUESTS 行 6444（fc_nectar）（行 4681） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_nectar_1`：採樣長柯緹，base `en_nc_shifter`，3 級精英；defeat lab、招牌 3 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 機房主任「夜啼」；細節 QUESTS 行 6529（fc_nightingale）（行 4682） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_nightingale_1`：機房主任「夜啼」，base `en_ng_chief`，4 級首領；defeat pinned、招牌 6 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 回收員蘭姆；細節 QUESTS 行 6694（fc_eden）（行 4684） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_eden_1`：回收員蘭姆，base `en_ed_collector`，2 級精英；defeat contract、招牌 3 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 騎士長瑪德蓮；細節 QUESTS 行 6784（fc_blackspring）（行 4685） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_blackspring_1`：騎士長瑪德蓮，base `en_bs_knight_captain`，4 級首領；defeat farm、招牌 6 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 「辣椒」；細節 QUESTS 行 6863（fc_honey）（行 4686） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_honey_1`：「辣椒」，base `en_honey_firebrand`，2 級首領；defeat lesson、招牌 4 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 紅棍「鐵扇」；細節 QUESTS 行 6960（fc_rouge）（行 4687） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_rouge_1`：紅棍「鐵扇」，base `en_rouge_redpole`，2 級首領；defeat ransom、招牌 6 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 黑拳王「齒輪」；細節 QUESTS 行 7042（fc_chrome）（行 4688） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_chrome_1`：黑拳王「齒輪」，base `en_chrome_brawler`，3 級精英；defeat chrome、招牌 1 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 「熔爐」；細節 QUESTS 行 7043（fc_chrome）（行 4689） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_chrome_2`：「熔爐」，base `en_chrome_officer`，3 級首領；defeat chrome、招牌 6 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 副長「霞」；細節 QUESTS 行 7129（fc_tokko）（行 4690） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_tokko_1`：副長「霞」，base `en_tokko_captain`，2 級首領；defeat lesson、招牌 6 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 「第七代」；細節 QUESTS 行 7130（fc_tokko）（行 4691） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_tokko_2`：「第七代」，base `en_tokko_captain`，2 級首領；defeat lesson、招牌 7 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 「回聲」；細節 QUESTS 行 7310（fc_whisper）（行 4692） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_whisper_1`：「回聲」，base `en_whisper_ferryman`，3 級首領；defeat communion、招牌 6 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 「沙蝮」；細節 QUESTS 行 7362（fc_rose）（行 4693） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_rose_1`：「沙蝮」，base `en_chrome_roadhunter`，3 級精英；defeat chrome、招牌 3 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 「狐面」；細節 QUESTS 行 7427（fc_festival）（行 4694） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_festival_1`：「狐面」，base `en_fest_pyro`，2 級首領；defeat afterparty、招牌 6 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 金章女僕玖月；細節 QUESTS 行 7482（fc_maids）（行 4695） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_maids_1`：金章女僕玖月，base `en_maid_gold`，2 級首領；招牌 5 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 攤主「抽屜」；細節 QUESTS 行 7533（fc_strippers）（行 4696） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_strippers_1`：攤主「抽屜」，base `en_strp_boss`，3 級首領；defeat stripped、招牌 5 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 紫苑；細節 QUESTS 行 7644（fc_guard）（行 4697） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_guard_1`：紫苑，base `en_grd_captain`，2 級首領；defeat exposed、招牌 5 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 范恩中尉；細節 QUESTS 行 7699（fc_lonestar）（行 4698） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_lonestar_1`：范恩中尉，base `en_sb_gunner`，1 級精英；defeat pow、招牌 3 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 大祓巫女白砂；細節 QUESTS 行 7751（fc_bare）（行 4699） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_bare_1`：大祓巫女白砂，base `en_bare_high`，2 級首領；defeat unbridged、招牌 6 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 宴主莫爾迪；細節 QUESTS 行 7805（fc_banquet）（行 4700） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_banquet_1`：宴主莫爾迪，base `en_bnq_host`，3 級首領；defeat drained、招牌 5 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 展示機「織姬」；細節 QUESTS 行 7905（fc_orihime）（行 4701） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_orihime_1`：展示機「織姬」，base `en_orihime_premier`，2 級首領；招牌 7 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 越牆者「白鴿」；細節 QUESTS 行 7949（fc_netvigil）（行 4702） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_netvigil_1`：越牆者「白鴿」，base `en_whisper_hearer`，3 級精英；defeat polluted、招牌 3 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 料理長「糖霜夫人」；細節 QUESTS 行 8022（fc_sweetheart）（行 4703） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_sweetheart_1`：料理長「糖霜夫人」，base `en_sweetheart_chef`，2 級首領；defeat fed、招牌 6 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 分局督察樊；細節 QUESTS 行 8079（fc_police）（行 4704） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_police_1`：分局督察樊，base `en_police_inspector`，2 級首領；defeat police、招牌 6 筆 | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 首席淨化官白百合；細節 QUESTS 行 8160（fc_suppress）（行 4705） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_suppress_1`：首席淨化官白百合，base `en_suppress_ace`，2 級首領；defeat quarantine、招牌 6 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 勢力與其他的線 / 回收機娘「奏」；細節 QUESTS 行 8278（oth_peach7）（行 4706） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_oth_peach7_1`：回收機娘「奏」，base `en_orihime_guardroid`，1 級精英；招牌 2 筆、AI 偏好寫成 note | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 其他的邊緣行者與傳奇人物 / 奧黛特（行 4714） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_crew_odette`：奧黛特，base `en_sb_sergeant`，4 級首領；defeat inherit | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 其他的邊緣行者與傳奇人物 / 阿蟹（行 4715） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_crew_akani`：阿蟹，base `en_strp_cutter`，2 級精英；defeat robbed | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 其他的邊緣行者與傳奇人物 / 菫（行 4716） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_crew_sumire`：菫，base `en_ng_netrunner`，3 級精英；defeat disconnect | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 其他的邊緣行者與傳奇人物 / 嵐（行 4723） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_legend_arashi`：嵐，base `en_pilot_ace`，5 級首領；defeat tuning、strength 2、mode capture | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 其他的邊緣行者與傳奇人物 / 「南門」黑爾（行 4724） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_legend_hale`：「南門」黑爾，base `en_sb_sergeant`，5 級首領；defeat pow、strength 2、mode lethal | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 其他的邊緣行者與傳奇人物 / 宵（行 4725） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_legend_yoi`：宵，base `en_ng_chief`，5 級首領；defeat pinned、strength 2、mode capture | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 其他的邊緣行者與傳奇人物 / 赤鳶（行 4726） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_legend_akatobi`：赤鳶，base `en_rouge_redpole`，5 級首領；strength 2、mode lethal | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| ROSTER 七 / 其他的邊緣行者與傳奇人物 / 諾瓦（行 4727） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_legend_nova`：諾瓦，base `en_ng_chief`，5 級首領；defeat disconnect、strength 2、mode neural | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |
| fc_nightingale 點 2「蕾絲的測試員」：第三波，數值照粉蕾絲・管家（III 級精英）；先攻與挑目標照玩家最常用的打法（沒有對應的 AI 欄位，沿用 base；暫定）（行 6407） | 名單／任務段有這位，沒有 enemy 內容 | `en_nm_fc_nightingale_trained`：照你的打法訓練出來的蕾絲，base `en_lace_pink_steward`，3 級精英； | 具名敵人要有自己的 enemy（ENEMIES 2.1）；表寫的照寫，沒寫的沿用 base（暫定） |

### B. 任務戰鬥點（出處｜原本｜改成什麼｜為什麼）

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| QUESTS org_under 點 3a（原行 410） | 具名敵人「迷路的遺魂」暫以它的 base（en_ghost_wreck）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_org_under_1 | 戰鬥點引用具名敵人自己的 id |
| QUESTS org_week1 點 4（原行 465） | 敵人「白蕾絲」不是制式敵人的全名，暫以 en_lace_white_lamp（白蕾絲・提燈）代替 | foes：en_lace_white_lamp、en_lace_pink_maid | DOC-Q6 已把文件改成寫制式 id（不是本單的功勞） |
| QUESTS org_week1 點 4（原行 465） | 敵人「粉蕾絲」不是制式敵人的全名，暫以 en_lace_pink_maid（粉蕾絲・侍女）代替 | foes：en_lace_white_lamp、en_lace_pink_maid | DOC-Q6 已把文件改成寫制式 id（不是本單的功勞） |
| QUESTS pth_gunner 點 3（原行 516） | 具名敵人「烙鐵」暫以它的 base（en_chrome_roadhunter）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_pth_gunner_1、en_chrome_rider | 戰鬥點引用具名敵人自己的 id |
| QUESTS pth_gunner 點 7a（原行 544） | 具名敵人「柊」暫以它的 base（en_hz_hk_seat）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_pth_gunner_2 | 戰鬥點引用具名敵人自己的 id |
| QUESTS pth_ripper 點 3a（原行 740） | 具名敵人「剪刀」暫以它的 base（en_strp_cutter）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_pth_ripper_1、en_strp_picker | 戰鬥點引用具名敵人自己的 id |
| QUESTS pth_netrunner 點 5c（原行 843） | 具名敵人「點名簿」暫以它的 base（en_ng_netrunner）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_pth_netrunner_1 | 戰鬥點引用具名敵人自己的 id |
| QUESTS pth_fixer 點 3a（原行 980） | 具名敵人「陶三」暫以它的 base（en_police_marksman）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_pth_fixer_1、en_rouge_thug | 戰鬥點引用具名敵人自己的 id |
| QUESTS pth_idol 點 3a（原行 1189） | 具名敵人「鐵板」暫以它的 base（en_grd_undercap）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_pth_idol_1、en_grd_fan | 戰鬥點引用具名敵人自己的 id |
| QUESTS pth_idol 點 3c（原行 1197） | 具名敵人「鐵板」暫以它的 base（en_grd_undercap）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_pth_idol_1、en_grd_fan | 戰鬥點引用具名敵人自己的 id |
| QUESTS fx_lian 點 3a（原行 1332） | 具名敵人「朱筆」暫以它的 base（en_hz_lace_maid）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_fx_lian_1 | 戰鬥點引用具名敵人自己的 id |
| QUESTS fx_chihaya 點 4a（原行 1504） | 具名敵人「放水的一番」暫以它的 base（en_hz_hk_seat）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_fx_chihaya_1、en_hz_hk_maid | 戰鬥點引用具名敵人自己的 id |
| QUESTS fx_lu 點 2b（原行 1648） | 具名敵人「阿豹」暫以它的 base（en_rouge_redpole）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_fx_lu_1、en_rouge_thug | 戰鬥點引用具名敵人自己的 id |
| QUESTS fx_mara 點 4c（原行 1822） | 具名敵人「灰十字」暫以它的 base（en_bs_knight_captain）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_fx_mara_1、en_bs_trooper | 戰鬥點引用具名敵人自己的 id |
| QUESTS cp_jo 點 1（原行 2211） | 具名敵人「回收官「哈洛威」」暫以它的 base（en_sb_sergeant）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_cp_jo_1、en_sb_rifleman | 戰鬥點引用具名敵人自己的 id |
| QUESTS cp_zero 點 3（原行 2267） | 具名敵人「回聲的化身」暫以它的 base（en_whisper_hearer）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_cp_zero_1 | 戰鬥點引用具名敵人自己的 id |
| QUESTS rg_hands 點 3a（原行 4682） | 具名敵人「館方的濾鏡」暫以它的 base（en_kd_lace_filter）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_rg_hands_1、en_kd_lace_filter | 戰鬥點引用具名敵人自己的 id |
| QUESTS fc_kunlun 點 3a（原行 6255） | 具名敵人「師姐蘇凝」暫以它的 base（en_kl_senior）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_fc_kunlun_1 | 戰鬥點引用具名敵人自己的 id |
| QUESTS fc_nectar 點 2d（原行 6345） | 具名敵人「採樣長柯緹」暫以它的 base（en_nc_shifter）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_fc_nectar_1、en_nc_orderly | 戰鬥點引用具名敵人自己的 id |
| QUESTS fc_nectar 點 3b（原行 6357） | 具名敵人「採樣長柯緹」暫以它的 base（en_nc_shifter）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_fc_nectar_1、en_nc_orderly | 戰鬥點引用具名敵人自己的 id |
| QUESTS fc_nightingale 點 2（原行 6407） | 敵人「照你的打法訓練出來的蕾絲」不是制式敵人的全名，暫以 en_lace_pink_steward（粉蕾絲・管家）代替 | foes：en_ng_lace_pink、en_lace_pink_steward、en_nm_fc_nightingale_trained | 戰鬥點引用具名敵人自己的 id |
| QUESTS fc_blackspring 點 3b（原行 6693） | 具名敵人「騎士長瑪德蓮」暫以它的 base（en_bs_knight_captain）代替；具名敵人還沒轉成 enemy 內容 | foes：en_nm_fc_blackspring_1、en_bs_chapel_guard | 戰鬥點引用具名敵人自己的 id |
| QUESTS cp_mugi 點 3（行 2234） | 整條線 hold：氣球熊、小一號的玩偶都沒有 `en_…` id（IMP-47 的 hold 清單） | foes：`en_nm_cp_mugi_1`（氣球熊）、`en_masc_peach` ×2（小一號的玩偶，別名，暫定） | 氣球熊轉成具名敵人；「小一號的玩偶」文件沒寫是哪一種，同一份文件 oth_balloon 點 3 的同型遭遇是熊 ×1、桃子 ×2，暫以桃子代替（問題 1） |

### C. pth_idol 5（簽約）與 5a（地下）拆成兩份委託

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| QUESTS pth_idol 點 5（簽約） | 引用 `pth_idol_c_bigstage`（一份，內容取「地下的」那一邊） | 引用 `pth_idol_c_bigstage_sign`（名稱「整座城聽得到（簽約）」）：區 sakuramachi、現實面 `map_venue`、對手勢力 kaleido、輿論對手 `pr_kaleido`、開場格 `wall`、戰敗事件取 `exposed`（萬華鏡）、直播目標 `goal_op_major`＋`goal_take_center`、遭遇只留「簽約的是…」 | 文件把兩邊的條件與對手並列寫在 5a 裡（「地下的…，簽約的…」）；5 只有一句「與 ⑤a 是同一件」。拆開後各取自己那一邊 |
| QUESTS pth_idol 點 5a（地下） | 同上（同一份） | 引用 `pth_idol_c_bigstage_under`（「整座城聽得到（地下）」）：區 oldport、現實面 `map_container_yard`、對手勢力 hizakura、輿論對手 `pr_hizakura`、開場格 `relay`、戰敗事件取 `lesson`（親衛隊）、直播目標 `goal_op_major`＋`goal_wind_up`、保留「地下的才有的」特攻姬封巷口分支 | 同上 |
| 兩份共用 | — | 議題 `tp_pth_idol_bigstage`、階段、連動、`on_record` 條件相同；各自的任務點條件（`pth_idol_signed`、`pth_idol_underground`）不變 | 文件這些寫成共通 |
| `pth_idol_c_bigstage` | 一份 | 不再存在（沒有別處引用；已 grep out/、docs/） | 被兩份取代 |

做法：`q_embed.variant_lines` 在轉委託之前把原文裡「地下的是…／簽約的用…／地下的另加…」另一邊的子句整段拿掉（括號內的標點不算），json 圍欄裡的「a（地下的）或 b（簽約的）」取自己那一個；對手勢力與戰敗事件類由 `EMBED_VARIANTS` 指定（文件兩句並列，讀不出單一值）。

### D. 文件

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| ENEMY_ROSTER 七「中間人、夥伴與奪的線」玩偶熊「氣球熊」 | base 欄：自寫（`mascot`） | `en_masc_bear`（吉祥物；武器與站位沿用熊，招牌行動與 AI 另寫） | 轉換器讀不出 base；熊是同一型的吉祥物（II 級精英、掃描 ？？？、帶走），QUESTS 說的「生命照 II 級精英、沒有感載、招牌行動給你一顆與擁抱」都能用 base＋差異寫出來。QUESTS 那邊還寫「整筆自寫」，要 DOC-Q6 對齊（問題 2） |

## 要總指揮決定的

1. **「小一號的玩偶 ×2」是哪一種敵人**（QUESTS cp_mugi 點 3，行 2234）。背景：文件只寫這個名字，沒有 id；之前整條線因此 hold。選項：A 暫以桃子（`en_masc_peach`）代替（現況，依 oth_balloon 點 3 的「熊 ×1、桃子 ×2」）；B 請 DOC-Q6 在文件裡寫明 id（桃子，或另寫一種小玩偶）。建議 B，A 先頂著；QUESTS 這一輪由 DOC-Q6 改，所以我沒碰。
2. **氣球熊的寫法對不齊**：QUESTS cp_mugi 的具名敵人段寫「`kind: mascot`，整筆自寫」，ENEMY_ROSTER 我已改成 base `en_masc_bear`。選項：A 以 ROSTER 為準，請 DOC-Q6 把 QUESTS 改成 `base: en_masc_bear`（建議）；B 要整筆自寫的話，我得替武器、站位、感載、掃描規則另寫一整套，那是「補沒寫的東西」，不建議。
3. **「自訂」戰敗沒有對應的戰敗事件**：柊（家政課第二席，pth_gunner 7a）「收刀、留名片」、赤鳶「醒在燈塔下的泥灘」、考核三位（椿、蘇凝、玖月）、織女的預設兩位（織姬、奏）共 7 筆。現在不寫 `defeat`、沿用 base 的（例如柊沿用 `tuning`，和文件「不走 tuning」相反；任務點的戰鬥自己也沒寫 `defeat`）。選項：A 現況（暫定）；B 開單補幾筆戰敗事件（考核醒在客房／休息室、收刀、泥灘；織女的預設查 DEFEAT_EVENTS 是否已有），再回頭填；C 這幾筆 `defeat: none`（語意是「不打敗人」，不對）。建議 B，另開單。
4. **招牌行動還是敘述**：79 筆裡 59 筆的 `signature` 是 `{name,text}`，沒有轉成 ability（enemy 標記的技能）。背景：IMP-2 以來制式敵人也是同樣寫法，「平衡在另一個工作階段做」。選項：A 維持（建議，平衡時一起轉）；B 現在開單把具名與制式的招牌行動一起轉成 ability。
5. **名單沒有細節的 15 位**：rg 線 10 位（灰爪、柊、葛蘿莉亞中士、鐵蘭、莉莉絲、凌霄、朝霧、黑鐵・薇拉、鐵門・葛瑞絲、註解的守門人、霜）、傳奇 5 位、隊長 3 位：QUESTS 與名單只寫 base、等級、位階與戰敗事件，樣子、招牌行動、AI 都沿用 base（暫定）。選項：A 維持，之後由玩家的 AI 或潤色補；B 請 DOC 補寫。建議 A（符合「不補沒寫的」）。
6. **雜兵 base 升成精英或首領**（登記簿、館方的濾鏡、六指琴、朝霧、柏木、封網令降級…，ROSTER 七有說明「數值照 1.5 節那一格重算」）：我只改 `rank` 與 `grades`，`mods`、`sync`、層數沿用 base；內海的首領要不要換同步檔位、補 RAM 與層數，設計書沒寫具體數字。建議留給平衡。
7. **傳奇人物的隨從**（黑爾帶一台武裝無人機、宵帶兩隻鏡盾程式、諾瓦的守衛程式換成野生蕾絲、嵐的機甲狀態）：名單寫在 base 欄的括號裡，沒轉成 `attached`／`mech`。這幾位沒有必經的任務點，建議等 NPCS 10 的「打起來」那一行接進來時再做。
8. **非本單的紅燈**（逐條）：
   - `build_all.py` 的 `lore_build.py` 退出碼 1：`NPCS:158：揭露文字的出處對不到`。NPCS.md 的行號被別張單（DOC-Q6／IMP-51 的 NPCS 第 12 節）動過；`lore_reref.py` 可修。總包照用 out/ 裡舊的 lore_entry，不影響我的內容。
   - 單元測試紅燈 14 個（失敗 10、錯誤 4），皆在 `test_imp33`（rogue_ai 41 對 42、NPCS 行號）、`test_imp51`／`test_lore_build`（NPCS 行號，lore_build 同一個原因）、`test_world`（npc 128 對 146、runner 23 對 24，DOC-Q6 補的 NPCS 第 12 節）、`test_data2`（ITEMS 正在被改）。沒有一個和 enemy、quest 的戰鬥點、pth_idol 有關。
   - 兩份 check-pack 的中途錯誤：開工時 cp_shiori 的 `nodes[11].success` 缺（DOC-Q6／ITEMS 改到一半），之後的重跑已經是 0 錯。

## 驗證

- `python3 tools/import/build_all.py`：成功（lore_build 如上，其餘全 ok）。
- `cd engine && npm run check-pack -- packs/base/pack.json`：0 錯誤；我的 enemy 79 筆、commission 2 份、quest 戰鬥點沒有任何錯誤或警告。
- `cd tools/import && python3 -m unittest tests.test_imp50`：35 個全綠（解析、具名敵人的內容、戰鬥點引用、5／5a 兩份委託、STEPS 順序）。
- `python3 tools/docs/check.py`：0 個問題。

## 總指揮審定（2026-12-06）

- 收下。具名敵人 79 筆進包，enemy 從 246 增加到 325；任務戰鬥點裡用基礎敵人頂替的從 22 處降到 1 處；pth_idol 拆成兩份委託；cp_mugi 進包。
- Q1：選 B。QUESTS 的 cp_mugi 要寫明「小一號的玩偶」是哪一種，交 FIX-Q7。在那之前，A 先頂著。
- Q2：選 A。QUESTS 的氣球熊改寫成 `base: en_masc_bear`，交 FIX-Q7。
- Q3：選 B。補「自訂」戰敗會用到的幾筆戰敗事件（7 位），開 DOC-DF10，事件補好後回頭填 defeat。
- Q4～Q8：照建議維持，都列進近似或留給平衡。
