# 0ff：冠冕門・南走不出去（W3、W4、N/B1）

- 來源：`dev/待修清單.md` 0ff 列；測試 session 的報告 `dev/reports/0s-feature/world-shop-work.md` 第 3、4 點、`net-event-free.md` 的 B1（分支 `claude/0s-real-ai`）。
- 結論：**找到三個根因**，兩個在引擎／資料已修好，一個在畫面（`MainScreen.vue`，不在這張單的範圍）要照下面第 4 節補上。補上之前，玩家剛從對面走過來、站在出口上時，右欄那一顆出口鈕還是按了沒反應。
- 狀態：已提交。不變式：2987～2990。

## 1. 規格怎麼說

| 題目 | 規格 | 讀法 |
|---|---|---|
| 閘門檢查什麼 | DISTRICTS 第 6 節「進出：每個入口掃橋。沒有通行憑證的人進不來」；DISTRICTS 1.3 節表「冠冕門・南、櫻門：沒有憑證會被攔」 | 擋的是**進**冠冕區 |
| 怎麼寫成資料 | DISTRICTS 1.3 節「通行限制的資料寫法」、EVENTS_CITY「閘門前的盤查 `ev_st_bridge_crown_gate`」：橋接區的 `enter_bridge` 事件，`requires: not flag crown_pass`，選項假身分、掉頭、硬闖；「坐地鐵的閘門照常掃橋」 | 是一件事件（街頭範圍 `enter_bridge` 機率 0.25，和別的街頭事件一起抽），**不是**版面上的硬鎖 |
| 版面上的閘門 | LAYOUTS 第 6 節開頭「『沒有憑證會被攔』……這類限制是橋接區的 `enter_bridge` 事件，版面只畫站崗的人與閘門」、6.9「掃橋的閘門一字排開（中間一排 `%`）」 | `%` 只是畫出閘門，兩個出口之間要走得通 |
| 掉頭 | DISTRICTS 1.3 寫「`move` 回來處」；EVENTS_CITY 寫「沒有寫法，照常往回走」 | 兩處不一致（見第 6 節），資料現在是後者（沒事） |
| 哪些出口要證件 | 只有冠冕門・南、櫻門這兩座橋接區的盤查事件；其餘橋接區的限制是別的事件（海岸公路、東門、南門），不是證件 | 其他出口沒有證件規則 |

## 2. 根因

1. **W3／N/B1 的路斷了**：`map_br_crown_gate_south` 中間 x=4 整排三格都是 `%`。圖例把 `%` 對到 `door_locked`，放行規則（`features/explore/walk.ts`）只有「拿到憑證 K」或「接管那一區的控制面板」兩種，街上都沒有，所以兩個出口之間整條斷掉，兩頭互相走不到。全正式包只有這一張圖在街區或橋接區用了 `%`。
2. **W4 方向反了**：事件 `ev_st_bridge_crown_gate` 的 `where` 只有 `block`，不分從哪一邊進橋。玩家從冠冕區出來（中央廣場 → 冠冕門・南）會被查，從上城段進去也查，語意上只該查進去的人。觸發點 `enter_bridge` 沒帶「從哪來」，事件分不出方向。
3. **「按了沒反應」**（畫面）：站在出口上（剛從對面過來，每次換街區都是這樣）時，右欄那一顆通往同一個出口的鈕呼叫 `go([x, y])`，目標就是腳下，核心走零格，什麼都不發生、也沒有提示。引擎在這一格列了「前往」（`world.go`），可是出口鈕沒有接。正式包的出口全部成對，所以**每一塊街區剛到的那個出口都有這個問題**，不只冠冕門。
   - 瀏覽器重現（HEAD）：冠冕門・南按「往中央廣場」跳「走不到那裡。」（根因 1）；改好資料之後從廣場走回來，站在廣場的出口上按「往冠冕門・南」位置、時間都不變、沒有提示（根因 3）。圖：`.../shots/0ff/before-*`。

## 3. 改了什麼

| 檔 | 內容 |
|---|---|
| `tools/import/maps.py` | 街區與橋接區的版面有 `%` 時，那張圖的 sheet 寫 `legend: { '%': 'door' }`（`%` 當門，走得過去）。街上沒有鑰匙、控制面板，鎖了就是斷路；檢查由 `enter_bridge` 事件做。文件頭註解同步 |
| `tools/import/events.py`、`tools/import/dict/events.json` | 新的 `where_extra` 表：設計書沒寫的 `where` 鍵由字典補。`ev_st_bridge_crown_gate` 補 `from: [b_kabuki42_upper, b_sakuramachi_theater]`（冠冕門・南、櫻門各自通往外面的那一塊）。補了的記進 `derived`（轉換報告看得到） |
| `engine/src/features/world/arrive.ts` | `blockTrigger(block, point, from?)`：走進**橋接區**的 `enter_bridge` 觸發點 where 多帶 `from`＝動身前站的街區（同一塊、不在街區上沒有）。`enter_block`、`walk` 等其他觸發點不動 |
| `engine/src/features/world/index.ts` | `worldView().exits[]` 新欄位 `blocked: string \| null`：從現在站的地方走不到這個出口的原因（完整句子）；走得到是 null。算法用核心走路同一條規則（能走的格子加放行規則答 null 的上鎖格子）：店裡 →「你在店裡，先從門口出去，才走得到往○○的出口。」；路上有上鎖的門 →「往○○的路上有一道過不去的門：<放行規則的原因>」；被牆水擺設隔開 →「從這裡走不到往○○的出口，中間被擋住了。」。`worldView` 的參數型別改成 `GridKernel`（呼叫的人本來就傳完整的 kernel） |
| `engine/packs/base/pack.json` | 重建（`python3 -I tools/import/build_all.py`）。和重建前比，只有兩筆不同：`ev_st_bridge_crown_gate`（where 多 from）、`map_br_crown_gate_south`（sheet 多 legend）；工作區裡別張單（0f9）已經動過的其他行原封不動 |
| `engine/tests/features/M2-world.test.ts` | 三處斷言跟著改：橋接區觸發點多 `from`；`exits` 多 `blocked: null` |
| `engine/tests/features/0ff-crown-gate.test.ts`（新） | 驗收，見第 5 節 |
| `tools/import/tests/test_0ff.py`（新） | 轉換器產物：街區與橋接區的 `%` 都有 door 圖例；冠冕門・南兩個出口接得起來；盤查事件的 `where.from` |

沒動：核心（`core/`，含 `core/grid/walk.ts`）、`ui/src/stores/engine.ts`、別張單列為禁區的檔案、`docs/`。

### 決定與理由（都是暫定，請總指揮確認）

- **閘門維持「軟」的**：照規格，檢查只有 `enter_bridge` 事件那一件（抽中才有，假身分成功沒有任何旗標），版面上的閘門不鎖。所以從外面進冠冕區的人，沒抽到事件、或選了「掉頭」後仍然可以走過去。要做成硬閘門（沒有憑證就過不去、掉頭真的把人送回去）是設計題，而且引擎端要補東西，見第 6 節。
- 用 `from`（上一塊街區 id）而不是出口標記（E1、E2）分方向：標記是版面的編號，換圖就錯；街區 id 是資料的語意。只有橋接區帶，避免動到全部 `enter_block` 的觸發點斷言。
- 用圖例把 `%` 換成 `door`，而不是在引擎讓街區的 `door_locked` 一律放行：後者會讓畫面上還畫著「鎖」字的格子其實走得過去，格子的樣子和能不能走對不上。

## 4. 畫面要補的（不在這張單的檔案；補丁已在 HEAD 副本上驗過）

`ui/src/screens/MainScreen.vue`（0f9 在改）：`goExit` 與出口鈕。補丁檔（不進 repo）：`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/0ff-mainscreen.patch`，內容：

- `goExit(x)`：
  1. `x.blocked` 有值 → `ui.toast(x.blocked, 'warn')` 後返回（原因是引擎給的）；
  2. `e.world.exitUnderfoot()` 的位置等於 `x.at`（人就站在這個出口上）→ `await e.world.go()`，被擋下 `ui.toast(r.reason, 'warn')`，不走 `go([x, y])`；
  3. 其他照舊 `go([x, y])`。
- 出口鈕：`is-unavailable` 與 `aria-disabled` 加上 `!!x.blocked`，`:title` 用 `x.blocked ?? e.judgeWhy`。

不需要動 `ui/src/stores/engine.ts`（`world.exitUnderfoot`、`world.go` 都已經有）。`ui/src/lib/worldView.ts` 的 `exitList` 回傳的就是 `WorldView['exits']`，`blocked` 自然帶過去。

驗證（`playwright`，AI 關，歡場局，1400×900，HEAD 副本加我改的檔再加上面的補丁）：下城段 → 中城段・南 → 中城段・北 → 上城段 → 冠冕門・南 → 往中央廣場（16 分鐘走過去）→ 站在廣場的出口上按「往冠冕門・南」→ 往上城段，全部換得了街區；HEAD 副本：往中央廣場「走不到那裡。」，站在出口上按沒有任何反應。圖在 scratchpad 的 `shots/0ff/`（`before-*`、`after3-*`），不進 repo。

## 5. 測試

`engine/tests/features/0ff-crown-gate.test.ts`（正式包）共 14 條，重建前的包上有 8 條紅（確認測試真的守得住）：

- 資料：街區與橋接區的圖上沒有 `door_locked`、有 `%` 的圖圖例是 door；每塊街區（70 塊）每個入口走得到每個出口與每間設施（只用走得上去的格子，查了 1000 多組）；每個出口成對（對面的 arrive 標記是出口、站得上去、指回來）；沿出口走得到所有現實街區（網內的區不算）。
- 走路：歡場局的路（下城段 → 中城段・南 → 中城段・北 → 上城段 → 冠冕門・南 → 中央廣場 → 冠冕門・南 → 上城段），每一步用 `walkTo` 或站在出口上時的 `world.go`，位置都換對；站在出口上時 `gridView().here.uses` 一定有 `world.go`。
- 方向：從上城段進冠冕門・南，觸發點 `where.from` 是上城段，`previewScope` 的候選有閘門的盤查；從中央廣場進、沒有 `from` 的都沒有；櫻門同樣。
- 原因：路上有上鎖的門（測試把中間三格改成鎖）`blocked` 寫出門與放行規則的辦法、`gridMove` 真的被拒；人在店裡每個出口都有「先從門口出去」；正式包每塊街區站在第一個入口，出口的 `blocked` 全是 null。

跑過：`0ff-crown-gate` 14 條、`M2-world`、`M7-district-move`、`M7-world-gaps`、`M7-engine-G`、`0ds`、`0r-*`、`M2-director`、`M2-event-run`、`tests/data` 全部（含 grep 找到的 15 個提到 `enter_bridge`／`world.arrive`／`worldView`／`.exits` 的檔）、`tests/smoke` 37 檔 460 條、`npm run layers`（30 條）、`npx tsc --noEmit`（`src/` 0 錯；`tests/` 的舊錯誤不是這張單的）、`npm run check-pack`、`python3 tools/docs/check.py`（0 個問題）、轉換器的 `test_events`、`test_event_rules`、`test_ev_26a`、`test_imp26b`、`test_imp31`、`test_imp32`、`test_0db`、`test_0r5`、`test_0ff`、UI 的 `tests/world`。

## 6. 掃到的同類問題與沒做的

- **全正式包掃描**：街區與橋接區 70 塊，除了冠冕門・南，沒有第二處入口到出口或設施被擋；街區、橋接區的圖上除了這一張沒有 `%`／`door_locked`。除了網內的鯨落（`b_reef_whalefall`）外全部連通。
- **「站在出口上按那個出口沒反應」是通病**（根因 3），每塊街區都有；畫面補了就一併好。
- **店裡的出口**（W6）：右欄出口在店裡仍照列，按了「走不到那裡」。引擎端 `blocked` 已經寫出「先從門口出去」，畫面補第 4 節的鈕就會灰掉並說原因。
- **地鐵、渡輪沒查進冠冕區**（W4 的後半）：照交通規格（TRANSIT／LIFE 掃橋），掃描在**上車的那一站的閘門**（`gateScan`，強度＝線的 `scan`＋站所在街區的區域狀態），所以從冠冕區搭走會掃、搭進冠冕區不掃。這是交通規格的設計，不是 bug，這張單沒改；要不要改成「下車進冠冕區才掃」是設計題，要規格那一單決定（DISTRICTS 第 6 節寫的是「每個入口掃橋」）。
- **硬閘門**的前提：`crown_pass` 旗標現在**沒有任何東西會設**（設計書、事件、任務都只讀不寫）；`acc_pass_ring`（通行戒）也不被閘門的盤查讀。要做成「沒憑證就過不去」需要：誰給 `crown_pass`、憑證的種類（一次性／可用三次）、掉頭要不要真的送回去（`move` 回上一塊）、橋接區要不要新的「閘門」格子種類（核心 `CELL_TRAITS` 的小改動）。這些是設計與核心的事，沒有動。

## 7. 請規格那一單（0ew-0）補的

- EVENTS_CITY「閘門前的盤查」的「在哪、條件」補一句「只有從外面（四十二番街上城段、櫻町劇場通）走進橋接區的人」，並寫成 `where: { from: [...] }`；補了之後 `tools/import/dict/events.json` 的 `where_extra` 那一項可以刪。
- LAYOUTS 開頭的圖例句與 6.9：註明街區與橋接區的 `%` 是閘門（可走），不是上鎖的門。
- DISTRICTS 1.3 的「掉頭（`move` 回來處）」與 EVENTS_CITY 的「沒有寫法，照常往回走」不一致，擇一。
- 同一節的「坐地鐵的閘門照常掃橋」與第 6 節「每個入口掃橋」的方向（上車站還是下車站），見第 6 節第三項。

## 8. 請測試 session 重驗

1. 歡場局：下城段 → 中城段・南 → 中城段・北 → 上城段 → 冠冕門・南 →「往中央廣場」「往上城段」都換得了街區（W3、N/B1）。**畫面補丁還沒進工作區時**，剛走進冠冕門・南按「往上城段」（站在那一格）還是沒反應，以補丁為準再驗一次。
2. 從冠冕區往外走（中央廣場 → 冠冕門・南）不再抽到「閘門前的盤查」；從上城段、劇場通往冠冕區走仍可能抽到（機率 0.25 ×當下候選的權重）。多走幾趟看。
3. 店裡的出口鈕灰掉並寫「先從門口出去」（畫面補丁之後）。
4. 搭地鐵、渡輪進冠冕區仍然不查（見第 6 節，等規格）。

## 不變式

- 不變式 2987：街區與橋接區的版面上沒有上鎖的門：版面上的 `%` 在這兩種圖上用圖例當 door；從任何一個入口走得到這塊街區所有的出口與設施。
- 不變式 2988：街區的出口成對：對面的 `arrive` 標記是站得上去的出口，而且指回原來那一塊。
- 不變式 2989：走進橋接區的 `enter_bridge` 觸發點 where 帶 `from`（動身前的街區）；閘門前的盤查只在 `from` 是外面那一塊時是候選，從冠冕區走出來不是。
- 不變式 2990：`worldView().exits[].blocked`：走得到的出口是 null；人在店裡或路上有過不去的門時是完整的原因句，而且和 `gridMove` 能不能走一致。
