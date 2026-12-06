# PROBE-commission-defeat：冒煙第七輪兩個斷點（B-新2 戰敗之後被「三選一」擋住、B-新1 第一階段單人都輸）

- 做的人：cpp-tester-probe；日期 2026-12-06；分支 claude/stoic-gauss-lqlz0t
- 目標：追出根本原因、判斷測試、資料或引擎、給最小修法與正確的呼叫順序。只追查，不改 `engine/src`、`docs/content`、`formal-full-game.test.ts`。
- 產出：
  - 探針腳本 `engine/tests/probe/commission-defeat.probe.test.ts`（`cd engine && PROBE_OUT=<檔案> npx vitest run tests/probe/commission-defeat.probe.test.ts`，約 2～3 分鐘）
  - 追蹤紀錄 `dev/probes/commission-defeat-2026-12-06.md`
  - bug：`dev/bugs/2026-12-06-B119.md`（高，待決策）、`B120.md`（低，待查）
- 規則遵守：不審核玩家匯入的東西；`engine/src`、`docs/content`、`formal-full-game.test.ts` 沒動；沒有 commit、stash；沒有跑整套測試（只跑自己的探針）。

## B-新2 結論：**測試的問題**（呼叫順序與讀狀態的方式），引擎和規格一致

### 不是你猜的那兩種

- **不是 `defeat.entry`**：等著的戰敗 `defeatOf(state).entry` 是 undefined（戰鬥來的）；日誌的訊息「重來這**場**戰鬥」是核心的 `defeat` 活動（`engine/src/core/action/coreActivities.ts:50-56`，看戰鬥快照），入口活動的訊息是「重來這**一**場」（`engine/src/features/defeat/entry.ts:153`）。`defeat.entry` 只給不從戰鬥來的戰敗（輿論戰被帶走），委託的戰鬥不會走。
- **不是三選一做完沒清掉**：`acceptDefeat` 一成功，`defeatOf` 立刻是 null，七個出身都驗過。
- **也不是少做了三選一**：`takeDefeat`（`formal-full-game.test.ts:134-145`）最後一行就是 `acceptDefeat`，它沒有成功。

### 根本原因

1. 輸了之後先演戰敗事件（`view: always`），事件選完之後，**大部分的戰敗事件會接一場成人場景**（hive、corp、under 的 `df_robbed_nora_roof`，nomad 的 `df_pow_starbelle`，pleasure 的 `df_pinned_eden`，sakura 的 `df_lesson_guard_underground`；只有 oldport 的 `df_stripped_oldport_van` 沒有）。
2. 場景進行中，`acceptDefeat` 丟 `ActionBlocked`：`engine/src/features/defeat/flow.ts:354`（`acceptBlock` → `k.activity.blockOf('commit:defeat.accept')`）回傳 `engine/src/features/scene/index.ts:667` 的原因「成人場景進行中：先按「停下」結束這一場，才能做別的事。」
3. `takeDefeat` 的 `acceptDefeat`（`formal-full-game.test.ts:143`）沒有 catch，丟出去，步驟失敗，等待中的戰敗還在 → 核心的 `defeat` 活動擋掉之後所有 `go`、`chooseFace`、`startBattle`、BOND、商店、存讀（日誌 18-20、41-43、72-74、95-97、146-148、171-173 行）。
4. 日誌的 notes 在 hive 一類沒有「已接受結果」那一行；有那一行的是 oldport，它是另一個問題（下一節）。

### 正確的順序（冒煙代理照這個改 `takeDefeat`）

輸了（`fightOut` 回 `lose`）之後：

```ts
import { sceneAct, sceneRawOf } from '../../src/features/scene'

function takeDefeat(g: Game, notes: string[]): void {
  const d = defeatOf(g.state)
  for (let i = 0; i < 30 && defeatOf(g.state); i++) {
    const ev = eventView(g.k, g.state)
    if (ev) {                                   // 1. 戰敗事件：第一個選得了的選項，一直選到事件關掉
      const o = ev.options.find((x) => !x.locked)
      if (!o) throw new Error(`委託戰敗事件 ${ev.event} 的選項都選不了`)
      g.commit(chooseOption(g.k, g.state, o.id))
      continue
    }
    if (sceneRawOf(g.state)) {                  // 2. 事件接的成人場景：按「停下」
      g.commit(sceneAct(g.k, g.state, { kind: 'stop' }))
      continue
    }
    g.commit(acceptDefeat(g.k, g.state))        // 3. 三選一：接受結果
  }
  if (defeatOf(g.state)) throw new Error('戰敗事件走完、場景停下之後，等待中的戰敗還在')
  notes.push(`委託階段戰敗：${d?.event ?? '（沒有戰敗事件）'}，已接受結果`)
}
```

- 規格：docs/systems/COMBAT_SYSTEM.md 8.3（先演戰敗事件，再選要不要接受結果）、8.4（三選一：接受結果／重來這場戰鬥／回到這個階段開始時；委託失敗是旗標，由事件決定）。三選一從輸的那一刻就開著（活動 `defeat`），事件、成人場景是在它裡面進行的；`acceptBlock`（`defeat/flow.ts:352-355`）要求事件看完、場景停下才收「接受」。
- `sceneAct stop` 在場景剛開、還沒做任何行動時就成立（探針七個出身都驗過）；`sceneSkip` 也行（還沒動過時），`sceneInterrupt` 是給別的功能被外面打斷用的，不要用。
- 不要用 `retryDefeat`／`stageDefeat` 當「選好了」，它們不是接受。

### 同一條路上的另外三個測試問題（oldport 與之後的連鎖斷點）

1. **讀不到結束後的委託**：`latestJob`（`engine/src/features/fixer/model.ts:664-665`）只回 `status === 'active'` 的。委託一結束（`done` 或 `failed`）它就是 null：`formal-full-game.test.ts:479-481`（「階段打完但委託狀態是 沒有」）、485（`latestJob(g.state)!` → 「Cannot read properties of null (reading 'status')」）。贏的路徑一樣會斷，不只輸的。改法：出發前記 `const jobId = latestJob(g.state)!.id`，之後用 `jobOf(g.state, jobId)`（`fixer/index.ts` 有匯出）讀 `status`、`readFixer(g.state).pending` 看待領。注意 `fails_commission: false` 的事件（hive、corp、under 的 `df_robbed_nora_roof`）接受之後委託還是 `active`、run 回到選分支：`playStageSafe` 迴圈（`for i < 4 && active`）要能接著走，並且在 `readRun(g.state)?.step === 'branch'` 時**跳過 `chooseFace`**（直接 `chooseBranch`，否則「這個階段的面選好了，現在要選分支」）。
2. **第二件「打輸一次」直接 `surrender`**（`formal-full-game.test.ts:492-501`）：第一階段的保全要走到 `post` 才開戰；沒開戰就「surrender：現在沒有在戰鬥」。在 `chooseBranch` 之後、`surrender` 之前加 `clearPending`，再 `if (!g.battle) engage(g)`（`engine/src/testkit/steps.ts:93`，從 `../../src/testkit` 匯出）。
3. **步驟丟錯時委託的 run 還開著**：這一步的 `surrender` 失敗後，run 沒收，之後 BOND、商店、存讀、推進 14 天全被「討債／回收・超商進行中，只能做副本裡的事」擋住（日誌 129-132 行）。這是 2 的連鎖；修了 2 就不會；若還要保險，步驟失敗時用 `retreat`／放棄收掉。

## B-新1 結論：**引擎缺一段（B119）加上測試沒做建角該做的事**；不是資料問題、也不是平衡數值

- **新角色接的第一件委託怎麼挑**：`fixer/gen.ts:813-814`：等級 = 信譽階（新角色 1）±1（`pick([-1,0,0,1])`），所以是 1 或 2 級；類型與勢力由中間人的門路與地盤定；第一階段的 `encounter` 是模板寫死的 4 個雜兵（4 點）。規格（FIXER、COMMISSIONS、BALANCE）對開局沒有「先僱人」或「第一件保證打得過」的預期；規格預期的是「建角用 12 點買裝備、開場名冊上有一位固定夥伴加雷、自己召集」（CHARACTER.md 5.4、NPC_SYSTEM.md 665 行）。輔助面要僱人是 COMMISSIONS 6.5 的另一件事，和主面打不打得過無關。
- **示意世界為什麼打得過**：`testkit/scenarios.ts:187-200` 的 `makeCommissionGame` 用 `STRONG_PC`、`TEST_GEAR` 補武器、`join` 加 `muster` 一個行者，隊伍兩人；遭遇是 `minion, minion, elite`（`testkit/world.ts:144`）。正式世界的冒煙什麼都沒做：主角一人、空手。
- **測試沒做的事**（對照規格，都是玩家開局該做的）：
  1. 建角草稿不買裝備：`draftFor` 沒給 `gear`（`CreationDraft.gear`，`creation/model.ts:89`）。要照 `origin.suggested.gear`／`bridge`（`pack.json` 每個出身都有）；
  2. 買了還要穿：`gear/creation.ts:6`「沒穿也沒帶，由玩家在遊戲裡整理」。每一件 `wpn_`、`arm_` 開頭的用 `equip(g.k, g.state, 'pc', uid)`（`gear/equip.ts:108`；uid 是背包 `stack.data.uid`）；
  3. 沒有召集夥伴：`rosterView(...).members` 的開場夥伴與雷要 `muster(k, state, { party: [...], tagalong: [] })`（`roster/ops.ts:263`）。但**這一步現在幫不上**：夥伴空手、沒有 `ai`（B120），而且遭遇不縮減（B119）。
- **只靠測試做得到什麼**：買裝備、穿上之後單人還是輸（探針的 gear 一組七個全輸，4 個敵人）。所以測試沒有辦法讓第一階段變成「打贏」，除非遭遇縮減（B119 引擎修，或測試用繞過）。
- **測試建議**：第一階段輸是一條合法的路（規格 8.4），本來就會走 `takeDefeat`；贏的路徑與結算要另外走：
  - 繞過（標在路線裡，和其他繞過同一種）：進了階段（`chooseBranch` 之後、`walkTo(post)` 之前）把保全崗的守備砍成 1～2 個：

    ```ts
    const at = g.state.maps.at
    const inst = g.state.maps.instances[at!.map] as unknown as { ext: { guards: Record<string, { foes: unknown[] }> } }
    for (const gd of Object.values(inst.ext.guards)) gd.foes = gd.foes.slice(0, 2)
    ```

    探針結果（穿好建議裝備、單人）：砍成 2 個，hive、corp、nomad 贏；砍成 1 個再加 pleasure、under 贏；sakura 砍到 1 個也輸；oldport 入口就開戰，砍不到。
  - 同時 `draftFor` 買 `suggested.gear`、`bridge` 並 `equip`（這是玩家該做的，不算繞過）。
- **判斷**：不是資料問題（委託等級與敵人都在規格的範圍：±1、勢力正確、點數 4）；不是平衡數值（數字是對四人隊伍算的）；是**引擎沒有把規格的「每少一人 −1.5」做進去**（B119）加上**冒煙的建角沒買裝備、沒穿**。最小修法在 B119。

## 其他觀察（不是這兩個斷點）

- 日誌 run49 的最後一場 `formal-full-game` 還有七個出身共同的第一個斷點「移動到別的區（計程車）」（`visited` 為空，已知，是 PROBE-formal-block 的 B1，冒煙程式已經改成沿出口走），和這張工單無關。
- `sakura` 出身買了近戰柳葉刀、單人打 1 個同擔（41hp、4d）也輸，沒有追原因（可能是近戰要靠近、出手次數），要不要追請決定。
- 我在查的中途有兩次違反「改檔只用 Write/Edit」：一次對 `/dev/null` 下了一條沒有效果的 `sed`（失敗，沒改到任何檔），一次想用 node 腳本改探針檔，被權限擋下沒有執行；之後探針檔都是用 Edit 改的。
