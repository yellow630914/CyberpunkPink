# IMP-42：暫定世界有、總包沒有的內容補進總包

> 資料代理，2026-12-06。依 dev/work/AUDIT-legacy-ids.md 與總指揮審定。不改 engine/src、ui/。

## 做了什麼與件數
| 項 | 做法 | 件數 |
|---|---|---|
| 流竄 AI 殼 | 新增 `tools/import/npc_shells.py`：讀 DATA 1.1 節「流竄 AI」表（`npc_hearthside` 到 `npc_endless`），寫 `id`、`name`、`rogue_ai: true`、`product`；不寫 age（暫定資料也沒有）；補進 out/npc.json，已有的 id 不動 | 42（含 `npc_encore`、`npc_endless`） |
| `npc_crow`、`npc_shirayuri` | 同一支，讀 DATA 1.1 節具名 NPC 表（來源 QUESTS）：id、name、note（表的說明，和暫定資料一樣） | 2 |
| `nt_colony_stall` | `events.py`：觸發點那一行括號寫「範圍 rogue_ai」時採用該範圍（原本照大節「子網與內海」，沒有 colony_stall 觸發點）；另「開場：同 `nt_deep_trader`」照被指那件的開場文字。結果 `triggers: [colony_stall]`、scope `rogue_ai`，其他 729 件未變 | 1 |
| 只補指定 id | `legacy_copy.py --picks`（`PICKS` 表）：從 engine/data 原樣挑缺的，接在現有 out/<種類>.json 後面，已有的不動，可重跑 | `ev_bw_*` 36、`ev_shop_*` 5、`en_ev_*` 12、`df_generic` 1 |
| build_all、count_all | STEPS 加 `npc_shells.py`（world_people 之後）、`legacy_copy.py --picks`（最後）；count_all 結尾印 picks 補了幾筆 | |
| 測試 | `tests/test_imp42.py`；`test_world.py` 的 npc 件數與 `kind` 取值跟著改（見問題 3） | |

總包：53 種、4611 筆（IMP-39 後 4511）。npc 80 → 125、event 729 → 771、enemy 234 → 246、defeat_event 64 → 65。

## 標暫定
`ev_bw_*`、`ev_shop_*`、`en_ev_*`、`df_generic`：src 的 section 都寫「（暫定）」，doc 是 engine/data 來源 JSON；出處節：CHARACTER 1.4、DATA 8（第 43 張）、DOWNTIME 7.11、EVENTS 4.6、ENEMY_ROSTER「永晝園的住客」、DATA 6.2、ENEMIES 6。殼角色與 crow、shirayuri 來源是 DATA 1.1，不是暫定。

## 不搬
`map_chute`（以總包 `map_ar_chute` 為準）、`lore_demo_*` 6。

## 驗收
- check-pack（不加 `--fill-legacy`）0 錯、警告 234（和之前相同）。
- 比對：AUDIT 清單（missing.json 實際 106 筆，AUDIT 寫 105）除不搬的 7 筆，全部在總包。
- unittest 591 全綠；docs check 0 個問題。
- `en_ev_*` 12 個的 `fragment.source`：11 個指到 `npc_*` 且都在包裡；`en_ev_concierge`（原點首領）source 本來就是 null。
- 長冒煙 real-pack-smoke：1 檔 4 測試全過，無非預期例外（157 秒）。

## 問題
1. AUDIT 說 npc 殼 41 個，實際表是 42 列含 `npc_encore`；AUDIT 的 41 個名單漏了 encore，已一併補。
2. `nt_colony_stall` 的「坐下來談」設計書寫「目前沒有效果」，照轉成空 outcomes；選項檢定、旗標沿用 `deep:knows_price`（不含自稱）。`nt_deep_trader` 本身仍因 `deep:knows_price_<自稱>` 條件讀不懂而放著（不在本單）。
3. 切片 C 的包（slice-c.pack.json）在 quests.py 補 `npc_xiaochu` 之前合成，所以 npc 比 out/npc.json 少 1，test_world 兩處對應調整。殼角色沒有 `kind`，test_world 改用 `.get('kind')`。
4. 重跑 world_people 會把 npc.json 蓋掉，所以 npc_shells 必須排在它之後（STEPS 已排）。

## 總指揮審定（2026-12-06）

- 收下。42 個殼角色、npc_crow、npc_shirayuri、nt_colony_stall，以及用 --picks 補的 54 筆。總包 53 種、4611 筆；不加 --fill-legacy，check-pack 0 錯。
- `nt_deep_trader` 的條件 `deep:knows_price_<自稱>` 還讀不懂，留著，等任務那一輪收尾時一起處理，列進總表。
