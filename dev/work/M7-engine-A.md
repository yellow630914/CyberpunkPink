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

- 核心條件（`core/rules/conditions.ts`）：`{ kind: 'content_on', tag }`，那個篩選標籤**開著**（不在存檔規則的 `contentOff` 裡）才成立。標籤是任何字串（CONTENT_TAGS 的十二個、`tendency:<標籤>`、`ai:<自稱>` 都可以）。
- 說明句：「要開著內容篩選的「<名字>」」（名字照 `contentTagName`）。
- 用法：選項 `need: { kind: content_on, tag }`＋`show_locked: false`；「關掉時改成…」寫成另一個選項 `need: { kind: not, of: { kind: content_on, tag } }`。任務點、選項的 `requires` 一樣能用（任務的 Q11）。
- 參數表 `engine/data/schemas/params/condition/content_on.json` 與索引一行。

## 5. 旗標名結尾的代號（AUD-Q5／AJ3）

- 核心 L1 `core/util/placeholders.ts`（導演與日子的列共用）：
  - `fillPlaceholders(value, ids)`：字串**整個**是 `$鍵`，或**結尾**是 `_$鍵`（前面不含空白與 `$`）時換成 id：`ntr_kuga_accept_$a` → `ntr_kuga_accept_npc_mugi`；物件的**鍵**也照結尾的規則換（`later.flags: { ntr_kuga_guilt_$a: false }`）。對不上的原樣留著。
  - `placeholderLeft(value)`：還有沒換掉的（整個或結尾）；`usesPlaceholder(value, 鍵)`：用到某個鍵。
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

## 完成筆記

（做完填）
