# 0iv：照使用者 2026-12-16 的決定收尾 0ij（福利社與環礁員工區改看企業好感、保固與老攤近似、白石門一致、白槌之夜週繳近似）

出處：docs/log/DECISIONS.md 2026-12-16（使用者，逐項回覆）⑭⑮⑰⑱㉙；工單 dev/work/0ij-a.md、0ij-b.md。不加範圍：不做員工、錄用、員工證。不改 `ui/src/stores/engine.ts`。

## 做法

| 項 | 做法 | 檔案 |
|---|---|---|
| 福利社 13 間 | 員工福利社 9 間（含緋櫻）與崑崙、夜鶯、萬華鏡、黑泉 4 間自家構裝店的 `requires` 全部改成 `[{ kind: favor, key: <企業>, min: 20 }]`（現有的好感條件）。擋下的原因句由核心條件的說明產生，寫好感。`atoll:<勢力>:staff` 旗標不再有人讀；`story:fc_hizakura_member` 仍由緋櫻塔的要地條件讀（不動） | tools/import/dict/net_shops.json；SITES 13.6、13.9 |
| 環礁員工區 | 九張 `nm_atoll_*` 多 `requires: [favor 20]`（核心既有的 `net_map.requires`，開子網時 `fixedBlock` 查）；SITES 13.10 表多「進入好感」欄，`sea_fixed.py` 讀這一欄寫 `requires`。潛網點 `ns_atoll_*_staff` 的說明改成要好感 20、不再寫員工證；不設 `when`（擋下時要看得到原因） | SITES 13.10；tools/import/sea_fixed.py |
| 員工門 F5 | **沒有現成的接法**：引擎裡地標到固定子網的路只有群落入口的「前往<固定子網>」（`net_map.route.from`＝群落）。前台不是群落，要接得新加邏輯。所以九家的 F5 都維持地標；進員工區的路就是潛入清單上那家的「員工門」（`ns_atoll_<企業>_staff`），好感條件由 `net_map.requires` 擋。設計書 SITES 13.6、13.10、LAYOUTS 49.x 的句子照這個現狀改。黑泉也一樣，沒有另外新增 | SITES、LAYOUTS |
| 夜鶯保固、老攤 | 最小近似：只改說明。`shopView` 的 `perks.notes` 保固句改成「售價已含一次原廠維修（只是說明，不另外記帳）」，老攤句尾加「（只是說明，不另外發作）」。`ext.trade.warranty`、`ext.trade.bugs` 的記錄程式碼保持原樣、不擴充、不加掛點。設計書 SITES 13.6／13.5／13.9、TRADE 第 2 節同步 | engine/src/features/trade/view.ts；SITES；TRADE |
| 白石門 | 照現狀：白石門的商店（`s_atoll_blackspring_f3`）只賣 6 件黑泉合法構裝、沒有 SKIN、沒有鐵處女；SKIN 兩套與鐵處女只在禮拜亭後堂。SITES 13.3（禮拜亭後堂、正面櫃台）、13.6（白石門列）、13.7（構裝表黑泉列）、13.9（店列）改成一致 | SITES |
| 白槌之夜週繳 | 最簡單的近似：**結局一次性給錢**。STORY_QUESTS 白槌之夜「擴張」終幕：契約人的上繳改成結局 `reward.effects` 一次給 C$5,000（原每週五檔裡的中間一檔，不看伊甸園好感，金額之後平衡再調）。只改設計書，任務線之後由 0dp 寫 | docs/world/STORY_QUESTS.md |
| 重建 | `python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py`；lore_entry 328；net_map 9、shop 96、net_site 32 不變 | engine/packs/base/pack.json |

## 不變式（3400～3403；每條有測試）

1. （3400）員工福利社 9 間與 4 間自家構裝店的進門條件是那家企業的好感 20 以上；好感 19 擋下、原因句寫好感且不寫員工證；舊的員工證旗標立了也進不去；好感 20 買得到。測試：`engine/tests/features/0ij-a.test.ts`「員工福利社 9 間（0iv）」；`tools/import/tests/test_net_shops.py`（13 間 `requires` 都是 `favor` 20）。
2. （3401）環礁員工區九張固定子網的進入條件是那家企業的好感 20 以上（`net_map.requires`）；19 時 `fixedBlock` 擋下、原因寫好感，20 放行；潛網點不設 `when`、說明不寫員工證。測試：`engine/tests/features/0ij-b-places.test.ts`「進入條件是那家企業的好感 20 以上」；`tools/import/tests/test_0ij_b.py::test_net_map_requires_corp_favor`。
3. （3402）保固與老攤只寫在店的說明（`perks.notes`）：「售價已含一次原廠維修」「貨來路不明，可能藏著後門或追蹤器」；沒有新增免費修的邏輯或掛點（既有的記錄測試維持）。測試：`engine/tests/features/0ij-a.test.ts`「0iv：保固與老攤的效果寫在店的說明」。
4. （3403）白石門一致：商店 6 件黑泉合法構裝、沒有 SKIN（既有，`test_0ij_b.py::test_blackspring_gate_shop`、`0ij-b-places.test.ts`「白石門的店」）；本單只改設計書句子，docs 檢查 0 個問題。

## 驗證

- engine `tsc --noEmit` 0；vitest：0ij-a（22）、0ij-b-places、tests/data（含 0iq-flag-writers）、tests/smoke/invariants-doc 全過。
- `python3 -I -m unittest discover -s tools/import/tests`：1319 項全過；`python3 tools/docs/check.py`：0 個問題。

## 給總指揮的事

- 員工門 F5 沒有現成接法（見上表），沒新增；要真的從 F5 走進去得新加邏輯，請使用者決定要不要。
- SITES 13.6 人事櫃台原寫「錄用拿員工證」，改成「只是地標、不做錄用與員工證」；ITEMS 11.8 的 SKIN 來源「入職送的」沒動（SKIN 的取得途徑不在這單）。
- 白槌之夜的 C$5,000 是我選的中間一檔，使用者要別的金額再改。
