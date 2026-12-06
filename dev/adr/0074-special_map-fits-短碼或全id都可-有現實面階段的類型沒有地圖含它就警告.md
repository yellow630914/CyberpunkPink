# ADR 0074：`special_map.fits` 寫短碼或全 id 都可；有現實面階段的委託類型沒有任何地圖含它時載入警告

- 工單：dev/work/FIX-fits.md（bug：dev/bugs/2026-12-06-B116.md；探針：dev/probes/formal-block-2026-12-06.md）
- 日期：2026-12-06
- 不變式：2697（dev/invariants.md「FIX-fits」）
- 改掉的：`features/fixer/gen.ts`（`mapFitsType`、`typeShortCode`、`TYPE_ID_PREFIX`、`genWarnings`）、`features/fixer/index.ts`（`warnings`、匯出）；`engine/data/schemas/special_map.json` 的說明；DATA 9.3 節一條。**沒有改核心、沒有改資料與轉換器。**

## 背景

正式包的 `special_map.fits` 寫不帶前綴的短碼（`steal_data`），`commission_type.id` 是 `ct_type_steal_data`（DATA 9.3 節樣本與 1890 行的「類型 id 去掉 `ct_type_`」）。生成用 `m.fits.includes(type.id)` 全字比對，19 種類型 0 種對得上，所以正式世界開局七個出身的中間人看板全是 0 件。示意世界（`t_tw_hit`，沒有前綴）的 `fits` 寫全 id，所以一直看起來正常。

## 決定（總指揮 2026-12-06，記在 DECISIONS）

### 一、改引擎的比對，資料與規格維持短碼

- `typeShortCode(id)`：id 去掉開頭的 `ct_type_`（沒有這個前綴的原樣）。
- `mapFitsType(map, typeId)`：`fits` 是陣列，而且有一項等於全 id 或短碼。**所有**拿 `fits` 比對類型的地方都用它（今天只有 `gen.ts` 挑現實面的圖一處；其餘 `fits` 是彈藥、站位等不相干的欄位）。
- 不另外做「`ct_type_` + 短碼」的反向展開：兩個寫法都收，混著寫也行。玩家的包寫哪一種都能用。
- 理由：規格（DATA、COMMISSION_TEMPLATES）、轉換器的字典與正式包的 30 張地圖都已經是短碼，只改引擎一處；反過來改資料要動轉換器、重建包、改規格樣本三處。

### 二、載入警告

`fixer` 功能加 `warnings`（`genWarnings`）：每一個 `stages` 或 `extra` 的 `faces` 含 `meat` 的委託類型，所有 `special_map` 的 `fits` 都不含它（`mapFitsType`）時，出一句警告（一型一句，不擋載入）。check-pack 與 `contentWarnings` 一起顯示，不用另外接。理由：B116 發生時 check-pack 0 error，整個委託系統卻是死的；這種「資料各自合法、合起來沒有用」的情況只能靠警告。

沒有現實面階段的類型不查（`salvage` 這類主面在內海，不需要現實地圖）。查的是「有沒有地圖含它」，不查地圖放不放得下（`sheetsFor` 的張數與標記）；那是生成時的事。

## 已知的後續

正式包的 `ct_type_smear`（抹黑）沒有任何地圖的 `fits` 列它（B118），警告現在會點名它；補資料是另一張單。補完之後 `tests/long/formal-board.test.ts` 的例外可以拿掉。
