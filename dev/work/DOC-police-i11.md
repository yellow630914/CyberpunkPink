# DOC-police-i11（文件代理，2026-12-05）

## 改動
- `docs/world/FACTIONS.md` 第 8 節：8.1 之前新增「8.1 市警」「8.2 鎮溺隊」（全文取自 `IMP-5-lore-prose.md` 第五節的 `police`、`suppress` 散文，每行一段，key 行不放進文件）；原 8.1 順延為 8.3。
- 連結跟著改成 8.3：`WORLD.md`（第 4 節、附錄三處）、`SITES.md`、`CORPORATIONS.md`（兩處）、`NPCS.md`。WORLD 第 4 節那段原文保留（刪了會丟「公家機關只剩兩個、貞網局算企業」等資訊），只加指向 8.1、8.2 的連結。
- `docs/gear/ITEMS.md` 3.1：四列名稱補成「緋櫻義臂・一分咲／三分咲／五分咲／滿開」（牌子緋櫻、部位臂、同表 id `cyb_hizakura_arm_*`，id 不動）。
- `docs/gear/CRAFTING.md` 第 14 節與第 12 節的生體獸耳範例：設計圖 II 級，其餘零件皆 II，但致動器是 `part_ear_muscle_bloom`（III），違反「設計圖等級是零件等級上限」。改成 `part_ear_muscle_seedling`（I；效果「耳朵會動、鎖不住」正好是範例敘述），散文補「耳肌・苗」。
- `DECISIONS.md` 加一筆；`import-plan.md` 的 I11、J4、第 8 節已註記。

## 未動
- `docs/book/` 的 HTML 與 PDF 是 `tools/book/build.py` 產物，內含舊的 8.1 連結；本單不碰 `tools/`，請重新建置。
- `tools/import/lore/prose.json` 的 `new:` 條目沒撤（禁止重跑 lore.py）。

## 拿不準
- Q1（耳肌範例）：選項 (a) 照我改，致動器用 `_seedling`（I）；(b) 範例整個升成 III 級設計圖 `cyb_bio_beast_ear_bloom` 並用 `_bloom`，連同散文「（II 級）…升到 III」改成 III／IV。建議 (a)，改動最小。
