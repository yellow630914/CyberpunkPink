// L2 內容：內容登錄表。每個領域（屬性、基本功、出身、特質、物品、行動種類……）是一個 kind，各自有驗證。
// 取代 ElondiaRPG 那個 2,706 行的 data.ts：核心只認得「一筆內容有 id」與每一種都能寫的名稱 name（NAME_FIELD），其餘由註冊 kind 的人定義。
// 格式錯誤一律擋下：欄位不對、id 重複、引用不存在的東西（GAME_DESIGN 第 3 節第 13 條）。
// 覆蓋（模組、世界包）照「快照 → 還原 → 套用」：每次都從乾淨的基底重新套，不會越疊越髒。

import { MIN_AGE, underageAt } from '../util/age'
import { isId, isRecord } from '../util/sanitize'
import { clone } from '../util/clone'
import { UNREG_STACK_ID, UNREG_STACK_NAME } from './product'
import type { ContentProblem } from './problems'

export interface ContentEntry {
  id: string
  [field: string]: unknown
}

/**
 * 名稱（M7-names；DATA 第 1 節「name」）：**每一種內容都可以寫 `name`**（不空的文字；validate 這一層選填，編輯器沒寫只提醒）。核心統一收：
 * - 格式在 validateEntries 查：有寫就要是不空的文字（功能自己已經說了 name 的問題就不重複）。
 * - 功能的 validate 拿到的那一筆是 hideName 過的：`e.name` 讀得到，但它不是可列舉的鍵（Object.keys、for…in、展開、JSON 都看不到），
 *   所以最外層不收多鍵的種類（規則表、npc_life、quest……）不會把它當成多的鍵；要 name 的種類（物品、人物……）照舊讀得到、照舊自己查。
 * - 存進登錄表時：validate 不收「可列舉的 name」的種類，存的那一筆的 name 也是不可列舉的（功能讀規則表時重跑自己的格式檢查、照鍵合併預設，
 *   都不會看到它；`get(...).name` 照樣讀得到）；其餘種類照原樣存。收不收由那一種第一筆有 name、本身合格的那一筆決定，之後記住（ContentRegistry 的 takesName）。
 * dev/adr/0024「實作補記：M7-names」。
 */
export const NAME_FIELD = 'name'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 有沒有可列舉的 name。 */
const shownName = (e: object): boolean => Object.getOwnPropertyDescriptor(e, NAME_FIELD)?.enumerable === true

/**
 * 這一筆的 name 改成不可列舉（`e.name` 讀得到；Object.keys、for…in、展開、JSON 看不到）。回傳新的淺拷貝（鍵的順序照舊、name 拿到最後），
 * 不改傳進來的；沒有可列舉的 name 原樣回傳。
 */
export function hideName<T extends object>(e: T): T {
  if (!shownName(e)) return e
  const out: Record<string, unknown> = {}
  for (const [key, v] of Object.entries(e)) if (key !== NAME_FIELD) out[key] = v
  Object.defineProperty(out, NAME_FIELD, { value: (e as Record<string, unknown>)[NAME_FIELD], enumerable: false, writable: true, configurable: true })
  return out as T
}

/** 複製一筆（JSON 的複製），不可列舉的 name 照樣帶過去（JSON 會把它丟掉）。 */
function copyEntry(e: ContentEntry): ContentEntry {
  const c = clone(e)
  const d = Object.getOwnPropertyDescriptor(e, NAME_FIELD)
  if (d && !d.enumerable) Object.defineProperty(c, NAME_FIELD, { value: d.value, enumerable: false, writable: true, configurable: true })
  return c
}

export interface ContentKindDef<T extends ContentEntry = ContentEntry> {
  kind: string
  /** 誰註冊的（core 或功能 id），探針與錯誤訊息用 */
  owner: string
  /** 驗證一筆的格式；回傳錯誤訊息（空的就是合格）。id 的格式與重複由登錄表檢查，這裡不用管。 */
  validate(entry: Record<string, unknown>): string[]
  /** 這一筆引用了哪些別的內容：[kind, id]。checkRefs 用它找出引用不存在的東西。 */
  refs?(entry: T): Array<[kind: string, id: string]>
  /**
   * 這一筆寫到的風格（風格表 style_tag 的 id；M7-small-7，dev/adr/0063）：[欄位的位置, 風格 id]。
   * 和 refs 不同：查不到**只警告**（core/rules/styleRefs.ts 的 styleWarnings，接在 contentWarnings 後面），不擋載入、不逐筆剔除。
   * 只回寫了的、不空的字串；格式錯的欄位由 validate 管，這裡略過。
   */
  styles?(entry: T): Array<[field: string, style: string]>
  /**
   * 規則表（數字、種類表：各種 `*_rule`、事件範圍、設施種類、店的種類、戰鬥的模式與狀態……）：
   * 後載入的包可以用同一個 id 整筆取代前面的（核心包 CORE_PACK 先載入，示意世界包、測試、模組後載入）。
   * 內容類（技能、物品、敵人、事件、勢力……）不寫這個：id 重複照舊整批擋下；要改內容用覆蓋（applyOverlays）。
   * 取代是整筆換掉、不是合併：沒寫的欄位由功能自己的預設補（每個功能讀規則表都是「資料蓋掉內建的預設」）。
   * 同一個包裡 id 重複照舊擋下。dev/adr/0017。
   */
  overridable?: boolean
  /**
   * 載入時補的預設（M7-engine-followups-4；dev/adr/0035）：validate 收下沒寫的欄位，存進登錄表的那一份（複製）交給它補上沒寫的鍵，功能讀到的一定有值。
   * 直接改傳進來的那一份（已經是複製）；只補沒寫的鍵、不改寫了的。載入、逐筆套用、覆蓋都走 stored()，所以只有這一個入口。
   * 匯出世界包照包裡原樣（studio 的 exportPack 讀包，不讀登錄表），補的值不會寫回去。
   */
  fill?(entry: Record<string, unknown>): void
  /**
   * 只丟那一欄的問題（M7-context-core；M7-plan 9.41 W10）：像描述欄位這種「這一欄壞了不影響這一筆其餘」的欄位，回傳 { field, msg }。
   * validate／validateEntries 照樣列出（ContentProblem.field 標是哪一欄），所以內建的包、覆蓋照舊整批擋（我們自己的資料要乾淨）；
   * 玩家的包（core/content/pack.ts 的 applyPlayerPacks）：這一筆照收、拿掉那幾欄，問題記在 PlayerApply.dropped（載入報告），不算這一筆壞掉。
   */
  fieldProblems?(entry: Record<string, unknown>): Array<{ field: string; msg: string }>
  /**
   * 背包種類（M7-engine-D；dev/adr/0039 第三節）：這種內容在背包（state.inventory）裡照 id 成疊放，效果 `item` 給得出、條件 `has_item` 數得到。
   * item、part（核心）、construct、skin（deck）、quickhack（hack）寫 true；要 data.uid 的（設計圖做成的成品、甲板）不寫。
   * 背包的疊只記 id，所以兩個背包種類不能有同一個 id（bagProblems，ready 時查）。
   */
  bag?: boolean
}

export class ContentError extends Error {
  constructor(public readonly problems: string[]) {
    super(`內容的格式錯誤（${problems.length} 個）：\n${problems.slice(0, 20).join('\n')}`)
    this.name = 'ContentError'
  }
}

/** 一份覆蓋：每個 kind 可以新增或取代幾筆、拿掉幾筆。 */
export interface ContentOverlay {
  id: string
  content: Record<string, { set?: ContentEntry[]; remove?: string[] }>
}

/** 世界包：一批內容，鍵是 kind。 */
export interface ContentPack {
  id: string
  version?: number
  content: Record<string, ContentEntry[]>
}

type Store = Map<string, ContentEntry>

export class ContentRegistry {
  private kinds = new Map<string, ContentKindDef>()
  private stores = new Map<string, Store>()
  private base: Map<string, Store> | null = null
  /** 來源索引：kind → id → 寫過它的包（照順序）；被拿掉的：kind → id → 拿掉它的包 */
  private sources = new Map<string, Map<string, string[]>>()
  private removed = new Map<string, Map<string, string>>()
  /** 種類 → 它的 validate 收不收可列舉的 name（第一次存有 name 的那一筆時決定；見 NAME_FIELD） */
  private takesName = new Map<string, boolean>()
  private listeners: Array<(event: { type: 'kind' | 'load'; kind: string; owner: string; count?: number }) => void> = []

  onChange(fn: (event: { type: 'kind' | 'load'; kind: string; owner: string; count?: number }) => void): void {
    this.listeners.push(fn)
  }

  defineKind<T extends ContentEntry>(def: ContentKindDef<T>): void {
    if (this.kinds.has(def.kind)) throw new Error(`內容種類重複註冊：${def.kind}（已經由 ${this.kinds.get(def.kind)!.owner} 註冊）`)
    this.kinds.set(def.kind, def as unknown as ContentKindDef)
    this.stores.set(def.kind, new Map())
    for (const fn of this.listeners) fn({ type: 'kind', kind: def.kind, owner: def.owner })
  }

  hasKind(kind: string): boolean {
    return this.kinds.has(kind)
  }

  /** 這個種類是不是規則表（後載入的包可以取代同一個 id）。沒有這個種類回傳 false。 */
  isOverridable(kind: string): boolean {
    return this.kinds.get(kind)?.overridable === true
  }

  kindIds(): string[] {
    return [...this.kinds.keys()]
  }

  /** 背包種類（bag: true），照註冊的順序（item 最先）。 */
  bagKinds(): string[] {
    return [...this.kinds.values()].filter((d) => d.bag === true).map((d) => d.kind)
  }

  /** 背包裡這個 id 是哪一種的哪一筆：照 bagKinds 的順序找第一個有的；都沒有回傳 undefined。 */
  bagEntry<T extends ContentEntry = ContentEntry>(id: string): { kind: string; entry: T } | undefined {
    for (const kind of this.bagKinds()) {
      const entry = this.stores.get(kind)?.get(id)
      if (entry) return { kind, entry: entry as T }
    }
    return undefined
  }

  /**
   * 背包裡一疊東西（ItemStack.id、變更 item 的 id）給玩家看的名字（待修 0w；dev/work/0w-names.md）。只讀。
   * 先照 bagEntry（背包種類，item 最先）；那一筆沒寫名字、或這個 id 不是背包種類（設計圖做成的成品、甲板、機甲武器這類也會進背包）時，
   * 照註冊的順序看其他種類（規則表不看），第一個寫了名字的；都沒有回傳 id。
   */
  stackName(id: string): string {
    const bag = this.bagEntry(id)?.entry[NAME_FIELD]
    if (isText(bag)) return bag
    for (const [kind, store] of this.stores) {
      if (this.kinds.get(kind)?.overridable === true) continue
      const name = store.get(id)?.[NAME_FIELD]
      if (isText(name)) return name
    }
    // 未登錄零件那一疊（內嵌零件住在狀態裡，內容裡沒有這個 id）：寫中文，不露 id（0hw、0fd K11）
    return id === UNREG_STACK_ID ? UNREG_STACK_NAME : id
  }

  /**
   * 兩個背包種類有同一個 id（背包的疊分不出是哪一種）：記在後面那一種上。readyFeatures 查。
   * 例外：前面那一筆是 item 而且名字一樣——那是同一件東西在物品目錄的那一面（商店、背包的顯示；舊的測試資料給構裝與 SKIN 配同名的物品），
   * bagEntry 照順序先拿到 item 的那一筆，名字一樣就不會說錯。
   */
  bagProblems(): string[] {
    const seen = new Map<string, string>()
    const out: string[] = []
    for (const kind of this.bagKinds()) {
      for (const [id, e] of this.stores.get(kind)!) {
        const first = seen.get(id)
        if (!first) seen.set(id, kind)
        else if (!(first === 'item' && this.get('item', id)?.[NAME_FIELD] === e[NAME_FIELD])) out.push(`${kind}/${id}：和 ${first} 的 id 重複（背包裡分不出是哪一種；只有和物品同名的一筆可以同 id）`)
      }
    }
    return out
  }

  /** 驗證一批內容，不寫入。回傳錯誤訊息（validateEntries 的 msg；舊的程式與測試用這個）。 */
  validate(kind: string, entries: unknown): string[] {
    return this.validateEntries(kind, entries).map((p) => p.msg)
  }

  /**
   * 驗證一批內容，不寫入。回傳結構化的問題（stage 是 load；dev/adr/0024 D10）：每一筆照 index 對到 id（id 本身不合格、不是物件的沒有 id），
   * pack 有給就帶上（世界包的逐筆剔除用）。訊息和 validate 的一字不差。
   */
  validateEntries(kind: string, entries: unknown, pack?: string): ContentProblem[] {
    const from = pack === undefined ? {} : { pack }
    const def = this.kinds.get(kind)
    if (!def) return [{ stage: 'load', msg: `${kind}：沒有這個內容種類`, kind, ...from }]
    if (!Array.isArray(entries)) return [{ stage: 'load', msg: `${kind}：要是一個陣列`, kind, ...from }]
    const problems: ContentProblem[] = []
    const seen = new Set<string>()
    entries.forEach((e, i) => {
      const at = `${kind}[${i}]`
      if (!isRecord(e)) return void problems.push({ stage: 'load', msg: `${at}：要是一個物件`, kind, ...from })
      if (!isId(e.id)) return void problems.push({ stage: 'load', msg: `${at}.id：要是小寫英文、數字與底線（拿到 ${JSON.stringify(e.id)}）`, kind, ...from })
      const one = (msg: string): ContentProblem => ({ stage: 'load', msg, kind, id: e.id as string, ...from })
      if (seen.has(e.id)) problems.push(one(`${at}.id：${e.id} 重複`))
      seen.add(e.id)
      // 名稱（NAME_FIELD）：功能看到的 name 讀得到、列舉不到；格式由核心查
      const own = def.validate(hideName(e))
      for (const p of own) problems.push(one(`${kind}/${e.id}：${p}`))
      // 只丟那一欄的問題（W10）：帶 field
      for (const f of def.fieldProblems?.(hideName(e)) ?? []) problems.push({ ...one(`${kind}/${e.id}：${f.msg}`), field: f.field })
      if (e[NAME_FIELD] !== undefined && !isText(e[NAME_FIELD]) && !own.some((p) => p.includes(NAME_FIELD))) problems.push(one(`${kind}/${e.id}：name 要是不空的文字（這一筆的名稱）`))
      // 年齡的底線（AI_TASKS 2.5 節；使用者 2026-11-25「一律擋下」）：任何內容種類、任何深度的 age 欄位低於 18 都不收。
      // 載入、整包匯入、覆蓋、世界包都走這裡，不靠哪個功能裝了沒裝（B038）
      for (const at of underageAt(e)) problems.push(one(`${kind}/${e.id}：${at} 不能低於 ${MIN_AGE}：所有人物都是成年人`))
    })
    return problems
  }

  /** 已經載入過的 id 又出現：規則表（overridable）可以取代，其餘算重複。replace 沒給就看這個種類是不是規則表。 */
  private duplicates(kind: string, entries: unknown, replace?: boolean): string[] {
    const store = this.stores.get(kind)
    if (!store || !Array.isArray(entries) || (replace ?? this.kinds.get(kind)?.overridable === true)) return []
    return entries.flatMap((e) => (isRecord(e) && typeof e.id === 'string' && store.has(e.id) ? [`${kind}/${e.id}：id 重複（已經載入過）`] : []))
  }

  /**
   * 載入一批內容。有任何格式錯誤或 id 已經存在就整批不收，丟出 ContentError。
   * 規則表（overridable 的種類）或 opts.replace 是 true：id 已經存在就取代。
   * opts.source 是寫它的包（來源索引；sourcesOf）；沒給就不記（功能在 install 時自己放的預設）。
   */
  load(kind: string, entries: unknown, opts: { replace?: boolean; source?: string } = {}): void {
    const problems = [...this.validate(kind, entries), ...this.duplicates(kind, entries, opts.replace)]
    if (problems.length) throw new ContentError(problems)
    const store = this.stores.get(kind)!
    for (const e of entries as ContentEntry[]) {
      store.set(e.id, this.stored(kind, e))
      if (opts.source !== undefined) this.noteSource(kind, e.id, opts.source)
    }
    for (const fn of this.listeners) fn({ type: 'load', kind, owner: this.kinds.get(kind)!.owner, count: (entries as unknown[]).length })
  }

  /**
   * 載入一個包：每一種的格式與重複先全部檢查，有問題整包不收（不會載到一半）。規則表後載入的取代前面的。
   * 內建的包（規則包、基本世界、舊的 ContentPack）走這裡；每一筆在來源索引記成這個包的 id。玩家的包逐筆套，見 core/content/pack.ts。
   */
  loadPack(pack: ContentPack): void {
    const problems: string[] = []
    for (const [kind, entries] of Object.entries(pack.content)) problems.push(...this.validate(kind, entries), ...this.duplicates(kind, entries))
    if (problems.length) throw new ContentError(problems)
    for (const [kind, entries] of Object.entries(pack.content)) this.load(kind, entries, { source: pack.id })
  }

  // ---- 世界包逐筆套用（core/content/pack.ts 的 applyPlayerPack 用；dev/adr/0024 D2） ----

  /**
   * 寫進一筆（新增或整筆取代），不驗證：呼叫的人先用 validateEntries 查過。來源索引記上 source；這一筆之前被拿掉過就不再算被拿掉。
   */
  setEntry(kind: string, entry: ContentEntry, source: string): void {
    const store = this.stores.get(kind)
    if (!store) throw new Error(`沒有這個內容種類：${kind}`)
    store.set(entry.id, this.stored(kind, entry))
    this.noteSource(kind, entry.id, source)
    this.removed.get(kind)?.delete(entry.id)
  }

  /** 拿掉一筆，記下是哪個包拿掉的（removedBy）。沒有這一筆回傳 false、什麼都不改。 */
  removeEntry(kind: string, id: string, source: string): boolean {
    const store = this.stores.get(kind)
    if (!store?.has(id)) return false
    store.delete(id)
    let row = this.removed.get(kind)
    if (!row) this.removed.set(kind, (row = new Map()))
    row.set(id, source)
    return true
  }

  /**
   * 存進登錄表的那一份（複製）：這個種類的 validate 不收可列舉的 name 時，name 存成不可列舉的（見 NAME_FIELD）。
   * 收不收看這一種第一筆有 name 的：可列舉的 name 讓 validate 多出問題就是不收；那一筆本身不合格（藏起 name 也有問題）時只決定這一筆、不記住。
   */
  private stored(kind: string, e: ContentEntry): ContentEntry {
    const c = copyEntry(e)
    this.kinds.get(kind)?.fill?.(c as Record<string, unknown>)
    if (!shownName(c)) return c
    let takes = this.takesName.get(kind)
    if (takes === undefined) {
      const def = this.kinds.get(kind)!
      const safe = (x: Record<string, unknown>): string[] | null => {
        try {
          return def.validate(x)
        } catch {
          return null
        }
      }
      const hidden = safe(hideName(clone(c))), shown = safe(clone(c))
      takes = hidden !== null && shown !== null && shown.every((p) => hidden.includes(p))
      if (hidden !== null && hidden.length === 0) this.takesName.set(kind, takes)
    }
    return takes ? c : hideName(c)
  }

  // ---- 來源索引（DATA 15.4）：每一筆是哪幾個包寫的 ----

  private noteSource(kind: string, id: string, source: string): void {
    let row = this.sources.get(kind)
    if (!row) this.sources.set(kind, (row = new Map()))
    const list = row.get(id)
    if (!list) row.set(id, [source])
    else if (list[list.length - 1] !== source) list.push(source)
  }

  /** 寫過這一筆的包，照順序（同一個包連續寫兩次只記一次）。沒有記過是空陣列。被拿掉的照樣留著寫過它的包。 */
  sourcesOf(kind: string, id: string): string[] {
    return [...(this.sources.get(kind)?.get(id) ?? [])]
  }

  /** 最後寫這一筆的包；這一筆現在不在（被拿掉了、或從沒有記過來源）是 undefined。 */
  originOf(kind: string, id: string): string | undefined {
    if (!this.has(kind, id)) return undefined
    const list = this.sources.get(kind)?.get(id)
    return list?.[list.length - 1]
  }

  /** 拿掉這一筆的包；沒有被拿掉（或之後又被寫回來）是 undefined。 */
  removedBy(kind: string, id: string): string | undefined {
    return this.removed.get(kind)?.get(id)
  }

  get<T extends ContentEntry = ContentEntry>(kind: string, id: string): T | undefined {
    return this.stores.get(kind)?.get(id) as T | undefined
  }

  /** 一定要有；沒有就丟錯（引用不存在的東西）。 */
  require<T extends ContentEntry = ContentEntry>(kind: string, id: string): T {
    const e = this.get<T>(kind, id)
    if (!e) throw new Error(`引用了不存在的內容：${kind}/${id}`)
    return e
  }

  has(kind: string, id: string): boolean {
    return !!this.stores.get(kind)?.has(id)
  }

  list<T extends ContentEntry = ContentEntry>(kind: string): T[] {
    return [...(this.stores.get(kind)?.values() ?? [])] as T[]
  }

  /** 引用檢查：每一筆的 refs 都要找得到。回傳問題的清單（空的就是全部找得到）。refProblems 的 msg。 */
  checkRefs(): string[] {
    return this.refProblems().map((p) => p.msg)
  }

  /** 引用檢查的結構版本（stage 是 refs）：kind、id 是引用的那一筆，ref 是引用不到的 [kind, id]。順序和 checkRefs 一樣。 */
  refProblems(): ContentProblem[] {
    const problems: ContentProblem[] = []
    for (const [kind, def] of this.kinds) {
      if (!def.refs) continue
      for (const e of this.stores.get(kind)!.values()) {
        for (const [k, id] of def.refs(e)) if (!this.has(k, id)) problems.push({ stage: 'refs', msg: `${kind}/${e.id}：引用了不存在的 ${k}/${id}`, kind, id: e.id, ref: [k, id] })
      }
    }
    return problems
  }

  /**
   * 每一筆寫到的風格（種類的 styles；M7-small-7）：照種類註冊的順序、每一種照存的順序。styles 丟錯的那一筆略過（格式錯由 validate 管）。
   * 查不查得到由呼叫的人決定（core/rules/styleRefs.ts）。
   */
  styleRefs(): Array<{ kind: string; id: string; field: string; style: string }> {
    const out: Array<{ kind: string; id: string; field: string; style: string }> = []
    for (const [kind, def] of this.kinds) {
      if (!def.styles) continue
      for (const e of this.stores.get(kind)!.values()) {
        let refs: Array<[string, string]>
        try {
          refs = def.styles(e)
        } catch {
          continue
        }
        for (const [field, style] of refs) if (isText(style)) out.push({ kind, id: e.id, field, style })
      }
    }
    return out
  }

  /** 這一筆引用了哪些別的內容（種類的 refs；沒有這一筆或這個種類沒寫 refs 是空陣列）。逐筆剔除的連鎖用。 */
  refsOf(kind: string, id: string): Array<[string, string]> {
    const def = this.kinds.get(kind)
    const e = this.stores.get(kind)?.get(id)
    if (!def?.refs || !e) return []
    try {
      return def.refs(e)
    } catch {
      return []
    }
  }

  // ---- 覆蓋：快照 → 還原 → 套用 ----

  /** 把現在的內容記成基底。第一次套覆蓋時自動做。 */
  snapshotBase(): void {
    this.base = new Map([...this.stores].map(([k, s]) => [k, new Map([...s].map(([id, e]) => [id, copyEntry(e)]))]))
  }

  /** 還原到基底（沒有基底就不動）。 */
  restoreBase(): void {
    if (!this.base) return
    for (const [k, s] of this.base) this.stores.set(k, new Map([...s].map(([id, e]) => [id, copyEntry(e)])))
  }

  /**
   * 套用一組覆蓋：先還原到基底，再照順序套。任何一份有格式錯誤或引用斷掉，整組不套（還原回基底）並丟出 ContentError。
   */
  applyOverlays(overlays: ContentOverlay[]): void {
    if (!this.base) this.snapshotBase()
    this.restoreBase()
    const problems: string[] = []
    for (const ov of overlays) {
      for (const [kind, patch] of Object.entries(ov.content)) {
        const store = this.stores.get(kind)
        if (!store) {
          problems.push(`覆蓋 ${ov.id}：沒有 ${kind} 這個內容種類`)
          continue
        }
        const errs = this.validate(kind, patch.set ?? [])
        if (errs.length) {
          problems.push(...errs.map((e) => `覆蓋 ${ov.id}：${e}`))
          continue
        }
        for (const e of patch.set ?? []) store.set(e.id, this.stored(kind, e))
        for (const id of patch.remove ?? []) store.delete(id)
      }
    }
    problems.push(...this.checkRefs())
    if (problems.length) {
      this.restoreBase()
      throw new ContentError(problems)
    }
  }
}
