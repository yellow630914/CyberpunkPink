# 0kq-N：夜課共鳴 25 句與「深」欄補資料

- 來源：0kq-B 盤點的 B（夜課共鳴 25 句）、C（夜課「深」欄 31 個）；使用者 2026-12-18 決定都補。做的人：cpp-lead 派的子代理。不提交；沒有改 `ui/src/stores/engine.ts`、引擎程式。
- 最高準則：不因審核處理玩家匯入的東西；這張沒有碰任何匯入處理。

## 一、做了什麼

- 共鳴：新轉換器 `tools/import/night_resonance.py`（讀 NIGHT_LESSONS 五個分支「共鳴」表的階與效果句）＋字典 `tools/import/dict/night_resonance.json`（25 筆的 `scene` 寫法，對照 M4-night-resonance 驗收的 RESONANCES）→ pack 的 `night_resonance` 25 筆；接進 `build_all.py`（`night_skills.py` 後面）。id `nr_<分支>_<階>`；name `<分支>共鳴 <階>`（文件沒有共鳴的名字）；desc 是文件的效果句。
- 深欄：`night_skills.py` 加 dict 的 `deep`（非連接技能：照原本的 scene 複製一份套 patches，寫 `deep.scene`；`was` 對不上整筆放著）與 `deep_gaps`（寫不出的）；`parse_deep` 多「對方有「X」時契合再 +N」一句（留個手印）。64 個技能裡有 `deep` 的 18 → 39。
- 文件：NIGHT_LESSONS 拿掉 25 句共鳴與 21 個「深」欄的「（未生效）」；近似的三個「深」欄與一個共鳴（關係 3 階）改成實際做的；寫不出的 10 個「深」欄留標記。

## 二、近似與做不到

見回報（總指揮）。字典與 `night_skills.unresolved.json`、`night_resonance.unresolved.json` 有逐筆原因（residual、engine-gap，都不 hold）。

## 三、新不變式（3981～3983）

1. （不變式 3981）**夜課共鳴 25 筆都在正式包：每個分支各五階，id `nr_<分支>_<階>`，開到第 N 階就剛好生效第 1～N 階**（共通看性經歷次數，其餘看軸等級；單人只收落在自己身上的）。測試：`engine/tests/features/0kq-N-night-pack.test.ts`「正式包 25 筆」；`tools/import/tests/test_0kq_night.py`「Resonance」。
2. （不變式 3982）**夜課「深」欄寫了 `deep` 的技能，標籤是「深」時數字變了**（連接技能 `deep.on_use`／`deep.link`；其餘用法 `deep.scene` 整份換掉且 `use` 不變）；標籤是「有」時不變。測試：`engine/tests/features/0kq-N-night-pack.test.ts`「深欄」；`tools/import/tests/test_0kq_night.py`「Deep」。
3. （不變式 3983）**關係共鳴 2 階的束縛條件寫標籤 id `tg_bind`**（引擎沒寫 tag 時比對的是中文「束縛」，與技能掛的標籤 id 對不上，所以資料明寫）。測試：同第 1 條。
