# 0ek-1：生圖照 ElondiaRPG 改的第一張（引擎部分）——分鏡與預處理失敗時停下寫原因、AI 全關、寬鬆地讀、成人整則走成人、佇列的檢視

- 上層：工單 0ek（對照 `dev/work/0ek-image-vs-elondia.md` 的 B5、B6、B7、K2、K3、E2、實例 1.1；裁定 R1 見 `docs/log/DECISIONS.md` 2026-12-10）
- 決定與理由：`dev/adr/0110-生圖的分鏡與預處理失敗時停下寫原因-AI全關時立繪照規則組插圖不畫-成人的紀錄整則走成人路由.md`
- 層：L7 外殼（`engine/src/shell/image/`）。**沒有動** `ui/src/stores/engine.ts`（0eh 在用）與任何介面元件；介面的部分由 0ek-2 接（第四節）。
- 存檔格式不變（佇列與版本本來就不進存檔）。

## 一、使用者的實例（1.1）怎麼了

成人場景（主角一人對著直播鏡頭）按「插圖」：分鏡被模型拒絕 → `runTask` 在 `softFail` 加 `onExhausted: 'fallback'` 下回了退路 → `storyboardFallback` 給一張「最後一段之後、場景是地點的標籤」→ 評級 `general` → 照評級走一般路由 → 正向只有畫風加 `cyberpunk city, neon signs, rainy street, night`；確認畫面照舊寫「預處理好了」。玩家看不到任何原因。

## 二、改了什麼

### `engine/src/shell/image/tasks.ts`

- 兩個任務改成 `output: 'text'`、`onExhausted: 'wait'`（失敗不自動用規則組）；`storyboardFallback`、`POSITIVE_MAX` 拿掉。`storyboard.fallback` 只交 `{ images: [] }`（介面要求每個任務有，GameImages 不用它）。`image_prompt.fallback` 照舊是規則組（`imagePromptFallback`），只剩 AI 全關時的立繪用。
- 新的純函式（都從 `engine/src` 匯出）：
  - `extractStoryboardJson(text)`：照 Elondia 的 `extractSceneJson`。回 `{ ok: true, raw, truncated }` 或 `{ ok: false, problem: 'empty' | 'not_json' | 'truncated', excerpt? }`。
  - `checkStoryboard(raw, input)`：照 `parseScenePlans`、`parseScenePlan`，**略過**不合的那一張或那個人；一張都沒有才不過。人物的 `ref` 也照名字認（`StoryboardInput.cast[].name`，GameImages 從人物資料的 `name` 填）。位置換成 left、center、right（照 `positionCenter`；認不得或沒寫是 center），兩個人同一邊時拉開。評級認不得當 `general`、超過上限夾下來（夾值的提醒照舊）。
  - `readStoryboard(raw, input)`：文字先取 JSON 再讀；截斷而留下幾張時多記一筆「分鏡的回覆被截斷了，只畫寫完的那幾張。」。
  - `storyboardProblemOf(text)`：最後一次回覆是哪一種讀不出來（GameImages 寫原因用）。
  - `cleanTags(text)`：照 Elondia 的 `cleanTags`。`readImagePrompt(raw, mode)`：`{ "positive": … }` 取那一欄，否則整段；`tags` 模式再過 `cleanTags`。
  - `STORYBOARD_AI_ERRORS`：帶進下一次請求、給 AI 看的錯誤句。

### `engine/src/shell/image/report.ts`

- `reportRoute(r)`：成人的紀錄（`r.adult === true`）是 `adult`，其餘 `general`（K2）。

### `engine/src/shell/image/queue.ts`

- `ImageErrorKind = AiErrorKind | 'service' | 'ai_off' | 'no_source'`；`ImageJob.errorKind` 用它。`enqueueFailed(spec, reason, kind = 'service')`。`ImagePrepareResult` 的失敗多 `kind`，佇列照它記（沒寫是 `service`）。
- `ImageJob.prep?: 'ai' | 'rules'`（`ImagePrepared.prep` 帶進來；`retry({ fresh: true })` 清掉）、`ImageJob.part?: { n, of }`（`expand` 時填）。快照還原時形狀不對的丟掉。
- `ImageJobView` 多：`errorKind`、`prep`、`part`、`ahead`（排隊的：佔著名額的＋排在前面的排隊工作；等空位而且知道服務的：同一個服務正在生成的＋排在前面、等同一個服務的）、`batch`（scenes 展開之後：`{ done, failed（含取消）, total }`）。`ahead`、`batch` 只在檢視裡算，不存。
- `queueAheadText(ahead)`、`sceneProgressText(done, total)`：照 Elondia 的兩句。

### `engine/src/shell/image/images.ts`

- 常數：`SCENES_NEED_AI`、`ADULT_SCENES_NO_SERVICE`；型別 `ImageBlock { reason, kind }`。
- `illustrateBlock(reportId?)`（公開）：照順序回第一個擋住的原因：紀錄不在或被收回（`REPORT_MISSING`）→ 生圖服務（成人的紀錄看成人路由，沒設定好是 `ADULT_SCENES_NO_SERVICE`；一般的沒有是「還沒有設定生圖服務。」）→ AI 全關（`SCENES_NEED_AI`，`ai_off`）。沒給 `reportId` 只看一般的服務與 AI。**分鏡的文字來源不在這裡擋**（照 Elondia：按下去才說原因）。
- `illustrate()`：工作的路由照 `reportRoute`；`illustrateBlock` 擋住時直接失敗（帶分類）。
- 預處理（`imagePrompt`）：AI 全關時立繪照規則組（`prep: 'rules'`），分鏡裡的人物回 `SCENES_NEED_AI`；文字來源沒設定好回 `no_source`；跑 `runTask`（不帶 `softFail`），成功是 `prep: 'ai'`，失敗照 PROMPTS 10.3 節的表寫原因。立繪、插圖的那一張失敗就整張失敗，不送生圖。
- 分鏡（`prepareScenes`）：先看 `illustrateBlock`、文字來源，再跑 `runTask`；失敗照表寫原因，不展開。展開的每一張路由都是 `reportRoute(r)`。
- `prepareScene`：AI 全關時（分鏡之後才關、或重試時）失敗 `SCENES_NEED_AI`；成功帶 `prep: 'ai'`。
- `observe()`（自動）：照 Elondia 的 `autoAllowed`，不能畫時默默不排：插圖要 `illustrateBlock` 沒擋而且分鏡的文字來源用得上；立繪要 AI 全關（規則組）或預處理的文字來源用得上。
- `preview()`（試跑）：scenes 的路由照 `reportRoute`；失敗只回 `{ ok: false, reason }`。

### 設計書

- PROMPTS 10.2（成人的紀錄整則走成人、成人路由沒設定好時整則不畫）、10.3（任務表分「AI 全關時」與「失敗時」兩欄、失敗原因的表、`submit_storyboard` 的寬鬆讀法、預處理只整理形狀）、10.5（給介面的檢視）、10.7（自動在不能畫時不排）；第 7 節任務表 `storyboard` 那一列。
- AI_TASKS 4.6 生圖那一列；DATA 16 佇列快照那一列。

## 三、失敗的原因（給玩家看的句子）

〈哪裡〉：一般的是「AI 工坊「模型與路由」裡「紀錄插圖的分鏡」」或「…「生成立繪、紀錄插圖」」；成人的（成人的紀錄、選了成人的立繪）是「設定「成人路由」裡「成人的圖像」」。〈名字〉是那個來源的名字。

| 情況 | 分鏡 | 預處理 | `errorKind` |
|---|---|---|---|
| 來源沒設定好 | 整理插圖的分鏡要用〈哪裡〉的模型來源（〈名字〉），還沒設定好。 | 預處理要用〈哪裡〉的模型來源（〈名字〉），還沒設定好。 | `no_source` |
| 被拒 | 整理分鏡的 AI 拒絕了這次請求（〈名字〉：〈類別〉）：可能被模型拒絕（成人內容）。可以換〈哪裡〉的模型來源。 | 預處理被模型拒絕了（〈名字〉：〈類別〉）：可能被模型拒絕（成人內容）。可以換〈哪裡〉的模型來源。 | `refusal` |
| 空的 | 整理分鏡的 AI 回覆是空的（〈名字〉）：可能被模型拒絕（成人內容）或輸出額度被思考用完。可以換〈哪裡〉的模型來源，或調高它的輸出上限。 | 模型沒有回傳預處理的結果（〈名字〉）：（同左） | `validation` |
| 不是 JSON | 整理分鏡的 AI 沒有回傳 JSON（〈名字〉）：「前 80 字…」 | — | `validation` |
| 截斷、一張都沒寫完 | 整理分鏡的 AI 回覆被截斷了（〈名字〉，輸出額度不夠）：可以調高〈哪裡〉的模型來源的輸出上限，或少畫幾張。 | — | `validation` |
| 沒寫出畫面 | 整理分鏡的 AI（〈名字〉）沒有寫出畫面（scene）。 | — | `validation` |
| 其他 | 整理分鏡失敗（〈名字〉）：〈錯誤〉 | 預處理失敗（〈名字〉）：〈錯誤〉 | 錯誤的分類 |
| AI 全關 | AI 全關時不畫紀錄插圖：插圖要用 AI 整理分鏡。到設定打開 AI 才能畫（立繪照樣可以畫，用規則組）。 | （立繪照規則組，不失敗） | `ai_off` |
| 成人的紀錄沒有成人的生圖服務 | 這段是成人的紀錄，整則的插圖都走成人的生圖服務。成人場景沒有設定生圖服務。到設定的生圖「路由」選一個收成人內容的服務。 | — | `service` |

## 四、給 0ek-2（介面）的接口

全部在 `game.images`（`GameImages`）與它回的檢視上，介面經 store 讀：

- **按鈕灰掉**：`illustrateBlock(reportId?)` → `{ reason, kind } | null`。現在 `IllustrateBar.vue` 只看 `images.route('general')`；要改成看這個（AI 全關、成人的紀錄沒有成人服務都會灰掉）。工作失敗時 `error` 就是同一句。
- **排隊**：`ImageJobView.ahead` + `queueAheadText(ahead)` →「排隊中（前面還有 N 張）…」／「排隊中…」。只有 `queued`，與 `waiting` 而且已經知道服務的有 `ahead`。
- **一則紀錄的進度**：scene 的 `part: { n, of }`（「第 n／of 張」）；scenes 母工作的 `batch: { done, failed, total }` + `sceneProgressText(done, total)` →「生成插圖中（k／N）…」。
- **確認畫面**：`ImageJobView.prep`（`ImageJob.prep`）：`ai` 照舊寫「預處理好了，等你確認。」；`rules` 要換一句（例：「用規則組組好了（AI 全關），等你確認。」）。只有 AI 全關時的立繪會是 `rules`。
- **失敗的分類**：`errorKind`：`no_source`、`refusal`、`validation` 等可以帶一顆「去設定」的連結（〈哪裡〉已經寫在原因裡）；`ai_off` 連到 AI 的總開關。
- **設定頁的說明**：`ImageSourceEditor.vue` 路由的 Hint「成人沒有設定時，那幾張會失敗並說明原因」要改成「成人的紀錄整則不畫，並說明原因」。
- 介面測試 `ui/tests/image/M7-ui-image-b.test.ts` 已經改了 5 則（`setup({ ai: true })`，見第六節）；0ek-2 加的介面測試可以照這個寫法。

## 五、不變式（2971～2978）

- **2971**：AI 開著時，分鏡或預處理沒有結果（被拒、回覆是空的、讀不出來、截斷而一張都沒寫完、連線錯誤）→ 那張工作停在 `failed`，`error` 是給玩家看的原因（含來源的名字），`errorKind` 是錯誤的分類；不展開分鏡、不送任何生圖請求、不用規則組；`retry` 回到排隊、重新跑。
- **2972**：AI 開著而預處理或分鏡的文字來源用不上（`hub.resolve` 是 null）→ 工作失敗、`errorKind` 是 `no_source`，文字與生圖的請求都不送。
- **2973**：AI 全關時：立繪照規則組，`prep` 是 `rules`、正向等於畫風＋`imagePromptFallback`＋固定標籤，不送文字請求；`illustrateBlock` 回 `SCENES_NEED_AI`（`ai_off`），`illustrate` 直接失敗、不送任何請求；自動插圖不排；分鏡之後才關 AI 的那幾張也失敗（同一句）。
- **2974**：成人的紀錄（`report.adult`）整則走成人：scenes 與每一張 scene 的 `route` 都是 `adult`，分鏡與每一張的 `image_prompt` 請求都帶 `adult`，生圖只送成人路由的服務。成人路由沒設定好（沒設、接不上、不收成人）→ `illustrateBlock` 回 `ADULT_SCENES_NO_SERVICE`，整則失敗，不送分鏡、不送生圖。
- **2975**：`checkStoryboard` 過了的結果：每張 `after` 在 1～段數、不重複、照順序；張數 1～`count`；`scene` 不空；評級不超過上限；人物最多 4 個、`ref` 在候選名單裡、不重複、`position` 是 left、center、right 之一、`prompt` 不空。（性質測試）
- **2976**：`cleanTags` 冪等，結果沒有空的標籤、沒有不分大小寫重複的標籤；`extractStoryboardJson` 對任何文字都不丟錯。（性質測試）
- **2977**：檢視的 `ahead`：`queued` 的等於佔著名額的（預處理、等空位、生成中）加排在它前面的 `queued`；`waiting` 而有 `source` 的等於同一個服務 `render` 的加排在它前面、同一個服務 `waiting` 的。scenes 展開的 `part.n` 從 1 連到 `part.of`；母工作的 `batch.done + batch.failed ≤ batch.total`。
- **2978**：`prep`：AI 預處理過的立繪與插圖是 `ai`；AI 全關時的立繪是 `rules`；微調、進階（studio）沒有；`retry({ fresh: true })` 清掉。

## 六、測試

- 新：`engine/tests/shell/0ek-1-image-failures.test.ts`（21 條）：分鏡被拒（含重試後照畫）、空的、不是 JSON（含錯誤句帶進下一次請求）、截斷（一張都沒寫完／寫完一張）、連線錯誤、沒有來源（一般與成人路由的說法）；預處理被拒（含重試、`prep: 'ai'`）、空的、沒有來源；一張插圖裡人物的預處理被拒（那一張失敗、其餘照畫、`part`、`batch`）；AI 全關（立繪 `prep: 'rules'`、插圖擋下、自動不排、分鏡之後才關 AI）；寬鬆地讀（程式碼框、`after` 寫成文字、多餘的逗號、寫名字、位置）、標籤去重、純函式；成人的紀錄整則走成人、`illustrateBlock`；`ahead`、`part`、`batch`、快照；性質 E、F。
- 改：`engine/tests/shell/M7-image-core.test.ts` 6 則，每則上面註明原因：
  - 「storyboard 的檢查」：嚴格改寬鬆（略過不合的，一張都沒有才不過）。
  - 「AI 關著」：插圖不畫（`SCENES_NEED_AI`），立繪照規則組（結果和以前一樣）。
  - 「成人的紀錄」：整則走成人（K2）。
  - 「成人路由沒設」：整則失敗、什麼請求都不送（K2）。
  - 「回退」「auto.scenes」：AI 全關時插圖不畫，改用假的文字服務；auto.scenes 多一段「AI 全關時不排」，分鏡照要的張數（2）畫。
- 改：`ui/tests/image/M7-ui-image-b.test.ts`：`setup` 多一個 `ai` 選項；5 則畫插圖的測試改成 `setup({ ai: true })`（示範模式的假文字服務），其中一則的名字從「分鏡的退路是最後一段之後」改成「假的分鏡放在最後一段之後」。
- 跑過：`tests/shell/0ek-1-image-failures.test.ts` 加 `M7-image-core.test.ts` 69 條過；其他碰到生圖的引擎測試 11 檔 222 條過；介面 `ui/tests/image` 79 條過（另跑過 log、gaps、wire 碰到插圖的三檔）；`tests/smoke` 37 檔 460 條過；`npm run layers` 30 條過；`npx tsc --noEmit`：src 0 錯，0ek-1 與生圖的檔案 0 錯（tests 另有 36 個錯，在這張單沒碰的 14 個測試檔裡，是既有的）；`python3 tools/docs/check.py` 0 個問題。

## 七、和 Elondia 還不同的地方

1. **自動重試**：我們的文字任務照設定的重試次數重試格式與驗證的錯誤（錯誤句帶進下一次請求）；Elondia 只叫一次。保留（我們獨有，重試能救回一部分寫壞的回覆）。被拒不重試，和 Elondia 一樣停下。
2. **成人的生圖服務**：Elondia 沒設成人服務時，成人的紀錄用立繪的服務（ChatGPT 例外）；我們要明確設成人路由，沒設就整則報錯。屬裁定 R3／對照表 K1（「紀錄插圖另外指定服務」），留給 0ek 之後的單。
3. **預處理的次數**：我們一張插圖裡每個人物各跑一次 `image_prompt`（N+1 次）；Elondia 一張圖一次。另一張單。
4. **每個服務的「不預處理」**：Elondia 每個服務可以選；我們只有 AI 全關時的立繪等於「不預處理」（R1）。另一張單。
5. **位置**：Elondia 只認 left、center、right；我們照原有的 `positionCenter` 也認「左」「右邊」「中間」這類中文（更寬鬆，不會讓 AI 寫中文時全部擠到中間）。
6. **分鏡的按鈕**：Elondia 只在沒有生圖服務時灰掉；我們照 R1 在 AI 全關時也灰掉，成人的紀錄沒有成人服務時也灰掉（Elondia 會改用一般服務，見第 2 點）。

## 八、請測試 session 重驗（瀏覽器）

1. **使用者的實例**：示範或正式模式，AI 開著，分鏡的來源用一個會拒絕成人內容的模型；成人場景的紀錄按「插圖」→ 工作停在失敗，原因寫「整理分鏡的 AI 拒絕了這次請求…可能被模型拒絕（成人內容）…可以換…的模型來源」或「回覆是空的…」；**沒有**畫出只有畫風加 `cyberpunk city, neon signs, rainy street, night` 的圖；按重試會再跑分鏡。
2. **AI 全關**：插圖按下去直接失敗，原因「AI 全關時不畫紀錄插圖…」；自動插圖開著也不會排出任何工作；立繪照樣畫得出來（標籤來自標籤對照）。（按鈕灰掉要等 0ek-2。）
3. **成人路由沒設**：成人的紀錄按「插圖」→ 整則失敗，原因「這段是成人的紀錄，整則的插圖都走成人的生圖服務…」；生圖服務沒有收到任何請求。設好成人路由後，同一則所有插圖都走成人的服務（`general` 評級的那一張也是）。
4. **正式模式沒填文字的金鑰**：AI 開著、生圖服務設好，按「插圖」→ 原因「整理插圖的分鏡要用 AI 工坊「模型與路由」裡「紀錄插圖的分鏡」的模型來源（主力），還沒設定好。」
5. **寬鬆地讀**：用真 AI 畫一則三、四張的插圖；分鏡回覆帶程式碼框或說明也畫得出來；預處理回的標籤沒有重複。
6. 「前面還有幾張」「第幾張／共幾張」「預處理好了／用規則組組好了」等介面上的字要等 0ek-2 才看得到（引擎的檢視已經帶了）。
