# engine/data/image：生圖提示詞的預設

給 **M7-image-data**（dev/work/M7-plan.md 第 35 張；cpp-data）照寫。格式由 M7-image-fix 定（dev/work/M7-image-fix.md 第 2 項；dev/adr/0024「實作補記：M7-image-fix」）。
規格出處：PROMPTS 10.1（分頁裡有什麼）、10.3（組提示詞的順序）、10.8（人物資料與成人的事實）；DATA 第 16 節。
驗收：`engine/tests/pending/M7-image-data.test.ts`（做完搬到 `engine/tests/data/`）。

## 這些資料怎麼進引擎

```
engine/data/image/*.json  →  engine/data/image/index.ts 組成 IMAGE_DEFAULTS
                          →  engine/data/index.ts 再匯出（export { IMAGE_DEFAULTS } from './image'）
                          →  介面建 Game 時傳 new Game({ ..., imageDefaults: IMAGE_DEFAULTS })
                          →  引擎 sanitizeImageDefaults 清過，當「提示詞組（生圖那一塊）」缺欄位時的預設
```

- 引擎（`engine/src`）不 import `engine/data`：資料一定經 `GameOptions.imageDefaults` 進來。沒傳時引擎用程式裡的 `DEFAULT_IMAGE_PROMPTS`（`engine/src/shell/image/prompts.ts`），那是退路，不要改它來代替資料。
- 形狀就是引擎的 `ImagePrompts`（`prompts.ts`）去掉 `rules`、`tags.age`、`tags.body`。**缺的欄位用程式裡的現值**；寫錯的欄位（型別不對、強度超出 0～1、尺寸不是正整數）會被引擎丟掉換成程式裡的，驗收測試會抓出來。
- 玩家在 AI 工坊改的是自己那份提示詞組（`imagePrompts`）；他沒改的那一格才用這裡的。**一格是一整格**：例如玩家改過標籤對照，`tags.facts` 就整格用他的，不和這裡逐條合併。

## 寫資料的規則（使用者裁決）

這些是寫預設資料時要守的規則；引擎與測試都不做詞表檢查（使用者 2026-12-04：不做任何審查）。

1. **不寫任何年齡類、未成年類的詞**：每一個檔的每一個字串值都不行，包括負面提示詞、畫風、標籤、微調的句子與中文名字。
   - 人數標籤 `1girl`、`2girls`、`1boy`、`multiple girls` 可以用（使用者 2026-12-04 放寬）；單獨的 `girl`、`boy` 不寫。
   - 性別與體型用不帶年齡的寫法（例：`female`、`male`、`androgynous`、`curvy`、`slender`）。
2. **年齡段（`tags.age`）與成年的體型（`tags.body`）不寫**：預設是空的，要填由玩家自己的提示詞組。引擎對資料與玩家的提示詞組都只收 18 以上的年齡段（H5）。
3. **負面提示詞只寫畫質類**（低解析、崩壞的手、浮水印……）：不放年齡類，也不放血腥類。
4. **H5 那一句不在這裡**：「所有人物都是成年人，寫成年的體型。」是引擎常數，接在預處理與分鏡的系統提示最後，沒有開關，資料寫不到也蓋不掉。任務的規則（`rules`）也不寫在這裡：那是第 20、21 張（提示詞組）的事。
5. 不寫血腥的標籤或例子（H16）。

## 檔案

全部是 JSON（不能寫註解；說明寫在這份 README）。標籤一律寫英文、用半形逗號分開（`promptMode: 'sentence'` 的服務由預處理改寫成句子，這裡不用管）。

| 檔 | 對到 `ImagePrompts` 的 | 內容 |
|---|---|---|
| `styles.json` | `style`、`styles` | 畫風三到四種 |
| `tags/body.json` | `tags.facts` 的一部分 | `look.body` 十四欄 |
| `tags/sex.json` | `tags.facts` 的一部分 | 五種性別（只給成人路由） |
| `tags/private.json` | `tags.facts` 的一部分 | 私處（只給成人路由） |
| `tags/cyber.json` | `tags.facts` 的一部分 | 義體的每個部位 |
| `tags/wear.json` | `tags.facts` 的一部分 | 穿著、飾品、化身 |
| `tags/scene.json` | `tags.pov`、`tags.place`、`tags.places` | 第一人稱鏡頭、場景 |
| `negative.json` | `negative` | 負面提示詞：一般、成人 |
| `tweaks.json` | `tweaks` | 微調的七個預設（照 ElondiaRPG） |
| `sizes.json` | `sizes` | 立繪、插圖的尺寸 |
| `index.ts` | 全部 | 組成 `IMAGE_DEFAULTS`（照下面抄） |

### styles.json

```json
{ "style": "neon",
  "styles": [ { "id": "neon", "name": "賽博龐克・霓虹", "text": "cyberpunk, neon lights, …" }, … ] }
```

- 三到四種；`id` 不重複、只用英數與底線；`name` 是給玩家看的中文；`text` 是畫風標籤，不是空的：立繪寫在描述模板的 Art style 那一行（預處理照寫法寫進去，不預處理的服務原樣送）；AI 全關的立繪（規則組）與紀錄插圖由引擎接在正向提示詞的最後（0ek-E，照 ElondiaRPG）。
- `style` 是預設用的那一種，**一定是 `neon`**（玩家存過的提示詞組寫的就是這個 id），內容是「賽博龐克、霓虹、深紫黑」。

### tags/*.json：標籤對照（`tags.facts`）

每個檔都是「事實的 key（或它的前綴）→ 一條規則」。人物資料的每一條事實（`{ key, value }`）照 key 找規則：先找整個 key，找不到再一段一段往前縮（`look.body.bust_size` → `look.body` → `look`）。規則：

```json
{ "values": { "<事實的值>": "<標籤>" }, "any": "<標籤，{v} 換成事實的值>", "topic": "<內容篩選的標籤>" }
```

- `values` 照事實的值換；值沒列在 `values` 裡時用 `any`；兩個都沒有就不出標籤。`values`、`any` 至少要有一個。
- `any` 寫空字串 `""` 是「明確不出標籤」。
- `topic`（可以不寫）：內容篩選的標籤（PROMPTS 第 8 節）；玩家關掉那個題材時這一條不用。成人的事實（性別、私處）引擎已經照「身體的私密描寫」過濾，不必再寫 `topic`。
- 同一個 key 只能出現在一個檔裡（驗收測試會查）。

各檔要寫的 key（值的清單以程式為準，寫的時候打開那個檔看）：

| 檔 | key | 值從哪裡來 | 怎麼寫 |
|---|---|---|---|
| `tags/body.json` | `look.gender`；`look.body.<欄位>`，十四欄 | `engine/src/features/creation/lookBody.ts` 的 `BODY_FIELDS` 與 `engine/src/features/npcs/generate.ts` 的 `NPC_BODY_FIELDS`（兩張要全部對得到） | 每一欄一條 `values`，每一個中文值都要有標籤。`look.gender` 是外觀上的性別（不標成人，**一般路由也送**），值只有 `female`、`male`、`neutral`，各寫一個外觀標籤（例：`female`、`male`、`androgynous`），主角與 NPC 都用這一條；它不是 `sex`（`sex` 是五種性別的細節，成人的事實） |
| `tags/sex.json` | `sex` | 五個值：`女性`、`男性`、`男娘`、`TS`、`扶他`（`features/creation/subject.ts` 的 `SUBJECT_SEX`） | 一條 `values`。**只給成人路由**（引擎把性別當成人的事實） |
| `tags/private.json` | `look.private.penis.size`、`look.private.penis.shape`、`look.private.vulva.size`、`look.private.vulva.shape`、`look.private.detail` | `features/creation/lookPrivate.ts` 的 `PRIVATE_GROUPS`、`PRIVATE_DETAILS` | 每一條 `values`，每個值都要有。`look.private.text` 是玩家自由輸入，不寫（交給預處理）。**只給成人路由** |
| `tags/cyber.json` | `cyberware.<部位>`，十一個部位 | 部位 id 照 `features/cyberware/model.ts` 的 `PART_NAME`；事實的值是「部位・名字」（設計圖的名字，不固定） | 每個部位一條 `any`（看得到的部位寫該部位的機械標籤，不用 `{v}`）。`bridge`、`brain` 看不到，寫 `""`。`intimate`（私密義體）的事實標成人（只給成人路由），可以寫標籤；獸化零件另有 key，見下一條 |
| `tags/wear.json` | `gear.worn`、`gear.acc`、`deck.avatar` | 值是「格位・名字」與化身的描述（不固定） | 各一條 `any`，寫通用的標籤（不用 `{v}`：值是中文名字） |
| `tags/scene.json` | 不是 facts：`pov`、`place`、`places` | — | `pov`：第一人稱鏡頭的標籤；`place`：地點對不到時的場景；`places`：`{ "<設施、街區或行政區的 id>": "<場景標籤>" }`，engine/data 現在沒有街區，寫 `{}` |

- **獸化的 key**（M7-image-subjects-2）：設計圖 tags 有 `beast` 的零件和一般義體分開，key 是 `cyberware.beast.<部位>.<第幾件>`（和一般義體各自數第幾件），值照舊是「部位・名字」。標籤規則可以寫 `cyberware.beast.<部位>`（前綴縮短找得到）；裝在 `intimate` 的獸化零件也標成人。標籤規則還沒寫（要補一張 cpp-data 的單）。
- **器官**這一輪不寫：器官還沒有人回答（身體線的功能之後補）。key 定了再補一張單。
- 年齡段與成年的體型不寫（硬性規則第 2 條）。

`tags/scene.json` 的形狀：

```json
{ "pov": "pov, first-person view", "place": "…", "places": {} }
```

### negative.json

```json
{ "general": "lowres, worst quality, …", "adult": "lowres, worst quality, …" }
```

- 兩組都不是空的，只寫畫質類（硬性規則第 3 條）。成人那一組可以和一般的一樣。

### tweaks.json

```json
[ { "id": "variation", "name": "小幅變化", "text": "", "strength": 0.35, "scene": true },
  { "id": "smile", "name": "微笑", "text": "smile, happy", "strength": 0.5 },
  { "id": "shy", "name": "害羞", "text": "…", "strength": 0.5 },
  { "id": "angry", "name": "生氣", "text": "…", "strength": 0.5 },
  { "id": "sad", "name": "難過", "text": "…", "strength": 0.5 },
  { "id": "fix", "name": "修正崩壞", "text": "…", "strength": 0.3, "negative": "bad hands, …", "scene": true },
  { "id": "custom", "name": "自己寫一句", "text": "", "strength": 0.55, "scene": true } ]
```

- 照 ElondiaRPG 的 TWEAKS（0ek-E）：小幅變化、四種表情、修正崩壞、自己寫一句；`id`、`name` 照上面（介面與玩家存的提示詞組認這幾個 id）。
- `text` 接在原本那一版的正向後面（`variation` 與 `custom` 是空字串：小幅變化只換種子、自己寫一句由玩家寫）；`strength` 是圖生圖的強度，大於 0、不超過 1。
- `negative` 是這一個微調另外加的負面（只寫畫質類）；`scene: true` 的插圖也給（照 Elondia 插圖只有小幅變化、修正崩壞與自己寫一句）。

### sizes.json

```json
{ "portrait": { "w": 832, "h": 1216 }, "scene": { "w": 1216, "h": 832 } }
```

- 立繪是直的（`w < h`）、插圖是橫的（`w > h`）；每一邊是 8 的倍數，在 512～2048。服務不支援的尺寸由引擎取最接近的。

### index.ts

照抄（檔名不同就跟著改）：

```ts
// 生圖提示詞的預設（M7-image-data；格式見 README.md）。介面建 Game 時傳 imageDefaults: IMAGE_DEFAULTS。
import styles from './styles.json'
import body from './tags/body.json'
import sex from './tags/sex.json'
import priv from './tags/private.json'
import cyber from './tags/cyber.json'
import wear from './tags/wear.json'
import scene from './tags/scene.json'
import negative from './negative.json'
import tweaks from './tweaks.json'
import sizes from './sizes.json'

export const IMAGE_DEFAULTS = {
  style: styles.style,
  styles: styles.styles,
  tags: { facts: { ...body, ...sex, ...priv, ...cyber, ...wear }, pov: scene.pov, place: scene.place, places: scene.places },
  negative,
  tweaks,
  sizes,
}
```

`engine/data/index.ts` 加一行 `export { IMAGE_DEFAULTS } from './image'`。

## 改完要做的

- 跑 `npx vitest run --config vitest.pending.config.ts tests/pending/M7-image-data.test.ts` 全綠，再把它搬到 `engine/tests/data/M7-image-data.test.ts`（import 路徑不用改），`dev/invariants.md` 第 1418 條「哪裡驗」的路徑跟著改。
- `npx tsc --noEmit` 0 錯。
- 介面的注入（`ui/src/stores/engine.ts` 建 Game 時加 `imageDefaults: IMAGE_DEFAULTS`）不在這一張，回報時提一句。
