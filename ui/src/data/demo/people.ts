import type { Change, ContentPack, GameState, Kernel } from '@engine/src'
import { meetChanges } from '@engine/src/features/npcs'
import { joinChanges } from '@engine/src/features/roster'
import { blockIdOf, markerOfFacility } from './world'
import { DISTRICTS } from '../districts'
import { patchCore } from './core'
import GEN_DATA from './people.gen.json'

/**
 * 示意世界包的人（dev/work/M2-ui-people.md 第 7 項）：把 ui/src/data/npcs.ts、roster.ts 的示意人物整理成引擎的內容。
 * 格式是引擎的內容種類（npc、npc_gen、name_pool），整份是資料，沒有規則；正式內容匯入之後整包換掉。
 *
 * - 固定 NPC 用 engine/data 已經有的 id（那邊只有 id 與名字）。`npc` 是可覆寫的內容（dev/adr/0017 M2 修正批第 14 項），
 *   載入順序在後的這個包整筆取代核心包同 id 的那幾筆，不必先濾掉。
 * - 每區一筆生成規則（npc_gen）與名字池：第一次走進一區時引擎照它生成街坊與行者，種子相同名單就相同。
 *   名字池與 13.8 的表是設計書 NPC_SYSTEM 第 13 節（people.gen.json，tools/import/npc_gen.py 產生；不要手改）；這裡只補出沒表與路數（NPC-GEN-1）。
 * - 開局的名冊：建角的開新局，成員由引擎照出身的名冊放進去（`creation.commit` 的後續），這裡只給候選人（奈奈、喬）；
 *   沒有主角的示意局（建角之前，people.demoChanges）沒有出身，成員（小麥、雷）也由 `demoPeopleChanges` 給。
 *   成員要在 state 有角色、帶路數才進得了隊伍。
 */

type Rec = Record<string, unknown>

const DAY = ['morning', 'noon', 'afternoon']
const EVENING = ['prime', 'late']
const AFTERNOON_ON = ['afternoon', 'prime', 'late']
const ALL = ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']

const bridge = (sensitivity: number, tolerance: number, craving: number, docility: number) => ({ sensitivity, tolerance, craving, docility })

/** 示意要加的欄位（補丁）：id 對 engine/data 已有的固定 NPC，名字、備註等核心有的照核心（patchCore 複製核心那一筆再放這些） */
const NPC_PATCHES: Rec[] = [
  {
    id: 'npc_xiaomai', name: '小麥', kind: 'runner', age: 22, gender: 'female', occupation: '蜂巢的信差', guard: 13, wealth: 1,
    haunts: [
      // 下午到夜裡在四號塔的晾衣場（開局那一刻就在那裡）；早上與中午在街上跑信
      { district: 'hive', block: blockIdOf('hive', '四號塔'), facility: 'fac_talk', time: AFTERNOON_ON },
      { district: 'hive', block: blockIdOf('hive', '四號塔'), time: ['morning', 'noon'], weight: 2 },
      { district: 'hive', block: blockIdOf('hive', '天井市場'), time: ['morning', 'noon'], weight: 1 },
    ],
    persona: { attrs: ['嘴甜'], quadrants: ['愛熱鬧', '護短'] },
    tendencies: { axes: { relation: 1, sense: 0, body: 0, costume: 0 }, tags: { tg_sub: 'has' } },
    bridge: bridge(45, 30, 20, 35), sink: 12,
    paths: [{ path: 'fixer', slot: 'main', tier: 3 }],
    flags: ['likes:food'], attrs: { body: 11, reflex: 13, tech: 10, intellect: 11, resolve: 10, charm: 14 }, skills: { negotiate: 3, streetwise: 3 },
  },
  {
    id: 'npc_lian', name: '阿蓮', kind: 'citizen', age: 37, gender: 'female', occupation: '阿蓮雜貨的老闆', guard: 15, wealth: 3,
    haunts: [{ district: 'hive', block: blockIdOf('hive', '天井市場'), facility: 'fac_shop', time: ['morning', 'noon', 'afternoon', 'prime'] }],
    persona: { attrs: ['老派'], quadrants: ['按部就班', '記仇'] },
    flags: ['fixer'], attrs: { charm: 13, intellect: 13 }, skills: { negotiate: 3 },
  },
  {
    id: 'npc_hebo', name: '何伯', kind: 'citizen', age: 71, gender: 'male', occupation: '四號塔的樓長', guard: 12, wealth: 1,
    // 何伯待在自己的樓長室（M6-ui-quest：「談那件事」要他和主角在同一個設施）
    haunts: [{ district: 'hive', block: blockIdOf('hive', '四號塔'), facility: markerOfFacility(blockIdOf('hive', '四號塔'), 'hebo') ?? undefined, time: ALL }],
    persona: { attrs: ['老派'], quadrants: ['按部就班'] },
    flags: ['no_steal'], attrs: { body: 8 },
  },
  {
    id: 'npc_fengfeng', name: '縫縫', kind: 'staff', age: 35, gender: 'female', occupation: '地下室診所的無照改造師', guard: 14, wealth: 2,
    haunts: [{ district: 'hive', block: blockIdOf('hive', '四號塔'), facility: 'fac_clinic', time: ['morning', 'noon', 'afternoon', 'prime', 'late'] }],
    persona: { attrs: ['三無'], quadrants: ['獨來獨往'] },
    attrs: { tech: 15, intellect: 13 }, skills: { mechanics: 3, cyberware: 3 },
  },
  {
    id: 'npc_ray', name: '雷', kind: 'runner', age: 27, gender: 'male', occupation: '跑酒吧與賭場的掮客', guard: 14, wealth: 2,
    // 好感度的門檻（NPC_SYSTEM 7.4 節）：行者的模板，親密度 80 要一件關係事件才能再往上；詳情裡會顯示一句說明
    affinity_template: 'runner',
    haunts: [
      { district: 'kabuki42', block: blockIdOf('kabuki42', '中城段・北'), time: EVENING, weight: 3 },
      { district: 'kabuki42', block: blockIdOf('kabuki42', '上城段'), time: DAY, weight: 1 },
    ],
    persona: { attrs: ['小惡魔'], quadrants: ['愛熱鬧', '見機行事'] },
    tendencies: { axes: { relation: 2, sense: 0, body: 0, costume: 0 }, tags: { tg_dom: 'has' } },
    bridge: bridge(30, 45, 35, 15), sink: 24,
    paths: [{ path: 'fixer', slot: 'main', tier: 3 }, { path: 'gunner', slot: 'sub', tier: 2 }],
    attrs: { body: 12, reflex: 13, tech: 10, intellect: 12, resolve: 11, charm: 14 }, skills: { negotiate: 3, firearms: 2 },
  },
  {
    id: 'npc_monroe', name: '夢露', kind: 'citizen', age: 39, gender: 'female', occupation: '四十二番街的中間人', guard: 16, wealth: 4,
    haunts: [{ district: 'kabuki42', block: blockIdOf('kabuki42', '中城段・北'), time: ['afternoon', 'prime', 'late'] }],
    persona: { attrs: ['嘴甜'], quadrants: ['記仇', '見機行事'] },
    flags: ['fixer'], attrs: { charm: 15, intellect: 13 }, skills: { negotiate: 4 },
  },
  {
    id: 'npc_nana', name: '奈奈', kind: 'runner', age: 23, gender: 'female', faction: 'rouge', occupation: '胭脂堂的跑腿，代號「九」', guard: 15, wealth: 2,
    haunts: [{ district: 'oldport', block: blockIdOf('oldport', '碼頭'), time: [...DAY, 'prime'] }],
    persona: { attrs: ['小惡魔'], quadrants: ['見機行事', '護短'] },
    bridge: bridge(35, 30, 25, 30), sink: 8,
    paths: [{ path: 'fixer', slot: 'main', tier: 2 }, { path: 'gunner', slot: 'sub', tier: 1 }],
    attrs: { body: 11, reflex: 13, charm: 13 }, skills: { negotiate: 2, firearms: 1 },
  },
  {
    id: 'npc_jo', name: '喬', kind: 'runner', age: 42, gender: 'male', faction: 'lonestar', occupation: '獨立接委託的退伍兵', guard: 16, wealth: 1,
    haunts: [{ district: 'hive', block: blockIdOf('hive', '東側'), time: ['afternoon', 'prime', 'late'] }],
    persona: { attrs: ['三無'], quadrants: ['獨來獨往', '按部就班'] },
    bridge: bridge(20, 55, 15, 10), sink: 4,
    paths: [{ path: 'gunner', slot: 'main', tier: 3 }],
    attrs: { body: 14, reflex: 13, resolve: 13 }, skills: { firearms: 4 },
  },
]

/** 固定 NPC：複製 engine/data 的那一筆（名字、備註）再放示意的欄位（不整筆蓋掉）；示意名字與核心一樣，不重寫 */
const NPCS: Rec[] = NPC_PATCHES.map((p) => { const { name: _name, ...rest } = p; return patchCore('npc', String(p.id), rest) })

/** NPC_SYSTEM 13.2～13.6 的名字池（照性別分女名、男名、中性名；勢力先於區）。 */
const POOLS: Rec[] = GEN_DATA.name_pool as Rec[]

const GENERIC = (id: string) => `ng_${id}`
/** 每區出沒的街區（第幾塊）：第一塊整天、第二塊白天到黃金時段、第三塊晚上 */
const HAUNT_BLOCKS = [0, 1, 2]

/** 13.1、13.8 的每區名單（人數、職業列、勢力、名字池權重；獸化態度、主場風格、性別比例）加上這一區的出沒表 */
const genEntries = (): Rec[] => Object.entries(GEN_DATA.districts as Record<string, Rec>).map(([district, e]) => ({
  id: GENERIC(district), name: `${DISTRICTS.find((d) => d.id === district)?.name ?? district}的名單`, ...e,
  paths: [['gunner', 2], ['fixer', 2]],
  haunts: HAUNT_BLOCKS.map((i, n) => ({ block: blockIdOf(district as never, nameAt(district, i)), time: n === 0 ? ALL : n === 1 ? [...DAY, 'prime'] : EVENING })),
}))

const nameAt = (district: string, i: number): string => DISTRICTS.find(d => d.id === district)!.blocks[i]!

/** 傾向標籤：scene.ts 裡有（tg_dom、tg_sub……）；這裡只用到它們 */
export function peopleContent(): NonNullable<ContentPack['content']> {
  return { npc: NPCS, name_pool: POOLS, npc_gen: genEntries() } as unknown as NonNullable<ContentPack['content']>
}

/** 開局的名冊：成員、候選人與他們的親密度（示意數字；老朋友從 34～52 開始） */
const START_MEMBERS: Array<{ id: string; affinity: number; pay: 'share'; fixed: true }> = [
  { id: 'npc_xiaomai', affinity: 34, pay: 'share', fixed: true },
  { id: 'npc_ray', affinity: 52, pay: 'share', fixed: true },
]
const START_CANDIDATES = ['npc_nana', 'npc_jo']

/**
 * 開局的名冊（成員先認識、變成角色、進名冊）與候選人。
 * 全部走引擎自己的函式（meetChanges、joinChanges、roster.candidate）；這裡只決定「誰」。
 */
export function demoPeopleChanges(k: Kernel, state: GameState, opts: { origin?: readonly string[]; demo?: boolean } = {}): Change[] {
  // origin 有給（建角的開新局）：成員是引擎照出身的名冊放的，這裡不重複；已經在出身名冊上的人也不當候選人
  const fromOrigin = opts.origin !== undefined
  const out: Change[] = []
  const seen = new Set<string>()
  const meet = (id: string): void => {
    if (seen.has(id)) return
    seen.add(id)
    out.push(...meetChanges(k, state, id))
  }
  // 老朋友的起始親密度（示意數字）：建角時只給出身名冊上的那幾位，先認識、再由引擎把他們放進名冊
  for (const m of START_MEMBERS) {
    if (fromOrigin && !opts.origin!.includes(m.id)) continue
    meet(m.id)
    out.push({ op: 'meter', kind: 'affinity', key: m.id, set: m.affinity })
  }
  if (!fromOrigin) {
    for (const m of START_MEMBERS) out.push(...joinChanges(k, state, m.id, { pay: m.pay, fixed: m.fixed }))
  }
  // 關係標籤的示意（NPC_SYSTEM 7.2 節）：小麥是朋友；內建來源直接寫，AI 提的才要等確認。
  // 只在示意模式（demo.on，裁決 13）：一般的局有小麥時不帶這個標籤
  if (opts.demo === true && seen.has('npc_xiaomai')) out.push({ op: 'npcs.rel', npc: 'npc_xiaomai', tag: 'friend' } as unknown as Change)
  for (const id of START_CANDIDATES) {
    if (opts.origin?.includes(id)) continue
    meet(id)
    out.push({ op: 'roster.candidate', who: id, at: { ...state.time } })
  }
  return out
}
