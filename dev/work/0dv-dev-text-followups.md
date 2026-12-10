# 0dv：0dm 的後續（代號補中文名、委託連動補名字、兩處結局報酬改寫）

- 交給：cpp-data（2026-12-10）。來源：待修清單 0dv 列、dev/work/0dm-dev-text-cleanup.md「沒清掉、要設計書補的」、docs/log/DECISIONS.md 0dv 一筆（使用者 2026-12-10 裁決「都照建議」）。
- 最高準則：只改我們自己內建的資料與轉換器；不碰玩家匯入的世界包與其處理。
- 不變式：2930　委託詞條與結局報酬的句子裡的代號換成設計書補的中文名；委託副本的連動 `name` 不是 id。測試：`tools/import/tests/test_0dv.py`。
- **沒有覆寫** `engine/packs/base/pack.json` 與 `tools/import/out/`；建置在 scratchpad 驗證，正式重建由總指揮做。沒動 engine/src。

## 做了什麼

### ① 設計書補代號的中文名

- 在 `docs/content/COMMISSION_TEMPLATES.md` **檔尾新增一節**「附：資料裡出現的代號的中文名（0dv）」（一張表：代號｜中文名｜出處）。加在檔尾，原有的行號不動（世界書與 dict 的行號引用不受影響）。
- 轉換器 `tools/import/dev_text.py`：`name_map()` 多讀這一節（`_explicit_names()`，標題含「代號的中文名」的那一節、表的第一欄是反引號代號），**優先於別的表**。原因：自動配對在代號同時夾在不相干的欄旁邊時會放棄（例：`pinned` 在 ENEMY_ROSTER 的表裡貼著「內海」，兩個名字對不上就一個都不取；`lethal`／`capture` 在 ENEMIES 6 節以外的表貼著勢力的玩法欄）。
- 名字（都是我們擬的簡短說法；依據在表的「出處」欄；這類原文沒寫的名字照專案規則交給玩家的 AI 潤色）：

| 代號 | 中文名 | 依據 |
|---|---|---|
| `lethal` | 致命打法 | ENEMIES 4.1 節：`lethal` 看生命 |
| `capture` | 制伏打法 | 同上：`capture` 看感載並且優先制伏 |
| `cornered` | 逼到死角 | QUESTS 溺感線連動一覽（代勞：不必探索；他被逼到無處可去） |
| `suppress_delayed` | 鎮溺隊被拖住 | QUESTS 溺感線：輿論大勝給，鎮溺隊晚到或不出現 |
| `goal_take_center` | 佔下萬華鏡 | COMMISSION_TEMPLATES「萬華鏡也想要這條新聞」詞條：結束時佔著萬華鏡那一格 |
| `bridge_lock` | 鎖橋 | ENEMIES 6 節本來就叫鎖橋（ENEMY_ROSTER 的表夾住才配不上） |
| `pinned` | 扣線 | ENEMIES 6 節 |
| `police` | 市警拘留 | ENEMIES 6 節 |
| `quarantine` | 隔離 | ENEMIES 6 節（0dm 回報一併列出；表上本來就有名） |
| `captive_status` | 掌握他的狀況 | COMMISSION_TEMPLATES 救援類型的連動表（0dm 回報一併列出；表縮排在條列裡，自動讀不到） |

  工單與 0dv 列只點名 8 個；`quarantine`、`captive_status` 是 0dm 工單「要設計書補」第 1 點同一批、做法完全一樣，一併補（要拿掉就刪那兩列，句子會回到被搬走的狀態）。
- 效果：11 句詞條句子回到玩家文字（`commission_modifier`：`captive_weak`、`crowded`、`family_home`、`kaleido_interested`、`netvigil_sweep`、`on_alert`、`pink_nest`、`reporter_on_site`、`suppress_nearby` 共 9 筆；例：「敵方也不用「致命打法」」「保全的預設打法從「制伏打法」換成「致命打法」（企業）」「網內戰敗走「扣線」」）。`police_sweep` 本來就有名，沒變。
- 句子讀起來是否順（例：「直接拿到「逼到死角」」）屬於內容潤色，交給玩家的 AI；名字想換直接改那一節的表，不用動程式。

### ② 30 個委託連動補名字

- 缺名字的是委託副本「連動一覽」裡只有 id 的 28 個代號、30 筆（`commission.links.<id>.name` 等於 id）。`docs/content/QUESTS.md` 各條「連動一覽」原地改行（**行數不變**，只在代號前面加「中文名｜」）：`` `venue_held`（→ … `` 變成 `` 佔住轉播站｜`venue_held`（→ … ``。改的行：734、1176、1319、1493、1824、1992、2501、2696、2785、5723、6034、6287、6379、6714、7103（共 15 行；`song_finished` 在 1319、2696 兩處，名字相同）。
- 轉換器 `tools/import/lib/q_embed.py`：新增 `_link_name(lid, blob)` 讀「名｜`id`」；`_link_def` 在文件只有這一處寫連動時用它。型別的讀法（「（代勞／減壓／開路」）沒動，所以「名｜」放在代號前面不影響型別。
- 名字（我們擬的）：`venue_held` 佔住轉播站、`song_finished` 唱完了、`tag_cleared` 標記清掉、`trace_cut` 切斷追蹤、`trace_log` 追蹤紀錄、`eye_located` 找到那隻眼、`photo_whole` 照片完整、`share_throttled` 分享被壓住、`vouched` 有人作保、`relay_tapped` 接上中繼、`uplink_trail` 上行軌跡、`spirit_shielded` 護住槍靈、`ledger_signed` 帳本簽了、`old_port` 舊港的路、`doors_braced` 門頂住了、`cams_watch` 盯住監視器、`fire_out` 火滅了、`corridor_held` 守住走廊、`tape_located` 找到母帶、`master_tape` 母帶到手、`master_copy` 備份到手、`crow_weld` 老鴉的焊點、`throttle_found` 找到限流、`bots_cleared` 清掉機器人、`raid_plan` 突襲計畫、`beacon_down` 信標拆掉、`fortified` 加固、`deep_capsule` 深層膠囊。
- 結果：scratchpad 建置裡 `commission.links` 名字等於 id 的是 0 筆（改前 30 筆）。UI 那邊「名字缺時不顯示代號」的退路（cpp-ui）這張沒碰；對內建包已用不上，但匯入的別人的包仍可能缺名，退路還是留著比較好（由總指揮決定要不要做）。
- **沒動型別**：這 30 筆裡約 10 筆文件寫的是「（→ 輿論：…」「（牌庫多一張…」「（沒有它，…）」，沒寫代勞／減壓／開路哪一種，轉換器一直是暫定 `ease`（同樣的告知還是在 notes 裡，只是不再說名字暫用 id）。這是規格缺的值，不是這張的範圍，列在「要總指揮／設計者決定」。

### ③ 其他種類不加 `design_note` 欄位

維持現狀，沒有做（使用者裁決）。搬走的字仍只在 `out/player_text.devnotes.json`。

### ④ 兩句結局報酬改寫通順

`docs/content/QUESTS.md` 原地改行（行數不變）：

- `fc_nectar` `end_whitecoat`（第 6504 行）。改前：…`；一件 III 級的蜜腺原型生體件（玩家選部位）。蜜腺握著你的病歷：之後敗給蜜腺時，`lab` 多調一項橋參數。報酬：獨特生體件「流形・花（原型）」（III 級）、藥「白袍 零號」×3（III 級）、歷練點 60。` 改後：…`。敘述：報酬是一件 III 級的蜜腺原型生體件（玩家選部位）：獨特生體件「流形・花（原型）」（III 級）與藥「白袍 零號」×3（III 級）；蜜腺握著你的病歷，之後敗給蜜腺時，戰敗事件「實驗室」多調一項橋參數。歷練點 60。`（`favor nectar +20` 與歷練點 60 的效果沒變；`lab` 在 ENEMIES 6 節叫「實驗室」。轉換器遇到「敘述：」開頭的一句會整句留成敘述，不再被「，」切開、也不再接成「，報酬：」。）玩家看到：「報酬是一件 III 級的蜜腺原型生體件（玩家選部位）：獨特生體件「流形・花（原型）」（III 級）與藥「白袍 零號」×3（III 級）；蜜腺握著你的病歷，之後敗給蜜腺時，戰敗事件「實驗室」多調一項橋參數」。
- `rg_headmaid` `end_master`（第 5465 行）。改前：`敘述：女僕長之後在你的港灣房間打理一切：旗標 `rg_headmaid_end_master` 留著；港灣長休的回復率沒有讀者（內海的港灣不是住處），只寫在正文；報酬是調校的原型「忠犬・Homemaker」…`。改後：旗標與回復率那一段收進括號：`敘述：女僕長之後在你的港灣房間打理一切（旗標 `rg_headmaid_end_master` 留著；港灣長休的回復率沒有讀者，內海的港灣不是住處，只寫在正文）；報酬是調校的原型「忠犬・Homemaker」（見下面的備註，不是物品）。` 玩家看到：「女僕長之後在你的港灣房間打理一切；報酬是調校的原型「忠犬・Homemaker」」（括號裡是開發內容，照 dev_text 規則拿掉，進 design_note）。

## 驗證

- scratchpad 完整建置（`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/b0`，整個 repo 複製過去、建置只在那裡）。和改前的 `all.pack.json` 比，只有這些筆不同：`commission` 16（連動名字）、`commission_modifier` 9、`quest` 18（16 條有連動一覽的線的 design_note、加 `fc_nectar`、`rg_headmaid` 的結局報酬）；種類與筆數沒變（61 種、5396 筆）。
- `check-pack`（`cd engine && npm run check-pack -- <scratchpad>/b0/tools/import/out/all.pack.json`）：規則包、基本世界都 `ok`，applied 5396，沒有 problems。
- scratchpad 裡 `cd tools/import && python3 -m unittest discover -s tests`：1095 個，全過（1 個 skipped 是既有的、1 個 expected failure 是 0e2 的預告）。
- 主工作區跑同一套：`test_0dv` 的 4 條掃描（讀 `out/all.pack.json`）會失敗，因為 `out/` 還是舊的，**重建後轉綠**（同 0dm 的情形）；主工作區另有幾個舊 `out/` 造成的失敗（`test_0r6`、`test_imp33`、`test_world` 等），都不是這張的，scratchpad 建置裡全過。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。
- 改了 `tools/import/tests/test_0dm.py` 一處：`test_clause_mode_keeps_rest_of_sentence` 原本拿 `lethal` 當「沒有名字的代號」，現在 `lethal` 有名字了，改用 `no_name_yet`（測的行為一樣）。

## 影響範圍

- 改的檔：`docs/content/QUESTS.md`（17 行，原地改，行數不變）、`docs/content/COMMISSION_TEMPLATES.md`（檔尾加一節，原有行號不動）、`tools/import/dev_text.py`、`tools/import/lib/q_embed.py`、`tools/import/tests/test_0dm.py`（一處）、新增 `tools/import/tests/test_0dv.py`。
- 世界書（NPCS、CULTURE、GANGS、DISTRICTS、CORPORATIONS、WORLD、LIFE、FACTIONS）與 `tools/import/dict` 的行號引用都沒動（QUESTS.md 沒增減行；COMMISSION_TEMPLATES.md 只在檔尾加行）。
- 與其他單的檔沒有交集（沒碰 `events.py`、`defeat.py`、`lib/ev_roles.py`、engine/src、ui/）。

## 要總指揮做的

1. 重建：`python3 -I tools/import/build_all.py`（重建 `out/` 與 `engine/packs/base/pack.json`），再跑 `tools/import/tests/test_0dv.py`、`test_0dm.py`（應全綠）。
2. 不變式編號：2930，編號後回填本檔與 `test_0dv.py` 頭。
3. 要設計者決定：上面那約 10 個沒寫種類的連動（`venue_held`、`song_finished`、`trace_log`、`vouched`、`master_tape`、`master_copy`、`throttle_found`、`bots_cleared` 等）是代勞／減壓／開路哪一種；現在是暫定 `ease`。
