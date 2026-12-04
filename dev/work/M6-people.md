# M6-people（NPC 站在格子上・功能；寫的人 cpp-architect，2026-12-04）

- 交給：分組做，**子、丑、寅三組 → cpp-feature**（sonnet）。核心在 `dev/work/M6-people-core.md`（格甲，cpp-architect 角色）；介面在 `dev/work/M6-people-ui.md`。同時最多兩張實作；先後見 `dev/work/M6-plan.md`「修正的排程」末尾「NPC 站在格子上」。
- 目標：街上、家裡、車上、網內的人都站在格子上（位置由引擎推導，不存檔）；只有相鄰（切比雪夫 1，含同一格與斜角）才能說話、交涉、搭話、主動行動指定他；給畫面一個「附近的人」視圖（能互動的展開、其他折疊並寫原因）；車廂與家都有格子圖。
- 規格出處：**dev/adr/0023**（P1～P13；本張的設計依據，每一項寫了對到哪一條）；docs/DECISIONS.md 最末「NPC 站在格子上」；NPC_SYSTEM 5.2、5.3、第 6 節；DISTRICTS 1.2.1；DOWNTIME 第 7 節；CYBERSPACE 8.6（渡口）。
- **前置**：三組都要等格甲一（`M6-people-core.md`）回來（要用 `k.grid.peopleOn`、`gridPeople`、`pickCell`、`standCells`、`approachOf`、`isBlockMapHere`、`isRideMapKind`、`action.target`、testkit 的 `meet`）。另外：**子組等丙組**（`M6-fix-review.md` 丙：同樣改 npcs、quest）**與丑組**（子組第 8 項回答丑組宣告的掛點 `transit.passengers`）；**寅組等丁組**（丁：同樣改 netrun、colony）。丑組沒有別的前置。
- 不可以做的事：不改 `docs/`、`ui/`、`engine/src/core/**`、`shell/**`、`testkit/**`（要核心改的停下來回報，格甲做）；不 commit、不 push；不 import 別的功能（只走登錄表、條件、掛點、核心的函式）；不讀別的功能的 `state.ext`（地圖實例的 `ext` 只讀自己開的）；冒煙檔 `tests/smoke/**` 不改（列給格甲二）；重播固定檔不重錄（列給格甲二）。設計書與程式相反或設計書沒寫的，停下來列在回報。
- **舊測試**：「要相鄰」會讓一些舊測試的互動被擋。改法只有一種：在互動之前加 `meet(game, id)`（testkit），**不改原本的預期**。真的要改預期的（例：「還沒有畫好版面，進不去」那幾條），在回報逐條寫理由。
- ADR：設計取捨寫進 `dev/adr/0023` 文末「實作補記：M6-people・<組>」。不變式（先讀檔尾再追加；撞到就重讀）：**子 1327～1336、丑 1337～1341、寅 1342～1346**。
- 一覽：子 11 項、丑 9 項、寅 5 項。

## 施工分組（檔案範圍；組與組之間不碰對方的檔）

| 組 | 做什麼 | 檔案範圍 | 前置 |
|---|---|---|---|
| 子 | 街上的人站在格子上、相鄰、`npc_near`、主動行動指定對象、「附近的人」視圖、車上的乘客名單、任務與請教改問相鄰 | `engine/src/features/npcs/**`；`features/quest/{triggers,views,nodes}.ts`（只改下面點名的幾處）；`features/abilities/training.ts`（只改兩處條件）；`engine/data/rules/npc_interact_rules.json`（只加 `far_kinds`）；測試 `tests/features/M2-npc*`、`M2-roster*`、`M4-training*`、`M6-npc*`、`M6-quest*`、`M6-legend*`、`M6-partner-work*`、其他因為要相鄰而紅的功能測試（只加 `meet`）、`tests/pending/M6-people-npcs.test.ts` → `tests/features/M6-people-npcs.test.ts` | 格甲一、丙、丑 |
| 丑 | 車廂的地圖與乘客、家的預設版面與家裡的人站格子、explore 不碰車廂 | `engine/src/features/{transit,home}/**`；`features/explore/{walk,uses}.ts`（只加守門）；`engine/data/rules/transit_rules.json`（只加 `passengers`）；測試 `tests/features/M2-transit*`、`M5-home*`、`M2-explore*`／`M1-explore*`（只加）、`tests/pending/M6-people-ride-home.test.ts` → `tests/features/M6-people-ride-home.test.ts` | 格甲一 |
| 寅 | 網內的人節點、渡口的流竄 AI 站在格子上、相鄰才能做 | `engine/src/features/{netrun,colony}/**`；測試 `tests/features/M3-netrun*`、`M6-colony*`、`M6-wall-colony*`、`M6-net-maps*`、`tests/pending/M6-people-net.test.ts` → `tests/features/M6-people-net.test.ts` | 格甲一、丁 |

規則：
- 功能的 `index.ts` 只由那個功能所屬的組改。規則表的新鍵：預設（功能的 `DEFAULT_*`）、格式檢查、`engine/data/rules/*.json` 三處一起改，`tests/data` 裡「規則表逐格對預設」那一條要過（只改那一個鍵）。
- 每組的回報寫：做了哪幾項、做法和工單不同的地方、暫定讀法、**因為行為改變而紅、留給格甲二的冒煙與重播**（檔名、哪一條、為什麼）、設計書要跟著改的段落、跑過的測試與紅燈。

## 子組：街上的人、相鄰、附近的人（cpp-feature）

1. **街上的人站在格子上**（ADR 0023 P1、P2）：新檔 `npcs/cells.ts`，在 `installInteract`（或 npcs 的 `index.ts`）註冊 `k.grid.peopleOn(OWNER, (ctx) => …)`：
   - 第一行守門：`if (!isBlockMapHere(ctx.k, ctx.state, ctx.instance)) return []`（分層檢查會查）。
   - 名單：`rosterIds(state)` 裡不在隊伍、沒有缺席（`whereIs` 不是 null）的人。對每一位：
     - 街區：出沒寫了 `block` 就是它；沒寫就用 `pickBlock(seed, ['npcs/block', id, day, segment], 那一區的街區 id)`（照 `pickCell` 同一個取最小的算法，寫在 `cells.ts`：每個 id 算 `hash32(seed, ...key, blockId)` 取最小，同值取 id 字典序小的）。「那一區的街區」是內容 `block` 裡 `district` 等於出沒的區的那些（含 kind `bridge`），寫了設施的只算 `facilities` 有那個標記或種類的。挑出來的不是 `state.location.block` 就跳過。
     - 格子：寫了設施 → 那一塊街區裡標記 id 等於它、或 `facilities[標記].type` 等於它的 F 格（`ctx.sheet` 的標記），用 `pickCell(seed, ['npcs/cell', id, day, segment], 那幾格)`；沒寫設施 → `pickCell(…, standCells(ctx.sheet))`。對不到就不出現。
     - `day`、`segment` 用核心的 `segmentDayOf`、`segmentOf`（和 `whereIs` 同一套）。
   - 回 `{ id, name, at, role: 'npc' }`。
   - `whereIs` 不改（挑哪一筆出沒仍是一天一次）。
   - 匯出 `whereNow(k, state, id): { district: string; block: string; facility?: string } | null`（把只寫區的出沒解析成那一塊街區；給關係頁的「今天大概在哪」）。
   - 測試：何伯（`testkit/m6` 的 `npc_tw6_hebo`）站在 `tw6_lane` 的 F1 格；同一時段問兩次同一格；只寫區的人同一時刻只在一塊街區（對那一區每一塊街區各站一次，只有一塊看得到他）；寫了設施種類、街區裡有兩個同種類的 F 時在其中一格；沒有合適格子的不出現。

2. **`npcsHere` 改由格子推出**（P8）：`npcs/model.ts` 的 `npcsHere`：`gridHere` 不是 null → `gridPeople` 裡 `npcOf` 找得到的人（照 `gridPeople` 的順序，所以家裡的訪客、車上的乘客也算）；是 null（不在格子圖上）→ 照舊用 `hauntMatches` 比 `state.location`，但只寫區的出沒照第 1 項解析成一塊街區（同一個 `pickBlock`）。`hauntMatches` 保留給退路用。測試：站在委託或要地的地圖上 `npcsHere` 是空的；`map.at` 是 null 時照舊。

3. **相鄰與同一處：兩個判斷、兩個條件**（P7）：`npcs/cells.ts` 匯出：
   - `npcSame(k, state, id)`：在隊伍裡；或 `gridHere` 不是 null 時 `gridPeople` 有他（不論距離）；或 `gridHere` 是 null 時退路（第 2 項）有他。
   - `npcNear(k, state, id)`：在隊伍裡；或 `gridHere` 不是 null 時 `gridPeople` 的他 `near`；或 `gridHere` 是 null 時退路有他。
   - 條件 `npc_here` 改用 `npcSame`（註解改成「同一處：同一張格子圖，或不在格子圖上時照出沒表」）；新條件 `npc_near { npc }` 用 `npcNear`（validate 同 `npc_here`）。
   - 測試：兩格外 `npc_here` 是 true、`npc_near` 是 false；相鄰兩個都是 true；隊友兩個都是 true；`npc_near` 成立時 `npc_here` 一定成立（性質測試：隨機站位）。

4. **互動要相鄰**（P6；裁決 1）：`npcs/interact.ts` 的 `interactBlock`：
   - 拿掉 `isHere` 與「認識的人不在場也能談」那一行，改成一開頭（找到人之後）問 `nearBlock(k, state, n)`：在隊伍裡是 null；`gridHere` 是 null 時退路沒有他 → `「${n.name}不在這裡。」`；在格子圖上：不在 `gridPeople` → `「${n.name}不在這裡。」`、`seen` 是 false → `「${n.name}不在你看得到的地方。」`、不 `near` → `「${n.name}在 ${dist} 格外：要站到他旁邊才行。」`。
   - 偷竊與讀橋的 `NEED.here` 拿掉（已經被上面那一條涵蓋）；讀橋的其餘檢查照舊。
   - 測試：兩格外聊天、送禮、交涉、偷竊各被擋、原因句對；斜角相鄰可以；同一格可以；看不到的人原因句不同；不認識但相鄰可以聊（照舊的規則：互動讓人認識他）。

5. **主動行動指定他也要相鄰：回答 `action.target`**（P6）：在 npcs 註冊 `k.hooks.on('action.target', OWNER, (q) => …)`：
   - `q.input.target` 不是 npcs 認得的人（`npcOf` 找不到）→ 不回答。
   - 有進行中的事件視窗或場景 → 不回答（先讀 `core/state/hooks.ts` 的 `action.window` 的回答者、`core/activity` 怎麼表示事件視窗與場景開著，照同一個判斷；在回報寫用了哪一個欄位）。
   - `q.kind` 在規則表 `npc_interact_rule.far_kinds` 裡 → 不回答。規則表加 `far_kinds: string[]`（預設 `[]`；格式：字串陣列；`DEFAULT_*`、檢查、`engine/data/rules/npc_interact_rules.json` 三處）。
   - 其餘回 `nearBlock` 的原因（第 4 項同一個函式）。
   - 測試：自由行動（`free`）指定兩格外的何伯被擋、相鄰可以；招募（roster 的行動）兩格外被擋；對象是隊友不受限；`far_kinds` 寫了 `free` 時不擋；npcs 沒裝時（拿掉 npcs 的 kernel）自由行動照常。

6. **「附近的人」視圖**（P8；裁決 2）：新檔 `npcs/nearby.ts`，匯出 `nearbyPeople(k, state): { near: NearbyPerson[]; folded: NearbyPerson[] }`，從 npcs 的 `index.ts` 匯出：
   - `NearbyPerson = { id; name; at; role?; by; dist; near; uses: GridUse[]; ref?; npc: boolean; why?: string; approach: { to: [number, number]; steps: number } | null; known?: boolean; affinity?: number; rel?: { id; name } | null }`。`npc` 是 `npcOf` 找得到；有 NPC 資料的帶 `known`、`affinity`（核心的 `meterOf`）、`rel`（`npcView` 的）。
   - 來源是核心的 `gridPeople` 裡 `seen` 的人（看不到的不列）；`gridHere` 是 null 時是退路的 `npcsHere`，全部進 `near`（`at` 是 `[-1, -1]`、`dist` 0、`approach` null、`by` 是 `npcs`）。
   - **能互動才進 `near`**：`near` 是 true，而且「有一件現在做得到的事」：具名 NPC 看 `interactions(k, state, id)`（第 614 行）有一項沒有擋；其他看 `uses` 有一件 `block` 是 null。其餘進 `folded`，`why` 依序：不 `near` →「在 N 格外」；具名 NPC 每一項都被擋 → 第一項的原因（例：今天不想再談）；其他 →「現在沒有可以和他做的事。」
   - 排序：`near` 照 `dist` 再照 `gridPeople` 的順序；`folded` 同。
   - 純函式（呼叫前後狀態逐位元組相同，一條測試）。
   - 測試：兩格外的人在 `folded`、`why` 有「格外」、`approach.steps` 大於 0；相鄰的人在 `near`；今天被拒絕（`closed`）而且其他互動也都擋住的人在 `folded`；沒有 NPC 資料、`uses` 都被擋的人在 `folded`；不在格子圖上時照舊全部在 `near`。

7. **任務改問相鄰、開頭的標記蓋在人身上**（P9）：
   - `quest/triggers.ts` 第 229 行附近（`presentNpc`）：先問 `npc_near`（有註冊的話），沒有註冊才退回 `npc_here`，兩個都沒有照舊是 true。「那個人現在不在這裡。」的句子改成兩種：同一處但不相鄰 →「要站到他旁邊才能談這件事。」，不在同一處照舊。
   - `quest/nodes.ts` 第 160 行（npc 地點的回報）：同上，改問 `npc_near`（回報要當面）。
   - `quest/views.ts` 的 `questMarkers`：`start.kind: 'npc'` 沒寫 `start.where` 的那一支，`where` 改成 `{ kind: 'npc', id: npc, name: nameOf(k, 'npc', npc) }`，而且只在 `place.facility === undefined`（問街區那一次）時給；判斷在不在仍用 `npc_here`（同一處就標）。回報點那一支已經是 `{ kind: 'npc' }`，不動。檔頭與第 342～346 行的註解照改。
   - 測試：`M6-quest*` 裡比對開頭標記 `where.kind: 'block'` 的改成 `'npc'`（這是預期的改動，回報寫一句）；兩格外「談那件事」被擋、相鄰可以。

8. **車上的乘客名單：回答 `transit.passengers`**（P11；要等丑組回來）：註冊 `k.hooks.on('transit.passengers', OWNER, (q) => …)`（掛點的型別由丑組在 transit 用 `declare module` 宣告）：名單是 `rosterIds` 裡不在隊伍、沒有缺席、`whereNow` 的區在 `q.districts` 裡、而且沒寫設施（在街上）的人；每一位算 `hash32(seed, 'npcs/ride', id, q.trip, q.stop)`，取最小的前 `q.count` 位；回 `{ id, name }`。測試：同一站兩次一樣；下一站換一批（換得掉的情況下）；隊友不在裡面；人數不超過 `count`。

9. **abilities 的請教與上課改問相鄰**：`abilities/training.ts` 第 277、523 行：先問 `npc_near`，沒有註冊才退回 `npc_here`，都沒有照舊是 true。原因句照現在的（若現在的句子是「不在這裡」之類，改成「要站到他旁邊」）。測試：`M4-training*` 加 `meet`；兩格外上課被擋。

10. **帶夥伴打工照舊用 `npc_here`**（P6：同一處就好）：`work/partner.ts` 不改（不是本組的檔）；跑一次 `M6-partner-work*` 確認兩格外照樣可以帶（npc_here 是同一處），寫一條測試放在本組的新檔。

11. **驗收測試搬正、舊測試加 `meet`**：`tests/pending/M6-people-npcs.test.ts` 搬到 `tests/features/M6-people-npcs.test.ts` 並全綠；本組範圍內因為要相鄰而紅的舊測試加 `meet`（不改預期）；範圍外的（冒煙、別的組的測試）列回報。

**子組的測試**：`npx tsc --noEmit`；`npx vitest run tests/features/M6-people-npcs.test.ts tests/features/M2-npc* tests/features/M2-roster* tests/features/M4-training* tests/features/M6-npc* tests/features/M6-quest* tests/features/M6-legend* tests/features/M6-partner-work* tests/core/layers.test.ts tests/smoke/m6-layers.test.ts`，再跑一次主套件看有沒有別的檔因為要相鄰而紅（只記不修，列回報）。

**不變式（子 1327～1336）**：
- 1327 **只寫區的出沒同一時刻只在一塊街區**；同一時段同一個人的格子不變。
- 1328 **`npc_near` 成立時 `npc_here` 一定成立**；隊友兩個都成立；不在格子圖上時兩個都照出沒表。
- 1329 **在格子圖上，npcs 的每一種互動與指定 NPC 為對象的行動都要相鄰**（事件、場景裡與 `far_kinds` 除外），擋住時的原因句說出距離或「不在這裡」。
- 1330 **「附近的人」的 `near` 每一位都相鄰而且至少有一件做得到的事**；其餘看得到的人在 `folded` 並有原因；看不到的人不列。

## 丑組：車廂、家（cpp-feature）

1. **內建的車廂地圖**（P11）：新檔 `transit/rideMap.ts`，匯出 `DEFAULT_RIDE_MAP: SpecialMapEntry`（`id: 'transit_ride_default'`、`kind: 'ride'`，兩張圖）：
   - `platform`（月台，9×4）：`['#########', 'E.......#', '#.......#', '#########']`，`cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '月台入口' }]`。
   - `car`（車廂，9×5）：`['#########', '#o.o.o.o#', 'E.......#', '#o.o.o.o#', '#########']`（`o` 是半身掩體：座位，走不上去、看得穿），`cells: [{ id: 'E1', at: [0, 2], mark: 'E', name: '車門' }]`。
   - 測試：`specialMapProblems(DEFAULT_RIDE_MAP)` 是空的；兩張圖的 `standCells` 各至少 8 格。
2. **線路可以寫自己的車廂**：`transit_line` 選填 `map`（special_map 的 id）；格式檢查（字串）；載入之後的檢查（`ready`）：那一張地圖存在、kind 是 `ride`、有 `platform` 與 `car` 兩張圖。`model.ts` 檔頭的格式註解補上。
3. **上車開實例、換圖、下車關掉**（P11）：`transit/trip.ts`：
   - `Trip` 加選填 `map?: string`（這一趟的地圖實例 id）。
   - `boardChanges`：`openMap(k, state, 線路的 map ?? DEFAULT_RIDE_MAP, { owner: \`transit:${trip.id}\`, sheet: 'platform', at: 'E1' })`（先讀 `core/grid/walk.ts` 的 `OpenMapOpts` 確認 `at` 的寫法），變更併進上車的那一份；`trip.map` 記實例 id。`boardChanges` 現在的簽名沒有 `k`：照需要加參數，呼叫的人一起改。
   - `wait`（車來了，`platform` → `aboard`）：多一筆 `map.at` 到 `car` 那一張的 E1。
   - `alight`、`interruptRide`：`closeMap(state, trip.map)` 的變更放在 `moveChanges` **之前**。事件在車上用 `move` 把人帶走的路線（先讀 `index.ts` 第 102 行附近 `interruptRide` 在哪裡被呼叫）照樣經過 `interruptRide`，確認不會留下 `ride` 的實例。
   - 舊存檔在車上（`trip.map` 沒有）：`wait` 與 `advance` 時補開（`platform` 階段開在 `platform`，`aboard` 開在 `car`）；在那之前照舊。
   - `ride` 活動的 `allow`（`index.ts` 第 82 行）加 `'grid.'`、`'commit:grid.'`：車上可以走。
   - 測試：上車後 `gridHere` 的地圖 kind 是 `ride`、在 `platform`；車來了在 `car`；車上 `gridMove` 走得動；下車與中斷之後 `state.maps.instances` 沒有 owner 是 `transit:` 開頭的實例、人在那一站；存讀檔之後還在同一格。
4. **乘客**（P11）：
   - 宣告掛點（`declare module '../../core'` 擴充 `HookMap`，照 `features/bills/settle.ts` 的寫法）：`'transit.passengers': [{ state: GameState; line: string; trip: string; stop: number; districts: string[]; count: number }, Array<{ id: string; name: string }> | void]`。
   - 規則表 `transit_rule` 加 `passengers: { peak: number; day: number; night: number }`（預設 `{ peak: 4, day: 2, night: 1 }`，0～8 的整數；`DEFAULT_TRANSIT_RULES`、檢查、`engine/data/rules/transit_rules.json` 三處）。人數照 `periodAt`。
   - `districts`：這一站的區、起站的區、目的站的區（`trip.dest` 有的話），去重。`stop` 是 `trip.at`。
   - 註冊 `k.grid.peopleOn(OWNER, (ctx) => …)`：守門 `if (!isRideMapKind(ctx.map.kind)) return []`，而且 `ctx.instance.owner` 是現在這一趟（`transit:${trip.id}`）；問掛點（合併、同一個 id 只留第一個、最多 `count` 位），每一位用 `pickCell(seed, ['transit/cell', trip.id, trip.at, id], standCells(ctx.sheet))` 站一格，回 `{ id, name, at, role: 'passenger' }`。月台與車廂用同一批。
   - 測試（測試用的假回答者，不靠 npcs）：人數照時段；同一站兩次一樣、`advance` 之後重算；沒有回答者時沒有乘客。
5. **explore 不碰車廂**：`explore/walk.ts` 第 239、256、264 行與 `explore/uses.ts` 第 30 行的守門加 `isRideMapKind(…)`。測試：在車廂站上 E1 不會離開、沒有探索的格子動作。
6. **家的預設版面**（P12）：新檔 `home/defaults.ts`，匯出 `DEFAULT_HOME_LAYOUTS: Record<0 | 1 | 2 | 3, SpecialMapEntry>`（kind `home`，`rooms` 與 `zones` 照家的版面格式）：
   - 1～3 級照 `ui/src/data/demo/home.ts` 的三張搬過來（L1 11×8、L2 15×10、L3 是 L2 加一樓店面 15×10；它們通過 V47）；id 改成 `home_default_l1`～`l3`。
   - 0 級新畫一張 7×5 的單間（一間房，有床位、門口 E），id `home_default_l0`。
   - 測試：四張都通過 `specialMapProblems` 與 home 自己的 `layoutProblems`。
7. **每個住處每一級都有版面**：`home/model.ts` 加 `homeLayout(k, base, level): SpecialMapEntry | null`：住處的 `layouts[level]`（內容的 special_map）→ `DEFAULT_HOME_LAYOUTS[level]`。把所有讀 `layoutOf`／`layoutAt` 的地方（`enter.ts` 第 43、56、134、137 行，`people.ts` 的 `roomOf`，`place.ts` 第 137 行，擺家具與房間的檢查；`grep -n "layoutOf\|layoutAt" features/home`）改成經過它；`openMap` 收整筆的定義（內建的存進 `instance.gen`）。「還沒有畫好版面，進不去。」這條路徑拿掉。住處資料寫了 `layouts` 時照舊要涵蓋 level～max_level（現在的檢查不動）。測試：`r_smoke_flat`（`testkit/worldHome.ts`，沒寫版面）進得去、用 `home_default_l<等級>`；升級之後換成下一級的內建版面；寫了版面的住處照舊用自己的。
8. **家裡的人站在格子上**（P12）：`home/people.ts` 加 `personCell(k, state, base, who): [number, number] | null`：
   - `roomOf` 是 null → null。
   - 晚上睡覺的人（`roomOf` 照 nightPlan 給床那一間的）：他的床那一格（擺家具的資料裡那張床的格子；床的格子走不上去沒關係，人不擋路、`approachOf` 會找床旁邊）。
   - 其餘：`pickCell(seed, ['home/cell', who, day, segment], standCells(sheet, { zone: 那一間的字母 }))`。
   - `PersonView`（`peopleView.ts`）加 `at?: [number, number]`。
   - 註冊 `k.grid.peopleOn(OWNER, (ctx) => …)`：守門 `if (!isHomeMapKind(ctx.map.kind)) return []`，而且 `ctx.instance.ext.home.base` 是一處自己的家（讀自己開的實例的 `ext`）；回這個家這個時段在家的每一位：`id` 是 NPC id（派遣的家務沒有 id 用 `home:staff:<job_id>`）、`name`、`at`、`role`（`lodger`／`cohabit`／`contract` → `resident`，`staff` → `staff`，`visitor` → `visitor`）。`uses` 這一批不放（管理留在側欄；具名的人由 npcs 的選單接）。
   - 擺家具照舊只檢查主角站的格子。
   - 測試：住客的 `at` 在他那一間的 zone 裡；晚上在床那一格；同一時段兩次一樣；擺一件家具在某一位站的格子上，只有他換格（其他人的 `at` 不變）；`gridPeople` 在家裡的地圖上看得到他們。
9. **驗收測試搬正**：`tests/pending/M6-people-ride-home.test.ts` 搬到 `tests/features/M6-people-ride-home.test.ts` 並全綠；本組範圍內因為行為改變而紅的舊測試照「舊測試」的規則處理（「進不去」那幾條改預期，回報寫理由）。

**丑組的測試**：`npx tsc --noEmit`；`npx vitest run tests/features/M6-people-ride-home.test.ts tests/features/M2-transit* tests/features/M5-home* tests/features/*explore* tests/data tests/core/layers.test.ts tests/smoke/m6-layers.test.ts`，再跑一次主套件看別的檔（例：冒煙的搭車與家園）有沒有紅（只記不修，列回報）。

**不變式（丑 1337～1341）**：
- 1337 **搭車時主角站在這一趟的 `ride` 實例上**（月台或車廂）；下車、中斷、被事件帶走之後沒有殘留的 `ride` 實例。
- 1338 **乘客同一站同一批**，人數不超過那個時段的上限；沒有回答者時沒有乘客。
- 1339 **每個住處每一級都有版面**（住處自己的或內建的），「進不去」只剩鎖門、沒住、沒付這類原因。
- 1340 **家裡的人的格子在他那一間**（晚上睡覺的在床那一格）；擺家具只讓站在那一格的人換位。

## 寅組：網內的人（cpp-feature）

1. **人節點是一個站在格子上的人**（P13）：netrun 註冊 `k.grid.peopleOn(OWNER, (ctx) => …)`：守門照 netrun 現有的（`isNetMapKind`／`inRun`）；這一張圖每個 `p` 標記回 `{ id: \`netrun:${sheetId}/${marker.id}\`, name: marker.name, at: marker.at, role: 'net', ref: marker.id, uses: personUses(…) }`（`nodes.ts` 第 209 行的同一份）。人仍然站在那一格（標記不動）。
2. **相鄰就能做**：`netrun` 的「用」（介面叫 `e.netrun.use(id, at)` 的那一條，遭遇節點的 `foeNeighbours` 已經是這樣）收 `at` 是 `p` 標記 id 時，要求主角和那一格切比雪夫 ≤ 1（用核心的 `chebyshev`、`NEAR_RANGE`），否則丟 `ActionBlocked('要站到他旁邊才行。')`；沒帶 `at` 時照舊用站的那一格。`nodes.ts` 第 422 行 `case 'p'` 的格子動作不再從 `usesOf` 列（回 `[]`；要做從 presence 的 `uses` 做）。測試：站在旁邊交涉成功給憑證；兩格外被擋；站在節點上 `here.uses` 沒有交涉、`gridPeople` 有他且 `near`；給過憑證之後 `uses` 的原因是「他已經給過憑證了。」
3. **渡口的流竄 AI 站在格子上**（P13）：colony 註冊 `k.grid.peopleOn(OWNER, (ctx) => …)`：第一行守門 `if (!isNetMapKind(ctx.map.kind)) return []`（分層檢查認這幾個函式名），再比是不是它自己開的渡口實例；站在 `rogue_spot` 的每一位回 `{ id: 流竄 AI 的 id, name, at: 那個標記的格子, role: 'rogue', ref: 標記 id, uses: [{ id: 'colony.talk', name: '搭話', block }] }`。`colony.talk` 收 `at`（標記 id），相鄰就能搭話（對外的 `useHere(k, state, id)` 加選填第四個參數 `at`，介面照 netrun 的 `use(id, at)` 傳）；`rogue_spot` 的格子動作不再從 `usesOf` 列「搭話」。居民的門（`rogue_door`）不動。測試：相鄰可以搭話、兩格外被擋（核心的原因句）；站在標記上 `here.uses` 沒有搭話；流竄 AI 不在 `npcsHere` 裡。
4. **深海、永晝園、沉船帶**：現在沒有具名的人，不做；在 `colony/index.ts` 或 netrun 的檔頭註解寫一句「之後網內有具名的人，回答 `k.grid.peopleOn`（dev/adr/0023 P13）」。
5. **驗收測試搬正**：`tests/pending/M6-people-net.test.ts` 搬到 `tests/features/M6-people-net.test.ts` 並全綠；本組範圍內因為「站上去」改成「站旁邊」而紅的舊測試照「舊測試」的規則處理（改預期的寫理由）。

**寅組的測試**：`npx tsc --noEmit`；`npx vitest run tests/features/M6-people-net.test.ts tests/features/M3-netrun* tests/features/M6-colony* tests/features/M6-wall-colony* tests/features/M6-net-maps* tests/core/layers.test.ts tests/smoke/m6-layers.test.ts`。

**不變式（寅 1342～1346）**：
- 1342 **網內的人節點與渡口的流竄 AI 都是 presence**：相鄰才能做、站在標記上不再從格子動作列；匿名的人與流竄 AI 不在 `npcsHere` 裡。

## 驗收（三組共同）

- `npx tsc --noEmit` 0 錯；各組自己的測試全綠；三個 `tests/pending/M6-people-*.test.ts` 搬進 `tests/features/` 並全綠。
- 拿掉一個功能照樣跑：拿掉 npcs，街上沒有人、自由行動照常；拿掉 transit，沒有車廂；拿掉 home，家的地圖不存在；拿掉 netrun 或 colony，網內沒有人。各一條測試（放在各組的新檔）。
- `dev/adr/0023` 文末各組的補記。

## 設計書要跟著改的（總指揮同步）

- 子組：NPC_SYSTEM 5.2（一格的算法、只寫區的出沒挑一塊街區、設施的人站 F 格、退路）、5.3（附近的人）、第 6 節開頭與 6.1 表（相鄰；偷竊、讀橋的限制欄）；DATA（條件 `npc_near`、`npc_here` 的意思、`npc_interact_rule.far_kinds`、`questMarkers` 的 npc 開頭）；STORY_QUESTS 1.1 `start.npc`（開啟點標在人身上）；CORE_RULES 7.5（請教要相鄰）。
- 丑組：DISTRICTS 1.2.1（車廂是一張格子圖、乘客依時段、每站換）；DATA（`transit_line.map`、`transit_rule.passengers`、special_map kind `ride`）；DOWNTIME 7.1（每個住處都有版面，沒畫的用內建的）、7.4、7.8、7.9（家裡的人站格子、晚上在床）。
- 寅組：CYBERSPACE（人節點相鄰就能交涉、快駭；渡口的流竄 AI 相鄰就能搭話）。

## 總指揮補充（使用者 2026-12-04）

- **子組加一項：遠端傳訊**（DECISIONS 2026-12-04「NPC 格子制的七點」第 3 點）。不在場的認識的人（關係「認識」以上）可以用「傳訊」互動，只開這幾種：傳訊聊天（照聊天的規則，好感變動減半、每天一次）、問近況、約見面、問話題（任務話題可以聊；要當面的回報與交付不行，原因句「這要當面說。」）。其餘（送禮、主動行動、親密、招募、請教與上課）照相鄰規則。動作前綴 `npcs.msg.*`，走 `npc_interact_rule.far_kinds` 的放行；數字放規則表、暫定。介面那張在「附近的人」之外，關係頁每個人多一個「傳訊」入口。不變式在子組的範圍內。
- **寅組加兩項**（丁回報留下的）：(1) netrun 宣告掛點 `netrun.descend_block`（問「現在不能往下一層的原因」），`markerUses` 的 `g` 與 `descend` 去問；evergleam 回答帳沒結清（取代 `report.before` 丟 `TOLL_BLOCK`），CYBERSPACE 8.9「帳沒結清不能往下」。(2) 拿掉 reef 的 `big_dc`：`engine/data/rules/reef_rule.json`（或 reef_rules.json）的 `"big_dc"`、程式的鍵、`M6-reef-wreck.test.ts:251` 的斷言（大件不限制之後已無用）。
- **寅組再加**（丙回報留下的）：`features/director/run.ts` 約 312 行 `director.cast` 帶 `tokens: readTokens(s.tokens)`（之後拿掉 flow 的暫存 `castTokens`）；同檔約 484、543 行的 `${x}。` 串法改核心的 `joinSentences`。
