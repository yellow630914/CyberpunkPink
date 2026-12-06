# M7-small-12：任務點的成人場景「一條路徑上最多一個」（cpp-architect 自己做）

- 交給：cpp-architect（小單，設計與實作一起）
- 目標：載入檢查從「任務點與選項合計一個」改成「一條路徑上最多一個」，讓 BOND_QUESTS「每個選項各帶一種場景」的寫法進得了包。
- 規格出處：dev/work/IMP-38.md Q-A 與總指揮審定（2026-12-06）；DATA 14.4（`adult_scene` 那一列、`choice` 的欄位）、14.12；dev/adr/0021（任務線的執行器）。
- 可以改的路徑：engine/src/features/quest/（check.ts、run.ts 的註解）、engine/data/schemas/quest.json（`adultScene` 的說明）、engine/tests/features/、docs/systems/DATA.md、dev/。
- 不可以做的事：不碰 ui/、tools/；不 commit、不 stash；只用 Write／Edit 改檔。
- 決定：dev/adr/0067。不變式 2666、2667（dev/invariants.md「M7-small-12」）；第 953 條改成指到 2666。

## 規則

一條路徑＝一次結算：任務點本身，加上選中的那一個選項。結果、`extra`、`on_expire` 都不能寫 `adult_scene`，所以一次結算只有這兩個來源。

| 寫法 | 載入 | 執行 |
|---|---|---|
| 任務點沒帶；選項各帶一個（2～4 個全帶也行） | 收 | 只開選中的那個選項的場景；選了不帶場景的選項，一場都不開 |
| 任務點帶了；選項都不帶 | 收 | 選哪一個都開任務點的那一場 |
| 任務點帶了；某個選項又帶 | 錯誤：每個又帶的選項一條，路徑 `nodes[i].options[j].adult_scene`，訊息 `SCENE_TWICE` | — |

`SCENE_TWICE`（`check.ts` 匯出）：「任務點已經帶了成人場景，選項不能再帶（一條路徑上最多一個成人場景）」。

## 做了什麼

- **載入檢查** `engine/src/features/quest/check.ts`：拿掉「`adults` 合計 > 1」，改成「任務點帶了、選項又帶」才擋，訊息掛在那個選項上。新的常數 `SCENE_TWICE`。
- **執行端** `engine/src/features/quest/run.ts`：查過了，不用改。`settleNode` 本來就是 `opt?.raw.adult_scene ?? l.c.raw.adult_scene`：一次結算最多 `launch` 一場，選中的選項帶了就開它的，沒選的不看。戰鬥、輿論戰、委託打完回來（`onEnd`）用視窗記的 `option` 找回選中的選項，走同一個 `settleNode`。只補了註解，並加測試鎖住（不變式 2667）。
- **文件** `docs/systems/DATA.md`：
  - 14.4 `adult_scene` 那一列：「選項也可以帶，一點最多一個」改成「一條路徑上最多一個」，並寫出兩種情況。
  - 14.4 `choice` 的選項欄位：補上原本漏列的 `tags?`、`adult_scene?`、`extra?`，加註「任務點帶了，選項就不帶」。
  - 14.12 驗證表：加一列「任務點帶了 `adult_scene`，它的選項又帶」，結果是錯誤。
- **欄位表** `engine/data/schemas/quest.json`：`$defs.adultScene` 的 help 原本是「一點最多一個」，改成新規則（任務點與選項共用這一個 def）。
- **ADR** dev/adr/0067。
- **不變式**：新增 2666（載入）、2667（執行）；第 953 條的「一個任務點最多一個」改成「一條路徑上最多一個」，並指到 2666。

## 測試

新增 `engine/tests/features/M7-small-12.test.ts`，9 條，全綠：
- 2666：
  - 每個選項各帶一場照收，`load` 與整包載入都過；四個選項全帶也照收。
  - 只有任務點帶照收。
  - 任務點帶了、選項又帶：每個選項一條錯誤，路徑與訊息都對；整包載入時丟錯。
  - 舊訊息「合計」不再出現。
- 2667：
  - 選「膝上」只開膝上那一場，報告標 `adult`；選「躺平」只開躺平那一場。
  - 選不帶場景的「改天」，一場都不開，結果照給。
  - 任務點帶、選項不帶時，選哪一個都只開任務點那一場。
  - 沒有人登記 scene 時不開，結果照給。

**改掉的既有測試**（原本鎖住舊規則）：
- `engine/tests/features/M6-quest.test.ts`「標籤：……一個任務點最多一個成人場景」：
  - 標題改成「一條路徑上最多一個成人場景（M7-small-12）」。
  - 原本斷言「兩個選項各帶一場要擋」，改成照收（`toEqual([])`；`complete` 從 choice 任務點本身搬到選項 a）。
  - 新增「任務點帶了、選項又帶要擋」，比對新訊息。
- `engine/tests/features/M6-quest-check.whitebox.test.ts`「DATA 14.12 tags」：
  - 「一個任務點兩個成人場景（任務點與選項合計）」改名成「任務點帶了成人場景、選項又帶（一條路徑兩個）」，比對的訊息從 `nodes[1]：一個任務點最多一個成人場景` 換成 `nodes[1].options[0].adult_scene：任務點已經帶了成人場景，選項不能再帶`。
  - 新增一例「任務點沒帶時，每個選項各帶一個照收」。

## 驗證

- 相關測試：23 檔、901 條全綠。範圍是 M7-small-12、tests/features/M6-quest*、M6-legend、M6-fix-quest-people、M7-world-gaps、M7-gaps-feature、M7-engine-D、M7-engine-followups-3、M7-quiet-moves、boundary 的 M6-quest／M6-story-later／M6-ai-adversarial、smoke 的 m6-quest／invariants-doc、data 的 schemas／M6-data-rules、core 的 layers／M7-core-pack、probe 的 quest-trace。沒有跑全套。紅 0。
- `npx tsc --noEmit`：0 錯。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。
- `npm run check-pack -- --fill-legacy ../tools/import/out/all.pack.json`：`ok: true`，0 錯，234 個警告，和之前一樣。總包裡目前沒有任務線。
- **探針**（只讀 tools/import/out，腳本與產出放在 scratchpad 的 `s12/`）：
  - held 的 166 條線裡，「兩個以上的選項各帶一場」的有 55 個任務點、38 條線；「任務點和選項都帶」的有 0 個。
  - 把 IMP-38 列的 8 條線（bq_shiori、eliza、fengfeng、debbie、maggie、min、suzuran、dolly）包成探針包，疊在總包上跑 `check-pack --fill-legacy`：**0 錯**，8 條都收。多出的 130 個警告都是因為這幾條是單獨放進去的：旗標沒人讀或沒人寫 83 個，計數器沒人推或沒人讀 47 個。

## 下游

**IMP-44（cpp-data，轉換器）**：`tools/import/quests.py` 還會擋這些線。這張單不碰 tools/，所以沒有寫好的驗收測試；照下面改，再補一個 Python 單元測試。
- 位置：`convert_node` 裡、選項轉完之後（約第 353～355 行）：
  ```python
  n_scene = sum(1 for o in os_ if 'adult_scene' in o)
  if n_scene > 1:
      probs.append(prob('doc-vs-engine', where, f'{n_scene} 個選項各帶一個成人場景；…'))
  ```
- 改成只在任務點本身也帶、而且有選項帶的時候才記（DATA 14.4；引擎訊息 `SCENE_TWICE`）：`if 'adult_scene' in node and n_scene > 0:`。原因句改成「任務點已經帶了成人場景，選項不能再帶（一條路徑上最多一個；DATA 14.4）」，種類可以留 `doc-vs-engine`。
- 現在的轉換器只在選項上寫 `adult_scene`（第 270 行），任務點本身不寫，所以改完之後這一條實際上不會觸發。留著是防將來任務點也寫場景；那時要把這個檢查放在設定任務點的 `adult_scene` 之後。
- 驗收：
  - `tools/import/tests/` 加一條測試：兩個選項各帶 `adult_scene`、任務點不帶，不記問題；任務點也帶時記一條。
  - 重跑 `build_all.py` 之後，`quest.unresolved.json` 裡「個選項各帶一個成人場景」的原因是 0 筆。
  - 那 8 條線進 `quest.json`。
  - `check-pack --fill-legacy` 0 錯。

**介面**：不用改。任務視窗的選項本來就沒有標「會進場景」。

## 問題（交總指揮）

- 無規格矛盾。設計書成品要重建：DATA 14.4、14.12 改了。
- DECISIONS 可以記一筆：「任務點的成人場景改成一條路徑上最多一個（IMP-38 Q-A → M7-small-12，ADR 0067）」。

## 總指揮審定（2026-12-06）

- 收下。一條路徑＝任務點加上選中的選項，最多一個成人場景；任務點帶了，選項就不能再帶（SCENE_TWICE）。ADR 0067，不變式 2666、2667。
- 下游 quests.py 的檢查交給 IMP-44 改（已轉告）。
