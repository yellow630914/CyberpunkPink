# IMP-26A 事件轉換器讀新寫法

分支：claude/stoic-gauss-lqlz0t。範圍：tools/import/ 與本檔，加 docs/log/DECISIONS.md 一行。照規格原樣轉寫，不改數值、不補沒寫的；平衡另做。IMP-26B 負責重轉與計數。

## 各批出處

| 批 | 出處 | 程式 |
|---|---|---|
| requires／need／weight_mods（BO5、BM1、BM10） | docs/systems/EVENTS.md 條件寫法；engine/data/schemas/params/condition/*.json | lib/ev_cond.py |
| 範圍（BM2） | docs/systems/EVENTS.md「範圍」 | lib/ev_where.py |
| chain_only（BM6） | docs/systems/EVENTS.md | events.py |
| cast（BM8、GG-4） | docs/systems/EVENTS.md；GG-4 | lib/ev_cast.py |
| 生成人說法（DN2-3、4.9、BL11） | docs/systems/NPC_SYSTEM.md 4.9 | lib/ev_gen.py、dict/gen_phrases.json |
| 版本（BP10、BI7） | 事件的「版本」欄 | events.py、ev_cast.merge_versions |
| 欠款預設（BN12） | DATA bill 節 | items.py |
| 舊 cm_ id（BN11） | dict/commission_events.json | events.py（影子轉換比對） |
| 夜課技能（GNS-9） | docs/content/NIGHT_LESSONS.md；dev/work/M7-night-skills.md 第 12 節 | night_skills.py、dict/night_skill_scenes.json |
| 戰鬥簡寫（BP2） | engine body.ts 的指令規則 | events.py |

## BN11 四筆舊 cm_ 的新舊差
影子轉換比對後只剩選項文字句尾「。」：IMP-19 保留，26A 去掉。where.kind 對照與條件去重後其餘一致。

## 件數
事件進包 402→516（併入舊四筆 520）；擱置 323→212；CITY 377→431、ADULT 25→51、LURE 0→34；defeat 進 0、擱置 64；night_skill 寫出 22、未解 20。check-pack（僅參考）：95 錯誤（事件 64）、191 警告，錯誤皆指向舊底包沒有的內容。

## 問題（IM）
見最終報告；原文 IM1 起。測試 346 個全過；docs check 0 問題。

## 總指揮審定（2026-12-05）
- IM1：(b) NIGHT_LESSONS 的技能表補 id 欄，已有的 22 筆沿用驗收測試的 id，避免改動。交 IMP-27。
- IM2：(a) 另開連接技能轉換器。交 IMP-27。
- IM3：(a) 沿用階梯，到平衡階段再看。
- IM4：(a) 排進 M7-engine-I，引擎加 `cast[].pick`。
- IM5：68 件、125 條，量大，依收束原則改引擎：(a) 支援依版本的 cast（版本物件可以覆寫 cast 與其他欄位）。排進 M7-engine-I。
- IM6：`ai_<product>` 定案，寫進 DATA 1.1，交 M7-engine-I 順手補文件。
- IM7：交 DOC-EV5 逐筆修。`cm_hd_wall_words` 的 `sink_range` 依 GG-1 改成 `track { track: sink, … }`。
- IM8：保留句尾「。」，照設計書原文逐字。IMP-26B 照這個統一。
- IM9：交 DOC-EV5（DEFEAT 段）處理，看 out/event.unresolved.json。
- IM10：IMP-26B 計數時核對。
