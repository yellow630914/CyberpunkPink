# 0hu 事件觸發與店的內容（舊 0fm、0fg W5／W7、0fd 資料三項）

## 做了什麼

| 項目 | 做法 | 結果 |
|---|---|---|
| 0fm 下藥三件 | `tools/import/dict/events.json` 的 `where_extra` 補 `facility: club_bar`（設計書 ADULT_EVENTS 五、藥寫「夜店、酒吧、居酒屋」；SITES 第 16 節把這三種都歸 `club_bar`）。觸發點 `enter_facility` 的 where 本來就帶 `facility`（設施種類 id），不用改引擎 | 洗錢攤、超商、旅館等進去不再抽到；`ev_ad_drug_spiked`、`_point`、`_honey` 的 `where` 是 `{ facility: club_bar }` |
| 0fm chain 沒開成那一句 | `engine/src/features/director/run.ts`：選項收尾時不再把那一句併進 `lines`（摘要與正文）；只留在 timeline 的 `event.chain_skip`（開發紀錄）。單獨一份的 `event.chain_skip` 報告（`chainSkipDraft`）拿掉 `narration.results`。UI：`LogView.vue` 與 `EventBody.vue` 不再畫 `skips`；`LOG_HIDDEN_ACTIONS` 加 `event.chain_skip`（單獨那份報告不進日誌，封存也同一份名單） | 玩家日誌與結果卡沒有「（…沒有發生：…）」；`logEntryOf().skips` 資料照舊在，給開發頁用 |
| 0fg W5 | `tools/import/dict/shop_places.json` 新增 `extras`、`world_trade.py` 讀它：「糰糧與二手衣攤」（`s_hive_atrium_f3`）在基本款後多放三件現有的 I 級街頭日常服（`wear_alley_hoodie`、`wear_alley_cargo_pants`、`wear_alley_canvas_high_tops`）。沒有新增物品、沒改店名 | 二手衣攤有衣服 |
| 0fg W7 | 查證：貨櫃城雜貨（`s_oldport_container_city_f5`）進店本來就有無名店員（櫃台 `npcs:clerk:...`，赤鳶在時她是客人）。沒有改資料，只補測試鎖住 | 見測試 B |
| 0fd 地下層住處名 | 出身 `home` 與生命軌跡 `lp_sex_few` 的「月台市的鋪位」改成「月台市的防空室」（住處 `rs_under_bunker` 的名字）。改了來源：`engine/data/rules/origins.json`、`docs/systems/CHARACTER.md`（235、326 註記、345）、`docs/content/LIFEPATH.md:177`、`docs/content/QUESTS.md:453`。整包已無「月台市的鋪位」 | 一致 |
| 0fd 沒有橋時「橋出過事」 | 引擎最小改動：生命軌跡條目多一個選填欄位 `needs_bridge: true`（`features/creation/lifepath.ts`：`lifepathTables`、`lifepathRoll` 不列，`lifepathProblems` 擋）；草稿 `bridge === null`（第 6 步明寫沒有橋）才算，還沒選橋照列。資料：`tools/import/lifepath.py` 的 `NEEDS_BRIDGE = {lp_inc_bridge}`；欄位表 `engine/data/schemas/lifepath_entry.json` 補欄位 | 沒有橋時不列、不能選 |

## 改了哪些檔

- 資料與匯入：`tools/import/dict/events.json`、`tools/import/dict/shop_places.json`、`tools/import/world_trade.py`、`tools/import/lifepath.py`、`engine/data/rules/origins.json`、`engine/data/schemas/lifepath_entry.json`、`engine/packs/base/pack.json`（重建）。
- 設計書文字：`docs/systems/CHARACTER.md`、`docs/content/LIFEPATH.md`、`docs/content/QUESTS.md`（只改地下層住處名）。
- 引擎：`engine/src/features/director/run.ts`、`engine/src/features/creation/lifepath.ts`。
- UI（沒碰 `stores/engine.ts`）：`ui/src/components/LogView.vue`、`ui/src/components/EventBody.vue`、`ui/src/lib/engineView.ts`。
- 測試：新增 `engine/tests/features/0hu-events-shops.test.ts`（不變式 3095：A 下藥三件 where、B 貨櫃城雜貨有店員、C 二手衣攤有衣服、D 住處名一致、E 橋出過事要有橋）；改 `engine/tests/features/M7-engine-I.test.ts`（chain_skip 那句不進摘要與正文）、`ui/tests/engineI/UI-ENGINE-I-1.test.ts`（結果卡與日誌不畫，`LOG_HIDDEN_ACTIONS` 含 `event.chain_skip`）。

## 驗證

- `python3 -I tools/import/quests.py && build_all.py` 重建；`python3 -I -m unittest discover -s tools/import/tests`：1207 個全過。
- `python3 tools/docs/check.py`：0 個問題；`check-pack --mode base packs/base/pack.json` 沒有錯。
- engine `tsc --noEmit`、ui `vue-tsc --noEmit` 沒有錯。
- vitest：0hu 新測 10 個、0ad／0am／0fa／M4-creation-lifepath、M7-small-5、M7-engine-I（共 161 + 81）、UI-ENGINE-I-1（9）全過。

## 給測試 session 的重驗

1. 晚上（黃金時段、深夜）進洗錢攤、超商、旅館、食堂多次：不該再跳「第二杯喝到一半」；進夜店或酒吧（過載、彈殼、居酒屋等 `club_bar`）才可能抽到（權重 4、5 天間隔）。
2. 下藥事件選項 1／2 成功或失敗接 `_point`／`_honey`：能開；故意讓接續條件不成立的事件（任一 chain 條件不成立），日誌與結果卡都沒有「（…沒有發生：…）」。
3. 天井市場的糰糧與二手衣攤看貨：有巷口連帽T、工裝褲、帆布高筒鞋。
4. 貨櫃城雜貨（白天與下午）進店：櫃台是「店員」。
5. 建角選地下層：出身卡的住處、開局住處、生命軌跡性經歷「很少」都寫防空室；第 6 步選「沒有橋」之後回第 5 步，「橋出過事」不在那件事表；已經選了「橋出過事」再改成沒有橋，送出時會被擋（提示要有橋）。

## 沒做的與原因（要使用者決定）

1. **櫻町水手服照性別（0fd）沒做。** `kit_free` 沒有性別欄位，引擎要加一個「依性別給」的機制（`features/gear/creation.ts` 的 `kitOf`、`deck/creation.ts`、出身卡 `originCard.ts` 顯示），而且要決定各性別給哪一件：正式包 I 級的水手服上衣只有 `wear_otokonoko_sailor_top`（男娘剪裁），女性剪裁的 `wear_sakuramachi_sailor_top` 是 II 級、價 860，CHARACTER 2.2 節寫日常服裝全是 I 級；另外 ITEMS 寫「誰都可以穿任何剪裁，剪裁只給 NPC 的穿搭與產圖用」，所以也可能只是不用改。建議方案：`kit_free` 項目加選填 `gender: [...]`，女性、跨女、扶他給 `wear_sakuramachi_sailor_top`，男性與男娘給現在這件；要使用者先定「II 級那件算不算白給」。
2. **魚市（0fg W5）沒改。** 正式包沒有任何魚類或海鮮物品（食物只有糰糧、麵、桃子屋便當、汽水、啤酒、咖啡），魚市要賣魚得新增物品（設計書沒寫，我不補）。選項：(a) 新增一兩樣魚類食物（要使用者同意與給名稱價錢）；(b) 改店名成中性的（例：碼頭攤），但 SITES、NPCS 的行程都寫「魚市」。
3. **同一批其他 `enter_facility` 事件沒有設施條件**（如 `ev_ad_venue_*` 系列、`ev_ad_drug_nectar_trial` 等），不在本單範圍；設計書「在哪、條件」有寫括號的設施（過載的舞池等）轉換器都沒轉成 where。建議開一單盤點（轉換器可以統一照括號補，或逐件 where_extra）。
4. 建角步驟順序：第 5 步生命軌跡在第 6 步橋之前，所以「沒有橋就不列」只在回頭重選時生效；先選了又改成沒有橋的，靠送出時的驗證擋下。若要選橋時自動清掉，要動 UI 的草稿流程（`stores/engine.ts` 一次一單，沒碰）。
