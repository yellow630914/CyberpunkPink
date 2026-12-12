# 0ek-C：ComfyUI 設定組補欄位、小頭像（0ek-12 併 0ek-13）

- 來源：`dev/work/0ek-image-vs-elondia.md` 第 5 節的 0ek-12、0ek-13，對照項 J4、G1。
- 負責：cpp-ui。**沒有動 `ui/src/stores/engine.ts`**（小頭像只讀既有的 `eng.images.portraitKey`、`view`、`urlOf`、`ensureUrl`、`load`）。
- 測試：`ui/tests/image/0ek-c-comfy-avatar.test.ts`（23 個）；舊測試 `ui/tests/ai/M7-image-comfy.test.ts` 兩處照新行為改（匯入帶進負面、自訂流程的負面接在遊戲的前面）。

## 1. 做法

### 0ek-12（J4）

設定組（`ComfyProfile`，存在 `ImageSource.options`）補五樣：

| 欄位 | 意思 |
|---|---|
| `prefix` | 固定前綴，接在遊戲組出來的提示詞前面；後面接開著的 LoRA 的觸發詞 |
| `negative` | 這一組自己的負面，接在遊戲的負面前面（兩段一樣只留一段） |
| `width`、`height` | 這一組固定的尺寸；0 是沒設，照遊戲的尺寸。兩個都有值才算，取 8 的倍數（MOSS 取 16） |
| `loras[].trigger` | LoRA 的觸發詞 |
| `outputNode` | 自訂流程：從哪個節點拿成品圖 |

- 前綴、負面在 `buildComfyGraph` 一處套用，所以設定頁的「檢查」與真的送出一致。MOSS 的正向是版面 JSON：前綴接在版面的描述（caption）前面，高解析的第二遍也有；不接在 JSON 前面。內容原樣，不檢查（最高準則）。
- 尺寸：遊戲的尺寸是引擎（提示詞組的 `sizes`）決定、再照能力表夾進去的；設定組沒有別的辦法蓋過它，所以「設了寬高」就是能力表的 `sizes` 變成 `{ fixed: [這個尺寸] }`，這個來源所有的圖（立繪、插圖）都用它。自訂流程只在有 `%width%`、`%height%` 時才用設定組的尺寸；寫死尺寸的流程照它自己的。
- 輸出節點：只有自訂流程用。`pickOutput` 改成照 Elondia：指定的節點有圖就用；沒指定拿有存到 output 的節點裡**最後一個**（原本拿第一個，會拿到修復前的圖）；都沒有才拿最後一個預覽。指定的節點不在工作流程裡，設定頁提醒。
- 匯入：轉成設定組時讀負面（寫死的文字，或從別的節點接過來的文字欄；已經是 `%佔位%` 的不讀）與空白潛空間的寬高。存成自訂流程時，負面文字換成 `%negative%` 之前先留在設定組的負面欄（不然就丟了）；尺寸不固定。
- 設定頁（`ComfyPanel.vue`）：新的一節「固定前綴、負面、尺寸」（前綴、負面、寬、高、四個尺寸預設、「照遊戲」）、LoRA 每列一個觸發詞欄、自訂流程的輸出節點欄。

### 0ek-13（G1）

- 新元件 `ui/src/components/image/PortraitAvatar.vue`：有目前那一版立繪就顯示（裁上半身），沒有顯示名字第一個字。三個尺寸 `sm`／`md`／`lg`。**只讀圖庫，不生圖。**純整理在 `ui/src/lib/avatarView.ts`（第一個字、主體：主角 `player`、其他 `npc`）。
- 用在：`PartyRow.vue`（隊伍）、`people/PersonRow.vue`（附近的人；有具名的人才用，路人還是原本的剪影）、`RelationsDialog.vue`（清單與詳情）、`RosterDialog.vue`（成員卡與候選人卡）。
- 隊員的角色卡的立繪框：名冊的成員卡多一個「立繪」鈕，展開 `PortraitFrame`（小的，和關係詳情同一個元件、同一個主體 `npc`）。主角的角色卡原本就有。

## 2. 改了哪些檔

- `ui/src/ai/image/comfyProfile.ts`、`comfy.ts`、`comfyImport.ts`
- `ui/src/components/image/ComfyPanel.vue`、新檔 `PortraitAvatar.vue`
- 新檔 `ui/src/lib/avatarView.ts`
- `ui/src/components/PartyRow.vue`、`ui/src/components/people/PersonRow.vue`、`ui/src/dialogs/RelationsDialog.vue`、`ui/src/dialogs/RosterDialog.vue`
- 測試：新檔 `ui/tests/image/0ek-c-comfy-avatar.test.ts`；`ui/tests/ai/M7-image-comfy.test.ts` 兩處

## 3. 新不變式（待編號；每條有測試）

1. （3269）設定組的前綴、開著的 LoRA 的觸發詞、負面原樣接進送出的提示詞：正向是前綴、觸發詞、遊戲的提示詞，負面是這一組的接在遊戲的前面；MOSS 的前綴進版面的描述不進 JSON 前面；不檢查內容。測試：「固定前綴與觸發詞接進提示詞」「負面提示詞」。
2. （3270）設定組設了寬高，能力表的尺寸就只有這一個（自訂流程要有 `%width%`、`%height%`）；沒設照原本的範圍；寬高缺一個算沒設。測試：「寬高變成能力表的固定尺寸」「設定組的新欄位」。
3. （3271）自訂流程指定了輸出節點且那個節點有圖就拿它；沒指定拿有存檔的輸出裡最後一個，不是第一個。測試：「輸出節點與挑成品圖」。
4. （3272）匯入轉成設定組帶進負面與尺寸、不帶正向提示詞；存成自訂流程時負面留在設定組的負面欄。測試：「匯入帶進負面與尺寸」。
5. （3273）小頭像只讀圖庫、不生圖：沒有立繪顯示名字第一個字；隊伍、人物、關係、名冊清單都用它。測試：「小頭像的整理」「小頭像元件與用到它的清單」。

## 4. 待決定

- 尺寸：Elondia 的設定組尺寸是「遊戲沒指定時的預設」，我們的遊戲總是指定，所以只能做成「固定尺寸」。填了以後立繪與插圖同尺寸（插圖通常要橫的）。想要立繪與插圖分開的話，要引擎的能力表分種類（引擎的單）。匯入會把工作流程的空白潛空間尺寸帶進來，等於匯入後預設就固定尺寸（設定頁有「照遊戲」可清掉）。
- 預設值：新設定組的前綴與負面是空的（Elondia 預設有一長串品質標籤與負面；我們的畫風與負面由引擎的提示詞組接，不重複放）。
- PROMPTS 10.4 還寫「設定組沒有固定前綴、負面、尺寸、LoRA 觸發詞欄」，要改寫（0ek-0 的範圍，交給 cpp-architect）。
