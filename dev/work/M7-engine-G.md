# M7-engine-G（事件批次轉換卡住的引擎缺口：直播目標的事件名、沉溺的範圍、橋接區的觸發點、多段的角色對換、簡寫的戰鬥；併 DOC-EV1 的 BM5～BM11；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`**；轉換器要接的列在文末「之後要接的」，附現在會失敗的驗收測試）
- 來由：`dev/work/IMP-25.md` 的 BL1、BL2、BL3、BL7、BL10 與總指揮審定；`dev/work/DOC-EV1.md` 第 4 節 BM5～BM11 與總指揮審定（照 BM5 → BM6 → BM7 → BM9 的順序做，BM8、BM11 只回覆）。
- 目標：
  1. BL1：副本模板的直播目標用了 29 個 `stream_goal` 不認得的事件名（切片 A 的 31 個 `commission_type` 錯誤），引擎接得上的接、接不上的列成問題；`cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/slice-ab-lore.pack.json` 的 31 個錯誤要消失。
  2. BL2：LURE 的「沉溺的範圍」。
  3. BL3：橋接區用 `enter_bridge` 還是 `enter_block`，寫進 EVENTS 4.1。
  4. BL10：`inherit` 之後的角色對換（82 處）；`owed medium` 對 `mid`。
  5. BL7：事件的戰鬥沒寫等級與人數時的預設（照區與事件的種類），寫進設計書與引擎。
  6. BM5：內海公開區（港灣、大街、樂園島）在區內移動發 `enter_floor`，帶 region。BM6：事件的 `chain_only`。BM7：過牆的旗標名。BM9：討債的 `weekly` 帶 `creditor`、隨機沒收「物品 −1～3 種」、`npc_life` 帶「追他的勢力」、`home_has_item { item: camera }` 收不收改裝。
- 原則：L6 的功能之間只透過登錄表與掛鉤互相用到（live 不 import commission、opinion；commission 回答導演的掛點只認名字）；能從報告現有的資料算的不加掛點。
- 規格出處：MEDIA 1.2 節；DATA 第 4、5 節、9.2 節、13 節；EVENTS 2.1、2.2、2.4、3.1、4.1、4.3 節、第 5 節；COMMISSION_TEMPLATES 的直播目標；新的 dev/adr/0052。
- 可以改的路徑：`engine/src/features/{live,director,commission,netrun,opinion,world,home}/`（只動下面列的檔）、`engine/data/schemas/{stream_goal,event,defeat_event,event_scope,event_rule,block,home_rule}.json`、`engine/data/schemas/params/{effect/home_seize,condition/home_mod,index}`；文件與 `dev/`。
- 不可以做的事：動 `core/battle`、`features/combat`、`features/abilities`（M7-DD4）、`features/scene`（夜課的後續）、`features/npcs`（NPC-GEN-1）、`ui/`（含 `ui/src/stores/engine.ts`）、`tools/import` 的轉換器（IMP-26）；寫舊存檔的遷移；commit、stash。
- 驗收測試：`engine/tests/features/M7-engine-G.test.ts`（不變式 2180～2191）。
- 只跑：這個測試檔，live、director、commission、opinion、netrun、world、home 的 features 測試，`tests/data`、`tests/smoke/invariants-doc.test.ts`；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 直播目標：十一種事件（BL1；`features/live/{model,events,ops}.ts`）

- `EVENTS` 多：`stage_without_link`、`link_held`、`decisive_without_combat`、`item_secured`、`decisive_clear`、`ally_overload`、`host_result`、`opinion_cells_cleared`、`opinion_win_with_fake`、`opinion_cell_held_end`、`opinion_wind_end`（`EVENT_NAME` 有中文名）。
- 資料從哪來（都在報告現有的拍子上；live 只讀）：

| 事件 | 讀哪一拍 | 條件 | 帶的東西 |
|---|---|---|---|
| `stage_without_link` | `commission.milestone` | `last === false` 而且 `gained` 是空陣列 | — |
| `link_held` | `commission.milestone` | `gained` 的每一個 | `key` |
| `decisive_without_combat` | `commission.milestone` | `last`、`face === 'meat'`、`fought === false` | decisive |
| `item_secured` | `commission.milestone` | `last`、`goal === 'take'` | `value`（`alert`）、decisive |
| `decisive_clear` | 戰鬥的 `battle.end`（贏） | `origin.ext.decisive === true` | `value`（`battle.round`）、decisive |
| `ally_overload` | 戰鬥的 `overload` | 目標是我方 | decisive（決定性時） |
| `host_result` | `scene.end` | 有 `fit`（獨角戲 `pace`） | `value`、`key`（`rating`） |
| `opinion_cells_cleared` | `opinion.result` | `cells_foe === 0`、沒輸 | decisive |
| `opinion_win_with_fake` | `opinion.result` | 贏了、`fakes > 0` | decisive |
| `opinion_cell_held_end` | `opinion.result` | `cells_you` 的每一格 | `key`、decisive |
| `opinion_wind_end` | `opinion.result` | 有 `wind` | `value`、decisive |

- 寫資料的一方：
  - commission `run.ts`：里程碑那一拍多 `last`、`gained`（這一段拿到的連動，不含 `OPINION_LINKS` 與 `type: trouble`）、`fought`（`run.won === true`）、`goal`（臉上的目標種類，有才寫）、`alert`；最後一個階段開的戰鬥 `origin.ext.decisive = true`。
  - netrun `fight.ts`：`(given.decisive ?? run.setup.decisive) === true` 時 `ext.decisive = true`（兩條開戰的路都寫）。
  - opinion `cards.ts`：打出假料時 `moves_used['war:fake'] += 1`；`run.ts` 的 `finish()` 結果那一拍的資料是 `{ ...result, decisive, wind, cells_you, cells_foe, fakes }`（`WarResult` 不變）。
- 戰鬥那一份報告：`battleOf(state, changes)` 取最後一個 `op: 'battle'` 的狀態，沒有才看 `state.battle`；`origin.ext.decisive` 是 true 時每一個戰鬥事件帶 `decisive`。
- 拍子沒有新資料（舊報告、別的功能重述）時只出原本的事件（`stage_done`、`opinion_result`、`scene_end`）。

## 2. 直播目標：四種篩選（`features/live/model.ts`、`ops.ts`；`stream_goal.json`）

- `GoalCheck` 多 `key?`、`stage?: 'decisive'`、`value_min?`、`value_max?`；`KEY_EVENTS`（`link_held`、`opinion_cell_held_end`、`host_result`）、`NUMBER_EVENTS`（`decisive_clear`、`item_secured`、`host_result`、`opinion_wind_end`）、`STAGE_EVENTS`（戰鬥八個、`stage_done`、`opinion_result`、輿論戰結束的四個）、`CHECK_STAGES = ['decisive']`。
- 格式（`checkFilterProblems`）：`key` 只給 `KEY_EVENTS`；`stage` 只能是 `decisive` 而且只給 `STAGE_EVENTS`；`value_min`／`value_max` 是整數、只給 `NUMBER_EVENTS`、`value_min ≤ value_max`；`NUMBER_EVENTS` 不收 `value`。
- 記次數：`filterKey(check)` 是 `事件?` 接 `value=`（字串的 `value`）、`key=`、`stage=`、`min=`、`max=`，用 `&` 接；沒有篩選回 undefined（`opinion_result` 只寫 `value` 照舊記 `事件:值`）。`live.add` 套用時每一筆事件照這一場的目標一條一條 `hitMatches`，對上的 `counts[filterKey] += 1`，同一筆同一個鍵只加一次。`goalCount` 先看 filterKey。
- `live.add` 的 `events[]` 多 `key?`（id）、`decisive?`（布林）；帶數字的 `value` 只有 `PEAK_EVENTS`（`alert_reach`、`trace_reach`）進 `peak`。
- 欄位表：`check` 多 `key`、`stage`、`value_min`、`value_max`（`x-cpp.onlyWhen`），列舉多十一個；例子多 `sg_demo_decisive`、`sg_demo_link`、`sg_demo_wind`。

## 3. 接不上的十八個事件名（BL1；COMMISSION_TEMPLATES）

設計書暫定改寫，每一段 JSON 後面一行「直播目標的暫定改寫」寫原文與原因，目標的 `text` 跟著改（ADR 0052 第六節）。另有 14 條只是欄位名對齊。逐條：

| 目標 | 原本 | 改成 |
|---|---|---|
| `goal_decisive_fast` | `decisive_clear` `round_max: 3` | `value_max: 3`（意思不變） |
| `goal_op_major` | `opinion_result` `major` | 加 `stage: decisive`（意思不變：文字本來就是「決定性的」） |
| `goal_clean_grab` | `item_secured` `alert_max: 30` | `value_max: 30` |
| `goal_walked_out`、`goal_city_watching`、`goal_source_safe` | `link_held` `link: …` | `key: …` |
| `goal_full_amount` | `link_used` `stash_found` | `link_held` `key: stash_found` |
| `goal_perfect_fit` | `host_result` `"delighted"` | `value_min: 85` |
| `goal_no_overload` | 已是 `stage: decisive` | 不變 |
| `goal_board_wipe` | `opinion_cells_cleared` `side: opponent` | 拿掉 `side` |
| `goal_truth_only` | `opinion_win_with_fake` `count_max: 0` | 加 `stage: decisive` |
| `goal_take_center` | `opinion_cell_held_end` `cell: kaleido` | `key: kaleido`、`stage: decisive` |
| `goal_wind_up` | `opinion_wind_end` `value_min: 3` | 加 `stage: decisive` |
| `goal_through_vortex` | `branch_taken` `vortex_through` | `link_held` `key: shortcut_taken`（從中間穿過去那一支給的連動，意思不變） |
| `goal_target_first` | `target_down_before_others` | **暫定**：`decisive_clear` `value_max: 2`「決定性的那一場在兩回合內打完」 |
| `goal_boom_live` | `target_destroyed` `method`、`ally_in_blast_max` | **暫定**：`decisive_clear` `value_max: 3` |
| `goal_carrier_untouched` | `carrier_hit` | **暫定**：`ally_down` `stage: decisive` `count_max: 0` |
| `goal_target_unhurt` | `escortee_hp_below` | **暫定**：`decisive_without_combat` |
| `goal_escort_clean` | `escortee_hit` | **暫定**：`ally_down` `stage: decisive` `count_max: 0` |
| `goal_two_out` | `extra_rescued` | **暫定**：`link_held` `key: captive_status` |
| `goal_leverage_3` | `leverage_quality` `value_min: 3` | **暫定**：`host_result` `value_min: 60` |
| `goal_all_tastes` | `taste_hit_all` | **暫定**：`link_held` `key: taste_deep` |
| `goal_beat_suppress` | `target_subdued_before` | **暫定**：`decisive_clear` `value_max: 2` |
| `goal_download_clean` | `download_interrupted` | **暫定**：`ally_down` `stage: decisive` `count_max: 0` |
| `goal_no_white_alarm` | `lace_alarm` | **暫定**：`trace_reach` `value: 60` `count_max: 0` |
| `goal_one_pass_delete` | `delete_attempts` `count_max: 1` | **暫定**：`link_held` `key: backup_destroyed` |
| `goal_seamless_edit` | `edit_check_fail` | **暫定**：`decisive_clear` `value_max: 3` |
| `goal_one_pin` | `pin_attempts` `count_max: 1` | **暫定**：`decisive_clear` `value_max: 3` |
| `goal_talk_to_imprint` | `imprint_dialogue` | **暫定**：`link_held` `key: item_found` |
| `goal_tape_gone` | `link_count` `source_destroyed` `count_min: 2` | **暫定**：`link_held` `key: source_destroyed`（同一個連動只算一次，「兩份」數不到） |

## 4. 沉溺的範圍（BL2；不改程式）

`track { track: sink, min?, max? }` 就是沉溺的範圍；LURE 的「某標籤有或深，或沉溺超過 65」整句是 `lure_open { ai }`。EVENTS 2.2 節多一列。IMP-25 的前提不成立（GG-1）。

## 5. 橋接區（BL3；不改程式）

world 本來就對 `kind: bridge` 的街區發 `enter_bridge`（`where` `{ district, block }`），走動照樣發 `walk`。EVENTS 3.1、4.1 節定案：橋接區寫 `enter_bridge`、`walk`。

## 6. 多段的 `swap` 與人情的 `mid`（BL10；`features/director/body.ts`；`event.json`、`defeat_event.json`）

- `StageDef.swap?: Record<string, string>`；`resolveStage` 只換繼承來的 `text` 與 `options`（`swapRoles`），這一段自己寫的不換；這一段的 `adult_scene` 在換過之後蓋上。
- `swapRoles(value, swap)`：整個字串與結尾的 `_$鍵`（`placeholderIn`）、句子裡夾著的 `$鍵`、物件的鍵（`placeholderKey`）都換；`id` 不換；一次換完。
- 格式（`swapProblems`）：只能和 `inherit` 一起寫；非空的物件；鍵與值都要是 `cast` 的 role 或 `pc`；不能換成自己。
- 人情：設計書的 `owed … medium` 改 `mid`（DEFEAT_EVENTS 7 處、DATA 1 處）；不收別名。

## 7. 簡寫的戰鬥（BL7；`features/director/{body,model,run}.ts`、`features/commission/index.ts`；`event_scope.json`、`event_rule.json`）

- 指示 `fight` 沒寫 `foes` 是簡寫：`grade` 1～5、`ranks` 1～6 個 `minion`／`elite`／`boss`（`FIGHT_RANKS`、`FIGHT_MAX_FOES`、`ranksProblems`）；寫了 `foes` 不能寫 `grade`、`ranks`。
- `event_scope`、`event_rule` 的 `fight: { ranks }`（只收 `ranks`）；`fightRanksFor(k, scope)`：範圍的 → 規則的 → `DEFAULT_FIGHT_RANKS`（`minion, minion, elite`）。
- 新掛點 `director.grade`（`{ state, event }` → `{ grade } | void`，取最高）；commission 在 `state.maps.at.map === run.map` 時回答 `gradeOf(run.def.grade)`。
- `defaultFoes(k, state, event, d, setup)`（`director.fight` 的回答之後做）：等級 = `d.grade` → `setup.grade` → `director.grade` 的最高 → `areaGrade`；位階 = `d.ranks` → `fightRanksFor`；勢力 = `d.faction` → `none`，用 `enemy_pick` 的來源試抽，挑不到而 `none` 挑得到時整場退成 `none`；每一個 `{ from: 'enemy_pick', faction, grade, rank, seed: 'event/<id>/r<報告序號+1>/<i+1>' }`；`setup.grade` 也寫成這個等級。

## 8. 內海公開區、chain_only、家園（BM5、BM6、BM9）

- BM5（`features/world/{model,arrive,index}.ts`；`block.json`）：街區多 `net_zone`（小寫英數與底線）；`blockTrigger(block, point)` 對有 `net_zone` 的回 `{ point: 'enter_floor', where: { face: 'net', region: net_zone, district, block } }`；走進來（`arrive`）與每 10 格的走動都經過它。欄位不叫 `net_region`（那是網內一區的規則表的內容種類）。
- BM6（`features/director/{model,flow}.ts`；`event.json`）：`EventEntry.chain_only?: boolean`（要是布林）；`eligibleEvents` 預設略過 `chain_only: true`，`EligibleOpts.seeded` 是 true 才收；`flow.ts` 的 `event_seed` 那一條路傳 `seeded: true`。`triggers` 仍必填。
- BM7：旗標是 `story:wall_crossed`（EVENTS_CITY 那一處已改）。
- BM9（`features/home/{model,weekly,seize,index}.ts`；`home_rule.json`、`params/effect/home_seize.json`、新的 `params/condition/home_mod.json`）：
  - `DEFAULT_RENT_CREDITOR = 'hizakura'`、`rentCreditor(k)`（`home_rule.rent_creditor`，勢力查不到回 undefined）；討債的 `weekly` 的 `where` 有債權人時帶 `creditor`。
  - `home_seize` 多 `n_max`（≥ `n`〔沒寫是 1〕、≤ 20）：固定亂數（`home.seize/<分鐘>/n`）擲 `n`～`n_max` 種。
  - 條件 `home_mod { mod, base? }`：`condBase(state, base, 'here').mods.includes(mod)`。`home_has_item` 不變（只看箱子）。
  - `npc_life` 的「追他的勢力」沒做（GG-6）。

## 跟著改的既有測試

| 測試 | 改了什麼 |
|---|---|
| `engine/tests/features/M5-live.test.ts` | 事件的封閉清單逐字相等：加十一個，標題改「二十八種」 |
| `engine/tests/features/M5-commission-opinion.test.ts` | 里程碑那一拍的 `toEqual` 多 `last`、`gained`、`fought`、`alert`（第 1 段 `last: false, gained: ['tip'], fought: false, alert: 0`；第 2 段 `gained: []`） |

## 完成筆記

2026-12-05 完成（cpp-architect）。ADR 0052；不變式 2180～2191；驗收 `engine/tests/features/M7-engine-G.test.ts` 23 條全過。

**check-pack**（`--fill-legacy`）：原本的 `slice-ab-lore.pack.json` 31 個錯誤、191 個警告。把改過的 COMMISSION_TEMPLATES 用現有的 `commission_templates.convert_goals` 讀出來（40 個直播目標全過欄位表）併進同一個包的複本再查：**0 個錯誤**、232 個警告。多的 41 個警告：31 個是新進包的直播目標沒有「名稱」（和原本那 9 個一樣的提醒），10 個是 `en_*_prog_*` 網內程式沒有 `constructs`——錯誤歸零之後載入檢查才跑得到，和這張單無關（GG-12）。正式的 `out/` 要等轉換器重跑（IMP-26 或總指揮）才會變。

**和設計時不一樣的地方**
- IMP-25 建議加 `sink_range`；現有的 `track`、`lure_open` 已經夠，沒加（GG-1）。
- 29 個名字只接 11 個，其餘 18 個暫定改寫設計書（GG-2）。
- 街區的欄位叫 `net_zone`，不是 DOC-EV1 說的 region 本身（避開 `net_region` 這個內容種類）；`where` 的鍵仍是 `region`。

## 之後要接的

**轉換器（`tools/import`，IMP-26）**——驗收測試已寫好、現在會失敗：`tools/import/pending/test_m7_engine_g.py`（`cd tools/import && python3 -I pending/test_m7_engine_g.py`；放在 `pending/`，不進 `tests/` 的 discover；做完搬到 `tests/`）。

1. **簡寫的戰鬥**（`lib/ev_clauses.py`）：「戰鬥」→ `{ kind: fight }`；「戰鬥（勢力名）」→ `{ kind: fight, faction: <id> }`（勢力名用 `Names.faction`）；括號裡「一名精英」「兩個雜兵」「首領」讀成 `ranks`；括號裡其餘的敘述（「先灌再問」「其他人不出手」「神經武器」）不擋，進 notes。「對方先手」「回收員先手」目前沒有欄位，照舊進 notes。驗收：`FightShortForm` 四條。
2. **`swap`**（`defeat.py`、事件的多段）：「`$x` 換成 `$y`」→ `stage.swap { x: y }`；同一句裡的 `circles` 若剛好等於換過之後的結果就不另寫（不同才寫進那一段的 `adult_scene`，注意它會蓋在每一個有 `adult_scene` 的選項上）。驗收：`InheritSwap` 兩條（純對換的 18 處不再進 unresolved、至少一段寫出 `swap { a: b }`）。另外改了文字的（「開場改成…」「「A」改成「B」」）把設計書寫的新文字搬成這一段自己的 `text` 或那一個選項的 `text`；換登場的人的見 GG-4。
3. **橋接區**（`events.py` 第 166 行一帶）：街頭事件沒寫觸發點、位置的 block 是橋接區（`br_` 開頭，或 LAYOUTS 的 kind 是 bridge）時補 `enter_bridge`、`walk`，不是 `enter_block`。驗收：`BridgeTrigger`。
4. **`chain_only`**（`lib/ev_where.py` 或 `events.py`）：「在哪、條件」裡的 `` `chain_only: true` `` 讀成事件的 `chain_only: true`，不當 requires。驗收：`ChainOnly`。
5. **沉溺**（`lib/ev_where.py` 的 requires）：「某標籤有或深，或沉溺超過 65」→ `{ kind: lure_open, ai: <這一節的流竄 AI> }`；「沉溺 N 以上」→ `{ kind: track, track: sink, min: N }`（「以下」用 `max`）。
6. **人情**：設計書已改 `mid`；轉換器的 `owed` 若有收英文的 `medium`，不要加別名。
7. **內海公開區**：DOC-EV1 改成 `login` 的那幾件（EVENTS_CITY 2084～2167 一帶，見 DOC-EV1 第 3 節的表）在走動時發生的改寫成 `enter_floor` `where: { face: net, region: harbor｜avenue｜paradise }`；登入那一刻的維持 `login`（文件代理做，轉換器照 `where` 讀即可）。
8. **家園**（文件代理與轉換器）：「債權人那一方」寫 `$creditor`；「物品 −1～3 種」寫 `{ kind: home_seize, legal: [free, register, permit, banned], n: 1, n_max: 3 }`；「家裡有監視器」寫 `{ kind: home_mod, mod: camera }`（不是 `home_has_item`）；「過過牆」寫旗標 `story:wall_crossed`。
9. **直播目標**：`commission_templates.py` 不用改；重跑 `python3 -I tools/import/build_slice_a.py`（或整批）之後 `out/slice-ab-lore.pack.json` 的 31 個錯誤就會消失。

## 問題

### GG-1　BL2 的前提不成立：不加 `sink_range`
- **前因後果**：IMP-25 說沒有「沉溺的範圍」條件；其實 `track { track: sink, min?, max? }` 就是，而 LURE 那一整句的意思（標籤有或深，或真正的沉溺超過 65）正是 `lure_open { ai }`。136 件卡住是轉換器不認這兩種寫法。
- **選項**：(a) 不加條件，轉換器照「之後要接的」第 5 點讀；(b) 還是加 `sink_range` 當別名。
- **建議**：(a)。兩個名字做同一件事，之後寫資料的人要猜用哪個。

### GG-2　十八個直播目標是暫定改寫，玩家看到的文字也改了
- **前因後果**：引擎看不到「誰先倒」「爆炸範圍」「拿東西的人被打到」「被護送的人的生命」「把柄的品質」「偏好碰到幾個」「白蕾絲拉警報」「刪除、改動、釘住的次數」「和印記說話」「多帶一個人」「同一個連動兩份」。第 3 節的表逐條寫了改成什麼；原文留在 COMMISSION_TEMPLATES 每一段後面。好幾條改成同一種近似（`decisive_clear` 兩、三回合內、決定性那一段沒人倒下），各類型的特色變淡了。
- **選項**：(a) 維持暫定，試玩後再挑；(b) 挑幾條補引擎（建議的順序：被護送的人被打到 → 戰鬥記「被保護的單位」；誰先倒 → 戰鬥記倒下的順序與目標標記；偏好碰到幾個 → scene 收尾帶 `tastes_hit`），每一條一個小工單；(c) 拿掉這些目標，各類型只留接得上的。
- **建議**：(a)，試玩時看直播目標的手感再決定 (b) 的哪幾條。

### GG-3　新事件的近似
- **前因後果**：(1) `item_secured` 的警戒是過關那一拍的，不是「拿到東西的那一刻」；(2) `decisive_clear` 是決定性那一個階段裡每一場打贏的戰鬥，那一段打兩場會算兩次（`value_max` 的條件各自比）；(3) `decisive_without_combat` 只看現實面；(4) `goal_truth_only`（`opinion_win_with_fake` 決定性 `count_max: 0`）在輸了的時候也算達成。
- **選項**：(a) 維持；(b) (4) 另加 `opinion_win_clean`（贏了而且沒打過假料）。
- **建議**：(a)；(4) 委託輸了直播收尾本來也少拿，影響小。若要精確，(b) 是十行的事。

### GG-4　82 處「換成」只有 18 處是純對換
- **前因後果**：DEFEAT 的 82 處 unresolved 裡：18 處是「`$a` 換成 `$b`」（加上換過之後本來就會得到的 `circles`），`swap` 直接解；9 處是對換再加改文字（「「跟花火師講好」改成「跟煙火手講好」」），`swap` 加這一段自己寫選項；其餘約 52 處是改文字或**換登場的人**（「改裝師換成熔接手（`en_chrome_welder`，女性）」「保全換成替身保全（`en_kd_double`）」「圍著你的人換成女性」）。
- **選項**：(a) 改文字的由轉換器搬成這一段的 `text`／`options`；只換性別的寫 `cast` 的 `gen.gender: { default, masc }`（已支援）；換成另一個固定的人或敵人種類的，cast 多一位、那一版用 `swap` 換過去（代價：每一版都會生出那一位）；(b) 引擎加「照版本換的 cast」（`cast[].versions: { masc: { npc } }`），換人的直接寫。
- **建議**：先 (a)，IMP-26 逐筆分類出「換成另一個固定的人」有幾處；超過十處再開 (b)。

### GG-5　內海公開區的街區資料還沒有
- **前因後果**：引擎就緒（街區寫 `net_zone` 就會發 `enter_floor`），但港灣、大街、樂園島的街區與地圖還不在任何包裡；在那之前寫 `enter_floor` 的公開區事件不會發生，寫 `login` 的會。
- **選項**：(a) 開世界資料的工單畫公開區的街區（LAYOUTS 的內海段）；(b) 公開區的事件暫時兩個觸發點都寫（`enter_floor`、`login`），街區進包後拿掉 `login`；(c) 維持 `login`。
- **建議**：(a)＋(b)。

### GG-6　`npc_life` 帶「追他的勢力」沒做
- **前因後果**：`npc_life` 由 `features/npcs` 發，NPC-GEN-1 正在改那一塊，這張單不能動。
- **選項**：(a) NPC-GEN-1 之後開小工單：`npc_life` 的 `where` 多 `chaser`（被捕、欠債那幾種日子帶追他的勢力 id），事件用 `$chaser`；(b) 設計書改成固定的勢力。
- **建議**：(a)。

### GG-7　帳單的債沒有帶債權人
- **前因後果**：這張單只給房租的討債（`home` 的 `weekly`）帶 `creditor`。EVENTS_CITY 2418 行寫「債的利息是胭脂堂（`rouge`）或伊甸園（`eden`）」，但帳單規則的債只有一個債主（`bills` 的 `debt_faction`，伊甸園），帳單那邊的觸發點（`bill.settle` 的 `{ overdue }`）也沒有帶勢力；討債的事件掛的是房租那一個 `weekly`，所以現在 `$creditor` 一律是房租的債權人。
- **選項**：(a) 帳單記每一筆債的債主，討債的 `weekly` 照欠得最多的那一筆帶 `creditor`；(b) 事件的「債的利息」那一支直接寫 `eden`，胭脂堂那一支等有胭脂堂的借款再說。
- **建議**：(b)；引擎現在只有一個債主。有「向胭脂堂借錢」的系統時再做 (a)。

### GG-8　要地與任務區域沒有回答 `director.grade`
- **前因後果**：簡寫的戰鬥在委託副本裡照委託的等級、在網內照這一趟的等級，其他地方照區的等級。要地（`site.grade`）與任務區域（`area.grade`）有自己的等級，但 sites、areas 還沒回答掛點。
- **選項**：(a) sites／areas 各加五行回答（人在那張地圖上時回自己的 `grade`）；(b) 維持區的等級。
- **建議**：(a)，交 cpp-feature。

### GG-9　BM8：事件沒辦法指定 cast 的挑人規則（回覆）
- **前因後果**：`cast` 只有 `npc`、`known`、`gen`、`trigger`（家園另有 `home`）；挑誰由 `director.cast` 的回答者決定，沒有「名冊上的人」「親密度 30 以上」「關係線有下一步」這類規則。
- **選項**：(a) `cast[].pick`（例 `{ roster: true, affinity_min: 30, gate_waiting: true }`），由 npcs 回答；(b) 維持 `known` 加 `requires: affinity { key: $a, min }` 的近似。
- **建議**：現在 (b)；NPC-GEN-1 之後開 (a)。

### GG-10　BM11：沒有「委託收尾時」的效果包與「×委託等級」（回覆）
- **前因後果**：委託收尾只有自己的報酬結算；效果沒有延到收尾的外殼，數字也沒有乘委託等級的寫法（`per_grade` 只在戰鬥的難度）。`$faction`（那家企業）在委託的觸發點已經帶。
- **選項**：(a) 設計書改成當下生效（「收尾時」→ 選了就給，數字照該類型常見的等級寫死）；(b) 開工單：效果外殼 `commission_close { effects }`（commission 在 `finish` 時套）與數字的 `{ per_grade }`。
- **建議**：(a)；這類效果多半是小額，(b) 等試玩覺得需要再做。

### GG-11　別人的紅燈（不是這張單造成的）
- 最後一次（2026-12-05）跑 252 個相關的測試檔：7237 過、1 敗、1 條預期失敗。敗的是 `tests/data/M7-data-params-2.test.ts`「help 寫「只能寫一個」「二選一」的那一格」：`params/140.properties.status`、`kinds`（`detonate { status? | kinds? }` 的參數表沒寫 `x-cpp.onlyWhen`，M7-DD4 的範圍）。`npx tsc --noEmit` 0 個錯；`python3 tools/docs/check.py` 0 個問題。中途一度紅過的 `tests/data/M2-data-rules.test.ts` 的 `npc_rule` 與 `src/features/npcs/` 的型別錯（NPC-GEN-1 進行中）最後一次都已經綠。

### GG-12　check-pack 錯誤歸零之後多出 10 個警告
- **前因後果**：31 個錯誤擋住時，載入檢查沒有跑完；歸零之後多出 10 個「網內的程式（`en_*_prog_*`）沒有寫 `constructs`」的警告。是敵人資料的問題，原本就在。
- **建議**：交敵人資料的下一批（cpp-data）補 `constructs`，或確認程式類本來就不打人（那就讓檢查略過 `prog` 類）。

## 總指揮審定（2026-12-05）
- GG-1：維持，不加 `sink_range`；轉換器讀 `track` 與 `lure_open`（IMP-26）。
- GG-2：維持 18 條暫定改寫，列進總表；試玩後再挑幾條補引擎。
- GG-3：維持近似；`opinion_win_clean` 先不做。
- GG-4：照建議。轉換器搬文字、換性別寫 `gen.gender`；換固定的人超過十處再開「照版本換的 cast」（IMP-26 計數）。
- GG-5：內海公開區的街區資料併進切片 C；在那之前事件兩個觸發點都寫（`enter_floor` 加 `login`）。
- GG-6：NPC-GEN-1 之後開小工單，`npc_life` 的 `where` 加 `chaser`。
- GG-7：事件直接寫 `eden`（收束）。
- GG-8：要地與任務區域回答 `director.grade`，併進 M7-engine-H。
- GG-9：維持近似；`cast[].pick` 排在 NPC-GEN-1 之後。
- GG-10：採用。設計書改成當下生效，不開 `commission_close`／`per_grade`；DOC-EV2 的 BN3 固定值就是最終寫法，從 engine-H 拿掉。
- GG-11：DD4 的參數表紅燈交 DD4。
- GG-12：10 個網內程式補 `constructs`，交敵人資料小單（切片 C 前）。
