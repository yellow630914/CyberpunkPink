# 0h7：事件文字寫死的他／她

- 狀態：做完（2026-12-11），待總指揮驗收；不 commit、不 stash。主工作區的 `engine/packs/base/pack.json` 已重建（`python3 -I tools/import/build_all.py`）。
- 來源：`dev/待修清單.md` 0h7（0h1 回報：選項已改「對方」，開場文字另開）。
- 規格：[EVENTS](../../docs/systems/EVENTS.md) 2.1 節「文字裡的代號與人稱」（這張單新寫）；沿用 [NPC_SYSTEM](../../docs/systems/NPC_SYSTEM.md) 外貌文字的 `{他}` 寫法與性別對照。
- 最高準則：沒有新增任何審核；改的只是內建事件資料的人稱與引擎的代號換字。

## 原來的樣子

事件 `cast` 是生成的人而沒寫 `gender`（性別每次照內容篩選與版本抽），開場 `text` 卻寫死「他」或「她」：性別抽到另一邊就和文字不一致。
0h1 已把選項改成「對方」，0h2 之後開場文字還剩：事件（不含戰敗事件）`cast` 只有一位生成角色的 175 件、`cast` 有好幾位的 19 件、戰敗事件 34 件。
另外順手查到：`event.open` 報告的摘要與時間軸是**模板原字**（`$a` 沒換、沒有人稱代換），AI 的 `event_open` 讀的就是這份；只有 `eventView` 換了 `$a`。

## 做法（最小的一種）

規格裡本來就有慣例可循：`$a`～`$d` 換成名字（導演的 `fillNames`），外貌文字的 `{他}` 照性別換他／她。照這兩個做：

1. **文字寫法**：`{他}`（寫 `{她}` 一樣）是 `$a` 的人稱，`{b.他}` 是 `$b` 的。
2. **引擎**（`engine/src/features/director/`，只改 L6 director，核心沒動）：
   - `seams.ts`：`fillPronouns(text, names)` 換 `{他}`、`{b.他}`，`names[`${role}.他`]` 沒有就換「對方」（性別不明）；`fillNames` 換完 `$a` 接著換人稱，所以事件正文、選項、鎖定原因、通知、接縫的句子都吃得到；`fillPronounsIn` 把整份效果往下找一遍（記憶、傳聞這類效果的 `text`）。性別對照 `PRONOUN_OF_GENDER`（女性、TS、扶他 = 她，男性、男娘 = 他，和 npcs 的 `looks.pronoun` 預設同一張；director 不能 import npcs，所以放一份）。
   - `run.ts`：`namesOf` 照登場角色實際的 `Actor.gender` 放 `names['a.他']`…；`chooseOption` 的 `prep` 對非接縫效果加 `fillPronounsIn`；`startEvent` 的 `event.open` 報告改成換好名字與人稱的字（登場的人在那批變更套上去後才查得到，所以用 `stateAfter` 的副本查）。
3. **資料**（`tools/import/player_text.py` 的 `_event_pronoun_text_pass`，接在 0h1 的選項那一步後面）：
   - 範圍：事件（不含戰敗事件）、`cast` 只有一位而且是 `gen` 沒寫 `gender`、不是 `rogue_ai`、文字裡沒有「他們／她們」。
   - 單數他／她（排除「其他」「吉他」「他人」等）→ `{他}`（登場角色代號不是 a 時 `{b.他}`），涵蓋 `text`（含各版本、各段）與結果效果的 `text`；事件名 `name` 改「對方」（名字在不知道是誰時就顯示，不放代號）。
   - 文字寫了明確性別的名詞（女人、阿姨、老太太、男人、男娘、女主人……）的 30 件，不換代號、改把 `gen.gender` 釘成那個性別（`_EVENT_GENDER_PIN`：female 26、male 2、femboy 2；原本的他／她本來就對）。這是為了「文字和角色性別一致」：文字說「女人」、生出男人，換了人稱也沒用。
   - 文字裡指別人的他／她原樣留著（`_PRONOUN_KEEP`：走失的老人、瑪姬）；整件分不清的不動（`_PRONOUN_SKIP`：車主與卡車司機、男人女人吵架、琥珀）。
   - 重跑不變（已經是 `{他}` 的不再換）。

結果：141 件改用 `{他}`（297 處 `{他}`、1 處 `{b.他}`）、30 件釘性別、事件名 11 處改「對方」；轉出的報告在 `tools/import/out/player_text.devnotes.json`。

## 沒做（要總指揮決定）

| 項目 | 件數 | 為什麼沒做 |
|---|---|---|
| `cast` 有好幾位的事件 | 19 件（`ev_ad_venue_ruri_exec`、`ev_ad_venue_overload_vip`、`ev_ad_venue_studio_costar`、`ev_ad_downed_lantern`、`ev_ad_drug_nectar_trial`、`ev_ad_out_remote_vibe`、`ev_ad_bond_rival_suitor`、`ev_ad_am_bachelorette_guest`、`ev_st_42_chapel_morning`、`ev_st_glass_mirror_hall`、`cm_rs_cellmate`、`cm_ho_plus_one`、`cm_venue_club_vip`、`wk_pod_s3_deep`、`wk_studio_s2_partner`、`wk_studio_s3_blacktape`、`wk_forge_s2_loser`、`wk_cheer_s3_victory`、`wk_motel_s3_longstay`，其中 wk_ 四件另有雇主 `trigger`） | 單數他／她各指哪一位，轉換器看不出來（要逐件讀文字決定 `{他}` 還是 `{b.他}`）；機制已經支援，只差資料。建議逐件補，或派 cpp-data 逐件人工對 |
| 戰敗事件 | 34 件 | 每個版本（default、masc、yuri）的人物不同，同一個代號在不同版本是不同的人；人稱要逐版本人工看。機制同上，只差資料 |
| 文字有「他們／她們」的單人事件 | 2 件（`ev_ad_cap_retaliation`、`nt_wreck_scavengers`） | 一群人裡夾一個單數，轉換器不猜 |
| 其他整件分不清的 | 3 件（見 `_PRONOUN_SKIP`） | 同上 |
| 任務（quest）文字的人稱 | 未查 | 任務文字走 `quest/roles.ts` 自己的換字；不在 0h7 範圍 |

## 新不變式（3081、3082）

- 事件文字的 `{他}` 照登場角色實際的性別換成他或她（女性、TS、扶他 = 她；男性、男娘 = 他），沒有性別或代號對不上換「對方」；eventView、`event.open` 的報告（AI 的 `event_open` 讀它）與結果效果的 `text` 都換好，不會把花括號或 `$a` 留給玩家或 AI。（`engine/tests/features/0h7-event-pronouns.test.ts`）
- 正式包裡用了 `{他}` 的事件都是單一生成角色、沒寫 `gender`；事件名沒有代號。（同上；`tools/import/tests/test_0h7.py`）

## 測試與驗證

- `python3 -I tools/import/build_all.py` 重建；`python3 -I -m unittest discover -s tools/import/tests`：1203 個全綠（含新的 `test_0h7.py` 11 個）。
- 引擎（`NODE_OPTIONS=--max-old-space-size=3072`）：`tests/features/0h7-event-pronouns.test.ts` 10 個；M2-director、M2-event-run、M6-director-seams、M6-director.whitebox、M7-event-effects、M7-tuning-engine、M7-ai-wiring-a、0e4、0g0、0ch、M7-small-15、0gz-kit、0g4、`tests/data/0h-content-fixes`、`tests/smoke/invariants-doc`、`npm run layers` 全綠；`npx tsc --noEmit` 0 錯；`check-pack`（base）0 錯誤、1045 警告（同修前）。
- `python3 tools/docs/check.py`：0 個問題。

## 給測試 session 的重驗步驟

1. 新遊戲、AI 關。街頭走一陣子，遇到「性別不定的路人」類事件（例：四十二番街居酒屋的客人、櫻町的洗衣房）：正文裡的人稱和畫面上那個人的性別一致；不出現花括號。
2. 同一件事用不同主角性別（版本不同）各開幾次，人稱跟著登場角色變（男的「他」、女的「她」）。
3. AI 開：事件開頭那一段（`event_open`）請求的 `<report>` 裡不再有 `$a`、`{他}`，是名字與他／她。
4. 文字寫「女人／阿姨／老太太」的事件（例：無料案內所的星探、賣魚丸的阿姨）：登場的一定是女性；寫「男人」的（選手休息室換藥）一定是男性。
