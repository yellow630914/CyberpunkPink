# 0s 重驗 0dy（變更晶片的名字、手機切回紀錄停在最新）與 0dv（代號中文名、委託連動名字、結局報酬）

2026-12-10。明細：`0dy-auto.md`（`tests/real-ai/verify-0dy.test.ts`：引擎段造情境、Playwright 真介面段）；截圖 `dev/reports/0s-shots/0dy/`。AI 關著（晶片與捲動不靠 AI）。

## 0dy

做法（標明的繞過）：引擎裡蜂巢開局在家，把鄰居事件 `hm_nb_noodles` 排進延後佇列（`test.verify_queue`）→ 事件開了，臨時生成的人 `tmp_1_a`＝姚家駿 → 選「收下道謝」→ 事件關掉後 `tmp_1_a` 已不在 `state.actors`（離場）→ 再睡覺、出門回家幾次讓紀錄有 25 則 → 存檔。介面裡建一局、按快速存檔拿到介面那一半，把引擎那一半換成上面的存檔，重新整理後從標題畫面「繼續」讀進來。

| 重驗點 | 結論 | 摘錄 |
|---|---|---|
| 晶片寫名字（人已離場） | ✔ | 引擎自己的 `changes.describe` 仍是「親密度（tmp_1_a） +1」（工單寫的限制，引擎沒改）；介面晶片「親密度（姚家駿） +1」，整個畫面沒有 `tmp_`（`1400-chip.png`） |
| 讀檔再看仍是名字 | ✔ | 從標題畫面讀進來一次、再按狀態列快速讀檔一次，都是「親密度（姚家駿） +1」，主控台錯誤 0 |
| 手機 390、預設「新的在最上面」：地圖分頁捲一段再切回紀錄 | ✔ | 捲動容器是 `div.main`（不是整頁）；地圖分頁捲到 119 → 切回紀錄最新一則 top 74（看得到） |
| 「新的在最下面」 | ✔ | 切回紀錄最新一則 top 677／畫面高 844（在最下） |
| 往回翻到最舊那頭，切到別的分頁再切回 → 帶到最新 | ✔（兩種方向） | newTop：翻完最新一則 top −2541（看不到）→ 切回 top 74；newBottom：翻完 top 3102 → 切回 677 |
| 桌機切換無影響 | 沒特別驗 | 桌機沒有分頁列；桌機截圖正常 |

截圖：`1400-chip.png`、`390-newTop-*.png`、`390-newBottom-*.png`（map-scrolled、back-to-log、after-reading-old）。

### 順帶發現

- `hm_nb_noodles` 的文字寫「對門的大嬸」「她」，cast 是 `{ role: a, gen: {} }` 沒指定性別，這一局生成的是「姚家駿」（男性的名字），晶片與摘要寫「親密度（姚家駿）」。是資料問題（cast 的 gen 沒帶性別／年齡印象），不是 0dy。重現：種子 20262000、蜂巢建議配置，叫出這件事件。
- 「主角的單位」這個名字出現在紀錄的地點列與睡覺的結果句（見 0eb.md 順帶發現）。

## 0dv

照工單「驗證」：看正式包（`engine/packs/base/pack.json`，已由 0e2 A 重建，含 0dv）。

| 點 | 結論 | 摘錄 |
|---|---|---|
| ① 10 個代號的中文名回到詞條句子 | ✔ | 10 筆 `commission_modifier` 的 text 都換成名字、沒有代號：on_alert「保全的預設打法從「制伏打法」換成「致命打法」（企業）」、netvigil_sweep「定位改走「鎖橋」（貞網局）」、suppress_nearby「有「鎮溺隊被拖住」時改成第 4 回合…走「隔離」」、family_home「直接拿到「逼到死角」」、pink_nest 扣線、kaleido_interested 佔下萬華鏡、captive_weak 掌握他的狀況、police_sweep 市警拘留 |
| ② 委託連動補名字 | ✔ | 170 個連動，名字等於 id 的 0 個（改前 30）；例 cp_akari_c_solo：venue_held 佔住轉播站、song_finished 唱完了；fx_viv_c_master：tape_located 找到母帶、master_tape 母帶到手、master_copy 備份到手 |
| ④ 兩句結局報酬 | ✔ | fc_nectar：「報酬是一件 III 級的蜜腺原型生體件（玩家選部位）：獨特生體件「流形・花（原型）」（III 級）與藥「白袍 零號」×3（III 級）；蜜腺握著你的病歷，之後敗給蜜腺時，戰敗事件「實驗室」多調一項橋參數」；rg_headmaid：「女僕長之後在你的港灣房間打理一切；報酬是調校的原型「忠犬・Homemaker」」 |
| 轉換器測試 | ✔ | `test_0dv`、`test_0dm` 25 條：不給包時 5 條跳過（`tools/import/out/` 沒有 all.pack.json）；設 `CPP_0DV_PACK`／`CPP_0DM_PACK` 指到正式包 25 條全過 |
| ③ 不加 design_note | 照工單（沒做）| — |

沒驗：連動名字在介面上（委託畫面）的樣子。
