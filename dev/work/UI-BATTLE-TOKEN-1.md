# UI-BATTLE-TOKEN-1（M7-DD4 的介面五項、PartView.intimate；總指揮 2026-12-05）

- 交給：cpp-ui。引擎只動 `features/scene` 的 `PartView`。
- 來由：`dev/work/M7-DD4.md`「之後要接的」與審定、ADR 0051、`dev/work/NS-FOLLOW-1.md` 第 7 點與審定。
- 不改：`core/battle`、`features/abilities`、`features/combat`（M7-DD7）；director、commission、contract、home、world。不 commit、不 stash。
- 驗收測試：`ui/tests/battle/UI-BATTLE-TOKEN-1.test.ts`。

## 範圍
1. 單位身上的代幣讀引擎的 `tokensOf`（戰鬥狀態與技能 buff 一起）。
2. `load_dot` 的名字從 `statusRuleOf`。
3. 反轉過的 buff 要顯示。
4. 紀錄的四種拍子（偷取、反轉、引爆、打不到）分類。
5. 回合開始的發作排在「輪到」之後。
6. `INTIMATE_PARTS` 搬進引擎，`PartView.intimate`，介面改讀。

## 完成筆記
2026-12-05 完成（cpp-ui）。見回報。

## 總指揮審定（2026-12-05）
- UT1：(b)。引擎在回合開始的發作拍加 `data.turnStart: true`，介面改成認這個標記。交給 M7-DD7 一起做，它正在改 core/battle；介面那一行等 DD7 做完再改。
- UT2：(b)。`BattleToken` 加 `flipped?: true`，交給 M7-DD7。
- UT3：不動。
- UT4：(a)。
