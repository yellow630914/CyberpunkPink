# 0kq-XB：B 組（角色）——「說明寫了機制、實際沒生效」的處理

- 來源：0kq-B 盤點的 A（八棵樹技能 10 筆）、D（夜課延伸 7 筆）、E（體位與部位 3 筆）、F（出身 1 筆）、C 剩下的 10 個「深」欄、聚光燈殘留的 `pending`；使用者 2026-12-18「照建議做」，之後又要求：**單純刪效果的，改補一個現有能實現的替代效果**（只用引擎已有的鍵，不開新機制；強度和原句差不多，不比同階的技能強）。「深」欄做不到的刪掉（清成「—」）。
- 做的人：cpp-* 子代理。不提交；沒有改 `ui/src/stores/engine.ts`、引擎核心、別組的範圍（A 組的 ITEMS 與裝備、敵人低血招式、白箱）。
- 最高準則：不因審核處理玩家匯入的東西；這張沒有碰任何匯入處理。
- 做了什麼逐筆寫在 [0kq-B](0kq-B.md) 每一節的「已處理」。

## 一、替代效果一覽（原句 → 替代）

| 技能 | 原句 | 替代（實際的鍵與值） | 為什麼挑它 |
|---|---|---|---|
| 偽裝 | 表演 +2（戰鬥前滲透） | `meat.out.check` `{ tags: [infiltrate], value: 2 }`（不限基本功） | 引擎本來就有 `meat.out`；潛行走潛行、談話走交涉誘惑，限表演幾乎吃不到，所以只認標籤 |
| 入骨 | 現實：被識破難度 +4；內海：偽裝被看穿 +4 | `meat.out_mods` `[{ tags: [infiltrate], value: 4 }]`；內海那句刪（內海的潛行檢定也帶 `infiltrate`，已經一起加到） | `out_mods` 是現成的被動寫法 |
| 頂替 | 內海：閘門當你是管理員、免破解 | 追蹤度 −10 之外，buff `stand_in_admin`，到戰鬥結束 `trace_round` −1（每回合追蹤度再少 1） | 閘門免破解碰不到潛網探索；每回合少 1 追蹤度和「被當成管理員比較不被追」的意思最近，比靜默（姿態 −2）弱 |
| 說服蕾絲 | 戰鬥外成功開一道閘門 | 戰鬥內成功時另外 `net.trace` −5 | 說服成功是壓住一隻有人格的蕾絲，順便少一點追蹤度；數字取 5，比頂替的 −10 小（同樣的 `net.trace` 效果現成，主播的插播也用 −5） |
| 人面（戰後算錢） | 叫來的人戰後要付錢或欠人情 | 刪，不補 | 那是代價，不是效果 |
| 人面（日常） | 輔助面找人便宜一成、靠交情難度 −1 | `stats` `aux_roll` +1（輔助面的擲骰 +1） | 同一個意思：從名冊找人比較容易；掮客共鳴 5 是 +2，這裡取 1 不超過 |
| 黑市門路 | 違禁品稀有度 +1、洗錢抽成 −5% | `stats` `income_pct.black_market` +10（黑市賣東西的收入 +10%） | 黑市的店本來就讀這個衍生數值；洗錢功能不開，所以改成賣出的收入 |
| 派工網 | 每週多派一件、擲骰 +2 | `stats` `away_roll` +2；多派一件刪 | 派工的擲骰衍生數值現成 |
| 人脈 | 名冊 +2、每週欠人情 | `stats` `roster_cap` +2；欠人情刪 | 名冊容量衍生數值現成 |
| 超頻 | 義眼：下一擊降目標遮蔽一級 | 新戰鬥狀態 `boost_eye`（命中 +2，到下回合結束；攻擊後拿掉走既有的 `boost_` 規則） | 義肢、智慧槍已經是 +2；只多一筆資料 |
| 抱進懷裡（延伸） | 陪一個人消一層餘韻 | 日常；`stats` `decay_pct` +25 | 感載消退的衍生數值現成；份量 2 → 1.5 格（不再要花一個時段） |
| 對著鏡頭笑（延伸） | 輿論聲量 +2 | `daily.stat` `footage_quality` +1 | 錄影品質是日常能寫的十個之一 |
| 整夜開麥（延伸） | 直播亮點熱度 +1 | `daily.stat` `live_record_quality` +1 | 同上 |
| 只看這裡（延伸） | 預備：讀過的敵人誘惑感載 +1d6 | 被動；`meat.mods` `tease_bonus` 1d3 | 同媚態（姿態、2.5 格）的寫法，這個是被動所以不花行動點 |
| 今晚的客人（延伸） | 歡場風格工作那班 +15% | `stats` `income_pct.pleasure` +10 | 歡場工作本來就讀這個；不看穿著 |
| 要看好喔（延伸） | 輿論打出的數字 +3 | `daily.stat` `episode_bonus` +1 | 開頻道一集的檢定加值是日常能寫的十個之一 |
| 咬牙忍住（延伸）蠱惑半句 | 流竄 AI 蠱惑要你擲檢定時 +6 | **沒有替代**，只留勸降 | 蠱惑是戰鬥外導演事件的檢定，沒有可以掛的反應或衍生數值 |
| 交給你、一手一個 | 體位欄限制 | 體位欄改「任何」 | 本來就沒生效，放寬 |
| 冰涼的手 | 可接對方的義體部位 | 刪該部位項 | 義體部位沒有固定 id |
| 歡場、櫻町出身 | 扮相 1 級、風格標籤、豔名 | `tendency` `{ axes: { costume: 1 } }` 寫在 `engine/data/rules/origins.json`；`fame`（歡場 `kabuki42` 10、櫻町 `sakuramachi` 5）**只進正式包**：`tools/import/dict/origin_fame.json` 由 `legacy_copy.py` 補（見第四節） | 風格標籤那半**做不到**：`origin.tendency.tags` 只收 `tendency_tag`（27 個），沒有風格標籤 |
| 聚光燈 | `pending: true` 殘留 | 清掉 | 導流階已經有人提供 |

「深」欄 10 個：一手一個（連接契合 +2）、落款（用出時契合 +8）、纏身（連接對方 1d6）、多長一個（這一圈契合 +3）、都可以（這一圈契合 +12）補成小幅度加成；膝上、綁縛、69、靠牆、看我穿這樣清成「—」。

## 二、新不變式（3997～4003）

1. （不變式 3997）**偽裝與入骨的檢定加值只認 `infiltrate` 標籤、只在戰鬥外**：偽裝開著（姿態）時委託的潛行與交涉、街區的潛行、內海的潛行 +2；入骨裝著 +4；兩個疊起來 +6；關掉、沒裝、沒有 `infiltrate` 標籤、戰鬥中都是 0。測試：`engine/tests/features/0kq-XB-skills.test.ts`。
2. （不變式 3998）**派工網、人脈、人面、黑市門路的效果是衍生數值**：`away_roll` +2、`roster_cap` +2、`aux_roll` +1、`income_pct.black_market` +10，沒裝都是 0。同上。
3. （不變式 3999）**頂替、說服蕾絲、超頻（義眼）的替代效果**：頂替用出後追蹤度 −10 且之後每輪少 1 點；說服蕾絲成功追蹤度 −5、失敗不變；義眼超頻命中 +2、打出一擊後拿掉。同上。
4. （不變式 4000）**八棵樹的技能與夜課的文件、正式包裡沒有「（未生效）」；聚光燈的內海欄沒有 `pending`**。同上與 `engine/tests/features/0kq-XB-origin-night.test.ts`。
5. （不變式 4001）**歡場出身開局扮相 1 級、四十二番街豔名 10；櫻町扮相 1 級、櫻町豔名 5；其他出身都沒有**。測試：`engine/tests/features/0kq-XB-origin-night.test.ts`。
6. （不變式 4002）**夜課延伸十列都有 `outside`，六列替代效果真的生效**（裝進橋才算）：`decay_pct` +25、`footage_quality` +1、`live_record_quality` +1、`income_pct.pleasure` +10、`episode_bonus` +1、誘惑攻擊傷害 +1d3。同上。
7. （不變式 4003）**夜課「深」欄**：一手一個、落款、纏身、多長一個、都可以有 `deep`（數字見上），膝上、綁縛、69、靠牆、看我穿這樣那一格是「—」且沒有 `deep`。同上。

## 三、改了哪些測試（原本寫死舊的文字或數量）

- `engine/tests/data/M7-skill-net-data.test.ts`、`engine/tests/features/0km-AP.test.ts`、`engine/tests/features/0km-W15.test.ts`：聚光燈內海欄不再有 `pending`（只剩 `text`）。
- `engine/tests/data/M1b-data-rules.test.ts`：戰鬥狀態多一個 `boost_eye`（總數 +1、原本「不加 boost_eye」的斷言改成它的數字）。
- `engine/tests/data/M3-data-rules.test.ts`：戰鬥狀態總數多 1（boost_eye）。
- `engine/tests/features/M7-skill-keys.test.ts` K5：人面多了 `aux_roll +1`，樹階 5 掮客的輔助面 pc 由 2 變 3（派工仍 2）；樹階 4 掮客帶人面是 1（原本沒有這欄）；非掮客仍沒有。
- Python：`tests/test_imp39.py`（出身比對忽略 `fame`）、`tests/test_ev_26a.py`（不再有 engine-gap 類）、新增 `tests/test_0kq_origin_fame.py`。
- 已知、不是這張單造成的失敗：`tests/features/0cz-blueprint-desc.test.ts`（111 張設計圖說明以「（未生效）」結尾，HEAD 就有，屬 A 組）、`tests/features/0kq-N-night-pack.test.ts` 的 tsc 型別錯誤（N 單的檔案）。`0el-consumable-use` 的 communion 在整批並行時逾時，單獨跑通過。
- `tools/import/tests/test_night_skills.py`、`test_0kq_night.py`、`test_m7_skill_mech_a.py`：延伸表仍是十列（`outside_gaps` 空）、咬牙忍住沒有 gap、「深」欄 44 個（原本 39）、近似的 residual 多兩個（多長一個、都可以）、`deep_gaps` 空。

## 四、規格的問題：出身的 `fame` 不能寫在 `engine/data/rules/origins.json`

工單說把 `tendency`、`fame` 寫進 `engine/data/rules/origins.json`。試過：`features/lewd` 的 ready 檢查要求 `fame` 的區（`kabuki42`、`sakuramachi`）查得到，而 `engine/data` 的 CORE_PACK 沒有任何街區（`engine/data/index.ts` 的 AREA_PACK 說明就是這個原因），所以只載 CORE_PACK 的世界（`new Game({ content: [CORE_PACK] })`，M1b／M2／M3／M4 的資料測試與 0km-W11／W13／FU1，共七個測試檔）全部載入失敗（「origin/pleasure：fame 引用了不存在的區」）。改法：`tendency`（只有軸、不引用別的內容）照工單寫在 origins.json；`fame` 改成只進正式包，同 `residence`、`start_furniture`（街區與家具也只在正式包）的做法：`tools/import/dict/origin_fame.json` ＋ `legacy_copy.py` 的 `apply_fame`。`engine/data/schemas/origin.json` 兩個選填欄位照加（正式包的出身有 `fame`）。沒有動引擎程式。若使用者想把 fame 寫回 origins.json，要先改 `features/lewd/creation.ts` 的檢查（沒有任何區的內容時略過），那是引擎改動，沒有做。

## 五、做不到、留給使用者決定

- **風格標籤「歡場」「櫻町系」的「有」**：要先讓風格標籤進 `tendency_tag`（或讓 `origin.tendency.tags` 收風格標籤）。這是新的資料種類／格式，沒有做。
- **咬牙忍住的蠱惑半句**：沒有替代，文件已刪。
- **膝上、綁縛、69、靠牆、看我穿這樣的「深」**：體位沒有「深」的版本，也沒有「身處某個體位」「自己的標籤是深」的場景條件，沒有替代。
- 設計書的其他地方（`docs/content/ADULT_EVENTS.md` 等）仍寫著已經刪掉的延伸（例如「今晚的客人」現金 +20）：那是事件文字，沒有動。
