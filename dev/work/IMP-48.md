# IMP-48　BOND「解鎖的日子」表轉進 npc_life（IMP-38 的 Q-F）

出處：docs/content/BOND_QUESTS.md 各線的「**解鎖的日子**」小節（1.5 節的寫法說明）；docs/systems/NPC_SYSTEM.md 9.2 節；engine/data/schemas/npc_life.json。

## 做了什麼

- 新增 `tools/import/bond_life.py`：讀每一線的「解鎖的日子」表（表頭「| 列 | 對象 | 條件 | 機率 | 結果 |」），轉成 npc_life 的列，接在 `out/npc_life.json` 現有列（nl_poached、nl_relation）後面，出處寫進 `npc_life.src.json`（doc、節標題＋「解鎖的日子」、表列行號）。可重跑（先清掉舊的 nl_bq_ 再加）。
- `tools/import/build_all.py` 的 STEPS 加一步 `('bond_life.py', [])`，放在 `legacy_copy.py --picks` 之後（要在 quests.py 與 legacy_copy.py 之後）。輸出路徑沒動。
- 新增 `tools/import/tests/test_imp48.py`（18 項）。
- 沒改 quests.py、QUESTS.md、BOND_QUESTS.md（表格寫法一致，轉換器全部讀得懂，不需要改文件）、engine/、ui/。

## 轉換規則（照表原樣，不改數值）

| 欄 | 轉成 |
|---|---|
| 列：`nl_bq_<名字>_<事>` 中文名（`tendency:X`、`cooldown_days` N） | `id`、`name`（中文名，schema 必填）、`tags`、`cooldown_days` |
| 對象 | `who`：用 out/quest.json 裡 `bq_<名字>` 的 `start.npc`（全名 id，例：小麥 -> npc_xiaomai） |
| 條件 | `requires: { flags: [...] }`（結局旗標或 `bq_<名字>_life_on`；寫「且」的兩個旗標都要） |
| 機率 | `p`（20% -> 0.2） |
| 結果 | `result.news`（近況）；`result.feed`（貼文，一則）；「不發貼文」不寫 feed |

貼文發文人：和對象同名 -> 那位 NPC（party）；名冊上別的 NPC（例：夢露）-> 她（party）；其他（路人、村民、同事）-> `passerby`（witness）；沒有「X發」的描述句整句當 witness 的文字。「發一張…，配「…」」寫成「文字〔影像：…〕」（NPC_SYSTEM 9.2 的範例寫法）。`audience: { knows: amber }` 換成 `{ knows: npc_amber }`。全部不標 `intimate`，結果只有 news 與 feed（不設旗標、不推進任務）。

## 件數

- 表 41 張（41 位 NPC），每位 3 列，共 **123 列**。
- out/npc_life.json：2 -> **125**。總包 `npc_life` 125（內建六列由引擎加，`lifeRowsOf` 回 131）。
- feed：57 則（34 則 NPC 自己或夢露、23 則 passerby），66 列沒有貼文。
- 讀不懂 0、沒過欄位表 0、條件旗標沒有任何任務設的 0。

## 驗收

- `python3 tools/import/build_all.py`：全部 ok，npc_life 125。
- `cd engine && npm run check-pack -- packs/base/pack.json`：**2 個錯，不是這張單的**：`quest/rg_mommy`、`quest/rg_bigsis` 的 `start.rogue` 查不到流竄 AI（總包 quest 已是 144 筆，比我開工時多，是 IMP-47 還在改的內容）。npc_life 的警告與錯誤 0。
- 用總包開一局（scratchpad 的 verify-imp48.ts，用 run-verify.mjs 跑；為了不被事件擋住，那一局拿掉 event、quest 兩種）：`lifeRowsOf` 131 列，其中 nl_bq_ 123；小麥加到名冊、盯著，連推 120 天：沒立旗標時小麥線的近況 0 則；立 `bq_mugi_life_on` 與 `bq_mugi_end_sky` 後出 `nl_bq_mugi_roof` 的近況，而 end_closed 專屬的 `nl_bq_mugi_window` 沒出。
- `test_imp48`：18 項全綠。
- `python3 tools/docs/check.py`：0 個問題。
- 其他 tools/import 測試：705 項中，我跑的那次只有 `test_imp39.test_identical_to_engine_data` 紅（origin 多了 `residence`，是 M7-small-16 的欄位，不是這張單）。IMP-47 進行中，別的測試（npc 筆數 126/127、NPCS 行號）會隨它的修改時紅時綠，由 IMP-47 修。

## 要總指揮決定的

1. **地點沒轉。** 工單說用 q_place 把地點對到街區或設施，但「解鎖的日子」表沒有地點欄，npc_life 也沒有 `where` 欄；近況與貼文裡的地名只是散文（例：「四號塔的小房間」「水塔頂」），所以照原句保留。選項：(1) 維持（建議）；(2) 要的話之後補引擎欄位。
2. **兩個貼文寫法近似轉寫。** `nl_bq_penny_redlight`（「留言區有人問「…」，潘妮回「…」」）與 `nl_bq_shiori_mic`（「路人留言「…」」）兩人對話式的描述，整句當 passerby 的文字，沒有拆成兩個發文人。建議收下；要拆需改文件寫法。
3. **對象欄用簡稱。** 千早、薇薇安、伊萊莎、黛比的「對象」欄寫簡稱，NPC 名是全名（白鷺千早等）；轉換器以任務的 NPC 為準，記在 `out/npc_life.unresolved.json` 的 `notes`（12 列），不影響結果。
4. 描述式貼文（passerby）的文字沒有句號（文件原樣），收下；潤色交後續。

## 總指揮審定（2026-12-06）

- 收下。BOND 的「解鎖的日子」轉成 123 列，npc_life 現在有 125 筆。實測時，條件成立的列會出現，不成立的不會出現。
- Q1：維持現狀。地點留在散文裡，算近似。
- Q2：接受近似的轉寫。
- Q3、Q4：接受。
- check-pack 的 2 個錯（rg_mommy、rg_bigsis 的 start.rogue）由 IMP-47／DOC-Q5 收尾；test_imp39 的紅燈由 M7-small-16 修。
