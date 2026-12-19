# 0ky-A：戰敗事件補 time（0kx-A 第 3 項查出的 6 件）

使用者決定（2026-12-19）：正文寫過夜或天亮、選項卻沒有 `time` 的戰敗事件，補時間，比照同類事件 6 小時。只補正文確實寫了的段落與選項；已有 time 的不另加；正文說「一會兒」「當下」的不加。做的人：cpp-feature（子代理）；不提交；沒動 `ui/`、核心 L0–L5、匯入器（`tools/import/defeat.py` 沒改，原本就會讀 `time N`）。

## 逐件

| 事件 | 補在哪 | 沒補與原因 |
|---|---|---|
| `df_arrest_hizakura` | 第二段（「天亮之前」）：簽刑事契約 `contract`、付罰金 `fine` 各補 `time 6`（收下禮物本來就有） | 劫囚 `rescue`：脫身，正文沒寫過夜；第一段「編一套說詞」大成功本來就有 `time 6`，其他選項正文沒寫過夜 |
| `df_polluted_blacklace` | 第二段（「當天晚上」）：`follow`、`resist`、`trusted` 每一格結果補 `time 6` | 第一段（醒來、處理習慣）四個選項：發生在醒來當下 |
| `df_polluted_deep` | 第二段（「當天晚上」「撐到天亮」）：`stay_with`、`alone`、`trusted` 每一格補 `time 6` | 第一段三個選項：醒來當下（`unplug` 失敗的「半夜又坐回椅子上」是結果裡的一句，第一段本身沒寫過夜，不補） |
| `df_lab_sanatorium` | 第二段（「第三天早上」）：`sign`、`pay`、`steal`、`take` 每一格補 `time 6` | 第一段（復健）：正文沒寫過夜；「三天」的間隔不另編數字，照使用者說的 6 小時 |
| `df_exam_guestroom` | 「起床」`rise` 補 `time 6`（醒在客房、窗簾已拉開、「隔天可以再試」） | 無 |
| `df_duel_hiiragi` | 不補 | 正文沒寫過夜或天亮；「一週後」已由那一個選項的 `later { after_hours: 168 }` 負責，補 6 小時是另一回事。使用者若仍要，在 `card` 加 `time 6` 即可 |

來源：`docs/content/DEFEAT_EVENTS.md` 各事件標頭多一行「補時間（0ky-A，使用者 2026-12-19）」。pack 由匯入器重建（`engine/packs/base/pack.json`），沒手改。

## 待確認

- `df_exam_guestroom` 正文只寫「醒在客房」「隔天可以再試」，沒明寫過夜；我判斷「昏倒後在客房醒來」有時間經過而補了。不要的話把 `rise` 的 `time 6` 拿掉。
- `df_duel_hiiragi` 見上，沒補。

## 新不變式（4257～4257）

1. （不變式 4257）**正式包戰敗事件 `df_arrest_hizakura` 第二段的收下禮物／簽契約／付罰金、`df_polluted_blacklace` 與 `df_polluted_deep` 第二段的三個選項、`df_lab_sanatorium` 第二段的四個選項、`df_exam_guestroom` 的「起床」，每一格結果都帶 `time 6`；劫囚、各事件第一段與 `df_duel_hiiragi` 不帶**。測試：`tools/import/tests/test_0ky_a.py`、`engine/tests/features/0ky-a-defeat-time.test.ts`。（改到 4245：`df_arrest_hizakura` 的 time 由兩個 6 變四個 6，`0kx-a-defeat.test.ts` 的斷言同步改成 `[6, 6, 6, 6]`；其他 time 數字不變。）

## 驗證

- 重建 pack：`pack.json` 只多少數行；check-pack 錯誤 0。
- vitest：`0ky-a-defeat-time`、`0kx-a-defeat`、`0kv-*` 共 26 條過。
- Python：`test_0k*.py` 206 條過（含 `test_0kv_*`）。
- `python3 tools/docs/check.py`：0 個問題。
