# 0db：地圖與內容小尾巴（待修 6、7、8、15）

- 來源：dev/待修清單.md 待修 6（IMP-56）、7、8（IMP-55）、15（IMP-51）；dev/work/IMP-55.md、IMP-56.md、IMP-51.md。
- 做法：全部從源頭改（docs/content、tools/import 的字典與對照檔）。正式包 `engine/packs/base/pack.json` 與 `tools/import/out/` 沒有動，由總指揮重建；驗證用的重建在 scratchpad（`.../scratchpad/0db-out`）。
- 引擎沒有改，不碰 `ui/src/stores/engine.ts`。不變式：2914。

## 1. 待修 6：8 張委託圖補回掩體（9 格）

原因：IMP-56 為了讓入口走得到崗與目標，把擋路的掩體擺設（`o`／`O`）改成通道，每格各少一個掩體。工單寫「9 張圖」，實際是 8 張圖的 9 格：辦公樓層 3.2 那一格原本是牆（`#`→`+`），沒有掩體被拿掉，不用補。

改法：每一格在同一張圖的同一個區域另選一個不擋路的地板格改回擺設，字元沿用被拿掉的那一格（`O` 或 `o`）。選格的條件（腳本掃過每個候選）：
1. 原本是地板（`.`／`,`），不在區塊圖的牆上；
2. 不緊鄰門（`+`、`%`）、通風口、樓梯、電梯、入口、撤離點，不擋門口；
3. 把它換成牆之後，連通的格子分組不變（`%` 當通道、`%` 當牆兩種都比），沒有把任何一格關進口袋；
4. 在這個前提下取離原格最近的，同距離取 x 小的。

| 節 | 圖／張 | 補在 | 字元 | 原本拿掉的格子 |
|---|---|---|---|---|
| 11.1 | map_mansion／garden | (11,6) | `O` | (11,3) |
| 12 | map_studio／studio | (1,4) | `o` | (2,4) |
| 17.1 | map_casino／hall | (1,4) | `o` | (2,4) |
| 18 | map_shop_street／street | (3,5) | `o` | (2,7)（後巷只有一格寬，每一格都是通道，所以補在那間店的店面，緊貼原有的貨架 (4,5)） |
| 21 | map_rooftop／roof | (1,4) | `o` | (2,4) |
| 26 | map_maid_cafe／cafe | (1,4) | `o` | (2,4) |
| 26 | map_maid_cafe／cafe | (4,6) | `O` | (9,6)（廚房只剩通道，補在店面的櫃檯） |
| 28.1 | map_service_level／kitchen | (7,7) | `O` | (10,7) |
| 31.2 | map_truck_stop／diner | (8,3) | `O` | (9,3) |

只改 docs/content/COMMISSION_MAPS.md 的 9 個字元（行數不變；區塊圖不用動，格子留在原區域）。E、T、D、C、G、S、K、X 的數量沒變，第 32 節數量表不用改；遮蔽的配置仍照遭遇點表（1.3 節），擺設只是描寫。

## 2. 待修 7：櫻町劇場通 F13、排水大廳 F6 接成出口

設計依據：DISTRICTS 第 10 節「地下層在冠冕區、四十二番街、櫻町、蜂巢、舊港的底下各有數個入口，彼此相連」，第 1 節（46 行）同寫櫻町。IMP-55 已接了蜂巢、四十二番街、舊港、冠冕區四條，只剩櫻町沒有。IMP-55 當時顧慮「新增設施沒有設計書依據」；這次的做法不新增設施：

- 排水大廳：F6（(1,7)，「入口（櫻町，劇場的舊舞台機坑）」，`landmark`，沒有用途）改成 E2，座標與名字不動；F7「雨季的排水道」變 F6（區域的入口照名字找，自動跟上）；E 重編（舊港 E3、冠冕區 E4、豎井 E5）。
- 劇場通：F13 **不動**（仍在 (11,7)、編號與座標不變，仍是 `st_hizakura_hq` 的「舊舞台機坑」入口 `pit` 的 `from`，所以 `site_entries.json` 的 from 不用改、不會有新設施），只把名字從「地下層入口（劇場的舊舞台機坑）」改成「劇場的舊舞台機坑」（「地下層入口」由新的 E 接手）。新增 E4 在東牆 (12,6)（原本是牆），名字「→ 入口（地下層，排水大廳）」，通排水大廳；原本通千本通的出口 E4 變 E5。兩頭對起來：劇場通 E4 ↔ 排水大廳 E2（converter 照「對面指回這一張的 E」自動配對，千本通回劇場通的 arrive 自動變 E5）。
- 設計書同步（docs/content/LAYOUTS.md）：17.1 劇場通（標題數字、版面與區塊圖、E 表、F13 名字與說明）、41 節開頭「櫻町……沒有改」那一條改寫、41.2 排水大廳（版面、數字、E／F 表、說明）。
- `tools/import/dict/facility_names.json`：F13 的新名字（`landmark`／`override`）取代舊名，已經沒有用的「入口（櫻町，…）」兩列移除。
- LAYOUTS.md 因此多 3 行（17.1 的 E 表多 1 行、F13 說明段 2 行；41.2 的 F／E 表一增一減）。`tools/import/dict/site_entries.json` 的 54 個 `src.line` 裡 37 個跟著位移，已用 diff 對照表一次對回（只是出處行號，不影響內容）。

## 3. 待修 8：泵站閘門定名

決定：維持「舊泵站的閘門」，從暫定改為定稿。依據：SITES 第 3 節井的「下」層寫「舊泵站：水、管線、一道通往地下層的閘門」，月台市 F8 就是那一道閘門；LAYOUTS 第 10 節井的下層入口 E1 的種類也叫「通往地下層的閘門」（`underground`），同一件東西。改動：
- docs/content/LAYOUTS.md 41.1：「F8『舊泵站的閘門』是暫定」改成「0db 定名」並寫出依據。
- tools/import/dict/site_entries.json `st_well/low/E1` 的 note：拿掉「近似」，寫定名依據。
- 版面、座標、`from` 都沒動（F8 仍在 (10,7)，井的 `underground` 入口仍指它）。

## 4. 待修 15：世界書 10 條揭露條目補旗標

結果：10 條裡補 1 條（緋櫻千歲），其餘 9 條仍是 `mode: off`，列出來等總指揮決定（規則：沒有設計依據不猜）。改的是 tools/import/lore/reveal_gates.json（轉換器讀的來源）與 test_imp51 的期望值（71/10 → 72/9）。

| 條目 | 結果 | 理由 |
|---|---|---|
| lore_secret_033 緋櫻千歲（NPCS:966，御前沒裝調校，所以分不出誰的忠心是真的） | **補** `fc_hizakura_pick_tested`（basis `line`，暫定） | QUESTS 緋櫻線 ⑤「御前的茶會」（QUESTS.md:6182）講的就是這件事：她說身邊有三個人分不出忠心，請你替她試一個；三個選項都立這個旗標，走到這一步的路都有。四個結局旗標互斥，所以不用結局旗標。旗標有人立（quest.json），不是「等人立」。時間點略早：旗標在你完成試探時才立，不是她開口時 |
| lore_secret_009 何伯（NPCS:363，九號塔管線） | 仍 off | 九號塔線不在包。DOC-Q6 提過的 `rg_everyone_origin` 只貼「九號塔」，沒貼「封閉工程與機電管線」，前次審定決定不用 |
| lore_secret_034 緋櫻家：家規與繼承（NPCS:989） | 仍 off | 內容是家規、家臣錄、久我調校壞掉；緋櫻線沒有一個節點在講這些，不夠貼 |
| lore_secret_035 緋櫻正嗣（NPCS:1011，調校最深） | 仍 off | 線上只有「三選一試誰」，沒有「選了正嗣」的旗標（三個選項共用 `fc_hizakura_pick_tested`），用它會在試橘靜或久我時也送出正嗣的秘密 |
| lore_secret_060 阿徹（NPCS:1557，知道畢業是什麼） | 仍 off | fc_guard 只有三個互斥的結局旗標，無節點貼「畢業」；戰姬「畢業」的線不在包 |
| lore_secret_064 約拿（NPCS:1638，伊甸園回收員） | 仍 off | fc_bare 的結局互斥，沒有一個節點講這件事 |
| lore_secret_068 西奧（NPCS:1722，大使飯店產權與打賞帳號） | 仍 off | ntr_club 每一步的旗標都是選項（push／pass／blind）立起，沒有每條路都有的旗標 |
| lore_secret_075 嵐、077 宵、079 諾瓦（NPCS:2431、2479、2526） | 仍 off | STORY_QUESTS 第 2 節：傳奇線還沒寫，沒有旗標也沒有計數器的門檻可借 |

需要總指揮決定：(a) 千歲這一條接受 `fc_hizakura_pick_tested`（暫定）還是改回 off；(b) 其餘 9 條等線寫完再補（建議），或指定近似旗標。缺的是設計，不是資料。

## 5. 驗證

- scratchpad 全套重建（lore.py、lore_build.py、facility.py、maps.py、world_geo.py、facility_rooms.py、world_sites.py、sea_fixed.py → compose）：`npm run check-pack` 對暫存包 0 error（warning 1042，改前 1049）。
- 新測試 `tools/import/tests/test_0db.py`（13 條）：預設讀 `tools/import/out/`；`CPP_OUT=<out 目錄>` 讀暫存的 out，`CPP_PACK=<pack.json>` 讀暫存包。兩種都 13/13 過。正式重建之前預設路徑讀舊產物，會紅，預期。
- 用暫存 out 跑既有測試：test_imp55、test_imp56（含入口到崗與目標走得到、9 格開路）、test_imp51、test_layouts、test_world、test_0cr 一起 104 條全過（用腳本把測試的 OUT／PACK 換成暫存路徑）。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。

## 6. 改了哪些檔

- docs/content/COMMISSION_MAPS.md（9 個字元）
- docs/content/LAYOUTS.md（17.1、41 開頭、41.1、41.2）
- tools/import/dict/facility_names.json、tools/import/dict/site_entries.json
- tools/import/lore/reveal_gates.json（NPCS:966）
- tools/import/tests/test_imp51.py（期望值 71/10 → 72/9）、tools/import/tests/test_0db.py（新）
- dev/work/0db-map-tails.md（這份）

## 7. 給總指揮

1. 重建正式包：`python3 -I tools/import/build_all.py`（lore_build 在 quests 之前，會讀到上一輪的 quest.json 來判斷旗標有沒有人立；`fc_hizakura_pick_tested` 在舊 quest.json 就有，不受影響）。重建後跑 `python3 -I -m unittest discover -s tools/import/tests -t tools/import`（含 test_0db 與 test_imp51）和 `cd engine && npm run check-pack -- packs/base/pack.json`。
2. 世界書行號：本張只改 LAYOUTS.md 與 COMMISSION_MAPS.md，`lore/prose.json` 的 ref 只對 NPCS、CULTURE、GANGS、DISTRICTS、CORPORATIONS、WORLD、LIFE、FACTIONS，**沒有位移**。`reveal_gates.json` 的 `flag_source` 指 QUESTS.md／BOND_QUESTS.md 的行號：這兩份現在有別張單的未提交改動，千歲那條寫的是 QUESTS.md:6182（現況）；別張單改動這兩份檔時行號可能再移，屬提供出處用，不影響閘門。
3. 工作區裡別張單未提交的檔我都沒碰（SITES.md、QUESTS.md、BOND_QUESTS.md、facility.py、quests.py 等）。LAYOUTS.md 與 COMMISSION_MAPS.md 開工時沒有別人的未提交改動。
4. 我誤跑了一次 `build_dicts.py --out`（它不收 --out，會把 `out/dict.unresolved.json` 重寫一份，內容由設計書決定，與重建結果相同；dict/*.json 沒有任何變動，git 確認）。其餘全在暫存目錄。
