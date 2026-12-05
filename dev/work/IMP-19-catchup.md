# IMP-19-catchup（cpp-data；各引擎工單完成後，轉換器與規則資料跟上的累積項目；2026-12-05）

- 交給：cpp-data（已完成）。只動 `tools/import/`、`engine/data/`、對應的 `engine/tests/` 數字、`docs/world/SITES.md`、`docs/systems/EVENTS.md` 與 `dev/` 的紀錄；沒碰 `engine/src/`、`ui/`；沒 commit、沒 stash。
- 檢查：`python3 -I -m unittest discover -s tools/import/tests -t tools/import` 217 個全過（原 204）；`engine` 的 `tests/data`＋M7-engine-B／C／E 34 檔 661 條全過；`python3 tools/docs/check.py` 62 個檔案 0 個問題。

## 1. 清單逐項做了什麼

| 項 | 出處 | 做了什麼 | 前 → 後 |
|---|---|---|---|
| 1a 獵犬變體（AV2） | DOC-followups AV2 | `dict/enemy_followers.json` 加 `variants`（`en_bs_hound_emp`＝`en_bs_hound` 只多 `mods.armor: -2`）；`enemies.py` 加 `add_variants`；獵犬操作員的「詞條…附的獵犬用變體」那一行與「（近似…）」不再被當成武器句 | enemy 231 → 234（變體 1、巡邏／護盾無人機因文件改了近似而進包 2）；`hounds` 詞條的 `attached` 指向變體 |
| 1b 四件委託事件（AV2） | EVENTS_CITY `cm_*` | 新 `commission_events.py`＋`dict/commission_events.json`：標題、開場、選項短句讀設計書，範圍 `commission`、觸發點 `stage`、`where`（`kind` 中文照 `dict/commission_types.json`）、選項效果讀字典；輸出 `out/event_cm.json`、`commission-events.pack.json` | event 0 → 4（check-pack 0 錯）；寫不出的 4 條見 AW1～AW4 |
| 1c 三個狀態（AV3） | EVENTS 2.4.1 | `condition_defs.json` 加 `cd_crowd_cover`（迴避 +2）、`cd_escorted`（`hit_against` −2）、`cd_drunk_partner`（`scene_fit_start` −1，暫定），都在 `habit` 前；測試 `M7-engine-B` 的 67 → 70；EVENTS 與 invariants 2260 的列數改了 | 67 → 70 列 |
| 1d 料的行動 id（AV4） | OPINION 行動表 | 核對 `engine/data/rules/pr_actions.json`：行動 `fuel`（料）花 1 點，所以 `opponent_cost: { fuel: 2 }`（貴 1 點）成立；`lawyer` 預設 2、詞條寫 1 也對得上。不用改 | 無差異 |
| 1e `terms` 重產（CD4） | WORLD 7.1 | 重跑 `lore_build.py`；`lore.style_block.json` 與 `engine/data/prompts/shared/blocks.json` 的 `terms` 同步（13 段裡 5 段改了：委託、流竄 AI、傳奇、背包備忘錄組裝、名媛） | `M7-context-data` 13 條過 |
| 2 AT5、AT6 | AUDIT-sliceC | 新 `tendency_tags.py`＋`dict/tendency_tags.json`：`tg_voyeur`（窺視，感官軸）；設施種類 `workplace`（`functions: []`）加進 `engine/data/rules/facility_types.json` 與 SITES 16.5 一列；`M2-data-rules` 的 46 → 47 | tendency_tag 0 → 1；facility_type 44 → 45（引擎規則 46 → 47） |
| 3 M7-engine-E | M7-engine-E | `district_state.json` 的 `scan` 說明改「只有交通的閘門讀它」；新 `mods.py`：SITES 各街區表的事件欄＋夜晚欄 → `block.mods.events`（SITES 1.2 的寫法，天井市場的例子逐字對上）、DISTRICTS 各區「（資料：…mods）」→ `district.mods`、地下層「越深越怪」→ 骨幹與聖堂前的 `block.mods`（`old_net`）；都過欄位表 | block_mods 39 筆、district_mods 4 筆（`kabuki42`、`crown`、`oldport`、`rustbelt`） |
| 4 流竄 AI 計數器 | AUDIT-quests 末尾 | 新 `rogue_counters.py`：QUESTS「流竄 AI 的線」42 個標題各一個 `rogue_<id>`（−6～+6、起點 0）；補進 `engine/data/rules/counters.json` | counter 5 → 47；QUESTS 用到的 34 個都在 |
| 5 後座力（DD3） | M7-DD3 | `part_attrs.py`：「後座力 +N」寫成 `effects: [{ mod: hit, amount: N, tags: [burst] }]`，不留 `stats.recoil`；重轉 slice-b | 7 個零件 `stats.recoil` → 7 筆 `effects`；slice-b 0 錯 |
| 6 無人機（engine-D 第 8 節） | M7-engine-D | `items.py` 把 `kind`、`grade` 寫進 `drn_` 物品的 `drone`；`out/drone_def.json` 照舊輸出（`_raw` 留著）但不再是旁路；零件報酬 `["item", "<id>"]` 做成 `lib/event_rules.part_reward`（任務轉換時呼叫；不寫 `part`） | `drn_` 物品 8 筆都有 `drone` |
| 7 特質（perk-stats） | M7-perk-stats、GP-S2 | 新 `perks.py`：CHARACTER 4.5.1、4.5.2 → perk，`checks`／`stats`／`effects`／`grant` 照原樣、`adult`、AQ2 詞彙檢查（舊寫法回報）、不准給的鍵擋、不寫 `provisional`；`fl_wanted`、`fl_in_debt` 不輸出；`build_slice_a.py` 合進包 | perk 0 → 86（特質 68、缺陷 18）；對引擎 29 筆逐欄比對差異 0（除 `provisional`）。打工 `kinds` 見 AW7 |
| 8 工單 A、C 的轉換規則 | M7-engine-A、M7-engine-C | `commission_templates.py` 拿掉「`effect.opinion` 待工單 C 略過」（9 個詞條帶 `opinion`，欄位表 0 退件）；新 `base_rules.py`：基本世界包的 `deep_rule.terrain.mirror_foe` 陣列（讀引擎那一列、只換這一鍵，進切片 A 的包）；新 `lib/event_rules.py`：`content_on_pair`、`link_by_kind`（代勞／減壓／開路＋`stage: last`）、`link_by_opinion`（十個鍵與範圍）、`stage_where`、`defeat_helper_cast`、`gender_by_version`、`part_reward`，附測試 | commission_modifier 的 `opinion` 0 → 9；deep_rule 0 → 1。事件與任務整批轉換之後另開 |

## 2. check-pack（`--fill-legacy`，切片 A＋世界書、切片 A＋B）

- 前：`slice-ab-lore` 31 錯 189 警；後：31 錯 191 警。31 錯全是 `commission_type` 的 `goal_*` 直播目標查不到（事件還沒轉；別批）；新增的 2 個警告是只有後座力的兩個零件（`part_filigree_s1`、`_s3`）`stats` 空了，「數值沒有填」（編輯器要求；遊戲照收）。
- `slice-b` 0 錯；`commission-events`（四件事件）0 錯 0 警；`net-batch` 38 錯是 `encounter` 引用的現實敵人這包沒有（別批，沒變）。

## 3. 剩下讀不懂、沒做的

- 四件事件有四處寫不出（AW1～AW4）；歡場工作（AW7）；生成的人的字典（AW8）；其他傾向標籤 id（AW5）；橋接區的 `mods`（AW10）。
- `engine/data/rules/perks.json` 的 29 筆照舊帶 `provisional`（`tests/data/M0-data.test.ts` 還在驗它），要等基本世界包帶 86 筆、舊資料退場時一起處理（AW9）。

## 4. 問題（AW1 起，每題一個建議）

| 編號 | 前因 → 後果 | 建議 |
|---|---|---|
| AW1 | 四件事件的「必定擲到、不佔一個階段最多一件的名額」：事件沒有這個欄位，`weight` 也沒寫數字；轉換時 `weight` 不寫（預設 1），這四件會和別的委託事件一起抽，不保證出現。 | 先把 `weight` 寫大一點當近似（建議 10；範圍 `commission` 本來就是「同一件委託不重複」），平衡時看；要真的必定再開引擎小單（`where` 命中時先於抽籤）。 |
| AW2 | `cm_reporter_footage` 的類型寫「兩面」，不是 `category` 的值（`favor`、`trouble`、`opportunity`、`rumor`、`trade`、`desire`）。現在不寫 `category`。 | 寫 `opportunity`（拍到＝輿論機會，連動 `live_footage` 或聲量 +3）；文件把「兩面」改成「機會」。 |
| AW3 | 效果 `condition` 落在 `ctx.actor`（主角）；「我方每個人」「被護送者」「被護送者不是角色時隊上每人 `hit_against` −1」寫不出對象，現在只給主角一筆。 | 接受近似：只給主角（人群掩護、被護送中、醉了都以主角為準）；平衡後覺得不夠，再讓 `condition` 效果收 `actor` 陣列或 `party: true`（小工單）。 |
| AW4 | `cm_reporter_footage` 的「委託沒有 `live_footage` 時改給 `opinion.voice 3`」：`commission_link` 拿不到的整筆拿掉，沒有「沒有才給」的條件，兩筆都寫會在有連動時重複算。現在只寫 `link: live_footage`。 | 後備刪掉：`reporter_on_site` 詞條本來就是這個連動的來源（COMMISSION_TEMPLATES），沒有它的委託不會出這件事件。 |
| AW5 | 傾向標籤只有 `tg_voyeur` 一個有 id；其餘 24 個（LEWD_SYSTEM 1.1、NPCS 第 8 節）設計書只寫中文名，NPC 的 `tendencies`、任務的 `tendency:<標籤>` 轉換時沒有 id 可寫。 | 文件代理在 LEWD_SYSTEM 1.1 的標籤表加 `id` 欄，沿用 `tg_` 前綴（例：`tg_exposure`、`tg_ntr`）與軸；轉換器改讀表，`dict/tendency_tags.json` 退場。 |
| AW6 | 流竄 AI 計數器的範圍：QUESTS 共用的寫法寫「−3～6」，AUDIT-quests 末尾的審定是「−6～+6」。照審定做了。 | 文件代理把 QUESTS 2885 行的「−3～6」改成「−6～+6」（讀法「很親 ≥ 3」「死對頭 ≤ −2」不變）。 |
| AW7 | 打工的 `kinds: ["pleasure"]`（看人臉色）：DOWNTIME 4.1 的十九份工作沒有標哪些算歡場，打工的轉換器（切片 C）也還沒有。 | DOWNTIME 4.1 表加一欄「場合」，標歡場的（建議：桃子屋夜班、過載、半夢、第七棚、帝國座）；轉換器照欄寫 `kinds`。 |
| AW8 | 事件的生成人「女性的」「酒保」「有錢的」「五十幾歲的」→ `gen.gender`、`occupation`、`wealth_min`、`age`：詞對數字（「有錢的」是財力幾？「五十幾歲」是 50～59？職業 id）設計書沒有字典。 | 事件整批轉換開工時，文件代理先在 NPC_SYSTEM 第 4 節補一張「說法 → 欄位值」表，轉換器讀它；現在不編。 |
| AW9 | 引擎 `perks.json` 還是 29 筆帶 `provisional: true`，轉換器出的是 86 筆不帶。基本世界包疊上去後，同 id 的 29 筆被蓋掉，沒問題；但舊測試仍驗「借來的每一筆標 provisional」。 | 基本世界包正式帶 86 筆時，連同 `M0-data` 那兩條測試一起拿掉引擎的 29 筆；現在不動。 |
| AW10 | 十九處橋接區與外環公路沒有街區 id（AT1 定了 `br_` 前綴但沒進設計書），它們的事件傾向沒轉；`mods.py` 只轉有 id 欄的 39 塊街區。 | 切片 C 做版面時給橋接區 id（`br_<名>`），`mods.py` 的橋接區表照同一個函式讀。 |
| AW11 | `landmark`（SITES 16.5）只在轉換器的輸出裡，不在 `engine/data/rules/facility_types.json`；`workplace` 這次兩邊都放了，兩個「沒有功能的地方」不一致。 | 引擎規則表也補 `landmark`（`functions: []`，一行），兩種並排；或兩種都只留在世界包，由建議者決定。我建議補。 |

## 總指揮審定 AW1～AW11（2026-12-05）

| 題 | 審定 | 總表歸類 |
|---|---|---|
| AW1 | 照建議：`weight: 10` 當「必定擲到、不佔名額」的近似。 | 近似 |
| AW2 | 照建議：`cm_reporter_footage` 的類型改 `opportunity`。 | 近似 |
| AW3 | 照建議：`condition` 先只給主角；「我方每個人／被護送者」記進引擎缺口清單，量多再開引擎工單。 | 近似 |
| AW4 | **不刪**（代替刪除原則）：後備改成固定值——無論有沒有連動都給聲量 1，有連動時照原本的連動另外給。 | 改固定值 |
| AW5 | 照建議：LEWD_SYSTEM 1.1 加 id 欄（24 個），交文件工單 DOC-AW。 | — |
| AW6 | 照建議：QUESTS 範圍改成 −6～+6（照審定）。DOC-AW。 | — |
| AW7 | 照建議：DOWNTIME 4.1 加「場合」欄，建議的五份標歡場。DOC-AW；轉換器照欄寫 `kinds` 留給切片 C。 | — |
| AW8 | 照建議：事件整批轉換開工時再補 NPC_SYSTEM 第 4 節的「說法 → 欄位值」表。 | — |
| AW9 | 照建議：等基本世界包正式帶 86 筆時一起處理。 | — |
| AW10 | 照建議，但提前：DOC-AW 先在設計書給十九處橋接區與外環公路 `br_<名>` id；`mods.py` 讀橋接區表留給下一次轉換。 | — |
| AW11 | 照建議：引擎 `facility_types.json` 補 `landmark`（`functions: []`）。DOC-AW 一起做。 | — |

## DOC-AW 套用紀錄（cpp-data，2026-12-05）

- 檢查：`python3 tools/docs/check.py` 0 個問題；`tools/import` 單元測試 217 個全過；`engine` `tests/data` 31 檔 588 條全過；`check-pack --fill-legacy commission-events.pack.json` 0 錯 0 警。沒碰 LAYOUTS、`ui/`、`engine/src/`；沒 commit、沒 stash。

| 項 | 改了什麼 | 原文 → 改寫後 |
|---|---|---|
| AW4 | `docs/content/EVENTS_CITY.md`「記者拍到了」選項「讓它拍」 | 「`commission_link { link: 'live_footage' }`（委託有這個連動時）；委託沒有時改 `commission_link { opinion: { voice: 3 }, name: '記者拍到的現場' }`。」→「無論委託有沒有 `live_footage` 連動，都給 `commission_link { opinion: { voice: 1 }, name: '記者拍到的現場' }`（開場聲量 +1，固定值）；委託有這個連動時，另外照原本給 `commission_link { link: 'live_footage' }`。」 |
| AW4 | `docs/content/COMMISSION_TEMPLATES.md` `reporter_on_site` 效果欄位那行 | 「委託有這個連動時給 `live_footage`；沒有時給 `{ opinion: { voice: 3 }, name: '記者拍到的現場' }`」→「無論有沒有連動都給 `{ opinion: { voice: 1 }, name: '記者拍到的現場' }`；委託有這個連動時另外給 `live_footage`」 |
| AW4 | `dict/commission_events.json` `cm_reporter_footage` 選項「讓它拍」；`not_expressible` 去掉 AW4 一條 | `any: [commission_link{link: live_footage}]` → `any: [commission_link{opinion:{voice:1}, name:'記者拍到的現場'}, commission_link{link: live_footage}]`；`event_cm.json`、`commission-events.pack.json` 重轉（事件仍 4 件；unresolved 4 → 3） |
| AW4 | `commission_events.py` 說明文字、`tests/test_event_rules.py` | 「連動的後備」不再列為寫不出；測試改驗兩筆 `commission_link`（第一筆 `opinion {voice: 1}`）與 not-expressible 3 條 |
| AW5 | `docs/systems/LEWD_SYSTEM.md` 1.1 | 軸表之後新增「標籤的 id」表（軸｜id｜標籤｜對應的流竄 AI）：關係 12（`tg_pamper`、`tg_bigsis`、`tg_littlesis`、`tg_ntr`、`tg_group`、`tg_debt`、`tg_bind`、`tg_pain`、`tg_dom`、`tg_sub`、`tg_chaste`、`tg_mark`）、感官 8（`tg_voyeur`、`tg_exposure`、`tg_voice`、`tg_drug`、`tg_outdoor`、`tg_fantasy`、`tg_oral`、`tg_tentacle`）、身體 7（`tg_fetish`、`tg_beast`、`tg_morph`、`tg_genderfluid`、`tg_curvy`、`tg_doll`、`tg_cyborg`）；原軸表不動 |
| AW5 | `dict/tendency_tags.json`、`tendency_tags.py`、測試 | 1 筆（`tg_voyeur`）→ 27 筆，`src` 指向新表的行；「其他 id 沒定」的 unresolved 取消；測試改驗 27 筆不重複 |
| AW6 | `docs/content/QUESTS.md` 2885 行 | 「範圍 −3～6、起始 0」→「範圍 −6～+6、起始 0」 |
| AW7 | `docs/systems/DOWNTIME.md` 4.1 | 表加「場合」欄（19 列）：桃子屋蜂巢店夜班、過載、半夢、第七棚、帝國座 → 歡場；其餘 14 份 → 一般；表下加一條說明（歡場 `kinds` 帶 `pleasure`） |
| AW10 | `docs/world/DISTRICTS.md` 1.2、1.3 | 無需改：大區之間 12 處（含外環公路 `br_ring_road`）與區內 19 處都已有 `br_` id 欄（DOC-layouts-apply），名字與 AUDIT-sliceC 的清單逐個對上；`mods.py` 不動 |
| AW11 | `engine/data/rules/facility_types.json`、`engine/tests/data/M2-data-rules.test.ts` | 在 `workplace` 前加 `{ id: 'landmark', name: '地標', functions: [] }`；種類數 47 → 48（M2-data-rules 那一條；M4、M5 的檔只讀不數筆數） |

## 總指揮審定 DOC-AW（2026-12-05）

- 傾向標籤 27 個全部給 id（選項 A）；id 名字照 DOC-AW 定的。
- AW2 由總指揮直接改：

| 出處 | 原文 | 改寫後 | 為什麼 |
|---|---|---|---|
| EVENTS_CITY:2871 | **類型**：兩面；同一件委託不重複。 | **類型**：機會；同一件委託不重複。 | 近似：「兩面」不是事件類型的值 |

- 轉換器照新原文寫 `category: opportunity`，排進下一張 IMP 工單（連同讀 LAYOUTS 的函式）。
