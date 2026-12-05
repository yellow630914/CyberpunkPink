# M7-small-6（打工的生成雇主：`job.employer_role`、核心的掛點 `npc.spawn`；IMP-33 總指揮審定 (b)，2026-12-05）

- 交給：cpp-architect（自己設計並實作；**不改 `tools/`、`ui/`、`docs/content/`，不碰 battle、netcombat、abilities、tuning、gear、trade**）
- 來由：[IMP-33](IMP-33.md) 第一節第 4 項、第三節與總指揮審定 (b)：job 加 `employer_role`，同一份工作每次都回到同一位生成的雇主，那個人留在名冊、可以累計親密度，「雇主親密度 20／40」才有對象。
- 規格與決定：[ADR 0062](../adr/0062-生成的雇主employer_role-核心掛點npc.spawn-第一次需要時生一位-舊存檔不補.md)；DOWNTIME 4.1a「雇主的兩種寫法」「生成的雇主」；EVENTS 2.1（cast 的 `{ trigger: 'employer' }`）；DATA 1.1（`emp_<序號>`）。
- 驗收測試：`engine/tests/features/M7-small-6.test.ts`（不變式 2643～2649，21 項）。
- 給下游的驗收（現在會失敗）：`engine/tests/pending/M7-small-6-import.test.ts`（第 3 節 A）；介面的在第 3 節 B。

## 1. 做了什麼

### 1.1 核心：掛點 `npc.spawn`（ADR 0062 第一節）

- `core/state/hooks.ts`：`NpcSpawnQuery { state, id, gen, seed, by }`、`NpcSpawnAnswer { actor, changes }`、HookMap 的 `npc.spawn`。
- 新檔 `core/rules/spawn.ts`（L4，由 `core/rules/index.ts` 匯出）：
  - `spawnNpc(k, state, q)`：id 不合 `SPAWN_ID_PATTERN` 或已經是角色時不問（null）；沒有人回答是 null；回答的 `actor` 要等於 q.id、`changes` 要有那個 id 的 `actor.add`，不對丟錯並點名；處理函式只讀（嚴格模式 `readGuard`）。
  - `spawnGenProblems(gen, at)`：gen 的格式。鍵只有 kind、faction、gender、occupation、wealth_min、age、name、district；**不分版本**（gender 寫 `{ default, masc, yuri }` 擋）；年齡 18～75（`SPAWN_AGE`）；財富 0～5。
- `core/types/ids.ts`：`NPC_KIND_IDS`（citizen、runner、staff）與 `NpcKindId`；`features/npcs/model.ts` 的 `NPC_KINDS` 指向它。

### 1.2 npcs 回答 `npc.spawn`

- `features/npcs/index.ts` 的 `spawnAnswer`：照 gen 生一位（`generateNpc`，seed 是 `spawn:<q.seed>`，區是 gen.district 或現在的區，kind 沒寫是 citizen），回 `npcs.gen`、`actor.add`（**不掛臨時記號**，事件結束的清理不清他）、`npcs.promote`（進那一區的名單）。id 已經是角色或生成的人時不答。

### 1.3 work：`employer_role` 與生成的雇主

- 資料（`features/work/model.ts`）：`JobEntry.employer_role?: { title, gen? }`（`EmployerRole`；title 不空、最多 `EMPLOYER_TITLE_MAX` 30 字；不收別的鍵；gen 照 `spawnGenProblems`）；`employer` 與 `employer_role` 只能寫一個。工作狀態 `JobState.employer?`（`readWork` 收文字）。
- 新檔 `features/work/employer.ts`：
  - `employerFor(k, state, job, js?)`：固定的照舊；生成的記著而且還在 `state.actors` 就是他；否則問 `npc.spawn` 生一位，id `emp_<uid>`，變更最前面是 `{ op: 'uid', advance: 1 }`。
  - `employerGen(job)`：預設 kind `staff`（`EMPLOYER_KIND`）、occupation 是稱呼、district 是工作的區，`employer_role.gen` 蓋過。
  - `employerOf`（不生人，只讀記著的）、`recordEmployer`（一筆 ext 變更）、`employerLabel`（「稱呼＋名字」）。
- 上班（`shift.ts`）：第一班生人的變更接在最前面，`done` 記 `employer`；升階看的親密度（`needProgress`）、升階事件的叫法、大失敗的親密度 −3 都照這一位（第一班才生的那一位，大失敗照套過生人變更的狀態算）。
- 事件（`index.ts` 的 `employerCast`）：`{ trigger: 'employer' }` 的那一份工作寫 `employer_role` 時，記著的那一位；還沒有就這一次生一位，回答帶 `changes`（生人＋記下）。導演原本就收這種回答（`changes` 裡有那個 id 的 `actor.add`），沒改導演。
- 載入檢查（`index.ts`）：`need.affinity > 0` 要有 `employer` 或 `employer_role`；寫 `employer_role` 而沒有人回答 `npc.spawn`（npcs 沒裝）時擋下；gen 的勢力、區照查引用。
- 畫面（`view.ts`）：`jobView` 的 `employer` 生成的那一位在狀態裡才有（`{ id, name, affinity }`），還沒生是 null；另給 `employer_role`（稱呼）。
- 算關係（`chains.ts` 的 `relate.cast`）：雇主照 `employerOf`。

### 1.4 欄位表與文件

- `engine/data/schemas/job.json`：`employer_role`（`onlyWhen: { employer: absent }`；title、gen 的每一格都有說明，gen 的 kind 帶中文標籤、faction 與 district 是引用）；`employer` 加 `onlyWhen: { employer_role: absent }`；新例子 `jb_role`（gen 寫滿）。`engine/data/schemas/event.json`：cast 的 `trigger` 說明提到生成的雇主。效果與條件的參數表（`schemas/params`）不用改：`employer_role` 不是效果或條件。
- 文件：DOWNTIME 4.1a（「沒有雇主的打工」改寫成「雇主的兩種寫法」；「生成的雇主」整段改成引擎現在的做法）；EVENTS 2.1 `cast` 那一格的 `{ trigger: 'employer' }`、4.1 節觸發點表打工那一列；DATA 1.1（`emp_<序號>`）。
- ADR 0062；`dev/invariants.md` 新的一節 2643～2649。

## 2. 測試結果

從 `engine/`：

- `npx vitest run M7-small-6 work npcs npc- director tests/data tests/core/layers tests/smoke/invariants-doc`：53 個檔 1275 項全過（含 `tests/features/M7-small-6.test.ts` 21 項）。
- `npx vitest run --config vitest.pending.config.ts M7-small-6`：3 項照預期失敗（轉換器還沒改），2 項（守門用的：固定雇主六份照舊、十九份過格式檢查）過。
- `npx tsc --noEmit`：0 錯。
- `python3 tools/docs/check.py`（repo 根）：63 個檔案，0 個問題。
- 沒跑全部測試（依指示）。

## 3. 下游要接的

### A. 轉換器（cpp-data 或轉換器的負責人；`tools/import/world_life.py`）

1. `convert_jobs`（約第 112 行建 `e` 的地方）：`j.get('employer_role') and not j.get('employer')` 時寫 `e['employer_role'] = {'title': j['employer_role']}`（稱呼原文，不加不減；不寫 gen，見問題 Q2）。
2. 同一個函式的階段（約第 131 行）：`'affinity': AFF[i] if j.get('employer') or j.get('employer_role') else 0`，十三份的階段二、三變成 20／40。`need.extra` 照原樣（五份勢力好感的取捨見 Q1）。
3. 約第 147～150 行：不再記「`employer：角色：X（生成）`」的 engine-gap；`src[jid]['employer_role']` 照記（出處）。
4. 重跑 `build_all.py`。

驗收：`engine/tests/pending/M7-small-6-import.test.ts`（十三份的 title、沒有 employer、階段二 20／階段三 40、固定雇主六份照舊、unresolved 沒有那十三條、十九份過引擎的格式檢查）。全綠之後搬到 `engine/tests/data/`。

### B. 介面（cpp-ui；`ui/src/dialogs/WorkDialog.vue`）

`jobView` 多 `employer_role`（稱呼）。現在第 62 行只在 `j.employer` 有值時寫「雇主：名字・親密度」，寫 `employer_role` 的工作在第一班之前什麼都不顯示，生了之後也只有名字。

1. `j.employer_role` 有值、`j.employer` 是 null：寫「雇主：店長（還沒見過）」。
2. 兩個都有：寫「雇主：店長 阿凜・親密度 N」（稱呼在前）。
3. 固定雇主（沒有 `employer_role`）照舊。

驗收（放 `ui/tests/life/M7-small-6-ui.test.ts`；**現在會失敗**：元件沒有讀 `employer_role`）：

```ts
// M7-small-6 給介面的驗收：打工面板顯示生成雇主的稱呼（dev/work/M7-small-6.md 第 3 節 B）。
// 跑法：在 ui/ 跑 npx vitest run tests/life/M7-small-6-ui.test.ts
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const src = (p: string) => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')

describe('M7-small-6：打工面板的生成雇主', () => {
  it('讀 jobView 的 employer_role（還沒見過時也顯示稱呼）', () => {
    const vue = src('dialogs/WorkDialog.vue')
    expect(vue).toMatch(/employer_role/)
    expect(vue).toContain('還沒見過')
  })
})
```

## 4. 問題（交總指揮）

### Q1　五份勢力好感的工作：雇主親密度與勢力好感要兩個都要嗎
- 前因後果：DOWNTIME 4.1a「附帶欄寫了勢力好感的，`need.extra` 改用那個勢力的好感 20／40」是這十三份**沒有雇主時**的替代。現在有生成的雇主，轉換器照通則寫 `affinity: 20／40` 之後，夜市碼頭、熔爐、勞軍團、墳場、藍月五份的階段二、三要**時數＋雇主親密度＋勢力好感**，比其餘八份多一個條件。
- 選項：(a) 兩個都要（轉換器只改 affinity，extra 照原樣）；(b) 這五份照舊只看勢力好感（affinity 寫 0，其餘八份寫 20／40）；(c) 只看雇主親密度，拿掉勢力好感的 extra。
- 建議：(a)。勢力好感是設計表上寫的附帶條件，不刪；難度留給調數值時看（升不上去再改成 `any`：親密度或好感其一）。pending 測試照 (a)／(c) 寫（十三份都驗 20／40）；選 (b) 時把那五份從「20／40」那一項拿掉。

### Q2　十三位要不要寫 gen（性別、年齡、勢力）
- 前因後果：設計書只寫了稱呼。沒寫 gen 時引擎照 npcs 的生成規則（那一區的人口、內容篩選）抽性別與年齡；「管帶路生意的老婆婆」可能抽到年輕人或男性，「金星的隊長」「午夜騎兵的領班」不一定是那個勢力的人。
- 選項：(a) 先不寫，生成照區；(b) 文件單在 DOWNTIME 4.1a 的表加一欄（性別、年齡、勢力），轉換器照寫 gen；(c) 只補明顯的幾位（老婆婆 `gender: female, age: [60, 75]`；金星、午夜騎兵寫 faction）。
- 建議：(c)，由文件單補進 4.1a 的表（`docs/content` 不用動），轉換器照表寫 gen。格式已經支援，不用改引擎。

### Q3　同一件事件寫兩個 `{ trigger: employer }`，而雇主還沒生過
- 前因後果：導演在 cast 之間不套變更，兩次問的是同一份狀態，會生兩次同一個 id，`actor.add` 重複，事件開不起來。**現在的流程碰不到**：帶 `where.job` 的觸發點只有上班，上班那一班已經先生好、記下，事件看到的是生過之後的狀態（測試「2647」第一項）。只有以後別的觸發點也帶 `where.job`、或別的功能也在 `director.cast` 裡臨時生人時才會發生。
- 選項：(a) 維持，等第二個用法出現；(b) 導演的 `resolveCast` 去重：後面的回答要加的人前面已經加過，就直接用那個人、不再套他的變更；(c) 導演在 cast 之間把前面的變更套到一份工作用的狀態再問（通用，但會改變現有事件生成人的結果，例如名字不重複的判斷）。
- 建議：(a)；第二個用法出現時做 (b)（改動小、不影響現有事件）。

### Q4　第一班才生的雇主不在那一班的「算關係」裡
- 前因後果：`relate.cast` 問的是套上報告之前的狀態，第一班才生的那一位還不在 `state.actors`，那一份不把他算進去；第二班起都算。
- 選項：(a) 維持；(b) work 的回答改讀報告的變更（看到生人的 `actor.add` 就算他）。
- 建議：(a)：第一班只是認識，沒有可以算的關係；(b) 要讓 relate.cast 讀草稿的變更，別的回答者也要跟著想這件事。

### Q5　要不要自動變成主角認識的人
- 前因後果：生成的雇主留在那一區的名單，但沒有關係的紀錄（不在通訊錄、親密度從 0 起）。IMP-33 審定的「留在名冊」我讀成 npcs 那一區的名單。
- 選項：(a) 維持，認識照一般的路（打工的第一件事件寫 `relation` 之類的效果）；(b) 生的那一刻就自動認識（work 在變更裡加一筆關係）。
- 建議：(a)。(b) 等於每份打工都送一位聯絡人，會讓通訊錄塞滿只見過一次的人；要認識的由內容決定。

### Q6　ADR 與不變式的編號
- 前因後果：開工時 dev/adr 最大是 0060，M7-tuning-core 同時用了 0061 與不變式 2637～2642，這張改成 ADR 0062、不變式 2643～2649（開頭的程式註解都已改成 0062）。
- 選項：(a) 維持；(b) 收尾重編時再對一次。
- 建議：(a)，不用處理。

## 總指揮審定（2026-12-05）

- 收下：`employer_role`、核心掛點 `npc.spawn`、第一次需要雇主時生一位、舊存檔不補。ADR 0062，不變式 2643～2649。
- 問題 1：兩個都要，雇主親密度和勢力好感都留著。
- 問題 2：先不寫 gen，照稱呼生人，算近似，列進總表。之後潤色單看情況補。
- 問題 3、4、5：照建議。
- 下游：
  - 轉換器開 IMP-36。
  - 介面開 UI-WORK-1。
