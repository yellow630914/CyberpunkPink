# IMP-36（生成雇主的轉換：`employer_role`）

- 出處：DOWNTIME 4.1a「雇主的兩種寫法」「生成的雇主」；[M7-small-6](M7-small-6.md) 第 3 節 A；[ADR 0062](../adr/0062-生成的雇主employer_role-核心掛點npc.spawn-第一次需要時生一位-舊存檔不補.md)；總指揮審定：不寫 gen。

## 做了什麼

- `tools/import/world_life.py` 的 `convert_jobs`：
  - 「角色：X（生成）」的十三份寫 `employer_role: { title: X }`，不寫 `employer`、不寫 `gen`；`src[jid]['employer_role']` 照記。
  - 階段二、三的 `need.affinity`：有 `employer` 或 `employer_role` 就是 20／40（十九份全部）。`need.extra` 照原樣（問題 Q1 選 (a)，沒動）。
  - 拿掉十三條 engine-gap（`employer：角色：…（生成）`）。檔頭註解同步。
- 轉換器單元測試兩處跟著改（舊測試寫死舊行為）：`tools/import/tests/test_imp33.py`（改成驗 employer_role、無 engine-gap、20／40）、`tools/import/tests/test_world.py` 的 `test_stage_needs`。
- `engine/tests/pending/M7-small-6-import.test.ts` 用 `git mv` 搬到 `engine/tests/features/`（檔頭註解改成「已搬到」）。

## 件數

- job 19 份：固定雇主 6、employer_role 13。
- job.unresolved：47 → 34 條（少 13）。
- 總包 4255 筆不變（all.pack.json）。

## 測試

- `build_all.py`、`count_all.py` 重跑成功。
- `npm run check-pack -- --fill-legacy ../tools/import/out/all.pack.json`：ok、errorCount 0。
- `engine`：`vitest run M7-small-6`：2 檔 26 項過（含搬過去的 5 項）。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：548 項 OK。
- `python3 tools/docs/check.py`：63 個檔案，0 個問題。

## 問題

- 沒有新問題。M7-small-6 的 Q1（五份勢力好感加雇主親密度：目前 (a) 兩個都要）、Q2（gen 不寫）仍待總指揮定案；改了再動轉換器即可。
- 工作樹裡 engine/src、ui/ 的其他修改不是這張單的。

## 總指揮審定（2026-12-05）

- 收下。十三份工作寫成 employer_role，親密度改成 20／40，engine-gap 從 47 條降到 34 條。
- Q1、Q2 在 M7-small-6 已經定案：兩種都留著；先不寫 gen，算近似，列進總表。轉換器不用再改。
- 改了兩個舊測試（test_imp33、test_world 的 test_stage_needs）跟上新行為，收下。
