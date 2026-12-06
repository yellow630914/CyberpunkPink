# FIX-demo：示意世界的 5 條紅燈、出身的身分附註

- 交給：cpp-ui（這次也改少量引擎資料）
- 規格出處：dev/work/UI-formal-2.md 問題 1、3 與總指揮審定。
- 不變式：2691（dev/invariants.md）。

## 一、示意世界的 5 條紅燈

### 查證的原因（兩個，沒有別的）
1. `engine/data/rules/origins.json` 點名 `fx_mara`、`fx_lubo`、`fx_chihaya`、`fx_bookshop`，示意包與核心包都沒有這四位中間人（核心包完全沒有中間人，只有示意包的 `fx_alian`、`fx_monroe`）。載入警告：`origin/<id>：fixer 引用了不存在的中間人 …`。
2. 示意包的 `it_wear_*`（七件）、`it_jacket_street`、`it_coat_corp` 沒寫 `covers`，觸發 M7-small-16 的警告「服裝沒寫 covers …穿不上」。核心包沒有這些服裝，不用補。

### 改了什麼
- `ui/src/data/demo/commission.ts`：補四位中間人的最小條目（NPC 用核心包已有的 `npc_mara`、`npc_lubo`、`npc_chihaya`、`npc_eliza_varga`；區與街區用示意世界現有的：鏽帶薔薇驛、舊港倉庫區、櫻町劇場通、地下層書店街；後台照 DISTRICTS 第 7 節的勢力 `rose`、`rouge`、`maids`，書店不寫；門路只用示意包已有的 `steal_data`、`assassinate`、`steal_net`）。沒有畫店面設施（地圖上沒有他們的店，只在資料上查得到）。
- `ui/src/data/demo/creation.ts`：九件服裝補 `covers`：套裝、後台服是上身加下身；蜂巢的工裝、皮外套、店服、雨衣、街頭外套、企業風衣是外套格；連帽衫是上身。

## 二、出身的身分附註 `class_note`

- `engine/data/schemas/origin.json`：新增選填的 `class_note`（文字），欄位表一致性的「完整例子」也寫到它。
- `engine/src/core/content/kinds.ts`：`OriginEntry` 多 `class_note?: string`，載入時檢查不空的文字。引擎的內容驗證本來不會擋未知欄位，這兩行只是型別與格式檢查，引擎的功能不讀它。
- `engine/data/rules/origins.json`：企業「曾是社員」；歡場「扮相 1 級、風格標籤「歡場」、四十二番街的豔名 +10」；櫻町「扮相 1 級、風格標籤「櫻町系」、櫻町的豔名 +5」。其他四個出身原本介面就沒有附註，不寫（見問題 1）。
- `docs/systems/CHARACTER.md` 2.2 節的表多一欄「身分附註」，表後一句說明。
- `ui/src/lib/originCard.ts`：`OriginSource.class_note`、卡片 `note`（原樣，沒寫是空字串）；`ui/src/screens/NewGameScreen.vue`（見下面總指揮的第 4 點）。
- `tools/import/legacy_copy.py` 原樣複製，test_imp39 照舊綠，不用改期望值。

## 測試
- `ui/tests/formal/UI-formal-2.test.ts` 多一條「出身的身分附註」。
- 結果見回報（ui 全部、vue-tsc、engine 的 invariants-doc／schemas／layers／m5-layers、`tools/docs/check.py`）。

## 總指揮審定
1. 蜂巢、車族、舊港、地下層不寫 `class_note`，照現狀。
2. 四位中間人只有資料、沒有店面：可以，示意世界之後會退役。
3. `engine/src/core/content/kinds.ts` 的兩行：接受。
4. 附註改位置：出身卡「起始身分」只寫身分本身（市民）；`class_note` 另起一行，標題「附註」，內容照原字（企業、歡場、櫻町都讀得通）。
   - `ui/src/lib/originCard.ts`：卡片欄位由 `statusNote` 改名 `note`。
   - `ui/src/screens/NewGameScreen.vue`：「起始身分」只顯示 `origin.status`；有 `note` 時多一列 `data-origin-note`（附註）。
   - `ui/tests/formal/UI-formal-2.test.ts`：示意世界七個出身逐一檢查 `note` 等於 `class_note`（沒寫是空字串）、`status` 只是身分；originCard 的測試改用 `note`。
   - 不變式 2691、CHARACTER 2.2 節的說明句同步改字。
   - 重跑：UI-formal-2 與 M4-ui-creation 33 條綠；vue-tsc 見回報。
