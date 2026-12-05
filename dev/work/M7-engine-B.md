# M7-engine-B（暫時狀態：狀態表、`condition` 效果、到期、下一次檢定、`habit:<傾向>`；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末）
- 目標：EVENTS 2.4.1 的暫時狀態能從事件加上、影響檢定與數值、時間或事件到了自動拿掉；`habit:<傾向>` 照 2.4 節那一行生效。
- 來由：`dev/work/AUDIT-events.md` 的 AUD-E11（179 件事件寫了 `condition <名字>`，引擎沒有效果、沒有表、狀態不影響檢定）與 AH15（DEFEAT 的 `condition habit:<傾向>`）；同檔第 7 節「工單 B」的規格。
- 收束（dev/project.md）：只做這個系統。表裡寫不出來的效果一律用**近似**（檢定加減、衍生數值、戰鬥修正、現有的戰鬥狀態），不刪；近似寫在下面的對照表「近似」欄。
- 規格出處：EVENTS 2.4 節（`condition`、`habit:<傾向>` 兩行）、2.4.1 節（整張表與表頭的規則）；DATA 1.2 節（內容種類表）、14.6 節（`condition` 只寫物件）；CORE_RULES 7.4 節（時段）；dev/adr/0019 第二節（被動效果）；新的 dev/adr/0038。
- 可以改的路徑：`engine/src/core/**`（只加：被動來源、讀狀態的小函式）、新功能 `engine/src/features/condition/**`、`engine/src/features/index.ts`（加一行）、
  讀 `habit:` 的四處各改最小（`lewd/index.ts` 的條件 `tendency_tag`、`lure/model.ts` 與 `lure/view.ts`、`director/model.ts` 的 `eventWeight`、`scene/model.ts` 的 `openingFit` 與 `scene/index.ts` 定義一個衍生數值）、
  `engine/data/**`、`engine/tests/**`、`docs/systems/EVENTS.md`、`docs/systems/DATA.md`、`dev/**`。
- 不可以做的事：改 `ui/`、`tools/import/`；寫舊存檔的遷移；commit、stash、開 PR；動 M7-context-features 的檔（`npcs`、`world`、`sites`、`netrun`、`lore`、`studio/prompts`、`studio/schema/form.ts`）。
- 驗收測試：`engine/tests/features/M7-engine-B.test.ts`（不變式 2260～2274）。
- 只跑：這個測試檔、`tests/core/M4-core-passive.test.ts`、`tests/data/schemas.test.ts`、`tests/data/M7-data-params.test.ts`、lewd／lure／director／scene／drugs 相關的幾個測試檔、`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 規則資料：內容種類 `condition_def`（可蓋，規則包）

`engine/data/rules/condition_defs.json`，一列一個狀態（2.4.1 的 66 個名字加 `habit`，共 67 列）。欄位：

| 欄位 | 意思 |
|---|---|
| `id` | `cd_…`（`habit` 那一列 id 就是 `habit`） |
| `name` | 表上的名字（全表不重複；事件用名字或 id 都可以） |
| `text` | 表的「效果」欄原文（給 AI 與畫面讀；不參與計算） |
| `effects?` | 被動效果（PassiveEffect，同義體與藥）：一直生效到拿掉 |
| `once?` | 被動效果：「下一次檢定」。用過一次就失效（見第 4 節） |
| `battle_status?` | 戰鬥狀態的 id：開打時掛到這個人身上（`被壓住`、`知道弱點`） |
| `on_gain?`、`on_end?` | 效果（事件效果的陣列）：得到時、到期時內建跑一次（`蜜` 的感載 +5、`鎖著` 的 `sink +2`） |
| `again?` | 狀態的 id：還沒到期又得到一次時記下，**到期時換成這一個**（酒意 → 宿醉） |
| `duration` | `{ hours?, days?, until? }`，至少一個。`until`：`day_end`（今天結束＝下一個凌晨 3 點）、`next_morning`（明天上午結束＝下一個遊戲日 11:00）、`rest`（下次休息，任何一種）、`sleep`（下次長休）、`battle`（下一場戰鬥結束）、`scene`（下一場成人場景結束）、`removed`（只有事件拿掉）。時間與事件都寫時，**先到的算** |
| `approx?` | 近似的說明（表上寫不出來的那一半怎麼近似） |
| `ai?` | `false`：AI 生成的與玩家要的不能用（`拔橋`） |
| `tags?` | 給別的功能讀的記號（`scene_gate`、`no_leave`、`no_impulse`） |
| `param?` | `tendency_tag`：這一列要帶參數（只有 `habit`：`habit:<傾向>`） |

格式檢查（載入時）：欄位、名字不重複、`duration` 至少一個、`once` 不能空；載入之後（`ready`）用 `passiveProblems` 查被動效果（來源 `condition`）、用效果登錄表查 `on_gain`／`on_end`、`battle_status`／`again` 查得到。

## 2. 效果 `condition`

```json
["condition", { "id": "受驚" }]
["condition", { "id": "cd_restless", "skills": ["investigate"], "hours": 8 }]
["condition", { "id": "habit:<傾向標籤>" }]
["condition", { "id": "燙傷", "end": true }]
```

| 欄位 | 意思 |
|---|---|
| `id` | 列的 id、列的名字，或 `habit:<傾向標籤>` |
| `hours?`（1～720）、`days?`（1～60）、`until?` | 覆寫時間（寫了任何一個就整個照事件的；沒寫照表） |
| `skills?`、`amount?` | 覆寫**主要效果**（`effects` 裡第一筆檢定效果；沒有就 `once` 的第一筆）的基本功與數字（心神不寧改調查、心定改 +2、得意給負的） |
| `effects?`、`once?` | 整個換掉表上的被動效果（內建的事件用） |
| `end?: true` | 拿掉這個狀態（看醫生拿掉燙傷、重裝拿掉拔橋）；身上沒有就跳過 |

- 落在 `ctx.actor`（通常是主角）。寫 `actor.condition`（id ＝ 列的 id；`habit:<傾向>` 照原樣；`until` ＝ 到期的總分鐘，只有事件型的沒有）與 `actor.ext.condition[<id>]`（得到的時間、事件型的到期、覆寫、`again`、`once` 用過沒）。
- **再得一次只重算時間**（2.4.1）：還在身上時只換到期的時間（從現在重算），效果不疊；覆寫照這一次寫的（沒寫的照表）；`once` 用過的不回來。有 `again` 的列記下「到期時換成那一列」。
- 夾值（AI 與要夾的玩家）：一件事最多一個 `condition`（2.4 節）；`ai: false` 的列、`end`、`effects`、`once` 拿掉；`amount` 夾在 −2～+2；時間最多 24 小時（`days` 換成 24 小時）。`habit:<傾向>` 的傾向被內容篩選關掉時，任何來源都整筆拿掉並提醒。
- 白話：「狀態：受驚（4 小時）」「真白的狀態：酒意（到下次休息）」「受驚：重新算時間（4 小時）」「酒意又加深了（4 小時；之後會變成宿醉）」「「燙傷」解除了」；不露 id、不寫數字。

## 3. 條件 `has_condition { id, who? }`

`id` 是列的 id、名字、`habit:<傾向>`，或任何一個 `actor.conditions` 的 id（`busy`、`injured`……）；`who` 是角色 id，沒寫看 `ctx.actor ?? 主角`。只認還沒到期的。

## 4. 生效與到期

- **被動來源 `condition`**（核心 `PASSIVE_SOURCES` 加一個，名字「狀態」；也進節奏來源 `TEMPO_SOURCES`，`被包過` 的 RAM +1 和義體、藥一起最多 +1）。每一筆的 label 是列的名字（`habit` 是「習慣（傾向名）」），`once` 的 label 是「名字（下一次）」。只算還沒到期的（`until` 過了、還沒被清掉的也不算）。
- **時間到**：`time.passed` 拿掉到期的（`until <= 現在`），跑 `on_end`，有 `again` 的換成那一列；每個人出一份 `condition.end` 報告（kind downtime）。
- **休息**：`rest.done` 拿掉 `until: rest`（任何休息）與 `sleep`（只有長休）的；休息那一份報告多一行「腿軟退了」。
- **下一次檢定**（`once`）：一份報告的 `report.before` 看每一拍的檢定（`roll.parts`），有那個人「名字（下一次）」的那一份就記用掉；`once` 全部用完、又沒有 `effects` 的整個拿掉；報告多一行。一份報告裡的幾個檢定算同一次（同一個狀態一起生效）。
- **戰鬥**：`battle.start` 把 `battle_status` 掛到我方有那個狀態的人身上；戰鬥結束拿掉 `until: battle` 的（結束報告多一行）。
- **成人場景**：`activity.end`（種類 `scene`）拿掉主角與對象身上 `until: scene` 的。`scene` 定義衍生數值 `scene_fit_start`（基礎 0），開場的契合加上主角的值（`忍著`、`等著被准許` 用）。

## 5. `habit:<傾向>`（2.4 節那一行）

一週；定力 −1（被動）；那個傾向標籤**視為「有」**：lewd 的條件 `tendency_tag`（深照深）、lure 的 `ownsTag`（牠可以來）；**權重 ×2**：導演的 `eventWeight`（事件的 `tags` 有那個傾向標籤）、lure 的 `candidates`（牠的標籤）。核心的小函式 `habitTags(state, actor)`、`HABIT_PREFIX`、`HABIT_WEIGHT_MULT` 給這幾處共用；深潛與永晝園原本就寫的 `habit:<傾向>`（沒有 ext）照表生效。

## 6. 報告與介面

- 變更：`actor.condition`（得到、重算、拿掉）與 `actor.ext`（`condition` 那一格）；報告的 `narration.results` 有白話。
- `condition.end` 報告：每拍 `tag: condition.end`、`data: { condition, why: 'time' | 'again' }`。
- 對外：`conditionView(k, state, actor)`（名字、效果欄原文、剩多久、到期的寫法、現在生效的被動效果、下一次的用過沒、近似的說明）、`conditionDefs(k)`、`resolveCondition(k, idOrName)`、`conditionEntries(k, state, actor)`、`conditionEndsAt`；注入配方的資料種類 `conditions`（身上的狀態；名字與剩多久，不寫數字）。

## 7. 對照表（EVENTS 2.4.1 → `condition_def`）

「效果」欄的寫法：技能名＝那個基本功的檢定；「所有檢定」＝`check.attrs` 六個屬性都列；`mod` 是戰鬥修正；`stat` 是衍生數值。時間：4h＝4 小時（一個時段）。

| 名字 | id | 效果（`effects`／`once`／其他） | 時間 | 近似 |
|---|---|---|---|---|
| 受驚 | cd_shaken | 定力 −1；mod initiative −2 | 4h | — |
| 酒意 | cd_tipsy | 交涉、誘惑 +1；定力與反應類檢定 −1；`again: cd_hungover` | 4h | 「同一晚再得一次」＝還沒到期又得到 |
| 宿醉 | cd_hungover | 所有檢定 −1 | next_morning | 「隔天第一個時段」讀成隔天上午結束（ADR 0038） |
| 蜜 | cd_honey | 定力 −2；`on_gain` 感載 +5；tags `scene_gate` | 2h | 「每個時段 +5」→ 得到時 +5（兩小時最多跨一個時段）；`scene_gate` 由場景讀（還沒接） |
| 被下藥 | cd_drugged | 智識類檢定 −2；tags `no_leave` | 2h | 「判斷類」讀成智識；不能離開場景由場景讀（還沒接） |
| 蜜醇醉 | cd_honey_fume | 定力 −2；`on_gain` 感載 +5 | 4h | 同蜜 |
| 暈 | cd_dizzy | 同步、反應類檢定 −2 | 4h | — |
| 回味 | cd_lingering | 定力 −1 | 4h | — |
| 回灌的殘響 | cd_backlash_echo | 同步 −1 | sleep | — |
| 腿軟 | cd_weak_legs | 運動 −2 | rest | — |
| 吻痕 | cd_hickey | 在冠冕區：魅力與 social 檢定 −1 | 3 天 | — |
| 笑容 | cd_smile | 表演 +1 | sleep | — |
| 吃得好 | cd_good_meal | stat sleep_recover_pct +10 | sleep | 長休本來就清感載 → 換成回復多 10 個百分點 |
| 沒睡好 | cd_poor_sleep | stat sleep_recover_pct −25 | rest | 「只回一半」→ 長休回復 −25 個百分點（家裡 55% 的一半）；短休不減 |
| 著涼 | cd_chill | 運動 −1 | 1 天 | — |
| 濕透 | cd_soaked | 隱匿 −1；stat exposure +1 | 4h | 換衣服就乾：沒接（照時間） |
| 缺氧 | cd_hypoxia | 所有檢定 −2 | rest | — |
| 燙傷 | cd_burn | stat max_hp −5 | 3 天 | 看醫生：事件寫 `end: true` |
| 被記下 | cd_noted | 隱匿與 infiltrate 檢定 −2 | day_end | 「這一區盤查 DC +2」→ 不分區的潛入 −2 |
| 被壓住 | cd_pinned | battle_status `pinned_down` | battle | — |
| 內疚 | cd_guilt | （沒有） | 10 天 | 任務線用 `has_condition` 讀 |
| 被吸 | cd_drained | stat bridge_sensitivity −10 | 7 天 | 「餘韻沒有正面效果」沒接 |
| 吃飽了 | cd_full | 定力 +1；stat bridge_craving −10 | 7 天 | — |
| 被餵飽了 | cd_fed | unit_tag ignore_wound_penalty | 4h | 只在戰鬥（重傷 −2 不算） |
| 空腹 | cd_hungry | 體格類檢定 −1 | 4h | — |
| 拔橋 | cd_unbridged | unit_tag unbridged；`ai: false` | removed，或 30 天 | 能力、裝備失效 → 戰鬥單位當作沒有橋（藥與內海讀這個標籤）；重裝：事件寫 `end: true`；30 天是保險 |
| 鎖橋 | cd_bridge_locked | stat bridge_cap_meat／net／social／media 各 −4 | 7 天 | −50% → 各類 −4（容量下限 8 的一半） |
| 抑制劑療程 | cd_suppressant | stat sink_shown −20；stat sync_cap_max −2 | 7 天 | 低一段＝−20；不能深同步＝最高到標準檔 |
| 瘀傷 | cd_bruise | （沒有） | 1 天 | 外觀記號，AI 讀 |
| 試用品 | cd_trial | 交涉、誘惑 +1 | 7 天 | 區的好惡不分 → 一律 +1；到期的怪癖沒接 |
| 心虛 | cd_sheepish | 表演 −2 | 4h | — |
| 恍惚 | cd_trance | mod load_taken_pct −20；定力 −1 | 4h | — |
| 等著被准許 | cd_awaiting | 定力 +1；誘惑 −1；stat scene_fit_start +15 | 3 天 | 「三天後第一場」→ 這三天裡的成人場景開場契合 +15 |
| 換了一層 | cd_reskinned | social 檢定 +1 | 1 天 | 換 SKIN 沒接 → 社交 +1 |
| 換一邊 | cd_swapped | 誘惑 +1 | 1 天 | 化身換性別沒接 |
| 在意身材 | cd_body_conscious | 表演 −1 | 1 天 | — |
| 調準了 | cd_tuned | 義體學 +1 | 1 天 | 「像剛保養過」沒接 |
| 別人的臉 | cd_borrowed_face | stat sink_shown −20；表演 +1 | 1 天 | — |
| 穿對了 | cd_dressed_right | 在玻璃岸 social +1；`vs_faction:banquet` +1 | 1 天 | — |
| 心神不寧 | cd_restless | 定力 −1 | 4h | 事件用 `skills`／`amount`／時間覆寫 |
| 心定 | cd_steady | 定力 +1 | 4h | 同上 |
| 身體發僵 | cd_stiff | 運動 −1 | 4h | 同上 |
| 分神 | cd_distracted | 調查 −1 | 4h | 同上 |
| 怯場 | cd_stage_fright | 表演 −1 | 1 天 | 同上 |
| 感官遲鈍 | cd_dulled | 街頭直覺 −1 | 4h | 同上 |
| 得意 | cd_smug | 交涉、威嚇 +2 | 4h | 同上 |
| 精神好 | cd_fresh | once：所有檢定 +2 | 4h | 「一整天 +1」由事件寫 `effects` |
| 失措 | cd_flustered | once：所有檢定 −2 | 1 天 | — |
| 被哄睡 | cd_lulled | stat sleep_recover_pct +50 | sleep | 「加倍」→ +50 個百分點 |
| 同頻 | cd_in_tune | 同步 +2 | 4h | — |
| 上好發條 | cd_wound_up | 同步 +1；once：定力 −2 | 4h | 「第一次定力檢定」→ 下一次定力檢定 |
| 被包過 | cd_wrapped | mod ram_regen +1（內海） | 4h | — |
| 聽話的耳朵 | cd_obedient_ears | 同步 +1；resist_control 檢定 −1 | 1 天 | 「聲音類快駭」→ 所有抗拒控制 |
| 有主 | cd_owned | 同步 +1；resist_contract 檢定 −2 | 4h | — |
| 被纏著 | cd_entwined | mod load_taken_pct −10 | battle | 「上限 +10%」→ 下一場戰鬥受到的感載 −10% |
| 忍著 | cd_holding | 誘惑 −1；stat scene_fit_start +10 | scene | — |
| 守住 | cd_guarded | mod load_taken_pct −20 | battle，或 1 天 | 「第一次」→ 下一場戰鬥 |
| 變身 | cd_transformed | mod load_taken_pct −20 | 4h | — |
| 被叫到名字 | cd_called | 表演 +1 | 1 天 | 直播熱度 → 表演 +1 |
| 知道弱點 | cd_weak_spot | battle_status `weak_spot`（新：命中 +2、下一次攻擊） | battle | — |
| 知道近路 | cd_shortcut | once：隱匿、運動 +2 | 1 天 | 「離開這一區」沒接（照時間） |
| 鎖著 | cd_locked | `on_end`：`sink +2`；tags `no_impulse` | 7 天 | 衝動事件由 sink 讀（還沒接） |
| 記號 | cd_mark | （沒有） | 1 天 | 事件給時間與 `effects` |
| 排好的一週 | cd_scheduled | 所有檢定 +1 | 7 天 | 照不照做沒接 → 一律 +1 |
| 線 | cd_thread | mod save −2 | 5 天 | 掙脫 −2 → 豁免 −2；離區定力 DC 沒接 |
| 紅線 | cd_red_thread | mod damage +1 | 1 天 | 事件可以覆寫；沉溺暫時 + 沒接 |
| `habit:<傾向>` | habit | 定力 −1；`param: tendency_tag` | 7 天 | 見第 5 節 |

## 8. 不變式（2260～2274）

| # | 驗什麼 |
|---|---|
| 2260 | 狀態表：67 列、名字不重複、2.4.1 的每個名字都有一列；欄位格式（duration 至少一個、once 不空、沒有的欄位擋）；`ready` 查被動效果、效果、戰鬥狀態、again |
| 2261 | 效果 `condition` 的格式：id／名字／`habit:<傾向>`；時間範圍；`skills`／`amount` 只給有主要檢定效果的列；沒有的欄位擋 |
| 2262 | 得到：`actor.condition` 的 until 照時間（時、天、今天結束、明天上午，取先到的）；事件型的記在 ext；白話不露 id |
| 2263 | 再得一次只重算時間、不疊；覆寫照這一次；酒意到期換成宿醉 |
| 2264 | 被動效果：來源 condition、label 是名字；檢定、屬性、衍生數值、戰鬥修正都吃；過期的不算 |
| 2265 | 時間到：time.passed 拿掉、跑 on_end、出 `condition.end` 報告 |
| 2266 | 休息：短休拿掉 rest 型、長休拿掉 rest 與 sleep 型；報告多一行 |
| 2267 | 下一次檢定：檢定用了 once 那一份才記用掉；用完沒別的效果就拿掉；沒擲到的不算 |
| 2268 | 戰鬥：開打掛 battle_status；結束拿掉 battle 型 |
| 2269 | 成人場景：scene 型在場景結束拿掉；`scene_fit_start` 進開場契合 |
| 2270 | habit：定力 −1；tendency_tag 視為有；lure 可以來、權重 ×2；導演事件權重 ×2；篩選關掉的拿掉 |
| 2271 | 夾值：一件事一個；ai:false 拿掉；覆寫拿掉；amount ±2；時間 24 小時 |
| 2272 | 條件 `has_condition` |
| 2273 | 介面：conditionView、注入配方 `conditions` |
| 2274 | 欄位表、參數表；PASSIVE_SOURCES、TEMPO_SOURCES 加 condition |

## 完成筆記（cpp-architect，2026-12-05）

- 改的檔：
  - 核心：`engine/src/core/rules/passive.ts`（`PASSIVE_SOURCES`、`PASSIVE_SOURCE_NAMES`、`TEMPO_SOURCES` 加 `condition`）、新 `engine/src/core/state/liveConditions.ts`（`liveConditions`、`hasLiveCondition`、`habitTags`、`hasHabit`、`HABIT_PREFIX`、`HABIT_WEIGHT_MULT`；由 `core/state/index.ts` 匯出）。
  - 新功能：`engine/src/features/condition/`（`index.ts`、`model.ts`、`ops.ts`、`effect.ts`、`time.ts`、`view.ts`）；`engine/src/features/index.ts` 加一行（放在 drugs 後面）。
  - 讀習慣的四處：`features/lewd/index.ts`（條件 `tendency_tag`）、`features/lure/model.ts`（`ownsTag`；`modeOf` 的 `first` 照真的標籤）、`features/lure/view.ts`（`candidates` 權重）、`features/director/model.ts`（`eventWeight`）；成人場景：`features/scene/model.ts`（`FIT_START_STAT`、`openingFit`）、`features/scene/index.ts`（定義衍生數值）。
  - 資料：`engine/data/rules/condition_defs.json`（67 列）、`engine/data/rules/battle_statuses.json`（多 `weak_spot`）、`engine/data/index.ts`（`CORE_CONTENT` 加 `condition_def`、`SOURCES_M7_CONDITION`）、`engine/data/schemas/condition_def.json`、`engine/data/schemas/index.ts`、`engine/data/schemas/params/effect/condition.json`、`engine/data/schemas/params/condition/has_condition.json`、`engine/data/schemas/params/index.ts`。
  - 測試：新 `engine/tests/features/M7-engine-B.test.ts`（22 則）；跟著改 `engine/tests/core/M4-core-passive.test.ts`（來源十二種）、`engine/tests/data/M1b-data-rules.test.ts`（戰鬥狀態多一個）。
  - 文件：EVENTS 2.4 節兩行、2.4.1 節表頭一句與表後的「實作」；DATA 第 1 節（`Actor.conditions` 那一列、1.2 節的數目 159／64／95、擁有者 `condition`、1.2.1 的規則清單與種類表的組）；`dev/invariants.md` 新的一節；`dev/adr/0038-…`；`docs/log/DECISIONS.md` 一行。
- 和工單本文不同的地方：名字的長度不設上限（原本 20 字；`tests/core/M7-names-core.test.ts` 把每一列的名字換成長名字仍要載得起來，名字只查不空、不以 `habit:` 開頭、全表不重複）。對外的查列函式叫 `resolveCondition`（不是 `conditionDef`）。
- 跑過的測試（都過）：`tests/features/M7-engine-B.test.ts` 22；`tests/core/M4-core-passive.test.ts`、`tests/core/` 的分層與缺口；`tests/data/schemas.test.ts`、`M7-data-params.test.ts`、`M1b-data-rules.test.ts`、資料包與 M0／M1；`tests/core/M7-names-core.test.ts`；lewd（M2-lewd、boundary）、lure（M4-lure）、director（M2-director、M6-director-seams、白箱）、scene（M2-scene、M4-scene 白箱）、drugs（M4-drugs）、休息（M2-rest-housing）、M6-evergleam、`tests/smoke/m2-world.test.ts`（逐一拿掉功能，149）；B022 與邊界的效果測試。`npx tsc --noEmit` 無錯；`python3 tools/docs/check.py` 0 個問題。
- 不相關的紅：`tests/whitebox/features.whitebox.test.ts`「特質：重複…」（`perkSummary` 多回一個 `over` 欄，不是這一批動的）；已知的 M4-names（trace_hack）、M7-data-params-2（requiredWhen）。

## 介面與轉換器要接的

- **轉換器**（`tools/import/`，這一批沒動）：事件的 `condition <名字>` 寫成 `["condition", { "id": "<名字>" }]`；括號裡的覆寫對到欄位：指定技能 → `skills`、改數字 → `amount`、改時間 → `hours`／`days`／`until`、「好了」「看醫生」→ `end: true`；`condition habit:<傾向>` 寫成 `{ "id": "habit:<傾向標籤 id>" }`（傾向要用標籤 id，例 `tg_…`）。表外的名字照 2.4.1「不能新創」擋下列進未解決。
- **事件資料**：要吃「習慣 ×2」的事件在 `tags` 寫那個傾向標籤 id（導演只看事件的 `tags`）。
- **提示詞組**（`engine/data/prompts/`）：narrate、judge、scene 類任務的 `recipe` 加資料種類 `conditions`（身上的狀態與剩多久）。這一批沒改配方（M7-context-data 正在動）。
- **介面**（`ui/`）：角色面板讀 `conditionView(k, state, actor)`：名字、`text`（表的原文）、`ends`／`left`（剩多久）、`used`（下一次用過沒）、`approx`（近似的說明，可以放在提示裡）；報告照常讀 `narration.results` 與 `condition.end` 報告（kind `downtime`）。被動效果在檢定明細裡的來源是「狀態」、label 是狀態的名字。
- **還沒人讀的記號與事件型結束**：`tags` 的 `scene_gate`（蜜：開場確認框交給 `scene_gate`）、`no_leave`（被下藥：不能自己離開場景）、`no_impulse`（鎖著：沉溺的衝動事件不發生，該由 sink 讀）；內疚由任務線用條件 `has_condition` 讀；拔橋的重裝、燙傷的看醫生由事件寫 `end: true`（重裝的帳單另外寫 `bill`）。
- 成人場景自己的 `hasTendencyTag`（雙方共同的傾向算契合）不算習慣（GB8）。

## 問題

- **GB1**：「隔天第一個時段」（宿醉）讀成下一個遊戲日的上午結束（11:00）；另一個讀法是隔天 7:00（第一個時段開始就退）。建議：照現在（11:00），醒來那個上午還帶著宿醉才有感覺。
- **GB2**：拔橋表上是「到重裝」，現在是「事件拿掉，或 30 天」，30 天是怕重裝的事件還沒寫、狀態永遠掛著。建議：保留 30 天，等重裝的事件做好再拿掉保險。
- **GB3**：鎖橋「技能容量 −50%」近似成四類容量各 −4（容量下限 8 的一半），不是真的減半。建議：照現在；真的要按比例再給容量加一個倍率的衍生數值。
- **GB4**：沒睡好（長休回復 −25 個百分點）、被哄睡（+50）、吃得好（+10）都是加在長休回復的百分點上；短休不受影響。建議：照現在。
- **GB5**：戰鬥裡不會用掉「下一次」：戰鬥只有抵抗（`resistOf`，照標籤）讀檢定的被動效果，表上的「下一次」都是照基本功或屬性，戰鬥裡吃不到也用不掉，留到戰鬥外的下一次檢定。建議：先照現在，戰鬥要用的「第一次攻擊」類寫成戰鬥狀態（像 `weak_spot`），不寫 `once`。
- **GB6**：一份報告算一次：同一份報告裡好幾個檢定都吃到「下一次」的加減，送出前才記用掉。建議：照現在；多數行動一份報告只有一個主要檢定。
- **GB7**：AI 給的狀態，表上的時間照表（被吸 7 天、鎖著 7 天），只有 AI 自己寫的時間夾 24 小時。建議：照現在；要更嚴就把那幾列標 `ai: false`。
- **GB8**：成人場景開場契合的「共同傾向」不算習慣。建議：照現在（契合讀的是兩個人真的有的），2.4 節「視為有」只管事件與蠱惑。
- **GB9**：蠱惑判斷「第一次」照真的傾向標籤（有習慣不算有過）。建議：照現在，習慣消退之後第一次照舊是第一次。
- **GB10**：被記下「這一區被盤查的 DC +2」近似成隱匿與潛入檢定 −2、不分區。建議：照現在；要分區需要盤查的檢定帶區的條件。
- **GB11**：吻痕只在冠冕區、穿對了在玻璃岸（`in_district`）與夜宴社的對手檢定（`vs_faction:banquet`）時生效；兩個都成立時各算一次（+2）。建議：照現在。
- **GB12**：知道近路的「離開這一區」沒接，只照時間（一天）與用掉。建議：照現在；之後世界的移動掛鉤做好再加 `until: leave_district`。
- **GB13**：被動來源 `condition` 也算節奏來源：被包過的 RAM +1 和義體、藥一起最多 +1。建議：照現在，避免疊出比設計更快的節奏。

## 總指揮審定 GB1～GB13（2026-12-05）
- 全部照建議。whitebox「特質：重複…」的紅（`perkSummary` 多 `over` 欄）交給特質數值單（M7-perk-stats）一起修。
