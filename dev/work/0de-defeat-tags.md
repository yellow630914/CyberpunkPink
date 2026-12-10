# 0de：戰敗事件的 tags 只收標籤

來源：0cl 回報（`dev/work/0cl-sea-gaps.md` A3 後段）。不變式 2890。最高準則：不為審核處理任何玩家匯入的東西；這張單只碰我們自己的設計書與轉換器。

## 原因（設計書的寫法＋轉換器兩邊）
`tools/import/defeat.py` 原本把「**tags**：」那一行裡所有反引號的字都當標籤。設計書在標籤那一行的後半（說明句）又用反引號寫了代號、旗標與簡寫，被一起收進來。

| 事件 | 混進的字 | 在設計書哪裡（docs/content/DEFEAT_EVENTS.md） |
|---|---|---|
| df_arrest_kunlun | `$b` | tags 行「`male_partner` 關掉時 default 的 `$b` 換成外門弟子」 |
| df_lab_sanatorium | `$b` | 「default 的 `$b` 換成 yuri 的護理師」 |
| df_lab_field | `$b` | 「`male_partner` 關掉時 `$b` 不進圈子」 |
| df_triage_members | `gate: ai` | 「成人的分支全部是你自己選的，`gate: ai`」（旗標寫法） |
| df_pow_lonestar | `style:畫報系` | 「`style:畫報系`（扮相用服裝的風格標籤…）」（簡寫；風格 id 是 `pictorial`，LEWD_SYSTEM 1.1） |

## 改了什麼
- `tools/import/defeat.py`：新增 `tags_of()` 與 `_TAG_SHAPE`；只收三種形狀：小寫英文＋底線（`pc_unwilling`、`male_partner` 這類固定標籤）、`tendency:<中文名>`、純中文的扮相風格名（`哥德`、`女僕`，包裡現有的寫法）。
- `docs/content/DEFEAT_EVENTS.md`：上面五處的反引號拿掉（`$b`、`gate: ai` 改成一般文字；`style:畫報系` 改寫成「風格 畫報系（…id 是 pictorial…）」）。轉換器不再靠這個才對，但設計書不該把非標籤寫成標籤的樣子。
- 測試：`tools/import/tests/test_0de.py`（tags_of 單元＋直接轉設計書）；`engine/tests/features/0de-defeat-tags.test.ts`（每個 defeat_event 的 tags 都照形狀、固定標籤在登記清單、tendency 名在 tendency_tag 表；總指揮重建前可用 `CPP_0DE_PACK` 指到暫存包）。

## 前後對照（只單獨跑 defeat 轉換，`convert()` 前後比對 69 件）
只有上述五筆改了，其餘 64 件 tags 逐字相同。每筆只少了混進的那一個字：
- df_arrest_kunlun：少 `$b`
- df_lab_sanatorium：少 `$b`
- df_lab_field：少 `$b`
- df_triage_members：`[tendency:溺愛, female_partner]`（少 `gate: ai`）
- df_pow_lonestar：少 `style:畫報系`

## 待決定（沒有猜）
1. df_pow_lonestar 的畫報系風格要不要進 tags？別的事件的扮相寫成純中文風格名（`哥德`）；這裡照寫法可以是 `畫報系`，但風格 id 是 `pictorial`，兩種寫法包裡都沒有登記。這張單先不收。
2. 標籤行裡同一個標籤重複出現（`male_partner` 在說明句又寫一次）；原本就這樣，為了「其餘不變」沒有去重，不影響篩選。
3. 扮相的 `哥德`、`角色扮演`、`女僕` 也不在 tendency_tag 表；沒動。

## 狀態
資料包要由總指揮重建後 `engine/tests/features/0de-defeat-tags.test.ts` 才會在正式包上通過（目前正式包是舊的；用暫存包驗過 3 項全過）。
