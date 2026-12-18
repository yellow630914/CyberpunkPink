# 0kq-XA2：裝備餘項用現有效果補上

- 來源：`dev/work/0kq-A.md`、`dev/work/0kq-XA.md`；使用者 2026-12-18「照建議補上」（`docs/log/DECISIONS.md` 2026-12-18）。做的人：cpp-lead 派的子代理。不提交；沒有改 `ui/src/stores/engine.ts`、引擎的 TypeScript 程式。
- 最高準則：不因審核處理玩家匯入的東西；這張沒有碰任何匯入處理。
- 做法：只用引擎已經讀的鍵與狀態，不開新機制。

## 一、做了什麼

| 項目 | 做法（實際鍵與數值） | 改在哪 |
|---|---|---|
| 濾心-200／300 | 設計圖 `effects` 加 `{stat: addiction_gain, amount: -1}`（每一劑 `max(1, per_dose − 1)`，features/drugs/dose.ts 讀）；說明改成「每吃一劑藥，成癮的增加少 1 點，至少還是 1 點」 | `tools/import/cyber_extra.py`、`ITEMS.md` 3.1／3.6 |
| 喉當 | 飾品 `effects: [{mod: crit_margin_against, amount: 2, tags: [melee]}]`（問的是被打的人；近戰的一擊帶 `melee`，正的是更難被打出要害）；說明同步 | `tools/import/accessories.py`、`ITEMS.md` 7.2 |
| 藏刃 | 飾品 `effects: [{battle_status: free_draw_once}]`（開打時掛上；下一次換武器不花行動點，換過就結束） | 同上 |
| 急救帶 | 飾品 `effects: [{battle_status: free_item_once}]`（下一次用道具不花行動點，用過就結束） | 同上 |
| 白手套裝甲女僕服（女僕長、總管） | 設計圖 `effects: [{stat: scan_block, amount: 1, label: 裝甲制服}]`；說明改成「穿著時，掃描掃不到身上最小的一把小型武器」。緋櫻的原本就沒寫掃描，沒動 | `tools/import/armor_extra.py`、`ITEMS.md` 3.3／3.6 |
| 機甲骨架 | 新檔 `tools/import/mech_traits.py`：每個系列的 `traits`、`links`、`desc`，由 `items.py` 的 `do_mech_frame` 讀；出處進 `mech_frame.src.json` 的 `traits_basis`；刪掉的句子進 `mech_frame.unresolved.json`（class engine-gap） | `mech_traits.py`、`items.py` |
| 零件說明的死鍵 | 物品說明裡「電量 +N」兩處（濾毒半罩、長途防砂斗篷）刪掉 | `ITEMS.md` 3.x 服裝表 |
| 投擲物骰數 | 祝融、EG-1、一綑炸藥共 9 件的說明改成實際擲的骰數（表上 −1，最少 1 顆）：祝融與 EG-1 I／II 1d6、III 2d6；祝融 IV 3d6；EG-1 IV 2d6；炸藥 2d6。資料的 `dice` 沒動 | `ITEMS.md` 3.28 表、`consumables.py` 的缺口說明 |

## 二、新不變式（4027～4033）

不寫進 `dev/invariants.md`；總指揮統一編號。

1. （不變式 4027）**裝上濾心之後，衍生數值 `addiction_gain` 是 −1（沒裝是 0）；每一劑的成癮是 `max(1, per_dose − 1)`**。測試：`engine/tests/features/0kq-XA2-gear.test.ts`「濾心」；`tools/import/tests/test_0kq_xa2.py`。
2. （不變式 4028）**戴著喉當時，近戰的一擊對自己的 `crit_margin_against` 合計 +2，其他類型的一擊不加；沒戴是 0**。測試：同上「喉當」。
3. （不變式 4029）**戴著藏刃（急救帶）時，戰鬥一開始單位就有 `free_draw_once`（`free_item_once`）；急救帶第一次用道具不花行動點、狀態用掉就沒了，第二次照常花 1 點**。測試：同上「藏刃、急救帶」。
4. （不變式 4030）**穿著白手套裝甲女僕服（女僕長、總管）時，衍生數值 `scan_block` 是 1；緋櫻的沒有 `effects`**。測試：同上「白手套裝甲女僕服」。
5. （不變式 4031）**每一筆機甲骨架都有完整句的 `desc`；`traits` 照 `mech_traits.SERIES`（鵲橋 `links` 1）；全包只有鵲橋兩級有 `links`**。測試：同上「機甲骨架」；`test_0kq_xa2.py`。
6. （不變式 4032）**物品說明裡沒有「電量」的句子**。測試：同上「零件的死鍵說明」；`test_0kq_xa2.py`。
7. （不變式 4033）**祝融、EG-1、一綑炸藥 9 件的說明骰數等於實際擲的骰數（資料 `dice` 加傷害類型的 −1，最少 1）**。測試：同上「熱能與電磁投擲物」。

## 三、做不到或沒做的（交回說明）

- 白手套裝甲女僕服：原句「裝蛛絲織物・花、白百合・女僕長、陶瓷夾層・女僕長以上時，全身過得了強度 2 的掃描」有零件條件，被動效果沒有「裝了某幾種零件」的條件，所以近似成**無條件**的防掃描 1（掃描漏掉最小的一把小型武器）；「全身過掃描」寫不出。零件陶瓷夾層的 `stats.scan_block` 對穿的人沒有被動（`PART_STAT_KEYS` 沒接；只有拿在攜帶格的武器零件與義體零件看它）。
- 機甲骨架說明只寫引擎做得到的；刪掉的句子（M-40 戰時零件、女武神風格照算與同步加成與登記機師鎖、戰姬機殘響與己方開場深檔、御劍資料回傳、聖騎士「不經過橋」、鵲橋放無人機、痛甲觀看數、試作零號燒零件、老七與雛的獨特句）列在 `mech_traits.DROPPED`。
- 規格「特性」欄寫了而引擎也讀、工單八個之外的招牌：`overspec`（拼裝機、試作零號）、`twin_seat`（雛）、鵲橋的 `links` 1，一起補了；要退回的話刪 `mech_traits.SERIES` 對應項即可。
- 零件的死鍵（`charge`、`output`、非甲板的 `firewall`／`ram_max`／`ram_regen`、trait `self_heal`／`data_return`／`quirk`）：零件在正式包沒有 `desc`，玩家看得到的說明句只有上面兩處「電量」；資料上的鍵**沒有刪**：零件詳情與組裝畫面用 `names.ts` 的名字列 stats（電量、出力、防火牆），甲板與晶片也讀 `firewall`／`ram_max`，刪了會讓畫面少列且不確定測試與畫面讀不讀，依「不確定就留」保留。
- 長途防砂斗篷的「沙塵、強光、高溫不扣」、緋櫻裝甲女僕服的「原廠全套時授權鎖也是全套的」仍留在說明裡，不是這張的範圍（0kq-XA 已列為近似或刪句的項目，這兩句沒有標記）。
