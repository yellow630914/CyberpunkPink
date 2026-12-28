// 測試基礎建設：分層檢查（dev/test-harness.md 第 5 節；CODESCAN 第 3 節）。掃描 engine/src 的 import，
// 違反分層就回報。純函式：吃「路徑 → 原始碼」的表，讀檔在測試那一邊（tests/core/layers.test.ts）。
//
// 規則：
//  1. 下層不 import 上層（L0 型別 → L1 純工具 → L2 內容 → L3 狀態核心 → L4 規則核心 → L5 行動核心 → L6 功能 → L7 外殼）。
//  2. L6 的功能之間不直接 import。
//  3. 引擎不 import vue、pinia 或任何套件，也不 import node: 的模組；不碰瀏覽器的全域物件。
//  4. 正式的程式不 import 測試基礎建設（testkit）與測試檔。
//  5. studio（世界編輯器與 AI 工坊的純函式；dev/adr/0024 D1、Q7）只 import core 與 shell；core、features、shell 不 import studio（規則名 studio）。
//     studio 照樣不 import 套件、不碰瀏覽器 API（規則 3）。層的編號：studio 是 8（在外殼之上），testkit 9，公開介面（index.ts）10。

export interface LayerViolation {
  file: string
  rule: 'upward' | 'feature-to-feature' | 'package' | 'browser' | 'testkit' | 'studio' | 'unknown-layer'
  message: string
}

/** studio 的層（在外殼之上）、測試基礎建設、公開介面的層。 */
export const STUDIO_LAYER = 8
export const TESTKIT_LAYER = 9
export const INDEX_LAYER = 10

/** 一個檔案（相對於 engine/src 的路徑，用 / 分隔）在第幾層；功能另外回傳它的名字，studio 的檔案帶 studio: true。 */
export function layerOf(path: string): { layer: number; feature?: string; studio?: true } | null {
  const p = path.replace(/\\/g, '/').replace(/^\.\//, '')
  if (p.startsWith('core/types/')) return { layer: 0 }
  if (p.startsWith('core/util/')) return { layer: 1 }
  if (p.startsWith('core/content/')) return { layer: 2 }
  if (p.startsWith('core/state/')) return { layer: 3 }
  if (p.startsWith('core/rules/')) return { layer: 4 }
  if (p.startsWith('core/action/') || p.startsWith('core/battle/') || p.startsWith('core/grid/') || p === 'core/kernel.ts' || p === 'core/index.ts') return { layer: 5 }
  // 功能的總表：把所有功能列在一起的那一個檔，算在外殼（它可以 import 每個功能；功能不可以 import 它）
  if (p === 'features/index.ts') return { layer: 7 }
  const f = /^features\/([^/]+)(\/|\.ts$)/.exec(p)
  if (f) return { layer: 6, feature: f[1]!.replace(/\.ts$/, '') }
  if (p.startsWith('shell/')) return { layer: 7 }
  if (p.startsWith('studio/')) return { layer: STUDIO_LAYER, studio: true }
  if (p.startsWith('testkit/')) return { layer: TESTKIT_LAYER }
  if (p === 'index.ts') return { layer: INDEX_LAYER }
  return null
}

const LAYER_NAME = ['L0 型別', 'L1 純工具', 'L2 內容', 'L3 狀態核心', 'L4 規則核心', 'L5 行動核心', 'L6 功能', 'L7 外殼', 'studio', '測試基礎建設', '公開介面']

/** 引擎裡不能出現的瀏覽器全域物件（引擎是純 TypeScript）。 */
const BROWSER_GLOBALS = ['localStorage', 'sessionStorage', 'indexedDB', 'window', 'document', 'navigator', 'location.href', 'XMLHttpRequest', 'HTMLElement']

export function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')
}

/** 原始碼裡所有 import 的目標（靜態、動態、re-export、declare module）。 */
export function importsOf(src: string): string[] {
  const code = stripComments(src)
  const out: string[] = []
  const re = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g
  for (let m = re.exec(code); m; m = re.exec(code)) out.push(m[2]!)
  return out
}

function resolve(from: string, spec: string): string {
  const parts = from.split('/').slice(0, -1)
  for (const seg of spec.split('/')) {
    if (seg === '.' || seg === '') continue
    if (seg === '..') parts.pop()
    else parts.push(seg)
  }
  return parts.join('/')
}

/**
 * 檢查一棵 engine/src 的檔案。files 的鍵是相對於 engine/src 的路徑（例如 core/util/rng.ts）。
 * 測試檔（*.test.ts、*.spec.ts）不檢查分層，但不可以被正式的程式 import。
 */
export function checkLayers(files: Record<string, string>): LayerViolation[] {
  const out: LayerViolation[] = []
  const isTest = (p: string) => /\.(test|spec)\.ts$/.test(p) || p.includes('/__tests__/')
  for (const [file, src] of Object.entries(files)) {
    if (!file.endsWith('.ts') || isTest(file)) continue
    const me = layerOf(file)
    if (!me) {
      out.push({ file, rule: 'unknown-layer', message: `${file} 不在任何一層的資料夾裡（core/types、core/util、core/content、core/state、core/rules、core/action、core/battle、core/grid、features/<功能>、shell、studio、testkit）` })
      continue
    }
    for (const spec of importsOf(src)) {
      if (!spec.startsWith('.')) {
        out.push({ file, rule: 'package', message: `${file} import 了 ${spec}：引擎是純 TypeScript，不 import vue、pinia、node: 或任何套件` })
        continue
      }
      const target = resolve(file, spec)
      if (isTest(`${target}.ts`) || /(^|\/)tests?\//.test(target)) {
        out.push({ file, rule: 'testkit', message: `${file} import 了測試檔 ${spec}` })
        continue
      }
      const candidates = [`${target}.ts`, `${target}/index.ts`, target]
      const hit = candidates.find((c) => c in files) ?? `${target}.ts`
      const other = layerOf(hit)
      if (!other) continue
      if (other.layer === TESTKIT_LAYER && me.layer !== TESTKIT_LAYER) {
        out.push({ file, rule: 'testkit', message: `${file} import 了測試基礎建設 ${spec}：testkit 只給測試用` })
        continue
      }
      if (other.studio && me.layer <= 7) {
        out.push({ file, rule: 'studio', message: `${file}（${LAYER_NAME[me.layer]}）import 了 studio 的 ${hit}：studio 是世界編輯器與 AI 工坊的純函式，引擎的其他地方不 import 它` })
        continue
      }
      if (me.studio && hit.startsWith('features/')) {
        out.push({ file, rule: 'studio', message: `${file}（studio）import 了功能的 ${hit}：studio 只 import core 與 shell（功能的東西經由 kernel 的登錄表讀）` })
        continue
      }
      if (other.layer > me.layer) {
        out.push({ file, rule: 'upward', message: `${file}（${LAYER_NAME[me.layer]}）import 了上層的 ${hit}（${LAYER_NAME[other.layer]}）` })
      } else if (me.layer === 6 && other.layer === 6 && me.feature !== other.feature) {
        out.push({ file, rule: 'feature-to-feature', message: `功能 ${me.feature} 直接 import 了功能 ${other.feature}（${spec}）：L6 之間只能透過登錄表與掛鉤` })
      }
    }
    if (me.layer <= STUDIO_LAYER) {
      const code = stripComments(src).replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, '""')
      for (const g of BROWSER_GLOBALS) {
        if (new RegExp(`(^|[^.\\w$])${g.replace('.', '\\.')}\\b`).test(code)) out.push({ file, rule: 'browser', message: `${file} 用了瀏覽器的 ${g}：引擎不碰瀏覽器 API，由 ui 的 store 把資料傳進來` })
      }
    }
  }
  return out
}

// ---- 功能不讀別的功能的 state.ext（dev/adr/0016 第三節；dev/work/M2-plan.md 第 4 條） ----

export interface ExtViolation {
  file: string
  /** 讀或寫的那個功能 */
  feature: string
  /** state.ext 的鍵 */
  key: string
  /** 這個鍵是哪個功能的 */
  owner: string
  message: string
}

/** 看起來是「整局的狀態」的接收者（state、s、st、work、next、fresh、snap、….state、….work）；actor.ext、unit.ext、instance.ext、origin.ext 不算。 */
const STATE_RECEIVER = /(?:^|[^\w.])(?:state|s|st|work|next|fresh|snap)$|\.(?:state|work)$/
const EXT_ACCESS = /([\w.]*?)\.ext(?:\.([A-Za-z_][\w]*)|\[\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_][\w]*))\s*\])/g
const EXT_CHANGE = /op:\s*'ext'\s*,\s*key:\s*(?:'([^']+)'|([A-Za-z_][\w]*))/g
const KEY_CONST = /\bconst\s+([A-Za-z_]*EXT[A-Za-z_]*|[A-Za-z_]*_KEY)\s*=\s*'([a-z_][a-z0-9_]*)'/g

/** 每個功能自己定義的常數（功能 → 名字 → 值）、鍵 → 擁有的功能，與去掉註解的原始碼（只收功能的檔案）。 */
function scanFeatures(files: Record<string, string>): { consts: Map<string, Map<string, string>>; owners: Map<string, string>; code: Map<string, string> } {
  const consts = new Map<string, Map<string, string>>()
  const owners = new Map<string, string>()
  const code = new Map<string, string>()
  for (const [file, src] of Object.entries(files)) {
    const l = layerOf(file)
    const f = l?.layer === 6 ? (l.feature ?? null) : null
    if (!f || !file.endsWith('.ts') || /\.(test|spec)\.ts$/.test(file)) continue
    const text = stripComments(src)
    code.set(file, text)
    for (const m of text.matchAll(KEY_CONST)) {
      if (!consts.has(f)) consts.set(f, new Map())
      consts.get(f)!.set(m[1]!, m[2]!)
      // 名字帶 EXT 的才是 state.ext 的鍵；_KEY 只用來把常數解成字串（不當成擁有者）；LEGACY_ 開頭的是「引用舊格式的鍵」（舊存檔搬家），也不是擁有
      if (/EXT/.test(m[1]!) && !m[1]!.startsWith('LEGACY_') && !owners.has(m[2]!)) owners.set(m[2]!, f)
    }
  }
  return { consts, owners, code }
}

/** 每一個 state.ext 的鍵是哪個功能的（鍵 → 功能）。測試用它確認掃描真的看到了每個功能的鍵（不是掃了個空）。 */
export function extOwners(files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(scanFeatures(files).owners)
}

/**
 * 明確列出的例外：這個功能可以讀寫那個鍵（一次性的舊存檔搬家這種；不靠常數的取名躲過掃描）。每一筆寫清楚為什麼。
 * 常數的名字用 LEGACY_EXT 開頭（掃描不把它當成「這個鍵是我的」，但寫變更時仍認得出它指的是哪個鍵）。
 */
export const EXT_READ_EXCEPTIONS: ReadonlyArray<{ feature: string; key: string; why: string }> = [
  { feature: 'home', key: 'rest', why: '舊存檔（M2 的 rest 把住處放在 state.ext.rest.home）的搬家：save.loaded 讀一次、搬完清掉（features/home/index.ts）' },
]

/**
 * 掃 engine/src 的功能（features/<功能>/），找出「讀或寫別的功能的 state.ext.<鍵>」。純函式：吃「路徑 → 原始碼」的表（同 checkLayers）。
 *
 * 一個鍵是誰的：在某個功能的檔案裡寫了 `const EXT = '鍵'`（名字帶 EXT 或以 _KEY 結尾）的那個功能。
 * 抓三種寫法：state.ext.鍵、state.ext['鍵']、state.ext[常數]（常數在同一個功能裡找得到），以及報告的變更 { op: 'ext', key: '鍵' }。
 * 註解、字串裡的不算；actor.ext、unit.ext 這種不是整局狀態的不算（共用的資料慣例照 0016 第七節，只認格式）。
 * exceptions 是明確列出的例外（EXT_READ_EXCEPTIONS）：功能與鍵都對上的不算。
 * 功能的總表（features/index.ts）與測試基礎建設、外殼不檢查。
 */
export function checkExtReads(files: Record<string, string>, exceptions: ReadonlyArray<{ feature: string; key: string }> = EXT_READ_EXCEPTIONS): ExtViolation[] {
  const { consts, owners, code } = scanFeatures(files)
  const out: ExtViolation[] = []
  const flag = (file: string, f: string, key: string, how: string): void => {
    const owner = owners.get(key)
    if (exceptions.some((e) => e.feature === f && e.key === key)) return
    if (owner && owner !== f) out.push({ file, feature: f, key, owner, message: `${file}：功能 ${f} ${how}了功能 ${owner} 的 state.ext.${key}（只經由 meterOf、k.stats、k.conditions、內容與核心的狀態讀，經由變更與效果寫）` })
  }
  for (const [file, text] of code) {
    const f = layerOf(file)!.feature!
    // 字串裡寫的不算（例：說明文字提到 state.ext.xxx）：比對的起點落在某個字串裡就略過；方括號寫法的鍵本身是字串，但「.ext[」在字串外面
    const strings = [...text.matchAll(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g)].map((m) => [m.index!, m.index! + m[0].length] as const)
    const inString = (at: number): boolean => strings.some(([a, b]) => at > a && at < b)
    for (const m of text.matchAll(EXT_ACCESS)) {
      if (inString(m.index!) || !STATE_RECEIVER.test(m[1]!)) continue
      const key = m[2] ?? m[3] ?? m[4] ?? consts.get(f)?.get(m[5] ?? '')
      if (key) flag(file, f, key, '讀寫')
    }
    for (const m of text.matchAll(EXT_CHANGE)) {
      if (inString(m.index!)) continue
      const key = m[1] ?? consts.get(f)?.get(m[2] ?? '')
      if (key) flag(file, f, key, '用變更寫')
    }
  }
  return out
}

// ---- 功能不讀別的功能存在角色身上的東西（actor.ext.<鍵>；dev/work/M6-fix-core.md 甲二第 1 項、M6 審查應修 3） ----

/**
 * 角色身上（actor.ext）的鍵是誰的：和 state.ext 同一套「鍵認得出主人」——功能裡名字帶 EXT 的常數（`const EXT = '鍵'`；名字正好是 EXT 的優先，
 * 例：abilities 為了認出別人的變更寫了 `CYBER_EXT = 'cyber'`，鍵仍是 cyberware 的 `EXT`），再加上「鍵就是功能的名字」（gear 存在 actor.ext.gear、
 * deck 存在 actor.ext.deck……這幾個功能直接寫字面的鍵，沒有常數）。認不出主人的鍵（bridge、paths、tendency、identity、origin、profile、body……）
 * 是角色的共用資料慣例（dev/adr/0016 第七節：只認格式），不在這一條裡。
 */
export function actorExtOwners(files: Record<string, string>): Record<string, string> {
  const { consts } = scanFeatures(files)
  const out = new Map<string, string>()
  for (const [f, m] of consts) for (const [name, key] of m) if (name === 'EXT' && !out.has(key)) out.set(key, f)
  for (const [f, m] of consts) for (const [name, key] of m) if (/EXT/.test(name) && !name.startsWith('LEGACY_') && !out.has(key)) out.set(key, f)
  for (const f of consts.keys()) if (!out.has(f)) out.set(f, f)
  for (const file of Object.keys(files)) {
    const f = layerOf(file)?.layer === 6 ? layerOf(file)?.feature : undefined
    if (f && !out.has(f)) out.set(f, f)
  }
  return Object.fromEntries(out)
}

/**
 * 明確列出的例外：這個功能可以讀那個鍵在角色身上的資料（每一筆寫清楚是哪一個共用的慣例；M6 收尾甲二跑一次之後逐筆判斷，都是 M3～M5 定下來、
 * 原始碼註解寫明「只認格式」的讀法）。乙組（M6 收尾）把 work、contract 讀 ext.gear 改成問 gear 的條件與效果之後，它們不在這裡。
 */
export const ACTOR_EXT_EXCEPTIONS: ReadonlyArray<{ feature: string; key: string; why: string }> = [
  { feature: 'trade', key: 'gear', why: '身上穿著、戴著、帶著的不能賣：讀每個隊員 actor.ext.gear 的 worn／acc／carry（M4 定的共用慣例，只認格式；trade/model.ts）' },
  { feature: 'craft', key: 'gear', why: '拆、改之前看這一件是不是正穿著：讀 actor.ext.gear 的 worn／acc／carry（和 trade 同一個慣例；craft/parts.ts）' },
  { feature: 'home', key: 'gear', why: '身上穿著、戴著、帶著的不能存進置物箱：讀每個隊員 actor.ext.gear 的 worn／acc／carry（和 trade、craft 同一個慣例，只認格式；home/stash.ts；0hs）' },
  { feature: 'scene', key: 'deck', why: '內海的性別看化身：actor.ext.deck.avatar.gender（M4 定的共用格式，只認格式；scene/model.ts）' },
  { feature: 'commission', key: 'cyber', why: '有沒有橋與腦部甲板的狀態：讀 actor.ext.cyber.pieces 的共用格式，只認格式、和義體功能的 hasBridge 同一個讀法（commission/assist.ts；0ke-C）' },
  { feature: 'commission', key: 'deck', why: '進不了內海的原因（租的被收回、背包裡的那一副）：讀 actor.ext.deck 的 rental、uid 共用格式，只認格式（commission/assist.ts；0ke-C）' },
  { feature: 'deck', key: 'cyber', why: '招募進來的人裝的是不是自己原本那一副甲板：讀 actor.ext.cyber.pieces 的共用格式，只認格式（和 commission 同一個讀法；deck/npcKit.ts；E4）' },
  { feature: 'enemies', key: 'deck', why: '內海的戰場讀化身的性別：actor.ext.deck.avatar.gender（和 scene 同一個慣例；enemies/forms.ts）' },
  { feature: 'netcombat', key: 'deck', why: '館方借的比賽版構裝：讀 actor.ext.deck.kit 的共用格式，只認格式，破損時不叫玩家修（0lh-C；netcombat/model.ts）' },
  { feature: 'nightclass', key: 'deck', why: '條件 avatar 讀化身的部位：actor.ext.deck.avatar（deck 寫，只認格式；M4-night-resonance）' },
  { feature: 'nightclass', key: 'scene', why: '夜課與成人場景的分工（M4 定）：nightclass 把學會的技能與體位記進 actor.ext.scene（skills、positions），scene 讀' },
  { feature: 'abilities', key: 'scene', why: '夜課裡有 outside 的那幾筆是社交類的技能：讀 actor.ext.scene.skills 看學會了沒（和 nightclass 同一個慣例；abilities/outside.ts）' },
  { feature: 'npcs', key: 'abilities', why: '舊存檔的固定人物補上內容寫的基本功（只做一次）：玩家花在重複那幾級的歷練點退回 actor.ext.abilities.xp、已經會的那一級的課拿掉（lessons；共用格式；npcs/contentStats.ts；fix-v017 F1）' },
  { feature: 'maze', key: 'deck', why: '迷宮館報名：隊員裝著的構裝與潛艙店附的租用甲板，讀 actor.ext.deck 的 slots、rental（共用格式；maze/ops.ts）' },
  { feature: 'netrun', key: 'deck', why: '帶著的腳本：讀 actor.ext.deck.scripts 的共用格式，扣的時候走 deck 的效果 deck_script_use（M3 審查應修 8；netrun/checks.ts）' },
  { feature: 'trade', key: 'deck', why: '賣構裝時裝在甲板槽上的不算備用：讀 actor.ext.deck.slots 的共用格式，只認格式（0ip-B；trade/model.ts）' },
  { feature: 'npcs', key: 'gear', why: '有自己裝備紀錄的人，描述不送內容寫死的穿著：只看 actor.ext.gear 有沒有（不讀內容；穿著由外殼照裝備寫；0gz①，npcs/describe.ts）' },
]

/** 看起來是「一個角色」的接收者：actor、a、pc、patient、who、member、partner、person，或 ….actors[…]、….actors.<id>（可以帶 ! 或 ?）。 */
const ACTOR_RECEIVER = /(?:^|[^\w.$])(?:actor|a|pc|patient|who|member|partner|person)[!?]?$|\.actors(?:\[[^\]]*\]|\.\w+)[!?]?$/
const ACTOR_EXT_ACCESS = /([\w.\]\[!?$]*?)\.ext(?:\??\.([A-Za-z_][\w]*)|\[\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_][\w]*))\s*\])/g

/**
 * 掃 engine/src 的功能，找出「讀別的功能存在角色身上的東西」（actor.ext.<鍵>、a.ext.<鍵>、state.actors[id]?.ext.<鍵>……）。純函式（同 checkExtReads）。
 * 鍵是誰的照 actorExtOwners；認不出主人的鍵是共用的慣例、不算；exceptions（ACTOR_EXT_EXCEPTIONS）裡功能與鍵都對上的不算。
 * 戰鬥單位的 u.ext、unit.ext 與地圖實例、origin 的 ext 不是角色，不在這一條（單位的資料由帶進戰鬥的功能寫、照格式讀）。
 */
export function checkActorExtReads(files: Record<string, string>, exceptions: ReadonlyArray<{ feature: string; key: string }> = ACTOR_EXT_EXCEPTIONS): ExtViolation[] {
  const { consts, code } = scanFeatures(files)
  const owners = actorExtOwners(files)
  const out: ExtViolation[] = []
  for (const [file, text] of code) {
    const f = layerOf(file)!.feature!
    const blank = blankStrings(text)
    for (const m of blank.matchAll(ACTOR_EXT_ACCESS)) {
      if (!ACTOR_RECEIVER.test(m[1] ?? '')) continue
      // 方括號裡的字串鍵：位置照原文取（blankStrings 把字串內容換成空白）
      const at = m.index! + m[0].length
      const raw = text.slice(m.index!, at)
      const lit = /\[\s*(?:'([^']+)'|"([^"]+)")\s*\]$/.exec(raw)
      const key = m[2] ?? lit?.[1] ?? lit?.[2] ?? consts.get(f)?.get(m[5] ?? '')
      if (!key) continue
      const owner = owners[key]
      if (!owner || owner === f || exceptions.some((e) => e.feature === f && e.key === key)) continue
      out.push({ file, feature: f, key, owner, message: `${file}：功能 ${f} 讀了功能 ${owner} 存在角色身上的 actor.ext.${key}（問它的條件、衍生數值或畫面函式；確定是只認格式的共用慣例就列進 ACTOR_EXT_EXCEPTIONS 並寫理由）` })
    }
  }
  return out
}

// ---- M3：新的功能只 import 核心；戰鬥行動都寫 modes；地圖的處理函式開頭先看是哪個世界的（dev/work/M3-plan.md 規定第 3、7 條；dev/work/M3-smoke.md 第 5 點） ----

export interface M3Violation {
  file: string
  rule: 'core-only' | 'action-modes' | 'grid-world'
  message: string
}

/** 把字串與模板字串的內容換成同樣長度的空白（位置不變；結構掃描用）。 */
function blankStrings(code: string): string {
  return code.replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, (m) => `${m[0]}${' '.repeat(Math.max(0, m.length - 2))}${m[m.length - 1]}`)
}

/**
 * 這幾個功能（features/<名字>/ 底下的每個檔案）只 import 自己的檔案與核心（'../../core'、'../../core/…'）：不 import 別的功能、外殼、測試基礎建設、功能的總表。
 * checkLayers 已經擋功能之間與往上；這一條更窄一點：點名的功能一個都不能用核心以外的東西，而且至少掃到一個檔案（名字寫錯不會變成什麼都沒掃）。
 */
export function checkCoreOnlyImports(files: Record<string, string>, features: readonly string[]): M3Violation[] {
  const out: M3Violation[] = []
  for (const f of features) {
    const mine = Object.keys(files).filter((p) => p.startsWith(`features/${f}/`) && p.endsWith('.ts') && !/\.(test|spec)\.ts$/.test(p))
    if (mine.length === 0) out.push({ file: `features/${f}/`, rule: 'core-only', message: `features/${f}/ 底下沒有檔案可以掃（功能的名字寫錯了？）` })
    for (const file of mine) {
      for (const spec of importsOf(files[file]!)) {
        if (!spec.startsWith('.')) {
          out.push({ file, rule: 'core-only', message: `${file} import 了套件 ${spec}` })
          continue
        }
        const target = resolve(file, spec)
        if (target.startsWith(`features/${f}/`) || target === `features/${f}` || target === 'core' || target.startsWith('core/')) continue
        out.push({ file, rule: 'core-only', message: `${file} import 了 ${spec}（${target}）：功能只能 import 自己的檔案與核心（core）` })
      }
    }
  }
  return out
}

/** 一個物件字面（{…}）的最外層的鍵：照逗號分，取每一段開頭的名字；展開（...x）記成 '...'。 */
function topKeys(literal: string): Set<string> {
  const keys = new Set<string>()
  let depth = 0
  let start = 1
  const flush = (end: number): void => {
    const part = literal.slice(start, end).trim()
    const m = /^(?:async\s+|get\s+|set\s+)?(\.\.\.|[A-Za-z_$][\w$]*|['"][^'"]*['"])/.exec(part)
    if (m) keys.add(m[1]!.replace(/['"]/g, ''))
    start = end + 1
  }
  for (let i = 0; i < literal.length; i++) {
    const c = literal[i]!
    if (c === '{' || c === '(' || c === '[') depth++
    else if (c === '}' || c === ')' || c === ']') {
      depth--
      if (depth === 0) flush(i)
    } else if (c === ',' && depth === 1) flush(i)
  }
  return keys
}

export interface ActionDefFound {
  file: string
  /** 行動的 id（寫成字串的才讀得到；用算的寫成 ?） */
  id: string
  /** 最外層有沒有寫 modes（有展開 ...x 的算有：它的來源另外查） */
  modes: boolean
}

/** features/ 底下的每一個「戰鬥行動的定義」：一個物件字面，最外層同時有 owner、group、run。 */
export function scanActionDefs(files: Record<string, string>): ActionDefFound[] {
  const out: ActionDefFound[] = []
  for (const [file, src] of Object.entries(files)) {
    if (!/^features\/.+\.ts$/.test(file) || /\.(test|spec)\.ts$/.test(file) || file === 'features/index.ts') continue
    const raw = stripComments(src)
    const code = blankStrings(raw)
    const stack: number[] = []
    for (let i = 0; i < code.length; i++) {
      if (code[i] === '{') stack.push(i)
      else if (code[i] === '}') {
        const open = stack.pop()
        if (open === undefined) continue
        const keys = topKeys(code.slice(open, i + 1))
        if (!(keys.has('owner') && keys.has('group') && keys.has('run'))) continue
        const id = /\bid:\s*(?:`([^`$]*)`|'([^']*)'|"([^"]*)")/.exec(raw.slice(open, i + 1))
        out.push({ file, id: id ? (id[1] ?? id[2] ?? id[3]!) : '?', modes: keys.has('modes') || keys.has('...') })
      }
    }
  }
  return out
}

/**
 * features/ 底下每一個戰鬥行動的定義都寫了 modes（沒寫就是每一個戰場都有這個行動，現實與內海的行動會互相漏進對方的圓環）。
 * 核心自己的兩個行動（移動、結束回合）在 core/battle，不在掃描範圍。最外層有展開（...def）的不查：它的來源另外查。回傳每一個漏寫的行動。
 */
export function checkActionModes(files: Record<string, string>): M3Violation[] {
  return scanActionDefs(files).filter((d) => !d.modes).map((d) => ({ file: d.file, rule: 'action-modes' as const, message: `${d.file}：戰鬥行動 ${d.id} 沒有寫 modes（沒寫就是每一個戰場都有；現實與內海的行動要各寫自己的戰場）` }))
}

/**
 * 地圖的處理函式一開頭「先看是哪一個世界的地圖」用的函式（M3：網內與迷宮館；M6-people-core：街區、家、車廂與「主角所在街區的地圖」；dev/adr/0023 P13）。
 * 訊息照這張表列出來。
 */
export const GRID_GUARD_FUNCTIONS = ['isNetMapKind', 'inRun', 'hereOf', 'isMazeInstance', 'isStreetMapKind', 'isHomeMapKind', 'isRideMapKind', 'isBlockMapHere', 'isFacilityMapKind', 'inFacilityRoom'] as const
const GRID_GUARD = new RegExp(`\\b(?:${GRID_GUARD_FUNCTIONS.join('|')})\\s*\\(`)
const GRID_HOOKS = /\bk\.grid\.(onEnter|usesOf|onMark|peopleOn)\s*\(/g
/** 一定受檢的功能（M3）：netrun、maze、explore。 */
export const GRID_GUARDED_FEATURES = ['netrun', 'maze', 'explore'] as const

/**
 * 地圖守門要查的功能（dev/work/M6-people-core.md 格甲一第 9 項）：GRID_GUARDED_FEATURES，加上任何註冊 k.grid.peopleOn 的功能
 * （掃 features/<功能>/ 的原始碼，去掉註解與字串之後出現 `k.grid.peopleOn(` 的就列入；照名字排序，去重）。
 * 回答「誰站在這張圖上」的功能一定要守門（只在自己的地圖上回答），所以它的每一個 k.grid 處理函式都一起查。
 */
export function gridGuardFeatures(files: Record<string, string>): string[] {
  const extra = new Set<string>()
  for (const [file, src] of Object.entries(files)) {
    const l = layerOf(file)
    if (l?.layer !== 6 || !l.feature || !file.endsWith('.ts') || /\.(test|spec)\.ts$/.test(file)) continue
    if (/\bk\.grid\.peopleOn\s*\(/.test(blankStrings(stripComments(src)))) extra.add(l.feature)
  }
  const fixed: string[] = [...GRID_GUARDED_FEATURES]
  return [...fixed, ...[...extra].filter((f) => !fixed.includes(f)).sort()]
}

/** 從 code[at]（一個 '(' 或 '{'）起，找到配對的右括號的位置；找不到是 -1。 */
function matchClose(code: string, at: number): number {
  let depth = 0
  for (let i = at; i < code.length; i++) {
    const c = code[i]!
    if (c === '(' || c === '{' || c === '[') depth++
    else if (c === ')' || c === '}' || c === ']') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

/** 最外層的逗號把 args 切開。 */
function splitArgs(args: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < args.length; i++) {
    const c = args[i]!
    if (c === '(' || c === '{' || c === '[') depth++
    else if (c === ')' || c === '}' || c === ']') depth--
    else if (c === ',' && depth === 0) {
      parts.push(args.slice(start, i))
      start = i + 1
    }
  }
  parts.push(args.slice(start))
  return parts.map((p) => p.trim()).filter((p) => p.length > 0)
}

/**
 * 地圖的處理函式（k.grid 的 onEnter、usesOf、onMark、peopleOn）一開頭就先看這是哪一個世界的地圖：現實的街區與房間、還是網內的生成地圖
 * （GRID_GUARD_FUNCTIONS：isNetMapKind、這一趟的行程 inRun、迷宮館的 hereOf／isMazeInstance、isStreetMapKind、isHomeMapKind、isRideMapKind、isBlockMapHere、
 * 設施的小地圖的 isFacilityMapKind／inFacilityRoom）。
 * 不先看的話，同一個功能的處理函式會在另一個世界的地圖上作用（「誰站在這張圖上」會把人放到別人的地圖上）。
 * 看的範圍：處理函式的前 600 個字；處理函式只是呼叫同一個功能裡的另一個函式時（例：usesOf(OWNER, (ctx, m) => usesAt(k, ctx, m))），看那個函式的前 600 個字。
 * features 是要查的功能（資料夾名字；沒給是 gridGuardFeatures(files)：netrun、maze、explore 加上註冊 peopleOn 的功能）；
 * 每一個都要掃到至少一個 k.grid 的註冊（名字寫錯不會變成什麼都沒掃）。
 */
export function checkGridWorldGuards(files: Record<string, string>, features: readonly string[] = gridGuardFeatures(files)): M3Violation[] {
  const out: M3Violation[] = []
  for (const f of features) {
    const mine = Object.entries(files).filter(([p]) => p.startsWith(`features/${f}/`) && p.endsWith('.ts') && !/\.(test|spec)\.ts$/.test(p))
    const code = new Map(mine.map(([p, src]) => [p, blankStrings(stripComments(src))]))
    const bodyOf = (name: string): string | null => {
      for (const c of code.values()) {
        const m = new RegExp(`\\bfunction\\s+${name}\\b[^{]*\\{|\\bconst\\s+${name}\\b[^=]*=\\s*(?:async\\s*)?\\([^)]*\\)[^=]*=>\\s*\\{?`).exec(c)
        if (m) return c.slice(m.index + m[0].length, m.index + m[0].length + 600)
      }
      return null
    }
    let seen = 0
    for (const [file, c] of code) {
      for (const m of c.matchAll(GRID_HOOKS)) {
        seen++
        const open = m.index! + m[0].length - 1
        const close = matchClose(c, open)
        const args = splitArgs(c.slice(open + 1, close < 0 ? c.length : close))
        const handler = args[args.length - 1] ?? ''
        const arrow = handler.indexOf('=>')
        let body = arrow >= 0 ? handler.slice(arrow + 2, arrow + 2 + 600) : (bodyOf(handler) ?? '')
        const call = /^\s*\(?\s*([A-Za-z_$][\w$]*)\s*\(/.exec(body)
        if (!GRID_GUARD.test(body) && call) body = bodyOf(call[1]!) ?? body
        if (!GRID_GUARD.test(body.slice(0, 600))) out.push({ file, rule: 'grid-world', message: `${file}：k.grid.${m[1]} 的處理函式一開頭沒有先看是哪個世界的地圖（${GRID_GUARD_FUNCTIONS.join('、')} 其中一個）` })
      }
    }
    if (seen === 0) out.push({ file: `features/${f}/`, rule: 'grid-world', message: `features/${f}/ 底下找不到任何 k.grid 的處理函式可以掃（功能的名字寫錯了？）` })
  }
  return out
}
