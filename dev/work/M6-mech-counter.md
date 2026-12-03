# M6-mech-counter

- 交給：cpp-feature（sonnet）
- 目標：對付機甲的路：駭同步鏈路（神經打機師、控制讓他不能換檔、打掉殘骸的鏈路）、鎖槍、推檔、橋權（委託的連動）、外接鏈路的免疫。
- 規格出處：ENEMIES 11.2 節（解法的表）、11.4 節（器靈、外接鏈路、殘響）；COMBAT_SYSTEM 9.3 節「對付機甲」、9.4 節「部位」的同步鏈路一列；NETRUNNING 第 2 節（快駭的格式）；dev/adr/0021 第二節「反制」、W5、W8、W11、W12。
- 可以改的路徑：`engine/src/features/hack/`（新的三個快駭）、`engine/src/features/mech/`（只加「讀狀態」的幾行：`counter.ts` 新檔與 `index.ts` 的註冊）、`engine/src/features/commission/`（**只有一處**：它開的現實戰鬥的 `origin.ext.links` 帶這件委託拿到的連動 id）、`engine/tests/features/M6-mech-counter.test.ts`（新）、dev/invariants.md（875～884）。
- 可以用的介面：hack 既有的快駭格式與 `run.save`（防火牆）、`run.applyStatus`、戰鬥狀態的資料（`battle_status`）、`hull.hit`、`mechView`；commission 的 `run.links`；核心 `k.battle.on('battle.start')`（或現有的開打掛點）。
- 不可以做的事：不改核心；hack 不寫 `unit.ext.mech`（只放狀態）；commission 只改那一處；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 戰鬥狀態（資料定義，這一張在 hack 的預設裡加，M6-data-rules 補進 `battle_statuses.json`）：`mech_link_jam`（到他的下一輪結束不能換檔）、`mech_gun_lock`（`data.weapon`：那一件到下一輪結束不能開火）、`mech_gear_push`（`data.steps`：機甲的檔位往上推）、`link_down`（殘骸停下）。
- 快駭（hack 的資料格式）：`mech_link`（對有機體的目標；防火牆 15＋機甲的級（W：階＝級）；選神經類（傷害直接打機師的感載，打不到 `external_link` 標籤的人）或控制類（`mech_link_jam`）；對殘骸成功＝`link_down`）、`mech_lock_gun`（只對 `spirit` 的機甲，選一件 `lockable` 的武器）、`mech_push`（把檔位往上推一檔：`mech_gear_push`）。
- 委託的連動資料多 `mech_stand_down: true`（W12）；commission 開現實戰鬥時 `origin.ext.links = [拿到的連動 id]`。

## 要做的

1. hack：三個快駭照 NETRUNNING 第 2 節的格式加進預設（RAM、行動點、防火牆、目標），各自的 `picks`、`icon`、`blocks` 原因句（「目標沒有開著的機甲。」「這一具沒有器靈。」「外接鏈路：神經類打不到他。」）。
2. mech 讀狀態：`mech_link_jam` 時 `mech.shift` 灰掉（原因「同步鏈路被干擾，這一輪不能換檔。」）、AI 也不換；`mech_gun_lock` 的那一件當成 `off` 到期（用 `patchHull` 加進 `off`、狀態結束時拿回來）；`mech_gear_push` 照步數往深推、重算回灌，超過骨架能開的最深檔就停在最深；`link_down` 的殘骸 `setOut('disabled')`。
3. 橋權：commission 那一處（開戰鬥的地方帶 `origin.ext.links`）；mech 在開打時看 `origin.ext.links` 有沒有任一個對到委託資料裡 `mech_stand_down: true` 的連動（mech 讀**委託的內容**用 `k.content`，不讀 commission 的狀態），有的話帶 `contract` 標籤的敵方機師投降（`setOut('surrendered')`，一拍說明）。
4. 外接鏈路：`external_link` 的機師是神經類快駭的無效目標（`mech_link` 的神經版灰掉）；控制版照常。

## 驗收條件（`engine/tests/features/M6-mech-counter.test.ts`）

- `mech_link` 神經版打機師的感載；控制版這一輪不能換檔（玩家灰掉、AI 不換）；對殘骸成功後殘骸退出。
- 鎖槍：只對器靈；被鎖的那一件到下一輪結束不能開火、之後恢復。
- 推檔：一次一檔、回灌跟著升、到頂停住。
- 橋權：拿到 `mech_stand_down` 的連動之後同一件委託的現實戰鬥裡，契約人機師開打就投降；不是契約人的照打；沒有那個連動照打。
- 外接鏈路：神經版灰掉、原因句對。
- 拿掉 `mech`：三個快駭沒有可以打的目標（全部灰掉），其餘快駭照常。
- commission 既有的測試全過（只多一個欄位）；`npx tsc --noEmit` 0 錯。

## 依賴

M6-mech、M6-mech-enemy。

## 完成時回報

改了哪些檔、測試結果、commission 改的那一處、ENEMIES 11.2「防火牆 15 ＋ 階」的「階」讀成什麼。
