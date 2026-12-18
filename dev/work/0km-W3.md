# 0km-W3：內海的攻擊接上範圍的一擊與掃射

- 交給：cpp-feature
- 目標：內海的攻擊（`net_attack`）用手上武器構裝的 `area` 打相鄰兩格或三格；帶 `sweep` 特性的武器構裝可以掃射（打完目標過定力，沒過被壓制）；打和人重疊的東西時讀構裝的 `vs_overlay`（G9）。
- 規格出處：dev/work/0km-plan.md 第 2 節 G3、G4、G9，3.1、3.2 節；docs/systems/COMBAT_SYSTEM.md 第 5 節「打相鄰幾格的武器」與掃射；dev/adr/0126 第一、二節；docs/systems/DATA.md 第 2 節「0km-W1 加的」。
- 前置：W1（核心，已做完）。構裝的 `area` 怎麼從資料進到武器（`features/deck/battle.ts`、`features/netcombat/body.ts` 呼叫 `weaponFromClass` 時帶 `area`）是 W2 的事；這張單只讀 `wielded(u).area`，測試直接把 `area` 寫在手上那一把上。
- 可以改的路徑：`engine/src/features/netcombat/actions.ts`、`engine/tests/pending/0km-W3.test.ts`（做完搬到 `engine/tests/features/`）。
- 可以用的介面（核心，不要改核心）：
  - `engine/src/core/battle/area.ts`：`areaPick(view, attacker, weapon)`（鍵 `'also'`）、`areaSlots(weapon, slot, also?)`。
  - `engine/src/core/battle/run.ts`：`run.attack(attacker, target, { spend: 0, area: { slots } })`、結果的 `splash`；`run.sweepSave(target, dc, by?)`（回傳 `{ ok, suppressed } | null`）。
  - `engine/src/core/battle/targeting.ts`：`AREA_TAG`、`AREA_SPLASH_TAG`。
  - 掃射的 DC：`SWEEP_DC`（13，`engine/src/features/combat/attack.ts` 匯出）＋武器 `fx.suppress_dc`（`weaponFxOf(run.k.content, w)?.suppress_dc`，核心）。netcombat 不 import combat 的內部檔：DC 照抄成 netcombat 自己的常數並寫註解指到 COMBAT_SYSTEM 第 5 節，或改從 `features/combat` 的 index 拿（要先確認 index 有匯出）。
- 要做的：
  1. `net_attack` 的 `picks`：原本的干擾選項之外，`areaPick(view, u, wielded(u))` 不是 null 就列；手上的構裝帶 `sweep` 特性時列 `{ key: 'sweep', kind: 'toggle', required: false, options: [{ value: true, label: '掃射：不管有沒有打中，目標要過定力豁免，沒過就被壓制', blocks: [], for: 敵方的每一個人 }] }`（寫法照 `features/combat/attack.ts` 的 `shoot`）。
  2. `net_attack` 的 `run`：打人時 `const slots = areaSlots(wielded(u), t.slot, input.pick?.also)`，有的話 `run.attack` 多傳 `area: { slots }`（干擾的 `tags` 照帶）。掃射（`input.pick.sweep === true`）：只能打人；`run.attack(u, t, { spend: 0, label: '掃射', tags: ['sweep', …干擾的 tag], area? })`，`cancelled` 不是 undefined 就停；之後對目標與 `splash` 裡每一個人各叫一次 `run.sweepSave(那個人, dc, u)`（洗版機進階「壓制打到相鄰一格」就是這樣來的）。掃射的 RAM 照一般的攻擊（暫定；說明沒寫掃射另外花）。監視的自動攻擊不波及、不掃射。
  3. `aiPick`：照 W8a 的規則（中間的目標選相鄰兩格裡站著敵人比較多的一格，一樣多選號碼小的）。
  4. G9 的 `vs_overlay`：打和人重疊的東西時（`attackOverlay`），手上構裝的 `ext.vs_overlay = { kinds, cover_mult }` 對到那一台的 `kind` 就把 `cover_mult` 帶進 `{ coverMultX }`。構裝資料怎麼寫進 `ext` 是 W2 的事；這一項等 W2 的資料欄定了再做，測試由 W2 一起補（這張單可以先不做，回報寫「等 W2」）。
- 不可以做的事：改核心（`engine/src/core/**`）；改 `features/netcombat/body.ts`（W2、W15 在改）；改 `ui/src/stores/engine.ts`；改 `engine/data/rules/battle_statuses.json`。
- 驗收測試：`engine/tests/pending/0km-W3.test.ts`（四條，現在全部失敗）；必須全部通過。另外跑 `tests/features/M3-netcombat*.test.ts`、`tests/core/0km-W1.test.ts` 與 `npx tsc --noEmit`。
- 完成時回報：改了哪些檔、測試結果、掃射的 RAM 與 DC 用了什麼、G9 做了沒、遇到的規格問題。
