// v0.1.8 S2（dev/work/triage-sd9.md 甲 4、乙 1、6、7）：兩種設計師的請求。
//   敵人清單先放一般雜兵再放精英、首領，最後才截；設施寫幾點開、是不是出租住處；拿掉設計用不到的規則；持約人與契約人寫明誰定條款。

import { describe, expect, it } from 'vitest'
import { FakeProvider, buildView, sectionOf } from '../../src'
import type { ContentPack } from '../../src'
import { designerCatalog } from '../../src/studio'
import { DESIGNER_ENEMIES_MAX, DESIGNER_ITEMS_MAX } from '../../src/studio/designer/types'
import { seriesCatalog } from '../../src/studio/designer/series/catalog'
import type { DesignerSettings } from '../../src/shell/ai/questDesigner'
import { SERIES_DESIGNER_TASK, seriesPlanText } from '../../src/shell/ai/seriesDesigner'
import type { SeriesDesignerInput, SeriesPlan, SeriesSettings } from '../../src/shell/ai/seriesDesigner'
import { makeGame } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import REAL from '../../packs/base/pack.json'

type Rec = Record<string, any>
const pack = (id: string, content: Rec): ContentPack => ({ id, content }) as unknown as ContentPack
const viewOf = (builtin: Rec[], mine?: Rec) => buildView({ builtin: builtin as never, packs: mine ? [pack('mine', mine)] : [] } as never)
const SET: DesignerSettings = { request: '寫一條任務。', prefix: 'oth', districts: ['d1'], people: [], tags: [] }
const content = (REAL as unknown as { content: Record<string, Rec[]> }).content
const foe = new Map(content.enemy!.map((e) => [e.id as string, e]))
/** 照 base 往上找的欄位。 */
const of = (id: string, key: string): unknown => { const e = foe.get(id); return e === undefined ? undefined : e[key] ?? (e.base ? of(e.base as string, key) : undefined) }
const commonMinion = (id: string): boolean => foe.get(id)!.rank === 'minion' && foe.get(id)!.named !== true && ((of(id, 'weapons') as unknown[] | undefined) ?? []).length > 0

describe('不變式 4990：設計師的敵人清單，每一區、每一種等級都有會攻擊的一般雜兵', () => {
  const real = viewOf([RULES_PACK as never, REAL as never])
  const enemiesOf = (view: typeof real, districts: string[]) => designerCatalog(view, { ...SET, districts }).enemies.map((e) => e.id)
  const ds = content.district!.map((d) => d.id as string)

  it('正式世界：單選每一區、兩區的每一種組合；雜兵排在前面，不超過上限；系列的目錄是同一份', () => {
    for (const list of [...ds.map((d) => [d]), ...ds.flatMap((a, i) => ds.slice(i + 1).map((b) => [a, b]))]) {
      const ids = enemiesOf(real, list)
      expect(ids.length, list.join('、')).toBeLessThanOrEqual(DESIGNER_ENEMIES_MAX)
      expect(ids.filter(commonMinion).length, list.join('、')).toBeGreaterThanOrEqual(2)
      expect(commonMinion(ids[0]!) || foe.get(ids[0]!)!.rank === 'minion', list.join('、')).toBe(true)
    }
    const s: SeriesSettings = { request: '寫一個系列。', districts: ['oldport'], person: '', quests: 1, events: 1, tags: [] }
    expect(seriesCatalog(real, s).enemies.map((e) => e.id)).toEqual(enemiesOf(real, ['oldport']))
  })

  it('每一區換成 I～V 級都一樣（玩家的世界包會改區的等級）', () => {
    for (const d of content.district!) for (const grade of [1, 2, 3, 4, 5]) {
      const ids = enemiesOf(viewOf([RULES_PACK as never, REAL as never], { district: [{ ...d, grade }] }), [d.id])
      expect(ids.filter(commonMinion).length, `${d.id} ${grade}`).toBeGreaterThan(0)
    }
  })

  const en = (id: string, o: Rec = {}): Rec => ({ id, name: id, rank: 'minion', grades: [1, 1], faction: 'f1', weapons: [{}], ...o })
  const list = (enemy: Rec[], district: Rec = {}) => designerCatalog(viewOf([pack('base', { district: [{ id: 'd1', name: '甲區', grade: 1, factions: ['f1'], ...district }], enemy })]), SET).enemies

  it('先雜兵、再精英、首領，具名的排最後，然後才截', () => {
    const many = Array.from({ length: DESIGNER_ENEMIES_MAX }, (_, i) => en(`a_boss_${i}`, { rank: 'boss', named: true }))
    const ids = list([...many, en('b_boss', { rank: 'boss' }), en('c_elite', { rank: 'elite' }), en('z_minion')]).map((e) => e.id)
    expect(ids.slice(0, 3)).toEqual(['z_minion', 'c_elite', 'b_boss'])
    expect(ids).toHaveLength(DESIGNER_ENEMIES_MAX)
  })

  it('等級是「最低～最高」：夾在中間的也算；勢力沒寫的照 base 的', () => {
    expect(list([en('mid', { grades: [2, 4] })], { grade: 3 }).map((e) => e.id)).toEqual(['mid'])
    expect(list([en('own'), en('other', { faction: 'f9' }), { id: 'copy', name: 'copy', named: true, base: 'other', rank: 'boss', grades: [1, 1] }]).map((e) => e.id)).toEqual(['own'])
  })

  it('那一區沒有合等級的雜兵：放寬到當地勢力最近的等級；當地一個都沒有就拿同等級別的勢力；沒有勢力的都算', () => {
    expect(list([en('near', { grades: [2, 3] }), en('far', { grades: [3, 4] }), en('boss', { rank: 'boss' })]).map((e) => e.id)).toEqual(['near', 'boss'])
    expect(list([en('x', { faction: 'f9' }), en('y', { faction: 'f9', grades: [4, 5] }), en('boss', { rank: 'boss' })]).map((e) => e.id)).toEqual(['x', 'boss'])
    expect(list([en('free', { faction: 'none' }), en('house', { faction: 'none', culture: 'maze' })]).map((e) => e.id)).toEqual(['free'])
  })

  it('每一筆寫位階與等級：放寬之後高一級的寫壓到那一區的等級（v0.1.8 S5）', () => {
    expect(list([en('a', { grades: [2, 3] }), en('b', { rank: 'elite' })]).map((e) => e.note)).toEqual(['雜兵，I 級', '精英，I 級'])
  })
})

describe('不變式 4991：候選物品各類平均，不會全是同一類', () => {
  const item = (id: string, category: string): Rec => ({ id, name: id, category, grade: 1 })
  const pick = (item: Rec[]) => designerCatalog(viewOf([pack('base', { district: [{ id: 'd1', name: '甲區', grade: 1 }], item })]), SET).items
  it('三類都多時各三分之一；一類不夠時讓給別類；全部放得下就全放', () => {
    const count = (rows: Array<{ note: string }>) => ['consumable', 'misc', 'accessory'].map((c) => rows.filter((r) => r.note === c).length)
    const many = (c: string, n: number) => Array.from({ length: n }, (_, i) => item(`${c}_${String(i).padStart(3, '0')}`, c))
    const third = DESIGNER_ITEMS_MAX / 3
    expect(count(pick([...many('consumable', 90), ...many('misc', 40), ...many('accessory', 70)]))).toEqual([third, third, third])
    const few = count(pick([...many('consumable', 90), ...many('misc', 2), ...many('accessory', 70)]))
    expect([few[1], few.reduce((a, b) => a + b, 0)]).toEqual([2, DESIGNER_ITEMS_MAX])
    expect(pick([...many('consumable', 3), ...many('accessory', 4)])).toHaveLength(7)
  })
  it('正式世界的每一區三類都有', () => {
    const real = viewOf([RULES_PACK as never, REAL as never])
    for (const d of content.district!) expect(new Set(designerCatalog(real, { ...SET, districts: [d.id] }).items.map((r) => r.note)).size, d.id).toBe(3)
  })
})

// ---- 請求的字 ----

const WORLD = {
  district: [{ id: 'd1', name: '甲區', grade: 1 }],
  facility_type: [{ id: 'stall', name: '攤販', hours: { time: ['morning', 'noon', 'afternoon'] } }, { id: 'shop', name: '超商' }],
  block: [{
    id: 'b1', name: '碼頭街', district: 'd1', facilities: {
      F1: { type: 'stall', name: '魚攤' }, F2: { type: 'shop', name: '便利店' }, F3: { type: 'stall', name: '夜攤', open: { time: ['prime', 'late'], weekday: [5] } },
      F4: { type: 'stall', name: '不休息的攤', open: {} }, F5: { type: 'shop', name: '老公寓' },
    },
  }],
  residence: [{ id: 'rs1', name: '老公寓', district: 'd1', block: 'b1', facility: 'F5' }],
  npc: [{ id: 'npc_an', name: '小安', home: { district: 'd1' } }],
}
const { game } = makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS })
const view = viewOf([pack('base', WORLD)])
const series = (tags: string[] = []): SeriesSettings => ({ request: '寫一個系列。', districts: ['d1'], person: 'npc_an', quests: 1, events: 2, tags })
const PLAN: SeriesPlan = {
  title: '帳', summary: '一本帳。', slug: 'book', items: [
    { key: 'e1', kind: 'event', title: '魚攤', gist: '有人找你。', moment: 'facility', block: 'b1', facility: 'F1', after: [], on: 'any', affinity: 0, who: [] },
    { key: 'e2', kind: 'event', title: '街上', gist: '又一次。', moment: 'street', block: 'b1', facility: '', after: ['e1'], on: 'any', affinity: 0, who: [] },
  ],
}
const OUTLINE = {
  title: '帳本', summary: '', slug: 'book', start: { kind: 'npc' as const, npc: 'npc_an', block: '', facility: '', district: '', text: '' },
  beats: [
    { key: 'a', title: '打聽', kind: 'story' as const, at: { where: 'block' as const, id: 'b1', facility: 'F3', floor: 0 }, who: [], after: [], gist: '' },
    { key: 'b', title: '回報', kind: 'story' as const, at: { where: 'npc' as const, id: 'npc_an', facility: '', floor: 0 }, who: [], after: ['a'], gist: '' },
  ],
  endings: [{ key: 'ok', title: '完', summary: '', failed: false }],
}
const quest = (stage: 'outline' | 'nodes' | 'rewards', tags: string[] = []) => {
  const settings = { ...SET, tags }
  const input = { stage, settings, catalog: designerCatalog(view, settings), ...(stage === 'outline' ? {} : { outline: OUTLINE, keys: ['a', 'b'], nodes: [], slots: [] }) }
  return game.prompts.preview('quest_designer', input as never, tags.length > 0 ? { adult: true } : {})
}
const line = (stage: SeriesDesignerInput['stage'], tags: string[] = []) => {
  const settings = series(tags)
  const input = { stage, settings, catalog: seriesCatalog(view, settings), ...(stage === 'events' ? { plan: PLAN, keys: ['e1'], quests: [] } : {}) }
  return game.prompts.preview(SERIES_DESIGNER_TASK, input as never, tags.length > 0 ? { adult: true } : {})
}

describe('不變式 4992：設計師的請求寫得出地點幾點開、是不是出租住處', () => {
  const want = '：F1 魚攤（營業 07:00～19:00）、F2 便利店、F3 夜攤（營業 週六 19:00～03:00）、F4 不休息的攤、F5 老公寓（出租住處）'
  it('街區與設施：任務的大綱、系列的人物與大綱都有；全天開的不寫', () => {
    for (const p of [quest('outline'), line('person'), line('plan')]) expect(sectionOf(p.request, 'catalog')).toContain(want)
  })
  it('人物階段的時段寫幾點到幾點', () => {
    expect(sectionOf(line('person').request, 'catalog')).toContain('morning 上午 07:00～11:00')
    expect(sectionOf(line('person').request, 'catalog')).toContain('late 深夜 23:00～03:00')
  })
  it('寫任務點時帶這條線用到的地點（名字與營業時間）；寫事件時大綱的地點帶營業時間', () => {
    const c = sectionOf(quest('nodes').request, 'catalog')!
    expect(c).toContain('b1 碼頭街：F3 夜攤（營業 週六 19:00～03:00）')
    expect(c).not.toContain('魚攤')
    expect(sectionOf(line('events').request, 'plan')).toContain('在碼頭街的魚攤，營業 07:00～19:00')
    expect(seriesPlanText(PLAN, seriesCatalog(view, series()))).not.toContain('undefined')
  })
})

describe('不變式 4993：設計師的請求不帶用不到的規則；大家都要守的還在', () => {
  const all = () => [quest('outline'), quest('nodes'), quest('rewards'), line('person'), line('plan'), line('events'), quest('nodes', ['female_partner']), line('events', ['female_partner'])]
  it('城市總覽只留世界與用語，不帶寫正文用的感覺詞彙；玩家自己改寫、補寫的城市段落照送', () => {
    for (const p of all()) {
      const city = p.composed.blocks.find((b) => b.id === 'city')!.text
      expect(city).toContain('【城市總覽】')
      expect(city).toContain('【用語對照】')
      expect(city).not.toContain('感覺的詞彙')
      expect(city).not.toContain('沉溺越深')
    }
    const base = (PROMPT_DEFAULTS.shared as Rec).city as string[]
    const mine = [...base.slice(0, -1), '【感覺的詞彙】我自己寫的。', '最後補的一段。'].join('\n')
    const g = makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS }).game
    g.prompts.use({ ...g.prompts.promptset!, shared: { city: mine } } as never)
    const input = { stage: 'plan', settings: series(), catalog: seriesCatalog(view, series()) }
    const city = g.prompts.preview(SERIES_DESIGNER_TASK, input as never).composed.blocks.find((b) => b.id === 'city')!.text
    expect(city).toContain('我自己寫的。')
    expect(city).toContain('最後補的一段。')
  })
  it('不帶 H15；內海殺不了人、照錯誤改、一般路由淡出、不血腥、不懷孕、全員成年的都在', () => {
    for (const p of all()) expect(p.composed.hard).toEqual(['H2', 'H4', 'H6', 'H7', 'H8', 'H9', 'H11', 'H13', 'H16', 'H17', 'H5'])
  })
  it('成人的規則只在寫得到那一格的階段送：人物的 adult_notes、任務點與事件的場景', () => {
    const tags = ['female_partner']
    for (const p of [quest('outline', tags), quest('rewards', tags), line('plan', tags)]) expect(p.request.system).not.toMatch(/scene|adult_notes/)
    expect(quest('nodes', tags).request.system).toContain('scene')
    expect(line('events', tags).request.system).toContain('scene')
    expect(line('events', tags).request.system).not.toContain('adult_notes')
    expect(line('person', tags).request.system).toContain('adult_notes')
    expect(line('person', tags).request.system).not.toContain('scene')
  })
  it('持約人與契約人寫明條款是誰定的', () => {
    const tags = ['female_partner']
    for (const p of [quest('nodes', tags), line('events', tags)]) {
      expect(p.request.system).toContain('holder 持約人（條款由主角定）')
      expect(p.request.system).toContain('bound 契約人（主角照對方的條款做）')
    }
  })
})

describe('不變式 5005：設計師的請求寫得出點名的人是誰、內海沒有街上的事件', () => {
  const real = viewOf([REAL as never])
  it('人物寫性別與年齡', () => {
    const c = designerCatalog(real, { ...SET, districts: ['oldport'], people: ['npc_moqi'] })
    expect(c.people[0]!.text).toContain('性別與年齡：女性，58 歲')
  })
  it('系列大綱的內海街區註明，其他街區不寫', () => {
    const settings = { ...series([]), districts: ['oldport', 'inner_sea'] }
    const text = game.prompts.preview(SERIES_DESIGNER_TASK, { stage: 'plan', settings, catalog: seriesCatalog(real, settings) } as never, {}).request.messages.map((m) => String(m.content)).join('\n')
    const rows = text.split('\n').filter((l) => /^(b|br)_/.test(l))
    const marked = rows.filter((l) => l.includes('內海，沒有在街上遇到的事件'))
    expect(marked.length).toBeGreaterThan(0)
    expect(marked.length).toBeLessThan(rows.length)
    expect(rows.find((l) => l.startsWith('b_oldport_pier'))).not.toContain('沒有在街上')
  })
})
