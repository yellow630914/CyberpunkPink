# 0ir-I：0ip 小抽驗返工（生圖）

- 來源：`dev/待修清單.md` 0ir 列（生圖三項）。做的人：cpp-ui。不提交；沒有改 `ui/src/stores/engine.ts`。
- 最高準則：不因審核處理玩家匯入的東西；這張沒有碰任何匯入處理。

## 一、每一項怎麼做的

| # | 問題 | 做法 | 改的檔 |
|---|---|---|---|
| 1 | 失敗列沒有「知道了」；設好服務後「還沒有設定生圖服務」仍掛著 | `ImageVersions.vue` 單張失敗列加「知道了」（`data-job-ack`，呼叫 `eng.images.clearJob`）。新 `isStaleNoService(job, routeOk)`（`lib/imageView.ts`）：原因句含「成人場景沒有設定生圖服務」或「還沒有設定生圖服務」，且 `eng.images.route(...)` 現在接得上，就是過期的，`ImageVersions.vue`、`SceneStatus.vue` 不顯示。引擎把沒設服務與 HTTP 500 都標 `errorKind: 'service'`，所以比對原因句 | `ui/src/lib/imageView.ts`、`ImageVersions.vue`、`SceneStatus.vue` |
| 2 | 下載檔名版本是長串數字 | 新 `versionNumber(versions, version)`（同 `versionLabel` 算法，順位從 1），`imageFileName` 改收 `seq`，寫成 `v{序號}`；兩處下載都傳序號 | `lib/imageView.ts`、`lib/fileDownload.ts`、`ImageVersions.vue`、`ImageStudio.vue` |
| 3 | 插圖列變高時「續寫／重寫」擠到右邊 | `IllustrateBar` 根元素在有工作或面板展開時加 `data-wide`；`LogView.vue` 加 `.tools > [data-wide] { flex: 1 1 100% }` | `IllustrateBar.vue`、`LogView.vue` |

## 二、測試

- 新：`ui/tests/image/0ir-i-image-ui.test.ts`。改：`ui/tests/image/0ip-i-image-ui.test.ts`（`imageFileName` 的期望改成 `seq`）。

## 三、新不變式（待編號）

1. （3352）單張失敗列有「知道了」，清掉那一張已結束的工作；沒設服務的失敗句在路由已接得上時不再顯示（日誌最後與單張圖兩處）。測試：`ui/tests/image/0ir-i-image-ui.test.ts`。
2. （3353）下載的圖檔名版本寫該版在清單裡的順位 `v{序號}`，不是時間戳。測試：同上。
3. （3354）有工作或面板展開的插圖列在紀錄的工具列獨佔一行。測試：同上（原始碼檢查）。

## 四、待決定

- 建議引擎替「沒設服務」另給一個 `errorKind`（例如 `no_service`），UI 就不必比對原因句。
- 第 3 項只做了原始碼檢查，沒有在瀏覽器實際看版面。
