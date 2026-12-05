# IMP-28 夜課技能的學習條件、體悟與延伸（轉換器）

分支：claude/stoic-gauss-lqlz0t。範圍：tools/import/（night_skills.py、dict/night_skill_scenes.json、tests/test_night_skills.py）、本檔、docs/log/DECISIONS.md 一行。照規格原樣轉寫，不改數值、不補沒寫的；平衡另做。最高準則：這張沒有碰任何審核或年齡的東西。不碰 engine/、ui/、docs/content/。

## 各批出處

| 批 | 出處 | 程式 |
|---|---|---|
| 學習條件 `requires`（IN8） | docs/content/NIGHT_LESSONS.md 各分支技能表「學習條件」欄；格式：engine/src/features/nightclass/model.ts `readRequires`、DATA 3.1「requires」 | night_skills.py `requires_of`、`learn_fields` |
| 體悟 `insight`（IN8） | NIGHT_LESSONS 各階標題「**N 階**（體悟 M）」；引擎預設 階 × `insight_per_tier`（10） | `_rows`、`learn_fields`（等於預設不寫） |
| 延伸 `outside`（IN9） | NIGHT_LESSONS 各分支「延伸」表；說悄悄話的 daily 照 M7-DD7 第 10 節、dev/adr/0055 第七節 | dict `outside`、`outside_gaps`、`_extension_rows` |
| M7-small-1 的轉換器後續 | dev/work/M7-small-1.md 3.1 節、ADR 0057 | 見「總指揮追加」 |

## 做了什麼

- IN8：64 列的「學習條件」全部讀得懂（沒有一句進 hold）。橋參數寫 `bridge`（`_min`／`_max`）、對象與性經歷寫 `experience`，其餘（屬性、豔名、穿著風格、義體、外觀、道具、化身）寫 `conditions`，每條條件的 `text` 用表上的原句。42 筆帶 `requires`，22 筆沒寫條件（含借過一下、換成你喜歡的，原因見問題）。體位技能（夾在中間、三王一后、綁縛）也帶。
- 「學：…；用：…」只轉學的那一半；用的那一半是場景的 `needs`（M4-night-resonance 第 2 項），記 `residual`。
- 體悟：每一階標題都等於階 × 10，沒有一筆要寫 `insight`（測試鎖住：標題與引擎預設不一致時才會寫）。
- IN9：延伸十列；說悄悄話（nt_whisper）寫 `outside`（daily、`on: scene_end`、`fit_min: 60`，cap 2 與表一致，轉換器核對 cap 與種類）。其餘九列寫不出，各寫原因進 dict `outside_gaps` 與 unresolved（`engine-gap`，不 hold，技能照轉）：抱進懷裡、牽著走、咬牙忍住、對著鏡頭笑、整夜開麥、開震動、只看這裡、今晚的客人、要看好喔。
  - `outside` 鍵已在欄位表（M7-small-1 進來了），不是等待中，所以沒有「等待」測試。
  - 查證有三點和 AUDIT-skills 的說法不同：DATA 3.1 範例的 `meat { requires_status, subdue }` 被載入擋下（abilities 沒有這兩個鍵）；開震動「現在寫得出」不成立（`trigger.tag` 看行動宣告的標籤，傷害類型 pleasure 不會變成標籤）；夜課延伸沒有輿論欄的寫法（opinion.ts 明寫）。
- 總指揮追加（M7-small-1 3.1 節）：骰陣列預設（舊行為留 `--no-dice-array`）；拿掉深的兩種骰 hold；兩邊都要照 `BOTH_WAYS_SCENE` 轉出（`double: { their_part: ['addon','back'] }`）；聽診深寫 `their_load: ['1d6','1d3']`；纏身備註改正，`double` 由 `_double_true()` 在欄位表收 `same_part` 時自動改寫成 `{ same_part: true }`（現在欄位表還沒有，所以仍是 `true`）；tag 不寫；部位 id 統一 `addon`、`tentacle`；四個既有測試已改。

## 結果

- 轉出：night_skill **64**（沒有 hold）；`requires` 42；`outside` 1；unresolved 39 條，全部不 hold：residual 17、assumption 9、engine-gap 9（延伸）、no-key 3、line-drift 1。
- check-pack（`cd engine && npm run check-pack -- --fill-legacy ../tools/import/out/night-skill.pack.json`）：night_skill 64、position 14、tendency_tag 27，0 錯 0 警告。另用壞資料試過：requires.conditions 的格式錯會被擋下，所以驗得到。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：386 個全過（新增學習條件、延伸、兩邊都要、聽診深、部位 id 等）。`python3 tools/docs/check.py`：0 個問題。

## 問題（IP）

- **IP1 學習條件裡取了一個意思的（9 條 assumption）**：調整值 +1 換成屬性 12（意志、智識、體格；公式出自 CHARACTER 建角）；「豐滿的詞條」取體型 build（另有身材帶豐腴、胸圍）；「三個以上的義體部位」取 `cyber min 3`（件數）；束具取 `bondage_gear`、催情藥取 `tg_drug`；魔法少女服裝取 `has_item tag magical_girl`（只有閃亮亮有標籤，服裝本身沒有）；虛擬主播寫 `style` 或 `skin_style` 任一成立。選項：(a) 照現在；(b) 設計書把這幾句改成引擎的詞。建議 (a)，這幾句交文件代理對齊。
- **IP2 沒寫的子句（3 條 no-key）**：觸手類的義體、變形類的改造（設計圖沒有 tags）；背包裡任何一件服裝（has_item 只收 id 與 tag）。前兩條只少了「或」的一支，換成你喜歡的整條沒寫（變成不用條件）。選項：(a) 照現在；(b) 設計圖補 tags、條件補「任何服裝」（引擎小單）。建議 (b) 排平衡階段之前，因為現在這三個技能比設計寬鬆。
- **IP3 延伸九列寫不出**：缺的引擎能力逐列寫在 dict `outside_gaps`（K9、K10、K27、K28、K29、K30，另開震動的標籤與牽著走的範例要設計書與引擎對齊）。選項：(a) 先不寫 `outside`（現在）；(b) 轉換器照表產出只有 cap、kind、text 的空殼（會佔社交容量、沒有效果）；(c) 補引擎。建議 (a) 加 (c)，空殼會讓玩家裝了沒用。
- **IP4 設計書的 DATA 3.1 範例 `ns_demo`／牽著走**：範例用的 `meat.requires_status`、`subdue` 引擎不收。要改範例或補鍵，設計書要補的地方。
- **IP5 纏身的 `same_part`**：欄位表還沒收（M7-small-2 在做）。轉換器已預備，欄位表一收就自動寫 `{ same_part: true }`，到時重跑轉換並跑 check-pack。
- **IP6 借過一下的「用的時候看對象」**：不是學習條件，沒有 requires；場景 `needs` 裡有沒有這一句，這張沒查（屬 AUD-S7）。
- **IP7 設計書要補的地方**：(1) NIGHT_LESSONS 的「對方……」類（豐滿、獸、義體）用的那一半，M4-night-resonance 說要改寫成 needs，文件還寫在學習條件欄；(2) 延伸表的份量欄是文字（約 3.5 格），`outside.cells` 沒轉；(3) 開震動的標籤。
- **IP8 未提交的別人改動**：工作樹有 engine/src/features/commission/mod.ts 與 docs/gear/ITEMS.md 的修改，不是這張的。

## 改了哪些檔

- tools/import/night_skills.py、tools/import/dict/night_skill_scenes.json、tools/import/tests/test_night_skills.py
- dev/work/IMP-28.md、docs/log/DECISIONS.md
- 產出（out/ 重寫）：tools/import/out/night_skill*.json、night-skill.pack.json

## 總指揮審定（2026-12-05）
- IP1：(a)，照現在。設計書對齊引擎用詞的工作交給下一張文件單（DOC-NL-1）。
- IP2：(b)。設計圖補 tags（觸手類、變形類）；條件補「任何服裝」，交給 M7-skill-mech-a；設計圖 tags 交給 DOC-NL-1。
- IP3：(a)＋(c)。先不寫 `outside`；引擎能力 K9、K10 交給 M7-skill-mech-a，K27～K30 交給 M7-skill-mech-c，包括開震動要能比對傷害類型、夜課延伸的輿論欄。
- IP4：DATA 3.1 的牽著走範例跟著 M7-skill-mech-a 的引擎鍵一起改。
- IP5：等 M7-small-2 完成後重跑轉換器。
- IP6：交給 DOC-NL-1 查場景的 `needs`。
- IP7：交給 DOC-NL-1。
