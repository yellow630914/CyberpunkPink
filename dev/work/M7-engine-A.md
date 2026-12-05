# M7-engine-A（導演與登場角色的小補：登場 4 位、先抽版本再生人、生成照性別職業財力年齡、選項的內容篩選、旗標名結尾的代號、事件檢定的標籤、倒影依深度；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末）
- 目標：事件能寫三、四個人的場景；版本能換登場的人；生成的人照事件寫的性別、職業、財力、年齡；選項能照內容篩選出現或換成替代的；奪的線「每位夥伴一份」的旗標寫得出來；事件裡的檢定讓特質讀得到類型與觸發點；深海的鏡潮照深度出 IV、V 級的倒影。
- 來由（都已審定）：
  - `dev/work/AUDIT-events.md`：AUD-E3（登場 2 → 4，含 AH11：DEFEAT 的 `$caller` → `$d`）、AUD-E7（版本裡換登場角色）、AUD-E8（選項層級的內容篩選，條件 `content_on`）、AUD-E12（生成的登場角色照性別、職業、財力）；第 7 節「工單 A」。**E4 不做**（已改內容：金額取中間值）。
  - `dev/work/AUDIT-quests.md`：AUD-Q5／AJ3（旗標名、計數器名結尾的代號換成 id，導演與日子的列共用一個函式）；AUD-Q11 的退化也用 `content_on`。
  - `dev/work/AUDIT-skills.md`：AUD-S1 的「能力 4」、AQ13（導演的事件檢定多帶 `category` 與觸發點）。
  - `dev/work/IMP-18-opinion-enemies.md`：AP1（`mirror_foe` 依深度挑：`en_deep_reflection` IV、`en_deep_reflection_v` V）。
- 收束（dev/project.md）：只做上面七項，不擴範圍；沒有近似的才補引擎（這七項都是審定過要補的）。
- 規格出處：EVENTS 2.1（`cast`）、2.2（條件）、2.3（選項與檢定）、第 6 節（內容篩選）；DATA 第 4 節（事件、`adult_scene.circles`）、第 5 節（戰敗事件的版本）、14.7 節（旗標的命名）、第 10 節深海的 `deep_rule.terrain`；DATA 第 1 節（性別與版本的對應）；NPC_SYSTEM 第 4 節（生成）；core/rules/versions.ts（`pickVersion`）；新的 dev/adr/0040。
- 可以改的路徑：`engine/src/core/**`（只加：條件 `content_on`、`PARTNER_TAG`、代號的小函式）、`engine/src/features/director/**`、`engine/src/features/npcs/{index.ts,generate.ts,lifeRows.ts,life.ts,model.ts}`（只改生成的參數與 `$self` 換成共用函式）、`engine/src/features/deep/{model.ts,terrain.ts,index.ts}`（只改 `mirror_foe`）、`engine/data/schemas/{event.json,defeat_event.json,deep_rule.json}`、`engine/data/schemas/params/**`（加一張參數表）、`engine/tests/**`、`docs/systems/{EVENTS,DATA}.md`、`docs/content/{DEFEAT_EVENTS,QUESTS}.md`（只改代號）、`dev/**`。
- 不可以做的事：改 `ui/`、`tools/import/`；動工單 D 的檔（零件 fx 合併、`item.drone`、`item` 收零件：`product`、`craft`、`gear`、`cyberware`、`core/rules/product.ts`、`core/state/inventory.ts`）；寫舊存檔的遷移；commit、stash、開 PR。
- 驗收測試：`engine/tests/features/M7-engine-A.test.ts`（不變式 2300～2311；號碼跳過 2275～2299，留給同時進行的工單 D）。
- 只跑：這個測試檔、`tests/features/M2-event-run.test.ts`、`tests/features/M2-director*.test.ts`、`tests/features/M6-director-seams.test.ts`、`tests/features/M6-data-seams.test.ts`、npcs 生成與日子的測試、`tests/features/M6-deep-seas.test.ts`、`tests/data/M7-data-params.test.ts`、`tests/data/schemas.test.ts`、用到 `versions:` 的事件測試、`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 登場角色最多 4 位（AUD-E3、AH11）

- `MAX_CAST` 2 → **4**（`director/body.ts`）；代號照舊是小寫英文（慣例 `$a`～`$d`）。載入時超過 4 位擋，訊息「cast 要是登場角色的陣列（0～4 位）」。
- 欄位表 `event.json` 的 `cast.maxItems` 4，說明改「0～4 位；$a～$d」；`defeat_event.json` 的說明同步。
- 成人場景的 `circles` 本來就不限人數，說明句改「$a～$d 是登場角色」。
- **AH11**：DEFEAT_EVENTS 的「叫人來贖、劫囚、說情、發信號」寫的 `owed $caller` 一律改成 `owed $d`；共用的約定加一條「`$d` 是來救你的人：`cast` 的一位 `{ role: d, known: { stage: familiar } }`（熟人以上，NPC_SYSTEM 的分段 `familiar`）」。DATA 第 5 節的樣本同步。
- QUESTS 奪的線的 `$a2`、`$b2`（同一晚的第二位夥伴、第二位常客）改成 `$c`、`$d`（AUD-Q5 的「同批改寫」）。

## 2. 先抽版本，再生成登場角色（AUD-E7）

現況：事件視窗只用 `setup.version`，沒給就走 `default`；導演放行的事件從來不照主角性別抽版本。

- 事件視窗開的時候（`startEvent`）：
  1. `setup.version` 有寫（戰敗事件、測試、手動）：照寫的，沒有那個版本照舊退回 `default`。**不因登場角色的性別被關掉而改走 fallback**（呼叫的人已經挑過；見第 3 節的「放寬」）。
  2. 沒寫：照主角的性別抽（核心 `pickVersion`，DATA 第 1、5 節：男只走 `masc`、女七成 `default` 三成 `yuri`、偽娘 TS 扶他三個都抽得到）。可以抽的版本只有「登場角色的性別沒有全被關掉」的版本（第 3 節的 `castOpen`）；`female_partner` 關掉時 `yuri` 不成立（`hasWomen: false`），走 `default`。骰值是 `deriveRng(state.rng, 'event/version/<事件 id>')`（不推進亂數）。
  3. 一個版本都開不了：和標籤被關掉一樣，沿著 `fallback` 找下一件（每一件重抽版本）；找不到就開不成（「這件事用到被關掉的內容標籤，也沒有可以改走的版本，不會發生。」）。
- 抽到的版本先定，**再**對每一位登場角色問 `director.cast`（第 3 節的 `gen.gender` 照這個版本）。
- 導演挑候選（`eligibleEvents`）與放行延後的事件時，多一條：至少一個版本開得了（`castOpen` 不是空的），否則和標籤被關掉一樣不進候選、延後的拿掉。
- 戰敗事件：`defeat` 本來就自己抽版本、帶 `setup.version`；它的 `cast` 原樣交給事件視窗，所以戰敗事件的 `cast` 也可以寫第 3 節的 `gen.gender` 依版本（DEFEAT 那 5 件「照版本換性別」由此解決，不改 `defeat`）。

## 3. `gen` 收性別、職業、財力、年齡（AUD-E12）

`cast[].gen` 原本只收 `kind`、`faction`、`name`、`district`（還有委託目標的 `id`）。加四個鍵：

| 鍵 | 寫法 | 意思 |
|---|---|---|
| `gender` | 一個性別、性別的陣列，或 `{ default?, masc?, yuri? }`（每一格又是一個或陣列） | 只從這幾種性別抽（`female`、`male`、`femboy`、`trans_f`、`futa`）。寫成物件時照**這次抽到的版本**取那一格，沒寫那一格用 `default`，`default` 也沒寫就是不限 |
| `occupation` | 文字 | 職業（自由文字，不從這一區的職業表抽） |
| `wealth_min` | 0～5 的整數 | 財富至少這一級（照 `npc_rule.wealth` 的權重，只在這一級以上抽） |
| `age` | 18～75 的整數，或 `[最少, 最多]` | 年齡（固定或範圍）；低於 18 載入時擋（H5），超出 `npc_rule.age` 的範圍時夾回去 |

- **內容篩選**（EVENTS 第 6 節、LEWD_SYSTEM 第 9 節）：性別對應的篩選標籤（`female_partner`、`male_partner`、`femboy_partner`、`trans_partner`、`futa_partner`；核心 `PARTNER_TAG`）被關掉的拿掉；**一位登場角色的性別全被拿掉，那個版本就開不了**（`castOpen`），整件都開不了就走 `fallback`（第 2 節）。
- 導演問 `director.cast` 前把 `gen.gender` 換成**這個版本、拿掉被關掉的之後**的陣列（payload 永遠是陣列；空的不帶 `gender`）。`npcs` 只認陣列與上表的其餘三鍵，交給 `generateNpc`。
- **放行**：`setup.version` 是呼叫的人給的、那一版的性別又全被關掉時，`gender` 不帶（照這一區的比例抽一個沒被關掉的性別），不擋事件。
- 載入檢查（`castProblems`）：`gender` 的值只能是五種性別、物件的鍵只能是三個版本、陣列不能空；`occupation` 非空文字；`wealth_min` 0～5；`age` 18～75 的整數或兩個整數的陣列（最少不大於最多）。不認得的鍵照舊放行（交給回答的功能）。
- `generateNpc`（`npcs/generate.ts`）：`GenOpts` 加 `genders`、`occupation`、`wealthMin`、`age`；沒給的人抽數與以前一模一樣（舊的生成不變）。

## 4. 條件 `content_on { tag }`（AUD-E8、AUD-Q11）

- 核心條件（`core/rules/conditions.ts`）：`{ kind: 'content_on', tag }`，那個篩選標籤**開著**（不在存檔規則的 `contentOff` 裡）才成立。標籤是任何字串（CONTENT_TAGS 的十二個，或內容自己的篩選標籤：傾向標籤的 id、流竄 AI 題材的標籤）。
- 說明句：「要開著內容篩選的「<名字>」」（名字照 `contentTagName`）。
- 用法：選項 `need: { kind: content_on, tag }`＋`show_locked: false`；「關掉時改成…」寫成另一個選項 `need: { kind: not, of: { kind: content_on, tag } }`。任務點、選項的 `requires` 一樣能用（任務的 Q11）。
- 參數表 `engine/data/schemas/params/condition/content_on.json` 與索引一行。

## 5. 旗標名結尾的代號（AUD-Q5／AJ3）

- 核心 L1 `core/util/placeholders.ts`（導演與日子的列共用）：
  - `fillPlaceholders(value, ids)`：字串**整個**是 `$鍵`，或**結尾**是 `_$鍵`（前面不含空白與 `$`）時換成 id：`ntr_kuga_accept_$a` → `ntr_kuga_accept_npc_mugi`；物件的**鍵**也照結尾的規則換（`later.flags: { ntr_kuga_guilt_$a: false }`）。對不上的原樣留著。
  - `usesPlaceholder(value, 鍵?)`：還有沒換掉的代號（整個或結尾；給了鍵只找那一個）；`placeholderIn`、`placeholderKey`：一個字串、一個物件的鍵怎麼換。
- 導演：`substitute` 改用它；選項的 `need`（看不看得到、選不選得了）**也換**（登場角色、`$pc` 與觸發點的代號），所以「她自己的旗標」讀得到；`feed`／`later` 的 `fillSeam` 先照結尾規則換 id，句子裡夾著的才換名字；換不到的結尾代號和整個的一樣當「換不到」（效果整筆略過）。
- 日子的列（`npcs/lifeRows.ts`）：`withSelf`、`usesSelf` 改用同一個函式（`$self` 與 `_$self`）；`result.flag` 也換。
- 事件的 `requires`（表頭）**不換**：挑候選時還沒有登場角色（見 GA3）。

## 6. 事件檢定的標籤（AUDIT-skills S1 能力 4、AQ13）

事件視窗擲檢定帶的標籤原本是 `event`＋事件的 `tags`。多帶：

- 事件的 `category`（`favor`、`trouble`、`opportunity`、`rumor`、`trade`、`desire`）原字；
- 觸發點 `trigger:<觸發點>`（導演放行時記在 `origin.ext.trigger`；連鎖帶出來的、別的功能開的沒有）。加前綴是為了不撞到別的標籤（例：委託的觸發點 `stage` 和特質「台風穩」的 `stage`）。

特質「消息可靠」（`rumor`）、「殺價高手」（`trade`）在事件裡的打聽、買賣因此吃得到。

## 7. 倒影依深度（AP1）

- `deep_rule.terrain.mirror_foe`：一個敵人 id（每個深度都是它），或**敵人 id 的陣列**：第 1 項是深度 1，往後的深度用最後一項（和 `grade_by_depth` 同一個讀法）。
- 鏡面的那一場用這一趟現在的深度挑；載入檢查：有鏡潮的海域時，陣列裡每一個 id 都要查得到；陣列 1～20 項、每項非空。
- 引擎資料 `engine/data/rules/deep_rules.json` **維持字串** `en_deep_reflection`（`en_deep_reflection_v` 還不在引擎資料裡；基本世界包要寫成 `["en_deep_reflection", "en_deep_reflection", "en_deep_reflection_v"]`，見文末「轉換器要接的」）。

## 8. 不變式（2300～2311）

| # | 不變式 |
|---|---|
| 2300 | 事件的 `cast` 0～4 位：4 位載入得了、5 位擋；四位都問 `director.cast`，`$a`～`$d` 都換得到；欄位表 `maxItems` 4 |
| 2301 | 沒給 `setup.version`：照主角性別抽（男 → `masc`）；給了照給的；`female_partner` 關掉時不抽 `yuri`；同一個狀態抽到同一版、不推進亂數 |
| 2302 | 版本先定再生人：`gen.gender` 寫成依版本的物件時，問 `director.cast` 的 payload 是那一版的陣列（沒寫那一版用 `default`） |
| 2303 | 一個版本的登場角色性別全被關掉 → 那版不抽；全部版本都開不了 → 走 `fallback`，沒有就開不成；導演不把它當候選、延後的拿掉；給了 `setup.version` 的不改走、只拿掉 `gender` |
| 2304 | `gen` 的格式：性別只收五種、版本鍵只收三個、陣列不空、`wealth_min` 0～5、`age` 18～75 或 [最少, 最多]，錯的載入擋 |
| 2305 | `generateNpc` 照 `genders`、`occupation`、`wealthMin`、`age` 生成；被篩選關掉的性別不生；什麼都沒給時和以前逐欄一樣 |
| 2306 | 條件 `content_on { tag }`：標籤開著成立、關掉不成立；`not` 的替代選項反過來；格式擋沒有 `tag`；說明句用篩選的名字；有參數表 |
| 2307 | 結尾的代號：`x_$a` 換成 `x_<id>`（效果、`need`、`later.flags` 的鍵）；換不到的整筆略過；句子裡的 `$a` 照舊換名字 |
| 2308 | 日子的列 `_$self`：`requires` 的旗標與 `result.flag` 換成那個人的 id |
| 2309 | 事件檢定的標籤：`event`＋`tags`＋`category`＋`trigger:<觸發點>`（導演放行的才有觸發點）；特質寫 `rumor` 的在 `category: rumor` 的事件吃得到 |
| 2310 | `mirror_foe` 寫陣列：深度 1 用第 1 項、更深的用最後一項；字串照舊；陣列裡查不到的 id 在有鏡潮時載入擋 |
| 2311 | 核心 `PARTNER_TAG` 是五種性別 → 篩選標籤；`npcs` 的 `GENDER_TAG` 就是它 |

## 9. 文件

- EVENTS 2.1 `cast` 列（0～4 位、`gen` 的四個新鍵、先抽版本）、2.2「內容篩選」一類（`content_on`）、2.3（檢定帶的標籤；`need` 的代號）、第 6 節（性別被關掉時的版本與 `fallback`）。
- DATA 第 4 節（`circles` 的 `$a`～`$d`、`gen` 的鍵、結尾的代號）、第 5 節（樣本 `$caller` → `$d`）、14.7 節（旗標名結尾的代號）、第 10 節 `terrain.mirror_foe`。
- DEFEAT_EVENTS（`$caller` → `$d`、共用的約定）、QUESTS（`$a2`／`$b2` → `$c`／`$d`）。

---

## 完成筆記（2026-12-05，cpp-architect）

七項都做了，沒有擴範圍；E4 照指示不做。

- **核心**（只加）：`core/util/placeholders.ts`（`fillPlaceholders`、`placeholderIn`、`placeholderKey`、`isPlaceholder`、`usesPlaceholder`）；`core/rules/versions.ts` 的 `PARTNER_TAG`；`core/rules/conditions.ts` 的條件 `content_on`。
- **director**：新檔 `cast.ts`（`MAX_CAST` 4、`VERSION_IDS`、`genderFor`、`allowedGenders`、`castOpen`、`openVersions`、`eventOpenable`、`castSpecFor`、`castProblems` 從 `body.ts` 搬來並加 `gen` 的四個鍵）；`run.ts`（`eventVersion` 照主角性別抽、`chooseEntry` 取代 `allowedEntry`：標籤＋版本開不開得了＋`fallback`；`resolveCast` 帶版本；選項的 `need` 先換代號；`checkTags` 帶 `category` 與 `trigger:<點>`）；`model.ts`、`flow.ts` 挑候選與放行改用 `eventOpenable`；`body.ts` 的 `substitute`、`seams.ts` 的 `fillSeam`／`hasToken`、`tokens.ts` 的 `leftToken` 改用核心的代號函式。`index.ts` 多匯出 `TRIGGER_TAG_PREFIX`、`checkTags`、`eventVersion` 與 `cast.ts` 的純函式。
- **npcs**：`generate.ts` 的 `GenOpts` 加 `genders`、`occupation`、`wealthMin`、`age`（都沒給時每一次抽與以前相同）；`index.ts` 的 `castGen` 讀 `gen` 的四個鍵（`castLooks`）；`model.ts` 的 `GENDER_TAG` 就是 `PARTNER_TAG`；`lifeRows.ts` 的 `withSelf`／`usesSelf` 改用核心；`life.ts` 的 `result.flag` 也換 `_$self`。
- **deep**：`model.ts` 的 `mirror_foe` 收字串或陣列、`mirrorFoeAt`、`mirrorFoes`；`terrain.ts` 照這一趟的深度挑；`index.ts` 的載入檢查查每一個 id；匯出 `deepMirrorFoeAt`。
- **欄位表與參數表**：`event.json`（`cast.maxItems` 4、`gen` 與代號的說明）、`defeat_event.json`（說明）、`deep_rule.json`（`mirror_foe` 一個或陣列）、新參數表 `params/condition/content_on.json` 與索引一行。
- **測試**：`engine/tests/features/M7-engine-A.test.ts`（26 條，2300～2311）；`M6-npc-life.test.ts`、`M6-deep-seas.test.ts` 各加一條推演（2308、2310）；`M2-event-run.test.ts` 改兩條（上限 4；版本那一條改給 `version: 'default'`，因為沒給版本時現在照主角性別抽）。
- **文件**：EVENTS 2.1（`cast`、`where` 的結尾代號）、2.2（內容篩選一類）、2.3（`need` 的代號、檢定的標籤）、第 6 節（性別被關掉時的順序）；DATA 第 1 節、第 4 節（`circles`、`feed` 的 `$a`～`$d`、代號、樣本）、第 5 節（`$caller` → `$d`、依版本換性別）、`terrain.mirror_foe`、14.7 節（每個人一份的旗標）；DEFEAT_EVENTS（`$caller` 15 處 → `$d`、共用的約定加 `$d`）；QUESTS（`$a2` 11 處 → `$c`、`$b2` 4 處 → `$d`）；dev/invariants.md（2300～2311）；dev/adr/0040。
- **跑過**：`npx tsc --noEmit` 0 個錯；`python3 tools/docs/check.py` 0 個問題；相關的 24 個檔（本檔、M2-event-run、M2-director、M6-director-seams、M6-data-seams、M6-director.whitebox、npcs 六個、deep 三個、defeat 四個、M7-event-effects、M7-data-params、schemas、layers）919 條全過；用到 `versions` 的 35 個檔 1204 條全過；載入整份引擎資料的 M0-data、M6／M7-data-rules、M7-data-packs、M6-quest-run 全過。M4-names、M7-data-params-2、whitebox「特質：重複」照指示沒跑。
- **近似**：「先換性別」只在 `gen.gender` 寫了幾種時有（寫一種就是一種）；`known`、`npc` 的登場角色不看性別篩選（那是指定的人）。

### 轉換器與介面要接的

- **基本世界包的 `deep_rule`**：`terrain.mirror_foe` 寫 `["en_deep_reflection", "en_deep_reflection", "en_deep_reflection_v"]`（和 `grade_by_depth` 的 `[4, 4, 5]` 對齊；兩隻倒影都要在敵人資料裡）。引擎資料 `deep_rules.json` 沒改（還是字串）。
- **事件轉換**：DEFEAT 有 `owed $d` 的那幾筆，`cast` 加 `{ "role": "d", "known": { "stage": "familiar" } }`；DEFEAT 那 5 件「`masc` 版換成女性」寫 `gen.gender: { default: …, masc: "female" }`，不另寫一份 `cast`；QUESTS 奪的線的第二位夥伴、第二位常客是 `$c`、`$d`；「每個人一份」的旗標寫結尾代號（`ntr_kuga_accept_$a`），讀它的選項寫在 `need`（表頭 `requires` 不換，見 GA3）。
- **生成的人**：事件寫的「女性的」「酒保」「有錢的」「五十幾歲的」轉成 `gen.gender`、`occupation`、`wealth_min`（NPC_SYSTEM 第 4 節的 0～5）、`age`；未滿 18 載入擋。
- **選項的內容篩選**：「（關掉 NTR 時）改成…」轉成兩個選項：原本的 `need: { kind: content_on, tag: ntr }, show_locked: false`，替代的 `need: { kind: not, of: { kind: content_on, tag: ntr } }, show_locked: false`。
- **介面**：事件視窗的登場角色最多 4 位（`EventView.cast` 形狀不變）；`EventView.version` 現在一般事件也會是 `masc`／`yuri`。條件 `content_on` 的說明句由核心給（`k.conditions.explain`）。世界編輯器的 `gen` 仍是 JSON 欄（說明句已寫四個鍵）；`mirror_foe` 的欄位是「一個或陣列」（`oneOf`），表單要能編陣列。

### 問題

- **GA1（版本給了、性別被關掉）**：戰敗事件給了 `setup.version`，那一版某位登場角色寫的性別全被關掉時，現在是**放寬**（不帶 `gender`，照這一區的比例生一個沒被關掉的性別），不改走 `fallback`。另一個做法是讓 `defeat` 抽版本時也看 `openVersions`（關掉的那一版不抽）。前因：EVENTS 第 6 節「先換登場角色，換不了才走替代」；`defeat` 已經挑好版本才開事件視窗，事件視窗再換整件會把戰敗換掉。後果：玩家關掉男性對象、男主角走 `masc` 而那一版寫的是男性時，會生出女性或其他性別的對象，寫法照 `masc`。**建議**：維持放寬；`defeat` 在 M7 收尾時改成抽版本時傳 `available: openVersions(...)`（一行，`defeat/choose.ts`），兩邊都做到「先換版本」。
- **GA2（觸發點的標籤名）**：觸發點帶成 `trigger:<點>`（不是原字），避開 `stage`、`home`、`rest` 這類通用字。前因：觸發點有 43 種，很多是通用字。後果：特質「容易動情」寫的是 `lure`，事件檢定不會給它（流竄 AI 的事件的範圍是 `rogue_ai`，觸發點裡也沒有 `lure`）；它要靠 M7-perk-stats 的 lure 功能發標籤。**建議**：維持前綴；「容易動情」由 M7-perk-stats 的能力 1（lure 功能自己發 `lure`）接，不在導演加範圍的標籤。
- **GA3（表頭 `requires` 的代號）**：事件與任務點的表頭 `requires` 不換代號（挑候選時登場角色還沒生）；觸發點帶的代號（`$faction`）在挑候選時其實已經有了。前因：導演 `eligibleEvents` 不知道這次的 tokens；改它要動挑候選的流程。後果：「她已經答應過了才出現」只能寫在選項的 `need`（看不到就隱藏），不能讓整件不進候選。**建議**：先不改；轉換時這類條件放選項。真的需要時開一張小單：`eligibleEvents` 接 `o.tokens`，只換觸發點的代號（登場角色仍不換）。
- **GA4（倒影照深度或照等級）**：`mirror_foe` 陣列照深度挑；海況「牆在震」的 `grade_plus` 讓這一場變 V 級時倒影不換。前因：IMP-18 AP1 寫「依深度」；`grade_by_depth` 也是照深度。後果：深度 1、2 遇到牆在震時，是 IV 級的倒影以 V 級的數值出現（`foes[].grade` 照這一場的等級）。**建議**：維持照深度；數值上本來就照這一場的等級，差別只在外觀與名字，不值得多一條規則。
- **GA5（計數器名的結尾代號）**：結尾代號對任何字串都換，所以 `counter` 效果的 `key: x_$a` 也會換成 `x_npc_mugi`；但計數器要在 `counters.json` 宣告，這種名字宣告不了，效果會被擋。前因：Q5／AJ3 說「旗標名、計數器名」，計數器的宣告制是 M6-quest 定的。後果：現在只有旗標能「每個人一份」。**建議**：不補；QUESTS 需要每個人一份的數字時用旗標或親密度（`affinity $a`）近似，轉換時遇到再開單（計數器宣告接受結尾 `_$` 的樣式）。
- **GA6（基本世界包的 `mirror_foe`）**：引擎資料沒有 `en_deep_reflection_v`，所以 `deep_rules.json` 維持字串。前因：V 級的倒影是內容（ENEMIES 的轉換）。後果：沒有世界包的局裡永遠是 IV 級那一隻。**建議**：由敵人轉換那一批在基本世界包的 `deep_rule` 寫陣列（上面「轉換器要接的」第一條），引擎資料不動。
- **GA7（選項的 `flags` 不換代號）**：選項的 `flags`（交回給發起的人的 `activity.end` 的 `result.flags`）原樣，不換代號。前因：那是給發起的功能讀的記號，不是旗標。後果：發起的人收到的是 `x_$a` 字樣。**建議**：維持原樣；要「每個人一份」的旗標寫在 `outcomes` 的 `flag` 效果。

## 總指揮審定 GA1～GA7（2026-12-05）
- 全部照建議。GA1 的一行改動（戰敗抽版本時避開開不了的版本）排進下一張引擎收尾單。轉換器與介面要接的照列，事件轉換與介面單接。
