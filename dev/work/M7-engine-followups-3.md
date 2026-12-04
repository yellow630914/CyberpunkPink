# M7-engine-followups-3（總指揮 2026-12-04；收集各張回報裡要引擎或資料補的小事）

1. **（M7-ui-st 回報）`stVolatileEntries(block)`**：介面 `ui/src/lib/stView.ts` 的 `isVolatile` 用 `scanStMacros`、`ST_VOLATILE_MACROS` 加「前段、不是槽位、開著」重算「會讓快取失效」的條目，和引擎 `reportStMacros` 的判斷重複。引擎補一個查詢，介面改讀它。
2. **（M7-data-rules 回報）`schemas/vehicle_shop.json` 的例子**寫 `vs_gas_garage`，但 DATA 7.6 與功能的讀法是 id 就是設施種類 id（`gas_garage`）。例子改成對得上的 id。
3. **（M7-ts-body 回報）白箱兩條紅**（不是 ts-body 造成）：
   - `tests/whitebox/enemies-m1b.whitebox.test.ts`「結算：不認得的兵種…」：`src/features/summons/vehicle.ts:45` 讀 `u.uses['vehicle.call']`，`u.uses` 是 undefined。查是測試的假世界沒帶 `uses`，還是 vehicle.ts 少了防呆。
   - `tests/whitebox/enemies.whitebox.test.ts`「有 base 的一筆」：錯誤訊息改成「name 要是不空的文字（這一筆的名稱）」，測試還在比 /name 要是名字/。照現在的訊息改測試。
4. **（M7-ts-data 回報）`body_change` 觸發點多帶 `dir`（`up`／`down`）**：`where` 是精確比對，往上往下分不開，資料只好每一個相鄰級別各寫一筆（十欄 62 筆）。`features/bodywork` 的 grow 觸發點帶 `dir` 後，資料可以縮成每欄兩筆（資料由 cpp-data 跟著縮）。
5. **（M7-ts-data 回報）`tests/features/M7-ts-bodywork.test.ts` 的暫用標籤 `'fluid'`** 換成正式 id `tendency:性別流動`。
6. **（M7-ts-ui 回報）【bug】`sanitizeRules` 的 `contentOff`**：原本用 `isId`（只收小寫英數與 `_.:-`），`tendency:性別流動` 這類中文標籤整個被丟掉。改成 `isTagKey`（`core/state/saveRules.ts`；不空、前後沒有空白、最多 80 字、沒有控制字元；只管格式）。`ui/tests/body/M7-ts-ui.test.ts` 那條 `it.fails` 改回 `it`。不變式 1602。
7. **（M7-ts-ui 回報）`bodyworkView().course.total`**（共幾次，各格級數最大者，至少 1）；介面 BodyworkStatus、CourseProgress 改讀它。
8. **（M7-ts-ui 回報）`privateOptions(gender, organs?)`**：有給 organs 就照它（陰莖在前）；介面 AdultTab 改用。

## 完成筆記（2026-12-04）

- 第 1 項：`stVolatileEntries` 放在 `engine/src/studio/st/macros.ts`（不是 shell/ai/stchat.ts：外殼不能 import studio，而 `reportStMacros` 與 `ST_VOLATILE_MACROS` 都在 studio；studio 可以 import shell）。`reportStMacros` 的快取提醒也改用它。
- 第 3 項原因：`enemies-m1b` 是測試的假戰鬥單位沒帶 `uses`（`BattleUnit.uses` 是必填，真的單位一定有），`summons/vehicle.ts` 的 onEnd 對每個單位讀 `u.uses['vehicle.call']` 是合理的，不加防呆；測試補 `uses: {}`。`enemies` 那條照現在的訊息改。
- 第 4 項：形狀類與手術不帶 `dir`。事件 id 改 `ev_bw_<欄位>_up／_down`，共 36 筆。
