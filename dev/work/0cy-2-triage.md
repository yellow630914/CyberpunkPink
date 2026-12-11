# 0cy 第二階段 A：測試預設世界改正式後的紅燈分類

> 只分類、不修。基準 commit 4e28708。做法：暫時把 `ui/vite.config.ts` 的 `test.env.VITE_WORLD_DEFAULT` 拿掉、`stores/engine.ts` 的 `worldKind` 預設改 `'formal'`、`build()` 預設改成 `demo=false, formal=true`、`demoOn` 初值 false、`newGame` 的 `testContent` 那條路明確傳 `formal=false`（保留「核心包加測試自帶內容」的行為）；`game.ts` 墊底的一局因 `demoOn=false`，示意名冊自然變空。跑完已還原。

## 一、數字

- ui 全套：205 個檔（含 `src/**.test.ts`）、2974 條測試；**58 個檔紅、214 條紅**（比第四節預估的 80～130 檔少；因為多數檔是「自己把 `demoPack()` 當 `testContent` 傳進去」，那條路不受預設影響，現在仍綠，但仍要在第二階段 B/C 搬離 `data/demo`）。
- 直接 import `data/demo` 的 `ui/tests` 檔：43 個（含 `tests/helpers/gapsWorld.ts`）；其中 35 個紅、8 個綠。`ui/src` 內非測試的引用另有 9 處（`data/demo/world.ts`、`data/creation|districts|npcs|roster.ts`、`NewGameScreen.vue`、`stores/editor|engine|game.ts`），屬第二階段 D。
- 紅但沒 import `data/demo` 的有 23 個檔（靠預設世界、墊底的局、假服務商、示意開局捷徑）。
- engine 端那 3 個檔：**不用改測試**。`M2-closeout`、`M4-cyber-deck`、`B030-curtain-enter-in-dive` 都只 import `engine/src`、`engine/data`、`testkit`，沒有 import ui 的示意包，3 檔 46 條全綠（在 engine 跑過）。只有檔頭註解提到示意包（`M4-cyber-deck.test.ts` 第 5 行指到 `ui/src/data/demo/net.ts`、`B030` 第 3 行「示意包與測試的假世界」），改兩行註解即可。另有只是註解的：`engine/data/index.ts:540`、`engine/src/features/home/defaults.ts`（屬 cpp-architect）。
- 第四節裡「引擎端 3 個檔直接用示意包」的說法不準，可在 D 單順手改正。

## 二、分類統計

| 類 | 檔數 | 說明 |
| --- | --- | --- |
| 甲 整檔刪 | 2 | `src/data/demo/demo.test.ts`（示意包自檢，隨整包刪）、`tests/people/NPC-GEN-1-demo.test.ts`（示意名字池） |
| 甲 整條刪（檔留） | 約 25 條，分在 21 個檔 | 見下表「甲條」欄 |
| 乙 | 約 50 個檔 | 大 10、中 19、小 21（量的算法：小＝10～15 分、中＝30 分、大＝60～90 分的單人工作） |
| 丙 | 1 個檔 | `quest/M6-ui-quest`（見第四節） |

## 三、逐檔表

「紅 x/y」＝紅幾條／共幾條；「甲條」＝照裁決整條刪的測試標題（檔其餘部分走乙）。夾具方向：`tests/helpers` 新增小包（只含該檔要的筆），或改用 `@engine/src/testkit` 現成的世界（`worldNet`、`worldHome`、`worldMedia`、`m6/world` 等，不依賴示意包）、或正式包 id。

### 3.1 直接 import `data/demo` 的 ui/tests（43）

| 檔 | 現況 | 類 | 甲條與改法 | 量 |
| --- | --- | --- | --- | --- |
| ai/M7-live-text-ui-2 | 紅 2/31 | 乙 | 用 `DEMO_QUEST_HEBO` 當任務點載具；換 helper 小任務 | 中 |
| auction/M4-ui-auction | 綠 | 乙 | `demoPack` 當夾具；換小包 | 中 |
| battle/M6-ui-mech | 紅 1/13 | 乙 | 甲條：「示意包的遭遇開得了…開局選項只在示意模式開著才出現」；其餘改 testkit 機甲夾具 | 小 |
| body/M4-ui-body | 紅 3/29 | 乙 | `DEMO_DECK_UID`、診所三種、開局義體；換 testkit 的 worldBody/甲板 | 中 |
| body/M7-ts-ui | 綠 | 乙 | `demoPack` | 中 |
| channel/M5-ui-channel | 紅 1/22 | 乙 | 甲條：「一般的新局（示意模式關著）沒有頻道；勾了才有」；其餘改 worldMedia | 中 |
| contract/M4-ui-contract | 紅 19/27 | 乙 | 甲條：兩個「示意開局」（契約人、持約人）、「兩個示意開局各走得到面板；新局畫面有三個開局的選項」；其餘契約面板（談價、逾期、解約、光紋、調校、靜室、惡意軟體、學習）要一個自己的契約小包（`DEMO_AI`、`DEMO_HOLDER_NPC`、`DEMO_STILL`、`DEMO_TEACHER_NPC`） | 大 |
| craft/M4-ui-craft | 綠 | 乙 | `demoPack` | 小 |
| creation/M4-ui-creation | 紅 16/23 | 乙 | 橋、義體成本、白給、歷練點、洗點；開局夾具改正式出身或 helper 小包（`withDemoOrigins`） | 大 |
| curtain/M4-ui-curtain | 紅 2/21 | 乙 | 甲條：「兩個夜、兩種文化…資料檢查沒有警告」（測示意簾後館資料）、領邀請函那幾條；其餘改 testkit 的 `makeCurtainGame` | 中 |
| deferred/M7-deferred-entry | 紅 7/21 | 乙 | 姿態、擂台、previewPacks；`DEMO_PACK_ID` | 中 |
| editor/M7-ui-editor-io | 紅 1/27 | 乙 | `DEMO_PACK_ID` 換成正式包 id（現在載入報告第一列是 `core`） | 小 |
| engineI/UI-ENGINE-I-1 | 紅 2/9 | 乙 | 5 處示意開局捷徑，改 helper 差事夾具 | 中 |
| fix/0ho-0hv-net-ui | 紅 1/6 | 乙 | `DIVE_SHOP` | 小 |
| fixui/M2-fix-ui | 紅 2/35 | 乙 | 甲條：「建角之後出身名冊（小麥、雷）…」「另一種出身：名冊是那個出身的人…」、`DEMO_SCENES` 三個示範場景那條 | 小 |
| fixui/M6-fix-ui-after | 綠 | 乙 | `DEMO_DINER_APRON`（餐館制服） | 中 |
| fixui/M6-fix-ui-first | 紅 3/12 | 乙 | 甲條：「非示意局有小麥時沒有這個標籤；示意局有」；其餘（夥伴換裝）換 helper | 中 |
| fixui/M7-engine-followups-2-ui | 紅 2/8 | 乙 | 甲條：「示意包有 arena_foe…」與 glob 掃 `data/demo/*.ts` 的那條；其餘小 | 小 |
| fixui/M7-gaps-ui | 紅 6/35 | 乙 | 甲條：「開新局：示意模式有一台普通的街車」；其餘（要地標記、固定子網 `nm_demo_vault`、翻找、結算）要 helper 世界 | 大 |
| followups/M7-engine-followups-ui | 紅 3/21 | 乙 | 車上能做的事、換目的地、店主；`blockIdOf` | 中 |
| formal/UI-formal-2 | 紅 3/10 | 乙 | `worldClash` 的「示意」那幾格隨 `WorldKind` 縮成只有 formal 而消失；舊存檔 `world:'demo'` 拒絕載入要新測試 | 中 |
| formal/UI-formal-load | 紅 3/8 | 乙 | 甲條：「測試的建置設定是示意世界」；其餘小改 | 小 |
| garage/M6-ui-garage | 紅 1/15 | 乙 | 甲條：「開著選項：機庫有一列…」（示範機甲開局）；其餘 `DEMO_OWN_FRAME` 換 helper | 小 |
| helpers/gapsWorld.ts | 夾具 | 乙 | **槓桿**：改好它，`gaps/M7-ui-gaps-ai`（紅 14/21）、`gaps/M7-ui-gaps-b`（紅 7/17）、`gaps/M7-ui-gaps-world` 三檔一起好 | 中 |
| home/M5-ui-home | 紅 2/39 | 乙 | 甲條：「四號塔的單位…開好的家…」「關著示意模式時沒有開好的家」；其餘 `HOME_FURNITURE` 換 worldHome | 中 |
| live/M5-ui-live | 紅 12/23 | 乙 | 開播、熱度、結算；要頻道與家園夾具；甲條：「只有主角自己的錄影義體…」若靠示意媒體開局捷徑則刪 | 大 |
| net/M3-ui-deck | 紅 1/15 | 乙 | `DEMO_DECK`，換 testkit `wearDeck` | 小 |
| net/M3-ui-dive | 紅 1/18 | 乙 | `DIG_SITE`、`DIVE_SHOP`；甲條：「開局的示意包：潛艙店帶 dive…」那條的示意開局部分 | 中 |
| net/M6-ui-evergleam | 紅 8/9 | 乙 | 甲條：「示意：沉溺 65」、「示意包的門町…」、「碎片…兩個形象都是示意包寫的」；其餘永晝園流程改 testkit worldNet | 大 |
| net/M6-ui-outside | 紅 8/11 | 乙 | 甲條：「示意：沉溺 65」、「示意包有蚌殼市與暗礁的水道口」；其餘水道圖、過礁、沉船、深海 | 大 |
| net/M7-ui-net | 紅 1/26 | 乙 | `DIVE_SHOP`、`CLAM_SITE`、`REEF_SITE` | 中 |
| opinion/M5-ui-opinion | 紅 7/39 | 乙 | 940 行；輿論戰、外包、料；`DEMO_OP_OFFER` | 大 |
| parts/M4-ui-parts | 紅 1/21 | 乙 | 甲條：「示意局的開局：同人眾好感 100…」；其餘小 | 小 |
| people/0gl-seduce-threshold-setting | 綠 | 乙 | `demoPack` 套組 | 小 |
| people/M2-ui-people | 紅 1/20 | 乙 | 甲條：「開新局建角之後名冊裡有小麥與雷…候選人是奈奈與喬」 | 小 |
| people/M6-people-ui | 紅 1/24 | 乙 | 甲條：「改名：ui/src 沒有『這裡的人』（data/demo/lore.ts…）」那條的 demo 部分；真引擎 nearby 那條換正式住處 | 小 |
| people/M6-ui-people | 紅 11/30 | 乙 | 關係標籤、制服、打工、夥伴；甲條：「示意版開局小麥是朋友」「示意版的雷用行者模板」；其餘要人物與餐館 helper | 大 |
| people/NPC-GEN-1-demo | 綠 | **甲** | 整檔刪（測示意名字池 `people.gen.json`） | 刪 |
| people/UI-NPC-LOOK-1 | 紅 1/5 | 乙 | 記憶那條多出一則；換 helper 人物 | 小 |
| quest/M6-ui-quest | 紅 14/17 | **丙** | 見第四節 | 大 |
| sites/M6-ui-sites | 紅 11/20 | 乙 | 滑道、設備層、固定子網；正式包有 `area/ar_chute`（暫定）可試，否則 helper 小區域包 | 大 |
| workshop/M7-ui-workshop-b | 綠 | 乙 | `demoPack` | 小 |
| world/0cc-move-lag-3 | 紅 1/3 | 乙 | 起點改正式住處（`map_home_rs_hive_tower4_l1` 沒了） | 小 |

### 3.2 `ui/src` 內的測試檔

| 檔 | 現況 | 類 | 改法 | 量 |
| --- | --- | --- | --- | --- |
| data/demo/demo.test.ts | 紅 1/16 | **甲 整檔** | 隨整包刪（第二階段 D）；現在紅的那條是示意內海委託 | 刪 |
| lib/battlePicks.whitebox.test.ts | 紅 1/15 | 乙 | 逾時 60 秒：「每一個做得成的行動…」全列舉在正式世界太大；改縮成小世界或限定範圍 | 小 |
| stores/engine.fix.test.ts | 紅 2/17 | 乙 | 建角帶 draft 的報告步驟多了正式出身自己的步驟；改期望 | 小 |
| stores/engine.followups.test.ts | 紅 1/4 | 乙 | `startBattle` 要的遭遇示意才有；換 testkit 遭遇 | 小 |
| stores/engine.test.ts | 紅 1/11 | 乙 | 「沒有金鑰時 AI 接假的服務商」：正式世界沒有假服務商（`fakeProvider` 為 null）；改傳 `testProvider` | 小 |
| stores/engine.whitebox.test.ts | 紅 1/37 | 乙 | 同上（`fallback` 對 `done`） | 小 |
| stores/game.engine.test.ts | 紅 2/15 | 乙 | 墊底的局（第 14 天、帳戶 4620）：預期值是示意名冊那筆帳，墊底的局改成正式空局後換期望；屬 A 單決定 | 小 |
| stores/repro.test.ts | 紅 5/12 | 乙 | 同一原因（錢 4620 對 4320、紀錄數）；重錄或改期望 | 小 |

### 3.3 紅、但沒 import `data/demo` 的 ui/tests（23 檔，其中 `src` 8 檔已列在 3.2）

| 檔 | 現況 | 類 | 甲條與改法 | 量 |
| --- | --- | --- | --- | --- |
| away/M5-ui-away-shop | 紅 1/19 | 乙 | 甲條：「…示意名冊有人可以派」那條的示意名冊部分；四號塔單位升級改正式住處 | 小 |
| battle/UI-BATTLE-TOKEN-2 | 紅 1/18 | 乙 | 甲條：「按下去報告是 contract.negotiate…」靠契約示意開局；換契約 helper | 小 |
| chains/M7-chains-ui | 紅 2/4 | 乙 | 要假服務商才有每回合小段；傳 `testProvider` | 小 |
| commission/M2-ui-commission | 紅 2/28 | 乙 | 委託重現與出口格；換 testkit 委託世界 | 中 |
| creation/M7-ui-creation-knobs | 紅 1/23 | 乙 | 義體總覽數字；換正式出身數字 | 小 |
| fix/FIX-ui-2 | 紅 1/7 | **甲條** | 刪「示意世界（測試用）仍接假的服務商」 | 小 |
| fix/FIX-ui-3 | 紅 1/26 | 乙 | 甲條：「畫面（示意包）：白給的『蜂巢的工裝』…」；改成正式出身的白給 | 小 |
| fix/M4-fix-ui | 紅 2/7 | 乙 | 「示意世界的目錄…」改正式目錄；建議組合 | 小 |
| fixui/M5-fix-ui | 紅 2/25 | 乙 | 甲條：含 `示意包要有頻道` 的那條；退租寄放處改 worldHome | 中 |
| gaps/M7-ui-gaps-ai | 紅 14/21 | 乙 | 靠 `helpers/gapsWorld.ts`，helper 修好即好 | （helper） |
| gaps/M7-ui-gaps-b | 紅 7/17 | 乙 | 同上 | （helper） |
| live/M5-ui-live-houses | 紅 3/20 | 乙 | 開播場景要家園夾具 | 中 |
| media/M5-ui-media | 紅 2/28 | 乙 | 甲條：「一般的新局（示意模式關著）…勾了才有」「示意包的小戰鬥…」 | 小 |
| world/M2-ui-world | 紅 1/38 | 乙 | 「開新局站在四號塔」改正式起點 | 小 |
| world/M7-ui-gridmap-viewport | 紅 1/8 | 乙 | 地圖按鈕在正式起點的差異；改期望 | 小 |

另外 39 個檔含示意捷徑字樣（`demo:{…}`、`demoMode`、`startDemo`、`world:'demo'`），多數與上面重疊；不在上表又含該字樣的（綠、不 import `data/demo`）：`fix/0df-style-recalc`、`fix/0dj-step-queries`、`fix/0ik-b`、`fix/FIX-ui-1`、`fix/FIX-wear`、`flow/0ap-ui-flow`（第一階段已改）、`social/M7-post-ui`。這 6 檔現在是綠的，D 單刪捷徑時要看一眼。

## 四、丙：說不準的

**`quest/M6-ui-quest.test.ts`（572 行，紅 14/17）**：整檔拿三條示意任務線（何伯、阿蓮、機甲）當載具，測的是任務日誌、地圖標記、檢定視窗、互斥、牆報板接任務等「正式功能的畫面」。裁決寫「專測示意任務線的測試刪掉」。照字面整檔刪，會讓任務日誌／任務點視窗／標記的畫面失去整批覆蓋；若要保留覆蓋，要在 `tests/helpers` 做一條小任務線（兩個任務點、一個檢定、一個互斥）重寫，約一張大單的一半。建議：**重寫保留覆蓋**，只刪「示意任務線」「開著選項」「沒開示意任務線的選項」三條。這點需要使用者確認（見第六節）。

次要的說不準（我歸乙，但若使用者願意收窄覆蓋也可刪）：`contract/M4-ui-contract` 的契約面板十多條、`live/M5-ui-live`、`opinion/M5-ui-opinion` 都是正式玩法的畫面測試，只是夾具是示意；歸乙大。

## 五、切單建議

A、D 兩單會動 `stores/engine.ts`（A 只改預設與 `testContent` 那一條；D 刪示意段），兩者必須獨占。B、C 純改 `ui/tests`，不碰 `engine.ts`，可以並行（同時最多 4 個），若堅持「每張都排隊」就串行。

| 順序 | 單 | 內容 | 動 engine.ts | 估計 |
| --- | --- | --- | --- | --- |
| 1 | 2A | 預設世界改正式（本次試過，改動 3 個位置、約 10 行）；處理 `game.ts` 墊底的局（改正式空局，推進十三天不再放示意名冊）；順手修 3.2 的 8 個 src 紅檔與 3.3 的 `engine*`、`chains`、`creation-knobs`、`world/*`、`fix/M4-fix-ui` 等純期望值或改傳 `testProvider` 的小檔；engine 端 2 行註解 | 是 | 中（約 3 小時） |
| 2 | 2B-1 | 共用夾具與小檔：`helpers/gapsWorld.ts`、`curtainWorld.ts` 等 helper 改成不靠示意（`gaps-ai`、`gaps-b`、`gaps-world` 一起好）；所有「小」的乙檔（約 21 個）；刪甲條（約 25 條）與甲整檔 `NPC-GEN-1-demo` | 否 | 中（約 5 小時） |
| 3 | 2B-2 | 「中」的 19 檔：網內／內海（`dive`、`net`、`outside`、`deferred`）、身體、拍賣、頻道、簾後館、家、委託、車上、`UI-formal-2` | 否 | 大（約 10 小時），可拆成兩張 |
| 4 | 2C | 「大」的 10 檔：契約、創角、直播、輿論、人物 M6、地點滑道、`gaps-ui`、永晝園、礁、`quest`（丙） | 否 | 大（約 12～15 小時），建議拆 2 張：契約＋創角＋人物；直播＋輿論＋地點＋任務＋網內二 |
| 5 | 2D | 刪示意段：`NewGameScreen` 示意模式區塊與世界頁示意一列、`CurtainDialog` 領邀請函、`AdultSceneScreen` 的 `?scene`、store 的 `DemoOpts`／`demoMode`／`startDemo`／`demoOpening`／`invite`／`withPeople` 示意段／`seedChanges`／`demoOn`、`WorldKind` 縮成只有 formal；`game.ts`、`editor.ts`、`data/creation|districts|npcs|roster` 的示意引用；整包刪 `ui/src/data/demo`（含 `demo.test.ts`）；`vite.config.ts` 不再有 env、`lib/worldDefault.ts` 的 demo 分支；舊存檔 `world:'demo'` 拒絕載入＋新測試；新增掃描測試（`ui/src`、`ui/tests` 沒有 `data/demo` import、`VITE_WORLD_DEFAULT`、`'demo'` 世界）並編不變式號；文件 `docs/art/UI.md`、`ui/README.md` | 是 | 中（約 4 小時） |

合計約 5～7 張單、35～40 小時單人工作。B/C 做完之前不可進 D（D 刪 `demoOpening` 等後，仍用它們的測試會直接壞）。順序依賴：2A 先；2B/2C 之間沒有依賴（各檔獨立），但 helper（2B-1）要在用它的檔之前；2D 最後。

## 六、需要使用者決定

1. **任務日誌等畫面的覆蓋怎麼辦**（`quest/M6-ui-quest`）：照字面整檔刪，或重寫成小任務線保留覆蓋（建議後者，約半張大單）。
2. 其餘裁決（甲條整條刪、示意舊存檔拒絕載入）都已明確，不需再問；甲條合計約 25 條，列在第三節，總指揮若想先看再刪可逐條核對。


## 七、2A 之後仍紅的檔（2A 回填；基準 32f7bdc 加 2A 改動）

ui 全套 2978 條、紅 192 條、45 個檔（2A 前：205 檔、2974 條、紅 58 檔 214 條；現在基準多了 0im 等單的新測試，總數 2978）。以下都是第二階段 2B／2C 的檔，沒有新增的紅。

| 檔（ui/tests 下） | 紅／共 | 歸屬 |
| --- | --- | --- |
| ai/M7-live-text-ui-2 | 2／31 | 2B |
| away/M5-ui-away-shop | 1／19 | 2B |
| battle/M6-ui-mech | 1／13 | 2B |
| battle/UI-BATTLE-TOKEN-2 | 1／18 | 2B |
| body/M4-ui-body | 3／29 | 2B |
| channel/M5-ui-channel | 1／22 | 2B |
| commission/M2-ui-commission | 1／28 | 2B |
| contract/M4-ui-contract | 19／27 | 2C |
| creation/M4-ui-creation | 16／23 | 2C |
| curtain/M4-ui-curtain | 2／21 | 2B |
| deferred/M7-deferred-entry | 7／21 | 2C |
| editor/M7-ui-editor-io | 1／27 | 2B |
| engineI/UI-ENGINE-I-1 | 2／9 | 2B |
| fix/0ho-0hv-net-ui | 1／6 | 2B |
| fix/FIX-ui-2 | 1／7 | 2B |
| fix/FIX-ui-3 | 1／26 | 2B |
| fixui/M2-fix-ui | 2／35 | 2B |
| fixui/M5-fix-ui | 2／25 | 2B |
| fixui/M6-fix-ui-first | 3／12 | 2B |
| fixui/M7-engine-followups-2-ui | 2／8 | 2B |
| fixui/M7-gaps-ui | 6／35 | 2B |
| followups/M7-engine-followups-ui | 3／21 | 2B |
| formal/UI-formal-2 | 3／10 | 2B |
| formal/UI-formal-load | 3／8 | 2B |
| gaps/M7-ui-gaps-ai | 14／21 | 2C |
| gaps/M7-ui-gaps-b | 7／17 | 2C |
| garage/M6-ui-garage | 1／15 | 2B |
| home/M5-ui-home | 2／39 | 2B |
| live/M5-ui-live-houses | 3／20 | 2B |
| live/M5-ui-live | 12／23 | 2C |
| media/M5-ui-media | 2／28 | 2B |
| net/M3-ui-deck | 1／15 | 2B |
| net/M3-ui-dive | 1／18 | 2B |
| net/M6-ui-evergleam | 8／9 | 2C |
| net/M6-ui-outside | 8／11 | 2C |
| net/M7-ui-net | 1／26 | 2B |
| opinion/M5-ui-opinion | 7／39 | 2C |
| parts/M4-ui-parts | 1／21 | 2B |
| people/M2-ui-people | 1／20 | 2B |
| people/M6-people-ui | 1／24 | 2B |
| people/M6-ui-people | 11／30 | 2C |
| people/UI-NPC-LOOK-1 | 1／5 | 2B |
| quest/M6-ui-quest | 14／17 | 丙：quest |
| sites/M6-ui-sites | 11／20 | 2C |
| src/data/demo/demo | 1／16 | 2D（隨整包刪） |

與第二節對照：
- 2A 修好：`src/stores` 下的 `engine.fix`、`engine.followups`、`engine.test`、`engine.whitebox`、`game.engine`、`repro`，以及 `chains/M7-chains-ui`、`creation/M7-ui-creation-knobs`、`fix/M4-fix-ui`、`world/0cc-move-lag-3`、`world/M2-ui-world`、`world/M7-ui-gridmap-viewport`。`battlePicks.whitebox` 在這個基準上全套裡是綠的（沒有紅，不需要動）。
- `commission/M2-ui-commission` 從紅 2 變紅 1（只缺 `testProvider` 的那條，在 `newGame` 改成「傳了 `testProvider` 就走核心包加假服務商」之後好了）。
- 其餘 45 檔照原表歸 B／C／D：沒有表上沒有的新紅檔；表上有、現在不紅的只有上面 2A 修好的與 `battlePicks.whitebox`。紅條數 214 → 192（差的 22 條就是上面修好的）。總條數 2974 → 2978 是基準多了 0im 等單的新測試。
- 小檔 `fix/FIX-ui-2`、`away/M5-ui-away-shop` 等是甲條（整條刪）或要換夾具，不是只改期望值，留給 2B-1。
- 2A 裡 `ui-stage-legacy-dungeon` 的 repro 固定檔把街區改成正式世界的 `b_hive_atrium`、`ui-undo-ledger-steps` 的 `logCount` 4 → 7（建角開場報告比示意多）、`ui-legacy-money-in-save` 的 `reportCount` 3 → 4，金額 4620 → 4320（墊底的局不再有示意名冊那筆 +300）。
