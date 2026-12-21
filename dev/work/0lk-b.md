# 0lk-B：過於白話的標題盤點與改名提案

- 只盤點，沒有改任何程式。「我的車」「車店與我的車」由另一張單改成「車庫與機甲」，這裡不列。
- 範圍：視窗標題（`stores/ui.ts` 的 `DIALOG_TITLES`、`<Dialog title>`）、頁簽名、區塊標題（`class="h"`、`h2`～`h4`、`summary`）、工具列與選單、入口按鈕。不含內文、Hint、日誌、AI 文字。
- 「測試」欄是 `ui/tests` 與 `ui/src` 的 `*.test.ts` 裡出現該字串的檔案數（含部分內文巧合，純看字串）；「UI.md」欄是 `docs/art/UI.md` 提到該字串的行數。`這一週／這一場／這一回合／這一件` 這類通用字樣的數字含大量內文，實際斷言標題的少很多，改之前要逐檔看。
- 判斷基準：好的範例是名詞化、簡潔、有遊戲感（人脈、媒體、技能樹、背包、接入點、寄放處）。扣分的是口語句（你在這裡、現在能對…做的事）、問句（怎麼付、誰去）、「這一〇」「我的〇」。

## 一、已經不錯的（先講結論，不用動）

工具列：地圖、角色、背包、技能樹、人脈、備忘錄、組裝、媒體、契約。選單：設定、讀檔與存檔、每週帳單、備忘錄、回退一步、回標題。視窗標題大多是名詞：背包、角色與義體、診所、暗礁、牆報板、拍賣行、委託台、機甲整備、染色、頻道、社群、人脈、媒體。頁簽：角色（概要／身體／裝備／內海／橋／成人）、診所（安裝／拆下／換零件…）、委託（接案／踩點／召集／結算）、機甲（機庫／備援路線／出發前）都簡潔。

## 二、建議改（明顯白話）

### 主畫面、地圖

| 位置 | 目前 | 建議 | 理由 | 測試 | UI.md |
|---|---|---|---|---|---|
| `components/BlockPanel.vue:65`（街區右欄頂） | 你在這裡 | 所在／街區  **【跳過：BlockPanel.vue 另一張單在改】**| 對話句，而且底下第一列就是「位置」，重複；右欄其他區塊都是名詞 | 2 | 0 |
| `components/commission/RunHere.vue:106`（副本中，這一段） | 現在做完的話 | 結算預估／預估結算  **【已改】**| 底下內容是預估評價與歷練點，是結算預覽 | 1 | 0 |
| `dialogs/ScanDialog.vue:38,46,53`（掃橋） | 身上會被掃到的東西／讀到你身上的／怎麼過 | 可被掃描／掃描結果／過關方式  **【已改：可被掃描／掃描結果／過關方式】**| 三個都是口語長句；掃橋是內海味很重的場面，標題該短 | 2／1／3 | 0／0／1 |

### 委託、契約

| 位置 | 目前 | 建議 | 理由 | 測試 | UI.md |
|---|---|---|---|---|---|
| `components/commission/TakePanel.vue:159` | 這件事對你的帳 | 帳目／損益  **【已改】**| 口語；內容是勢力、報酬、風險的對照 | 1 | 1 |
| `components/commission/TakePanel.vue:132` | 怎麼付 | 付款  **【已改】**| 問句當標題 | 3 | 3 |
| `components/commission/ScoutTab.vue:117` | 誰去 | 人選／出動  **【已改】**| 問句 | 2 | 1 |
| `components/commission/ScoutTab.vue:82` | 揭開之後，副本長這樣 | 副本預覽／揭開預覽  **【已改】**| 整句話 | 1 | 0 |
| `components/commission/ScoutTab.vue:96` | 選一種手段・對 DC… | 手段・DC…  **【已改】**| 指令句；踩點的「手段」已是常用詞 | 1 | 0 |
| `components/commission/StageDialog.vue:154` | ① 這一段走哪一面 | ① 選面  **【已改】**| 問句，且步驟條已經用「選面」 | 1 | 0 |
| `dialogs/contract/HolderPanel.vue:88`（路徑 `components/contract/HolderPanel.vue`） | 現在能對〇〇做的事 | 指令／可下的指令  **【已改】**| 最長最口語的一條；同一張卡的另一半叫「指令佇列」，名字對得上 | 1 | 1 |
| `dialogs/ContractDialog.vue:23,24` 頁簽 | 你身上的契約／你是持約人 | 被約／持約（或「受約」「持約」）  **【已改：依使用者指定改為「契約」／「持約」】**| 兩個都是句子；視窗標題已經是「契約」，頁簽只要點出你站哪一邊 | 2／5 | 0 |

### 角色、身體、背包周邊

| 位置 | 目前 | 建議 | 理由 | 測試 | UI.md |
|---|---|---|---|---|---|
| `dialogs/character/BodyTab.vue:103` | 身上生效的效果 | 生效中／狀態  **【已改】**| 「身上…的…」；內容是狀態列表 | 1 | 1 |
| `components/scene/MountList.vue:16` | 掛在身上的東西 | 掛載  **【已改】**| 口語；對應的旁邊標籤已經是「掛著」「鏡頭」 | 3 | 0 |
| `components/creation/OwnedList.vue:25` | 身上已經有的 | 持有／現有  **【已改】**| 建角第 6、9 步 | 9 | 1 |
| `components/PendingParts.vue:34` | 等著交貨 | 待交／待交貨  **【已改】**| 口語動詞句；組裝／委託台共用 | 4 | 0 |

### 人脈、社群、媒體

| 位置 | 目前 | 建議 | 理由 | 測試 | UI.md |
|---|---|---|---|---|---|
| `dialogs/SocialDialog.vue:86` | 城裡在傳你的事 | 風聲／傳聞  **【已改】**| 一整句；賽博龐克常用「風聲」 | 3 | 1 |
| `dialogs/SocialDialog.vue:74` 頁簽 | 我的貼文 | 發文／自己的貼文  **【已改】**| 「我的〇」；使用者已點名這種寫法 | 2 | 2 |
| `components/PartWindow.vue:52` | 勢力的窗口 | 勢力窗口  **【跳過：PartWindow.vue 另一張單在改】**| 多一個「的」；使用者在別張單說要讓它獨立成頁簽，改頁簽時順便定名 | 2 | 0 |
| `dialogs/RelationsDialog.vue`／`TalkDialog.vue:204` | 共同記憶 | （保留）  **（保留，無動作）**| 見第四節 | | |
| `dialogs/TalkDialog.vue:197,319` 視窗標題 | 和〇〇說話／和 NPC 說話 | 交談・〇〇／交談  **【已改：標題「交談・〇〇」、DIALOG_TITLES「交談」】**| 「說話」像旁白；fallback「NPC」是跳出世界的詞，玩家看不該有 | 9（含內文）／2 | 5／2 |

### 輿論戰、戰鬥、場景的空狀態與結語

| 位置 | 目前 | 建議 | 理由 | 測試 | UI.md |
|---|---|---|---|---|---|
| `components/combat/BattleBoard.vue:89` | 先建好角色再來 | 還沒有角色  **【已改】**| 口語叮嚀；其他空狀態用名詞性陳述 | 1 | 0 |
| `components/combat/BattleBoard.vue:99` | 現在沒有進行中的戰鬥 | 沒有戰鬥  **【已改】**| 太長 | 1 | 0 |
| `components/combat/DefeatPanel.vue:81` | 要看戰敗事件嗎？ | 戰敗事件  **【已改】**| 問句，按鈕本身已經說明可看可略過 | 1 | 0 |
| `components/combat/DefeatPanel.vue:96` | 別的辦法 | 其他出路  **【已改】**| 口語 | 2 | 0 |
| `components/opinion/OpLost.vue:16` | 這一場沒有贏下來 | 輿論戰失利／落敗  **【已改】**| 口語，且「這一場」 | 1 | 0 |
| `components/scene/SceneDebrief.vue:27` | 這一場結束了：〇〇 | 收場・〇〇  **【已改】**| 口語＋冒號句 | 4 | 0 |
| `components/opinion/SelfStart.vue:65` | 自己發起一場輿論戰 | 發起輿論戰  **【已改】**| 太長 | 2 | 0 |
| `components/opinion/PrepPanel.vue:77,88,95` | 誰坐編輯台／開場會是什麼／帶哪些料 | 編輯台／開場／帶料（或「牌庫」）  **【已改：編輯台／開場／帶料（旁邊都有 ?）】**| 三個都是問句 | 2／1／1 | 1／1／1 |

### 其他

| 位置 | 目前 | 建議 | 理由 | 測試 | UI.md |
|---|---|---|---|---|---|
| `components/live/SlotForm.vue:125`、`LiveGo.vue:78` | 用哪個鏡頭開播 | 鏡頭  **【已改】**| 問句；Hint 標題已經叫「鏡頭」 | 2 | 0 |
| `components/live/SlotForm.vue:105` | 想怎麼播（選填） | 方式（選填）／風格（選填）  **【已改】**| 問句 | 1 | 0 |
| `components/live/LiveGo.vue:63` | 這一場的目標・開播時就定好 | 直播目標  **【已改】**| 整句；Hint 標題已經是「直播目標」 | 見 `LiveGoals` | 0 |
| `components/live/LiveGoals.vue:69` | 開播時就定好 | 直播目標  **【已改】**| 同上，兩處用同一個名字最清楚 | 同上 | 0 |
| `components/abilities/OutOfFight.vue:40` | 戰鬥外的準備 | 備戰  **【已改】**| 長；Hint 標題已經是「預備與姿態」 | 1 | 0 |
| `components/garage/ChangePanel.vue:37` | 放在哪 | 存放  **【已改】**| 問句 | 2 | 2 |
| `components/BlockPanel.vue:65` 以外的「這裡」類 | （見第三節） |  **（無動作）**| | | |

## 三、可改可不改

| 位置 | 目前 | 候選 | 為什麼只算「可以」 |
|---|---|---|---|
| `screens/MainScreen.vue:622,291`、`SiteScreen.vue:152`、`SubnetScreen.vue:291`、`OutsideScreen.vue:125`、`home/HomeSidePane.vue:26` | 這裡（：名稱） | 保留，或「所在：名稱」 | 「這裡」是整個互動規則（到了就列選單、按 E 做預設）的名字，UI.md 與測試大量使用（tests 428 檔含這兩字，UI.md 59 行，多半不是標題），而且帶了名稱就不模糊。全改成本最高、收益最小 |
| `dialogs/RestDialog.vue:63` | 休息與住處 | 住處 | 兩個名詞，不算白話；但視窗內分「住處／睡一覺／喘口氣／租房」，用「住處」更乾淨。測試 5、UI.md 1 |
| `dialogs/RestDialog.vue:84,102` | 睡一覺／喘口氣 | 休眠／小憩 | 口語但是動作按鈕，玩家一看就懂，寫成「休眠」反而冷。測試很多（數十檔，含內文） |
| `dialogs/DiveDialog.vue:69` | 潛入與登出 | 接入 | 已是名詞並列，只是長 |
| `dialogs/SaveDialog.vue:116` | 讀檔與存檔 | 存檔 | 頁簽已有「存檔」，兩者會重名，所以不建議；現狀不算錯 |
| `dialogs/PackReportDialog.vue:29` | 世界包與載入報告 | 載入報告 | 長，但是技術面的視窗，玩家少看 |
| `dialogs/SceneSplitDialog.vue:50` | 手動分段插圖 | 分段插圖 | 同上 |
| `dialogs/WorkDialog.vue:83`、`LessonDialog.vue:13` | 打工／上課 | 零工／課程 | 遊戲內的現成詞，不是壞事；有需要再統一 |
| `dialogs/CurtainDialog.vue:28` | 面談／口味單／報名／帳與母帶 | （保留） | 是簾後館的行話，有風格 |
| `components/scene/SceneNightLog.vue:18` | 夜課的功夫 | 夜課技藝 | 「功夫」稍口語，但有味道。測試 2 |
| `components/commission/RunHere.vue:60,77,88` | 身邊上鎖的門／看得到的監視器／看得到的守衛 | 鎖門／監視器／守衛 | 「看得到的」是在告訴你視野規則，但標題可以簡短、規則放 Hint |
| `components/commission/RunHere.vue:101,114,125` | 輿論戰的結果／拿到的連動／輔助面的人 | 輿論結果／連動／輔助面 | 同上，去掉動詞 |
| `components/commission/StageDialog.vue:139` | 上一段做完了：第 N 階段… | 上段結算 | 口語；但在步驟條裡已經有固定名稱，測試 4、UI.md 4，改成本略高 |
| `components/quest/QuestCellPopover.vue:37` | 這一格還有 | 同格 | 「這一格還有」是接清單的語氣，但在小彈窗裡很自然 |
| `screens/MainScreen.vue:667` | 這一格的人 | 同格的人 | 測試 4，沒有實質差別 |
| `dialogs/MemoDialog.vue:46`（指南分頁頂） | 還沒碰過的系統不列出來 | （刪除或改「已收」） | 這其實是一句說明當標題；但屬於 Hint 型內容，使用者不要加說明文字，所以只提醒，不建議加東西 |
| `components/CityTransit.vue:131`、`components/CityTransit.vue:89` | 怎麼去／查路線 | 路線／路線查詢 | 「怎麼去」是問句；「查路線」是動詞，兩者都不嚴重。測試 3／4，UI.md 1／2 |
| `components/ItemInfo.vue:62～65` | 一直生效／戰鬥裡的行動／戰鬥裡的修正／怎麼用 | 被動／戰鬥行動／戰鬥修正／用法 | 「怎麼用」是問句；其他三條是描述性短語，意思很清楚。測試 4（怎麼用）、UI.md 1 |
| `components/away/AwayMenu.vue:49` | 派〇〇去 | 派遣 | 帶了名字有親切感，但是動作按鈕列的題頭，不是壞事 |
| `components/home/PeoplePanel.vue:109`、`ShiftBox.vue:35` | 找人／在自己的店工作 | 招募／值班 | 「找人」測試 8；「在自己的店工作」是長了點 |
| `components/home/BasesPanel.vue:68` | 租新的住處 | 租屋／新住處 | 同上 |
| `components/home/ShopPanel.vue:91` | 這一週預估 | 週預估 | 「這一週」是在這個畫面裡的指示詞 |
| 拍賣、簾後館、直播的「這一週／這一場／這一回合／這一件／在場的競標者」 | | 本週／本場／本回合／拍品／競標者 | 全是「這一〇」句式。有一點口語，但每個都有清楚的指代；改的話要一次全改才一致，影響面大（含內文巧合，四個詞測試檔數 24～48 檔、UI.md 5～14 行） |
| `components/media/LensPanel.vue:46` | 夾著的攝影臂與藏好的針孔 | 隨身鏡頭 | 過長，但內容就是一份清單說明 |
| `dialogs/character/AdultTab.vue:138` | 找過你的流竄 AI | 流竄 AI | 長，但是遊戲內有的稱呼 |
| `components/StatusBar.vue:122` | 對話框（選單分段標題） | 視窗／功能 | 「對話框」是軟體詞，不是遊戲世界裡的詞；但選單分段玩家很少注意。測試與 UI.md 命中很多（112 檔、63 行），多半是指元件，不是這個字面 |

## 四、不用改（看起來白話但其實清楚）

- **共同記憶**（RelationsDialog、TalkDialog）：是名詞，是遊戲機制的名字。
- **人情／敵對值／豔名／沉溺／餘韻／感載**：遊戲專有詞。
- **簡報／談判／中間人／分帳／帳與母帶**：行業用語，風格對。
- **附近的人／中間人的店／這裡的選單**：以地點為準的稱呼，簡潔。
- **身體／裝備／橋／內海／成人**（角色頁簽）：已是名詞。
- **帶走的／丟掉的**（EvergleamSettle）：兩列是結算對照，短。
- **勝利／戰利品／戰報／俘虜**（SpoilsPanel）：很好的範例。
- **思考／判定的思考／上一版／外觀**（`summary`）：短，指向明確。
- **回標題／回退一步**：動作按鈕，很清楚。
- **購物車／今天的優惠／選風格**（ShopDialog）：商店場景的日常詞；改了反而怪。
- **打工／上課**：見第三節，是遊戲內現成詞。

## 五、統計

| 級別 | 條數（以一條提案計；同一位置多個字算一條） |
|---|---|
| 建議改 | 27 |
| 可改可不改 | 23 |
| 不用改 | 11（成組列） |

## 六、最值得改的前 10 條

1. 現在能對〇〇做的事 → 指令（`components/contract/HolderPanel.vue:88`）
2. 你在這裡 → 所在（`components/BlockPanel.vue:65`）
3. 城裡在傳你的事 → 風聲（`dialogs/SocialDialog.vue:86`）；連帶「我的貼文」→「發文」
4. 這件事對你的帳 → 帳目（`components/commission/TakePanel.vue:159`）；連帶「怎麼付」→「付款」
5. 和〇〇說話／和 NPC 說話 → 交談・〇〇／交談（`dialogs/TalkDialog.vue:197,319`）
6. 身上會被掃到的東西／讀到你身上的／怎麼過 → 可被掃描／掃描結果／過關方式（`dialogs/ScanDialog.vue`）
7. 先建好角色再來／現在沒有進行中的戰鬥 → 還沒有角色／沒有戰鬥（`components/combat/BattleBoard.vue`）
8. 要看戰敗事件嗎？／別的辦法 → 戰敗事件／其他出路（`components/combat/DefeatPanel.vue`）
9. 你身上的契約／你是持約人 → 被約／持約（`dialogs/ContractDialog.vue`）
10. 誰坐編輯台／開場會是什麼／帶哪些料 → 編輯台／開場／帶料（`components/opinion/PrepPanel.vue`）

## 七、改名的連動

- 改標題常要同時改的是：`DIALOG_TITLES`（`stores/ui.ts`）、元件裡的字面、`ui/tests/**`裡的斷言（上表「測試」欄是檔案數）、`docs/art/UI.md` 的提及（上表「UI.md」欄是行數）、`tests/smoke/` 之類按文字找按鈕的地方。
- 標題只出現一處的（你在這裡、現在做完的話、先建好角色再來、要看戰敗事件嗎、這件事對你的帳、戰鬥外的準備、這一格還有）影響最小，可以先做。
- 與「我的車」同一批但還沒列進去的「我的〇」：只有 `SocialDialog.vue:74` 的「我的貼文」（頁簽）。其餘 UI 字串裡的「我的」都是內文或按鈕提示，不是標題。
- 沒有規則在 `ui/src` 的標題裡被發現；本單沒有要回報 cpp-architect 的項目。
