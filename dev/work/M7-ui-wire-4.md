# M7-ui-wire-4（M7-engine-followups-4 的介面接線；2026-12-05）

## 做了什麼
- `ui/src/stores/engine.test.ts`：perkSummary 比對加 `over: 0`（綠）。
- 建角超出 N 改讀引擎：第 6 步 `CyberStep` 用 `summary.cyber.over`；特質 `NewGameScreen` 用 `perkSummary().over`（`tr.over`）；裝備 `GearStep` 在 `summary.gear.over > 0` 時多一行「超出 N，要退掉一些」（`data-gear-over`）。`tests/creation/M7-ui-creation-knobs.test.ts:316` 的原始碼比對跟著改。
- `LogView.vue` 改 `import type { TextInfo } from '@engine/src'`。
- 物品大類 `toy`（成人道具）：`OwnedList`、`lifeView`（圖示）、`gearView`（篩選歸 `misc`、名字）、`data/types.ts`。
- 連動種類 `trouble`（麻煩，警示色 `--warn`）：`commissionView.ts`、`RunTab.vue` 的 `.kc.warn`。
- 直播目標：介面本來就只讀 `goals[].met`／`settled`（LiveGoals、LiveBar、LiveLayer、備忘），沒有用 `counts[...]` 自算，也沒有自己的事件名表，不必改。
- HC2：設定的「完整保留最近幾則日誌」說明加「存檔時才整理存檔檔案，讀檔後才看得到封存」。
- 沒動 `ui/src/stores/engine.ts`（不需要）。

## 驗證
- `vue-tsc --noEmit` 乾淨；`engine.test.ts`、`M7-ui-creation-knobs`、`M4-ui-creation`、`M5-ui-live`、`tests/commission` 全過。
- 真瀏覽器截圖（2x）在 scratchpad `ui-wire-4-shots/`：`1-建角第6步-超出.png`（超出 5）、`1b-...-手機.png`、`2-建角特質-超出.png`（超出 14）、`3-直播目標.png`。裝備步的超出行沒截圖（只在點數超出時出現）。

## 問題
- HE1 `LinkRow` 沒帶 `major_only`，踩點與簡報標不出「大勝才給」。選項：(a) 引擎在 `LinkRow` 加 `major_only`，介面再標；(b) 不標。建議 (a)，交 cpp-architect。
- HE2 `ui/src/data/demo/live.ts` 沒有用新目標（`alert_reach` 等）的示意資料。選項：(a) 之後加；(b) 不加。建議 (b)，除非要做示範。
- HE3 `ui/src/lib/` 的規則回報：這輪沒新發現。
