# ADR 0070：建角記下前公司與出身的中間人（`ext.origin` 的 `corp`、`fixer`，條件 `origin`，事件的 `$pc.corp`）、訪客過夜的條件 `home_visitor`

- 工單：dev/work/M7-small-15.md（DOC-Q2 Q-1 與總指揮審定；M7-small-14 問題 4 與總指揮審定）
- 日期：2026-12-06
- 不變式：2676～2681（dev/invariants.md「M7-small-15」）
- 改掉的：`creation/index.ts`（放進主角時多記兩個字、`warnings`、`install`）、新檔 `creation/origin.ts`；`home/peopleInstall.ts` 多一個條件；`data/schemas/origin.json`、`params/condition/origin.json`、`params/condition/home_visitor.json`；`data/rules/origins.json` 七個出身各多 `fixer`

## 背景

1. 任務線（`org_corp` 的「前公司的好感 +3」、`pth_fixer` 的評價、各出身的「第一個中間人」）要讀主角的前公司與出身的中間人。存檔裡其實已經有「出身」與「好感給哪家」（`actor.ext.origin.id`、`favor`），但**沒有任何條件或代號能讀它們**，而「出身的中間人」連資料都沒有：CHARACTER 2 節只說「出身決定第一個中間人是誰」，QUESTS 第 45 行才寫是誰。DOC-Q2 Q-1 的建議是建角時立旗標，由 cpp-architect 決定寫法。
2. EVENTS_CITY 的 `hm_res_jealous` 讀 `flag home:guest_overnight`，沒有人立它。引擎有訪客的過夜記號 `Visitor.overnight` 但沒有條件讀。總指揮審定選補條件。

## 決定

### 一、前公司與出身的中間人：記在 `actor.ext.origin`，不立旗標

放進主角時 `ext.origin` 多兩個選填的字（沒有就不寫，所以舊的六個鍵不變）：

| 欄位 | 意思 | 從哪來 |
|---|---|---|
| `corp` | 前公司的勢力 id | 出身好感給的那一家勢力，**`faction.class` 是 `corp`** 才記。企業出身是十二家選一，選的就是它；其他出身的好感給街頭勢力，所以沒有。**不看出身的 id**（資料驅動：以後別的出身好感給企業也自然有） |
| `fixer` | 出身的中間人（第一個中間人）的 fixer id | 出身內容的選填欄位 `fixer`；資料沒寫就沒有 |

**為什麼不立旗標（`origin:corp:<faction>`、`origin:fixer:<id>`）**：
- 旗標的名字帶著值，讀的人要先知道值才寫得出條件。任務要的是「前公司」這個**角色**（「前公司的好感 +3」「對前公司的人社交檢定 +1」），不是「緋櫻」；用旗標得為十二家各寫一個分支，而且效果沒辦法指到「立了哪一個旗標的那一家」。
- `ext.origin` 本來就放著 `id`、`favor`、`roster`（roster 與 NPC 的名冊由 `roster` 功能讀同一處，這個慣例已有），多兩個字最貼；旗標是劇情狀態（任務與事件會立、會清），建角的出身是角色資料，不該混在一起。
- 旗標可以被效果改（`flag` 效果），`ext.origin` 只有建角寫。

**出身 → 第一個中間人**是內容，放出身資料的 `fixer` 欄（核心的 `OriginEntry` 不收這一欄，creation 用交集型別讀，和 `lewd` 讀 `tendency`、`fame` 同一個做法；沒有動核心）：蜂巢與企業 `fx_alian`、車族 `fx_mara`、歡場 `fx_monroe`、舊港 `fx_lubo`、櫻町 `fx_chihaya`、地下層 `fx_bookshop`（依據 QUESTS 第 45 行與 CHARACTER 2 節；`engine/data/rules/origins.json` 寫上這七個，總包由 `tools/import/legacy_copy.py` 原樣複製，下一次 `build_all.py` 就帶進包，**不用改轉換器**）。

載入檢查：`fixer` 要是不空的文字（擋載入）；內容裡有中間人、而這個 id 查不到時**只警告**（`Feature.warnings`，不擋）——出身是 engine/data 的暫定資料，帶中間人的內容常常是別的包（很多測試載 `CORE_PACK` 加自己的小中間人），擋載入會讓它們全紅。

### 二、條件 `origin { id?, corp?, fixer? }`

登記在 creation（`ext.origin` 的主人）。`id` 是出身的 id；`corp` 寫 `true` 是「有前公司」（企業出身）、寫勢力 id 是「前公司就是那一家」；`fixer` 寫 `true` 是「有出身的中間人」、寫 fixer id 是「就是那一位」。三個至少寫一個、寫了的都要對上；`true` 以外的布林不收（沒有前公司用 `not`）。看主角（`ctx.actor` 沒給就是主角；別人沒有這些記號、不成立）。參數表 `params/condition/origin.json`，欄位表 `origin.json` 多 `fixer`。

為什麼補條件而不只靠旗標：`id` 和 `has_perk { perk: origin_xxx }` 重複，但 `corp`、`fixer` 兩個才是新的；一個條件把三者收在一起，任務文件只有一種寫法。

### 三、效果能指到前公司：沿用事件的屬性代號，加 `$pc.corp`、`$pc.fixer`、`$pc.fixer_npc`

**查過引擎：事件有占位機制，任務沒有。**
- 事件（`director`）：效果與條件可以寫 `$a`、`$faction`、屬性代號 `$a.faction`；`$pc` 本來就在換代號的表裡（登場角色之外加上主角），導演對每個是角色 id 的代號問掛點 `director.role`（M7-engine-I BP8，ADR 0056 第五節；`npcs` 答 `faction`、`quest`）。creation 對主角答 `director.role`：`corp`、`fixer`、`fixer_npc`（那位中間人的 NPC id，查 fixer 內容的 `npc` 欄；`affinity` 要 NPC 的 id）→ 事件寫 `hostility { key: $pc.corp }`、`affinity { key: $pc.fixer_npc }`。沒有前公司（非企業出身）或沒有中間人就換不到，那一筆照導演的規則整筆略過，不擋選項、不報錯。只替主角答；NPC 的由 `npcs` 答，兩邊不重疊。
- **任務（`quest`）沒有**：任務文件的效果由 `quest/convert.ts` 轉進引擎的效果，沒有換代號這一步（`quest` 不呼叫 `fillPlaceholders`）。這一項**沒有做**，列進工單的問題。任務目前只能：條件寫 `origin { corp: true }`、`origin { corp: <faction> }`、`origin { fixer: <fx id> }`，「前公司的好感 +3」這類效果要照十二家逐家分支，或等任務也接代號。

### 四、條件 `home_visitor { overnight? }`

登記在 home。`overnight: true`：家（主屋）現在有一位訪客是留下來過夜的（`Visitor.overnight`）；`false`：有訪客在家而且沒有要過夜；不寫：現在有任何訪客在家。訪客要 `until` 還在現在之後；只看家、沒有家不成立；住戶（留宿、同居）不是訪客。與效果 `home_visitor`（事件帶人上門）同名不同種，條件與效果各有各的登錄表。參數表 `params/condition/home_visitor.json`。

**「上一次有別的訪客在這裡過夜」怎麼算（最小讀法）**：只看**還在家裡**的訪客。`Visitor` 那一筆在他離開（過夜的隔天 08:00 `endVisits`）或被送走（`seeOffDraft`）時整筆拿掉，引擎不記「上一次誰過夜」。所以「上一次」＝**這一次留下來過夜、還沒走的那一位**；他走了之後條件不成立。要讓走了以後的醋意事件也成立，得在 `Base` 另記「最近一次有人過夜是哪天」（新的存檔欄位），這張單沒做，列進工單的問題。

`hm_res_jealous`：條件 `all [ home_resident { type: cohabit }, home_visitor { overnight: true } ]`（EVENTS_CITY；括號說明一起改）。轉換器照常讀進包，`rejected` 0，那一件帶新條件。

## 沒有做的

- 不立旗標 `origin:corp:*`、`origin:fixer:*`、`home:guest_overnight`。
- 任務（`quest`）的占位：沒有機制，不做；寫進工單問題。
- 不改核心的 `OriginEntry`、不動 `tools/import`（出身從 engine/data 複製，下一次重建總包就帶 `fixer`）、不動 ui。
- `Visitor` 離開後的記憶：不做（見第四節）。
