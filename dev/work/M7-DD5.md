# M7-DD5（技能的冷卻 N 回合、生命與感載的比例條件、「帶著某一類狀態」、延後到這一輪最後；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `ui/`、`tools/import/`**；介面與轉換器要接的列在文末）
- 目標：平衡時多四種旋鈕——冷卻（介於「每回合一次」與「每場一次」之間）與縮短冷卻的修正、任意的生命與感載比例（目標、自己、修正的對手）、「帶著任何一種某類狀態」（含推導的「持續傷害」）、讓對方延後到這一輪最後。
- 來由（都已審定）：
  - `dev/work/AUDIT-dd2.md` 開頭審定、第 3 節 DD5、AR8（冷卻照自己的回合計：用過之後，他自己的回合結束 N 次才能再用；失去回合也算一次）；第 1 節 M15、M60、M61、M65 列；第 2.2 節「DD5 補任意生命比例後就能寫『低於 30% 的雜兵直接投降』」。
  - `dev/work/AUDIT-dd2.md` 第 5 節（AUDIT-skills 的技能缺口歸類）：「冷卻 N 回合、目標低於某個血量、帶著任何持續傷害、讓對方延後行動」歸 DD5。
  - 排程：DD1（狀態的 `tags`）還沒做，這張「先只看 `kind`，留好接口」。
- 原則：技能保留機制（dev/project.md「技能保留機制」）。缺的引擎能力補上，數字標暫定。
- 規格出處：SKILLS 1.1、1.2、1.8、1.9 節；COMBAT_SYSTEM 1.2 節；CORE_RULES 7.4 節；DATA 第 2 節（技能的 `use`、`needs`、`when`、`mods`）；新的 dev/adr/0046。
- 可以改的路徑：`engine/src/core/battle/{rules,run,turn}.ts`、`engine/src/core/types/battle.ts`、`engine/src/core/state/coreChanges.ts`；功能 `abilities/{types,format,conditions,use,battle,reactions,link}.ts`、`combat/{ops,schema}.ts`；`engine/data/schemas/ability.json`、`engine/data/schemas/params/battle/{order,unstatus,buff,branch}.json`；`engine/tests/**`；`docs/systems/{SKILLS,COMBAT_SYSTEM,CORE_RULES,DATA}.md`；`dev/**`；`docs/log/DECISIONS.md`。
- 不可以做的事：改 `ui/`、`tools/import/`；狀態的 `tags`、層數、免疫（DD1）；代幣來源登錄表（DD4）；反應 `hp_half` 的門檻；寫舊存檔的遷移；commit、stash、開 PR。
- 同時進行的工單：M7-perk-stats 的後續（特質、被動、戰鬥檢定、`condition:in_scene` 參數表；也改 `docs/systems/DATA.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`）。同檔只做小塊的編輯、不整檔覆蓋。
- 驗收測試：`engine/tests/features/M7-DD5.test.ts`（不變式 2440～2453；2436～2439 留給 M7-engine-E 的後續）。
- 只跑：這個測試檔、`tests/features/M1b-skill-format.test.ts`、`tests/whitebox/abilities-m1b.whitebox.test.ts`、`tests/whitebox/combat-m1b.whitebox.test.ts`、`tests/features/M1b-skill-gunner-broker.test.ts`、`tests/features/M7-net-gaps.test.ts`、`tests/core/battle-*.test.ts`、`tests/data/schemas.test.ts`、`tests/data/M7-data-params*.test.ts`、`tests/core/layers.test.ts`、`npx tsc --noEmit`；`python3 tools/docs/check.py` 0 個問題。

## 1. 冷卻：`use.cooldown`（M65、AR8）

- `use`（直接一組，或 `use.meat`、`use.net`）多一個鍵 `cooldown`：1～9 的整數。
  - 不收：`use.opinion`（輿論戰沒有「自己的回合」：訊息「use.opinion.cooldown 只有現實與內海的戰鬥用」）；預備與日常（`kind` 是 `prep`、`daily`：訊息「只有戰鬥裡用的技能能寫」）。
- **計法**：用過之後，**他自己的回合結束 N 次**才能再用。
  - **在他自己的回合裡用的，這一回合的結束不算**（和自己給自己的 `own_turn_end` 同一條規則：核心 `run.skipsOwnTurnEnd(u, u)`）。所以冷卻 1＝隔一個自己的回合（第 1 回合用、第 2 回合不能、第 3 回合能），冷卻 N＝用的那一回合之後，再過 N 個自己的回合。
  - 不在自己的回合裡用的（反應）：下一次自己的回合結束就算第一次。
  - **失去回合也算一次**（核心照樣發 `turn.end`，帶 `lost: true`）。倒下、還在後方、不在場上的時候沒有回合，不算。
  - 只在這一場：下一場從頭算（和 `per_turn` 一樣記在戰鬥單位的 `uses`）。
- 記法（abilities）：`unit.uses['cd:<技能 id>']` 是還要結束幾次；在自己的回合裡用的另記 `unit.uses['cd_skip:<技能 id>'] = 1`。
  - `turn.end`（他的回合結束，含失去回合）：有 `cd_skip` 的只拿掉記號；其餘減 1，到 0 拿掉。
  - `turn.start`（他的回合開始）：留下的 `cd_skip` 一律拿掉（用的那一回合他倒下、沒有發 `turn.end` 時不會多等一回合）。
- **灰掉的原因**（`usageBlocks`，主動、反應、姿態、應援共用）：
  - 「冷卻中：自己的回合還要再結束 N 次才能用（這一回合的結束不算）。」——剛在這一回合用過（有 `cd_skip`）。
  - 「冷卻中：自己的回合還要再結束 N 次才能用。」——其餘。
- 記冷卻的時機：`bumpUses`（每場、每回合、每件委託的次數同一處）多帶 `run`；四處呼叫都傳（主動、姿態、反應兩處、應援）。

## 2. 縮短冷卻：功能的修正 `cooldown_cut`

- `FEATURE_MOD_KINDS` 加 `cooldown_cut`（abilities 自己認的修正，和 `use_extra`、`turn_extra` 同一類；來源是被動、姿態、共鳴、預備、技能 buff）。`tags` 寫技能的 id。
- **用的那一刻**算：實際的冷卻＝`cooldown − cooldown_cut 的合計`，最少 0（0 就是這一次不進冷卻）。已經在冷卻的不回頭改。

## 3. 生命與感載的比例（M60）

**目標的條件 `needs`**（技能的 `needs`、`branch` 的 `needs`、反應的 `by.needs`、`picks[].needs`、`choose[].needs` 都同一組）多四個鍵，值是 0～100 的整數：

| 鍵 | 成立的時候 |
|---|---|
| `hp_max_pct` | 目標的生命 ≤ 上限的 X%（`now × 100 ≤ max × X`） |
| `hp_min_pct` | 目標的生命 ≥ 上限的 X% |
| `load_max_pct` | 目標的感載 ≤ 上限的 X% |
| `load_min_pct` | 目標的感載 ≥ 上限的 X% |

- 同一軌的 `min` 比 `max` 大：格式擋（永遠不成立）。
- 沒有那一軌的人（內海沒有生命；沒有橋的人沒有感載）：不成立，原因「<名字>沒有生命值。」「<名字>沒有感載（沒有橋）。」
- 原因句：「<名字>的生命要在 X% 以下才能用（現在 a／b）。」「…以上…」，感載同理。
- 內海欄擋 `hp_max_pct`、`hp_min_pct`（和 `wounded` 一起：內海沒有生命）。

**自己的條件 `when`**（技能的 `when`、`branch` 的 `when`、`mods` 的 `when`、`ai.when`）多同樣四個鍵（看做的人自己），原因句開頭是「自己的」。

**修正的對手**（只有 `mods[].when` 與 `ai.when`）多四個鍵：`other_hp_max_pct`、`other_hp_min_pct`、`other_load_max_pct`、`other_load_min_pct`（看這一次的對手；沒有對手時不成立，和 `other_status` 一樣）。用法：被動「對生命 30% 以下的目標傷害 +2」寫 `{ kind: 'damage', value: 2, when: { other_hp_max_pct: 30 } }`。

- 生命比例在內海沒有意義：內海欄的 `when` 擋 `hp_max_pct`、`hp_min_pct`、`other_hp_max_pct`、`other_hp_min_pct`。
- 「低於 30% 的雜兵直接投降」：`{ op: 'out', how: 'surrendered' }` 的技能寫 `needs: { rank: ['minion'], hp_max_pct: 30 }`（第 2.2 節）。

## 4. 「帶著某一類狀態」：狀態的選擇子（M61）

- 核心（`core/battle/rules.ts`）：
  - `BATTLE_STATUS_KINDS`：五種 `kind`（`control`、`debuff`、`buff`、`wound`、`mark`）；`battle_status` 的檢查改用它。
  - `STATUS_DERIVED_KINDS = ['dot']`：推導的種類。`dot`（持續傷害）＝回合開始時扣生命（`turn_start.hp` 小於 0）、擲骰扣生命（`turn_start.hp_dice` 大於 0）或加感載（`turn_start.load` 大於 0）的狀態：流血、燃燒、感載的持續傷害。
  - `STATUS_SELECTORS`（兩者合起來）、`STATUS_KIND_NAMES`（控制、減益、增益、傷勢、標記、持續傷害）。
  - `statusMatches(rule, sel)`：`sel` 是那個 `kind`，或推導的種類成立。**DD1 補 `tags` 之後只改這裡**（`tags` 裡有 `sel` 也算）與 `statusSelectorProblem`（認得 `tags` 裡寫過的字）。
  - `statusSelectorProblem(v)`：不是選擇子回傳一句話。
  - `unitStatusesOf(content, unit, sel)`：這個人身上符合的戰鬥狀態。
- 讀它的三處：
  - `needs.status_kind`：字串或字串的陣列，帶著其中任何一類就算。原因「<名字>要帶著任何一種持續傷害或控制類的狀態才能用。」
  - `when.other_status_kind`（只有 `mods`、`ai.when`）：對手帶著那一類。
  - 效果 `unstatus { kinds }`：收 `dot`（解除任何持續傷害）。
- 只看戰鬥狀態（`unit.statuses`）。技能的 `buff`、內海快駭的持續型（`hack.dot`）不算——和 `needs.status` 一樣；DD4 的「代幣來源」登錄表做好之後一起涵蓋（問題 GDD5-3）。

## 5. 延後到這一輪最後：`order { to: 'last' }`（M15）

- 效果 `order` 多一種寫法 `{ op: 'order', to: 'last' }`（落在 `who` 的那個人，預設目標）。`with` 與 `to` 只寫一個（至少一個）；`act_next` 只和 `with` 一起。
- 核心 `run.delayToEnd(u)`：
  - 這一輪**還沒動過**：排到先攻順序的最後面，這一輪最後才動。記一拍「<名字> 被延後到這一輪最後。」（`data { unit, delay: 'now' }`）。
  - **已經動過或正在動**：下一輪排最後（那一輪開始前移過去）。記一拍「<名字> 下一輪會排在最後。」（`delay: 'next'`）。
  - **那一輪結束時放回原來的位置**：延後之前排在他前面的那個人之後（他原本第一個就放回第一個）；那個人已經不在順序裡就照先攻插回去（和半路進場同一條規矩）。同一輪延後好幾個人時倒著放回，原本的相對順序不變。
  - 已經延後（這一輪的、或排到下一輪的）的人不重複，回傳 false；退出的、不在場上的、不在順序裡的回傳 false。都不記拍。
- 狀態：`BattleState.delayed?: Array<{ unit, round, prev? }>`（`round` 是排在最後的那一輪；`prev` 是延後之前排在他前面的人，`null` 是他本來第一個；排到下一輪的在那一輪開始前才填）。沒有人延後時沒有這個欄位。存檔檢查（`battleProblems`）：陣列、`unit` 是這場戰鬥的單位、不重複、`round` 是 1 以上的整數、`prev` 是單位 id 或 `null`。
- 輪末（`turn.ts` 的 `endRound`，`round += 1` 之前）：`run.settleDelays()` 先放回這一輪的，再把排到下一輪的移到最後面。
- 首領的控制保護不管它（不是狀態）。格價（暫定）：1 格。

## 6. 給 DD1、DD4 的接口

- DD1：`statusMatches` 加一行讀 `tags`；`statusSelectorProblem` 認得資料裡寫過的 `tags`（要從內容讀，所以會多一個 `content` 參數）。`needs.status_kind`、`when.other_status_kind`、`unstatus.kinds` 三處都不必改。
- DD4：「帶著某一類」要涵蓋技能 buff 與 `hack.dot` 時，`abilities/conditions.ts` 的 `statusKindBlocks` 改問代幣登錄表（`k.battle.tokens` 的 `list`），不必改資料。

## 7. 不變式（2440～2453）

見 dev/invariants.md「M7-DD5」一節。

## 8. 文件

- SKILLS 1.1（消耗欄的「冷卻 N」）、1.2（主動、反應「寫了次數或冷卻的照寫」）、1.8（效果清單：延後到這一輪最後；條件：任意生命與感載比例、帶著某一類狀態）、1.9（冷卻的格價，暫定）。
- COMBAT_SYSTEM 1.2 節：先攻開打擲一次之後，順序只有三種方式會動（對調、插到下一個、延後到這一輪最後）。
- CORE_RULES 7.4：延後到這一輪最後 1 格（暫定）；冷卻的折算寫在 SKILLS 1.9。
- DATA 第 2 節：`use.cooldown`、`needs` 與 `when` 的新鍵、`mods` 的 `cooldown_cut`、效果 `order { to }`、`unstatus.kinds` 收 `dot`。
