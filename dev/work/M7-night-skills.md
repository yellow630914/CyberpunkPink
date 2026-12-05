# M7-night-skills（夜課技能的七種用法、被動併進共鳴、觸發與反應、場景的條件、計時的效果、連接技能另外的規則、落款、體位的每回合與條件；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`、`engine/src/core/battle/`、`features/combat`、`features/abilities`**；介面、轉換器、別的功能要接的列在文末「之後要接的」）
- 目標：AUDIT-skills 的 AUD-S3（30 個非連接的夜課技能）、AUD-S7（11 個連接技能多的那一句）、AUD-S9（3 個體位）、AUD-S8 歸這張的那一筆，全部照原文的機制寫得進資料、在場景裡照寫的生效。
- 來由（都已審定）：`dev/work/AUDIT-skills.md` 開頭（AQ6 開這張、AQ8 抱起來恢復原文）、AUD-S3、AUD-S7、AUD-S8、AUD-S9 四節與逐筆清單；dev/project.md「技能保留機制」。
- 原則：L6 的功能之間只透過登錄表與掛鉤；現實與內海同一套場景（M4-scene-net）。數字照 NIGHT_LESSONS 原文，全部暫定。
- 規格出處：LEWD_SYSTEM 3.5 節、10.5 節（新）；NIGHT_LESSONS 各分支的技能表與「補充規則」第 2、5 條、「體位一覽」；DATA 3.1、3.2 節；dev/work/M4-nightclass.md、M4-night-resonance.md；新的 dev/adr/0050。
- 可以改的路徑：`engine/src/features/scene/**`；`engine/data/schemas/{night_skill,night_resonance,position}.json`、`engine/data/schemas/params/condition/scene_*.json`、`engine/data/schemas/params/index.ts`；`engine/tests/**`；`docs/systems/{DATA,LEWD_SYSTEM}.md`、`docs/content/NIGHT_LESSONS.md`；`dev/**`；`docs/log/DECISIONS.md`。
- 不可以做的事：改 `ui/`（含 `ui/src/stores/engine.ts`）、`tools/import/`；動 DD2 的範圍（`core/battle/`、`features/combat`、`features/abilities`）；寫舊存檔的遷移；commit、stash、開 PR。
- 同時進行的工單：M7-DD2（同一天先做完）、文件代理（DOC-EV1）、匯入。同檔只做小塊的編輯。
- 驗收測試：`engine/tests/features/M7-night-skills.test.ts`（不變式 2500～2517）。
- 只跑：這個測試檔，與引用 `features/scene`、`features/nightclass`、`night_skill`、`night_resonance` 的 features、whitebox、boundary、probe、smoke、shell 測試；`tests/data/schemas.test.ts`、`tests/data/M7-data-params*.test.ts`、`tests/data/M2-data-rules.test.ts`、`tests/data/M4-data-rules.test.ts`、`tests/smoke/invariants-doc.test.ts`、`tests/core/layers.test.ts`；`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 用法 `scene.use`

`night_skill.scene.use`：`link`（不寫就是它）、`passive`、`reaction`、`talk`、`active`、`stance`、`item`（`skills.ts` 的 `NIGHT_USES`）。

| 用法 | 格式照 | 收的鍵 |
|---|---|---|
| `link` | `readSceneDef`（model.ts）＋ `linkExtras` | `LINK_SCENE_KEYS`：原本的 `ap`、`my_part`、`their_part`、`as_part`、`on_use`、`link`、`positions`、`match_bonus`、`needs`、`double`、`solo`，加第 10 節的鍵。多的鍵報「scene.<鍵>：連接的技能只能寫 …（別的用法要寫 scene.use）」 |
| `passive` | `resonanceSceneProblems(s, true)`（night.ts） | `PASSIVE_SCENE_KEYS`：`use`＋共鳴的鍵＋ `on`、`part_bonus`、`talk_link`、`focus`；不收 `ap`、`needs` |
| `reaction` | `readUseDef`（skills.ts） | `use`、`ap`（預設 0）、`needs`、`limit`、`at`（必填）、`effect`（必填）、`solo` |
| `talk` | 同上 | `use`、`ap`、`needs`、`limit`、`talk_fit`、`goal_add`、`effect`、`pick`、`solo` |
| `active` | 同上 | `use`、`ap`、`needs`、`limit`、`to`、`on_use`、`effect`（必填）、`pick`、`solo` |
| `stance` | 同上 | `use`、`ap`、`needs`、`while`（必填）、`on_target`、`solo` |
| `item` | 同上 | `use`、`ap`、`needs`、`limit`、`on_use`、`effect`、`self_ok`、`solo` |

- `sceneDefOf` 對非連接的回一份沒有部位的 `SceneDef`（`ap`、`needs`、`solo` 照 scene；被動 `ap` 0、`solo: 'ok'`），`def.use` 是用法、`def.ud` 是 `readUseDef` 讀好的那一份（被動沒有）。
- 「深」：連接照舊 `deep.on_use`、`deep.link`；非連接寫 `deep.scene`（整份換掉，`use` 要一樣；`sceneFor` 選這個人用的那一份）。
- `kernel` ready 的體位引用檢查（`index.ts`）只查連接的技能。

## 2. 被動（`use: passive`）

- `resonanceOf(k, state, id, solo)` 收完共鳴之後收這個人會的被動技能（`knownSkills`），同一個 `mergeScene`；`Resonance` 多 `on`、`part_bonus`、`talk_link`、`focus`、`passives`。
- 共鳴一起擴充：`opening` 可以是陣列、每一筆可以帶 `when`；`per_round` 帶 `when`（每個對象各判斷）與 `effect.goal`（只算一次）；`link_bonus` 帶 `when`；`reveal` 多 `sensitive`、`parts`、`tag_or_sensitive`、`load_band`（可以寫陣列）；`once` 多 `free_talk`（每回合第一次說話不花行動點，單人也生效）。
- 被動被施展：`blocks` 回「「X」是被動的技能：學會就生效，不用施展。」；反應回「「X」是反應的技能：時機到了自己會用上。」（行動點不夠那一句拿掉）。選單（`sceneView` 的 skill choices）不列被動與反應。

## 3. 觸發（被動的 `on`）

`on: [{ at, when?, effect }]`；`at`：

| at | 什麼時候 | 對方（`when` 的 vs、`effect` 的對象） |
|---|---|---|
| `restrain` | 自己克制之後 | 連著自己的第一個人（沒有就是這一圈第一個別人） |
| `climax` | 自己高潮時 | 讓自己高潮的人 |
| `talk` | 自己說話之後（含說話的技能） | 說話的對象 |
| `first_basic` | 每回合第一次主導或挑逗（記座位 `first_basic`） | 行動的每個對象各一次 |
| `dominate` | 每次主導 | 行動的每個對象各一次 |

每一條成立的做一次 `applyFx`，記一拍 `night.passive { skill, at, …這一下的數字 }`。

## 4. 效果 `SceneFx`（觸發、反應、說話、主動、道具共用）

`my_load`、`their_load`、`linked_load`（骰或骰的陣列，負的是減輕）、`fit`、`linked_fit`、`circle_fit`、`init`、`goal`、`climax_init`、`next_dominate_dice`、`afterglow`、`restrain_full`、`cancel`、`halve`、`take_switch`、`any_part`（true）、`extra_part`、`reveal`（`sensitive`、`parts`）、`fx`（第 8 節）。`applyFx` 的順序：對象的感載與契合、主動權、餘韻、揭露 → 連著的 → 這一圈的 → 自己的感載 → 目的 → 自己的旗標 → 有回合數的效果。`cancel`、`halve`、`take_switch` 只給反應用（由呼叫的地方處理）。

## 5. 反應（`use: reaction`）

`react(at, reactors, by)`：`reactors` 裡第一個（不是 `by`、還在這一圈）有、標籤在、行動點夠、次數還有、`needs` 成立（vs 是 `by`）的反應技能做一次：花行動點、`markUsed`、記一拍 `night.reaction { skill, at, … }`。

| at | 掛在哪裡 | 誰可以反應 | 效果 |
|---|---|---|---|
| `their_switch` | 切換體位（`perform` 的 switch） | 這一圈其他人 | `take_switch`：主動權加完到 50 以上，這一次不換、他拿到一次不花行動點的切換（座位 `free_grant`，記一拍 `night.take_switch`）；沒到 50 照換 |
| `load_cap` | `hurt`（每回合的結算不算） | 被打的人 | `halve`：這一下減半 |
| `their_restrain` | `restrain` | 連著克制的人的人 | `cancel`：這個克制無效（拍子 `restrain` 的 `data.cancelled`），其餘照 `effect` 對克制的人做 |

## 6. 說話、主動、道具

- **說話**：`night()` 交給 `talk(w, t, input, skill)`：建立說話的連接、說話的部位照舊；契合照技能的 `talk_fit`（沒寫照規則＋被動的 `rules`）、外面給的結果夾在技能的表的範圍；目的的進度另外 `goal_add`；之後做 `effect`、被動的 `talk` 觸發。
- **主動**：`to: links`（連著的每個人；沒有連接擋下）、`circle`（這一圈每個別人）、`self`、`target`。`on_use` 與 `effect` 合起來（`withOnUse`），「對象的那一份」（`splitFx`）每個對象各做一次、自己的那一份做一次；記一拍 `night.active { id, … }`。
- **道具**：預設 `to: target`；`self_ok` 而且 `target` 是自己、或單人時用在自己身上（給對方的感載算在自己身上）；記一拍 `night.item`。
- `pick: 'their_tag'`：選對方「有」的一個標籤（`pickTags`）；輸入多 `tag`；選項 id 是 `<技能>:<標籤>`；沒有可以選的擋下「X 沒有可以選的標籤。」、給錯的擋下「X 沒有「Y」這個標籤。」；沒給 `tag`（AI 的合法行動、NPC）用對象的第一個標籤。
- `limit { scene?, round? }`：用完擋下「這一場已經用過 N 次了（每場 M 次）。」／「這一回合已經用過了（每回合 M 次）。」。

## 7. 姿態（`use: stance`）

- `while { no?, init_drift?, load_mult?, linked_fit? }`；開著記在座位 `stances: [{ id, by }]`（放在對象身上時記在對象的座位、`by` 是自己）。
- `no` 的行動擋下（「開著「X」：不能 Y。」）；`init_drift` 每回合對每個別人、`linked_fit` 連著他的每個人每回合（`stanceRound`）；`load_mult` 乘進受到的感載（`loadMultOf`）。
- 開著的再用一次是收起（不花行動點，選項名「收起「X」」）；`on_target` 寫了才可以放在對象身上，對象要符合（不符合擋下「X 不符合：這個姿態放不到他身上。」）。

## 8. 有回合數的效果（座位 `fx`）

`fx: [{ kind, on?, value?, tag?, rounds?, uses? }]` → 座位 `SeatFx { kind, by, value?, tag?, until?, uses? }`（`until = 這一回合 + rounds − 1`）。

| kind | 要寫 | 效果 |
|---|---|---|
| `load_mult` | `value`（0 以上） | 受到的感載乘它 |
| `borrow_tag` | `tag` | 對方用掛這個標籤的技能時，算你也有（`match_bonus` 等照「有」算） |
| `watched_x2` | — | 被動 `per_round` 的 `if: watched` 那幾筆加倍 |
| `only_yield` | — | 下一個行動只能迎合（換檔可以）；迎合之後用掉 |
| `restrain_mult` | `value` | 下一次克制的效果乘它；用掉一次 |
| `skill_fit` | `value`（整數） | 用技能時契合多這麼多（說話的技能也算） |
| `wear_style` | `tag` | 算是穿著那個風格：條件 `style`、`skin_style`、`scene_style_match` 在場景裡成立 |

`tag: '@pick'` 換成選的那一個。回合結算最後拿掉過期的、用完的（沒有了刪掉 `fx`）。

## 9. 場景的條件 `scene_*`

| kind | 參數 | 看什麼 |
|---|---|---|
| `scene_init` | `min?`、`max?`（至少一個；0～100） | 自己對 vs 的主動權（NPC 那一邊是 100 減 `pairs[x].init`） |
| `scene_nature` | `is` | 這一場的性質 |
| `scene_role` | `is` | 自己的身分（NPC 是對調過的） |
| `scene_goal` | `is` | 這一場的目的 |
| `scene_occasion` | `is` | 開場的設定 `occasion`（請客 `treat`、還人情 `favor`……） |
| `scene_place` | `is`（`private`、`public`、`outside`） | 開場的設定 `place_kind`（沒給是 `private`） |
| `scene_watched` | — | 有人在看：有觀眾（開場給的 `audience` 或直播開著）、或這一圈三個人以上 |
| `scene_vs_exp` | `than`（`less`、`more`）、`key?`（`times`、`partners`） | vs 的性經歷比自己少或多 |
| `scene_vs_tag` | `tag`、`deep?` | vs 有這個標籤（深） |
| `scene_style_match` | — | vs 的標籤和自己身上的風格一致（含 `wear_style`） |
| `scene_body` | `is`（`mismatch`、`same`） | vs 的身體與外表不同；或和自己同一種身體 |
| `scene_skin` | — | 在內海、身上有化身（`deck.avatar`） |

- 都註冊進 `k.conditions`（`validate` 是 `sceneCondProblems`、`describe` 是 `SCENE_COND_TEXT`），場景以外一律不成立；格式錯的在載入時擋下（訊息有前綴）。
- 看對方的 `VS_CONDS`（`scene_init`、`scene_vs_exp`、`scene_vs_tag`、`scene_style_match`、`scene_body`）可以寫 `vs`；沒寫時技能的 `needs` 填這一次的對象（`withVs`），一對一是另一個人、主角在多人裡是任何一個還在的人、NPC 是主角。
- 開場的設定（`SceneSetup`）多 `occasion`、`place_kind`、`focus`（主角開場指定的部位：`{ 對象: 部位 }`）；`opening.when` 用開場前拼的一份（`openingScene`）判斷。
- 參數表 `engine/data/schemas/params/condition/scene_*.json` 十二張。

## 10. 連接技能另外的規則（AUD-S7）

| 鍵 | 格式 | 效果 |
|---|---|---|
| `limit` | `{ scene?, round? }` | 每場、每回合最多幾次 |
| `once_per_target` | `true` | 這一場對每個對象一次（擋下「這一場已經對 X 用過「Y」了（每個對象一次）。」） |
| `their_part` | `"by_target"` | 接對方哪個部位由對方選：他最敏感、這個體位接得到的那一個（`byTargetPick`） |
| `targets` | `2`（要兩個以上的 `my_part`） | 第一個部位接對象、第二個部位接另一個人（`secondTarget`），他另外受到用出去的那一下、契合各算一次、另接一條 |
| `their_next_restrain` | 0 以上、小於 1 | 對方下一次克制的效果乘它（記成對方的 `restrain_mult` 一次） |
| `part_bonus` | 同被動 | 用過之後這一場生效（座位 `bonus`，`src` 是技能） |
| `mark` | 1 以上的整數 | 落款（第 11 節） |
| `favorite` | `true` | 借過一下（第 11 節） |
| `on_use.afterglow` | 不是 0 的整數 | 對方的餘韻加減幾層 |
| `on_use.service` | 1 以上的整數 | 座位 `service` 加這麼多，結束時加進那個人的 `sex_record.service_times` |
| `on_use.fit_if` | `{ when, fit }` 或陣列 | 第一個成立的（vs 是對象）把用出去的契合換成 `fit` |
| `on_use.reveal` | `"sensitive"` | 先揭開對方最敏感的部位（座位 `revealed`），這一下接的就是它時 `revealed` 的部位加成也算 |

道具（`item.scene`）不收這些鍵（寫了報「道具不收這個鍵（夜課技能才有）」）。次數只在用到 `limit`、`once_per_target`、`mark`、`favorite` 的技能上記（座位 `used`）。

## 11. 場景以後：落款、借過一下、服務

- **落款**：`end.ts` 對每個座位 `used` 裡帶 `mark` 的技能，在每個用過的對象身上寫 `actor.ext.night_mark = { by, fit, skill }`（一個人一筆，換掉別人的）；失憶、略過不寫。`openingFit` 讀它：對方帶著主角的、或主角帶著對方的落款，這一對開場契合 `+fit`。
- **借過一下**：`Closing.sex_record[i]` 多 `favorite: true`；`favoritesOf` 只在主角這一場對那個人用過帶 `favorite` 的技能、和他的評價是最高一級時收（寫進那個人 `sex_record.favorite = 主角`）；其餘留提醒、不收。
- **服務**：座位 `service` 加進 `service_times`。

## 12. 逐筆清單（45／45 寫得出）

**AUD-S3 三十筆**（NIGHT_LESSONS 的行號；寫法是 `scene` 的內容，數字照原文）：

| 行 | 技能 | 用法 | 寫法 |
|---|---|---|---|
| 52 | 目光不放 | passive | `reveal: ['tag_or_sensitive', 'load_band']`、`rules { 'talk_fit.fail': 2, 'talk_fit.fumble': 5 }`（說話最低 0） |
| 75 | 再忍一下 | passive | `load_cap: 8`、`on: [{ at: 'restrain', effect: { my_load: [-2] } }]` |
| 129 | 這次算我的 | passive | `opening { fit: 6, when: [any(scene_nature trade, scene_occasion treat/favor)] }` |
| 145 | 咬牙忍住 | passive | `on: [{ at: 'restrain', effect: { restrain_full: true, next_dominate_dice: 1 } }]` |
| 182 | 有人在看 | passive | `per_round [{ if: 'watched', effect: { fit: 1 } }]`、`on: [{ at: 'first_basic', when: [scene_watched], effect: { their_load: ['1d3'] } }]` |
| 188 | 對著鏡頭笑 | passive | `on: [{ at: 'dominate', when: [any(scene_watched, scene_place public)], effect: { their_load: ['1d3'] } }]`、`per_round` 同條件 `fit: 1` |
| 203 | 整夜開麥 | passive | `once { kind: 'free_talk' }`、`talk_link { their_load: '1d3' }` |
| 233 | 讓我看看你 | passive | `opening { fit: 3, when: [any(scene_body mismatch, scene_body same)] }`、`reveal: 'parts'` |
| 247 | 開震動 | passive | `part_bonus [{ at: 'cyber', side: 'mine', their_load: '1d3' }, { at: 'cyber', use_fit: 3 }]` |
| 262 | 只看這裡 | passive | `focus: true`、`part_bonus [{ at: 'focus', their_load: '1d6', use_fit: 3 }]` |
| 292 | 看我穿這樣 | passive | `opening [{ fit: 3, if: 'own_style' }, { fit: 3, if: 'own_style', when: [scene_style_match] }]` |
| 300 | 不可以喔 | passive | `on: [{ at: 'restrain', effect: { linked_load: '1d6', linked_fit: 2 } }]` |
| 307 | 今晚的客人 | passive | `opening { init: 15, when: [any(scene_nature work, scene_role worker)] }`、`per_round [{ when: [scene_goal please], effect: { goal: 5 } }]` |
| 324 | 要看好喔 | passive | `on: [{ at: 'climax', when: [scene_watched], effect: { init: 20, linked_fit: 6 } }]` |
| 325 | 我不會認輸的 | passive | `on: [{ at: 'restrain', effect: { fit: 4 } }, { at: 'climax', when: [scene_init max 29], effect: { linked_fit: 8 } }]` |
| 326 | 用這個聲音叫你 | passive | `rules`（同目光不放）、`on: [{ at: 'talk', when: [scene_skin], effect: { their_load: '1d6' } }]` |
| 60 | 換我在上面 | reaction | `ap: 2, at: 'their_switch', limit { scene: 1 }, needs [scene_init max 49], effect { init: 20, take_switch: true }` |
| 61 | 讓我喘一下 | reaction | `ap: 1, at: 'load_cap', limit { scene: 2 }, effect { halve: true }` |
| 138 | 不准停 | reaction | `ap: 1, at: 'their_restrain', limit { round: 1 }, needs [any(scene_init min 70, scene_nature captive/forced)], effect { cancel: true, their_load: '1d6' }` |
| 67 | 說悄悄話 | talk | `talk_fit { critical: 12, success: 8, fail: 3, fumble: 0 }, goal_add { info: 10 }, solo: 'audience'` |
| 197 | 照那本來演 | talk | `ap: 2, pick: 'their_tag', effect.fx [borrow_tag self @pick 4 回合, skill_fit self 3 4 回合]` |
| 308 | 立正 | talk | `needs [scene_init min 60], effect { fit: 4, init: 5, fx [only_yield target uses 1] }` |
| 317 | 換成你喜歡的 | talk | `ap: 2, pick: 'their_tag', effect { fit: 8, fx [wear_style self @pick] }` |
| 84 | 一起去 | active | `to: 'links', limit { scene: 1 }, on_use { their_load: ['3d6'], fit: 8 }, effect { climax_init: 15 }` |
| 204 | 全場都看過來 | active | `to: 'circle', limit { scene: 1 }, on_use { their_load: ['2d6'], fit: 6 }, effect.fx [watched_x2 3 回合], solo: 'audience'` |
| 248 | 多長一個 | active | `ap: 0, to: 'self', limit { scene: 1 }, effect { extra_part: 'tail' }` |
| 263 | 都可以 | active | `to: 'self', limit { scene: 1 }, effect { any_part: true, circle_fit: 10 }` |
| 309 | 變身 | active | `to: 'self', limit { scene: 1 }, effect { my_load: ['-3d6'], linked_fit: 6, init: 10, fx [wear_style self <風格>] }` |
| 249 | 聽你擺佈 | stance | `while { no: ['dominate', 'tease'], init_drift: -5, load_mult: 0.75, linked_fit: 3 }`、`on_target [any(人偶、機娘的標籤、人偶晶片), bridge docility min 60]`；深：`deep.scene` 的 `linked_fit: 4` |
| 190 | 媚香 | item | `self_ok: true, on_use { fit: 4 }, effect.fx [load_mult target 1.25 3 回合]` |

**AUD-S7 十一筆**（連接本身照原文，多的那一句）：82 抱進懷裡 `on_use.afterglow: -1`、`once_per_target`；120 我來教你 `needs [any(scene_vs_exp less, scene_init min 50)]`；121 你說哪裡就哪裡 `their_part: 'by_target'`、`needs [scene_init max 49]`；128 牽著走 `their_next_restrain: 0.5`；130 留個手印 `on_use.fit_if { when: [not(scene_vs_tag 痛)], fit: -6 }`；136 一手一個 `targets: 2`；137 落款 `mark: 5`；144 借過一下 `limit { scene: 1 }`、`favorite`；175 再一口、293 歡迎回來主人 `on_use.service: 1`；299 聽診 `on_use.reveal: 'sensitive'`、`part_bonus [{ at: 'revealed', their_load: '1d3' }]`。

**AUD-S9 三筆**：113 膝上 `per_round { a: { fit: 1 } }`；356 抱起來 `per_round { a: { load: 1 } }`、`mult.a` 回 1.0（AQ8）；196、355 靠牆 `requires [{ kind: 'scene_place', is: ['public', 'outside'], text: '只在場所外或公共場所換得過去。' }]`。

**AUD-S8 歸這張的一筆**：90 說悄悄話（日常）——M7-DD7 接上（GNS-1 (a)；dev/work/M7-DD7.md、dev/adr/0055 第七節）：夜課那一筆寫 `outside: { cap: 1, kind: 'daily', daily: { kind: 'whisper', on: 'scene_end', do: [{ kind: 'condition', id: 'cd_whisper', vs: '$with' }], fit_min: 60, fit_do: [{ kind: 'npc_news', npc: '$with', tell: true }] } }`（狀態表「枕邊話」：下一次對那個人的調查或交涉 +2；契合 60 是合拍；每場一次是場景結束一次）。開震動（內海）`react.damage −8` 照現有的 abilities 鍵寫得出，不是這張的範圍。

## 13. 體位（AUD-S9）

- `position.per_round { <位置>: { fit?, load? } }`：每回合照這個人的位置加契合（主角是和這一圈每個人的、NPC 是和主角那一對的）與自己的感載（`positionRound`，拍子 `position.per_round`）；格式查位置要在 `roles`、值要是整數、至少寫一個。
- `position.requires`：條件的陣列（看要換的人，`scene_*` 可以用）；不成立擋下切換，原因句用條件的 `text`（都沒寫是「「X」在這裡換不過去：場所或條件不合。」）。

## 14. 資料與欄位表

- `night_skill.json`：`scene.use` 與七種用法的鍵（`x-cpp.onlyWhen` 照 `use`）、連接多的鍵、`deep.scene`；例子補被動（含 `opening` 只寫 `init`、`part_bonus` 只寫 `fit`／`use_fit`）、反應、說話、主動、姿態、道具、連接多的鍵、由對方選。
- `night_resonance.json`：`when`、`per_round.effect.goal`、`reveal` 陣列、`opening` 陣列、`once.kind: free_talk`。
- `position.json`：`per_round`（`fit`、`load` 互相 `requiredWhen`）、`requires`；例子補膝上式與分開寫的 `per_round`、靠牆式的 `requires`。
- 參數表：`params/condition/scene_*.json` 十二張進 `PARAM_TABLES`。「至少寫一個」的格寫 `requiredWhen`（`part_bonus` 的 `their_load`／`fit`／`use_fit`、`opening` 的 `init`／`fit`、`per_round` 的 `fit`／`load`）。

## 15. 跟著改的既有測試（M7-red-sweep RS2）

**沒有。** 檢查過的逐字相等：`EMPTY_RESONANCE` 與 `resonanceOf` 的形狀（只多鍵，既有測試用 `toMatchObject` 或只讀特定欄）、`sceneView` 的 skill choices（只有會非連接技能的人才多選項）、`PARAM_TABLES` 的涵蓋（新的十二種都有表）、欄位表的 (b)～(h)、`conditions.kinds()`（既有測試都是 `toContain`）。座位與場景的新欄位只在用到時寫，既有的場景存檔逐字相等的測試不受影響（不變式 2517）。

## 16. 不變式（2500～2517）

見 dev/invariants.md「M7-night-skills」一節。2482～2499 是跳號（M7-DD2 用到 2481），佔位列在「M7 平行工單留下的空號」。

## 17. 文件

- DATA 3.1：`scene` 表加 `use`；「連接技能另外的規則」一段；非連接的用法一張表；`effect` 與計時效果的詞彙；場景的條件；「深」。DATA 3.2：`per_round`、`requires` 兩列。
- LEWD_SYSTEM 10.5（新）：技能的用法。
- NIGHT_LESSONS「補充規則」第 2 條（牽著走寫 `their_next_restrain: 0.5`）、第 5 條（新：用法與寫法指到 LEWD 10.5、DATA 3.1、本工單第 12 節）。
- DECISIONS 一行。

## 完成筆記

2026-12-05 完成（cpp-architect）。ADR 0050；不變式 2500～2517；驗收 `engine/tests/features/M7-night-skills.test.ts` 47 條全過。

**改了什麼**
- 新檔 `features/scene/skills.ts`：用法、效果 `SceneFx` 的格式與讀法、觸發、部位的加成、`readUseDef`、場景的條件（`SCENE_CONDS`、`sceneCondProblems`、`sceneCondHolds`、`withVs`）、`loadBand`、`mostSensitive`、落款 `markOf`。
- `night.ts`：`resonanceOf` 收被動（`mergeScene`）、`resonanceSceneProblems`、`PASSIVE_SCENE_KEYS`、`sceneFor`、`condEnv`、`openingOf` 的 `when`、`revealFor` 的新揭露、`deep.scene`。
- `model.ts`：`SceneDef` 的新鍵與 `linkExtras`、`LINK_SCENE_KEYS`、`nightSceneProblems` 照用法分、`sceneDefOf` 的非連接、`PositionEntry.per_round`、`requires` 與格式、座位與場景的新欄位、`openingScene`、`openingFit` 讀落款。
- `play.ts`：`cenv`、`applyFx`、`fire`、`react`、`stancesOf`、`loadMultOf`、`pickFocus`、`partBonuses`、`usedCount`、`night`、`stance`、`useBlocks`、說話改寫、連接的 `use` 多第 10 節、克制與主導的觸發與反應、切換的反應與 `requires`、每回合的部位加成、說話的連接、姿態、體位的 `per_round`、計時效果的清理。
- `view.ts`：`PersonView.load_band`、`revealed`、`stances`、`focus`；skill choices（被動與反應不列、姿態開關、說話的部位、選標籤）。`close.ts`：`favoritesOf`、`sex_record.favorite`。`end.ts`：服務、最喜歡的人、落款。`index.ts`：`SceneSetup` 的 `occasion`、`place_kind`、`focus`，十二種條件的註冊，`startProblems` 的揭露帶部位。
- 欄位表、參數表：第 14 節。文件：第 17 節。

**驗證**：`python3 tools/docs/check.py` 0 個問題。`npx tsc --noEmit`：scene 與這張動到的檔案無錯；最後一次跑時有 4 個錯在 `features/npcs/generate.ts`、`features/world/index.ts`（別的代理正在改，不是這張的）。相關測試（引用 scene、nightclass、夜課的 44 個檔，加上欄位表、參數表、invariants-doc、layers）48 個檔 1909 條，紅 5，都不是這張的：`npc_rule` 的資料與預設（npcs 正在改）、參數表 `params/140` 的 onlyWhen 與戰鬥新效果的參數表（戰鬥那邊正在加）、`M2-scene`「六十個種子」在滿載時超過自己的 60 秒逾時（單獨跑 29 秒過；同一條在這張之前的版本單獨跑 36 秒，不是這張變慢）。

**和設計時不一樣的地方**
- 反應不問玩家，自動用上（ADR 0050 第四節；GNS-3）。
- 「換我在上面」的「改由你選」做成「這一次不換、你拿到一次不花行動點的切換」（GNS-6）。
- 「連著你的」在多人裡近似成「和你有連接的每個人」（`linkedWith`），不分是誰接誰（GNS-8）。
- `scene_skin` 看「在內海、身上有化身」：引擎沒有「戴著 SKIN」這個狀態以外的旗標（GNS-9）。

## 之後要接的

**轉換器（`tools/import/`，cpp-data）**
- 夜課技能還沒有轉換；轉的時候照第 12 節對照：技能表的「用法」欄 → `scene.use`；被動的效果欄 → 共鳴的鍵＋ `on`、`part_bonus`、`talk_link`、`focus`；「深」欄：連接寫 `deep.on_use`、`deep.link`，其餘寫 `deep.scene`（整份，用法一樣）。標籤名（痛、人偶、魔法少女……）換成 `tendency_tag` 的 id。
- 體位：膝上 `per_round { a: { fit: 1 } }`、抱起來 `per_round { a: { load: 1 } }` 與 `mult.a: 1.0`（AQ8）、靠牆 `requires`（第 12 節）。
- 會開成人場景的內容（事件的 `adult_scene`、委託、場所）：寫 `occasion`（請客 `treat`、還人情 `favor`……）與 `place_kind`（`public`、`outside`；私人可以不寫）。`director` 的 `adult_scene` 收任意鍵，原樣交給場景，格式在開場時查。

**介面（`ui/`，cpp-ui；不改 `ui/src/stores/engine.ts`）**
- `AdultSceneScreen.vue` 的 `withTarget`：姿態的選項 `input` 已經帶 `target`（自己或對象），**已經寫了 `target` 的 input 不要蓋掉**；不然開在自己身上的姿態會被放到選中的對象身上（要 `on_target`，多半擋下）。
- skill 的選項多三種：說話的技能（要選說話的部位，和說話一樣）、選標籤的（id `<技能>:<標籤>`，`input.tag`）、姿態（名字「收起「X」」時 `ap` 是 0）。都直接用 `choice.input`。
- `PersonView` 新的四個鍵：`load_band { id, name }`（感載在哪一段，取代數字或另外標）、`revealed`（揭開的部位 id，部位列表上標出來）、`stances`（開著的姿態）、`focus { id, name }`（主角開場指定的部位）。
- 新的拍子：`night.passive`、`night.reaction`、`night.take_switch`、`night.active`、`night.item`、`night.stance`、`position.per_round`；說話的技能照舊是 `talk`（`data.id` 是技能、`data.tag` 是選的標籤）；`restrain` 的 `data.cancelled`。紀錄的圖示與篩選照「技能」那一類。
- 開場（選對象的那一頁）可以給 `focus { 對象: 部位 }`：只在主角會「只看這裡」時有意義；不給是最敏感的部位。

**別的功能**
- **cyberware**（cpp-feature 小單）：`scene.body` 掛點回答義體加的部位時，順便回答 `tags: { <部位>: ['cyber'] }`；現在沒有人回答，被動的 `part_bonus { at: 'cyber' }`（開震動）只在 `actor.ext.scene.part_tags` 寫了的時候成立（GNS-4）。
- **shell 的 AI**：`scene_turn` 的合法行動（`sceneBrief.ts` 的 `legalMoves`）已經會列非連接的技能（被動、反應被 `blocks` 擋掉）；選標籤的技能沒給 `tag` 時引擎用對象的第一個標籤。收尾 `sex_record` 的 AI 輸出可以多 `favorite: true`（任務的 schema 與提示要加一句；不加也只是沒有人記成最喜歡的人）。
- **abilities**（DD2 的範圍，排在之後）：AUD-S8 的「說悄悄話（日常）」（GNS-1；M7-DD7 已接上，資料照第 12 節 AUD-S8 那一筆寫）；開震動（內海）`react.damage −8`（照現有鍵，搬資料時寫）。
- **事件、委託、場所**（cpp-feature）：`place_kind` 沒寫時可以從地點推（GNS-9）。

## 問題

- **GNS-1：說悄悄話（日常）沒接。** 前因：AUD-S8 給這張的是「scene 結束的掛點給技能」，加值用 B 的暫時狀態（E11，`condition` 帶對那個人的檢定修正），近況用 `npc_news`。場景這一邊已經有：`activity.end` 的 `result` 帶 `with`、`rating`、`pairs`（每個人的評價）。缺的兩塊都不在 scene：(1) 誰聽 `activity.end` 給「主角會這個技能」的效果——技能延伸到場景以外的效果是 `features/abilities/outside.ts` 的 `night:<id>`，DD2 正在動，這張不能碰；(2) 「對同場一個人的調查或交涉 +2」要 B 的暫時狀態能指定「對誰」，現在的 `condition` 沒有對象。後果：這一筆寫不進去（44／45）。選項：(a) 排一張 cpp-feature 小單：abilities 的 `night:` 外延多一種觸發 `on: 'scene_end'`（聽 `activity.end` 的 `kind: 'scene'`），效果給一個帶 `vs` 的暫時狀態，近況照評價給 `npc_news`；B 的 `condition` 加 `vs`；(b) 在 scene 的結算直接做（scene 要 import abilities 與 B 的東西，違反分層）；(c) 改寫成場景裡的說話（`goal_add.info`），丟掉日常的那一半。**建議** (a)，排在 DD2 之後；scene 不必再改。
- **GNS-2：被動不看「有沒有那個標籤」。** 前因：被動和共鳴同一套，學會就生效；連接技能掛的標籤只在「對方也有」時給 `match_bonus`。後果：標籤被關掉（內容篩選）時技能不出現（`knownSkills` 已濾），但標籤從「有」掉回沒有時，學過的被動照樣生效。選項：(a) 照現在；(b) 被動要自己的標籤是「有」或「深」才生效（`resonanceOf` 多一個檢查）。**建議** (a)：夜課的學習條件已經看標籤，學會了就是你的功夫；要 (b) 只改 `resonanceOf` 一處。
- **GNS-3：反應不問玩家。** 前因：反應是「時機到了才用」；問玩家要場景能暫停等回覆，AI 的回合、存檔、選單都要多一種狀態。後果：主角會「讓我喘一下」時，每場前兩次被推到上限一定會用掉（花行動點），玩家不能留著。選項：(a) 照現在；(b) 座位加「反應開關」（每個反應技能一個，預設開），選單多一個切換、不花行動點；(c) 真的暫停等回覆。**建議** (b)，排給 cpp-feature＋cpp-ui 的小單（座位一個欄位、`react` 多一個檢查、`sceneView` 多一組開關）；(c) 成本太高。
- **GNS-4：義體部位沒有 `cyber` 標籤。** 前因：開震動的「用義體部位」由部位的標籤判斷（`part_tags` 或 `scene.body` 回答的 `tags`）；cyberware 的 `scene.body` 只回答部位與敏感度。後果：只有 `actor.ext.scene.part_tags` 寫了 `cyber` 的人吃得到開震動。選項：(a) cyberware 回答 `tags`（加的部位、換掉的部位都帶 `cyber`）；(b) scene 自己認幾個部位 id（`arm_cy`……）。**建議** (a)，cyberware 一處的小單（`passive.ts` 的 `sceneBody`）。
- **GNS-5：借過一下的「最喜歡的人」只看這一場。** 前因：`sex_record.favorite` 原本照次數推（`recordSceneWith` 的最喜歡的人是次數最多的那一個）；借過一下直接寫成主角。後果：之後別人的場景結算時，最喜歡的人可能又照次數改回去。選項：(a) 照現在；(b) `sex_record` 多 `favorite_by: 'skill'`，照次數推的不蓋掉技能給的；(c) 技能給的只在次數也最多時才寫。**建議** (b)：`recordSceneWith` 一處多一個判斷；等搬資料時看「最喜歡的人」在劇情裡有多重要再定。
- **GNS-6：「換我在上面」的切換由誰付。** 前因：原文「改由你選」；做成「這一次不換、反應的人拿到一次不花行動點的切換」。切換的人已經花的行動點不退。後果：對方切換失敗還是花了行動點。選項：(a) 照現在（試了被搶回來，代價合理）；(b) 退回行動點。**建議** (a)。
- **GNS-7：「全場都看過來」的「有人在看」加倍只算被動的 `per_round`。** 前因：`watched_x2` 只把 `per_round` 的 `if: 'watched'` 那幾筆加倍。後果：觸發裡的 `when: [scene_watched]`（有人在看的 `first_basic`）不加倍。選項：(a) 照現在；(b) 觸發的效果也加倍。**建議** (a)：加倍「每回合的那一份」比較好預期；要 (b) 在 `fire` 乘一次。
- **GNS-8：多人時「連著你的」近似成「和你有連接的人」。** 前因：「不可以喔」「要看好喔」寫「連著你的每個人」；多人的連接有方向（誰接誰），`linkedWith` 不分方向。後果：你接別人的連接也算「連著你」。**建議**：照現在（兩邊都碰著）；要分方向時在 `SceneFx` 多 `linked_dir`。
- **GNS-9：場所的種類、SKIN 從哪裡來。** 前因：`scene_place` 讀開場的設定 `place_kind`（沒給是 `private`）；`scene_skin` 看「在內海、有化身」。後果：內容沒寫 `place_kind` 的公共場所場景，靠牆換不過去、對著鏡頭笑不觸發；化身就算沒有套 SKIN 也算。選項：(a) 照現在，轉換器與內容寫明；(b) 沒給時從地點推（地點或設施的標籤 `public`、`outside`）；(c) `scene_skin` 改看身上真的套了 SKIN（deck 的 `skin`）。**建議** (a)＋(b)：場景開場時沒給就問地點（cpp-feature 小單，讀 `state.location` 的種類）；(c) 等 deck 有「套著的 SKIN」這個欄位再改一行。
- **GNS-10：NPC 自動的一步只用連接技能。** 前因：沒有 AI 時 NPC 的 `choiceFor` 只挑連接技能。後果：AI 關閉時 NPC 不會說話、主動、開姿態、用道具；被動與反應照樣生效。**建議**：照現在；這些交給 AI 的 `scene_turn`（合法行動已經列出來）。

## 總指揮審定（2026-12-05）
- GNS-1（說悄悄話（日常））：(a)。開小單：abilities 加 `on: 'scene_end'`、B 的狀態加 `vs`、近況用 `npc_news`；排在 DD4 之後（abilities 範圍釋出後）。
- GNS-2：(a) 照現在。
- GNS-3：(b) 每個反應技能一個開關，預設開。交 NS-FOLLOW-1。
- GNS-4：cyberware 的 `sceneBody` 回答 `tags`（含 `cyber`）。交 NS-FOLLOW-1。
- GNS-5：(b) 來源是技能的最喜歡不被次數推算蓋掉；搬資料時再確認重要度，先記著，排進切片 C 前的小單。
- GNS-6、GNS-7、GNS-8、GNS-10：照現在。
- GNS-9：兩步都採用。第一步交 IMP-26／DOC-EV2（內容與轉換器寫明 `place_kind`）；第二步「沒給時從地點推」交 NS-FOLLOW-1；`scene_skin` 等 deck 有套著的 SKIN 欄位再改。
- 介面接線（withTarget 不蓋掉已帶的 target、PersonView 四個新鍵、開場 focus）交 NS-FOLLOW-1。
