# DOC-sliceC-2　切片 C 稽核的文件改動（IMP-30 AU1～AU10）

依據：`dev/work/IMP-30.md` 第 4 節與「總指揮審定（2026-12-05）」。只改設計書文件；`python3 tools/docs/check.py`：63 個檔案，0 個問題。

## 1. 做了什麼
- TRADE 第 2 節：件數、`shop_mult`、新增「類別 id」欄與對照說明（AU1～AU4）。
- SITES：月台市加設施「防空室」（AU7）。
- DOWNTIME：7.11 加鏽帶車庫的例外；住處表同步；4.1a 勞軍團 weekday 改 `[4, 5]`（AU8、AU10）。

## 2. 逐列紀錄（出處｜原本｜改成什麼｜為什麼）
1. TRADE 2 資料的寫法｜「引擎資料的 `shop_type` 現在只有 4 種；上表其餘 13 種」｜「現在只有 4 種（市場攤販、原廠直營、骨場、冷庫）；上表 17 列扣掉診所是 16 種，其餘 12 種加 5 個 `_cash` 變體，共 17 筆」｜AU1：實際數字（16−4=12，+5=17）；診所維持是服務，不開 `shop`。
2. TRADE 2 資料的寫法｜「`shop_mult: 1`、`temper` 不寫」｜「`shop_mult` 照 3.2（原廠直營 1.1、黑市 1.3、同人攤與市場 0.9、其他 1）；`temper` 不寫」｜AU2：與 3.2 的店家倍率一致。
3. TRADE 2 表頭與 17 列｜沒有類別 id 欄｜在「收」後加「類別 id（賣／收）」，逐列填入（超商 food、drug、consumable；市場攤販 food、daily、furniture、misc／food、misc；藥局 drug、medicine；診所 —；槍店 weapon、ammo、part、armor／weapon、armor、part；義體店 mech、part、blueprint／mech、part；電器街 electronics、tool／electronics；服飾店 clothing、accessory／clothing；原廠直營 weapon、armor、clothing、accessory、part、blueprint／—；同人攤 part、blueprint、toy、misc／全部 13 類；黑市 weapon、ammo、drug、part／—；骨場 part／misc；冷庫 mech、part／mech、part；帶子街 material／material；扭蛋會館 misc／—；家具行 furniture／furniture；月台市集 food、daily、furniture／—）｜AU3、AU4：值取自轉換器已用的 `tools/import/out/shop_type.json`，類別 id 在 DATA 1656 行（物品類別）與 `engine/data/rules/trade_rules.json`（貿易類別）。
4. TRADE 2 新增一條「類別 id 與等級的對照」｜無｜寫明近似：拋棄號、外皮、纖維不寫；同人件、同人程式、本子 → part、blueprint、toy、misc；「幾乎什麼都收」→ 全部 13 類；違禁品 → weapon、ammo、drug、part（看 `legal`，收贓走 fence）；扭蛋 → misc；月台市集暫借 food、daily、furniture；設計圖授權 I～II 取 3；折抵、人情不是收購，`buys` 空；等級「—」「依店」「不定」一律 `grade_max` 5｜AU3、AU4。
5. SITES 地下層表（月台市一列）｜「…月台市集、不問身分的住處、月台茶攤…」｜加「防空室（住處，`rs_under_bunker`；DOWNTIME 7.2）」｜AU7：`residence.block` 必填；選月台市因為那裡已有「不問身分的住處」、付現金與人情都收、淺層有燈，與表上的隱蔽 5、現金／人情付法最合。
6. SITES 16.3 月台市一列｜「休息（不問身分的住處）」｜「休息（不問身分的住處；防空室，`rs_under_bunker`）」｜AU7：同上，兩處一致。
7. DOWNTIME 7.11 表後｜無例外句｜加「鏽帶的薔薇驛車庫的店面可以開工坊，不受上表『能開在』限制；`shop_ok` 寫 `[workshop]`」｜AU8：原本表上工坊只能開蜂巢、櫻町，與 7.2 車庫「店面只能開工坊」矛盾。
8. DOWNTIME 7.2 住處表（薔薇驛的車庫）｜「店面只能開工坊」｜「店面只能開工坊（7.11 的例外）」｜AU8：兩處一致。
9. DOWNTIME 4.1a（`jb_uso_troupe`；資料表在同一檔，不是別的檔）｜`weekday: [5, 6]`｜`weekday: [4, 5]`（週五、六；引擎 0 是週一）｜AU10：與 4.1 正文「週五、六」一致。`jb_graveyard_cheer` 的 `[6]`（每個週日）本來就對，沒動。

## 3. 問題
- **Q1　LAYOUTS 月台市沒有防空室的 F 標記。** 前因：SITES 現在有防空室設施，但 `docs/content/LAYOUTS.md` 月台市的標記表（F1～F7）沒有它，地圖版面還沒能擺。選項：(a) 轉換器只吃 SITES 的設施清單，先不管版面；(b) LAYOUTS 月台市大廳加一格 F（建議放在「月台與聚落的大廳」F2 旁）。建議 (a)，版面等地圖那一批統一補（本單不碰 LAYOUTS）。
- **Q2　DISTRICTS 表（第 531 行）月台市的設施列也沒列防空室。** 前因：只列了月台市集與不問身分的住處。選項：補一句或不補。建議順手補，由下一張文件單處理。
- **Q3　帝國座 `weekday: [3]`（4.1a）。** 本單沒有要求，沒動。引擎 3 是週四；正文是否也是週四，我沒核對，供總指揮參考。

## 總指揮審定（2026-12-05）

- 收下。
- Q1：照建議，LAYOUTS 月台市的標記等地圖那一批再補。
- Q2：DISTRICTS 第 531 行月台市的設施列已由總指揮補上防空室。逐列紀錄如下：
  - 出處：DISTRICTS 第 531 行
  - 原本：…；不問身分的住處
  - 改成：…；不問身分的住處；防空室（住處 `rs_under_bunker`）
  - 為什麼：和 SITES 一致（AU7）
- Q3：帝國座的 `weekday` 列進白箱測試規劃的核對項，現在不動。
- 轉換器跟進（補回 `rs_under_bunker`、`weekday` 改 `[4, 5]`）之後交 IMP 單。
