# ENEMY-NET-1：網內程式的 `constructs` 警告（處理 M7-engine-G 的 GG-12）

日期 2026-12-05。結論：**沒有改任何檔案**。這 10 個程式設計書明寫不攻擊、沒有武器，補 `constructs` 會讓引擎的資料檢查報錯，所以照派工單的第二條路處理：不改引擎，列成問題給總指揮。

## 1. 查到的

- 警告的來源：`engine/src/features/enemies/kinds.ts` 的 `netEnemyWarnings`（約 262～283 行）。條件：`kind` 是 lace 或 program、`color` 不是 `white`、沒有 `constructs`。只有白蕾絲被排除，沒有看 `mode`。
- `constructs` 格式：`{ id, class, name?, type?, ram?, range?, traits?, marks? }`（DATA 6.2 節、`engine/data/schemas/enemy.json`）。引擎在 `kinds.ts` 約 621 行規定：**`mode` 是 `none`（不攻擊）的不能寫 `weapons` 或 `constructs`**（只用招牌行動）。DATA 6.2 也寫了同一句（`mode` 欄）。
- 這 10 筆：`en_hz_prog_bell`、`en_sb_prog_radar`、`en_kl_prog_talisman`、`en_kd_prog_cam`、`en_ed_prog_seal`、`en_bs_prog_bell`、`en_orihime_prog_qc`、`en_netvigil_prog_seal`、`en_sweetheart_prog_frosting`、`en_prog_mirror`。
- 設計書（`docs/content/ENEMY_ROSTER.md` 各筆的小節）10 筆全部：打法「不攻擊」、「武器：沒有。」、掉落沒有或只有解剖獎勵、戰敗 `"inherit"`（跟著主人）。它們只用招牌行動（標記、擋下、加黑、糖霜等）。轉換器輸出（`tools/import/out/enemy.json`）也一致：`mode: none`、沒有 `constructs`。
- ENEMIES 第 9 節（約 430、442 行）只把「不攻擊」寫給白蕾絲當例子，沒有把「程式類都不打人」寫成規則；但 ENEMIES 第 2 節的 `mode: none` 說明（「白蕾絲那一類，只用招牌行動」）就是這種寫法。

## 2. 判斷

設計書沒有寫出它們會造出或攻擊的東西，所以轉換器沒有可轉寫的 `constructs`；憑空補（或把 `mode` 改成 neural）就是猜值，也違反設計書。「程式類本來就不打人」成立，至少這 10 筆成立。

## 3. 問題（給總指揮）

### Q1　`netEnemyWarnings` 應該略過 `mode: none` 的網內單位

- **前因後果**：警告的目的是提醒「沒有武器構裝、戰鬥拖成磨血」。`mode: none` 的單位本來就不參與傷害，戰鬥靠打倒其他人或它的招牌行動結束；而且資料檢查對它們寫 `constructs` 會報錯。所以這 10 個警告是誤報，同一個檢查與另一個檢查互相矛盾，資料這邊怎麼寫都消不掉。
- **選項**：
  - (a) 引擎小改：`netEnemyWarnings` 在 `e.color === 'white'` 旁多一個條件 `enemyMode(e) === 'none'`（同函式庫已有 `enemyMode`）也略過。一行，加一條測試。
  - (b) 設計書改：給這 10 筆寫一把構裝，並把 `mode` 改掉。不建議：違反「不改數值、不補沒寫的東西」，而且程式的設計意義（支援型、跟著主人）會變。
  - (c) 不處理，把這 10 條當已知警告。
- **建議**：(a)。這是檢查邏輯的誤報，不是內容缺口；改動極小，屬於 engine 小單（不在這張單範圍，我沒有碰 engine/）。做完之後 10 個警告消失，不用動敵人資料。

## 4. 做了什麼與驗證

- 沒有改轉換器、dict、設計書或引擎。沒有 commit 或 stash。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- 轉換器測試與 check-pack：沒有改動，不會產生新紅燈或新警告，所以沒有另外重跑。補充：目前 `out/slice-ab-lore.pack.json` 的 check-pack 還是 21 個錯（`transit_line` 引用不存在的 block，別批的），載入階段的錯擋住後面的警告檢查，現在看不到這 10 條警告；要等載入錯誤歸零才會出現（與 M7-engine-G 第 132 行的描述一致）。
- 我沒有實際跑出那 10 條警告，是從 `kinds.ts` 的條件與 `out/enemy.json` 對照推得；對得上的筆數剛好是 10（kind 是 program、無 color、無 constructs）。

## 總指揮審定（2026-12-05）

- 10 個網內程式設計書寫「不攻擊」「武器：沒有」，不補 `constructs`。
- Q1：(a)。總指揮直接改了 `engine/src/features/enemies/kinds.ts` 的 `netEnemyWarnings`，加上打法 `none` 也略過，並補測試 `engine/tests/features/ENEMY-NET-1.test.ts`（2 項過）。
- slice-ab-lore 包的 `transit_line` 引用錯誤留給切片 C（區塊、地區、交通）。
