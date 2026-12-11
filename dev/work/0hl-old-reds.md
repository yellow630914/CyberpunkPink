# 0hl 舊紅的測試（HEAD fdf8a2d）

判斷原則：先看是「測試沒跟上已裁決的新行為」還是「程式真的壞了」。前者改測試並保留原本要驗的意圖；後者修程式。沒有刪測試、沒有 skip、沒有放寬斷言。

## 一覽

| 測試檔 | 紅的條數 | 原因 | 性質 |
|---|---|---|---|
| `engine/tests/probe/stage-walk.probe.test.ts` | 8 | 0go／0hj 起夥伴手上的槍主角不能直接裝 | 測試跟上 |
| `engine/tests/features/0ft-load-stuck.test.ts` | 3 | 0ew-2／0ew-3 之後押金的階段流程改了，測試的走法沒跟上 | 測試跟上 |
| `engine/tests/features/M7-engine-followups-5.test.ts` | 2 | 守衛記法從 `guards.<崗位>` 改成 `guards.main／extra`（0ew-3） | 測試跟上 |
| `engine/tests/features/M3-net.boundary.test.ts` | 3 | 0gm 的 `withoutRefusedMeters` 把沒寫 key 的追蹤度整筆拿掉 | **程式修正** |

## stage-walk（8 條：B-八1、B-九2 × 7 個出身）

- 紅的原因：探針開局把背包裡所有 `wpn_`／`arm_` 逐件 `equip(pc)`。建角建議裝備的那把手槍在夥伴身上（空手開局，0gq④／0go），0hj 起 `equip` 擋「xx現在在她身上，要先請她卸下」，探針直接丟錯。
- 這是已裁決的新規則，不是壞掉。
- 怎麼改：測試檔加 `equipAllForPc`：這一件在別的角色手上就先對那位夥伴 `unequip` 並 commit，再讓主角 `equip`。三處呼叫（B-八1、B-八2、B-九2）都換成它；B-八2 原本用 try/catch 把這個錯默默吞掉（裝不上也綠），現在也會真的裝上，失敗才記進探針紀錄。原本要驗的「主角穿好建議裝備再走階段」不變。

## 0ft-load-stuck（3 條）

- 紅的原因：`doDeposit` 在 0ew-2／0ew-3 之後只改了一半。
  1. 保全崗 `post` 資料沒寫（預設是版面第一個 G），測試從 `face.post` 讀到 undefined，所以「走到保全崗再開戰」的迴圈沒跑，`fightOut` 沒有遭遇卡可選，`won` 是 undefined。
  2. 第二段目標是「走到 T2」（reach）：舊流程打贏守衛就算過段，新流程要走到目標；T2 在上鎖的主管室裡，要先到 K1 拿鑰匙開門（和最後一段一樣）。
- 怎麼改（只動測試）：`post` 讀不到時取 `ext.guards.main.members[0].post`（引擎實際站的崗位）；每段打完守衛、`reachStar` 之後，若這段的 goal 是 reach，就走 K1、打（若有遭遇）、用鑰匙、走到 goal.at。三條斷言（回到進去前的格子、讀檔、舊壞存檔修復）不動。

## M7-engine-followups-5（2 條，不變式 2166）

- 紅的原因：0ew-3 起守衛記成「組」：`ext.guards.main`（主遭遇，站崗位）與 `ext.guards.extra`（詞條多出的一場）。測試還讀 `ext.guards.G1／G2`。
- 怎麼改：照新結構斷言，保留原意——第 1 段主遭遇 3→2 人且站 G1（`members` = `[{post:'G1',count:2}]`）、多出的一場 1 人且站 G2；第 2 組測試（別的階段不生效）主遭遇仍是 3 人、沒有 extra。測試跟上。

## M3-net.boundary（3 條）

- 紅的三條：「超出上限（開）」、「少欄位／不存在的地圖／壞掉的 JSON」、「少交 `<covered>`」。
- 原因（程式真的壞了）：0gm 在 `shell/ai/freeAction.ts` 新增 `withoutRefusedMeters`，對 AI 交的、不收的量表效果靜靜拿掉。它對沒寫 key 的效果用 `''` 問量表的 `accepts`；追蹤度的 `accepts` 比對 `key !== run.map`，`''` 一定不等，於是 AI 沒寫 key 的追蹤度（正常寫法，key 省略就是這張地圖）被當成「別座網」整筆拿掉，追蹤度完全不動；對照 0gm 的註解也寫「key 沒寫的原樣留著」。另外 key 寫成空字串（格式錯誤）也被靜靜拿掉，不再驗證失敗重試。
- 怎麼修（程式）：
  1. 沒寫 key 時改用量表的預設鍵（`defaultMeterKey`：map 是現在的地圖、district 是現在這一區）問 `accepts`；取不到預設鍵（狀態不全）時退回 `''`，行為同舊。
  2. 空白字串的 key 是格式錯誤，不算「這個鍵不收」，留著交給驗證退回重試。
  3. 寫了別座網的 key 照舊拿掉（0gm 原意不變）。
- 補測試：`engine/tests/shell/0gk-0gm-0g5-0gx.test.ts` 加 `0hl withoutRefusedMeters` 兩條（預設鍵、別座網與空白 key）。
- 沒碰核心（L0～L5），改動在 L7 外殼 `engine/src/shell/ai/freeAction.ts`。

## 改動的檔

- `engine/src/shell/ai/freeAction.ts`（修）
- `engine/tests/probe/stage-walk.probe.test.ts`
- `engine/tests/features/0ft-load-stuck.test.ts`
- `engine/tests/features/M7-engine-followups-5.test.ts`
- `engine/tests/shell/0gk-0gm-0g5-0gx.test.ts`
- `dev/work/0hl-old-reds.md`（本檔）

## 順帶發現（沒改）

- `engine/src/testkit/steps.ts` 的 `engage()` 還讀 `face.post`，沒寫 post 的階段會丟「這個階段沒有保全崗」；0ew-3 後 post 可以不寫，建議之後改成同樣取 `ext.guards.main.members[0].post`。這次沒有逐一驗證哪些階段沒寫 post，僅供總指揮參考。
