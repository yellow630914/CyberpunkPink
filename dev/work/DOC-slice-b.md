# DOC-slice-b：切片 B 匯入卡住的設計書欄位（文件代理，2026-12-05）

只改 `docs/` 與 `dev/work/`，沒動 `tools/`、`engine/`。接著上一次被中斷的改動（NIGHT_LESSONS 體位一覽的 `id` 欄、DATA 3.4 的 `addon` 部位）與 DOC-items-fill 的 ITEMS 補欄，都保留。依據：IMP-4-slice-b 第 5、7 節、M7-engine-followups-4、`engine/data/schemas/`。

## 一、做了什麼

| 題 | 做了什麼 | 在哪 |
|---|---|---|
| T5 體位 | 上一次已有 `id` 欄、部位 id 對照、解鎖技能 id。這次把解鎖技能 id 改成 DATA 3.1 範例的寫法 `nt_<分支>_<名>_<階>`（分支簡寫 `common`、`rel`、`sense`、`body`、`costume`）：`nt_common_kneel_1`、`_ride_2`、`_entwine_3`、`_sandwich_4`、`_four_5`、`nt_rel_lap_1`、`nt_rel_bind_2`、`nt_sense_69_2`、`nt_sense_wall_4`、`nt_body_lift_4`。引擎的夜課資料還沒進，這十個是新取的 | NIGHT_LESSONS「體位一覽」 |
| T4 快駭 | 16 支的 對象／需要／效果碼／各級蓋掉 上一次已補。這次補機甲的三支（駭鏈路、機甲鎖槍、機甲版推檔）：表頭改成和主表一樣，加牌子、級、RAM、行動點、追蹤、合法、價、對象、需要、效果碼；前面加小標題「機甲的快駭（3）」，讓類不被前一節的「支援」蓋掉。數字暫借同類的列。DATA 7.5 的欄位表補 `name`、`desc`、`brand`、`grades`、`target`、`needs`、`do`、`legal`、`price`，範例換成 `cs_loop_camera` 的真實寫法 | ITEMS 11.9；DATA 7.5 |
| T9 載具 | 14.3 上表加三列二手車：`vh_yozakura_used`（I、座位 2、後車廂 2、掩體 30、12 分鐘、6,750）、`vh_howl_used`（1、35、12、4,500）、`vh_mule_used`（16、55、22、16,200）；算法照 14.3：級 1、價 ＝ II 級 × 0.6 捨入 10、一趟 +2、掩體 −5，數字和引擎資料一致。新加「改裝一覽」表（四種，id `vm_*`）與「車店」表（三家）。`vh_mule` 座位「2＋車斗 4」改成 2，車斗 4 人寫進特性（不算座位） | ITEMS 14.3 |
| T7 | `mw_shotgun_cannon` 傷害改「5d6 物理（距離 1～2）／3d6 物理（3 以上）」，和同表霰彈槍一樣物理 | ITEMS 14.4 |
| T10 | 管理動作欄在 11.5（拖把在這一節，不是 11.4）：8 支駭入程式加「管理動作」欄，欄值是構裝的 `admin`；陣列一級一格，順序照該列的級欄。`cs_mop` 是 `{"wipe":{"amount":[8,10,12,15]}}`（對得上引擎的 `cs_mop_1～4`）。改寫（新的管理行動）寫 `—`。DATA 7.3 補 `admin` 一列 | ITEMS 11.5；DATA 7.3 |
| 其他設計書待補 | IMP-4 第 5 節只有 T7（卡兩條引用）與二手車（卡三條引用），都已補；第 7 節的 T1～T3 由 DOC-items-fill 與引擎暫定值處理，T6 照原建議不做，T8、T11 是引擎的事（已做） | |

## 二、驗證

- `python3 tools/docs/check.py`：0 個問題。
- `cd tools/import && python3 -I items.py`：vehicle 進包 12 → **15**（三筆二手車讀到）；unresolved 10 → 7；quickhack 仍 19 筆 partial（工具還不讀對象、需要、效果碼，見 AA1）；mech_weapon 仍 1 筆 partial（見 AA5）；position 讀得到體位一覽但仍標 partial（工具還不認 id 欄，見 AA2）；vehicle_mod、vehicle_shop 在 `skipped`（工具沒有轉換器，見 AA6）。沒動 `tools/`（IMP-15 在改）。

## 三、問題（AA1 起）

| 編號 | 問題 | 選項與建議 |
|---|---|---|
| AA1 | 前因：快駭的 對象、需要、效果碼、各級蓋掉 四欄已在 ITEMS 11.9 的每一張表。後果：`items.py` 的 `do_quickhack` 還不讀，19 筆全是 partial（缺 `target`、`do`；`legal`、`price` 還當單一值）。 | 工具讀這四欄（`target`、`needs`、`do`、`by_grade`），`legal`、`price` 寫逐級陣列（欄位表已收）。交 IMP-15。 |
| AA2 | 前因：體位一覽現在有 `id`、解鎖技能 id、部位 id 對照。後果：工具 `position_partial` 還說沒有 id；夜課技能的表沒有 id 欄，解鎖技能 id 是新取的，之後匯夜課技能時要對得上。 | (a) 工具讀 id 欄與「部位 id」那一條；夜課技能之後照 `nt_<分支>_<名>_<階>` 取 id（建議）；(b) 在 64 個技能表各加 id 欄，約 64 列。 |
| AA3 | 前因：機甲的「駭鏈路」有神經與控制兩版，施放時選。後果：DATA 7.5 寫效果 `hack.mech_link` 有 `modes`，但引擎參數表 `hack.mech_link` 只有 `amount`，所以我只寫了神經版的效果碼，控制版（不能換檔，`mech_link_jam`）沒有效果碼，只在說明。 | (a) 架構師給 `hack.mech_link` 加 `modes`（建議，DATA 已這樣寫）；(b) 拆成兩支 id（`cs_hack_link`、`cs_hack_link_ctrl`），控制版用現有的 `status`。 |
| AA4 | 前因：機甲三支快駭原本沒有牌子、級、價。後果：我借同類的列：駭鏈路借「白噪」（聖堂、RAM 5、追蹤 +4，補 I 級價 220）、鎖槍借「鎖槍」、機甲版推檔借「推檔」。另外沒寫 `mech_firewall`（預設 15）。 | (a) 先照這組，平衡時調（建議）；(b) 使用者指定牌子與價。 |
| AA5 | 前因：霰彈砲傷害欄補了傷害類型（每段都寫）。後果：`do_mech_weapon` 的句型只認「N d6（距離 a～b）／M d6（c 以上）」不帶類型，現在讀不到 dice 與 type，這一筆仍 partial，`mf_paladin_3、4` 的出廠武裝引用仍會報。構裝「懺悔」（11.2）是同樣句型但神經類，沒改。 | 工具的句型加可選的傷害類型字（每段一個，沒寫的取前一段）。建議。若要避開，可把傷害欄改成「5d6／3d6」、類型另開一欄，但會動全表。 |
| AA6 | 前因：14.3 現在有改裝一覽與車店兩張表（欄名我自訂）。後果：`vehicle_mod`、`vehicle_shop` 還沒有轉換器，兩張表被列在 `skipped`；`vehicle_shop.sells` 是多個 id 串在一格。 | 工具加兩個轉換器（改裝：一趟乘數、後車廂、掩體、限定的類；車店：`sells`、`mods` 用頓號分開的 id）。交 IMP-15。欄名不合再告訴我改。 |
| AA7 | 前因：11.5 的管理動作欄。後果：(1) 陣列是「一級一格，照該列級欄」，和引擎直接讀陣列的規則（第一格是 I 級）不同，所以轉成每一級一筆、取單一值才對；工具要這樣展開。(2) 斷路「持續到敵人的下一回合結束」我寫成 `turns` 2（引擎預設 1 是這一回合），是猜的。 | (1) 工具照這個語意展開（建議）。(2) 使用者看 `turns` 2 對不對；不對改成 1。 |
| AA8 | 前因：IMP-4 3.4 指出 `mf_sword_3` 引擎有 `desc`、`repair_coef`、`traits: ["spirit"]`，設計書 14.2 表沒有這幾欄。後果：轉出的跟引擎不同（沒寫的欄；I3 引擎資料不動）。 | (a) 14.2 加「說明」欄，`repair_coef` 與 `traits` 不加（引擎有預設，建議）；(b) 全加；(c) 不動，以引擎為準。 |
| AA9 | 前因：兩個牌子名（SKIN 的「公司配發」、機甲 `mf_old_seven` 的「孤星連」）不在牌子表。後果：這兩筆 `brand` 不寫（選填），沒擋進包。 | (a) 不是真牌子，照舊不寫（建議）；(b) 加進 1.2 牌子表。 |
| AA10 | 前因：騾子座位「2＋車斗 4」。後果：我寫成 2（引擎也是 2，座位只顯示），車斗 4 人在特性。 | (a) 照這樣（建議）；(b) 寫成 6。 |
