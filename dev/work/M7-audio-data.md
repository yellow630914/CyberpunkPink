# M7-audio-data（M7-plan 第 46 張，聲音線第二張；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-data
- 目標：把內建的聲音對照（介面音與音效每一槽一個合成音；音樂與環境音不寫）與聲音規則 `audio_rule` 寫進 CORE_PACK（兩種都可蓋，自動進規則包）。
- 規格出處：docs/art/AUDIO.md 第 2 節（槽）、第 5 節（**內建的對照表，照抄**）；DATA 第 17 節；dev/work/M7-audio-core.md 第 2.5 節（兩種內容的格式）；DECISIONS「M7 第四批裁決」Q41（音效先用合成音、音樂先不放、授權照建議）、Q43（預設音量）；不變式 1599。
- 相依：第 45 張 M7-audio-core 已經做完（`engine/src/core/content/audio.ts`、欄位表 `engine/data/schemas/audio_asset.json`、`audio_rule.json`）。

## 可以改的路徑

- `engine/data/rules/audio_assets.json`（新建；47 筆，照下面的寫法）
- `engine/data/rules/audio_rules.json`（新建；一筆）
- `engine/data/index.ts`：
  - import 兩個檔（`audioAssets`、`audioRules`）。
  - `CORE_CONTENT` 加 `audio_asset: audioAssets, audio_rule: audioRules`，放在 M7 那幾段的最後，前面加一行註解「// M7 聲音（dev/work/M7-audio-data.md）：介面音與音效全部是合成音，音樂與環境音不寫（Q41）」。**不要**加進 `BASE_KINDS`（兩種都可蓋，屬於規則包）。
  - 新增 `export const SOURCES_M7_AUDIO: Record<string, string>`，兩個鍵（寫法照 `SOURCES_M7_DISTRICT`）：
    - `audio_asset`：「暫定：docs/art/AUDIO.md 第 5 節的表；M7 只有合成音（Q41），之後換成真的音檔時要寫授權」
    - `audio_rule`：「暫定：DEFAULT_AUDIO_RULE（M7-audio-core）；音量照 Q43，其餘數字暫定」
- 做完把 `engine/tests/pending/M7-audio-data.test.ts` 搬到 `engine/tests/data/M7-audio-data.test.ts`（import 的相對路徑不變）。

## 資料

### audio_assets.json

一個陣列，47 筆，順序照 docs/art/AUDIO.md 第 2.2 節的表（介面音 6 筆、`common` 8 筆、`battle` 26 筆、`net` 7 筆）。每一筆只寫三個欄位：

```json
{ "id": "sfx_hit", "name": "命中", "src": "synth:hit" }
```

- `id`：槽的 id。
- `src`：`"synth:<合成音>"`，合成音照 AUDIO.md 第 5 節的表（一槽一個，照抄）。
- `name`：中文，就是 AUDIO.md 第 2.2 節那一槽後面的說明，取最短的說法（例：`sfx_check_critical` 寫「檢定大成功」、`sfx_coin` 寫「錢變多」、`sfx_hit` 寫「命中」、`ui_click` 寫「按鈕」、`ui_open` 寫「打開視窗」）。不超過 10 個字。
- 不寫 `gain`、`loop`、`cooldown_ms`、`fade_ms`、`license`（合成音不必授權）。
- **不寫**任何 `bgm_`、`amb_` 的槽，也不寫四族（`bgm_d_`、`bgm_n_`、`bgm_f_`、`amb_ds_`）。

### audio_rules.json

```json
[
  {
    "id": "default",
    "name": "聲音規則",
    "fade_ms": 1500,
    "max_beat_cues": 8,
    "max_report_cues": 2,
    "night_segments": ["prime", "late"],
    "defaults": { "master": 0.8, "bgm": 0.6, "sfx": 0.8, "ui": 0.5, "amb": 0.6 },
    "max_voices": 8,
    "decode_cache_mb": 64,
    "override_cap_mb": 200
  }
]
```

數字要等於 `DEFAULT_AUDIO_RULE`（`engine/src/core/content/audio.ts`）。

## 可以用的介面

- 格式檢查：`audioAssetProblems(e)`、`audioRuleProblems(e)`（`engine/src/core/content/audio.ts`）；它擋什麼就是不能寫什麼。
- 合成音的名字：`SYNTH_PRESETS`（同一個檔）。槽的清單：`AUDIO_SLOTS`。
- 欄位表：`engine/data/schemas/audio_asset.json`、`audio_rule.json`（`tests/data/schemas.test.ts` 的 (f) 會拿真資料比）。

## 不可以做的事

- 不放任何音檔進 repo（`ui/public/audio/` 也不要建）。
- 不改 `engine/src/**`、欄位表、其他資料檔。
- 不加授權、內容的檢查到載入流程（最高準則：世界包與玩家的檔原樣用）；授權的規定只寫在這張的資料測試，只管內建資料。

## 驗收測試

- `engine/tests/pending/M7-audio-data.test.ts`（必須全部通過）：
  - 介面音與音效的每一槽剛好一筆，都是一個合成音；音樂、環境音、四族都不寫。
  - 每一筆都有中文的 `name`。
  - 不是合成音的內建素材一定寫授權，而且不是 NC、ND（M7 沒有這種素材；之後放真的音檔時這一條才有作用）。
  - 聽得出不同：成對的槽（勝與敗、成功與失敗、命中與要害……）不用同一個合成音；同一個合成音最多 4 槽。照 AUDIO.md 第 5 節的表寫就會過。
  - 聲音規則一筆 `default`，等於 `DEFAULT_AUDIO_RULE`。
  - 兩種都在規則包、不在基本世界；整包載得進去；欄位表照真資料過得了。
  - `SOURCES_M7_AUDIO` 兩個鍵，值都寫「暫定」。
  - 裝了全部功能、載入 CORE_PACK：固定表推得出來的每一槽都有合成音；音樂與環境音的槽都是空的；素材的 `pack` 是 `core`。
- 另外跑：`npx vitest run tests/data/schemas.test.ts tests/data/M7-data-packs.test.ts tests/shell/M7-audio-core.test.ts`、`npx tsc --noEmit`。

## 完成時回報

改了哪些檔、測試結果、AUDIO.md 第 5 節的表有沒有寫不進去的（例：合成音的名字對不上）。
