# 0e8：蜜腺警衛「帶走他」主動權寫反（X1）、鏡廳三人分兩圈（X2）

- 交給：cpp-data（2026-12-10）。來源：待修清單 0e8 列（測試 session 0s 的 X1、X2，真 AI）。
- 最高準則：只涉及我們自己內建的事件資料；不碰玩家匯入的東西。
- 不變式：2942。測試：`tools/import/tests/test_0e8.py`（12 條）。
- 改了：`docs/content/ADULT_EVENTS.md`、`docs/content/EVENTS_CITY.md`（見最後「使用者裁決後」；都是原地改行，行數不變）。沒動 `engine/src`、轉換器、`out/`、`pack.json`。
- **還要做：總指揮重建基本包**（`engine/packs/base/pack.json` 與 `out/` 目前還是舊的，三件事件的場景還是 `forced`）。我只在 scratchpad 轉了事件（`events.py --out <scratchpad>`）驗證。

## X1：錯在設計書（資料欄位寫錯），不是轉換器也不是引擎

### 怎麼回事

- 引擎開場主動權：50 ＋ 馴化差 ÷ 4 ＋ 性質調整 ＋ 身分調整（LEWD_SYSTEM 3.5 節第二點；`engine/src/features/scene/model.ts` 的 `openingInit`，`nature_init`：forced −35、captive +30；`role_init`：guest／holder +20）。
- 在引擎裡 `forced` 的意思是「**主角**被迫」（`intro.ts`：「起因是你被迫走到這一步」；`NATURE_FILTER`：forced 對應內容篩選 `pc_unwilling`「主角非自願」）。`captive` 才是「主角俘虜了對方」（「起因是你俘虜了對方」；篩選 `target_unwilling`「對象非自願」）。
- 設計書把「主角帶走俘虜、強迫對方」的選項寫成 `nature: forced, role: guest`：50 − 35 + 20 = 35，主動權在對方手上。這和同一節自己寫的版本欄矛盾：「主動權開場照 ENEMIES 6.1 節」（6.1：帶走就在戰鬥結束後進成人場景，**主動權從主角這邊開始**）。
- 另一個連帶的錯：這幾個選項的 `need` 是 `content_on { tag: target_unwilling }`（對象非自願），但場景性質 forced 引擎卻查 `pc_unwilling`。篩選「主角非自願」關著、「對象非自願」開著的玩家，選項出現了卻開不起場景（「「主角非自願」被你的內容篩選關掉了，這一種場景開不起來」）。改成 captive 之後兩邊對上。
- 轉換器沒有錯：它把設計書的 `nature` 原樣轉出（`engine/packs/base/pack.json` 裡就是 `forced`）。引擎沒有錯：它照規格算。引擎自己的俘虜處置（`features/enemies/capture.ts:172`）用的就是 `nature: 'captive'`。

### 改了什麼（`docs/content/ADULT_EVENTS.md`，只換一個字，`forced` → `captive`）

| 行 | 事件／選項 |
|---|---|
| 1305 | `ev_ad_cap_choice` 選項 1「帶走她，強迫她和你做愛」 |
| 1395 | `ev_ad_cap_nectar_guard_take` 選項 1「強迫他和你做愛，可以用他的鎮靜劑」（X1 本件） |
| 1410 | `ev_ad_cap_maid` 選項 3「帶走她，強迫她用女僕的口吻服侍你，由你主導做愛」 |

`role` 沒動（見下面「要總指揮決定」第 1 點）。

### 掃同類的結果

掃法：scratchpad 轉出的 754 件事件，448 個場景，逐個看性質、身分與選項字。

1. **選項是主角強迫對方、性質寫 forced：只有上面三個**，已改。「帶 `target_unwilling` 的選項卻是 forced」這一種也只有這三個（測試 `test_no_forced_scene_with_target_unwilling_need` 擋著，以後再加會被抓到）。
2. 其餘 forced 的（`ev_ad_transit_groper`、`wk_maid_s2_overstep`、戰敗事件、BOND_QUESTS 的反派線）選項都是主角被動，主動權在對方，符合。戰敗事件（`defeat.py` 轉的）沒有主角強迫對方的選項。
3. **選項字說主角主導、性質卻讓主角在下位**（這一類不是 forced 寫錯，是公式算出來的和字不合；設計書 LEWD_SYSTEM 3.5 節第二點寫「公式算不出來的特例寫成兩個選項，由玩家選」），先不改，列給總指揮：
   - `wk_studio_s2_partner`（EVENTS_CITY.md 4433）：「抱著她，由你慢慢主導」，`work` ＋ `worker`（−20，主角在下位）。
   - `wk_peach_s3_tasting`（EVENTS_CITY.md 4178）：「反過來讓她用嘴」，`work` ＋ `worker`。
   - `wk_cheer_s2_locker`（EVENTS_CITY.md 4843）：「讓她留下來看」，`work` ＋ `worker`（語意較弱）。
   - 反方向（字說對方主導、公式讓主角在上）：`ev_ad_venue_mirrorhall_both`、`_one`、`ev_ad_venue_mirrorhall` 的版本欄「主角在中間（B，兩人都主導他）」，但 `nature: mutual, role: guest`（+20，主角在上）；也沒有寫 `start_position`。這一件和 X2 同一處。
   - 這幾個都是平衡／設計判斷，我沒有定。

## 要總指揮決定（設計書沒寫清楚）

1. **俘虜場景的 `role` 要寫什麼。** 引擎自己的俘虜（`capture.ts`）是 `role: none`；設計書三件寫 `guest`（`ev_ad_cap_maid` 是 `holder`）。guest／holder 各 +20，加上 captive +30，主動權是 50 ＋ 馴化差 ÷ 4 ＋ 50，被夾在 100。規格只寫「對方是你的俘虜 +30」，沒有寫俘虜另外算客人。我只改了 `nature`，`role` 照原文沒動。建議：維持原樣（照規格「不補沒寫的」；結果都在主角手上，差別只在夾 100 前的馴化差）。
2. **上面第 3 點三件 work／worker 的「由你主導」**：要改成兩個選項（玩家選）、改身分，還是改字？
3. **鏡廳「兩人都主導他」**要不要加 `start_position`（夾在中間）並把 `role` 改成會讓主角在下位的；見 X2。

## X2：不是資料錯，是精簡版的設計；引擎照規格做

- 資料是一圈三人：轉換器產出 `circles: [["$pc","$a","$b"]]`（`ev_ad_venue_mirrorhall_both`），和設計書一致，門（gate）回的也是 `[[pc,a,b]]`。
- 拆圈的是引擎的開場：`engine/src/features/scene/index.ts` 約 316～326 行：
  ```
  const simple = mode === 'simple'
  const seated = simple ? main.slice(0, 1) : main
  const circles = [...(simple && main.length > 1 ? [main.slice(1)] : []), ...extra]
  ```
  精簡版（設定「成人場景：完整／精簡」，**預設精簡**）只展開主角與第一個人，其餘的人收成不展開的圈。所以 pc＋a 一圈、b 單獨一圈，就是測試 session 看到的。
- 規則出處：LEWD_SYSTEM 第八節「精簡版（設定，預設開）」：「精簡版固定一對一（不分圈）……遇到多人的場景，只展開主角與第一圈的第一個人，其餘的人收成不展開的圈、在旁邊算；夾在中間、三王一后這類要三人以上的體位在精簡版用不出來，要玩請切到完整版。」（P37）
- 事件原文的意思是三人同圈：「兩人都選你時三個人一起做愛」、`ev_ad_venue_mirrorhall_both` 的 `circles: [[$pc, $a, $b]]`、版本欄「主角在中間（B）」要三人體位。**所以這是「預設精簡版吃掉了三人場景」的設計取捨，不是 bug。**
- 轉換器與引擎都不用改。要不要在精簡版下也讓這類「三人同場」的事件完整開，是產品決定，我沒有定。選項（給總指揮）：
  - A 維持規格：精簡版收成一對一，事件說明（版本欄）寫一句「精簡版只展開 $a」。代價：預設玩家看不到三人場景，大成功那一條路（`chain` 到 `_both`）在預設設定下的獎勵比 `_one` 沒多什麼。
  - B 改規格：事件帶 `mode: full` 之類的強制欄位（引擎 `s.mode` 已經讀 `setup.mode`，`index.ts` 約 296 行 `const mode = s.mode !== undefined ? s.mode : sceneModeOf(k)`），三人的事件固定開完整版。要改設計書 3.8 節與 DATA 第 4 節的 `adult_scene` 欄位，並讓轉換器接。這要引擎／設計書一起決定，我沒動。
  - 我的建議：先 A（零改動，把版本欄補一句說明）；若覺得預設玩家看不到三人場景可惜，再做 B。

## 測試

`cd tools/import && python3 -m unittest tests.test_0e8`（5 條，OK）：

1. 三件「帶走」的選項是 `captive`。
2. 全事件沒有「`need` 是 `target_unwilling` 卻 `nature: forced`」的選項。
3. 「換自由」那一條（trade）沒動。
4. 鏡廳 both 轉出來是一圈三人（X2 資料沒錯）。
5. LEWD_SYSTEM 的精簡版規則還在（X2 的根據；規則改了這條會提醒回來看工單）。

整套 `python3 -m unittest discover -s tests`：1072 條，18 失敗、3 錯誤，**都不是這張單造成的**：失敗的是 test_0db、test_0dv、test_0dm、test_0e6、test_0r5、test_0r6、test_world、test_imp33、test_imp51、test_lore_build，它們讀主工作區舊的 `out/`（工單交代 out/ 是舊的）或別張單（0e0、0e1、0e3、0e7）沒提交的改動。重建 `out/` 後要再跑一次確認。`python3 tools/docs/check.py`：67 個檔案，0 個問題。

## 使用者裁決後（2026-12-10，總指揮轉達）

裁決：X1 採 captive（三行保留，role 維持原樣）；其餘落差照選項與版本欄的文字修資料、不改文字；X2 維持規格、版本欄補一句精簡版只展開 `$a`。用到的欄位都是規格既有的（`nature`、`role`、`start_position`），沒有新欄位、沒動 `engine/src`。

主動權只算「50 ＋ 性質 ＋ 身分」，不含馴化差（馴化差 ÷ 4 兩邊不同，另外加減）。50 以上在主角手上。

| 件 | 選項 | 改前（性質、身分、起始體位）→ 主動權、體位 | 改後 | 理由 |
|---|---|---|---|---|
| `ev_ad_cap_choice` | o1 帶走她 | forced＋guest → 35（主角在下位） | captive＋guest → 100（夾到 100）；體位沒寫 | X1 |
| `ev_ad_cap_nectar_guard_take` | o1 | 同上 | 同上 | X1 |
| `ev_ad_cap_maid` | o3 | forced＋holder → 35 | captive＋holder → 100；體位沒寫 | X1 |
| `wk_studio_s2_partner` | o1「由你慢慢主導」 | work＋worker → 30（對方主導）；體位沒寫 | work＋guest → 70（主角主導）；體位沒寫 | 字說主角主導。o2、o3 沒說，維持 worker |
| `wk_peach_s3_tasting` | o2「反過來讓她用嘴」 | work＋worker → 30；體位沒寫 | work＋guest → 70；體位沒寫 | 「反過來」＝主角這邊主導；o1「照她的節奏含」維持 worker |
| `wk_cheer_s2_locker` | o1「讓她留下來看」 | work＋worker → 30 | **不改** | 主角是被看的表演者，字只說「讓她留下來看」（許可），沒說主角主導；機師是客人、主角是工作的人，30 正合。我先前列它是「語意較弱」，判斷後不改 |
| `ev_ad_venue_mirrorhall_both` | o1 | mutual＋guest → 70（主角主導）；體位沒寫（精簡版是預設挑的一對一體位） | mutual＋**worker** → 30；start_position `夾在中間`（pos_sandwich） | 版本欄「主角在中間（B，兩人都主導他）」。引擎開場：主角主動權低於 50 時 `decider()` 是對方（`play.ts` 267 行），`assignRoles` 把 decider 排上位 a、主角排進第一個「其餘」位置 b（中間）、`$b` 是 c，所以主角在中間、兩個人都在上位 |
| `ev_ad_venue_mirrorhall` | （選項 3 只有 chain，本身沒有場景） | — | 資料沒動，只補版本欄 | |
| `ev_ad_venue_mirrorhall_one` | o1 | mutual＋guest → 70 | **不改** | 一個人的那一場，文字沒有說主角被主導（版本欄的「主角在中間」只指三個人的那一場） |

X2：三件的「版本」欄補了精簡版只展開 `$a`（ADULT_EVENTS.md 435、446、457 行；`ev_ad_venue_mirrorhall_one` 那一行寫成「照常（精簡版只展開 $a，LEWD_SYSTEM 第八節）」，才不會被版本解析器當成讀不懂的行）。

### 檔案改動行

- `docs/content/ADULT_EVENTS.md`：435、446、457（版本欄補精簡版一句）；445（`_both` 選項 1：`role: worker`、加 `start_position: 夾在中間`）；1305、1395、1410（forced → captive，上一輪）。
- `docs/content/EVENTS_CITY.md`：4178（peach o2 `role: guest`）、4433（studio o1 `role: guest`）。
- 驗證（scratchpad，沒碰主工作區的 `out/`、`pack.json`）：`events.py --out` 建兩次，比對 754 件事件，只有六件有差：`ev_ad_cap_choice`、`ev_ad_cap_nectar_guard_take`、`ev_ad_cap_maid`、`wk_peach_s3_tasting`、`wk_studio_s2_partner`、`ev_ad_venue_mirrorhall_both`；差的欄位就是上表的欄位。unresolved 條數不變（229）。

### 規格欄位做不到、或要總指揮知道的

1. **鏡廳 `_both` 的 `role: worker` 是借用**。規格沒有「開場主動權」欄位，要讓主角低於 50 只有身分（−20）或性質 forced（−35，不合，主角是自願的）。所以借用 worker（先例：`ev_ad_am_nose_art_private` 是 mutual＋worker）。副作用：場景開場交代會寫「你的身分是工作的人」（`intro.ts` 115、134 行），夜課條件 `scene_role` 看到主角是 worker、對方是 guest。若不想要這個字，要新欄位（例如 `adult_scene.lead` 或 `lead_by`）或讓引擎的 role 多一個「被主導」的身分——這要設計書與引擎一起改，我沒有硬做。
2. **「或主角在前面（A，`$a` 在中間）」做不到**。版本欄寫的「玩家選」兩條路，資料一個選項只能開一個場景，只寫了「主角在中間」這一條（照裁決）。要兩條都有得拆成兩個選項（或引擎支援進場景前選一次）；字我沒改。
3. **精簡版（預設）下 `start_position: 夾在中間` 不會生效**：精簡版只展開一對，三人體位人數對不上，改挑一個一對一的體位（`openingPositionOf` 人數不符就退回預設）；主動權 30 照樣生效（主角被主導）。完整版才會真的夾在中間。這就是 X2 的規格取捨，不是資料問題。
4. cheer 與 `_one` 沒改的理由見上表。

### 測試

`python3 -m unittest tests.test_0e8`（12 條，OK）：上一輪 5 條，加上 studio／peach 主角主導且其他選項維持被動、cheer 沒動、`_both` 主動權低於 50＋夾在中間＋一圈三人、`_one` 沒動、三件版本欄有精簡版一句。`python3 tools/docs/check.py`：0 個問題。整套 unittest 重跑：1079 條，失敗 18、錯誤 3，和上一輪同一批（舊 `out/`、別張單的改動），沒有新增。
