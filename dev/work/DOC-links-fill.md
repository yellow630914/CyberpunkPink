# DOC-links-fill：補齊委託連動表沒進包的 51 列

日期 2026-12-05。對應 [IMP-13-converters](IMP-13-converters.md) Y1、[M7-engine-followups-4](M7-engine-followups-4.md)。只改 `docs/` 與 `dev/work/`。

## 1. 做了什麼

`docs/content/COMMISSION_TEMPLATES.md` 共用表與各型的連動小表：

- `type` 待補的全補上：照該型「類型特有的連動」行寫的種類搬（代勞 `skip`、減壓 `ease`、開路 `open`）；文字沒寫種類的照效果判斷。輿論面當 `to` 的連動一律 `ease`（見 AF1）；`op_major` 照架構師定案取 `open`；`op_lost` 寫 `trouble`。
- `to` 待補的（`escape_route` → `meat`、`story_buried`／`backup_destroyed`／`witness_handled` → `net`、`source_safe`／`copy_found` → `opinion`）照效果發生的那一面填。
- `from` 待補的（`bought_slot` → `meat`、`decoy_news` → `opinion`）原文沒有哪一階段給它，照語意填（見 AF3）。
- 兩面的 `from`／`to` 改寫 [`meat`, `net`] 陣列寫法，「（兩面都給／受惠，欄位只收一個）」的註拿掉，說明段落同步改。
- 表上沒有 `（待補）` 了（全檔剩 6 個待補都在詞條的數字，不是連動）。

## 2. 轉換器結果

`python3 -I commission_templates.py`：`commission_link` 進包 **49 → 78**（文件 101 列；沒進包 51 → 23）。剩 23 列全是 `from` 或 `to` 寫了陣列的：轉換器的 `_enum_cell` 只認單一個 `` `x` ``，把 [`meat`, `net`] 當 `multi` 擋掉（`tools/import/commission_templates.py` 約 239 至 252 行）。這是轉換器的事（不改 tools/，記為 AF2）。`python3 tools/docs/check.py`：0 個問題。

## 3. 問題

- **AF1**：輿論面當 `to` 的連動（牌庫多一張牌、起始聲量或風向、佔格、對手公關點）`type` 只有 `skip`、`ease`、`open`、`trouble` 可用，其中 `open` 是「目標階段多一條分支 `via_<id>`」，輿論戰沒有分支，所以全寫 `ease`（共 29 列，`op_major` 例外）；效果欄位（`stage`、`encounter_half` 等）也沒有一個接得到輿論戰，進包後引擎只會把它當一般連動挑，實際加成靠輿論欄位的 `from_links` 做。建議：維持 `ease`，引擎之後若要讓輿論戰認 `type`，另案。
- **AF2**：轉換器讀不到陣列寫法，23 列沒進包。建議：工單改 `_enum_cell` 讀 [`a`, `b`]（也認舊的「`a`、`b`」）回 list，再跑一次，預期進包 101。
- **AF3**：`bought_slot` 與 `decoy_news` 沒有任何階段表寫「→ 它」，`from` 是我猜的（買版面是花錢，寫 `meat`；假消息是放出去的，寫 `opinion`）。建議：照我填，或請設計者指定哪一型的哪一階段給。
- **AF4**：`verified` 在心智（舊）與接待、爆料兩處 `from` 不同（輿論型小表 `meat` 對 [`meat`, `net`]），id 是全域的，同一筆只能有一個 `from`。建議：統一寫 [`meat`, `net`]，轉換器合併時取聯集。
- **AF5**：`inspection_called`、`city_watching`、`op_major` 的「大勝才給」（`major_only: true`）表上沒有欄，轉換器讀不到。建議：小表加一欄 `major_only`，或在名稱欄註記，由轉換器讀。
- **AF6**：`bridge_cleared`、`witness_handled`、`copy_found`、`source_safe`、`backup_destroyed` 的原文是「它沒有就會觸發某個壞詞條」（`cm_ab_remote_lock` 等），不是 `effect` 欄位能表達的加成，我寫 `ease`（`target_online` 寫 `open`，因為內海階段靠它才做得了）。建議：維持，引擎的「必要連動」之後再議（見 DATA 9.1b 說明）。
- **AF7**：`story_buried`（收尾敵對值不漲）、`rig_ready`（把柄品質）沒有對應的階段與效果鍵，`to` 分別寫 `net`（跟 `log_wiped` 同階段）、`meat`。建議：維持。
