# 0eh：阿蓮「帳」第一件委託「押金」第 3 階段在委託地圖上每走一格都被任務擋下（卡死）；三個階段都有莫名的戰鬥

來源：待修 0eh（`dev/待修清單.md`；使用者在瀏覽器回報，測試 session 重現：`origin/claude/0s-real-ai:dev/reports/0s-verify/fx-lian-stuck.md`、截圖 `dev/reports/0s-shots/fx-lian-stuck/`、重現測試 `engine/tests/repro/fx-lian-stuck.test.ts`、瀏覽器腳本 `engine/tests/real-ai/browser/fx-lian/`，都在那個分支上，用 `git show` 讀，沒有 checkout、merge）。長局記錄被擋 393 次是同一個原因。
執行：cpp-architect（總指揮派）。AI 關；真 AI 加瀏覽器的重驗交給測試 session（第七節）。

- 狀態：完成（待總指揮驗收、提交）
- 決定記在 `dev/adr/0107-任務視窗等開出去的活動時放行與原因照那一段的白名單-動手按鈕用引擎的原因.md`。
- **莫名的戰鬥是內容問題，等使用者裁決；這張沒有改資料**（第五節列了選項）。
- 改了 `ui/src/stores/engine.ts`（加一個函式，第三節）。
- 最高準則：和玩家匯入的東西無關；只改活動之間怎麼問放行，沒有新的檢查。

## 一、根因

**任務視窗什麼時候開、什麼時候關**

- 玩家在任務點上按「任務：押金」→ `openNode`：視窗 `{ quest: 'fx_lian', node: '1a', step: 'open' }`。這時活動 `quest`（order 32）進行中，只放行自己的清單（任務、戰鬥、輿論戰、委託自己的步驟、場景、事件、戰敗、自由行動）。
- 按「委託」→ `actNode` → `launchDraft`：同一份報告把視窗改成 `step: 'wait'`、記 `launched: 'commission'`，並 `launch` 委託（`setup: { def: 'fx_lian_c_1a' }`，origin `by: 'quest'`）。委託活動 `commission`（order 90）開始。
- 委託交回（`activity.end`，`onEnd`）：done → 任務點 success、視窗關掉；failed → fail、關掉；撤退或回到快照 → 視窗留著，`staleWait` 把它當成 `open`（可以再按一次委託或「先放著」）。

**`fx_lian_*` 的資料怎麼接到委託**：任務線 `fx_lian` 的任務點 `1a` 是 `kind: commission`、`commission: 'fx_lian_c_1a'`（正式包 `engine/packs/base/pack.json`；轉換器 `tools/import/lib/q_embed.py` 從任務線的文件拆出內嵌的委託，IMP-49）。這件委託三個階段（找到人、上門、收走），現實面都用 `map_office_small`，只有強攻一條路、入口 E1「二樓的窗」(5,0)、遭遇 `["minion","minion"]`；第 3 階段（決定性的一步）的目標是 `{ kind: 'check', at: 'T1', basic: 'intimidate' }`（在牆上的保險櫃 (1,1) 威嚇）。

**為什麼被擋**：委託做完之前，`quest` 與 `commission` 兩個活動同時進行。`blockOf` 照 order 問每一個進行中的活動、全部放行才算放行；`quest` 排在前面，它的清單沒有 `grid.`、`commit:grid.`、`face.`（內海面、輿論面的開法）、`commit:netrun.`、`commit:capture.`、`commit:gear.`、`commit:drug.`、`commit:medical.`、`commit:mech.patch`。探索、內海、輿論、機甲加的放行也都只登記在委託上（`explore/index.ts`、`netrun/index.ts`、`opinion/index.ts`、`mech/repair.ts` 的 `k.activity.allow('commission', …)`）。所以副本裡走格子（`gridMove` 先問 `blockOf('grid.move')`）、開鎖（`commit:grid.unlock`）、開內海面、開輿論面全部被任務擋下，原因是「阿蓮「帳」正在進行，先把這一步做完。」。

**為什麼第 3 階段才卡**：第 1、2 階段的目標沒寫（預設 `fight`，打贏遭遇就過）。強攻進圖那一步（`grid.arrive`）就在 E1，G1「主管室門口」(5,2) 在同一個區塊、中間沒有牆，照 SITES 12.5 節「被看到」的規則當場開戰；戰鬥（`battle.`）任務有放行，打贏就自動進下一段，玩家一格都沒走。第 3 階段要走到 T1 動手，第一次需要移動，於是卡住。視窗從按「委託」起就一直是 `wait`，第 1 階段其實也被擋，只是沒機會發現。T1 在主管室（c 區）裡，唯一的入口 (4,2) 是上鎖的門，所以就算能走，也要先撬鎖或破門（`commit:grid.unlock`，同樣被擋）。

**出路（修之前）**：撤退可以回到進副本之前，但再按一次委託還是卡；讀檔可以。「喘口氣」不在階段之間不能按；視窗在等待中，「先放著」不出現。

## 二、改法（最小）

不逐條補前綴。活動 `quest` 在「視窗在等它開出去的活動、而那一種還在進行」時讓路，放行與原因都交給那一種活動自己的白名單：

1. `engine/src/features/quest/run.ts`：
   - 新的 `waitingOn(k, state)`（對外匯出，`quest/index.ts` 加進清單）：視窗 `step: 'wait'`、有 `launched`、那一種活動 `active` 時回傳那一種，否則 null。
   - 活動 `quest` 的 define 多 `allows`（`waitingOn` 有值時問 `k.activity.permits(state, on, doing, draft, launch)`）與 `reason`（`waitingOn` 有值時用那一種的 `reason(state, doing)`，否則照舊）。原本的 `allow` 清單沒動。
   - 檔頭多一行說明活動 `quest` 的放行。
2. 「動手（擲一次）」的按鈕：`ui/src/components/commission/RunTab.vue` 第 246 行的 `:reason="null"` 改成 `e.commission.checkBlock()`；
   - `ui/src/stores/engine.ts`：`commission` 多 `checkBlock()`：先問 `game.blockOf('commit:commission.check')`（戰鬥中等），再問引擎的 `checkBlock`；能按是 null。不擲骰、不提交。
   - `engine/src/features/commission/run.ts`：新的 `checkBlock(k, state)`（`commission/index.ts` 匯出）：不在副本裡、不在 play、目標不是動手、已經成功、沒站在標記上時回原因句；`checkGoal` 擲骰之前照它擋，原因句一字不改（新常數 `NO_RUN` 給 `needRun` 共用）。
3. 設計書：`docs/systems/DATA.md` 任務的 `window` 那一列多一句（`wait` 而開出去的那一段還在時，放行與原因照那一段）。

**為什麼不會放太寬**

- `allows` 只是讓 `quest` 不再多擋；內層活動自己照樣在 `blockOf` 裡被問（`permits` 是同一份判斷），最後放行的就是內層放行的。測試逐條比對：副本不放行的（買賣、睡覺、上班、開別的任務點、開任務視窗、讀入口的快照、開別的委託）照擋，原因是副本的「「押金」進行中，只能做副本裡的事……」。
- 只在 `wait` 而且開出去的那一種還在進行時才讓路；撤退、回到快照、交回之後 `waitingOn` 是 null，回到 `quest` 原本的清單（測試：撤退之後 `grid.move`、`commit:trade.checkout` 照舊是任務的原因）。視窗 `open`（還沒按）時行為不變（`tests/smoke/m6-whitelist.test.ts` 照舊過）。
- 視窗開出去的三種活動都是封閉的白名單：戰鬥的放行本來就是 `quest` 的子集；輿論只放行 `commit:opinion.` 等。這兩種行為不變。
- 副本裡開戰（三個活動同時在）：`waitingOn` 是 commission，任務照副本放行戰鬥的事；戰鬥中別的事由戰鬥（order 0）先擋，原因是戰鬥的。

## 三、改了哪些檔

- `engine/src/features/quest/run.ts`、`engine/src/features/quest/index.ts`
- `engine/src/features/commission/run.ts`、`engine/src/features/commission/index.ts`
- `ui/src/stores/engine.ts`（第 44 行的 import 多 `checkBlock as commissionCheckBlock`；`commission` 物件在 `check` 之後多 `checkBlock` 一個函式。**只動這兩處**）
- `ui/src/components/commission/RunTab.vue`（第 246 行一處）
- `docs/systems/DATA.md`（任務的 `window` 那一列；同檔其他改動不是我的）
- `dev/adr/0107-…md`（新）
- 測試（新）：`engine/tests/features/0eh-deposit-commission.test.ts`（8 項）、`ui/tests/commission/0eh-check-reason.test.ts`（2 項）
- 瀏覽器腳本（新）：`engine/tests/real-ai/browser/0eh/deposit.cjs`（`.cjs`，vitest 不會撿到）。截圖照使用者的新規定不進 repo（第六節）

## 四、檢查過的同類情況

- **正式包裡全部 67 個 `kind: commission` 的任務點**（55 條線，含傳奇終幕的每一個版本）：測試逐一造出「按了委託」之後的樣子（視窗 wait、同一份報告開出委託，origin 和 `launchDraft` 一樣），驗：
  - 兩個活動都在、`waitingOn` 是 commission；任務放行、`blockOf` 是 null：`grid.move`、`commit:grid.move`、`commit:grid.unlock`、`commit:grid.use`、`commit:grid.leave`、`face.net.start`、`face.opinion.start`、`commit:netrun.move`、`commit:opinion.play`。
  - 第 1 階段每一個開著的面都真的進去：現實面進圖（被看到就開戰；沒被看到就往四個方向試走一步，一定走得動）、內海面開出 `face.net`、輿論面開出 `face.opinion`。
  - 把修正暫時拿掉時，這一條列出全部 67 個點的「任務不放行」；放回去全過。
- **任務開出的戰鬥（combat、netfight）與輿論戰（opinion）**：它們的白名單比 `quest` 窄，行為不變。
- **押金的第 3 階段**：主管室的門 (4,2) 撬鎖與破門的 `unlockBlock` 都是 null、兩種都提交得了；破門之後走到保險櫃動手做得完。
- **從中間人接案的委託**：沒有任務視窗，本來就不受影響。
- **測試 session 的重現測試**（`fx-lian-stuck.test.ts`）標 BUG 的幾條反過來，收進 0eh 的測試（第 4 個 describe）：`permits('quest', …)` 對那 8 個 doing 都是 true，`blockOf('grid.move')` 是 null。
- **另外發現（不是這張的範圍，建議另開單）**：`pth_streamer_c_throttle`（任務點 `pth_streamer/3`）的輿論面一開就丟「找不到對手「en_pth_homepage_shift」。」：`opinion_setup.opponent` 寫 `{ id: 'en_pth_homepage_shift', base: 'pr_kaleido', strength: 2 }`，這個對手沒有 `pr_opponent` 內容，引擎也不讀 `base`。第 4 階段（決定性的一步）只有輿論面，所以這條線走不完。同樣的寫法 `fc_eden_c_member` 的 `pr_rival_talent` 也沒有內容（第 2 階段的輿論面，沒有實際跑過）。測試把前一件記在 `KNOWN_CONTENT`，修好之後可以拿掉。

## 五、莫名的戰鬥：照資料是設計，等使用者裁決（沒改資料）

出處：

- 轉換器 `tools/import/lib/q_embed.py` 第 600～611 行：任務線內嵌的委託沒寫分支時只給強攻一條、入口是第一個 E（E1）；沒寫遭遇的人時給預設位階 `['minion','minion']`，註明「暫定，數值待平衡」。`dev/work/IMP-49.md` 第 5、127 行也寫「預設的遭遇、地圖、網層是占位，等平衡」。
- 地圖 `map_office_small`：E1 (5,0) 與 G1 (5,2) 在同一個區塊、中間沒有牆；SITES 12.5 節（`docs/world/SITES.md` 第 729 行）「被 G 看到（同一區塊、中間沒有牆）就開這一段的遭遇」，進圖那一步也算，所以三段都一進圖就開打（測試驗了每一段 `grid.arrive` 的結果是 spotted、摘要「主管室門口的保全發現了你。」）。
- 規格：COMMISSIONS 2.3 節（`docs/systems/COMMISSIONS.md` 第 102 行）現實面一般的階段是「一段探索加一場遭遇」，決定性的一步是「一場戰鬥，**或**一次動手的檢定」；`docs/content/COMMISSION_TEMPLATES.md` 第 541 行起的討債／回收（`ct_type_collect`）決定性一步「收走」的遭遇是「一般（談成就沒有）」。現在第 3 段同時有遭遇與動手的檢定，和「或」不一致；三段同一個入口正對保全，「探索」那一半等於沒有。

給使用者的選項：

- (a) 維持現狀（引擎與資料都照規格跑，只是體驗上像莫名被拉進戰鬥）。
- (b) 決定性的一步照模板：拿掉第 3 段的 `encounter`（只剩動手的檢定），或改成先對峙（交涉或威嚇成功就不打）。
- (c) 換入口或補分支：第 1、2 段的入口換成不在保全視線裡的 E2（後門）或 E3（正門），或補潛行、交涉分支，讓「探索」那一半存在。
- (d) 這些占位都交給平衡的工作階段一起調（IMP-49 本來就這樣排），這張不動。

建議：(b)＋(c) 只對 `fx_lian_c_1a`（新手第一件委託，體驗最重要）先改，其餘照 (d)。要改的話是轉換器的資料或包裡的這一筆，請總指揮另開單。

## 六、瀏覽器（Playwright，AI 關）

- 腳本：`engine/tests/real-ai/browser/0eh/deposit.cjs`（用法寫在檔頭；先起 `ui` 的開發伺服器；截圖資料夾是第二個參數，沒給就是系統暫存資料夾的 `0eh-shots`）。走：建角（照建議的義體與裝備）→ 出門 → 天井市場 → 阿蓮雜貨的開頭 → 行規 → 押金（委託）→ 三個階段選現實強攻、打一場（打輸就「重新開始」）→ 第 3 階段用方向鍵走一格、點格子走到主管室門口、撬鎖（不成就破門）、點保險櫃走過去、動手 → 委託結算 → 回主畫面。最後印主控台錯誤數與「被任務擋下」的提示數。
- 截圖（不進 repo）：`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/shots/0eh/`（檔名有編號與步驟名；同資料夾的 `run.log` 是這一次的輸出）。
- 注意：開發伺服器要跑在穩定的檔案上。這次工作區同時有好幾個 session 在改檔，Vite 一偵測到改動就整頁重載，局面會整個不見（第一輪就因為這樣停在第 2 階段的戰鬥）。最後一輪用 `git archive HEAD` 加上這張單改的 6 個檔另外放一份、從那裡起伺服器（埠 5392）。
- 結果（最後一輪，AI 關）：走完，結束碼 0。主控台錯誤 0 個，「被任務擋下」的提示 0 個。三個階段都一進圖就開打、各打一場贏了（圖 09～19）；第 3 階段站在入口 (5,0) 時「動手（擲一次）」灰掉、原因「要先走到牆上的保險櫃才能動手。」（圖 20）；方向鍵走到 (5,1)（圖 21）、點格子走到主管室門口 (5,2)，「身邊上鎖的門」出現撬鎖、破門（圖 22）；撬鎖一次就開（圖 23）；點保險櫃走到 (1,1)，動手亮起（圖 24）；動手成功、委託做完（圖 25）；回主畫面，紀錄有「「押金」做完了。」，「任務等待中：押金」不見了（圖 26）。前一輪撬鎖兩次、破門一次都沒過，門沒開，按鈕照引擎灰掉、寫「要先走到……」；腳本因此改成沒開就再試（最多八次）。
- 順手看到的（沒改）：站在保險櫃上時，「這裡」同時有標記的「拿取／動手」與目標的「動手（擲一次）」兩顆，名字很像，請測試 session 順便看玩家會不會搞混。

## 七、請測試 session 用真 AI 加瀏覽器重驗

1. 照使用者的路玩押金三個階段：第 3 階段在委託地圖上用方向鍵、點格子、方向鍵盤走得動，右下角不再跳「阿蓮「帳」正在進行，先把這一步做完。」。
2. 主管室的門：撬鎖、破門、（隊上有人會主控時）駭開都按得下去；開門之後走到保險櫃。
3. 「動手（擲一次）」：不在保險櫃上時灰掉，滑過去看得到「要先走到牆上的保險櫃才能動手。」；站上去亮起、按下去擲骰。
4. 動手成功之後：委託結算、任務點 1a 結算（立 `fx_lian_first_job` 等）、左下「任務等待中：押金」消失，任務線往下走。
5. 副本裡被擋的事（例如背包以外的買賣、睡覺）跳的原因是副本的「「押金」進行中，只能做副本裡的事……」，不是任務的。
6. 另挑一條第 1 階段要走路、或只有內海面／輿論面的任務委託（例如 `pth_netrunner/4` 只有內海面、`cp_akari/4`），確認進得去、走得動。
7. 撤退：回到進副本之前，任務視窗回到「委託／先放著」；這時視窗開著，照舊只放行任務自己的事（走路、買賣被擋，原因是任務的「阿蓮「帳」正在進行……」，和修之前一樣），按「先放著」關掉視窗就能走。
8. 真 AI 開著時，副本裡的自由行動、戰鬥正文照常（這張沒動 AI 的部分，只看有沒有被擋）。

## 八、不變式（2968～2970）

- 2968 任務視窗在等它開出去的活動（`step: 'wait'`、`launched` 那一種在進行中）時，活動 `quest` 對任何 doing 的放行等於那一種活動的放行，擋下的原因也是那一種的；開出去的那一段不在時，照 `quest` 原本的清單與原因。
- 2969 正式包裡每一個 `kind: commission` 的任務點開出的委託：走格子、開鎖、用標記、離開、開內海面、開輿論面都不被任務擋下；第 1 階段每一個開著的面都進得去。
- 2970 副本裡「動手（擲一次）」的原因是引擎的（`blockOf('commit:commission.check')` 加 `checkBlock`）；`checkGoal` 擲骰之前照 `checkBlock` 擋，兩邊的句子一樣。

## 九、跑過的檢查（都在修正之後）

- 引擎相關的 features（quest、commission、fixer、explore、activity、legend、opinion face 與 0eh，32 個檔）：1058 項全過。0eh 的 8 項在改了門的那一段之後再跑一次，全過。
- 把 `allows` 暫時改成永遠 false（修正拿掉）：0eh 的 8 項有 5 項失敗（全 67 點那一項列出每一點的「任務不放行」）；放回去全過。
- `tests/smoke` 加 `tests/shell`：83 個檔、1290 項全過。
- `npm run layers`：30 項全過。
- `npx tsc --noEmit`（engine）：`src` 與 0eh 的測試沒有錯；有錯的都是別的測試檔（0ba、0bh、0br、0bv、0by、0ce、0dc×2、0ds、0el、shell/0ds、shell/0ec、probe/commission-defeat、long/formal-full-game），這張沒碰。
- `npx vue-tsc --noEmit`（ui）：0 個錯。
- ui 的 `tests/commission`、`tests/quest`（含新的 0eh-check-reason）：6 個檔、67 項全過。
- `python3 tools/docs/check.py`：0 個問題。
- 瀏覽器：見第六節。
