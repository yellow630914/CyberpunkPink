# 0ec：自由行動「前往」不會動——算回報的請求裡沒有街區 id，模型填名字被退回、第二次把 move 拿掉

來源：待修 0ec（`dev/待修清單.md`，優先；測試 session 0ds 重驗 M1，原始紀錄 `origin/claude/0s-real-ai:dev/reports/0s-verify/0ds.md`）。
執行：cpp-architect（總指揮派；介面、實作、測試一起做）。不打真的 API；真 AI 重驗交給測試 session。

- 狀態：完成（待總指揮驗收、提交）
- 規格出處：`docs/systems/PROMPTS.md` 5.3 節（reward 的規則與變動後段）、`docs/systems/EVENTS.md` 2.4 節（`move`）、`dev/adr/0100`（0ds：去不了的前往換成一行「沒去成」）。決定記在 `dev/adr/0103`。
- **使用者的指示**（2026-12-10）：「給 AI 足夠的提示就好，如果 AI 填錯就算了，用主動行動移動本來就算邊界案例，不用強求」。所以主要做法是讓 AI 拿得到 id；AI 還是填錯的照舊處理，不另外加重試或比對規則。
- 最高準則：不審核、不處理玩家寫的任何東西（`<places>` 只拿內容資料的街區名比對玩家的話，當成給 AI 的候選；玩家的原話照舊原樣放在 `<player>`）。

## 一、原因

算回報（reward）的請求裡沒有任何街區 id：`<judgment>`、`<player>`、`<people>`、`<input>` 都沒有，`move` 的說明只寫「block 街區的 id（必填）」。Haiku 交 `move` 一律把名字填進 `block`（`"鯨落"`、`"中城段・南"`）→ 效果 `move` 的驗證「沒有 鯨落 這塊街區」→ 整批退回重試 → 第二次模型把 `move` 拿掉。

- 去不了的情況（鯨落），0ds 的「沒去成」0／9 局出現（`splitStuckMoves` 只處理「街區存在、驗證不過」的那一筆，名字根本查不到街區）。
- 去得了的鄰街「我前往中城段・南」2／2 沒動。
- 只有玩家的話裡直接寫 id 才會動（第 7 段對照）。

## 二、改法

1. **請求附 `<places>`**（主要做法）：world 的 `movePlaces`（`engine/src/features/world/names.ts`）列「前往」可以填的街區，一行「id：名字」：玩家的話提到名字的街區（兩個字以上、最多 3 塊；網內的也算）、鄰街（出口通到的）、現在這一區的其他街區；不含現在站的那一塊，不重複，最多 20 筆。外殼 `rewardFormat.ts` 的 `rewardPlaces`、`placeLines`；`freeAction.ts` 的 reward `build` 在 `<people>` 後面放 `<places>`（空的不帶）。
2. **提示**：輸出那一句（`rewardOutput`，一般的鏈）多「前往（move）的 block 用 <places> 裡的 id，不寫名字。」；預設資料 reward 的 framework 第 4 點「只在玩家要去某個地方時交前往（move），block 用 <places> 裡的 id。」；提示詞 0.3.16 → 0.3.17（`version.json`、`PROMPT_SOURCES.version`、`reward.json` 的 `source`）；0bi、0bp、0bq 三個版本清單測試照前例加 `'0.3.17'`。
3. **保底（只留最簡單的）**：核心 `EffectDef.normalize`（可選；來源不是 builtin、不是只驗格式時，`validate` 與 `resolve` 先過這一步）；world 的 `move` 用它：`block` 和**唯一一塊**街區的名字完全相同時換成 id。重名、前後空白、全形半形不同、區的名字都不換，照舊退回重試。`splitStuckMoves` 先正規化（換到的 id 去不了就照 0ds 換成一行「沒去成」）。
4. **AI 與玩家要的 `move` 照走路的規矩**（前往真的會動之後才走得到的情形；內建的不受影響）：封住的橋去不了；進行中的活動不放行世界的移動（`commit:world.arrive`）就去不了（車上、副本、潛入時身體躺在接入點……，原因是活動自己的句子）；前往現在站的這一塊（沒寫 `at`）整筆拿掉（不是移動、不寫「沒去成」）。掛點與活動給的原因拿掉最後的句號（0ds 原本接成兩個句號）。

## 三、改了哪些檔

- 核心：`engine/src/core/rules/effects.ts`（`EffectDef.normalize`、`EffectRegistry.normalize`、`validate`／`resolve` 先正規化、檔頭第 0 步）。
- 功能：`engine/src/features/world/names.ts`（新：`movePlaces`、`blockByName`、`normalizeMove`、`MOVE_PLACES_MAX`、`MOVE_PLACES_SAID`）、`engine/src/features/world/index.ts`（`move` 的 `normalize`、`validate` 的三條、`clamp`；匯出；檔頭）。
- 外殼：`engine/src/shell/ai/rewardFormat.ts`（`rewardPlaces`、`placeLines`、輸出那一句多一行）、`engine/src/shell/ai/proseTags.ts`（`REQUEST_TAGS` 多 `places`）、`engine/src/shell/ai/freeAction.ts`（只動下面四處，0e1＋0e3 的改動沒碰）：
  - 第 35 行：`import { normalizeReward, peopleLines, placeLines, quoteFound, rewardOutput, rewardPeople, rewardPlaces } from './rewardFormat'`（多 `placeLines`、`rewardPlaces`）；
  - 第 537～538 行：reward `build` 的 sections 在 `['people', …]` 後面多 `...placesSection(rewardPlaces(k, input.state, input.pending?.input?.text)),`（與一行註解）；
  - 第 668～669 行：新的小函式 `placesSection`（清單空的不帶這一段）；
  - 第 811～812 行：`splitStuckMoves` 的迴圈改成 `for (const e of k.effects.normalize([...effects], ctx) as unknown[])`（與一行註解）。
- 提示詞資料：`engine/data/prompts/{version.json,index.ts,tasks/reward.json}`（0.3.17）。
- 測試：`engine/tests/features/0ec-move-block-names.test.ts`（新，15 項）、`engine/tests/shell/0ec-free-move-names.test.ts`（新，11 項）；`engine/tests/shell/{0bi-ai-prose-fixes,0bp-work-intimacy-dup,0bq-prose-language}.test.ts` 的版本清單加 `'0.3.17'`。
- 設計書：`docs/systems/PROMPTS.md` 5.3 節（規則 3a、變動後段的 `<places>`、輸出與正規化）、`docs/systems/EVENTS.md` 2.4 節 `move` 那一列。
- ADR：`dev/adr/0103-…md`（新）。
- 沒動：`engine/src/shell/game.ts`、`shell/narrated.ts`、`features/quest/run.ts`、`core/types/report.ts`、`features/deck/`、`ui/`、`engine/packs`、`dev/invariants.md`、`docs/log/DECISIONS.md`、`dev/待修清單.md`。存檔格式不變，不用重建資料包。

## 四、不變式（2945～2947）

2945 ①自由行動的算回報請求帶 `<places>`（玩家的話提到的、鄰街、這一區的街區，一行「id：名字」，不含現在站的那一塊；空的不帶），輸出那一句說前往的 block 用它的 id；提示詞 0.3.17。
2946 ②AI 與玩家要的 `move` 寫的是唯一一塊街區的名字時換成 id 再驗；重名、前後空白、全形半形不同的照舊是不認得的 id（退回重試）；內建的來源與只驗格式時不換。
2947 ③AI 與玩家要的 `move` 照走路的規矩：封住的橋、進行中的活動不放行世界的移動都去不了（自由行動換成一行「沒去成」）；前往現在站的這一塊整筆拿掉；內建的不受影響。

## 五、要請測試 session 重驗的點（真 AI，提示詞 0.3.17）

1. 「我前往中城段・南」（站在下城段，鄰街）：算回報的請求有 `<places>`（含 `b_kabuki42_mid_south：中城段・南`）；reward 交的 `move` 寫 id（或唯一的名字）；**人移動到中城段・南**、沒有重試、報告沒有「沒去成」、寫正文沒有 `stay`。各跑幾局，看判定成功的局有沒有都動。
2. 「我前往鯨落」三個情境（同 0ds 第 3 段：①現實的街、②租的甲板潛入中、③已經在鯨落）：①② 的 `<places>` 第一筆是 `b_reef_whalefall：鯨落`；交了 `move` 的局報告結果有「想前往鯨落，但沒去成：鯨落在內海裡，要從潛入的去處進去。人還在原來的地方，沒有移動。」，算回報只問一次；③ 的 `<places>` 沒有鯨落，交了也沒有「沒去成」、位置不變。
3. 潛入中（身體躺在潛艙店）說「我前往<鄰街>」：沒有移動；交了 `move` 的局結果是「想前往…，但沒去成：你的意識在網內，身體躺在潛艙店。先登出。…」。
4. 搭車中（地鐵、計程車在路上）或委託副本裡說「我前往<某街區>」：沒有移動（原因是那個活動的句子）。
5. 玩家的話提到遠處的街區（例：站在四十二番街說「我去冠冕區的櫻門」）：`<places>` 會列它；看模型會不會一次把人帶過去、正文怎麼寫（距離不限制是已知的取捨，見第六節）。
6. 普通的自由行動（吃麵、聊天、看四周）：`<places>` 照樣在請求裡；**看模型會不會在玩家沒要去時也交 `move`**（誤移）。有誤移的話回報局數與玩家的原話。
7. 「我跟她聊聊鯨落的傳聞」：`<places>` 會列鯨落；看會不會被交成 `move`（交了也只是一行「沒去成」，但正文口氣可能被帶偏）。

## 六、已知的取捨（使用者：邊界案例，不強求）

- 模型還是寫錯（縮寫、別稱、前後多空白、重名的名字）：照舊退回重試，第二次多半把 `move` 拿掉，人不動；寫正文由 0ds 的 `stay` 守住「沒到」。不再加比對規則。
- `<places>` 列了玩家話裡提到的遠處街區時，模型可以一次把人帶過去（不經交通工具、不付車錢）；`move` 的驗證沒有距離限制（和以前直接寫 id 一樣）。只多擋了封橋與進行中的活動。要不要限制留給試玩。
- 網內的街區之間（第二批的大街、樂園島）用自由行動走動：AI 與玩家的 `move` 仍照 0cr 的規矩走不進網內的區（站在網內也一樣），要從潛入的去處或出口走。目前網內只有鯨落一塊，沒有影響；第二批進來時再看。

## 七、測試

- `engine/tests/features/0ec-move-block-names.test.ts`（假世界＋測試自帶的網內的區與重名的街區）：`movePlaces` 的順序、不含現在站的、話裡提到的最多 3 塊；保底只換唯一的名字（重名、現實與網內同名、空白、全形半形、區的名字不換），`effects.normalize` 不改傳進來的、內建與只驗格式不換；前往現在站的這一塊拿掉；封橋、潛入中身體在潛艙店擋下；原因不帶句號。
- `engine/tests/shell/0ec-free-move-names.test.ts`（假的服務商）：請求的 `<places>` 內容與順序、輸出那一句與預設資料第 4 點、版本 0.3.17；照 id 交的鄰街移動、鯨落一行「沒去成」只問一次、潛入中「先登出」、站在鯨落不寫「沒去成」；唯一的名字照樣換；重名與前後空白照舊退回重試。
- 跑過：`tests/shell`（全部）、`tests/smoke`、`npm run layers`、`npx tsc --noEmit`（src 0 個錯）、features 的 `0ec`、`0ds-whalefall-arrive`、`0cr-sea-batch1`、`M2-world`、`M7-district-move`、`M7-world-gaps`、`B024-dive-walks-real-street`、`M3-dive`、`0dj-step-queries`、`0aq-effect-guides`；`python3 tools/docs/check.py` 0 個問題。
