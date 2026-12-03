# M6-mech-enemy

- 交給：cpp-feature（sonnet）
- 目標：敵方的機甲：enemies 的 `kind: 'mech'` 兵種開打時寫 `mech_ready`；機甲的 AI（啟動時機、換檔、主砲的分數、逃生艙）；型號的招牌；機甲墳場的殘骸；掉落的殘件。八款用**測試資料**，不寫進 `engine/data`。
- 規格出處：ENEMIES 第 11 節（11.1～11.4）、4.3 節（挑行動）；COMBAT_SYSTEM 9.3 節；ITEMS 14.2 節（特性欄）；CRAFTING 15.3 節（機甲殘件）；dev/adr/0021 第二節、W6～W10、W13。
- 可以改的路徑：`engine/src/features/enemies/`（`kinds.ts` 的 `mech` 欄位、單位來源、掉落）、`engine/src/features/mech/`（`ai.ts`、`traits.ts` 新檔與 `index.ts` 的註冊）、`engine/tests/features/M6-mech-enemy.test.ts`（新）、dev/invariants.md（855～869）。
- 可以用的介面：M6-mech 的 `mech_ready` 慣例、`mech.activate`／`mech.shift`／`mech.charge` 行動（AI 用 `performAction` 做）、`mechView`；核心 `ai.step`、`ai_target_pct`、`performAction`、`run.setOut`、`hull.hit`、`overload`；條件 `live_on`（live 註冊；有才問）；enemies 既有的單位來源 `enemy`／`enemy_pick`、`loot`。
- 不可以做的事：不改核心；不寫反制（駭鏈路、鎖槍、推檔、橋權：M6-mech-counter）；不改 `engine/data` 的敵人內容；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 敵人資料 `kind: 'mech'` 多欄位 `mech: { frame, grade?, weapons?: string[], sync? }`（`frame` 是 `mech_frame` 的 id；`grade` 沒寫照骨架；`sync` 沒寫＝機甲的級，W6）。原本的 `hull`（BattleHull 格式）**只給墳場的殘骸用**（W8）：寫了 `hull` 的兵種開打就掛著機體、沒有機師。兩個都寫是錯誤。
- 機師的數字（ENEMIES 11.1）：`kind: 'mech'` 的機師本人生命 ×0.7、傷害 ×0.8（在單位來源乘；規則表 `mech_rule.pilot`）。
- 招牌（骨架的 `traits`，封閉的鍵）：`tough`（`per_battle` 次數；重創改成普通命中——聽 `wound` 擋下；回灌每檔 −5）、`resonance`（W9）、`show`（W10）、`spirit`（機甲武器命中 +1；`lockable` 的武器可以被鎖槍）、`external_link`（回灌固定 10%、只開淺與標準、單位標籤 `external_link`）、`unstable`（回灌固定 35%；機甲武器擲出自然 1 那一件進 `off`；每次啟動機師沉溺 +2——敵人不加沉溺，只給己方）、`echo_takeover`（回收者：啟動時 d6，1 由 AI 接手第一回合、6 持續 +1）、`open_deep`（戰姬機：啟動那一回合直接開深檔、不算換檔）、`unhackable_frame`。
- 掉落：機甲兵種的 `loot` 多一種 `{ mech_scrap: frame }`（機甲殘件：任務物品，級跟著機甲；物品 id 規則 `mech_scrap_<frame>`，物品的資料由 M6-mech-garage 定，這一張只產生 `item` 效果、查不到就略過並在測試裡用假物品）。

## 要做的

1. **單位來源**：`kind: 'mech'` 的兵種變成單位時寫 `unit.ext.mech_ready = { frame, grade, sync, weapons, traits: 骨架的 traits, source: 'enemy' }`，機師的生命與傷害倍率照上面；寫了 `hull` 的（殘骸）開打時 `mountHull`（`turns` 不寫、`owner: 'mech'`、標籤 `unbridged` 加在單位上）。`kinds.ts` 的格式檢查跟著改（`mech` 的欄位、`frame` 查得到 `mech_frame`、兩個都寫是錯誤、殘骸只能是 `rank: 'elite'`）。
2. **AI**（`ai.step` 的回答，只管 `mech_ready.source === 'enemy'` 的單位；ENEMIES 11.3）：
   - 啟動：精英在第 2 輪、首領在第 1 輪（`rank`）；機體已經被打過的另算（照 11.3：開打前就有傷的照樣啟動）；付不起就下一輪。
   - 換檔：開場標準（`open_deep` 開深）；機體耐久低於一半換深；機師的餘韻到承受層數 −1 時：緋櫻（骨架 `brand: 'hizakura'`）換全、星旗（`starbelle`）退淺，其餘不動；每輪最多一次。
   - 主砲：武器帶 `charge` 的，分數照 11.3（兩格裡兩個人 4、一個人 2.5、剛被打掉一隻武裝臂不用）；分數最高才充能，下一輪開火。
   - 不撤退；逃生艙（W7）：機師第二次起每次過載之後擲 `mech_rule.eject_chance`（50%），不是契約人（沒有 `contract` 標籤）時中了 `setOut('fled')`（機甲當作損毀：`dropHull(u, 'eject')`）。
3. **招牌**：照上面的鍵各自做（`resonance` 要同一方兩台以上；`show` 問 `live_on`，沒人註冊就不加）。
4. **墳場的殘骸**（W8）：它的回合照一般敵人的 AI 打；`unbridged`（神經類快駭無效）；鏈路被打掉（M6-mech-counter 的快駭成功）→ `setOut('disabled')`。這一張先做「被標成 `link_down` 狀態時停下」，快駭本身在 M6-mech-counter。
5. **掉落**：打贏之後機甲兵種給一件殘件，外加致動器、電源、板材 IV 級各一件的機會（照資料的 `loot`）。

## 驗收條件（`engine/tests/features/M6-mech-enemy.test.ts`；測試自帶 ENEMIES 11.4 八款的骨架、武器與兵種）

- 精英第 2 輪、首領第 1 輪啟動；耐久低於一半換深；緋櫻的機師換全、星旗的退淺（各一場）。
- 主砲：兩格兩個人時充能、下一輪開火；剛被打掉武裝臂時不用。
- 逃生艙：非契約人第二次過載之後照固定亂數彈出（種子固定，測得到中與不中）；契約人不彈。
- 招牌：耐操（重創變普通命中，每場一次）、共鳴（兩台一起換檔）、公演（`live_on` 有人註冊時 +2，沒有時不加）、器靈（命中 +1）、外接鏈路（回灌 10%、不能開深）、不穩（自然 1 炸掉那一件）、殘響（回收者 d6）、開場深檔。
- 殘骸：開打就有機體、不倒數；神經類快駭無效；`link_down` 時停下。
- 打贏的掉落有殘件；物品查不到時略過、不丟錯。
- 「一場徒步小隊對女武神（精英）＋戰姬機咲（首領）」用 `playOut` 跑到結束不丟錯（冒煙級別）。
- 拿掉 `mech`：`kind: 'mech'` 的兵種是一個沒有啟動鈕的精英，照常打完。
- `npx tsc --noEmit`、分層檢查全過；enemies 既有的測試全過。

## 依賴

M6-mech。

## 完成時回報

改了哪些檔、測試結果、ENEMIES 11.4 的表和 ITEMS 14.2 對不上的數字（例：野馬 IV 級 68 與 DATA 7.6 的範例）、殘件的物品 id 慣例。

## 總指揮補充（M6-mech 完成後）
- 看 dev/work/M6-mech.md 末尾「做完了」：主砲開火是 `mech.fire`（要給 aiScore）、`mech_ready` 的寫入由這張做、非主砲的 `blast` 武器（野馬的火箭莢艙）目前只打單一目標要補範圍、`mech_weapon` 格式與 `pierce` 欄位、電磁升檔與部位的讀法。

## 做完了（2026-12-03，cpp-feature）

- 新檔：`engine/src/features/enemies/mech.ts`（機師的 `mech_ready`、殘骸開打掛機體、`link_down` 停下、機體歸零倒下）、`engine/src/features/mech/ai.ts`（啟動、換檔、主砲、逃生艙）、`engine/src/features/mech/traits.ts`（招牌、blast 的非主砲武器）、`engine/tests/features/M6-mech-enemy.test.ts`（43 條）；不變式 855～869。
- 改的檔：`enemies/kinds.ts`（`mech` 欄位與格式、引用、殘骸只能是精英）、`enemies/stats.ts`（單位來源：`mech_ready`、機師 ×0.7／×0.8、不撤退、外接鏈路沒有橋、殘骸沒有橋）、`enemies/loot.ts`（`{ mech_scrap }`、`disabled` 算掉落的退出方式）、`enemies/index.ts`、`mech/index.ts`（註冊 `installTraits`、`installAi`）、`mech/model.ts`（**超出工單列的路徑**：規則表 `mech_rule` 加 `eject_chance`、`pilot` 兩個欄位，原本的欄位是封閉的，不加寫不進去）、`tests/features/M1b-enemy-units.test.ts`（「機甲只收格式、不啟動」那一條改成殘骸開打就掛著機體，是 W8 的直接結果）。
- 殘件的物品 id：`mech_scrap_<骨架 id>`（`mechScrapItem(frame)`）。
- 沒有給 `mech.fire`、`mech.charge` 加 `aiScore`：充能要選格（一般的 AI 不送 pick），改由 `ai.step` 的處理函式直接用 `performAction` 做。
- 暫定讀法：見回報（外接鏈路機師沒有橋、耐操以「本來會打中部位的要害」為準、主砲「分數最高」以武器攻擊的基準 2 為比較、blast 武器波及後面一格、殘骸機體歸零就倒下、全檔要同步 5 所以同步 4 的緋櫻機師開不了）。
