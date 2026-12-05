# DATA-3 接 M7-skill-mech-a：轉換器、夜課三列、設計書改寫（cpp-data）

- 出處：dev/work/M7-skill-mech-a.md 第 6～8 節與總指揮審定；dev/adr/0058；dev/project.md（收束、用近似代替刪除、技能保留機制）
- 狀態：第 7、8 節做完；**第 6 節的 27 列沒做**（原因與選項見「問題」DT1）

## 做了什麼

### 轉換器（tools/import/night_skills.py、dict/night_skill_scenes.json）
- 延伸三列從 `outside_gaps` 搬到 `outside`，cells 讀延伸表份量欄開頭的數字（T9）：
  - 牽著走（nt_rel_leash_3）：cap 2、active、cells 2、`use { ap 2, per_fight 1 }`、`meat { target enemy, range [1,1], needs { overloaded battle }, do [subdue +4] }`。
  - 咬牙忍住（nt_grit）：cap 3、reaction、cells 3.5、`net { trigger { on checked, who self, if persuade }, react { dc 6 } }`。只寫戰鬥內的勸降；蠱惑那半在 dict 的 `gap` 欄，轉換器記一條 `engine-gap`（不 hold，MA7）。
  - 開震動（nt_vibe）：cap 2、reaction、cells 2、`net { trigger { on damaged, who self, type pleasure }, react { damage -8 } }`；舊的「標籤對不上」原因刪掉。
- `outside` 的接法抽成 `attach_outside()`，連接技能（牽著走）也能接 outside（原本只有非連接的分支會接）。
- 看對象寫 `scene.needs`（dict `link_extras`，covers 蓋掉原句）：借過一下 `any[scene_vs_favorite not_me, scene_vs_contracted]`；抱緊 `any[look build 豐滿, scene_vs_look build 豐滿]`；蹭蹭 `any[beast, scene_vs_beast]`。冰涼的手照舊是部位，記 residual。
- 學習條件（`_atom`）：「背包裡另外帶著一件服裝」→ `has_outfit min 2`（MA10，原本是 no-key）；「（身上帶著）X風格的服裝」→ `has_outfit style X`。變身 → `any[has_item magical_girl, has_outfit magical_girl]`。
- dict 的 `_meta.sources` 補了兩條出處（`outside_mech_a`、`needs`），每筆 outside 的 `src` 寫了文件與節。

### 測試
- 新增 tools/import/tests/test_m7_skill_mech_a.py（第 7 節全文，4 條）。
- 改了 test_night_skills.py 裡跟著動的斷言（延伸的 outside 清單、gap 數 9 → 7、link_extras 11 → 13、requires 42 → 43、no-key 1 → 0、換成你喜歡的的 requires、看對象不再是 residual）。
- engine/tests/pending/M7-skill-mech-a-import.test.ts 11 條全綠，已 `git mv` 到 engine/tests/features/M7-skill-mech-a-import.test.ts（工單第 7 節寫 tests/data/，依這張單的指示放 features/；兩處深度相同，檔不用改）。

### 件數
- night_skill 64 筆（不變）；outside 1 → 4 筆；`scene.needs` 0 → 3 筆；requires 42 → 43；unresolved 28 → 22 條（hold 0）。engine-gap 延伸剩 7 條：抱進懷裡、對著鏡頭笑、整夜開麥、只看這裡、今晚的客人、要看好喔，加上咬牙忍住的蠱惑那半。
- 沒動 build_all.py、rogue_ai、lore、commission_events.py、job。

## 設計書改寫紀錄（出處｜原本｜改成什麼｜為什麼）

| 出處 | 原本 | 改成什麼 | 為什麼 |
|---|---|---|---|
| NIGHT_LESSONS 補充規則 6（約 374 行） | 「現在**沒有**對應前三個的種類：缺……四種，轉換器先不寫 `needs`（只記 residual），等引擎補了再寫」 | 「四種場景條件已經有了：`scene_vs_favorite`、`scene_vs_contracted`、`scene_vs_look`、`scene_vs_beast`……借過一下、抱緊、蹭蹭由轉換器寫成 `needs`（冰涼的手是部位，照舊）」 | 第 8 節；引擎已補（ADR 0058 NL1-3） |
| NIGHT_LESSONS 扮相 3 階 變身的學習條件（約 310 行） | 「身上帶著一件帶 `magical_girl` 標籤的道具（閃亮亮）」 | 「身上帶著一件帶 `magical_girl` 標籤的道具（閃亮亮），或魔法少女風格的服裝」 | 第 8 節、NL1-6 (b)。句子順序照轉換器驗收（has_item 在前、has_outfit 在後），意思和指示的「魔法少女風格的服裝，或帶標籤的道具」一樣 |
| NIGHT_LESSONS 換成你喜歡的的學習條件 | 「背包裡另外帶著一件服裝」 | 不改（照舊） | 第 8 節；轉換器讀成 `has_outfit min 2`（MA10） |
| ENEMIES 第 9 節粉蕾絲列（431 行；工單寫「4.5 節」，實際在第 9 節「蕾絲與網內的敵人」，4.5 是首領的規則） | 「**勸降**：定力對 DC（10 ＋ 階 × 2），失敗同步檔被拉回淺檔並失去 2 點行動點」 | 「**勸降**：粉蕾絲對你擲定力（DC 10 ＋ 階 × 2；你的抵抗加在 DC 上），過了，同步檔被拉回淺檔並失去 2 點行動點」 | MA6 (a)：方向改成粉蕾絲擲，讓我很清醒、咬牙忍住的 `resist`／`react.dc` 生效；數字沒動 |
| SKILL_TREES 灌流（493 行）內海欄 | 「命中時那個節點被干擾一回合。」 | 後面補「（引擎的寫法：那一格的遮蔽降 2 級，持續一輪）」 | MA1 (a)，數字留平衡 |
| SKILL_TREES 改寫地形（268 行）內海欄 | 「或斷路持續到對方的下一回合結束。」 | 後面補「（引擎的寫法：照輪數，持續到下一輪結束）」 | MA2 (a)，近似說明 |
| SKILL_TREES 合唱（573 行；K18） | 「開著時，同步中的隊友互相協力不需要相同的基本功，協力的加值從 +2 變成 +3。深檔以上，同步中的隊友打同一個敵人時，從第二個人起傷害骰多半顆（無條件進位成 1 點）。」 | 「開著時，同步中的隊友打同一個敵人時，從第二個人起傷害 +1。」 | MA4 (b)：引擎沒有協力；原本深檔那句「半顆骰進位成 1 點」就是 +1，整句併成一句，不分檔 |

## 驗證
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：547 條全過（開工時有 2 條紅，test_imp26b 的 trailing_period 與 test_ev_26a 的 Bn11，疑似 IMP-33 進行中；後來自己轉綠）。
- `npx vitest run --config vitest.pending.config.ts M7-skill-mech-a`（搬之前）與 `npx vitest run tests/features/M7-skill-mech-a-import.test.ts`（搬之後）：11 條全過，含 scene.needs／學習條件的條件登記格式檢查、check-pack 0 錯 0 警告。
- `npm run check-pack -- @base`：0 錯 0 警告；`--fill-legacy tools/import/out/night-skill.pack.json`：0 錯 0 警告。
- `python3 tools/docs/check.py`：63 個檔，0 個問題。

## 問題

### DT1 第 6 節的 27 列沒做：資料不是轉換器產出的
- 事實：八棵樹的技能（engine/data/rules/abilities.json，216 筆）是 M7-skill-net-data 手工搬進去的，沒有轉換器寫它；`ui/scripts/build-content.mjs` 只給介面讀文字。而且 tests/data/M7-skill-net-data 要求正式資料和 engine/tests/fixtures/skills/*.ts「一字不差」。要改 27 列得動 engine/data（abilities.json、schemas/battle_status.json 的狀態）、engine/tests/fixtures、tests/data 新斷言，與這張單「除了 git mv 不碰 engine/」衝突。第 6 節原本寫的可改路徑正是這些。
- 選項：(a) 另派一張 cpp-data 單，照第 6 節原樣做（改 abilities.json、夾具、加每技能一條斷言），解除 engine/ 限制；(b) 這張單放寬，讓我直接改 engine/data 與 engine/tests/{fixtures,data}；(c) 做轉換器，從 SKILL_TREES 抽技能產出 abilities.json（大工程，違反「收束」）。
- 建議：(a) 或 (b)，擇一；(c) 不建議。27 列的鍵與對應表已在第 6 節寫好，是機械工作。

### DT2 變身學習條件的句子順序
- 指示寫「魔法少女風格的服裝，或帶標籤的道具」，但第 7 節的兩份驗收測試都鎖 `has_item` 在前、`has_outfit` 在後。
- 選項：(a) 設計書照驗收的順序（現在的做法）；(b) 設計書照指示的順序，改兩份測試。建議 (a)，意思相同。

### DT3 工單寫的章節對不上
- 「ENEMIES 4.5」實際是第 9 節（粉蕾絲列在 431 行）。已改對的位置，沒有別的影響。

### DT4 pending 測試搬去哪
- 第 7 節寫 tests/data/，這張單的指示寫 tests/features/。照指示放 features/。無需決定。

## 總指揮審定（2026-12-05）

- 第 2、3 項收下：夜課的 outside 1 → 4，needs 0 → 3，unresolved 28 → 22；設計書改了七處。DT2、DT4 的偏離收下。
- DT1：(b)，放寬限制，由同一張單直接改 `engine/data/rules/abilities.json`、`engine/tests/fixtures/skills/*.ts`、tests/data。
  - M7-tuning-core 的 MA17 正在改 abilities 的 `cover_temp`，同一批檔案會撞，所以等 M7-tuning-core 交還之後再做。到時由總指揮叫醒這張單接著做。
