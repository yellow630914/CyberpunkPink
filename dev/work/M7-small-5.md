# M7-small-5（場景做完再接續、chain 到戰敗事件、旗標寫 false、調校的沉溺下限與每週上升、委託的 on_done、調校清單的 block、雇主不滿的 client 項；總指揮 2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `tools/`、`ui/`、`docs/content/`、`engine/src/core/battle/**`、`engine/src/features/netcombat/**`**）
- 來由（都已審定）：[DOC-EV8](DOC-EV8.md) Q5（場景做完再接續）、Q18（`flag` 寫 false）；[M7-tuning-engine](M7-tuning-engine.md) TE-5 前兩項；[IMP-26B](IMP-26B.md) 問題 2（`start_commission` 的 `on_done`，總指揮追加）；[UI-TUNING-1](UI-TUNING-1.md) Q1、Q2（總指揮追加）。
- 規格與決定：[ADR 0060](../adr/0060-場景做完再接續-origin-then-chain到戰敗事件-沉溺下限與每週上升-委託的on_done.md)；DATA 第 4、5 節、14.7；EVENTS 第 5 節、2.4 節 `start_commission`；LEWD_SYSTEM 第 4 節「引擎的寫法」。
- 驗收測試：`engine/tests/features/M7-small-5.test.ts`（不變式 2627～2636，33 項）。跟著改的既有測試：`engine/tests/features/M7-tuning-engine.test.ts`「2626」失敗那一句（雇主不滿現在補 `client: -1`）、`engine/tests/whitebox/fixtures/B022-ai-effects-outside-closed-list.json`（多一個 `start_commission` 帶 `on_done` 的案例）。
- 給下游的驗收（現在會失敗）：`engine/tests/pending/M7-small-5-downstream.test.ts`（第 3 節 A～C）；介面的在第 3 節 D。

## 1. 做了什麼

### 1.1 核心：`Origin.then`（ADR 0060 第一節）

- `core/types/report.ts`：`Origin` 多選填 `then?: Launch[]`（這段活動結束之後接著開的）。
- `core/action/activity.ts`：`endActivity` 合併完 `activity.end` 的回答後，沒有 `rewind` 時把 `thenOf(origin)` 接在 `launch` 後面；`thenOf` 匯出（只收 `kind` 是非空字串的，回傳複製品）。
- `core/action/coreActivities.ts`：戰鬥不收 `then`（開戰時 origin 併進 setup，拿不回來）：非空就丟錯。
- `features/npcs`：origin 帶 `then` 的活動結束時不清臨時的登場角色（下一段要用同一個人）。
- `shell/ai/eventGate.ts`：AI 判斷不進場景時，那個場景的 `then` 改成馬上開。

### 1.2 場景做完再接續（DOC-EV8 Q5）

- 格式（`director/body.ts`）：同一組結果的指示數不算 `chain`；`fight`、`start`、`move` 到要地與 `adult_scene` 照舊擋，訊息改成「…（同一時間只開一段活動；chain 可以，場景做完才接續）」。
- 選了（`director/run.ts` 的 `launchesOf`）：指示全是 chain、場景的 `when` 對得上、有 `scene` 活動時只開場景，chain 放進場景的 `origin.then`；場景沒開時 chain 照舊馬上開。
- 條件在那一刻驗（BP13）：`startEvent` 對 `setup.chained` 的那一件先用當下的狀態驗（`chainBlockOf`：`requires`、內容篩選、版本），不成立回一份報告 `event.chain_skip`（timeline 一拍同名 tag，`data { event, chain, reason }`，正文「（下一件沒有發生：原因）」），不丟錯。`gateChains`（選的那一刻）照舊。
- 存讀檔：`then` 在場景的 origin 裡，跟著場景存；測試「2630」。

### 1.3 chain 的對象：掛點 `director.chain_target`；戰敗事件 chain 到戰敗事件

- 新檔 `director/chainTarget.ts`：`chainTargetOf(k, state?, id, version?)`：資料裡的事件優先，查不到而且有狀態時問掛點 `director.chain_target`，回答的內嵌整筆照 `eventBodyProblems` 驗過才開（存進 `open.inline`）。
- `features/defeat`：有等待中的戰敗、id 是戰敗事件時回答（`chainTargetAnswer`：照目前的版本與內容篩選 `inlineEvent`）；載入檢查 `chainProblems`（指到的要是 `event` 或 `defeat_event`；指到的戰敗事件自己不能再 chain）。
- 這是原本就有的缺口：轉換後有 8 處戰敗事件 chain 到戰敗事件，以前開第一件就失敗、整件只列結果。

### 1.4 旗標寫 false（DOC-EV8 Q18）

- 行為不變，寫進 DATA 14.7：`value: false` 存一個 false、`value: null` 清掉；條件 `flag`（沒寫 eq）兩者都不成立，只有 `eq: false` 分得出來。現有內容 `value: false` 10 處、`eq: false` 0 處，所以兩種讀法現在結果一樣（問題 Q4）。

### 1.5 沉溺的下限與每週上升（TE-5 前兩項）

- 核心 `core/rules/sinkUp.ts`：`SINK_FLOOR_STAT`、`SINK_WEEKLY_STAT`、`sinkFloorLift(k, after, actor)`。
- `features/character`：衍生數值 `sink_weekly_gain`（基礎 0、0～10）；`core/rules/names.ts` 的名字。
- `features/tuning`：開關 `sink_weekly` 改成一筆 `{ stat: 'sink_weekly_gain', amount: 1 }`；`weekly.ts` 每週一加 `weeklyGain`（匯出 `tuningWeeklyGain`）；裝上、換成一般版成功、效果 `tuning` 的同一份報告接 `floorLiftAfter`（匯出 `tuningFloorLift`），沉溺不到新的下限就抬上去、正文多一句。
- 寫法：原型「裝著時沉溺的下限 +2」寫 `cons: [{ stat: 'sink_floor', amount: 2 }]`；渴求・Endless「沉溺每週 +2」寫 `cons: [{ stat: 'sink_weekly_gain', amount: 2 }]`。第三項（每場第一次過載退 2 點行動點）沒做，等 M7-skill-mech-a。

### 1.6 `start_commission` 的 `on_done`

- `features/fixer/push.ts`：效果收 `on_done`（1～12 筆、每一筆是登錄過的效果、照效果驗；`chain` 這類指示擋下並說明）；`PushedOffer.on_done`（`fixer.push` 的 entry 存它）。
- `board.ts` 的 `accept`：接的是指名的委託時，把 `on_done` 抄進 `Job.on_done`（存讀檔還在）。
- `pay.ts` 的 `payoutDraft`：只在 done 那一支、`extraOutcome` 之後跑（內建來源、主角是行動者）；驗不過整批不給、正文多一句「委託說好的後續這一次沒有接上。」，入帳照樣成立。失敗、放棄不跑。
- 參數表 `engine/data/schemas/params/effect/start_commission.json` 多 `on_done`（`cpp:effects`）與一個例子；`start_commission` 本來就 `ai: false`，B022 多一個案例。

### 1.7 UI-TUNING-1 Q1、Q2

- Q1：`tuningList` 的每一列多 `block`（不看指定的是誰時裝不裝得了：`installBlockAnyTarget`；要指定人而一個候選都沒有是 `TUNING_NO_TARGET_TEXT`「沒有可以指定的人。」）與 `targets`（候選人數，只有寫了 target 的列有）。型別 `TuningRow` 匯出。
- Q2：入帳紀錄 `client_upset` 為真時 `rating_parts.client` 一定有（沒有就補 `CLIENT_UPSET_PART` −1，有的照原樣；做完與失敗都一樣）。

### 1.8 文件

- DATA 第 4 節（`adult_scene` 與 `chain` 同一個選項）、第 5 節（戰敗事件的 chain）、14.7（寫 false 與清掉）、效果位置參數表的 `flag` 那一列；EVENTS 第 5 節（場景做完再接續）、2.4 節 `start_commission` 那一列；LEWD_SYSTEM 第 4 節「引擎的寫法」（原型的兩條反面）。
- ADR 0060；`dev/invariants.md` 新的一節 2627～2636（2626 補一句指到 2636）。

## 2. 測試結果

從 `engine/`：

- `npx vitest run tests/features/M7-small-5.test.ts`：33 項全過。
- 相關的一批（`M7-small-5`、`M1-defeat*`、`M2-defeat`、`M3-defeat-net`、`M5-defeat-entry`、`M7-defeat-versions`、`M7-engine-I*`、`M2-director`、`M2-event-run`、`M6-director*`、`M7-chains-a*`、`M7-engine-A`、`M7-engine-G`、`M2-scene`、`M4-scene*`、`M3-scene-sync`、`M4-tuning*`、`M7-tuning-engine*`、`M4-sink*`、`M2-fixer*`、`M3-fixer*`、`M5-fixer-opinion`、`M2-commission*`、`M7-event-effects`、`M7-engine-H*`、`M2-npcs`、`M6-npcs*`、`tests/shell/M4-event-gate`、`tests/whitebox/B022`、`tests/core/layers`、`tests/smoke/invariants-doc`）：50 個檔 1531 項，1 項沒過，**不是這張的**：`M7-engine-H`「2550 每一張參數表的效果例子」，`params/effect/item.json` 的例子引用了不存在的 `it_toy_costume_swap_pack`（別張單正在改的檔）。
- `tests/data`：31 個檔 588 項，8 項沒過，**都不是這張的**：`schemas/item.json` 用了 `uniqueItems`、`params/battle/cover.json` 的 `until`（`cover_temp` 併進 `cover`，M7-skill-mech-a）、上面那個 item 的例子。`start_commission` 的參數表與例子都過。
- `tests/core`、`tests/shell`：75 個檔 2016 項，1 項沒過（`M7-core-schema`，同一個 `uniqueItems`，不是這張的）。
- `npx vitest run --config vitest.pending.config.ts M7-small-5-downstream`：7 項照預期失敗、3 項（守門用的）過。
- `npx tsc --noEmit`：0 錯。
- `python3 tools/docs/check.py`（repo 根）：0 個問題。
- 沒跑全部測試（依指示）。

## 3. 下游要接的

### A. 文件單（DEFEAT_EVENTS）＋轉換器：交貨之前補回 chain

`docs/content/DEFEAT_EVENTS.md`〈交貨之前（`df_handedover_maids_delivery`）〉：

1. 第二段的「讓她們檢查…之後交貨。」（`id: check`）、「被綁好…」（`id: bound`）：拿掉「（之後交貨：引擎不允許 chain 與成人場景放在同一個選項，這個選項不寫 chain，見問題）」，效果寫 `chain df_handedover_private`（`adult_scene` 照留）。場景結束才交人；那一刻 `df_handedover_private` 開不成（內容篩選）就記一句、不交人。
2. 第三段的 `check3`、`bound3` 寫「同第二段的第一／二個選項，照抄」，照抄之後也有 chain；masc、yuri 是 `inherit` 加 `patch`，跟著有。
3. 建議（問題 Q6）：〈私人的雇主（`df_handedover_private`）〉的登場角色 `$a`、`$b`、`$c` 寫 `carry: false`。chain 預設沿用同名的人（BP3）：masc、yuri 版的 `$b`（雇主，女性）會沿用交貨那一件的 `$b`（銀章女僕），`$c` 也可能沿用銅章女僕。

驗收：`engine/tests/pending/M7-small-5-downstream.test.ts`「下游 A」（讀 `tools/import/out/all.pack.json`）。

### B. 轉換器（IMP-26B 追加）：委託通知的 `on_done`

引擎的參數表已經有 `start_commission.on_done`；IMP-26B 說轉換器會自動打開。重跑之後 `wa_mm_queen_thin`、`wa_mm_queen_registry`、`wa_mm_majesty_scepter`、`wa_mm_ako_persona` 的 `start_commission` 帶 `on_done`，unresolved 拿掉那四條 engine-gap。`wa_mm_unfinished_subject` 的 `roster_add` 要文件先寫明是誰（IMP-26B 已列）。

驗收：同一檔「下游 B」。

### C. 轉換器（調校）：原型的兩條反面

`tn_*_proto` 的 `cons` 寫 `{ stat: 'sink_floor', amount: 2 }`；有產出 `tn_craving_proto` 時另寫 `{ stat: 'sink_weekly_gain', amount: 2 }`；unresolved 拿掉「引擎沒有『裝著時沉溺的下限』的欄位」。「每場第一次過載退還 2 點行動點」照舊列 gaps（等 M7-skill-mech-a）。

驗收：同一檔「下游 C」。

### D. 介面（cpp-ui，接 UI-TUNING-1）：拿掉兩個暫時的處理

1. `ui/src/components/body/TuningPanel.vue` 的 `installReason`：改讀引擎 `tuningList` 那一列的 `block`（store 的清單已經是 `tuningList` 的列，直接多兩個欄位），不再拿第一位候選人去問、不再自己寫「沒有可以指定的人。」；`targets === 0` 時不展開選人列。選了人之後每位候選人的按鈕照舊問 `installBlockFor(id, target)`。
2. `ui/src/lib/commissionView.ts` 的 `ratingPartRows`：拿掉 `clientUpset` 參數與補行（引擎保證 `client_upset` 為真時 `rating_parts.client` 是 −1）；`CommissionScreen.vue` 跟著改呼叫。
3. 事件的報告多一種 `event.chain_skip`（kind `event`，沒有開著的事件；正文一句「（下一件沒有發生：原因）」）：結束場景的那一步可能帶這一份，照一般的報告列出即可。

驗收（放 `ui/tests/body/M7-small-5-ui.test.ts`；**現在會失敗**：元件還在拿第一位候選人、還寫死那一句與 −1）：

```ts
// M7-small-5 給介面的驗收：調校清單讀引擎的 block／targets；評價明細只讀 rating_parts（dev/work/M7-small-5.md 第 3 節 D）。
// 跑法：在 ui/ 跑 npx vitest run tests/body/M7-small-5-ui.test.ts
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ratingPartRows } from '../../src/lib/commissionView'

const src = (p: string) => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')

describe('M7-small-5：介面拿掉暫時的處理', () => {
  it('調校面板不拿第一位候選人去問、不自己寫「沒有可以指定的人」：讀那一列的 block', () => {
    const vue = src('components/body/TuningPanel.vue')
    expect(vue).not.toMatch(/choicesOf\([^)]*\)\[0\]/)
    expect(vue).not.toContain('沒有可以指定的人')
    expect(vue).toMatch(/\.block\b/)
  })
  it('評價明細只讀 rating_parts：client_upset 不再補行（引擎保證有 client 項）', () => {
    const rows = ratingPartRows as (...args: unknown[]) => Array<{ key: string; text: string }>
    expect(rows({ stealth: 1 }, true).map((r) => r.key)).toEqual(['stealth'])
    expect(ratingPartRows({ stealth: 1, client: -1 }).map((r) => [r.key, r.text])).toEqual([['stealth', '+1'], ['client', '−1']])
    expect(src('lib/commissionView.ts')).not.toMatch(/label: '雇主不滿', value: -1/)
  })
})
```

## 4. 問題（交總指揮）

### Q1　場景做完之後下一件被跳過，臨時的登場角色留著
- 前因後果：origin 帶 `then` 的場景結束時，npcs 不清臨時的登場角色（下一件要用）。下一件在那一刻被 BP13 擋掉時，這些人留到下一次事件或場景結束的清理才清（存檔裡多幾個沒人用的臨時角色，畫面看不到）。
- 選項：(a) 維持；(b) `event.chain_skip` 那一份也帶清理（npcs 聽這個 action，清前一件的臨時角色）。
- 建議：(a)；下一次清理就清掉，沒有可見的影響。內容多了再做 (b)。

### Q2　戰敗事件 chain 到戰敗事件時，金額上限照哪一刻
- 前因後果：接手的那一件在開的那一刻照當下的狀態組成內嵌的事件，扣錢的上限（`moneyLimit`）照那一刻的錢算；前一件已經扣過的錢不算回去。
- 選項：(a) 維持；(b) 照戰敗開頭那一刻的上限、兩件合計。
- 建議：(a)：每一件各自照「當下拿得出的錢」夾，和一般事件一致。

### Q3　`on_done` 只在成功了結時跑；失敗要不要另一組
- 前因後果：總指揮定「成功了結才算」。目前的內容（四件委託通知）都只要成功的後續。
- 選項：(a) 維持，只有 `on_done`；(b) 另加 `on_fail`（失敗時跑）。
- 建議：(a)；真的有內容要失敗的後續再加 (b)，寫法同 `on_done`。

### Q4　`flag { eq: false }` 的語意（DOC-EV8 Q18）
- 前因後果：寫 false 會留下鍵；`eq: false` 只認得「存了 false」，從沒設過的不算。現有內容沒有人用 `eq: false`。
- 選項：(a) 維持並寫清楚（已寫進 DATA 14.7）；(b) 改成 `value: false` 等於清掉。
- 建議：(a)。(b) 會讓「明確拒絕過」與「沒遇過」分不出來，以後要分的內容沒有寫法。內容要表達「不是那樣」一律用 `not flag`。

### Q5　惡意韌體的 `sink_weekly` 要不要併進 `sink_weekly_gain`
- 前因後果：調校的 `sink_weekly` 已經改成衍生數值；惡意韌體（features/malware）的同名開關照舊自己 +1、自己出 `malware.week`。兩個都在時各加各的（和以前一樣）。
- 選項：(a) 維持；(b) 惡意韌體也改成給 `sink_weekly_gain`，每週一只出一份報告。
- 建議：(a)：報告的來源不同（玩家要知道是韌體），不併。

### Q6　`df_handedover_private` 的登場角色要不要寫 `carry: false`
- 前因後果：見第 3 節 A 第 3 點。這是內容的寫法，引擎照 BP3 做。
- 選項：(a) 三位都寫 `carry: false`；(b) 只有雇主（`$a`、`$b`）寫，金章女僕想沿用交貨那一件的人就把兩邊的代號對齊；(c) 不寫。
- 建議：(a)，最不容易出錯；要沿用同一位女僕再改成 (b)。

## 總指揮審定（2026-12-05）

- 收下：Q5 場景做完再接續（`Origin.then`），另修戰敗事件 chain 到戰敗事件；Q18 照現況寫進 DATA 14.7；TE-5 前兩項；`on_done`；`tuningList` 每列帶 `block`／`targets`；`client_upset` 保證 `rating_parts.client` −1。ADR 0060，不變式 2627～2636。
- 問題 1～6 照建議。
- 下游：
  - A 由總指揮直接改：`df_handedover_maids_delivery` 的 check、bound 補回 `chain df_handedover_private`，check3、bound3 照抄同一段，跟著生效；`df_handedover_private` 三位登場角色寫 `carry: false`。
  - B、C 交 IMP-34。
  - D 交 UI-TUNING-2。
- 測試的紅燈：M7-engine-H 的 2550（item 參數表的例子引用了 `it_toy_costume_swap_pack`），以及 tests/data 的幾條，都是 M7-tuning-core 進行中的檔案，由它收尾時處理。
